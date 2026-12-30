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
import { THEME_CSS, shellTop, SHELL_JS, infoBtn, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";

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
<meta name="theme-color" content="#0D0B18">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 78 68'%3E%3Crect width='78' height='68' rx='11' fill='%23fff'/%3E%3Cpath d='M27.5 34.5L49.5 12 56 31 67 11.5' fill='none' stroke='%23f15a24' stroke-width='6.2'/%3E%3Cpath d='M70.5 5.2 70.7 13.6 63.3 9.4z' fill='%23f15a24'/%3E%3Cpath d='M21.5 58.5 46.5 28.5 56 52 69 27.5' fill='none' stroke='%232ba9e0' stroke-width='5.4'/%3E%3Cpath d='M72.5 21 72.5 29.4 65.5 25.6z' fill='%232ba9e0'/%3E%3Cpath d='M5.8 35h8l-1.6 15.3h-8z' fill='%230e2c5e'/%3E%3Cpath d='M14.4 22.9h4.4l-.2 7.3h-4.5z' fill='%23f15a24'/%3E%3Cpath d='M17.8 31.4h4.6l-1 8.9h-4.6z' fill='%232ba9e0'/%3E%3Cpath d='M25.5 24.5h9L33 39h-9z' fill='%23f15a24'/%3E%3Cpath d='M18 44.5h11l-3.2 19.5h-10.6z' fill='%230e2c5e'/%3E%3C/svg%3E">
<title>BTMMHACK - Peak Formations</title>
<style>
  .banner { border-radius:12px; padding:9px 11px; margin:8px 0; font-size:12.5px; }
  .banner.err { background:rgba(244,63,94,.14); border:1px solid rgba(244,63,94,.5); color:#FFC9D2; }
  .banner.ok { background:rgba(52,211,153,.12); border:1px solid rgba(52,211,153,.45); color:#C6F6E2; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(330px,1fr)); gap:12px; margin-top:10px; }
  @media (max-width: 430px) { .grid { grid-template-columns:1fr; } }
  .note { margin-top:6px; }
  .panel .sub { color:var(--dim); font-size:12px; }
  .meta { margin-top:5px; color:var(--dim); font-size:11.5px; display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; }
  .muted { color:var(--dim); }
  .hit { color:var(--good); font-weight:700; }
  .err { color:#FF9DB0; }
  /* This week: scoreboard (3 cycle tiles, band-touch bars, tap-for-more paper rows) */
  .wk-tiles { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; margin:12px 0 2px; }
  .wk-tile { background:var(--card2); border:1px solid var(--line2); border-radius:12px; padding:9px 6px 8px; text-align:center; min-width:0; }
  .wk-tile b { display:block; font-size:21px; font-weight:800; line-height:1.15; font-variant-numeric:tabular-nums; }
  .wk-tile span { display:block; margin-top:4px; font-size:8.8px; font-weight:800; letter-spacing:.4px; text-transform:uppercase; color:var(--dim); line-height:1.25; }
  .wk-sub { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:14px; font-size:9.3px; font-weight:800; letter-spacing:.5px; text-transform:uppercase; color:var(--dim); }
  .wk-leg { display:inline-flex; align-items:center; gap:5px; font-size:9.5px; font-weight:500; letter-spacing:0; text-transform:none; color:var(--dim); }
  .wk-leg i { display:inline-block; width:8px; height:6px; border-radius:2px; }
  .wk-leg .up { background:var(--a2); }
  .wk-leg .dn { background:var(--a1); }
  .wk-bands { margin-top:2px; }
  .brow { display:grid; grid-template-columns:66px minmax(44px,128px) auto 1fr; column-gap:8px; align-items:center; padding:6px 0; border-top:1px solid var(--line2); font-size:12px; }
  .brow .blab { white-space:nowrap; }
  .brow .btrack { display:block; width:100%; min-width:44px; }
  .brow .bbar { display:flex; height:8px; border-radius:999px; background:var(--line2); overflow:hidden; min-width:4px; }
  .brow .bbar i { display:block; height:100%; }
  .brow .bbar .up { background:var(--a2); }
  .brow .bbar .dn { background:var(--a1); }
  .brow .bupdn { font-size:10.5px; color:var(--dim); white-space:nowrap; font-variant-numeric:tabular-nums; }
  .brow .btot { font-size:13px; font-weight:800; text-align:right; font-variant-numeric:tabular-nums; }
  .wk-none { margin-top:8px; font-size:10.8px; color:var(--dim); }
  .wk-prhead { display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin-top:16px; }
  .wk-prhead b { font-size:13px; font-weight:800; }
  .wk-prhead span { font-size:10.5px; color:var(--dim); }
  .wk-prnote { margin:8px 0 6px; font-size:10.5px; color:var(--dim); }
  .prs { display:flex; flex-direction:column; gap:6px; margin-top:6px; }
  .wk-grp { margin-top:6px; font-size:9.3px; font-weight:800; letter-spacing:.5px; text-transform:uppercase; color:var(--dim); }
  .prs .wk-grp:first-child { margin-top:0; }
  details.pr { background:var(--card2); border:1px solid var(--line2); border-radius:12px; padding:10px 11px; }
  details.pr > summary, details.ev > summary { list-style:none; display:block; cursor:pointer; }
  details.pr > summary::-webkit-details-marker, details.ev > summary::-webkit-details-marker { display:none; }
  .pr-top { display:flex; align-items:center; gap:6px; }
  .pr-name { font-size:12.5px; font-weight:800; }
  .pr-n { margin-left:auto; font-size:11px; color:var(--dim); font-variant-numeric:tabular-nums; }
  .pchev { width:14px; height:14px; flex:none; color:var(--dim); transition:transform .15s; }
  details.pr[open] .pchev { transform:rotate(180deg); }
  .pr-2h { display:flex; align-items:baseline; flex-wrap:wrap; gap:2px 10px; margin-top:7px; font-size:11.3px; font-weight:700; font-variant-numeric:tabular-nums; }
  .pr-2h .h { font-size:9.8px; font-weight:800; color:var(--dim); }
  .pr-2h .g, .pr-more .g { color:#6EE7B7; }
  .pr-2h .r, .pr-more .r { color:#FF8FA3; }
  .pr-hint { margin-left:auto; font-size:9.8px; color:var(--dim2); font-weight:500; letter-spacing:.2px; }
  .pr-more { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; margin-top:9px; padding-top:8px; border-top:1px solid var(--line2); }
  .pr-more > div { background:var(--card); border:1px solid var(--line2); border-radius:9px; padding:6px 7px; min-width:0; }
  .pr-more span { display:block; font-size:9px; font-weight:800; letter-spacing:.4px; color:var(--dim); }
  .pr-more b { display:block; font-size:11px; font-weight:700; font-variant-numeric:tabular-nums; margin-top:2px; white-space:nowrap; }
  .pr-back { display:flex; align-items:baseline; gap:8px; margin-top:8px; padding-top:7px; border-top:1px solid var(--line2); font-size:11px; color:var(--dim); }
  .pr-back b { color:var(--txt); font-weight:700; font-variant-numeric:tabular-nums; }
  .pr-back i { margin-left:auto; font-style:normal; color:var(--dim2); }

  /* Event log: filter chips, ET day groups, compact rows that open on tap */
  .echips { display:flex; flex-wrap:wrap; gap:6px; margin:8px 0 2px; }
  .echip { border-radius:999px; padding:6px 10px; font-size:10.5px; font-weight:800; background:#221C3A; border:1px solid var(--line); color:var(--dim); cursor:pointer; line-height:1.2; }
  .echip.on { background:var(--a2); border-color:var(--a2); color:#06141E; }
  .eday { display:flex; align-items:center; gap:8px; margin:14px 0 7px; font-size:10.3px; }
  .eday b { font-weight:800; letter-spacing:.5px; color:var(--a2); white-space:nowrap; }
  .eday i { flex:1; height:1px; background:var(--line2); }
  .eday span { font-size:10px; color:var(--dim); white-space:nowrap; font-variant-numeric:tabular-nums; }
  .events { display:flex; flex-direction:column; gap:6px; }
  details.ev { background:var(--card); border:1px solid var(--line); border-left:3px solid var(--a2); border-radius:11px; padding:9px 10px; font-size:12px; }
  details.ev.peak { border-left-color:#B28DFF; }
  details.ev.level { border-left-color:var(--warn); }
  details.ev.conf { border-left-color:var(--bad); }
  .ev-h { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
  .ev-t { min-width:38px; font-size:10.3px; font-weight:700; color:var(--dim); font-variant-numeric:tabular-nums; }
  .badge { display:inline-block; padding:2px 6px; border-radius:6px; font-size:9px; font-weight:800; letter-spacing:.3px; line-height:1.35; white-space:nowrap; }
  .bsym { background:#1E3A8A; color:#DBEAFE; border:1px solid #3B82F6; }
  .badr { background:#113642; color:#A5F3FC; border:1px solid #22D3EE; }
  .bpeak { background:#302654; color:#DDD6FE; border:1px solid #8B5CF6; }
  .blevel { background:#40300E; color:#FDE68A; border:1px solid #FBBF24; }
  .bconf { background:#461624; color:#FECDD3; border:1px solid #F43F5E; }
  .ev-chev { margin-left:auto; width:14px; height:14px; flex:none; color:var(--dim); transition:transform .15s; }
  details.ev[open] .ev-chev { transform:rotate(90deg); }
  .ev-d { display:block; margin-top:5px; font-size:11.3px; line-height:1.4; color:var(--txt); }
  .ev-p { display:block; margin-top:3px; font-size:10.2px; line-height:1.4; color:var(--dim); font-variant-numeric:tabular-nums; }
  .ev-more { margin-top:8px; padding-top:7px; border-top:1px solid var(--line2); font-size:11.5px; color:var(--dim); line-height:1.5; }
  .ev-more b { color:var(--txt); font-weight:800; }
  .ev-more .ev-when { font-size:11px; margin:2px 0; }
  .nw { white-space:nowrap; }
  @media (max-width: 360px) {
    .brow { grid-template-columns:60px minmax(36px,128px) auto 1fr; column-gap:6px; }
    .brow .bupdn { font-size:9.8px; }
  }
  .mmwrap { overflow-x:auto; border-radius:10px; }
  table.mm { border-collapse:separate; border-spacing:2px; background:var(--card2); width:100%; min-width:660px; font-size:12px; font-variant-numeric:tabular-nums; }
  table.mm th { background:#E0B94A; color:#1A1305; font-weight:800; font-size:11px; padding:5px 5px; text-align:center; white-space:nowrap; border-radius:6px; }
  table.mm td { background:#2E2750; color:var(--txt); font-weight:700; padding:5px 5px; text-align:center; white-space:nowrap; }
  table.mm td.sym { background:#3B82F6; color:#fff; font-weight:800; text-align:left; }
  table.mm td.pfl { background:#16A34A; color:#fff; }
  table.mm td.pfh { background:#E23D5A; color:#fff; }
  table.mm td.off { background:#3B3358; color:var(--dim); }
  table.mm td.rt { background:#3F5FA0; color:#fff; }
  table.mm td.rt.hot { background:#38BDF8; color:#06121F; }
  table.mm td.over { background:#E23D5A; color:#fff; }
  table.mm td.lad { background:#3B3358; color:var(--txt); }
  table.mm td.lad.on { background:#2563EB; color:#fff; }
  table.mm td.lad.x3 { background:#E0B94A; color:#1A1305; font-weight:800; }
  .pcard { background:var(--card); border:1px solid var(--line); border-radius:18px; padding:12px; display:flex; flex-direction:column; gap:10px; color:var(--txt); }
  .pcard.warn { border-color:rgba(251,191,36,.6); }
  .pc-head { background:var(--card2); border:1px solid var(--line); border-radius:14px; padding:12px 13px; }
  .pc-top { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
  .pc-sym { font-size:25px; font-weight:800; letter-spacing:.4px; line-height:1.1; }
  .pc-sym small { display:block; font-size:11px; color:var(--dim); font-weight:600; letter-spacing:.3px; margin-top:3px; }
  .pc-px { text-align:right; }
  .pc-px b { display:block; font-size:25px; font-weight:800; line-height:1.1; font-variant-numeric:tabular-nums; }
  .pc-chg { font-size:13px; font-weight:700; margin-top:3px; font-variant-numeric:tabular-nums; }
  .pc-chg.up { color:var(--good); }
  .pc-chg.dn { color:#FF8FA3; }
  .pc-chg.flat { color:var(--dim); }
  .pc-div { border-top:1px solid var(--line); margin:11px 0 8px; }
  .pc-kv { display:flex; justify-content:space-between; gap:8px; font-size:13px; margin-top:3px; flex-wrap:wrap; color:var(--dim); }
  .pc-kv b { color:var(--txt); font-weight:700; font-variant-numeric:tabular-nums; }
  .pc-cycle { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; border-radius:14px; padding:9px 11px; background:rgba(52,211,153,.10); border:1px solid rgba(52,211,153,.5); }
  .pc-cycle.down { background:rgba(244,63,94,.10); border-color:rgba(244,63,94,.5); }
  .pc-cycle.none { background:var(--card2); border-color:var(--line); }
  .pc-pill { display:inline-flex; align-items:center; gap:7px; border-radius:999px; padding:6px 12px; font-size:12px; font-weight:800; letter-spacing:.4px; color:#7FF0B0; background:rgba(52,211,153,.14); border:1px solid rgba(52,211,153,.6); }
  .pc-cycle.down .pc-pill { color:#FFB1BF; background:rgba(244,63,94,.14); border-color:rgba(244,63,94,.6); }
  .pc-cycle.none .pc-pill { color:var(--dim); background:var(--card2); border-color:var(--line); }
  .pc-dot { width:8px; height:8px; border-radius:50%; background:var(--good); box-shadow:0 0 7px var(--good); display:inline-block; flex:none; }
  .pc-cycle.down .pc-dot { background:#FF6B81; box-shadow:0 0 7px #FF6B81; }
  .pc-cycle.none .pc-dot { background:#6B6390; box-shadow:none; }
  .pc-bias { border-radius:999px; padding:4px 10px; font-size:10px; font-weight:700; letter-spacing:.5px; color:var(--dim); background:var(--card2); border:1px solid var(--line); white-space:nowrap; }
  .pc-warn { margin:-4px 2px 0; font-size:11px; color:var(--warn); }
  .pc-card { background:var(--card2); border:1px solid var(--line); border-radius:14px; padding:12px 13px; }
  .pc-title { font-size:11.5px; font-weight:800; letter-spacing:.7px; margin-bottom:8px; color:var(--dim); }
  .pc-hl { display:flex; justify-content:space-between; gap:8px; }
  .pc-hl div { flex:1 1 0; min-width:0; }
  .pc-hl div:nth-child(2) { text-align:center; }
  .pc-hl div:nth-child(3) { text-align:right; }
  .pc-hl span { display:block; font-size:11px; color:var(--dim); }
  .pc-hl b { display:block; font-size:14px; font-weight:700; font-variant-numeric:tabular-nums; margin-top:1px; }
  .pc-bar { position:relative; height:8px; border-radius:999px; background:#2A2444; margin:18px 0 0; }
  .pc-bar i { position:absolute; left:0; top:0; bottom:0; border-radius:999px; background:linear-gradient(90deg,var(--a1),var(--a2)); }
  .pc-tick { position:absolute; top:-5px; width:2px; height:9px; margin-left:-1px; background:var(--dim); border-radius:1px; }
  .pc-mark { position:absolute; top:-6px; bottom:-6px; border-left:1px dashed var(--dim); opacity:.85; }
  .pc-knob { position:absolute; top:50%; width:16px; height:16px; margin:-8px 0 0 -8px; border-radius:50%; background:var(--card); border:3px solid var(--a2); box-shadow:0 0 9px var(--a2); }
  .pc-marks { position:relative; height:14px; margin-top:4px; }
  .pc-marks span { position:absolute; top:0; font-size:10px; color:var(--dim); white-space:nowrap; }
  .pc-used { text-align:center; margin-top:6px; }
  .pc-used b { display:block; font-size:14px; font-weight:800; color:var(--good); }
  .pc-used.over b { color:var(--warn); }
  .pc-used span { display:block; font-size:12px; color:var(--dim); margin-top:1px; font-variant-numeric:tabular-nums; }
  .pc-peak { text-align:center; font-size:12px; color:var(--dim); margin-top:9px; }
  table.pc-tbl { width:100%; border-collapse:separate; border-spacing:0 4px; margin-top:0; font-size:13px; font-variant-numeric:tabular-nums; }
  table.pc-tbl th { text-align:right; background:transparent; color:var(--dim); font-weight:700; font-size:10px; letter-spacing:.3px; padding:4px 8px; text-transform:uppercase; }
  table.pc-tbl th:first-child { text-align:left; }
  table.pc-tbl td { background:#221C3A; padding:9px 8px; text-align:right; white-space:nowrap; color:var(--txt); font-weight:700; border-top:0; }
  table.pc-tbl td:first-child { text-align:left; border-radius:8px 0 0 8px; }
  table.pc-tbl td:last-child { border-radius:0 8px 8px 0; }
  table.pc-tbl td.band { font-weight:800; }
  table.pc-tbl .tp { color:var(--dim); font-weight:500; }
  table.pc-tbl td.hit { color:var(--good); }
  table.pc-tbl tr.m3 td { background:rgba(251,191,36,.14); color:var(--warn); }
  table.pc-tbl tr.m3 .tp { color:var(--warn); }
  .pc-next { margin-top:8px; background:rgba(34,211,238,.07); border:1px solid rgba(59,130,246,.4); border-radius:12px; padding:10px 11px; }
  .pc-next-row { display:flex; gap:8px; align-items:flex-start; }
  .pc-ico { flex:none; margin-top:2px; }
  .pc-ico circle { stroke:var(--a2); }
  .pc-next-row b { font-weight:800; }
  .pc-next .away { color:var(--dim); font-weight:500; }
  .pc-next .pc-lvls { font-size:12px; color:var(--dim); margin-top:3px; }
  .pc-err { color:#FF9DB0; font-size:11px; }
  @media (max-width: 430px) {
    table.pc-tbl { font-size:12px; }
    table.pc-tbl th { font-size:9px; letter-spacing:0; padding:4px 5px; }
    table.pc-tbl td { padding:8px 5px; }
    table.pc-tbl .tp { font-size:10px; }
  }
  @media (max-width: 360px) {
    table.pc-tbl { font-size:11px; }
    table.pc-tbl td { padding:7px 4px; }
    table.pc-tbl .pu { display:none; }
  }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="tracker">
<div class="shell">${shellTop("tracker")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("tracker")}
      <h1>Peak Formations</h1>
      <div class="sub">ADR ladder and the 3-day cycle for each pair. Paper only, no orders.<br>Live prices from E8. Checked every 2 minutes. All times are ET.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span class="live" id="checkInfo">loading...</span>
    </div>
  </div>
  <div id="fatalBanner" class="banner err" style="display:none"></div>
  <div id="okBanner" class="banner err" style="display:none"></div>
  <div class="tiles" id="tiles"></div>
  <div class="note" id="moreStats"></div>

  <h2>Market Maker dashboard ${infoBtn("mm", "Market Maker dashboard")}</h2>
  <div class="panel" style="padding:6px">
    <div class="mmwrap"><table class="mm"><thead><tr><th>SYMBOL</th><th>PF H/L</th><th>STATUS</th><th>REAL TIME</th><th>ADR PIPS</th><th>DR</th><th>3x ADR LADDER</th></tr></thead><tbody id="mmBody"></tbody></table></div>
  </div>

  <h2>Pairs: ADR ladder and 3-day cycle</h2>
  <div class="grid" id="cards"></div>

  <h2>This week (ET) ${infoBtn("week", "This week")}</h2>
  <div class="panel" id="weekPanel">loading...</div>

  <h2>Events and paper log</h2>
  <div class="echips" id="evChips"></div>
  <div class="events" id="events"></div>

  <h2>Rules used ${infoBtn("rules", "Rules used")}</h2>

  ${stepNextCard("tracker")}
  ${infoPanel("what", "What this means", "<ul><li><b>ADR(14)</b>: the average daily range over the last 14 full days.</li><li><b>x ADR</b>: how far price moved, in ADR units. 1.0x = one full ADR.</li><li><b>ADR ladder</b>: levels at 0.5, 1, 1.5, 2, 2.5 and 3 times ADR. They sit above and below the day open.</li><li><b>PFH / PFL</b>: a peak formation high or low. Price closed back from a 5-day extreme. The 3-day cycle starts there.</li><li><b>Level I / II / III</b>: 0.5x, 1.0x and 1.5x ADR from the peak, in the cycle direction.</li><li><b>MFE / MAE</b>: the best and worst move after an event, in ADR units.</li><li><b>Paper only</b>: the tracker logs events and results. It never places orders. This is not financial advice.</li></ul>")}
  ${infoPanel("mm", "Market Maker dashboard", "<p>One row for each pair. <b>PF H/L</b> = the peak formation high or low and the days since the peak (0 = today). Green = PFL, red = PFH. <b>STATUS</b> and <b>REAL TIME</b> are in ADR units. Red <b>DR</b> = today's range is above ADR(14). <b>3x ADR LADDER</b> = the furthest ADR band touched today.</p><p>Colours follow the Market Maker Dashboard by G Labs (MQL5 product 58535). StopHunt and RSI are not shown. Paper data only.</p>")}
  ${infoPanel("week", "This week", "<p>The tiles count cycle events this week: peaks, level reaches and Level III + ADR hits. Band touches show how many times each ADR band was touched this week, split into up and down.</p><p>Paper results have one row for each group. Tap a row to see EOD, 1D, 3D and back to open. Best + = MFE (the best move after the event). Worst - = MAE (the worst move against it). Values are in ADR units (1.0 = one full ADR) and have no stops or costs. Each average uses only events where that time has ended. n = all live events in the group. Empty groups are hidden.</p><p>This week counts live events only. Boot and backfill touches do not count.</p><p>Events and paper log: the filter chips pick one event type. Rows are grouped by ET day. Tap a row for the full text. Boot and backfill events show in the log but do not count in the week numbers.</p>")}
  ${infoPanel("rules", "Rules used", "")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  'use strict';
  var TM = [0.5, 1, 3];
  var TYPE_NAMES = { adr_touch: 'ADR touch', new_peak: 'Peak formation', cycle_level: 'Cycle level', level3_confluence: 'Level III + ADR' };
  var CHIP_TYPES = [['adr_touch', 'ADR touch'], ['new_peak', 'Peak'], ['cycle_level', 'Cycle level'], ['level3_confluence', 'Level III + ADR']];
  var state = { filter: 'all', last: null, evOpen: {}, prOpen: {} };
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
    html += '<div class="pc-card"><div class="pc-title">TODAY&#39;S RANGE VS ADR</div>';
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
    html += '<div class="pc-card"><div class="pc-title">TARGETS</div>';
    html += '<table class="pc-tbl"><tr><th>BAND</th><th>DOWN TARGET (PIPS)</th><th>UP TARGET (PIPS)</th></tr>';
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
        html += '<div class="pc-lvls">Levels: ' + activeTxt + ' &rarr; Level ' + esc(c.nextLevel.label) + ' [Next]</div>';
      } else {
        html += '<div><b>NEXT TARGET:</b> all cycle levels reached</div>';
        html += '<div class="pc-lvls">Levels: ' + activeTxt + '</div>';
      }
    } else {
      html += '<div><b>NEXT TARGET:</b> waiting for a confirmed peak formation</div>';
      html += '<div class="pc-lvls">Levels show after a new 5-day extreme, a 0.35x ADR close and the EMA50.</div>';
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
  function paperParts(e, withR) {
    var R = withR ? ' R' : '';
    var parts = [];
    if (e.done1h && (e.mfe1hR != null || e.mae1hR != null)) parts.push('1h ' + sgn(e.mfe1hR, 2) + '/' + sgn(e.mae1hR, 2) + R);
    if (e.done2h && (e.mfe2hR != null || e.mae2hR != null)) parts.push('2h ' + sgn(e.mfe2hR, 2) + '/' + sgn(e.mae2hR, 2) + R);
    if (e.doneEod && (e.mfeEodR != null || e.maeEodR != null)) parts.push('EOD ' + sgn(e.mfeEodR, 2) + '/' + sgn(e.maeEodR, 2) + R);
    if (e.doneD1 && (e.mfe1dR != null || e.mae1dR != null)) parts.push('1d ' + sgn(e.mfe1dR, 2) + '/' + sgn(e.mae1dR, 2));
    if (e.doneD3 && (e.mfe3dR != null || e.mae3dR != null)) parts.push('3d ' + sgn(e.mfe3dR, 2) + '/' + sgn(e.mae3dR, 2));
    if (e.type === 'adr_touch' && e.doneEod && e.backToOpen != null) parts.push('back to open ' + (e.backToOpen ? 'yes' : 'no'));
    if (e.nextLevelMult != null) parts.push('next ' + e.nextLevelMult + 'x hit ' + fmtTime(e.nextLevelTs));
    return parts;
  }
  // One nowrap span per part: the line wraps only between parts, never inside one.
  function paperJoin(parts) { return '<span class="nw">' + parts.join('</span> &middot; <span class="nw">') + '</span>'; }
  // Full paper text (tap a row to see it): 1h / 2h / EOD carry " R".
  function outText(e) {
    var parts = paperParts(e, true);
    return parts.length ? paperJoin(parts) : 'results pending';
  }
  // Short paper line for the compact row: one "R" at the front.
  function paperLine(e) {
    var parts = paperParts(e, false);
    return parts.length ? 'Paper R: ' + paperJoin(parts) : 'Paper: results pending';
  }
  function evRoman(lv) { return lv === 1 ? 'I' : lv === 2 ? 'II' : 'III'; }
  function evKind(e) { return e.type === 'adr_touch' ? 'adr' : e.type === 'new_peak' ? 'peak' : e.type === 'cycle_level' ? 'level' : 'conf'; }
  function evBadge(e) {
    if (e.type === 'adr_touch') return e.mult + 'x ADR ' + e.side;
    if (e.type === 'new_peak') return e.peakLabel + ' PEAK';
    if (e.type === 'cycle_level') return 'CYCLE LEVEL ' + evRoman(e.level);
    return 'LEVEL III + ADR';
  }
  function evLabel(e) {
    if (e.type === 'adr_touch') return e.mult + 'x ADR ' + e.side + ' touched';
    if (e.type === 'new_peak') return e.peakLabel + ' confirmed (' + e.cycleDir + ' cycle)';
    if (e.type === 'cycle_level') return 'Cycle Level ' + evRoman(e.level) + ' reached';
    return 'Level III + ADR hit';
  }
  function evDesc(e) {
    if (e.type === 'adr_touch') {
      return 'Band ' + num(e.band, e.prec) + ' &middot; price ' + num(e.price, e.prec) + ' &middot; ADR ' + (e.adrPips == null ? '-' : Math.round(e.adrPips) + ' pips') + ' &middot; fade ' + (e.dir === -1 ? 'sell' : 'buy') + (e.session ? ' &middot; ' + esc(e.session) : '');
    }
    if (e.type === 'new_peak') {
      return 'Peak ' + num(e.peakPrice, e.prec) + ' &middot; confirm close ' + num(e.price, e.prec) + ' &middot; paper ' + (e.dir === -1 ? 'sell' : 'buy');
    }
    if (e.type === 'cycle_level') {
      return e.cycleDir + ' cycle from ' + e.peakLabel + ' ' + num(e.peakPrice, e.prec) + ' &middot; price ' + num(e.price, e.prec) + ' &middot; paper ' + (e.dir === -1 ? 'sell' : 'buy');
    }
    return 'Touched 1.5x ' + e.side + ' band ' + num(e.band, e.prec) + ' &middot; cycle ' + e.cycleDir + ' at Level III &middot; check M/W or H&amp;S';
  }
  function etDay(ts) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: ET, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(ts * 1000));
    var o = {};
    for (var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    var q = new Intl.DateTimeFormat('en-US', { timeZone: ET, month: 'short', day: '2-digit' }).formatToParts(new Date(ts * 1000));
    var m = {};
    for (var j = 0; j < q.length; j++) m[q[j].type] = q[j].value;
    return { key: o.year + '-' + o.month + '-' + o.day, label: (o.weekday + ' ' + m.month + ' ' + m.day).toUpperCase() };
  }
  function openMap(sel, attr) {
    var o = {}, els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) { var k = els[i].getAttribute(attr); if (k) o[k] = true; }
    return o;
  }
  // Compact event row: time + badges, one sentence, one paper line. Tap = full text.
  function eventHtml(e) {
    var kind = evKind(e);
    var badge = e.type === 'adr_touch' ? 'badr' : e.type === 'new_peak' ? 'bpeak' : e.type === 'cycle_level' ? 'blevel' : 'bconf';
    var id = e.id || (e.type + '|' + e.ts + '|' + e.sym);
    var open = state.evOpen && state.evOpen[id] ? ' open' : '';
    var when = fmtFull(e.ts) + (e.weekday ? ' &middot; ' + esc(e.weekday) : '') + (e.boot ? ' &middot; boot (no push)' : e.backfill ? ' &middot; backfill (no push)' : '');
    return '<details class="ev ' + kind + '" data-id="' + esc(id) + '"' + open + '><summary>' +
      '<span class="ev-h"><span class="ev-t">' + esc(fmtTime(e.ts).replace(' ET', '')) + '</span>' +
      '<span class="badge bsym">' + esc(e.sym) + '</span><span class="badge ' + badge + '">' + esc(evBadge(e)) + '</span>' +
      '<svg class="ev-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></span>' +
      '<span class="ev-d">' + evDesc(e) + '</span><span class="ev-p">' + paperLine(e) + '</span></summary>' +
      '<div class="ev-more"><b>' + esc(e.name) + ' (' + esc(e.sym) + ') ' + esc(evLabel(e)) + '</b>' +
      '<div class="ev-when">' + when + '</div><div>Paper: ' + outText(e) + '</div></div></details>';
  }
  function renderEvents() {
    var d = state.last || {};
    var ev = d.events || [];
    state.evOpen = openMap('#events details.ev[open]', 'data-id');
    var cnt = { all: ev.length };
    for (var i = 0; i < ev.length; i++) cnt[ev[i].type] = (cnt[ev[i].type] || 0) + 1;
    if (state.filter !== 'all' && !cnt[state.filter]) state.filter = 'all';
    var ch = '<button type="button" class="echip' + (state.filter === 'all' ? ' on' : '') + '" data-f="all">All ' + cnt.all + '</button>';
    for (var c = 0; c < CHIP_TYPES.length; c++) {
      var cn = cnt[CHIP_TYPES[c][0]] || 0;
      if (!cn) continue;
      ch += '<button type="button" class="echip' + (state.filter === CHIP_TYPES[c][0] ? ' on' : '') + '" data-f="' + CHIP_TYPES[c][0] + '">' + CHIP_TYPES[c][1] + ' ' + cn + '</button>';
    }
    $('evChips').innerHTML = ev.length ? ch : '';
    var days = [];
    for (var k = 0; k < ev.length; k++) {
      var e = ev[k];
      if (state.filter !== 'all' && e.type !== state.filter) continue;
      var dk = etDay(e.ts);
      var last = days.length ? days[days.length - 1] : null;
      if (!last || last.key !== dk.key) { last = { key: dk.key, label: dk.label, n: 0, html: '' }; days.push(last); }
      last.n++;
      last.html += eventHtml(e);
    }
    var html = '';
    for (var g = 0; g < days.length; g++) {
      html += '<div class="eday"><b>' + esc(days[g].label) + '</b><i></i><span>' + days[g].n + (days[g].n === 1 ? ' event' : ' events') + '</span></div>' + days[g].html;
    }
    $('events').innerHTML = html || '<div class="note">No tracker events yet. Events are logged live from now on.</div>';
  }
  function listAnd(arr) {
    if (!arr.length) return '';
    if (arr.length === 1) return arr[0];
    return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  }
  function fsw(v) { return v == null || !isFinite(v) ? '-' : '-' + Math.abs(v).toFixed(2); }
  function prRow(key, name, r) {
    var open = state.prOpen && state.prOpen[key] ? ' open' : '';
    var h = '<details class="pr" data-g="' + esc(key) + '"' + open + '><summary>' +
      '<span class="pr-top"><span class="pr-name">' + esc(name) + '</span><span class="pr-n">n ' + r.n + '</span>' +
      '<svg class="pchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></span>' +
      '<span class="pr-2h"><span class="h">2H</span><span class="g">best ' + sgn(r.mfe2hR, 2) + '</span><span class="r">worst ' + fsw(r.mae2hR) + '</span><span class="pr-hint">EOD &middot; 1D &middot; 3D</span></span></summary>' +
      '<div class="pr-more">';
    var hs = [['EOD', r.mfeEodR, r.maeEodR], ['1D', r.mfe1dR, r.mae1dR], ['3D', r.mfe3dR, r.mae3dR]];
    for (var i = 0; i < hs.length; i++) {
      h += '<div><span>' + hs[i][0] + '</span><b class="g">best ' + sgn(hs[i][1], 2) + '</b><b class="r">worst ' + fsw(hs[i][2]) + '</b></div>';
    }
    h += '</div>';
    if (r.backToOpenPct != null) h += '<div class="pr-back"><span>Back to open</span><b>' + pct(r.backToOpenPct) + '</b><i>n ' + (r.nBackToOpen || 0) + '</i></div>';
    return h + '</details>';
  }
  // Scoreboard: cycle tiles, band-touch bars, tap-for-more paper rows.
  function weekHtml(d) {
    var w = d.week || {};
    var bt = w.bandTouches || [];
    var ce = w.cycleEvents || {};
    var h = '<div class="sub">Week start ' + esc(fmtFull(w.start)) + '.</div>';
    h += '<div class="wk-tiles"><div class="wk-tile"><b>' + (ce.newPeak || 0) + '</b><span>Peaks</span></div>' +
      '<div class="wk-tile"><b>' + (ce.cycleLevel || 0) + '</b><span>Level reaches</span></div>' +
      '<div class="wk-tile"><b>' + (ce.confluence || 0) + '</b><span>Level III + ADR</span></div></div>';
    h += '<div class="wk-sub">Band touches this week<span class="wk-leg"><i class="up"></i>up<i class="dn"></i>down</span></div>';
    var maxT = 0, empties = [], rows = '';
    for (var i = 0; i < bt.length; i++) if (bt[i].total > maxT) maxT = bt[i].total;
    for (var j = bt.length - 1; j >= 0; j--) if (!bt[j].total) empties.push(bt[j].m + 'x');
    for (var k = 0; k < bt.length; k++) {
      var r = bt[k];
      if (!r.total) continue;
      var bw = Math.max(5, Math.round(r.total / maxT * 100));
      var uw = Math.round(r.up / r.total * 100);
      rows += '<div class="brow"><span class="blab">' + r.m + 'x ADR</span>' +
        '<span class="btrack"><span class="bbar" style="width:' + bw + '%">' +
        (r.up ? '<i class="up" style="width:' + uw + '%"></i>' : '') +
        (r.down ? '<i class="dn" style="width:' + (100 - uw) + '%"></i>' : '') +
        '</span></span><span class="bupdn">' + r.up + ' up &middot; ' + r.down + ' down</span><b class="btot">' + r.total + '</b></div>';
    }
    if (rows) h += '<div class="wk-bands">' + rows + '</div>';
    if (empties.length) h += '<div class="wk-none">' + (bt.length && empties.length === bt.length ? 'No band touches this week.' : esc(listAnd(empties)) + ' ADR: none this week.') + '</div>';
    h += '<div class="wk-prhead"><b>Paper results</b><span>tap a row for more</span></div>';
    h += '<div class="wk-prnote">Live events, all time. Best + = MFE, worst - = MAE, in ADR. Empty groups are hidden.</div>';
    var byBand = (d.forward && d.forward.byBand) || [];
    var byType = (d.forward && d.forward.byType) || [];
    var bRows = '', tRows = '';
    for (var m = 0; m < byBand.length; m++) if (byBand[m].n) bRows += prRow('band:' + byBand[m].m, byBand[m].m + 'x ADR', byBand[m]);
    for (var n = 0; n < byType.length; n++) if (byType[n].n) tRows += prRow('type:' + byType[n].type, TYPE_NAMES[byType[n].type] || byType[n].type, byType[n]);
    h += '<div class="prs">';
    if (bRows) h += '<div class="wk-grp">By band</div>' + bRows;
    if (tRows) h += '<div class="wk-grp">By event type</div>' + tRows;
    if (!bRows && !tRows) h += '<div class="note">No live events yet. Paper results show after the first live event.</div>';
    return h + '</div>';
  }

  function render(d) {
    var s = d.summary || {};
    // Today's range vs ADR(14) for the pairs that have data now (same math as the cards below).
    var usedX = [];
    for (var u = 0; u < (d.symbols || []).length; u++) {
      var su = d.symbols[u];
      if (su && !su.empty && su.adr && su.high != null && su.low != null) {
        var ux = (su.high - su.low) / su.adr;
        if (isFinite(ux)) usedX.push(ux);
      }
    }
    var over1 = 0, sumX = 0;
    for (var v = 0; v < usedX.length; v++) { sumX += usedX[v]; if (usedX[v] >= 1) over1++; }
    var avgX = usedX.length ? sumX / usedX.length : null;
    var th = '';
    th += uiTile({ label: 'Pairs at 1x+ ADR', value: usedX.length ? over1 + ' of ' + usedX.length : '-', sub: 'today, range vs ADR(14)', pct: usedX.length ? Math.round(over1 / usedX.length * 100) : undefined, pctLabel: usedX.length ? over1 + '/' + usedX.length : undefined });
    th += uiTile({ label: 'Avg ADR used', value: avgX == null ? '-' : avgX.toFixed(2) + 'x', sub: 'today' });
    th += uiTile({ label: '3x ADR today', value: s.threeXToday, sub: 'this week: ' + s.threeXWeek });
    th += uiTile({ label: 'Events today', value: s.eventsToday, sub: 'live ' + s.liveEvents + ' | scored ' + s.scoredEod });
    $('tiles').innerHTML = th;
    $('moreStats').innerHTML = '2x / 1x ADR this week: ' + (s.twoXWeek || 0) + ' / ' + (s.oneXWeek || 0) + ' &middot; Boot events: ' + s.bootEvents;
    var mmh = '';
    for (var mq = 0; mq < d.symbols.length; mq++) mmh += mmRowHtml(d.symbols[mq], d.day);
    $('mmBody').innerHTML = mmh || '<tr><td class="sym">-</td><td class="off" colspan="6">No pairs selected.</td></tr>';
    var cards = '';
    for (var j = 0; j < d.symbols.length; j++) cards += cardHtml(d.symbols[j]);
    $('cards').innerHTML = cards || '<div class="banner ok">No pairs selected. Pick pairs on the Home page.</div>';

    state.prOpen = openMap('#weekPanel details.pr[open]', 'data-g');
    $('weekPanel').innerHTML = weekHtml(d);
    state.last = d;
    renderEvents();

    var r = d.rules || {};
    $('info-rules').innerHTML = '<div style="font-size:12px;line-height:1.6">' +
      '<div><b>ADR ladder:</b> ' + esc(r.adr || '') + ' ' + esc(r.ladder || '') + '</div>' +
      '<div><b>Peak formation:</b> ' + esc(r.peak || '') + '</div>' +
      '<div><b>3-day cycle:</b> ' + esc(r.cycle || '') + ' ' + esc(r.confluence || '') + '</div>' +
      '<div><b>Paper log:</b> ' + esc(r.paper || '') + '</div></div>';

    $('checkInfo').textContent = 'Updated ' + (d.lastRun ? fmtAgo(d.lastRun) + ' (' + fmtFull(d.lastRun) + ')' : 'not yet');
    if (d.fatal) { $('fatalBanner').style.display = 'block'; $('fatalBanner').textContent = 'Feed error: ' + d.fatal; } else { $('fatalBanner').style.display = 'none'; }
    var errs = (d.errors || []);
    if (errs.length) { $('okBanner').style.display = 'block'; $('okBanner').textContent = 'Tracker pair errors: ' + errs.join(' | '); } else { $('okBanner').style.display = 'none'; }
  }

  $('evChips').addEventListener('click', function (e) {
    var t = e.target;
    var b = t && t.closest ? t.closest('[data-f]') : null;
    if (!b) return;
    state.filter = b.getAttribute('data-f') || 'all';
    renderEvents();
  });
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
