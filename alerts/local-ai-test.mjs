// Local tests for the local AI backup (local_ai.mjs): Gemini quota error
// detection, ai_state (KV key ai_state), the memory guard, llama-server
// start / stop (fake spawn and fake fetch) and the /v1/chat/completions call.
// No network, no real server, no process is started.
// Run: node alerts/local-ai-test.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  AI_STATE_KEY,
  LOCAL_MODEL_DEFAULT,
  LOCAL_CTX,
  LOCAL_THREADS,
  LOCAL_START_FREE_MB,
  LOCAL_LOW_FREE_MB,
  GEMINI_PROBE_GAP_SEC,
  GEMINI_FAIL_STREAK,
  GEMINI_DAY_CAP,
  geminiDayCalls,
  geminiDayCapped,
  isGeminiQuotaError,
  localModelName,
  localModelLabel,
  parseMemAvailableMb,
  memAvailableMb,
  emptyAiState,
  normalizeAiState,
  readAiState,
  noteGeminiOk,
  noteGeminiFail,
  geminiProbeDue,
  markGeminiProbe,
  localHealth,
  startLocalServer,
  stopLocalServer,
  askLocal,
  runLocalJob,
  aiStateView,
} from "./local_ai.mjs";

let failed = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
function ok(name, cond) {
  if (!cond) failed++;
  console.log((cond ? "PASS " : "FAIL ") + name);
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-local-ai-"));
const NOW = Date.UTC(2026, 11, 24, 12, 0, 0) / 1000; // Thu 2026-12-24 12:00 UTC
const DAY = 86400;

function memKV(init) {
  const data = { ...(init || {}) };
  return {
    async get(k, type) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) return null;
      const v = data[k];
      if (type === "json") {
        try {
          return JSON.parse(v);
        } catch (_) {
          return null;
        }
      }
      return String(v);
    },
    async put(k, v) {
      data[k] = String(v);
    },
    _data: data,
  };
}

// ---------- 1. Gemini quota error detection ----------
{
  eq(
    "quota: 429 with quota text -> true",
    [
      isGeminiQuotaError('Gemini HTTP 429 {"error":{"message":"You exceeded your current quota"}}'),
      isGeminiQuotaError(new Error("Gemini HTTP 429 RESOURCE_EXHAUSTED")),
      isGeminiQuotaError("Gemini HTTP 429 quota exceeded"),
    ],
    [true, true, true]
  );
  eq(
    "quota: other errors -> false",
    [isGeminiQuotaError("Gemini HTTP 429 Too Many Requests"), isGeminiQuotaError("Gemini HTTP 500 quota"), isGeminiQuotaError("Gemini HTTP 400 RESOURCE_EXHAUSTED"), isGeminiQuotaError(""), isGeminiQuotaError(null)],
    [false, false, false, false, false]
  );
}

// ---------- 2. memory guard helpers ----------
{
  eq("meminfo: MemAvailable in MB (rounded)", parseMemAvailableMb("MemTotal:  7649200 kB\nMemFree:   123456 kB\nMemAvailable:   2211840 kB\n"), 2160);
  eq("meminfo: full phone meminfo sample", parseMemAvailableMb("MemTotal:        7649200 kB\nMemFree:          123456 kB\nMemAvailable:    3548920 kB\nBuffers:           12345 kB\n"), 3466);
  eq("meminfo: missing line / garbage / null -> null", [parseMemAvailableMb("MemTotal: 1 kB\n"), parseMemAvailableMb(""), parseMemAvailableMb(null)], [null, null, null]);
  const real = memAvailableMb();
  ok("meminfo: real /proc/meminfo gives a positive number (or null off Linux)", real === null || real > 0);
  eq("meminfo: guard limits (start 1500 MB, low 700 MB)", [LOCAL_START_FREE_MB, LOCAL_LOW_FREE_MB, LOCAL_CTX, LOCAL_THREADS, LOCAL_MODEL_DEFAULT], [1500, 700, 3584, 2, "qwen3.5-0.8b"]);
}

// ---------- 3. ai_state: quota out, fail streak, probe, daily counter ----------
{
  const kv = memKV();
  const env = { ALERTS: kv };
  let s = await readAiState(env);
  eq("state: fresh -> defaults", [s.quotaOut, s.failStreak, s.geminiCalls, s.lastGeminiOkAt, s.lastLocalAt, s.lastLocalOk, s.quotaAlertAt], [false, 0, 0, 0, 0, false, 0]);
  s = await noteGeminiFail(env, NOW, "Gemini HTTP 503 busy");
  s = await noteGeminiFail(env, NOW + 1, "Gemini HTTP 429 Too Many Requests");
  eq("state: 2 non-quota failures -> not out, streak 2", [s.quotaOut, s.failStreak, s.lastGeminiErr, s.lastGeminiErrAt], [false, 2, "Gemini HTTP 429 Too Many Requests", NOW + 1]);
  s = await noteGeminiFail(env, NOW + 2, "Gemini returned no text");
  eq("state: 3rd failed call in a row -> quota out", [s.quotaOut, s.quotaAt, s.failStreak, GEMINI_FAIL_STREAK, /3 failed calls in a row/.test(s.quotaErr)], [true, NOW + 2, 3, 3, true]);
  ok("state: saved as JSON in KV key ai_state", kv._data[AI_STATE_KEY] != null && JSON.parse(kv._data[AI_STATE_KEY]).quotaOut === true);
  s = await noteGeminiOk(env, NOW + 10);
  eq("state: Gemini ok -> quota cleared, streak 0, calls counted for the UTC day", [s.quotaOut, s.failStreak, s.lastGeminiOkAt, s.day, s.geminiCalls], [false, 0, NOW + 10, "2026-12-24", 1]);
  s = await noteGeminiOk(env, NOW + 20);
  eq("state: same day counter +1", s.geminiCalls, 2);
  s = await noteGeminiOk(env, NOW + DAY);
  eq("state: next day counter resets to 1", [s.day, s.geminiCalls], ["2026-12-25", 1]);
  s = await noteGeminiFail(env, NOW + DAY + 5, 'Gemini HTTP 429 {"error":{"status":"RESOURCE_EXHAUSTED"}}');
  eq("state: quota error on the first try -> out at once", [s.quotaOut, s.quotaAt, s.quotaErr.includes("RESOURCE_EXHAUSTED"), s.lastGeminiOkAt], [true, NOW + DAY + 5, true, NOW + DAY]);
  const QAT = NOW + DAY + 5;
  eq("state: probe not due before 30 min", [geminiProbeDue(s, QAT + GEMINI_PROBE_GAP_SEC - 1), GEMINI_PROBE_GAP_SEC], [false, 1800]);
  eq("state: probe due at 30 min", geminiProbeDue(s, QAT + GEMINI_PROBE_GAP_SEC), true);
  s = await markGeminiProbe(env, s, QAT + GEMINI_PROBE_GAP_SEC);
  eq("state: probe marked -> next probe 30 min later, still out", [s.probeAt, geminiProbeDue(s, QAT + GEMINI_PROBE_GAP_SEC + 1799), geminiProbeDue(s, QAT + GEMINI_PROBE_GAP_SEC + 1800), s.quotaOut], [QAT + GEMINI_PROBE_GAP_SEC, false, true, true]);
  eq("state: not out -> never due", geminiProbeDue(emptyAiState(), NOW), false);
  // quotaAt is the start of the quota-out episode: repeated failures while out keep it (one phone alert per episode)
  await env.ALERTS.put(AI_STATE_KEY, JSON.stringify({ quotaOut: true, quotaAt: QAT, quotaErr: "first" }));
  let qs = await noteGeminiFail(env, QAT + 3600, "Gemini HTTP 429 RESOURCE_EXHAUSTED quota");
  eq("state: quota error while already out keeps quotaAt, updates quotaErr", [qs.quotaOut, qs.quotaAt, qs.quotaErr.includes("RESOURCE_EXHAUSTED")], [true, QAT, true]);
  qs = await noteGeminiFail(env, QAT + 3700, "Gemini HTTP 503 busy");
  eq("state: non-quota error while out keeps quotaAt and quotaOut (streak 2)", [qs.quotaOut, qs.quotaAt, qs.failStreak], [true, QAT, 2]);
  eq("state: quotaAlertAt kept and normalized", [qs.quotaAlertAt, normalizeAiState({ quotaAlertAt: "77" }).quotaAlertAt], [0, 77]);
  // KV errors are swallowed: the backup never breaks the tick.
  const badEnv = { ALERTS: { async get() { throw new Error("kv down"); }, async put() { throw new Error("kv down"); } } };
  eq("state: KV read error -> empty state", (await readAiState(badEnv)).quotaOut, false);
  eq("state: KV write error swallowed, state returned", (await noteGeminiOk(badEnv, NOW)).geminiCalls, 1);
  eq("state: normalize junk -> defaults", normalizeAiState({ quotaOut: "yes", failStreak: "x", quotaErr: 5 }), Object.assign(emptyAiState(), { quotaErr: "5" }));
  eq("state: normalize non-object -> empty", normalizeAiState(null), emptyAiState());
}

// ---------- 4. model name, label and the dashboard view ----------
{
  eq("model: default name and label", [localModelName({}), localModelLabel({})], ["qwen3.5-0.8b", "local:qwen3.5-0.8b"]);
  eq("model: env LOCAL_AI_MODEL known / unknown -> default 0.8B", [localModelName({ LOCAL_AI_MODEL: "qwen3.5-0.8b" }), localModelName({ LOCAL_AI_MODEL: "qwen3-1.7b" }), localModelName({}, { localModel: "bogus" })], ["qwen3.5-0.8b", "qwen3.5-0.8b", "qwen3.5-0.8b"]);
  eq("model: label with localModel opt", localModelLabel({}, { localModel: "qwen3.5-0.8b" }), "local:qwen3.5-0.8b");
  const today = new Date().toISOString().slice(0, 10);
  const view = aiStateView({ quotaOut: true, quotaAt: 10, quotaAlertAt: 11, quotaErr: "e", failStreak: 2, day: today, geminiCalls: 7, lastLocalAt: 20, lastLocalOk: true, lastLocalMs: 1234, probeAt: 30 }, {});
  ok("view: quota fields, calls today, local job and model label", view.quotaOut === true && view.quotaAt === 10 && view.quotaAlertAt === 11 && view.failStreak === 2 && view.geminiCallsToday === 7 && view.lastLocalAt === 20 && view.lastLocalOk === true && view.lastLocalMs === 1234 && view.probeAt === 30 && view.localModel === "local:qwen3.5-0.8b");
  eq("view: other day -> calls today 0", aiStateView({ day: "2020-01-01", geminiCalls: 9 }, {}).geminiCallsToday, 0);
  ok("view: 9 calls on another day -> not capped", aiStateView({ day: "2020-01-01", geminiCalls: 9 }, {}).geminiCapped === false);
}

// ---------- 4b. daily Gemini call soft cap ----------
{
  eq("cap: default 400 calls per UTC day", GEMINI_DAY_CAP, 400);
  const D = Date.UTC(2026, 11, 25, 12, 0, 0) / 1000;
  eq("cap: no state -> 0 calls, not capped", [geminiDayCalls(null, D), geminiDayCapped(null, D)], [0, false]);
  eq("cap: 399 calls today -> not capped; 400 or more -> capped", [geminiDayCapped({ day: "2026-12-25", geminiCalls: 399 }, D), geminiDayCapped({ day: "2026-12-25", geminiCalls: 400 }, D), geminiDayCapped({ day: "2026-12-25", geminiCalls: 401 }, D)], [false, true, true]);
  eq("cap: count from another UTC day does not count (midnight UTC reset)", [geminiDayCalls({ day: "2026-12-24", geminiCalls: 400 }, D), geminiDayCapped({ day: "2026-12-24", geminiCalls: 400 }, D), geminiDayCapped({ day: "2026-12-26", geminiCalls: 400 }, D + 86400)], [0, false, true]);
  eq("cap: custom cap respected", [geminiDayCapped({ day: "2026-12-25", geminiCalls: 10 }, D, 10), geminiDayCapped({ day: "2026-12-25", geminiCalls: 9 }, D, 10)], [true, false]);
  const today = new Date().toISOString().slice(0, 10);
  const vc = aiStateView({ day: today, geminiCalls: GEMINI_DAY_CAP }, {});
  ok("view: cap fields show 400 / 400 and capped", vc.geminiCap === 400 && vc.geminiCapped === true && vc.geminiCallsToday === 400);
  const vu = aiStateView({ day: today, geminiCalls: 10 }, {});
  ok("view: under the cap -> geminiCapped false, geminiCap 400", vu.geminiCap === 400 && vu.geminiCapped === false && vu.geminiCallsToday === 10);
}

// ---------- 5. askLocal: request shape and reply parsing ----------
{
  let seen = null;
  const fAsk = async (url, init) => {
    seen = { url, init, body: JSON.parse(init.body) };
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: '{"bias":"NONE","note":"no setup"}' }, finish_reason: "stop" }], usage: { prompt_tokens: 2726, completion_tokens: 40 } }),
    };
  };
  const schema = { type: "object", properties: { bias: { type: "string" } }, required: ["bias"] };
  const ar = await askLocal("SYS", "USER", { fetchImpl: fAsk, maxTokens: 600, schema, schemaName: "pattern_answer", base: "http://127.0.0.1:8089/" });
  eq("askLocal: ok result (text, tokens, finish)", [ar.ok, ar.text, ar.promptTok, ar.answerTok, ar.finish], [true, '{"bias":"NONE","note":"no setup"}', 2726, 40, "stop"]);
  eq(
    "askLocal: URL + request shape (thinking off, json_schema grammar)",
    [seen.url, seen.body.model, seen.body.messages, seen.body.max_tokens, seen.body.temperature, seen.body.stream, seen.body.chat_template_kwargs, seen.body.response_format.type, seen.body.response_format.json_schema.name, seen.body.response_format.json_schema.schema],
    ["http://127.0.0.1:8089/v1/chat/completions", "local", [{ role: "system", content: "SYS" }, { role: "user", content: "USER" }], 600, 0.2, false, { enable_thinking: false }, "json_schema", "pattern_answer", schema]
  );
  ok("askLocal: POST, JSON header, abort signal set", seen.init.method === "POST" && seen.init.headers["Content-Type"] === "application/json" && !!seen.init.signal);
  seen = null;
  await askLocal("S", "U", { fetchImpl: fAsk });
  eq("askLocal: no schema -> response_format json_object, default max tokens", [seen.body.response_format, seen.body.max_tokens], [{ type: "json_object" }, 600]);
  const e1 = await askLocal("S", "U", { fetchImpl: async () => ({ ok: false, status: 500, text: async () => "model crashed" }) });
  ok("askLocal: HTTP 500 -> error", e1.ok === false && /local model HTTP 500 model crashed/.test(e1.error));
  const e2 = await askLocal("S", "U", {
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: "  " } }] }) }),
  });
  eq("askLocal: empty content -> error", [e2.ok, e2.error], [false, "local model returned no text"]);
  const e3 = await askLocal("S", "U", { fetchImpl: async () => { throw new Error("connect ECONNREFUSED"); } });
  ok("askLocal: fetch throws -> error", e3.ok === false && /local model call failed: connect ECONNREFUSED/.test(e3.error));
}

// ---------- 6. localHealth ----------
{
  eq("health: ok", await localHealth({}, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ status: "ok" }) }) }), true);
  eq("health: server still loading -> false", await localHealth({}, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ status: "loading model" }) }) }), false);
  eq("health: HTTP 503 -> false", await localHealth({}, { fetchImpl: async () => ({ ok: false, status: 503 }) }), false);
  eq("health: down -> false", await localHealth({}, { fetchImpl: async () => { throw new Error("refused"); } }), false);
}

// ---------- 7. startLocalServer / stopLocalServer with a fake spawn ----------
{
  const mkSpawn = () => {
    const child = { pid: 4242, handlers: {}, on(ev, fn) { this.handlers[ev] = fn; }, unref() { this.unrefed = true; }, kill(sig) { this.killed = sig; } };
    const fn = (bin, args, options) => {
      fn.last = { bin, args, options };
      return child;
    };
    fn.child = child;
    return fn;
  };
  const spFn = mkSpawn();
  let healthN = 0;
  const hf = async (url, init) => {
    healthN++;
    if (!String(url).endsWith("/health")) throw new Error("unexpected url " + url);
    return { ok: true, status: 200, json: async () => ({ status: healthN === 1 ? "loading model" : "ok" }) };
  };
  const sr = await startLocalServer({}, { spawn: spFn, fetchImpl: hf, dir: TMP, healthPollMs: 1, healthWaitMs: 500 });
  const A = spFn.last.args;
  const argVal = (k) => A[A.indexOf(k) + 1];
  ok("start: health polled until ok -> ok + pid", sr.ok === true && sr.pid === 4242 && healthN === 2);
  eq(
    "start: llama-server flags (0.8B, ctx 3584, q8_0 KV, 2 threads, no thinking)",
    [argVal("-t"), argVal("--ctx-size"), argVal("--cache-type-k"), argVal("--cache-type-v"), argVal("--parallel"), argVal("-ngl"), argVal("--reasoning"), argVal("--reasoning-budget"), argVal("--host"), argVal("--port")],
    ["2", "3584", "q8_0", "q8_0", "1", "0", "off", "0", "127.0.0.1", "8089"]
  );
  ok("start: model path, binary, detached, stdin ignored, unref", argVal("-m") === path.join(TMP, "models", "qwen3.5-0.8b-Q4_K_M.gguf") && spFn.last.bin === "llama-server" && spFn.last.options.detached === true && spFn.last.options.stdio[0] === "ignore" && spFn.child.unrefed === true);
  ok("start: log file opened (server-local.log in dir)", fs.existsSync(path.join(TMP, "server-local.log")));
  await stopLocalServer({ pkill: false });
  eq("stop: SIGTERM to own child", spFn.child.killed, "SIGTERM");
  await stopLocalServer({ pkill: false });
  ok("stop: second call is a no-op", true);

  // child exits while loading
  const sp2 = mkSpawn();
  const pStart = startLocalServer({}, { spawn: sp2, fetchImpl: async () => { throw new Error("ECONNREFUSED"); }, dir: TMP, healthPollMs: 5, healthWaitMs: 500 });
  setTimeout(() => sp2.child.handlers.exit && sp2.child.handlers.exit(1, null), 20);
  let exitErr = "";
  try {
    await pStart;
  } catch (e) {
    exitErr = String(e.message || e);
  }
  ok("start: child exits while loading -> error with the exit code", /llama-server stopped while loading \(1\)/.test(exitErr));

  // missing binary: the spawn "error" event (ENOENT) must not crash the server
  const sp4 = mkSpawn();
  const pErr = startLocalServer({}, { spawn: sp4, fetchImpl: async () => { throw new Error("ECONNREFUSED"); }, dir: TMP, healthPollMs: 5, healthWaitMs: 500 });
  setTimeout(() => sp4.child.handlers.error && sp4.child.handlers.error(Object.assign(new Error("spawn llama-server ENOENT"), { code: "ENOENT" })), 20);
  let enoentErr = "";
  try {
    await pErr;
  } catch (e) {
    enoentErr = String(e.message || e);
  }
  ok("start: missing binary (error ENOENT) -> error, no crash", /llama-server stopped while loading \(ENOENT\)/.test(enoentErr));

  // no health answer in time
  const sp3 = mkSpawn();
  let toErr = "";
  try {
    await startLocalServer({}, { spawn: sp3, fetchImpl: async () => { throw new Error("no"); }, dir: TMP, healthPollMs: 5, healthWaitMs: 40 });
  } catch (e) {
    toErr = String(e.message || e);
  }
  ok("start: no health in time -> error", /llama-server did not answer in \d+ s/.test(toErr));
  await stopLocalServer({ pkill: false });
  eq("stop: timed-out child killed", sp3.child.killed, "SIGTERM");
}

// ---------- 8. runLocalJob: memory guard, start, ask, stop, busy guard ----------
function jobRig(answer, extra = {}) {
  const st = { healthy: !!extra.healthy, started: 0, stopped: 0, calls: [], mem: null };
  const fetchImpl = async (url, init) => {
    const u = String(url);
    const method = (init && init.method) || "GET";
    st.calls.push({ url: u, method, body: init && init.body ? JSON.parse(init.body) : null });
    if (u.endsWith("/health")) return st.healthy ? { ok: true, status: 200, json: async () => ({ status: "ok" }) } : { ok: false, status: 503, json: async () => ({ status: "loading" }) };
    if (extra.httpError) return { ok: false, status: extra.httpError, text: async () => "boom" };
    if (extra.hang) await extra.hang;
    const content = typeof answer === "string" ? answer : JSON.stringify(answer);
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 111, completion_tokens: 22 } }) };
  };
  const opts = (o = {}) =>
    Object.assign(
      {
        fetchImpl,
        memAvailable: () => (st.mem == null ? 2000 : st.mem),
        startServer: async () => {
          st.started++;
          st.healthy = true;
        },
        stopServer: async () => {
          st.stopped++;
          st.healthy = false;
        },
        schema: { type: "object", properties: { bias: { type: "string" } }, required: ["bias"] },
        schemaName: "pattern_answer",
        maxTokens: 600,
        base: "http://127.0.0.1:8089",
      },
      o
    );
  return { st, opts };
}
{
  // A) not enough memory before start: refused, no server, no stop, logged in ai_state
  const rigA = jobRig({ bias: "NONE" });
  const envA = { ALERTS: memKV() };
  let r = await runLocalJob(envA, NOW, "SYS", "USER", rigA.opts({ memAvailable: () => 1000 }));
  ok("job A: low memory before start -> refused, nothing started or stopped", r.ok === false && r.error === "local model: not enough free memory (1000 MB free, need 1500 MB)" && rigA.st.started === 0 && rigA.st.stopped === 0 && rigA.st.calls.length === 0);
  const aiA = await readAiState(envA);
  eq("job A: refusal saved in ai_state", [aiA.lastLocalAt, aiA.lastLocalOk, /not enough free memory/.test(aiA.lastLocalErr), aiA.lastLocalMs >= 0], [NOW, false, true, true]);

  // B) success: start, one POST with the schema, stop in finally
  const rigB = jobRig({ bias: "NONE", note: "no setup" });
  const envB = { ALERTS: memKV() };
  r = await runLocalJob(envB, NOW, "SYS", "USER", rigB.opts());
  const post = rigB.st.calls.find((c) => c.method === "POST");
  eq("job B: ok, server started once then stopped, server down after", [r.ok, r.text, r.promptTok, r.answerTok, rigB.st.started, rigB.st.stopped, rigB.st.healthy, rigB.st.calls.filter((c) => c.method === "POST").length], [true, '{"bias":"NONE","note":"no setup"}', 111, 22, 1, 1, false, 1]);
  ok("job B: POST /v1/chat/completions with schema, system + user text", post.url === "http://127.0.0.1:8089/v1/chat/completions" && post.body.response_format.type === "json_schema" && post.body.response_format.json_schema.name === "pattern_answer" && post.body.messages[0].content === "SYS" && post.body.messages[1].content === "USER");
  const aiB = await readAiState(envB);
  eq("job B: ai_state last local job (ok, time, ms)", [aiB.lastLocalAt, aiB.lastLocalOk, aiB.lastLocalErr, aiB.lastLocalMs >= 0], [NOW, true, "", true]);

  // C) server already up (health ok): no start, still stopped after
  const rigC = jobRig({ bias: "NONE" }, { healthy: true });
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 1, "SYS", "USER", rigC.opts());
  eq("job C: server already up -> no start, still stopped after", [r.ok, rigC.st.started, rigC.st.stopped, rigC.st.healthy], [true, 0, 1, false]);

  // D) memory falls under the low mark after the model load: stop with error, no model call
  const rigD = jobRig({ bias: "NONE" });
  let md = 0;
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 2, "SYS", "USER", rigD.opts({ memAvailable: () => (md++ === 0 ? 2000 : 600) }));
  ok("job D: low memory after load -> stopped with error, no model call", r.ok === false && r.error === "local model: free memory too low (600 MB), stopped" && rigD.st.started === 1 && rigD.st.stopped === 1 && rigD.st.calls.filter((c) => c.method === "POST").length === 0);

  // E) start error: error result, stop still called, busy cleared
  const rigE = jobRig({ bias: "NONE" });
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 3, "SYS", "USER", rigE.opts({ startServer: async () => { throw new Error("llama-server did not answer in 90 s"); } }));
  ok("job E: start error -> error result, stop still called", r.ok === false && r.error === "local model: llama-server did not answer in 90 s" && rigE.st.stopped === 1);

  // F) model call fails: error result, server stopped
  const rigF = jobRig("x", { httpError: 500 });
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 4, "SYS", "USER", rigF.opts());
  ok("job F: model HTTP 500 -> error, server stopped", r.ok === false && /local model HTTP 500 boom/.test(r.error) && rigF.st.stopped === 1);

  // G) one job at a time: a second job during a run is refused at once
  let release;
  const gate = new Promise((res) => {
    release = res;
  });
  const rigG = jobRig({ bias: "NONE" }, { hang: gate });
  const envG = { ALERTS: memKV() };
  const p1 = runLocalJob(envG, NOW + 5, "SYS", "USER", rigG.opts());
  await new Promise((res) => setTimeout(res, 20));
  const r2 = await runLocalJob(envG, NOW + 6, "SYS", "USER", rigG.opts());
  release();
  const r1 = await p1;
  eq("job G: busy -> second refused, first ok, busy cleared after", [r2.ok, r2.error, r1.ok, rigG.st.started, rigG.st.stopped], [false, "local model: busy with another job", true, 1, 1]);

  // H) GUARD = 1500 MB exact passes the start guard (boundary)
  const rigH = jobRig({ bias: "NONE" });
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 7, "SYS", "USER", rigH.opts({ memAvailable: () => 1500 }));
  ok("job H: exactly 1500 MB passes the start guard", r.ok === true && rigH.st.started === 1 && rigH.st.stopped === 1);
  // 1499 MB is refused
  const rigH2 = jobRig({ bias: "NONE" });
  r = await runLocalJob({ ALERTS: memKV() }, NOW + 8, "SYS", "USER", rigH2.opts({ memAvailable: () => 1499 }));
  ok("job H2: 1499 MB is refused", r.ok === false && /not enough free memory \(1499 MB free, need 1500 MB\)/.test(r.error) && rigH2.st.started === 0);
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(failed ? "\n" + failed + " FAILED" : "\nall local AI tests passed");
process.exit(failed ? 1 : 0);
