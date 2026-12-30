// Local tests for the OFF / ON kill switch (TODO item 14): kill_switch.mjs,
// the AI gates (pattern_agent, ai_desk, asia_report, local_ai), the worker
// routes (/api/kill-switch, /api/status, 409 on the alert switch routes) and
// the phone server loopback routes (pattern run / analyze, desk ask).
// No network, no AI calls: every fetch is a fake or never reached.
// Run: node alerts/kill-switch-test.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import worker from "./worker.mjs";
import { createApp } from "./phone_server.mjs";
import { KILL_KEY, KILL_MSG, KILL_AI_ERR, normKill, readKillSwitch, setKillSwitch, killStateView } from "./kill_switch.mjs";
import { maybePatternBot, maybePatternReview, runPatternReview, runPatternScan, runPatternAgent, runPatternReplay, patternBotState } from "./pattern_agent.mjs";
import { maybeDeskTick, deskAsk, deskState } from "./ai_desk.mjs";
import { runAsiaReport } from "./asia_report.mjs";
import { runLocalJob, localJobBusy } from "./local_ai.mjs";

let failed = 0;
let passed = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  else passed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
function ok(name, cond) {
  if (!cond) failed++;
  else passed++;
  console.log((cond ? "PASS " : "FAIL ") + name);
}

function memKV(init = {}) {
  const m = new Map();
  for (const k of Object.keys(init)) m.set(k, JSON.stringify(init[k]));
  return {
    m,
    raw(k) {
      return m.has(k) ? JSON.parse(m.get(k)) : undefined;
    },
    async get(k, type) {
      if (!m.has(k)) return null;
      const raw = m.get(k);
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(k, v) {
      m.set(k, String(v));
    },
  };
}

const NOW = 1798200000; // 2026-12-26 ~ fixed test time
const SW_ON = { week: true, month: true, asia: true };
const SW_OFF = { week: false, month: false, asia: false };

async function main() {
  // ---------- 1. normKill / readKillSwitch ----------
  eq("normKill: null -> off false", normKill(null), { v: 1, off: false, at: 0, onAt: 0, snapshot: null });
  eq("normKill: bad string -> off false", normKill("x").off, false);
  eq("normKill: off true keeps snapshot", normKill({ off: true, at: 10, snapshot: { switches: { week: true, month: false }, alertsOff: { off: false, at: 0 } } }).snapshot, { switches: { week: true, month: false, asia: true }, alertsOff: { off: false, at: 0 } });
  eq("normKill: off false drops snapshot", normKill({ off: false, snapshot: { switches: SW_ON } }).snapshot, null);
  eq("readKillSwitch: missing env -> off false", (await readKillSwitch({})).off, false);
  eq("readKillSwitch: empty KV -> off false", (await readKillSwitch({ ALERTS: memKV() })).off, false);

  // ---------- 2. setKillSwitch OFF -> snapshot -> ON restore ----------
  {
    const kv = memKV({
      alerts_switches: { week: true, month: false, asia: true },
      alerts_off: { off: false, at: 0 },
      pattern_bot: { settings: { aiMode: "auto", localAuto: false }, pairs: ["NSDQ", "BTCUSD"] },
    });
    const env = { ALERTS: kv };
    const logs = [];
    let stops = 0;
    const r1 = await setKillSwitch(env, 1000, true, { stopLocalServer: async () => { stops++; }, log: (t) => logs.push(t) });
    eq("OFF: changed true, doc off", [r1.ok, r1.changed, r1.doc.off, r1.doc.at, r1.doc.onAt], [true, true, true, 1000, 0]);
    eq("OFF: snapshot = prior switch mix + alerts_off", kv.raw(KILL_KEY).snapshot, { switches: { week: true, month: false, asia: true }, alertsOff: { off: false, at: 0 } });
    eq("OFF: alerts_switches all false", kv.raw("alerts_switches"), SW_OFF);
    eq("OFF: legacy alerts_off off at now", kv.raw("alerts_off"), { off: true, at: 1000 });
    eq("OFF: stopLocalServer called once", stops, 1);
    ok("OFF: log line", logs.length === 1 && logs[0].indexOf("kill switch: OFF (alerts 2/3 -> 0/3, snapshot saved, local job stopped)") === 0);

    // second OFF: no-op, first snapshot kept
    const r2 = await setKillSwitch(env, 2000, true, { stopLocalServer: async () => { stops++; }, log: (t) => logs.push(t) });
    eq("OFF again: changed false, at kept", [r2.changed, r2.doc.at, kv.raw(KILL_KEY).at], [false, 1000, 1000]);
    eq("OFF again: no second stop, no log", [stops, logs.length], [1, 1]);

    // view while OFF
    const viewOff = await killStateView(env, 1500, { localBusy: true });
    eq("view OFF: flags", [viewOff.ok, viewOff.off, viewOff.at, viewOff.onAt, viewOff.paused], [true, true, 1000, 0, undefined]);
    eq("view OFF: alerts on 0", viewOff.alerts, { week: false, month: false, asia: false, on: 0 });
    eq("view OFF: pattern", viewOff.pattern, { pairs: 2, aiMode: "auto", localAuto: false, auto: true, paused: true });
    eq("view OFF: local busy passed in", viewOff.local, { busy: true });

    // ON: restore exactly
    const logsOn = [];
    const r3 = await setKillSwitch(env, 3000, false, { log: (t) => logsOn.push(t) });
    eq("ON: changed true, doc cleared", [r3.ok, r3.changed, r3.doc.off, r3.doc.at, r3.doc.onAt, r3.doc.snapshot], [true, true, false, 0, 3000, null]);
    eq("ON: switch mix restored", kv.raw("alerts_switches"), { week: true, month: false, asia: true });
    eq("ON: legacy alerts_off restored", kv.raw("alerts_off"), { off: false, at: 0 });
    eq("ON: kill doc in KV", kv.raw(KILL_KEY), { v: 1, off: false, at: 0, onAt: 3000, snapshot: null });
    eq("ON: log line", logsOn, ["kill switch: ON (alerts restored 2/3)"]);
    eq("ON again: changed false", (await setKillSwitch(env, 4000, false)).changed, false);
    const viewOn = await killStateView(env, 3500, {});
    eq("view ON: alerts on 2, paused false", [viewOn.off, viewOn.alerts.on, viewOn.pattern.paused, viewOn.local.busy, viewOn.onAt], [false, 2, false, false, 3000]);
  }

  // ---------- 3. stopLocalServer error never fails OFF ----------
  {
    const kv = memKV();
    const logs = [];
    const r = await setKillSwitch({ ALERTS: kv }, 500, true, { stopLocalServer: async () => { throw new Error("boom"); }, log: (t) => logs.push(t) });
    eq("OFF with stop error: still changed", [r.ok, r.changed, kv.raw("alerts_switches")], [true, true, SW_OFF]);
    ok("OFF with stop error: log shows error", logs[0].indexOf("stop error: boom") > 0);
  }

  // ---------- 4. ON without snapshot -> all on; legacy fallback snapshot ----------
  {
    const kv = memKV({ [KILL_KEY]: { v: 1, off: true, at: 100, onAt: 0, snapshot: null }, alerts_switches: SW_OFF, alerts_off: { off: true, at: 100 } });
    const r = await setKillSwitch({ ALERTS: kv }, 200, false);
    eq("ON no snapshot: all on, legacy off cleared", [r.changed, kv.raw("alerts_switches"), kv.raw("alerts_off")], [true, SW_ON, { off: false, at: 0 }]);
  }
  {
    // no alerts_switches key, legacy alerts_off off -> snapshot all false -> restored as all false
    const kv = memKV({ alerts_off: { off: true, at: 50 } });
    const env = { ALERTS: kv };
    const r1 = await setKillSwitch(env, 100, true);
    eq("legacy OFF: snapshot all false + legacy doc", kv.raw(KILL_KEY).snapshot, { switches: SW_OFF, alertsOff: { off: true, at: 50 } });
    eq("legacy OFF: wrote switches all false", [r1.changed, kv.raw("alerts_switches")], [true, SW_OFF]);
    await setKillSwitch(env, 200, false);
    eq("legacy ON: all false restored, legacy off kept", [kv.raw("alerts_switches"), kv.raw("alerts_off")], [SW_OFF, { off: true, at: 50 }]);
  }

  // ---------- 5. view: pattern.auto rule + local busy ----------
  {
    const mk = async (bot, busy) => killStateView({ ALERTS: memKV(bot === undefined ? {} : { pattern_bot: bot }) }, NOW, { localBusy: busy });
    eq("auto rule: no pairs -> auto false", (await mk(undefined)).pattern, { pairs: 0, aiMode: "auto", localAuto: false, auto: false, paused: false });
    eq("auto rule: local mode without slow local -> auto false", (await mk({ pairs: ["NSDQ"], settings: { aiMode: "local", localAuto: false } })).pattern, { pairs: 1, aiMode: "local", localAuto: false, auto: false, paused: false });
    eq("auto rule: local mode with slow local -> auto true", (await mk({ pairs: ["NSDQ"], settings: { aiMode: "local", localAuto: true } })).pattern.auto, true);
    eq("auto rule: gemini mode -> auto true", (await mk({ pairs: ["NSDQ"], settings: { aiMode: "gemini" } })).pattern, { pairs: 1, aiMode: "gemini", localAuto: false, auto: true, paused: false });
    eq("auto rule: auto mode -> auto true", (await mk({ pairs: ["NSDQ"], settings: { aiMode: "auto" } }, true)).pattern.auto, true);
    eq("view: local busy true", (await mk(undefined, true)).local.busy, true);
    eq("view: bad pattern_bot -> defaults", (await mk("junk")).pattern, { pairs: 0, aiMode: "auto", localAuto: false, auto: false, paused: false });
  }

  // ---------- 6. gates while OFF ----------
  {
    const kv = memKV({
      alerts_switches: { week: true, month: true, asia: true },
      alerts_off: { off: false, at: 0 },
      [KILL_KEY]: { v: 1, off: true, at: 900, onAt: 0, snapshot: { switches: SW_ON, alertsOff: { off: false, at: 0 } } },
      pattern_bot: { settings: { tfs: { M15: true, H1: true, H8: true }, side: "SHORT", localFilter: true, aiMode: "auto", localAuto: true }, pairs: ["NSDQ"] },
    });
    const envOff = { ALERTS: kv, GEMINI_API_KEY: "test-key" };
    let fetchCalls = 0;
    const noFetch = () => { fetchCalls++; throw new Error("AI fetch must not run while OFF"); };
    let startCalls = 0;

    const b1 = await maybePatternBot(envOff, NOW, { fetchImpl: noFetch, force: true });
    eq("gate patternBotPass (force): skipped kill switch OFF", [b1.ok, b1.skipped, b1.reason, b1.scans, b1.failed], [true, true, "kill switch OFF", 0, 0]);
    const b2 = await maybePatternBot(envOff, NOW, { fetchImpl: noFetch });
    eq("gate patternBotPass (auto): skipped kill switch OFF", [b2.ok, b2.skipped, b2.reason], [true, true, "kill switch OFF"]);

    const mv = await maybePatternReview(envOff, NOW, { fetchImpl: noFetch });
    eq("gate maybePatternReview: skipped, no grading", mv, { ok: true, skipped: true, reason: "kill switch OFF", changed: 0, graded: 0, newGraded: 0 });

    const rv = await runPatternReview(envOff, NOW, { fetchImpl: noFetch });
    eq("gate runPatternReview: AI paused error", [rv.ok, rv.error], [false, KILL_AI_ERR]);

    const s1 = await runPatternScan(envOff, NOW, "NSDQ", { tf: "M15", fetchImpl: noFetch });
    eq("gate runPatternScan: 409 KILL_MSG", [s1.ok, s1.status, s1.error], [false, 409, KILL_MSG]);
    const s2 = await runPatternAgent(envOff, NOW, "NSDQ", { tf: "M15", fetchImpl: noFetch });
    eq("gate runPatternAgent: 409 KILL_MSG", [s2.ok, s2.status, s2.error], [false, 409, KILL_MSG]);
    const s3 = await runPatternReplay(envOff, NOW, "NSDQ", { tf: "M15", fetchImpl: noFetch });
    eq("gate runPatternReplay: 409 KILL_MSG", [s3.ok, s3.status, s3.error], [false, 409, KILL_MSG]);
    const s4 = await runPatternScan(envOff, NOW, "NSDQ", { tf: "XX", fetchImpl: noFetch });
    eq("gate: bad tf still 400 first", [s4.ok, s4.status], [false, 400]);

    const dt = await maybeDeskTick(envOff, NOW, { log: () => {} });
    eq("gate maybeDeskTick: skipped kill switch OFF", [dt.ok, dt.skipped, dt.reason], [true, true, "kill switch OFF"]);
    const da = await deskAsk(envOff, NOW, { q: "What changed?" }, { fetchImpl: noFetch });
    eq("gate deskAsk: 409 KILL_MSG", [da.ok, da.status, da.error], [false, 409, KILL_MSG]);
    const da2 = await deskAsk(envOff, NOW, { mode: "chart" }, { fetchImpl: noFetch });
    eq("gate deskAsk (chart): 409 KILL_MSG", [da2.ok, da2.status, da2.error], [false, 409, KILL_MSG]);
    const da3 = await deskAsk(envOff, NOW, { q: "" }, { fetchImpl: noFetch });
    eq("gate deskAsk: empty q still 400 first", [da3.ok, da3.status], [false, 400]);

    const ar = await runAsiaReport(envOff, NOW, { fetchImpl: noFetch });
    eq("gate runAsiaReport: AI paused error", [ar.ok, ar.err], [false, KILL_AI_ERR]);

    const lj = await runLocalJob(envOff, NOW, "sys", "user", { startServer: () => { startCalls++; }, fetchImpl: noFetch, memAvailable: () => 4000 });
    eq("gate runLocalJob: AI paused error, no start, not busy", [lj.ok, lj.error, startCalls, localJobBusy()], [false, KILL_AI_ERR, 0, false]);

    eq("gates OFF: zero AI fetch calls", fetchCalls, 0);

    const pb = await patternBotState(envOff, NOW);
    eq("patternBotState carries kill", pb.kill, { off: true, at: 900, onAt: 0 });
    const ds = await deskState(envOff, NOW);
    eq("deskState carries kill", ds.kill, { off: true, at: 900 });

    // ON -> the gates open again (no AI call needed: earlier errors show the gate passed)
    await setKillSwitch(envOff, 950, false);
    const b3 = await maybePatternBot(envOff, NOW, {});
    ok("after ON: patternBotPass runs again (not kill switch OFF)", b3.ok === true && b3.reason !== "kill switch OFF");
    const mv2 = await maybePatternReview(envOff, NOW, {});
    ok("after ON: maybePatternReview runs again (not kill switch OFF)", mv2.ok === true && mv2.reason !== "kill switch OFF");
    const da4 = await deskAsk(envOff, NOW, { q: "" });
    eq("after ON: deskAsk reaches the body check (400)", [da4.ok, da4.status], [false, 400]);
    const ar2 = await runAsiaReport(envOff, NOW);
    eq("after ON: runAsiaReport reaches the state check", [ar2.ok, ar2.err], [false, "no state yet"]);
    const lj2 = await runLocalJob(envOff, NOW, "sys", "user", { memAvailable: () => 100 });
    ok("after ON: runLocalJob reaches the memory guard", lj2.ok === false && lj2.error !== KILL_AI_ERR && lj2.error.indexOf("not enough free memory") > 0);
    ok("after ON: local job not busy", localJobBusy() === false);
    eq("after ON: patternBotState kill off", (await patternBotState(envOff, NOW)).kill, { off: false, at: 0, onAt: 950 });
    eq("after ON: deskState kill off", (await deskState(envOff, NOW)).kill, { off: false, at: 0 });
  }

  // ---------- 7. worker routes ----------
  {
    const kv = memKV({
      alerts_switches: { week: true, month: false, asia: true },
      alerts_off: { off: false, at: 0 },
      pattern_bot: { settings: { aiMode: "auto", localAuto: false }, pairs: ["NSDQ", "BTCUSD"] },
    });
    const env = { ALERTS: kv, UI_KEY: "ui-secret" };
    const call = async (pathname, method = "GET", body = null, headers = {}) => {
      const init = { method, headers: Object.assign({}, headers) };
      if (body !== null) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const r = await worker.fetch(new Request("http://phone.test" + pathname, init), env);
      let j = null;
      try {
        j = await r.json();
      } catch (_) {}
      return { status: r.status, body: j };
    };
    const LOCAL = { "x-btmm-local": "1" };
    const KEY = { "x-ui-key": "ui-secret" };

    let r = await call("/api/kill-switch");
    eq("GET /api/kill-switch: shape ON", [r.status, r.body.ok, r.body.v, r.body.off, r.body.at, r.body.alerts, r.body.pattern.pairs, r.body.pattern.paused, r.body.local.busy], [200, true, 1, false, 0, { week: true, month: false, asia: true, on: 2 }, 2, false, false]);

    r = await call("/api/kill-switch", "POST", { off: true }, KEY);
    eq("POST /api/kill-switch: x-ui-key only -> 403", [r.status, r.body.ok], [403, false]);
    r = await call("/api/kill-switch", "POST", { off: true });
    eq("POST /api/kill-switch: no header -> 403", r.status, 403);
    r = await call("/api/kill-switch", "POST", {}, LOCAL);
    eq("POST /api/kill-switch: bad body -> 400", [r.status, r.body.ok], [400, false]);
    r = await call("/api/kill-switch", "POST", { off: "yes" }, LOCAL);
    eq("POST /api/kill-switch: non-bool off -> 400", r.status, 400);

    r = await call("/api/kill-switch", "POST", { off: true }, LOCAL);
    eq("POST OFF (loopback): 200 view OFF", [r.status, r.body.ok, r.body.changed, r.body.off, r.body.at > 0, r.body.alerts.on, r.body.pattern.paused], [200, true, true, true, true, 0, true]);
    eq("POST OFF: snapshot saved", kv.raw(KILL_KEY).snapshot, { switches: { week: true, month: false, asia: true }, alertsOff: { off: false, at: 0 } });
    eq("POST OFF: KV switches all false", [kv.raw("alerts_switches"), kv.raw("alerts_off").off], [SW_OFF, true]);
    const at1 = kv.raw(KILL_KEY).at;
    r = await call("/api/kill-switch", "POST", { off: true }, LOCAL);
    eq("POST OFF again: changed false, first snapshot kept", [r.status, r.body.changed, r.body.off, kv.raw(KILL_KEY).at, kv.raw(KILL_KEY).snapshot.switches], [200, false, true, at1, { week: true, month: false, asia: true }]);

    r = await call("/api/status");
    eq("GET /api/status while OFF: killOff, killAt, alertsOff", [r.status, r.body.killOff, r.body.killAt, r.body.alertsOff, r.body.switches], [200, true, at1, true, SW_OFF]);

    r = await call("/api/alert-switches", "POST", { week: true }, KEY);
    eq("POST /api/alert-switches while OFF (key): 409 KILL_MSG", [r.status, r.body.ok, r.body.error], [409, false, KILL_MSG]);
    r = await call("/api/alert-switches", "POST", { week: true }, LOCAL);
    eq("POST /api/alert-switches while OFF (loopback): 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);
    r = await call("/api/alerts-off", "POST", { off: false }, KEY);
    eq("POST /api/alerts-off while OFF: 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);
    eq("alert switch routes while OFF: KV untouched", kv.raw("alerts_switches"), SW_OFF);

    r = await call("/api/kill-switch", "POST", { off: false }, LOCAL);
    eq("POST ON (loopback): 200 restored mix", [r.status, r.body.ok, r.body.changed, r.body.off, r.body.at, r.body.onAt > 0, r.body.alerts], [200, true, true, false, 0, true, { week: true, month: false, asia: true, on: 2 }]);
    eq("POST ON: KV restored", [kv.raw("alerts_switches"), kv.raw("alerts_off"), kv.raw(KILL_KEY).off, kv.raw(KILL_KEY).snapshot], [{ week: true, month: false, asia: true }, { off: false, at: 0 }, false, null]);
    r = await call("/api/kill-switch", "POST", { off: false }, LOCAL);
    eq("POST ON again: changed false", [r.status, r.body.changed], [200, false]);
    r = await call("/api/status");
    eq("GET /api/status after ON: killOff false", [r.body.killOff, r.body.killAt, r.body.alertsOff, r.body.switches], [false, 0, false, { week: true, month: false, asia: true }]);
    r = await call("/api/alert-switches", "POST", { month: true }, KEY);
    eq("POST /api/alert-switches after ON: 200", [r.status, r.body.ok, r.body.switches], [200, true, SW_ON]);
  }
  {
    // OFF without a snapshot in KV -> ON gives all three alerts on
    const kv = memKV({ [KILL_KEY]: { v: 1, off: true, at: 10, onAt: 0, snapshot: null }, alerts_switches: SW_OFF, alerts_off: { off: true, at: 10 } });
    const r = await worker.fetch(new Request("http://phone.test/api/kill-switch", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: JSON.stringify({ off: false }) }), { ALERTS: kv });
    const j = await r.json();
    eq("POST ON without snapshot: all on", [r.status, j.alerts], [200, { week: true, month: true, asia: true, on: 3 }]);
  }

  // ---------- 8. phone server loopback routes + pages ----------
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-kill-"));
  const kvFile = path.join(TMP, "kv.json");
  fs.writeFileSync(kvFile, JSON.stringify({
    state: JSON.stringify({ v: 1, weekStart: 0, selected: [], symbols: {}, alerts: [], errors: [], lastRun: NOW }),
    alerts_off: JSON.stringify({ off: false, at: 0 }),
  }));
  let app = null;
  try {
    app = createApp({ worker, env: { UI_KEY: "ui-secret" }, kvFile, tickenabled: false, log: () => {} });
    const a = await app.start(0, "127.0.0.1");
    const base = "http://127.0.0.1:" + a.port;
    const call = async (pathname, method = "GET", body = null, headers = {}) => {
      const init = { method, headers: Object.assign({}, headers) };
      if (body !== null) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const r = await fetch(base + pathname, init);
      const text = await r.text();
      let j = null;
      try {
        j = JSON.parse(text);
      } catch (_) {}
      return { status: r.status, body: j, text, type: r.headers.get("content-type") || "" };
    };
    const KEY = { "x-ui-key": "ui-secret" };

    // pages carry the OFF banner code + disabled switches (static text in the page JS)
    let r = await call("/pattern");
    ok("page /pattern: redirects to the MM Cycle Guide page", r.status === 200 && /MM Cycle Guide/.test(r.text));
    r = await call("/desk");
    ok("page /desk: kill banner text + s.kill", r.status === 200 && r.text.includes("Kill switch is OFF: the desk and all AI work are paused. Turn it ON on the home screen widget.") && r.text.includes("s.kill && s.kill.off"));
    r = await call("/");
    ok("page /: swCap caption + killOff disable", r.status === 200 && r.text.includes('id="swCap"') && r.text.includes("Kill switch is OFF (home screen widget)") && r.text.includes("swBusy || killOff"));

    r = await call("/api/kill-switch");
    eq("loopback GET /api/kill-switch: ON 3/3", [r.status, r.body.ok, r.body.off, r.body.alerts.on], [200, true, false, 3]);

    // OFF from the phone itself (loopback: no header needed, phone_server sets x-btmm-local)
    r = await call("/api/kill-switch", "POST", { off: true });
    eq("loopback POST OFF: 200, switches all off", [r.status, r.body.ok, r.body.off, r.body.alerts.on, r.body.pattern.paused], [200, true, true, 0, true]);

    r = await call("/api/status");
    eq("loopback /api/status while OFF", [r.body.killOff, r.body.killAt > 0, r.body.alertsOff, r.body.alertsOffAt > 0], [true, true, true, true]);
    r = await call("/api/pattern/bot");
    eq("loopback /api/pattern/bot: kill off", [r.status, r.body.kill], [200, { off: true, at: r.body.kill.at, onAt: 0 }]);
    r = await call("/api/desk/state");
    eq("loopback /api/desk/state: kill off", [r.status, r.body.kill], [200, { off: true, at: r.body.kill.at }]);

    r = await call("/api/pattern/run", "POST", {});
    eq("loopback POST /api/pattern/run while OFF: 409 KILL_MSG", [r.status, r.body.ok, r.body.error], [409, false, KILL_MSG]);
    r = await call("/api/pattern/analyze", "POST", { e8: "GBPUSD", tf: "M15" });
    eq("loopback POST /api/pattern/analyze while OFF: 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);
    r = await call("/api/pattern/replay", "POST", { e8: "GBPUSD", tf: "M15" });
    eq("loopback POST /api/pattern/replay while OFF: 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);
    r = await call("/api/desk/ask", "POST", { q: "What changed?" });
    eq("loopback POST /api/desk/ask while OFF: 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);
    r = await call("/api/asia-report/run", "POST", {}, KEY);
    eq("loopback POST /api/asia-report/run while OFF: 422 AI paused", [r.status, r.body.ok, r.body.error], [422, false, KILL_AI_ERR]);
    r = await call("/api/alert-switches", "POST", { week: true }, KEY);
    eq("loopback POST /api/alert-switches while OFF: 409 KILL_MSG", [r.status, r.body.error], [409, KILL_MSG]);

    // ON again: routes work as before
    r = await call("/api/kill-switch", "POST", { off: false });
    eq("loopback POST ON: 200, alerts back 3/3", [r.status, r.body.ok, r.body.off, r.body.alerts.on], [200, true, false, 3]);
    r = await call("/api/pattern/run", "POST", {});
    eq("loopback POST /api/pattern/run after ON: 200 (no pairs skipped)", [r.status, r.body.ok, r.body.scan && r.body.scan.reason], [200, true, "no pairs"]);
    r = await call("/api/pattern/analyze", "POST", { e8: "GBPUSD", tf: "M15" });
    eq("loopback POST /api/pattern/analyze after ON: reaches the chart check (503, not 409)", [r.status, r.body.ok, r.body.error], [503, false, "no M15 chart for GBPUSD yet"]);
    r = await call("/api/desk/ask", "POST", { q: "" });
    eq("loopback POST /api/desk/ask after ON: reaches the body check (400, not 409)", [r.status, r.body.ok, r.body.error], [400, false, "Bad request: q is empty."]);
    r = await call("/api/desk/state");
    eq("loopback /api/desk/state after ON: kill off false", [r.body.kill.off, r.body.kill.at], [false, 0]);
    r = await call("/api/alert-switches", "POST", { week: true }, KEY);
    eq("loopback POST /api/alert-switches after ON: 200", [r.status, r.body.ok], [200, true]);
  } finally {
    try {
      if (app && typeof app.close === "function") await app.close();
    } catch (_) {}
    try {
      fs.rmSync(TMP, { recursive: true, force: true });
    } catch (_) {}
  }

  console.log((failed ? "FAILED " : "OK ") + passed + " passed, " + failed + " failed");
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error("CRASH", e);
  process.exit(1);
});
