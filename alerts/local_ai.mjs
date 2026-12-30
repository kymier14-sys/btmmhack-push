// Local AI backup (research only, not financial advice).
//
// Runs a small local model (Qwen3.5-0.8B Q4_K_M on llama-server, port 8089)
// for the phone server as a safe backup when Gemini is out, and for a manual
// ANALYZE with the local model. This module:
//   1. starts llama-server on demand and stops it right after the job (one
//      job at a time; never left running in the background);
//   2. guards memory before the start: MemAvailable must be at least
//      LOCAL_START_FREE_MB (1,500 MB), and again before the call
//      (LOCAL_LOW_FREE_MB, 700 MB). The guards keep the phone server, the
//      2-minute tick and the level alerts safe (a 1.7B model with a 4,096
//      context killed Termux once: free memory fell to 761 MB);
//   3. calls the server with the OpenAI-format /v1/chat/completions request:
//      thinking off, JSON answer (response_format json_schema grammar when a
//      schema is given, else json_object), long timeout;
//   4. keeps the Gemini state in KV key ai_state: quota out (a Gemini HTTP
//      429 with quota text, or GEMINI_FAIL_STREAK failed calls in a row),
//      when the quota went out, the last Gemini success / error, the daily
//      Gemini call counter, the last local job, and the next Gemini probe
//      time (the bot tries one tiny Gemini call every 30 minutes while the
//      quota is out).
//
// No key is needed for the local model: it runs on 127.0.0.1 only.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { readKillSwitch, KILL_AI_ERR } from "./kill_switch.mjs";

export const AI_STATE_KEY = "ai_state";
export const LOCAL_AI_V = 1;
export const LOCAL_MODEL_DEFAULT = "qwen3.5-0.8b";
// file name in <local-ai dir>/models for each model name
export const LOCAL_MODELS = { "qwen3.5-0.8b": "qwen3.5-0.8b-Q4_K_M.gguf" };
export const LOCAL_BASE_DEFAULT = "http://127.0.0.1:8089";
export const LOCAL_START_FREE_MB = 1500; // need this much MemAvailable to start the model
export const LOCAL_LOW_FREE_MB = 700; // stop the job when MemAvailable falls under this
export const LOCAL_CTX = 3584; // short prompt 2,739 tokens + answer room
export const LOCAL_THREADS = 2; // leave one core for the 2-minute tick
export const LOCAL_HEALTH_WAIT_MS = 90000; // model load wait (0.8B loads in 3-16 s)
export const LOCAL_CALL_TIMEOUT_MS = 600000; // 10 min per model call
export const LOCAL_MAX_TOKENS = 600;
export const GEMINI_PROBE_GAP_SEC = 1800; // try Gemini again 30 min after the quota went out
export const GEMINI_FAIL_STREAK = 3; // failed Gemini calls in a row -> quota out
export const GEMINI_DAY_CAP = 400; // daily soft cap: successful Gemini calls per UTC day (suggested 350-400)

// One job at a time; the spawned llama-server process (null when none).
let localBusy = false;
let child = null;

/** True while a local model job is running (kill-switch view: LOCAL AI running). */
export function localJobBusy() {
  return localBusy === true;
}

/** Gemini quota error: HTTP 429 with quota text (e.g. "You exceeded your current quota ... RESOURCE_EXHAUSTED"). */
export function isGeminiQuotaError(err) {
  const m = String(err == null ? "" : err.message || err);
  if (!/Gemini HTTP 429\b/.test(m)) return false;
  return /quota|RESOURCE_EXHAUSTED|exceeded/i.test(m);
}

/** Local model name (env LOCAL_AI_MODEL or "qwen3.5-0.8b"). */
export function localModelName(env, opts = {}) {
  const want = String((opts && opts.localModel) || (env && env.LOCAL_AI_MODEL) || LOCAL_MODEL_DEFAULT).trim();
  return LOCAL_MODELS[want] ? want : LOCAL_MODEL_DEFAULT;
}

/** Model tag saved in scans and reports: "local:qwen3.5-0.8b". */
export function localModelLabel(env, opts = {}) {
  return "local:" + localModelName(env, opts);
}

/** MemAvailable in MB from the text of /proc/meminfo; null when the line is missing. */
export function parseMemAvailableMb(text) {
  const m = /^MemAvailable:\s+(\d+)\s+kB/m.exec(String(text == null ? "" : text));
  if (!m) return null;
  const mb = Number(m[1]) / 1024;
  return Number.isFinite(mb) ? Math.round(mb) : null;
}

/** MemAvailable in MB now (Linux / Android /proc/meminfo); null when it cannot be read. */
export function memAvailableMb() {
  try {
    return parseMemAvailableMb(fs.readFileSync("/proc/meminfo", "utf8"));
  } catch (_) {
    return null;
  }
}

// ---------- Gemini state (KV key ai_state) ----------

export function emptyAiState() {
  return {
    v: LOCAL_AI_V,
    quotaOut: false,
    quotaAt: 0,
    quotaAlertAt: 0,
    quotaErr: "",
    probeAt: 0,
    failStreak: 0,
    lastGeminiOkAt: 0,
    lastGeminiErrAt: 0,
    lastGeminiErr: "",
    day: "",
    geminiCalls: 0,
    lastLocalAt: 0,
    lastLocalOk: false,
    lastLocalErr: "",
    lastLocalMs: 0,
  };
}

export function normalizeAiState(raw) {
  const s = emptyAiState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return s;
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  s.quotaOut = raw.quotaOut === true;
  s.quotaAt = num(raw.quotaAt);
  s.quotaAlertAt = num(raw.quotaAlertAt);
  s.quotaErr = String(raw.quotaErr == null ? "" : raw.quotaErr).slice(0, 200);
  s.probeAt = num(raw.probeAt);
  s.failStreak = num(raw.failStreak);
  s.lastGeminiOkAt = num(raw.lastGeminiOkAt);
  s.lastGeminiErrAt = num(raw.lastGeminiErrAt);
  s.lastGeminiErr = String(raw.lastGeminiErr == null ? "" : raw.lastGeminiErr).slice(0, 200);
  s.day = String(raw.day == null ? "" : raw.day).slice(0, 10);
  s.geminiCalls = num(raw.geminiCalls);
  s.lastLocalAt = num(raw.lastLocalAt);
  s.lastLocalOk = raw.lastLocalOk === true;
  s.lastLocalErr = String(raw.lastLocalErr == null ? "" : raw.lastLocalErr).slice(0, 200);
  s.lastLocalMs = num(raw.lastLocalMs);
  return s;
}

export async function readAiState(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(AI_STATE_KEY, "json");
  } catch (_) {}
  return normalizeAiState(raw);
}

export async function writeAiState(env, st) {
  const s = normalizeAiState(st);
  try {
    await env.ALERTS.put(AI_STATE_KEY, JSON.stringify(s));
  } catch (_) {}
  return s;
}

function utcDay(now) {
  return new Date(now * 1000).toISOString().slice(0, 10);
}

/** Successful Gemini calls counted for the UTC day of `now` (0 when the saved counter is from another day). */
export function geminiDayCalls(ai, now) {
  const s = normalizeAiState(ai);
  return s.day === utcDay(now) ? s.geminiCalls : 0;
}

/** True when the daily soft cap of Gemini calls is reached for the UTC day of `now` (midnight UTC resets it). */
export function geminiDayCapped(ai, now, cap = GEMINI_DAY_CAP) {
  return geminiDayCalls(ai, now) >= cap;
}

/** Gemini answered: quota is not out, failure streak is 0, daily call counter + 1. */
export async function noteGeminiOk(env, now) {
  const st = await readAiState(env);
  st.quotaOut = false;
  st.failStreak = 0;
  st.lastGeminiOkAt = now;
  const d = utcDay(now);
  if (st.day !== d) {
    st.day = d;
    st.geminiCalls = 0;
  }
  st.geminiCalls++;
  return writeAiState(env, st);
}

/**
 * Gemini call failed. A quota error (HTTP 429 with quota text) sets quotaOut
 * at once; GEMINI_FAIL_STREAK failed calls in a row (any error) also set it.
 * quotaAt is the start of the quota-out episode: it is kept while quotaOut is
 * already true, so one episode has one quotaAt (and one phone alert).
 */
export async function noteGeminiFail(env, now, errMsg) {
  const st = await readAiState(env);
  const e = String(errMsg == null ? "" : errMsg).slice(0, 160);
  st.lastGeminiErrAt = now;
  st.lastGeminiErr = e;
  st.failStreak = (st.failStreak || 0) + 1;
  if (isGeminiQuotaError(e)) {
    if (!st.quotaOut) st.quotaAt = now;
    st.quotaOut = true;
    st.quotaErr = e;
  } else if (!st.quotaOut && st.failStreak >= GEMINI_FAIL_STREAK) {
    st.quotaOut = true;
    st.quotaAt = now;
    st.quotaErr = st.failStreak + " failed calls in a row: " + e;
  }
  return writeAiState(env, st);
}

/** True when the bot should try one tiny Gemini probe now (quota out for GEMINI_PROBE_GAP_SEC). */
export function geminiProbeDue(ai, now) {
  const s = normalizeAiState(ai);
  if (!s.quotaOut) return false;
  return now - Math.max(s.quotaAt || 0, s.probeAt || 0) >= GEMINI_PROBE_GAP_SEC;
}

/** The probe ran and failed: remember when, keep quotaOut. */
export async function markGeminiProbe(env, ai, now) {
  const st = normalizeAiState(ai);
  st.probeAt = now;
  return writeAiState(env, st);
}

// ---------- llama-server: start on demand, stop right after ----------

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function baseOf(env, opts) {
  return String((opts && opts.base) || (env && env.LOCAL_AI_BASE) || LOCAL_BASE_DEFAULT).replace(/\/+$/, "");
}

/** GET /health of llama-server: true when the server answers 200 (model loaded). */
export async function localHealth(env, opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const base = baseOf(env, opts);
  try {
    const res = await fetchImpl(base + "/health", { method: "GET", signal: AbortSignal.timeout(2000) });
    if (!res || !res.ok) return false;
    try {
      const j = await res.json();
      return !(j && j.status && j.status !== "ok");
    } catch (_) {
      return true;
    }
  } catch (_) {
    return false;
  }
}

/**
 * Start llama-server for the local model and wait for /health. Options:
 * base, dir (default ~/local-ai), modelPath, bin (default llama-server),
 * ctx, threads, spawn, healthWaitMs, healthPollMs, fetchImpl.
 * Returns { ok: true, pid } or throws Error.
 */
export async function startLocalServer(env, opts = {}) {
  const spawnFn = opts.spawn || spawn;
  const base = baseOf(env, opts);
  const port = Number(new URL(base).port || 80);
  const modelName = localModelName(env, opts);
  const dir = opts.dir || env.LOCAL_AI_DIR || path.join(os.homedir(), "local-ai");
  const modelPath = opts.modelPath || env.LOCAL_AI_MODEL_PATH || path.join(dir, "models", LOCAL_MODELS[modelName] || LOCAL_MODELS[LOCAL_MODEL_DEFAULT]);
  const bin = opts.bin || env.LOCAL_AI_BIN || "llama-server";
  const ctx = Number(opts.ctx || env.LOCAL_AI_CTX || LOCAL_CTX);
  const threads = Number(opts.threads || env.LOCAL_AI_THREADS || LOCAL_THREADS);
  const args = [
    "-m", modelPath,
    "-t", String(threads),
    "--ctx-size", String(ctx),
    "--cache-type-k", "q8_0",
    "--cache-type-v", "q8_0",
    "--host", "127.0.0.1",
    "--port", String(port),
    "--parallel", "1",
    "-ngl", "0",
    "--reasoning", "off",
    "--reasoning-budget", "0",
  ];
  let out = "ignore";
  try {
    out = fs.openSync(path.join(dir, "server-local.log"), "a");
  } catch (_) {
    out = "ignore";
  }
  let c;
  try {
    c = spawnFn(bin, args, { detached: true, stdio: ["ignore", out, out] });
  } catch (e) {
    throw new Error("cannot start llama-server: " + String((e && e.message) || e).slice(0, 120));
  }
  if (out !== "ignore") {
    try {
      fs.closeSync(out);
    } catch (_) {}
  }
  child = c;
  let exited = null;
  if (c && typeof c.on === "function") {
    c.on("exit", (code, sig) => {
      exited = code == null ? String(sig || "signal") : code;
      if (child === c) child = null;
    });
    // Always listen for "error" (missing binary -> ENOENT): an unhandled error
    // event would crash the phone server.
    c.on("error", (e) => {
      exited = String((e && e.code) || (e && e.message) || e);
    });
  }
  if (c && typeof c.unref === "function") c.unref();
  const waitMs = Number(opts.healthWaitMs) || LOCAL_HEALTH_WAIT_MS;
  const pollMs = Number(opts.healthPollMs) || 500;
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    if (exited != null) throw new Error("llama-server stopped while loading (" + exited + ")");
    if (await localHealth(env, opts)) return { ok: true, pid: c && c.pid };
    await sleep(pollMs);
  }
  throw new Error("llama-server did not answer in " + Math.round(waitMs / 1000) + " s");
}

/** Stop the llama-server started here (SIGTERM). Also tries pkill for a stray one. */
export async function stopLocalServer(opts = {}) {
  if (typeof opts.stopServer === "function") {
    await opts.stopServer();
    return;
  }
  const c = child;
  child = null;
  if (c && typeof c.kill === "function") {
    try {
      c.kill("SIGTERM");
    } catch (_) {}
  }
  if (opts.pkill !== false && opts.spawn == null && c == null) {
    // A llama-server from an earlier run (started before a server restart): best effort.
    try {
      execFile("pkill", ["-x", "llama-server"], () => {});
    } catch (_) {}
  }
}

// ---------- the local model call ----------

/**
 * One call to llama-server /v1/chat/completions (OpenAI format). Options:
 * base, fetchImpl, timeoutMs, maxTokens, schema, schemaName.
 * Returns { ok: true, text, ms, finish, promptTok, answerTok } or
 * { ok: false, error, ms }.
 */
export async function askLocal(system, user, opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const base = baseOf(opts.env, opts);
  const body = {
    model: "local",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    max_tokens: Number(opts.maxTokens) || LOCAL_MAX_TOKENS,
    temperature: 0.2,
    stream: false,
    // JSON object only (like Gemini responseMimeType); with a schema the
    // server turns it into a grammar, so the answer shape is fixed.
    response_format: opts.schema
      ? { type: "json_schema", json_schema: { name: opts.schemaName || "answer", schema: opts.schema } }
      : { type: "json_object" },
    chat_template_kwargs: { enable_thinking: false },
  };
  const timeoutMs = Number(opts.timeoutMs) || LOCAL_CALL_TIMEOUT_MS;
  const t0 = Date.now();
  try {
    const res = await fetchImpl(base + "/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await res.text();
    const ms = Date.now() - t0;
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {}
    if (!res.ok) {
      return { ok: false, ms, error: "local model HTTP " + res.status + " " + String(raw).replace(/\s+/g, " ").slice(0, 160) };
    }
    const ch = data && data.choices && data.choices[0];
    const text = String((ch && ch.message && ch.message.content) || "").trim();
    if (!text) return { ok: false, ms, error: "local model returned no text" };
    const u = (data && data.usage) || {};
    return {
      ok: true,
      ms,
      text,
      finish: (ch && ch.finish_reason) || "",
      promptTok: u.prompt_tokens == null ? null : u.prompt_tokens,
      answerTok: u.completion_tokens == null ? null : u.completion_tokens,
    };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, error: "local model call failed: " + String((e && e.message) || e).slice(0, 160) };
  }
}

async function noteLocalJob(env, now, ok, ms, err) {
  try {
    const st = await readAiState(env);
    st.lastLocalAt = now;
    st.lastLocalOk = !!ok;
    st.lastLocalMs = ms;
    st.lastLocalErr = ok ? "" : String(err || "").slice(0, 160);
    await writeAiState(env, st);
  } catch (_) {}
}

/**
 * One local model job: memory guard, start the server if needed, ask, and
 * stop the server right after (also on error). One job at a time.
 * Options: base, fetchImpl, schema, schemaName, maxTokens, timeoutMs,
 * memAvailable (function), startFreeMb, lowFreeMb, spawn, stopServer,
 * healthWaitMs, dir, modelPath, bin, ctx, threads.
 * Returns { ok: true, text, ... } or { ok: false, error }.
 */
export async function runLocalJob(env, now, system, user, opts = {}) {
  // Kill switch OFF: no AI work at all (checked again right before the model call).
  if ((await readKillSwitch(env)).off) return { ok: false, error: KILL_AI_ERR };
  if (localBusy) return { ok: false, error: "local model: busy with another job" };
  localBusy = true;
  const t0 = Date.now();
  const o = Object.assign({}, opts);
  o.base = baseOf(env, o);
  o.env = env;
  const freeFn = typeof o.memAvailable === "function" ? o.memAvailable : memAvailableMb;
  const startFree = Number(o.startFreeMb) || LOCAL_START_FREE_MB;
  const lowFree = Number(o.lowFreeMb) || LOCAL_LOW_FREE_MB;
  let touched = false; // server was up or started here: stop it in finally
  try {
    const m0 = freeFn();
    if (m0 != null && m0 < startFree) {
      const error = "local model: not enough free memory (" + Math.round(m0) + " MB free, need " + startFree + " MB)";
      await noteLocalJob(env, now, false, Date.now() - t0, error);
      return { ok: false, error };
    }
    touched = true;
    if (!(await localHealth(env, o))) {
      if (typeof o.startServer === "function") await o.startServer(env, o);
      else await startLocalServer(env, o);
    }
    const m1 = freeFn();
    if (m1 != null && m1 < lowFree) {
      const error = "local model: free memory too low (" + Math.round(m1) + " MB), stopped";
      await noteLocalJob(env, now, false, Date.now() - t0, error);
      return { ok: false, error };
    }
    if ((await readKillSwitch(env)).off) {
      // OFF was turned on while the server was loading: stop here.
      await noteLocalJob(env, now, false, Date.now() - t0, KILL_AI_ERR);
      return { ok: false, error: KILL_AI_ERR };
    }
    const r = await askLocal(system, user, o);
    await noteLocalJob(env, now, !!r.ok, Date.now() - t0, r.ok ? "" : r.error);
    return r;
  } catch (e) {
    const error = "local model: " + String((e && e.message) || e).slice(0, 160);
    await noteLocalJob(env, now, false, Date.now() - t0, error);
    return { ok: false, error };
  } finally {
    if (touched) {
      try {
        await stopLocalServer(o);
      } catch (_) {}
    }
    localBusy = false;
  }
}

/** Small view of the AI state for the dashboard (GET /api/pattern/bot -> ai). */
export function aiStateView(ai, env) {
  const s = normalizeAiState(ai);
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    quotaOut: s.quotaOut,
    quotaAt: s.quotaAt,
    quotaAlertAt: s.quotaAlertAt,
    quotaErr: s.quotaErr,
    probeAt: s.probeAt,
    failStreak: s.failStreak,
    lastGeminiOkAt: s.lastGeminiOkAt,
    lastGeminiErrAt: s.lastGeminiErrAt,
    lastGeminiErr: s.lastGeminiErr,
    geminiCallsToday: geminiDayCalls(s, nowSec),
    geminiCap: GEMINI_DAY_CAP,
    geminiCapped: geminiDayCapped(s, nowSec),
    lastLocalAt: s.lastLocalAt,
    lastLocalOk: s.lastLocalOk,
    lastLocalErr: s.lastLocalErr,
    lastLocalMs: s.lastLocalMs,
    localModel: localModelLabel(env),
  };
}
