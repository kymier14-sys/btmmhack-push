// Local tests for the ADR ladder + Peak Formation tracker (no network).
// Run: node alerts/tracker-test.mjs
import {
  TRACKER_MULTS,
  dayStartOf,
  dateOf,
  buildDailyContext,
  buildTrackerSymbol,
  stepTrackerSymbol,
  mergeTrackerEvents,
  updateOutcomes1m,
  scoreEventsWith15m,
  buildTrackerStatus,
  replayCycle,
  makeTrackerAlert,
  TRACKER_PAGE_HTML,
} from "./adr_tracker.mjs";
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

const DAY = 86400;
// 2026-11-01 00:00 UTC, a Sunday.
const D0 = Date.UTC(2026, 10, 1) / 1000;
const SYM = { e8: "TEST", name: "TEST", pip: 1, prec: 2 };

// 96 closed 15m bars for one UTC day: open 1000, high 1050, low 950, close 1000.
function mkDay(dayTs, { open = 1000, high = 1050, low = 950, close = 1000 } = {}) {
  const bars = [];
  for (let i = 0; i < 96; i++) {
    let o = open, c = open, h = open + 2, l = open - 2;
    if (i === 10) { o = open; c = high - 5; h = high; l = open; }
    if (i === 40) { o = high - 5; c = low + 5; h = high - 10; l = low; }
    if (i === 80) { o = low + 5; c = close; h = close + 2; l = low + 2; }
    if (i === 95) { o = close; c = close; h = close + 2; l = close - 2; }
    bars.push({ t: dayTs + i * 900, o, h, l, c });
  }
  return bars;
}

// ---------- daily roll-up and ADR(14) ----------
{
  const bars = [];
  for (let k = 0; k < 16; k++) {
    bars.push(...mkDay(D0 + k * DAY, k === 1 ? { open: 1000, high: 1060, low: 940, close: 1000 } : {}));
  }
  const today = D0 + 16 * DAY;
  const now = today + 6 * 3600;
  // A partial Sunday-like stub day (starts 21:00, 12 bars) must not count.
  const stubTs = D0 - DAY;
  for (let i = 0; i < 12; i++) bars.push({ t: stubTs + 21 * 3600 + i * 900, o: 1000, h: 1900, l: 100, c: 1000 });
  bars.push({ t: today, o: 1005, h: 1006, l: 1004, c: 1005 });
  const ctx = buildDailyContext(bars, now);
  eq("daily: complete days (stub excluded)", ctx.completeDays.length, 16);
  eq("daily: median bars per complete day 96", ctx.medBars, 96);
  eq("daily: ADR(14) = mean range of last 14 complete days", Math.round(ctx.adrToday), 100);
  eq("daily: today day open from first bar", ctx.todayBars.o, 1005);
  eq("daily: day before 14 completes has no ADR", buildDailyContext(bars.slice(0, 13 * 96), D0 + 13 * DAY + 100).adrToday, null);
  const ctx2 = buildDailyContext(mkDay(D0), D0 + DAY + 3600);
  eq("daily: only one day -> no ADR(14)", ctx2.adrToday, null);
  eq("daily: day rolls up open/high/low/close", [ctx2.days[0].o, ctx2.days[0].h, ctx2.days[0].l, ctx2.days[0].c], [1000, 1050, 950, 1000]);
}

// ---------- ladder build, first touch, live alerts and outcomes ----------
let built;
{
  const hist = [];
  for (let k = 0; k < 16; k++) hist.push(...mkDay(D0 + k * DAY));
  const today = D0 + 16 * DAY;
  const now0 = today + 60;
  const first1m = { timestamp: today, open: 1000, high: 1001, low: 999, close: 1000 };
  built = buildTrackerSymbol({ sym: SYM, hist15: hist, day1m: [first1m], now: now0, existing: null, boot: true });
  built.state.cycle = null; // isolate ladder tests from cycle states
  eq("ladder: day open, ADR", [built.state.ladder.dayOpen, Math.round(built.state.ladder.adr)], [1000, 100]);
  eq("ladder: six bands (0.5 .. 3x)", built.state.ladder.bands.map((b) => b.m), TRACKER_MULTS);
  eq("ladder: 1x up/down", [Math.round(built.state.ladder.bands[1].up), Math.round(built.state.ladder.bands[1].dn)], [1100, 900]);
  eq("ladder: 3x up/down", [Math.round(built.state.ladder.bands[5].up), Math.round(built.state.ladder.bands[5].dn)], [1300, 700]);
  eq("ladder: boot has no touches yet", Object.keys(built.state.ladder.touches).length, 0);
}

{
  const ts = built.state;
  const t0 = ts.dayStart;
  const c = (sec, low, high, close) => ({ timestamp: t0 + sec, open: close, low, high, close });
  const batch = [
    c(60, 1000, 1052, 1040),   // 0.5x UP first touch (no push)
    c(120, 1039, 1102, 1090),  // 1x UP push
    c(180, 1090, 1151, 1150),  // 1.5x UP (tracked, no generic push)
    c(240, 1149, 1201, 1195),  // 2x UP push
    c(300, 1194, 1301, 1290),  // 2.5x + 3x UP -> only 3x push
    c(310, 1260, 1305, 1280),  // later bar does not overwrite first touch
  ];
  const now = t0 + 320;
  const r = stepTrackerSymbol(ts, batch, now, SYM);
  eq("ladder live: first touch times", {
    halfUp: ts.ladder.touches["0.5_UP"].ts,
    oneUp: ts.ladder.touches["1_UP"].ts,
    oneHalfUp: ts.ladder.touches["1.5_UP"].ts,
    twoUp: ts.ladder.touches["2_UP"].ts,
    twoHalfUp: ts.ladder.touches["2.5_UP"].ts,
    threeUp: ts.ladder.touches["3_UP"].ts,
  }, {
    halfUp: t0 + 60, oneUp: t0 + 120, oneHalfUp: t0 + 180, twoUp: t0 + 240, twoHalfUp: t0 + 300, threeUp: t0 + 300,
  });
  eq("ladder live: alerts for 1x, 2x, 3x only", r.alerts.map((a) => a.alertType), ["adr_1x", "adr_2x", "adr_3x"]);
  eq("ladder live: 1x alert title", r.alerts[0].title, "BTMMHACK: TEST 1x ADR UP hit");
  ok("ladder live: 1x alert body has band and ADR", r.alerts[0].body.indexOf("upper band 1100.00") > 0 && r.alerts[0].body.indexOf("ADR(14) 100 pips") > 0);
  eq("ladder live: alert shape for phone", [r.alerts[2].type, r.alerts[2].side, r.alerts[2].dir, r.alerts[2].sym], ["tracker", "HIGH", -1, "TEST"]);
  eq("ladder live: Termux title uses tracker title", alertTitle(r.alerts[2]), "BTMMHACK: TEST 3x ADR UP hit");
  ok("ladder live: Termux body uses tracker body", alertBody(r.alerts[2]).indexOf("3x ADR upper band 1300.00") > 0);
  eq("ladder live: first-touch events created", r.events.map((e) => e.mult + e.side).sort(), ["0.5UP", "1.5UP", "1UP", "2.5UP", "2UP", "3UP"]);

  // Opposite side touches below.
  const r2 = stepTrackerSymbol(ts, [
    c(360, 948, 1040, 960),  // 0.5x DOWN
    c(420, 898, 960, 910),   // 1x DOWN -> push
  ], t0 + 430, SYM);
  eq("ladder live: down side 1x alert", r2.alerts.map((a) => a.alertType + ":" + a.side), ["adr_1x:LOW"]);
  eq("ladder live: high/low tracked", [Math.round(ts.ladder.high), Math.round(ts.ladder.low)], [1305, 898]);

  // Repeat same candles: no duplicate touches, no duplicate alerts.
  const r3 = stepTrackerSymbol(ts, batch.concat([c(420, 898, 960, 910)]), t0 + 440, SYM);
  eq("ladder live: reprocessing old candles does nothing", [r3.events.length, r3.alerts.length], [0, 0]);

  // Outcomes on the 1x UP event: entry close 1090, dir -1 (sell), ADR 100.
  const trk = { events: [] };
  mergeTrackerEvents(trk, built.events.concat(r.events, r2.events));
  const events = trk.events;
  const ev1 = events.find((e) => e.type === "adr_touch" && e.mult === 1 && e.side === "UP");
  ok("outcome: 1x UP event exists with entry 1090", ev1 && ev1.price === 1090 && ev1.entryTs === t0 + 180);
  const after = [
    c(180, 1090, 1151, 1150), // +61 adverse, 0 favourable
    c(240, 1080, 1120, 1100), // low 1080 -> +10 favourable
    c(480, 995, 1040, 998),   // low 995 <= day open 1000 -> back to open
  ];
  updateOutcomes1m(events, "TEST", after, ts, t0 + 500);
  eq("outcome: 1h/2h MFE/MAE in ADR units", [ev1.mfe1hR, ev1.mae1hR, ev1.mfe2hR, ev1.mae2hR], [0.95, 0.61, 0.95, 0.61]);
  ok("outcome: horizons are not marked done before they end", !ev1.done1h && !ev1.done2h && !ev1.doneEod && !ev1.doneD1 && !ev1.doneD3);
  eq("outcome: back to open flagged", ev1.backToOpen, true);
  // Score with 15m bars for EOD close: close 998 is inside the 1x UP band 1100.
  scoreEventsWith15m(events, "TEST", mkDay(t0, { open: 1000, high: 1305, low: 898, close: 998 }), t0 + DAY + 10);
  ok("outcome: 15m scoring fills EOD close R", ev1.eodCloseR != null && ev1.eodCloseR > 0.9);
  eq("outcome: EOD close inside band", ev1.eodCloseInside, true);
  ok("outcome: after EOD only EOD/1h/2h done, not 1d/3d", ev1.done1h && ev1.done2h && ev1.doneEod && !ev1.doneD1 && !ev1.doneD3);
  scoreEventsWith15m(events, "TEST", mkDay(t0, { open: 1000, high: 1305, low: 898, close: 998 }), t0 + 4 * DAY);
  ok("outcome: 1d/3d marked done after 3 days", ev1.doneD1 && ev1.doneD3 && ev1.mfe1dR != null && ev1.mfe3dR != null);
}

// ---------- causal cycle replay on 15m bars ----------
function mkFlatDay(dayTs) {
  const bars = [];
  for (let i = 0; i < 96; i++) {
    bars.push({ t: dayTs + i * 900, o: 1000, h: i === 10 ? 1050 : 1002, l: i === 40 ? 950 : 998, c: 1000 });
  }
  return bars;
}
{
  // 4 prior days with all closes 1000 (EMA50 = 1000, range 100); day 5 makes
  // a high at 1120, then closes at 990 (<= 1120 - 35 and below EMA50) -> PFH.
  const bars = [];
  for (let d = 0; d < 4; d++) bars.push(...mkFlatDay(D0 + d * DAY));
  const d5 = D0 + 4 * DAY;
  for (let i = 0; i < 20; i++) bars.push({ t: d5 + i * 900, o: 1000, h: 1001, l: 999, c: 1000 });
  bars.push({ t: d5 + 20 * 900, o: 1000, h: 1120, l: 1000, c: 1110 });
  bars.push({ t: d5 + 21 * 900, o: 1110, h: 1115, l: 1090, c: 1095 });
  const confirmBar = { t: d5 + 22 * 900, o: 1095, h: 1096, l: 985, c: 990 };
  bars.push(confirmBar);
  const ctx = { adrByTs: { [d5]: 100 } };
  const before = replayCycle(bars.slice(0, -1), ctx, SYM, d5 + DAY, { collectEvents: true });
  ok("cycle: no PFH event before the confirmation close (causal)", !before.events.some((e) => e.type === "new_peak" && e.ts === confirmBar.t) && before.cycle.confirmedTs < confirmBar.t);
  const rep = replayCycle(bars, ctx, SYM, d5 + DAY, { collectEvents: true });
  eq("cycle: PFH confirmed on the close below peak - 0.35 ADR and EMA50", [rep.cycle.dir, rep.cycle.peakLabel, rep.cycle.confirmedTs], ["DOWN", "PFH", confirmBar.t]);
  eq("cycle: 5-day peak price and time", [Math.round(rep.cycle.peakPrice), rep.cycle.peakTs], [1120, d5 + 20 * 900]);
  eq("cycle: levels reached at confirmation (I, II)", [!!rep.cycle.levels[1], !!rep.cycle.levels[2], !!rep.cycle.levels[3]], [true, true, false]);
  const confirmEvents = rep.events.filter((e) => e.ts === confirmBar.t).map((e) => (e.type === "cycle_level" ? "cycle_level:" + e.level : e.type));
  ok("cycle: events recorded PFH + levels I, II at confirmation", confirmEvents.indexOf("new_peak") >= 0 && confirmEvents.indexOf("cycle_level:1") >= 0 && confirmEvents.indexOf("cycle_level:2") >= 0 && confirmEvents.indexOf("cycle_level:3") < 0);
  eq("cycle: level 2 paper direction is cycle direction (sell)", rep.events.find((e) => e.type === "cycle_level" && e.cycleDir === "DOWN" && e.level === 2 && e.ts === confirmBar.t).dir, -1);

  bars.push({ t: d5 + 23 * 900, o: 990, h: 992, l: 960, c: 975 });
  const rep2 = replayCycle(bars, ctx, SYM, d5 + DAY, { collectEvents: true });
  eq("cycle: Level III at 150 below peak", [rep2.cycle.phase, !!rep2.cycle.levels[3]], ["LEVEL_3", true]);
  const lvl3 = rep2.events.find((e) => e.type === "cycle_level" && e.level === 3 && e.cycleDir === "DOWN");
  eq("cycle: Level III paper direction is reversal (buy)", [lvl3.dir, lvl3.cycleDir], [1, "DOWN"]);

  bars.push({ t: d5 + 30 * 900, o: 975, h: 980, l: 950, c: 960 });
  bars.push({ t: d5 + 31 * 900, o: 960, h: 1045, l: 958, c: 1040 });
  const rep3 = replayCycle(bars, ctx, SYM, d5 + DAY, { collectEvents: true });
  eq("cycle: PFL confirmed flips cycle up", [rep3.cycle.dir, rep3.cycle.peakLabel, Math.round(rep3.cycle.peakPrice), rep3.cycle.peakTs], ["UP", "PFL", 950, d5 + 30 * 900]);
  eq("cycle: new peak event for PFL", rep3.events.filter((e) => e.type === "new_peak").pop().peakLabel, "PFL");
  eq("cycle: PFL paper event direction buy", rep3.events.filter((e) => e.type === "new_peak").pop().dir, 1);

  // Opposite peak must wait for Level III: after PFH (levels I, II only), a
  // bounce above EMA50 and 0.35 ADR above the fresh 5-day low must NOT flip.
  const barsNoL3 = bars.slice(0, 3 * 96 + 2).concat([
    bars[3 * 96 + 2], // the PFH confirm bar at index 2? rebuilt below
  ]);
  // Rebuild cleanly: flat days + rally + confirm + shallow dip (low 975 > 970
  // so Level III is not reached) + bounce close 1040 (above EMA and 0.35 ADR
  // above the fresh 5-day low 950).
  const nb = [];
  for (let d = 0; d < 4; d++) nb.push(...mkFlatDay(D0 + d * DAY));
  for (let i = 0; i < 20; i++) nb.push({ t: d5 + i * 900, o: 1000, h: 1001, l: 999, c: 1000 });
  nb.push({ t: d5 + 20 * 900, o: 1000, h: 1120, l: 1000, c: 1110 });
  nb.push({ t: d5 + 21 * 900, o: 1110, h: 1115, l: 1090, c: 1095 });
  nb.push({ t: d5 + 22 * 900, o: 1095, h: 1096, l: 985, c: 990 });
  nb.push({ t: d5 + 23 * 900, o: 990, h: 995, l: 975, c: 985 });
  const noL3Before = replayCycle(nb, ctx, SYM, d5 + DAY, { collectEvents: true });
  eq("cycle: no Level III yet after a shallow dip", [noL3Before.cycle.dir, !!noL3Before.cycle.levels[3]], ["DOWN", false]);
  nb.push({ t: d5 + 24 * 900, o: 985, h: 1045, l: 983, c: 1040 });
  const noFlip = replayCycle(nb, ctx, SYM, d5 + DAY, { collectEvents: true });
  const confirmTs = noFlip.cycle.confirmedTs;
  eq("cycle: opposite peak blocked until Level III (bounce meets close/EMA/low but no flip)",
    { dir: noFlip.cycle.dir, label: noFlip.cycle.peakLabel, l3: !!noFlip.cycle.levels[3], newAfter: noFlip.events.filter((e) => e.type === "new_peak" && e.ts > confirmTs).map((e) => e.peakLabel) },
    { dir: "DOWN", label: "PFH", l3: false, newAfter: [] });

  // Stale 5-day extreme: the 5-day high 1050 was made on day 1 (more than 2
  // days ago); the next 3 days stay inside 998..1002. A close 60 points below
  // 1050 and below EMA50 must not confirm PFH (and the stale low 950 must not
  // confirm PFL either).
  const stale = [...mkFlatDay(D0)];
  for (let d = 1; d < 4; d++) {
    for (let i = 0; i < 96; i++) stale.push({ t: D0 + d * DAY + i * 900, o: 1000, h: 1002, l: 998, c: 1000 });
  }
  for (let i = 0; i < 24; i++) stale.push({ t: d5 + i * 900, o: 1000, h: 1001, l: 999, c: 1000 });
  stale.push({ t: d5 + 24 * 900, o: 1000, h: 1000, l: 988, c: 990 });
  const staleRep = replayCycle(stale, ctx, SYM, d5 + DAY, { collectEvents: true });
  eq("cycle: stale 5-day extreme (older than 2 days) does not confirm a peak", [staleRep.cycle, staleRep.events.filter((e) => e.type === "new_peak").length], [null, 0]);
}

// ---------- live 15m aggregation, peak alert, level alerts, confluence ----------
{
  const today = D0 + 16 * DAY;
  const b0 = today + 3600; // a 15m-aligned bucket start
  const b1 = b0 + 900;
  const b2 = b1 + 900;
  const ts = {
    e8: "TEST", name: "TEST", pip: 1, prec: 2,
    day: dateOf(today), dayStart: today, histDay: dateOf(today), builtAt: b0,
    dayOpen: 1000, adr: 100, adrPips: 100, price: 1000, priceTs: b0,
    last1mTs: b0 - 1, cur15: null, ema50: 1000,
    peak5High: 1100, peak5HighTs: b0 - 3600, peak5Low: 900, peak5LowTs: b0 - 7200,
    lastBars15: [], cycle: null,
    ladder: {
      day: dateOf(today), dayStart: today, dayOpen: 1000, adr: 100, adrPips: 100,
      bands: TRACKER_MULTS.map((m) => ({ m, up: 1000 + m * 100, dn: 1000 - m * 100 })),
      high: null, low: null, highTs: 0, lowTs: 0, touches: {}, confluenceAlerted: false,
    },
    error: null,
  };
  const min = (bucket, i, o, h, l, c) => ({ timestamp: bucket + i * 60, open: o, high: h, low: l, close: c });
  // Build bucket b0: 15 one-minute bars, close 990, high 1005, low 985.
  const c0 = [];
  for (let i = 0; i < 15; i++) c0.push(min(b0, i, 1000 - i * 0.6, Math.max(1005 - i * 0.6, 990), 985, 1000 - i * 0.6 - (i === 14 ? 0 : 0)));
  c0[c0.length - 1] = min(b0, 14, 991, 992, 985, 990);
  const r0 = stepTrackerSymbol(ts, c0, b0 + 900, SYM);
  eq("live cycle: no 15m bar closed inside first bucket", r0.events.length, 0);
  // First 1m bar of bucket b1 finalizes b0 (n=15) -> PFH at close 990, low 985.
  const c1first = min(b1, 0, 990, 992, 988, 990);
  const r1 = stepTrackerSymbol(ts, [c1first], b1 + 60, SYM);
  eq("live cycle: PFH confirmed at bucket close", [ts.cycle && ts.cycle.dir, ts.cycle && ts.cycle.peakLabel, ts.cycle && ts.cycle.peakTs], ["DOWN", "PFH", b0 - 3600]);
  const types1 = r1.events.map((e) => (e.type === "cycle_level" ? "cycle_level:" + e.level : e.type));
  ok("live cycle: events new_peak + Level I + Level II", types1.indexOf("new_peak") === 0 && types1.indexOf("cycle_level:1") > 0 && types1.indexOf("cycle_level:2") > 0);
  eq("live cycle: alerts peak + levels I, II", r1.alerts.map((a) => a.eventType), ["new_peak", "cycle_level", "cycle_level"]);
  eq("live cycle: peak alert title", r1.alerts[0].title, "BTMMHACK: TEST Peak Formation High confirmed");
  ok("live cycle: peak alert body names PFH", r1.alerts[0].body.indexOf("confirmed PFH") > 0);

  // 1m candle in b1 drops to 948 -> Level III via 1m check, then low 840 touches
  // the 1.5x DOWN band 850 -> Level III + ADR confluence; 1x DOWN alert too.
  const c1b = [
    min(b1, 1, 990, 990, 948, 960),
    min(b1, 2, 960, 962, 840, 900),
  ];
  const r2 = stepTrackerSymbol(ts, c1b, b1 + 180, SYM);
  const types2 = r2.events.map((e) => (e.type === "cycle_level" ? "cycle_level:" + e.level : e.type));
  ok("live cycle: Level III event", types2.indexOf("cycle_level:3") > 0);
  ok("live cycle: Level III + ADR confluence event", r2.events.some((e) => e.type === "level3_confluence"));
  ok("live cycle: confluence alert title", r2.alerts.some((a) => a.title === "BTMMHACK: TEST Level III + ADR hit"));
  ok("live cycle: 1x DOWN band alert", r2.alerts.some((a) => a.alertType === "adr_1x" && a.side === "LOW"));
  eq("live cycle: confluence blocked after first", (r2.events.filter((e) => e.type === "level3_confluence").length), 1);

  // Finish b1 with a bounce close 1045 and low 840 (at least 8 bars so the 15m
  // bucket is used); b2 first candle finalizes b1 -> PFL confirmed (peak5Low
  // 840 + 35 = 875 <= close 1045 and close > EMA50).
  const rest = [];
  for (let i = 3; i < 9; i++) rest.push(min(b1, i, 900, 960, 880, 920));
  rest.push(min(b1, 9, 920, 1046, 900, 1044));
  const r3 = stepTrackerSymbol(ts, rest, b1 + 600, SYM);
  const r4 = stepTrackerSymbol(ts, [min(b2, 0, 1044, 1046, 1044, 1045)], b2 + 60, SYM);
  eq("live cycle: PFL flip after bounce", [ts.cycle.dir, ts.cycle.peakLabel, Math.round(ts.cycle.peakPrice)], ["UP", "PFL", 840]);
  ok("live cycle: PFL alert created", r4.alerts.some((a) => a.eventType === "new_peak" && a.title === "BTMMHACK: TEST Peak Formation Low confirmed"));
  ok("live cycle: PFL event", r4.events.some((e) => e.type === "new_peak" && e.peakLabel === "PFL"));

  // Status view and weekly stats from all events.
  const trk = { v: 1, bootAt: b0 - 100, symbols: { TEST: ts }, events: [], errors: [] };
  mergeTrackerEvents(trk, r0.events.concat(r1.events, r2.events, r3.events, r4.events));
  // Add one boot event that must not count as live.
  trk.events.push({ id: "boot-1", sym: "TEST", name: "TEST", type: "adr_touch", ts: today + 30, entryTs: today + 90, date: dateOf(today), mult: 3, side: "UP", price: 1300, band: 1300, dir: -1, adr: 100, adrPips: 100, boot: true, prec: 2 });
  const st = { selected: ["TEST"], lastRun: b2 + 60, tracker: trk, fatal: null };
  const status = buildTrackerStatus(st, b2 + 60);
  eq("status: ok and selected symbol", [status.ok, status.symbols.length, status.symbols[0].e8], [true, 1, "TEST"]);
  eq("status: six ladder bands", status.symbols[0].bands.map((b) => b.m), TRACKER_MULTS);
  ok("status: cycle view has levels, EMA and phase", status.symbols[0].cycle && status.symbols[0].cycle.dir === "UP" && status.symbols[0].cycle.phase);
  eq("status: boot event counted separately, not live", [status.summary.liveEvents, status.summary.bootEvents, status.summary.threeXToday], [trk.events.filter((e) => !e.boot).length, 1, 0]);
  ok("status: week band table has 6 rows", status.week.bandTouches.length === 6);
  ok("status: forward outcome table exists", status.forward.byBand.length === 6 && status.forward.byType.length === 4);
  ok("status: events carry nextLevel info", status.events.some((e) => e.type === "adr_touch" && e.mult === 1 && e.nextLevelMult === 1.5));
}

// ---------- alert builder edge cases ----------
{
  const ev = {
    id: "trk-X-2026-01-01-cycle_level-lvl1-DOWN-100", sym: "X", name: "X", prec: 2,
    type: "cycle_level", level: 1, ts: Date.UTC(2026, 0, 1, 10, 0) / 1000, price: 1.2,
    cycleDir: "DOWN", peakLabel: "PFH", peakPrice: 1.3, dir: -1,
  };
  const a = makeTrackerAlert(ev, ev.ts + 60);
  eq("alert: cycle level I title", a.title, "BTMMHACK: X Level I reached");
  eq("alert: cycle level id deterministic", a.id, "al-trk-X-2026-01-01-cycle_level-lvl1-DOWN-100");
  eq("alert: unknown event type returns null", makeTrackerAlert({ type: "nope" }, 1), null);
}

// ---------- page markup + page script (Option B: scoreboard + day log) ----------
{
  const pg = TRACKER_PAGE_HTML;
  const blocks = pg.split("<script>").slice(1).map((s) => s.split("</script>")[0]);
  let jsErr = null;
  for (const b of blocks) { try { new Function(b); } catch (e) { jsErr = String((e && e.message) || e); } }
  ok("page: all inline scripts parse", jsErr === null);
  ok("page: no template leaks", !pg.includes("${") && !/>undefined</.test(pg));
  ok("page: Option B parts present (tiles, bars, paper rows, chips, day log)", pg.includes("wk-tiles") && pg.includes("bbar") && pg.includes("details class=\"pr\"") && pg.includes('id="evChips"') && pg.includes("class=\"eday\"") && pg.includes('id="events"'));
  ok("page: old cut week tables are gone", !pg.includes('table class="wk"') && !pg.includes('<ul class="events"'));

  const T26 = (h, m) => Date.UTC(2026, 11, 26, h, m) / 1000;
  const events = [
    { id: "e1", sym: "TEST", name: "TEST", prec: 2, type: "cycle_level", level: 1, ts: T26(13, 15), entryTs: T26(13, 30), weekday: "Sat", session: "New York", price: 49512, levelPrice: 49500, cycleDir: "DOWN", peakLabel: "PFH", peakPrice: 50612.04, dir: 1, adrPips: 2371, done1h: true, mfe1hR: 0.06, mae1hR: 0.14, mfe2hR: 0.18, mae2hR: 0.14, done2h: true, mfeEodR: 0.18, maeEodR: 0.3, doneEod: true, boot: false, backfill: false },
    { id: "e2", sym: "TEST", name: "TEST", prec: 2, type: "adr_touch", mult: 0.5, side: "UP", ts: T26(9, 41), entryTs: T26(9, 42), weekday: "Sat", session: "London", band: 50337.81, price: 50197.63, dir: -1, adrPips: 2371, done1h: true, mfe1hR: 0.03, mae1hR: 0.18, done2h: true, mfe2hR: 0.07, mae2hR: 0.18, doneEod: true, mfeEodR: 0.47, maeEodR: 0.18, backToOpen: true, nextLevelMult: 1, nextLevelTs: T26(10, 5), boot: false, backfill: false },
    { id: "e3", sym: "TEST", name: "TEST", prec: 2, type: "adr_touch", mult: 1, side: "DOWN", ts: Date.UTC(2026, 11, 24, 15, 30) / 1000, entryTs: Date.UTC(2026, 11, 24, 15, 31) / 1000, weekday: "Thu", session: "New York", band: 900, price: 910, dir: 1, adrPips: 100, boot: true, backfill: true, done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false },
  ];
  const z = { mfe2hR: null, mae2hR: null, mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null, backToOpenPct: null, nBackToOpen: 0 };
  const row = (k, v, o) => Object.assign({ [k]: v }, z, o || {});
  const status = {
    ok: true, version: 3, now: T26(21, 0), day: "2026-12-26", weekStart: T26(0, 0), lastRun: T26(20, 55),
    symbols: [], events, summary: {}, errors: [], fatal: null, rules: {},
    week: {
      start: Date.UTC(2026, 11, 20) / 1000,
      bandTouches: [
        { m: 3, up: 0, down: 0, total: 0, allTime: 0 }, { m: 2.5, up: 0, down: 0, total: 0, allTime: 0 }, { m: 2, up: 0, down: 0, total: 0, allTime: 0 },
        { m: 1.5, up: 1, down: 0, total: 1, allTime: 1 }, { m: 1, up: 3, down: 1, total: 4, allTime: 4 }, { m: 0.5, up: 7, down: 8, total: 15, allTime: 15 },
      ],
      cycleEvents: { newPeak: 2, cycleLevel: 9, confluence: 1 },
    },
    forward: {
      byBand: [row("m", 3, { n: 0 }), row("m", 2.5, { n: 0 }), row("m", 2, { n: 0 }), row("m", 1.5, { n: 0 }),
        row("m", 1, { n: 1, mfe2hR: 0.35, mae2hR: 0.42, mfeEodR: 1.05, maeEodR: 0.42, backToOpenPct: 100, nBackToOpen: 1 }),
        row("m", 0.5, { n: 15, mfe2hR: 0.11, mae2hR: 0.22, mfeEodR: 0.28, maeEodR: 0.41, mfe1dR: 0.77, mae1dR: 1.08, backToOpenPct: 86.7, nBackToOpen: 15 })],
      byType: [row("type", "adr_touch", { n: 16, mfe2hR: 0.13, mae2hR: 0.25, mfeEodR: 0.4, maeEodR: 0.47, backToOpenPct: 87.5, nBackToOpen: 16 }), row("type", "new_peak", { n: 0 }),
        row("type", "cycle_level", { n: 1, mfe2hR: 0.06, mae2hR: 0.14, mfeEodR: 0.18, maeEodR: 0.3 }), row("type", "level3_confluence", { n: 0 })],
    },
  };

  const mkEl = () => ({ innerHTML: "", textContent: "", style: {}, handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const els = {};
  for (const id of ["tiles", "moreStats", "mmBody", "cards", "weekPanel", "events", "evChips", "info-rules", "checkInfo", "fatalBanner", "okBanner"]) els[id] = mkEl();
  const doc = { getElementById: (id) => els[id] || null, querySelectorAll: () => [] };
  const timers = [];
  const tick = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); };
  globalThis.document = doc;
  globalThis.uiTile = () => "";
  globalThis.fetch = () => Promise.resolve({ json: () => Promise.resolve(status) });
  globalThis.setInterval = (fn) => { timers.push(fn); return 0; };
  new Function(blocks[1])();
  await tick();

  const wp = els.weekPanel.innerHTML, evh = els.events.innerHTML, chh = els.evChips.innerHTML;
  ok("page: 3 cycle tiles this week", (wp.match(/class="wk-tile"/g) || []).length === 3 && wp.includes("<b>2</b><span>Peaks</span>") && wp.includes("<b>9</b><span>Level reaches</span>") && wp.includes("<b>1</b><span>Level III + ADR</span>"));
  ok("page: band bars for touched bands + one dim line for empty bands", (wp.match(/class="brow"/g) || []).length === 3 && wp.includes("2x, 2.5x and 3x ADR: none this week.") && wp.includes("7 up &middot; 8 down") && wp.includes('style="width:100%"'));
  ok("page: paper rows hide empty groups", (wp.match(/details class="pr"/g) || []).length === 4 && !wp.includes('data-g="band:3"') && !wp.includes('data-g="band:1.5"') && !wp.includes('data-g="type:new_peak"') && !wp.includes('data-g="type:level3_confluence"') && wp.includes("By band") && wp.includes("By event type"));
  ok("page: paper row has 2H best/worst, hint and tap-for-more values", wp.includes("best +0.11") && wp.includes("worst -0.22") && wp.includes("EOD &middot; 1D &middot; 3D") && wp.includes("best +0.77") && wp.includes("worst -1.08") && wp.includes("Back to open</span><b>86.7%</b>") && wp.includes("n 15"));
  ok("page: filter chips count the log rows (boot row included)", chh.includes('data-f="all">All 3<') && chh.includes('data-f="adr_touch">ADR touch 2<') && chh.includes('data-f="cycle_level">Cycle level 1<') && !chh.includes('data-f="new_peak"') && !chh.includes('data-f="level3_confluence"'));
  ok("page: ET day headers with counts, newest day first", evh.includes("<b>SAT DEC 26</b>") && evh.includes("<span>2 events</span>") && evh.includes("<b>THU DEC 24</b>") && evh.includes("<span>1 event</span>") && evh.indexOf("SAT DEC 26") < evh.indexOf("THU DEC 24"));
  ok("page: compact event rows (time, symbol once, type badge, one paper line)", evh.includes('<span class="ev-t">08:15</span>') && evh.includes('badge bsym">TEST<') && evh.includes('badge blevel">CYCLE LEVEL I<') && evh.includes('badge badr">0.5x ADR UP<') && evh.includes('Paper R: <span class="nw">1h +0.03/+0.18</span> &middot; <span class="nw">2h +0.07/+0.18</span> &middot; <span class="nw">EOD +0.47/+0.18</span>') && !evh.split("</summary>")[0].includes("TEST (TEST)"));
  ok("page: tap-for-more full text keeps R marks, next hit and boot note", evh.includes('Paper: <span class="nw">1h +0.03/+0.18 R</span> &middot; <span class="nw">2h +0.07/+0.18 R</span> &middot; <span class="nw">EOD +0.47/+0.18 R</span>') && evh.includes("next 1x hit 05:05 ET") && evh.includes("boot (no push)") && evh.includes("Paper: results pending"));

  els.evChips.handlers.click({ target: { closest: () => ({ getAttribute: () => "adr_touch" }) } });
  const evF = els.events.innerHTML;
  ok("page: filter chip narrows the log to one type", evF.includes("badge badr") && !evF.includes("badge blevel") && evF.includes("<span>1 event</span>") && evF.includes("<span>1 event</span>") && els.evChips.innerHTML.includes('class="echip on" data-f="adr_touch"'));
  els.evChips.handlers.click({ target: { closest: () => ({ getAttribute: () => "all" }) } });
  ok("page: All chip brings every row back", els.events.innerHTML.includes("badge blevel") && els.events.innerHTML.includes("badge badr") && els.events.innerHTML.includes("<span>2 events</span>"));

  doc.querySelectorAll = (sel) => sel.indexOf("details.ev[open]") >= 0 ? [{ getAttribute: () => "e2" }] : sel.indexOf("details.pr[open]") >= 0 ? [{ getAttribute: () => "band:0.5" }] : [];
  timers[0]();
  await tick();
  ok("page: 20 s refresh keeps open paper row and open event row", els.weekPanel.innerHTML.includes('data-g="band:0.5" open') && els.events.innerHTML.includes('data-id="e2" open') && !els.events.innerHTML.includes('data-id="e1" open'));
}

console.log(failed ? "\n" + failed + " test(s) FAILED" : "\nall tracker tests passed");
process.exit(failed ? 1 : 0);
