// Local tests for the box sweep alert (no network).
// Run: node alerts/box-test.mjs
import {
  BOX_BARS,
  BOX_COOLDOWN_BARS,
  BOX_MAX_AGE_SEC,
  BOX_EVAL_BARS,
  BOX_PAGE_HTML,
  closedBoxBars,
  boxSweeps,
  stepBoxSym,
  buildBoxAlert,
  runBoxAlerts,
  boxStats,
  buildBoxStatus,
  updateBoxRecs,
} from "./box_alert.mjs";
import { alertTitle, alertBody } from "./termux-client.mjs";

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

const T0 = Date.UTC(2026, 11, 23, 0, 0) / 1000; // 2026-12-23 00:00 UTC
const B = 300;
const bar = (i, o, h, l, c) => [T0 + i * B, o, h, l, c];
const flat = (i) => bar(i, 95, 100, 90, 95);

// ---------- closedBoxBars ----------
{
  const m5 = [];
  for (let i = 0; i <= 8; i++) m5.push(flat(i));
  m5.push([T0 + 9 * B, 95, "x", 90, 95]); // invalid row: ignored
  eq("closed: forming bucket 8 left out before bar close", closedBoxBars(m5, T0 + 9 * B - 1).length, 8);
  eq("closed: bucket 8 closed at t + 300", closedBoxBars(m5, T0 + 9 * B).length, 9);
  eq("closed: sorted by t, one row per bucket", closedBoxBars([flat(2), flat(0), flat(2), flat(1)], T0 + 10 * B).map((b) => (b.t - T0) / B), [0, 1, 2]);
  eq("closed: non-array / bad rows dropped", closedBoxBars([null, [1, 2], flat(1)], T0 + 10 * B).length, 1);
}

// ---------- boxSweeps ----------
{
  const box = [];
  for (let i = 0; i < BOX_BARS; i++) box.push(flat(i));
  const sig = boxSweeps([...box, bar(8, 95, 101, 90, 96)]);
  eq("sweep: high above box high, close back inside -> 1 signal", sig.map((s) => [s.t, s.boxHigh, s.boxLow, s.close]), [[T0 + 8 * B, 100, 90, 96]]);
  eq("sweep: close above the box high is no trap", boxSweeps([...box, bar(8, 95, 101, 90, 100.5)]).length, 0);
  eq("sweep: close at/below the box low is no trap", boxSweeps([...box, bar(8, 95, 101, 90, 90), bar(8, 95, 101, 89, 89.5)]).length, 0);
  eq("sweep: no sweep of the high -> no signal", boxSweeps([...box, bar(8, 95, 99, 90, 96)]).length, 0);
  eq("sweep: fewer bars than the box -> no signal", boxSweeps(box).length, 0);
}

// ---------- stepBoxSym ----------
{
  // First look: marks the newest closed bar, no alert on old bars.
  const rows = [];
  for (let i = 0; i <= 8; i++) rows.push(i === 8 ? bar(i, 95, 101, 90, 96) : flat(i));
  let r = stepBoxSym(null, rows, T0 + 9 * B);
  eq("first look: bootstrap marks newest closed bar, no alert", [r.state.lastBar, r.state.lastSignal, r.alerts.length], [T0 + 8 * B, 0, 0]);

  // Next bar 9 sweeps the box (bars 1..8 high = 101) and closes inside.
  rows.push(bar(9, 95, 102.5, 90, 97));
  r = stepBoxSym(r.state, rows, T0 + 10 * B);
  eq("signal: one alert on bar 9", r.alerts.map((s) => [s.t, s.boxHigh, s.boxLow]), [[T0 + 9 * B, 101, 90]]);
  eq("state: lastSignal + lastBar moved", [r.state.lastBar, r.state.lastSignal], [T0 + 9 * B, T0 + 9 * B]);

  // Same bars again: no repeat.
  const again = stepBoxSym(r.state, rows, T0 + 10 * B);
  eq("dedupe: same bar does not alert twice", [again.alerts.length, again.state.lastBar], [0, T0 + 9 * B]);

  // Cooldown: bars 10..18 flat, bar 19 sweeps (10 bars after the first alert) -> blocked.
  for (let i = 10; i <= 18; i++) rows.push(bar(i, 94, 96, 91, 94));
  rows.push(bar(19, 94, 98, 91, 94));
  let s1 = stepBoxSym(r.state, rows, T0 + 20 * B);
  eq("cooldown: sweep 10 bars later is inside the 17-bar wait", [s1.alerts.length, s1.state.lastBar, s1.state.lastSignal], [0, T0 + 19 * B, T0 + 9 * B]);
  eq("cooldown: constant matches 2 x box + 1", BOX_COOLDOWN_BARS, 17);

  // Bars 20..25 flat, bar 26 sweeps (box = bars 18..25 high 98); 17 bars after the first alert -> allowed.
  for (let i = 20; i <= 25; i++) rows.push(bar(i, 94, 96, 91, 94));
  rows.push(bar(26, 94, 99.5, 91, 95));
  const s2 = stepBoxSym(s1.state, rows, T0 + 27 * B);
  eq("cooldown: sweep 17 bars later alerts", s2.alerts.map((s) => [s.t, s.boxHigh, s.close]), [[T0 + 26 * B, 98, 95]]);

  // Max age: a sweep bar that closed more than 30 min ago does not alert.
  const old = [];
  for (let i = 0; i <= 8; i++) old.push(i === 8 ? bar(i, 95, 101, 90, 96) : flat(i));
  const nowOld = T0 + 8 * B + B + BOX_MAX_AGE_SEC + 1;
  const s3 = stepBoxSym({ lastBar: T0 + 7 * B, lastSignal: 0 }, old, nowOld);
  eq("max age: old sweep skipped, marker moves up", [s3.alerts.length, s3.state.lastBar], [0, T0 + 8 * B]);

  // No bars at all: state stays.
  eq("empty charts: state unchanged", stepBoxSym({ lastBar: 5, lastSignal: 0 }, [], T0 + 10 * B), { state: { lastBar: 5, lastSignal: 0 }, alerts: [] });
}

// ---------- alert text = symbol + timeframe only ----------
{
  const a = buildBoxAlert("NSDQ", { t: T0 + 8 * B, boxHigh: 100, boxLow: 90 }, T0 + 9 * B);
  eq("alert: shape", [a.id, a.type, a.sym, a.tf, a.candleTs], ["box-NSDQ-5m-" + (T0 + 8 * B), "box", "NSDQ", "5m", T0 + 8 * B]);
  // Box sweeps are a paper record on the /box page now: no push, no phone alert.
  eq("alert: title + body = symbol + timeframe (paper record text)", [a.title, a.body], ["NSDQ 5m", "NSDQ 5m"]);
  eq("termux client: old box record title and body still readable", [alertTitle(a), alertBody(a)], ["NSDQ 5m", "NSDQ 5m"]);
  eq("termux client: Pair Chart alert title and body (type pair)", [alertTitle({ type: "pair", title: "Pair Chart · GBPUSD H1", body: "leg A: touched last week high 1.30000. Price 1.30050." }), alertBody({ type: "pair", title: "Pair Chart · GBPUSD H1", body: "leg A: touched last week high 1.30000. Price 1.30050." })], ["Pair Chart · GBPUSD H1", "leg A: touched last week high 1.30000. Price 1.30050."]);
  eq("termux client: tracker title and body", [alertTitle({ type: "tracker", title: "TT", body: "BB" }), alertBody({ type: "tracker", title: "TT", body: "BB" })], ["TT", "BB"]);
  eq("termux client: weekly alert text unchanged", alertTitle({ sym: "GBPUSD", name: "GBPUSD", side: "HIGH", kind: "touch" }), "BTMMHACK: GBPUSD touched last week HIGH");
}

// ---------- runBoxAlerts (from st.charts + st.selected) ----------
{
  const m5 = [];
  for (let i = 0; i <= 8; i++) m5.push(i === 8 ? bar(i, 95, 101, 90, 96) : flat(i));
  const st = {
    selected: ["NSDQ", "GBPUSD"],
    charts: { symbols: { NSDQ: { e8: "NSDQ", m5: m5.slice() }, GBPUSD: { e8: "GBPUSD", m5: m5.slice() }, OLD: { e8: "OLD", m5: m5.slice() } } },
    box: { v: 1, syms: { OLD: { lastBar: 1, lastSignal: 0 } } },
  };
  eq("run: bootstrap run makes no alert", runBoxAlerts(st, T0 + 9 * B).length, 0);
  eq("run: state per selected pair, removed pair pruned", Object.keys(st.box.syms).sort(), ["GBPUSD", "NSDQ"]);
  // Two new bars: bar 9 is a sweep for NSDQ only (GBPUSD stays flat).
  for (const id of ["NSDQ", "GBPUSD"]) st.charts.symbols[id].m5.push(id === "NSDQ" ? bar(9, 95, 102.5, 90, 97) : flat(9));
  st.charts.symbols.NSDQ.m5[9] = bar(9, 95, 102.5, 90, 97);
  st.charts.symbols.GBPUSD.m5[9] = bar(9, 95, 100, 90, 95);
  const alerts = runBoxAlerts(st, T0 + 10 * B);
  eq("run: one box alert for NSDQ, text NSDQ 5m", alerts.map((a) => [a.type, a.title, a.body]), [["box", "NSDQ 5m", "NSDQ 5m"]]);
  eq("run: no repeat on the next run", runBoxAlerts(st, T0 + 10 * B).length, 0);
  // Non-selected chart is ignored.
  st.charts.symbols.OLD.m5.push(bar(9, 95, 102.5, 90, 97));
  eq("run: chart of a non-selected pair is ignored", runBoxAlerts(st, T0 + 10 * B).length, 0);
}

// ---------- live paper record: what price did after the alert ----------
{
  const ch = { e8: "NSDQ", pip: 1, prec: 2, day: "2026-12-23", m5: [] };
  for (let i = 0; i <= 8; i++) ch.m5.push(i === 8 ? bar(i, 95, 101, 90, 96) : flat(i));
  const st = { selected: ["NSDQ"], charts: { symbols: { NSDQ: ch } }, box: { v: 1, syms: {}, recs: [] } };
  eq("recs: bootstrap makes no record", [runBoxAlerts(st, T0 + 9 * B).length, st.box.recs.length], [0, 0]);
  ch.m5.push(bar(9, 95, 102.5, 90, 97));
  const a1 = runBoxAlerts(st, T0 + 10 * B);
  eq("recs: alert makes one open record", [a1.length, st.box.recs.length, st.box.recs[0].sym, st.box.recs[0].entry, st.box.recs[0].boxLow, st.box.recs[0].sweepHigh, st.box.recs[0].status, st.box.recs[0].n], [1, 1, "NSDQ", 97, 90, 102.5, "open", 0]);
  eq("recs: alert carries sweep high + entry", [a1[0].sweepHigh, a1[0].entry], [102.5, 97]);
  // Bar 10 falls through the box low 90 before the sweep high 102.5 -> target first.
  ch.m5.push(bar(10, 97, 97.5, 88.5, 91));
  runBoxAlerts(st, T0 + 11 * B);
  const r1 = st.box.recs[0];
  eq("recs: target first (box low before sweep high)", [r1.status, r1.first, r1.targetHit, r1.stopHit, r1.n, r1.barsToFirst, r1.note, r1.retPips, r1.favPips, r1.advPips], ["done", "target", true, false, 1, 1, "target first", 6, 8.5, 0.5]);
  const s1 = boxStats(st.box.recs);
  eq("stats: one target, 100 %", [s1.total, s1.done, s1.open, s1.target, s1.stop, s1.neither, s1.targetPct, s1.avgFavPips, s1.avgRetPips], [1, 1, 0, 1, 0, 0, 100, 8.5, 6]);

  // Stop first: the sweep high is touched before the box low.
  const ch2 = { e8: "GBPUSD", pip: 0.0001, prec: 5, day: "2026-12-23", m5: [] };
  for (let i = 0; i <= 8; i++) ch2.m5.push([T0 + i * B, 1.095, 1.099, 1.091, 1.095]);
  ch2.m5[8] = [T0 + 8 * B, 1.095, 1.1, 1.09, 1.096];
  const st2 = { selected: ["GBPUSD"], charts: { symbols: { GBPUSD: ch2 } }, box: { v: 1, syms: {}, recs: [] } };
  runBoxAlerts(st2, T0 + 9 * B);
  ch2.m5.push([T0 + 9 * B, 1.095, 1.1005, 1.09, 1.097]);
  const a2 = runBoxAlerts(st2, T0 + 10 * B);
  eq("recs2: alert on the sweep", [a2.length, a2[0] && a2[0].title, st2.box.recs[0].boxHigh, st2.box.recs[0].sweepHigh, st2.box.recs[0].entry], [1, "GBPUSD 5m", 1.1, 1.1005, 1.097]);
  ch2.m5.push([T0 + 10 * B, 1.097, 1.1006, 1.096, 1.099]);
  runBoxAlerts(st2, T0 + 11 * B);
  eq("recs2: stop first", [st2.box.recs[0].status, st2.box.recs[0].first, st2.box.recs[0].stopHit, st2.box.recs[0].targetHit, st2.box.recs[0].n, st2.box.recs[0].retPips], ["done", "stop", true, false, 1, -20]);

  // Timeout: no level touched inside 17 bars; ret pips at the 17th close.
  const ch3 = { e8: "DAX", pip: 1, prec: 2, day: "2026-12-23", m5: [] };
  for (let i = 0; i <= 8; i++) ch3.m5.push([T0 + i * B, 95, 100, 90, 95]);
  const st3 = { selected: ["DAX"], charts: { symbols: { DAX: ch3 } }, box: { v: 1, syms: {}, recs: [] } };
  runBoxAlerts(st3, T0 + 9 * B);
  ch3.m5.push([T0 + 9 * B, 95, 101, 90, 96]);
  runBoxAlerts(st3, T0 + 10 * B);
  for (let i = 10; i < 10 + BOX_EVAL_BARS; i++) ch3.m5.push([T0 + i * B, 96, 99, 93, 96 - (i - 10) * 0.1]);
  runBoxAlerts(st3, T0 + (10 + BOX_EVAL_BARS) * B);
  const r3 = st3.box.recs[0];
  eq("recs3: timeout after 17 bars, neither level", [r3.status, r3.first, r3.n, r3.note, r3.targetHit, r3.stopHit], ["done", "", 17, "timeout", false, false]);
  eq("recs3: ret pips at the 17th close", r3.retPips, 1.6);
  const s3 = boxStats(st3.box.recs);
  eq("stats3: neither counts, targetPct null without a decided trade", [s3.total, s3.done, s3.neither, s3.targetPct, s3.avgRetPips, s3.avgFavPips], [1, 1, 1, null, 1.6, 3]);

  // Same bar touches both levels -> first "both", not counted as target or stop.
  const ch4 = { e8: "DOW", pip: 1, prec: 2, day: "2026-12-23", m5: [] };
  for (let i = 0; i <= 8; i++) ch4.m5.push([T0 + i * B, 95, 100, 90, 95]);
  const st4 = { selected: ["DOW"], charts: { symbols: { DOW: ch4 } }, box: { v: 1, syms: {}, recs: [] } };
  runBoxAlerts(st4, T0 + 9 * B);
  ch4.m5.push([T0 + 9 * B, 95, 101, 90, 96]);
  runBoxAlerts(st4, T0 + 10 * B);
  ch4.m5.push([T0 + 10 * B, 96, 102, 89, 95]);
  runBoxAlerts(st4, T0 + 11 * B);
  eq("recs4: target and stop in the same bar -> both", [st4.box.recs[0].first, st4.box.recs[0].bothSameBar, st4.box.recs[0].targetHit, st4.box.recs[0].stopHit], ["both", true, true, true]);
  const s4 = boxStats(st4.box.recs);
  eq("stats4: both not counted as target or stop", [s4.target, s4.stop, s4.both, s4.decided, s4.targetPct], [0, 0, 1, 0, null]);

  // A past-day record closes when the chart moves to a new day.
  const st5 = { box: { v: 1, syms: {}, recs: [{ ...st.box.recs[0], status: "open" }] }, charts: { symbols: { NSDQ: { ...ch, day: "2026-12-24" } } } };
  updateBoxRecs(st5, T0 + 86400);
  eq("recs: day end closes an open record", [st5.box.recs[0].status, st5.box.recs[0].note, st5.box.recs[0].n], ["done", "day end", 1]);

  // Status + page.
  const bs = buildBoxStatus({ box: { syms: { NSDQ: {} }, recs: st.box.recs } }, T0 + 12 * B);
  eq("status: today + stats + seen", [bs.ok, bs.seen, bs.today.length, bs.todayStats.total, bs.todayStats.target, bs.stats.total], [true, 1, 1, 1, 1, 1]);
  eq("page /box: api + fx markup + record legend", [BOX_PAGE_HTML.includes("/api/box"), BOX_PAGE_HTML.includes('data-fx="recent"'), !BOX_PAGE_HTML.includes("fx-laser-a") && !BOX_PAGE_HTML.includes("fx-frame"), BOX_PAGE_HTML.includes("Live paper record"), BOX_PAGE_HTML.includes("not financial advice")], [true, true, true, true, true]);
  eq("alert: prec kept on the box alert", buildBoxAlert("NSDQ", { t: T0 + 8 * B, boxHigh: 100, boxLow: 90, high: 101, close: 96 }, T0 + 9 * B, "5m", 5).prec, 5);
  let jsErr = "";
  try {
    new Function(BOX_PAGE_HTML.split("<script>")[1].split("</script>")[0]);
  } catch (e) {
    jsErr = String((e && e.message) || e);
  }
  eq("page /box: script syntax ok", jsErr, "");
}

console.log(failed ? "\n" + failed + " FAILED" : "\nall box alert tests passed");
process.exit(failed ? 1 : 0);
