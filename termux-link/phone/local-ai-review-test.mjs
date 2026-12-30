// Test the weekly coach review local fallback (Gemini quota out -> Qwen3.5-0.8B
// on llama-server) with the real phone server code and the real local model.
// Reads a COPY of kv.json (~/local-ai/kv-review-test.json); the live kv.json
// is never written. No network: the Gemini call is a fake HTTP 429 quota error.
// If the live scans hold fewer than 6 graded scans, extra graded rows are
// added to the test list only (enough for a review).
// Run on the phone: node ~/local-ai/local-ai-review-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = process.env.HOME || "";
const SCRIPTS = path.join(HOME, "btmmhack-server", "scripts");
const LIVE_KV = path.join(HOME, "btmmhack-server", "kv.json");
const COPY_KV = path.join(HOME, "local-ai", "kv-review-test.json");

const { createKV } = await import(pathToFileURL(path.join(SCRIPTS, "phone_server.mjs")).href);
const { runPatternReview, PATTERN_SCANS_KEY } = await import(pathToFileURL(path.join(SCRIPTS, "pattern_agent.mjs")).href);
const { memAvailableMb } = await import(pathToFileURL(path.join(SCRIPTS, "local_ai.mjs")).href);

fs.copyFileSync(LIVE_KV, COPY_KV);
const kv = createKV(COPY_KV);
const env = { ALERTS: kv, GEMINI_API_KEY: "test-key" };
const now = Math.floor(Date.now() / 1000);

const liveRaw = (await kv.get(PATTERN_SCANS_KEY, "json")) || [];
const live = Array.isArray(liveRaw) ? liveRaw.slice() : [];
const gradedOf = (s) => !!(s && s.outcome && ["TP", "SL", "NONE"].includes(s.outcome.res));
const liveGraded = live.filter(gradedOf).length;
let need = Math.max(0, 6 - liveGraded);
const base = live[0] || {};
const extra = [];
for (let i = 0; extra.length < need; i++) {
  extra.push({
    id: "review-test-" + i,
    e8: base.e8 || "BTCUSD",
    tf: base.tf || "M15",
    at: now - 7200 - i * 600,
    lastTs: 0,
    live: base.live || 1,
    prec: 2,
    pip: base.pip || 0.0001,
    bias: i % 2 ? "SHORT" : "LONG",
    setup: base.setup || "TYP1",
    pAi: 65,
    prob: 65,
    record: "",
    from: null,
    tp: null,
    sl: null,
    forecast: [],
    outcome: { res: ["TP", "SL", "NONE"][i % 3], bars: 4 + i, at: now - 3600 - i, gradedAt: now - 3600 - i },
    fc: { errPips: -2, dirOk: true, at: now - 3600 - i },
  });
}
const testScans = live.concat(extra);

let gemCalls = 0;
const fakeQuota = async () => {
  gemCalls++;
  return { ok: false, status: 429, text: async () => '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}' };
};

const mem0 = memAvailableMb();
console.log("now", now, new Date(now * 1000).toISOString(), "MemAvailable before", mem0, "MB");
console.log("live scans", live.length, "| graded live", liveGraded, "| extra graded for test", extra.length);
const t0 = Date.now();
let r = null;
try {
  r = await runPatternReview(env, now, { geminiKey: "test-key", fetchImpl: fakeQuota, retryMs: 0, scans: testScans });
} catch (e) {
  console.log("runPatternReview threw:", String((e && e.message) || e));
  process.exit(1);
}
const ms = Date.now() - t0;
const mem1 = memAvailableMb();
const ai = await kv.get("ai_state", "json");
console.log("ms", ms, "geminiCalls", gemCalls, "MemAvailable after", mem1, "MB (before", mem0, ")");
console.log("result ok", r.ok, "| model", JSON.stringify(r.model || ""), "| error", JSON.stringify(r.error || ""));
if (!r.ok) {
  console.log("ai_state", JSON.stringify({ quotaOut: ai && ai.quotaOut, lastLocalOk: ai && ai.lastLocalOk, lastLocalErr: ai && ai.lastLocalErr, lastLocalMs: ai && ai.lastLocalMs }));
  process.exit(1);
}
const lessons = r.doc.lessons || [];
console.log("doc", JSON.stringify({ at: r.doc.at, basedOn: r.doc.basedOn, model: r.doc.model, history: (r.doc.history || []).length, lessons }));
const usable =
  r.model === "local:qwen3.5-0.8b" &&
  r.doc.model === "local:qwen3.5-0.8b" &&
  Array.isArray(lessons) &&
  lessons.length >= 1 &&
  lessons.length <= 6 &&
  lessons.every((x) => typeof x === "string" && x.length >= 4 && x.length <= 100) &&
  !!ai &&
  ai.quotaOut === true &&
  ai.lastLocalOk === true;
console.log("lessons", lessons.length, "| USABLE", usable, "| ai_state", JSON.stringify({ quotaOut: ai && ai.quotaOut, lastLocalOk: ai && ai.lastLocalOk, lastLocalMs: ai && ai.lastLocalMs }));
process.exit(usable ? 0 : 2);
