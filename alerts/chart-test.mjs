// Unit checks for the chart module (pair_chart.mjs): the three Pair Chart
// widget cards on GET /api/charts v8 (H1 last-week box from st.h1charts v3,
// H8 last-month box from st.h8charts v4, M1 first-half-hour boxes from
// st.shortcharts v2), the High/Low Break widget 5-minute chart from
// st.hl5charts v1 (hlFrom, hl5), the live bid/ask quotes (spread) and the
// internal M5 day charts (box sweep alerts + Asia report). The M15 and M5
// cards of wire v6 are removed (v3.14).
// Run: node alerts/chart-test.mjs
// Read only research code. No orders. Not financial advice.

import {
  CHART_VERSION,
  ASIA_START_SEC,
  ASIA_END_SEC,
  CHART_END_SEC,
  M5_SEC,
  ASIA_BUCKETS,
  CHART_BUCKETS,
  CHART_BACKFILL_AFTER_SEC,
  CHART_KEEP_DAYS,
  CHARTS_WIRE_VERSION,
  dateOf,
  dayStartOf,
  roundTo,
  mergeM5,
  asiaRange,
  emptyCharts,
  refreshCharts,
  H1_CHART_VERSION,
  H1_SEC,
  WEEK_SEC,
  H1_BACKFILL_AFTER_SEC,
  h1WeekStart,
  normalizeH1,
  mergeH1,
  h1Box,
  emptyH1Charts,
  refreshH1Charts,
  H8_CHART_VERSION,
  H8_SEC,
  H8_BACKFILL_AFTER_SEC,
  monthStartOf,
  prevMonthStart,
  nextMonthStart,
  buildH8,
  mergeH8,
  h8Box,
  emptyH8Charts,
  refreshH8Charts,
  normalizeBars,
  SHORT_CHART_VERSION,
  M1_SEC,
  SHORT_WIN_SEC,
  M1_WIN_BUCKETS,
  M1_BOX_SEC,
  SHORT_KEEP_SEC,
  M1_KEEP_BUCKETS,
  SHORT_BACKFILL_AFTER_SEC,
  SHORT_EXT_SLOTS,
  mergeM1,
  buildM1Boxes,
  shortView,
  emptyShortCharts,
  refreshShortCharts,
  HL5_CHART_VERSION,
  HL5_KEEP_SEC,
  HL5_KEEP_BUCKETS,
  HL5_BACKFILL_AFTER_SEC,
  HL4_SEC,
  hl5View,
  emptyHl5Charts,
  refreshHl5Charts,
  M15_CHART_VERSION,
  M15_SEC,
  M15_WIN_SEC,
  M15_WIN_BUCKETS,
  M15_KEEP_SEC,
  M15_KEEP_BUCKETS,
  M15_BACKFILL_AFTER_SEC,
  mergeM15,
  m15View,
  emptyM15Charts,
  refreshM15Charts,
  TICKS_URL,
  TICKS_FRESH_SEC,
  refreshTicks,
  ticksView,
  buildChartsStatus,
} from "./pair_chart.mjs";

let pass = 0;
let fail = 0;
function eq(name, got, want) {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a === b) {
    pass++;
  } else {
    fail++;
    console.log("FAIL " + name + "\n  got  " + a + "\n  want " + b);
  }
}
function ok(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL " + name);
  }
}

const DAY_START = Date.UTC(2026, 11, 23, 0, 0, 0) / 1000; // 2026-12-23 00:00 UTC
const DAY = 86400;

// E8-style 1-minute candles starting at dayStart + offSec, count bars, base price.
function mk1m(dayStart, offSec, count, base = 100, step = 0.01) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = roundTo(base + i * step, 2);
    out.push({ timestamp: dayStart + offSec + i * 60, open: o, high: roundTo(o + 0.05, 2), low: roundTo(o - 0.04, 2), close: roundTo(o + 0.02, 2), volume: 1 });
  }
  return out;
}

// ---------- constants ----------
eq("version", CHART_VERSION, 2);
eq("asia window", [ASIA_START_SEC, ASIA_END_SEC], [0, 25200]);
eq("asia buckets", ASIA_BUCKETS, 84);
eq("day end (no candle limit)", CHART_END_SEC, 86400);
eq("chart buckets (whole UTC day)", CHART_BUCKETS, 288);
eq("m5", M5_SEC, 300);
eq("dateOf", dateOf(DAY_START + 3600), "2026-12-23");
eq("dayStartOf", dayStartOf(DAY_START + 86399), DAY_START);
eq("roundTo 5", roundTo(1.234567, 5), 1.23457);
eq("roundTo 2", roundTo(26119.944, 2), 26119.94);

// ---------- mergeM5 ----------
// 10 one-minute bars 00:00..00:09 -> 2 buckets.
const b1 = mk1m(DAY_START, 0, 10, 100);
const m = mergeM5([], b1, DAY_START, { prec: 2 });
eq("merge: 10 1m bars -> 2 buckets", m.length, 2);
eq("merge: bucket 00:00 t", m[0][0], DAY_START);
eq("merge: bucket 00:05 t", m[1][0], DAY_START + 300);
eq("merge: bucket 00:00 open = first 1m open", m[0][1], 100);
eq("merge: bucket 00:00 close = last 1m close", m[0][4], roundTo(100 + 4 * 0.01 + 0.02, 2));
eq("merge: bucket 00:00 high = max high", m[0][2], roundTo(100 + 4 * 0.01 + 0.05, 2));
eq("merge: bucket 00:00 low = min low", m[0][3], roundTo(100 - 0.04, 2));
eq("merge: sorted ascending", m[0][0] < m[1][0], true);

// Incremental: add 1m bars 00:09..00:14 to the saved list (forming bucket 00:05).
const b2 = mk1m(DAY_START, 9 * 60, 6, 100);
const m2 = mergeM5(m, b2, DAY_START, { prec: 2 });
eq("merge step: 3 buckets", m2.length, 3);
eq("merge step: bucket 00:00 unchanged", m2[0], m[0]);
eq("merge step: new bucket 00:10", m2[2][0], DAY_START + 600);
eq("merge step: bucket 00:05 close = newest 1m bar in that bucket (00:09)", m2[1][4], 100.02);

// Backfill: 1m bars 00:00..00:14 merged into a list that started at 00:05.
const partial = [m2[1], m2[2]];
const m3 = mergeM5(partial, mk1m(DAY_START, 0, 15, 100), DAY_START, { prec: 2 });
eq("backfill: fills the missed bucket 00:00", m3.length, 3);
eq("backfill: 00:00 equals the incremental result", m3[0], m2[0]);
eq("backfill: 00:05 open from earlier bar kept/updated", m3[1][1], roundTo(100 + 5 * 0.01, 2));

// Earlier bar lowers/raises bucket open and range.
const early = [{ timestamp: DAY_START + 5 * 60, open: 99, high: 101, low: 98, close: 99.5 }, { timestamp: DAY_START + 6 * 60, open: 99.5, high: 99.6, low: 97, close: 99 }];
const m4 = mergeM5([[DAY_START + 300, 100, 100.2, 99.9, 100.1]], early, DAY_START, { prec: 2 });
eq("merge: earlier backfill bar sets the open", m4[0][1], 99);
eq("merge: earlier backfill bar widens the range", [m4[0][2], m4[0][3]], [101, 97]);
eq("merge: close = newest merged bar close", m4[0][4], 99);

// Window: default is the whole UTC day (no candle limit at 07:00 UTC).
const lateBars = [
  { timestamp: DAY_START + 6 * 3600 + 58 * 60, open: 1.2, high: 1.3, low: 1.1, close: 1.25 },
  { timestamp: DAY_START + 6 * 3600 + 59 * 60, open: 1.25, high: 1.31, low: 1.24, close: 1.3 },
  { timestamp: DAY_START + 7 * 3600, open: 1.3, high: 1.9, low: 0.5, close: 1.4 },
  { timestamp: DAY_START + 7 * 3600 + 60, open: 1.4, high: 2.0, low: 0.4, close: 1.5 },
  { timestamp: DAY_START + 23 * 3600 + 58 * 60, open: 1.5, high: 1.6, low: 1.45, close: 1.55 },
  { timestamp: DAY_START + 23 * 3600 + 59 * 60, open: 1.55, high: 1.62, low: 1.5, close: 1.6 },
  { timestamp: DAY_START + DAY, open: 9, high: 9.5, low: 8.5, close: 9.2 },
  { timestamp: DAY_START - 60, open: 1.0, high: 5, low: 0.1, close: 1.0 },
];
const mDay = mergeM5([], lateBars, DAY_START, { prec: 5 });
eq("merge day: 06:55, 07:00 and 23:55 buckets, no limit at 07:00", mDay.map((r) => (r[0] - DAY_START) / M5_SEC), [83, 84, 287]);
eq("merge day: 07:00 bucket kept its own bars (not the spike rule)", [mDay[1][1], mDay[1][2], mDay[1][3], mDay[1][4]], [1.3, 2.0, 0.4, 1.5]);
eq("merge day: 23:55 bucket close = 23:59 bar", mDay[2][4], 1.6);
eq("merge day: next day 00:00 and yesterday 23:59 excluded", mDay.length, 3);

// Asia-window option (old names kept): 07:00 (25200) is outside, 06:59 is inside bucket 06:55 (index 83).
const m5 = mergeM5([], lateBars, DAY_START, { prec: 5, asiaTo: ASIA_END_SEC });
eq("merge asiaTo: only 06:58 and 06:59 inside the Asia window", m5.length, 1);
eq("merge asiaTo: last bucket starts 06:55", m5[0][0], DAY_START + 6 * 3600 + 55 * 60);
eq("merge asiaTo: bucket index 83 of 84", (m5[0][0] - DAY_START) / M5_SEC, 83);
eq("merge asiaTo: 07:00 spike excluded (low from 06:58 bar)", [m5[0][2], m5[0][3]], [1.31, 1.1]);
eq("merge asiaTo: open = first available 1m bar (06:58)", m5[0][1], 1.2);
eq("merge asiaTo: close = newest 1m close (06:59)", m5[0][4], 1.3);
// Saved rows outside the requested window are dropped (old 07:00-12:00 list trimmed with asiaTo).
const mTrim = mergeM5(mDay, [], DAY_START, { asiaTo: ASIA_END_SEC });
eq("merge asiaTo: saved rows after 07:00 dropped", mTrim.map((r) => (r[0] - DAY_START) / M5_SEC), [83]);
// opts.from / opts.to work too (e.g. only the afternoon).
const mPm = mergeM5(mDay, [], DAY_START, { from: 12 * 3600, to: CHART_END_SEC });
eq("merge from/to: afternoon only", mPm.map((r) => (r[0] - DAY_START) / M5_SEC), [287]);

// Garbage input and precision.
eq("merge: empty", mergeM5([], [], DAY_START), []);
eq("merge: bad rows ignored", mergeM5([[1, 2]], [null, { timestamp: "x" }, [DAY_START, NaN, 1, 1, 1]], DAY_START), []);
const idxBars = [{ timestamp: DAY_START + 60, open: 26119.944, high: 26120.555, low: 26118.111, close: 26119.999 }];
const mi = mergeM5([], idxBars, DAY_START, { prec: 2 });
eq("merge: index prec 2", mi[0], [DAY_START, 26119.94, 26120.56, 26118.11, 26120]);
const mfx = mergeM5([{ t: 1 }], [{ timestamp: DAY_START, open: 1.278571, high: 1.278579, low: 1.278111, close: 1.278551 }], DAY_START, { prec: 5 });
eq("merge: fx prec 5", mfx[0], [DAY_START, 1.27857, 1.27858, 1.27811, 1.27855]);

// ---------- asiaRange ----------
eq("asiaRange: high/low", asiaRange(m5), { h: 1.31, l: 1.1, n: 1 });
eq("asiaRange: empty", asiaRange([]), { h: null, l: null, n: 0 });
eq("asiaRange: full session", (() => { const r = asiaRange(mergeM5([], mk1m(DAY_START, 0, 420, 100), DAY_START, { prec: 2 })); return [r.h, r.l, r.n]; })(), [roundTo(100 + 419 * 0.01 + 0.05, 2), roundTo(100 - 0.04, 2), 84]);
// The gold box ignores candles after 07:00 UTC: the 07:00-07:04 spike does not move it.
eq("asiaRange: toTs = 07:00 ignores later buckets", (() => { const r = asiaRange(mDay, DAY_START + ASIA_END_SEC); return [r.h, r.l, r.n]; })(), [1.31, 1.1, 1]);
eq("asiaRange: without toTs the whole day counts", (() => { const r = asiaRange(mDay); return [r.h, r.l, r.n]; })(), [2.0, 0.4, 3]);

// ---------- refreshCharts ----------
const SYMS = [
  { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001 },
  { e8: "DAX", name: "GER30", prec: 2, pip: 1 },
];

function fakeEnv() {
  const calls = [];
  const e8Call = async (env, tool, args) => {
    calls.push({ tool, args });
    return { candles: [] };
  };
  return { calls, e8Call };
}

// A) first run of the day at 03:00 UTC with only the last 8 minutes -> one backfill per pair.
{
  const now = DAY_START + 3 * 3600;
  const env = fakeEnv();
  env.e8Call = async (e, tool, args) => {
    env.calls.push({ tool, args });
    return { candles: mk1m(DAY_START, 0, 180, 100) }; // 00:00..02:59
  };
  const st = { selected: ["GBPUSD", "DAX"], charts: emptyCharts() };
  const recent = {
    GBPUSD: mk1m(DAY_START, 173 * 60, 8, 100), // 02:53..03:00
    DAX: mk1m(DAY_START, 173 * 60, 8, 100),
  };
  const c = await refreshCharts(env, st, now, env.e8Call, SYMS, recent);
  eq("A: backfill call once per pair", env.calls.length, 2);
  eq("A: backfill args", [env.calls[0].tool, env.calls[0].args.resolution, env.calls[0].args.from, env.calls[0].args.to], ["e8_trade_history", "1", DAY_START, now]);
  eq("A: state version", c.v, 2);
  eq("A: builtAt", c.builtAt, now);
  eq("A: day", c.day, "2026-12-23");
  eq("A: 00:00..03:00 = 37 buckets", c.symbols.GBPUSD.m5.length, 37);
  eq("A: last bucket 03:00 (forming)", c.symbols.GBPUSD.m5[36][0], DAY_START + 3 * 3600);
  eq("A: stripped symbol fields", [c.symbols.DAX.e8, c.symbols.DAX.name, c.symbols.DAX.prec, c.symbols.DAX.pip], ["DAX", "GER30", 2, 1]);
  eq("A: closed false at 03:00", c.symbols.GBPUSD.closed, false);
  eq("A: asiaH / asiaL from the session", [c.symbols.GBPUSD.asiaH, c.symbols.GBPUSD.asiaL], [roundTo(100 + 179 * 0.01 + 0.05, 2), roundTo(100 - 0.04, 2)]);
  eq("A: updatedAt", c.symbols.GBPUSD.updatedAt, now);
  eq("A: no errors", c.errors, []);

  // B) next run 2 minutes later, fresh bars -> no E8 call, buckets grow.
  const now2 = now + 120;
  const env2 = fakeEnv();
  const recent2 = { GBPUSD: mk1m(DAY_START, 179 * 60, 8, 100), DAX: mk1m(DAY_START, 179 * 60, 8, 100) };
  const c2 = await refreshCharts(env2, st, now2, env2.e8Call, SYMS, recent2);
  eq("B: no backfill call in the normal path", env2.calls.length, 0);
  eq("B: 38 buckets", c2.symbols.GBPUSD.m5.length, 38);
  eq("B: last bucket 03:05", c2.symbols.GBPUSD.m5[37][0], DAY_START + 3 * 3600 + 300);
  eq("B: bucket 03:00 open = the 03:00 1m bar open", c2.symbols.GBPUSD.m5[36][1], 100.01);
eq("B: bucket 03:00 close = 03:04 1m close", c2.symbols.GBPUSD.m5[36][4], 100.07);
  eq("B: builtAt updated", c2.builtAt, now2);

  // C) gap: next run 10 minutes later -> backfill again, no holes.
  const now3 = now2 + 600;
  const env3 = fakeEnv();
  env3.e8Call = async (e, tool, args) => {
    env3.calls.push({ tool, args });
    return { candles: mk1m(DAY_START, 0, 185, 100) }; // 00:00..03:04 (and the 8 recent bars cover the rest)
  };
  const recent3 = { GBPUSD: mk1m(DAY_START, 183 * 60, 8, 100), DAX: mk1m(DAY_START, 183 * 60, 8, 100) }; // 03:03..03:10
  const c3 = await refreshCharts(env3, st, now3, env3.e8Call, SYMS, recent3);
  eq("C: gap triggers backfill", env3.calls.length, 2);
  eq("C: continuous buckets 00:00..03:10 = 39", c3.symbols.GBPUSD.m5.length, 39);
  eq("C: last bucket 03:10", c3.symbols.GBPUSD.m5[38][0], DAY_START + 3 * 3600 + 600);
  const t0 = c3.symbols.GBPUSD.m5[0][0];
  ok("C: 5-minute spacing", c3.symbols.GBPUSD.m5.every((r, i) => r[0] === t0 + i * 300));

  // G) after 07:00 the chart keeps growing: the 07:00 bucket is added, closed = true.
  const nowG = DAY_START + 7 * 3600 + 60; // 07:01 UTC, one minute after the 07:00 run
  const stG = { selected: ["GBPUSD", "DAX"], charts: { v: 2, builtAt: DAY_START + 7 * 3600, day: "2026-12-23", symbols: { GBPUSD: { ...c3.symbols.GBPUSD, updatedAt: DAY_START + 7 * 3600 } }, errors: [] } };
  const envG = fakeEnv();
  const recentG = { GBPUSD: mk1m(DAY_START, 7 * 3600 - 7 * 60, 8, 110, 0.1) }; // 06:53..07:00 (prices 110.0..110.7)
  const cG = await refreshCharts(envG, stG, nowG, envG.e8Call, SYMS, recentG);
  eq("G: no backfill right after 07:00", envG.calls.length, 0);
  eq("G: 07:00 bucket added after London open", cG.symbols.GBPUSD.m5[cG.symbols.GBPUSD.m5.length - 1][0], DAY_START + 7 * 3600);
  eq("G: 39 saved buckets + 06:50, 06:55, 07:00 = 42", cG.symbols.GBPUSD.m5.length, 42);
  eq("G: closed true after 07:00", cG.symbols.GBPUSD.closed, true);
  eq("G: builtAt fresh", cG.builtAt, nowG);
  eq("G: Asia high from the 06:59 bar (60:59 high 110.65), 07:00 high 110.75 kept out", [cG.symbols.GBPUSD.asiaH, cG.symbols.GBPUSD.m5[41][2]], [110.65, 110.75]);
}

// G2) afternoon run after a gap: backfill from 00:00 to now, whole day kept, Asia box only 00:00-07:00.
{
  const now = DAY_START + 10 * 3600; // 10:00 UTC
  const st = { selected: ["GBPUSD"], charts: emptyCharts() };
  const env = fakeEnv();
  const minute = 0.01;
  env.e8Call = async (e, tool, args) => {
    env.calls.push({ tool, args });
    const bars = mk1m(DAY_START, 0, 600, 100, minute); // 00:00..09:59
    // A spike at 08:00 UTC (after the London open): must not change asiaH / asiaL.
    bars[8 * 60].high = 150;
    bars[8 * 60].close = 149;
    return { candles: bars };
  };
  const recent = { GBPUSD: mk1m(DAY_START, 10 * 3600 - 8 * 60, 8, 100, minute) }; // 09:52..09:59
  const c = await refreshCharts(env, st, now, env.e8Call, SYMS, recent);
  eq("G2: one backfill call for the whole day", env.calls.length, 1);
  eq("G2: backfill args (resolution 1, 00:00 to now)", [env.calls[0].tool, env.calls[0].args.resolution, env.calls[0].args.from, env.calls[0].args.to], ["e8_trade_history", "1", DAY_START, now]);
  eq("G2: 00:00..10:00 = 120 buckets (no limit at 07:00)", c.symbols.GBPUSD.m5.length, 120);
  eq("G2: last bucket 09:55", c.symbols.GBPUSD.m5[119][0], DAY_START + 9 * 3600 + 55 * 60);
  eq("G2: 08:00 spike is in the chart", c.symbols.GBPUSD.m5[96][2], 150);
  eq("G2: asiaH / asiaL stop at 07:00 (before the 08:00 spike)", [c.symbols.GBPUSD.asiaH, c.symbols.GBPUSD.asiaL], [roundTo(100 + 419 * minute + 0.05, 2), roundTo(100 - 0.04, 2)]);
  eq("G2: closed true", c.symbols.GBPUSD.closed, true);
  eq("G2: no errors", c.errors, []);
}

// H) crossing 07:00: the 06:58/06:59 bars merge into 06:55, asia range updated, closed = true.
{
  const now = DAY_START + 7 * 3600 + 300; // 07:05 UTC
  const st = {
    selected: ["GBPUSD"],
    charts: { v: 2, builtAt: DAY_START + 7 * 3600 - 60, day: "2026-12-23", symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-23", m5: [[DAY_START + 6 * 3600 + 50 * 60, 1.2, 1.25, 1.15, 1.22]], asiaH: 1.25, asiaL: 1.15, closed: false, updatedAt: DAY_START + 7 * 3600 - 60 } }, errors: [] },
  };
  const env = fakeEnv();
  const recent = { GBPUSD: [{ timestamp: DAY_START + 6 * 3600 + 58 * 60, open: 1.22, high: 1.3, low: 1.21, close: 1.28 }, { timestamp: DAY_START + 6 * 3600 + 59 * 60, open: 1.28, high: 1.32, low: 1.27, close: 1.3 }, { timestamp: DAY_START + 7 * 3600 + 60, open: 1.3, high: 1.6, low: 0.9, close: 1.35 }] };
  const c = await refreshCharts(env, st, now, env.e8Call, SYMS, recent);
  eq("H: no backfill within 7 min of the last merge", env.calls.length, 0);
  eq("H: 06:50 saved, 06:55 and 07:00 added", c.symbols.GBPUSD.m5.map((r) => (r[0] - DAY_START) / M5_SEC), [82, 83, 84]);
  eq("H: closed true after 07:00", c.symbols.GBPUSD.closed, true);
  eq("H: asia range updated by the 06:58/06:59 bars", [c.symbols.GBPUSD.asiaH, c.symbols.GBPUSD.asiaL], [1.32, 1.15]);
}

// H2) 07:00 bar: a new bucket after the Asia window, the box values do not move.
{
  const now = DAY_START + 7 * 3600 + 120; // 07:02 UTC, 2 min after last merge
  const st = { selected: ["GBPUSD"], charts: { v: 2, builtAt: DAY_START + 7 * 3600, day: "2026-12-23", symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-23", m5: [[DAY_START + 6 * 3600 + 55 * 60, 1.2, 1.32, 1.15, 1.3]], asiaH: 1.32, asiaL: 1.15, closed: true, updatedAt: DAY_START + 7 * 3600 } }, errors: [] } };
  const env = fakeEnv();
  const recent = { GBPUSD: [{ timestamp: DAY_START + 7 * 3600, open: 1.3, high: 1.6, low: 0.9, close: 1.35 }] };
  const c = await refreshCharts(env, st, now, env.e8Call, SYMS, recent);
  eq("H2: 07:00 bucket added", c.symbols.GBPUSD.m5.map((r) => (r[0] - DAY_START) / M5_SEC), [83, 84]);
  eq("H2: asiaH / asiaL ignore the 07:00 bar", [c.symbols.GBPUSD.asiaH, c.symbols.GBPUSD.asiaL], [1.32, 1.15]);
  eq("H2: no backfill call", env.calls.length, 0);
}

// E) Saturday 00:05 UTC: no bars today -> Friday's session kept, no E8 call.
const FRI = DAY_START - 3 * DAY; // 2026-12-20 is Sunday; use Friday 2026-12-18
const FRIDAY = Date.UTC(2026, 11, 18, 0, 0, 0) / 1000;
const SAT = FRIDAY + DAY;
{
  const oldSess = { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-18", m5: [[FRIDAY, 1.2, 1.3, 1.1, 1.25]], asiaH: 1.3, asiaL: 1.1, closed: true, updatedAt: FRIDAY + 7 * 3600 };
  const st = { selected: ["GBPUSD"], charts: { v: 2, builtAt: FRIDAY + 7 * 3600, day: "2026-12-18", symbols: { GBPUSD: oldSess }, errors: [] } };
  const env = fakeEnv();
  const recent = { GBPUSD: [{ timestamp: FRIDAY + 23 * 3600, open: 1.2, high: 1.3, low: 1.1, close: 1.25 }] };
  const c = await refreshCharts(env, st, SAT + 300, env.e8Call, SYMS, recent);
  eq("E: no call before the first candle of the day", env.calls.length, 0);
  eq("E: Friday session kept on Saturday", c.symbols.GBPUSD.day, "2026-12-18");
  eq("E: same object", c.symbols.GBPUSD.m5[0][0], FRIDAY);
  eq("E: Saturday state day", c.day, "2026-12-19");

  // E2) Saturday 09:00 UTC: session closed (not open) -> Friday kept, no call, even after many runs.
  const env2 = fakeEnv();
  const c2 = await refreshCharts(env2, { selected: ["GBPUSD"], charts: c }, SAT + 9 * 3600, env2.e8Call, SYMS, recent);
  eq("E2: no call on Saturday daytime", env2.calls.length, 0);
  eq("E2: Friday session still served", c2.symbols.GBPUSD.day, "2026-12-18");
}

// F) Monday 00:10 UTC with Friday's session saved: today's bars exist -> one backfill, new session.
const MONDAY = FRIDAY + 3 * DAY; // 2026-12-21
{
  const oldSess = { e8: "DAX", name: "GER30", prec: 2, pip: 1, day: "2026-12-18", m5: [[FRIDAY, 26000, 26100, 25900, 26050]], asiaH: 26100, asiaL: 25900, closed: true, updatedAt: FRIDAY + 7 * 3600 };
  const st = { selected: ["DAX"], charts: { v: 2, builtAt: FRIDAY + 7 * 3600, day: "2026-12-18", symbols: { DAX: oldSess }, errors: [] } };
  const env = fakeEnv();
  env.e8Call = async (e, tool, args) => {
    env.calls.push({ tool, args });
    return { candles: mk1m(MONDAY, 0, 11, 26000, 1) };
  };
  const recent = { DAX: mk1m(MONDAY, 3 * 60, 8, 26000, 1) }; // 00:03..00:10
  const c = await refreshCharts(env, st, MONDAY + 600, env.e8Call, SYMS, recent);
  eq("F: late first run of the day backfills once", env.calls.length, 1);
  eq("F: new session day", c.symbols.DAX.day, "2026-12-21");
  eq("F: 00:00..00:10 = 3 buckets", c.symbols.DAX.m5.length, 3);
  eq("F: old Friday session replaced", c.symbols.DAX.m5[0][0], MONDAY);
}

// K) no old session and no bars today -> no symbol, no error, no call.
{
  const env = fakeEnv();
  const st = { selected: ["GBPUSD"], charts: emptyCharts() };
  const c = await refreshCharts(env, st, DAY_START + 30, env.e8Call, SYMS, {});
  eq("K: no call", env.calls.length, 0);
  eq("K: no symbol", Object.keys(c.symbols).length, 0);
  eq("K: no error", c.errors, []);
}

// L) old session older than CHART_KEEP_DAYS is dropped when today has no bars.
{
  const veryOld = { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-10", m5: [[Date.UTC(2026, 11, 10) / 1000, 1, 1, 1, 1]], asiaH: 1, asiaL: 1, closed: true, updatedAt: 1 };
  const st = { selected: ["GBPUSD"], charts: { v: 2, builtAt: 1, day: "2026-12-10", symbols: { GBPUSD: veryOld }, errors: [] } };
  const c = await refreshCharts(fakeEnv(), st, DAY_START + 30, fakeEnv().e8Call, SYMS, {});
  eq("L: too old session dropped", Object.keys(c.symbols).length, 0);
  eq("L: keep days constant", CHART_KEEP_DAYS, 4);
}

// I) backfill error: old session kept, error listed, other pairs still updated.
{
  const oldSess = { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-23", m5: [[DAY_START, 1.2, 1.25, 1.15, 1.22]], asiaH: 1.25, asiaL: 1.15, closed: false, updatedAt: DAY_START + 3 * 3600 - 1200 };
  const st = { selected: ["GBPUSD", "DAX"], charts: { v: 2, builtAt: DAY_START, day: "2026-12-23", symbols: { GBPUSD: oldSess }, errors: [] } };
  const env = { calls: [], e8Call: async (e, tool, args) => { env.calls.push(args); if (args.symbol === "GBPUSD") throw new Error("E8 rate limited (429)"); return { candles: mk1m(DAY_START, 0, 60, 26000, 1) }; } };
  const recent = { GBPUSD: mk1m(DAY_START, 3 * 3600 - 8 * 60, 8, 100), DAX: mk1m(DAY_START, 3 * 3600 - 8 * 60, 8, 26000, 1) };
  const c = await refreshCharts(env, st, DAY_START + 3 * 3600, env.e8Call, SYMS, recent);
  eq("I: failed pair keeps old session", c.symbols.GBPUSD.m5.length, 1);
  eq("I: error recorded", c.errors.length === 1 && c.errors[0].startsWith("GBPUSD: E8 rate limited"), true);
  eq("I: other pair updated", c.symbols.DAX.day, "2026-12-23");
  ok("I: other pair has buckets", c.symbols.DAX.m5.length >= 12);
}

// J) fatal error is rethrown.
{
  const env = { e8Call: async () => { const e = new Error("E8 credential rejected (401)"); e.fatal = true; throw e; } };
  const st = { selected: ["GBPUSD"], charts: emptyCharts() };
  const recent = { GBPUSD: mk1m(DAY_START, 0, 8, 100) };
  let threw = false;
  try { await refreshCharts(env, st, DAY_START + 600, env.e8Call, SYMS, recent); } catch (e) { threw = !!e.fatal; }
  eq("J: fatal error rethrown", threw, true);
}

// M) old v1 charts state (d1 candles) is replaced by the new state.
{
  const st = { selected: ["GBPUSD"], charts: { v: 1, builtAt: DAY_START, day: "2026-12-23", symbols: { GBPUSD: { e8: "GBPUSD", d1: [[DAY_START, 1, 1, 1, 1]], asia: [] } }, errors: [] } };
  const env = fakeEnv();
  const c = await refreshCharts(env, st, DAY_START + 7 * 3600 + 900, env.e8Call, SYMS, {});
  eq("M: v1 state dropped when today has no bars", [c.v, c.symbols.GBPUSD === undefined], [2, true]);
}

// N) watchlist order kept; pairs not in the list are dropped from the output.
{
  const st = { selected: ["DAX", "GBPUSD", "SP"], charts: emptyCharts() };
  const env = { calls: [], e8Call: async (e, tool, args) => { env.calls.push(args); return { candles: mk1m(DAY_START, 0, 30, 100) }; } };
  const recent = { DAX: mk1m(DAY_START, 22 * 60, 8, 100), GBPUSD: mk1m(DAY_START, 22 * 60, 8, 100) };
  const c = await refreshCharts(env, st, DAY_START + 1800, env.e8Call, [{ e8: "DAX", name: "GER30", prec: 2, pip: 1 }, { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001 }], recent);
  eq("N: only requested pairs", Object.keys(c.symbols).sort(), ["DAX", "GBPUSD"]);
}

// ================= H1 last-week box chart (Pair Chart wire v3) =================
const WK = Date.UTC(2026, 11, 20) / 1000; // Sunday 00:00 UTC (week start)
const H = 3600;

// E8-style 1-hour candles: count bars from start + off, step H.
function mk60(start, count, base = 100, step = 0.5, off = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = start + off + i * H;
    const o = roundTo(base + i * step, 2);
    out.push({ timestamp: t, open: o, high: roundTo(o + 0.5, 2), low: roundTo(o - 0.4, 2), close: roundTo(o + 0.2, 2), volume: 1 });
  }
  return out;
}

// Last week: high +5 low -1 (Thu 00:00), high +2 low -5 (Fri 01:00) -> box 105 / 95
// (base 100). This week: Sun 22:00, Mon 00:00, Tue 00:00, Wed 01:00 (forming).
function h1Full(weekStart, base = 100) {
  return [
    { timestamp: weekStart - 4 * DAY, open: base, high: base + 5, low: base - 1, close: base + 1 },
    { timestamp: weekStart - 3 * DAY + H, open: base + 1, high: base + 2, low: base - 5, close: base },
    { timestamp: weekStart + 22 * H, open: base, high: base + 1, low: base - 2, close: base - 1 },
    { timestamp: weekStart + DAY, open: base - 1, high: base + 3, low: base - 2, close: base + 2 },
    { timestamp: weekStart + 2 * DAY, open: base + 2, high: base + 3.5, low: base, close: base + 2.5 },
    { timestamp: weekStart + 3 * DAY + H, open: base + 2, high: base + 2.5, low: base + 1, close: base + 2.2 },
  ];
}

// ---------- h1WeekStart ----------
eq("h1 week: Tue -> Sunday 00:00 UTC", h1WeekStart(WK + 2 * DAY + 3600), WK);
eq("h1 week: Sunday 00:00 stays", h1WeekStart(WK), WK);
eq("h1 week: Saturday 23:59 -> previous Sunday", h1WeekStart(WK - 60), WK - WEEK_SEC);
eq("h1 constants", [H1_CHART_VERSION, H1_SEC, WEEK_SEC, H1_BACKFILL_AFTER_SEC], [3, 3600, 604800, 420]);

// ---------- normalizeH1 ----------
{
  const raw = [
    [WK - 2 * H, 1, 2, 0.5, 1.5],             // before from: dropped
    { timestamp: WK - H, open: 1.234567, high: 1.3, low: 1.2, close: 1.25 },
    [WK, 2, 2.5, 1.5, 2.2],
    [WK + H, 3, 4, 2, 3.5],
    { timestamp: WK + 3 * H, open: 5, high: 6, low: 4, close: 5.5 }, // after to: dropped
    [WK, 9, 9, 9, 9],                          // duplicate timestamp: ignored
    [WK - H, 1.1, 1.2, 1.15, 1.18],            // duplicate of the dict row
    null, [1, 2, 3], { timestamp: "x" },
  ];
  eq("normalizeH1: range, sort, dedupe, prec", normalizeH1(raw, WK - H, WK + H, 5), [[WK - H, 1.23457, 1.3, 1.2, 1.25], [WK, 2, 2.5, 1.5, 2.2], [WK + H, 3, 4, 2, 3.5]]);
  eq("normalizeH1: empty", normalizeH1([], WK, WK + H, 2), []);
}

// ---------- mergeH1 ----------
{
  const lwRow = [WK - 2 * DAY, 100, 105, 95, 99];
  const saved = [lwRow, [WK + 10 * H, 110, 110.6, 109.9, 110.5]];
  const bars = [];
  for (let i = 0; i < 10; i++) bars.push([WK + 10 * H + i * 60, 110 + i * 0.05, 110.5 + i * 0.05, 109.8 - i * 0.01, 110.1 + i * 0.05]);
  const m = mergeH1(saved, bars, WK, { prec: 2 });
  eq("mergeH1: last week kept + 10 1m bars -> 2 buckets", m.length, 2);
  eq("mergeH1: last week row unchanged", m[0], lwRow);
  eq("mergeH1: bucket open = 10:00 1m open (on the bucket start)", m[1][1], 110);
  eq("mergeH1: bucket close = 10:09 close", m[1][4], 110.55);
  eq("mergeH1: bucket high/low", [m[1][2], m[1][3]], [110.95, roundTo(109.8 - 9 * 0.01, 2)]);
  // A 1m bar on the bucket start sets the open even when the saved bar was partial.
  const mb = mergeH1([[WK + 10 * H, 110.3, 110.8, 110.1, 110.4]], [[WK + 10 * H, 109.9, 110.2, 109.8, 110.0]], WK, { prec: 2 });
  eq("mergeH1: 1m bar on the bucket start sets the open", mb[0], [WK + 10 * H, 109.9, 110.8, 109.8, 110.0]);
  // Bucket first built from a 1m bar (not on the start): an earlier backfill bar sets the open.
  const partial = [[WK + 10 * H + 20 * 60, 110.0, 110.6, 109.9, 110.2]];
  const back = [[WK + 10 * H + 5 * 60, 109.5, 110.4, 109.3, 109.8], [WK + 10 * H + 30 * 60, 109.8, 111.0, 109.7, 110.8]];
  eq("mergeH1: backfill earlier minute sets open, range widens, close newest", mergeH1(partial, back, WK, { prec: 2 })[0], [WK + 10 * H, 109.5, 111.0, 109.3, 110.8]);
  // 1m bars of last week never change last week's buckets.
  eq("mergeH1: 1m bar of last week ignored", mergeH1([lwRow], [[WK - 2 * DAY + 60, 1, 999, 0.1, 1]], WK, { prec: 2 })[0], lwRow);
  eq("mergeH1: no bars keeps saved", mergeH1(saved, [], WK, { prec: 2 }), saved);
  eq("mergeH1: bad rows/bars ignored", mergeH1([[1, 2]], [null, { timestamp: "x" }], WK, { prec: 2 }), []);
  eq("mergeH1: new buckets from 1m bars", mergeH1([], [[WK + H + 59, 5, 5.5, 4.5, 5.2], [WK + 2 * H, 6, 6.5, 5.5, 6.2]], WK, { prec: 2 }), [[WK + H, 5, 5.5, 4.5, 5.2], [WK + 2 * H, 6, 6.5, 5.5, 6.2]]);
  // windowFrom keeps only rows from that time on.
  const trim = mergeH1([[WK - WEEK_SEC - H, 1, 2, 0.5, 1.5], lwRow, [WK + H, 2, 3, 1, 2.5]], [], WK, { windowFrom: WK - WEEK_SEC, prec: 2 });
  eq("mergeH1: windowFrom drops older rows", trim.map((r) => r[0]), [WK - 2 * DAY, WK + H]);
}

// ---------- h1Box ----------
{
  const rows = [[WK - 3 * DAY, 100, 105, 99, 101], [WK - 2 * DAY, 101, 102, 95, 100], [WK, 100, 130, 50, 120], [WK + H, 100, 140, 40, 130]];
  eq("h1Box: last week only", h1Box(rows, WK - WEEK_SEC, WK), { high: 105, low: 95, n: 2 });
  eq("h1Box: empty", h1Box([], WK - WEEK_SEC, WK), { high: null, low: null, n: 0 });
}

// ---------- refreshH1Charts ----------
{
  const now = WK + 3 * DAY + H; // Wednesday 01:00 UTC
  const calls = [];
  const e8 = async (env, tool, args) => {
    calls.push({ tool, args });
    return { candles: h1Full(WK, args.symbol === "DAX" ? 26000 : 100) };
  };
  const st = { selected: ["GBPUSD", "DAX"], h1charts: emptyH1Charts() };
  const recent = {
    GBPUSD: [{ timestamp: now, open: 102.4, high: 102.9, low: 102.3, close: 102.7 }],
    DAX: [{ timestamp: now, open: 26000, high: 26050, low: 25990, close: 26020 }],
  };
  const c = await refreshH1Charts({}, st, now, e8, SYMS, recent);
  eq("h1 A: one 60m fetch per pair", calls.length, 2);
  eq("h1 A: fetch args (resolution 60, last week start to now)", [calls[0].tool, calls[0].args], ["e8_trade_history", { symbol: "GBPUSD", resolution: "60", from: WK - WEEK_SEC, to: now }]);
  eq("h1 A: state version / week / day / builtAt", [c.v, c.builtAt, c.weekStart, c.day], [3, now, WK, "2026-12-23"]);
  eq("h1 A: 6 hourly buckets sorted", c.symbols.GBPUSD.h1.length, 6);
  eq("h1 A: first bucket (last week)", c.symbols.GBPUSD.h1[0], [WK - 4 * DAY, 100, 105, 99, 101]);
  eq("h1 A: forming bucket merged with the 01:00 1m bar", c.symbols.GBPUSD.h1[5], [WK + 3 * DAY + H, 102.4, 102.9, 101, 102.7]);
  eq("h1 A: box high/low from last week", [c.symbols.GBPUSD.boxH, c.symbols.GBPUSD.boxL], [105, 95]);
  eq("h1 A: DAX box", [c.symbols.DAX.boxH, c.symbols.DAX.boxL, c.symbols.DAX.prec, c.symbols.DAX.pip], [26005, 25995, 2, 1]);
  eq("h1 A: symbol fields", Object.keys(c.symbols.GBPUSD).sort(), ["boxH", "boxL", "day", "e8", "h1", "name", "pip", "prec", "updatedAt", "weekStart"]);
  eq("h1 A: updatedAt / errors", [c.symbols.GBPUSD.updatedAt, c.errors], [now, []]);

  // B) next run 2 minutes later: no E8 call, the 1m bars update the forming hour.
  const now2 = now + 120;
  const calls2 = [];
  const e82 = async () => { calls2.push(1); return { candles: [] }; };
  const recent2 = { GBPUSD: [{ timestamp: now + 60, open: 102.7, high: 103.4, low: 102.6, close: 103.1 }, { timestamp: now + 120, open: 103.1, high: 103.2, low: 102.9, close: 103.0 }] };
  const c2 = await refreshH1Charts({}, { selected: ["GBPUSD", "DAX"], h1charts: c }, now2, e82, SYMS, recent2);
  eq("h1 B: no fetch in the normal path", calls2.length, 0);
  eq("h1 B: forming bucket close = newest 1m close, high/low widened", c2.symbols.GBPUSD.h1[5], [WK + 3 * DAY + H, 102.4, 103.4, 101, 103.0]);
  eq("h1 B: last week rows unchanged", c2.symbols.GBPUSD.h1.slice(0, 4), c.symbols.GBPUSD.h1.slice(0, 4));
  eq("h1 B: box unchanged", [c2.symbols.GBPUSD.boxH, c2.symbols.GBPUSD.boxL], [105, 95]);
  eq("h1 B: builtAt updated", c2.builtAt, now2);

  // C) gap longer than 7 minutes: one full fetch per pair again.
  const now3 = now2 + 480;
  const calls3 = [];
  const e83 = async (env, tool, args) => { calls3.push(args); return { candles: h1Full(WK, 100) }; };
  const c3 = await refreshH1Charts({}, { selected: ["GBPUSD", "DAX"], h1charts: c2 }, now3, e83, SYMS, {});
  eq("h1 C: gap triggers the full fetch", calls3.length, 2);
  eq("h1 C: refreshed buckets, no holes", c3.symbols.GBPUSD.h1.length, 6);
  eq("h1 C: builtAt", c3.builtAt, now3);

  // D) new UTC day (same week): one full fetch per pair even without a gap.
  const now4 = WK + 4 * DAY + H; // Thursday 01:00 UTC
  const calls4 = [];
  const e84 = async (env, tool, args) => { calls4.push(args); return { candles: h1Full(WK, 100) }; };
  const c4 = await refreshH1Charts({}, { selected: ["GBPUSD", "DAX"], h1charts: c3 }, now4, e84, SYMS, {});
  eq("h1 D: new day fetches once per pair", calls4.length, 2);
  eq("h1 D: day updated", c4.day, "2026-12-24");

  // E) week rollover: the window moves to the new week; last week = the week that just ended.
  const now5 = WK + 7 * DAY + H; // next Sunday 01:00 UTC
  const calls5 = [];
  const e85 = async (env, tool, args) => {
    calls5.push(args);
    return { candles: [
      { timestamp: WK - DAY, open: 1, high: 999, low: 0.1, close: 1 },            // two weeks ago: dropped
      { timestamp: WK + DAY, open: 100, high: 103, low: 98, close: 101 },          // old this week
      { timestamp: WK + 2 * DAY, open: 101, high: 110, low: 90, close: 105 },
      { timestamp: WK + 7 * DAY, open: 105, high: 106, low: 104, close: 105.5 },   // new week
      { timestamp: WK + 7 * DAY + H, open: 105.5, high: 107, low: 105, close: 106.5 },
    ] };
  };
  const c5b = await refreshH1Charts({}, { selected: ["GBPUSD"], h1charts: c4 }, now5, e85, [SYMS[0]], {});
  eq("h1 E: new week fetch from the old week start", [c5b.symbols.GBPUSD.weekStart, calls5[calls5.length - 1].from, calls5[calls5.length - 1].to], [WK + 7 * DAY, WK, now5]);
  eq("h1 E: new last week box from the old this-week candles", [c5b.symbols.GBPUSD.boxH, c5b.symbols.GBPUSD.boxL], [110, 90]);
  eq("h1 E: rows before the new window dropped", c5b.symbols.GBPUSD.h1.map((r) => r[0]), [WK + DAY, WK + 2 * DAY, WK + 7 * DAY, WK + 7 * DAY + H]);
  eq("h1 E: state weekStart", c5b.weekStart, WK + 7 * DAY);

  // F) one pair fails: old chart kept, error listed, the other pair updated.
  const now6 = WK + 4 * DAY + 2 * H;
  const e86 = async (env, tool, args) => {
    if (args.symbol === "GBPUSD") throw new Error("E8 rate limited (429)");
    return { candles: h1Full(WK, 26000) };
  };
  const c6 = await refreshH1Charts({}, { selected: ["GBPUSD", "DAX"], h1charts: c4 }, now6, e86, SYMS, {});
  eq("h1 F: failed pair keeps its old chart", c6.symbols.GBPUSD.h1.length, 6);
  eq("h1 F: error listed", c6.errors.length === 1 && c6.errors[0].startsWith("GBPUSD: E8 rate limited"), true);
  eq("h1 F: other pair updated", c6.symbols.DAX.updatedAt, now6);

  // G) fatal error is rethrown.
  let threw = false;
  const e8f = async () => { const e = new Error("E8 credential rejected (401)"); e.fatal = true; throw e; };
  try { await refreshH1Charts({}, { selected: ["GBPUSD"], h1charts: emptyH1Charts() }, now, e8f, [SYMS[0]], {}); } catch (e) { threw = !!e.fatal; }
  eq("h1 G: fatal error rethrown", threw, true);

  // H) no candles at all: no symbol added, no error.
  const e8e = async () => ({ candles: [] });
  const c8 = await refreshH1Charts({}, { selected: ["GBPUSD"], h1charts: emptyH1Charts() }, now, e8e, [SYMS[0]], {});
  eq("h1 H: no candles -> no symbol, no error", [Object.keys(c8.symbols).length, c8.errors], [0, []]);
}


// ================= H8 last-month box chart (Pair Chart wire v5) =================
const MS = Date.UTC(2026, 11, 1) / 1000; // Tuesday 1 Dec 2026 00:00 UTC (month start)
const PM = Date.UTC(2026, 10, 1) / 1000; // Sunday 1 Nov 2026 00:00 UTC (last month start)
const NM = Date.UTC(2027, 0, 1) / 1000; // Friday 1 Jan 2027 00:00 UTC (next month start)

// ---------- month helpers ----------
eq("h8 month: constants", [H8_CHART_VERSION, H8_SEC, H8_BACKFILL_AFTER_SEC], [4, 28800, 420]);
eq("h8 month: mid-month -> 1st 00:00 UTC", monthStartOf(MS + 22 * DAY + H), MS);
eq("h8 month: 1st 00:00 stays", [monthStartOf(MS), monthStartOf(PM)], [MS, PM]);
eq("h8 month: last second of Nov -> Nov", monthStartOf(MS - 1), PM);
eq("h8 prev: Dec -> Nov, Jan -> Dec", [prevMonthStart(MS), prevMonthStart(NM)], [PM, MS]);
eq("h8 next: Nov -> Dec, Dec -> Jan", [nextMonthStart(PM), nextMonthStart(MS)], [MS, NM]);

// ---------- buildH8 ----------
{
  const raw = [
    [MS - H, 9, 9, 9, 9],                                            // Nov 30 23:00: before from, dropped
    { timestamp: MS, open: 100, high: 101, low: 99.5, close: 100.5 },
    { timestamp: MS + H, open: 100.5, high: 105, low: 100, close: 102 },
    { timestamp: MS + 7 * H, open: 102, high: 103, low: 98, close: 102.5 },
    { timestamp: MS + 8 * H, open: 102.5, high: 104, low: 102, close: 103 },
    { timestamp: MS + 16 * H, open: 103, high: 103.5, low: 101, close: 102 },
    { timestamp: MS + DAY, open: 102, high: 102.5, low: 101.5, close: 102.2 },
    { timestamp: MS + DAY + 8 * H, open: 102.2, high: 106, low: 102, close: 105.8 }, // after to, dropped
    [1, 2],
  ];
  eq("buildH8: 8 hourly rows per bucket, UTC 00/08/16 buckets, range, sort", buildH8(raw, MS, MS + DAY, 2), [
    [MS, 100, 105, 98, 102.5],
    [MS + 8 * H, 102.5, 104, 102, 103],
    [MS + 16 * H, 103, 103.5, 101, 102],
    [MS + DAY, 102, 102.5, 101.5, 102.2],
  ]);
  eq("buildH8: unsorted rows give the same buckets", buildH8([raw[4], raw[2], raw[1], raw[3]], MS, MS + DAY, 2)[0], [MS, 100, 105, 98, 102.5]);
  // A bucket that starts late (first hour is after the bucket start): open = that hour's open.
  eq("buildH8: late first hour opens the bucket", buildH8([[MS + 5 * H, 50, 52, 49, 51], [MS + 6 * H, 51, 53, 50, 52]], MS, MS + DAY, 2), [[MS, 50, 53, 49, 52]]);
  // Hours out of order: an earlier hour sets the open.
  eq("buildH8: earlier hour sets the open", buildH8([[MS + 3 * H, 51, 53, 50, 52], [MS, 50, 52, 49, 51]], MS, MS + DAY, 2), [[MS, 50, 53, 49, 52]]);
  eq("buildH8: rounding to prec", buildH8([[MS, 1.23456, 1.23499, 1.23401, 1.23444]], MS, MS + DAY, 3), [[MS, 1.235, 1.235, 1.234, 1.234]]);
  eq("buildH8: empty / null -> []", [buildH8([], MS, MS + DAY, 2), buildH8(null, MS, MS + DAY, 2)], [[], []]);
}

// ---------- mergeH8 ----------
{
  const lmRow = [PM + 10 * DAY, 100, 110, 90, 105];
  const b0 = MS + 2 * DAY + 8 * H; // 08:00 UTC bucket on 3 Dec
  const saved = [lmRow, [b0, 110, 110.6, 109.9, 110.5]];
  const bars = [];
  for (let i = 0; i < 10; i++) bars.push([b0 + i * 60, 110 + i * 0.05, 110.5 + i * 0.05, 109.8 - i * 0.01, 110.1 + i * 0.05]);
  const m = mergeH8(saved, bars, MS, { prec: 2 });
  eq("mergeH8: last month kept + 10 1m bars -> 2 buckets", m.length, 2);
  eq("mergeH8: last month row unchanged", m[0], lmRow);
  eq("mergeH8: bucket open = 08:00 1m open, close = newest 1m close, high/low", m[1], [b0, 110, 110.95, roundTo(109.8 - 9 * 0.01, 2), 110.55]);
  const mb = mergeH8([[b0, 110.3, 110.8, 110.1, 110.4]], [[b0, 109.9, 110.2, 109.8, 110.0]], MS, { prec: 2 });
  eq("mergeH8: 1m bar on the bucket start sets the open", mb[0], [b0, 109.9, 110.8, 109.8, 110.0]);
  const partial = [[b0 + 20 * 60, 110.0, 110.6, 109.9, 110.2]];
  const back = [[b0 + 5 * 60, 109.5, 110.4, 109.3, 109.8], [b0 + 30 * 60, 109.8, 111.0, 109.7, 110.8]];
  eq("mergeH8: backfill earlier minute sets open, range widens, close newest", mergeH8(partial, back, MS, { prec: 2 })[0], [b0, 109.5, 111.0, 109.3, 110.8]);
  // 1m bars of last month never change last month's buckets.
  eq("mergeH8: 1m bar of last month ignored", mergeH8([lmRow], [[PM + 10 * DAY + 60, 1, 999, 0.1, 1]], MS, { prec: 2 })[0], lmRow);
  eq("mergeH8: no bars keeps saved", mergeH8(saved, [], MS, { prec: 2 }), saved);
  eq("mergeH8: bad rows/bars ignored", mergeH8([[1, 2]], [null, { timestamp: "x" }], MS, { prec: 2 }), []);
  // Bucket from a 1m bar: 01:00 UTC on 2 Dec -> 00:00 UTC bucket.
  eq("mergeH8: new bucket from 1m bars", mergeH8([], [[MS + DAY + H + 59, 5, 5.5, 4.5, 5.2], [MS + DAY + 8 * H, 6, 6.5, 5.5, 6.2]], MS, { prec: 2 }), [[MS + DAY, 5, 5.5, 4.5, 5.2], [MS + DAY + 8 * H, 6, 6.5, 5.5, 6.2]]);
  // windowFrom / windowTo: old rows and next-month rows are dropped.
  const trim = mergeH8([[PM - DAY, 1, 2, 0.5, 1.5], lmRow, [MS + DAY, 2, 3, 1, 2.5], [NM, 7, 8, 6, 7.5]], [], MS, { windowFrom: PM, windowTo: NM, prec: 2 });
  eq("mergeH8: windowFrom / windowTo drop rows outside", trim.map((r) => r[0]), [PM + 10 * DAY, MS + DAY]);
}

// ---------- h8Box ----------
{
  const rows = [[PM + 10 * DAY, 100, 110, 95, 101], [PM + 20 * DAY, 101, 105, 85, 100], [MS, 100, 200, 50, 120], [MS + DAY, 100, 300, 10, 130]];
  eq("h8Box: last month only", h8Box(rows, PM, MS), { high: 110, low: 85, n: 2 });
  eq("h8Box: empty", h8Box([], PM, MS), { high: null, low: null, n: 0 });
}

// ---------- refreshH8Charts ----------
{
  const now = MS + 22 * DAY + H; // Wednesday 23 Dec 2026 01:00 UTC
  const calls = [];
  const e8 = async (env, tool, args) => {
    calls.push({ tool, args });
    const b = args.symbol === "DAX" ? 26000 : 100;
    if (args.from === PM) {
      return { candles: [
        { timestamp: PM + 10 * DAY, open: b, high: b + 30, low: b - 20, close: b + 5 },
        { timestamp: PM + 11 * DAY, open: b + 5, high: b + 10, low: b - 5, close: b },
      ] };
    }
    return { candles: [
      { timestamp: MS + 2 * DAY, open: b, high: b + 10, low: b - 5, close: b + 5 },
      { timestamp: MS + 21 * DAY + 16 * H, open: b + 5, high: b + 6, low: b + 4, close: b + 5.5 },
      { timestamp: now, open: b + 5.5, high: b + 6.2, low: b + 5.4, close: b + 6 },
    ] };
  };
  const st = { selected: ["GBPUSD", "DAX"], h8charts: emptyH8Charts() };
  const recent = {
    GBPUSD: [{ timestamp: now, open: 105.5, high: 106.8, low: 105.3, close: 106.4 }],
    DAX: [{ timestamp: now, open: 26000, high: 26050, low: 25990, close: 26020 }],
  };
  const c = await refreshH8Charts({}, st, now, e8, SYMS, recent);
  eq("h8 A: two 60m fetches per pair (last month, this month)", calls.length, 4);
  eq("h8 A: last month fetch args", [calls[0].tool, calls[0].args], ["e8_trade_history", { symbol: "GBPUSD", resolution: "60", from: PM, to: MS }]);
  eq("h8 A: this month fetch args", calls[1].args, { symbol: "GBPUSD", resolution: "60", from: MS, to: now });
  eq("h8 A: state version / month / from / day / builtAt", [c.v, c.builtAt, c.monthStart, c.from, c.day], [4, now, MS, PM, "2026-12-23"]);
  const gb = c.symbols.GBPUSD;
  eq("h8 A: buckets (2 last month + 2 complete this month + forming)", gb.h8.map((r) => r[0]), [PM + 10 * DAY, PM + 11 * DAY, MS + 2 * DAY, MS + 21 * DAY + 16 * H, MS + 22 * DAY]);
  eq("h8 A: last month bucket", gb.h8[0], [PM + 10 * DAY, 100, 130, 80, 105]);
  eq("h8 A: Dec 22 16:00 bucket (one hour row)", gb.h8[3], [MS + 21 * DAY + 16 * H, 105, 106, 104, 105.5]);
  eq("h8 A: Dec 23 00:00 forming bucket merged with the 1m bar", gb.h8[4], [MS + 22 * DAY, 105.5, 106.8, 105.3, 106.4]);
  eq("h8 A: box high/low from last month", [gb.boxH, gb.boxL], [130, 80]);
  eq("h8 A: DAX box / prec / pip", [c.symbols.DAX.boxH, c.symbols.DAX.boxL, c.symbols.DAX.prec, c.symbols.DAX.pip], [26030, 25980, 2, 1]);
  eq("h8 A: symbol fields", Object.keys(gb).sort(), ["boxH", "boxL", "day", "e8", "from", "h8", "monthStart", "name", "pip", "prec", "updatedAt"]);
  eq("h8 A: updatedAt / errors", [gb.updatedAt, c.errors], [now, []]);

  // B) next run 2 minutes later: no E8 call, the 1m bars update the forming bucket.
  const now2 = now + 120;
  const calls2 = [];
  const e82 = async () => { calls2.push(1); return { candles: [] }; };
  const recent2 = { GBPUSD: [{ timestamp: now + 60, open: 106.4, high: 107.4, low: 106.2, close: 107.1 }, { timestamp: now + 120, open: 107.1, high: 107.2, low: 106.9, close: 107.0 }] };
  const c2 = await refreshH8Charts({}, { selected: ["GBPUSD", "DAX"], h8charts: c }, now2, e82, SYMS, recent2);
  eq("h8 B: no fetch in the normal path", calls2.length, 0);
  eq("h8 B: forming bucket close = newest 1m close, high/low widened", c2.symbols.GBPUSD.h8[4], [MS + 22 * DAY, 105.5, 107.4, 105.3, 107.0]);
  eq("h8 B: last month rows unchanged", c2.symbols.GBPUSD.h8.slice(0, 3), c.symbols.GBPUSD.h8.slice(0, 3));
  eq("h8 B: box unchanged", [c2.symbols.GBPUSD.boxH, c2.symbols.GBPUSD.boxL], [130, 80]);
  eq("h8 B: builtAt updated", c2.builtAt, now2);

  // C) gap longer than 7 minutes: the two full fetches run again per pair.
  const now3 = now2 + 480;
  const calls3 = [];
  const e83 = async (env, tool, args) => { calls3.push(args); return { candles: args.from === PM ? [{ timestamp: PM + 10 * DAY, open: 100, high: 130, low: 80, close: 105 }] : [{ timestamp: MS + 2 * DAY, open: 100, high: 110, low: 95, close: 105 }] }; };
  const c3 = await refreshH8Charts({}, { selected: ["GBPUSD", "DAX"], h8charts: c2 }, now3, e83, SYMS, {});
  eq("h8 C: gap triggers both fetches per pair", calls3.length, 4);
  eq("h8 C: refreshed buckets, no holes", c3.symbols.GBPUSD.h8.map((r) => r[0]), [PM + 10 * DAY, MS + 2 * DAY]);
  eq("h8 C: builtAt", c3.builtAt, now3);

  // D) new UTC day (same month): the two fetches run per pair even without a gap.
  const now4 = now + DAY; // Thursday 24 Dec 01:00 UTC
  const calls4 = [];
  const e84 = async (env, tool, args) => { calls4.push(args); return { candles: [] }; };
  const c4 = await refreshH8Charts({}, { selected: ["GBPUSD", "DAX"], h8charts: c3 }, now4, e84, SYMS, {});
  eq("h8 D: new day fetches twice per pair", calls4.length, 4);
  eq("h8 D: day updated", c4.day, "2026-12-24");
  eq("h8 D: old chart kept when the fetch has no rows", c4.symbols.GBPUSD.h8.length, 2);

  // E) month rollover: the window moves to the new month; last month = December.
  const now5 = NM + H; // Friday 1 Jan 2027 01:00 UTC
  const calls5 = [];
  const e85 = async (env, tool, args) => {
    calls5.push(args);
    if (args.from === MS) {
      return { candles: [
        { timestamp: PM + 10 * DAY, open: 1, high: 999, low: 0.1, close: 1 },            // two months ago: dropped
        { timestamp: MS + 2 * DAY, open: 100, high: 103, low: 98, close: 101 },          // old this month
        { timestamp: MS + 20 * DAY, open: 101, high: 140, low: 60, close: 105 },
        { timestamp: NM, open: 105, high: 106, low: 104, close: 105.5 },                 // boundary hour
      ] };
    }
    return { candles: [
      { timestamp: NM, open: 105, high: 106, low: 104, close: 105.5 },
      { timestamp: NM + H, open: 105.5, high: 107, low: 105, close: 106.5 },
    ] };
  };
  const c5b = await refreshH8Charts({}, { selected: ["GBPUSD"], h8charts: c4 }, now5, e85, [SYMS[0]], {});
  eq("h8 E: new month fetches [Dec 1, Jan 1] then [Jan 1, now]", calls5.map((a) => [a.from, a.to]), [[MS, NM], [NM, now5]]);
  eq("h8 E: state month / from", [c5b.monthStart, c5b.from], [NM, MS]);
  eq("h8 E: new last month box from December", [c5b.symbols.GBPUSD.boxH, c5b.symbols.GBPUSD.boxL], [140, 60]);
  eq("h8 E: rows before the new window dropped, Jan 1 bucket built", c5b.symbols.GBPUSD.h8.map((r) => r[0]), [MS + 2 * DAY, MS + 20 * DAY, NM]);
  eq("h8 E: Jan 1 00:00 bucket = 8 hours from the two requests, deduped", c5b.symbols.GBPUSD.h8[2], [NM, 105, 107, 104, 106.5]);

  // F) one pair fails: old chart kept, error listed, the other pair updated.
  const now6 = now4 + 2 * H;
  const e86 = async (env, tool, args) => {
    if (args.symbol === "GBPUSD") throw new Error("E8 rate limited (429)");
    return { candles: args.from === PM ? [{ timestamp: PM + 10 * DAY, open: 100, high: 130, low: 80, close: 105 }] : [{ timestamp: MS + 2 * DAY, open: 100, high: 110, low: 95, close: 105 }] };
  };
  const c6 = await refreshH8Charts({}, { selected: ["GBPUSD", "DAX"], h8charts: c4 }, now6, e86, SYMS, {});
  eq("h8 F: failed pair keeps its old chart", c6.symbols.GBPUSD.h8.length, 2);
  eq("h8 F: error listed", c6.errors.length === 1 && c6.errors[0].startsWith("GBPUSD: E8 rate limited"), true);
  eq("h8 F: other pair updated", c6.symbols.DAX.updatedAt, now6);

  // G) fatal error is rethrown.
  let threw = false;
  const e8f = async () => { const e = new Error("E8 credential rejected (401)"); e.fatal = true; throw e; };
  try { await refreshH8Charts({}, { selected: ["GBPUSD"], h8charts: emptyH8Charts() }, now, e8f, [SYMS[0]], {}); } catch (e) { threw = !!e.fatal; }
  eq("h8 G: fatal error rethrown", threw, true);

  // H) no candles at all: no symbol added, no error.
  const e8e = async () => ({ candles: [] });
  const c8 = await refreshH8Charts({}, { selected: ["GBPUSD"], h8charts: emptyH8Charts() }, now, e8e, [SYMS[0]], {});
  eq("h8 H: no candles -> no symbol, no error", [Object.keys(c8.symbols).length, c8.errors], [0, []]);
}

// ---------- buildChartsStatus (wire v8: H1 + H8 + M1 cards + High/Low Break) ----------
eq("status: wire version 8", CHARTS_WIRE_VERSION, 8);
{
  const DAYS = "2026-12-20";
  const st = {
    selected: ["GBPUSD", "DAX", "SP"],
    h1charts: {
      v: 3, builtAt: WK + 3600, triedAt: WK + 3600, weekStart: WK, day: DAYS,
      symbols: {
        GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: WK, h1: [[WK - 3 * DAY, 1.2, 1.3, 1.1, 1.25], [WK + H, 1.25, 1.26, 1.24, 1.255]], boxH: 1.3, boxL: 1.1, updatedAt: WK + 3600 },
        DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, weekStart: WK, h1: [[WK - 3 * DAY, 26000, 26100, 25900, 26050]], boxH: 26100, boxL: 25900, updatedAt: WK + 3600 },
        OLD: { e8: "OLD", name: "OLD", prec: 2, pip: 1, weekStart: WK, h1: [], boxH: null, boxL: null, updatedAt: 1 },
      },
      errors: ["X: y"],
    },
    charts: {
      v: 2, builtAt: WK + 3500, day: DAYS,
      symbols: {
        GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: DAYS, m5: [[WK, 1.2, 1.3, 1.1, 1.25], [WK + 300, 1.25, 1.4, 1.24, 1.3], [WK + 900, 1.3, 1.31, 1.29, 1.3]], asiaH: 1.4, asiaL: 1.1, closed: true, updatedAt: WK + 3500 },
        DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, day: DAYS, m5: [], asiaH: null, asiaL: null, closed: false, updatedAt: WK + 3500 },
      },
      errors: ["Y: z"],
    },
    h8charts: {
      v: 4, builtAt: WK + 4000, triedAt: WK + 4000, monthStart: MS, from: PM, day: DAYS,
      symbols: {
        GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: MS, from: PM, day: DAYS, h8: [[PM + 10 * DAY, 1.1, 1.35, 1.05, 1.2], [MS + H, 1.2, 1.25, 1.18, 1.22]], boxH: 1.35, boxL: 1.05, updatedAt: WK + 4000 },
        DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, monthStart: MS, from: PM, day: DAYS, h8: [], boxH: null, boxL: null, updatedAt: WK + 4000 },
        OLD8: { e8: "OLD8", name: "OLD8", prec: 2, pip: 1, h8: [], boxH: null, boxL: null, updatedAt: 1 },
      },
      errors: ["Z: q"],
    },
  };
  const s = buildChartsStatus(st, WK + 3700);
  eq("status: ok/v", [s.ok, s.v], [true, 8]);
  eq("status: window + bucket sizes (M15 = 900 s)", [s.weekStart, s.from, s.h1, s.m15, s.h8, s.monthStart, s.monthFrom], [WK, WK - WEEK_SEC, 3600, 900, 28800, MS, PM]);
  eq("status: M1 card sizes (60 s, 2 h window, 30 min box, 5 ext slots)", [s.m1, s.m1Win, s.m1Box, s.ext], [60, 7200, 1800, 5]);
  eq("status: v6 M5 card fields gone", ["m5" in s, "m5Win" in s, "m5Box" in s, "asia" in s], [false, false, false, false]);
  eq("status: selected order, missing skipped", s.symbols.map((x) => x.e8), ["GBPUSD", "DAX"]);
  eq("status: builtAt (newest of H1, H8, short; st.charts not counted)", s.builtAt, WK + 4000);
  eq("status: errors of H1, H8, short (st.charts errors not on the wire)", s.errors, ["X: y", "Z: q"]);
  eq("status: symbol payload keys", Object.keys(s.symbols[1]).sort(), ["ask", "bid", "boxH", "boxL", "e8", "h1", "h8", "h8BoxH", "h8BoxL", "h8UpdatedAt", "hl5", "hl5UpdatedAt", "hlFrom", "m1", "m15", "m15From", "m15UpdatedAt", "m1Boxes", "m1From", "monthStart", "name", "pip", "prec", "shortUpdatedAt", "updatedAt", "weekStart"]);
  eq("status: no st.m15charts -> empty M15 card", [s.symbols[0].m15, s.symbols[0].m15From, s.symbols[0].m15UpdatedAt, s.symbols[1].m15, s.symbols[1].m15From], [[], 0, 0, [], 0]);
  eq("status: no ticks state -> ticksAt 0, bid/ask null", [s.ticksAt, s.symbols[0].bid, s.symbols[0].ask, s.symbols[1].bid, s.symbols[1].ask], [0, null, null, null, null]);
  eq("status: no st.shortcharts -> empty M1 card", [s.symbols[0].m1, s.symbols[0].m1From, s.symbols[0].m1Boxes, s.symbols[0].shortUpdatedAt], [[], 0, [], 0]);
  eq("status: GBPUSD H8 fields", [s.symbols[0].monthStart, s.symbols[0].h8.length, s.symbols[0].h8BoxH, s.symbols[0].h8BoxL, s.symbols[0].h8UpdatedAt], [MS, 2, 1.35, 1.05, WK + 4000]);
  eq("status: DAX empty H8 card", [s.symbols[1].h8, s.symbols[1].h8BoxH, s.symbols[1].h8BoxL], [[], null, null]);
  eq("status: GBPUSD box + h1", [s.symbols[0].boxH, s.symbols[0].boxL, s.symbols[0].h1.length], [1.3, 1.1, 2]);
  eq("status: old st.charts M15 card data is not on the wire", ["day" in s.symbols[0], "closed" in s.symbols[0], "asiaH" in s.symbols[0], "sessUpdatedAt" in s.symbols[0], "m5" in s.symbols[0]], [false, false, false, false, false]);
  const empty = buildChartsStatus(null, WK + 100);
  eq("status: no state", [empty.ok, empty.v, empty.builtAt, empty.weekStart, empty.from, empty.h1, empty.m15, empty.h8, empty.monthStart, empty.monthFrom, empty.m1, empty.m1Box, empty.ext, "m5" in empty, empty.symbols.length], [true, 8, 0, WK, WK - WEEK_SEC, 3600, 900, 28800, MS, PM, 60, 1800, 5, false, 0]);
  const onlyH8 = buildChartsStatus({ selected: ["A"], h8charts: { v: 4, builtAt: 555, monthStart: MS, from: PM, symbols: { A: { e8: "A", name: "A9", prec: 2, pip: 1, monthStart: MS, from: PM, h8: [[PM + DAY, 1, 2, 0.5, 1.5]], boxH: 2, boxL: 0.5, updatedAt: 555 } }, errors: [] } }, WK + 100);
  eq("status: only H8 state -> H8 card, H1 + M1 empty", [onlyH8.symbols.length, onlyH8.builtAt, onlyH8.symbols[0].h8.length, onlyH8.symbols[0].h8BoxH, onlyH8.symbols[0].h1, onlyH8.symbols[0].boxH, onlyH8.symbols[0].m1, onlyH8.symbols[0].m1From, onlyH8.symbols[0].name], [1, 555, 1, 2, [], null, [], 0, "A9"]);
  const onlyDay = buildChartsStatus({ selected: ["A"], charts: { v: 2, builtAt: 111, symbols: { A: { e8: "A", prec: 2, pip: 1, day: DAYS, m5: [[WK, 1, 2, 0.5, 1.5]], asiaH: 2, asiaL: 0.5, closed: true, updatedAt: 111 } }, errors: [] } }, WK + 100);
  eq("status: st.charts only -> no wire symbol (M15 card removed)", [onlyDay.symbols.length, onlyDay.builtAt, onlyDay.errors], [0, 0, []]);
  const onlyH1 = buildChartsStatus({ selected: ["GBPUSD"], h1charts: st.h1charts, charts: { v: 1, symbols: {} }, shortcharts: { v: 1, symbols: { GBPUSD: { m1: [[WK, 1, 2, 0.5, 1.5]] } } } }, WK + 3700);
  eq("status: only H1 state -> M1 empty, old v1 (M5) shortcharts ignored", [onlyH1.symbols.length, onlyH1.symbols[0].h1.length, onlyH1.symbols[0].m1, onlyH1.symbols[0].m1From], [1, 2, [], 0]);
}

// ---------- short rolling chart: M1 card (wire v7) ----------
{
  eq("short: constants (v2, M1 candles, 2 h window, 30 min box, 5 ext slots)", [SHORT_CHART_VERSION, M1_SEC, SHORT_WIN_SEC, M1_WIN_BUCKETS, M1_BOX_SEC, SHORT_KEEP_SEC, M1_KEEP_BUCKETS, SHORT_BACKFILL_AFTER_SEC, SHORT_EXT_SLOTS], [2, 60, 7200, 120, 1800, 9000, 150, 420, 5]);
  eq("short: normalizeBars keeps [from, to], sorts, rounds to prec", normalizeBars([{ timestamp: 130, open: 1.2349, high: 1.2351, low: 1.2341, close: 1.2344 }, [120, 1, 2, 0.5, 1.5], [110, 9, 9, 9, 9], [140, 8, 8, 8, 8], [1, 2]], 120, 130, 3), [[120, 1, 2, 0.5, 1.5], [130, 1.235, 1.235, 1.234, 1.234]]);
  const c1 = (t, o, h, l, c) => ({ timestamp: t, open: o, high: h, low: l, close: c });
  const row = (t, o, h, l, c) => [t, o, h, l, c];

  // mergeM1 (minute-aligned times: 1020 = 17:00, 1080, 1140, 1200)
  const m1a = [row(1020, 1.1, 1.2, 1.0, 1.15), row(1080, 1.15, 1.3, 1.14, 1.25)];
  eq("mergeM1: a new 1m bar replaces the same minute", mergeM1(m1a, [c1(1080, 1.15, 1.4, 1.1, 1.35)], 1020, 1260, 2), [row(1020, 1.1, 1.2, 1.0, 1.15), row(1080, 1.15, 1.4, 1.1, 1.35)]);
  eq("mergeM1: new minute added, rows outside the window dropped, rounded to prec", mergeM1(m1a, [c1(1140, 1.234, 1.236, 1.233, 1.235), c1(960, 9, 9, 9, 9), c1(1260, 8, 8, 8, 8)], 1020, 1260, 3), [row(1020, 1.1, 1.2, 1.0, 1.15), row(1080, 1.15, 1.3, 1.14, 1.25), row(1140, 1.234, 1.236, 1.233, 1.235)]);
  eq("mergeM1: unaligned bar time snaps to the minute; empty -> []", [mergeM1([], [c1(1085, 1, 2, 0.5, 1.5)], 1020, 1260, 2), mergeM1(null, null, 1020, 1260, 2)], [[row(1080, 1, 2, 0.5, 1.5)], []]);

  // buildM1Boxes: first half hour of each UTC hour only
  const H0 = Date.UTC(2026, 11, 22, 14, 0) / 1000; // 14:00 UTC
  const brow = [
    row(H0 - 60, 1, 9, 0.1, 1), // 13:59: second half of the 13:00 hour -> no box
    row(H0, 1, 1.2, 1.1, 1.15), // 14:00 box
    row(H0 + 600, 1.15, 1.3, 1.05, 1.2), // 14:10
    row(H0 + 1740, 1.2, 1.22, 1.18, 1.21), // 14:29
    row(H0 + 1800, 1, 9, 0.1, 1), // 14:30: second half -> no box
    row(H0 + 3600, 1, 1.4, 0.9, 1.2), // 15:00 box
    row(H0 + 5400, 1, 9, 0.1, 1), // 15:30: second half -> no box
    row(H0 + 7200, 1.2, 1.22, 1.18, 1.2), // 16:00 box
    row(H0 + 7500, 1.2, 1.26, 1.14, 1.2), // 16:05
    row(H0 + 9000, 1, 9, 0.1, 1), // 16:30: outside [from, to)
  ];
  eq("m1 boxes: first half hour of each hour (HH:00-HH:30 UTC)", buildM1Boxes(brow, H0 - 60, H0 + 9000), [
    { from: H0, high: 1.3, low: 1.05 },
    { from: H0 + 3600, high: 1.4, low: 0.9 },
    { from: H0 + 7200, high: 1.26, low: 1.14 },
  ]);
  eq("m1 boxes: rows outside [from, to) ignored", buildM1Boxes(brow, H0, H0 + 3600), [{ from: H0, high: 1.3, low: 1.05 }]);
  eq("m1 boxes: empty / null -> []", [buildM1Boxes([], H0, H0 + 3600), buildM1Boxes(null, H0, H0 + 3600)], [[], []]);

  // shortView: last 2 hours of 1-minute candles + boxes
  {
    const B = H0 + 7200; // 16:00 UTC
    const m1End = H0 + 7200 + 29 * 60; // 16:29 UTC (forming hour box)
    const m1 = [];
    for (let t = m1End - 119 * 60; t <= m1End; t += 60) m1.push(row(t, 1.2, 1.21, 1.19, 1.2));
    for (const r of m1) {
      if (r[0] === H0 + 45 * 60) { r[2] = 9; r[3] = 0.1; } // 14:45: second half of the 14:00 hour -> no box
      if (r[0] === H0 + 3600 + 300) { r[2] = 1.25; r[3] = 1.15; } // 15:05
      if (r[0] === H0 + 7200 + 600) { r[2] = 1.3; r[3] = 1.1; } // 16:10
    }
    const sv = shortView({ m1: [row(B - 130 * 60, 9, 9, 9, 9), ...m1] });
    eq("shortView: M1 window = last 120 minutes, boxes = HH:00-HH:30 in the window", [sv.m1.length, sv.m1From, sv.m1[0][0], sv.m1[sv.m1.length - 1][0], sv.m1Boxes], [120, m1End - 119 * 60, m1End - 119 * 60, m1End, [{ from: H0 + 3600, high: 1.25, low: 1.15 }, { from: H0 + 7200, high: 1.3, low: 1.1 }]]);
    const one = shortView({ m1: [row(m1End, 1, 2, 0.5, 1.5)] });
    eq("shortView: short buffer -> window anchored at the newest candle", [one.m1.length, one.m1From, one.m1Boxes], [1, m1End - 119 * 60, [{ from: H0 + 7200, high: 2, low: 0.5 }]]);
    const oldM5 = shortView({ m5: [row(B, 1, 2, 0.5, 1.5)], m1: [] });
    eq("shortView: old M5 rows are ignored (M1 card only)", [oldM5, Object.keys(oldM5)], [{ m1: [], m1From: 0, m1Boxes: [] }, ["m1", "m1From", "m1Boxes"]]);
    eq("shortView: null -> empty view", [shortView(null)], [{ m1: [], m1From: 0, m1Boxes: [] }]);
  }

  // refreshShortCharts
  const T0 = H0 + 7200; // 16:00 UTC, a 5-minute bucket start
  const now0 = T0 + 600; // 16:10 UTC
  const SYMS = [
    { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001 },
    { e8: "DAX", name: "GER30", prec: 2, pip: 1 },
  ];
  const fakeE8 = (calls, byRes) => async (env, tool, args) => {
    calls.push(tool + ":" + JSON.stringify(args));
    const fn = byRes[args.symbol + ":" + args.resolution];
    return { candles: fn ? fn(args) : [] };
  };
  {
    const st = { selected: ["GBPUSD", "DAX"], shortcharts: emptyShortCharts() };
    const calls = [];
    const e8 = fakeE8(calls, {
      "GBPUSD:1": () => [c1(T0 - 12000, 9, 9, 9, 9), c1(T0, 1.22, 1.24, 1.21, 1.23), c1(T0 + 60, 1.23, 1.25, 1.22, 1.24), c1(T0 + 540, 1.24, 1.27, 1.235, 1.24), c1(T0 + 1200, 8, 8, 8, 8)],
    });
    const recent = { GBPUSD: [c1(T0 + 600, 1.24, 1.26, 1.23, 1.25)] };
    const c = await refreshShortCharts({}, st, now0, e8, SYMS, recent);
    const g = c.symbols.GBPUSD;
    eq("short run1: first run fetches resolution 1 once per pair (from = now - 2.5 h, to = now)", calls, [
      'e8_trade_history:{"symbol":"GBPUSD","resolution":"1","from":' + (now0 - SHORT_KEEP_SEC) + ',"to":' + now0 + "}",
      'e8_trade_history:{"symbol":"DAX","resolution":"1","from":' + (now0 - SHORT_KEEP_SEC) + ',"to":' + now0 + "}",
    ]);
    eq("short run1: state saved (v2, builtAt, errors, same object in st)", [c.v, c.builtAt, c.errors, st.shortcharts === c], [2, now0, [], true]);
    eq("short run1: GBPUSD 1m candles (old and future rows dropped, forming minute merged)", g.m1, [row(T0, 1.22, 1.24, 1.21, 1.23), row(T0 + 60, 1.23, 1.25, 1.22, 1.24), row(T0 + 540, 1.24, 1.27, 1.235, 1.24), row(T0 + 600, 1.24, 1.26, 1.23, 1.25)]);
    eq("short run1: record saved (M1 only, no m5 keys)", [Object.keys(g).sort(), Object.keys(c.symbols)], [["e8", "m1", "name", "pip", "prec", "updatedAt"], ["GBPUSD"]]);
    eq("short run1: DAX with an empty feed is not stored", Object.keys(c.symbols), ["GBPUSD"]);
    eq("short run1: meta", [g.e8, g.name, g.prec, g.pip, g.updatedAt], ["GBPUSD", "GBPUSD", 5, 0.0001, now0]);

    const now1 = now0 + 120;
    const e8no = async () => {
      throw new Error("no E8 call expected on the normal path");
    };
    const c2 = await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: c }, now1, e8no, SYMS, { GBPUSD: [c1(T0 + 660, 1.25, 1.3, 1.24, 1.29)] });
    eq("short run2: no E8 call; 1m candle added, updatedAt moves", [c2.symbols.GBPUSD.m1.length, c2.symbols.GBPUSD.m1[c2.symbols.GBPUSD.m1.length - 1], "m5" in c2.symbols.GBPUSD, c2.symbols.GBPUSD.updatedAt], [5, row(T0 + 660, 1.25, 1.3, 1.24, 1.29), false, now1]);

    const now2 = now1 + 500;
    const calls2 = [];
    const e82 = fakeE8(calls2, {
      "GBPUSD:1": () => [c1(T0 + 1140, 1.29, 1.31, 1.28, 1.3), c1(T0 + 1200, 1.3, 1.32, 1.29, 1.31)],
    });
    const c3 = await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: c2 }, now2, e82, [SYMS[0]], {});
    eq("short run3 gap: backfill called again (resolution 1) and the buffer replaced", [calls2.length, calls2[0].includes('"resolution":"1"'), c3.symbols.GBPUSD.m1, c3.symbols.GBPUSD.updatedAt], [1, true, [row(T0 + 1140, 1.29, 1.31, 1.28, 1.3), row(T0 + 1200, 1.3, 1.32, 1.29, 1.31)], now2]);

    const now3 = now2 + 600;
    const calls3 = [];
    const e83 = fakeE8(calls3, {});
    const c4 = await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: c3 }, now3, e83, [SYMS[0]], {});
    eq("short run4 closed market: empty fetch keeps the saved candles", [calls3.length, c4.symbols.GBPUSD.m1, c4.symbols.GBPUSD.updatedAt], [1, c3.symbols.GBPUSD.m1, now3]);
    eq("short run4: closed market keeps the empty-fetch result", [c3.symbols.GBPUSD.m1.length, c4.symbols.GBPUSD.updatedAt], [2, now3]);
  }
  {
    // A v1 record (M5 + M1) is ignored: the pair is backfilled once with resolution 1 and saved as v2 (M1 only).
    const v1rec = { v: 1, builtAt: T0, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m5: [], m1: [row(T0, 1, 2, 0.5, 1.5)], updatedAt: T0 } } };
    const calls = [];
    const e8 = fakeE8(calls, { "GBPUSD:1": () => [c1(T0 + 300, 1.2, 1.3, 1.1, 1.25)] });
    const c = await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: v1rec }, T0 + 360, e8, [SYMS[0]], {});
    eq("short v1 record: ignored, backfilled once (resolution 1), state v2 with M1 only", [calls.length, calls[0].includes('"resolution":"1"'), c.v, Object.keys(c.symbols.GBPUSD).sort(), c.symbols.GBPUSD.m1], [1, true, 2, ["e8", "m1", "name", "pip", "prec", "updatedAt"], [row(T0 + 300, 1.2, 1.3, 1.1, 1.25)]]);
  }
  {
    const calls = [];
    const c = await refreshShortCharts({}, { selected: ["DAX"], shortcharts: emptyShortCharts() }, now0, fakeE8(calls, {}), [SYMS[1]], {});
    eq("short empty first run: pair skipped, no error", [calls.length, Object.keys(c.symbols), c.errors], [1, [], []]);
  }
  {
    // Buffer trim: the newest 150 minutes are kept.
    const newest1 = T0 + 540;
    const old1 = [];
    for (let i = 0; i < 200; i++) old1.push(row(newest1 - (199 - i) * 60, 1.2, 1.21, 1.19, 1.2));
    const oldState = {
      v: 2,
      builtAt: newest1,
      errors: [],
      symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m1: old1, updatedAt: newest1 } },
    };
    const e8no = async () => {
      throw new Error("no E8 call expected");
    };
    const c = await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: oldState }, newest1 + 60, e8no, [SYMS[0]], {});
    const g = c.symbols.GBPUSD;
    eq("short trim: newest 150 minutes kept", [g.m1.length, g.m1[0][0], g.m1[g.m1.length - 1][0]], [150, newest1 - 149 * 60, newest1]);
  }
  {
    // A failed pair keeps its previous data and is listed in errors; a fatal error is rethrown.
    const good = { v: 2, builtAt: T0, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m1: [row(T0, 1.2, 1.21, 1.19, 1.2)], updatedAt: T0 } } };
    const e8err = async () => {
      throw new Error("boom");
    };
    const c = await refreshShortCharts({}, { selected: ["GBPUSD", "DAX"], shortcharts: good }, T0 + 900, e8err, SYMS, {});
    eq("short error: old data kept, one error per pair", [c.symbols.GBPUSD.m1.length, c.errors.length, c.errors[0].startsWith("GBPUSD: boom"), c.errors[1].startsWith("DAX: boom")], [1, 2, true, true]);
    const e8fatal = async () => {
      const e = new Error("fatal-x");
      e.fatal = true;
      throw e;
    };
    let threw = false;
    try {
      await refreshShortCharts({}, { selected: ["GBPUSD"], shortcharts: emptyShortCharts() }, T0 + 900, e8fatal, [SYMS[0]], {});
    } catch (e) {
      threw = !!e.fatal;
    }
    eq("short error: fatal rethrown", threw, true);
  }
  {
    // Wire v7 from st.shortcharts only.
    const B = H0 + 7200;
    const m1End = B + 29 * 60;
    const m1 = [];
    for (let t = m1End - 119 * 60; t <= m1End; t += 60) m1.push(row(t, 1.2, 1.21, 1.19, 1.2));
    for (const r of m1) {
      if (r[0] === H0 + 3600 + 300) { r[2] = 1.25; r[3] = 1.15; }
      if (r[0] === H0 + 7200 + 600) { r[2] = 1.3; r[3] = 1.1; }
    }
    const m5 = [row(B - 600, 1.2, 1.22, 1.19, 1.21), row(B - 300, 1.21, 1.23, 1.2, 1.22), row(B, 1.22, 1.25, 1.21, 1.24)]; // old M5 rows: ignored
    const st = {
      selected: ["GBPUSD", "DAX"],
      shortcharts: {
        v: 2,
        builtAt: 777,
        errors: ["S: e"],
        symbols: {
          GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m5, m1, updatedAt: 777 },
          DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m1: [], updatedAt: 776 },
        },
      },
    };
    const s = buildChartsStatus(st, m1End + 60);
    const g = s.symbols[0];
    eq("status v8: short state only -> both symbols, builtAt + errors from shortcharts", [s.v, s.symbols.map((x) => x.e8), s.builtAt, s.errors, g.name, g.prec], [8, ["GBPUSD", "DAX"], 777, ["S: e"], "GBPUSD", 5]);
    eq("status v8: M1 card window + first-half-hour boxes", [g.m1.length, g.m1From, g.m1Boxes, g.shortUpdatedAt], [120, m1End - 119 * 60, [{ from: H0 + 3600, high: 1.25, low: 1.15 }, { from: H0 + 7200, high: 1.3, low: 1.1 }], 777]);
    eq("status v8: M5 card is not on the wire", ["m5" in g, "m5From" in g, "m5BoxFrom" in g, "m5BoxH" in g, "m5BoxL" in g], [false, false, false, false, false]);
    eq("status v8: DAX empty M1 card", [s.symbols[1].m1, s.symbols[1].m1From, s.symbols[1].m1Boxes, s.symbols[1].shortUpdatedAt], [[], 0, [], 776]);
    const bad = buildChartsStatus({ selected: ["GBPUSD"], shortcharts: { v: 0, symbols: { GBPUSD: { m1 } } } }, m1End);
    eq("status v8: unknown shortcharts version ignored", [bad.symbols.length, bad.v], [0, 8]);
    const oldV1 = buildChartsStatus({ selected: ["GBPUSD"], shortcharts: { v: 1, symbols: { GBPUSD: { m5, m1 } } } }, m1End);
    eq("status v8: v1 shortcharts state (with M5) ignored", [oldV1.symbols.length, oldV1.v], [0, 8]);
  }
}


// ---------- rolling 5-minute chart: High/Low Break widget (wire v8) ----------
{
  eq("hl5: constants (v1, 5m candles, 12 h kept = 144 buckets, backfill after 7 min, 4 h widest period)", [HL5_CHART_VERSION, M5_SEC, HL5_KEEP_SEC, HL5_KEEP_BUCKETS, HL5_BACKFILL_AFTER_SEC, HL4_SEC], [1, 300, 43200, 144, 420, 14400]);
  const c1 = (t, o, h, l, c) => ({ timestamp: t, open: o, high: h, low: l, close: c });
  const row = (t, o, h, l, c) => [t, o, h, l, c];
  const T4 = Date.UTC(2026, 11, 22, 16, 0) / 1000; // 16:00 UTC, a 4-hour boundary
  const P4 = T4 - 14400; // 12:00 UTC: start of the previous 4-hour period

  // hl5View: 5-minute rows of the last 12 h (144 buckets ending with the current bucket), hlFrom = previous 4h start
  {
    const rows = [row(P4, 1.1, 1.2, 1.0, 1.15), row(T4 - 300, 1.15, 1.3, 1.1, 1.25), row(T4, 1.25, 1.4, 1.2, 1.35)];
    const winFrom = T4 + 600 - 143 * 300; // 12 h = 144 five-minute buckets, newest = current bucket (T4 + 600)
    const first = row(winFrom, 4, 4, 4, 4);
    const v = hl5View({ m5: [row(winFrom - 300, 5, 5, 5, 5), first, row(P4 - 300, 9, 9, 9, 9), ...rows, row(T4 + 300, 8, 8, 8, 8), row(T4 + 1200, 7, 7, 7, 7)] }, T4 + 600);
    eq("hl5View: window = last 12 h (144 buckets to the current bucket), 5m rows only", [v.hlFrom, v.hl5, Object.keys(v).sort()], [P4, [first, row(P4 - 300, 9, 9, 9, 9), ...rows, row(T4 + 300, 8, 8, 8, 8)], ["hl5", "hlFrom"]]);
    eq("hl5View: nothing older than 12 h", [hl5View({ m5: [row(winFrom - 300, 1, 1, 1, 1), row(winFrom - 600, 1, 1, 1, 1)] }, T4 + 600)], [{ hlFrom: P4, hl5: [] }]);
    eq("hl5View: 4-hour boundaries (16:00-19:59 -> 12:00; 20:00 -> 16:00)", [hl5View({}, T4).hlFrom, hl5View({}, T4 + 14399).hlFrom, hl5View({}, T4 + 14400).hlFrom], [P4, P4, T4]);
    eq("hl5View: null / bad record -> empty", [hl5View(null, T4 + 600), hl5View({ m5: "x" }, T4 + 600)], [{ hlFrom: P4, hl5: [] }, { hlFrom: P4, hl5: [] }]);
  }

  // refreshHl5Charts
  const SYMS = [
    { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001 },
    { e8: "DAX", name: "GER30", prec: 2, pip: 1 },
  ];
  const fakeE8 = (calls, byRes) => async (env, tool, args) => {
    calls.push(tool + ":" + JSON.stringify(args));
    const fn = byRes[args.symbol + ":" + args.resolution];
    return { candles: fn ? fn(args) : [] };
  };
  {
    const now0 = T4 + 600; // 16:10 UTC
    const st = { hl5charts: emptyHl5Charts() };
    const calls = [];
    const e8 = fakeE8(calls, {
      "GBPUSD:5": () => [c1(now0 - HL5_KEEP_SEC - 300, 9, 9, 9, 9), c1(P4, 1.1, 1.2, 1.0, 1.15), c1(T4, 1.2, 1.25, 1.18, 1.22), c1(now0 + 600, 8, 8, 8, 8)],
    });
    const recent = { GBPUSD: [c1(T4 + 300, 1.22, 1.23, 1.21, 1.225), c1(T4 + 360, 1.225, 1.26, 1.215, 1.24), c1(T4 + 600, 1.24, 1.25, 1.23, 1.245)] };
    const c = await refreshHl5Charts({}, st, now0, e8, SYMS, recent);
    const g = c.symbols.GBPUSD;
    eq("hl5 run1: first run fetches resolution 5 once per pair (from = now - 12 h, to = now)", calls, [
      'e8_trade_history:{"symbol":"GBPUSD","resolution":"5","from":' + (now0 - HL5_KEEP_SEC) + ',"to":' + now0 + "}",
      'e8_trade_history:{"symbol":"DAX","resolution":"5","from":' + (now0 - HL5_KEEP_SEC) + ',"to":' + now0 + "}",
    ]);
    eq("hl5 run1: state saved (v1, builtAt, errors, same object in st)", [c.v, c.builtAt, c.errors, st.hl5charts === c], [1, now0, [], true]);
    eq("hl5 run1: GBPUSD 5m candles (rows outside the window dropped, 1m bars merged into 5m buckets)", g.m5, [
      row(P4, 1.1, 1.2, 1.0, 1.15),
      row(T4, 1.2, 1.25, 1.18, 1.22),
      row(T4 + 300, 1.22, 1.26, 1.21, 1.24),
      row(T4 + 600, 1.24, 1.25, 1.23, 1.245),
    ]);
    eq("hl5 run1: pair meta + updatedAt", [g.name, g.prec, g.pip, g.updatedAt, Object.keys(g).sort()], ["GBPUSD", 3, 0.0001, now0, ["e8", "m5", "name", "pip", "prec", "updatedAt"]]);
    eq("hl5 run1: empty pair skipped, no error", [Object.keys(c.symbols), c.errors], [["GBPUSD"], []]);
  }
  {
    // Normal path: no E8 call; 1-minute bars fill the forming 5-minute bucket.
    const now0 = T4 + 600;
    const base = { v: 1, builtAt: T4, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: [row(P4, 1.1, 1.2, 1.0, 1.15), row(T4, 1.2, 1.25, 1.18, 1.22), row(T4 + 300, 1.22, 1.23, 1.21, 1.225)], updatedAt: now0 } } };
    const e8no = async () => { throw new Error("no E8 call expected"); };
    const recent = { GBPUSD: [c1(T4 + 600, 1.225, 1.24, 1.22, 1.235), c1(T4 + 660, 1.235, 1.25, 1.23, 1.245)] };
    const c = await refreshHl5Charts({}, { hl5charts: base }, now0 + 60, e8no, [SYMS[0]], recent);
    const g = c.symbols.GBPUSD;
    eq("hl5 run2: no E8 call, newer 1m bars open the next 5m bucket, older buckets unchanged", [g.m5.length, g.m5[0], g.m5[1], g.m5[2], g.m5[3], g.updatedAt], [4, row(P4, 1.1, 1.2, 1.0, 1.15), row(T4, 1.2, 1.25, 1.18, 1.22), row(T4 + 300, 1.22, 1.23, 1.21, 1.225), row(T4 + 600, 1.225, 1.25, 1.22, 1.245), now0 + 60]);
  }
  {
    // Gap: more than 7 min since the last update -> full fetch again. Exactly 7 min -> normal path.
    const now0 = T4 + 600;
    const old = { v: 1, builtAt: T4, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: [row(P4, 1.1, 1.2, 1.0, 1.15)], updatedAt: now0 } } };
    const calls = [];
    const e8 = fakeE8(calls, { "GBPUSD:5": () => [c1(T4, 1.2, 1.25, 1.18, 1.22), c1(T4 + 600, 1.22, 1.23, 1.21, 1.225)] });
    const c = await refreshHl5Charts({}, { hl5charts: old }, now0 + 421, e8, [SYMS[0]], {});
    eq("hl5 gap > 7 min: full fetch again (resolution 5), buffer replaced", [calls.length, calls[0].includes('"resolution":"5"'), c.symbols.GBPUSD.m5], [1, true, [row(T4, 1.2, 1.25, 1.18, 1.22), row(T4 + 600, 1.22, 1.23, 1.21, 1.225)]]);
    const calls2 = [];
    const c2 = await refreshHl5Charts({}, { hl5charts: old }, now0 + 420, fakeE8(calls2, {}), [SYMS[0]], {});
    eq("hl5 gap of exactly 7 min: normal path (no E8 call), old rows stay", [calls2.length, c2.symbols.GBPUSD.m5.length], [0, 1]);
  }
  {
    // Closed market: a full fetch with no candles keeps the saved candles.
    const now0 = T4 + 600;
    const old = { v: 1, builtAt: T4, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: [row(P4, 1.1, 1.2, 1.0, 1.15), row(T4, 1.2, 1.25, 1.18, 1.22)], updatedAt: T4 } } };
    const c = await refreshHl5Charts({}, { hl5charts: old }, now0 + 1000, fakeE8([], {}), [SYMS[0]], {});
    eq("hl5 closed market: empty full fetch keeps the saved candles", [c.symbols.GBPUSD.m5.length, c.symbols.GBPUSD.m5[0][0], c.symbols.GBPUSD.updatedAt, c.errors], [2, P4, now0 + 1000, []]);
  }
  {
    // Buffer trim: the newest 144 five-minute buckets (12 h) are kept.
    const newest = T4 + 600;
    const rows = [];
    for (let i = 0; i < 200; i++) rows.push(row(newest - (199 - i) * 300, 1.2, 1.21, 1.19, 1.2));
    const oldState = { v: 1, builtAt: newest, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: rows, updatedAt: newest } } };
    const e8no = async () => { throw new Error("no E8 call expected"); };
    const c = await refreshHl5Charts({}, { hl5charts: oldState }, newest + 60, e8no, [SYMS[0]], {});
    const g = c.symbols.GBPUSD;
    eq("hl5 trim: newest 144 five-minute buckets kept (12 h)", [g.m5.length, g.m5[0][0], g.m5[g.m5.length - 1][0]], [144, newest - 143 * 300, newest]);
  }
  {
    // A failed pair keeps its previous data and is listed in errors; a fatal error is rethrown.
    const good = { v: 1, builtAt: T4, errors: [], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: [row(T4, 1.2, 1.25, 1.18, 1.22)], updatedAt: T4 - 1000 } } };
    const e8err = async () => { throw new Error("boom"); };
    const c = await refreshHl5Charts({}, { hl5charts: good }, T4 + 600, e8err, SYMS, {});
    eq("hl5 error: old data kept, one error per pair", [c.symbols.GBPUSD.m5.length, c.errors.length, c.errors[0].startsWith("GBPUSD: boom"), c.errors[1].startsWith("DAX: boom")], [1, 2, true, true]);
    const e8fatal = async () => { const e = new Error("fatal-x"); e.fatal = true; throw e; };
    let threw = false;
    try { await refreshHl5Charts({}, { hl5charts: emptyHl5Charts() }, T4 + 600, e8fatal, [SYMS[0]], {}); } catch (e) { threw = !!e.fatal; }
    eq("hl5 error: fatal rethrown", threw, true);
  }
  {
    // Wire v8 from st.hl5charts only.
    const now1 = T4 + 660; // 16:11 UTC
    const rows = [row(P4 - 300, 1, 2, 0.5, 1.5), row(P4, 1.1, 1.2, 1.0, 1.15), row(T4, 1.2, 1.25, 1.18, 1.22), row(T4 + 600, 1.22, 1.23, 1.21, 1.225)];
    const st = {
      selected: ["GBPUSD", "DAX", "SP"],
      hl5charts: {
        v: 1,
        builtAt: 777,
        errors: ["H: e"],
        symbols: {
          GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m5: rows, updatedAt: 776 },
          DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m5: [], updatedAt: 775 },
        },
      },
    };
    const s = buildChartsStatus(st, now1);
    eq("status v8: hl5 state only -> selected order, builtAt + errors from hl5charts", [s.v, s.symbols.map((x) => x.e8), s.builtAt, s.errors, s.symbols[1].name], [8, ["GBPUSD", "DAX"], 777, ["H: e"], "GER30"]);
    eq("status v8: hl5 window (last 12 h) + hlFrom (previous 4h start) + hl5UpdatedAt", [s.symbols[0].hlFrom, s.symbols[0].hl5, s.symbols[0].hl5UpdatedAt], [P4, [row(P4 - 300, 1, 2, 0.5, 1.5), row(P4, 1.1, 1.2, 1.0, 1.15), row(T4, 1.2, 1.25, 1.18, 1.22), row(T4 + 600, 1.22, 1.23, 1.21, 1.225)], 776]);
    eq("status v8: empty hl5 pair", [s.symbols[1].hlFrom, s.symbols[1].hl5, s.symbols[1].hl5UpdatedAt], [P4, [], 775]);
    const bad = buildChartsStatus({ selected: ["GBPUSD"], hl5charts: { v: 0, symbols: { GBPUSD: { m5: rows } } } }, now1);
    eq("status v8: unknown hl5charts version ignored", [bad.symbols.length, bad.v], [0, 8]);
  }
  {
    // Size: the widest wire window (12 hours = 144 five-minute rows, v3.17).
    const rows = [];
    for (let i = 0; i < 144; i++) rows.push([T4 - 42300 + i * 300, 27829.57, 27845.12, 27820.44, 27831.74]);
    const wire = JSON.stringify({ hlFrom: T4 - 14400, hl5: rows, hl5UpdatedAt: T4 + 660 });
    ok("size: one High/Low Break symbol (144 five-minute rows) < 9 KB (" + wire.length + " bytes)", wire.length < 9000);
  }
}

// ---------- rolling 15-minute chart: M15 Asia range card (wire v8, v3.18) ----------
{
  eq("m15: constants (v1, 15m candles, 48 h window = 192 buckets, 58 h kept = 232 buckets, backfill after 7 min)", [M15_CHART_VERSION, M15_SEC, M15_WIN_SEC, M15_WIN_BUCKETS, M15_KEEP_SEC, M15_KEEP_BUCKETS, M15_BACKFILL_AFTER_SEC], [1, 900, 172800, 192, 208800, 232, 420]);
  const c1 = (t, o, h, l, c) => ({ timestamp: t, open: o, high: h, low: l, close: c });
  const row = (t, o, h, l, c) => [t, o, h, l, c];
  const T0 = Date.UTC(2026, 11, 24, 4, 0) / 1000; // 04:00 UTC, a 15-minute boundary

  // mergeM15
  {
    const base = [row(T0 - 900, 1.0, 1.1, 0.9, 1.05), row(T0, 1.05, 1.08, 1.02, 1.07)];
    const bars = [
      c1(T0, 1.06, 1.09, 1.04, 1.08), // bucket start: replaces the open
      c1(T0 + 60, 1.08, 1.10, 1.07, 1.09),
      c1(T0 + 240, 1.09, 1.12, 1.03, 1.11),
      c1(T0 + 900, 1.11, 1.13, 1.10, 1.12), // next bucket
      c1(T0 + 1020, 1.12, 1.14, 1.09, 1.10),
    ];
    const m = mergeM15(base, bars, 0, T0 + 1800, 3);
    eq("mergeM15: 1m bars merge into 15m buckets (open at bucket start, max, min, last close), saved rows kept", m, [row(T0 - 900, 1.0, 1.1, 0.9, 1.05), row(T0, 1.06, 1.12, 1.02, 1.11), row(T0 + 900, 1.11, 1.14, 1.09, 1.10)]);
    const mid = mergeM15([], [c1(T0 + 300, 5, 6, 4, 5), c1(T0 + 60, 1, 2, 0.5, 1.5)], 0, T0 + 900, 2);
    eq("mergeM15: bucket built from mid-bucket bars takes the earliest bar's open", mid, [row(T0, 1, 6, 0.5, 5)]);
    const out = mergeM15([row(T0 - 900, 7, 7, 7, 7), row(T0, 1, 1, 1, 1)], [c1(T0 + 900, 2, 3, 1.5, 2.5), c1(T0 + 1800, 9, 9, 9, 9)], T0, T0 + 1800, 2);
    eq("mergeM15: window [from, to) drops older rows and bars after to", out, [row(T0, 1, 1, 1, 1), row(T0 + 900, 2, 3, 1.5, 2.5)]);
  }

  // m15View
  {
    const rows = [];
    for (let i = 0; i < 200; i++) rows.push(row(T0 - i * 900, 1 + i * 0.001, 1.1, 0.9, 1.05));
    rows.reverse();
    const v = m15View({ m15: [row(T0 + 900, 8, 8, 8, 8), ...rows] }, T0 + 10);
    eq("m15View: window = newest 192 buckets anchored at the newest row (older and future rows dropped)", [v.m15.length, v.m15From, v.m15[0][0], v.m15[v.m15.length - 1][0], Object.keys(v).sort()], [192, T0 - 191 * 900, T0 - 191 * 900, T0, ["m15", "m15From"]]);
    eq("m15View: closed market keeps the saved rows (window anchored at newest row, not now)", m15View({ m15: [row(T0 - 900, 1, 1, 1, 1), row(T0, 2, 2, 2, 2)] }, T0 + 86400).m15From, T0 - 191 * 900);
    eq("m15View: null / bad / empty -> empty", [m15View(null, T0), m15View({ m15: "x" }, T0), m15View({ m15: [] }, T0)], [{ m15: [], m15From: 0 }, { m15: [], m15From: 0 }, { m15: [], m15From: 0 }]);
  }

  // refreshM15Charts
  const SYMS = [
    { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001 },
    { e8: "DAX", name: "GER30", prec: 2, pip: 1 },
  ];
  const fakeE8 = (calls, bySym) => async (env, tool, args) => {
    calls.push(tool + ":" + JSON.stringify(args));
    const fn = bySym[args.symbol];
    return { candles: fn ? fn(args) : [] };
  };
  {
    const now0 = T0 + 120; // 04:02 UTC
    const st = { m15charts: emptyM15Charts() };
    const calls = [];
    const e8 = fakeE8(calls, {
      GBPUSD: () => [c1(now0 - M15_KEEP_SEC - 900, 9, 9, 9, 9), c1(T0 - 900, 1.0, 1.1, 0.9, 1.05), c1(T0, 1.05, 1.08, 1.02, 1.07)],
    });
    const recent = { GBPUSD: [c1(T0 + 60, 1.07, 1.09, 1.06, 1.08), c1(T0 + 120, 1.08, 1.10, 1.05, 1.09)] };
    const c = await refreshM15Charts({}, st, now0, e8, SYMS, recent);
    const g = c.symbols.GBPUSD;
    eq("m15 run1: first run fetches resolution 15 once per pair (from = now - 58 h, to = now)", calls, [
      'e8_trade_history:{"symbol":"GBPUSD","resolution":"15","from":' + (now0 - M15_KEEP_SEC) + ',"to":' + now0 + "}",
      'e8_trade_history:{"symbol":"DAX","resolution":"15","from":' + (now0 - M15_KEEP_SEC) + ',"to":' + now0 + "}",
    ]);
    eq("m15 run1: state saved (v1, builtAt, errors, same object in st)", [c.v, c.builtAt, c.errors, st.m15charts === c], [1, now0, [], true]);
    eq("m15 run1: GBPUSD 15m candles (rows outside the window dropped, 1m bars merged into the open bucket)", g.m15, [row(T0 - 900, 1.0, 1.1, 0.9, 1.05), row(T0, 1.05, 1.10, 1.02, 1.09)]);
    eq("m15 run1: pair meta + updatedAt", [g.name, g.prec, g.pip, g.updatedAt, Object.keys(g).sort()], ["GBPUSD", 3, 0.0001, now0, ["e8", "m15", "name", "pip", "prec", "updatedAt"]]);
    eq("m15 run1: empty pair skipped, no error", [Object.keys(c.symbols), c.errors], [["GBPUSD"], []]);

    // Normal path: no E8 call, the newest bucket grows with the newer 1m bars.
    const calls2 = [];
    const e8no = fakeE8(calls2, {});
    const recent2 = { GBPUSD: [c1(T0 + 180, 1.09, 1.15, 1.04, 1.12), c1(T0 + 900, 1.12, 1.13, 1.11, 1.125)] };
    const c2 = await refreshM15Charts({}, { m15charts: c }, now0 + 60, e8no, [SYMS[0]], recent2);
    const g2 = c2.symbols.GBPUSD;
    eq("m15 run2: no E8 call, newer 1m bars grow the bucket and open the next 15m bucket", [calls2.length, g2.m15, g2.updatedAt], [0, [row(T0 - 900, 1.0, 1.1, 0.9, 1.05), row(T0, 1.05, 1.15, 1.02, 1.12), row(T0 + 900, 1.12, 1.13, 1.11, 1.125)], now0 + 60]);

    // Gap > 7 min: full fetch again.
    const old = { m15charts: c };
    const calls3 = [];
    const e8g = fakeE8(calls3, { GBPUSD: () => [c1(T0, 1.2, 1.25, 1.18, 1.22), c1(T0 + 900, 1.22, 1.23, 1.21, 1.225)] });
    const c3 = await refreshM15Charts({}, old, now0 + 421, e8g, [SYMS[0]], {});
    eq("m15 gap > 7 min: full fetch again (resolution 15), buffer replaced", [calls3.length, calls3[0].includes('"resolution":"15"'), c3.symbols.GBPUSD.m15], [1, true, [row(T0, 1.2, 1.25, 1.18, 1.22), row(T0 + 900, 1.22, 1.23, 1.21, 1.225)]]);
    const calls4 = [];
    const c4 = await refreshM15Charts({}, { m15charts: c }, now0 + 420, fakeE8(calls4, {}), [SYMS[0]], {});
    eq("m15 gap of exactly 7 min: normal path (no E8 call), old rows stay", [calls4.length, c4.symbols.GBPUSD.m15.length], [0, 2]);

    // Closed market: empty full fetch keeps the saved candles.
    const c5 = await refreshM15Charts({}, old, now0 + 1000, fakeE8([], {}), [SYMS[0]], {});
    eq("m15 closed market: empty full fetch keeps the saved candles", [c5.symbols.GBPUSD.m15.length, c5.symbols.GBPUSD.m15[0][0], c5.symbols.GBPUSD.updatedAt, c5.errors], [2, T0, now0 + 1000, []]);

    // Rolling buffer: newest 232 buckets (58 h) kept.
    const newest = T0 + 900 * 400;
    const many = [];
    for (let i = 0; i < 400; i++) many.push(row(newest - 900 * (399 - i), 1, 1, 1, 1));
    const oldState = { v: 1, builtAt: 1, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m15: many, updatedAt: newest } }, errors: [] };
    const c6 = await refreshM15Charts({}, { m15charts: oldState }, newest + 60, fakeE8([], {}), [SYMS[0]], {});
    const g6 = c6.symbols.GBPUSD;
    eq("m15 trim: newest 232 buckets kept (58 h)", [g6.m15.length, g6.m15[0][0], g6.m15[g6.m15.length - 1][0]], [232, newest - 231 * 900, newest]);

    // Errors: old data kept, fatal rethrown.
    const good = { m15charts: c };
    const e8err = async () => { throw new Error("boom"); };
    const c7 = await refreshM15Charts({}, good, now0 + 500, e8err, SYMS, {});
    eq("m15 error: old data kept, one error per pair", [c7.symbols.GBPUSD.m15.length, c7.errors.length, c7.errors[0].startsWith("GBPUSD: boom"), c7.errors[1].startsWith("DAX: boom")], [2, 2, true, true]);
    let threw = false;
    const e8fatal = async () => { const e = new Error("fatal"); e.fatal = true; throw e; };
    try { await refreshM15Charts({}, { m15charts: emptyM15Charts() }, now0 + 500, e8fatal, [SYMS[0]], {}); } catch (e) { threw = !!e.fatal; }
    eq("m15 error: fatal rethrown", threw, true);
  }

  // Wire: buildChartsStatus from st.m15charts.
  {
    const now1 = T0 + 60;
    const rows = [row(T0 - 191 * 900 - 900, 1, 2, 0.5, 1.5), row(T0 - 191 * 900, 1.1, 1.2, 1.0, 1.15), row(T0 - 900, 1.2, 1.25, 1.18, 1.22), row(T0, 1.22, 1.23, 1.21, 1.225)];
    const st = {
      selected: ["GBPUSD", "DAX", "SP"],
      m15charts: {
        v: 1, builtAt: 888, errors: ["M: e"],
        symbols: {
          GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 3, pip: 0.0001, m15: rows, updatedAt: 886 },
          DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m15: [], updatedAt: 885 },
        },
      },
    };
    const s = buildChartsStatus(st, now1);
    eq("status v8: m15charts only -> selected order, builtAt + errors from m15charts, m15 = 900", [s.v, s.m15, s.symbols.map((x) => x.e8), s.builtAt, s.errors, s.symbols[1].name], [8, 900, ["GBPUSD", "DAX"], 888, ["M: e"], "GER30"]);
    eq("status v8: m15 window (last 48 h = 192 buckets anchored at the newest row) + m15UpdatedAt", [s.symbols[0].m15From, s.symbols[0].m15, s.symbols[0].m15UpdatedAt], [T0 - 191 * 900, [row(T0 - 191 * 900, 1.1, 1.2, 1.0, 1.15), row(T0 - 900, 1.2, 1.25, 1.18, 1.22), row(T0, 1.22, 1.23, 1.21, 1.225)], 886]);
    eq("status v8: empty m15 pair", [s.symbols[1].m15, s.symbols[1].m15From, s.symbols[1].m15UpdatedAt], [[], 0, 885]);
    const bad = buildChartsStatus({ selected: ["GBPUSD"], m15charts: { v: 0, symbols: { GBPUSD: { m15: rows } } } }, now1);
    eq("status v8: unknown m15charts version ignored", [bad.symbols.length, bad.v], [0, 8]);
  }
  {
    // Size: the widest wire window (48 hours = 192 fifteen-minute rows).
    const rows = [];
    for (let i = 0; i < 192; i++) rows.push([T0 - 191 * 900 + i * 900, 27829.57, 27845.12, 27820.44, 27831.74]);
    const wire = JSON.stringify({ m15: rows, m15From: T0 - 191 * 900, m15UpdatedAt: T0 + 60 });
    ok("size: one M15 symbol (192 fifteen-minute rows) < 11 KB (" + wire.length + " bytes)", wire.length < 11000);
  }
}

// ---------- size of a full H1 chart on the wire ----------
{
  const rows = [];
  for (let i = 0; i < 260; i++) rows.push([WK - WEEK_SEC + i * H, 1.27857, 1.27912, 1.27801, 1.27844]);
  const wire = JSON.stringify({ e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: WK, h1: rows, boxH: 1.29, boxL: 1.27, updatedAt: WK + 86340 });
  ok("size: one H1 symbol (260 bars) < 15 KB (" + wire.length + " bytes)", wire.length < 15000);
  ok("size: 12 H1 symbols < 180 KB (" + wire.length * 12 + " bytes)", wire.length * 12 < 180000);
  eq("backfill constant (M5)", CHART_BACKFILL_AFTER_SEC, 420);
}
// ---------- size of a full H8 chart on the wire (last month + this month) ----------
{
  const rows = [];
  for (let i = 0; i < 190; i++) rows.push([PM + i * H8_SEC, 1.27857, 1.27912, 1.27801, 1.27844]);
  const wire = JSON.stringify({ e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: MS, h8: rows, h8BoxH: 1.29, h8BoxL: 1.27, h8UpdatedAt: MS + 22 * DAY });
  ok("size: one H8 symbol (190 bars, over the real max of ~130) < 12 KB (" + wire.length + " bytes)", wire.length < 12000);
  ok("size: 12 H8 symbols < 145 KB (" + wire.length * 12 + " bytes)", wire.length * 12 < 145000);
}

// ---------- live bid/ask quotes (spread on the Pair Chart live price label) ----------
{
  eq("ticks: constants (E8 terminal ticks URL, 7 min fresh window)", [TICKS_URL, TICKS_FRESH_SEC], ["https://trade.e8markets.com/api/ticks?symbols=", 420]);
  const realFetch = globalThis.fetch;
  let lastUrl = null;
  globalThis.fetch = async (url) => {
    lastUrl = String(url);
    return { ok: true, status: 200, json: async () => ({
      GBPUSD: { bid: 1.27631, ask: 1.27637, mid: 1.27634 },
      DOW: { bid: 50177.24, ask: 50180.09, mid: 50178.665 },
      DAX: { bid: 0, ask: 0 },
      BAD: { bid: 2, ask: 1 },
    }) };
  };
  const st = { selected: ["GBPUSD", "DOW", "DAX", "NAX", "BAD"] };
  const t = await refreshTicks(st, 1000, ["GBPUSD", "DOW", "DAX", "NAX", "BAD"]);
  eq("ticks: one GET with the selected pairs", lastUrl, TICKS_URL + encodeURIComponent("GBPUSD,DOW,DAX,NAX,BAD"));
  eq("ticks: valid quotes kept, zero and crossed quotes dropped", t, { ts: 1000, q: { GBPUSD: { bid: 1.27631, ask: 1.27637 }, DOW: { bid: 50177.24, ask: 50180.09 } } });
  const chartSt = {
    selected: ["GBPUSD", "DOW", "DAX"],
    shortcharts: { v: 2, builtAt: 111, symbols: {
      GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m1: [[WK, 1, 2, 0.5, 1.5]], updatedAt: 111 },
      DOW: { e8: "DOW", name: "US30", prec: 2, pip: 1, m1: [], updatedAt: 111 },
      DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m1: [], updatedAt: 111 },
    } },
    ticks: { ts: 1000, q: { GBPUSD: { bid: 1.27631, ask: 1.27637 }, DOW: { bid: 50177.24, ask: 50180.09 } } },
  };
  const s = buildChartsStatus(chartSt, 1100);
  eq("ticks: wire ticksAt + bid/ask per symbol (null for a pair with no quote)", [s.ticksAt, s.symbols[0].bid, s.symbols[0].ask, s.symbols[1].bid, s.symbols[1].ask, s.symbols[2].bid, s.symbols[2].ask, s.v], [1000, 1.27631, 1.27637, 50177.24, 50180.09, null, null, 8]);
  const old = buildChartsStatus(chartSt, 1000 + TICKS_FRESH_SEC + 1);
  eq("ticks: quotes older than 7 min are left out", [old.ticksAt, old.symbols[0].bid, old.symbols[0].ask, old.symbols[1].bid], [0, null, null, null]);
  eq("ticks: ticksView fresh window", [ticksView(chartSt, 1000) !== null, ticksView(chartSt, 1000 + TICKS_FRESH_SEC) !== null, ticksView(chartSt, 1000 + TICKS_FRESH_SEC + 1), ticksView(chartSt, 500), ticksView({}, 1000), ticksView(null, 1000)], [true, true, null, null, null, null]);
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  let threw = false;
  try { await refreshTicks(st, 2000, ["GBPUSD"]); } catch (_) { threw = true; }
  eq("ticks: HTTP error throws, saved quotes stay", [threw, st.ticks.ts, Object.keys(st.ticks.q).length], [true, 1000, 2]);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
  threw = false;
  try { await refreshTicks(st, 2000, ["GBPUSD"]); } catch (_) { threw = true; }
  eq("ticks: empty reply throws, saved quotes stay", [threw, st.ticks.ts], [true, 1000]);
  globalThis.fetch = realFetch;
}

console.log((fail === 0 ? "PASS" : "FAIL") + ": " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
