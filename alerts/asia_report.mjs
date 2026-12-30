// BTMMHACK daily Asia bias report (research only, no orders, not financial advice).
//
// Once a day at 03:30 America/New_York (Eastern Time; 08:30 UTC in winter,
// 07:30 UTC in summer), after the Asia range (00:00-07:00 UTC) is complete, the
// phone server builds a report for the selected pairs from the 5-minute range
// data of the internal day chart (st.charts, also used by the box sweep alerts;
//   - Asia high, low, mid (50 %), range in pips, last close;
//   - the 25-pip anomaly: price goes 25 pips or more beyond the Asia high and
//     then returns to the Asia high (first / second leg of the M structure);
//   - a rule score 0-10 for the selling-bias template from the 219 @BTMMHACK
//     screenshots (btmm_desk/out/yt/yt_patterns_report.md) and a rule guess of
//     the structure (TYP1, TYP2, TYP3, 22, trap, range, breakout, breakdown);
//   - when GEMINI_API_KEY is set, the desk's Gemini analyst reviews the brief
//     and gives the final score (0-10), bias, structure and setup. If the call
//     fails or the key is missing, the rule values stay (source "rule").
// The report is saved in KV key asia_report (history: last 14 days) and one
// push opens the /asia page.
//
// Time zone default: America/New_York (Eastern Time). Override with BTMM_ASIA_TZ / BTMM_ASIA_TIME
// ("HH:MM") in the phone env file.
//
// Local backup: when the Gemini call fails with a quota error (HTTP 429 with
// quota text) one local call runs (Qwen3.5-0.8B on llama-server, see
// local_ai.mjs; memory guard). If it fails too, the rule values stay.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";
import { THEME_CSS, shellTop, SHELL_JS, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";
import { buildTrackerStatus } from "./adr_tracker.mjs";
import { runLocalJob, noteGeminiOk, noteGeminiFail, isGeminiQuotaError, geminiDayCapped, readAiState, GEMINI_DAY_CAP, localModelLabel } from "./local_ai.mjs";
import { readKillSwitch, KILL_AI_ERR } from "./kill_switch.mjs";

export const ASIA_V = 1;
export const ASIA_REPORT_KEY = "asia_report";
export const ASIA_DONE_KEY = "asia_report_done"; // local day of the last scheduled run
export const ASIA_ALERTS_OFF_KEY = "alerts_off";
export const ASIA_DEFAULT_TZ = "America/New_York";
export const ASIA_DEFAULT_TIME = "03:30";
export const ASIA_TEMPLATE_MIN_PIPS = 25;
export const ASIA_RANGE_FRAC = 0.25; // non-FX anomaly threshold = 25 % of the Asia range
export const ASIA_MIN_COVERAGE = 0.8; // fewer Asia bars than this share -> partial, not scored
export const ASIA_QUICK_RETURN_BARS = 8; // 40 min on 5m bars
export const ASIA_HISTORY_MAX = 14;
export const ASIA_GRADE_KEY = "asia_grade_done"; // local day of the last graded report
export const ASIA_GRADE_DEFAULT_TIME = "15:00"; // 15:00 ET, after the New York session (20:00 UTC in winter)
export const ASIA_PUSH_DEFAULT_MODE = "signal"; // "signal": push only on SELL/WATCH; "always": every day
export const ASIA_PUSH_SIGNAL = ["SELL", "WATCH"];
export const GEMINI_MODEL_DEFAULT = "gemini-3.5-flash-lite";
export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

const DAY = 86400;
const M5 = 300;
const ASIA_END_SEC = 7 * 3600; // 07:00 UTC: Asia range box closes
const STRUCTURES = ["TYP1", "TYP2", "TYP3", "22", "trap", "range", "breakout", "breakdown", "other"];
const BIASES = ["SELL", "WATCH", "NEUTRAL", "BUY"];

// ---------- time helpers ----------

export function parseClock(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s == null ? "" : s).trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return null;
  return h * 60 + mi;
}

// Local calendar day ("YYYY-MM-DD") and minutes after local midnight of nowSec in tz.
export function localDayMinutes(nowSec, tz) {
  const zone = tz || ASIA_DEFAULT_TZ;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(nowSec * 1000));
  const get = (t) => {
    const p = parts.find((x) => x.type === t);
    return p ? p.value : "";
  };
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    day: get("year") + "-" + get("month") + "-" + get("day"),
    minutes: hour * 60 + minute,
    hhmm: String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0"),
  };
}

// True when the daily report is due: local clock is at/after the report time
// and no report has been saved for this local day yet.
export function asiaReportDue(nowSec, opts = {}) {
  const at = parseClock(opts.at == null ? ASIA_DEFAULT_TIME : opts.at);
  if (at == null) return false;
  const loc = localDayMinutes(nowSec, opts.tz || ASIA_DEFAULT_TZ);
  if (opts.lastDay && opts.lastDay === loc.day) return false;
  return loc.minutes >= at;
}

export function dateOf(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

const FIAT = ["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF"];

// FX pair (two fiat currencies, e.g. GBPUSD, GBPJPY) -> the template's 25 pips.
// Indices, WTI, BTCUSD and metals -> the threshold scales with the range.
export function isFxSymbol(sym) {
  const s = String(sym == null ? "" : sym).toUpperCase();
  if (!/^[A-Z]{6}$/.test(s)) return false;
  return FIAT.indexOf(s.slice(0, 3)) >= 0 && FIAT.indexOf(s.slice(3)) >= 0;
}

// Min move beyond the Asia high/low that counts as the anomaly, in pips:
// FX = 25 pips; indices, WTI, BTC = 25 % of the Asia range (min 0.25 pips).
export function anomalyMinPips(sym, rangePips) {
  if (isFxSymbol(sym)) return ASIA_TEMPLATE_MIN_PIPS;
  const r = Number(rangePips);
  const v = Number.isFinite(r) && r > 0 ? Math.round(ASIA_RANGE_FRAC * r * 10) / 10 : 0;
  return Math.max(0.25, v);
}

// Asia report runs on trading days only (UTC Mon-Fri: the Asia range opens Sunday evening UTC).
export function tradingDayUtc(nowSec) {
  const d = new Date(nowSec * 1000).getUTCDay();
  return d !== 0 && d !== 6;
}

export function isPartialAsia(asiaBars, expectedBars) {
  if (!(expectedBars > 0)) return false;
  return asiaBars < Math.ceil(ASIA_MIN_COVERAGE * expectedBars);
}

// End-of-day grade: due once a local day at/after 15:00 America/New_York (after
// the New York session), when today's report exists and has no grade yet.
export function asiaGradeDue(nowSec, opts = {}) {
  const at = parseClock(opts.at == null ? ASIA_GRADE_DEFAULT_TIME : opts.at);
  if (at == null) return false;
  const loc = localDayMinutes(nowSec, opts.tz || ASIA_DEFAULT_TZ);
  if (opts.lastDay && opts.lastDay === loc.day) return false;
  return loc.minutes >= at;
}

// Clock time "HH:MM" of ts in Eastern Time (America/New_York).
function etHm(ts) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ASIA_DEFAULT_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ts * 1000));
}

// Short zone label for push and page texts: America/New_York -> "ET".
function tzLabel(tz) {
  return tz === "America/New_York" ? "ET" : String(tz || "");
}

function round(v, d) {
  const k = Math.pow(10, d == null ? 1 : d);
  return Math.round(v * k) / k;
}

function roundTo(v, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const k = Math.pow(10, p);
  return Math.round(v * k) / k;
}

function cleanText(v, max) {
  if (v == null) return "";
  const s = String(v).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max) : s;
}

// ---------- selling-bias template on today's 5-minute range ----------

// ch = st.charts.symbols[e8] { e8, name, prec, pip, day, m5:[[t,o,h,l,c]], asiaH, asiaL, closed }
// Returns the feature row (rule score + rule guess) or null when today has no
// closed Asia bars yet.
function closedTodayBars(ch, now) {
  const dayStart = Math.floor(now / DAY) * DAY;
  const bars = [];
  for (const r of (ch && Array.isArray(ch.m5) ? ch.m5 : [])) {
    if (!Array.isArray(r) || r.length < 5) continue;
    const t = r[0];
    const o = r[1];
    const h = r[2];
    const l = r[3];
    const c = r[4];
    if (![t, o, h, l, c].every((x) => typeof x === "number" && Number.isFinite(x))) continue;
    if (t < dayStart || t >= dayStart + DAY) continue;
    if (t + M5 > now) continue; // bucket still forming
    bars.push({ t, o, h, l, c });
  }
  bars.sort((a, b) => a.t - b.t);
  return bars;
}

export function analyseAsia(ch, now) {
  if (!ch || !Array.isArray(ch.m5)) return null;
  const dayUtc = dateOf(now);
  if (ch.day && ch.day !== dayUtc) return null; // no candles for today (weekend, holiday, new day)
  const pip = Number(ch.pip) > 0 ? Number(ch.pip) : 0.0001;
  const prec = Number.isInteger(ch.prec) ? ch.prec : 2;
  const sym = ch.e8 || String(ch.sym || "");
  const dayStart = Math.floor(now / DAY) * DAY;
  const asiaEnd = dayStart + ASIA_END_SEC;
  const bars = closedTodayBars(ch, now);
  if (!bars.length) return null;
  const asiaBars = bars.filter((b) => b.t < asiaEnd);
  if (!asiaBars.length) return null;
  let H = -Infinity;
  let L = Infinity;
  for (const b of asiaBars) {
    if (b.h > H) H = b.h;
    if (b.l < L) L = b.l;
  }
  if (!(H > L)) return null;
  const mid = (H + L) / 2;
  const post = bars.filter((b) => b.t >= asiaEnd);
  const scan = post.length ? post : bars;
  let highAfter = null;
  let lowAfter = null;
  for (const b of scan) {
    if (highAfter === null || b.h > highAfter) highAfter = b.h;
    if (lowAfter === null || b.l < lowAfter) lowAfter = b.l;
  }
  const lastBar = bars[bars.length - 1];
  const last = lastBar.c;
  const eps = 1e-12;
  // Anomaly threshold: 25 pips for FX; 25 % of the Asia range for indices, WTI, BTCUSD.
  const rangePipsRaw = (H - L) / pip;
  const minPips = anomalyMinPips(sym, rangePipsRaw);
  const beyond = minPips * pip;
  // Completeness of the Asia window: how many 5m buckets should exist by now.
  const expectedBars = Math.max(1, Math.floor((Math.min(now, asiaEnd) - dayStart) / M5));
  const partial = isPartialAsia(asiaBars.length, expectedBars);

  // 25-pip anomaly, sell side: high goes >= 25 pips above the Asia high, then a
  // closed bar returns to the Asia high (close <= H). returnBars = bars used.
  let sHi = -1;
  for (let i = 0; i < scan.length; i++) {
    if (scan[i].h - H >= beyond - eps) {
      sHi = i;
      break;
    }
  }
  let anomaly25High = false;
  let returnBars = null;
  if (sHi >= 0) {
    for (let j = sHi; j < scan.length; j++) {
      if (scan[j].c <= H + eps) {
        anomaly25High = true;
        returnBars = j - sHi;
        break;
      }
    }
  }
  // Mirror, buy side: low goes >= 25 pips below the Asia low, then closes back >= L.
  let sLo = -1;
  for (let i = 0; i < scan.length; i++) {
    if (L - scan[i].l >= beyond - eps) {
      sLo = i;
      break;
    }
  }
  let anomaly25Low = false;
  if (sLo >= 0) {
    for (let j = sLo; j < scan.length; j++) {
      if (scan[j].c >= L - eps) {
        anomaly25Low = true;
        break;
      }
    }
  }

  const sweepHighPips = highAfter == null ? 0 : Math.max(0, round((highAfter - H) / pip, 1));
  const sweepLowPips = lowAfter == null ? 0 : Math.max(0, round((L - lowAfter) / pip, 1));
  const sweepHigh = highAfter != null && highAfter > H + eps;
  const backInside = last > L + eps && last < H - eps;
  const belowMid = last < mid;
  const quickReturn = anomaly25High && returnBars != null && returnBars <= ASIA_QUICK_RETURN_BARS;

  const checks = [
    { k: "sweep_high", pts: 2, ok: sweepHigh },
    { k: "anomaly_25", pts: 3, ok: anomaly25High },
    { k: "quick_return", pts: 1, ok: quickReturn },
    { k: "back_inside", pts: 1, ok: backInside },
    { k: "below_mid", pts: 1, ok: belowMid },
    { k: "below_high", pts: 1, ok: last < H - eps },
    { k: "above_low", pts: 1, ok: last > L + eps },
  ];
  const ruleScore = partial ? 0 : checks.reduce((s, c) => s + (c.ok ? c.pts : 0), 0);

  const row = {
    sym: ch.e8 || String(ch.sym || ""),
    dayUtc,
    prec,
    pip,
    asiaHigh: roundTo(H, prec),
    asiaLow: roundTo(L, prec),
    asiaMid: roundTo(mid, prec),
    rangePips: round((H - L) / pip, 1),
    asiaBars: asiaBars.length,
    expectedBars,
    missingBars: Math.max(0, expectedBars - asiaBars.length),
    coverage: round(Math.min(1, asiaBars.length / expectedBars), 2),
    partial,
    anomMinPips: minPips,
    anomScaled: !isFxSymbol(sym),
    last: roundTo(last, prec),
    lastTs: lastBar.t,
    lastEt: etHm(lastBar.t),
    highAfter: highAfter == null ? null : roundTo(highAfter, prec),
    lowAfter: lowAfter == null ? null : roundTo(lowAfter, prec),
    sweepHighPips,
    sweepLowPips,
    anomaly25High,
    anomaly25Low,
    returnBars,
    backInside,
    belowMid,
    posPct: Math.round(((last - L) / (H - L)) * 100),
    checks,
    ruleScore,
    ruleBias: "NEUTRAL",
    ruleStructure: "range",
    ruleSetup: "",
    ruleNote: "",
  };
  const g = partial
    ? { bias: "NEUTRAL", structure: "other", setup: "Partial Asia data (" + asiaBars.length + " of " + expectedBars + " bars) -> not scored" }
    : ruleGuess(row);
  row.ruleBias = g.bias;
  row.ruleStructure = g.structure;
  row.ruleSetup = g.setup;
  row.ruleNote = partial
    ? "Missing " + row.missingBars + " of " + expectedBars + " Asia 5m bars; this pair is left out of the score."
    : ruleNote(row);
  return row;
}

function ruleGuess(r) {
  if (r.anomaly25High && r.backInside && r.belowMid) {
    if (r.returnBars != null && r.returnBars <= ASIA_QUICK_RETURN_BARS) {
      return {
        bias: "SELL",
        structure: "TYP1",
        setup: "sweep above Asia high, return through the box -> sell, target Asia low",
      };
    }
    return {
      bias: "SELL",
      structure: "TYP2",
      setup: "run above Asia high, fall back through the box -> sell, target Asia low",
    };
  }
  if (r.anomaly25High && r.last <= r.asiaLow) {
    return { bias: "SELL", structure: "22", setup: "sweep above Asia high, box low taken -> 22 retest sell" };
  }
  if (r.anomaly25High && r.backInside && !r.belowMid) {
    return { bias: "SELL", structure: r.returnBars != null && r.returnBars <= ASIA_QUICK_RETURN_BARS ? "TYP1" : "TYP2", setup: "sweep above Asia high, back inside above mid -> sell watch" };
  }
  if (r.anomaly25High) {
    return { bias: "WATCH", structure: "trap", setup: "sweep above Asia high with return, price still above the box -> sell watch" };
  }
  if (r.checks[0].ok && r.backInside && r.belowMid) {
    return { bias: "WATCH", structure: "trap", setup: "Asia high swept, back inside below mid -> sell watch" };
  }
  if (r.checks[0].ok && r.backInside) {
    return { bias: "WATCH", structure: "trap", setup: "Asia high swept, back inside above mid -> sell watch" };
  }
  if (r.last > r.asiaHigh) {
    return { bias: "NEUTRAL", structure: "breakout", setup: "close above Asia high -> breakout, no sell template" };
  }
  if (r.last < r.asiaLow) {
    return { bias: "NEUTRAL", structure: "breakdown", setup: "close below Asia low -> breakdown, no sell template" };
  }
  return { bias: "NEUTRAL", structure: "range", setup: "Asia range, no sweep -> no sell template" };
}

function ruleNote(r) {
  const bits = ["Asia range " + r.rangePips + " pips"];
  if (r.anomaly25High) {
    bits.push("high swept +" + r.sweepHighPips + " pips, back to the high in " + r.returnBars + " bar(s)");
  } else if (r.sweepHighPips > 0) {
    bits.push("high swept +" + r.sweepHighPips + " pips, no anomaly yet (needs " + r.anomMinPips + " pips)");
  }
  if (r.anomaly25Low) bits.push("low swept -" + r.sweepLowPips + " pips and reclaimed (buy mirror)");
  bits.push(
    r.backInside ? "last close inside at " + r.posPct + "% of the box" : r.last > r.asiaHigh ? "last close above the box" : "last close below the box"
  );
  return bits.join("; ") + ".";
}

export function ruleSummary(rows) {
  const partial = rows.filter((r) => r.partial);
  const full = rows.filter((r) => !r.partial);
  const n = full.length;
  const tail = partial.length ? " " + partial.length + " pair" + (partial.length === 1 ? "" : "s") + " left out (partial Asia data)." : "";
  if (!n) return "No complete Asia range data for today." + tail;
  const sell = full.filter((r) => r.ruleBias === "SELL").length;
  const watch = full.filter((r) => r.ruleBias === "WATCH").length;
  const top = full[0];
  let head;
  if (sell) head = sell + " of " + n + " pairs match the sell-bias template" + (watch ? ", " + watch + " on watch" : "") + ".";
  else if (watch) head = watch + " of " + n + " pairs on sell watch; no full sell template.";
  else head = "No pair matches the sell-bias template (" + n + " pairs checked).";
  return head + " Top: " + top.sym + " " + top.ruleScore + "/10 " + top.ruleStructure + "." + tail;
}

// Context for the AI brief: last week high/low, ADR(14) and usage, 3-day cycle
// from the tracker, and the change from the day open / 1h / 2h on today's 5m bars.
export function buildRowContext(st, ch, row, trk, bars) {
  const pip = row.pip;
  const prec = row.prec;
  const ctx = {
    weekHigh: null,
    weekLow: null,
    weekPos: null,
    toWeekHighPips: null,
    toWeekLowPips: null,
    adrPips: null,
    adrUsedPct: null,
    dayOpen: null,
    chgFromOpenPips: null,
    cycleDir: null,
    cycleLabel: null,
    cyclePhase: null,
    h1Pips: null,
    h2Pips: null,
    trend: null,
  };
  const ws = st && st.symbols && st.symbols[row.sym];
  if (ws && typeof ws.levelHigh === "number" && typeof ws.levelLow === "number" && ws.levelHigh > ws.levelLow) {
    ctx.weekHigh = roundTo(ws.levelHigh, prec);
    ctx.weekLow = roundTo(ws.levelLow, prec);
    ctx.toWeekHighPips = round((ws.levelHigh - row.last) / pip, 1);
    ctx.toWeekLowPips = round((row.last - ws.levelLow) / pip, 1);
    ctx.weekPos = row.last > ws.levelHigh ? "above week high" : row.last < ws.levelLow ? "below week low" : row.last >= (ws.levelHigh + ws.levelLow) / 2 ? "inside, upper half" : "inside, lower half";
  }
  if (trk) {
    ctx.adrPips = trk.adrPips == null ? null : round(trk.adrPips, 1);
    ctx.dayOpen = trk.dayOpen == null ? null : roundTo(trk.dayOpen, prec);
    const cyc = trk.cycle;
    if (cyc) {
      ctx.cycleDir = cyc.dir || null;
      ctx.cycleLabel = cyc.peakLabel || null;
      ctx.cyclePhase = cyc.phaseLabel || cyc.phase || null;
    }
  }
  if (bars && bars.length) {
    const n = bars.length;
    const last = bars[n - 1].c;
    if (ctx.dayOpen == null) ctx.dayOpen = roundTo(bars[0].o, prec);
    ctx.chgFromOpenPips = round((last - bars[0].o) / pip, 1);
    if (n >= 13) ctx.h1Pips = round((last - bars[n - 13].c) / pip, 1);
    if (n >= 25) ctx.h2Pips = round((last - bars[n - 25].c) / pip, 1);
    if (ctx.h1Pips != null && ctx.h2Pips != null) {
      ctx.trend = ctx.h1Pips > 0 && ctx.h2Pips > 0 ? "up" : ctx.h1Pips < 0 && ctx.h2Pips < 0 ? "down" : Math.abs(ctx.h1Pips) < 0.05 && Math.abs(ctx.h2Pips) < 0.05 ? "flat" : "mixed";
    }
    let hi = -Infinity;
    let lo = Infinity;
    for (const b of bars) {
      if (b.h > hi) hi = b.h;
      if (b.l < lo) lo = b.l;
    }
    if (ctx.adrPips && ctx.adrPips > 0) ctx.adrUsedPct = Math.round((100 * (hi - lo) / pip) / ctx.adrPips);
  }
  return ctx;
}

export function buildAsiaReport(st, now, opts = {}) {
  const tz = opts.tz || ASIA_DEFAULT_TZ;
  const at = opts.at || ASIA_DEFAULT_TIME;
  const loc = localDayMinutes(now, tz);
  const selected = st && Array.isArray(st.selected) ? st.selected : [];
  const charts = (st && st.charts && st.charts.symbols) || {};
  let trkBySym = {};
  try {
    const tv = buildTrackerStatus(st, now);
    for (const s of (tv && tv.symbols) || []) trkBySym[s.e8] = s;
  } catch (_) {}
  const rows = [];
  for (const id of selected) {
    const ch = charts[id];
    const r = analyseAsia(ch, now);
    if (!r) continue;
    let bars = null;
    try {
      bars = closedTodayBars(ch, now);
    } catch (_) {}
    r.ctx = buildRowContext(st, ch, r, trkBySym[id] || null, bars);
    rows.push(r);
  }
  rows.sort((a, b) => (a.partial ? 1 : 0) - (b.partial ? 1 : 0) || b.ruleScore - a.ruleScore || a.sym.localeCompare(b.sym));
  const sc = (Array.isArray(opts.scorecard) ? opts.scorecard : []).filter((x) => x && x.day && x.day !== loc.day).slice(0, 7);
  const report = {
    v: ASIA_V,
    day: loc.day,
    dayUtc: dateOf(now),
    localTime: loc.hhmm,
    tz,
    at,
    builtAt: now,
    model: null,
    ai: { ok: false, err: "not called" },
    summary: ruleSummary(rows),
    rows: rows.map((r) => ({
      ...r,
      score: r.ruleScore,
      bias: r.ruleBias,
      structure: r.ruleStructure,
      setup: r.ruleSetup,
      note: r.ruleNote,
      source: "rule",
      partial: !!r.partial,
    })),
    scorecard: sc,
    history: [],
  };
  return report;
}

// ---------- Gemini review (the desk's AI analyst) ----------

export const ASIA_SYSTEM_PROMPT = `You are the Asia-session bias analyst of a one-person BTMM trading desk. Research only, not financial advice. You never place orders and never give position sizes.
You compare today's Asia 5-minute range (00:00-07:00 UTC) of each watchlist pair with a sell-bias template built from 219 hand-marked screenshots of the @BTMMHACK posts (btmm_desk/out/yt/yt_patterns_report.md).
SELL-BIAS TEMPLATE (the author sells):
- Box = the Asia range: high, low, mid at 50% of the box.
- Marked sell setups put the trigger line at the box high: price sweeps above the box high, then closes back inside the box. Target = box low. Stop just above the sweep high.
- Anomaly (the desk's "25-pip anomaly" skeletal template): price goes beyond the Asia high by the anomaly threshold and then returns to the Asia high / initial level. That move is treated as the first or second leg of the M (market-maker) structure. The threshold is 25 pips for FX pairs; for indices, WTI and BTCUSD it is 25 % of the Asia range. Each row gives anomMinPips; anomaly25High and anomaly25Low already use that threshold.
- Structure types from the screenshots: TYP1 = sweep above the box high, then a large fall back through the box, box low breaks, retest at the low; TYP2 = run to the box high with a cluster of highs, fall back through mid and low, retest; TYP3 = fall from high to low, M bounce at mid, break low; 22 = retest leg after the break; trap / stop hunt = sweep of the high; range = no sweep.
- The author's stated bias is sell-side.
Each row also has ctx: last week high/low (weekHigh, weekLow), the ADR(14) in pips (adrPips) and how much of it today used (adrUsedPct), the 3-day cycle (cycleDir, cycleLabel, cyclePhase), and the change in pips from the day open, 1h ago and 2h ago (chgFromOpenPips, h1Pips, h2Pips, trend). Use this context to judge the structure (for example TYP1/TYP2 with a DOWN cycle or a weekly level nearby).
Rows with partial: true have missing Asia bars and are not scored: skip them and do not put them in "symbols".
If the brief has a Recent scorecard, use it to adjust confidence: if sell-side calls worked rarely, be more conservative; if they worked, the same logic holds.
Use only the numbers in the brief. Do not invent prices. If there is no sweep, say so.
Give for each symbol a score 0-10 (how strongly the Asia session matches the sell-bias template for the following range, London open and after; use ruleScore as the anchor and change it only when the numbers justify it), a bias, a structure (TYP1, TYP2, TYP3, 22, trap, range, breakout, breakdown or other) and a short setup label.
Bias guide: SELL = full template (sweep above the Asia high, close back inside, score 7 or more); WATCH = partial template (a sweep of the Asia high with sweepHighPips > 0, but no full 25-pip anomaly); NEUTRAL = no sweep of the Asia high (sweepHighPips 0), even when price is below the mid.
Answer with only a JSON object, no markdown:
{"summary":"max 2 sentences","symbols":[{"sym":"GBPUSD","score":0,"bias":"SELL","structure":"TYP1","setup":"max 8 words","note":"one short sentence"}]}`;

export const ASIA_LOCAL_MAX_TOKENS = 800;
export const ASIA_LOCAL_SUMMARY_MAX = 280; // the 0.8B writes a long summary; keep whole sentences up to this

/** Local-model summary cut to whole sentences up to max chars (no cut words; "..." when no sentence end). */
export function trimLocalSummary(text, max = ASIA_LOCAL_SUMMARY_MAX) {
  const s = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  let end = -1;
  for (const ch of [".", "!", "?"]) {
    const i = cut.lastIndexOf(ch + " ");
    if (i > end) end = i;
  }
  if (/\.$|!$|\?$/.test(cut)) end = Math.max(end, cut.length - 1);
  if (end >= 80) return cut.slice(0, end + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp >= 80 ? cut.slice(0, sp) : cut).trim() + "\u2026";
}

// Answer shape for the local model: llama-server turns this schema into a
// grammar (Qwen3.5-0.8B with a plain json_object reply gave unusable rows).
export const ASIA_LOCAL_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    symbols: {
      type: "array",
      items: {
        type: "object",
        properties: {
          sym: { type: "string" },
          score: { type: "integer" },
          bias: { type: "string", enum: ["SELL", "WATCH", "NEUTRAL", "BUY"] },
          structure: { type: "string" },
          setup: { type: "string" },
          note: { type: "string" },
        },
        required: ["sym", "score"],
      },
    },
  },
  required: ["summary", "symbols"],
};

export function buildAsiaBrief(report) {
  const rows = report.rows.map((r) => ({
    sym: r.sym,
    partial: !!r.partial,
    asiaHigh: r.asiaHigh,
    asiaLow: r.asiaLow,
    mid: r.asiaMid,
    rangePips: r.rangePips,
    anomMinPips: r.anomMinPips,
    last: r.last,
    lastEt: r.lastEt,
    highAfter: r.highAfter,
    lowAfter: r.lowAfter,
    sweepHighPips: r.sweepHighPips,
    sweepLowPips: r.sweepLowPips,
    anomaly25High: r.anomaly25High,
    anomaly25Low: r.anomaly25Low,
    returnWithinBars: r.returnBars,
    backInside: r.backInside,
    belowMid: r.belowMid,
    ruleScore: r.ruleScore,
    ctx: r.ctx || null,
  }));
  const sc = Array.isArray(report.scorecard) ? report.scorecard : [];
  const scLine = sc.length
    ? "Recent scorecard (past graded days, sell-side calls that reached the Asia low before the Asia high): " + sc.map((x) => x.day + " " + x.worked + "/" + x.calls).join("; ") + "\n"
    : "";
  return (
    "Date (UTC): " + report.dayUtc + ". Report time: " + report.localTime + " " + report.tz + ". Asia range window: 00:00-07:00 UTC. Pips are the symbol's pip unit. Anomaly threshold: FX pairs 25 pips; indices, WTI and BTCUSD 25 % of the Asia range (anomMinPips in each row).\n" +
    scLine +
    JSON.stringify(rows) +
    "\nScore every symbol in the list that is not partial."
  );
}

export function retryableGeminiError(e) {
  const m = String((e && e.message) || e);
  return /Gemini HTTP (429|5\d\d)/.test(m) || /fetch failed|ECONN|ETIMEDOUT|aborted|network/i.test(m);
}

// Up to 3 tries for busy (429 / 5xx) or network errors; other errors fail at once.
export async function askGemini(key, model, brief, fetchImpl = fetch, timeoutMs = 45000, retryMs = 1500) {
  const url = GEMINI_URL + encodeURIComponent(model) + ":generateContent";
  const body = {
    system_instruction: { parts: [{ text: ASIA_SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: brief }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1600, responseMimeType: "application/json" },
  };
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res.ok) {
        let t = "";
        try {
          t = await res.text();
        } catch (_) {}
        throw new Error("Gemini HTTP " + res.status + " " + String(t).slice(0, 160));
      }
      const data = await res.json();
      const parts = ((((data || {}).candidates || [])[0] || {}).content || {}).parts || [];
      const text = parts.map((p) => (p && p.text) || "").join("").trim();
      if (!text) throw new Error("Gemini returned no text");
      return text;
    } catch (e) {
      lastErr = e;
      if (attempt >= 2 || !retryableGeminiError(e) || !(retryMs > 0)) throw e;
      await new Promise((r) => setTimeout(r, retryMs * (attempt + 1)));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr;
}

export function parseGeminiJson(text) {
  let t = String(text == null ? "" : text).trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    const o = JSON.parse(t.slice(a, b + 1));
    return o && typeof o === "object" ? o : null;
  } catch (_) {
    return null;
  }
}

// Apply the AI answer to the rule rows. Returns the number of updated rows.
export function mergeAi(report, aiJson) {
  if (!aiJson || !Array.isArray(aiJson.symbols)) return 0;
  const bySym = {};
  for (const s of aiJson.symbols) {
    if (s && typeof s.sym === "string") bySym[s.sym.toUpperCase()] = s;
  }
  let n = 0;
  for (const r of report.rows) {
    const a = bySym[String(r.sym).toUpperCase()];
    if (!a || r.partial) continue;
    const score = Math.round(Number(a.score));
    if (!Number.isFinite(score)) continue;
    r.score = Math.max(0, Math.min(10, score));
    const bias = String(a.bias == null ? "" : a.bias).toUpperCase();
    if (BIASES.indexOf(bias) >= 0) r.bias = bias;
    const structure = cleanText(a.structure, 24);
    if (structure) r.structure = structure;
    const setup = cleanText(a.setup, 100);
    if (setup) r.setup = setup;
    const note = cleanText(a.note, 240);
    if (note) r.note = note;
    r.source = "ai";
    n++;
  }
  const summary = cleanText(aiJson.summary, 400);
  if (summary) report.summary = summary;
  return n;
}

export function sortRows(rows) {
  rows.sort((a, b) => (a.partial ? 1 : 0) - (b.partial ? 1 : 0) || b.score - a.score || a.sym.localeCompare(b.sym));
  return rows;
}

// ---------- run + save + push ----------

export async function runAsiaReport(env, now, opts = {}) {
  // Kill switch OFF: no AI report run (the rule grade keeps running in phone_server).
  if ((await readKillSwitch(env)).off) return { ok: false, err: KILL_AI_ERR };
  const tz = opts.tz || ASIA_DEFAULT_TZ;
  const at = opts.at || ASIA_DEFAULT_TIME;
  const fetchImpl = opts.fetchImpl || fetch;
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  if (!st) return { ok: false, err: "no state yet" };
  let prev = null;
  try {
    prev = await env.ALERTS.get(ASIA_REPORT_KEY, "json");
  } catch (_) {}
  // 14-day scorecard from graded past reports: day, calls, worked.
  const scorecard = (Array.isArray(prev && prev.history) ? prev.history : [])
    .filter((h) => h && h.grade && h.day)
    .map((h) => ({ day: h.day, calls: Number(h.grade.calls) || 0, worked: Number(h.grade.worked) || 0 }));
  const report = buildAsiaReport(st, now, { tz, at, scorecard });
  if (!report.rows.length) {
    return { ok: false, err: "no closed Asia 5-minute bars for today (" + report.dayUtc + ")" };
  }
  const scored = report.rows.filter((r) => !r.partial);
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  const model = opts.model || env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT;
  report.model = model;
  report.ai = { ok: false, model, err: key ? "" : "GEMINI_API_KEY is not set" };
  if (!scored.length) {
    report.ai = { ok: false, model, err: "no complete Asia data (all pairs partial)" };
  } else if (key) {
    let gemErr = "";
    // Daily Gemini soft cap reached (ai_state, GEMINI_DAY_CAP calls per UTC day): no Gemini call today; the local backup writes the AI rows.
    const cappedNow = geminiDayCapped(await readAiState(env), now);
    if (cappedNow) {
      gemErr = "Daily AI cap reached (" + GEMINI_DAY_CAP + " calls today): no Gemini call";
      report.ai = { ok: false, model, err: gemErr };
    } else {
      try {
        const text = await askGemini(key, model, buildAsiaBrief(report), fetchImpl, opts.timeoutMs || 45000, opts.retryMs == null ? 1500 : opts.retryMs);
        const parsed = parseGeminiJson(text);
        if (parsed && mergeAi(report, parsed) > 0) {
          report.ai = { ok: true, model };
          await noteGeminiOk(env, now);
        } else {
          report.ai = { ok: false, model, err: "Gemini reply was not usable JSON" };
          await noteGeminiFail(env, now, "Gemini reply was not usable JSON");
        }
      } catch (e) {
        gemErr = String((e && e.message) || e).slice(0, 200);
        await noteGeminiFail(env, now, gemErr);
        report.ai = { ok: false, model, err: gemErr };
      }
    }
    // Gemini quota out (or the daily Gemini cap reached): one local backup call (Qwen3.5-0.8B, memory guard).
    // Other Gemini errors (short outage, 5xx, bad reply) keep the rule values.
    if (gemErr && (isGeminiQuotaError(gemErr) || cappedNow)) {
      const localLabel = localModelLabel(env, opts.localOpts || {});
      const lr = await runLocalJob(
        env,
        now,
        ASIA_SYSTEM_PROMPT,
        buildAsiaBrief(report),
        Object.assign({ schema: ASIA_LOCAL_SCHEMA, schemaName: "asia_report", maxTokens: ASIA_LOCAL_MAX_TOKENS, timeoutMs: 900000 }, opts.localOpts || {})
      );
      if (lr && lr.ok) {
        const parsedLocal = parseGeminiJson(lr.text);
        if (parsedLocal && typeof parsedLocal.summary === "string") parsedLocal.summary = trimLocalSummary(parsedLocal.summary, ASIA_LOCAL_SUMMARY_MAX);
        if (parsedLocal && mergeAi(report, parsedLocal) > 0) {
          report.ai = { ok: true, model: localLabel, geminiErr: gemErr };
          report.model = localLabel;
        } else {
          report.ai = { ok: false, model, err: (gemErr + "; local model reply was not usable JSON").slice(0, 300) };
        }
      } else {
        report.ai = { ok: false, model, err: (gemErr + "; " + String((lr && lr.error) || "local model failed")).slice(0, 300) };
      }
    }
  }
  sortRows(report.rows);
  const ranked = report.rows.filter((r) => !r.partial);

  // Push mode: "signal" (default) pushes only when a pair is SELL or WATCH;
  // "always" (env BTMM_ASIA_PUSH=always) pushes every day. The report is saved
  // every day in both modes.
  const wantMode = String(opts.pushMode || env.BTMM_ASIA_PUSH || ASIA_PUSH_DEFAULT_MODE).toLowerCase();
  const pushMode = wantMode === "always" || wantMode === "all" ? "always" : "signal";
  const signal = report.rows.some((r) => !r.partial && ASIA_PUSH_SIGNAL.indexOf(r.bias) >= 0);
  report.pushMode = pushMode;
  report.signal = signal;

  // One history line per local day: a manual run earlier in the day is replaced
  // by the scheduled run. The grade of past days stays.
  const hist = (Array.isArray(prev && prev.history) ? prev.history : []).filter((h) => h && h.day !== report.day).slice();
  hist.unshift({
    day: report.day,
    dayUtc: report.dayUtc,
    builtAt: now,
    ai: report.ai.ok,
    signal,
    summary: report.summary,
    top: ranked.slice(0, 3).map((r) => ({ sym: r.sym, score: r.score, bias: r.bias, structure: r.structure })),
  });
  report.history = hist.slice(0, ASIA_HISTORY_MAX);
  report.partialCount = report.rows.length - scored.length;

  report.pushed = false;
  const doPush = pushMode === "always" || signal;
  if (!doPush) report.pushSkipped = "no signal";
  let off = false;
  try {
    const v = await env.ALERTS.get(ASIA_ALERTS_OFF_KEY, "json");
    off = !!(v && v.off === true);
  } catch (_) {}
  let alert = null;
  if (doPush) {
    alert = {
      id: "asia-" + report.day,
      type: "asia",
      t: now,
      sym: "ASIA",
      title: "BTMMHACK · Asia bias report",
      body: report.summary,
      pushed: false,
    };
    if (off) {
      alert.muted = true;
    } else if (env.NTFY_TOPIC && typeof opts.sendPush === "function") {
      let p = { ok: false, err: "push not sent" };
      try {
        p = (await opts.sendPush(env, alert)) || p;
      } catch (e) {
        p = { ok: false, err: String((e && e.message) || e) };
      }
      report.pushed = !!p.ok;
      alert.pushed = !!p.ok;
      if (!p.ok) {
        report.pushError = p.err || "push failed";
        alert.pushError = p.err || "push failed";
      }
    }
  }
  // Record it in the alert list too, so the phone alert client (Termux) shows
  // the report notification even when the ntfy push fails. No record when the
  // push is skipped (no signal) or when no push path is given (the report is
  // then a page only; the Pair Chart alerts are the only notifications).
  if (alert && typeof opts.sendPush === "function") {
    try {
      const st2 = await env.ALERTS.get("state", "json");
      if (st2 && Array.isArray(st2.alerts)) {
        st2.alerts = [alert].concat(st2.alerts.filter((a) => a && a.id !== alert.id)).slice(0, 100);
        await env.ALERTS.put("state", JSON.stringify(st2));
      }
    } catch (_) {}
  }
  await env.ALERTS.put(ASIA_REPORT_KEY, JSON.stringify(report));
  // Only the scheduled run marks the local day as done; a manual run (page
  // route, test) does not stop the 03:30 run later that day.
  if (opts.markDone) {
    try {
      await env.ALERTS.put(ASIA_DONE_KEY, JSON.stringify({ day: report.day, at: now }));
    } catch (_) {}
  }
  return { ok: true, report };
}

// ---------- end-of-day grade (#2) ----------

// Grade one report row against the price action AFTER the report was built
// (closed 5m bars from the report time to now, today only). Returns null when
// the chart has no closed bars after the report yet.
export function gradeAsiaRow(row, ch, repBuiltAt, now) {
  if (!row || !ch || !Array.isArray(ch.m5)) return null;
  const dayUtc = dateOf(now);
  if (ch.day && ch.day !== dayUtc) return null;
  const dayStart = Math.floor(now / DAY) * DAY;
  const asiaEnd = dayStart + ASIA_END_SEC;
  const bars = closedTodayBars(ch, now);
  if (!bars.length) return null;
  const post = bars.filter((b) => b.t >= asiaEnd);
  if (!post.length) return null;
  const fromT = Math.ceil((Number(repBuiltAt) || dayStart) / M5) * M5;
  const win = post.filter((b) => b.t >= fromT);
  if (!win.length) return null;
  const pip = Number(row.pip) > 0 ? Number(row.pip) : 0.0001;
  const prec = Number.isInteger(row.prec) ? row.prec : 2;
  const H = row.asiaHigh;
  const L = row.asiaLow;
  const mid = row.asiaMid;
  const eps = 1e-9;
  let hiIdx = -1;
  let loIdx = -1;
  for (let i = 0; i < win.length; i++) {
    if (hiIdx < 0 && win[i].h >= H - eps) hiIdx = i;
    if (loIdx < 0 && win[i].l <= L + eps) loIdx = i;
    if (hiIdx >= 0 && loIdx >= 0) break;
  }
  const hitHigh = hiIdx >= 0;
  const hitLow = loIdx >= 0;
  let firstTouch = "none";
  if (hitLow && (!hitHigh || loIdx < hiIdx)) firstTouch = "low";
  else if (hitHigh && (!hitLow || hiIdx < loIdx)) firstTouch = "high";
  else if (hitLow && hitHigh) firstTouch = "both";
  let dHi = -Infinity;
  let dLo = Infinity;
  for (const b of post) {
    if (b.h > dHi) dHi = b.h;
    if (b.l < dLo) dLo = b.l;
  }
  const lastBar = post[post.length - 1];
  const last = lastBar.c;
  const dayPos = last > H ? "above high" : last < L ? "below low" : last < mid ? "below mid" : "above mid";
  const structureSeen = last > H ? "breakout" : last < L ? "breakdown" : firstTouch === "high" ? "reversal_down" : firstTouch === "low" ? "reversal_up" : "range";
  const sellCall = row.bias === "SELL" || row.bias === "WATCH";
  return {
    sym: row.sym,
    bias: row.bias,
    structure: row.structure,
    score: row.score,
    worked: sellCall ? firstTouch === "low" : null,
    hitLow,
    hitHigh,
    firstTouch,
    dayHigh: roundTo(dHi, prec),
    dayLow: roundTo(dLo, prec),
    dayLast: roundTo(last, prec),
    dayLastEt: etHm(lastBar.t),
    dayRangePips: round((dHi - dLo) / pip, 1),
    asiaRangePips: row.rangePips,
    dayPos,
    structureSeen,
    bars: win.length,
  };
}

export function gradeAsiaAgg(rows, at, localTime, tz) {
  const list = (rows || []).filter(Boolean);
  const callsList = list.filter((r) => r.worked !== null && r.worked !== undefined);
  const sell = callsList.filter((r) => r.bias === "SELL");
  const watch = callsList.filter((r) => r.bias === "WATCH");
  const structures = {};
  for (const r of list) structures[r.structureSeen] = (structures[r.structureSeen] || 0) + 1;
  return {
    at,
    localTime,
    tz,
    rows: list,
    calls: callsList.length,
    worked: callsList.filter((r) => r.worked === true).length,
    sell: sell.length,
    sellWorked: sell.filter((r) => r.worked === true).length,
    watch: watch.length,
    watchWorked: watch.filter((r) => r.worked === true).length,
    structures,
  };
}

export function buildAsiaGrade(report, st, now, opts = {}) {
  if (!report || !Array.isArray(report.rows)) return null;
  const charts = (st && st.charts && st.charts.symbols) || {};
  const rows = [];
  for (const r of report.rows) {
    const g = gradeAsiaRow(r, charts[r.sym], report.builtAt, now);
    if (g) rows.push(g);
  }
  if (!rows.length) return null;
  const tz = opts.tz || ASIA_DEFAULT_TZ;
  const loc = localDayMinutes(now, tz);
  return gradeAsiaAgg(rows, now, loc.hhmm, tz);
}

// Compact grade line saved inside report.history (14-day scorecard + AI brief).
export function gradeLine(grade) {
  return {
    calls: grade.calls,
    worked: grade.worked,
    sell: grade.sell,
    sellWorked: grade.sellWorked,
    watch: grade.watch,
    watchWorked: grade.watchWorked,
    structures: grade.structures,
  };
}

export async function gradeAsiaReport(env, now, opts = {}) {
  const tz = opts.tz || ASIA_DEFAULT_TZ;
  let report = null;
  try {
    report = await env.ALERTS.get(ASIA_REPORT_KEY, "json");
  } catch (_) {}
  if (!report || !Array.isArray(report.rows)) return { ok: false, err: "no Asia report to grade" };
  if (report.dayUtc !== dateOf(now)) return { ok: false, err: "no Asia report for today (" + dateOf(now) + ")" };
  if (report.grade && report.grade.at) {
    if (opts.markDone) {
      try {
        await env.ALERTS.put(ASIA_GRADE_KEY, JSON.stringify({ day: report.day, at: now }));
      } catch (_) {}
    }
    return { ok: true, report, skipped: true, reason: "already graded" };
  }
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  if (!st) return { ok: false, err: "no state yet" };
  const grade = buildAsiaGrade(report, st, now, { tz });
  if (!grade) return { ok: false, err: "no closed 5-minute bars after the report yet" };
  report.grade = grade;
  const hist = Array.isArray(report.history) ? report.history : [];
  const h = hist.find((x) => x && x.day === report.day);
  if (h) h.grade = gradeLine(grade);
  report.history = hist;
  await env.ALERTS.put(ASIA_REPORT_KEY, JSON.stringify(report));
  if (opts.markDone) {
    try {
      await env.ALERTS.put(ASIA_GRADE_KEY, JSON.stringify({ day: report.day, at: now }));
    } catch (_) {}
  }
  return { ok: true, report };
}

// Push + alert-list record when the scheduled report keeps failing (#4).
export async function notifyAsiaFailure(env, now, loc, tz, err, sendPush) {
  let off = false;
  try {
    const v = await env.ALERTS.get(ASIA_ALERTS_OFF_KEY, "json");
    off = !!(v && v.off === true);
  } catch (_) {}
  const alert = {
    id: "asia-fail-" + loc.day,
    type: "asia",
    t: now,
    sym: "ASIA",
    title: "BTMMHACK · Asia report FAILED",
    body: "No Asia bias report today yet (" + loc.hhmm + " " + tzLabel(tz) + "). " + String(err || "unknown").slice(0, 120) + ". Retry every 30 min.",
    pushed: false,
  };
  if (off) {
    alert.muted = true;
  } else if (env.NTFY_TOPIC && typeof sendPush === "function") {
    try {
      const p = (await sendPush(env, alert)) || {};
      alert.pushed = !!p.ok;
      if (!p.ok) alert.pushError = p.err || "push failed";
    } catch (e) {
      alert.pushError = String((e && e.message) || e);
    }
  }
  try {
    const st = await env.ALERTS.get("state", "json");
    if (st && Array.isArray(st.alerts)) {
      st.alerts = [alert].concat(st.alerts.filter((a) => a && a.id !== alert.id)).slice(0, 100);
      await env.ALERTS.put("state", JSON.stringify(st));
    }
  } catch (_) {}
  return alert;
}

// ---------- /asia page ----------

export const ASIA_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Asia bias report</title>
<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 10px; margin-top: 12px; }
  .rcard { background: var(--card); border: 1px solid var(--line); border-left: 4px solid #3B3358; border-radius: 16px; padding: 12px 13px; min-width: 0; }
  .rcard.sell { border-left-color: var(--bad); }
  .rcard.watch { border-left-color: var(--warn); }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .sym { font-weight: 800; font-size: 16px; }
  .score { font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .score small { font-size: 11px; color: var(--dim); font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .chip.sell { background: var(--bad); color: #fff; }
  .chip.watch { background: var(--warn); color: #1A1305; }
  .chip.neutral, .chip.rule { background: #2A2440; color: var(--dim); }
  .chip.st { background: #1D3A55; color: #8CD3FF; }
  .chip.ai { background: var(--good); color: #052E1C; }
  .setup { margin-top: 7px; font-size: 13px; font-weight: 700; }
  .nums { margin-top: 6px; font-size: 11px; color: var(--dim2); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .bar { height: 5px; background: #0D0B18; border-radius: 99px; margin-top: 8px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--a1), var(--a2)); border-radius: 99px; }
  .rcard.sell .bar span { background: linear-gradient(90deg, #F43F5E, #FB7185); }
  .rcard.watch .bar span { background: linear-gradient(90deg, #F59E0B, #FBBF24); }
  .hist { list-style: none; margin: 0; padding: 0; }
  .hist li { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 9px 12px; margin-bottom: 8px; font-size: 12px; color: var(--dim); }
  .hist b { color: var(--txt); }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="asia">
<div class="shell">${shellTop("asia")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("asia")}
      <h1>Asia bias report</h1>
      <div class="sub">Daily at 03:30 ET, after the Asia range closes. How each pair behaved in the Asia session (00:00&ndash;07:00 UTC).</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span class="live" id="state">Loading...</span>
    </div>
  </div>
  <div class="tiles" id="atiles">
    <div class="tile"><div class="tl"><div class="tlab">Pairs rated</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Sell setups</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Average score</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Reports saved</div><div class="tval">-</div></div></div>
  </div>
  <div class="card">
    <b id="summary">Loading the report...</b>
    <div class="note" id="meta" style="margin-top:4px"></div>
  </div>
  <div class="grid" id="rows"></div>
  <h2>Past reports</h2>
  <ul class="hist" id="history"><li>No reports yet.</li></ul>
  ${stepNextCard("asia")}
  ${infoPanel("what", "What this means", "<ul><li><b>Asia range</b>: the high and the low from 00:00 to 07:00 UTC.</li><li><b>Score 0&ndash;10</b>: how strongly the Asia 5-minute range matches the sell-bias template: box high sweep (+2), anomaly above the high then back to the level (+3), quick return within 40 min (+1), close back inside (+1), below the 50% mid (+1), below the high (+1), above the low (+1).</li><li><b>Anomaly limit</b>: 25 pips on FX pairs. On indices, WTI and BTCUSD it is 25% of the Asia range.</li><li><b>SELL</b> = full template. <b>WATCH</b> = part of the template. <b>NEUTRAL</b> = no sell template. <b>PARTIAL</b> = Asia bars are missing, so the pair is not scored.</li><li><b>Grade</b>: the report is graded at 15:00 ET. It checks what price did after the report. Did the sell calls reach the Asia low before the Asia high? Which structure came: breakout, breakdown, reversal_down (price ran above the high, then closed back inside), reversal_up, or range.</li><li>A push goes out only on a SELL or WATCH day. Set <code>BTMM_ASIA_PUSH=always</code> in the phone env to push every day.</li><li><b>AI</b> = checked by Gemini. <b>RULE</b> = rule score only (AI not available).</li></ul>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(v, prec) {
    if (v === null || v === undefined) return '-';
    return Number(v).toFixed(Number.isInteger(prec) ? prec : 2);
  }
  var ET = 'America/New_York';
  function etHM(ts) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: ET, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts * 1000));
  }
  function tiles(rep) {
    var el = $('atiles');
    if (!rep) {
      el.innerHTML = uiTile({ label: 'Pairs rated', value: '-' }) + uiTile({ label: 'Sell setups', value: '-' }) + uiTile({ label: 'Average score', value: '-' }) + uiTile({ label: 'Reports saved', value: '-' });
      return;
    }
    var rows = rep.rows || [];
    var rated = 0, sell = 0, watch = 0, sum = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.partial) continue;
      rated++;
      var sc = Number(r.score); if (!isFinite(sc)) sc = 0;
      sum += sc;
      if (r.bias === 'SELL') sell++; else if (r.bias === 'WATCH') watch++;
    }
    var total = rows.length;
    var avg = rated ? sum / rated : null;
    var hist = rep.history || [];
    var pctRated = total ? Math.round(rated / total * 100) : 0;
    el.innerHTML =
      uiTile({ label: 'Pairs rated', value: rated + (total ? ' / ' + total : ''), sub: (total - rated) + ' partial, not scored', pct: pctRated, pctLabel: total ? pctRated + '%' : '-' }) +
      uiTile({ label: 'Sell setups', value: sell, sub: watch + ' on watch' }) +
      (avg === null
        ? uiTile({ label: 'Average score', value: '-', sub: 'out of 10' })
        : uiTile({ label: 'Average score', value: avg.toFixed(1), sub: 'out of 10', pct: Math.round(avg * 10), pctLabel: avg.toFixed(1) })) +
      uiTile({ label: 'Reports saved', value: hist.length + 1, sub: 'with this one' });
  }
  function card(r, g) {
    var cls = r.partial ? 'neutral' : r.bias === 'SELL' ? 'sell' : r.bias === 'WATCH' ? 'watch' : 'neutral';
    var h = '<div class="rcard ' + cls + '">';
    h += '<div class="top"><span class="sym">' + esc(r.sym) + '</span><span class="score">' + (r.partial ? '-' : esc(r.score)) + '<small>/10</small></span></div>';
    h += '<div class="chips"><span class="chip ' + (r.partial ? 'rule' : cls) + '">' + esc(r.partial ? 'PARTIAL' : r.bias) + '</span><span class="chip st">' + esc(r.structure) + '</span>';
    h += r.partial ? '' : r.source === 'ai' ? '<span class="chip ai">AI</span>' : '<span class="chip rule">RULE</span>';
    h += '</div>';
    h += '<div class="setup">' + esc(r.setup || '') + '</div>';
    if (r.note) h += '<div class="note">' + esc(r.note) + '</div>';
    h += '<div class="nums">Asia high ' + fmt(r.asiaHigh, r.prec) + ' &middot; low ' + fmt(r.asiaLow, r.prec) + ' &middot; ' + esc(r.rangePips) + ' pips &middot; last ' + fmt(r.last, r.prec) + ' (' + esc(r.lastEt) + ' ET)</div>';
    h += '<div class="nums">Went +' + esc(r.sweepHighPips) + ' pips above the high / -' + esc(r.sweepLowPips) + ' below the low &middot; anomaly (needs ' + esc(r.anomMinPips) + ' pips): ' + (r.anomaly25High ? 'YES' : 'no') + (r.returnBars !== null && r.returnBars !== undefined ? ' (' + esc(r.returnBars) + ' bars)' : '') + ' &middot; rule score ' + esc(r.ruleScore) + '/10' + (r.partial ? ' &middot; ' + esc(r.asiaBars) + '/' + esc(r.expectedBars) + ' bars' : '') + '</div>';
    if (r.ctx && (r.ctx.cycleDir || r.ctx.adrPips !== null || r.ctx.weekPos)) {
      h += '<div class="nums">' + (r.ctx.cycleDir ? 'cycle ' + esc(r.ctx.cycleDir) + ' ' + esc(r.ctx.cycleLabel || '') + ' ' + esc(r.ctx.cyclePhase || '') + ' &middot; ' : '') + (r.ctx.adrPips !== null ? 'ADR ' + esc(r.ctx.adrPips) + ' pips (' + esc(r.ctx.adrUsedPct === null ? '-' : r.ctx.adrUsedPct) + '% used)' : '') + (r.ctx.weekPos ? ' &middot; week: ' + esc(r.ctx.weekPos) : '') + (r.ctx.trend ? ' &middot; trend ' + esc(r.ctx.trend) : '') + '</div>';
    }
    if (g) {
      var res = g.worked === true ? 'target (Asia low) first' : g.worked === false ? 'no: ' + esc(g.firstTouch === 'high' ? 'Asia high first' : g.firstTouch === 'none' ? 'neither level touched' : g.firstTouch) : 'seen as ' + esc(g.structureSeen);
      h += '<div class="nums">Graded ' + esc(g.dayLastEt) + ' ET: ' + res + ' &middot; day range ' + fmt(g.dayLow, r.prec) + ' - ' + fmt(g.dayHigh, r.prec) + ' &middot; ' + esc(g.structureSeen) + '</div>';
    }
    h += '<div class="bar"><span style="width:' + (r.partial ? 0 : Math.max(0, Math.min(100, Number(r.score) * 10))) + '%"></span></div>';
    h += '</div>';
    return h;
  }
  function render(d) {
    var rep = d && d.report;
    if (!rep) {
      $('state').textContent = 'No report yet';
      $('summary').textContent = 'No report yet. The first report is made at 03:30 ET, after the Asia range closes.';
      $('meta').textContent = '';
      $('rows').innerHTML = '';
      $('history').innerHTML = '<li>No reports yet.</li>';
      tiles(null);
      return;
    }
    tiles(rep);
    $('state').textContent = 'Report ' + rep.day + ' · ' + (rep.ai && rep.ai.ok ? 'AI ' + rep.ai.model : 'rule only') + ' · built ' + etHM(rep.builtAt) + ' ET';
    $('summary').textContent = rep.summary || '';
    var extra = '';
    if (rep.partialCount) extra += ' &middot; ' + esc(rep.partialCount) + ' partial pairs left out';
    if (rep.grade) extra += ' &middot; graded ' + esc(rep.grade.localTime) + ' ET: ' + esc(rep.grade.worked) + '/' + esc(rep.grade.calls) + ' sell calls reached the Asia low first';
    else if (rep.pushMode === 'signal' && rep.signal === false) extra += ' &middot; push skipped (no SELL or WATCH call)';
    else if (rep.pushMode === 'always') extra += ' &middot; push mode: always';
    if (rep.pushed === false && rep.pushError) extra += ' &middot; push failed: ' + esc(rep.pushError);
    var d0 = Date.parse(rep.dayUtc + 'T00:00:00Z') / 1000;
    $('meta').innerHTML = 'Day ' + esc(rep.dayUtc) + ' &middot; Asia range ' + etHM(d0) + '&ndash;' + etHM(d0 + 7 * 3600) + ' ET &middot; ' + esc((rep.rows || []).length) + ' pairs' + extra;
    var rows = rep.rows || [];
    var grows = (rep.grade && rep.grade.rows) || [];
    var gmap = {};
    for (var gi = 0; gi < grows.length; gi++) gmap[grows[gi].sym] = grows[gi];
    var html = '';
    for (var i = 0; i < rows.length; i++) html += card(rows[i], gmap[rows[i].sym] || null);
    $('rows').innerHTML = html || '<div class="panel">No pairs with an Asia range today.</div>';
    var hist = rep.history || [];
    var hh = '';
    for (var j = 0; j < hist.length; j++) {
      var x = hist[j];
      var top = (x.top || []).map(function (t) { return t.sym + ' ' + t.score + '/10 ' + t.structure; }).join(' &middot; ');
      var gr = x.grade ? ' &middot; graded ' + x.grade.worked + '/' + x.grade.calls : '';
      hh += '<li><b>' + esc(x.day) + '</b> &middot; ' + esc(x.ai ? 'AI' : 'rule') + gr + ' &middot; ' + esc(top || '-') + '<br>' + esc(x.summary || '') + '</li>';
    }
    $('history').innerHTML = hh || '<li>No reports yet.</li>';
  }
  function load() {
    fetch('/api/asia-report', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function (e) { $('state').textContent = 'Cannot reach the server'; $('meta').textContent = 'Cannot reach the server: ' + e; });
  }
  load();
  setInterval(load, 60000);
})();
</script>
<script>
${UI_FX_JS}
</script>
</body>
</html>`;
