// ADR ladder + Peak Formation tracker (research logger, no orders).
//
// Pure logic used by the alert Worker (worker.mjs) and by local tests/research
// scripts. All rules are causal: they use only candles that have closed.
//
// Definitions
// - Day = UTC calendar day. Daily candles are rolled up from E8 15-minute
//   candles. A complete day has first bar at 00:00 UTC, a bar count of at least
//   60% of the median, and has ended.
// - ADR(14) = mean (high - low) of the previous 14 complete UTC days.
// - ADR ladder = day open +/- 0.5, 1.0, 1.5, 2.0, 2.5, 3.0 x ADR(14).
//   First touch = first 1-minute bar that trades at the band (high >= upper
//   band, low <= lower band). The touch price is the close of that 1m bar.
// - 3-day cycle (on closed 15m candles):
//   PFH: a 5-day high made within the last 2 days, then a closed 15m candle
//        closes at least 0.35 x ADR below that high AND below EMA50(15m).
//        PFL is the mirror (fresh 5-day low, close 0.35 x ADR above and above
//        EMA50). An opposite peak can confirm only after Level III is reached.
//   Levels I / II / III: price travels 0.5 / 1.0 / 1.5 x ADR from the
//        confirmed peak in the cycle direction. M/W and H&S shapes stay for
//        human review; the tracker only flags a chop candidate near Level III.
// - Level III + ADR event: 3-day cycle has reached Level III AND the day has
//   touched a 1.5x ADR band (either side).
// - Outcomes are paper only: MFE/MAE in ADR units after the event entry, in
//   the fade/cycle direction. No stops, no costs, no orders.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";

export const TRACKER_VERSION = 3;
export const TRACKER_MULTS = [0.5, 1, 1.5, 2, 2.5, 3];
export const TRACKER_ALERT_MULTS = [1, 2, 3];
export const TRACKER_HIST_DAYS = 40;
export const TRACKER_MAX_EVENTS = 250;
export const TRACKER_PEAK_DROP = 0.35;
export const TRACKER_PEAK_MIN_PIPS = 15;
export const TRACKER_PEAK_MAX_AGE_SEC = 2 * 86400; // 5-day extreme must be fresh (last 2 days)
export const TRACKER_LEVEL_STEP = 0.5; // x ADR from peak, per level
export const TRACKER_ENTRY_FRESH_SEC = 900;

const DAY = 86400;
const EMA_N = 50;

export function dayStartOf(ts) {
  return ts - (((ts % DAY) + DAY) % DAY);
}

export function dateOf(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

// Clock time "HH:MM" in Eastern Time (America/New_York): the time shown on the tracker, the widget and in alerts.
export function hhmmOf(ts) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ts * 1000));
}

export function isoOf(ts) {
  return new Date(ts * 1000).toISOString().replace(".000Z", "Z");
}

export function sessionOf(ts) {
  const h = new Date(ts * 1000).getUTCHours();
  if (h >= 7 && h < 13) return "London";
  if (h >= 13 && h < 21) return "New York";
  return "Asia/Other";
}

export function weekStartOf(ts) {
  const d = new Date(ts * 1000);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
  return midnight - d.getUTCDay() * DAY;
}

function weekdayOf(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" });
}

function r1(v) {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
}

function r2(v) {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;
}

function r3(v) {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000;
}

function mean(a) {
  const xs = a.filter((x) => x != null && Number.isFinite(x));
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
}

function median(a) {
  if (!a.length) return null;
  const b = a.slice().sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}

export function fmtPrice(v, prec) {
  return v == null || !Number.isFinite(v) ? "-" : Number(v).toFixed(prec == null ? 2 : prec);
}

// Normalise E8 candles {timestamp, open, high, low, close} (or internal
// {t,o,h,l,c}) to {t,o,h,l,c}.
export function normCandles(cs) {
  return (cs || [])
    .map((c) => {
      if (!c) return null;
      const t = typeof c.timestamp === "number" ? c.timestamp : typeof c.t === "number" ? c.t : null;
      const o = c.open !== undefined ? c.open : c.o;
      const h = c.high !== undefined ? c.high : c.h;
      const l = c.low !== undefined ? c.low : c.l;
      const cl = c.close !== undefined ? c.close : c.c;
      if (t === null || ![o, h, l, cl].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
      return { t, o, h, l, c: cl };
    })
    .filter(Boolean)
    .sort((a, b) => a.t - b.t);
}

export function emptyTracker() {
  return { v: TRACKER_VERSION, bootAt: 0, symbols: {}, events: [], errors: [] };
}

// ---------- daily roll-up and ADR(14) ----------

export function buildDailyContext(bars15, now) {
  const bars = bars15.slice().sort((a, b) => a.t - b.t);
  const todayStart = dayStartOf(now);
  const by = new Map();
  for (const b of bars) {
    const ds = dayStartOf(b.t);
    let d = by.get(ds);
    if (!d) {
      d = { ts: ds, o: b.o, h: b.h, l: b.l, c: b.c, n: 0, first: b.t - ds, last: b.t - ds, hTs: b.t, lTs: b.t };
      by.set(ds, d);
    }
    d.n++;
    if (b.h > d.h) { d.h = b.h; d.hTs = b.t; }
    if (b.l < d.l) { d.l = b.l; d.lTs = b.t; }
    d.c = b.c;
    d.last = b.t - ds;
  }
  const days = Array.from(by.values()).sort((a, b) => a.ts - b.ts);
  const priorCounts = days.filter((d) => d.ts < todayStart).map((d) => d.n);
  const medBars = priorCounts.length ? median(priorCounts) : median(days.map((d) => d.n));
  for (const d of days) {
    d.complete = d.ts < todayStart && d.n >= 0.6 * medBars && d.first === 0 && d.ts + DAY <= now;
  }
  const completeDays = days.filter((d) => d.complete);

  function adr14Before(ts) {
    const prev = completeDays.filter((d) => d.ts < ts).slice(-14);
    if (prev.length < 14) return null;
    return mean(prev.map((d) => d.h - d.l));
  }

  // ADR(14) for each day in the pull (used by the cycle replay), plus today.
  const adrByTs = {};
  for (const d of days) {
    const a = adr14Before(d.ts);
    if (a != null) adrByTs[d.ts] = a;
  }
  const adrToday = adr14Before(todayStart);
  if (adrToday != null) adrByTs[todayStart] = adrToday;
  const todayBars = days.find((d) => d.ts === todayStart) || null;
  const dayByTs = {};
  for (const d of days) dayByTs[d.ts] = d;
  return { bars, days, dayByTs, medBars, completeDays, adrByTs, adrToday, todayStart, todayBars };
}

function ema50Series(bars) {
  const out = new Array(bars.length).fill(null);
  let ema = null;
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    const c = bars[i].c;
    if (i < EMA_N - 1) {
      sum += c;
    } else if (i === EMA_N - 1) {
      sum += c;
      ema = sum / EMA_N;
      out[i] = ema;
    } else {
      ema = ema + (2 / (EMA_N + 1)) * (c - ema);
      out[i] = ema;
    }
  }
  return out;
}

// ---------- causal 3-day cycle replay on closed 15m bars ----------

export function replayCycle(closed15, ctx, sym, now, opts = {}) {
  const collect = !!opts.collectEvents;
  const collectTimeline = !!opts.collectTimeline;
  const pip = sym.pip;
  const bars = closed15;
  const emaArr = ema50Series(bars);
  const events = [];
  const timeline = collectTimeline ? [] : null;
  const dayClosed = new Map();
  for (const b of bars) {
    const ds = dayStartOf(b.t);
    let d = dayClosed.get(ds);
    if (!d) {
      d = { ts: ds, h: -Infinity, l: Infinity, hTs: b.t, lTs: b.t };
      dayClosed.set(ds, d);
    }
    if (b.h >= d.h) { d.h = b.h; d.hTs = b.t; }
    if (b.l <= d.l) { d.l = b.l; d.lTs = b.t; }
  }

  let cycle = null;
  let flips = 0;
  let curDs = null;
  let curH = -Infinity;
  let curL = Infinity;
  let curHTs = 0;
  let curLTs = 0;
  let peak5High = null;
  let peak5HighTs = 0;
  let peak5Low = null;
  let peak5LowTs = 0;

  function mkPeak(dir, bar, adr, peakPrice, peakTs) {
    flips++;
    cycle = {
      dir,
      peakLabel: dir === "DOWN" ? "PFH" : "PFL",
      peakPrice,
      peakTs,
      confirmedTs: bar.t,
      confirmClose: bar.c,
      adrAtPeak: adr,
      phase: "PEAK",
      levels: {},
      levelTs: {},
      levelPrices: {},
      flips,
      lastFlipTs: bar.t,
    };
    if (collect) {
      events.push({
        type: "new_peak",
        ts: bar.t,
        entryTs: bar.t + 900,
        price: bar.c,
        peakLabel: cycle.peakLabel,
        cycleDir: dir,
        peakPrice,
        peakTs,
        level: peakPrice,
        dir: dir === "DOWN" ? -1 : 1,
        adr,
        adrPips: adr / pip,
      });
    }
  }

  function checkLevels(bar, high, low, barSec, adr) {
    if (!cycle || !adr || !cycle.adrAtPeak) return;
    const dirSign = cycle.dir === "DOWN" ? -1 : 1;
    for (let k = 1; k <= 3; k++) {
      if (cycle.levels[k]) continue;
      const dist = cycle.dir === "DOWN" ? cycle.peakPrice - low : high - cycle.peakPrice;
      if (dist >= k * TRACKER_LEVEL_STEP * cycle.adrAtPeak) {
        cycle.levels[k] = true;
        cycle.phase = "LEVEL_" + k;
        cycle.levelTs[k] = bar.t;
        cycle.levelPrices[k] = cycle.dir === "DOWN" ? low : high;
        if (collect) {
          const paperDir = k === 3 ? -dirSign : dirSign;
          events.push({
            type: "cycle_level",
            level: k,
            ts: bar.t,
            entryTs: bar.t + barSec,
            price: bar.c,
            levelPrice: cycle.dir === "DOWN" ? low : high,
            cycleDir: cycle.dir,
            peakLabel: cycle.peakLabel,
            peakPrice: cycle.peakPrice,
            peakTs: cycle.peakTs,
            dir: paperDir,
            adr,
            adrPips: adr / pip,
          });
        }
      }
    }
  }

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (collectTimeline) {
      timeline.push(cycle
        ? {
            dir: cycle.dir, peakLabel: cycle.peakLabel, phase: cycle.phase,
            peakPrice: cycle.peakPrice, peakTs: cycle.peakTs, adrAtPeak: cycle.adrAtPeak,
            levels: { 1: !!cycle.levels[1], 2: !!cycle.levels[2], 3: !!cycle.levels[3] },
          }
        : null);
    }
    const ds = dayStartOf(b.t);
    if (ds !== curDs) {
      curDs = ds;
      curH = -Infinity;
      curL = Infinity;
      curHTs = b.t;
      curLTs = b.t;
    }
    if (b.h > curH) { curH = b.h; curHTs = b.t; }
    if (b.l < curL) { curL = b.l; curLTs = b.t; }

    // 5 UTC day window [ds-4d .. ds], current day running + prior closed days.
    let hi = -Infinity, hiTs = 0, lo = Infinity, loTs = 0;
    for (const [kds, d] of dayClosed) {
      if (kds < ds - 4 * DAY || kds > ds) continue;
      let h = d.h, l = d.l, hts = d.hTs, lts = d.lTs;
      if (kds === ds) { h = curH; l = curL; hts = curHTs; lts = curLTs; }
      if (h >= hi) { hi = h; hiTs = hts; }
      if (l <= lo) { lo = l; loTs = lts; }
    }
    peak5High = hi;
    peak5HighTs = hiTs;
    peak5Low = lo;
    peak5LowTs = loTs;

    const adr = ctx.adrByTs[ds] || null;
    const ema = emaArr[i];
    if (!adr || ema == null) continue;
    const thr = Math.max(TRACKER_PEAK_DROP * adr, TRACKER_PEAK_MIN_PIPS * pip);

    // A new 5-day extreme replaces the peak of the current cycle.
    if (cycle) {
      if (cycle.dir === "DOWN" && peak5High > cycle.peakPrice) {
        cycle.peakPrice = peak5High;
        cycle.peakTs = peak5HighTs;
        cycle.adrAtPeak = adr;
        cycle.levels = {};
        cycle.levelTs = {};
        cycle.levelPrices = {};
        cycle.phase = "PEAK";
      } else if (cycle.dir === "UP" && peak5Low < cycle.peakPrice) {
        cycle.peakPrice = peak5Low;
        cycle.peakTs = peak5LowTs;
        cycle.adrAtPeak = adr;
        cycle.levels = {};
        cycle.levelTs = {};
        cycle.levelPrices = {};
        cycle.phase = "PEAK";
      }
    }

    const freshHigh = peak5HighTs >= b.t - TRACKER_PEAK_MAX_AGE_SEC;
    const freshLow = peak5LowTs >= b.t - TRACKER_PEAK_MAX_AGE_SEC;
    if (!cycle) {
      if (freshHigh && b.c < ema && b.c <= peak5High - thr) {
        mkPeak("DOWN", b, adr, peak5High, peak5HighTs);
      } else if (freshLow && b.c > ema && b.c >= peak5Low + thr) {
        mkPeak("UP", b, adr, peak5Low, peak5LowTs);
      }
    } else if (cycle.dir === "DOWN") {
      if (cycle.levels[3] && freshLow && b.c > ema && b.c >= peak5Low + thr) {
        mkPeak("UP", b, adr, peak5Low, peak5LowTs);
      }
    } else if (cycle.dir === "UP") {
      if (cycle.levels[3] && freshHigh && b.c < ema && b.c <= peak5High - thr) {
        mkPeak("DOWN", b, adr, peak5High, peak5HighTs);
      }
    }
    checkLevels(b, b.h, b.l, 900, adr);
  }

  return {
    cycle,
    events,
    timeline,
    ema50: bars.length ? emaArr[bars.length - 1] : null,
    peak5High: peak5High == null ? null : peak5High,
    peak5HighTs,
    peak5Low: peak5Low == null ? null : peak5Low,
    peak5LowTs,
    lastBars: bars.slice(-4),
  };
}

// ---------- event / alert helpers ----------

function eventId(ev) {
  const base = "trk-" + ev.sym + "-" + ev.date + "-" + ev.type;
  if (ev.type === "adr_touch") return base + "-" + ev.mult + "x-" + ev.side;
  if (ev.type === "cycle_level") return base + "-lvl" + ev.level + "-" + ev.cycleDir + "-" + ev.peakTs;
  if (ev.type === "new_peak") return base + "-" + ev.peakLabel + "-" + ev.peakTs;
  if (ev.type === "level3_confluence") return base + "-" + ev.cycleDir + "-" + ev.peakTs;
  return base + "-" + ev.ts;
}

const LEVEL_ROMAN = { 1: "I", 2: "II", 3: "III" };

export function makeTrackerAlert(ev, now) {
  const name = ev.name || ev.sym;
  const prec = ev.prec == null ? 2 : ev.prec;
  const side = ev.dir === -1 ? "HIGH" : "LOW";
  let title = "";
  let body = "";
  if (ev.type === "adr_touch") {
    const m = ev.mult;
    const dirWord = ev.side === "UP" ? "upper" : "lower";
    title = "BTMMHACK: " + name + " " + m + "x ADR " + ev.side + " hit";
    body =
      name + " (" + ev.sym + ") touched the " + m + "x ADR " + dirWord + " band " + fmtPrice(ev.band, prec) +
      " at " + hhmmOf(ev.ts) + " ET. Price " + fmtPrice(ev.price, prec) + ". ADR(14) " +
      (ev.adrPips == null ? "-" : Math.round(ev.adrPips)) + " pips. Paper only, no order.";
  } else if (ev.type === "new_peak") {
    const isHigh = ev.cycleDir === "DOWN";
    title = "BTMMHACK: " + name + " Peak Formation " + (isHigh ? "High" : "Low") + " confirmed";
    body =
      name + " (" + ev.sym + ") confirmed " + ev.peakLabel + " at " + fmtPrice(ev.peakPrice, prec) +
      " (15m close " + fmtPrice(ev.price, prec) + " beyond EMA50 by 0.35 ADR or more). New " +
      ev.cycleDir + " cycle. 3-day cycle levels follow. Paper only, no order.";
  } else if (ev.type === "cycle_level") {
    const roman = LEVEL_ROMAN[ev.level] || String(ev.level);
    title = "BTMMHACK: " + name + " Level " + roman + " reached";
    body =
      name + " (" + ev.sym + ") " + ev.cycleDir.toLowerCase() + " cycle reached Level " + roman +
      " at " + fmtPrice(ev.price, prec) + " (" + (ev.level * TRACKER_LEVEL_STEP) + "x ADR from " +
      ev.peakLabel + " " + fmtPrice(ev.peakPrice, prec) + "). Paper only, no order.";
  } else if (ev.type === "level3_confluence") {
    const dirWord = ev.side === "UP" ? "upper" : "lower";
    title = "BTMMHACK: " + name + " Level III + ADR hit";
    body =
      name + " (" + ev.sym + ") touched the 1.5x ADR " + dirWord + " band " + fmtPrice(ev.band, prec) +
      " while the 3-day cycle is at Level III (" + ev.cycleDir.toLowerCase() + ", " + ev.peakLabel + " " +
      fmtPrice(ev.peakPrice, prec) + "). Check for M/W or H&S reversal. Paper only, no order.";
  } else {
    return null;
  }
  const alertType = ev.type === "adr_touch" ? "adr_" + ev.mult + "x" : ev.type;
  return {
    id: "al-" + ev.id,
    type: "tracker",
    eventType: ev.type,
    alertType,
    t: now,
    candleTs: ev.ts,
    sym: ev.sym,
    name,
    prec,
    side,
    kind: ev.type,
    eventId: ev.id,
    title,
    body,
    level: ev.level != null ? ev.level : ev.band != null ? ev.band : ev.price,
    price: ev.price,
    dir: ev.dir,
    pushed: false,
  };
}

export function mergeTrackerEvents(trk, newEvents) {
  if (!trk.events) trk.events = [];
  if (!newEvents || !newEvents.length) return 0;
  const seen = new Set(trk.events.map((e) => e.id));
  let added = 0;
  for (const e of newEvents) {
    if (!e || !e.id || seen.has(e.id)) continue;
    seen.add(e.id);
    trk.events.push(e);
    added++;
  }
  if (added) trk.events.sort((a, b) => b.ts - a.ts || (b.entryTs || 0) - (a.entryTs || 0));
  if (trk.events.length > TRACKER_MAX_EVENTS) trk.events.length = TRACKER_MAX_EVENTS;
  return added;
}

// ---------- ladder mechanics on 1m candles ----------

function mkAdrEvent(tsym, m, side, c, band, now, opts) {
  const adr = tsym.ladder.adr;
  const fresh = now - c.t <= TRACKER_ENTRY_FRESH_SEC;
  const ev = {
    id: "",
    sym: tsym.e8,
    name: tsym.name,
    prec: tsym.prec,
    pip: tsym.pip,
    type: "adr_touch",
    ts: c.t,
    entryTs: c.t + 60,
    date: dateOf(c.t),
    time: hhmmOf(c.t),
    weekday: weekdayOf(c.t),
    session: sessionOf(c.t),
    hour: new Date(c.t * 1000).getUTCHours(),
    mult: m,
    side,
    band,
    extreme: side === "UP" ? c.h : c.l,
    level: band,
    price: c.c,
    dir: side === "UP" ? -1 : 1,
    adr,
    adrPips: r1(adr / tsym.pip),
    dayOpen: tsym.ladder.dayOpen,
    boot: !!opts.boot,
    backfill: !!opts.boot || !fresh,
    nextLevelMult: null,
    nextLevelTs: null,
    mfe1hR: null, mae1hR: null, mfe2hR: null, mae2hR: null,
    mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null,
    eodCloseR: null, backToOpen: null, eodCloseInside: null,
    done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false,
  };
  ev.id = eventId(ev);
  return ev;
}

function checkConfluence(tsym, ts, price, now, alerts, newEvents, opts, barSec) {
  const lad = tsym.ladder;
  const cyc = tsym.cycle;
  if (!lad || !cyc || !lad.adr || lad.confluenceAlerted) return;
  if (!cyc.levels || !cyc.levels[3]) return;
  const touches = lad.touches || {};
  if (!touches["1.5_UP"] && !touches["1.5_DOWN"]) return;
  const key = touches["1.5_UP"] && touches["1.5_DOWN"]
    ? (touches["1.5_UP"].ts <= touches["1.5_DOWN"].ts ? "1.5_UP" : "1.5_DOWN")
    : touches["1.5_UP"] ? "1.5_UP" : "1.5_DOWN";
  const side = key.endsWith("_UP") ? "UP" : "DOWN";
  const touch = touches[key];
  const stepSec = barSec || 60;
  const entryTs = ts + stepSec;
  const fresh = now - entryTs <= TRACKER_ENTRY_FRESH_SEC;
  lad.confluenceAlerted = true;
  const ev = {
    id: "",
    sym: tsym.e8,
    name: tsym.name,
    prec: tsym.prec,
    pip: tsym.pip,
    type: "level3_confluence",
    ts,
    entryTs,
    date: dateOf(ts),
    time: hhmmOf(ts),
    weekday: weekdayOf(ts),
    session: sessionOf(ts),
    hour: new Date(ts * 1000).getUTCHours(),
    mult: 1.5,
    side,
    band: touch.band,
    touchTs: touch.ts,
    touchTime: hhmmOf(touch.ts),
    touchPrice: touch.price,
    level: touch.band,
    price,
    dir: side === "UP" ? -1 : 1,
    adr: lad.adr,
    adrPips: r1(lad.adr / tsym.pip),
    cycleDir: cyc.dir,
    peakLabel: cyc.peakLabel,
    peakPrice: cyc.peakPrice,
    peakTs: cyc.peakTs,
    boot: !!opts.boot,
    backfill: !!opts.boot || !fresh,
    nextLevelMult: null,
    nextLevelTs: null,
    mfe1hR: null, mae1hR: null, mfe2hR: null, mae2hR: null,
    mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null,
    eodCloseR: null, backToOpen: null, eodCloseInside: null,
    done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false,
  };
  ev.id = eventId(ev);
  newEvents.push(ev);
  if (opts.alerts && !ev.backfill) {
    const a = makeTrackerAlert(ev, now);
    if (a) alerts.push(a);
  }
}

function checkCycleLevels(tsym, high, low, close, ts, barSec, now, alerts, newEvents, opts) {
  const cyc = tsym.cycle;
  if (!cyc || !cyc.adrAtPeak) return;
  const dirSign = cyc.dir === "DOWN" ? -1 : 1;
  for (let k = 1; k <= 3; k++) {
    if (cyc.levels[k]) continue;
    const dist = cyc.dir === "DOWN" ? cyc.peakPrice - low : high - cyc.peakPrice;
    if (dist >= k * TRACKER_LEVEL_STEP * cyc.adrAtPeak) {
      cyc.levels[k] = true;
      cyc.phase = "LEVEL_" + k;
      cyc.levelTs[k] = ts;
      cyc.levelPrices[k] = cyc.dir === "DOWN" ? low : high;
      const fresh = now - (ts + barSec) <= TRACKER_ENTRY_FRESH_SEC;
      const ev = {
        id: "",
        sym: tsym.e8,
        name: tsym.name,
        prec: tsym.prec,
        pip: tsym.pip,
        type: "cycle_level",
        level: k,
        ts,
        entryTs: ts + barSec,
        date: dateOf(ts),
        time: hhmmOf(ts),
        weekday: weekdayOf(ts),
        session: sessionOf(ts),
        hour: new Date(ts * 1000).getUTCHours(),
        price: close,
        levelPrice: cyc.dir === "DOWN" ? low : high,
        cycleDir: cyc.dir,
        peakLabel: cyc.peakLabel,
        peakPrice: cyc.peakPrice,
        peakTs: cyc.peakTs,
        dir: k === 3 ? -dirSign : dirSign,
        adr: cyc.adrAtPeak,
        adrPips: r1(cyc.adrAtPeak / tsym.pip),
        boot: !!opts.boot,
        backfill: !!opts.boot || !fresh,
        nextLevelMult: null,
        nextLevelTs: null,
        mfe1hR: null, mae1hR: null, mfe2hR: null, mae2hR: null,
        mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null,
        eodCloseR: null, backToOpen: null, eodCloseInside: null,
        done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false,
      };
      ev.id = eventId(ev);
      newEvents.push(ev);
      if (opts.alerts && !ev.backfill) {
        const a = makeTrackerAlert(ev, now);
        if (a) alerts.push(a);
      }
    }
  }
  checkConfluence(tsym, ts, close, now, alerts, newEvents, opts, barSec);
}

function processLadderCandle(tsym, c, now, alerts, newEvents, opts) {
  const lad = tsym.ladder;
  if (!lad) return;
  tsym.price = c.c;
  tsym.priceTs = c.t;
  if (lad.high == null || c.h > lad.high) { lad.high = c.h; lad.highTs = c.t; }
  if (lad.low == null || c.l < lad.low) { lad.low = c.l; lad.lowTs = c.t; }
  if (!lad.bands || !lad.bands.length) return;
  for (const b of lad.bands) {
    for (const side of ["UP", "DOWN"]) {
      const key = b.m + "_" + side;
      if (lad.touches[key]) continue;
      const hit = side === "UP" ? c.h >= b.up : c.l <= b.dn;
      if (!hit) continue;
      const band = side === "UP" ? b.up : b.dn;
      lad.touches[key] = { ts: c.t, price: c.c, band, extreme: side === "UP" ? c.h : c.l };
      const ev = mkAdrEvent(tsym, b.m, side, c, band, now, opts);
      newEvents.push(ev);
      if (opts.alerts && !ev.backfill && TRACKER_ALERT_MULTS.indexOf(b.m) >= 0) {
        const a = makeTrackerAlert(ev, now);
        if (a) alerts.push(a);
      }
    }
  }
  if (opts.cycleLive) {
    checkCycleLevels(tsym, c.h, c.l, c.c, c.t, 60, now, alerts, newEvents, opts);
  } else {
    checkConfluence(tsym, c.t, c.c, now, alerts, newEvents, opts, 60);
  }
}

// ---------- single closed 15m bar while live ----------

function onClosed15m(tsym, bar, now, alerts, newEvents, opts) {
  const pip = tsym.pip;
  if (tsym.ema50 == null) {
    // EMA50 is seeded by the daily 15m history. Without it, keep the bar list
    // warm; the next daily rebuild will seed the EMA.
  } else {
    tsym.ema50 = tsym.ema50 + (2 / (EMA_N + 1)) * (bar.c - tsym.ema50);
  }
  tsym.lastBars15 = (tsym.lastBars15 || []).concat([{ t: bar.t, o: bar.o, h: bar.h, l: bar.l, c: bar.c }]).slice(-4);

  if (tsym.peak5High == null || bar.h > tsym.peak5High) { tsym.peak5High = bar.h; tsym.peak5HighTs = bar.t; }
  if (tsym.peak5Low == null || bar.l < tsym.peak5Low) { tsym.peak5Low = bar.l; tsym.peak5LowTs = bar.t; }

  const adr = tsym.ladder && tsym.ladder.adr;
  const ema = tsym.ema50;
  if (!adr || ema == null) return;
  const thr = Math.max(TRACKER_PEAK_DROP * adr, TRACKER_PEAK_MIN_PIPS * pip);
  let cyc = tsym.cycle;

  if (cyc) {
    if (cyc.dir === "DOWN" && tsym.peak5High > cyc.peakPrice) {
      cyc.peakPrice = tsym.peak5High;
      cyc.peakTs = tsym.peak5HighTs;
      cyc.adrAtPeak = adr;
      cyc.levels = {};
      cyc.levelTs = {};
      cyc.levelPrices = {};
      cyc.phase = "PEAK";
    } else if (cyc.dir === "UP" && tsym.peak5Low < cyc.peakPrice) {
      cyc.peakPrice = tsym.peak5Low;
      cyc.peakTs = tsym.peak5LowTs;
      cyc.adrAtPeak = adr;
      cyc.levels = {};
      cyc.levelTs = {};
      cyc.levelPrices = {};
      cyc.phase = "PEAK";
    }
  }

  function openPeak(dir, peakPrice, peakTs) {
    const flips = (cyc && cyc.flips ? cyc.flips : 0) + 1;
    cyc = {
      dir,
      peakLabel: dir === "DOWN" ? "PFH" : "PFL",
      peakPrice,
      peakTs,
      confirmedTs: bar.t,
      confirmClose: bar.c,
      adrAtPeak: adr,
      phase: "PEAK",
      levels: {},
      levelTs: {},
      levelPrices: {},
      flips,
      lastFlipTs: bar.t,
    };
    tsym.cycle = cyc;
    const fresh = now - (bar.t + 900) <= TRACKER_ENTRY_FRESH_SEC;
    const ev = {
      id: "",
      sym: tsym.e8,
      name: tsym.name,
      prec: tsym.prec,
      pip,
      type: "new_peak",
      ts: bar.t,
      entryTs: bar.t + 900,
      date: dateOf(bar.t),
      time: hhmmOf(bar.t),
      weekday: weekdayOf(bar.t),
      session: sessionOf(bar.t),
      hour: new Date(bar.t * 1000).getUTCHours(),
      price: bar.c,
      peakLabel: cyc.peakLabel,
      cycleDir: dir,
      peakPrice,
      peakTs,
      level: peakPrice,
      dir: dir === "DOWN" ? -1 : 1,
      adr,
      adrPips: r1(adr / pip),
      boot: !!opts.boot,
      backfill: !!opts.boot || !fresh,
      nextLevelMult: null,
      nextLevelTs: null,
      mfe1hR: null, mae1hR: null, mfe2hR: null, mae2hR: null,
      mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null,
      eodCloseR: null, backToOpen: null, eodCloseInside: null,
      done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false,
    };
    ev.id = eventId(ev);
    newEvents.push(ev);
    if (opts.alerts && !ev.backfill) {
      const a = makeTrackerAlert(ev, now);
      if (a) alerts.push(a);
    }
  }

  const freshHigh = tsym.peak5HighTs >= bar.t - TRACKER_PEAK_MAX_AGE_SEC;
  const freshLow = tsym.peak5LowTs >= bar.t - TRACKER_PEAK_MAX_AGE_SEC;
  if (!cyc) {
    if (freshHigh && bar.c < ema && bar.c <= tsym.peak5High - thr) openPeak("DOWN", tsym.peak5High, tsym.peak5HighTs);
    else if (freshLow && bar.c > ema && bar.c >= tsym.peak5Low + thr) openPeak("UP", tsym.peak5Low, tsym.peak5LowTs);
  } else if (cyc.dir === "DOWN") {
    if (cyc.levels[3] && freshLow && bar.c > ema && bar.c >= tsym.peak5Low + thr) openPeak("UP", tsym.peak5Low, tsym.peak5LowTs);
  } else if (cyc.dir === "UP") {
    if (cyc.levels[3] && freshHigh && bar.c < ema && bar.c <= tsym.peak5High - thr) openPeak("DOWN", tsym.peak5High, tsym.peak5HighTs);
  }
  checkCycleLevels(tsym, bar.h, bar.l, bar.c, bar.t, 900, now, alerts, newEvents, opts);
}

// ---------- daily build and live step ----------

export function buildTrackerSymbol({ sym, hist15, day1m, now, existing, boot }) {
  const barsAll = normCandles(hist15);
  const closed15 = barsAll.filter((b) => b.t + 900 <= now);
  const raw1m = normCandles(day1m);
  const ctx = buildDailyContext(barsAll, now);
  const dayStart = dayStartOf(now);
  const date = dateOf(now);
  const c1 = raw1m.filter((c) => c.t >= dayStart && c.t <= now);
  const dayOpen = ctx.todayBars ? ctx.todayBars.o : c1.length ? c1[0].o : null;
  const adr = ctx.adrToday;
  const adrPips = adr == null ? null : adr / sym.pip;
  const bands = adr != null && dayOpen != null
    ? TRACKER_MULTS.map((m) => ({ m, up: dayOpen + m * adr, dn: dayOpen - m * adr }))
    : [];

  const rep = replayCycle(closed15, ctx, sym, now, { collectEvents: false });
  const state = {
    e8: sym.e8,
    name: sym.name,
    pip: sym.pip,
    prec: sym.prec,
    day: date,
    dayStart,
    histDay: date,
    builtAt: now,
    dayOpen,
    adr,
    adrPips: adrPips == null ? null : r1(adrPips),
    price: c1.length ? c1[c1.length - 1].c : null,
    priceTs: c1.length ? c1[c1.length - 1].t : 0,
    last1mTs: c1.length ? c1[c1.length - 1].t : 0,
    cur15: null,
    ema50: rep.ema50,
    peak5High: rep.peak5High,
    peak5HighTs: rep.peak5HighTs,
    peak5Low: rep.peak5Low,
    peak5LowTs: rep.peak5LowTs,
    lastBars15: rep.lastBars,
    cycle: rep.cycle,
    ladder: {
      day: date,
      dayStart,
      dayOpen,
      adr,
      adrPips: adrPips == null ? null : r1(adrPips),
      bands,
      high: null,
      low: null,
      highTs: 0,
      lowTs: 0,
      touches: {},
      confluenceAlerted: false,
      openTries: existing && existing.ladder && existing.ladder.openTries ? existing.ladder.openTries : 0,
    },
    error: null,
  };
  if (adr == null) state.error = "not enough 15m history for ADR(14) yet (need 14 complete days)";
  else if (dayOpen == null) state.error = "no 15m/1m candle for today yet";
  if (state.error && state.ladder.dayOpen == null) state.ladder.openTries = (state.ladder.openTries || 0) + 1;

  const alerts = [];
  const events = [];
  const opts = {
    boot: !!boot,
    alerts: !boot,
    freshFrom: now - TRACKER_ENTRY_FRESH_SEC,
    cycleLive: false,
    source: boot ? "boot" : "backfill",
  };
  // On a normal day rollover, day1m can contain fresh touches since midnight.
  for (const c of c1) {
    const o2 = Object.assign({}, opts);
    if (!boot && now - c.t > TRACKER_ENTRY_FRESH_SEC) o2.alerts = false;
    else if (!boot) o2.alerts = true;
    processLadderCandle(state, c, now, alerts, events, o2);
    state.last1mTs = Math.max(state.last1mTs, c.t);
  }

  // The last 15m bar of a UTC day closes just before the daily rebuild takes
  // over from the live 1m stream. If it confirmed a new peak, alert it here.
  if (!boot && state.cycle && state.cycle.confirmClose != null) {
    const oldCyc = existing && existing.cycle;
    const changed = !oldCyc || oldCyc.confirmedTs !== state.cycle.confirmedTs || oldCyc.peakLabel !== state.cycle.peakLabel || oldCyc.dir !== state.cycle.dir;
    if (changed && now - state.cycle.confirmedTs <= 1800) {
      const cyc = state.cycle;
      const ts = cyc.confirmedTs;
      const ev = {
        id: "",
        sym: state.e8,
        name: state.name,
        prec: state.prec,
        pip: state.pip,
        type: "new_peak",
        ts,
        entryTs: ts + 900,
        date: dateOf(ts),
        time: hhmmOf(ts),
        weekday: weekdayOf(ts),
        session: sessionOf(ts),
        hour: new Date(ts * 1000).getUTCHours(),
        price: cyc.confirmClose,
        peakLabel: cyc.peakLabel,
        cycleDir: cyc.dir,
        peakPrice: cyc.peakPrice,
        peakTs: cyc.peakTs,
        level: cyc.peakPrice,
        dir: cyc.dir === "DOWN" ? -1 : 1,
        adr: cyc.adrAtPeak,
        adrPips: r1(cyc.adrAtPeak / state.pip),
        boot: false,
        backfill: false,
        nextLevelMult: null,
        nextLevelTs: null,
        mfe1hR: null, mae1hR: null, mfe2hR: null, mae2hR: null,
        mfeEodR: null, maeEodR: null, mfe1dR: null, mae1dR: null, mfe3dR: null, mae3dR: null,
        eodCloseR: null, backToOpen: null, eodCloseInside: null,
        done1h: false, done2h: false, doneEod: false, doneD1: false, doneD3: false,
      };
      ev.id = eventId(ev);
      events.push(ev);
      const a = makeTrackerAlert(ev, now);
      if (a) alerts.push(a);
    }
  }
  return { state, events, alerts, closed15, c1, ctx };
}

export function stepTrackerSymbol(tsym, recent1m, now, sym, opts = {}) {
  const raw = normCandles(recent1m);
  const dayStart = tsym.dayStart;
  const cs = raw.filter((c) => c.t > tsym.last1mTs && c.t >= dayStart && c.t <= now);
  const alerts = [];
  const events = [];
  if (!cs.length) return { events, alerts, candles: [] };
  const o = {
    boot: !!opts.boot,
    alerts: opts.alerts !== false,
    freshFrom: 0,
    cycleLive: true,
    source: "live",
  };
  for (const c of cs) {
    processLadderCandle(tsym, c, now, alerts, events, o);
    // Build closed 15m bars from the 1m stream. A 15m bar is used only when
    // the bucket rolls over and at least 8 of 15 minutes were seen.
    const bucket = c.t - (c.t % 900);
    if (!tsym.cur15) {
      tsym.cur15 = { t: bucket, o: c.o, h: c.h, l: c.l, c: c.c, n: 1 };
    } else if (bucket !== tsym.cur15.t) {
      const done = tsym.cur15;
      tsym.cur15 = { t: bucket, o: c.o, h: c.h, l: c.l, c: c.c, n: 1 };
      if (done.n >= 8 && done.t + 900 <= now) {
        onClosed15m(tsym, done, now, alerts, events, o);
      }
    } else {
      tsym.cur15.h = Math.max(tsym.cur15.h, c.h);
      tsym.cur15.l = Math.min(tsym.cur15.l, c.l);
      tsym.cur15.c = c.c;
      tsym.cur15.n++;
    }
    tsym.last1mTs = c.t;
    tsym.error = null;
  }
  return { events, alerts, candles: cs };
}

// ---------- paper outcome scoring ----------

function updMax(e, key, v) {
  if (v == null || !Number.isFinite(v)) return;
  if (e[key] == null || v > e[key]) e[key] = r3(v);
}

export function updateOutcomes1m(events, symId, candles1m, tsym, now) {
  if (!events || !events.length || !candles1m || !candles1m.length) return;
  const bySym = events.filter((e) => e.sym === symId && e.price != null && e.adr > 0 && e.entryTs);
  if (!bySym.length) return;
  const cs = normCandles(candles1m);
  for (const e of bySym) {
    const entry = e.price;
    const adr = e.adr;
    const entryTs = e.entryTs;
    const dayEnd = dayStartOf(e.ts) + DAY;
    const sameDay = dateOf(e.ts) === dateOf(now);
    for (const c of cs) {
      if (c.t < entryTs || c.t > now) continue;
      if (c.t >= dayEnd) break;
      const fav = e.dir === 1 ? c.h - entry : entry - c.l;
      const adv = e.dir === 1 ? entry - c.l : c.h - entry;
      const favR = fav / adr;
      const advR = adv / adr;
      if (c.t < entryTs + 3600) { updMax(e, "mfe1hR", favR); updMax(e, "mae1hR", advR); }
      if (c.t < entryTs + 7200) { updMax(e, "mfe2hR", favR); updMax(e, "mae2hR", advR); }
      updMax(e, "mfeEodR", favR);
      updMax(e, "maeEodR", advR);
      if (sameDay && tsym && tsym.ladder && tsym.ladder.dayOpen != null) {
        if (e.type === "adr_touch" && e.backToOpen == null) {
          const open = tsym.ladder.dayOpen;
          if ((e.side === "UP" && c.l <= open) || (e.side === "DOWN" && c.h >= open)) e.backToOpen = true;
        }
      }
    }
    if (e.backToOpen == null && e.type === "adr_touch") {
      // keep null until known; EOD scoring with 15m bars fills false later.
    }
    if (now >= entryTs + 3600) e.done1h = true;
    if (now >= entryTs + 7200) e.done2h = true;
    if (now >= dayEnd) e.doneEod = true;
    e.scoreTs = Math.max(e.scoreTs || 0, now);
  }
}

export function scoreEventsWith15m(events, symId, bars15, now) {
  if (!events || !events.length || !bars15 || !bars15.length) return;
  const bySym = events.filter((e) => e.sym === symId && e.price != null && e.adr > 0 && e.entryTs);
  for (const e of bySym) {
    const entry = e.price;
    const adr = e.adr;
    const entryTs = e.entryTs;
    const dayEnd = dayStartOf(e.ts) + DAY;
    const end = {
      h1: entryTs + 3600,
      h2: entryTs + 7200,
      eod: dayEnd,
      d1: entryTs + DAY,
      d3: entryTs + 3 * DAY,
    };
    let eodClose = null;
    let backOpen = e.backToOpen === true;
    for (const b of bars15) {
      if (b.t < entryTs) continue;
      if (b.t >= end.d3) break;
      const fav = e.dir === 1 ? b.h - entry : entry - b.l;
      const adv = e.dir === 1 ? entry - b.l : b.h - entry;
      const favR = fav / adr;
      const advR = adv / adr;
      if (b.t < end.h1) { updMax(e, "mfe1hR", favR); updMax(e, "mae1hR", advR); }
      if (b.t < end.h2) { updMax(e, "mfe2hR", favR); updMax(e, "mae2hR", advR); }
      if (b.t < end.eod) {
        updMax(e, "mfeEodR", favR);
        updMax(e, "maeEodR", advR);
        eodClose = b.c;
        if (e.type === "adr_touch" && e.dayOpen != null) {
          if ((e.side === "UP" && b.l <= e.dayOpen) || (e.side === "DOWN" && b.h >= e.dayOpen)) backOpen = true;
        }
      }
      if (b.t < end.d1) { updMax(e, "mfe1dR", favR); updMax(e, "mae1dR", advR); }
      updMax(e, "mfe3dR", favR); updMax(e, "mae3dR", advR);
    }
    if (e.type === "adr_touch" && eodClose != null) {
      e.backToOpen = backOpen;
      e.eodCloseInside = e.side === "UP" ? eodClose < e.band : eodClose > e.band;
    }
    if (eodClose != null) e.eodCloseR = r3((e.dir * (eodClose - entry)) / adr);
    e.done1h = now >= end.h1;
    e.done2h = now >= end.h2;
    e.doneEod = now >= dayEnd;
    e.doneD1 = now >= end.d1;
    e.doneD3 = now >= end.d3;
    e.scoreTs = Math.max(e.scoreTs || 0, now);
  }
}

// ---------- status for the page / API ----------

const PHASE_LABEL = { PEAK: "Peak", LEVEL_1: "Level I", LEVEL_2: "Level II", LEVEL_3: "Level III" };
const ROMAN = { 1: "I", 2: "II", 3: "III" };

function avgField(list, key) {
  const xs = list.map((e) => e[key]).filter((v) => v != null && Number.isFinite(v));
  return xs.length ? r2(xs.reduce((s, v) => s + v, 0) / xs.length) : null;
}

// Average each horizon only over events where that horizon has ENDED. Running
// values before then are kept on the event but must not leak into averages.
function outcomeSummary(list) {
  const done = (flag) => list.filter((e) => e[flag]);
  const out = {
    n: list.length,
    n1h: done("done1h").filter((e) => e.mfe1hR != null).length,
    mfe1hR: avgField(done("done1h"), "mfe1hR"),
    mae1hR: avgField(done("done1h"), "mae1hR"),
    n2h: done("done2h").filter((e) => e.mfe2hR != null).length,
    mfe2hR: avgField(done("done2h"), "mfe2hR"),
    mae2hR: avgField(done("done2h"), "mae2hR"),
    nEod: done("doneEod").filter((e) => e.mfeEodR != null).length,
    mfeEodR: avgField(done("doneEod"), "mfeEodR"),
    maeEodR: avgField(done("doneEod"), "maeEodR"),
    n1d: done("doneD1").filter((e) => e.mfe1dR != null).length,
    mfe1dR: avgField(done("doneD1"), "mfe1dR"),
    mae1dR: avgField(done("doneD1"), "mae1dR"),
    n3d: done("doneD3").filter((e) => e.mfe3dR != null).length,
    mfe3dR: avgField(done("doneD3"), "mfe3dR"),
    mae3dR: avgField(done("doneD3"), "mae3dR"),
  };
  const bt = list.filter((e) => e.type === "adr_touch" && e.doneEod && typeof e.backToOpen === "boolean");
  out.nBackToOpen = bt.length;
  out.backToOpenPct = bt.length ? r1(100 * bt.filter((e) => e.backToOpen).length / bt.length) : null;
  const ins = list.filter((e) => e.type === "adr_touch" && e.doneEod && typeof e.eodCloseInside === "boolean");
  out.eodCloseInsidePct = ins.length ? r1(100 * ins.filter((e) => e.eodCloseInside).length / ins.length) : null;
  return out;
}

function symbolView(ts, id, now) {
  if (!ts) return { e8: id, empty: true, error: "waiting for first tracker build" };
  const pip = ts.pip || 1;
  const prec = ts.prec == null ? 2 : ts.prec;
  const lad = ts.ladder || {};
  const price = ts.price;
  const adr = lad.adr == null ? null : lad.adr;
  const touches = lad.touches || {};
  const bands = (lad.bands || []).map((b) => {
    const tu = touches[b.m + "_UP"];
    const td = touches[b.m + "_DOWN"];
    return {
      m: b.m,
      up: b.up,
      dn: b.dn,
      upTouched: !!tu,
      dnTouched: !!td,
      upTouch: tu ? { ts: tu.ts, time: hhmmOf(tu.ts), price: tu.price } : null,
      dnTouch: td ? { ts: td.ts, time: hhmmOf(td.ts), price: td.price } : null,
      upDistPips: price == null || b.up == null ? null : r1((b.up - price) / pip),
      dnDistPips: price == null || b.dn == null ? null : r1((price - b.dn) / pip),
    };
  });
  const intradayLevels = [
    { k: 1, m: 0.5, label: "I" },
    { k: 2, m: 1, label: "II" },
    { k: 3, m: 1.5, label: "III" },
  ].map((x) => {
    const arr = ["UP", "DOWN"].map((side) => {
      const t = touches[x.m + "_" + side];
      return t ? { side, ts: t.ts, time: hhmmOf(t.ts), price: t.price } : null;
    }).filter(Boolean).sort((a, b) => a.ts - b.ts);
    return { level: x.k, label: x.label, mult: x.m, touched: arr.length > 0, first: arr[0] || null };
  });
  const path = Object.keys(touches).map((key) => {
    const parts = key.split("_");
    const t = touches[key];
    return { mult: Number(parts[0]), side: parts[1], ts: t.ts, time: hhmmOf(t.ts), price: t.price };
  }).sort((a, b) => a.ts - b.ts);
  const highMult = adr && lad.dayOpen != null && lad.high != null ? (lad.high - lad.dayOpen) / adr : null;
  const lowMult = adr && lad.dayOpen != null && lad.low != null ? -(lad.dayOpen - lad.low) / adr : null;
  let cycle = null;
  const c = ts.cycle;
  if (c) {
    const curExtreme = c.dir === "DOWN" ? lad.low : lad.high;
    const fromPeakAdr = curExtreme != null && c.adrAtPeak
      ? (c.dir === "DOWN" ? c.peakPrice - curExtreme : curExtreme - c.peakPrice) / c.adrAtPeak
      : null;
    const levels = [1, 2, 3].map((k) => ({
      k,
      label: ROMAN[k],
      reached: !!(c.levels && c.levels[k]),
      ts: c.levelTs && c.levelTs[k] ? c.levelTs[k] : null,
      time: c.levelTs && c.levelTs[k] ? hhmmOf(c.levelTs[k]) : null,
      price: c.levelPrices && c.levelPrices[k] != null ? c.levelPrices[k] : null,
    }));
    const nextK = [1, 2, 3].find((k) => !(c.levels && c.levels[k]));
    let nextLevel = null;
    if (nextK && c.adrAtPeak) {
      const target = c.dir === "DOWN"
        ? c.peakPrice - nextK * TRACKER_LEVEL_STEP * c.adrAtPeak
        : c.peakPrice + nextK * TRACKER_LEVEL_STEP * c.adrAtPeak;
      nextLevel = {
        k: nextK,
        label: ROMAN[nextK],
        price: target,
        distPips: price == null ? null : r1(Math.abs(target - price) / pip),
        alreadyPast: fromPeakAdr != null && fromPeakAdr >= nextK * TRACKER_LEVEL_STEP,
      };
    }
    const last = ts.lastBars15 || [];
    const touchedZone = Object.keys(touches).some((k) => Number(k.split("_")[0]) >= 1.5);
    let chop = false;
    if (touchedZone && last.length >= 4 && adr) {
      const hi = Math.max.apply(null, last.map((b) => b.h));
      const lo = Math.min.apply(null, last.map((b) => b.l));
      chop = hi - lo <= 0.35 * adr;
    }
    cycle = {
      dir: c.dir,
      peakLabel: c.peakLabel,
      phase: c.phase,
      phaseLabel: PHASE_LABEL[c.phase] || c.phase,
      peakPrice: c.peakPrice,
      peakTs: c.peakTs,
      peakTime: c.peakTs ? isoOf(c.peakTs) : null,
      confirmedTs: c.confirmedTs,
      confirmedTime: c.confirmedTs ? isoOf(c.confirmedTs) : null,
      ageDays: c.peakTs ? r1((now - c.peakTs) / DAY) : null,
      adrAtPeakPips: c.adrAtPeak ? r1(c.adrAtPeak / pip) : null,
      fromPeakAdr: r2(fromPeakAdr),
      levels,
      nextLevel,
      flips: c.flips || 0,
      ema50: ts.ema50,
      peak5High: ts.peak5High,
      peak5Low: ts.peak5Low,
      chopCandidate: chop,
    };
  }
  return {
    e8: id,
    name: ts.name || id,
    prec,
    pip,
    price,
    priceTs: ts.priceTs,
    day: ts.day,
    dayOpen: lad.dayOpen,
    adr,
    adrPips: adr == null ? null : r1(adr / pip),
    bands,
    high: lad.high,
    low: lad.low,
    highTs: lad.highTs,
    lowTs: lad.lowTs,
    highMult: r2(highMult),
    lowMult: r2(lowMult),
    intradayLevels,
    path,
    cycle,
    error: ts.error || null,
    builtAt: ts.builtAt,
    last1mTs: ts.last1mTs || 0,
  };
}

export function buildTrackerStatus(st, now) {
  const trk = (st && st.tracker) || emptyTracker();
  const selected = (st && Array.isArray(st.selected) && st.selected.length ? st.selected : []).slice();
  const eventsRaw = Array.isArray(trk.events) ? trk.events : [];
  const symbols = selected.map((id) => symbolView(trk.symbols && trk.symbols[id], id, now));

  // Enrich adr_touch events with next level reached (same pair, same day, same side).
  const events = eventsRaw.map((e) => Object.assign({}, e));
  const bySym = {};
  for (const e of events) {
    if (e.type !== "adr_touch") continue;
    (bySym[e.sym] = bySym[e.sym] || []).push(e);
  }
  for (const id of Object.keys(bySym)) {
    const list = bySym[id];
    for (const e of list) {
      if (e.nextLevelMult != null) continue;
      const higher = list.filter((x) => x.date === e.date && x.side === e.side && x.mult > e.mult && x.ts >= e.ts)
        .sort((a, b) => a.mult - b.mult || a.ts - b.ts)[0];
      if (higher) { e.nextLevelMult = higher.mult; e.nextLevelTs = higher.ts; }
    }
  }

  const ws = weekStartOf(now);
  const today = dateOf(now);
  const live = events.filter((e) => !e.boot);
  const weekLive = live.filter((e) => e.ts >= ws);
  const boot = events.filter((e) => e.boot);

  const bandTouches = TRACKER_MULTS.slice().reverse().map((m) => {
    const list = weekLive.filter((e) => e.type === "adr_touch" && e.mult === m);
    return {
      m,
      up: list.filter((e) => e.side === "UP").length,
      down: list.filter((e) => e.side === "DOWN").length,
      total: list.length,
      allTime: live.filter((e) => e.type === "adr_touch" && e.mult === m).length,
    };
  });
  const byBandOutcomes = TRACKER_MULTS.slice().reverse().map((m) => {
    const all = live.filter((e) => e.type === "adr_touch" && e.mult === m);
    return Object.assign({ m }, outcomeSummary(all));
  });
  const typeOutcomes = ["adr_touch", "new_peak", "cycle_level", "level3_confluence"].map((type) => {
    return Object.assign({ type }, outcomeSummary(live.filter((e) => e.type === type)));
  });
  const threeXByPair = selected.map((id) => ({
    e8: id,
    n: weekLive.filter((e) => e.type === "adr_touch" && e.mult === 3 && e.sym === id).length,
    nAll: live.filter((e) => e.type === "adr_touch" && e.mult === 3 && e.sym === id).length,
  }));
  const summary = {
    threeXToday: live.filter((e) => e.type === "adr_touch" && e.mult === 3 && dateOf(e.ts) === today).length,
    threeXWeek: weekLive.filter((e) => e.type === "adr_touch" && e.mult === 3).length,
    twoXWeek: weekLive.filter((e) => e.type === "adr_touch" && e.mult === 2).length,
    oneXWeek: weekLive.filter((e) => e.type === "adr_touch" && e.mult === 1).length,
    eventsToday: live.filter((e) => dateOf(e.ts) === today).length,
    eventsWeek: weekLive.length,
    liveEvents: live.length,
    bootEvents: boot.length,
    scored1h: live.filter((e) => e.done1h).length,
    scored2h: live.filter((e) => e.done2h).length,
    scoredEod: live.filter((e) => e.doneEod).length,
    scored1d: live.filter((e) => e.doneD1).length,
    scored3d: live.filter((e) => e.doneD3).length,
  };

  return {
    ok: true,
    version: TRACKER_VERSION,
    now,
    day: today,
    weekStart: ws,
    bootAt: trk.bootAt || 0,
    lastRun: (st && st.lastRun) || 0,
    selected,
    symbols,
    events: events.slice(0, TRACKER_MAX_EVENTS),
    summary,
    week: {
      start: ws,
      bandTouches,
      threeXByPair,
      cycleEvents: {
        newPeak: weekLive.filter((e) => e.type === "new_peak").length,
        cycleLevel: weekLive.filter((e) => e.type === "cycle_level").length,
        confluence: weekLive.filter((e) => e.type === "level3_confluence").length,
      },
    },
    forward: { byBand: byBandOutcomes, byType: typeOutcomes },
    errors: trk.errors || [],
    fatal: (st && st.fatal) || null,
    disclaimer: "Research logger only. No orders, no costs, no stops. Not financial advice.",
    rules: {
      adr: "ADR(14) = mean high-low of the previous 14 complete days, rolled up from E8 15m candles (day = UTC day). E8 daily D candles are not used.",
      ladder: "Bands = day open +/- 0.5, 1, 1.5, 2, 2.5, 3 x ADR(14). First 1m touch of each band side is logged.",
      peak: "PFH = a 5-day high made within the last 2 days, then a closed 15m candle closes >= 0.35x ADR below it and below EMA50(15m). PFL is the mirror (fresh 5-day low, close >= 0.35x ADR above it and above EMA50).",
      cycle: "Levels I/II/III = 0.5/1.0/1.5 x ADR from the confirmed peak in the cycle direction. A new 5-day extreme in the cycle direction replaces the peak and resets its levels. An opposite peak can confirm only after Level III is reached.",
      confluence: "Level III + ADR = 3-day cycle at Level III and the day touched a 1.5x ADR band.",
      paper: "MFE/MAE are paper excursions in ADR units (1.0 = one ADR(14)) after the event entry, in the fade/cycle direction.",
    },
  };
}

// ---------- web page ----------

export const TRACKER_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1220">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 78 68'%3E%3Crect width='78' height='68' rx='11' fill='%23fff'/%3E%3Cpath d='M27.5 34.5L49.5 12 56 31 67 11.5' fill='none' stroke='%23f15a24' stroke-width='6.2'/%3E%3Cpath d='M70.5 5.2 70.7 13.6 63.3 9.4z' fill='%23f15a24'/%3E%3Cpath d='M21.5 58.5 46.5 28.5 56 52 69 27.5' fill='none' stroke='%232ba9e0' stroke-width='5.4'/%3E%3Cpath d='M72.5 21 72.5 29.4 65.5 25.6z' fill='%232ba9e0'/%3E%3Cpath d='M5.8 35h8l-1.6 15.3h-8z' fill='%230e2c5e'/%3E%3Cpath d='M14.4 22.9h4.4l-.2 7.3h-4.5z' fill='%23f15a24'/%3E%3Cpath d='M17.8 31.4h4.6l-1 8.9h-4.6z' fill='%232ba9e0'/%3E%3Cpath d='M25.5 24.5h9L33 39h-9z' fill='%23f15a24'/%3E%3Cpath d='M18 44.5h11l-3.2 19.5h-10.6z' fill='%230e2c5e'/%3E%3C/svg%3E">
<title>BTMMHACK - Peak Formations</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b1220; color: #e6edf6; font: 14px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  header { padding: 13px 14px 10px; border-bottom: 1px solid #1d2b44; position: sticky; top: 0; background: #0b1220ee; backdrop-filter: blur(6px); z-index: 5; }
  h1 { margin: 0; font-size: 18px; letter-spacing: .3px; }
  h1 span { color: #4da3ff; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand .logo { flex: none; width: 40px; height: 35px; border-radius: 8px; overflow: hidden; display: inline-flex; background: #fff; }
  .brand .logo svg { width: 100%; height: 100%; display: block; }
  .sub { color: #8aa0bd; font-size: 12px; margin-top: 3px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
  a.btn, button { background: #17325a; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-decoration: none; }
  main { padding: 10px 10px 40px; max-width: 1080px; margin: 0 auto; }
  .banner { border-radius: 10px; padding: 9px 11px; margin: 8px 0; font-size: 13px; }
  .banner.err { background: #3b1219; border: 1px solid #7f1d2d; color: #ffc9d2; }
  .banner.ok { background: #10233d; border: 1px solid #1e3a61; color: #b8d4f5; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px; margin: 10px 0; }
  .tile { background: #101a2d; border: 1px solid #1d2b44; border-radius: 10px; padding: 8px 10px; }
  .tile b { display: block; font-size: 19px; font-variant-numeric: tabular-nums; }
  .tile span { color: #8aa0bd; font-size: 11px; }
  .tile.hot { border-color: #a97f12; }
  .tile.hot b { color: #ffd84d; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 10px; margin-top: 10px; }
  .card { background: #101a2d; border: 1px solid #1d2b44; border-radius: 12px; padding: 10px 11px; }
  .card.warn { border-color: #a97f12; }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .sym { font-weight: 700; font-size: 16px; }
  .sym small { color: #7f95b3; font-weight: 500; font-size: 11px; margin-left: 4px; }
  .px { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .meta { margin-top: 5px; color: #8aa0bd; font-size: 11px; display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .meta b { color: #c7d8ee; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 7px; font-size: 12px; font-variant-numeric: tabular-nums; }
  th { text-align: right; color: #7f95b3; font-weight: 500; font-size: 10px; text-transform: uppercase; letter-spacing: .3px; padding: 2px 3px; }
  th:first-child, td:first-child { text-align: left; }
  td { padding: 2px 3px; border-top: 1px dashed #1b2a42; text-align: right; white-space: nowrap; }
  tr.m3 td { background: #2a2108; color: #ffe9a3; font-weight: 600; }
  tr.mhit td { color: #b8d4f5; }
  .hit { color: #7ee2a8; font-weight: 600; }
  .muted { color: #7f95b3; }
  .cyc { margin-top: 8px; padding: 7px 8px; background: #0c1627; border: 1px solid #1d2b44; border-radius: 9px; font-size: 12px; }
  .cyc .head { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .badge { font-size: 10px; font-weight: 700; letter-spacing: .3px; padding: 2px 6px; border-radius: 999px; white-space: nowrap; }
  .DOWN, .PFH { background: #3b1620; color: #ffb1bf; }
  .UP, .PFL { background: #103a29; color: #8ff0bd; }
  .ok { background: #13335c; color: #8cc4ff; }
  .chop { background: #5a4708; color: #ffe066; }
  .peak { background: #2a2148; color: #d6c6ff; }
  .lvl { display: inline-block; margin-right: 4px; padding: 1px 5px; border-radius: 4px; background: #0c1627; border: 1px solid #1d2b44; }
  .lvl.on { color: #7ee2a8; font-weight: 700; border-color: #1d5a3a; }
  .err { color: #ff9db0; }
  .path { margin-top: 5px; color: #9fb4d0; font-size: 11px; }
  h2 { font-size: 14px; margin: 18px 0 6px; color: #b8d4f5; }
  .panel { background: #101a2d; border: 1px solid #1d2b44; border-radius: 12px; padding: 9px 11px; margin-top: 8px; overflow-x: auto; }
  .events { list-style: none; margin: 0; padding: 0; }
  .events li { background: #101a2d; border: 1px solid #1d2b44; border-radius: 10px; padding: 7px 9px; margin-bottom: 6px; font-size: 12px; }
  .events li.adr { border-left: 3px solid #4da3ff; }
  .events li.peak { border-left: 3px solid #b28dff; }
  .events li.level { border-left: 3px solid #ffb648; }
  .events li.conf { border-left: 3px solid #ff5d73; }
  .events .when { color: #7f95b3; font-size: 11px; margin-top: 2px; }
  .events .out { color: #9fb4d0; font-size: 11px; margin-top: 2px; }
  .legend { color: #7f95b3; font-size: 11px; margin-top: 12px; line-height: 1.6; }
  .wk { width: 100%; border-collapse: collapse; font-size: 12px; }
  .wk th, .wk td { padding: 4px 5px; border-top: 1px solid #1d2b44; text-align: right; font-variant-numeric: tabular-nums; }
  .wk th:first-child, .wk td:first-child { text-align: left; }
  .mmwrap { overflow-x: auto; border-radius: 6px; }
  table.mm { border-collapse: separate; border-spacing: 2px; background: #16202c; width: 100%; min-width: 660px; font-size: 12px; font-variant-numeric: tabular-nums; }
  table.mm th { background: #cfa93c; color: #12161d; font-weight: 800; font-size: 11px; padding: 4px 5px; text-align: center; white-space: nowrap; }
  table.mm td { background: #3d4b5c; color: #f2f6fb; font-weight: 700; padding: 4px 5px; text-align: center; white-space: nowrap; }
  table.mm td.sym { background: #2e7bd6; font-weight: 800; text-align: left; }
  table.mm td.pfl { background: #2e9e44; }
  table.mm td.pfh { background: #c0392b; }
  table.mm td.off { background: #3d4b5c; color: #9fb0c4; }
  table.mm td.rt { background: #3f6f9f; }
  table.mm td.rt.hot { background: #1e86e0; }
  table.mm td.over { background: #c0392b; }
  table.mm td.lad { background: #3d4b5c; }
  table.mm td.lad.on { background: #1f5aa8; }
  table.mm td.lad.x3 { background: #cfa93c; color: #12161d; font-weight: 800; }
  .pcard { background: #0e1726; border: 1px solid #1f2f49; border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 10px; color: #e6edf6; }
  .pcard.warn { border-color: #a97f12; }
  .pc-head { background: #16243a; border: 1px solid #263a59; border-radius: 14px; padding: 13px 14px; }
  .pc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
  .pc-sym { font-size: 25px; font-weight: 800; letter-spacing: .4px; line-height: 1.1; }
  .pc-sym small { display: block; font-size: 11px; color: #7f95b3; font-weight: 600; letter-spacing: .3px; margin-top: 3px; }
  .pc-px { text-align: right; }
  .pc-px b { display: block; font-size: 25px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .pc-chg { font-size: 13px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .pc-chg.up { color: #5fe39a; }
  .pc-chg.dn { color: #ff8fa3; }
  .pc-chg.flat { color: #8aa0bd; }
  .pc-div { border-top: 1px solid #2a3f60; margin: 11px 0 8px; }
  .pc-kv { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; margin-top: 3px; flex-wrap: wrap; color: #9fb4d0; }
  .pc-kv b { color: #f2f6fb; font-weight: 700; font-variant-numeric: tabular-nums; }
  .pc-cycle { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; border-radius: 14px; padding: 9px 11px; background: #102c22; border: 1px solid #1f6b4a; }
  .pc-cycle.down { background: #2c141c; border-color: #7a2c3c; }
  .pc-cycle.none { background: #141f31; border-color: #263a59; }
  .pc-pill { display: inline-flex; align-items: center; gap: 7px; border-radius: 999px; padding: 6px 12px; font-size: 12px; font-weight: 800; letter-spacing: .4px; color: #7ff0b0; background: #0d3a28; border: 1px solid #2fbf7a; box-shadow: 0 0 12px rgba(47,191,122,.35); }
  .pc-cycle.down .pc-pill { color: #ffb1bf; background: #3b1620; border-color: #d1495b; box-shadow: 0 0 12px rgba(209,73,91,.35); }
  .pc-cycle.none .pc-pill { color: #9fb4d0; background: #16243a; border-color: #2b4663; box-shadow: none; }
  .pc-dot { width: 8px; height: 8px; border-radius: 50%; background: #4fe08f; box-shadow: 0 0 7px #4fe08f; display: inline-block; flex: none; }
  .pc-cycle.down .pc-dot { background: #ff6b81; box-shadow: 0 0 7px #ff6b81; }
  .pc-cycle.none .pc-dot { background: #5b7392; box-shadow: none; }
  .pc-bias { border-radius: 999px; padding: 4px 10px; font-size: 10px; font-weight: 700; letter-spacing: .5px; color: #9fb4d0; background: #16283b; border: 1px solid #2b4663; white-space: nowrap; }
  .pc-warn { margin: -4px 2px 0; font-size: 11px; color: #ffe066; }
  .pc-card { background: #142033; border: 1px solid #263a59; border-radius: 14px; padding: 12px 13px; }
  .pc-title { font-size: 12px; font-weight: 800; letter-spacing: .7px; margin-bottom: 8px; }
  .pc-hl { display: flex; justify-content: space-between; gap: 8px; }
  .pc-hl div { flex: 1 1 0; min-width: 0; }
  .pc-hl div:nth-child(2) { text-align: center; }
  .pc-hl div:nth-child(3) { text-align: right; }
  .pc-hl span { display: block; font-size: 11px; color: #8aa0bd; }
  .pc-hl b { display: block; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 1px; }
  .pc-bar { position: relative; height: 8px; border-radius: 999px; background: #22344c; margin: 18px 0 0; }
  .pc-bar i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; background: linear-gradient(90deg, #2f9bf0, #45d68c); }
  .pc-tick { position: absolute; top: -5px; width: 2px; height: 9px; margin-left: -1px; background: #7f95b3; border-radius: 1px; }
  .pc-mark { position: absolute; top: -6px; bottom: -6px; border-left: 1px dashed #8aa0bd; opacity: .85; }
  .pc-knob { position: absolute; top: 50%; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: #0e1726; border: 3px solid #4fe08f; box-shadow: 0 0 9px rgba(79,224,143,.7); }
  .pc-marks { position: relative; height: 14px; margin-top: 4px; }
  .pc-marks span { position: absolute; top: 0; font-size: 10px; color: #9fb4d0; white-space: nowrap; }
  .pc-used { text-align: center; margin-top: 6px; }
  .pc-used b { display: block; font-size: 14px; font-weight: 800; color: #5fe39a; }
  .pc-used.over b { color: #ffd84d; }
  .pc-used span { display: block; font-size: 12px; color: #9fb4d0; margin-top: 1px; font-variant-numeric: tabular-nums; }
  .pc-peak { text-align: center; font-size: 12px; color: #b8c9de; margin-top: 9px; }
  table.pc-tbl { width: 100%; border-collapse: separate; border-spacing: 0 4px; margin-top: 0; font-size: 13px; }
  table.pc-tbl th { text-align: right; background: #101b2d; color: #8aa0bd; font-weight: 600; font-size: 10px; letter-spacing: .3px; padding: 6px 8px; text-transform: none; }
  table.pc-tbl th:first-child { text-align: left; border-radius: 8px 0 0 8px; }
  table.pc-tbl th:last-child { border-radius: 0 8px 8px 0; }
  table.pc-tbl td { background: #18273c; padding: 9px 8px; text-align: right; white-space: nowrap; color: #eef4fc; font-weight: 700; font-variant-numeric: tabular-nums; border-top: 0; }
  table.pc-tbl td:first-child { text-align: left; border-radius: 8px 0 0 8px; }
  table.pc-tbl td:last-child { border-radius: 0 8px 8px 0; }
  table.pc-tbl td.band { font-weight: 800; }
  table.pc-tbl .tp { color: #b8c9de; font-weight: 500; }
  table.pc-tbl td.hit { color: #7ee2a8; }
  table.pc-tbl tr.m3 td { background: #3a3117; color: #ffd84d; }
  table.pc-tbl tr.m3 .tp { color: #ffd84d; }
  .pc-next { margin-top: 8px; background: #0f2433; border: 1px solid #1f4a66; border-radius: 10px; padding: 10px 11px; }
  .pc-next-row { display: flex; gap: 8px; align-items: flex-start; }
  .pc-ico { flex: none; margin-top: 2px; }
  .pc-next-row b { font-weight: 800; }
  .pc-next .away { color: #b8c9de; font-weight: 500; }
  .pc-next .pc-lvls { font-size: 12px; color: #9fb4d0; margin-top: 3px; }
  .pc-err { color: #ff9db0; font-size: 11px; }
  @media (max-width: 430px) {
    table.pc-tbl { font-size: 12px; }
    table.pc-tbl th { font-size: 9px; letter-spacing: 0; padding: 5px 5px; }
    table.pc-tbl td { padding: 8px 5px; }
    table.pc-tbl .tp { font-size: 10px; }
  }
  @media (max-width: 360px) {
    table.pc-tbl { font-size: 11px; }
    table.pc-tbl td { padding: 7px 4px; }
    table.pc-tbl .pu { display: none; }
  }
${UI_FX_CSS}
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 68"><rect width="78" height="68" rx="11" fill="#fff"/><g transform="translate(2,1)"><path d="M25.5,33.5L47.5,11L54,30L65,10.5" fill="none" stroke="#F15A24" stroke-width="6.2"/><path d="M68.5,4.2L68.7,12.6L61.3,8.4Z" fill="#F15A24"/><path d="M19.5,57.5L44.5,27.5L54,51L67,26.5" fill="none" stroke="#2BA9E0" stroke-width="5.4"/><path d="M70.5,20L70.5,28.4L63.5,24.6Z" fill="#2BA9E0"/><path d="M3.8,34H11.8L10.2,49.3H2.2Z" fill="#0E2C5E"/><path d="M12.4,21.9H16.8L16.6,29.2H12.1Z" fill="#F15A24"/><path d="M15.8,30.4H20.4L19.4,39.3H14.8Z" fill="#2BA9E0"/><path d="M23.5,23.5H32.5L31,38H22Z" fill="#F15A24"/><path d="M16,43.5H27L23.8,63H13.2Z" fill="#0E2C5E"/></g></svg></span><h1><span>BTMMHACK</span> &middot; Peak Formations</h1></div>
  <div class="sub">E8 15m + 1m candles &middot; checked every 2 minutes &middot; ADR(14) from rolled-up days &middot; all times Eastern (ET) &middot; research logger only, no orders</div>
  <div class="row">
    <a class="btn" href="/">High Low Alerts</a>
    <span class="sub" id="checkInfo">loading...</span>
  </div>
</header>
<main>
  <div id="fatalBanner" class="banner err" style="display:none"></div>
  <div id="okBanner" class="banner err" style="display:none"></div>
  <h2 style="margin-top:12px">Market Maker dashboard: all pairs</h2>
  <div class="panel" style="padding:5px">
    <div class="mmwrap"><table class="mm"><thead><tr><th>SYMBOL</th><th>PF H/L</th><th>STATUS</th><th>REAL TIME</th><th>ADR PIPS</th><th>DR</th><th>3x ADR LADDER</th></tr></thead><tbody id="mmBody"></tbody></table></div>
  </div>
  <div class="legend" style="margin-top:6px">Layout and colour key follow the Market Maker Dashboard by G Labs (MQL5 product 58535) that we own: gold header cells, green PFL / red PFH, blue STATUS and REAL TIME cells in *ADR units, red DR when today's range is above ADR(14). STATUS = furthest price has gone from the cycle peak in ADR units. REAL TIME = distance from the peak to current price in ADR units. PF H/L number = days since the peak (0 = today, grey cell). StopHunt and RSI are not shown: we do not track the Asian session box or M15 RSI. Paper data only, no orders.</div>
  <div class="tiles" id="tiles"></div>
  <h2>Pairs: ADR ladder and 3-day cycle</h2>
  <div class="grid" id="cards"></div>
  <h2>This week (ET)</h2>
  <div class="panel" id="weekPanel">loading...</div>
  <h2>Event log and paper forward log</h2>
  <ul class="events" id="events"></ul>
  <h2>Rules used</h2>
  <div class="panel" id="rules"></div>
  <div class="legend">
    Paper only. The tracker never places orders. First-touch times and event entries use 1-minute candles; the 3-day cycle uses closed 15-minute candles. MFE/MAE are excursions in ADR units (1.0 = one ADR(14)) after the event entry, in the fade or cycle direction, without stops or costs. Peak formations confirm only after price closes 0.35x ADR beyond a fresh (last 2 days) 5-day extreme and beyond EMA50(15m); an opposite peak needs Level III first. M/W and H&amp;S shapes stay for human review; the page only flags a chop candidate near Level III. Boot events are today's touches logged at first start, with no push. Not financial advice.
  </div>
</main>
<script>
(function () {
  'use strict';
  var TM = [0.5, 1, 3];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function num(v, prec) { return (v === null || v === undefined || !isFinite(v)) ? '-' : Number(v).toFixed(prec == null ? 2 : prec); }
  function sgn(v, dp) { if (v === null || v === undefined || !isFinite(v)) return '-'; return (v >= 0 ? '+' : '') + Number(v).toFixed(dp == null ? 3 : dp); }
  function pipU(n) { return Math.abs(Math.round(n)) === 1 ? 'pip' : 'pips'; }
  function pct(v) { return v === null || v === undefined ? '-' : Number(v).toFixed(1) + '%'; }
  var ET = 'America/New_York';
  function etParts(ts) {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: ET, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts * 1000));
    var o = {};
    for (var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    return o;
  }
  function fmtTime(ts) { if (!ts) return '-'; var p = etParts(ts); return p.hour + ':' + p.minute + ' ET'; }
  function fmtFull(ts) { if (!ts) return '-'; var p = etParts(ts); return p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute + ' ET'; }
  function fmtAgo(ts) { if (!ts) return '-'; var s = Math.max(0, Math.floor(Date.now() / 1000) - ts); if (s < 90) return s + 's ago'; if (s < 5400) return Math.round(s / 60) + ' min ago'; if (s < 172800) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }

  function tgtCell(b, side, prec) {
    var val = side === 'UP' ? b.up : b.dn;
    var dist = side === 'UP' ? b.upDistPips : b.dnDistPips;
    var t = side === 'UP' ? b.upTouch : b.dnTouch;
    if (val == null || !isFinite(val)) return '<td class="muted">-</td>';
    var pips = dist == null ? '' : ' <span class="tp">(' + (side === 'UP' ? '+' : '-') + Math.abs(Math.round(dist)) + ' <span class="pu">' + pipU(dist) + '</span>)</span>';
    if (t) return '<td class="hit" title="Touched ' + esc(t.time) + ' ET at ' + num(t.price, prec) + '">' + num(val, prec) + pips + ' &#10003;</td>';
    return '<td>' + num(val, prec) + pips + '</td>';
  }
  function cardHtml(s) {
    if (!s || s.empty) return '<div class="pcard"><div class="pc-head"><div class="pc-sym">' + esc(s ? s.e8 : '?') + '</div><div class="pc-kv"><span>waiting for first build</span></div></div></div>';
    var p = s.prec;
    var c = s.cycle;
    var pip = s.pip || 0.0001;
    var chg = (s.price != null && s.dayOpen != null) ? s.price - s.dayOpen : null;
    var chgPips = chg == null ? null : Math.round(chg / pip);
    var chgPct = (chg == null || !s.dayOpen) ? null : (chg / s.dayOpen) * 100;
    var chgCls = chg == null || chg === 0 ? 'flat' : (chg > 0 ? 'up' : 'dn');
    var chgTxt = chg == null ? 'waiting'
      : (chgPct >= 0 ? '+' : '') + chgPct.toFixed(3) + '% (' + (chgPips > 0 ? '+' : '') + chgPips + ' ' + pipU(chgPips) + ')';
    var html = '<div class="pcard' + (s.error ? ' warn' : '') + '">';

    // Header: symbol, price, change vs day open, day open, ADR(14), EMA50(15m)
    html += '<div class="pc-head"><div class="pc-top">';
    html += '<div class="pc-sym">' + esc(s.name) + (s.name !== s.e8 ? '<small>' + esc(s.e8) + '</small>' : '') + '</div>';
    html += '<div class="pc-px"><b>' + num(s.price, p) + '</b><div class="pc-chg ' + chgCls + '">' + chgTxt + '</div></div>';
    html += '</div><div class="pc-div"></div>';
    html += '<div class="pc-kv"><span>Day Open: <b>' + num(s.dayOpen, p) + '</b></span><span>ADR(14): <b>' + (s.adrPips == null ? '-' : s.adrPips.toFixed(1) + ' pips') + '</b></span></div>';
    html += '<div class="pc-kv"><span>EMA50 (15m): <b>' + (c && c.ema50 != null ? num(c.ema50, p) : '-') + '</b></span></div>';
    html += '</div>';

    // Cycle pill bar
    if (c) {
      var down = c.dir === 'DOWN';
      html += '<div class="pc-cycle' + (down ? ' down' : '') + '"><span class="pc-pill"><span class="pc-dot"></span>' + esc((c.dir + ' CYCLE \u2022 ' + c.peakLabel + ' \u2022 ' + c.phaseLabel).toUpperCase()) + '</span><span class="pc-bias">' + (down ? 'BEARISH BIAS' : 'BULLISH BIAS') + '</span></div>';
      if (c.chopCandidate) html += '<div class="pc-warn">CHOP near Level III &middot; check M/W</div>';
    } else {
      html += '<div class="pc-cycle none"><span class="pc-pill"><span class="pc-dot"></span>NO CYCLE YET</span><span class="pc-bias">NEUTRAL</span></div>';
    }

    // Day's ADR progress
    html += '<div class="pc-card"><div class="pc-title">DAY&#39;S ADR PROGRESS</div>';
    html += '<div class="pc-hl"><div><span>Day Low</span><b>' + num(s.low, p) + '</b></div><div><span>Current</span><b>' + num(s.price, p) + '</b></div><div><span>Day High</span><b>' + num(s.high, p) + '</b></div></div>';
    var usedX = (s.adr && s.high != null && s.low != null) ? (s.high - s.low) / s.adr : null;
    if (usedX != null && isFinite(usedX)) {
      var fill = Math.max(0, Math.min(1, usedX / 1.25)) * 100;
      html += '<div class="pc-bar"><i style="width:' + fill.toFixed(1) + '%"></i><span class="pc-tick" style="left:50%"></span><span class="pc-mark" style="left:80%"></span><span class="pc-knob" style="left:' + fill.toFixed(1) + '%"></span></div>';
      html += '<div class="pc-marks"><span style="left:80%">1.0x ADR</span></div>';
      var usedPips = Math.round((s.high - s.low) / pip);
      html += '<div class="pc-used' + (usedX >= 1 ? ' over' : '') + '"><b>' + usedX.toFixed(2) + 'x ADR Used</b><span>(' + usedPips + ' ' + pipU(usedPips) + ' / ' + Math.round(s.adrPips) + ' pips)</span></div>';
    }
    if (c) {
      var pkWhen = c.peakTime ? c.peakTime.slice(11, 16) : '-';
      if (c.peakTime && s.day && c.peakTime.slice(0, 10) !== s.day) pkWhen = c.peakTime.slice(5, 10) + ' ' + pkWhen;
      html += '<div class="pc-peak">Peak ' + num(c.peakPrice, p) + ' (' + esc(c.peakLabel) + ' at ' + esc(pkWhen) + ') &bull; ' + (c.fromPeakAdr == null ? '-' : sgn(c.fromPeakAdr, 2) + 'x ADR') + ' off peak</div>';
    } else {
      html += '<div class="pc-peak">Peak: waiting for a confirmed peak formation.</div>';
    }
    html += '</div>';

    // Target table and next target
    html += '<div class="pc-card"><div class="pc-title">TARGET TABLE</div>';
    html += '<table class="pc-tbl"><tr><th>BAND</th><th>DOWN BAND (PIPS TO)</th><th>UP BAND (PIPS TO)</th></tr>';
    for (var i = 0; i < TM.length; i++) {
      var b = null;
      for (var j = 0; j < s.bands.length; j++) if (s.bands[j].m === TM[i]) b = s.bands[j];
      if (!b) continue;
      html += '<tr class="' + (b.m === 3 ? 'm3' : '') + '"><td class="band">' + b.m + 'x</td>' + tgtCell(b, 'DOWN', p) + tgtCell(b, 'UP', p) + '</tr>';
    }
    html += '</table>';
    html += '<div class="pc-next"><div class="pc-next-row"><svg class="pc-ico" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#4da3ff" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="#4da3ff" stroke-width="2"/><circle cx="12" cy="12" r="1.7" fill="#4da3ff"/></svg><div>';
    if (c) {
      var activeLabel = null;
      for (var q = 0; q < c.levels.length; q++) if (c.levels[q].reached) activeLabel = c.levels[q].label;
      var activeTxt = activeLabel ? 'Level ' + esc(activeLabel) + ' [Active]' : 'Peak [Active]';
      if (c.nextLevel) {
        html += '<div><b>NEXT TARGET:</b> LEVEL ' + esc(c.nextLevel.label) + ' at ' + num(c.nextLevel.price, p) + ' <span class="away">(' + (c.nextLevel.distPips == null ? '-' : Math.round(c.nextLevel.distPips) + ' ' + pipU(c.nextLevel.distPips) + ' away') + ')</span></div>';
        html += '<div class="pc-lvls">Intraday Levels: ' + activeTxt + ' &rarr; Level ' + esc(c.nextLevel.label) + ' [Next]</div>';
      } else {
        html += '<div><b>NEXT TARGET:</b> all cycle levels reached</div>';
        html += '<div class="pc-lvls">Intraday Levels: ' + activeTxt + '</div>';
      }
    } else {
      html += '<div><b>NEXT TARGET:</b> waiting for a confirmed peak formation</div>';
      html += '<div class="pc-lvls">Levels appear after a fresh 5-day extreme, a 0.35x ADR close and EMA50.</div>';
    }
    html += '</div></div></div></div>';
    if (s.error) html += '<div class="pc-err">' + esc(s.error) + '</div>';
    html += '</div>';
    return html;
  }

  function mmRowHtml(s, today) {
    if (!s || s.empty) return '<tr><td class="sym">' + esc(s ? s.e8 : '?') + '</td><td class="off" colspan="6">waiting for first build</td></tr>';
    var p = s.prec;
    var c = s.cycle;
    var adr = s.adr;
    var dir = c ? c.dir : null;
    var pfCell = '<td class="off">-</td>';
    if (c && adr) {
      var back = 0;
      if (c.peakTs) {
        var pd = new Date(c.peakTs * 1000).toISOString().slice(0, 10);
        back = Math.max(0, Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(pd + 'T00:00:00Z')) / 86400000));
        if (!isFinite(back)) back = 0;
      }
      var lbl = c.peakLabel === 'PFL' ? 'PF L' : 'PF H';
      pfCell = '<td class="' + (back >= 1 ? (c.peakLabel === 'PFL' ? 'pfl' : 'pfh') : 'off') + '" title="Peak ' + num(c.peakPrice, p) + ' at ' + esc(c.peakTime || '-') + '">' + back + ' ' + lbl + '</td>';
    }
    var stCell = '<td class="off">-</td>';
    var rtCell = '<td class="off">-</td>';
    if (c && adr) {
      var ext = dir === 'DOWN' ? s.low : s.high;
      var st = ext == null ? null : (dir === 'DOWN' ? c.peakPrice - ext : ext - c.peakPrice) / adr;
      var rt = s.price == null ? null : (dir === 'DOWN' ? c.peakPrice - s.price : s.price - c.peakPrice) / adr;
      if (st != null && isFinite(st)) stCell = '<td class="rt' + (st >= 3 ? ' hot' : '') + '" title="Furthest from peak: ' + num(ext, p) + '">' + st.toFixed(2) + '*ADR</td>';
      if (rt != null && isFinite(rt)) rtCell = '<td class="rt' + (rt >= 3 ? ' hot' : '') + '" title="Price ' + num(s.price, p) + ' vs peak ' + num(c.peakPrice, p) + '">' + rt.toFixed(2) + '*ADR</td>';
    }
    var adrCell = '<td class="off">-</td>';
    if (s.adrPips != null) adrCell = '<td>' + Math.round(s.adrPips) + '</td>';
    var drCell = '<td class="off">-</td>';
    if (s.high != null && s.low != null) {
      var dr = (s.high - s.low) / s.pip;
      drCell = '<td class="' + (s.adrPips != null && dr > s.adrPips ? 'over' : '') + '" title="Today high-low ' + dr.toFixed(1) + ' pips vs ADR ' + (s.adrPips == null ? '-' : s.adrPips.toFixed(1)) + '">' + dr.toFixed(1) + '</td>';
    }
    var top = null;
    var path = s.path || [];
    for (var i = 0; i < path.length; i++) {
      if (!top || path[i].mult > top.mult) top = path[i];
    }
    var ladCell = '<td class="lad off">-</td>';
    if (top) ladCell = '<td class="lad ' + (top.mult >= 3 ? 'x3' : 'on') + '" title="' + esc(top.time) + ' ET ' + esc(top.side) + ' band ' + num(top.price, p) + '">' + top.mult + 'x ' + esc(top.side) + '</td>';
    return '<tr><td class="sym">' + esc(s.name) + '</td>' + pfCell + stCell + rtCell + adrCell + drCell + ladCell + '</tr>';
  }
  function outText(e) {
    var parts = [];
    if (e.done1h && (e.mfe1hR != null || e.mae1hR != null)) parts.push('1h ' + sgn(e.mfe1hR, 2) + '/' + sgn(e.mae1hR, 2) + ' R');
    if (e.done2h && (e.mfe2hR != null || e.mae2hR != null)) parts.push('2h ' + sgn(e.mfe2hR, 2) + '/' + sgn(e.mae2hR, 2) + ' R');
    if (e.doneEod && (e.mfeEodR != null || e.maeEodR != null)) parts.push('EOD ' + sgn(e.mfeEodR, 2) + '/' + sgn(e.maeEodR, 2) + ' R');
    if (e.doneD1 && (e.mfe1dR != null || e.mae1dR != null)) parts.push('1d ' + sgn(e.mfe1dR, 2) + '/' + sgn(e.mae1dR, 2));
    if (e.doneD3 && (e.mfe3dR != null || e.mae3dR != null)) parts.push('3d ' + sgn(e.mfe3dR, 2) + '/' + sgn(e.mae3dR, 2));
    if (e.type === 'adr_touch' && e.doneEod && e.backToOpen != null) parts.push('back to open ' + (e.backToOpen ? 'yes' : 'no'));
    if (e.nextLevelMult != null) parts.push('next ' + e.nextLevelMult + 'x hit ' + fmtTime(e.nextLevelTs));
    if (!parts.length) parts.push('outcomes pending');
    return parts.join(' &middot; ');
  }
  function eventHtml(e) {
    var cls = e.type === 'adr_touch' ? 'adr' : e.type === 'new_peak' ? 'peak' : e.type === 'cycle_level' ? 'level' : 'conf';
    var label = '', desc = '';
    if (e.type === 'adr_touch') {
      label = e.mult + 'x ADR ' + e.side + ' touched';
      desc = esc(e.name) + ' band ' + num(e.band, e.prec) + ' &middot; price ' + num(e.price, e.prec) + ' &middot; ADR ' + (e.adrPips == null ? '-' : Math.round(e.adrPips) + ' pips') + ' &middot; fade ' + (e.dir === -1 ? 'sell' : 'buy') + ' &middot; ' + esc(e.session || '');
    } else if (e.type === 'new_peak') {
      label = e.peakLabel + ' confirmed (' + e.cycleDir + ' cycle)';
      desc = esc(e.name) + ' peak ' + num(e.peakPrice, e.prec) + ' &middot; confirm close ' + num(e.price, e.prec) + ' &middot; paper ' + (e.dir === -1 ? 'sell' : 'buy');
    } else if (e.type === 'cycle_level') {
      label = 'Cycle Level ' + (e.level === 1 ? 'I' : e.level === 2 ? 'II' : 'III') + ' reached';
      desc = esc(e.name) + ' ' + e.cycleDir + ' cycle from ' + e.peakLabel + ' ' + num(e.peakPrice, e.prec) + ' &middot; price ' + num(e.price, e.prec) + ' &middot; paper ' + (e.dir === -1 ? 'sell' : 'buy');
    } else {
      label = 'Level III + ADR hit';
      desc = esc(e.name) + ' touched 1.5x ' + e.side + ' band ' + num(e.band, e.prec) + ' &middot; cycle ' + e.cycleDir + ' at Level III &middot; check M/W or H&amp;S';
    }
    var when = '<div class="when">' + esc(fmtTime(e.ts)) + ' &middot; ' + esc(e.sym) + (e.weekday ? ' &middot; ' + esc(e.weekday) : '') + (e.boot ? ' &middot; boot (no push)' : e.backfill ? ' &middot; backfill (no push)' : '') + '</div>';
    var out = outText(e);
    return '<li class="' + cls + '"><b>' + esc(e.name) + ' (' + esc(e.sym) + ') ' + label + '</b> &middot; ' + desc + when + (out ? '<div class="out">Paper: ' + out + '</div>' : '') + '</li>';
  }

  function render(d) {
    var s = d.summary || {};
    var tiles = [
      ['3x ADR today', s.threeXToday, true],
      ['3x ADR this week', s.threeXWeek, true],
      ['2x / 1x this week', (s.twoXWeek || 0) + ' / ' + (s.oneXWeek || 0), false],
      ['Live events', s.liveEvents, false],
      ['Events today', s.eventsToday, false],
      ['Scored EOD', s.scoredEod, false],
      ['Boot events', s.bootEvents, false],
    ];
    var th = '';
    for (var i = 0; i < tiles.length; i++) {
      th += '<div class="tile' + (tiles[i][2] && tiles[i][1] > 0 ? ' hot' : '') + '"><b>' + tiles[i][1] + '</b><span>' + tiles[i][0] + '</span></div>';
    }
    $('tiles').innerHTML = th;
    var mmh = '';
    for (var mq = 0; mq < d.symbols.length; mq++) mmh += mmRowHtml(d.symbols[mq], d.day);
    $('mmBody').innerHTML = mmh || '<tr><td class="sym">-</td><td class="off" colspan="6">No pairs selected.</td></tr>';
    var cards = '';
    for (var j = 0; j < d.symbols.length; j++) cards += cardHtml(d.symbols[j]);
    $('cards').innerHTML = cards || '<div class="banner ok">No pairs selected. Pick pairs on the weekly alerts page.</div>';

    var w = d.week || {};
    var wh = '<div class="sub" style="margin-bottom:4px">Week start ' + esc(fmtFull(w.start)) + ' &middot; live events only (boot and backfill touches are not counted)</div>';
    wh += '<table class="wk"><tr><th>Band</th><th>UP</th><th>DOWN</th><th>Total this week</th><th>All live</th></tr>';
    var bt = w.bandTouches || [];
    for (var b = 0; b < bt.length; b++) wh += '<tr><td>' + bt[b].m + 'x ADR</td><td>' + bt[b].up + '</td><td>' + bt[b].down + '</td><td>' + bt[b].total + '</td><td>' + bt[b].allTime + '</td></tr>';
    wh += '</table>';
    var tx = w.threeXByPair || [];
    var txHtml = tx.map(function (x) { return esc(x.e8) + ' ' + x.n + '/' + x.nAll; }).join(' &middot; ');
    wh += '<div class="meta" style="margin-top:6px"><span>3x ADR by pair (week/all): ' + (txHtml || '-') + '</span></div>';
    var ce = w.cycleEvents || {};
    wh += '<div class="meta"><span>Cycle events this week: peaks ' + (ce.newPeak || 0) + ' &middot; level reaches ' + (ce.cycleLevel || 0) + ' &middot; Level III + ADR ' + (ce.confluence || 0) + '</span></div>';
    wh += '<div class="sub" style="margin-top:8px">Paper outcomes on live events (all time, ADR units, no stops/costs):</div>';
    wh += '<div class="sub" style="margin-top:2px">Each average uses only events where that horizon has ended; n is all live events in the group.</div>';
    wh += '<table class="wk"><tr><th>Group</th><th>n</th><th>2h MFE/MAE</th><th>EOD MFE/MAE</th><th>1d MFE/MAE</th><th>3d MFE/MAE</th><th>Back open</th></tr>';
    var fo = (d.forward && d.forward.byBand) || [];
    for (var f = 0; f < fo.length; f++) {
      var r = fo[f];
      wh += '<tr><td>' + r.m + 'x ADR</td><td>' + r.n + '</td><td>' + sgn(r.mfe2hR, 2) + ' / ' + sgn(r.mae2hR, 2) + '</td><td>' + sgn(r.mfeEodR, 2) + ' / ' + sgn(r.maeEodR, 2) + '</td><td>' + sgn(r.mfe1dR, 2) + ' / ' + sgn(r.mae1dR, 2) + '</td><td>' + sgn(r.mfe3dR, 2) + ' / ' + sgn(r.mae3dR, 2) + '</td><td>' + pct(r.backToOpenPct) + '</td></tr>';
    }
    var ty = (d.forward && d.forward.byType) || [];
    var names = { adr_touch: 'ADR touch', new_peak: 'Peak formation', cycle_level: 'Cycle level', level3_confluence: 'Level III + ADR' };
    for (var y = 0; y < ty.length; y++) {
      var t = ty[y];
      wh += '<tr><td>' + esc(names[t.type] || t.type) + '</td><td>' + t.n + '</td><td>' + sgn(t.mfe2hR, 2) + ' / ' + sgn(t.mae2hR, 2) + '</td><td>' + sgn(t.mfeEodR, 2) + ' / ' + sgn(t.maeEodR, 2) + '</td><td>' + sgn(t.mfe1dR, 2) + ' / ' + sgn(t.mae1dR, 2) + '</td><td>' + sgn(t.mfe3dR, 2) + ' / ' + sgn(t.mae3dR, 2) + '</td><td>-</td></tr>';
    }
    wh += '</table>';
    $('weekPanel').innerHTML = wh;

    var ev = d.events || [];
    var ehtml = '';
    for (var k = 0; k < ev.length && k < 80; k++) ehtml += eventHtml(ev[k]);
    $('events').innerHTML = ehtml || '<li>No tracker events yet. Events are logged live from now on.</li>';

    var r = d.rules || {};
    $('rules').innerHTML = '<div style="font-size:12px;line-height:1.6">' +
      '<div><b>ADR ladder:</b> ' + esc(r.adr || '') + ' ' + esc(r.ladder || '') + '</div>' +
      '<div><b>Peak formation:</b> ' + esc(r.peak || '') + '</div>' +
      '<div><b>3-day cycle:</b> ' + esc(r.cycle || '') + ' ' + esc(r.confluence || '') + '</div>' +
      '<div><b>Paper log:</b> ' + esc(r.paper || '') + '</div></div>';

    var dp = d.lastRun ? etParts(d.lastRun) : null;
    $('checkInfo').textContent = 'last check ' + (d.lastRun ? fmtAgo(d.lastRun) + ' (' + fmtFull(d.lastRun) + ')' : 'not yet') + (dp ? ' · ' + dp.year + '-' + dp.month + '-' + dp.day : '');
    if (d.fatal) { $('fatalBanner').style.display = 'block'; $('fatalBanner').textContent = 'Feed error: ' + d.fatal; } else { $('fatalBanner').style.display = 'none'; }
    var errs = (d.errors || []);
    if (errs.length) { $('okBanner').style.display = 'block'; $('okBanner').textContent = 'Tracker pair errors: ' + errs.join(' | '); } else { $('okBanner').style.display = 'none'; }
  }

  function load() {
    fetch('/api/tracker', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function (e) { $('checkInfo').textContent = 'cannot reach the worker: ' + e; });
  }
  load();
  setInterval(load, 20000);
})();
</script>
<script>
${UI_FX_JS}
</script>
</body>
</html>`;
