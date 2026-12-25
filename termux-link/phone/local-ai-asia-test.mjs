// Test the Asia local fallback (Gemini quota out -> Qwen3.5-0.8B on
// llama-server) with the real phone server code and the real local model.
// Reads a COPY of kv.json (~/local-ai/kv-asia-test.json); the live kv.json is
// never written. No network: the Gemini call is a fake HTTP 429 quota error.
// Run on the phone: node ~/local-ai/local-ai-asia-test.mjs [--now EPOCH]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = process.env.HOME || "";
const SCRIPTS = path.join(HOME, "btmmhack-server", "scripts");
const LIVE_KV = path.join(HOME, "btmmhack-server", "kv.json");
const COPY_KV = path.join(HOME, "local-ai", "kv-asia-test.json");
const argv = process.argv.slice(2);
const iNow = argv.indexOf("--now");
const now = iNow >= 0 ? Number(argv[iNow + 1]) : Math.floor(Date.now() / 1000);

const { createKV } = await import(pathToFileURL(path.join(SCRIPTS, "phone_server.mjs")).href);
const { runAsiaReport } = await import(pathToFileURL(path.join(SCRIPTS, "asia_report.mjs")).href);
const { memAvailableMb } = await import(pathToFileURL(path.join(SCRIPTS, "local_ai.mjs")).href);

fs.copyFileSync(LIVE_KV, COPY_KV);
const kv = createKV(COPY_KV);
const env = { ALERTS: kv, GEMINI_API_KEY: "test-key" };
let gemCalls = 0;
const fakeQuota = async () => {
  gemCalls++;
  return { ok: false, status: 429, text: async () => '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}' };
};

const mem0 = memAvailableMb();
console.log("now", now, new Date(now * 1000).toISOString(), "MemAvailable before", mem0, "MB");
const t0 = Date.now();
let r = null;
try {
  r = await runAsiaReport(env, now, { tz: "America/New_York", at: "03:30", fetchImpl: fakeQuota, retryMs: 0 });
} catch (e) {
  console.log("runAsiaReport threw:", String((e && e.message) || e));
  process.exit(1);
}
const ms = Date.now() - t0;
const mem1 = memAvailableMb();
if (!r.ok) {
  console.log("report not built:", r.err, "ms", ms, "MemAvailable after", mem1, "MB");
  process.exit(1);
}
const rep = r.report;
const aiRows = rep.rows.filter((x) => x.source === "ai");
const scored = rep.rows.filter((x) => !x.partial);
console.log("ms", ms, "geminiCalls", gemCalls, "MemAvailable after", mem1, "MB (before", mem0, ")");
console.log("model", rep.model, "| ai.ok", rep.ai.ok, "| ai.model", rep.ai.model, "| ai.err", JSON.stringify(rep.ai.err || ""), "| ai.geminiErr", JSON.stringify(rep.ai.geminiErr || ""));
console.log("summary:", rep.summary);
for (const x of rep.rows) {
  console.log("row", JSON.stringify({ sym: x.sym, partial: !!x.partial, score: x.score, ruleScore: x.ruleScore, bias: x.bias, structure: x.structure, setup: x.setup, source: x.source }));
}
const usable =
  rep.ai.ok === true &&
  rep.ai.model === "local:qwen3.5-0.8b" &&
  rep.model === "local:qwen3.5-0.8b" &&
  aiRows.length > 0 &&
  aiRows.length === scored.length &&
  aiRows.every((x) => ["SELL", "WATCH", "NEUTRAL", "BUY"].includes(x.bias) && Number.isFinite(x.score) && x.score >= 0 && x.score <= 10) &&
  typeof rep.summary === "string" &&
  rep.summary.length > 0;
console.log("aiRows", aiRows.length, "of", scored.length, "scored rows | USABLE", usable, "| pushed", rep.pushed, "| signal", rep.signal);
const ai = await kv.get("ai_state", "json");
console.log("ai_state", JSON.stringify({ quotaOut: ai.quotaOut, quotaAt: ai.quotaAt, lastLocalAt: ai.lastLocalAt, lastLocalOk: ai.lastLocalOk, lastLocalErr: ai.lastLocalErr, lastLocalMs: ai.lastLocalMs }));
process.exit(usable ? 0 : 2);
