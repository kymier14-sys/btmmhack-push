// Local tests for the Master Pattern alerts (master_pattern.mjs, TODO
// item 6): the detect() port (same synthetic contraction as the Java test),
// the two alert kinds (box confirmed, back at the sensitive level), the
// watch-list runner state, the alert texts, the phone client text and the
// worker mute rules. No network.
// Run: node alerts/master-pattern-test.mjs
import {
  detect,
  etHHMM,
  runMasterPatternAlerts,
  emptyMasterPatternAlerts,
  MP_MAX_AGE_SEC,
  MP_KINDS,
} from "./master_pattern.mjs";
import { alertTitle, alertBody } from "./termux-client.mjs";
import { runCheck, weekStartOf } from "./worker.mjs";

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
function near(a, b, eps = 1e-9) {
  return Number.isFinite(a) && Math.abs(a - b) <= eps;
}

// Same synthetic GBP/USD story as MasterPatternJvmTest.java (bars 0..24, H1):
// swing high bar 4 (1.1060), swing low bar 8 (1.0980), lower swing high bar 12
// (1.1050), higher swing low bar 16 (1.0985) => contraction box bars 4-16,
// high 1.1060, low 1.0980, centre 1.1020. Leg 1 = bar 20 low 1.0960 (wide bar,
// not a swing); leg 2 = bar 24 high 1.1080 => confirmed.
const T0 = Date.UTC(2026, 11, 23, 10, 0, 0) / 1000; // 2026-12-23 10:00 UTC (05:00 ET)
const BASE = 1.1;
const at = (i, step = 3600) => T0 + i * step;
const c = (i, o, h, l, cl, step = 3600) => [at(i, step), o, h, l, cl];
const base = (i, step = 3600) => c(i, BASE, BASE + 0.0005, BASE - 0.0005, BASE, step);
function confirmedRows(step = 3600) {
  const rows = [];
  for (let i = 0; i < 25; i++) rows.push(base(i, step));
  rows[4] = c(4, 1.1, 1.106, 1.1, 1.1005, step);
  rows[8] = c(8, 1.1, 1.1, 1.098, 1.099, step);
  rows[12] = c(12, 1.1, 1.105, 1.1002, 1.1005, step);
  rows[16] = c(16, 1.1, 1.1003, 1.0985, 1.099, step);
  rows[20] = c(20, 1.1, 1.104, 1.096, 1.1, step);
  rows[24] = c(24, 1.1, 1.108, 1.1, 1.104, step);
  return rows;
}
function trendRows() {
  const rows = [];
  for (let i = 0; i < 40; i++) {
    const p = 1.1 + i * 0.0005;
    rows.push([T0 + i * 3600, p, p + 0.0004, p - 0.0001, p + 0.0003]);
  }
  return rows;
}
// 6 contraction boxes in one series (bars 0..124): box 1 = confirmedRows()
// (4-16), then box 2 (24-36), box 3 (44-56), box 4 (64-76), box 5 (84-96),
// box 6 (104-116). Every box has its two legs (wide leg 1 bar, leg 2 high bar).
function sixBoxesRows() {
  const rows = [];
  for (let i = 0; i < 125; i++) rows.push(base(i));
  const f = confirmedRows();
  for (let i = 0; i < 25; i++) rows[i] = f[i];
  // box 2 (24-36): hi 1.1080, lo 1.0970, centre 1.1025; legs 40 (1.0950) / 44 (1.1100)
  rows[28] = c(28, 1.1, 1.1, 1.097, 1.0993);
  rows[32] = c(32, 1.1, 1.107, 1.1002, 1.1005);
  rows[36] = c(36, 1.1, 1.1003, 1.099, 1.0994);
  rows[40] = c(40, 1.1, 1.104, 1.095, 1.1);
  rows[44] = c(44, 1.1, 1.11, 1.1, 1.105);
  // box 3 (44-56): hi 1.1100, lo 1.0960, centre 1.1030; legs 60 (1.0940) / 64 (1.1110)
  rows[48] = c(48, 1.1, 1.1, 1.096, 1.0985);
  rows[52] = c(52, 1.1, 1.109, 1.1002, 1.1005);
  rows[56] = c(56, 1.1, 1.1, 1.097, 1.099);
  rows[60] = c(60, 1.1, 1.104, 1.094, 1.1);
  rows[64] = c(64, 1.1, 1.111, 1.1, 1.105);
  // box 4 (64-76): hi 1.1110, lo 1.0950, centre 1.1030; legs 80 (1.0930) / 84 (1.1120)
  rows[68] = c(68, 1.1, 1.1, 1.095, 1.098);
  rows[72] = c(72, 1.1, 1.1095, 1.1002, 1.1005);
  rows[76] = c(76, 1.1, 1.1, 1.0965, 1.0985);
  rows[80] = c(80, 1.1, 1.104, 1.093, 1.1);
  rows[84] = c(84, 1.1, 1.112, 1.1, 1.106);
  // box 5 (84-96): hi 1.1120, lo 1.0940, centre 1.1030; legs 100 (1.0920) / 104 (1.1130)
  rows[88] = c(88, 1.1, 1.1, 1.094, 1.0975);
  rows[92] = c(92, 1.1, 1.1105, 1.1002, 1.1005);
  rows[96] = c(96, 1.1, 1.1, 1.096, 1.098);
  rows[100] = c(100, 1.1, 1.104, 1.092, 1.1);
  rows[104] = c(104, 1.1, 1.113, 1.1, 1.106);
  // box 6 (104-116): hi 1.1130, lo 1.0930, centre 1.1030; legs 120 (1.0910) / 124 (1.1140)
  rows[108] = c(108, 1.1, 1.1, 1.093, 1.0965);
  rows[112] = c(112, 1.1, 1.1115, 1.1002, 1.1005);
  rows[116] = c(116, 1.1, 1.1, 1.095, 1.0975);
  rows[120] = c(120, 1.1, 1.104, 1.091, 1.1);
  rows[124] = c(124, 1.1, 1.114, 1.1, 1.107);
  return rows;
}

// ------------------------------------------------------------------ 1. detect: port of MasterPattern.java
{
  const b = detect(confirmedRows());
  eq("detect: one box", b.length, 1);
  const x = b[0];
  eq("detect: box start / end / confirmed", [x.start, x.end, x.confirmed], [4, 16, true]);
  ok("detect: box high 1.1060, low 1.0980, centre 1.1020", near(x.hi, 1.106) && near(x.lo, 1.098) && near(x.centre, 1.102));
  eq("detect: leg 1 bar / leg 2 bar", [x.leg1, x.leg2], [20, 24]);
  ok("detect: leg 1 low 1.0960, leg 2 high 1.1080", near(x.leg1Low, 1.096) && near(x.leg2High, 1.108));

  const w = detect(confirmedRows().slice(0, 24));
  eq("detect: waiting box (leg 2 missing)", [w.length, w[0] && w[0].confirmed, w[0] && w[0].leg1, w[0] && w[0].leg2, w[0] && near(w[0].centre, 1.102)], [1, false, -1, -1, true]);

  eq("detect: plain trend -> no box", detect(trendRows()).length, 0);
  eq("detect: empty / short / null -> no box", [detect([]).length, detect(confirmedRows().slice(0, 7)).length, detect(null).length], [0, 0, 0]);
  eq("detect: candle objects give the same box", detect(confirmedRows().map((r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] }))).map((z) => [z.start, z.end]), [[4, 16]]);

  const six = detect(sixBoxesRows());
  eq("detect: last 6 boxes kept (v3.51: box 1 is not dropped)", six.map((z) => [z.start, z.end]), [[4, 16], [24, 36], [44, 56], [64, 76], [84, 96], [104, 116]]);
  ok("detect: all 6 boxes confirmed with their legs", six.every((z) => z.confirmed) && near(six[0].centre, 1.102) && near(six[1].centre, 1.1025) && near(six[5].hi, 1.113) && near(six[5].lo, 1.093) && near(six[5].leg1Low, 1.091) && near(six[5].leg2High, 1.114));
  eq("detect: ET time of the leg 2 candle (05:00 ET)", etHHMM(at(24)), "05:00");
  eq("etHHMM null -> --:--", etHHMM(null), "--:--");
}

// ------------------------------------------------------------------ 2. runMasterPatternAlerts: both alert kinds
function mkState(rows, extra, kind = "H1") {
  const key = kind === "H1" ? "h1charts" : kind === "M15" ? "m15charts" : "h8charts";
  const rk = kind === "H1" ? "h1" : kind === "M15" ? "m15" : "h8";
  const st = { selected: ["GBPUSD"] };
  st[key] = { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, [rk]: rows } } };
  return Object.assign(st, extra || {});
}
{
  // Scenario 1: box confirmed (leg 2 bar 24 closed 10 min ago) on the first run.
  const now1 = at(24) + 3600 + 600;
  const st1 = mkState(confirmedRows());
  const a1 = runMasterPatternAlerts(st1, now1);
  eq("confirmed: 1 alert", a1.length, 1);
  const cf = a1[0];
  eq(
    "confirmed alert shape",
    [cf.id, cf.type, cf.kind, cf.sym, cf.name, cf.tf, cf.t, cf.candleTs, cf.prec, cf.level, cf.boxHi, cf.boxLo, cf.price, cf.leg1Low, cf.leg2High, cf.leg1Ts, cf.leg2Ts, cf.title],
    [
      "mp-GBPUSD-H1-C-" + at(4) + "-" + at(24),
      "mp",
      "confirmed",
      "GBPUSD",
      "GBPUSD",
      "H1",
      now1,
      at(24),
      5,
      1.102,
      1.106,
      1.098,
      1.104,
      1.096,
      1.108,
      at(20),
      at(24),
      "Master Pattern \u00b7 GBPUSD H1",
    ]
  );
  eq(
    "confirmed alert body",
    cf.body,
    "Box confirmed. Sensitive level 1.10200 (box 1.09800-1.10600). Leg 1 low 1.09600, leg 2 high 1.10800. Price 1.10400."
  );
  eq("confirmed: seen key saved", Object.keys(st1.mpAlerts.seen), ["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"]);
  eq("confirmed: no level alert yet (no later closed candle)", a1.filter((z) => z.kind === "level").length, 0);

  // Scenario 2: a later closed candle (bar 26) trades across the centre 1.1020 -> level alert.
  const rows2 = confirmedRows().concat([base(25), c(26, 1.1, 1.103, 1.099, 1.1005)]);
  st1.h1charts.symbols.GBPUSD.h1 = rows2;
  const now2 = at(26) + 3600 + 300;
  const a2 = runMasterPatternAlerts(st1, now2);
  eq("level: 1 alert", a2.length, 1);
  const lv = a2[0];
  eq(
    "level alert shape",
    [lv.id, lv.type, lv.kind, lv.sym, lv.tf, lv.t, lv.candleTs, lv.level, lv.boxHi, lv.boxLo, lv.prec, lv.price, lv.leg1Low, lv.leg2High, lv.leg1Ts, lv.leg2Ts, lv.title],
    ["mp-GBPUSD-H1-L-" + at(4) + "-" + at(26), "mp", "level", "GBPUSD", "H1", now2, at(26), 1.102, 1.106, 1.098, 5, 1.1005, 1.096, 1.108, at(20), at(24), "Master Pattern \u00b7 GBPUSD H1"]
  );
  eq("level alert body (box confirm time in ET)", lv.body, "Back at the sensitive level 1.10200 (box 1.09800-1.10600). Box confirmed 05:00 ET. Price 1.10050.");
  eq("level: seen keys (confirmed + level)", Object.keys(st1.mpAlerts.seen).sort(), ["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed", "H1|GBPUSD|" + at(4) + "|" + at(16) + "|level"].sort());
  // Dedupe: the same data + time again sends nothing.
  eq("dedupe: second run with the same data sends nothing", runMasterPatternAlerts(st1, now2 + 120).length, 0);
  eq("dedupe: one re-test per box (later crossings send nothing)", runMasterPatternAlerts(st1, now2 + 7200).length, 0);

  // A first crossing bar that closed long ago is marked seen but does not alert.
  const stOld = mkState(confirmedRows().concat([base(25), c(26, 1.1, 1.103, 1.099, 1.1005)]), { mpAlerts: { v: 1, seen: { ["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"]: now2 - 9000 } } });
  const aOld = runMasterPatternAlerts(stOld, now2 + MP_MAX_AGE_SEC + 1 + 3600);
  eq("max age: level bar closed > 30 min ago -> no alert, but seen", [aOld.filter((z) => z.kind === "level").length, !!stOld.mpAlerts.seen["H1|GBPUSD|" + at(4) + "|" + at(16) + "|level"]], [0, true]);
}
{
  // Waiting box: leg 2 missing -> no alert, nothing in seen.
  const st = mkState(confirmedRows().slice(0, 24));
  const a = runMasterPatternAlerts(st, at(24) + 300);
  eq("waiting box: no alert, no seen key", [a.length, Object.keys(st.mpAlerts.seen).length], [0, 0]);
  // Forming candle ignored: bar 24 (which would confirm) is not closed yet.
  const stF = mkState(confirmedRows());
  const aF = runMasterPatternAlerts(stF, at(24) + 3600 - 1);
  eq("forming candle ignored: bar 24 still forming -> no alert", [aF.length, Object.keys(stF.mpAlerts.seen).length], [0, 0]);
  // Command: the bar 24 just closed (age 0) -> alert.
  const stC = mkState(confirmedRows());
  eq("bar 24 just closed -> confirmed alert", runMasterPatternAlerts(stC, at(24) + 3600).map((z) => z.kind), ["confirmed"]);
  // Stale on the first run: leg 2 closed more than 30 min ago -> no alert, marked seen.
  const stS = mkState(confirmedRows());
  const aS = runMasterPatternAlerts(stS, at(24) + 3600 + MP_MAX_AGE_SEC + 1);
  eq("max age: confirmed bar closed 1801 s ago -> no alert, marked seen", [aS.length, Object.keys(stS.mpAlerts.seen)], [0, ["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"]]);
  const stB = mkState(confirmedRows());
  eq("max age: confirmed bar closed exactly 1800 s ago -> alert", runMasterPatternAlerts(stB, at(24) + 3600 + MP_MAX_AGE_SEC).length, 1);

  // Kinds filter: only "level" (confirmed recorded silently), only "confirmed".
  const stL = mkState(confirmedRows(), { mpAlerts: { v: 1, seen: {} } });
  eq("kinds [level]: no confirmed alert sent", runMasterPatternAlerts(stL, at(24) + 3600 + 600, { kinds: ["level"] }).length, 0);
  ok("kinds [level]: the confirmed box is still marked seen", !!stL.mpAlerts.seen["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"]);
  stL.h1charts.symbols.GBPUSD.h1 = confirmedRows().concat([base(25), c(26, 1.1, 1.103, 1.099, 1.1005)]);
  eq("kinds [level]: the level alert fires", runMasterPatternAlerts(stL, at(26) + 3600 + 300, { kinds: ["level"] }).map((z) => z.kind), ["level"]);
  const stK = mkState(confirmedRows());
  eq("kinds [confirmed]: the confirmed alert fires", runMasterPatternAlerts(stK, at(24) + 3600 + 600, { kinds: ["confirmed"] }).map((z) => z.kind), ["confirmed"]);
  eq("MP_KINDS = confirmed + level (both kinds)", MP_KINDS, ["confirmed", "level"]);
}
{
  // Six boxes: only the newest confirmed box (104-116, leg 2 bar 124 just closed) alerts;
  // the older boxes' leg 2 candles closed more than 30 min ago.
  const st = mkState(sixBoxesRows());
  const now = at(124) + 3600 + 300;
  const a = runMasterPatternAlerts(st, now);
  eq("6 boxes: 1 alert, the newest confirmed box", a.map((z) => [z.kind, z.id, z.candleTs, z.level]), [["confirmed", "mp-GBPUSD-H1-C-" + at(104) + "-" + at(124), at(124), 1.103]]);
  ok("6 boxes: older boxes marked seen (6 confirmed keys)", Object.keys(st.mpAlerts.seen).filter((k) => k.endsWith("|confirmed")).length === 6);
  // Seen map is pruned to the keep limit (newest first).
  const many = {};
  for (let i = 0; i < 10; i++) many["k" + i] = 100 + i;
  const stP = mkState(confirmedRows(), { mpAlerts: { v: 1, seen: many } });
  runMasterPatternAlerts(stP, at(24) + 3600 + 600, { keep: 5 });
  eq("seen prune: 5 newest entries kept (new confirmed key + k6..k9)", Object.keys(stP.mpAlerts.seen).sort(), ["k6", "k7", "k8", "k9", "H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"].sort());
  // Old state version -> clean state.
  const stOld = mkState(confirmedRows(), { mpAlerts: { v: 0, seen: { x: 1 } } });
  runMasterPatternAlerts(stOld, at(24) + 3600 + 600);
  eq("old state version: clean state v1", [stOld.mpAlerts.v, Object.keys(stOld.mpAlerts.seen).length], [1, 1]);
  eq("emptyMasterPatternAlerts shape", emptyMasterPatternAlerts(), { v: 1, seen: {} });
}
{
  // M15 and H8 sources: the same rule with 900 s / 28800 s candles.
  const m15 = confirmedRows(900);
  const stM = mkState(m15, null, "M15");
  const nowM = at(24, 900) + 900 + 600;
  const aM = runMasterPatternAlerts(stM, nowM);
  eq("M15 source: confirmed alert with M15 tf", aM.map((z) => [z.id, z.tf, z.tfSec, z.kind, z.title, z.candleTs]), [["mp-GBPUSD-M15-C-" + at(4, 900) + "-" + at(24, 900), "M15", 900, "confirmed", "Master Pattern \u00b7 GBPUSD M15", at(24, 900)]]);
  const h8 = confirmedRows(28800);
  const stH = mkState(h8, null, "H8");
  const nowH = at(24, 28800) + 28800 + 600;
  const aH = runMasterPatternAlerts(stH, nowH);
  eq("H8 source: confirmed alert with H8 tf", aH.map((z) => [z.id, z.tf, z.tfSec, z.kind, z.title, z.candleTs]), [["mp-GBPUSD-H8-C-" + at(4, 28800) + "-" + at(24, 28800), "H8", 28800, "confirmed", "Master Pattern \u00b7 GBPUSD H8", at(24, 28800)]]);
  // Forming candle ignored on M15 too: 1 s before the bar closes.
  const stMf = mkState(m15, null, "M15");
  eq("M15 forming candle ignored", runMasterPatternAlerts(stMf, at(24, 900) + 900 - 1).length, 0);
}
{
  // Texts: phone client passes the mp title / body through.
  const a = { id: "mp-GBPUSD-H1-C-1-2", type: "mp", title: "Master Pattern \u00b7 GBPUSD H1", body: "Box confirmed. Sensitive level 1.27025.", sym: "GBPUSD", tf: "H1" };
  eq("termux client: mp title and body pass through", [alertTitle(a), alertBody(a)], [a.title, a.body]);
}

// ------------------------------------------------------------------ 3. worker: mute rules (fake E8 feed, memory KV)
// One runCheck tick: catalog in KV, a bootstrapped GBPUSD symbol, no recent
// 1-minute candles, chart fetches failing (saved H1 chart kept). The saved H1
// chart holds confirmedRows() + bar 25 (base) + bar 26 (crosses the centre):
// bar 26 closed 5 min ago -> the "level" alert; "confirmed" is already seen.
async function workerTick(kv, now) {
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith("https://trade.e8markets.com/")) {
      let req = {};
      try {
        req = JSON.parse(init.body);
      } catch (_) {}
      const p = (req && req.params) || {};
      const args = p.arguments || {};
      if (p.name === "e8_trade_history" && args.resolution === "1" && args.countBack === 8) {
        const payload = { symbol: args.symbol, resolution: "1", candles: [] };
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(payload) }] } }), { status: 200 });
      }
      throw new Error("mock: E8 call " + p.name + " " + JSON.stringify(args));
    }
    throw new Error("mock: fetch " + url);
  };
  const env = {
    E8_API_KEY: "test-key",
    ALERTS: {
      get: async (k) => (kv[k] != null ? JSON.parse(kv[k]) : null),
      put: async (k, v) => {
        kv[k] = String(v);
      },
    },
  };
  return runCheck(env, now);
}
const MP_ROWS = confirmedRows().concat([base(25), c(26, 1.1, 1.103, 1.099, 1.1005)]);
function workerKv(now) {
  const ws = weekStartOf(now);
  const day = new Date(now * 1000).toISOString().slice(0, 10);
  const st = {
    v: 2,
    weekStart: ws,
    selected: ["GBPUSD"],
    symbols: {
      GBPUSD: {
        e8: "GBPUSD",
        name: "GBPUSD",
        pip: 0.0001,
        prec: 5,
        levelWeek: ws,
        levelMethod: "15m-rollup",
        levelHigh: 1.2,
        levelLow: 1.0,
        high: { state: "ARMED", alertTs: 0 },
        low: { state: "ARMED", alertTs: 0 },
        price: 1.1005,
        priceTs: at(26),
        weekHigh: 1.2,
        weekLow: 1.0,
        lastCandleTs: at(10),
        bootstrapped: true,
        error: null,
      },
    },
    alerts: [],
    lastRun: 0,
    errors: [],
    fatal: null,
    pairAlerts: { v: 1, edges: {}, syms: {} },
    revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: at(26) } } },
    mpAlerts: { v: 1, seen: { ["H1|GBPUSD|" + at(4) + "|" + at(16) + "|confirmed"]: at(24) + 3600 } },
    h1charts: {
      v: 3,
      builtAt: now,
      triedAt: now,
      weekStart: ws,
      day,
      errors: [],
      symbols: {
        GBPUSD: {
          e8: "GBPUSD",
          name: "GBPUSD",
          prec: 5,
          pip: 0.0001,
          weekStart: ws,
          day,
          h1: MP_ROWS,
          boxH: 1.2,
          boxL: 1.0,
          updatedAt: now,
        },
      },
    },
  };
  return {
    state: JSON.stringify(st),
    catalog: JSON.stringify({
      ts: Math.floor(Date.now() / 1000),
      items: { GBPUSD: { symbol: "GBPUSD", name: "GBPUSD", e8Name: "GBPUSD", cls: "forex", group: "forex", quote: "USD", pip: 0.0001, prec: 5 } },
    }),
  };
}
{
  const now = at(26) + 3600 + 300; // bar 26 closed 5 min ago

  const kv1 = workerKv(now);
  const st1 = await workerTick(kv1, now);
  const mp1 = st1.alerts.filter((a) => a.type === "mp");
  eq(
    "worker, alerts ON: 1 mp alert (bar 26, back at the level), not muted",
    mp1.map((a) => [a.id, a.kind, a.level, a.price, a.muted === true, a.t, a.candleTs]),
    [["mp-GBPUSD-H1-L-" + at(4) + "-" + at(26), "level", 1.102, 1.1005, false, now, at(26)]]
  );
  ok("worker: mp alerts state saved in st.mpAlerts (level + old confirmed)", st1.mpAlerts.seen["H1|GBPUSD|" + at(4) + "|" + at(16) + "|level"] === now);
  eq("worker: no rev alert (lastBar already at bar 26)", st1.alerts.filter((a) => a.type === "rev").length, 0);
  eq("worker: second tick with the same data sends no second mp alert", (await workerTick(kv1, now + 120)).alerts.filter((a) => a.type === "mp").length, 1);

  const kv2 = workerKv(now);
  kv2.alerts_off = JSON.stringify({ off: true, at: now });
  const st2 = await workerTick(kv2, now);
  eq("worker, alerts OFF: mp alert recorded muted", st2.alerts.filter((a) => a.type === "mp").map((a) => [a.id, a.muted]), [["mp-GBPUSD-H1-L-" + at(4) + "-" + at(26), true]]);

  const kv3 = workerKv(now);
  kv3.alerts_switches = JSON.stringify({ week: false, month: false, asia: false });
  const st3 = await workerTick(kv3, now);
  const mp3 = st3.alerts.filter((a) => a.type === "mp");
  eq("worker, group switches off: mp alert kept, not muted by them", mp3.map((a) => [a.id, a.muted === true]), [["mp-GBPUSD-H1-L-" + at(4) + "-" + at(26), false]]);

  // Missing st.mpAlerts on an old state is initialised (does not clear st.alerts).
  const kv4 = workerKv(now);
  const stDoc = JSON.parse(kv4.state);
  delete stDoc.mpAlerts;
  stDoc.alerts = [{ id: "keep-me", type: "pair", t: 1 }];
  kv4.state = JSON.stringify(stDoc);
  const st4 = await workerTick(kv4, now);
  eq("worker: missing st.mpAlerts is initialised, old alerts kept", [st4.mpAlerts.v, st4.alerts.some((a) => a.id === "keep-me"), st4.alerts.some((a) => a.type === "mp" && a.kind === "level")], [1, true, true]);
}

if (failed === 0) console.log("\nmaster-pattern-test: all checks passed");
else {
  console.log("\nmaster-pattern-test: " + failed + " check(s) FAILED");
  process.exit(1);
}
