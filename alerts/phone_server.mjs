#!/usr/bin/env node
// BTMMHACK phone server - hosts everything that used to run on the Cloudflare
// Worker (btmmhack-alerts) on the Android phone itself (Termux + Node 24).
//
// Why: the Cloudflare free plan usage alerts (requests per day, KV writes, D1
// writes). The widgets and the alert client run on the same phone, so they
// call this server on 127.0.0.1:8787 instead of the internet. No Cloudflare
// usage at all.
//
// This file is only an adapter: the alert check, the tracker, the pair charts,
// the Pair Chart alerts and the news calendar are the same code as before
// (worker.mjs + adr_tracker.mjs + pair_chart.mjs + pair_alerts.mjs +
// news_calendar.mjs + ui_fx.mjs, unchanged):
//   - Workers KV  (env.ALERTS)  -> a JSON file (kv.json), keys: state, catalog, alerts_off
//   - cron */2    (scheduled)   -> a timer aligned to even UTC minutes
//   - fetch()                   -> a small Node http server (same routes)
// Read only for the trading account: it only calls the same public/E8 read
// calls as the Worker. No orders. Not financial advice.
//
// Usage (phone):
//   node phone_server.mjs            run the server (port 8787, all interfaces)
//   node phone_server.mjs --once     run one check now, print a short JSON line, exit
//
// Environment:
//   BTMM_SERVER_DIR   default ~/btmmhack-server (kv.json, env file "env")
//   BTMM_PORT         default 8787
//   BTMM_HOST         default 0.0.0.0 (reachable on 127.0.0.1 and the phone tailnet IP)
//   secrets           E8_API_KEY, UI_KEY, GEMINI_API_KEY (optional: daily Asia
//                     report AI review) (from the environment, or from
//                     KEY=VALUE lines in <dir>/env)
//
// Extra routes (not in the Worker):
//   GET  /health         -> server and tick counters.
//   POST /api/test-alert -> add test Pair Chart alerts to the alert list
//                           (header x-ui-key: UI_KEY; body {"tool":"all"}
//                           or "legA" | "legB"). The phone alert client shows
//                           them like real alerts.
//   The Pattern Agent bot (alerts/pattern_agent.mjs, page alerts/pattern_page.mjs):
//   GET  /pattern            -> dashboard: time frame switches, side filter,
//                           pairs of the home screen Pattern Agent widgets,
//                           latest signal per pair + time frame, record,
//                           recent graded scans, coach lessons.
//   GET  /api/pattern/bot    -> dashboard JSON (no candle rows).
//   GET  /api/pattern/signals -> latest full result per pair|tf (widget poll).
//   POST /api/pattern/pairs  -> pair list from the app {"pairs":[...]}.
//   POST /api/pattern/settings -> {"tfs":{"M15":true,...}} and / or
//                           {"side":"BOTH"|"LONG"|"SHORT"} (dashboard).
//   POST /api/pattern/run    -> scan the enabled pairs + time frames now.
//   POST /api/pattern/analyze -> one scan of one pair + time frame (body
//                           {"e8":"GBPUSD","tf":"M15"}; loopback from the
//                           widget on this phone, or header x-ui-key: UI_KEY).
//   The pairs, settings and latest results live in KV key pattern_bot. One AI
//   call (Gemini) per scan. The 2-min tick grades saved scans with the real
//   candles of their time frame, scans the pairs of the Pattern Agent widgets
//   once per closed candle on each enabled time frame (M15, H1, H8) and runs
//   the weekly "coach" review.
//
// Daily Asia bias report: once a day at 03:30 America/New_York (Eastern Time;
// BTMM_ASIA_TZ / BTMM_ASIA_TIME override) the ticker calls asia_report.runAsiaReport: the
// selected pairs' 5-minute range is scored against the sell-bias template from
// the @BTMMHACK screenshots (rule score + Gemini review when GEMINI_API_KEY is
// set), saved in KV key asia_report and shown on /asia. Page only: no push.

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, { e8Call } from "./worker.mjs";
import { readTradePlan, tradePlanSummary, syncTradePlan } from "./trade_plan.mjs";
import {
  PATTERN_MIN_GAP_SEC,
  PATTERN_TFS,
  patternBudget,
  notePatternCall,
  patternTf,
  readPatternBot,
  runPatternReplay,
  runPatternScan,
  setPatternSettings,
  setPatternPairs,
  maybePatternBot,
  maybePatternReview,
  patternBotState,
  patternSignalsView,
} from "./pattern_agent.mjs";
import { PATTERN_PAGE_HTML } from "./pattern_page.mjs";
import { readAiState } from "./local_ai.mjs";
import {
  ASIA_DONE_KEY,
  ASIA_GRADE_KEY,
  ASIA_DEFAULT_TZ,
  ASIA_DEFAULT_TIME,
  ASIA_GRADE_DEFAULT_TIME,
  localDayMinutes,
  asiaReportDue,
  asiaGradeDue,
  tradingDayUtc,
  dateOf,
  runAsiaReport,
  gradeAsiaReport,
} from "./asia_report.mjs";

export const SERVER_VERSION = "2.2";
export const TEST_ALERT_TOOLS = ["legA", "legB"];
export const DEFAULT_PORT = 8787;
export const CRON = "*/2 * * * *";
export const PERIOD_MS = 120000; // every 2 minutes, like the Worker cron
export const SECRET_NAMES = ["E8_API_KEY", "UI_KEY", "GEMINI_API_KEY"];
const MAX_BODY = 200000;
const TICK_START_DELAY_MS = 4000;

// ---------- env file ----------

export function parseEnvFile(text) {
  const out = {};
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

export function buildEnv(dir, base = process.env) {
  const env = {};
  try {
    Object.assign(env, parseEnvFile(fs.readFileSync(path.join(dir, "env"), "utf8")));
  } catch (_) {
    // no env file: take the secrets from the process environment only
  }
  for (const k of SECRET_NAMES) {
    if (base && typeof base[k] === "string" && base[k] !== "") env[k] = base[k];
  }
  return env;
}

// ---------- Workers KV on a JSON file ----------

export function createKV(file, log = () => {}) {
  let data = {};
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed;
  } catch (e) {
    if (e && e.code !== "ENOENT") log("kv: cannot read " + file + ": " + String((e && e.message) || e));
  }
  function save() {
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  }
  return {
    async get(key, type) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) return null;
      const v = data[key];
      if (v === null || v === undefined) return null;
      if (type === "json") {
        try {
          return JSON.parse(String(v));
        } catch (_) {
          return null;
        }
      }
      if (type === "arrayBuffer") {
        const b = Buffer.from(String(v), "utf8");
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      }
      return String(v);
    },
    async put(key, value) {
      data[key] = String(value);
      save();
    },
    async delete(key) {
      delete data[key];
      save();
    },
    async list() {
      return { keys: Object.keys(data).map((name) => ({ name })), list_complete: true, cacheStatus: null };
    },
    _file: file,
  };
}

// ---------- test alerts (extra route, not in the Worker) ----------
// Adds test Pair Chart alerts to the alert list (state.alerts) with the same
// fields as a real leg A / leg B alert. The phone alert client (Termux) polls
// /api/status and shows them, so this tests the whole notification path
// without waiting for a real touch. Test alerts carry test: true. They do not
// change any box, edge state or tracker data. Diagnostic tool only.

export function buildTestAlerts(tool, now) {
  const list = [];
  const mk = (leg) => {
    const idA = "test-TEST-H1-HIGH-A-" + now;
    const own = "test-TEST-H1-HIGH-" + leg + "-" + now;
    return {
      id: own,
      test: true,
      type: "pair",
      leg,
      t: now,
      candleTs: now,
      sym: "TEST",
      name: "TEST",
      tf: "H1",
      side: "HIGH",
      edge: "last week high",
      level: 1.3,
      price: leg === "A" ? 1.3005 : 1.3002,
      prec: 4,
      sweepPips: leg === "B" ? 31 : 0,
      notifyId: leg === "A" ? own : idA,
      title: "Pair Chart \u00b7 TEST H1",
      body:
        leg === "A"
          ? "leg A: touched last week high 1.3000. Price 1.3005."
          : "leg B: back at last week high 1.3000 after a 31-pip sweep. Potential second leg. Price 1.3002.",
    };
  };
  if (tool === "legA" || tool === "all") list.push(mk("A"));
  if (tool === "legB" || tool === "all") list.push(mk("B"));
  return list;
}

export async function runTestAlert(tool, env, now, log = () => {}) {
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  if (!st) return { status: 503, body: { ok: false, error: "no state yet" } };
  const list = buildTestAlerts(tool, now);
  // Newest first in the list: leg B (the phase 2 alert) comes before leg A, so
  // the phone client shows leg A first and then updates it with leg B.
  if (list.length) {
    const ordered = list.slice().reverse();
    st.alerts = ordered.concat(Array.isArray(st.alerts) ? st.alerts : []).slice(0, 100);
    await env.ALERTS.put("state", JSON.stringify(st));
  }
  const results = list.map((a) => ({ tool: a.leg === "A" ? "legA" : "legB", id: a.id }));
  log("test-alert " + tool + " -> " + results.map((x) => x.tool + ":" + x.id).join(", "));
  return { status: 200, body: { ok: true, test: true, tool, now, results } };
}

// ---------- app: http server + ticker over the unchanged Worker code ----------

export function createApp(opts) {
  const { worker: w = worker, env = {}, kvFile, log = () => {}, port = DEFAULT_PORT, tickenabled = true, patternOpts = {} } = opts || {};
  if (kvFile) env.ALERTS = createKV(kvFile, log);
  if (!env.ALERTS) throw new Error("phone server: the ALERTS store is required");
  // Pattern Agent scan limits (in memory): one scan per pair at a time, 8 s
  // between scans of the same pair, 60 scans an hour in total.
  const patternLimit = { inFlight: new Set(), lastByPair: new Map() }; // keys: "E8|TF" (manual scans)

  const nowMs = Date.now();
  const health = {
    ok: true,
    service: "btmmhack-phone-server",
    v: SERVER_VERSION,
    pid: process.pid,
    startedAt: Math.floor(nowMs / 1000),
    ticks: 0,
    lastTickAt: 0,
    lastTickMs: 0,
    lastTickOk: null,
    lastTickErr: null,
    requests: 0,
    requestsToday: 0,
    day: new Date(nowMs).toISOString().slice(0, 10),
    busy: false,
    lastError: null,
  };
  let stopped = false;
  let wake = null;

  // One writer at a time for the KV state. A tick reads the state, does its
  // E8 work (a few seconds) and writes the state back. A state write from an
  // HTTP request (test alert, selection, manual run) during that time would be
  // overwritten. So the tick and the state-changing requests run in a queue.
  let stateLock = Promise.resolve();
  function withStateLock(fn) {
    const run = stateLock.then(() => fn());
    stateLock = run.then(
      () => {},
      () => {}
    );
    return run;
  }

  // Every time shown to the user is Eastern Time (America/New_York).
  function logLine(msg) {
    log(new Date().toLocaleString("sv-SE", { timeZone: "America/New_York" }) + " ET " + msg);
  }

  function bumpDay() {
    const day = new Date().toISOString().slice(0, 10);
    if (day !== health.day) {
      health.day = day;
      health.requestsToday = 0;
    }
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          reject(new Error("body too large"));
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }

  const SKIP_REQ_HEADERS = new Set(["host", "connection", "content-length", "transfer-encoding", "expect", "keep-alive", "upgrade", "te"]);

  async function handle(req, res) {
    const t0 = Date.now();
    bumpDay();
    health.requests++;
    health.requestsToday++;
    let status = 500;
    try {
      const url = new URL("http://" + (req.headers.host || "127.0.0.1:" + port) + (req.url || "/"));
      if (url.pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
        const h = { ...health };
        h.uptimeSec = Math.floor(Date.now() / 1000) - h.startedAt;
        try {
          const st = await env.ALERTS.get("state", "json");
          h.stateLastRun = st && st.lastRun ? st.lastRun : 0;
          h.stateAlerts = st && Array.isArray(st.alerts) ? st.alerts.length : 0;
          h.stateFatal = st && st.fatal ? String(st.fatal).slice(0, 200) : null;
          h.selected = st && Array.isArray(st.selected) ? st.selected.length : 0;
        } catch (_) {}
        delete h.busy;
        const body = JSON.stringify(h);
        status = 200;
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(req.method === "HEAD" ? undefined : body);
        return;
      }
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const body = hasBody ? await readBody(req) : undefined;
      if (url.pathname === "/api/test-alert") {
        let out;
        const key = req.headers["x-ui-key"] || "";
        if (!env.UI_KEY || key !== env.UI_KEY) {
          out = { status: 403, body: { ok: false, error: "forbidden" } };
        } else {
          let reqBody = {};
          try {
            reqBody = body && body.length ? JSON.parse(Buffer.from(body).toString("utf8")) : {};
          } catch (_) {
            reqBody = null;
          }
          const tool = String((reqBody && reqBody.tool) || "all").trim();
          if (!reqBody || (tool !== "all" && !TEST_ALERT_TOOLS.includes(tool))) {
            out = { status: 400, body: { ok: false, error: "bad request: tool must be all, legA or legB" } };
          } else {
            out = await withStateLock(() => runTestAlert(tool, env, Math.floor(Date.now() / 1000), logLine));
          }
        }
        status = out.status;
        res.writeHead(out.status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(out.body));
        if (status >= 500) logLine("WARN POST /api/test-alert -> " + status);
        return;
      }
      if (url.pathname === "/pattern" || url.pathname === "/pattern.html") {
        // Pattern Agent dashboard page (phone only; the data and the buttons use the API below).
        status = 200;
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(PATTERN_PAGE_HTML);
        return;
      }
      if (url.pathname === "/api/pattern/bot" || url.pathname === "/api/pattern/signals") {
        const nowQ = Math.floor(Date.now() / 1000);
        const out = url.pathname === "/api/pattern/bot" ? await patternBotState(env, nowQ) : patternSignalsView(await readPatternBot(env), nowQ);
        status = 200;
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(out));
        return;
      }
      if (url.pathname === "/api/pattern/analyze" || url.pathname === "/api/pattern/pairs" || url.pathname === "/api/pattern/settings" || url.pathname === "/api/pattern/run" || url.pathname === "/api/pattern/replay") {
        // Pattern Agent bot routes (alerts/pattern_agent.mjs). Loopback (the
        // widget app and the dashboard page on this phone) or the page edit
        // key (x-ui-key: UI_KEY).
        const raP = String((req.socket && req.socket.remoteAddress) || "");
        const loopP = raP === "127.0.0.1" || raP === "::1" || raP === "::ffff:127.0.0.1";
        const keyP = req.headers["x-ui-key"] || "";
        const keyP_ok = !!env.UI_KEY && keyP === env.UI_KEY;
        let out;
        if (req.method !== "POST") {
          out = { status: 405, body: { ok: false, error: "Use POST." } };
        } else if (!loopP && !keyP_ok) {
          out = { status: 403, body: { ok: false, error: "Forbidden: only the phone app on this phone or the page edit key." } };
        } else {
          let reqBody = null;
          try {
            reqBody = body && body.length ? JSON.parse(Buffer.from(body).toString("utf8")) : {};
          } catch (_) {
            reqBody = null;
          }
          const nowP = Math.floor(Date.now() / 1000);
          if (!reqBody || typeof reqBody !== "object" || Array.isArray(reqBody)) {
            out = { status: 400, body: { ok: false, error: "Bad request: send a JSON object." } };
          } else if (url.pathname === "/api/pattern/pairs") {
            const rP = await setPatternPairs(env, reqBody.pairs, nowP);
            if (rP.ok) {
              if (rP.changed) logLine("pattern pairs: " + (rP.bot.pairs.length ? rP.bot.pairs.join(",") : "(none)"));
              out = { status: 200, body: await patternBotState(env, nowP) };
            } else out = { status: 400, body: { ok: false, error: rP.error } };
          } else if (url.pathname === "/api/pattern/settings") {
            const rP = await setPatternSettings(env, reqBody, nowP);
            if (rP.ok) {
              const sP = rP.bot.settings;
              logLine("pattern settings: tfs " + PATTERN_TFS.filter((x) => sP.tfs[x]).join("+") + " side " + sP.side + " local filter " + (sP.localFilter ? "ON" : "OFF"));
              out = { status: 200, body: await patternBotState(env, nowP) };
            } else out = { status: 400, body: { ok: false, error: rP.error } };
          } else if (url.pathname === "/api/pattern/replay") {
            // Replay test: 6 older cuts of one chart, no records saved.
            const e8 = typeof reqBody.e8 === "string" ? reqBody.e8.trim().toUpperCase() : "";
            const tf = patternTf(reqBody.tf == null ? "M15" : reqBody.tf);
            if (!/^[A-Z0-9]{2,12}$/.test(e8)) {
              out = { status: 400, body: { ok: false, error: "Bad request: send { e8: \"GBPUSD\", tf: \"H1\" }." } };
            } else if (!tf) {
              out = { status: 400, body: { ok: false, error: "Bad request: tf must be M15, H1 or H8." } };
            } else {
              let rP;
              try {
                rP = await runPatternReplay(env, nowP, e8, Object.assign({}, patternOpts, { tf }));
              } catch (e) {
                rP = { ok: false, status: 502, error: String((e && e.message) || e) };
              }
              if (rP.ok) {
                logLine("pattern replay " + e8 + " " + tf + ": " + rP.replay.signals + " signal(s), " + rP.replay.none + " none, " + rP.replay.failed + " failed");
                out = { status: 200, body: rP };
              } else {
                out = { status: rP.status || 502, body: { ok: false, error: rP.error || "replay failed" } };
              }
            }
          } else if (url.pathname === "/api/pattern/run") {
            let rP;
            try {
              rP = await maybePatternBot(env, nowP, Object.assign({}, patternOpts, { force: true, log: logLine }));
            } catch (e) {
              rP = { ok: false, error: String((e && e.message) || e) };
            }
            if (rP.ok && rP.skipped) {
              out = { status: 200, body: Object.assign({ scan: { scans: 0, failed: 0, skippedScans: 0, due: 0, reason: rP.reason || "skipped" } }, await patternBotState(env, nowP)) };
            } else if (rP.ok) {
              logLine("pattern scan now: " + rP.scans + " scan(s), " + rP.failed + " failed, " + rP.skippedScans + " skipped" + (rP.filtered ? ", " + rP.filtered + " filtered" : ""));
              const scanJ = { scans: rP.scans, failed: rP.failed, skippedScans: rP.skippedScans, due: rP.due || 0 };
              if (rP.filtered) scanJ.filtered = rP.filtered;
              out = { status: 200, body: Object.assign({ scan: scanJ }, await patternBotState(env, nowP)) };
            } else out = { status: 502, body: { ok: false, error: rP.error || "scan failed" } };
          } else {
            // /api/pattern/analyze: one scan of one pair + time frame.
            const e8 = typeof reqBody.e8 === "string" ? reqBody.e8.trim().toUpperCase() : "";
            const tf = patternTf(reqBody.tf == null ? "M15" : reqBody.tf);
            if (!/^[A-Z0-9]{2,12}$/.test(e8)) {
              out = { status: 400, body: { ok: false, error: "Bad request: send { e8: \"GBPUSD\", tf: \"M15\" }." } };
            } else if (!tf) {
              out = { status: 400, body: { ok: false, error: "Bad request: tf must be M15, H1 or H8." } };
            } else {
              const lockKey = e8 + "|" + tf;
              // Manual ANALYZE: the local model when asked (local: true), or while
              // the Gemini quota is out (ai_state.quotaOut). Auto scans stay off then.
              const aiP = await readAiState(env);
              const wantLocal = reqBody.local === true || aiP.quotaOut === true;
              const last = patternLimit.lastByPair.get(lockKey) || 0;
              if (patternLimit.inFlight.has(lockKey)) {
                out = { status: 429, body: { ok: false, error: "busy: scan already running", retryAfter: 3 } };
              } else if (nowP - last < PATTERN_MIN_GAP_SEC) {
                const wait = PATTERN_MIN_GAP_SEC - (nowP - last);
                out = { status: 429, body: { ok: false, error: "busy: try again in " + wait + " s", retryAfter: wait } };
              } else if (patternBudget(nowP) <= 0) {
                out = { status: 429, body: { ok: false, error: "busy: hourly scan limit reached", retryAfter: 60 } };
              } else {
                patternLimit.inFlight.add(lockKey);
                patternLimit.lastByPair.set(lockKey, nowP);
                notePatternCall(nowP);
                const tp0 = Date.now();
                let r;
                try {
                  r = await runPatternScan(env, nowP, e8, Object.assign({}, patternOpts, { tf, local: wantLocal }));
                } catch (e) {
                  r = { ok: false, status: 502, error: String((e && e.message) || e) };
                } finally {
                  patternLimit.inFlight.delete(lockKey);
                }
                const pms = Date.now() - tp0;
                if (r.ok) {
                  const pr = r.result;
                  logLine(
                    "pattern " + e8 + " " + tf + " ok " + pr.bias + (pr.setup ? " \"" + pr.setup + "\"" : "") +
                      (pr.prob != null ? " " + pr.prob + "% (AI " + pr.probAi + (pr.record ? ", record " + pr.record : "") + ")" : "") +
                      " " + pms + " ms" + (String(pr.model || "").indexOf("local:") === 0 ? " [local]" : "")
                  );
                  out = { status: 200, body: pr };
                } else {
                  logLine("pattern " + e8 + " " + tf + " FAIL " + String(r.error || "unknown").slice(0, 120) + " " + pms + " ms");
                  out = { status: r.status || 502, body: { ok: false, error: r.error || "scan failed" } };
                }
              }
            }
          }
        }
        status = out.status;
        res.writeHead(out.status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(out.body));
        return;
      }
      if (url.pathname === "/api/client-log" && req.method === "POST") {
        // Debug log of the widget app (v3.19): loopback only, one "client ..." line in the server log.
        const ra = String((req.socket && req.socket.remoteAddress) || "");
        const loop = ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1";
        const txt = Buffer.from(body || []).toString("utf8").replace(/[\r\n]+/g, " | ").slice(0, 1800);
        if (loop) logLine("client " + txt);
        status = loop ? 200 : 403;
        res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(loop ? { ok: true } : { ok: false, error: "loopback only" }));
        return;
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined || SKIP_REQ_HEADERS.has(k.toLowerCase())) continue;
        try {
          headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
        } catch (_) {}
      }
      // x-btmm-local: 1 marks a call from this phone (loopback only, e.g. the
      // widget app -> POST /api/widget-pairs). Any incoming value is dropped.
      const ra = String((req.socket && req.socket.remoteAddress) || "");
      const loopback = ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1";
      headers.delete("x-btmm-local");
      if (loopback) headers.set("x-btmm-local", "1");
      const request = new Request(url.href, { method: req.method, headers, body: hasBody && body.length ? body : undefined });
      // GET / HEAD are read only and run at once; POST and the other write
      // methods wait for a running tick (and the next tick waits for them).
      const resp = hasBody ? await withStateLock(() => w.fetch(request, env)) : await w.fetch(request, env);
      const ab = await resp.arrayBuffer();
      const outHeaders = {};
      resp.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });
      status = resp.status;
      if (res.writableEnded || res.destroyed) return;
      res.writeHead(resp.status, outHeaders);
      res.end(Buffer.from(ab));
      if (status >= 500) {
        const txt = Buffer.from(ab).toString("utf8").slice(0, 300);
        logLine("WARN " + req.method + " " + url.pathname + " -> " + status + " " + txt);
      } else if (Date.now() - t0 > 5000) {
        logLine("slow " + req.method + " " + url.pathname + " -> " + status + " in " + (Date.now() - t0) + " ms");
      }
    } catch (e) {
      const msg = String((e && e.message) || e);
      health.lastError = msg;
      logLine("ERROR " + req.method + " " + (req.url || "") + ": " + msg);
      if (!res.headersSent) {
        status = 500;
        res.writeHead(500, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      }
      if (!res.writableEnded) res.end(JSON.stringify({ ok: false, error: msg }));
    }
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      try {
        res.destroy(e);
      } catch (_) {}
    });
  });
  server.keepAliveTimeout = 65000;

  function stateSummary(st, tp) {
    const cs = st && st.charts && st.charts.symbols;
    const charts = Array.isArray(cs) ? cs.length : cs && typeof cs === "object" ? Object.keys(cs).length : 0;
    const hs = st && st.h1charts && st.h1charts.symbols;
    const h1Charts = Array.isArray(hs) ? hs.length : hs && typeof hs === "object" ? Object.keys(hs).length : 0;
    const h8s = st && st.h8charts && st.h8charts.symbols;
    const h8Charts = Array.isArray(h8s) ? h8s.length : h8s && typeof h8s === "object" ? Object.keys(h8s).length : 0;
    const ss = st && st.shortcharts && st.shortcharts.symbols;
    const shortCharts = Array.isArray(ss) ? ss.length : ss && typeof ss === "object" ? Object.keys(ss).length : 0;
    return {
      lastRun: st && st.lastRun ? st.lastRun : 0,
      selected: st && Array.isArray(st.selected) ? st.selected.length : 0,
      alerts: st && Array.isArray(st.alerts) ? st.alerts.length : 0,
      trackerEvents: st && st.tracker && Array.isArray(st.tracker.events) ? st.tracker.events.length : 0,
      charts,
      h1Charts,
      h8Charts,
      shortCharts,
      widgetPairs: st && Array.isArray(st.widgetPairs) ? st.widgetPairs.length : 0,
      news: st && st.news && Array.isArray(st.news.events) ? st.news.events.length : 0,
      tradePlan: tp ? tradePlanSummary(tp) : null,
      errors: st && Array.isArray(st.errors) ? st.errors.length : 0,
      trackerErrors: st && st.tracker && Array.isArray(st.tracker.errors) ? st.tracker.errors.length : 0,
      fatal: st && st.fatal ? String(st.fatal) : null,
    };
  }

  // One check = the same code the Worker cron ran (worker.scheduled -> runCheck).
  async function runTick(trigger = "timer") {
    if (health.busy) {
      logLine("tick skipped (" + trigger + "): previous run still busy");
      return { ok: false, skipped: true };
    }
    return withStateLock(() => runTickNow(trigger));
  }

  async function runTickNow(trigger) {
    health.busy = true;
    health.ticks++;
    const t0 = Date.now();
    health.lastTickAt = Math.floor(t0 / 1000);
    let ok = true;
    let err = null;
    try {
      let p = null;
      await w.scheduled({ cron: CRON, scheduledTime: t0 }, env, {
        waitUntil(pr) {
          p = pr;
        },
      });
      if (p) await p;
    } catch (e) {
      ok = false;
      err = String((e && e.message) || e);
      health.lastError = err;
    }
    let sum = null;
    try {
      let tp = null;
      try {
        tp = await readTradePlan(env);
      } catch (_) {}
      sum = stateSummary(await env.ALERTS.get("state", "json"), tp);
    } catch (_) {}
    health.lastTickMs = Date.now() - t0;
    health.lastTickOk = ok && !(sum && sum.fatal);
    health.lastTickErr = err || (sum && sum.fatal ? sum.fatal : null);
    health.busy = false;
    if (!health.lastTickOk) logLine("tick FAILED (" + trigger + ") " + (health.lastTickErr || "unknown") + " " + JSON.stringify(sum || {}));
    else logLine("tick ok (" + trigger + ") " + health.lastTickMs + " ms " + JSON.stringify(sum || {}));
    return { ok: health.lastTickOk, err: health.lastTickErr, ms: health.lastTickMs, state: sum };
  }

  // Daily Asia bias report: due once a local day at/after 03:30 America/New_York
  // (Eastern Time; BTMM_ASIA_TZ / BTMM_ASIA_TIME override), after the Asia range closes at
  // 07:00 UTC. Saves to KV key asia_report (page /asia only, no push). On
  // failure (holiday, no data) it tries again after 30 minutes.
  const asiaTry = { day: "", at: 0, fails: 0 };
  async function maybeAsiaReport(nowArg) {
    const tz = env.BTMM_ASIA_TZ || ASIA_DEFAULT_TZ;
    const at = env.BTMM_ASIA_TIME || ASIA_DEFAULT_TIME;
    const now = nowArg || Math.floor(Date.now() / 1000);
    // No Asia session on Saturday / Sunday (UTC); do not fail or push on weekends.
    if (!tradingDayUtc(now)) return { ok: true, skipped: true, reason: "weekend" };
    let done = null;
    try {
      done = await env.ALERTS.get(ASIA_DONE_KEY, "json");
    } catch (_) {}
    const loc = localDayMinutes(now, tz);
    if (!asiaReportDue(now, { tz, at, lastDay: done && done.day })) return { ok: true, skipped: true, reason: "not due" };
    if (asiaTry.day !== loc.day) {
      asiaTry.day = loc.day;
      asiaTry.at = 0;
      asiaTry.fails = 0;
    }
    if (now - asiaTry.at < 1800) return { ok: true, skipped: true, reason: "retry wait" };
    asiaTry.at = now;
    let r;
    try {
      // Page only: no push (the Pair Chart alerts are the only notifications).
      r = await runAsiaReport(env, now, { tz, at, markDone: true });
    } catch (e) {
      r = { ok: false, err: String((e && e.message) || e) };
    }
    if (r.ok && r.report) {
      asiaTry.fails = 0;
      const ai = r.report.ai && r.report.ai.ok ? "AI " + r.report.model : "rule fallback" + (r.report.ai && r.report.ai.err ? " (" + r.report.ai.err + ")" : "");
      logLine("asia report saved (day " + r.report.day + ", " + r.report.localTime + " " + tz + ", " + r.report.rows.length + " pairs, " + ai + ", partial " + (r.report.partialCount || 0) + ")");
    } else {
      asiaTry.fails++;
      const err = r.err || "unknown";
      logLine("asia report failed (day " + loc.day + ", try " + asiaTry.fails + "): " + err);
    }
    return r;
  }

  // End-of-day grade: once a local day at/after BTMM_ASIA_GRADE_TIME (default
  // 15:00 America/New_York, after the New York session) grade today's Asia report
  // against the real price action (did the sell calls reach the Asia low first,
  // which structure appeared). No push: the grade is saved in the report and
  // feeds the next day's AI brief (14-day scorecard).
  const gradeTry = { day: "", at: 0 };
  async function maybeAsiaGrade(nowArg) {
    const tz = env.BTMM_ASIA_TZ || ASIA_DEFAULT_TZ;
    const at = env.BTMM_ASIA_GRADE_TIME || ASIA_GRADE_DEFAULT_TIME;
    const now = nowArg || Math.floor(Date.now() / 1000);
    if (!tradingDayUtc(now)) return { ok: true, skipped: true, reason: "weekend" };
    let done = null;
    try {
      done = await env.ALERTS.get(ASIA_GRADE_KEY, "json");
    } catch (_) {}
    const loc = localDayMinutes(now, tz);
    if (!asiaGradeDue(now, { tz, at, lastDay: done && done.day })) return { ok: true, skipped: true, reason: "not due" };
    let rep = null;
    try {
      rep = await env.ALERTS.get("asia_report", "json");
    } catch (_) {}
    if (!rep || rep.dayUtc !== dateOf(now)) return { ok: true, skipped: true, reason: "no report today" };
    if (gradeTry.day !== loc.day) {
      gradeTry.day = loc.day;
      gradeTry.at = 0;
    }
    if (now - gradeTry.at < 1800) return { ok: true, skipped: true, reason: "retry wait" };
    gradeTry.at = now;
    let r;
    try {
      r = await gradeAsiaReport(env, now, { tz, at, markDone: true });
    } catch (e) {
      r = { ok: false, err: String((e && e.message) || e) };
    }
    if (r.ok && r.report) {
      if (r.skipped) logLine("asia grade skipped (day " + r.report.day + "): " + r.reason);
      else logLine("asia grade saved (day " + r.report.day + ", " + r.report.grade.worked + "/" + r.report.grade.calls + " sell calls reached the Asia low first, " + JSON.stringify(r.report.grade.structures) + ")");
    } else {
      logLine("asia grade failed (day " + loc.day + "): " + (r.err || "unknown"));
    }
    return r;
  }

  function sleep(ms) {
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      wake = () => {
        clearTimeout(t);
        resolve();
      };
    });
  }

  // Trade Plan widget: sync the active E8 account (balance, open positions,
  // closed orders) every 10 minutes into KV key tradePlan. Read only: no
  // orders. syncTradePlan skips when the last sync is younger than 10 min.
  async function maybeTradePlan(nowArg) {
    const now = nowArg || Math.floor(Date.now() / 1000);
    let r;
    try {
      r = await syncTradePlan(env, now, e8Call, {});
    } catch (e) {
      r = { ok: false, err: String((e && e.message) || e) };
    }
    if (!r.skipped) {
      if (r.ok && r.view) {
        logLine("trade plan sync ok (" + (r.calls || 0) + " E8 calls, step " + r.view.step + "/" + r.view.steps + ", " + r.view.stats.count + " closed, " + r.view.openCount + " open)");
      } else {
        logLine("trade plan sync FAILED: " + (r.err || "unknown"));
      }
    }
    return r;
  }

  // Pattern Agent self-taught loop and bot: every tick grades the saved scans
  // with the real candles of their time frame; one Gemini "coach" review runs
  // on Sunday after 10:00 UTC when at least 5 new scans were graded; then the
  // bot scans the pairs of the Pattern Agent widgets once per closed candle on
  // each enabled time frame (M15, H1, H8) (see pattern_agent.mjs).
  async function maybePattern(nowArg) {
    const now = nowArg || Math.floor(Date.now() / 1000);
    let r;
    try {
      r = await maybePatternReview(env, now, patternOpts);
    } catch (e) {
      r = { ok: false, error: String((e && e.message) || e) };
    }
    if (r && r.ok && !r.skipped) logLine("pattern review saved (" + r.doc.lessons.length + " lessons, based on " + r.doc.basedOn + " graded scans)");
    else if (r && r.ok && r.changed) logLine("pattern grade: " + r.changed + " scan(s) updated, " + (r.graded || 0) + " graded");
    else if (r && !r.ok) logLine("pattern review failed: " + (r.error || "unknown"));
    let b = null;
    try {
      b = await maybePatternBot(env, now, Object.assign({}, patternOpts, { log: logLine }));
    } catch (e) {
      b = { ok: false, error: String((e && e.message) || e) };
    }
    if (b && b.ok && b.probed) {
      logLine(b.probeOk ? "pattern bot: Gemini is back (probe ok)" : "pattern bot: Gemini probe failed (still quota out)");
    } else if (b && b.ok && (b.scans || b.failed || b.skippedScans || b.filtered)) {
      logLine("pattern bot: " + b.scans + " scan(s)" + (b.filtered ? ", " + b.filtered + " filtered (local filter)" : "") + ", " + b.failed + " failed" + (b.skippedScans ? ", " + b.skippedScans + " skipped (hour limit)" : ""));
    } else if (b && !b.ok) logLine("pattern bot failed: " + (b.error || "unknown"));
    return { review: r, bot: b };
  }

  // Timer aligned to even UTC minutes (00:00, 00:02, ...), like the old cron.
  async function tickerLoop() {
    let delay = TICK_START_DELAY_MS;
    while (!stopped) {
      await sleep(delay);
      if (stopped) break;
      await runTick("timer");
      if (stopped) break;
      try {
        await withStateLock(() => maybeAsiaReport());
      } catch (e) {
        logLine("asia report error: " + String((e && e.message) || e));
      }
      if (stopped) break;
      try {
        await withStateLock(() => maybeAsiaGrade());
      } catch (e) {
        logLine("asia grade error: " + String((e && e.message) || e));
      }
      if (stopped) break;
      try {
        await withStateLock(() => maybeTradePlan());
      } catch (e) {
        logLine("trade plan error: " + String((e && e.message) || e));
      }
      if (stopped) break;
      try {
        await withStateLock(() => maybePattern());
      } catch (e) {
        logLine("pattern error: " + String((e && e.message) || e));
      }
      if (stopped) break;
      const now = Date.now();
      delay = PERIOD_MS - (now % PERIOD_MS);
      if (delay < 2000) delay += PERIOD_MS;
    }
  }

  function start(portArg, host = "0.0.0.0") {
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(portArg, host, () => {
        server.removeListener("error", reject);
        logLine("listening on http://" + host + ":" + portArg + " (worker code v" + SERVER_VERSION + ")");
        if (tickenabled) tickerLoop().catch((e) => logLine("ticker stopped: " + String((e && e.message) || e)));
        resolve(server.address());
      });
    });
  }

  async function close() {
    stopped = true;
    if (wake) wake();
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, env, health, runTick, maybeAsiaReport, maybeAsiaGrade, maybeTradePlan, maybePattern, start, close, stateSummary, logLine };
}

// ---------- main ----------

async function main() {
  const argv = process.argv.slice(2);
  const once = argv.includes("--once");
  const dir = process.env.BTMM_SERVER_DIR || path.join(os.homedir(), "btmmhack-server");
  const port = Number(process.env.BTMM_PORT || DEFAULT_PORT) || DEFAULT_PORT;
  const host = process.env.BTMM_HOST || "0.0.0.0";
  const env = buildEnv(dir);
  const missing = SECRET_NAMES.filter((k) => !env[k]);
  const log = (m) => console.log(m);
  if (missing.length) {
    // Do not name values; E8 works without the others, but say what is missing.
    log("warning: missing secrets: " + missing.join(", "));
  }
  const app = createApp({ env, kvFile: path.join(dir, "kv.json"), log, port, tickenabled: !once });

  if (once) {
    const r = await app.runTick("once");
    console.log(JSON.stringify({ ok: r.ok, ms: r.ms, err: r.err || null, state: r.state || null }));
    process.exit(r.ok ? 0 : 1);
  }

  process.on("SIGTERM", () => {
    log("SIGTERM: stop");
    app.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
  process.on("SIGINT", () => {
    app.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
  process.on("unhandledRejection", (e) => log("unhandledRejection: " + String((e && e.stack) || e)));
  process.on("uncaughtException", (e) => {
    log("uncaughtException: " + String((e && e.stack) || e));
    process.exit(1);
  });

  await app.start(port, host);
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((e) => {
    console.log("fatal: " + String((e && e.stack) || e));
    process.exit(1);
  });
}
