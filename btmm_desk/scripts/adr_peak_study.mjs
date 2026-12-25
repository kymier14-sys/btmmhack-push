#!/usr/bin/env node
// ADR ladder + Peak Formation historical study (6-month E8 5m data, 9 symbols).
//
// Runs the SAME causal rules as the live tracker (alerts/adr_tracker.mjs) over
// 6 months of data. 15m bars are built from the 5m files; UTC daily candles and
// ADR(14) use the same roll-up. Band touches are scanned on 5m bars (exact
// first touch). Cycle phase at a touch is the state of the last CLOSED 15m bar
// before the touch's 15m bucket, so there is no look-ahead.
//
// Outputs: out/adr_peak_study.md, out/adr_peak_study.json,
// out/adr_peak_events.csv, out/adr_peak_days.csv. Read-only: no network.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TRACKER_MULTS,
  buildDailyContext,
  replayCycle,
  dayStartOf,
  dateOf,
  hhmmOf,
  sessionOf,
  weekStartOf,
} from "../../alerts/adr_tracker.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(ROOT, "out");
const DAY = 86400;

const FILES = {
  DOW: "5m6m_DOW.json",
  NSDQ: "nsdq_5m_6m.json",
  SP: "5m6m_SP.json",
  NIKKEI: "5m6m_NIKKEI.json",
  DAX: "5m6m_DAX.json",
  BTCUSD: "5m6m_BTCUSD.json",
  GBPUSD: "5m6m_GBPUSD.json",
  GBPJPY: "5m6m_GBPJPY.json",
  GBPCHF: "5m6m_GBPCHF.json",
};
const PIP = { DOW: 1, NSDQ: 1, SP: 1, NIKKEI: 1, DAX: 1, BTCUSD: 1, GBPUSD: 0.0001, GBPJPY: 0.01, GBPCHF: 0.0001 };
const PREC = { DOW: 2, NSDQ: 2, SP: 2, NIKKEI: 2, DAX: 2, BTCUSD: 2, GBPUSD: 5, GBPJPY: 3, GBPCHF: 5 };
const SYMBOLS = Object.keys(FILES);

function mean(a) {
  const xs = a.filter((x) => x != null && Number.isFinite(x));
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
}
function median(a) {
  const xs = a.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!xs.length) return null;
  const m = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
}
function r1(v) { return v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10; }
function r2(v) { return v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100; }
function r3(v) { return v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000; }
function pct(n, d) { return d ? Math.round((1000 * n) / d) / 10 : null; }
function fmt(v, dp = 2) { return v == null || !Number.isFinite(v) ? "-" : Number(v).toFixed(dp); }
function mdTable(headers, rows) {
  const out = ["| " + headers.join(" | ") + " |", "|" + headers.map(() => "---").join("|") + "|"];
  for (const row of rows) out.push("| " + row.join(" | ") + " |");
  return out.join("\n");
}
function monthOf(ts) { return dateOf(ts).slice(0, 7); }
function weekdayOf(ts) { return new Date(ts * 1000).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }); }
function bars15From5m(bars5) {
  const by = new Map();
  for (const b of bars5) {
    const k = b.t - (b.t % 900);
    let x = by.get(k);
    if (!x) { x = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 0 }; by.set(k, x); }
    x.n++;
    if (b.h > x.h) x.h = b.h;
    if (b.l < x.l) x.l = b.l;
    x.c = b.c;
  }
  return Array.from(by.values()).sort((a, b) => a.t - b.t);
}

function main() {
  const generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const meta = { generatedAt, source: "E8 5m candles, 6 months, 9 symbols", rules: {
    day: "UTC day rolled up from 15m bars built from 5m bars; complete day = first bar 00:00 UTC, bar count >= 60% median, ended",
    adr: "ADR(14) = mean high-low of previous 14 complete UTC days",
    ladder: "day open +/- 0.5..3.0 x ADR(14); first 5m touch per band side",
    peak: "PFH: a 5-day high made within the last 2 days, then a closed 15m close >= 0.35x ADR below it AND below EMA50(15m). PFL mirror. Opposite flip needs Level III first.",
    cycle: "Levels I/II/III: 0.5/1.0/1.5 x ADR from the confirmed peak in the cycle direction. Opposite peak can confirm only after Level III is reached.",
    confluence: "Level III + ADR: 1.5x ADR band first touched while the 3-day cycle state (before that 15m bar) has Level III reached",
    note: "Causal coding of Gemini's draft, not Steve Mauro's exact subjective rules. M/W/H&S stay for human review.",
  } };
  const symStats = {};
  const allEvents = [];
  const allDays = [];
  const touchesAll = [];
  global.__symSummary = {};

  const dataBySym = {};
  for (const sym of SYMBOLS) {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA, FILES[sym]), "utf8"));
    const bars5 = raw.candles.map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c })).sort((a, b) => a.t - b.t);
    const bars15all = bars15From5m(bars5);
    const lastTs = bars5[bars5.length - 1].t;
    // Find the last complete UTC day using the same daily context rules.
    const ctxAll = buildDailyContext(bars15all, lastTs + 900);
    const complete = ctxAll.days.filter((d) => d.complete);
    const lastComplete = complete[complete.length - 1];
    const studyEnd = lastComplete.ts + DAY;
    const bars5s = bars5.filter((b) => b.t < studyEnd);
    const bars15 = bars15all.filter((b) => b.t < studyEnd);
    const ctx = buildDailyContext(bars15, studyEnd + 60);
    const symInfo = { e8: sym, name: sym, pip: PIP[sym], prec: PREC[sym] };
    const rep = replayCycle(bars15, ctx, symInfo, studyEnd + 60, { collectEvents: true, collectTimeline: true });
    const timeline = rep.timeline;
    const idxBy15 = new Map(bars15.map((b, i) => [b.t, i]));

    // Days with ADR available and complete.
    const evalDays = ctx.days.filter((d) => d.complete && ctx.adrByTs[d.ts] != null);
    const dayByTs = new Map(evalDays.map((d) => [d.ts, d]));
    const barsByDay = new Map();
    for (const b of bars5s) {
      const ds = dayStartOf(b.t);
      if (!dayByTs.has(ds)) continue;
      if (!barsByDay.has(ds)) barsByDay.set(ds, []);
      barsByDay.get(ds).push(b);
    }

    const touches = [];
    const dayRows = [];
    for (const d of evalDays) {
      const adr = ctx.adrByTs[d.ts];
      const pip = PIP[sym];
      const open = d.o;
      const bars = barsByDay.get(d.ts) || [];
      const touchesDay = {};
      let firstLevel3Touch = null;
      // first touch per band and side (5m bars).
      for (const b of bars) {
        for (const m of TRACKER_MULTS) {
          for (const side of ["UP", "DOWN"]) {
            const key = m + "_" + side;
            if (touchesDay[key]) continue;
            const band = side === "UP" ? open + m * adr : open - m * adr;
            const hit = side === "UP" ? b.h >= band : b.l <= band;
            if (!hit) continue;
            const bucket = b.t - (b.t % 900);
            const i15 = idxBy15.has(bucket) ? idxBy15.get(bucket) : -1;
            const state = i15 >= 0 ? timeline[i15] : null;
            const levels3 = !!(state && state.levels && state.levels[3]);
            const aligned = !!(state && ((state.dir === "UP" && side === "UP") || (state.dir === "DOWN" && side === "DOWN")));
            const t = {
              sym, date: dateOf(d.ts), weekday: weekdayOf(b.t), ts: b.t, time: hhmmOf(b.t),
              hour: new Date(b.t * 1000).getUTCHours(), session: sessionOf(b.t),
              mult: m, side, band, price: b.c, adr, adrPips: adr / pip, pip,
              cycleDir: state ? state.dir : null, cyclePhase: state ? state.phase : null,
              cyclePeakLabel: state ? state.peakLabel : null, levels3, aligned,
            };
            touchesDay[key] = t;
            touches.push(t);
            if (m === 1.5 && !firstLevel3Touch) firstLevel3Touch = t;
          }
        }
      }
      const upMax = Math.max(...TRACKER_MULTS.filter((m) => touchesDay[m + "_UP"]));
      const dnMax = Math.max(...TRACKER_MULTS.filter((m) => touchesDay[m + "_DOWN"]));
      const ge15 = TRACKER_MULTS.filter((m) => m >= 1.5).some((m) => touchesDay[m + "_UP"] || touchesDay[m + "_DOWN"]);
      const touch3 = TRACKER_MULTS.includes(3) && (touchesDay["3_UP"] || touchesDay["3_DOWN"]);
      // Asia session range 00:00-07:00 UTC as fraction of ADR.
      const asiaBars = bars.filter((b) => b.t >= d.ts && b.t < d.ts + 7 * 3600);
      let asia = null;
      if (asiaBars.length >= 12) {
        const hi = Math.max(...asiaBars.map((b) => b.h));
        const lo = Math.min(...asiaBars.map((b) => b.l));
        asia = (hi - lo) / adr;
      }
      const row = {
        sym, date: dateOf(d.ts), ts: d.ts, adrPips: r2(adr / pip), dayOpen: open,
        dayHigh: d.h, dayLow: d.l, dayClose: d.c, dayRangeAdr: r3((d.h - d.l) / adr),
        upMultMax: r3((d.h - open) / adr), dnMultMax: r3((open - d.l) / adr),
        upTouchMax: Number.isFinite(upMax) ? upMax : 0, dnTouchMax: Number.isFinite(dnMax) ? dnMax : 0,
        touched15: ge15, touched3x: !!touch3, asiaRangeAdr: r3(asia),
        first15Time: firstLevel3Touch ? firstLevel3Touch.time : null,
        first15Side: firstLevel3Touch ? firstLevel3Touch.side : null,
        first15CycleDir: firstLevel3Touch ? firstLevel3Touch.cycleDir : null,
        first15CyclePhase: firstLevel3Touch ? firstLevel3Touch.cyclePhase : null,
        first15Levels3: firstLevel3Touch ? firstLevel3Touch.levels3 : null,
        first15Aligned: firstLevel3Touch ? firstLevel3Touch.aligned : null,
      };
      // levels3 at first 1.5x touch; if no 1.5x touch, no confluence day.
      dayRows.push(row);
    }
    allDays.push(...dayRows);
    touchesAll.push(...touches);

    // Cycle events and cycle length stats.
    const evs = rep.events.map((e) => ({ ...e, sym, weekday: weekdayOf(e.ts), session: sessionOf(e.ts), hour: new Date(e.ts * 1000).getUTCHours(), month: monthOf(e.ts) }));
    allEvents.push(...evs);
    const peaks = evs.filter((e) => e.type === "new_peak");
    const levels = evs.filter((e) => e.type === "cycle_level");
    const cycles = [];
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const next = peaks[i + 1] || null;
      const myLevels = levels.filter((l) => l.ts >= p.ts && (!next || l.ts < next.ts));
      const l3 = myLevels.find((l) => l.level === 3) || null;
      const l2 = myLevels.find((l) => l.level === 2) || null;
      const l1 = myLevels.find((l) => l.level === 1) || null;
      cycles.push({
        sym, peakLabel: p.peakLabel, cycleDir: p.cycleDir, confirmTs: p.ts, peakTs: p.peakTs,
        confirmDate: dateOf(p.ts), peakDate: dateOf(p.peakTs), month: monthOf(p.ts),
        levels: { 1: !!l1, 2: !!l2, 3: !!l3 },
        l1Ts: l1 ? l1.ts : null, l2Ts: l2 ? l2.ts : null, l3Ts: l3 ? l3.ts : null,
        daysPeakTo3: l3 && p.peakTs ? r2((l3.ts - p.peakTs) / DAY) : null,
        daysConfirmTo3: l3 ? r2((l3.ts - p.ts) / DAY) : null,
        nextLabel: next ? next.peakLabel : null,
        daysToNext: next ? r2((next.ts - p.ts) / DAY) : null,
        oppositeNext: next ? next.peakLabel !== p.peakLabel : null,
      });
    }
    // Attach next info for cycles that reach Level III.
    const l3Cycles = cycles.filter((c) => c.levels[3]);
    const l3Reversed = l3Cycles.filter((c) => c.oppositeNext === true);
    const l3Reversed5d = l3Cycles.filter((c) => c.oppositeNext === true && c.daysToNext != null && c.daysToNext <= 5);

    const dayRowsSym = dayRows;
    const t15 = touches.filter((t) => t.mult >= 1.5);
    const t3 = touches.filter((t) => t.mult === 3);
    const t1 = touches.filter((t) => t.mult === 1);
    const ge15Days = dayRows.filter((d) => d.touched15);
    const otherDays = dayRows.filter((d) => !d.touched15);
    const summary = {
      bars5: bars5s.length, bars15: bars15.length,
      firstDay: evalDays.length ? evalDays[0].date : dateOf(evalDays[0]?.ts || 0),
      firstEvalDay: evalDays.length ? dateOf(evalDays[0].ts) : null,
      lastEvalDay: evalDays.length ? dateOf(evalDays[evalDays.length - 1].ts) : null,
      lastCompleteDay: dateOf(lastComplete.ts),
      evalDays: evalDays.length,
      adrMedianPips: r1(median(evalDays.map((d) => ctx.adrByTs[d.ts] / PIP[sym]))),
      touches: {
        m05: touches.filter((t) => t.mult === 0.5).length,
        m1: t1.length, m15: touches.filter((t) => t.mult === 1.5).length,
        m2: touches.filter((t) => t.mult === 2).length,
        m25: touches.filter((t) => t.mult === 2.5).length, m3: t3.length,
      },
      touch3Up: t3.filter((t) => t.side === "UP").length, touch3Down: t3.filter((t) => t.side === "DOWN").length,
      peaks: peaks.length, pfh: peaks.filter((p) => p.peakLabel === "PFH").length, pfl: peaks.filter((p) => p.peakLabel === "PFL").length,
      cycles: cycles.length,
      cyclesL1: cycles.filter((c) => c.levels[1]).length,
      cyclesL2: cycles.filter((c) => c.levels[2]).length,
      cyclesL3: cycles.filter((c) => c.levels[3]).length,
      cyclesL3Reversed: l3Reversed.length,
      cyclesL3Reversed5d: l3Reversed5d.length,
      medianDaysPeakToL3: r2(median(cycles.filter((c) => c.levels[3]).map((c) => c.daysPeakTo3))),
      medianCycleLenDays: r2(median(cycles.filter((c) => c.daysToNext != null).map((c) => c.daysToNext))),
      touch15Days: ge15Days.length,
      touch15Pct: pct(ge15Days.length, dayRows.length),
      touch3Days: dayRows.filter((d) => d.touched3x).length,
      touch15Levels3AtFirst: ge15Days.filter((d) => d.first15Levels3 === true).length,
      touch15AlignedAtFirst: ge15Days.filter((d) => d.first15Aligned === true).length,
      touch15Levels3AndAligned: ge15Days.filter((d) => d.first15Levels3 === true && d.first15Aligned === true).length,
      touch3Levels3AtFirst: dayRows.filter((d) => d.touched3x && d.first15Levels3 === true).length,
      asiaMean15: r3(mean(ge15Days.map((d) => d.asiaRangeAdr))),
      asiaMeanOther: r3(mean(otherDays.map((d) => d.asiaRangeAdr))),
      asiaMedian15: r3(median(ge15Days.map((d) => d.asiaRangeAdr))),
      asiaMedianOther: r3(median(otherDays.map((d) => d.asiaRangeAdr))),
    };
    symStats[sym] = summary;
    console.log(
      `${sym.padEnd(7)} evalDays=${summary.evalDays} ADR=${summary.adrMedianPips} 3x=${summary.touch3Up}/${summary.touch3Down} peaks=${summary.peaks} L3=${summary.cyclesL3} rev=${summary.cyclesL3Reversed} 1.5xDays=${summary.touch15Days} L3+1.5x=${summary.touch15Levels3AtFirst}`
    );
  }

  // ---------- pooled tables ----------
  const yearly = SYMBOLS.map((s) => SYMBOLS.indexOf(s));
  const rowsSym = SYMBOLS.map((s) => {
    const x = symStats[s];
    return [s, x.evalDays, x.adrMedianPips, x.touches.m1, x.touches.m2, x.touches.m3, x.peaks, x.cyclesL1, x.cyclesL2, x.cyclesL3, x.cyclesL3Reversed, x.medianDaysPeakToL3, x.touch15Days, x.touch15Levels3AtFirst];
  });
  const total = (fn) => SYMBOLS.reduce((a, s) => a + fn(symStats[s]), 0);
  rowsSym.push(["**All**", total((x) => x.evalDays), "", total((x) => x.touches.m1), total((x) => x.touches.m2), total((x) => x.touches.m3), total((x) => x.peaks), total((x) => x.cyclesL1), total((x) => x.cyclesL2), total((x) => x.cyclesL3), total((x) => x.cyclesL3Reversed), "", total((x) => x.touch15Days), total((x) => x.touch15Levels3AtFirst)]);

  // Cycle stats by label.
  const cycleList = [];
  for (const sym of SYMBOLS) {
    // rebuild cycles from events for this symbol the same way
    const evs = allEvents.filter((e) => e.sym === sym);
    const peaks = evs.filter((e) => e.type === "new_peak");
    const levels = evs.filter((e) => e.type === "cycle_level");
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const next = peaks[i + 1] || null;
      const my = levels.filter((l) => l.ts >= p.ts && (!next || l.ts < next.ts));
      const l3 = my.find((l) => l.level === 3);
      cycleList.push({
        sym, label: p.peakLabel, dir: p.cycleDir, ts: p.ts, peakTs: p.peakTs,
        l1: !!my.find((l) => l.level === 1), l2: !!my.find((l) => l.level === 2), l3: !!l3,
        l3Ts: l3 ? l3.ts : null,
        daysPeakTo3: l3 ? (l3.ts - p.peakTs) / DAY : null,
        daysL3ToNext: l3 && next ? (next.ts - l3.ts) / DAY : null,
        daysToNext: next ? (next.ts - p.ts) / DAY : null,
        nextLabel: next ? next.peakLabel : null,
        month: monthOf(p.ts), weekday: weekdayOf(p.ts), hour: new Date(p.ts * 1000).getUTCHours(), session: sessionOf(p.ts),
      });
    }
  }
  function cycleGroup(label) {
    const list = cycleList.filter((c) => c.label === label);
    const l3 = list.filter((c) => c.l3);
    return [label, list.length, list.filter((c) => c.l1).length, list.filter((c) => c.l2).length, l3.length, pct(l3.length, list.length), r2(median(l3.map((c) => c.daysPeakTo3))), r2(median(l3.filter((c) => c.daysL3ToNext != null).map((c) => c.daysL3ToNext))), r2(median(list.filter((c) => c.daysToNext != null).map((c) => c.daysToNext)))];
  }
  const cycleByLabel = [cycleGroup("PFH"), cycleGroup("PFL")];

  // Months.
  const months = Array.from(new Set(allEvents.map((e) => monthOf(e.ts)))).sort();
  const monthRows = months.map((m) => {
    const evs = allEvents.filter((e) => monthOf(e.ts) === m);
    const peaks = evs.filter((e) => e.type === "new_peak");
    const days = allDays.filter((d) => d.date.slice(0, 7) === m);
    const d15 = days.filter((d) => d.touched15);
    return [m, peaks.filter((p) => p.peakLabel === "PFH").length, peaks.filter((p) => p.peakLabel === "PFL").length, evs.filter((e) => e.type === "cycle_level" && e.level === 3).length, days.length, d15.length, pct(d15.length, days.length), days.filter((d) => d.touched3x).length, d15.filter((d) => d.first15Levels3).length];
  });

  // Confluence at first >=1.5x touch: phase distribution.
  const ge15Days = allDays.filter((d) => d.touched15);
  const phaseKeys = ["none", "PEAK", "LEVEL_1", "LEVEL_2", "LEVEL_3"];
  function phaseKey(d) { return d.first15CyclePhase || "none"; }
  const phaseRows = phaseKeys.map((p) => {
    const xs = ge15Days.filter((d) => phaseKey(d) === p);
    return [p, xs.length, pct(xs.length, ge15Days.length), xs.filter((d) => d.first15Aligned).length, xs.filter((d) => d.first15Side === "UP").length, xs.filter((d) => d.first15Side === "DOWN").length];
  });
  // By band touched (>=1.5x days classified by max band touched? use first5m touch counts by band).
  const bandTouches = TRACKER_MULTS.slice().reverse().map((m) => {
    const ts = touchesAll.filter((t) => t.mult === m);
    return [m + "x", ts.length, ts.filter((t) => t.side === "UP").length, ts.filter((t) => t.side === "DOWN").length, ts.filter((t) => t.levels3).length, pct(ts.filter((t) => t.levels3).length, ts.length), ts.filter((t) => t.aligned).length, pct(ts.filter((t) => t.aligned).length, ts.length)];
  });
  // Confluence days by first 1.5x side.
  const confDays = ge15Days.filter((d) => d.first15Levels3);
  const confAligned = confDays.filter((d) => d.first15Aligned);
  // Cross-check 3x vs ladder study exact counts.
  const threeXEvents = touchesAll.filter((t) => t.mult === 3);

  // Weekday / session / hour for >=1.5x touches and cycle confirmations.
  const wdRows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => {
    const ts = touchesAll.filter((t) => t.mult >= 1.5 && t.weekday === w);
    const peaks = allEvents.filter((e) => e.type === "new_peak" && e.weekday === w);
    return [w, ts.length, ts.filter((t) => t.levels3).length, peaks.length];
  });
  const sessRows = ["Asia/Other", "London", "New York"].map((s) => {
    const ts = touchesAll.filter((t) => t.mult >= 1.5 && t.session === s);
    const peaks = allEvents.filter((e) => e.type === "new_peak" && e.session === s);
    return [s, ts.length, ts.filter((t) => t.levels3).length, peaks.length];
  });
  const hourRows = [];
  for (let h = 0; h < 24; h++) {
    const ts = touchesAll.filter((t) => t.mult >= 1.5 && t.hour === h);
    const peaks = allEvents.filter((e) => e.type === "new_peak" && e.hour === h);
    if (ts.length || peaks.length) hourRows.push([String(h).padStart(2, "0") + ":00", ts.length, ts.filter((t) => t.levels3).length, ts.filter((t) => t.mult === 3).length, peaks.length]);
  }
  // Asia range quartile split.
  const withAsia = allDays.filter((d) => d.asiaRangeAdr != null).slice().sort((a, b) => a.asiaRangeAdr - b.asiaRangeAdr);
  const q = Math.floor(withAsia.length / 4);
  const quartiles = [
    ["Q1 low Asia", withAsia.slice(0, q)],
    ["Q2", withAsia.slice(q, 2 * q)],
    ["Q3", withAsia.slice(2 * q, 3 * q)],
    ["Q4 high Asia", withAsia.slice(3 * q)],
  ].map(([name, xs]) => {
    const d15 = xs.filter((d) => d.touched15);
    const d3 = xs.filter((d) => d.touched3x);
    const conf = d15.filter((d) => d.first15Levels3);
    return [name, xs.length, r3(median(xs.map((d) => d.asiaRangeAdr))), d15.length, pct(d15.length, xs.length), d3.length, conf.length, pct(conf.length, d15.length || 0)];
  });

  // ---------- markdown ----------
  const totalEval = total((x) => x.evalDays);
  const totalGe15 = total((x) => x.touch15Days);
  const totalConf = total((x) => x.touch15Levels3AtFirst);
  const totalAligned = total((x) => x.touch15Levels3AndAligned);
  const total3 = total((x) => x.touches.m3);
  const total3Conf = total((x) => x.touch3Levels3AtFirst);
  const md = [];
  md.push("# ADR ladder + Peak Formation study (6-month E8 5m data)");
  md.push("");
  md.push(`Generated ${generatedAt}. Data: E8 5m candles, 6 months, 9 symbols. Read-only study. No orders, no costs, no stops. Runs the same causal rules as the live tracker (\`alerts/adr_tracker.mjs\`).`);
  md.push("");
  md.push("## Rules used");
  md.push("- Day = UTC day rolled up from 15m bars (built from 5m). Only complete days count: first bar 00:00 UTC, bar count >= 60% of the median, day ended. Last complete day in the sample: **" + dateOf(symStats[SYMBOLS[0]].lastEvalDay ? Date.parse(symStats[SYMBOLS[0]].lastEvalDay + "T00:00:00Z") / 1000 : 0) + "**.");
  md.push("- ADR(14) = mean (high - low) of the previous 14 complete UTC days. Bands = day open +/- 0.5, 1, 1.5, 2, 2.5, 3 x ADR(14). First touch = first 5m bar at the band (high >= upper, low <= lower).");
  md.push("- **PFH:** price made a 5-day (5 UTC day) high within the last 2 days, then a closed 15m candle closes at least 0.35 x ADR below that high AND below EMA50(15m). **PFL** is the mirror (fresh 5-day low, close 0.35 x ADR above and above EMA50).");
  md.push("- **3-day cycle levels:** after a confirmed peak, Level I / II / III = price travels 0.5 / 1.0 / 1.5 x ADR from the peak in the cycle direction. **An opposite peak can confirm only after Level III is reached** (per the PDF: PFL is defined after Level III). A new 5-day extreme in the cycle direction replaces the current peak and resets its levels.");
  md.push("- **Level III + ADR:** the first 1.5x ADR band touch of the day happens while the cycle state (last closed 15m bar before the touch's 15m bucket) already has Level III reached. This is a causal check, no hindsight.");
  md.push("- **Aligned:** the 1.5x touch is on the cycle side (UP cycle + UP band, or DOWN cycle + DOWN band).");
  md.push("");
  md.push("**Important:** this is our coding of Gemini's draft rule set, not Steve Mauro's exact subjective chart rules. M/W, H&S, TDI and sweep count stay for human review. The PDF's \"about 75 pips\" per level is replaced here by ADR-scaled levels so the rule works across FX, indices and crypto.");
  md.push("");
  md.push("## 0. Cross-check: 3x ADR touches vs the 5m ladder study");
  md.push(`- Evaluated symbol-days: **${totalEval}**. 3x ADR first touches: **${total3}** (UP ${threeXEvents.filter((t) => t.side === "UP").length} / DOWN ${threeXEvents.filter((t) => t.side === "DOWN").length}). The earlier ladder study (same 5m data, 5m-rolled days) had 1,341 symbol-days and 13 3x touches (2 UP / 11 DOWN). Small differences can come from the 15m-based daily bar count (>= 60% of median) and evaluated days; the 15m high/low still keeps the same day range.`);
  md.push("");
  md.push(mdTable(["Pair", "Eval days", "ADR(14) median pips", "1x touches", "2x touches", "3x touches", "Peaks (PFH+PFL)", "Cycles L1", "Cycles L2", "Cycles L3", "L3 reversed", "Median days peak->L3", "Days touched >=1.5x", ">=1.5x days with L3 at first touch"], rowsSym));
  md.push("");
  md.push("## 1. 3-day cycle / Peak Formation");
  md.push(mdTable(["Peak", "Peaks", "L1 reached", "L2 reached", "L3 reached", "L3 % of peaks", "Median days peak->L3", "Median days L3->opposite peak", "Median cycle length days"], cycleByLabel));
  md.push("");
  md.push("- Because an opposite peak needs Level III first, L3->opposite peak is the remaining time in the cycle. The last cycle of each symbol has no next peak and is left out of the L3->next and cycle-length medians.");
  md.push("- Cycle length = days between consecutive confirmed peaks (PFH or PFL), all peaks in the sample.");
  md.push("");
  md.push("### By month");
  md.push(mdTable(["Month", "PFH", "PFL", "L3 events", "Symbol-days", "Days >=1.5x", "% days >=1.5x", "3x days", ">=1.5x days with L3 at first touch"], monthRows));
  md.push("");
  md.push("## 2. ADR ladder touches and Level III confluence");
  md.push("### First touches by band (5m, pooled)");
  md.push(mdTable(["Band", "Touches", "UP", "DOWN", "Touches with L3 reached", "% with L3", "Aligned with cycle", "% aligned"], bandTouches));
  md.push("");
  md.push("### Cycle phase at first >=1.5x ADR touch of the day");
  md.push(mdTable(["Cycle phase before touch", "Days", "% of >=1.5x days", "Aligned", "Touch UP", "Touch DOWN"], phaseRows));
  md.push("");
  md.push(`- Days with any >=1.5x ADR touch: **${totalGe15}** of ${totalEval} (${pct(totalGe15, totalEval)}%).`);
  md.push(`- Level III + ADR days (L3 reached before first >=1.5x touch): **${totalConf}** (${pct(totalConf, totalEval)}% of all days, ${pct(totalConf, totalGe15)}% of >=1.5x days). Aligned with cycle direction: **${totalAligned}**.`);
  md.push(`- 3x ADR touches with L3 at first touch: **${total3Conf}** of ${total3}.`);
  md.push("");
  md.push("### Time and day of >=1.5x touches");
  md.push(mdTable(["Session", ">=1.5x touches", "with L3 reached", "Peak confirmations"], sessRows));
  md.push("");
  md.push(mdTable(["Weekday", ">=1.5x touches", "with L3 reached", "Peak confirmations"], wdRows));
  md.push("");
  md.push(mdTable(["UTC hour", ">=1.5x touches", "with L3 reached", "3x touches", "Peak confirmations"], hourRows));
  md.push("");
  md.push("## 3. Asian range filter (00:00-07:00 UTC range / ADR)");
  md.push(`- Mean Asia range / ADR on days with >=1.5x touch: **${r3(mean(allDays.filter((d) => d.touched15).map((d) => d.asiaRangeAdr)))}** (median ${r3(median(allDays.filter((d) => d.touched15).map((d) => d.asiaRangeAdr)))}). On other days: **${r3(mean(allDays.filter((d) => !d.touched15).map((d) => d.asiaRangeAdr)))}** (median ${r3(median(allDays.filter((d) => !d.touched15).map((d) => d.asiaRangeAdr)))}).`);
  md.push("- Days split by Asia range / ADR quartile:");
  md.push(mdTable(["Quartile", "Days", "Median Asia/ADR", "Days >=1.5x", "% >=1.5x", "3x days", ">=1.5x days with L3", "% of >=1.5x with L3"], quartiles));
  md.push("");
  md.push("## 4. Caveats");
  md.push("- Sample: 6 months, 9 symbols, one market regime. 3x ADR is about 1% of symbol-days (13 touches in the 5m study). Small samples: do not claim an edge.");
  md.push("- The peak formation rule confirms a fresh (last 2 days) 5-day extreme only after a 0.35x ADR close beyond it and beyond EMA50(15m), and only flips the cycle after Level III. Without the freshness and Level III limits the same draft rule produced 8,594 peaks (about 6 per symbol-day, cycle length about 2 hours), so those two limits are required to make a cycle last days, not minutes. Different thresholds would change cycle counts; no threshold search was done.");
  md.push("- Cycle state at a touch uses the last CLOSED 15m bar before the touch's 15m bucket. A touch and a peak confirmation inside the same 15m bucket are treated as not yet confirmed for that touch.");
  md.push("- The 15m cycle replay uses 5m-rolled days; touches are scanned on 5m bars. No costs, stops or PnL. Not financial advice.");
  md.push("");
  md.push("## Files");
  md.push("- `out/adr_peak_study.json`: full numbers, including cycle-by-cycle rows and per-symbol stats.");
  md.push("- `out/adr_peak_events.csv`: all PFH/PFL confirmation and cycle-level events.");
  md.push("- `out/adr_peak_days.csv`: one row per evaluated symbol-day (bands touched, cycle phase at first 1.5x touch, Asia range).");

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "adr_peak_study.md"), md.join("\n") + "\n");
  fs.writeFileSync(path.join(OUT, "adr_peak_study.json"), JSON.stringify({ meta, symStats, cycles: cycleList, months: monthRows, confluence: { phaseRows, bandTouches, confDays: confDays.length, confAligned: confAligned.length, totalEval, totalGe15, total3, total3Conf }, asia: quartiles, total: { evalDays: totalEval, touch15Days: totalGe15, touch15Levels3: totalConf, touch15Levels3Aligned: totalAligned, touches3x: total3, touches3xLevels3: total3Conf } }, null, 1));

  // CSV events.
  const evCols = ["sym", "type", "level", "peakLabel", "cycleDir", "peakPrice", "peakTs", "date", "time", "weekday", "session", "hour", "price", "dir", "adrPips"];
  const evCsv = [evCols.join(",")];
  for (const e of allEvents.slice().sort((a, b) => a.ts - b.ts)) {
    evCsv.push([e.sym, e.type, e.level == null ? "" : e.level, e.peakLabel || "", e.cycleDir || "", e.peakPrice == null ? "" : e.peakPrice, e.peakTs == null ? "" : e.peakTs, dateOf(e.ts), hhmmOf(e.ts), weekdayOf(e.ts), sessionOf(e.ts), new Date(e.ts * 1000).getUTCHours(), e.price == null ? "" : e.price, e.dir, r2(e.adrPips)].join(","));
  }
  fs.writeFileSync(path.join(OUT, "adr_peak_events.csv"), evCsv.join("\n") + "\n");
  // CSV days.
  const dayCols = ["sym", "date", "adrPips", "dayOpen", "dayHigh", "dayLow", "dayClose", "dayRangeAdr", "upMultMax", "dnMultMax", "upTouchMax", "dnTouchMax", "touched15", "touched3x", "asiaRangeAdr", "first15Time", "first15Side", "first15CycleDir", "first15CyclePhase", "first15Levels3", "first15Aligned"];
  const dayCsv = [dayCols.join(",")];
  for (const d of allDays) dayCsv.push(dayCols.map((k) => (d[k] == null ? "" : d[k])).join(","));
  fs.writeFileSync(path.join(OUT, "adr_peak_days.csv"), dayCsv.join("\n") + "\n");
  console.log("\nwrote out/adr_peak_study.md, .json, adr_peak_events.csv, adr_peak_days.csv");
  console.log("TOTAL", JSON.stringify({ evalDays: totalEval, touches3x: total3, peaks: total((x) => x.peaks), L3: total((x) => x.cyclesL3), L3rev: total((x) => x.cyclesL3Reversed), ge15Days: totalGe15, confDays: totalConf, confAligned: totalAligned, threeXConf: total3Conf }));
}
main();
