// Pattern Agent (research only, no orders, not financial advice).
//
// The bot scans on its own, on each closed bar of every enabled time frame
// (M15, H1, H8), the pairs of the Pattern Agent widgets on the home screen
// (KV key pattern_bot: time frame switches + side filter). A tap on a widget
// sends POST /api/pattern/analyze for one pair + time frame; the dashboard
// page /pattern reads /api/pattern/bot and saves the settings. This module:
//   1. builds a compact brief from the chart state: the pair's last 72
//      closed candles of its time frame (M15, H1 or H8), live price, last
//      pattern library from 219 hand-marked @BTMMHACK screenshots
//      (pattern_library.mjs), the agent's own graded record and the weekly
//      lessons;
//   2. asks the pre-trained Gemini model (GEMINI_API_KEY, GEMINI_MODEL or
//      gemini-3.5-flash-lite) for one JSON answer: bias LONG / SHORT / NONE,
//      setup, probability, TP, SL, pattern start level, next 5 candles of the
//      time frame;
//   3. checks every number before it reaches the card and rejects a bad reply
//      (error state) instead of repairing it;
//   4. saves every directional scan in KV key pattern_scans (last 300) and
//      grades it later with the real candles of its time frame: TP first, SL
//      first (one candle that touches both counts as SL), NONE after the
//      horizon bars (96 M15 = 24 h, 24 H1 = 1 day, 24 H8 = 8 days), OPEN
//      while running, NODATA when the chart data is gone after 2 days; it
//      also scores the 5 ghost candles against the real next 5;
//   5. blends the model probability with the real record (percent units):
//        shown = round((6 * p_ai + 100 * tp_first) / (6 + graded))
//      (setup record once it has 3 graded scans, else the overall record);
//      shown below 50 % shows NO SETUP; a setup with 6+ graded scans and a
//      hit rate of 50 % or less also shows NO SETUP;
//   6. weekly self-review ("coach"): Sunday after 10:00 UTC, when at least 5
//      new scans were graded, one Gemini call writes at most 6 short lessons
//      (KV key pattern_lessons, last 10 sets) that go into the next briefs.
//      Lessons are text only: they cannot change the card, the checks or
//      TP / SL.
// The Gemini model itself is pre-trained: it does not change between calls.
// The channel screenshots teach shapes only (no reliable dates or exit prices
// in the archive). No custom training in this build. Not financial advice.

import { execFile } from "node:child_process";
import { H1_CHART_VERSION, H1_SEC, H8_CHART_VERSION, H8_SEC, M15_CHART_VERSION, M15_SEC, roundTo, ticksView } from "./pair_chart.mjs";
import { buildTrackerStatus } from "./adr_tracker.mjs";
import { GEMINI_URL, GEMINI_MODEL_DEFAULT, retryableGeminiError, parseGeminiJson } from "./asia_report.mjs";
import { PATTERN_LIBRARY } from "./pattern_library.mjs";
import {
  runLocalJob,
  noteGeminiOk,
  noteGeminiFail,
  readAiState,
  writeAiState,
  geminiProbeDue,
  markGeminiProbe,
  isGeminiQuotaError,
  geminiDayCapped,
  GEMINI_DAY_CAP,
  localModelLabel,
  aiStateView,
} from "./local_ai.mjs";
import { readKillSwitch, KILL_MSG, KILL_AI_ERR } from "./kill_switch.mjs";

export const PATTERN_V = 1;
export const PATTERN_SCANS_KEY = "pattern_scans";
export const PATTERN_LESSONS_KEY = "pattern_lessons";
export const PATTERN_BOT_KEY = "pattern_bot";
export const PATTERN_BOT_V = 1;
export const PATTERN_SCANS_MAX = 300;
export const PATTERN_WINDOW = 72; // last closed candles of the time frame in the brief and on the card
export const PATTERN_MIN_BARS = 24; // fewer closed candles than this: no scan yet
export const PATTERN_SWING_N = 24; // swing high / low window (candles of the time frame)
export const PATTERN_FORECAST_N = 5; // ghost forecast candles
export const PATTERN_TFS = ["M15", "H1", "H8"]; // time frames of the bot: 15 min, 1 h, 8 h
export const PATTERN_DEFAULT_TF = "M15"; // the widget starts on M15 (Asia range TYP setups)
export const PATTERN_TF_SEC = { M15: M15_SEC, H1: H1_SEC, H8: H8_SEC };
// Bars to reach TP or SL: 96 M15 = 24 h, 24 H1 = 1 day, 24 H8 = 8 days.
export const PATTERN_TF_GRADE_BARS = { M15: 96, H1: 24, H8: 24 };
export const PATTERN_SIDES = ["BOTH", "LONG", "SHORT"]; // side filter: both, buys only, sells only
export const PATTERN_SIDE_DEFAULT = "BOTH";
export const PATTERN_MAX_PAIRS = 12; // pairs the bot scans at the same time
export const PATTERN_EXPIRE_SEC = 2 * 86400; // no usable chart data for 2 days -> NODATA
export const PATTERN_MIN_GAP_SEC = 8; // min seconds between two manual scans of one pair + time frame
export const PATTERN_MAX_PER_HOUR = 120; // AI scans per hour (auto + manual, all pairs)
// Local filter (auto scans only, no AI call): after an AI scan of a pair + time
// frame, skip the next closed candles until price moves enough or the wait is over.
export const PATTERN_FILTER_MOVE = 0.1; // price move since the last AI scan, part of ADR(14)
export const PATTERN_FILTER_RANGE_PART = 0.1; // move when ADR is missing, part of the 72-bar range
export const PATTERN_FILTER_MIN_PIPS = 1; // smallest move, pips
export const PATTERN_FILTER_BARS = 4; // heartbeat: bars since the last AI scan; then a scan always runs
export const PATTERN_FILTER_BLOCKED_MAX = 10; // last blocked rows kept in the bot doc
export const PATTERN_BLEND_PRIOR = 6; // pseudo-count prior at the model probability
export const PATTERN_RECORD_LABEL_MIN = 3; // show "record tp/graded" from 3 graded scans
export const PATTERN_RECORD_BLOCK_MIN = 6; // NONE when 6+ graded ...
export const PATTERN_RECORD_BLOCK_HIT = 0.5; // ... and hit rate 50 % or less
export const PATTERN_LESSONS_MAX = 6;
export const PATTERN_LESSON_CHARS = 100;
export const PATTERN_LESSONS_HISTORY = 10;
export const PATTERN_RECENT_MAX = 3; // graded cases in the scan brief
export const PATTERN_RECORD_SETUPS_MAX = 12;
export const PATTERN_REVIEW_DOW = 0; // Sunday
export const PATTERN_REVIEW_MIN_UTC = 10 * 60; // 10:00 UTC
export const PATTERN_REVIEW_MIN_NEW = 5;
export const PATTERN_REVIEW_LOCAL_RETRY_SEC = 1800; // wait after a failed local review before the tick tries again
export const PATTERN_AI_MODES = ["auto", "gemini", "local"]; // AI engine: auto = Gemini first + local backup, gemini = Gemini only, local = local model only
export const PATTERN_AI_MODE_DEFAULT = "auto";
export const PATTERN_LOCAL_AUTO_KEY = "pattern_local_auto"; // KV: slow local auto state (ET day, count, lastAt, lastKey)
export const PATTERN_LOCAL_AUTO_TF = "M15"; // slow local auto scans M15 only
export const PATTERN_LOCAL_AUTO_PAIRS = 2; // first 2 pairs of the widget list
export const PATTERN_LOCAL_AUTO_GAP_SEC = 1200; // one slow local scan per 20 minutes
export const PATTERN_LOCAL_AUTO_MAX_DAY = 18; // max slow local scans per ET day
export const PATTERN_LOCAL_AUTO_START_ET = 22; // night window 22:00 ET ...
export const PATTERN_LOCAL_AUTO_END_ET = 7; // ... to 07:00 ET
export const PATTERN_QUOTA_ALERT_PREFIX = "ai-quota-"; // state.alerts id prefix of the Gemini quota alert
export const QUOTA_ALERT_TYPE = "ai";
export const PATTERN_LOG_MAX = 30; // scan history kept in the bot doc (newest first)
export const PATTERN_HISTORY_MAX = 20; // scan history rows in the dashboard view
export const PATTERN_REPLAY_OFFSETS = [8, 20, 32, 44, 56, 68]; // bars back of the replay cuts
export const PATTERN_PROB_MIN = 50;
export const PATTERN_PROB_MAX = 95;
// Stop loss distance from live, in pips: aim 27-30, never under 27, hard max 40.
export const PATTERN_SL_MIN_PIPS = 27;
export const PATTERN_SL_BEST_MAX_PIPS = 30;
export const PATTERN_SL_MAX_PIPS = 40;
export const PATTERN_ET = "America/New_York";

// ---------- small helpers ----------

function round(v, d) {
  const k = Math.pow(10, d == null ? 1 : d);
  return Math.round(v * k) / k;
}

function cleanText(v, max) {
  if (v == null) return "";
  const s = String(v).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max) : s;
}

function fmtPx(v, prec) {
  return Number(v).toFixed(Math.max(0, Math.min(8, prec == null ? 2 : prec)));
}

function etHm(ts) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: PATTERN_ET, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ts * 1000));
}

function utcDay(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

function etHour(ts) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: PATTERN_ET, hour: "2-digit", hourCycle: "h23" }).format(new Date(ts * 1000)));
}

function etDay(ts) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: PATTERN_ET, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ts * 1000))) p[x.type] = x.value;
  return p.year + "-" + p.month + "-" + p.day;
}

/** AI engine mode key: "auto", "gemini" or "local"; null for anything else. */
export function patternAiMode(v) {
  const m = String(v == null ? "" : v).trim().toLowerCase();
  return PATTERN_AI_MODES.indexOf(m) >= 0 ? m : null;
}

/** True inside the slow local auto night window (22:00-07:00 ET; 07:00 itself is outside). */
export function patternInLocalAutoWindow(now) {
  const h = etHour(now);
  return h >= PATTERN_LOCAL_AUTO_START_ET || h < PATTERN_LOCAL_AUTO_END_ET;
}

/** Setup name key for grouping: lower case, letters and digits only. */
export function normSetup(s) {
  return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Time frame key: "M15", "H1" or "H8"; anything else -> null. */
export function patternTf(v) {
  const s = String(v == null ? "" : v).trim().toUpperCase();
  return PATTERN_TFS.indexOf(s) >= 0 ? s : null;
}

/** Side filter: "BOTH", "LONG" or "SHORT" (default BOTH). */
export function patternSide(v) {
  const s = String(v == null ? "" : v).trim().toUpperCase();
  return PATTERN_SIDES.indexOf(s) >= 0 ? s : PATTERN_SIDE_DEFAULT;
}

// AI scan budget in memory (single phone server process): one slot per scan
// attempt (auto or manual) in the last hour.
const callTimes = [];
export function patternBudget(now) {
  while (callTimes.length && now - callTimes[0] >= 3600) callTimes.shift();
  return Math.max(0, PATTERN_MAX_PER_HOUR - callTimes.length);
}
export function notePatternCall(now) {
  callTimes.push(now);
}

// One scan read-modify-write at a time (single phone server process).
let scanLock = Promise.resolve();
function withScanLock(fn) {
  const run = scanLock.then(() => fn());
  scanLock = run.then(
    () => {},
    () => {}
  );
  return run;
}

async function readScans(env) {
  try {
    const v = await env.ALERTS.get(PATTERN_SCANS_KEY, "json");
    return Array.isArray(v) ? v : [];
  } catch (_) {
    return [];
  }
}

async function readLessons(env) {
  try {
    const v = await env.ALERTS.get(PATTERN_LESSONS_KEY, "json");
    return v && typeof v === "object" ? v : null;
  } catch (_) {
    return null;
  }
}

// ---------- chart data ----------

// Chart data of one pair and one time frame for the brief: { e8, name, tf,
// tfSec, prec, pip, candles (last 72 closed), lastTs, lastClose, bid, ask,
// live, hi72, lo72, weekHigh, weekLow, monthHigh, monthLow, adrPips, dayOpen,
// swingHigh, swingLow, pipsToSwingHigh, pipsToSwingLow } or null.
// Closed candles only: a candle that opens at t closes at t + tfSec.
export function patternChartInfo(st, e8, now, tfArg) {
  const tf = patternTf(tfArg == null ? PATTERN_DEFAULT_TF : tfArg);
  if (!tf) return null;
  const tfSec = PATTERN_TF_SEC[tf];
  const h1Syms = st && st.h1charts && st.h1charts.v === H1_CHART_VERSION ? st.h1charts.symbols : null;
  const h8Syms = st && st.h8charts && st.h8charts.v === H8_CHART_VERSION ? st.h8charts.symbols : null;
  const m15Syms = st && st.m15charts && st.m15charts.v === M15_CHART_VERSION ? st.m15charts.symbols : null;
  const s = tf === "M15" ? (m15Syms ? m15Syms[e8] : null) : tf === "H8" ? (h8Syms ? h8Syms[e8] : null) : h1Syms ? h1Syms[e8] : null;
  const raw = s ? (tf === "M15" ? s.m15 : tf === "H8" ? s.h8 : s.h1) : null;
  if (!Array.isArray(raw)) return null;
  const rows = raw
    .filter((r) => Array.isArray(r) && r.length >= 5 && [r[0], r[1], r[2], r[3], r[4]].every((x) => typeof x === "number" && Number.isFinite(x)))
    .filter((r) => r[0] + tfSec <= now)
    .slice()
    .sort((a, b) => a[0] - b[0]);
  if (rows.length < PATTERN_MIN_BARS) return null;
  const prec = Number.isInteger(s.prec) ? s.prec : 2;
  const pip = Number(s.pip) > 0 ? Number(s.pip) : 1;
  const all = rows.slice(-PATTERN_WINDOW);
  const last = all[all.length - 1];
  let live = last[4];
  let bid = null;
  let ask = null;
  const tk = ticksView(st, now);
  const q = tk && tk.q ? tk.q[e8] : null;
  if (q && q.bid > 0 && q.ask >= q.bid) {
    bid = q.bid;
    ask = q.ask;
    live = roundTo((q.bid + q.ask) / 2, prec);
  }
  let hi72 = -Infinity;
  let lo72 = Infinity;
  for (const r of all) {
    if (r[2] > hi72) hi72 = r[2];
    if (r[3] < lo72) lo72 = r[3];
  }
  const sw = all.slice(-PATTERN_SWING_N);
  let swingHigh = -Infinity;
  let swingLow = Infinity;
  for (const r of sw) {
    if (r[2] > swingHigh) swingHigh = r[2];
    if (r[3] < swingLow) swingLow = r[3];
  }
  let adrPips = null;
  let dayOpen = null;
  try {
    const tv = buildTrackerStatus(st, now);
    const t = ((tv && tv.symbols) || []).find((x) => x && x.e8 === e8);
    if (t) {
      if (Number.isFinite(t.adrPips)) adrPips = round(t.adrPips, 1);
      if (Number.isFinite(t.dayOpen)) dayOpen = t.dayOpen;
    }
  } catch (_) {
    // tracker not available: the brief leaves ADR out
  }
  const h1 = h1Syms ? h1Syms[e8] : null;
  const h8 = h8Syms ? h8Syms[e8] : null;
  const wkH = h1 && typeof h1.boxH === "number" && Number.isFinite(h1.boxH) ? h1.boxH : null;
  const wkL = h1 && typeof h1.boxL === "number" && Number.isFinite(h1.boxL) ? h1.boxL : null;
  const moH = h8 && typeof h8.boxH === "number" && Number.isFinite(h8.boxH) ? h8.boxH : null;
  const moL = h8 && typeof h8.boxL === "number" && Number.isFinite(h8.boxL) ? h8.boxL : null;
  // Asia range box of the UTC day of the last closed candle (M15 only): 00:00-07:00 UTC = 19:00-02:00 ET.
  let asiaHigh = null, asiaLow = null, asiaMid = null, asiaPips = null, asiaDay = null, asiaForming = false;
  if (tf === "M15") {
    const dayStart = Math.floor(last[0] / 86400) * 86400;
    let aH = -Infinity, aL = Infinity, nA = 0;
    for (const r of rows) {
      if (r[0] >= dayStart && r[0] < dayStart + 7 * 3600) {
        nA++;
        if (r[2] > aH) aH = r[2];
        if (r[3] < aL) aL = r[3];
      }
    }
    if (nA > 0) {
      asiaHigh = round(aH, prec);
      asiaLow = round(aL, prec);
      asiaMid = round((aH + aL) / 2, prec);
      asiaPips = round((aH - aL) / pip, 1);
      asiaDay = utcDay(dayStart);
      asiaForming = last[0] < dayStart + 7 * 3600;
    }
  }
  return {
    e8,
    name: s.name || e8,
    tf,
    tfSec,
    prec,
    pip,
    candles: all,
    lastTs: last[0],
    lastClose: last[4],
    bid,
    ask,
    live,
    hi72,
    lo72,
    weekHigh: wkH,
    weekLow: wkL,
    weekStart: h1 && h1.weekStart ? h1.weekStart : 0,
    monthHigh: moH,
    monthLow: moL,
    adrPips,
    dayOpen,
    swingHigh,
    swingLow,
    pipsToSwingHigh: round((swingHigh - live) / pip, 1),
    pipsToSwingLow: round((live - swingLow) / pip, 1),
    asiaHigh,
    asiaLow,
    asiaMid,
    asiaPips,
    asiaDay,
    asiaForming,
  };
}

// ---------- local filter (no AI call) ----------

function fmtPips(v) {
  const r = round(v, 1);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/**
 * Cheap local pre-filter for automatic scans, no AI call. It skips a new
 * closed candle when nothing changed since the last AI scan of that pair +
 * time frame. Pass when:
 *  - there is no earlier AI scan of this pair + time frame (first scan),
 *  - the last AI scan found a signal (LONG / SHORT): check again on the next bar,
 *  - price moved >= PATTERN_FILTER_MOVE x ADR(14) since the last AI scan
 *    (at least PATTERN_FILTER_MIN_PIPS; without ADR:
 *    PATTERN_FILTER_RANGE_PART x the 72-bar range),
 *  - PATTERN_FILTER_BARS or more closed candles passed since the last AI scan
 *    (heartbeat).
 * Otherwise the bar is blocked: same price, same chart, the AI just said NONE.
 * opts.last = saved AI result of this pair + time frame; opts.bars, opts.move
 * (tests only). Returns { pass, why, movePips, needPips, barsSince }.
 */
export function patternLocalFilter(info, opts = {}) {
  const no = (why) => ({ pass: true, why, movePips: 0, needPips: 0, barsSince: 0 });
  if (!info || !Array.isArray(info.candles) || !info.candles.length) return no("no chart data");
  const pip = Number(info.pip) > 0 ? Number(info.pip) : 1;
  const live = Number(info.live);
  if (!Number.isFinite(live)) return no("no live price");
  const last = opts.last && typeof opts.last === "object" ? opts.last : null;
  if (!last) return no("first scan");
  if (last.bias === "LONG" || last.bias === "SHORT") return no("last scan " + last.bias);
  const lc = Array.isArray(last.candles) && last.candles.length ? last.candles[last.candles.length - 1] : null;
  const lastBarTs = lc && Number.isFinite(Number(lc[0])) ? Number(lc[0]) : NaN;
  if (!Number.isFinite(lastBarTs) || !Number.isFinite(Number(info.lastTs))) return no("no last scan bar");
  const lastLive = Number(last.live);
  if (!Number.isFinite(lastLive)) return no("no last price");
  const cs = info.candles;
  const tfSec = Number(info.tfSec) > 0 ? Number(info.tfSec) : cs.length >= 2 && cs[cs.length - 1][0] > cs[cs.length - 2][0] ? cs[cs.length - 1][0] - cs[cs.length - 2][0] : 900;
  const barsSince = Math.max(0, Math.round((Number(info.lastTs) - lastBarTs) / tfSec));
  const hb = Math.max(1, Math.round(opts.bars == null ? PATTERN_FILTER_BARS : opts.bars));
  const adr = Number(info.adrPips);
  const rangePips = (Number(info.hi72) - Number(info.lo72)) / pip;
  const part = opts.move == null ? PATTERN_FILTER_MOVE : opts.move;
  const wanted = adr > 0 ? adr * part : Number.isFinite(rangePips) && rangePips > 0 ? rangePips * PATTERN_FILTER_RANGE_PART : 0;
  const needPips = round(Math.max(PATTERN_FILTER_MIN_PIPS, wanted), 1);
  const movePips = round(Math.abs(live - lastLive) / pip, 1);
  if (movePips >= needPips) return { pass: true, why: "price moved " + fmtPips(movePips) + " pips (need " + fmtPips(needPips) + ")", movePips, needPips, barsSince };
  if (barsSince >= hb) return { pass: true, why: hb + " bars since last scan", movePips, needPips, barsSince };
  return { pass: false, why: "quiet: moved " + fmtPips(movePips) + " pips, need " + fmtPips(needPips) + ", " + barsSince + " of " + hb + " bars since last scan", movePips, needPips, barsSince };
}

// ---------- the model prompts ----------

export const PATTERN_SYSTEM_PROMPT = `You are the Pattern Agent of a one-person BTMM research desk. Research only, not financial advice. You never place orders and never give position sizes.
You read the numbers of ONE chart of one time frame (the last 72 closed candles of that time frame: 15 minutes, 1 hour or 8 hours) and pick the single best BTMM-style setup at the right edge of that chart.
The brief is JSON: sym, tf (M15, H1 or H8), tfSec (seconds of one candle: 900, 3600 or 28800), prec, pip, slMinPips (27), slBestMaxPips (30), slMaxPips (40) (the stop loss rule), live (current price), bid, ask, side (BOTH, LONG = buy setups only, SHORT = sell setups only), horizonBars (candles used to grade TP / SL), candles (72 rows [t,o,h,l,c], oldest first), weekHigh / weekLow (last week box), monthHigh / monthLow (last month box or null), adrPips (ADR 14) and dayOpen, swingHigh / swingLow and the pips to them, setups (the desk's pattern library from 219 hand-marked @BTMMHACK screenshots: id, name, dir, rule), record (this agent's own graded results: tp = target hit first, sl = stop hit first, open = still running, none = neither within the horizon), recent (the last graded cases of this agent) and lessons (short notes from the weekly review, max 6).
The author marks a range box, the 50 % mid, a trigger at the box edge and the other side of the box as the target. Use the rules in setups. On M15 the common shapes are the Asia range TYP1, TYP2 and TYP3 setups (the Asia range is the 00:00-07:00 UTC window of the day). Two common shapes on every time frame:
- W second leg: a sweep to a low, a bounce, then a second leg that holds above the low -> LONG, stop under the W low.
- M second leg: a sweep to a high, a pullback, then a second leg that fails under the high -> SHORT, stop above the M high.
Rules:
- Use only the numbers in the brief. Do not invent prices or news. If there is no clean setup at the right edge, answer bias NONE.
- Side filter: side LONG allows only LONG. side SHORT allows only SHORT. If the only clean setup is on the other side, answer bias NONE. side BOTH allows both.
- live is the price NOW. candles end at the last CLOSED candle (lastClose) and can be far from live (the bar still forming is not in the list). Trade the right edge at live, not at lastClose.
- LONG needs tp > live and sl < live. SHORT needs tp < live and sl > live. Put tp at the realistic next target (a level in the chart, the box edge, the box low / high or a swing). Stop loss rule (hard): the stop distance from live must be 27 to 30 pips (slMinPips 27, slBestMaxPips 30). Never closer than 27 pips and never more than 40 pips (slMaxPips 40). If the pattern needs a stop wider than 40 pips, answer bias NONE. This rule overrides the stop words in the setup rules (for example stop under the W low).
- If the target of the setup is already behind live (for example the tp of a LONG is below live), the move already happened: do not take it, answer bias NONE.
- from = the level where the pattern started (the swing low of a W, the swing high of an M).
- forecast = exactly 5 next candles of tf as [o,h,l,c] (no time), starting near the live price, following the expected path, and ending nearer to tp than to sl. Every candle needs h >= max(o,c), l <= min(o,c) and must not be flat.
- The brief carries the Asia range box of the UTC day 00:00-07:00 (19:00-02:00 ET) on M15 only: asiaHigh and asiaLow are the box edges, asiaMid is the 50 % mid, asiaPips is the box size and asiaForming is true while the box still grows. On H1 and H8 these fields are null. Use them for the Asia range TYP1, TYP2 and TYP3 setups.
- prob = your probability (whole number 50-95) that tp is reached before sl within the next horizonBars candles.
- record and lessons: use the real graded record. When the setup's record is weak, lower prob; when it is strong, you may raise it. If the chosen setup has 6 or more graded scans and a hit rate of 50 % or less, answer bias NONE. Follow the lessons when they fit the numbers.
- setup = one short name, max 24 characters (for example "W · second leg", "M · second leg", "TYP2 · 22").
Answer with one JSON object only, no markdown:
{"bias":"LONG","setup":"W · second leg","prob":72,"from":1.27400,"tp":1.28050,"sl":1.27320,"forecast":[[o,h,l,c],[o,h,l,c],[o,h,l,c],[o,h,l,c],[o,h,l,c]]}
For no setup: {"bias":"NONE","note":"short reason, max 60 chars (for example: range not swept yet, no second leg, price in the middle of the box, target behind live)"}`;

export const PATTERN_REVIEW_SYSTEM_PROMPT = `You are the weekly coach of the Pattern Agent of a one-person BTMM research desk. Research only, not financial advice. You never place orders and never give position sizes.
You get one JSON brief: the agent's own graded scan results (overall and per setup: scans, tp = target hit first, sl = stop hit first, open, none, graded, hit), the last 20 graded cases (time, pair, tf, setup, bias, prob = probability shown on the card, res = TP / SL / NONE, bars = candles of that time frame used, fcErrPips = real close after 5 candles of the time frame minus the forecast close in pips, fcDirOk = forecast direction right or wrong) and the current lessons list (max 6).
Write at most 6 short lessons (each <= 100 characters) that the Pattern Agent must follow in its next scans. Every lesson must come from the numbers in the brief: a setup or pair that loses, a bias side that loses, a probability level that is too high or too low, a forecast path that is too long or too short. Use only numbers in the brief. Do not invent prices. If the record is too small to show a pattern, keep the current lessons or repeat the most useful ones.
Lessons are text only: they cannot change the card, the checks or TP / SL.
Answer with one JSON object only, no markdown: {"lessons":["one short lesson","another short lesson"]}`;

// Local backup for the weekly review (Qwen3.5-0.8B, VM-tested 2026-12-25):
// a short local coach prompt (the Gemini prompt made the 0.8B copy case rows
// and, on the phone, run to the max token limit) and a grammar with a length
// limit per lesson (maxLength 90, 1 to 4 lessons). The model then always
// closes the JSON: 60-120 answer tokens at most.
export const PATTERN_REVIEW_LOCAL_MAX_TOKENS = 350;
export const PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL = `You are the weekly coach of a BTMM research desk. Research only, not financial advice.
You get one JSON brief: overall and per-setup record (scans, tp = target hit first, sl = stop hit first, none, open, graded, hit), the last graded cases (setup, pair, tf, bias, prob, res = TP / SL / NONE, bars, fcErrPips, fcDirOk) and the current lessons.
Write 3 or 4 short lessons (20 to 90 characters each) for the Pattern Agent to follow in its next scans.
Each lesson must name a setup or pair and one clear action, for example: "W second leg LONG lost 3 of 3: wait for the second leg to hold". Use only the numbers in the brief. Do not invent prices. Do not copy case rows. If the record is small, keep the old lessons.
Answer with one JSON object only: {"lessons":["one short lesson","another short lesson","third lesson"]}`;
export const PATTERN_REVIEW_LOCAL_SCHEMA = {
  type: "object",
  properties: {
    lessons: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", minLength: 12, maxLength: 90 } },
  },
  required: ["lessons"],
};

// ---------- local model prompt (Qwen3.5-0.8B backup; short brief) ----------

// The full prompt is 6,136 tokens (system 1,159 + brief 4,960: the 72 candle
// rows alone are 3,360) and cannot run on the phone's local model. The local
// brief drops the 18 setup rule texts and keeps the last PATTERN_LOCAL_CANDLES
// candles as [open,high,low,close] without timestamps: 2,726 tokens with the
// short system prompt below (40 candles). The answer shape is fixed by
// PATTERN_LOCAL_SCHEMA (llama-server grammar); the same validatePatternAnswer
// checks apply. Not financial advice.
export const PATTERN_LOCAL_CANDLES = 40;
export const PATTERN_LOCAL_MAX_TOKENS = 600;
export const PATTERN_SYSTEM_PROMPT_LOCAL = `You are the Pattern Agent of a one-person BTMM research desk. Research only, not financial advice. You never place orders and never give position sizes.
You read ONE chart of one time frame (M15, H1 or H8) from the JSON brief: candles are the last closed candles of that time frame, each row [open,high,low,close], oldest first; pip = the pip size; slMinPips 27, slBestMaxPips 30, slMaxPips 40; live = the price now; weekHigh / weekLow and monthHigh / monthLow are the boxes; on M15 the Asia range box is asiaHigh, asiaLow, asiaMid, asiaPips; swingHigh / swingLow; record (graded results: tp, sl, none, open); lessons (max 6 short notes).
Pick the single best BTMM-style setup at the right edge of the chart, at live (the price now; the candles end at the last CLOSED candle, which can be far from live).
Common shapes: Asia range TYP1, TYP2 and TYP3 on M15; W second leg (sweep to a low, bounce, second leg holds above the low -> LONG, stop under the W low); M second leg (sweep to a high, pullback, second leg fails under the high -> SHORT, stop above the M high).
Rules:
- Use only the numbers in the brief. All prices (from, tp, sl, forecast) must be on the brief's price scale, near live. Never copy numbers from this prompt.
- No clean setup at the right edge: answer bias NONE with a short note (max 60 chars).
- side LONG allows only LONG; side SHORT only SHORT; side BOTH allows both. If the clean setup is on the other side, answer bias NONE.
- LONG needs tp > live and sl < live. SHORT needs tp < live and sl > live. tp = a realistic next target (box edge / box low / box high, swing level). sl = 27 to 30 pips from live (aim 27-30); never closer than 27 pips and never more than 40 pips; if a wider stop is needed, answer bias NONE. This overrides the stop words in the shape rules. from = where the pattern started.
- If the target is already behind live, answer bias NONE.
- forecast = exactly 5 next candles of the time frame, each [o,h,l,c] (no time), starting near live, following the expected path, ending nearer tp than sl. Every candle: h >= max(o,c), l <= min(o,c), h > l (not flat).
- prob = whole number 50-95 that tp is reached before sl within horizonBars candles. Follow the lessons when they fit. Weak setup record: lower prob. A setup with 6 or more graded scans and a hit rate of 50 % or less: answer bias NONE.
- setup = one short name, max 24 characters (for example "W second leg", "M second leg", "TYP2").
Reply with one JSON object only. For a setup give: bias, setup, prob, from, tp, sl, forecast. For no setup give: bias "NONE" and note.`;

export const PATTERN_LOCAL_SCHEMA = {
  type: "object",
  properties: {
    bias: { type: "string", enum: ["LONG", "SHORT", "NONE"] },
    setup: { type: "string" },
    prob: { type: "integer" },
    from: { type: "number" },
    tp: { type: "number" },
    sl: { type: "number" },
    forecast: { type: "array", minItems: 5, maxItems: 5, items: { type: "array", minItems: 4, maxItems: 4, items: { type: "number" } } },
    note: { type: "string" },
  },
  required: ["bias"],
};

/** Brief for the local model: same payload minus `setups`, last 40 candles as [o,h,l,c]. */
export function patternLocalPayload(payload) {
  const p = JSON.parse(JSON.stringify(payload || {}));
  delete p.setups;
  p.candles = (Array.isArray(p.candles) ? p.candles : []).slice(-PATTERN_LOCAL_CANDLES).map((c) => [c[1], c[2], c[3], c[4]]);
  return p;
}

// ---------- the agent's record, blend and grading ----------

function hitRate(e) {
  return e.graded > 0 ? round(e.tp / e.graded, 2) : null;
}

// Scan list -> { overall: {scans, tp, sl, none, open, graded, hit}, setups:
// [{setup, scans, tp, sl, none, open, graded, hit}] } sorted by graded desc.
export function computeRecord(scans) {
  const ov = { scans: 0, tp: 0, sl: 0, none: 0, open: 0, graded: 0, hit: null };
  const by = new Map();
  for (const s of Array.isArray(scans) ? scans : []) {
    if (!s || typeof s !== "object") continue;
    const res = s.outcome && s.outcome.res;
    const key = normSetup(s.setup);
    let e = by.get(key);
    if (!e) {
      e = { setup: s.setup || "", scans: 0, tp: 0, sl: 0, none: 0, open: 0, graded: 0, hit: null };
      by.set(key, e);
    }
    if (s.setup) e.setup = s.setup;
    e.scans++;
    if (res === "NODATA") continue;
    ov.scans++;
    if (res === "TP") {
      e.tp++;
      ov.tp++;
    } else if (res === "SL") {
      e.sl++;
      ov.sl++;
    } else if (res === "NONE") {
      e.none++;
      ov.none++;
    } else {
      e.open++;
      ov.open++;
    }
  }
  for (const e of by.values()) {
    e.graded = e.tp + e.sl;
    e.hit = hitRate(e);
  }
  ov.graded = ov.tp + ov.sl;
  ov.hit = hitRate(ov);
  const setups = Array.from(by.values()).sort((a, b) => b.graded - a.graded || b.scans - a.scans || String(a.setup).localeCompare(String(b.setup)));
  return { overall: ov, setups };
}

// Record used for this setup: its own row once it has 3 graded scans, else the overall row.
export function recordPick(record, setup) {
  const key = normSetup(setup);
  const own = key && record && Array.isArray(record.setups) ? record.setups.find((e) => normSetup(e.setup) === key) : null;
  if (own && own.graded >= PATTERN_RECORD_LABEL_MIN) return { graded: own.graded, tp: own.tp, sl: own.sl, hit: own.hit, own: true };
  const o = (record && record.overall) || { graded: 0, tp: 0, sl: 0, hit: null };
  return { graded: o.graded || 0, tp: o.tp || 0, sl: o.sl || 0, hit: o.hit, own: false };
}

/**
 * Blend the model probability with the real record (percent units):
 *   raw = (6 * p_ai + 100 * tp_first) / (6 + graded)
 * (6 pseudo-counts at the model probability, then each graded scan is one
 * win or loss). Returns { shown (50-95 or null = NO SETUP), raw, tp, graded,
 * label ("6/9" when 3+ graded, else ""), none, reason ("record" | "low" | null) }.
 */
export function blendProbability(pAi, record, setup) {
  const p = Math.max(PATTERN_PROB_MIN, Math.min(PATTERN_PROB_MAX, Math.round(Number(pAi))));
  const sel = recordPick(record, setup);
  const raw = (PATTERN_BLEND_PRIOR * p + 100 * sel.tp) / (PATTERN_BLEND_PRIOR + sel.graded);
  const label = sel.graded >= PATTERN_RECORD_LABEL_MIN ? sel.tp + "/" + sel.graded : "";
  if (sel.graded >= PATTERN_RECORD_BLOCK_MIN && sel.tp / sel.graded <= PATTERN_RECORD_BLOCK_HIT) {
    return { shown: null, raw: round(raw, 2), tp: sel.tp, graded: sel.graded, label: sel.tp + "/" + sel.graded, none: true, reason: "record" };
  }
  const r = Math.round(raw);
  if (r < PATTERN_PROB_MIN) return { shown: null, raw: round(raw, 2), tp: sel.tp, graded: sel.graded, label, none: true, reason: "low" };
  return { shown: Math.max(PATTERN_PROB_MIN, Math.min(PATTERN_PROB_MAX, r)), raw: round(raw, 2), tp: sel.tp, graded: sel.graded, label, none: false, reason: null };
}

// Last `max` graded cases (TP / SL / NONE), newest graded first.
export function recentCases(scans, max) {
  const lim = max == null ? PATTERN_RECENT_MAX : max;
  return (Array.isArray(scans) ? scans : [])
    .filter((s) => s && s.outcome && (s.outcome.res === "TP" || s.outcome.res === "SL" || s.outcome.res === "NONE"))
    .slice()
    .sort((a, b) => (b.outcome.gradedAt || 0) - (a.outcome.gradedAt || 0))
    .slice(0, lim)
    .map(caseRow);
}

function caseRow(s) {
  return {
    at: new Date((s.at || 0) * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC",
    e8: s.e8,
    tf: patternTf(s.tf) || "H1",
    setup: s.setup,
    bias: s.bias,
    prob: s.prob,
    res: s.outcome.res,
    bars: s.outcome.bars,
    fcErrPips: s.fc ? s.fc.errPips : null,
    fcDirOk: s.fc ? s.fc.dirOk : null,
  };
}

/**
 * Grade one scan with the real candles of its time frame (closed bars after
 * the scan only: row time > scan.lastTs and row time + tfSec <= now). A scan
 * without tf is an old H1 scan.
 * Outcome: TP (target first), SL (stop first; a candle that touches both
 * counts as SL), OPEN (still running), NONE (neither within horizonBars
 * candles: 96 M15 = 24 h, 24 H1 = 1 day, 24 H8 = 8 days), NODATA (left as is
 * here; gradePatternScans sets it).
 * Forecast score: after 5 closed bars of the time frame, real close minus the
 * last ghost close in pips, and whether the direction (from live at scan) was
 * right.
 */
export function gradeScan(scan, rowsArg, now) {
  if (!scan || typeof scan !== "object") return scan;
  const out = Object.assign({}, scan);
  const tf = patternTf(out.tf) || "H1";
  const tfSec = PATTERN_TF_SEC[tf];
  const gradeBars = PATTERN_TF_GRADE_BARS[tf];
  if (!out.outcome || typeof out.outcome !== "object") out.outcome = { res: "OPEN", bars: 0, at: 0, gradedAt: 0 };
  if (out.fc === undefined) out.fc = null;
  const res0 = out.outcome.res;
  const final = res0 === "TP" || res0 === "SL" || res0 === "NONE" || res0 === "NODATA";
  if (final && out.fc) return out;
  const pip = Number(out.pip) > 0 ? Number(out.pip) : 1;
  const rows = (Array.isArray(rowsArg) ? rowsArg : [])
    .filter((r) => Array.isArray(r) && r.length >= 5 && r[0] > out.lastTs && r[0] + tfSec <= now)
    .slice()
    .sort((a, b) => a[0] - b[0]);
  if (!out.fc && rows.length >= PATTERN_FORECAST_N && Array.isArray(out.forecast) && out.forecast.length === PATTERN_FORECAST_N) {
    const realC = rows[PATTERN_FORECAST_N - 1][4];
    const fcC = out.forecast[PATTERN_FORECAST_N - 1][3];
    const dReal = realC - out.live;
    const dFc = fcC - out.live;
    out.fc = {
      errPips: round((realC - fcC) / pip, 1),
      dirOk: dReal === 0 || dFc === 0 ? null : Math.sign(dReal) === Math.sign(dFc),
      at: rows[PATTERN_FORECAST_N - 1][0] + tfSec,
    };
  }
  if (final) return out;
  const long = out.bias === "LONG";
  let res = "OPEN";
  let bars = 0;
  let resAt = 0;
  const n = Math.min(rows.length, gradeBars);
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    const hitTp = long ? r[2] >= out.tp : r[3] <= out.tp;
    const hitSl = long ? r[3] <= out.sl : r[2] >= out.sl;
    if (hitSl) {
      res = "SL"; // a candle that touches both counts as SL
      bars = i + 1;
      resAt = r[0] + tfSec;
      break;
    }
    if (hitTp) {
      res = "TP";
      bars = i + 1;
      resAt = r[0] + tfSec;
      break;
    }
  }
  if (res === "OPEN" && rows.length >= gradeBars) {
    res = "NONE";
    bars = gradeBars;
    resAt = rows[gradeBars - 1][0] + tfSec;
  }
  if (res === "OPEN") {
    out.outcome = { res: "OPEN", bars: rows.length, at: 0, gradedAt: 0 };
  } else {
    out.outcome = { res, bars, at: resAt, gradedAt: (out.outcome && out.outcome.gradedAt) || now };
  }
  return out;
}

/**
 * Grade all saved scans (newest first). Pairs without chart data are marked
 * NODATA after 2 days. Returns { ok, changed, scans, graded }.
 */
export async function gradePatternScans(env, now, opts = {}) {
  return withScanLock(async () => {
    const scans = await readScans(env);
    if (!scans.length) return { ok: true, changed: 0, scans, graded: 0 };
    let st = opts.state || null;
    if (!st) {
      try {
        st = await env.ALERTS.get("state", "json");
      } catch (_) {}
    }
    // Chart rows per time frame; a scan grades on the rows of its own time frame.
    const chartsOf = (tf) => {
      const src = tf === "M15" ? { v: M15_CHART_VERSION, key: "m15", obj: st && st.m15charts } : tf === "H8" ? { v: H8_CHART_VERSION, key: "h8", obj: st && st.h8charts } : { v: H1_CHART_VERSION, key: "h1", obj: st && st.h1charts };
      return src.obj && src.obj.v === src.v && src.obj.symbols ? { key: src.key, symbols: src.obj.symbols } : null;
    };
    const charts = { M15: chartsOf("M15"), H1: chartsOf("H1"), H8: chartsOf("H8") };
    let changed = 0;
    const next = scans.map((s) => {
      if (!s || typeof s !== "object") return s;
      const res0 = s.outcome && s.outcome.res;
      const final = res0 === "TP" || res0 === "SL" || res0 === "NONE" || res0 === "NODATA";
      if (final && s.fc) return s;
      const tf = patternTf(s.tf) || "H1";
      const src = charts[tf];
      const rec = src ? src.symbols[s.e8] : null;
      const rows = rec && Array.isArray(rec[src.key]) ? rec[src.key] : null;
      let g;
      if (!rows || !rows.length) {
        if (now - (s.at || 0) > PATTERN_EXPIRE_SEC) {
          g = Object.assign({}, s, { outcome: final ? s.outcome : { res: "NODATA", bars: 0, at: now, gradedAt: now } });
        } else {
          return s;
        }
      } else {
        g = gradeScan(s, rows, now);
        // Data window gone (e.g. an old M15 scan after the 58 h buffer): stop waiting.
        if (!final && g.outcome && g.outcome.res === "OPEN" && now - (g.at || 0) > PATTERN_EXPIRE_SEC) {
          g = Object.assign({}, g, { outcome: { res: "NODATA", bars: g.outcome.bars || 0, at: now, gradedAt: now } });
        }
      }
      if (JSON.stringify(g) !== JSON.stringify(s)) changed++;
      return g;
    });
    if (changed) await env.ALERTS.put(PATTERN_SCANS_KEY, JSON.stringify(next.slice(0, PATTERN_SCANS_MAX)));
    const graded = next.filter((s) => s && s.outcome && (s.outcome.res === "TP" || s.outcome.res === "SL")).length;
    return { ok: true, changed, scans: next, graded };
  });
}

// ---------- answer checks ----------

/**
 * Check the model answer against the chart (info from patternChartInfo).
 * Returns { ok: true, none: true, ... } for NONE / low probability;
 * { ok: true, none: false, bias, setup, probAi, tp, sl, from, forecast } for
 * a LONG / SHORT call; { ok: false, err } when a number is not usable.
 */
export function validatePatternAnswer(ans, info) {
  if (!ans || typeof ans !== "object" || Array.isArray(ans)) return { ok: false, err: "reply is not an object" };
  const bias = String(ans.bias == null ? "" : ans.bias).trim().toUpperCase();
  if (bias === "NONE") return { ok: true, none: true, bias: "NONE", note: cleanText(ans.note, 70) };
  if (bias !== "LONG" && bias !== "SHORT") return { ok: false, err: "bias must be LONG, SHORT or NONE" };
  const prec = info.prec;
  const pip = info.pip;
  const live = info.live;
  const setup = cleanText(ans.setup, 24);
  if (!setup) return { ok: false, err: "setup is empty" };
  const probN = Number(ans.prob);
  if (!Number.isFinite(probN)) return { ok: false, err: "prob is not a number" };
  const probRaw = Math.round(probN);
  if (probRaw < PATTERN_PROB_MIN) return { ok: true, none: true, bias: "NONE", note: cleanText(ans.note, 70) || "low probability", lowProb: true };
  const probAi = Math.max(PATTERN_PROB_MIN, Math.min(PATTERN_PROB_MAX, probRaw));
  if (!(Number(ans.tp) > 0) || !(Number(ans.sl) > 0) || !(Number(ans.from) > 0)) return { ok: false, err: "tp, sl and from must be prices" };
  const tp = roundTo(Number(ans.tp), prec);
  const sl = roundTo(Number(ans.sl), prec);
  const from = roundTo(Number(ans.from), prec);
  if (tp === sl) return { ok: false, err: "tp equals sl" };
  if (bias === "LONG" && !(sl < live && live < tp)) return { ok: false, err: "LONG needs sl < live < tp" };
  if (bias === "SHORT" && !(tp < live && live < sl)) return { ok: false, err: "SHORT needs tp < live < sl" };
  const slPips = round(Math.abs(live - sl) / pip, 1);
  if (slPips < PATTERN_SL_MIN_PIPS) return { ok: false, err: "sl too close: " + slPips + " pips (need 27-30, max 40)" };
  if (slPips > PATTERN_SL_MAX_PIPS) return { ok: false, err: "sl too wide: " + slPips + " pips (need 27-30, max 40)" };
  const range = Math.max(info.hi72 - info.lo72, pip);
  const minPx = info.lo72 - 3 * range;
  const maxPx = info.hi72 + 3 * range;
  if (sl < minPx || sl > maxPx || tp < minPx || tp > maxPx) return { ok: false, err: "tp / sl too far from the chart" };
  if (from < info.lo72 || from > info.hi72) return { ok: false, err: "from is outside the chart" };
  const fc = ans.forecast;
  if (!Array.isArray(fc) || fc.length !== PATTERN_FORECAST_N) return { ok: false, err: "forecast must have 5 candles" };
  const fcLo = Math.min(info.lo72, sl, tp, from) - 2 * range;
  const fcHi = Math.max(info.hi72, sl, tp, from) + 2 * range;
  const out = [];
  for (let i = 0; i < fc.length; i++) {
    const c = fc[i];
    if (!Array.isArray(c) || c.length !== 4 || !c.every((x) => typeof x === "number" && Number.isFinite(x) && x > 0)) return { ok: false, err: "forecast candle " + (i + 1) + " must be [o,h,l,c]" };
    const o = roundTo(c[0], prec);
    const h = roundTo(c[1], prec);
    const l = roundTo(c[2], prec);
    const cl = roundTo(c[3], prec);
    if (!(h >= Math.max(o, cl) && l <= Math.min(o, cl) && h > l)) return { ok: false, err: "forecast candle " + (i + 1) + " has bad OHLC" };
    if (h - l < pip) return { ok: false, err: "forecast candle " + (i + 1) + " is flat" };
    if (l < fcLo || h > fcHi) return { ok: false, err: "forecast candle " + (i + 1) + " is outside a sane range" };
    out.push([o, h, l, cl]);
  }
  if (Math.abs(out[0][0] - live) > range) return { ok: false, err: "forecast does not start at the live price" };
  const end = out[4][3];
  if (!(Math.abs(end - tp) < Math.abs(end - sl))) return { ok: false, err: "forecast does not end nearer tp than sl" };
  return { ok: true, none: false, bias, setup, probAi, tp, sl, from, forecast: out };
}

// ---------- Gemini call ----------

export async function askGemini(key, model, brief, systemPrompt, fetchImpl = fetch, timeoutMs = 45000, retryMs = 1500, extraParts = null) {
  const url = GEMINI_URL + encodeURIComponent(model) + ":generateContent";
  const parts = [{ text: brief }].concat(Array.isArray(extraParts) ? extraParts : []);
  const body = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts }],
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

// ---------- brief ----------

export function buildPatternBriefPayload(info, record, recent, lessons, side) {
  const rec = record || { overall: { scans: 0, tp: 0, sl: 0, none: 0, open: 0, graded: 0, hit: null }, setups: [] };
  const tf = patternTf(info.tf) || "H1";
  return {
    sym: info.e8,
    tf,
    tfSec: PATTERN_TF_SEC[tf],
    prec: info.prec,
    pip: info.pip,
    slMinPips: PATTERN_SL_MIN_PIPS,
    slBestMaxPips: PATTERN_SL_BEST_MAX_PIPS,
    slMaxPips: PATTERN_SL_MAX_PIPS,
    live: info.live,
    bid: info.bid,
    ask: info.ask,
    side: patternSide(side),
    horizonBars: PATTERN_TF_GRADE_BARS[tf],
    candles: info.candles,
    weekHigh: info.weekHigh,
    weekLow: info.weekLow,
    monthHigh: info.monthHigh == null ? null : info.monthHigh,
    monthLow: info.monthLow == null ? null : info.monthLow,
    adrPips: info.adrPips,
    dayOpen: info.dayOpen,
    swingHigh: info.swingHigh,
    swingLow: info.swingLow,
    asiaHigh: info.asiaHigh == null ? null : info.asiaHigh,
    asiaLow: info.asiaLow == null ? null : info.asiaLow,
    asiaMid: info.asiaMid == null ? null : info.asiaMid,
    asiaPips: info.asiaPips == null ? null : info.asiaPips,
    asiaDay: info.asiaDay == null ? null : info.asiaDay,
    asiaForming: !!info.asiaForming,
    pipsToSwingHigh: info.pipsToSwingHigh,
    pipsToSwingLow: info.pipsToSwingLow,
    setups: PATTERN_LIBRARY.map((s) => ({ id: s.id, name: s.name, dir: s.dir, rule: s.rule })),
    record: { overall: rec.overall, setups: (rec.setups || []).slice(0, PATTERN_RECORD_SETUPS_MAX) },
    recent: recent || [],
    lessons: lessons || [],
  };
}

export function patternBriefText(payload) {
  return (
    JSON.stringify(payload) +
    "\nScan " + payload.sym + " " + payload.tf + " now. Pick the single best setup at the right edge of the chart, at live (the price now; lastClose is only the last closed candle). If there is no clean setup (or it is not on the side the brief allows, or the target is already behind live), answer bias NONE. Use only the numbers in this brief. Answer with one JSON object only."
  );
}

// ---------- one scan ----------

/**
 * Run one scan of pair e8 at now (UTC seconds), time frame opts.tf (default
 * M15, the widget default) and side filter opts.side (default BOTH).
 * Returns { ok: true, result } or { ok: false, status, error }.
 * opts: { tf, side, state, geminiKey, model, fetchImpl, timeoutMs, retryMs }
 */
export async function runPatternAgent(env, now, e8, opts = {}) {
  const t0 = Date.now();
  const sym = String(e8 == null ? "" : e8).trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(sym)) return { ok: false, status: 400, error: "bad pair" };
  const tf = patternTf(opts.tf == null ? PATTERN_DEFAULT_TF : opts.tf);
  if (!tf) return { ok: false, status: 400, error: "bad time frame" };
  if ((await readKillSwitch(env)).off) return { ok: false, status: 409, error: KILL_MSG };
  const side = patternSide(opts.side);
  let st = opts.state || null;
  if (!st) {
    try {
      st = await env.ALERTS.get("state", "json");
    } catch (_) {}
  }
  const info = patternChartInfo(st, sym, now, tf);
  if (!info) return { ok: false, status: 503, error: "no " + tf + " chart for " + sym + " yet" };
  const useLocal = opts.local === true;
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  if (!useLocal && !key) return { ok: false, status: 503, error: "AI key is not set" };
  // Daily Gemini soft cap (GEMINI_DAY_CAP calls per UTC day): no Gemini call after the cap; Auto mode uses the local model.
  if (!useLocal && geminiDayCapped(await readAiState(env), now)) return { ok: false, status: 429, error: "Daily AI cap reached (" + GEMINI_DAY_CAP + " calls today): no more model calls until 00:00 UTC." };
  const model = useLocal ? localModelLabel(env, opts.localOpts || {}) : opts.model || env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT;
  let g = { scans: [] };
  try {
    g = await gradePatternScans(env, now, { state: st });
  } catch (_) {}
  const scans = Array.isArray(g.scans) ? g.scans : [];
  const record = computeRecord(scans);
  const lessonsDoc = await readLessons(env);
  const lessons = lessonsDoc && Array.isArray(lessonsDoc.lessons) ? lessonsDoc.lessons.slice(0, PATTERN_LESSONS_MAX) : [];
  const payload = buildPatternBriefPayload(info, record, recentCases(scans, PATTERN_RECENT_MAX), lessons, side);
  // One retry when the reply is not JSON or fails the checks (the rules are in
  // the prompt, but the model sometimes puts SL / TP on the wrong side of live).
  // Local model (opts.local): short prompt + grammar schema, same checks.
  const briefTxt = patternBriefText(useLocal ? patternLocalPayload(payload) : payload);
  let ans = null;
  let v = null;
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let text;
    const userTxt = attempt === 0 ? briefTxt : briefTxt + "\nYour last answer failed the checks: " + lastErr +
      ". Answer again with one JSON object only. Rules: tp and sl are relative to live (the price now), not to the last closed candle close; LONG needs tp > live and sl < live; SHORT needs tp < live and sl > live; the stop loss must be 27 to 30 pips from live (never more than 40 pips); if no valid stop fits, answer bias NONE; forecast starts near live; if the target is already behind live, answer bias NONE.";
    if (useLocal) {
      const lr = await runLocalJob(
        env,
        now,
        PATTERN_SYSTEM_PROMPT_LOCAL,
        userTxt,
        Object.assign({ schema: PATTERN_LOCAL_SCHEMA, schemaName: "pattern_answer", maxTokens: PATTERN_LOCAL_MAX_TOKENS, timeoutMs: 600000 }, opts.localOpts || {})
      );
      if (!lr || !lr.ok) return { ok: false, status: 503, error: String((lr && lr.error) || "local model failed").slice(0, 160) };
      text = lr.text;
    } else {
      try {
        text = await askGemini(key, model, userTxt, PATTERN_SYSTEM_PROMPT, opts.fetchImpl || fetch, opts.timeoutMs || 45000, opts.retryMs == null ? 1500 : opts.retryMs);
        await noteGeminiOk(env, now);
      } catch (e) {
        const em = String((e && e.message) || e).slice(0, 160);
        await noteGeminiFail(env, now, em);
        return { ok: false, status: 502, error: "AI call failed: " + em };
      }
    }
    ans = parseGeminiJson(text);
    if (!ans) {
      lastErr = "reply was not JSON";
      v = null;
      continue;
    }
    v = validatePatternAnswer(ans, info);
    if (v.ok) break;
    lastErr = v.err;
  }
  if (!ans) return { ok: false, status: 502, error: "AI reply was not JSON" };
  if (!v || !v.ok) return { ok: false, status: 502, error: "AI reply failed checks: " + (v ? v.err : lastErr) };
  const ms = Math.max(1, Date.now() - t0);
  const et = etHm(now);
  const base = {
    ok: true,
    v: PATTERN_V,
    e8: sym,
    name: info.name,
    tf,
    prec: info.prec,
    pip: info.pip,
    live: info.live,
    at: now,
    et,
    ms,
    model,
    candles: info.candles,
  };
  const noneWhy = v.note ? " \u00b7 " + cleanText(v.note, 60) : "";
  if (v.none) {
    return {
      ok: true,
      result: Object.assign(base, {
        bias: "NONE",
        setup: "",
        prob: null,
        probAi: null,
        record: "",
        tp: null,
        sl: null,
        from: null,
        tpPips: null,
        slPips: null,
        forecast: [],
        note: "no clean setup" + noneWhy + " \u00b7 " + et + " ET",
      }),
    };
  }
  if ((side === "LONG" && v.bias !== "LONG") || (side === "SHORT" && v.bias !== "SHORT")) {
    // Side filter: the desk allows one direction only; the other direction is no signal.
    return {
      ok: true,
      result: Object.assign(base, {
        bias: "NONE",
        setup: v.setup,
        prob: null,
        probAi: v.probAi,
        record: "",
        tp: null,
        sl: null,
        from: null,
        tpPips: null,
        slPips: null,
        forecast: [],
        note: (side === "LONG" ? "side filter: LONG only" : "side filter: SHORT only") + " \u00b7 " + et + " ET",
      }),
    };
  }
  const bl = blendProbability(v.probAi, record, v.setup);
  if (bl.none) {
    const note = bl.reason === "record" ? v.setup + " \u00b7 record " + bl.label + " \u00b7 no trade \u00b7 " + et + " ET" : "no clean setup" + noneWhy + " \u00b7 " + et + " ET";
    return {
      ok: true,
      result: Object.assign(base, {
        bias: "NONE",
        setup: v.setup,
        prob: null,
        probAi: v.probAi,
        record: bl.label,
        tp: null,
        sl: null,
        from: null,
        tpPips: null,
        slPips: null,
        forecast: [],
        note,
      }),
    };
  }
  const one = (n) => Number(n).toFixed(1);
  const dec = (n) => (n < 0 ? "\u2212" + one(Math.abs(n)) : "+" + one(n));
  const tpPips = round((v.bias === "LONG" ? v.tp - info.live : info.live - v.tp) / info.pip, 1);
  const slPips = round((v.bias === "LONG" ? info.live - v.sl : v.sl - info.live) / info.pip, 1);
  const note = v.setup + " off " + fmtPx(v.from, info.prec) + " \u00b7 TP " + fmtPx(v.tp, info.prec) + " (" + dec(tpPips) + ") \u00b7 SL " + fmtPx(v.sl, info.prec) + " (" + dec(-slPips) + ") \u00b7 " + et + " ET";
  const result = Object.assign(base, {
    bias: v.bias,
    setup: v.setup,
    prob: bl.shown,
    probAi: v.probAi,
    record: bl.label,
    recordGraded: bl.graded,
    tp: v.tp,
    sl: v.sl,
    from: v.from,
    tpPips,
    slPips,
    forecast: v.forecast,
    note,
  });
  const scan = {
    id: sym + "-" + now,
    e8: sym,
    tf,
    at: now,
    lastTs: info.lastTs,
    live: info.live,
    prec: info.prec,
    pip: info.pip,
    bias: v.bias,
    setup: v.setup,
    pAi: v.probAi,
    prob: bl.shown,
    record: bl.label,
    from: v.from,
    tp: v.tp,
    sl: v.sl,
    forecast: v.forecast,
    outcome: { res: "OPEN", bars: 0, at: 0, gradedAt: 0 },
    fc: null,
  };
  await withScanLock(async () => {
    const cur = await readScans(env);
    cur.unshift(scan);
    await env.ALERTS.put(PATTERN_SCANS_KEY, JSON.stringify(cur.slice(0, PATTERN_SCANS_MAX)));
  });
  return { ok: true, result };
}

// ---------- weekly self-review ("coach") ----------

/** Lessons list from the model: max 6 short unique strings. */
export function sanitizeLessons(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const x of arr) {
    const s = cleanText(x, PATTERN_LESSON_CHARS);
    if (s.length < 4) continue;
    if (out.indexOf(s) >= 0) continue;
    out.push(s);
    if (out.length >= PATTERN_LESSONS_MAX) break;
  }
  return out;
}

/** True when the weekly review is due: Sunday after 10:00 UTC, not run today, >= 5 new graded scans. */
export function patternReviewDue(now, lastAt, newGraded) {
  const d = new Date(now * 1000);
  if (d.getUTCDay() !== PATTERN_REVIEW_DOW) return false;
  if (d.getUTCHours() * 60 + d.getUTCMinutes() < PATTERN_REVIEW_MIN_UTC) return false;
  if (lastAt && utcDay(lastAt) === utcDay(now)) return false;
  return (Number(newGraded) || 0) >= PATTERN_REVIEW_MIN_NEW;
}

/** Number of scans graded after lastAt (TP / SL / NONE). */
export function countNewGraded(scans, lastAt) {
  const t = Number(lastAt) || 0;
  return (Array.isArray(scans) ? scans : []).filter((s) => s && s.outcome && (s.outcome.res === "TP" || s.outcome.res === "SL" || s.outcome.res === "NONE") && (s.outcome.gradedAt || 0) > t).length;
}

// One local model review call (Qwen3.5-0.8B, memory guard, server start /
// stop in runLocalJob). Same brief as Gemini, short local coach prompt, and
// the grammar schema fixes the answer shape and lesson length. Returns
// { ok: true, text, model } or { ok: false, error }.
async function askReviewLocal(env, now, briefTxt, opts) {
  const lr = await runLocalJob(
    env,
    now,
    PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL,
    briefTxt,
    Object.assign({ schema: PATTERN_REVIEW_LOCAL_SCHEMA, schemaName: "pattern_review", maxTokens: PATTERN_REVIEW_LOCAL_MAX_TOKENS, timeoutMs: 600000 }, opts.localOpts || {})
  );
  if (!lr || !lr.ok) return { ok: false, error: "local model failed: " + String((lr && lr.error) || "unknown error").slice(0, 160) };
  return { ok: true, text: lr.text, model: localModelLabel(env, opts.localOpts || {}) };
}

// Last failed local review attempt (seconds). Stops the 2-minute tick from
// starting a slow local review again and again when it fails.
let reviewLocalTryAt = 0;

/**
 * One "coach" call: reads the record, the last 20 graded cases and the
 * current lessons, saves at most 6 short lessons in KV key pattern_lessons
 * (history: last 10 sets). Text only. The Gemini call runs first; a Gemini
 * quota error (or opts.local: true, or quota already out in maybePatternReview)
 * runs one local Qwen3.5-0.8B call with the same brief, the short local coach
 * prompt and the PATTERN_REVIEW_LOCAL_SCHEMA grammar, unless opts.allowLocal
 * is false (Gemini only mode). The saved doc records the model that wrote the
 * lessons. Returns { ok, doc, model } or { ok: false, error }.
 */
export async function runPatternReview(env, now, opts = {}) {
  if ((await readKillSwitch(env)).off) return { ok: false, error: KILL_AI_ERR };
  const useLocal = opts.local === true;
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  if (!useLocal && !key) return { ok: false, error: "AI key is not set" };
  if (!useLocal && geminiDayCapped(await readAiState(env), now)) {
    return { ok: false, error: "Daily AI cap reached (" + GEMINI_DAY_CAP + " calls today): no more model calls until 00:00 UTC." + (opts.allowLocal === false ? " (local backup is off: AI engine is Gemini only)" : "") };
  }
  const model = opts.model || env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT;
  let scans = Array.isArray(opts.scans) ? opts.scans : null;
  if (!scans) {
    let g = { scans: [] };
    try {
      g = await gradePatternScans(env, now, {});
    } catch (_) {}
    scans = g.scans || [];
  }
  const record = computeRecord(scans);
  if (record.overall.graded < PATTERN_REVIEW_MIN_NEW) return { ok: false, error: "not enough graded scans (" + record.overall.graded + ")" };
  const prev = await readLessons(env);
  const cur = prev && Array.isArray(prev.lessons) ? prev.lessons : [];
  const graded = scans
    .filter((s) => s && s.outcome && (s.outcome.res === "TP" || s.outcome.res === "SL" || s.outcome.res === "NONE"))
    .slice()
    .sort((a, b) => (b.outcome.gradedAt || 0) - (a.outcome.gradedAt || 0));
  const payload = {
    now: new Date(now * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC",
    overall: record.overall,
    setups: record.setups.slice(0, PATTERN_RECORD_SETUPS_MAX),
    recent: graded.slice(0, 20).map(caseRow),
    currentLessons: cur,
  };
  const briefTxt = JSON.stringify(payload);
  let ans = null;
  let modelUsed = "";
  if (useLocal) {
    const lr = await askReviewLocal(env, now, briefTxt, opts);
    if (!lr.ok) return lr;
    ans = parseGeminiJson(lr.text);
    modelUsed = lr.model;
  } else {
    try {
      const text = await askGemini(key, model, briefTxt, PATTERN_REVIEW_SYSTEM_PROMPT, opts.fetchImpl || fetch, opts.timeoutMs || 45000, opts.retryMs == null ? 1500 : opts.retryMs);
      await noteGeminiOk(env, now);
      ans = parseGeminiJson(text);
      modelUsed = model;
    } catch (e) {
      const em = String((e && e.message) || e).slice(0, 160);
      await noteGeminiFail(env, now, em);
      // Gemini quota out: one local backup call (not in Gemini only mode). Other errors keep the old lessons.
      if (!isGeminiQuotaError(em) || opts.allowLocal === false) {
        return { ok: false, error: "AI call failed: " + em + (isGeminiQuotaError(em) && opts.allowLocal === false ? " (local backup is off: AI engine is Gemini only)" : "") };
      }
      const lr = await askReviewLocal(env, now, briefTxt, opts);
      if (!lr.ok) return { ok: false, error: (lr.error + " (Gemini: " + em + ")").slice(0, 300) };
      ans = parseGeminiJson(lr.text);
      modelUsed = lr.model;
    }
  }
  const list = sanitizeLessons(ans && ans.lessons);
  if (!list.length) return { ok: false, error: "AI reply had no usable lessons" };
  const doc = await withScanLock(async () => {
    const old = await readLessons(env);
    const hist = old && Array.isArray(old.history) ? old.history.slice() : [];
    if (old && Array.isArray(old.lessons) && old.at) hist.unshift({ at: old.at, basedOn: old.basedOn || 0, lessons: old.lessons });
    const next = { v: 1, at: now, basedOn: record.overall.graded, model: modelUsed, lessons: list, history: hist.slice(0, PATTERN_LESSONS_HISTORY) };
    await env.ALERTS.put(PATTERN_LESSONS_KEY, JSON.stringify(next));
    return next;
  });
  return { ok: true, doc, model: modelUsed };
}

/** Tick helper: grade the scans and run the weekly review when due. The AI engine mode decides: local = local model; auto = Gemini, local backup while the Gemini quota is out; gemini = Gemini only (no local backup). */
export async function maybePatternReview(env, now, opts = {}) {
  // Kill switch OFF: no grading and no weekly review while OFF (they resume on ON).
  if ((await readKillSwitch(env)).off) return { ok: true, skipped: true, reason: "kill switch OFF", changed: 0, graded: 0, newGraded: 0 };
  const g = await gradePatternScans(env, now, {});
  const scans = g.scans || [];
  const doc = await readLessons(env);
  const lastAt = doc && doc.at ? doc.at : 0;
  const newGraded = countNewGraded(scans, lastAt);
  const aiR = await readAiState(env);
  const botR = await readPatternBot(env);
  const mode = botR.settings.aiMode;
  const capped = geminiDayCapped(aiR, now);
  const base = { changed: g.changed, graded: g.graded, newGraded };
  if (!patternReviewDue(now, lastAt, newGraded)) return Object.assign({ ok: true, skipped: true, reason: "not due" }, base);
  const wantLocalReview = mode === "local" || (mode === "auto" && (aiR.quotaOut || capped));
  if (wantLocalReview) {
    // Local review (one try). After a failed local try the 2-minute tick waits PATTERN_REVIEW_LOCAL_RETRY_SEC.
    if (reviewLocalTryAt && now - reviewLocalTryAt < PATTERN_REVIEW_LOCAL_RETRY_SEC) {
      return Object.assign({ ok: true, skipped: true, reason: "local review retry later" }, base);
    }
    reviewLocalTryAt = now;
    const r = await runPatternReview(env, now, Object.assign({}, opts, { scans, local: true }));
    if (r && r.ok) reviewLocalTryAt = 0;
    return Object.assign(base, r);
  }
  // Gemini only mode: no local backup, and no Gemini call while the quota is out or the daily cap is reached.
  if (mode === "gemini" && (aiR.quotaOut || capped)) return Object.assign({ ok: true, skipped: true, reason: capped && !aiR.quotaOut ? "gemini daily cap reached" : "gemini quota out" }, base);
  const r = await runPatternReview(env, now, Object.assign({}, opts, { scans, allowLocal: mode !== "gemini" }));
  return Object.assign(base, r);
}

// ---------- the bot: settings, pair list, latest signals, auto scan ----------

/** Default bot settings: all three time frames on, both sides, local filter on, AI engine auto (Gemini first + local backup), slow local auto off. */
export function defaultPatternSettings() {
  return { tfs: { M15: true, H1: true, H8: true }, side: PATTERN_SIDE_DEFAULT, localFilter: true, aiMode: PATTERN_AI_MODE_DEFAULT, localAuto: false };
}

/** Clean settings doc: time frames ON, side BOTH, local filter ON, AI engine auto, slow local auto OFF by default. */
export function normalizePatternSettings(raw) {
  const d = defaultPatternSettings();
  const s = raw && typeof raw === "object" ? raw : {};
  const tfs = s.tfs && typeof s.tfs === "object" ? s.tfs : {};
  const out = {
    tfs: {},
    side: patternSide(s.side),
    localFilter: typeof s.localFilter === "boolean" ? s.localFilter : d.localFilter,
    aiMode: patternAiMode(s.aiMode) || d.aiMode,
    localAuto: typeof s.localAuto === "boolean" ? s.localAuto : d.localAuto,
  };
  for (const tf of PATTERN_TFS) out.tfs[tf] = typeof tfs[tf] === "boolean" ? tfs[tf] : d.tfs[tf];
  return out;
}

export function emptyPatternBot() {
  return { v: PATTERN_BOT_V, settings: defaultPatternSettings(), pairs: [], pairsAt: 0, last: {}, bar: {}, log: [], filter: null, updatedAt: 0, lastAutoAt: 0 };
}

/** Local filter stats doc: totals since `since`, last pass time, last blocked rows. */
function normalizePatternFilter(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    since: n(raw.since),
    at: n(raw.at),
    checked: n(raw.checked),
    passed: n(raw.passed),
    blocked: n(raw.blocked),
    lastBlocked: Array.isArray(raw.lastBlocked) ? raw.lastBlocked.filter((x) => x && typeof x === "object" && !Array.isArray(x)).slice(0, PATTERN_FILTER_BLOCKED_MAX) : [],
  };
}

/** Bot doc from KV key pattern_bot: settings, pairs (home screen widgets), latest result per pair|tf, scanned bar per pair|tf. */
export async function readPatternBot(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(PATTERN_BOT_KEY, "json");
  } catch (_) {}
  const b = emptyPatternBot();
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    b.settings = normalizePatternSettings(raw.settings);
    b.pairs = Array.isArray(raw.pairs) ? raw.pairs.map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z0-9]{2,12}$/.test(x)) : [];
    b.pairsAt = Number(raw.pairsAt) || 0;
    b.last = raw.last && typeof raw.last === "object" && !Array.isArray(raw.last) ? raw.last : {};
    b.bar = raw.bar && typeof raw.bar === "object" && !Array.isArray(raw.bar) ? raw.bar : {};
    b.log = Array.isArray(raw.log) ? raw.log.filter((x) => x && typeof x === "object" && !Array.isArray(x)).slice(0, PATTERN_LOG_MAX) : [];
    b.filter = normalizePatternFilter(raw.filter);
    b.updatedAt = Number(raw.updatedAt) || 0;
    b.lastAutoAt = Number(raw.lastAutoAt) || 0;
  }
  return b;
}

async function writePatternBot(env, bot, now) {
  bot.v = PATTERN_BOT_V;
  bot.updatedAt = now;
  await env.ALERTS.put(PATTERN_BOT_KEY, JSON.stringify(bot));
  return bot;
}

/**
 * Save the settings (dashboard): { side: "BOTH"|"LONG"|"SHORT" }, { tfs:
 * { M15: true, H1: false, H8: true } }, { localFilter: true|false }, { aiMode:
 * "auto"|"gemini"|"local" } and / or { localAuto: true|false }.
 * Only the keys sent change. Returns { ok: true, bot } or { ok: false, error }.
 */
export async function setPatternSettings(env, patch, now) {
  return withScanLock(async () => {
    const p = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : null;
    if (!p) return { ok: false, error: "Bad request: send { tfs }, { side }, { localFilter }, { aiMode } or { localAuto }." };
    const cur = await readPatternBot(env);
    const next = normalizePatternSettings(cur.settings);
    let touched = false;
    if ("side" in p) {
      const side = String(p.side == null ? "" : p.side).trim().toUpperCase();
      if (PATTERN_SIDES.indexOf(side) < 0) return { ok: false, error: "Bad side: use BOTH, LONG or SHORT." };
      next.side = side;
      touched = true;
    }
    if ("tfs" in p) {
      if (!p.tfs || typeof p.tfs !== "object" || Array.isArray(p.tfs)) return { ok: false, error: "Bad time frames: send { tfs: { M15: true, H1: false, H8: true } }." };
      let one = false;
      for (const tf of PATTERN_TFS) {
        if (typeof p.tfs[tf] === "boolean") {
          next.tfs[tf] = p.tfs[tf];
          one = true;
        }
      }
      if (!one) return { ok: false, error: "Bad time frames: use M15, H1 or H8 with true / false." };
      touched = true;
    }
    if ("localFilter" in p) {
      if (typeof p.localFilter !== "boolean") return { ok: false, error: "Bad local filter: send true or false." };
      next.localFilter = p.localFilter;
      touched = true;
    }
    if ("aiMode" in p) {
      const mode = patternAiMode(p.aiMode);
      if (!mode) return { ok: false, error: "Bad AI mode: use auto, gemini or local." };
      next.aiMode = mode;
      touched = true;
    }
    if ("localAuto" in p) {
      if (typeof p.localAuto !== "boolean") return { ok: false, error: "Bad slow local auto: send true or false." };
      next.localAuto = p.localAuto;
      touched = true;
    }
    if (!touched) return { ok: false, error: "Bad request: send { tfs }, { side }, { localFilter }, { aiMode } or { localAuto }." };
    cur.settings = next;
    await writePatternBot(env, cur, now);
    return { ok: true, bot: cur };
  });
}

/**
 * Set the pair list of the bot (Pattern Agent widgets on the home screen;
 * POST /api/pattern/pairs). The list follows the widgets: an empty list stops
 * the bot. Signals and bar marks of removed pairs are dropped.
 */
export async function setPatternPairs(env, pairs, now) {
  return withScanLock(async () => {
    if (!Array.isArray(pairs) || pairs.some((x) => typeof x !== "string")) return { ok: false, error: "Bad request: send { pairs: [...] }." };
    const want = [];
    for (const raw of pairs) {
      const s = String(raw).trim().toUpperCase();
      if (/^[A-Z0-9]{2,12}$/.test(s) && want.indexOf(s) < 0) want.push(s);
    }
    if (want.length > PATTERN_MAX_PAIRS) return { ok: false, error: "Too many pairs: maximum " + PATTERN_MAX_PAIRS + " at the same time." };
    const cur = await readPatternBot(env);
    const prev = cur.pairs.join(",");
    cur.pairs = want;
    cur.pairsAt = want.length ? now : 0;
    const keep = new Set(want);
    for (const k of Object.keys(cur.last)) if (!keep.has(k.split("|")[0])) delete cur.last[k];
    for (const k of Object.keys(cur.bar)) if (!keep.has(k.split("|")[0])) delete cur.bar[k];
    await writePatternBot(env, cur, now);
    return { ok: true, bot: cur, changed: prev !== want.join(",") };
  });
}

// ---------- slow local auto (local backup model: night + charging only) ----------

let localAutoBusy = false; // one background slow local scan at a time

/** Slow local auto doc (KV key pattern_local_auto): ET day, scans today, last scan time, last pair|tf. */
export async function readPatternLocalAuto(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(PATTERN_LOCAL_AUTO_KEY, "json");
  } catch (_) {}
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return { v: 1, day: String(r.day || "").slice(0, 10), count: n(r.count), lastAt: n(r.lastAt), lastKey: String(r.lastKey || "").slice(0, 40) };
}

async function writePatternLocalAuto(env, st) {
  await env.ALERTS.put(PATTERN_LOCAL_AUTO_KEY, JSON.stringify(st));
  return st;
}

/** True when the text of termux-battery-status says the phone is charging (status CHARGING or FULL). */
export function parseBatteryCharging(text) {
  try {
    const j = JSON.parse(String(text == null ? "" : text));
    const st = String((j && j.status) || "").toUpperCase();
    return st === "CHARGING" || st === "FULL";
  } catch (_) {
    return false;
  }
}

let batteryCache = { at: 0, charging: false };

/** Phone charging now (termux-battery-status, cached 60 s). Unknown / error -> false (no local scan). */
export function phoneCharging() {
  return new Promise((resolve) => {
    const nowMs = Date.now();
    if (batteryCache.at && nowMs - batteryCache.at < 60000) return resolve(batteryCache.charging);
    execFile("termux-battery-status", { timeout: 8000, maxBuffer: 65536 }, (err, stdout) => {
      const charging = !err && parseBatteryCharging(stdout);
      batteryCache = { at: Date.now(), charging };
      resolve(charging);
    });
  });
}

/**
 * Slow local auto decision (pure, no side effects). The local model is the active
 * engine when the AI engine is Local only, or Auto with the Gemini quota out. A slow
 * local scan runs only when Slow local auto is on, no other local job is running, the
 * time is 22:00-07:00 ET, the phone is charging, fewer than PATTERN_LOCAL_AUTO_MAX_DAY
 * scans ran today (ET day), at least PATTERN_LOCAL_AUTO_GAP_SEC passed since the last
 * slow scan, and one of the first PATTERN_LOCAL_AUTO_PAIRS pairs has a new closed M15
 * bar (bar mark older than the last closed M15 bar). The next scan rotates between
 * those pairs. Returns { due: true, pair, key, barTs, day } or { due: false, reason }.
 */
export function patternLocalAutoPlan(now, ctx = {}) {
  const s = ctx.settings || {};
  const ai = ctx.ai || {};
  const mode = patternAiMode(s.aiMode) || PATTERN_AI_MODE_DEFAULT;
  const engineLocal = mode === "local" || (mode === "auto" && (ai.quotaOut === true || ai.geminiCapped === true));
  if (!engineLocal) return { due: false, reason: mode === "gemini" ? "Gemini only mode" : "Gemini is ok" };
  if (s.localAuto !== true) return { due: false, reason: "Slow local auto is off" };
  if (ctx.busy === true) return { due: false, reason: "a local job is running" };
  if (!patternInLocalAutoWindow(now)) return { due: false, reason: "outside 22:00-07:00 ET" };
  if (ctx.charging !== true) return { due: false, reason: "phone is not charging" };
  const pairs = Array.isArray(ctx.pairs) ? ctx.pairs.slice(0, PATTERN_LOCAL_AUTO_PAIRS) : [];
  if (!pairs.length) return { due: false, reason: "no pairs" };
  const day = etDay(now);
  const st = ctx.autoState || {};
  const count = st.day === day ? Number(st.count) || 0 : 0;
  if (count >= PATTERN_LOCAL_AUTO_MAX_DAY) return { due: false, reason: "daily limit reached (" + PATTERN_LOCAL_AUTO_MAX_DAY + ")" };
  if (st.lastAt && now - st.lastAt < PATTERN_LOCAL_AUTO_GAP_SEC) return { due: false, reason: "wait " + Math.ceil((PATTERN_LOCAL_AUTO_GAP_SEC - (now - st.lastAt)) / 60) + " min" };
  const tf = PATTERN_LOCAL_AUTO_TF;
  const order = pairs.map((p) => p + "|" + tf);
  const pend = [];
  for (const pair of pairs) {
    const info = patternChartInfo(ctx.state, pair, now, tf);
    if (!info) continue;
    const key = pair + "|" + tf;
    if ((Number(ctx.bar && ctx.bar[key]) || 0) >= info.lastTs) continue;
    pend.push({ pair, key, barTs: info.lastTs });
  }
  if (!pend.length) return { due: false, reason: "no new M15 bar" };
  let pick = pend[0];
  const lastKey = String(st.lastKey || "");
  if (pend.length > 1 && lastKey) {
    const li = order.indexOf(lastKey);
    for (let k = 1; k <= order.length; k++) {
      const key = order[(li + k + order.length) % order.length];
      const found = pend.find((x) => x.key === key);
      if (found) { pick = found; break; }
    }
  }
  return { due: true, pair: pick.pair, key: pick.key, barTs: pick.barTs, day };
}

/** Run one slow local scan (M15, local model), log it and save an ERROR history row on failure. */
async function runLocalAutoScan(env, now, plan, opts = {}) {
  const t0 = Date.now();
  let r;
  try {
    r = await runPatternScan(env, now, plan.pair, Object.assign({}, opts, { tf: PATTERN_LOCAL_AUTO_TF, local: true }));
  } catch (e) {
    r = { ok: false, error: String((e && e.message) || e) };
  }
  const pms = Math.max(1, Date.now() - t0);
  if (r && r.ok) {
    if (typeof opts.log === "function") {
      try {
        const pr = r.result || {};
        opts.log("pattern " + plan.pair + " " + PATTERN_LOCAL_AUTO_TF + " ok " + pr.bias + (pr.prob != null ? " " + pr.prob + "% (AI " + pr.probAi + ")" : "") + " " + pms + " ms [local]");
      } catch (_) {}
    }
  } else {
    if (typeof opts.log === "function") {
      try {
        opts.log("pattern " + plan.pair + " " + PATTERN_LOCAL_AUTO_TF + " FAIL " + String((r && r.error) || "unknown").slice(0, 120) + " " + pms + " ms [local]");
      } catch (_) {}
    }
    // One try per bar: mark the bar and keep an ERROR row in the scan history.
    try {
      await withScanLock(async () => {
        const cur = await readPatternBot(env);
        const key = plan.pair + "|" + PATTERN_LOCAL_AUTO_TF;
        if ((cur.bar[key] || 0) < plan.barTs) cur.bar[key] = plan.barTs;
        const lg = { at: now, e8: plan.pair, tf: PATTERN_LOCAL_AUTO_TF, bias: "ERROR", setup: "", prob: null, note: ("[local] " + String((r && r.error) || "scan failed")).slice(0, 80), ms: pms, ok: false };
        cur.log = [lg].concat(Array.isArray(cur.log) ? cur.log : []).slice(0, PATTERN_LOG_MAX);
        cur.updatedAt = now;
        await env.ALERTS.put(PATTERN_BOT_KEY, JSON.stringify(cur));
      });
    } catch (_) {}
  }
  return r;
}

/** Mark the slow local scan in pattern_local_auto and start it in the background (never blocks the 2-min tick). */
async function startSlowLocalScan(env, now, plan, opts = {}) {
  const cur = await readPatternLocalAuto(env);
  const day = plan.day || etDay(now);
  const count = (cur.day === day ? cur.count : 0) + 1;
  const next = { v: 1, day, count, lastAt: now, lastKey: plan.key || plan.pair + "|" + PATTERN_LOCAL_AUTO_TF };
  await writePatternLocalAuto(env, next);
  localAutoBusy = true;
  const p = runLocalAutoScan(env, now, plan, opts);
  Promise.resolve(p).catch(() => {}).then(() => { localAutoBusy = false; });
  return next;
}

/**
 * Automatic slow local pass (Local only mode, or Auto while the Gemini quota is out).
 * The goal is decided by patternLocalAutoPlan; the battery check (termux-battery-status)
 * runs only when every other gate passed. Returns the bot pass result shape; a started
 * scan returns { ok: true, skipped: true, reason: "local auto started: <pair> M15", localAuto }.
 */
async function slowLocalPass(env, now, bot, ai, opts = {}) {
  const resBase = { ok: true, scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  let st = opts.state || null;
  if (!st) {
    try {
      st = await env.ALERTS.get("state", "json");
    } catch (_) {}
  }
  const auto = await readPatternLocalAuto(env);
  const ctx = { settings: bot.settings, ai, busy: localAutoBusy, pairs: bot.pairs, bar: bot.bar, state: st, autoState: auto };
  // Cheap gates first (charging assumed true): no battery call unless all other gates pass.
  const pre = patternLocalAutoPlan(now, Object.assign({}, ctx, { charging: true }));
  if (!pre.due) return Object.assign({}, resBase, { skipped: true, reason: "local auto: " + pre.reason, localAuto: { due: false, reason: pre.reason } });
  const charging = typeof opts.charging === "boolean" ? opts.charging : await phoneCharging();
  const plan = patternLocalAutoPlan(now, Object.assign({}, ctx, { charging }));
  if (!plan.due) return Object.assign({}, resBase, { skipped: true, reason: "local auto: " + plan.reason, localAuto: { due: false, reason: plan.reason } });
  const nx = await startSlowLocalScan(env, now, plan, opts);
  return Object.assign({}, resBase, { skipped: true, reason: "local auto started: " + plan.pair + " " + PATTERN_LOCAL_AUTO_TF, localAuto: { due: true, started: true, pair: plan.pair, tf: PATTERN_LOCAL_AUTO_TF, key: plan.key, count: nx.count } });
}

/** Pair + M15 bar for "Scan enabled now" in Local only mode: first pending bar of the first 2 pairs, else the first M15 chart. */
function pickLocalForcePlan(bot, st, now) {
  const pairs = Array.isArray(bot.pairs) ? bot.pairs.slice(0, PATTERN_LOCAL_AUTO_PAIRS) : [];
  let first = null;
  for (const pair of pairs) {
    const info = patternChartInfo(st, pair, now, PATTERN_LOCAL_AUTO_TF);
    if (!info) continue;
    const key = pair + "|" + PATTERN_LOCAL_AUTO_TF;
    const c = { pair, key, barTs: info.lastTs };
    if ((bot.bar[key] || 0) < info.lastTs) return c;
    if (!first) first = c;
  }
  return first;
}

/** "Scan enabled now" with the local model (Local only mode, or Auto mode once the daily Gemini cap is reached): start one slow local M15 scan in the background. */
async function localForceScan(env, now, bot, opts, resBase) {
  if (localAutoBusy) return Object.assign({}, resBase, { skipped: true, reason: "local auto busy", localAuto: { due: false, reason: "a local job is running" } });
  let stF = opts.state || null;
  if (!stF) {
    try {
      stF = await env.ALERTS.get("state", "json");
    } catch (_) {}
  }
  const fp = pickLocalForcePlan(bot, stF, now);
  if (!fp) return Object.assign({}, resBase, { skipped: true, reason: "local auto: no M15 chart", localAuto: { due: false, reason: "no M15 chart" } });
  const nx = await startSlowLocalScan(env, now, Object.assign({}, fp, { day: etDay(now) }), opts);
  return Object.assign({}, resBase, { skipped: true, reason: "local scan started: " + fp.pair + " " + PATTERN_LOCAL_AUTO_TF, localAuto: { started: true, pair: fp.pair, tf: PATTERN_LOCAL_AUTO_TF, key: fp.key, count: nx.count } });
}

/** One scan (manual tap or bot): run the agent, then save the result as the latest signal of that pair + time frame. */
export async function runPatternScan(env, now, e8, opts = {}) {
  const sym = String(e8 == null ? "" : e8).trim().toUpperCase();
  const tf = patternTf(opts.tf == null ? PATTERN_DEFAULT_TF : opts.tf);
  if (!tf) return { ok: false, status: 400, error: "bad time frame" };
  if ((await readKillSwitch(env)).off) return { ok: false, status: 409, error: KILL_MSG };
  const bot = await readPatternBot(env);
  const side = opts.side != null ? patternSide(opts.side) : bot.settings.side;
  const r = await runPatternAgent(env, now, sym, Object.assign({}, opts, { tf, side }));
  if (r && r.ok) {
    const pr = r.result;
    const key = sym + "|" + tf;
    const barTs = pr.candles && pr.candles.length ? pr.candles[pr.candles.length - 1][0] : null;
    await withScanLock(async () => {
      const cur = await readPatternBot(env);
      cur.last[key] = pr;
      if (barTs != null) cur.bar[key] = barTs;
      const lg = { at: now, e8: sym, tf, bias: pr.bias, setup: pr.setup || "", prob: pr.prob == null ? null : pr.prob, note: pr.note || "", ms: pr.ms || 0, ok: true };
      cur.log = [lg].concat(Array.isArray(cur.log) ? cur.log : []).slice(0, PATTERN_LOG_MAX);
      await writePatternBot(env, cur, now);
    });
  }
  return r;
}

// ---------- trade journal: real trades tied to scans (learning data) ----------

export const PATTERN_TRADES_KEY = "pattern_trades";
export const PATTERN_TRADES_MAX = 500; // trades kept (newest first)
export const PATTERN_TRADE_SIDES = ["LONG", "SHORT"];
export const PATTERN_TRADE_RESULTS = ["OPEN", "WIN", "LOSS", "BE", "CANCELLED"];
export const PATTERN_TRADE_SETUP_CHARS = 80;
export const PATTERN_TRADE_NOTES_CHARS = 400;
export const PATTERN_TRADE_SCAN_CHOICES = 25; // recent directional scans offered in the journal view
const PATTERN_TRADE_ID_RE = /^[A-Za-z0-9_-]{1,60}$/;

function tradeNum(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function tradeIsClosed(result) {
  return result === "WIN" || result === "LOSS" || result === "BE";
}

/** Pips and R of a closed trade: (exit - entry) / pip for LONG, rounded 1; R = pips / stop distance. */
function computeTradeOutcome(t) {
  if (!tradeIsClosed(t.result) || t.exit == null || !(Number(t.pip) > 0)) return { pips: null, r: null };
  const dir = t.side === "LONG" ? t.exit - t.entry : t.entry - t.exit;
  const pips = round(dir / t.pip, 1);
  const risk = Math.abs(t.entry - t.stop) / t.pip;
  const r = risk > 0 ? round(pips / risk, 2) : null;
  return { pips, r };
}

/** Clean one saved trade from KV (drops broken rows, never re-checks entry / exit levels). */
function cleanSavedTrade(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = String(raw.id || "").trim();
  if (!PATTERN_TRADE_ID_RE.test(id)) return null;
  const e8 = String(raw.e8 || "").trim().toUpperCase();
  const tf = patternTf(raw.tf);
  const side = String(raw.side || "").trim().toUpperCase();
  const result = String(raw.result || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(e8) || !tf || PATTERN_TRADE_SIDES.indexOf(side) < 0 || PATTERN_TRADE_RESULTS.indexOf(result) < 0) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const opt = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const closed = tradeIsClosed(result);
  return {
    id,
    at: n(raw.at),
    exitAt: n(raw.exitAt),
    e8,
    tf,
    side,
    setup: cleanText(raw.setup, PATTERN_TRADE_SETUP_CHARS),
    entry: n(raw.entry),
    stop: n(raw.stop),
    target: n(raw.target),
    size: opt(raw.size),
    exit: closed ? opt(raw.exit) : null,
    result,
    notes: cleanText(raw.notes, PATTERN_TRADE_NOTES_CHARS),
    scanId: String(raw.scanId || "").trim().slice(0, 60),
    pip: opt(raw.pip),
    pips: opt(raw.pips),
    r: opt(raw.r),
    updatedAt: n(raw.updatedAt),
  };
}

/** Trade list from KV key pattern_trades (newest first, unique ids, max PATTERN_TRADES_MAX). */
export async function readPatternTrades(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(PATTERN_TRADES_KEY, "json");
  } catch (_) {}
  const arr = Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = new Set();
  for (const x of arr) {
    const t = cleanSavedTrade(x);
    if (!t || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= PATTERN_TRADES_MAX) break;
  }
  return out;
}

/** Journal totals: counts per result, win rate WIN / (WIN + LOSS), total pips, average R. */
export function patternTradeStats(trades) {
  const st = { total: 0, open: 0, win: 0, loss: 0, be: 0, cancelled: 0, closed: 0, winRate: null, pips: 0, pipsCount: 0, avgR: null, rCount: 0 };
  let pipsSum = 0;
  let rSum = 0;
  for (const t of Array.isArray(trades) ? trades : []) {
    if (!t || typeof t !== "object") continue;
    st.total++;
    if (t.result === "OPEN") st.open++;
    else if (t.result === "WIN") st.win++;
    else if (t.result === "LOSS") st.loss++;
    else if (t.result === "BE") st.be++;
    else if (t.result === "CANCELLED") st.cancelled++;
    if (tradeIsClosed(t.result)) {
      st.closed++;
      if (t.pips != null) {
        pipsSum += Number(t.pips) || 0;
        st.pipsCount++;
      }
      if (t.r != null) {
        rSum += Number(t.r) || 0;
        st.rCount++;
      }
    }
  }
  st.pips = round(pipsSum, 1);
  st.winRate = st.win + st.loss > 0 ? round(st.win / (st.win + st.loss), 2) : null;
  st.avgR = st.rCount > 0 ? round(rSum / st.rCount, 2) : null;
  return st;
}

/**
 * Validate a trade body (add or update): pair, time frame, side, entry, stop,
 * target, size, result, exit, setup, notes, scan id. A LONG trade needs
 * stop < entry < target, a SHORT trade target < entry < stop; WIN and LOSS
 * need an exit on the correct side of entry; BE needs an exit; OPEN and
 * CANCELLED drop the exit. Returns { ok: true, v } or { ok: false, error }.
 */
function parseTradeInput(body) {
  const b = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const e8 = String(b.e8 == null ? "" : b.e8).trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(e8)) return { ok: false, error: "Bad pair: send the pair symbol, for example GBPUSD." };
  const tf = patternTf(b.tf);
  if (!tf) return { ok: false, error: "Bad time frame: use M15, H1 or H8." };
  const side = String(b.side == null ? "" : b.side).trim().toUpperCase();
  if (PATTERN_TRADE_SIDES.indexOf(side) < 0) return { ok: false, error: "Bad side: use LONG or SHORT." };
  const entry = tradeNum(b.entry);
  const stop = tradeNum(b.stop);
  const target = tradeNum(b.target);
  if (entry == null || entry <= 0) return { ok: false, error: "Bad entry: send a positive number." };
  if (stop == null || stop <= 0) return { ok: false, error: "Bad stop: send a positive number." };
  if (target == null || target <= 0) return { ok: false, error: "Bad target: send a positive number." };
  if (side === "LONG" && !(stop < entry && entry < target)) return { ok: false, error: "Bad levels: a LONG trade needs stop < entry < target." };
  if (side === "SHORT" && !(target < entry && entry < stop)) return { ok: false, error: "Bad levels: a SHORT trade needs target < entry < stop." };
  let size = null;
  if (b.size !== "" && b.size !== null && b.size !== undefined) {
    size = tradeNum(b.size);
    if (size == null || size <= 0) return { ok: false, error: "Bad size: send a positive number or leave it empty." };
  }
  const result = String(b.result == null || b.result === "" ? "OPEN" : b.result).trim().toUpperCase();
  if (PATTERN_TRADE_RESULTS.indexOf(result) < 0) return { ok: false, error: "Bad result: use OPEN, WIN, LOSS, BE or CANCELLED." };
  const closed = tradeIsClosed(result);
  let exit = null;
  if (closed) {
    exit = tradeNum(b.exit);
    if (exit == null || exit <= 0) return { ok: false, error: "Bad exit: a positive exit price is needed for WIN, LOSS or BE." };
    if (result === "WIN") {
      if (side === "LONG" && !(exit > entry)) return { ok: false, error: "Bad exit: a WIN on a LONG trade needs exit > entry." };
      if (side === "SHORT" && !(exit < entry)) return { ok: false, error: "Bad exit: a WIN on a SHORT trade needs exit < entry." };
    }
    if (result === "LOSS") {
      if (side === "LONG" && !(exit < entry)) return { ok: false, error: "Bad exit: a LOSS on a LONG trade needs exit < entry." };
      if (side === "SHORT" && !(exit > entry)) return { ok: false, error: "Bad exit: a LOSS on a SHORT trade needs exit > entry." };
    }
  }
  const scanId = String(b.scanId == null ? "" : b.scanId).trim();
  if (scanId && !PATTERN_TRADE_ID_RE.test(scanId)) return { ok: false, error: "Bad scan id." };
  let at = tradeNum(b.at);
  at = at != null && at > 0 ? Math.floor(at) : null; // null -> now (add) or the saved open time (update)
  return {
    ok: true,
    v: {
      e8,
      tf,
      side,
      setup: cleanText(b.setup, PATTERN_TRADE_SETUP_CHARS),
      entry,
      stop,
      target,
      size,
      exit,
      result,
      notes: cleanText(b.notes, PATTERN_TRADE_NOTES_CHARS),
      scanId,
      at,
    },
  };
}

/** Pip size of a trade: linked scan first, then the pair chart of its time frame, then the saved pip. */
async function tradePipFor(env, now, trade, prevPip) {
  let scans = [];
  try {
    scans = (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) || [];
  } catch (_) {}
  if (trade.scanId && Array.isArray(scans)) {
    const s = scans.find((x) => x && x.id === trade.scanId);
    if (s && Number(s.pip) > 0) return Number(s.pip);
  }
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  for (const tf of [trade.tf, "M15", "H1", "H8"]) {
    const info = patternChartInfo(st, trade.e8, now, tf);
    if (info && Number(info.pip) > 0) return Number(info.pip);
  }
  if (prevPip != null && Number(prevPip) > 0) return Number(prevPip);
  return null;
}

/**
 * Add a real trade to the journal (KV key pattern_trades, newest first).
 * Fields: e8, tf, side, entry, stop, target, size, exit, result, setup,
 * notes, scanId and optional at (open time, default now). Returns { ok: true, trade }.
 */
export async function addPatternTrade(env, now, body) {
  return withScanLock(async () => {
    const p = parseTradeInput(body);
    if (!p.ok) return p;
    const v = p.v;
    const trades = await readPatternTrades(env);
    let id = "tr-" + now;
    for (let n = 2; trades.some((t) => t.id === id); n++) id = "tr-" + now + "-" + n;
    const closed = tradeIsClosed(v.result);
    const pip = await tradePipFor(env, now, v, null);
    const base = {
      id,
      at: v.at || now,
      exitAt: closed ? now : 0,
      e8: v.e8,
      tf: v.tf,
      side: v.side,
      setup: v.setup,
      entry: v.entry,
      stop: v.stop,
      target: v.target,
      size: v.size,
      exit: closed ? v.exit : null,
      result: v.result,
      notes: v.notes,
      scanId: v.scanId,
      pip,
    };
    const rec = Object.assign({}, base, computeTradeOutcome(base), { updatedAt: now });
    const next = [rec].concat(trades).slice(0, PATTERN_TRADES_MAX);
    await env.ALERTS.put(PATTERN_TRADES_KEY, JSON.stringify(next));
    return { ok: true, trade: rec };
  });
}

/**
 * Update a saved trade (body.id): closes an OPEN trade (exitAt = now),
 * edits levels or notes, or reopens it (exit, exitAt, pips, r cleared).
 * Returns { ok: true, trade } or { ok: false, error }.
 */
export async function updatePatternTrade(env, now, body) {
  return withScanLock(async () => {
    const id = String(body && body.id != null ? body.id : "").trim();
    if (!PATTERN_TRADE_ID_RE.test(id)) return { ok: false, error: "Bad trade id." };
    const trades = await readPatternTrades(env);
    const i = trades.findIndex((t) => t.id === id);
    if (i < 0) return { ok: false, error: "Trade not found." };
    const old = trades[i];
    const p = parseTradeInput(body);
    if (!p.ok) return p;
    const v = p.v;
    const closed = tradeIsClosed(v.result);
    const sameMarket = old.e8 === v.e8 && old.tf === v.tf && old.scanId === v.scanId;
    const pip = await tradePipFor(env, now, v, sameMarket ? old.pip : null);
    const wasClosed = tradeIsClosed(old.result);
    const base = {
      id,
      at: v.at || old.at || now,
      exitAt: closed ? (wasClosed && old.exitAt > 0 ? old.exitAt : now) : 0,
      e8: v.e8,
      tf: v.tf,
      side: v.side,
      setup: v.setup,
      entry: v.entry,
      stop: v.stop,
      target: v.target,
      size: v.size,
      exit: closed ? v.exit : null,
      result: v.result,
      notes: v.notes,
      scanId: v.scanId,
      pip,
    };
    const rec = Object.assign({}, base, computeTradeOutcome(base), { updatedAt: now });
    const next = trades.slice();
    next[i] = rec;
    await env.ALERTS.put(PATTERN_TRADES_KEY, JSON.stringify(next));
    return { ok: true, trade: rec };
  });
}

/** Delete one trade by id (body.id). Returns { ok: true, id } or { ok: false, error }. */
export async function deletePatternTrade(env, now, body) {
  return withScanLock(async () => {
    const id = String(body && body.id != null ? body.id : "").trim();
    if (!PATTERN_TRADE_ID_RE.test(id)) return { ok: false, error: "Bad trade id." };
    const trades = await readPatternTrades(env);
    const next = trades.filter((t) => t.id !== id);
    if (next.length === trades.length) return { ok: false, error: "Trade not found." };
    await env.ALERTS.put(PATTERN_TRADES_KEY, JSON.stringify(next));
    return { ok: true, id };
  });
}

/**
 * Journal view for the dashboard and GET /api/pattern/trades: trades with the
 * linked scan summary (from pattern_scans, null when the scan is gone),
 * stats (counts, win rate, pips, avg R) and the recent directional scans that
 * a new trade can link to (newest first).
 */
export async function patternTradesView(env, now, scansArg) {
  const trades = await readPatternTrades(env);
  let scans = Array.isArray(scansArg) ? scansArg : null;
  if (!scans) {
    try {
      scans = (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) || [];
    } catch (_) {
      scans = [];
    }
  }
  const byId = new Map();
  for (const s of Array.isArray(scans) ? scans : []) {
    if (s && s.id && !byId.has(s.id)) byId.set(s.id, s);
  }
  const light = (s) => ({ id: s.id, at: s.at || 0, e8: s.e8, tf: patternTf(s.tf) || "H1", bias: s.bias, prob: s.prob == null ? null : s.prob, setup: s.setup || "" });
  const out = trades.map((t) => Object.assign({}, t, { scan: t.scanId && byId.has(t.scanId) ? light(byId.get(t.scanId)) : null }));
  const choices = [];
  for (const s of Array.isArray(scans) ? scans : []) {
    if (!s || !s.id || (s.bias !== "LONG" && s.bias !== "SHORT")) continue;
    choices.push(light(s));
    if (choices.length >= PATTERN_TRADE_SCAN_CHOICES) break;
  }
  return { trades: out, stats: patternTradeStats(trades), scanChoices: choices };
}

/** Graded counts of the saved scans per time frame: [{ tf, scans, tp, sl, none, open, graded, hit }]. */
export function recordByTf(scans) {
  const out = PATTERN_TFS.map((tf) => ({ tf, scans: 0, tp: 0, sl: 0, none: 0, open: 0, graded: 0, hit: null }));
  const by = new Map(out.map((e) => [e.tf, e]));
  for (const s of Array.isArray(scans) ? scans : []) {
    if (!s || typeof s !== "object") continue;
    const e = by.get(patternTf(s.tf) || "H1");
    if (!e) continue;
    const res = s.outcome && s.outcome.res;
    if (res === "NODATA") continue;
    e.scans++;
    if (res === "TP") e.tp++;
    else if (res === "SL") e.sl++;
    else if (res === "NONE") e.none++;
    else e.open++;
  }
  for (const e of out) {
    e.graded = e.tp + e.sl;
    e.hit = hitRate(e);
  }
  return out;
}

/** Last `max` graded scans (TP / SL / NONE), newest graded first, with tf. */
export function recentGraded(scans, max) {
  return (Array.isArray(scans) ? scans : [])
    .filter((s) => s && s.outcome && (s.outcome.res === "TP" || s.outcome.res === "SL" || s.outcome.res === "NONE"))
    .slice()
    .sort((a, b) => (b.outcome.gradedAt || 0) - (a.outcome.gradedAt || 0))
    .slice(0, max == null ? 15 : max)
    .map(caseRow);
}

/** Next candle close (UTC aligned) of time frame tf after now. */
export function nextPatternClose(tf, now) {
  const t = patternTf(tf) || PATTERN_DEFAULT_TF;
  const sec = PATTERN_TF_SEC[t];
  return (Math.floor(now / sec) + 1) * sec;
}

/** Next candle close per time frame { M15, H1, H8 } after now. */
export function nextPatternScans(now) {
  const out = {};
  for (const tf of PATTERN_TFS) out[tf] = nextPatternClose(tf, now);
  return out;
}

/** Earliest next scan of the bot: { nextAt, nextRunAt (close + 60 s, the 2 min tick), nextRunTf }. */
export function nextPatternRun(bot, now) {
  const nextAt = nextPatternScans(now);
  let nextRunAt = 0, nextRunTf = "";
  if (bot && Array.isArray(bot.pairs) && bot.pairs.length) {
    for (const tf of PATTERN_TFS) {
      if (!bot.settings || !bot.settings.tfs || !bot.settings.tfs[tf]) continue;
      if (!nextRunAt || nextAt[tf] < nextRunAt) {
        nextRunAt = nextAt[tf];
        nextRunTf = tf;
      }
    }
  }
  if (nextRunAt) nextRunAt += 60;
  return { nextAt, nextRunAt, nextRunTf };
}

/**
 * Open scans with live status: live price, pips from entry, progress to TP
 * (0..1) and bars left to TP / SL (PATTERN_TF_GRADE_BARS - bars after the scan).
 */
export function openScanRows(scans, st, now) {
  const out = [];
  for (const s of Array.isArray(scans) ? scans : []) {
    if (!s || typeof s !== "object" || !s.outcome || s.outcome.res !== "OPEN") continue;
    const tf = patternTf(s.tf) || "H1";
    const info = patternChartInfo(st, s.e8, now, tf);
    const live = info ? info.live : null;
    const prec = Number.isInteger(s.prec) ? s.prec : info ? info.prec : 2;
    const pip = Number(s.pip) > 0 ? Number(s.pip) : info && info.pip > 0 ? info.pip : 1;
    const long = s.bias === "LONG";
    const dir = live != null ? (long ? live - s.live : s.live - live) : null;
    const pips = dir != null && s.live > 0 ? round(dir / pip, 1) : null;
    const dTp = s.tp > 0 && s.live > 0 ? Math.abs(s.tp - s.live) : 0;
    const prog = dir != null && dTp > 0 ? Math.max(0, Math.min(1, round(dir / dTp, 2))) : null;
    const horizon = PATTERN_TF_GRADE_BARS[tf];
    let bars = s.outcome.bars || 0;
    if (info && s.lastTs) bars = Math.max(bars, info.candles.filter((c) => c[0] > s.lastTs).length);
    out.push({
      id: s.id || "",
      e8: s.e8,
      tf,
      at: s.at || 0,
      bias: s.bias,
      setup: s.setup || "",
      prob: s.prob == null ? null : s.prob,
      record: s.record || "",
      from: s.from == null ? null : s.from,
      entry: s.live || null,
      tp: s.tp || null,
      sl: s.sl || null,
      prec,
      pip,
      live,
      pips,
      prog,
      bars,
      left: Math.max(0, horizon - bars),
    });
  }
  return out.slice(0, 12);
}

async function patternKillInfo(env) {
  const k = await readKillSwitch(env);
  return { off: k.off, at: k.at, onAt: k.onAt };
}

/** Dashboard view (GET /api/pattern/bot): settings, pairs, latest signals (no candle rows), record, lessons. */
export async function patternBotState(env, now) {
  const bot = await readPatternBot(env);
  let scans = [];
  let st = null;
  try {
    scans = (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) || [];
  } catch (_) {}
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  const lessonsDoc = await readLessons(env);
  const nx = nextPatternRun(bot, now);
  const tj = await patternTradesView(env, now, scans);
  const last = {};
  for (const k of Object.keys(bot.last)) {
    const r = bot.last[k];
    if (!r || typeof r !== "object") continue;
    const light = Object.assign({}, r);
    delete light.candles;
    delete light.forecast;
    last[k] = light;
  }
  return {
    ok: true,
    v: PATTERN_V,
    now,
    tfs: PATTERN_TFS.slice(),
    defaultTf: PATTERN_DEFAULT_TF,
    sides: PATTERN_SIDES.slice(),
    kill: await patternKillInfo(env),
    settings: bot.settings,
    pairs: bot.pairs.slice(),
    pairsAt: bot.pairsAt,
    lastAutoAt: bot.lastAutoAt,
    updatedAt: bot.updatedAt,
    last,
    record: computeRecord(scans),
    byTf: recordByTf(scans),
    recent: recentGraded(scans, 15),
    lessons: lessonsDoc ? { at: lessonsDoc.at || 0, basedOn: lessonsDoc.basedOn || 0, model: String(lessonsDoc.model || ""), lessons: Array.isArray(lessonsDoc.lessons) ? lessonsDoc.lessons : [] } : null,
    filter: bot.filter,
    open: openScanRows(scans, st, now),
    history: (bot.log || []).slice(0, PATTERN_HISTORY_MAX),
    nextAt: nx.nextAt,
    nextRunAt: nx.nextRunAt,
    nextRunTf: nx.nextRunTf,
    ai: aiStateView(await readAiState(env), env),
    localAuto: await readPatternLocalAuto(env),
    trades: tj.trades,
    tradeStats: tj.stats,
    scanChoices: tj.scanChoices,
  };
}

/** App view (GET /api/pattern/signals): the latest full result per pair|tf (with candles and forecast). */
export function patternSignalsView(bot, now) {
  return {
    ok: true,
    v: PATTERN_V,
    now,
    tfs: PATTERN_TFS.slice(),
    defaultTf: PATTERN_DEFAULT_TF,
    settings: bot.settings,
    pairs: bot.pairs.slice(),
    last: bot.last,
    updatedAt: bot.updatedAt || 0,
    nextRunAt: nextPatternRun(bot, now).nextRunAt,
    nextRunTf: nextPatternRun(bot, now).nextRunTf,
  };
}

/**
 * Auto scan pass (every 2-minute tick): for every pair of the home screen
 * Pattern Agent widgets and every enabled time frame, scan once per closed
 * bar (a bar is new when its open time is newer than the scanned bar mark).
 * With the local filter on (settings.localFilter, default true), an automatic
 * scan runs only when patternLocalFilter passes (price moved since the last AI
 * scan of that pair + time frame, the last scan had a signal, or
 * PATTERN_FILTER_BARS bars passed); a filtered bar is marked and no AI call is
 * made. force = true (dashboard "Scan enabled now") scans every pair + time
 * frame again and never uses the filter. The hourly AI budget (patternBudget)
 * caps the calls: when it is empty the bar is not marked, so a later tick
 * tries again. Returns { ok, scans, skippedScans, failed, filtered, due }.
 * AI engine (settings.aiMode): auto = Gemini scans, local backup when the Gemini
 * quota is out (manual ANALYZE and the weekly review use the local model; with
 * settings.localAuto one slow background local M15 scan runs at night while the
 * phone charges); gemini = Gemini only, no local backup, auto scans pause while
 * the quota is out (probe still runs); local = no Gemini calls, auto scans off
 * unless settings.localAuto is on (slow local pass), force starts one slow local
 * M15 scan in the background.
 * One pass at a time: a concurrent call (2-min tick vs "Scan enabled now") is
 * skipped with reason "busy".
 */
let botBusy = false;
let replayBusy = false;

/**
 * Replay test: run the agent on 6 older cuts of the current chart (8, 20,
 * 32, 44, 56 and 68 bars back) and show what it would have said then.
 * Uses the real AI and the hourly budget. Nothing is saved (no scan record,
 * no bot doc change). Returns { ok: true, replay } or { ok: false, status, error }.
 */
export async function runPatternReplay(env, now, e8, opts = {}) {
  const sym = String(e8 == null ? "" : e8).trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(sym)) return { ok: false, status: 400, error: "bad pair" };
  const tf = patternTf(opts.tf == null ? PATTERN_DEFAULT_TF : opts.tf);
  if (!tf) return { ok: false, status: 400, error: "bad time frame" };
  if ((await readKillSwitch(env)).off) return { ok: false, status: 409, error: KILL_MSG };
  if (botBusy) return { ok: false, status: 429, error: "busy: bot pass is running" };
  if (replayBusy) return { ok: false, status: 429, error: "busy: replay test is running" };
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  if (!key) return { ok: false, status: 503, error: "AI key is not set" };
  if (geminiDayCapped(await readAiState(env), now)) return { ok: false, status: 429, error: "Daily AI cap reached (" + GEMINI_DAY_CAP + " calls today): no more model calls until 00:00 UTC." };
  let st = opts.state || null;
  if (!st) {
    try {
      st = await env.ALERTS.get("state", "json");
    } catch (_) {}
  }
  const base = patternChartInfo(st, sym, now, tf);
  if (!base) return { ok: false, status: 503, error: "no " + tf + " chart for " + sym + " yet" };
  const tfSec = PATTERN_TF_SEC[tf];
  const cuts = [];
  for (const off of opts.offsets || PATTERN_REPLAY_OFFSETS) {
    const past = base.lastTs - off * tfSec + tfSec;
    const info = patternChartInfo(st, sym, past, tf);
    if (info && info.candles.length >= PATTERN_WINDOW) cuts.push(past);
  }
  if (!cuts.length) return { ok: false, status: 400, error: "not enough chart history for a replay" };
  if (patternBudget(now) < cuts.length) return { ok: false, status: 429, error: "busy: hourly scan limit reached" };
  // A read-only env: the agent grades and reads lessons without touching the saved scans.
  const replayEnv = {
    ALERTS: {
      get: async (k) => (k === PATTERN_SCANS_KEY || k === PATTERN_LESSONS_KEY ? null : env.ALERTS.get(k, "json")),
      put: async () => {},
    },
  };
  const side = patternSide(opts.side);
  replayBusy = true;
  try {
    const slices = [];
    let signals = 0, none = 0, failed = 0;
    for (const past of cuts) {
      notePatternCall(now);
      let r;
      try {
        r = await runPatternAgent(replayEnv, past, sym, Object.assign({}, opts, { tf, side, state: st, geminiKey: key, save: false }));
      } catch (e) {
        r = { ok: false, error: String((e && e.message) || e) };
      }
      if (r && r.ok) {
        const pr = r.result || {};
        if (pr.bias === "LONG" || pr.bias === "SHORT") signals++;
        else none++;
        slices.push({ at: past, et: etHm(past), bias: pr.bias || "NONE", setup: pr.setup || "", prob: pr.prob == null ? null : pr.prob, note: pr.note || "", ok: true, ms: pr.ms || 0 });
      } else {
        failed++;
        slices.push({ at: past, et: etHm(past), bias: "ERROR", setup: "", prob: null, note: String((r && r.error) || "scan failed").slice(0, 100), ok: false, ms: 0 });
      }
    }
    return { ok: true, replay: { e8: sym, tf, side, at: now, slices, signals, none, failed } };
  } finally {
    replayBusy = false;
  }
}

export async function maybePatternBot(env, now, opts = {}) {
  if (botBusy) return { ok: true, skipped: true, reason: "busy", scans: 0, skippedScans: 0, failed: 0, due: 0 };
  botBusy = true;
  try {
    return await patternBotPass(env, now, opts);
  } finally {
    botBusy = false;
  }
}

/** One tiny Gemini call to test if the quota is back; clears quotaOut on an OK answer. */
async function probeGemini(env, now, opts = {}) {
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  let ok = false;
  let err = "";
  if (!key) err = "AI key is not set";
  else {
    try {
      const text = await askGemini(key, opts.model || env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT, "Reply with the JSON object {\"ok\":true}.", "Answer with one JSON object only.", opts.fetchImpl || fetch, 20000, 0);
      ok = !!parseGeminiJson(text);
      if (!ok) err = "probe reply was not JSON";
    } catch (e) {
      err = String((e && e.message) || e).slice(0, 160);
    }
  }
  const st = await readAiState(env);
  if (ok) {
    st.quotaOut = false;
    st.failStreak = 0;
    st.lastGeminiOkAt = now;
    st.probeAt = now;
    await writeAiState(env, st);
    return true;
  }
  st.lastGeminiErrAt = now;
  st.lastGeminiErr = ("probe: " + err).slice(0, 160);
  await markGeminiProbe(env, st, now);
  return false;
}

async function patternBotPass(env, now, opts = {}) {
  // Kill switch OFF: no automatic scans, no slow local auto, no "Scan enabled now", no quota probe.
  if ((await readKillSwitch(env)).off) return { ok: true, skipped: true, reason: "kill switch OFF", scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  const force = !!opts.force;
  const bot = await readPatternBot(env);
  if (!bot.pairs.length) return { ok: true, skipped: true, reason: "no pairs", scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  const mode = bot.settings.aiMode;
  const resBase = { ok: true, scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  // Local only: no Gemini calls at all. Automatic scans run only as slow local auto
  // (settings.localAuto); "Scan enabled now" (force) starts one slow local M15 scan.
  if (mode === "local") {
    if (force) return await localForceScan(env, now, bot, opts, resBase);
    return await slowLocalPass(env, now, bot, { quotaOut: false }, opts);
  }
  // Gemini quota out or the daily soft cap of Gemini calls reached: automatic Gemini
  // scans pause (the 2-minute tick and the level alerts keep running). Every
  // GEMINI_PROBE_GAP_SEC one tiny Gemini probe checks if the quota is back (no probe
  // once the daily cap is reached). "Scan enabled now" (force) always tries Gemini
  // while the quota is out, but never goes over the daily cap: in Auto mode it starts
  // one slow local M15 scan instead; Gemini only mode skips. In Auto mode with Slow
  // local auto on, a slow local pass runs instead of the paused Gemini scan (Gemini
  // only mode never uses the local model).
  const aiB = await readAiState(env);
  const capped = geminiDayCapped(aiB, now);
  if ((aiB.quotaOut || capped) && !force) {
    if (aiB.quotaOut && !capped && geminiProbeDue(aiB, now)) {
      const back = await probeGemini(env, now, opts);
      return { ok: true, skipped: true, reason: back ? "gemini back (probe ok)" : "gemini quota out (probe failed)", probed: 1, probeOk: back ? 1 : 0, scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
    }
    if (mode === "auto" && bot.settings.localAuto === true) return await slowLocalPass(env, now, bot, Object.assign({}, aiB, { geminiCapped: capped }), opts);
    return { ok: true, skipped: true, reason: aiB.quotaOut ? "gemini quota out" : "gemini daily cap reached", scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  }
  if (capped) {
    if (mode === "auto") return await localForceScan(env, now, bot, opts, resBase);
    return { ok: true, skipped: true, reason: "gemini daily cap reached", scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  }
  let st = opts.state || null;
  if (!st) {
    try {
      st = await env.ALERTS.get("state", "json");
    } catch (_) {}
  }
  const due = [];
  for (const pair of bot.pairs) {
    for (const tf of PATTERN_TFS) {
      if (!bot.settings.tfs[tf]) continue;
      const info = patternChartInfo(st, pair, now, tf);
      if (!info) continue;
      const key = pair + "|" + tf;
      if (!force && (bot.bar[key] || 0) >= info.lastTs) continue;
      due.push({ pair, tf, key, barTs: info.lastTs, info });
    }
  }
  if (!due.length) return { ok: true, skipped: true, reason: "no new bars", scans: 0, skippedScans: 0, failed: 0, filtered: 0, due: 0 };
  // Local filter: auto scans only; "Scan enabled now" (force) always calls the AI.
  const useFilter = !force && bot.settings.localFilter !== false;
  let done = 0;
  let skipped = 0;
  let failed = 0;
  let filtered = 0;
  let fPassed = 0;
  const fBlocked = [];
  let aiQuota = false; // Gemini quota went out in this pass: pause the remaining scans
  let aiCapped = false; // daily Gemini cap reached in this pass: stop, never call Gemini over the cap
  const pauseCheck = async () => {
    try {
      const a = await readAiState(env);
      if (a.quotaOut) aiQuota = true;
      if (geminiDayCapped(a, now)) aiCapped = true;
    } catch (_) {}
  };
  for (const d of due) {
    if (aiCapped || (!force && aiQuota)) break;
    if (useFilter) {
      const fr = patternLocalFilter(d.info, { last: bot.last[d.key] });
      if (!fr.pass) {
        filtered++;
        fBlocked.push({ at: now, e8: d.pair, tf: d.tf, why: fr.why });
        // One bar, one decision: mark the filtered bar so it is not checked again every 2 minutes.
        await withScanLock(async () => {
          const cur = await readPatternBot(env);
          if ((cur.bar[d.key] || 0) < d.barTs) cur.bar[d.key] = d.barTs;
          await env.ALERTS.put(PATTERN_BOT_KEY, JSON.stringify(cur));
        });
        continue;
      }
      fPassed++;
    }
    if (patternBudget(now) <= 0) {
      skipped++;
      continue;
    }
    notePatternCall(now);
    const t0 = Date.now();
    let r;
    try {
      r = await runPatternScan(env, now, d.pair, Object.assign({}, opts, { tf: d.tf, side: bot.settings.side, state: st }));
    } catch (e) {
      r = { ok: false, error: String((e && e.message) || e) };
    }
    const pms = Date.now() - t0;
    if (r && r.ok) {
      done++;
      if (typeof opts.log === "function") {
        try {
          const pr = r.result || {};
          opts.log(
            "pattern " + d.pair + " " + d.tf + " ok " + pr.bias +
              (pr.prob != null ? " " + pr.prob + "% (AI " + pr.probAi + ")" : "") + " " + pms + " ms"
          );
        } catch (_) {}
      }
      await pauseCheck();
    } else {
      failed++;
      if (typeof opts.log === "function") {
        try {
          opts.log("pattern " + d.pair + " " + d.tf + " FAIL " + String((r && r.error) || "unknown").slice(0, 120) + " " + pms + " ms");
        } catch (_) {}
      }
      // Quota out or daily cap: pause the rest of this pass (the next ticks skip; the quota probe runs every 30 min).
      await pauseCheck();
      // One try per bar: mark the bar so a failed scan is not retried every 2 minutes.
      await withScanLock(async () => {
        const cur = await readPatternBot(env);
        if ((cur.bar[d.key] || 0) < d.barTs) cur.bar[d.key] = d.barTs;
        const lg = { at: now, e8: d.pair, tf: d.tf, bias: "ERROR", setup: "", prob: null, note: String((r && r.error) || "scan failed").slice(0, 80), ms: pms, ok: false };
        cur.log = [lg].concat(Array.isArray(cur.log) ? cur.log : []).slice(0, PATTERN_LOG_MAX);
        cur.updatedAt = now;
        await env.ALERTS.put(PATTERN_BOT_KEY, JSON.stringify(cur));
      });
    }
  }
  await withScanLock(async () => {
    const cur = await readPatternBot(env);
    cur.lastAutoAt = now;
    cur.updatedAt = now;
    if (useFilter) {
      const f = cur.filter || { since: now, at: 0, checked: 0, passed: 0, blocked: 0, lastBlocked: [] };
      f.since = f.since || now;
      f.at = now;
      f.checked = (f.checked || 0) + fPassed + filtered;
      f.passed = (f.passed || 0) + fPassed;
      f.blocked = (f.blocked || 0) + filtered;
      f.lastBlocked = (Array.isArray(f.lastBlocked) ? f.lastBlocked : []).concat(fBlocked).slice(-PATTERN_FILTER_BLOCKED_MAX);
      cur.filter = f;
    }
    await env.ALERTS.put(PATTERN_BOT_KEY, JSON.stringify(cur));
  });
  return { ok: true, scans: done, skippedScans: skipped, failed, filtered, due: due.length };
}

// ---------- phone alert: Gemini quota out (one per quota-out episode) ----------

/** Alert text for the phone when the Gemini quota runs out (follows the AI engine and Slow local auto settings). */
export function quotaAlertBody(settings, ai) {
  const s = settings || {};
  const mode = patternAiMode(s.aiMode) || PATTERN_AI_MODE_DEFAULT;
  if (mode === "local") return "Gemini quota out. Local only mode: Pattern Agent scans use the local backup model only.";
  if (mode === "gemini") return "Gemini quota out. Gemini only mode: automatic scans paused, no local backup. One tiny Gemini test runs every 30 minutes until Gemini answers.";
  if (s.localAuto === true) return "Gemini quota out: Gemini auto scans paused. Slow local auto scans M15 on the first 2 pairs, one scan every 20 minutes at night while the phone charges. ANALYZE and the weekly review use the local backup model.";
  return "Gemini quota out: automatic scans paused. ANALYZE and the weekly review use the local backup model. One tiny Gemini test runs every 30 minutes until Gemini answers.";
}

/** True when phone alerts are muted in the dashboard: all three switches off, or (without switches) the master switch off. */
async function alertsMuted(env) {
  try {
    const v = await env.ALERTS.get("alerts_switches", "json");
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const out = { week: true, month: true, asia: true };
      for (const k of ["week", "month", "asia"]) if (typeof v[k] === "boolean") out[k] = v[k];
      return !out.week && !out.month && !out.asia;
    }
  } catch (_) {}
  try {
    const off = await env.ALERTS.get("alerts_off", "json");
    if (off && off.off === true) return true;
  } catch (_) {}
  return false;
}

/**
 * Tick helper: when the Gemini quota runs out, put one alert (type "ai", id
 * ai-quota-<quotaAt>) into state.alerts. The phone alert client (termux-client.mjs)
 * polls /api/status and shows it as an Android notification. One alert per quota-out
 * episode: ai_state.quotaAlertAt remembers the quotaAt it was already sent for.
 * Muted (no notification) when phone alerts are off in the dashboard. Returns
 * { ok, sent, muted?, reason? }.
 */
export async function maybeQuotaAlert(env, now, opts = {}) {
  const ai = await readAiState(env);
  if (!ai.quotaOut) return { ok: true, sent: false, reason: "quota ok" };
  const quotaAt = ai.quotaAt || now;
  if ((Number(ai.quotaAlertAt) || 0) >= quotaAt) return { ok: true, sent: false, reason: "already sent" };
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  if (!st || typeof st !== "object" || Array.isArray(st)) return { ok: true, sent: false, reason: "no state" };
  const bot = await readPatternBot(env);
  const muted = await alertsMuted(env);
  const alert = {
    id: PATTERN_QUOTA_ALERT_PREFIX + quotaAt,
    type: QUOTA_ALERT_TYPE,
    t: quotaAt,
    title: "BTMMHACK \u00b7 Gemini quota out",
    body: quotaAlertBody(bot.settings, ai),
  };
  if (muted) alert.muted = true;
  const list = Array.isArray(st.alerts) ? st.alerts : [];
  if (!list.some((a) => a && a.id === alert.id)) st.alerts = [alert].concat(list).slice(0, 100);
  await env.ALERTS.put("state", JSON.stringify(st));
  await writeAiState(env, Object.assign({}, ai, { quotaAlertAt: quotaAt }));
  if (typeof opts.log === "function") {
    try {
      opts.log("pattern alert: Gemini quota out -> phone alert queued" + (muted ? " (muted: alerts off)" : ""));
    } catch (_) {}
  }
  return { ok: true, sent: true, muted };
}
