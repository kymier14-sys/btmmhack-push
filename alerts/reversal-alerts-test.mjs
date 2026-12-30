// Local tests for the Market Reversal Alerts (reversal_alerts.mjs, TODO
// item 15): the rule simulation, the watch-list runner state, the alert
// texts, the home page row text, the phone client text and the worker mute
// rules. No network.
// Run: node alerts/reversal-alerts-test.mjs
import {
  simulate,
  runReversalAlerts,
  emptyReversalAlerts,
  reversalCell,
  reversalDashboard,
  REV_DASH_VERSION,
  REV_DASH_SHOW_BARS,
  REV_MAX_AGE_SEC,
  REV_KINDS,
} from "./reversal_alerts.mjs";
import { alertTitle, alertBody } from "./termux-client.mjs";
import { HIGH_LOW_PAGE_HTML } from "./high_low_page.mjs";
import worker, { runCheck, weekStartOf } from "./worker.mjs";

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

// Sample GBP/USD H1 story (same 61 bars as the preview drawing), 5 decimals.
//   bars 0-27  up leg: the support rectangle trails every new high
//   bar 28     close below the rectangle low -> SHIFT SHORT (zone 1.27014-1.27050, break close 1.26990)
//   bars 29-34 down leg, 33-34 pullback into the block, 35 close below the break close -> RE-TEST SHORT
//   bars 36-46 down leg, 47 close above the resistance rectangle high -> SHIFT LONG (zone 1.26864-1.26900)
//   bars 48-51 pullback into the block, 52 close above the break close -> RE-TEST LONG
const T0 = Date.UTC(2026, 11, 24, 11, 0, 0) / 1000; // 2026-12-24 11:00 UTC
const RAW = [
  [1.266, 1.26645, 1.26582, 1.26628],
  [1.26628, 1.26662, 1.2661, 1.26618],
  [1.26618, 1.2664, 1.26596, 1.2663],
  [1.2663, 1.2667, 1.26622, 1.26658],
  [1.26658, 1.26702, 1.2665, 1.26684],
  [1.26684, 1.26708, 1.26662, 1.2667],
  [1.2667, 1.2672, 1.26668, 1.26712],
  [1.26712, 1.26746, 1.26702, 1.2674],
  [1.2674, 1.26755, 1.2671, 1.26718],
  [1.26718, 1.26762, 1.26714, 1.26754],
  [1.26754, 1.26795, 1.26746, 1.26786],
  [1.26786, 1.2682, 1.26778, 1.26812],
  [1.26812, 1.2683, 1.26792, 1.26798],
  [1.26798, 1.26852, 1.26796, 1.26844],
  [1.26844, 1.26874, 1.26836, 1.26868],
  [1.26868, 1.26882, 1.26848, 1.26855],
  [1.26855, 1.26902, 1.26852, 1.26896],
  [1.26896, 1.26934, 1.2689, 1.26928],
  [1.26928, 1.26942, 1.26905, 1.2691],
  [1.2691, 1.26968, 1.26908, 1.2696],
  [1.2696, 1.26992, 1.26952, 1.26986],
  [1.26986, 1.27002, 1.26968, 1.26976],
  [1.26976, 1.27024, 1.26974, 1.27018],
  [1.27018, 1.2704, 1.2701, 1.27032],
  [1.27032, 1.2705, 1.27014, 1.2702],
  [1.2702, 1.27058, 1.27016, 1.2705],
  [1.2705, 1.2707, 1.27044, 1.27064],
  [1.27064, 1.27066, 1.2704, 1.27044],
  [1.27044, 1.27048, 1.27005, 1.2699],
  [1.2699, 1.26998, 1.26952, 1.26958],
  [1.26958, 1.26966, 1.26936, 1.26942],
  [1.26942, 1.2695, 1.26928, 1.26936],
  [1.26936, 1.26982, 1.26934, 1.26974],
  [1.26974, 1.27008, 1.2697, 1.27002],
  [1.27002, 1.27024, 1.26998, 1.27016],
  [1.27016, 1.2702, 1.26978, 1.26985],
  [1.26985, 1.2699, 1.26944, 1.2695],
  [1.2695, 1.26958, 1.2692, 1.26926],
  [1.26926, 1.26934, 1.26908, 1.26914],
  [1.26914, 1.26946, 1.2691, 1.2694],
  [1.2694, 1.26944, 1.26908, 1.26912],
  [1.26912, 1.26918, 1.2688, 1.26886],
  [1.26886, 1.26894, 1.26862, 1.26868],
  [1.26868, 1.269, 1.26864, 1.26894],
  [1.26894, 1.26898, 1.2686, 1.26866],
  [1.26866, 1.26872, 1.26842, 1.26848],
  [1.26848, 1.26892, 1.26844, 1.26886],
  [1.26886, 1.2691, 1.26882, 1.26904],
  [1.26904, 1.26924, 1.269, 1.26918],
  [1.26918, 1.26922, 1.26886, 1.26892],
  [1.26892, 1.26898, 1.2687, 1.26878],
  [1.26878, 1.26902, 1.26874, 1.26898],
  [1.26898, 1.2693, 1.26894, 1.26922],
  [1.26922, 1.2694, 1.26918, 1.26936],
  [1.26936, 1.26952, 1.2693, 1.26946],
  [1.26946, 1.26964, 1.2694, 1.26958],
  [1.26958, 1.2697, 1.26944, 1.2695],
  [1.2695, 1.26988, 1.26948, 1.26982],
  [1.26982, 1.27004, 1.26976, 1.26996],
  [1.26996, 1.2701, 1.26988, 1.26992],
  [1.26992, 1.27018, 1.26988, 1.27012],
];
const mkCand = (rows, t0, step) => rows.map((r, i) => ({ t: t0 + i * step, o: r[0], h: r[1], l: r[2], c: r[3] }));
const CAND = mkCand(RAW, T0, 3600);
const ROWS = CAND.map((c) => [c.t, c.o, c.h, c.l, c.c]);
const barT = (i) => T0 + i * 3600;

// ------------------------------------------------------------------ 1. simulate: the sample story
{
  const s = simulate(CAND);
  eq(
    "simulate: the 4 expected alerts (bar, kind, dir, zone, break close, price)",
    s.alerts.map((a) => [a.i, a.kind, a.dir, a.zoneHi, a.zoneLo, a.breakClose, a.candle.c]),
    [
      [28, "shift", "SHORT", 1.2705, 1.27014, 1.2699, 1.2699],
      [35, "retest", "SHORT", 1.2705, 1.27014, 1.2699, 1.26985],
      [47, "shift", "LONG", 1.269, 1.26864, 1.26904, 1.26904],
      [52, "retest", "LONG", 1.269, 1.26864, 1.26904, 1.26922],
    ]
  );
  eq(
    "simulate: 2 blocks, both re-tested",
    s.blocks.map((b) => [b.dir, b.hi, b.lo, b.from, b.to, b.end, b.retestBar]),
    [
      ["SHORT", 1.2705, 1.27014, 28, 35, "retest", 35],
      ["LONG", 1.269, 1.26864, 47, 52, "retest", 52],
    ]
  );
  eq("simulate: direction at the end is up", s.dirAtEnd, "up");
  ok("simulate: rectangle trail is grouped into runs", Array.isArray(s.trail) && s.trail.length > 5 && s.trail[0].from === 5);
  ok("simulate: alert candle is the full candle object", s.alerts[0].candle.t === barT(28) && s.alerts[0].candle.c === 1.2699);
  // Rows [t,o,h,l,c] give the same result as candle objects.
  const sr = simulate(ROWS);
  eq("simulate: rows [t,o,h,l,c] give the same 4 alerts", sr.alerts.map((a) => [a.i, a.kind, a.dir]), s.alerts.map((a) => [a.i, a.kind, a.dir]));
  eq("simulate: empty / junk input gives no alert", [simulate([]).alerts.length, simulate(null).alerts.length, simulate([["x", 1, 2, 3, 4]]).alerts.length], [0, 0, 0]);
}

// ------------------------------------------------------------------ 2. simulate: rule edge cases
const down = (o, h, l, c) => ({ o, h, l, c });
{
  // Plain up trend: only new highs, no down candle = no rectangle, no alert.
  const up = [];
  for (let i = 0; i < 40; i++) {
    const p = 1.1 + i * 0.0005;
    up.push([T0 + i * 3600, p, p + 0.0004, p - 0.0001, p + 0.0003]);
  }
  // (a 2-bar lookback so the trend produces many new highs)
  eq("trend: the rectangle only trails, no alert", simulate(up, { lookback: 2 }).alerts.length, 0);
}
{
  // Helper series (lookback 2): bar 1 down (high 1.10060, low 1.09900); bar 2 new high sets the
  // rectangle on bar 1; bar 3 closes below the rectangle low -> SHIFT SHORT (break close 1.09880).
  const head = [
    [T0, 1.1, 1.1010, 1.0995, 1.1005], // 0 up (direction)
    [T0 + 3600, 1.1005, 1.1006, 1.099, 1.0992], // 1 down (the rectangle)
    [T0 + 2 * 3600, 1.0992, 1.1015, 1.0992, 1.1012], // 2 new high -> rect 1.0990-1.1006
    [T0 + 3 * 3600, 1.1012, 1.1013, 1.0985, 1.0988], // 3 SHIFT SHORT
  ];
  // Failed shift: bar 4 inside, bar 5 closes above the block high -> no re-test.
  const failed = head.concat([
    [T0 + 4 * 3600, 1.0988, 1.0998, 1.0985, 1.0992],
    [T0 + 5 * 3600, 1.0992, 1.1015, 1.0996, 1.1012],
  ]);
  const sf = simulate(failed, { lookback: 2 });
  eq("failed shift: only the SHIFT SHORT alert", sf.alerts.map((a) => [a.i, a.kind, a.dir]), [[3, "shift", "SHORT"]]);
  eq("failed shift: block marked failed, no re-test", [sf.blocks.length, sf.blocks[0].end, sf.blocks[0].retestBar], [1, "failed", undefined]);

  // 1-bar pause: bar 4 is the first bar after the break and touches + closes below the break close.
  const retest0 = head.concat([
    [T0 + 4 * 3600, 1.099, 1.0998, 1.0985, 1.098], // touch (high >= block low 1.0990), close below 1.09880
    [T0 + 5 * 3600, 1.098, 1.0995, 1.097, 1.0975],
  ]);
  eq(
    "pause 1: bar break+1 does not fire, bar break+2 does (RE-TEST SHORT at bar 5)",
    simulate(retest0, { lookback: 2 }).alerts.map((a) => [a.i, a.kind, a.dir]),
    [
      [3, "shift", "SHORT"],
      [5, "retest", "SHORT"],
    ]
  );
  eq(
    "pause 0: the re-test can fire on bar break+1",
    simulate(retest0, { lookback: 2, pause: 0 }).alerts.map((a) => [a.i, a.kind]),
    [
      [3, "shift"],
      [4, "retest"],
    ]
  );

  // Expiry: price stays inside the block (touch, closes above the break close) -> no re-test after maxBars.
  const expiry = head.slice();
  for (let i = 4; i <= 8; i++) expiry.push([T0 + i * 3600, 1.099, 1.0998, 1.0986, 1.0992]);
  const se = simulate(expiry, { lookback: 2, maxBars: 4 });
  eq("no re-test after maxBars: only the shift, block expired", [se.alerts.map((a) => a.kind), se.blocks[0].end, se.blocks[0].to], [["shift"], "expired", 8]);
  // A close that does not go beyond the break close is not a re-test.
  eq("touch without a close beyond the break close: no re-test", simulate(expiry, { lookback: 2, maxBars: 20 }).alerts.length, 1);
}

// ------------------------------------------------------------------ 3. runReversalAlerts: state, sources, filters
function mkState(kind, rows, extra) {
  const st = { selected: ["GBPUSD"] };
  if (kind === "H1") st.h1charts = { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, h1: rows } } };
  if (kind === "M15") st.m15charts = { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, m15: rows } } };
  if (kind === "H8") st.h8charts = { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, h8: rows } } };
  return Object.assign(st, extra || {});
}
{
  // First look: stores the newest closed bar, sends nothing for the history.
  const st = mkState("H1", ROWS);
  const now = barT(60) + 3600 + 600; // bar 60 just closed
  const a = runReversalAlerts(st, now);
  eq("first look: no alerts", a.length, 0);
  eq("first look: lastBar = newest closed bar", st.revAlerts, { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(60) } } });
  // Same data again: nothing.
  eq("second run, same data: no repeat", runReversalAlerts(st, now + 120).length, 0);

  // SHIFT alert on bar 28 (closed at barT(29), 5 min old).
  const st2 = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(28) - 1 } } } });
  const now2 = barT(29) + 300;
  const a2 = runReversalAlerts(st2, now2);
  eq("SHIFT alert: 1 alert", a2.length, 1);
  const sh = a2[0];
  eq(
    "SHIFT alert shape",
    [sh.id, sh.type, sh.kind, sh.dir, sh.side, sh.leg, sh.edge, sh.sym, sh.name, sh.tf, sh.tfSec, sh.t, sh.candleTs],
    ["rev-GBPUSD-H1-S-" + barT(28), "rev", "shift", "SHORT", "HIGH", "shift", "SHORT zone", "GBPUSD", "GBPUSD", "H1", 3600, now2, barT(28)]
  );
  eq(
    "SHIFT alert levels",
    [sh.zoneHi, sh.zoneLo, sh.level, sh.breakClose, sh.price, sh.prec, sh.pip],
    [1.2705, 1.27014, (1.2705 + 1.27014) / 2, 1.2699, 1.2699, 5, 0.0001]
  );
  eq("SHIFT alert text", [sh.title, sh.body], ["Market Reversal \u00b7 GBPUSD H1", "Shift SHORT: closed below the zone 1.27014-1.27050. Price 1.26990."]);
  eq("SHIFT alert state advances to the newest closed bar", st2.revAlerts.syms["H1|GBPUSD"], { lastBar: barT(28) });

  // RE-TEST LONG alert on bar 52 (closed at barT(53), 10 min old).
  const st3 = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(52) - 1 } } } });
  const now3 = barT(53) + 600;
  const a3 = runReversalAlerts(st3, now3);
  eq("RE-TEST alert: 1 alert", a3.length, 1);
  const rt = a3[0];
  eq(
    "RE-TEST alert shape + levels",
    [rt.id, rt.kind, rt.dir, rt.side, rt.leg, rt.edge, rt.candleTs, rt.zoneHi, rt.zoneLo, rt.breakClose, rt.price, rt.level],
    ["rev-GBPUSD-H1-R-" + barT(52), "retest", "LONG", "LOW", "retest", "LONG zone", barT(52), 1.269, 1.26864, 1.26904, 1.26922, (1.269 + 1.26864) / 2]
  );
  eq("RE-TEST alert text", [rt.title, rt.body], ["Market Reversal \u00b7 GBPUSD H1", "Re-test LONG: back in the zone 1.26864-1.26900 and closed above 1.26904. Price 1.26922."]);

  // Forming candle ignored: bar 53 of the data is a huge drop but not closed at now3.
  const rowsF = ROWS.slice(0, 54);
  rowsF[53] = [barT(53), 1.26922, 1.2694, 1.26, 1.262];
  const st4 = mkState("H1", rowsF, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(52) - 1 } } } });
  const a4 = runReversalAlerts(st4, now3);
  eq("forming candle ignored: only the closed re-test LONG", a4.map((x) => [x.kind, x.dir, x.candleTs]), [["retest", "LONG", barT(52)]]);
  eq("forming candle ignored: lastBar stays at the newest closed bar", st4.revAlerts.syms["H1|GBPUSD"].lastBar, barT(52));

  // Max age: a bar that closed more than 30 min ago does not alert.
  const st5 = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(28) - 1 } } } });
  const aOld = runReversalAlerts(st5, barT(29) + REV_MAX_AGE_SEC + 1);
  eq("max age: bar closed 1801 s ago -> no alert", [aOld.length, st5.revAlerts.syms["H1|GBPUSD"].lastBar], [0, barT(28)]);
  const st6 = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(28) - 1 } } } });
  eq("max age: bar closed exactly 1800 s ago -> alert", runReversalAlerts(st6, barT(29) + REV_MAX_AGE_SEC).length, 1);

  // Kinds filter: option B (shift only) and option C (retest only).
  const stB = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(28) - 1 } } } });
  eq("kinds [shift]: shift alert only on bar 28", runReversalAlerts(stB, barT(29) + 300, { kinds: ["shift"] }).map((x) => [x.kind, x.candleTs]), [["shift", barT(28)]]);
  eq("kinds default = shift + retest (option A)", REV_KINDS, ["shift", "retest"]);
  const stC = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(52) - 1 } } } });
  eq("kinds [retest]: retest alert on bar 52", runReversalAlerts(stC, barT(53) + 600, { kinds: ["retest"] }).map((x) => [x.kind, x.candleTs]), [["retest", barT(52)]]);
  const stD = mkState("H1", ROWS, { revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(52) - 1 } } } });
  const aD = runReversalAlerts(stD, barT(53) + 600, { kinds: ["shift"] });
  eq("kinds [shift]: the retest bar sends nothing, and lastBar still advances", [aD.length, stD.revAlerts.syms["H1|GBPUSD"].lastBar], [0, barT(52)]);
}
{
  // M15 and H8 sources: the same rule with 900 s / 28800 s candles.
  const m15 = ROWS.map((r, i) => [T0 + i * 900, r[1], r[2], r[3], r[4]]);
  const stM = mkState("M15", m15, { revAlerts: { v: 1, syms: { "M15|GBPUSD": { lastBar: T0 + 28 * 900 - 1 } } } });
  const nowM = T0 + 29 * 900 + 600;
  const aM = runReversalAlerts(stM, nowM);
  eq(
    "M15 source: SHIFT SHORT alert with M15 tf",
    aM.map((x) => [x.id, x.tf, x.tfSec, x.kind, x.dir, x.title, x.candleTs]),
    [["rev-GBPUSD-M15-S-" + (T0 + 28 * 900), "M15", 900, "shift", "SHORT", "Market Reversal \u00b7 GBPUSD M15", T0 + 28 * 900]]
  );
  eq("M15 source: m15charts rows read, state kept under M15|GBPUSD", stM.revAlerts.syms["M15|GBPUSD"].lastBar, T0 + 28 * 900);
  const h8 = ROWS.map((r, i) => [T0 + i * 28800, r[1], r[2], r[3], r[4]]);
  const stH = mkState("H8", h8, { revAlerts: { v: 1, syms: { "H8|GBPUSD": { lastBar: T0 + 52 * 28800 - 1 } } } });
  const nowH = T0 + 53 * 28800 + 600;
  const aH = runReversalAlerts(stH, nowH);
  eq(
    "H8 source: RE-TEST LONG alert with H8 tf",
    aH.map((x) => [x.id, x.tf, x.tfSec, x.kind, x.dir, x.title, x.candleTs]),
    [["rev-GBPUSD-H8-R-" + (T0 + 52 * 28800), "H8", 28800, "retest", "LONG", "Market Reversal \u00b7 GBPUSD H8", T0 + 52 * 28800]]
  );
  // A pair with no chart rows is skipped without an error.
  const stN = { selected: ["GBPUSD", "EURUSD"], h1charts: { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, h1: ROWS } } } };
  eq("missing chart rows: skipped", runReversalAlerts(stN, barT(60) + 4200).length, 0);
}
{
  // Dropped pairs lose their state; kept pairs stay.
  const st = mkState("H1", ROWS, {
    selected: ["GBPUSD"],
    revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(60) }, "H1|EURUSD": { lastBar: barT(60) }, "M15|DOW": { lastBar: 5 } } },
  });
  runReversalAlerts(st, barT(60) + 4200);
  eq("prune: state of pairs not selected is dropped", Object.keys(st.revAlerts.syms).sort(), ["H1|GBPUSD"]);
  // Old / missing state is replaced by a clean v1 state.
  const stOld = mkState("H1", ROWS, { revAlerts: { v: 0, syms: { x: 1 } } });
  runReversalAlerts(stOld, barT(60) + 4200);
  eq("old state version: clean state, first look silent", [stOld.revAlerts.v, Object.keys(stOld.revAlerts.syms), stOld.alerts === undefined], [1, ["H1|GBPUSD"], true]);
  eq("emptyReversalAlerts shape", emptyReversalAlerts(), { v: 1, syms: {} });
}

// ------------------------------------------------------------------ 4. texts: phone client + home page
{
  const a = {
    id: "rev-GBPUSD-H1-S-1",
    type: "rev",
    title: "Market Reversal \u00b7 GBPUSD H1",
    body: "Shift SHORT: closed below the zone 1.27014-1.27050. Price 1.26990.",
    sym: "GBPUSD",
    name: "GBPUSD",
    tf: "H1",
    side: "HIGH",
  };
  eq("termux client: rev title and body pass through", [alertTitle(a), alertBody(a)], [a.title, a.body]);

  // The page's alertText function, taken from the page script.
  const script = HIGH_LOW_PAGE_HTML.split("<script>")
    .find((s) => s.indexOf("function alertText(a)") >= 0)
    .split("</script>")[0];
  const i0 = script.indexOf("function alertText(a)");
  const i1 = script.indexOf("function swOf()", i0);
  ok("page: alertText function found", i0 > 0 && i1 > i0);
  const fmt = (v, p) => Number(v).toFixed(Number.isInteger(p) ? p : 2);
  const alertText = new Function("fmt", script.slice(i0, i1) + "; return alertText;")(fmt);
  eq("page alertText: rev row = pair name + body", alertText(a), "GBPUSD Shift SHORT: closed below the zone 1.27014-1.27050. Price 1.26990.");
  eq(
    "page alertText: mp row = pair name + body",
    alertText({ type: "mp", name: "GBPUSD", body: "Box confirmed. Sensitive level 1.27025 (box 1.27005-1.27044). Leg 1 low 1.26980, leg 2 high 1.27090. Price 1.27060." }),
    "GBPUSD Box confirmed. Sensitive level 1.27025 (box 1.27005-1.27044). Leg 1 low 1.26980, leg 2 high 1.27090. Price 1.27060."
  );
  eq("page alertText: pair row unchanged", alertText({ type: "pair", name: "GBPUSD", tf: "H1", side: "HIGH", leg: "A", edge: "last week high", level: 1.3, prec: 5 }), "GBPUSD touched last week high 1.30000");
}

// ------------------------------------------------------------------ 5. worker: mute rules (fake E8 feed, memory KV)
// A runCheck tick with: a catalog in KV, a bootstrapped GBPUSD symbol, no
// recent 1-minute candles and the chart fetches failing (the saved charts are
// kept as they are). The saved H1 chart holds the 61 sample bars, so the
// Market Reversal runner sees bar 52 (RE-TEST LONG, closed 10 min ago).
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
        levelHigh: 1.29,
        levelLow: 1.27,
        high: { state: "ARMED", alertTs: 0 },
        low: { state: "ARMED", alertTs: 0 },
        price: 1.26922,
        priceTs: barT(52),
        weekHigh: 1.29,
        weekLow: 1.2654,
        lastCandleTs: barT(12),
        bootstrapped: true,
        error: null,
      },
    },
    alerts: [],
    lastRun: 0,
    errors: [],
    fatal: null,
    pairAlerts: { v: 1, edges: {}, syms: {} },
    revAlerts: { v: 1, syms: { "H1|GBPUSD": { lastBar: barT(52) - 1 } } },
    mpAlerts: { v: 1, seen: {} },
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
          h1: ROWS,
          boxH: 1.275,
          boxL: 1.26,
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
  const now = barT(53) + 600; // bar 52 closed 10 min ago

  // Alerts ON: the rev alert is recorded unmuted.
  const kv1 = workerKv(now);
  const st1 = await workerTick(kv1, now);
  const rev1 = st1.alerts.filter((a) => a.type === "rev");
  eq(
    "worker, alerts ON: 1 rev alert (bar 52 RE-TEST LONG), not muted",
    rev1.map((a) => [a.id, a.kind, a.dir, a.muted === true, a.t, a.candleTs]),
    [["rev-GBPUSD-H1-R-" + barT(52), "retest", "LONG", false, now, barT(52)]]
  );
  ok("worker: rev alerts state saved in st.revAlerts", st1.revAlerts.syms["H1|GBPUSD"].lastBar === barT(52));
  eq("worker: second tick with the same data sends no second rev alert", (await workerTick(kv1, now + 120)).alerts.filter((a) => a.type === "rev").length, 1);

  // Alerts OFF (master switch, KV alerts_off): the rev alert is recorded muted.
  const kv2 = workerKv(now);
  kv2.alerts_off = JSON.stringify({ off: true, at: now });
  const st2 = await workerTick(kv2, now);
  const rev2 = st2.alerts.filter((a) => a.type === "rev");
  eq("worker, alerts OFF: rev alert recorded muted", rev2.map((a) => [a.id, a.muted]), [["rev-GBPUSD-H1-R-" + barT(52), true]]);

  // All three Pair Chart group switches off: the rev alert is still recorded unmuted
  // (the worker does not mute it; the phone client hides all alerts while alertsOff is true).
  const kv3 = workerKv(now);
  kv3.alerts_switches = JSON.stringify({ week: false, month: false, asia: false });
  const st3 = await workerTick(kv3, now);
  const rev3 = st3.alerts.filter((a) => a.type === "rev");
  eq("worker, group switches off: rev alert kept, not muted by them", rev3.map((a) => [a.id, a.muted === true]), [["rev-GBPUSD-H1-R-" + barT(52), false]]);
  ok("worker: the 3 group switches still mute pair alerts only", rev3.length === 1);
}

// ------------------------------------------------------------------ 6. v3.77: Market Reversals dashboard view + /api/reversals
{
  eq("dash: version + show-bars window", [REV_DASH_VERSION, REV_DASH_SHOW_BARS], [1, 20]);

  // Sample bars 0..27 closed (bar 28 still forming at barT(28) + 10): up leg with a trailing rectangle.
  const up = reversalCell(ROWS, 3600, barT(28) + 10, 0.0001);
  ok("cell bar 27: up leg + trailing rectangle + pips to the break edge", up.state === "up" && up.dir === "" && up.zoneHi > up.zoneLo && up.distPips > 0 && up.bar === barT(27));
  eq("cell: distPips = pips from the close to the rectangle low", up.distPips, Math.round(((up.close - up.zoneLo) / 0.0001) * 10) / 10);

  // Bar 28 closed (bar 29 forming): SHIFT SHORT.
  const sh = reversalCell(ROWS, 3600, barT(29) + 300, 0.0001);
  eq("cell bar 28: SHIFT SHORT, zone + break close, 0 bars", [sh.state, sh.dir, sh.bars, sh.zoneHi, sh.zoneLo, sh.breakClose, sh.distPips, sh.close, sh.bar], ["shift", "SHORT", 0, 1.2705, 1.27014, 1.2699, null, 1.2699, barT(28)]);
  const shForm = reversalCell(ROWS, 3600, barT(29) + 3599, 0.0001);
  eq("cell: forming bar 29 ignored (SHIFT SHORT 0 bars, close 1.26990, zone 1.27014-1.27050, break 1.26990)", [shForm.state, shForm.dir, shForm.bars, shForm.close, shForm.zoneLo, shForm.zoneHi, shForm.breakClose], ["shift", "SHORT", 0, 1.2699, 1.27014, 1.2705, 1.2699]);
  const sh3 = reversalCell(ROWS, 3600, barT(32) + 10, 0.0001);
  eq("cell bar 31: SHIFT SHORT still open, 3 bars since the shift", [sh3.state, sh3.dir, sh3.bars], ["shift", "SHORT", 3]);

  // Bar 35 closed: RE-TEST SHORT.
  const rt = reversalCell(ROWS, 3600, barT(36) + 10, 0.0001);
  eq("cell bar 35: RE-TEST SHORT, 0 bars", [rt.state, rt.dir, rt.bars, rt.zoneHi, rt.zoneLo, rt.breakClose], ["retest", "SHORT", 0, 1.2705, 1.27014, 1.2699]);
  eq("cell bar 39: RE-TEST SHORT 4 bars ago", reversalCell(ROWS, 3600, barT(40) + 10, 0.0001).bars, 4);

  // Bar 60 closed: newest block = SHIFT LONG bar 47, RE-TEST LONG bar 52 (8 bars ago).
  const rtL = reversalCell(ROWS, 3600, barT(60) + 3600 + 600, 0.0001);
  eq("cell bar 60: RE-TEST LONG 8 bars ago", [rtL.state, rtL.dir, rtL.bars, rtL.zoneHi, rtL.zoneLo, rtL.breakClose, rtL.close, rtL.bar], ["retest", "LONG", 8, 1.269, 1.26864, 1.26904, 1.27012, barT(60)]);
  const now60 = barT(60) + 3600 + 600;
  eq("cell: showBars window inclusive (8 bars)", [reversalCell(ROWS, 3600, now60, 0.0001, { showBars: 8 }).state, reversalCell(ROWS, 3600, now60, 0.0001, { showBars: 8 }).bars], ["retest", 8]);
  eq("cell: showBars window 7 -> current leg", reversalCell(ROWS, 3600, now60, 0.0001, { showBars: 7 }).state, "up");
  eq("cell: M15 frame on the same rows (900 s bars)", reversalCell(ROWS, 900, now60, 0.0001).state, "retest");

  // Helper series (lookback 2): bar 1 down (high 1.10060, low 1.09900); bar 2 new high sets the rectangle on bar 1.
  const headC = mkCand(
    [
      [1.1, 1.101, 1.0995, 1.1005],
      [1.1005, 1.1006, 1.099, 1.0992],
      [1.0992, 1.1015, 1.0992, 1.1012],
      [1.1012, 1.1013, 1.0985, 1.0988],
    ],
    T0,
    3600
  );
  const headRows = headC.map((c) => [c.t, c.o, c.h, c.l, c.c]);
  const leg = reversalCell(headRows, 3600, T0 + 3 * 3600, 0.0001, { lookback: 2 });
  eq("cell bars 0-2: up leg, rectangle bar 1, 22.0 pips from the close 1.10120 to 1.09900", [leg.state, leg.dir, leg.bars, leg.zoneHi, leg.zoneLo, leg.distPips, leg.close, leg.bar], ["up", "", 0, 1.1006, 1.099, 22, 1.1012, T0 + 2 * 3600]);
  const failedRows = headRows.concat([
    [T0 + 4 * 3600, 1.0988, 1.0998, 1.0985, 1.0992],
    [T0 + 5 * 3600, 1.0992, 1.1015, 1.0996, 1.1012],
  ]);
  const legF = reversalCell(failedRows, 3600, T0 + 6 * 3600 + 10, 0.0001, { lookback: 2 });
  eq("cell failed shift (bars 0-5): current leg, not a signal, no pips without a new extreme", [legF.state, legF.dir, legF.bars, legF.zoneHi, legF.zoneLo, legF.distPips], ["down", "", 0, null, null, null]);
  // Plain up trend with no down candle = no rectangle = no pips.
  const trendRows = [];
  for (let i = 0; i < 4; i++) {
    const p = 1.1 + i * 0.0005;
    trendRows.push([T0 + i * 3600, p, p + 0.0004, p - 0.0001, p + 0.0003]);
  }
  const leg0 = reversalCell(trendRows, 3600, T0 + 3 * 3600, 0.0001, { lookback: 2 });
  eq("cell trend bars 0-2: up leg without a rectangle (no zone, no pips)", [leg0.state, leg0.zoneHi, leg0.zoneLo, leg0.distPips], ["up", null, null, null]);
  // Not enough closed candles / no candles: none.
  eq("cell: no candles -> none", [reversalCell([], 3600, now60, 0.0001).state, reversalCell(null, 3600, now60, 0.0001).state], ["none", "none"]);
  eq("cell: one candle -> none", reversalCell([ROWS[0]], 3600, barT(5), 0.0001).state, "none");
  eq("cell: no close above open (doji run) keeps none", reversalCell([[T0, 1.1, 1.1, 1.1, 1.1], [T0 + 3600, 1.1, 1.1, 1.1, 1.1]], 3600, T0 + 3 * 3600, 1).state, "none");

  // Dashboard: rows follow the watch list; cells H1, M15, H8; last = newest rev alert.
  const nowD = barT(60) + 3600 + 600;
  const stD = mkState("H1", ROWS, {
    selected: ["GBPUSD", "EURUSD"],
    m15charts: { symbols: { GBPUSD: { name: "GBPUSD", prec: 5, pip: 0.0001, m15: ROWS } } },
    alerts: [
      { type: "adr", id: "x", t: 9 },
      { type: "rev", kind: "retest", dir: "LONG", sym: "GBPUSD", name: "GBPUSD", tf: "H1", t: nowD, candleTs: barT(52) },
      { type: "rev", kind: "shift", dir: "SHORT", sym: "GBPUSD", name: "GBPUSD", tf: "H1", t: 5, candleTs: barT(28) },
    ],
  });
  stD.lastRun = nowD - 30;
  const db = reversalDashboard(stD, nowD);
  eq("dashboard: ok, v, tfs, lastRun, now", [db.ok, db.v, db.tfs, db.lastRun, db.now], [true, 1, ["H1", "M15", "H8"], nowD - 30, nowD]);
  eq("dashboard: rows in watch-list order, cells per TF (missing chart -> none)", db.rows.map((r) => [r.e8, r.name, r.cells.map((c) => c.state)]), [["GBPUSD", "GBPUSD", ["retest", "retest", "none"]], ["EURUSD", "EURUSD", ["none", "none", "none"]]]);
  eq("dashboard: H1 cell = retest LONG 8 bars, break close 1.26904", [db.rows[0].cells[0].dir, db.rows[0].cells[0].bars, db.rows[0].cells[0].breakClose], ["LONG", 8, 1.26904]);
  eq("dashboard: last = newest rev alert", db.last, { kind: "retest", dir: "LONG", e8: "GBPUSD", name: "GBPUSD", tf: "H1", t: nowD, candleTs: barT(52) });
  eq("dashboard: empty state -> no rows, no last", reversalDashboard(null, 5), { ok: true, v: 1, now: 5, lastRun: 0, tfs: ["H1", "M15", "H8"], rows: [], last: null });
  eq("dashboard: no rev alert -> last null", reversalDashboard({ selected: [], alerts: [{ type: "adr" }] }, 5).last, null);
  // Chart display name comes from the chart (e.g. DOW -> US30), e8 stays the watch-list id.
  const stN = mkState("H1", ROWS, { selected: ["DOW"] });
  stN.h1charts.symbols = { DOW: { name: "US30", prec: 2, pip: 1, h1: ROWS.map((r) => [r[0], r[1] * 10000, r[2] * 10000, r[3] * 10000, r[4] * 10000]) } };
  eq("dashboard: row name from the chart, e8 = watch-list id", [reversalDashboard(stN, nowD).rows[0].e8, reversalDashboard(stN, nowD).rows[0].name], ["DOW", "US30"]);

  // Route GET /api/reversals (fake KV, no E8).
  const mkEnvR = (kv) => ({ ALERTS: { get: async (k) => (kv[k] != null ? JSON.parse(kv[k]) : null), put: async () => {} } });
  const stR = mkState("H1", ROWS, { lastRun: barT(53) + 500, alerts: [{ type: "rev", kind: "retest", dir: "LONG", sym: "GBPUSD", name: "GBPUSD", tf: "H1", t: barT(53) + 600, candleTs: barT(52) }] });
  const r1 = await worker.fetch(new Request("http://phone.test/api/reversals"), mkEnvR({ state: JSON.stringify(stR) }));
  const b1 = await r1.json();
  eq("route /api/reversals: 200, v1, row + cells + last + alertsOff false", [r1.status, b1.ok, b1.v, b1.rows.length, b1.rows[0].cells.map((c) => c.state), b1.last.kind, b1.last.dir, b1.alertsOff], [200, true, 1, 1, ["retest", "none", "none"], "retest", "LONG", false]);
  const r2 = await worker.fetch(new Request("http://phone.test/api/reversals"), mkEnvR({ state: JSON.stringify(stR), alerts_switches: JSON.stringify({ week: false, month: false, asia: false }) }));
  eq("route /api/reversals: all 3 pair switches off -> alertsOff true", [r2.status, (await r2.json()).alertsOff], [200, true]);
  const r3 = await worker.fetch(new Request("http://phone.test/api/reversals"), mkEnvR({ state: JSON.stringify(stR), kill_switch: JSON.stringify({ v: 1, off: true, at: 1, onAt: 0, snapshot: null }) }));
  eq("route /api/reversals: kill switch off -> alertsOff true", [r3.status, (await r3.json()).alertsOff], [200, true]);
  const r4 = await worker.fetch(new Request("http://phone.test/api/reversals"), mkEnvR({}));
  const b4 = await r4.json();
  eq("route /api/reversals: no state yet -> 200, empty rows, last null", [r4.status, b4.ok, b4.v, b4.rows, b4.last, b4.alertsOff], [200, true, 1, [], null, false]);
}

if (failed === 0) console.log("\nreversal-alerts-test: all checks passed");
else {
  console.log("\nreversal-alerts-test: " + failed + " check(s) FAILED");
  process.exit(1);
}
