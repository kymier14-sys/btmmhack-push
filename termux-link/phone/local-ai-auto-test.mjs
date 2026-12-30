// Test slow local auto (pattern_agent.mjs maybePatternBot, AI engine Auto with the
// Gemini quota out + Slow local auto on) with the real phone server code and the
// real local model (Qwen3.5-0.8B on llama-server). Reads and writes a COPY of
// kv.json (~/local-ai/kv-auto-test.json); the live kv.json is never written.
// No network: Gemini is a fake 429 that must not be called (probe not due).
// Run on the phone: node ~/local-ai/local-ai-auto-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = process.env.HOME || "";
const SCRIPTS = path.join(HOME, "btmmhack-server", "scripts");
const LIVE_KV = path.join(HOME, "btmmhack-server", "kv.json");
const COPY_KV = path.join(HOME, "local-ai", "kv-auto-test.json");

const { createKV } = await import(pathToFileURL(path.join(SCRIPTS, "phone_server.mjs")).href);
const pa = await import(pathToFileURL(path.join(SCRIPTS, "pattern_agent.mjs")).href);
const { memAvailableMb, writeAiState, readAiState } = await import(pathToFileURL(path.join(SCRIPTS, "local_ai.mjs")).href);

fs.copyFileSync(LIVE_KV, COPY_KV);
const kv = createKV(COPY_KV);
const env = { ALERTS: kv, GEMINI_API_KEY: "test-key" };
const nowReal = Math.floor(Date.now() / 1000);

// Most recent 22:00 ET (slow local auto night window 22:00-07:00 ET).
function etHourMin(ts) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ts * 1000));
}
let night = 0;
for (let k = 0; k < 30; k++) {
  const t = Math.floor(nowReal / 3600) * 3600 - k * 3600;
  if (etHourMin(t) === "22:00") {
    night = t;
    break;
  }
}
if (!night) {
  console.log("no 22:00 ET found");
  process.exit(1);
}

let bot = await pa.readPatternBot(env);
let pairs = bot.pairs.slice(0, 2);
if (!pairs.length) pairs = ["BTCUSD"];
// Clear the scanned-bar marks of the first 2 pairs on M15 in the COPY only.
const doc = (await kv.get("pattern_bot", "json")) || {};
doc.pairs = pairs;
doc.bar = Object.assign({}, doc.bar || {});
for (const p of pairs) delete doc.bar[p + "|M15"];
await kv.put("pattern_bot", JSON.stringify(doc));
await pa.setPatternPairs(env, pairs, nowReal - 60);
await pa.setPatternSettings(env, { aiMode: "auto", localAuto: true, tfs: { M15: true, H1: true, H8: true }, side: "BOTH" }, nowReal - 50);
await writeAiState(env, { quotaOut: true, quotaAt: night - 86400, probeAt: night + 86400, quotaErr: "Gemini HTTP 429 quota (test copy)" });

let gemCalls = 0;
const fakeQuota = async () => {
  gemCalls++;
  return { ok: false, status: 429, text: async () => '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}' };
};
const logs = [];
const mem0 = memAvailableMb();
console.log("now real", nowReal, new Date(nowReal * 1000).toISOString(), "| night ET 22:00", night, new Date(night * 1000).toISOString(), "| pairs", pairs.join(","), "| MemAvailable before", mem0, "MB");
const t0 = Date.now();
const b = await pa.maybePatternBot(env, night, { geminiKey: "test-key", fetchImpl: fakeQuota, retryMs: 0, charging: true, log: (m) => { logs.push(m); console.log("LOG", m); } });
console.log("first pass ms", Date.now() - t0, "result", JSON.stringify({ ok: b.ok, skipped: b.skipped, reason: b.reason, localAuto: b.localAuto, gemCalls }));
if (!b.localAuto || b.localAuto.started !== true) process.exit(3);
const pair = b.localAuto.pair;
const key = pair + "|M15";
const t1 = Date.now();
let scan = null;
let err = "";
for (;;) {
  const cur = await pa.readPatternBot(env);
  scan = cur.last && cur.last[key];
  if (scan && scan.at === night) break;
  const failRow = (cur.log || []).find((x) => x && x.at === night && x.e8 === pair && x.tf === "M15" && x.ok === false);
  if (failRow) {
    err = "local scan failed: " + String(failRow.note || "");
    break;
  }
  if (Date.now() - t1 > 420000) {
    err = "timeout waiting for the local scan";
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
const waitMs = Date.now() - t1;
const mem1 = memAvailableMb();
await new Promise((r) => setTimeout(r, 1500));
const botEnd = await pa.readPatternBot(env);
const la = await pa.readPatternLocalAuto(env);
const ai = await readAiState(env);
// Phone alert on the copy: one "ai" alert for the quota-out episode.
const stDoc = (await kv.get("state", "json")) || {};
const hadAlert = (Array.isArray(stDoc.alerts) ? stDoc.alerts : []).some((a) => a && a.type === "ai" && a.id === "ai-quota-" + (ai.quotaAt || 0));
let al = null;
if (!hadAlert) al = await pa.maybeQuotaAlert(env, nowReal, { log: (m) => console.log("LOG", m) });
const stEnd = (await kv.get("state", "json")) || {};
const aiEnd = await readAiState(env);
const firstAlert = (Array.isArray(stEnd.alerts) ? stEnd.alerts : []).find((a) => a && a.type === "ai");
const nightDay = (() => {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(night * 1000))) p[x.type] = x.value;
  return p.year + "-" + p.month + "-" + p.day;
})();
const logLocal = logs.some((l) => new RegExp("^pattern " + pair + " M15 (ok|FAIL).* \\[local\\]$").test(l));
const usable = !err && !!scan && scan.model === "local:qwen3.5-0.8b" && ["LONG", "SHORT", "NONE"].includes(scan.bias) && scan.tf === "M15" && waitMs > 500 && la.count === 1 && la.lastKey === key && la.lastAt === night && la.day === nightDay && logLocal && gemCalls === 0 && ai.lastLocalOk === true && ai.quotaOut === true && !!firstAlert && firstAlert.id === "ai-quota-" + (ai.quotaAt || 0) && aiEnd.quotaAlertAt === (ai.quotaAt || 0);
console.log("scan wait ms", waitMs, "| mem after", mem1, "MB (before", mem0, ")");
console.log("scan", JSON.stringify(scan ? { at: scan.at, tf: scan.tf, bias: scan.bias, setup: scan.setup, prob: scan.prob, model: scan.model, note: String(scan.note || "").slice(0, 80) } : null), "| err", err);
console.log("pattern_local_auto", JSON.stringify(la), "| ai_state", JSON.stringify({ quotaOut: ai.quotaOut, lastLocalOk: ai.lastLocalOk, lastLocalMs: ai.lastLocalMs, lastLocalErr: ai.lastLocalErr }));
console.log("history top", JSON.stringify((botEnd.log || []).slice(0, 2).map((x) => ({ at: x.at, e8: x.e8, tf: x.tf, bias: x.bias, ok: x.ok, ms: x.ms, note: String(x.note || "").slice(0, 60) }))));
console.log("quota alert", JSON.stringify({ sent: al && al.sent, id: firstAlert && firstAlert.id, type: firstAlert && firstAlert.type, title: firstAlert && firstAlert.title, quotaAlertAt: aiEnd.quotaAlertAt }));
console.log("USABLE", usable);
process.exit(usable ? 0 : 2);
