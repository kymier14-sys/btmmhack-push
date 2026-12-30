// Test the daily Gemini call soft cap (400 calls per UTC day, missing-list item 11)
// on the phone with the real server code. Reads a COPY of kv.json
// (~/local-ai/kv-cap-test.json); the live kv.json is never written. No Gemini call
// is made: a fake fetch counts calls. At the end it checks the running server
// (read only): GET /api/pattern/bot (ai.geminiCap / geminiCapped) and /pattern.
// Run on the phone: node ~/local-ai/gemini-cap-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = process.env.HOME || "";
const SCRIPTS = path.join(HOME, "btmmhack-server", "scripts");
const LIVE_KV = path.join(HOME, "btmmhack-server", "kv.json");
const COPY_KV = path.join(HOME, "local-ai", "kv-cap-test.json");

const { createKV } = await import(pathToFileURL(path.join(SCRIPTS, "phone_server.mjs")).href);
const J = await import(pathToFileURL(path.join(SCRIPTS, "pattern_agent.mjs")).href);
const L = await import(pathToFileURL(path.join(SCRIPTS, "local_ai.mjs")).href);
const { GEMINI_DAY_CAP, geminiDayCapped } = L;

const liveKv = createKV(LIVE_KV);
const liveAiBefore = await L.readAiState({ ALERTS: liveKv });
fs.copyFileSync(LIVE_KV, COPY_KV);
const env = { ALERTS: createKV(COPY_KV), GEMINI_API_KEY: "test-key" };
const now = Math.floor(Date.now() / 1000);
const day = new Date(now * 1000).toISOString().slice(0, 10);
const mkFetch = () => {
  const calls = [];
  const fn = async (u) => {
    calls.push(String(u));
    return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ok: true }) }] } }] }) };
  };
  fn.calls = calls;
  return fn;
};

// clean settings + pairs on the copy; capped ai_state for today
const st0 = await J.patternBotState(env, now);
const pair = (st0.pairs && st0.pairs[0]) || "GBPUSD";
const tf = "M15";
await J.setPatternSettings(env, { aiMode: "auto", localAuto: false }, now);
await J.setPatternPairs(env, st0.pairs && st0.pairs.length ? st0.pairs.slice(0, 2) : [pair], now);
const ai0 = await L.readAiState(env);
await L.writeAiState(env, Object.assign({}, ai0, { day, geminiCalls: GEMINI_DAY_CAP, quotaOut: false }));
console.log("now", now, new Date(now * 1000).toISOString(), "| day", day, "| cap", GEMINI_DAY_CAP, "| pair", pair, tf, "| live calls today", ai0.day === day ? ai0.geminiCalls : 0);

const capped = geminiDayCapped(await L.readAiState(env), now);
const stCap = await J.patternBotState(env, now);
console.log("view: ai.geminiCapped", stCap.ai.geminiCapped, "| geminiCap", stCap.ai.geminiCap, "| callsToday", stCap.ai.geminiCallsToday);

const f1 = mkFetch();
const r1 = await J.runPatternAgent(env, now, pair, { tf, geminiKey: "test-key", fetchImpl: f1, retryMs: 0 });
const okAgent = !r1.ok && r1.status === 429 && /Daily AI cap reached \(400 calls today\): no more model calls until 00:00 UTC/.test(r1.error || "") && f1.calls.length === 0;
console.log("runPatternAgent at the cap:", r1.status, JSON.stringify(r1.error || ""), "| Gemini fetch calls", f1.calls.length, "| ok", okAgent);

const f2 = mkFetch();
const b2 = await J.maybePatternBot(env, now, { geminiKey: "test-key", fetchImpl: f2, retryMs: 0 });
const okBot = b2.ok === true && b2.skipped === true && b2.reason === "gemini daily cap reached" && f2.calls.length === 0;
console.log("maybePatternBot at the cap:", JSON.stringify({ ok: b2.ok, skipped: b2.skipped, reason: b2.reason, scans: b2.scans }), "| Gemini fetch calls", f2.calls.length, "| ok", okBot);

const f3 = mkFetch();
const r3 = await J.runPatternReplay(env, now, pair, { tf, geminiKey: "test-key", fetchImpl: f3, retryMs: 0 });
const okReplay = !r3.ok && r3.status === 429 && /Daily AI cap reached/.test(r3.error || "") && f3.calls.length === 0;
console.log("runPatternReplay at the cap:", r3.status, JSON.stringify(r3.error || ""), "| Gemini fetch calls", f3.calls.length, "| ok", okReplay);

const ai1 = await L.readAiState(env);
const okState = capped === true && stCap.ai.geminiCapped === true && stCap.ai.geminiCap === 400 && stCap.ai.geminiCallsToday === 400 && ai1.quotaOut === false && ai1.geminiCalls === GEMINI_DAY_CAP && ai1.day === day && ai1.failStreak === 0;
console.log("state after: quotaOut", ai1.quotaOut, "| failStreak", ai1.failStreak, "| geminiCalls", ai1.geminiCalls, "| day", ai1.day, "| ok", okState);

// live server read-only checks
let liveApiOk = false;
let livePageOk = false;
try {
  const ra = await fetch("http://127.0.0.1:8787/api/pattern/bot", { signal: AbortSignal.timeout(8000) });
  const ja = await ra.json();
  liveApiOk = ra.status === 200 && ja.ok === true && ja.ai && ja.ai.geminiCap === 400 && typeof ja.ai.geminiCapped === "boolean" && typeof ja.ai.geminiCallsToday === "number";
  console.log("live GET /api/pattern/bot", ra.status, "ai", JSON.stringify({ geminiCap: ja.ai && ja.ai.geminiCap, geminiCapped: ja.ai && ja.ai.geminiCapped, geminiCallsToday: ja.ai && ja.ai.geminiCallsToday, quotaOut: ja.ai && ja.ai.quotaOut, aiMode: ja.settings && ja.settings.aiMode }));
} catch (e) {
  console.log("live GET /api/pattern/bot failed:", String((e && e.message) || e));
}
try {
  const rp = await fetch("http://127.0.0.1:8787/pattern", { signal: AbortSignal.timeout(8000) });
  const html = await rp.text();
  livePageOk = rp.status === 200 && html.includes("daily soft cap of 400 Gemini calls per UTC day") && html.includes("Gemini calls today") && html.includes("Daily Gemini cap reached");
  console.log("live GET /pattern", rp.status, "bytes", html.length, "cap notes", livePageOk);
} catch (e) {
  console.log("live GET /pattern failed:", String((e && e.message) || e));
}
const liveAiAfter = await L.readAiState({ ALERTS: liveKv });
const liveUntouched = JSON.stringify(liveAiBefore) === JSON.stringify(liveAiAfter);
console.log("live ai_state after", JSON.stringify({ day: liveAiAfter.day, geminiCalls: liveAiAfter.geminiCalls, quotaOut: liveAiAfter.quotaOut }), "| untouched", liveUntouched);
const usable = okAgent && okBot && okReplay && okState && liveApiOk && livePageOk && liveUntouched;
console.log("USABLE", usable);
process.exit(usable ? 0 : 2);
