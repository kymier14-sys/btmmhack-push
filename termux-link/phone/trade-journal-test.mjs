// Test the trade journal on the phone: add / close / view / delete a real trade
// with the real phone server code, tied to a real scan from pattern_scans.
// Reads a COPY of kv.json (~/local-ai/kv-trades-test.json); the live kv.json
// is never written. At the end it checks the running server (read only):
// GET /api/pattern/trades and the /pattern page with the journal form.
// Run on the phone: node ~/local-ai/trade-journal-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = process.env.HOME || "";
const SCRIPTS = path.join(HOME, "btmmhack-server", "scripts");
const LIVE_KV = path.join(HOME, "btmmhack-server", "kv.json");
const COPY_KV = path.join(HOME, "local-ai", "kv-trades-test.json");

const { createKV } = await import(pathToFileURL(path.join(SCRIPTS, "phone_server.mjs")).href);
const J = await import(pathToFileURL(path.join(SCRIPTS, "pattern_agent.mjs")).href);
const { PATTERN_SCANS_KEY, PATTERN_TRADES_KEY, addPatternTrade, updatePatternTrade, deletePatternTrade, readPatternTrades, patternTradesView, patternBotState } = J;

const liveKv = createKV(LIVE_KV);
const liveBefore = (await liveKv.get(PATTERN_TRADES_KEY, "json")) || [];
fs.copyFileSync(LIVE_KV, COPY_KV);
const kv = createKV(COPY_KV);
const env = { ALERTS: kv };
const now = Math.floor(Date.now() / 1000);

const scans = (await kv.get(PATTERN_SCANS_KEY, "json")) || [];
const dir = (Array.isArray(scans) ? scans : []).find((s) => s && (s.bias === "LONG" || s.bias === "SHORT") && s.pip > 0 && s.live > 0 && s.prec > 0 && s.id);
const pip = dir ? dir.pip : 0.0001;
const prec = dir ? dir.prec : 5;
const fx = (v) => Number(v.toFixed(prec));
const e8 = dir ? dir.e8 : "GBPUSD";
const tf = dir ? dir.tf : "M15";
const side = dir ? dir.bias : "LONG";
const entry = dir ? fx(dir.live) : 1.275;
const stop = side === "LONG" ? fx(entry - 20 * pip) : fx(entry + 20 * pip);
const target = side === "LONG" ? fx(entry + 40 * pip) : fx(entry - 40 * pip);
const exit = target;
console.log("now", now, new Date(now * 1000).toISOString());
console.log("live scans", Array.isArray(scans) ? scans.length : 0, "| linked scan", dir ? dir.id + " " + dir.e8 + " " + dir.tf + " " + dir.bias + " prob " + dir.prob : "(none directional: trade not linked)");
console.log("live pattern_trades before", liveBefore.length);

const t0 = await readPatternTrades(env);
const added = await addPatternTrade(env, now, { e8, tf, side, entry, stop, target, size: 1.5, setup: dir && dir.setup ? dir.setup : "journal phone test", notes: "trade journal phone test", scanId: dir ? dir.id : "" });
const openOk = added.ok && added.trade.result === "OPEN" && added.trade.exit === null && added.trade.exitAt === 0 && added.trade.pip === pip && added.trade.scanId === (dir ? dir.id : "") && added.trade.pips === null && added.trade.r === null && t0.length === 0;
const closed = added.ok ? await updatePatternTrade(env, now + 5, { id: added.trade.id, e8, tf, side, entry, stop, target, size: 1.5, setup: added.trade.setup, notes: added.trade.notes, scanId: added.trade.scanId, result: "WIN", exit }) : { ok: false };
const closedOk = closed.ok && closed.trade.result === "WIN" && closed.trade.exit === exit && closed.trade.exitAt === now + 5 && closed.trade.at === now && closed.trade.pips === 40 && closed.trade.r === 2;
const jv = await patternTradesView(env, now + 10);
const linkedOk = !dir || (jv.trades[0] && jv.trades[0].scan && jv.trades[0].scan.id === dir.id && jv.trades[0].scan.bias === dir.bias && jv.trades[0].scan.prob === dir.prob);
const viewOk = jv.trades.length === 1 && linkedOk && jv.stats.total === 1 && jv.stats.win === 1 && jv.stats.winRate === 1 && jv.stats.pips === 40 && jv.stats.avgR === 2 && jv.scanChoices.length >= (dir ? 1 : 0) && (!dir || jv.scanChoices.some((s) => s.id === dir.id));
const bst = await patternBotState(env, now + 10);
const stateOk = Array.isArray(bst.trades) && bst.trades.length === 1 && bst.tradeStats && bst.tradeStats.total === 1 && Array.isArray(bst.scanChoices);
const del = closed.ok ? await deletePatternTrade(env, now + 20, { id: added.trade.id }) : { ok: false };
const gone = await readPatternTrades(env);
const delOk = del.ok && gone.length === 0;

console.log("open", JSON.stringify(openOk), openOk ? "" : JSON.stringify(added));
console.log("close", JSON.stringify(closedOk), closedOk ? "" : JSON.stringify(closed));
console.log("view", JSON.stringify(viewOk), "trades", jv.trades.length, "stats", JSON.stringify(jv.stats), "choices", jv.scanChoices.length, "link", JSON.stringify(jv.trades[0] && jv.trades[0].scan));
console.log("bot state", JSON.stringify(stateOk));
console.log("delete", JSON.stringify(delOk), "left", gone.length);

// live server read-only checks
let liveApiOk = false;
let livePageOk = false;
try {
  const ra = await fetch("http://127.0.0.1:8787/api/pattern/trades", { signal: AbortSignal.timeout(8000) });
  const ja = await ra.json();
  liveApiOk = ra.status === 200 && ja.ok === true && Array.isArray(ja.trades) && ja.stats && Array.isArray(ja.scanChoices);
  console.log("live GET /api/pattern/trades", ra.status, "trades", Array.isArray(ja.trades) ? ja.trades.length : "?", "choices", Array.isArray(ja.scanChoices) ? ja.scanChoices.length : "?");
} catch (e) {
  console.log("live GET /api/pattern/trades failed:", String((e && e.message) || e));
}
try {
  const rp = await fetch("http://127.0.0.1:8787/pattern", { signal: AbortSignal.timeout(8000) });
  const html = await rp.text();
  livePageOk = rp.status === 200 && html.includes("Trade journal: real trades") && html.includes('id="trSave"') && html.includes('id="trRows"') && html.includes('id="trScan"');
  console.log("live GET /pattern", rp.status, "bytes", html.length, "journal", livePageOk);
} catch (e) {
  console.log("live GET /pattern failed:", String((e && e.message) || e));
}
const liveAfter = (await liveKv.get(PATTERN_TRADES_KEY, "json")) || [];
const liveUntouched = JSON.stringify(liveBefore) === JSON.stringify(liveAfter);
console.log("live pattern_trades after", liveAfter.length, "untouched", liveUntouched);
const usable = openOk && closedOk && viewOk && stateOk && delOk && liveApiOk && livePageOk && liveUntouched;
console.log("USABLE", usable);
process.exit(usable ? 0 : 2);
