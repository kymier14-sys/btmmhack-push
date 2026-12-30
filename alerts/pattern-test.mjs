// Local tests for the Pattern Agent (pattern_agent.mjs): brief, answer checks,
// grading, record, probability blend, weekly review, the phone-server route
// POST /api/pattern/analyze, and the pattern library. No network.
// Run: node alerts/pattern-test.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createApp, createKV } from "./phone_server.mjs";
import { PATTERN_LIBRARY } from "./pattern_library.mjs";
import {
  PATTERN_SCANS_KEY,
  PATTERN_LESSONS_KEY,
  PATTERN_SYSTEM_PROMPT,
  PATTERN_REVIEW_SYSTEM_PROMPT,
  PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL,
  PATTERN_REVIEW_LOCAL_SCHEMA,
  PATTERN_REVIEW_LOCAL_MAX_TOKENS,
  PATTERN_REVIEW_LOCAL_RETRY_SEC,
  PATTERN_SYSTEM_PROMPT_LOCAL,
  PATTERN_LOCAL_CANDLES,
  PATTERN_LOCAL_SCHEMA,
  patternLocalPayload,
  PATTERN_TF_GRADE_BARS,
  PATTERN_MAX_PER_HOUR,
  patternTf,
  patternSide,
  patternChartInfo,
  patternLocalFilter,
  buildPatternBriefPayload,
  patternBriefText,
  validatePatternAnswer,
  blendProbability,
  computeRecord,
  recordPick,
  gradeScan,
  gradePatternScans,
  runPatternAgent,
  runPatternReview,
  maybePatternReview,
  patternReviewDue,
  sanitizeLessons,
  normSetup,
  recentCases,
  patternBudget,
  notePatternCall,
  defaultPatternSettings,
  setPatternSettings,
  setPatternPairs,
  readPatternBot,
  maybePatternBot,
  patternBotState,
  patternSignalsView,
  recordByTf,
  recentGraded,
  nextPatternScans,
  nextPatternRun,
  openScanRows,
  runPatternReplay,
  runPatternScan,
  PATTERN_LOCAL_AUTO_KEY,
  PATTERN_LOCAL_AUTO_GAP_SEC,
  PATTERN_LOCAL_AUTO_MAX_DAY,
  patternAiMode,
  patternInLocalAutoWindow,
  patternLocalAutoPlan,
  parseBatteryCharging,
  readPatternLocalAuto,
  maybeQuotaAlert,
  quotaAlertBody,
  PATTERN_TRADES_KEY,
  PATTERN_TRADES_MAX,
  PATTERN_TRADE_RESULTS,
  PATTERN_TRADE_SIDES,
  addPatternTrade,
  updatePatternTrade,
  deletePatternTrade,
  readPatternTrades,
  patternTradeStats,
  patternTradesView,
} from "./pattern_agent.mjs";
import { readAiState, writeAiState, geminiDayCapped, GEMINI_DAY_CAP } from "./local_ai.mjs";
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

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-pattern-"));
const NOW = Date.UTC(2026, 11, 24, 12, 0, 0) / 1000; // Thu 2026-12-24 12:00 UTC
const DAY = 86400;
const H1 = 3600;
const WEEK = Date.UTC(2026, 11, 20, 0, 0, 0) / 1000; // Sunday 00:00 UTC
const H0 = Math.floor(NOW / H1) * H1; // time of the forming H1 bucket
const LAST_T = H0 - H1; // last closed H1 bucket at NOW

// 80 H1 candles of GBPUSD (5 decimals, pip 0.0001): a zigzag of about 200 pips;
// the last close is 1.2750 (middle of the range).
const H1ROWS = [];
for (let i = 0; i < 80; i++) {
  const t = LAST_T - (79 - i) * H1;
  const p = 1.275 + 0.01 * Math.sin((i - 79) * 0.7);
  const o = i === 0 ? p : 1.275 + 0.01 * Math.sin((i - 1 - 79) * 0.7);
  const h = Math.max(o, p) + 0.0008;
  const l = Math.min(o, p) - 0.0008;
  H1ROWS.push([t, +o.toFixed(5), +h.toFixed(5), +l.toFixed(5), +p.toFixed(5)]);
}
const LAST = H1ROWS[H1ROWS.length - 1];

const STATE = {
  selected: ["GBPUSD"],
  h1charts: {
    v: 3,
    builtAt: NOW - 30,
    weekStart: WEEK,
    symbols: {
      GBPUSD: {
        e8: "GBPUSD",
        name: "GBPUSD",
        prec: 5,
        pip: 0.0001,
        weekStart: WEEK,
        h1: H1ROWS,
        boxH: 1.2865,
        boxL: 1.2635,
        updatedAt: NOW - 30,
      },
    },
    errors: [],
  },
};

// Time frame fixtures: M15 chart (m15charts v1) and H8 chart (h8charts v4) of
// GBPUSD, built with the same zigzag shape as the H1 rows.
function zig(endT, step, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = endT - (n - 1 - i) * step;
    const p = 1.275 + 0.01 * Math.sin((i - n + 1) * 0.7);
    const o = i === 0 ? p : 1.275 + 0.01 * Math.sin((i - 1 - n + 1) * 0.7);
    out.push([t, +o.toFixed(5), +(Math.max(o, p) + 0.0008).toFixed(5), +(Math.min(o, p) - 0.0008).toFixed(5), +p.toFixed(5)]);
  }
  return out;
}
const M15 = 900;
const H8 = 28800;
const M15LAST = NOW - M15; // 11:45 UTC bar, closed at NOW
const H8LAST = Math.floor(NOW / H8) * H8 - H8; // 00:00 UTC bar, closed at 08:00 UTC
const M15_SYM = (e8) => ({ e8, name: e8, prec: 5, pip: 0.0001, m15: zig(M15LAST, M15, 80).concat([[NOW, 1.275, 1.29, 1.26, 1.275]]) });
const STATE_TF = {
  selected: ["GBPUSD", "GBPJPY"],
  h1charts: {
    v: 3,
    symbols: {
      GBPUSD: STATE.h1charts.symbols.GBPUSD,
      GBPJPY: Object.assign({}, STATE.h1charts.symbols.GBPUSD, { e8: "GBPJPY", name: "GBPJPY" }),
    },
  },
  m15charts: { v: 1, builtAt: NOW - 30, symbols: { GBPUSD: M15_SYM("GBPUSD"), GBPJPY: Object.assign(M15_SYM("GBPJPY"), { m15: zig(M15LAST, M15, 80) }) } },
  h8charts: {
    v: 4,
    symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: Date.UTC(2026, 11, 1) / 1000, boxH: 1.32, boxL: 1.24, h8: zig(H8LAST, H8, 80) } },
  },
};

const info = patternChartInfo(STATE, "GBPUSD", NOW, "H1");
const live = info.live;
const pip = info.pip;
const r5 = (v) => +v.toFixed(5);

function goodLong() {
  const from = r5(live - 40 * pip);
  const sl = r5(live - 27 * pip);
  const tp = r5(live + 45 * pip);
  const closes = [0.10, 0.22, 0.45, 0.70, 0.98].map((k) => r5(live + (tp - live) * k));
  const fc = [];
  let prev = live;
  for (let i = 0; i < 5; i++) {
    const c = closes[i];
    fc.push([prev, r5(Math.max(prev, c) + 2 * pip), r5(Math.min(prev, c) - 2 * pip), c]);
    prev = c;
  }
  return { bias: "LONG", setup: "W \u00b7 second leg", prob: 72, from, tp, sl, forecast: fc };
}

function goodShort() {
  const from = r5(live + 35 * pip);
  const sl = r5(live + 30 * pip);
  const tp = r5(live - 30 * pip);
  const closes = [0.12, 0.30, 0.50, 0.72, 0.97].map((k) => r5(live - (live - tp) * k));
  const fc = [];
  let prev = live;
  for (let i = 0; i < 5; i++) {
    const c = closes[i];
    fc.push([prev, r5(Math.max(prev, c) + 2 * pip), r5(Math.min(prev, c) - 2 * pip), c]);
    prev = c;
  }
  return { bias: "SHORT", setup: "M \u00b7 second leg", prob: 64, from, tp, sl, forecast: fc };
}

// ---------- 0. pattern library ----------
{
  ok("library: has the main setups", PATTERN_LIBRARY.length >= 12 && ["typ1", "typ2", "style22", "box_trade", "trap", "stop_hunt", "peak_formation"].every((id) => PATTERN_LIBRARY.some((s) => s.id === id)));
  ok("library: every setup has a rule", PATTERN_LIBRARY.every((s) => typeof s.rule === "string" && s.rule.length > 10 && typeof s.shots === "number"));
  const lj = JSON.parse(fs.readFileSync(path.join("btmm_desk", "data", "pattern_library.json"), "utf8"));
  eq("library: json setups match the js module", lj.setups.length, PATTERN_LIBRARY.length);
  ok("prompts: pattern + review prompt present", PATTERN_SYSTEM_PROMPT.includes("bias NONE") && PATTERN_REVIEW_SYSTEM_PROMPT.includes("lessons"));
}

// ---------- 1. chart info + brief ----------
{
  ok("chart info: GBPUSD H1", info && info.candles.length === 72 && info.tf === "H1" && info.tfSec === 3600 && info.prec === 5 && info.pip === 0.0001);
  eq("chart info: lastTs is the last candle", info.lastTs, LAST[0]);
  eq("chart info: live is the last close without ticks", info.live, LAST[4]);
  eq("chart info: week box", [info.weekHigh, info.weekLow], [1.2865, 1.2635]);
  ok("chart info: swings inside the chart", info.swingHigh >= info.swingLow && info.swingHigh <= info.hi72 && info.swingLow >= info.lo72);
  eq("chart info: no H1 chart -> null", patternChartInfo(STATE, "EURUSD", NOW, "H1"), null);
  eq("chart info: default time frame is M15 (STATE has no M15 chart) -> null", patternChartInfo(STATE, "GBPUSD", NOW), null);
  eq("chart info: bad time frame -> null", patternChartInfo(STATE, "GBPUSD", NOW, "M5"), null);
  // M15: closed candles only, week + month boxes from the H1 / H8 charts
  const i15 = patternChartInfo(STATE_TF, "GBPUSD", NOW, "M15");
  eq("chart info M15: 72 closed candles, forming candle at NOW left out, lastTs", [i15.tf, i15.tfSec, i15.candles.length, i15.candles[i15.candles.length - 1][0], i15.lastTs], ["M15", 900, 72, M15LAST, M15LAST]);
  eq("chart info M15: live = last closed close, week + month boxes", [i15.live, i15.weekHigh, i15.weekLow, i15.monthHigh, i15.monthLow], [1.275, 1.2865, 1.2635, 1.32, 1.24]);
  const i8 = patternChartInfo(STATE_TF, "GBPUSD", NOW, "H8");
  eq("chart info H8: 72 closed 8 h candles, lastTs = 00:00 UTC bar", [i8.tf, i8.tfSec, i8.candles.length, i8.lastTs, i8.live], ["H8", 28800, 72, H8LAST, 1.275]);
  ok("chart info H8: month box and week box", i8.monthHigh === 1.32 && i8.monthLow === 1.24 && i8.weekHigh === 1.2865);
  eq("chart info: fewer than 24 closed candles -> null", patternChartInfo({ m15charts: { v: 1, symbols: { GBPUSD: { e8: "GBPUSD", prec: 5, pip: 0.0001, m15: zig(M15LAST, M15, 20).slice(-10) } } } }, "GBPUSD", NOW, "M15"), null);
  // fresh ticks -> live is the mid of bid / ask
  const st2 = JSON.parse(JSON.stringify(STATE));
  st2.ticks = { ts: NOW - 10, q: { GBPUSD: { bid: 1.2760, ask: 1.2762 } } };
  eq("chart info: live = mid of fresh bid/ask", patternChartInfo(st2, "GBPUSD", NOW, "H1").live, 1.2761);
  const payload = buildPatternBriefPayload(info, computeRecord([]), [], [], "SHORT");
  eq("brief: 72 candles, 18 setups, empty record", [payload.candles.length, payload.setups.length, payload.record.overall.graded], [72, PATTERN_LIBRARY.length, 0]);
  eq("brief: tf, tfSec, side, horizonBars", [payload.tf, payload.tfSec, payload.side, payload.horizonBars], ["H1", 3600, "SHORT", 24]);
  eq("brief: stop loss rule fields (27-30 pips, max 40)", [payload.slMinPips, payload.slBestMaxPips, payload.slMaxPips], [27, 30, 40]);
  ok("prompts: stop loss rule 27-30 pips, max 40, in both system prompts", /27 to 30 pips/.test(PATTERN_SYSTEM_PROMPT) && /more than 40 pips/.test(PATTERN_SYSTEM_PROMPT) && /27 to 30 pips/.test(PATTERN_SYSTEM_PROMPT_LOCAL) && /more than 40 pips/.test(PATTERN_SYSTEM_PROMPT_LOCAL));
  ok("brief: text asks for one JSON object", patternBriefText(payload).includes("one JSON object only") && patternBriefText(payload).includes("Scan GBPUSD H1 now"));
}

// ---------- 2. answer checks ----------
{
  const v = validatePatternAnswer(goodLong(), info);
  ok("validate: good LONG accepted", v.ok && !v.none && v.bias === "LONG" && v.probAi === 72 && v.forecast.length === 5);
  const s = validatePatternAnswer(goodShort(), info);
  ok("validate: good SHORT accepted (30-pip stop)", s.ok && !s.none && s.bias === "SHORT" && s.probAi === 64);
  let slt = goodLong();
  slt.sl = r5(live - 26 * pip);
  eq("validate: stop loss closer than 27 pips rejected", [validatePatternAnswer(slt, info).ok, /sl too close/.test(validatePatternAnswer(slt, info).err || "")], [false, true]);
  slt = goodLong();
  slt.sl = r5(live - 27 * pip);
  ok("validate: stop loss 27 pips accepted (lower bound)", validatePatternAnswer(slt, info).ok);
  slt = goodLong();
  slt.sl = r5(live - 40 * pip);
  ok("validate: stop loss 40 pips accepted (hard max)", validatePatternAnswer(slt, info).ok);
  slt = goodLong();
  slt.sl = r5(live - 41 * pip);
  eq("validate: stop loss wider than 40 pips rejected", [validatePatternAnswer(slt, info).ok, /sl too wide/.test(validatePatternAnswer(slt, info).err || "")], [false, true]);
  slt = goodShort();
  slt.sl = r5(live + 41 * pip);
  ok("validate: SHORT stop loss wider than 40 pips rejected", !validatePatternAnswer(slt, info).ok);
  const n = validatePatternAnswer({ bias: "NONE", note: "range" }, info);
  ok("validate: NONE accepted", n.ok && n.none);

  let a = goodLong();
  a.tp = r5(live - 10 * pip); // TP below live on a LONG
  eq("validate: LONG tp below live rejected", [validatePatternAnswer(a, info).ok, /LONG needs/.test(validatePatternAnswer(a, info).err)], [false, true]);
  a = goodShort();
  a.sl = r5(live - 5 * pip); // SL below live on a SHORT
  ok("validate: SHORT sl below live rejected", !validatePatternAnswer(a, info).ok);
  a = goodLong();
  a.forecast = a.forecast.slice(0, 4);
  ok("validate: 4 forecast candles rejected", /5 candles/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.forecast[2] = [a.forecast[2][0], a.forecast[2][1], a.forecast[2][3] + 0.002, a.forecast[2][3]]; // low above close
  ok("validate: bad OHLC rejected", /bad OHLC/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.forecast[3] = [1.275, 1.27501, 1.27499, 1.275]; // valid OHLC but only 0.2 pips of range
  ok("validate: flat forecast candle rejected", /flat/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.forecast[4][3] = a.sl + pip; // ends at SL, not near TP
  a.forecast[4][2] = r5(a.sl - pip);
  ok("validate: forecast ending at SL rejected", /nearer tp/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.from = r5(info.hi72 + 0.01);
  ok("validate: from outside the chart rejected", /from is outside/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.tp = r5(info.hi72 + 10 * (info.hi72 - info.lo72));
  ok("validate: tp far outside the chart rejected", /too far/.test(validatePatternAnswer(a, info).err || ""));
  a = goodLong();
  a.prob = 42;
  const low = validatePatternAnswer(a, info);
  ok("validate: prob below 50 -> NONE (low probability)", low.ok && low.none && low.lowProb === true);
  a = goodLong();
  a.prob = 140;
  eq("validate: prob above 95 clamps", validatePatternAnswer(a, info).probAi, 95);
  a = goodLong();
  a.setup = "";
  ok("validate: empty setup rejected", !!validatePatternAnswer(a, info).err);
  eq("validate: not an object rejected", validatePatternAnswer(null, info).ok, false);
}

// ---------- 3. record + blend ----------
function mkScan(o) {
  return Object.assign(
    { id: "x", e8: "GBPUSD", tf: "H1", at: NOW - 5000, lastTs: LAST_T, live, prec: 5, pip: 0.0001, bias: "LONG", setup: "W \u00b7 second leg", pAi: 72, prob: 72, record: "", from: r5(live - 40 * pip), tp: r5(live + 45 * pip), sl: r5(live - 25 * pip), forecast: [], outcome: { res: "OPEN", bars: 0, at: 0, gradedAt: 0 }, fc: null },
    o
  );
}
{
  const scans = [
    mkScan({ outcome: { res: "TP", bars: 3, at: NOW - 3000, gradedAt: NOW - 3000 } }),
    mkScan({ outcome: { res: "TP", bars: 5, at: NOW - 3100, gradedAt: NOW - 3100 } }),
    mkScan({ outcome: { res: "SL", bars: 2, at: NOW - 3200, gradedAt: NOW - 3200 } }),
    mkScan({ outcome: { res: "NONE", bars: 24, at: NOW - 3300, gradedAt: NOW - 3300 } }),
    mkScan({ outcome: { res: "OPEN", bars: 2, at: 0, gradedAt: 0 } }),
    mkScan({ setup: "M \u00b7 second leg", outcome: { res: "SL", bars: 4, at: NOW - 3400, gradedAt: NOW - 3400 } }),
  ];
  const rec = computeRecord(scans);
  eq("record: overall counts", [rec.overall.scans, rec.overall.graded, rec.overall.tp, rec.overall.sl, rec.overall.none, rec.overall.open, rec.overall.hit], [6, 4, 2, 2, 1, 1, 0.5]);
  const w = rec.setups.find((e) => normSetup(e.setup) === normSetup("W \u00b7 second leg"));
  eq("record: per setup counts", [w.scans, w.graded, w.tp, w.sl, w.hit], [5, 3, 2, 1, 0.67]);
  eq("record: setups sorted by graded desc", rec.setups[0].setup, "W \u00b7 second leg");
  eq("record: recent cases exclude OPEN, newest graded first", recentCases(scans, 3).map((c) => c.res), ["TP", "TP", "SL"]);

  // no record: shown = model probability, no label
  let b = blendProbability(72, computeRecord([]), "W \u00b7 second leg");
  eq("blend: no record -> model number", [b.shown, b.label, b.none], [72, "", false]);
  // setup with 3 graded -> own row (2 TP, 1 SL): (6*72 + 2*100) / 9 = 70.22 -> 70
  b = blendProbability(72, rec, "W \u00b7 second leg");
  eq("blend: own record 2/3 at model 72 -> 70, label 2/3", [b.shown, b.none, b.label, b.raw], [70, false, "2/3", 70.22]);
  // setup with 3 graded, all SL: (6*60 + 0) / 9 = 40 -> below 50 -> NO SETUP
  const rec0 = computeRecord([
    mkScan({ outcome: { res: "SL", bars: 1, at: NOW - 3000, gradedAt: NOW - 3000 } }),
    mkScan({ outcome: { res: "SL", bars: 2, at: NOW - 3100, gradedAt: NOW - 3100 } }),
    mkScan({ outcome: { res: "SL", bars: 3, at: NOW - 3200, gradedAt: NOW - 3200 } }),
  ]);
  b = blendProbability(60, rec0, "W \u00b7 second leg");
  eq("blend: 0/3 record at model 60 -> 40 -> NO SETUP (low)", [b.shown, b.none, b.reason, b.label, b.raw], [null, true, "low", "0/3", 40]);
  // setup with 3 graded, 3 TP: (6*72 + 300) / 9 = 81.33 -> 81
  const rec2 = computeRecord([
    mkScan({ outcome: { res: "TP", bars: 1, at: NOW - 3000, gradedAt: NOW - 3000 } }),
    mkScan({ outcome: { res: "TP", bars: 2, at: NOW - 3100, gradedAt: NOW - 3100 } }),
    mkScan({ outcome: { res: "TP", bars: 3, at: NOW - 3200, gradedAt: NOW - 3200 } }),
  ]);
  b = blendProbability(72, rec2, "W \u00b7 second leg");
  eq("blend: 3/3 own record (6*72+300)/9 -> 81", [b.shown, b.label, b.none, b.raw], [81, "3/3", false, 81.33]);
  // 6 of 9 at model 72: (6*72 + 600) / 15 = 68.8 -> 69 %
  const rec9 = computeRecord(
    Array.from({ length: 9 }, (_, i) => mkScan({ outcome: { res: i < 6 ? "TP" : "SL", bars: 1, at: NOW - 3000 - i, gradedAt: NOW - 3000 - i } }))
  );
  b = blendProbability(72, rec9, "W \u00b7 second leg");
  eq("blend: 6/9 at model 72 -> 69%, label 6/9", [b.shown, b.label, b.none, b.raw], [69, "6/9", false, 68.8]);
  // 6 graded with 3 TP -> blocked (50% or less after 6+ graded)
  const rec6 = computeRecord(
    Array.from({ length: 6 }, (_, i) => mkScan({ outcome: { res: i < 3 ? "TP" : "SL", bars: 1, at: NOW - 3000 - i, gradedAt: NOW - 3000 - i } }))
  );
  b = blendProbability(95, rec6, "W \u00b7 second leg");
  eq("blend: 3/6 = 50% after 6 graded -> NO SETUP (record)", [b.shown, b.none, b.reason, b.label], [null, true, "record", "3/6"]);
  // overall record used until the setup has 3 graded
  const recAll = computeRecord([
    mkScan({ setup: "TYP2", outcome: { res: "TP", bars: 1, at: NOW - 3000, gradedAt: NOW - 3000 } }),
    mkScan({ setup: "TY2", outcome: { res: "TP", bars: 1, at: NOW - 3100, gradedAt: NOW - 3100 } }),
    mkScan({ setup: "T3", outcome: { res: "SL", bars: 1, at: NOW - 3200, gradedAt: NOW - 3200 } }),
  ]);
  b = blendProbability(60, recAll, "new setup");
  eq("blend: new setup uses the overall record 2/3", [b.shown, b.label, b.graded], [62, "2/3", 3]);
  // prior 6 at 50 with 0/1: (6*70+0)/7 = 60
  const recOne = computeRecord([mkScan({ setup: "X1", outcome: { res: "SL", bars: 1, at: NOW - 3000, gradedAt: NOW - 3000 } })]);
  b = blendProbability(70, recOne, "other");
  eq("blend: one SL in the overall record pulls 70 -> 60", [b.shown, b.graded, b.label], [60, 1, ""]);
  eq("recordPick: own row from 3 graded", recordPick(rec, "W \u00b7 second leg").own, true);
  eq("recordPick: overall row below 3 graded", recordPick(recOne, "other").own, false);
}

// ---------- 4. grading one scan ----------
{
  const base = mkScan({ tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: 1000000, at: 1000000 });
  const bar = (i, o, h, l, c) => [1000000 + (i + 1) * H1, o, h, l, c];
  let g = gradeScan(Object.assign({}, base, { forecast: Array.from({ length: 5 }, () => [1.275, 1.277, 1.274, 1.276]) }), [base.lastTs && [1000000, 1.275, 1.276, 1.274, 1.275], bar(0, 1.275, 1.2805, 1.274, 1.279)], 1000000 + 10 * H1);
  eq("grade LONG: TP first", [g.outcome.res, g.outcome.bars, g.outcome.at], ["TP", 1, 1000000 + 2 * H1]);
  g = gradeScan(Object.assign({}, base), [bar(0, 1.275, 1.276, 1.2725, 1.274)], 1000000 + 10 * H1);
  eq("grade LONG: SL first", [g.outcome.res, g.outcome.bars], ["SL", 1]);
  g = gradeScan(Object.assign({}, base), [bar(0, 1.275, 1.2810, 1.2720, 1.279)], 1000000 + 10 * H1);
  eq("grade LONG: one candle touches both -> SL", [g.outcome.res, g.outcome.bars], ["SL", 1]);
  g = gradeScan(Object.assign({}, base), [bar(0, 1.275, 1.276, 1.274, 1.2755), bar(1, 1.2755, 1.277, 1.2745, 1.276)], 1000000 + 10 * H1);
  eq("grade LONG: 2 quiet bars -> OPEN", [g.outcome.res, g.outcome.bars], ["OPEN", 2]);
  const quiet = [bar(0, 1.275, 1.276, 1.274, 1.2755)];
  g = gradeScan(Object.assign({}, base), quiet, 1000000 + H1 + 100); // bar still forming (t + 3600 > now)
  eq("grade: forming H1 bar is ignored", [g.outcome.res, g.outcome.bars], ["OPEN", 0]);
  const many = [];
  for (let i = 0; i < 30; i++) many.push(bar(i, 1.275, 1.2765, 1.2735, 1.275));
  g = gradeScan(Object.assign({}, base), many, 1000000 + 40 * H1);
  eq("grade LONG: neither level in 24 H1 bars -> NONE", [g.outcome.res, g.outcome.bars], ["NONE", 24]);
  // SHORT mirror
  const sb = mkScan({ bias: "SHORT", tp: 1.2700, sl: 1.2770, live: 1.2750, lastTs: 1000000, at: 1000000 });
  g = gradeScan(Object.assign({}, sb), [bar(0, 1.275, 1.2755, 1.2695, 1.2705)], 1000000 + 10 * H1);
  eq("grade SHORT: TP first", [g.outcome.res, g.outcome.bars], ["TP", 1]);
  g = gradeScan(Object.assign({}, sb), [bar(0, 1.275, 1.2775, 1.274, 1.276)], 1000000 + 10 * H1);
  eq("grade SHORT: SL first", [g.outcome.res, g.outcome.bars], ["SL", 1]);
  g = gradeScan(Object.assign({}, sb), [bar(0, 1.275, 1.2780, 1.2690, 1.271)], 1000000 + 10 * H1);
  eq("grade SHORT: one candle touches both -> SL", [g.outcome.res, g.outcome.bars], ["SL", 1]);
  // forecast score after 5 closed bars: real close 1.2780 vs ghost close 1.2790 -> -10.0 pips, direction ok
  const fc = [];
  let pv = 1.275;
  for (let i = 0; i < 5; i++) {
    const c = i === 4 ? 1.2790 : 1.275 + 0.001 * (i + 1);
    fc.push([pv, c + 0.0002, pv - 0.0002, c]);
    pv = c;
  }
  const bars5 = [bar(0, 1.275, 1.278, 1.274, 1.276), bar(1, 1.276, 1.278, 1.275, 1.277), bar(2, 1.277, 1.2785, 1.276, 1.2775), bar(3, 1.2775, 1.2785, 1.2765, 1.278), bar(4, 1.278, 1.2785, 1.277, 1.278)];
  g = gradeScan(Object.assign({}, base, { forecast: fc }), bars5, 1000000 + 10 * H1);
  eq("grade: forecast score after 5 H1 bars", [g.fc && g.fc.errPips, g.fc && g.fc.dirOk], [-10, true]);
  g = gradeScan(Object.assign({}, base, { forecast: fc }), bars5.slice(0, 3), 1000000 + 10 * H1);
  eq("grade: no forecast score before 5 bars", g.fc, null);
  // a final outcome is not changed again
  const done = Object.assign({}, base, { outcome: { res: "TP", bars: 1, at: 0, gradedAt: 5 }, fc: { errPips: 1, dirOk: true, at: 9 } });
  eq("grade: final scan untouched", gradeScan(done, many, 1000000 + 40 * H1).outcome.res, "TP");
}

// ---------- 4b. grading per time frame (M15, H8) ----------
{
  const s15 = mkScan({ tf: "M15", tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: 1000000, at: 1000000 });
  const b15 = (i, o, h, l, c) => [1000000 + (i + 1) * M15, o, h, l, c];
  const quiet15 = [];
  for (let i = 0; i < 100; i++) quiet15.push(b15(i, 1.275, 1.2765, 1.2735, 1.275));
  let g = gradeScan(s15, quiet15, 1000000 + 120 * M15);
  eq("grade M15: 96 M15 bars quiet -> NONE at 96 bars", [g.outcome.res, g.outcome.bars, g.outcome.at], ["NONE", 96, 1000000 + 97 * M15]);
  g = gradeScan(s15, quiet15.slice(0, 50), 1000000 + 120 * M15);
  eq("grade M15: 50 bars quiet -> OPEN", [g.outcome.res, g.outcome.bars], ["OPEN", 50]);
  g = gradeScan(s15, [b15(0, 1.275, 1.2805, 1.274, 1.279)], 1000000 + M15 + 100); // forming M15 bar
  eq("grade M15: forming M15 bar ignored", [g.outcome.res, g.outcome.bars], ["OPEN", 0]);
  g = gradeScan(s15, [b15(0, 1.275, 1.2805, 1.274, 1.279)], 1000000 + 2 * M15);
  eq("grade M15: TP in first closed bar", [g.outcome.res, g.outcome.bars, g.outcome.at], ["TP", 1, 1000000 + 2 * M15]);
  const s8 = mkScan({ tf: "H8", tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: 1000000, at: 1000000 });
  const b8 = (i, o, h, l, c) => [1000000 + (i + 1) * H8, o, h, l, c];
  const quiet8 = [];
  for (let i = 0; i < 30; i++) quiet8.push(b8(i, 1.275, 1.2765, 1.2735, 1.275));
  g = gradeScan(s8, quiet8, 1000000 + 40 * H8);
  eq("grade H8: 24 H8 bars quiet -> NONE at 24 bars", [g.outcome.res, g.outcome.bars], ["NONE", 24]);
  eq("horizon bars per time frame", PATTERN_TF_GRADE_BARS, { M15: 96, H1: 24, H8: 24 });
  eq("mkScan default tf is H1", [mkScan({}).tf, gradeScan(mkScan({ tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: 1000000 }), [b15(0, 1.275, 1.2805, 1.274, 1.279)], 1000000 + 2 * M15).outcome.bars], ["H1", 0]);
}

// ---------- 5. gradePatternScans (KV + NODATA) ----------
{
  const kv = createKV(path.join(TMP, "kv1.json"));
  const scans = [
    mkScan({ id: "s1", tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: LAST_T - 3 * H1, at: NOW - 3 * H1 }), // in the real H1 rows
    mkScan({ id: "s2", e8: "EURUSD", at: NOW - 3 * DAY }), // pair gone for 3 days -> NODATA
    mkScan({ id: "s3", e8: "DAX", at: NOW - 600 }), // pair gone only 10 min -> stays OPEN
  ];
  // s1: use a fixture scan whose TP/SL the real rows do not touch (wide levels) so it grades OPEN or NONE cleanly
  scans[0] = mkScan({ id: "s1", tp: 2.0, sl: 0.5, live: 1.2750, lastTs: LAST_T - 3 * H1, at: NOW - 3 * H1 });
  await kv.put("state", JSON.stringify(STATE));
  await kv.put(PATTERN_SCANS_KEY, JSON.stringify(scans));
  const env = { ALERTS: kv };
  const r = await gradePatternScans(env, NOW);
  const saved = await kv.get(PATTERN_SCANS_KEY, "json");
  eq("gradePatternScans: changed = 2 (s1 bars + s2 NODATA), s1 OPEN from real bars", [r.changed, saved.find((s) => s.id === "s1").outcome.res, saved.find((s) => s.id === "s1").outcome.bars >= 3], [2, "OPEN", true]);
  eq("gradePatternScans: old scan of a missing pair -> NODATA", saved.find((s) => s.id === "s2").outcome.res, "NODATA");
  eq("gradePatternScans: recent scan of a missing pair stays OPEN", saved.find((s) => s.id === "s3").outcome.res, "OPEN");
  // now grade with a state whose last closed H1 bar hits the TP after the scan
  const st2 = JSON.parse(JSON.stringify(STATE));
  const rows = st2.h1charts.symbols.GBPUSD.h1.slice();
  rows[rows.length - 1] = [LAST_T, 1.2742, 1.2805, 1.274, 1.279]; // closed at NOW; TP 1.2800 hit, SL 1.2730 not hit
  st2.h1charts.symbols.GBPUSD.h1 = rows;
  await kv.put("state", JSON.stringify(st2));
  await kv.put(PATTERN_SCANS_KEY, JSON.stringify([mkScan({ id: "s4", tp: 1.2800, sl: 1.2730, live: 1.2750, lastTs: LAST_T - H1, at: NOW - H1, setup: "W \u00b7 second leg", forecast: [] })]));
  const r2 = await gradePatternScans(env, NOW);
  const s4 = (await kv.get(PATTERN_SCANS_KEY, "json"))[0];
  eq("gradePatternScans: real TP hit graded", [r2.changed, s4.outcome.res, s4.outcome.bars, s4.outcome.gradedAt], [1, "TP", 1, NOW]);
  eq("gradePatternScans: graded count = TP+SL", r2.graded, 1);
  // second run: nothing to change
  const r3 = await gradePatternScans(env, NOW);
  eq("gradePatternScans: second run changes nothing", r3.changed, 0);
  // M15 scan grades with the M15 rows (st.m15charts), not with the H1 rows
  await kv.put("state", JSON.stringify(STATE_TF));
  await kv.put(PATTERN_SCANS_KEY, JSON.stringify([mkScan({ id: "s5", tf: "M15", tp: 2.0, sl: 0.5, live: 1.2750, lastTs: M15LAST - M15, at: NOW - M15 })]));
  const r4 = await gradePatternScans(env, NOW);
  const s5 = (await kv.get(PATTERN_SCANS_KEY, "json"))[0];
  eq("gradePatternScans: M15 scan uses the M15 rows (1 closed M15 bar after it)", [r4.changed, s5.outcome.res, s5.outcome.bars, s5.tf], [1, "OPEN", 1, "M15"]);
}

// ---------- 6. runPatternAgent with a fake Gemini ----------
function fakeGemini(answer, status = 200) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: init && init.body ? JSON.parse(init.body) : null });
    if (status !== 200) {
      return { ok: false, status, text: async () => "fake error" };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: typeof answer === "string" ? answer : JSON.stringify(answer) }] } }] }),
    };
  };
  fn.calls = calls;
  return fn;
}

async function seedKv(name, state, scans, lessons) {
  const kv = createKV(path.join(TMP, name));
  await kv.put("state", JSON.stringify(state || STATE));
  if (scans) await kv.put(PATTERN_SCANS_KEY, JSON.stringify(scans));
  if (lessons) await kv.put(PATTERN_LESSONS_KEY, JSON.stringify(lessons));
  return { ALERTS: kv };
}

{
  // good LONG scan, no record yet
  let fg = fakeGemini(goodLong());
  let env = await seedKv("kv2.json");
  const t0 = Date.now();
  const r = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  ok("agent: good LONG -> ok result", r.ok && r.result.bias === "LONG" && r.result.prob === 72 && r.result.probAi === 72 && r.result.record === "");
  eq("agent: note line (ET clock, one decimal pips)", r.result.note, "W \u00b7 second leg off " + goodLong().from.toFixed(5) + " \u00b7 TP " + goodLong().tp.toFixed(5) + " (+45.0) \u00b7 SL " + goodLong().sl.toFixed(5) + " (\u221227.0) \u00b7 07:00 ET");
  eq("agent: result carries 72 candles + 5 forecast candles", [r.result.candles.length, r.result.forecast.length, r.result.tp, r.result.sl, r.result.from], [72, 5, goodLong().tp, goodLong().sl, goodLong().from]);
  ok("agent: prompt has system prompt, library and brief", fg.calls.length === 1 && fg.calls[0].body.system_instruction.parts[0].text.includes("bias NONE") && fg.calls[0].body.contents[0].parts[0].text.includes('"setups"') && fg.calls[0].url.includes("gemini-3.5-flash-lite"));
  ok("agent: no key in the request URL (header only)", !fg.calls[0].url.includes("test-key") && fg.calls[0].init.headers["x-goog-api-key"] === "test-key");
  const saved = await env.ALERTS.get(PATTERN_SCANS_KEY, "json");
  eq("agent: scan saved OPEN with the answer", [saved.length, saved[0].e8, saved[0].bias, saved[0].setup, saved[0].pAi, saved[0].prob, saved[0].outcome.res, saved[0].lastTs], [1, "GBPUSD", "LONG", "W \u00b7 second leg", 72, 72, "OPEN", LAST_T]);
  eq("agent: saved scan has tf H1", saved[0].tf, "H1");

  // record seeded: 6 TP + 3 SL for the same setup -> blend 69%, label 6/9
  const rec9 = Array.from({ length: 9 }, (_, i) => mkScan({ id: "g" + i, outcome: { res: i < 6 ? "TP" : "SL", bars: 1, at: NOW - 5000 - i * 60, gradedAt: NOW - 5000 - i * 60 } }));
  fg = fakeGemini(goodLong());
  env = await seedKv("kv3.json", STATE, rec9);
  let rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("agent: 6/9 record blends 72 -> 69 with label 6/9", [rr.ok, rr.result.prob, rr.result.probAi, rr.result.record, rr.result.note.includes("07:00 ET")], [true, 69, 72, "6/9", true]);
  const brief = JSON.parse(fg.calls[0].body.contents[0].parts[0].text.split("\nScan ")[0]);
  eq("agent: brief carries the record block (overall + setup)", [brief.record.overall.tp, brief.record.overall.graded, brief.record.setups[0].tp, brief.record.setups[0].sl, brief.recent.length], [6, 9, 6, 3, 3]);
  eq("agent: brief tf H1 tier + side BOTH", [brief.tf, brief.tfSec, brief.side, brief.horizonBars], ["H1", 3600, "BOTH", 24]);
  eq("agent: brief carries the pattern library rules", [brief.setups.length, brief.setups.some((s) => s.id === "typ2" && s.rule.length > 20)], [PATTERN_LIBRARY.length, true]);
  eq("agent: seeded scans keep their outcome; the new scan is added OPEN", [(await env.ALERTS.get(PATTERN_SCANS_KEY, "json")).length, (await env.ALERTS.get(PATTERN_SCANS_KEY, "json"))[0].outcome.res], [10, "OPEN"]);

  // weak record: 3/6 -> NO SETUP (record) even with model prob 95
  const rec6 = Array.from({ length: 6 }, (_, i) => mkScan({ id: "w" + i, outcome: { res: i < 3 ? "TP" : "SL", bars: 1, at: NOW - 5000 - i * 60, gradedAt: NOW - 5000 - i * 60 } }));
  const a95 = goodLong();
  a95.prob = 95;
  env = await seedKv("kv4.json", STATE, rec6);
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini(a95), retryMs: 0 });
  ok("agent: 3/6 record -> NONE 'no trade', no new scan", rr.ok && rr.result.bias === "NONE" && rr.result.prob === null && rr.result.note.includes("record 3/6") && rr.result.note.includes("no trade") && (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")).length === 6);

  // NONE reply: no scan saved
  env = await seedKv("kv5.json");
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "no sweep" }), retryMs: 0 });
  ok("agent: NONE reply -> NONE result, note 'no clean setup', nothing saved", rr.ok && rr.result.bias === "NONE" && rr.result.prob === null && rr.result.note === "no clean setup \u00b7 no sweep \u00b7 07:00 ET" && (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) === null);

  // bad reply checks -> 502, not saved
  const bad = goodLong();
  bad.tp = r5(live - 3 * pip);
  env = await seedKv("kv6.json");
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini(bad), retryMs: 0 });
  ok("agent: failed check -> 502, nothing saved", !rr.ok && rr.status === 502 && /failed checks/.test(rr.error) && (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) === null);

  // one retry when the reply fails the checks: the second answer passes
  {
    let n = 0;
    let second = "";
    const seq = async (url, init) => {
      n++;
      if (n === 2) second = JSON.parse(init.body).contents[0].parts[0].text;
      const ans = n === 1 ? bad : goodLong();
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] } }] }) };
    };
    const e9 = await seedKv("kv-retry.json");
    rr = await runPatternAgent(e9, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: seq, retryMs: 0 });
    ok("agent: failed check -> one retry with the error -> ok LONG (2 AI calls)", rr.ok && rr.result.bias === "LONG" && rr.result.prob === 72 && n === 2 && second.includes("failed the checks") && second.includes("LONG needs tp > live and sl < live") && second.includes("stop loss must be 27 to 30 pips from live"));
  }

  // Gemini error (HTTP 400 = no retry), not JSON, no key, unknown pair, bad pair
  env = await seedKv("kv7.json");
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini("x", 400), retryMs: 0 });
  ok("agent: Gemini HTTP 400 -> 502 AI call failed", !rr.ok && rr.status === 502 && /AI call failed: Gemini HTTP 400/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini("not json at all"), retryMs: 0 });
  ok("agent: reply not JSON -> 502", !rr.ok && rr.status === 502 && /not JSON/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent: no key -> 503 AI key is not set", !rr.ok && rr.status === 503 && /AI key is not set/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "EURUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent: pair without H1 chart -> 503", !rr.ok && rr.status === 503 && /no H1 chart/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "bad pair!", { geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  eq("agent: bad pair -> 400", [rr.ok, rr.status], [false, 400]);

  // time frame rules: default is M15; a missing chart is 503 with the tf name; a bad tf is 400
  rr = await runPatternAgent(env, NOW, "GBPUSD", { geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent: default time frame is M15 (no M15 chart -> 503 'no M15 chart')", !rr.ok && rr.status === 503 && /no M15 chart for GBPUSD/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "M5", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent: bad time frame -> 400", !rr.ok && rr.status === 400 && /bad time frame/.test(rr.error));
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H8", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent: no H8 chart in KV -> 503 'no H8 chart'", !rr.ok && rr.status === 503 && /no H8 chart for GBPUSD/.test(rr.error));

  // M15 scan on the M15 chart (the forming M15 candle at NOW is not in the brief)
  env = await seedKv("kv12.json", STATE_TF);
  fg = fakeGemini(goodLong());
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "M15", geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  const bm = JSON.parse(fg.calls[0].body.contents[0].parts[0].text.split("\nScan ")[0]);
  ok("agent M15: ok LONG, result tf M15, last closed M15 bar, 72 candles", rr.ok && rr.result.tf === "M15" && rr.result.bias === "LONG" && rr.result.candles.length === 72 && rr.result.candles[rr.result.candles.length - 1][0] === M15LAST);
  eq("agent M15: brief tf, tfSec, horizonBars, side, week + month boxes", [bm.tf, bm.tfSec, bm.horizonBars, bm.side, bm.weekHigh, bm.weekLow, bm.monthHigh, bm.monthLow], ["M15", 900, 96, "BOTH", 1.2865, 1.2635, 1.32, 1.24]);
  ok("agent M15: brief text asks for GBPUSD M15", fg.calls[0].body.contents[0].parts[0].text.includes("Scan GBPUSD M15 now"));
  eq("agent M15: saved scan carries tf M15 and the last closed M15 bar", [(await env.ALERTS.get(PATTERN_SCANS_KEY, "json"))[0].tf, (await env.ALERTS.get(PATTERN_SCANS_KEY, "json"))[0].lastTs], ["M15", M15LAST]);

  // H8 scan on the H8 chart
  fg = fakeGemini(goodShort());
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H8", geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  const bh = JSON.parse(fg.calls[0].body.contents[0].parts[0].text.split("\nScan ")[0]);
  ok("agent H8: ok SHORT, result tf H8, last closed H8 bar (00:00 UTC)", rr.ok && rr.result.tf === "H8" && rr.result.bias === "SHORT" && rr.result.candles[rr.result.candles.length - 1][0] === H8LAST && H8LAST === Date.UTC(2026, 11, 24, 0, 0) / 1000);
  eq("agent H8: brief tfSec 28800, horizon 24, 72 candles", [bh.tf, bh.tfSec, bh.horizonBars, bh.candles.length], ["H8", 28800, 24, 72]);

  // side filter: LONG only rejects a SHORT setup, SHORT only rejects a LONG setup
  await env.ALERTS.put(PATTERN_SCANS_KEY, JSON.stringify([]));
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", side: "LONG", geminiKey: "test-key", fetchImpl: fakeGemini(goodShort()), retryMs: 0 });
  ok("agent side LONG only: SHORT setup -> NONE with side note, not saved", rr.ok && rr.result.bias === "NONE" && rr.result.prob === null && rr.result.note === "side filter: LONG only \u00b7 07:00 ET" && (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")).length === 0);
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", side: "SHORT", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent side SHORT only: LONG setup -> NONE with side note", rr.ok && rr.result.bias === "NONE" && rr.result.note === "side filter: SHORT only \u00b7 07:00 ET");
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", side: "LONG", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  ok("agent side LONG only: LONG setup passes", rr.ok && rr.result.bias === "LONG" && rr.result.prob === 72);

  // lessons go into the next brief
  env = await seedKv("kv8.json", STATE, null, { v: 1, at: NOW - 7 * DAY, basedOn: 9, lessons: ["GBPUSD M second leg: 1 of 6 hit TP", "keep TP under 45 pips"], history: [] });
  fg = fakeGemini(goodShort());
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  const b2 = JSON.parse(fg.calls[0].body.contents[0].parts[0].text.split("\nScan ")[0]);
  eq("agent: lessons + SHORT accepted", [rr.ok, rr.result.bias, b2.lessons.length, b2.lessons[0]], [true, "SHORT", 2, "GBPUSD M second leg: 1 of 6 hit TP"]);
}

// ---------- 7. weekly review ----------
{
  eq("review due: not Sunday -> false", patternReviewDue(Date.UTC(2026, 11, 24, 12, 0) / 1000, 0, 9), false);
  eq("review due: Sunday 09:59 UTC -> false", patternReviewDue(Date.UTC(2026, 11, 27, 9, 59) / 1000, 0, 9), false);
  eq("review due: Sunday 10:00 UTC with 5 new -> true", patternReviewDue(Date.UTC(2026, 11, 27, 10, 0) / 1000, 0, 5), true);
  eq("review due: Sunday 10:00 with 4 new -> false", patternReviewDue(Date.UTC(2026, 11, 27, 10, 0) / 1000, 0, 4), false);
  eq("review due: already reviewed today -> false", patternReviewDue(Date.UTC(2026, 11, 27, 12, 0) / 1000, Date.UTC(2026, 11, 27, 10, 5) / 1000, 9), false);
  eq("review due: last week -> true", patternReviewDue(Date.UTC(2026, 11, 27, 12, 0) / 1000, Date.UTC(2026, 11, 20, 10, 5) / 1000, 9), true);
  eq("sanitize lessons: max 6, trimmed, deduped, 100 chars", sanitizeLessons(["  one   lesson  ", "one lesson", "b", "x".repeat(150), "third lesson", "fourth lesson", "fifth lesson", "sixth lesson", "seventh lesson", "eighth lesson"]).length, 6);
  eq("sanitize lessons: long text cut to 100", sanitizeLessons(["y".repeat(150)])[0].length, 100);

  const graded = Array.from({ length: 6 }, (_, i) => mkScan({ id: "r" + i, outcome: { res: i < 4 ? "TP" : "SL", bars: 2, at: NOW - 6000 - i, gradedAt: NOW - 6000 - i }, fc: { errPips: -3, dirOk: true, at: NOW - 6000 - i } }));
  let env = await seedKv("kv9.json", STATE, graded, { v: 1, at: NOW - 7 * DAY, basedOn: 2, lessons: ["old lesson"], history: [] });
  const sun = Date.UTC(2026, 11, 27, 10, 0) / 1000;
  let fg = fakeGemini({ lessons: ["GBPUSD W second leg: 4 of 6 hit TP, keep prob under 70", "M second leg lost 1 of 1: demand a lower wick rejection at the high", "x".repeat(140), "short one", "five", "six", "seven"] });
  let r = await runPatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  ok("review: ok with 6 lessons", r.ok && r.doc.lessons.length === 6 && r.doc.lessons[0].startsWith("GBPUSD W second leg") && r.doc.lessons[2].length === 100);
  eq("review: doc saved with history of the old set", [r.doc.at, r.doc.basedOn, r.doc.history.length, r.doc.history[0].lessons[0]], [sun, 6, 1, "old lesson"]);
  const coachBrief = JSON.parse(fg.calls[0].body.contents[0].parts[0].text);
  eq("review: brief has record, recent cases, current lessons", [coachBrief.overall.graded, coachBrief.recent.length, coachBrief.recent[0].res, coachBrief.currentLessons[0]], [6, 6, "TP", "old lesson"]);
  ok("review: review prompt sent", fg.calls[0].body.system_instruction.parts[0].text.includes("weekly coach"));
  // second run: history keeps the previous set
  fg = fakeGemini({ lessons: ["new lesson"] });
  r = await runPatternReview(env, sun + 7 * DAY, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("review: second review pushes the old set into history", [r.ok, r.doc.history.length, r.doc.history[0].lessons[0]], [true, 2, r.doc.history[0].lessons[0]]);
  ok("review: history capped at 10", r.doc.history.length <= 10);
  // failed call keeps the old lessons
  const before = await env.ALERTS.get(PATTERN_LESSONS_KEY, "json");
  fg = fakeGemini("x", 400);
  r = await runPatternReview(env, sun + 8 * DAY, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  ok("review: failed call returns error, lessons kept", !r.ok && /AI call failed/.test(r.error) && JSON.stringify(await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === JSON.stringify(before));
  // no usable lessons
  r = await runPatternReview(env, sun + 8 * DAY, { geminiKey: "test-key", fetchImpl: fakeGemini({ lessons: ["a"] }), retryMs: 0 });
  ok("review: no usable lessons -> error", !r.ok && /no usable lessons/.test(r.error));
  // not enough graded
  env = await seedKv("kv10.json", STATE, graded.slice(0, 2));
  r = await runPatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fakeGemini({ lessons: ["one lesson"] }), retryMs: 0 });
  ok("review: fewer than 5 graded -> error", !r.ok && /not enough graded/.test(r.error));
  // tick helper: not Sunday -> skipped, no Gemini call
  fg = fakeGemini({ lessons: ["should not be called"] });
  env = await seedKv("kv11.json", STATE, graded);
  const m = await maybePatternReview(env, NOW, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("maybePatternReview: Thursday -> skipped, no call", [m.ok, m.skipped, fg.calls.length], [true, true, 0]);
  // Sunday: runs and saves
  fg = fakeGemini({ lessons: ["lesson from the Sunday review"] });
  const m2 = await maybePatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("maybePatternReview: Sunday 10:00 with 4 graded... 6 graded -> review saved", [m2.ok, m2.skipped, fg.calls.length, (await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")).lessons[0]], [true, undefined, 1, "lesson from the Sunday review"]);
  // same Sunday again -> skipped (already reviewed today)
  const m3 = await maybePatternReview(env, sun + 600, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("maybePatternReview: same day -> skipped", [m3.skipped, fg.calls.length], [true, 1]);

  // local fallback for the weekly review (Qwen3.5-0.8B, 2026-12-25)
  const locOpts = (fetchImpl) => ({ base: "http://127.0.0.1:8089", fetchImpl, memAvailable: () => 2000, stopServer: async () => {} });
  const locAns = { lessons: ["GBPUSD W second leg: 4 of 6 hit TP, keep prob under 70", "M second leg lost 1 of 1: demand a lower wick rejection at the high"] };
  const baseDoc = { v: 1, at: sun - 7 * DAY, basedOn: 2, lessons: ["old lesson"], history: [] };
  env = await seedKv("kv-review-local.json", STATE, graded, baseDoc);
  const flr = fakeLocalChat(locAns);
  r = await runPatternReview(env, sun, { local: true, localOpts: locOpts(flr) });
  ok("review local: ok with no Gemini key, model + doc model local:qwen3.5-0.8b", r.ok && r.model === "local:qwen3.5-0.8b" && r.doc.model === "local:qwen3.5-0.8b" && r.doc.lessons.length === 2 && r.doc.lessons[0].startsWith("GBPUSD W second leg") && r.doc.history[0].lessons[0] === "old lesson");
  const rlp = flr.calls.find((c) => c.method === "POST");
  ok("review local: short local coach prompt, json_schema pattern_review, max tokens, thinking off", rlp && rlp.body.messages[0].content === PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL && PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL !== PATTERN_REVIEW_SYSTEM_PROMPT && rlp.body.response_format.type === "json_schema" && rlp.body.response_format.json_schema.name === "pattern_review" && JSON.stringify(rlp.body.response_format.json_schema.schema) === JSON.stringify(PATTERN_REVIEW_LOCAL_SCHEMA) && rlp.body.max_tokens === PATTERN_REVIEW_LOCAL_MAX_TOKENS && rlp.body.chat_template_kwargs.enable_thinking === false);
  const rlBrief = JSON.parse(rlp.body.messages[1].content);
  eq("review local: brief has record, recent cases, current lessons", [rlBrief.overall.graded, rlBrief.recent.length, rlBrief.recent[0].res, rlBrief.currentLessons[0]], [6, 6, "TP", "old lesson"]);
  eq("review local: schema shape (1..4 lesson strings, 12..90 chars)", [PATTERN_REVIEW_LOCAL_SCHEMA.properties.lessons.minItems, PATTERN_REVIEW_LOCAL_SCHEMA.properties.lessons.maxItems, PATTERN_REVIEW_LOCAL_SCHEMA.properties.lessons.items.type, PATTERN_REVIEW_LOCAL_SCHEMA.properties.lessons.items.minLength, PATTERN_REVIEW_LOCAL_SCHEMA.properties.lessons.items.maxLength, PATTERN_REVIEW_LOCAL_SCHEMA.required], [1, 4, "string", 12, 90, ["lessons"]]);
  const bst = await patternBotState(env, sun);
  ok("review local: dashboard view shows the model that wrote the lessons", bst.lessons && bst.lessons.model === "local:qwen3.5-0.8b" && bst.lessons.lessons.length === 2);
  // no usable lessons / local model failure -> error, saved lessons kept
  const beforeL = await env.ALERTS.get(PATTERN_LESSONS_KEY, "json");
  r = await runPatternReview(env, sun + 1, { local: true, localOpts: locOpts(fakeLocalChat({ lessons: ["a"] })) });
  ok("review local: no usable lessons -> error, saved lessons kept", !r.ok && /no usable lessons/.test(r.error) && JSON.stringify(await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === JSON.stringify(beforeL));
  r = await runPatternReview(env, sun + 2, { local: true, localOpts: locOpts(fakeLocalChat("x", 500)) });
  ok("review local: model failure -> error with the local error", !r.ok && /local model failed: .*local model HTTP 500/.test(r.error) && JSON.stringify(await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === JSON.stringify(beforeL));
  // Gemini quota error -> one local call; other Gemini errors never call local
  env = await seedKv("kv-review-quota.json", STATE, graded, baseDoc);
  const flq = fakeLocalChat(locAns);
  const fqg = fakeGeminiQuota();
  r = await runPatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fqg, retryMs: 0, localOpts: locOpts(flq) });
  const aiRq = await readAiState(env);
  ok("review: Gemini 429 quota -> one local call, local lessons saved, quota out + lastLocalOk", r.ok && r.model === "local:qwen3.5-0.8b" && r.doc.model === "local:qwen3.5-0.8b" && r.doc.lessons[0].startsWith("GBPUSD W second leg") && fqg.calls.length === 1 && flq.calls.filter((c) => c.method === "POST").length === 1 && aiRq.quotaOut === true && aiRq.lastLocalOk === true);
  env = await seedKv("kv-review-quota-lowmem.json", STATE, graded, baseDoc);
  r = await runPatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fakeGeminiQuota(), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: fakeLocalChat(locAns), memAvailable: () => 1100, stopServer: async () => {} } });
  ok("review: Gemini 429 + memory guard -> error lists local error and Gemini error, lessons kept", !r.ok && /local model failed: local model: not enough free memory \(1100 MB free, need 1500 MB\)/.test(r.error) && /Gemini HTTP 429/.test(r.error) && JSON.stringify(await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === JSON.stringify(baseDoc));
  const flNo = fakeLocalChat(locAns);
  r = await runPatternReview(env, sun + 1, { geminiKey: "test-key", fetchImpl: fakeGemini("x", 400), retryMs: 0, localOpts: locOpts(flNo) });
  ok("review: Gemini non-quota error -> error, no local call", !r.ok && /AI call failed/.test(r.error) && flNo.calls.length === 0);
  env = await seedKv("kv-review-quota-bad.json", STATE, graded, baseDoc);
  r = await runPatternReview(env, sun, { geminiKey: "test-key", fetchImpl: fakeGeminiQuota(), retryMs: 0, localOpts: locOpts(fakeLocalChat("not json")) });
  ok("review: Gemini 429 + unusable local reply -> error, lessons kept", !r.ok && /no usable lessons/.test(r.error) && JSON.stringify(await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === JSON.stringify(baseDoc));

  // tick helper while Gemini quota is out: due -> local review; retry gap after a failure
  const sunQ = Date.UTC(2026, 11, 27, 12, 0) / 1000;
  env = await seedKv("kv-review-quota-tick.json", STATE, graded);
  await writeAiState(env, { quotaOut: true, quotaAt: 5 });
  const fTick = fakeGemini({ lessons: ["gemini should not be called"] });
  const qfl = fakeLocalChat({ lessons: ["review while quota is out: GBPUSD W second leg 4 of 6 TP"] });
  const qm = await maybePatternReview(env, sunQ, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qfl) });
  eq("maybePatternReview quota out: due -> local review saved, no Gemini call", [qm.ok, qm.skipped, qm.reason, qm.model, fTick.calls.length, qfl.calls.filter((c) => c.method === "POST").length, (await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")).lessons[0]], [true, undefined, undefined, "local:qwen3.5-0.8b", 0, 1, "review while quota is out: GBPUSD W second leg 4 of 6 TP"]);
  const qmAgain = await maybePatternReview(env, sunQ + 120, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qfl) });
  eq("maybePatternReview quota out: same day again -> skipped, no second local call", [qmAgain.skipped, qmAgain.reason, qfl.calls.filter((c) => c.method === "POST").length], [true, "not due", 1]);
  env = await seedKv("kv-review-quota-thu.json", STATE, graded);
  await writeAiState(env, { quotaOut: true, quotaAt: 5 });
  const qflThu = fakeLocalChat(locAns);
  const qmThu = await maybePatternReview(env, NOW, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qflThu) });
  eq("maybePatternReview quota out: not Sunday -> skipped not due, no local call", [qmThu.skipped, qmThu.reason, qflThu.calls.length], [true, "not due", 0]);
  const sunQ2 = Date.UTC(2027, 0, 3, 10, 0) / 1000; // Sunday 2027-01-03 10:00 UTC
  env = await seedKv("kv-review-quota-retry.json", STATE, graded);
  await writeAiState(env, { quotaOut: true, quotaAt: 5 });
  const qBad = fakeLocalChat("x", 500);
  const rf1 = await maybePatternReview(env, sunQ2, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qBad) });
  const rf2 = await maybePatternReview(env, sunQ2 + 120, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qBad) });
  ok("maybePatternReview quota out: local fail -> error, next tick skipped (retry gap)", !rf1.ok && /local model failed: .*local model HTTP 500/.test(rf1.error) && rf2.ok === true && rf2.skipped === true && rf2.reason === "local review retry later" && qBad.calls.filter((c) => c.method === "POST").length === 1);
  const qOk = fakeLocalChat({ lessons: ["second local try lesson"] });
  const rf3 = await maybePatternReview(env, sunQ2 + PATTERN_REVIEW_LOCAL_RETRY_SEC, { geminiKey: "test-key", fetchImpl: fTick, retryMs: 0, localOpts: locOpts(qOk) });
  ok("maybePatternReview quota out: retry after the gap -> local review saved", rf3.ok === true && rf3.skipped === undefined && rf3.model === "local:qwen3.5-0.8b" && (await env.ALERTS.get(PATTERN_LESSONS_KEY, "json")).lessons[0] === "second local try lesson" && qOk.calls.filter((c) => c.method === "POST").length === 1);
}

// ---------- 8. phone server route POST /api/pattern/analyze ----------
{
  const kvf = path.join(TMP, "kv-route.json");
  fs.mkdirSync(path.dirname(kvf), { recursive: true });
  const logs = [];
  const fakeWorker = { fetch: async () => new Response("{}"), scheduled: async () => {} };
  let fg = fakeGemini(goodLong());
  const app = createApp({
    worker: fakeWorker,
    env: { UI_KEY: "ui-key-test" },
    kvFile: kvf,
    tickenabled: false,
    log: (m) => logs.push(m),
    patternOpts: { geminiKey: "test-key", fetchImpl: (u, i) => fg(u, i), retryMs: 0 },
  });
  await app.env.ALERTS.put("state", JSON.stringify(STATE_TF));
  const addr = await app.start(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + addr.port;
  const post = async (body, headers) => {
    const r = await fetch(base + "/api/pattern/analyze", { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text };
  };
  const get = async (path0) => {
    const r = await fetch(base + path0);
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text };
  };
  // default time frame = M15
  let r = await post({ e8: "GBPUSD" });
  ok("route: POST loopback without key, default tf M15 -> 200 ok LONG", r.status === 200 && r.body && r.body.ok === true && r.body.tf === "M15" && r.body.bias === "LONG" && r.body.setup === "W \u00b7 second leg" && r.body.prob === 72 && Array.isArray(r.body.forecast) && r.body.forecast.length === 5 && r.body.candles.length === 72);
  ok("route: one log line per scan (pair + tf), no key", logs.some((l) => /pattern GBPUSD M15 ok LONG/.test(l)) && logs.every((l) => !l.includes("test-key")));
  // second scan of the same pair + tf at once -> 429 busy (8 s gap)
  r = await post({ e8: "gbpusd" });
  ok("route: same pair + tf again -> 429 busy with retryAfter", r.status === 429 && r.body && r.body.ok === false && /busy/.test(r.body.error) && r.body.retryAfter >= 1 && r.body.retryAfter <= 8);
  // same pair, other tf: no H8 chart -> 503; bad tf -> 400
  r = await post({ e8: "GBPJPY", tf: "H8" });
  ok("route: pair without H8 chart -> 503 no H8 chart", r.status === 503 && /no H8 chart for GBPJPY/.test(r.body.error));
  r = await post({ e8: "GBPUSD", tf: "M5" });
  ok("route: bad tf -> 400", r.status === 400 && /tf must be M15, H1 or H8/.test(r.body.error));
  // other pair, no H1 chart -> 503; bad body -> 400; GET -> 405; bad JSON -> 400
  r = await post({ e8: "EURUSD", tf: "H1" });
  ok("route: pair without H1 chart -> 503 no H1 chart", r.status === 503 && /no H1 chart/.test(r.body.error));
  r = await post({ e8: "bad pair" });
  ok("route: bad pair -> 400", r.status === 400 && /Bad request/.test(r.body.error));
  r = await post("{nope");
  eq("route: bad JSON -> 400", r.status, 400);
  r = await get("/api/pattern/analyze");
  eq("route: GET -> 405", [r.status, r.body.ok], [405, false]);
  // AI failure -> 502 with the error text, logged as FAIL
  fg = fakeGemini("x", 400);
  r = await post({ e8: "GBPJPY", tf: "H1" }, { "x-ui-key": "ui-key-test" });
  ok("route: AI failure -> 502 ok false", r.status === 502 && r.body && r.body.ok === false && /AI call failed/.test(r.body.error));
  ok("route: failure logged without the key", logs.some((l) => /pattern GBPJPY H1 FAIL/.test(l)) && logs.every((l) => !l.includes("test-key")));
  await app.close();
}

// ---------- 8b. local filter (no AI call) ----------
{
  const calm = (n) => Array.from({ length: n }, (_, i) => [i * 900, 1.2750, 1.2752, 1.2748, 1.2750]);
  const base = {
    pip: 0.0001,
    tfSec: 900,
    live: 1.2750,
    lastTs: 11 * 900, // last closed candle at 9900
    candles: calm(12),
    hi72: 1.2860,
    lo72: 1.2640, // 72-bar range = 220 pips
    adrPips: 100,
  };
  // Saved AI result of the same pair + time frame: candle at ts, price px, bias b.
  const lastAt = (ts, px, bias) => ({ bias: bias || "NONE", live: px, candles: [[ts, px, px, px, px]] });
  const quiet = lastAt(9000, 1.2750); // 1 bar ago, same price
  let f = patternLocalFilter(base);
  eq("filter: no earlier AI scan -> pass (first scan)", [f.pass, f.why, f.movePips, f.needPips, f.barsSince], [true, "first scan", 0, 0, 0]);
  eq("filter: null info / no candles / no live -> pass (never block a scan without chart data)", [patternLocalFilter(null).pass, patternLocalFilter({ candles: [] }).pass, patternLocalFilter(Object.assign({}, base, { live: null })).pass], [true, true, true]);
  eq("filter: last scan LONG / SHORT -> pass (check the next candle again)", [patternLocalFilter(base, { last: lastAt(9000, 1.2750, "LONG") }).why, patternLocalFilter(base, { last: lastAt(9000, 1.2750, "SHORT") }).why], ["last scan LONG", "last scan SHORT"]);
  f = patternLocalFilter(base, { last: quiet });
  eq("filter: same price 1 bar after a NONE scan -> blocked, 10 % of ADR needed", [f.pass, f.why, f.movePips, f.needPips, f.barsSince], [false, "quiet: moved 0 pips, need 10, 1 of 4 bars since last scan", 0, 10, 1]);
  eq("filter: move boundary 10 pips passes, 9.9 pips is blocked", [patternLocalFilter(Object.assign({}, base, { live: 1.2760 }), { last: quiet }).pass, patternLocalFilter(Object.assign({}, base, { live: 1.27599 }), { last: quiet }).pass], [true, false]);
  f = patternLocalFilter(Object.assign({}, base, { live: 1.2760 }), { last: quiet });
  eq("filter: price moved up 10 pips -> pass with why", [f.pass, f.why], [true, "price moved 10 pips (need 10)"]);
  f = patternLocalFilter(Object.assign({}, base, { live: 1.2740 }), { last: quiet });
  eq("filter: price moved down 10 pips -> pass", [f.pass, f.why], [true, "price moved 10 pips (need 10)"]);
  f = patternLocalFilter(base, { last: lastAt(7200, 1.2750) }); // 3 bars ago, no move
  eq("filter: 3 bars since the last scan -> still blocked", [f.pass, f.barsSince, f.why], [false, 3, "quiet: moved 0 pips, need 10, 3 of 4 bars since last scan"]);
  f = patternLocalFilter(base, { last: lastAt(6300, 1.2750) }); // 9900 - 6300 = 3600 = 4 bars
  eq("filter: 4 bars since the last scan -> pass (heartbeat)", [f.pass, f.barsSince, f.why], [true, 4, "4 bars since last scan"]);
  f = patternLocalFilter(Object.assign({}, base, { adrPips: null, live: 1.2771 }), { last: quiet });
  eq("filter: no ADR -> 10 % of the 72-bar range (220 -> 22 pips); 21 pips blocked", [f.pass, f.needPips, f.movePips], [false, 22, 21]);
  f = patternLocalFilter(Object.assign({}, base, { adrPips: null, live: 1.2772 }), { last: quiet });
  eq("filter: no ADR, 22 pips moved -> pass", [f.pass, f.why], [true, "price moved 22 pips (need 22)"]);
  eq("filter: move floor 1 pip (ADR 5 -> 0.5 -> 1); 1 pip passes, 0.5 blocked", [patternLocalFilter(Object.assign({}, base, { adrPips: 5, live: 1.2751 }), { last: quiet }).pass, patternLocalFilter(Object.assign({}, base, { adrPips: 5, live: 1.27505 }), { last: quiet }).pass, patternLocalFilter(Object.assign({}, base, { adrPips: 5, live: 1.27505 }), { last: quiet }).needPips], [true, false, 1]);
  eq("filter: opts.bars = 2 -> 1 bar blocked, 2 bars pass", [patternLocalFilter(base, { last: quiet, bars: 2 }).pass, patternLocalFilter(base, { last: lastAt(8100, 1.2750), bars: 2 }).pass, patternLocalFilter(base, { last: lastAt(8100, 1.2750), bars: 2 }).why], [false, true, "2 bars since last scan"]);
  eq("filter: opts.move = 0.2 -> need 20 pips (10 pips blocked)", [patternLocalFilter(Object.assign({}, base, { live: 1.2760 }), { last: quiet, move: 0.2 }).pass, patternLocalFilter(Object.assign({}, base, { live: 1.2760 }), { last: quiet, move: 0.2 }).needPips], [false, 20]);
  eq("filter: no candle / no price in the saved scan -> pass", [patternLocalFilter(base, { last: { bias: "NONE", live: 1.2750 } }).why, patternLocalFilter(base, { last: { bias: "NONE", candles: [[9000, 0, 0, 0, 0]] } }).why], ["no last scan bar", "no last price"]);
  const noTf = Object.assign({}, base);
  delete noTf.tfSec;
  f = patternLocalFilter(noTf, { last: lastAt(6300, 1.2750) });
  eq("filter: no tfSec -> bar step from the candles (900 s), heartbeat still works", [f.pass, f.barsSince], [true, 4]);
}

// ---------- 9. the bot: settings, pairs, auto scan, views ----------
{
  eq("tf: valid keys only", ["m15", "H1", "h8", "M5", "", null].map((x) => patternTf(x)), ["M15", "H1", "H8", null, null, null]);
  eq("side: valid keys only, default BOTH", ["long", "SHORT", "both", "buy", null].map((x) => patternSide(x)), ["LONG", "SHORT", "BOTH", "BOTH", "BOTH"]);
  eq("settings: defaults all three time frames on, both sides, local filter on, AI auto, slow local auto off", defaultPatternSettings(), { tfs: { M15: true, H1: true, H8: true }, side: "BOTH", localFilter: true, aiMode: "auto", localAuto: false });
  const bud0 = patternBudget(NOW);
  notePatternCall(NOW);
  eq("budget: one call uses one hourly slot, cap 120 per hour", [patternBudget(NOW), PATTERN_MAX_PER_HOUR], [bud0 - 1, 120]);

  const kv = createKV(path.join(TMP, "kv-bot.json"));
  const env = { ALERTS: kv };
  await kv.put("state", JSON.stringify(STATE_TF));
  // pairs
  let p = await setPatternPairs(env, ["gbpusd", "GBPUSD", "bad pair!", "GBPJPY"], 1000);
  ok("pairs: upper case, deduped, bad dropped", p.ok && p.changed && JSON.stringify(p.bot.pairs) === JSON.stringify(["GBPUSD", "GBPJPY"]) && p.bot.pairsAt === 1000);
  eq("pairs: bad list -> error", [(await setPatternPairs(env, "GBPUSD", 1000)).ok, (await setPatternPairs(env, null, 1000)).ok], [false, false]);
  eq("pairs: more than 12 -> error", (await setPatternPairs(env, Array.from({ length: 13 }, (_, i) => "P" + i), 1000)).ok, false);
  // settings
  let s = await setPatternSettings(env, { tfs: { H8: false } }, 1001);
  ok("settings: H8 off keeps M15 + H1 + side + local filter", s.ok && JSON.stringify(s.bot.settings) === JSON.stringify({ tfs: { M15: true, H1: true, H8: false }, side: "BOTH", localFilter: true, aiMode: "auto", localAuto: false }));
  s = await setPatternSettings(env, { side: "SHORT" }, 1002);
  eq("settings: side SHORT saved, tfs unchanged", [s.ok, s.bot.settings.side, s.bot.settings.tfs.H8], [true, "SHORT", false]);
  eq("settings: bad side / bad tfs / bad local filter / no key -> error", [(await setPatternSettings(env, { side: "BUY" }, 1003)).ok, (await setPatternSettings(env, { tfs: { M5: true } }, 1003)).ok, (await setPatternSettings(env, { localFilter: "yes" }, 1003)).ok, (await setPatternSettings(env, {}, 1003)).ok], [false, false, false, false]);
  s = await setPatternSettings(env, { localFilter: false }, 1004);
  eq("settings: local filter off saved, other keys kept", [s.ok, s.bot.settings.localFilter, s.bot.settings.side, s.bot.settings.tfs.M15], [true, false, "SHORT", true]);
  s = await setPatternSettings(env, { localFilter: true }, 1005);
  eq("settings: local filter on again", [s.ok, s.bot.settings.localFilter], [true, true]);
  s = await setPatternSettings(env, { aiMode: "LOCAL" }, 1006);
  eq("settings: AI engine local saved (lower case), slow local auto stays off", [s.ok, s.bot.settings.aiMode, s.bot.settings.localAuto, s.bot.settings.side], [true, "local", false, "SHORT"]);
  eq("settings: bad AI mode / bad slow local auto -> error, saved values kept", [(await setPatternSettings(env, { aiMode: "cloud" }, 1007)).ok, (await setPatternSettings(env, { aiMode: null }, 1007)).ok, (await setPatternSettings(env, { localAuto: "yes" }, 1007)).ok, (await readPatternBot(env)).settings.aiMode, (await readPatternBot(env)).settings.localAuto], [false, false, false, "local", false]);
  s = await setPatternSettings(env, { aiMode: "auto", localAuto: true }, 1008);
  eq("settings: AI engine auto + slow local auto on; H8 stays off, side SHORT", [s.ok, s.bot.settings.aiMode, s.bot.settings.localAuto, s.bot.settings.tfs.H8, s.bot.settings.side], [true, "auto", true, false, "SHORT"]);
  s = await setPatternSettings(env, { aiMode: "gemini", localAuto: false }, 1009);
  eq("settings: AI engine gemini + slow local auto off", [s.ok, s.bot.settings.aiMode, s.bot.settings.localAuto], [true, "gemini", false]);

  // auto scan with a fake Gemini: one scan per pair + enabled tf per closed bar
  const kv2 = createKV(path.join(TMP, "kv-bot2.json"));
  const env2 = { ALERTS: kv2 };
  await kv2.put("state", JSON.stringify(STATE_TF));
  await setPatternPairs(env2, ["GBPUSD", "GBPJPY"], NOW - 60);
  let fg = fakeGemini(goodLong());
  // default settings: M15, H1, H8 on; charts exist for GBPUSD M15/H1/H8 and GBPJPY M15/H1
  let b = await maybePatternBot(env2, NOW, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot pass 1: 5 due scans (GBPUSD M15/H1/H8 + GBPJPY M15/H1), all ok", [b.ok, b.due, b.scans, b.failed, b.skippedScans, fg.calls.length], [true, 5, 5, 0, 0, 5]);
  let bot = await readPatternBot(env2);
  eq("bot pass 1: latest result per pair|tf saved with tf", Object.keys(bot.last).sort().map((k) => k + "=" + bot.last[k].tf), ["GBPJPY|H1=H1", "GBPJPY|M15=M15", "GBPUSD|H1=H1", "GBPUSD|H8=H8", "GBPUSD|M15=M15"]);
  eq("bot pass 1: bar marks + lastAutoAt", [Object.keys(bot.bar).length, bot.bar["GBPUSD|M15"], bot.bar["GBPUSD|H1"], bot.bar["GBPUSD|H8"], bot.bar["GBPJPY|H1"], bot.lastAutoAt], [5, M15LAST, LAST_T, H8LAST, LAST_T, NOW]);
  const savedScans = await kv2.get(PATTERN_SCANS_KEY, "json");
  eq("bot pass 1: 5 directional scans saved (2 M15, 2 H1, 1 H8)", [savedScans.length, savedScans.filter((x) => x.tf === "M15").length, savedScans.filter((x) => x.tf === "H1").length, savedScans.filter((x) => x.tf === "H8").length], [5, 2, 2, 1]);
  // second pass at the same time: no new closed bar -> nothing to do
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env2, NOW, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot pass 2: no new bar -> skipped, no AI call", [b.ok, b.skipped, b.reason, fg.calls.length], [true, true, "no new bars", 0]);

  // advance 15 minutes: new closed M15 bar -> only the two M15 scans run
  const NOW2 = NOW + 900;
  const st2 = JSON.parse(JSON.stringify(STATE_TF));
  st2.m15charts.symbols.GBPUSD.m15 = zig(M15LAST, M15, 80).concat([[NOW, 1.275, 1.278, 1.2735, 1.275]]);
  st2.m15charts.symbols.GBPJPY.m15 = zig(M15LAST, M15, 80).concat([[NOW, 1.275, 1.278, 1.2735, 1.275]]);
  await kv2.put("state", JSON.stringify(st2));
  fg = fakeGemini(goodShort());
  b = await maybePatternBot(env2, NOW2, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot pass 3: new M15 bar -> 2 M15 scans only", [b.due, b.scans, b.failed, fg.calls.length], [2, 2, 0, 2]);
  bot = await readPatternBot(env2);
  eq("bot pass 3: M15 latest signal updated (SHORT), H1 latest kept", [bot.last["GBPUSD|M15"].bias, bot.last["GBPUSD|M15"].at, bot.last["GBPUSD|H1"].at, bot.bar["GBPUSD|M15"]], ["SHORT", NOW2, NOW, NOW]);

  // time frame switch + side filter apply to the bot: M15 off, H8 off, side SHORT, H1 on only
  await setPatternSettings(env2, { tfs: { M15: false, H8: false }, side: "SHORT" }, NOW2 + 1);
  // advance 1 hour: new closed H1 bar (12:00-13:00 UTC)
  const NOW3 = NOW + 3600;
  const st3 = JSON.parse(JSON.stringify(st2));
  st3.h1charts.symbols.GBPUSD.h1.push([NOW, 1.275, 1.279, 1.271, 1.275]);
  st3.h1charts.symbols.GBPJPY.h1.push([NOW, 1.275, 1.279, 1.271, 1.275]);
  await kv2.put("state", JSON.stringify(st3));
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env2, NOW3, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot pass 4: only H1 on -> 2 H1 scans", [b.due, b.scans, b.failed], [2, 2, 0]);
  bot = await readPatternBot(env2);
  eq("bot pass 4: side SHORT filter turns the LONG setup into NONE with the side note", [bot.last["GBPUSD|H1"].bias, bot.last["GBPUSD|H1"].note, bot.last["GBPUSD|H1"].tf], ["NONE", "side filter: SHORT only \u00b7 08:00 ET", "H1"]);
  const scans4 = await kv2.get(PATTERN_SCANS_KEY, "json");
  eq("bot pass 4: a NONE result is not saved as a directional scan", [scans4.length, scans4.filter((x) => x.at === NOW3).length], [7, 0]);

  // failure: marks the bar so a failed scan is not retried every tick
  const kv3 = createKV(path.join(TMP, "kv-bot3.json"));
  const env3 = { ALERTS: kv3 };
  await kv3.put("state", JSON.stringify(STATE_TF));
  await setPatternPairs(env3, ["GBPUSD"], NOW - 60);
  await setPatternSettings(env3, { tfs: { H1: false, H8: false } }, NOW - 59);
  fg = fakeGemini("x", 400);
  b = await maybePatternBot(env3, NOW, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot failure: 1 due, 1 failed", [b.ok, b.due, b.scans, b.failed, fg.calls.length], [true, 1, 0, 1, 1]);
  bot = await readPatternBot(env3);
  eq("bot failure: bar marked, no signal saved", [bot.bar["GBPUSD|M15"], bot.last["GBPUSD|M15"], bot.lastAutoAt], [M15LAST, undefined, NOW]);
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env3, NOW + 120, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot failure: next tick does not retry the same bar", [b.skipped, b.reason, fg.calls.length], [true, "no new bars", 0]);

  // no pairs -> skipped, no AI call
  await setPatternPairs(env3, [], NOW + 121);
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env3, NOW + 180, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("bot with no pairs: skipped, no call", [b.ok, b.skipped, b.reason, fg.calls.length], [true, true, "no pairs", 0]);

  // pair list changes prune the signals and bar marks of removed pairs
  const st1 = await setPatternPairs(env2, ["GBPUSD"], NOW3 + 500);
  eq("pairs: removing GBPJPY drops its signals and bar marks", [st1.ok, Object.keys(st1.bot.last).sort(), Object.keys(st1.bot.bar).sort()], [true, ["GBPUSD|H1", "GBPUSD|H8", "GBPUSD|M15"], ["GBPUSD|H1", "GBPUSD|H8", "GBPUSD|M15"]]);
  // dashboard view: no candle rows; signals view: full results
  const bv = await patternBotState(env2, NOW3 + 501);
  const lk = bv.last["GBPUSD|H1"];
  ok("bot view: latest signal without candles / forecast, with settings, pairs, record, byTf, recent, tfs", bv.ok && lk && lk.bias === "NONE" && lk.candles === undefined && lk.forecast === undefined && bv.settings.side === "SHORT" && bv.settings.tfs.M15 === false && bv.settings.localFilter === true && bv.pairs.join() === "GBPUSD" && bv.byTf.length === 3 && Array.isArray(bv.recent) && bv.tfs.join() === "M15,H1,H8" && bv.defaultTf === "M15");
  eq("bot view: filter stats count the bars that reached the AI (all passed here)", [bv.filter.checked, bv.filter.passed, bv.filter.blocked], [9, 9, 0]);
  const sv = patternSignalsView(await readPatternBot(env2), NOW3 + 501);
  ok("signals view: full result with candles + forecast", sv.ok && sv.last["GBPUSD|H1"].candles.length === 72 && Array.isArray(sv.last["GBPUSD|H1"].forecast) && sv.pairs.join() === "GBPUSD");
  // an empty pair list stops the bot and clears the saved signals and bar marks
  const st0 = await setPatternPairs(env2, [], NOW3 + 502);
  eq("pairs: empty list clears everything (bot stops)", [st0.ok, st0.changed, st0.bot.pairs, st0.bot.pairsAt, Object.keys(st0.bot.last), Object.keys(st0.bot.bar)], [true, true, [], 0, [], []]);

  // ---------- local filter in the auto pass (change gate) ----------
  // M15 chart of GBPUSD: 80 bars, range 1.2700..1.2800 (100 pips), last bars quiet around 1.2750,
  // no tracker data -> no ADR, so the move needed is 10 % of the 72-bar range = 10 pips.
  const gateRows = (endT, step) => {
    const out = [];
    for (let i = 0; i < 80; i++) {
      const t = endT - (79 - i) * step;
      out.push(i >= 74 ? [t, 1.2750, 1.2756, 1.2744, 1.2750] : [t, 1.2750, 1.2800, 1.2700, 1.2750]);
    }
    return out;
  };
  const ST_GATE = {
    selected: ["GBPUSD"],
    h1charts: { v: 3, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: WEEK, h1: gateRows(LAST_T, H1), boxH: 1.2865, boxL: 1.2635 } } },
    m15charts: { v: 1, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m15: gateRows(M15LAST, M15) } } },
    h8charts: { v: 4, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: Date.UTC(2026, 11, 1) / 1000, boxH: 1.32, boxL: 1.24, h8: gateRows(H8LAST, H8) } } },
  };
  const kv4 = createKV(path.join(TMP, "kv-bot4.json"));
  const env4 = { ALERTS: kv4 };
  await kv4.put("state", JSON.stringify(ST_GATE));
  await setPatternPairs(env4, ["GBPUSD"], NOW - 60);
  await setPatternSettings(env4, { tfs: { H1: false, H8: false } }, NOW - 59);
  const stG = JSON.parse(JSON.stringify(ST_GATE));
  const M15K = "GBPUSD|M15";
  const noneAns = { bias: "NONE", note: "price in the middle of the box" };
  // first scan: no earlier AI result -> the filter passes
  fg = fakeGemini(noneAns);
  b = await maybePatternBot(env4, NOW, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("filter bot: first scan (no earlier AI result) -> 1 due, 1 AI call, 0 filtered", [b.ok, b.due, b.scans, b.failed, b.filtered, fg.calls.length], [true, 1, 1, 0, 0, 1]);
  bot = await readPatternBot(env4);
  eq("filter bot: NONE result saved as last, bar marked, stats 1 checked / 1 passed / 0 blocked", [bot.last[M15K].bias, bot.bar[M15K], bot.filter.checked, bot.filter.passed, bot.filter.blocked, bot.filter.lastBlocked.length], ["NONE", M15LAST, 1, 1, 0, 0]);
  // next bar: close +2 pips (less than the 10 pips needed) -> blocked, no AI call
  stG.m15charts.symbols.GBPUSD.m15.push([NOW, 1.2750, 1.2754, 1.2748, 1.2752]);
  await kv4.put("state", JSON.stringify(stG));
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env4, NOW + 900, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("filter bot: quiet bar 1 (+2 pips) -> 1 due, 0 AI calls, 1 filtered", [b.ok, b.due, b.scans, b.failed, b.filtered, fg.calls.length], [true, 1, 0, 0, 1, 0]);
  bot = await readPatternBot(env4);
  eq("filter bot: blocked bar marked, last signal kept, stats + last blocked why", [bot.bar[M15K], bot.last[M15K].at, bot.filter.checked, bot.filter.passed, bot.filter.blocked, bot.filter.lastBlocked.length, bot.filter.lastBlocked[0].at, bot.filter.lastBlocked[0].e8, bot.filter.lastBlocked[0].tf, bot.filter.lastBlocked[0].why], [NOW, NOW, 2, 1, 1, 1, NOW + 900, "GBPUSD", "M15", "quiet: moved 2 pips, need 10, 1 of 4 bars since last scan"]);
  // next tick: the blocked bar is not checked again
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env4, NOW + 1020, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  eq("filter bot: next tick no new bar -> skipped, no AI call, stats unchanged", [b.skipped, b.reason, fg.calls.length, (await readPatternBot(env4)).filter.checked], [true, "no new bars", 0, 2]);
  // bar 2 and bar 3: price back at 1.2750, still no move -> blocked (2 and 3 of 4 bars)
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 900, 1.2752, 1.2762, 1.2750, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  b = await maybePatternBot(env4, NOW + 1800, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: quiet bar 2 -> filtered, 2 of 4 bars", [b.due, b.filtered, b.scans, fg.calls.length, bot.filter.checked, bot.filter.blocked, bot.filter.lastBlocked[bot.filter.lastBlocked.length - 1].why], [1, 1, 0, 0, 3, 2, "quiet: moved 0 pips, need 10, 2 of 4 bars since last scan"]);
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 1800, 1.2750, 1.2752, 1.2748, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  b = await maybePatternBot(env4, NOW + 2700, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: quiet bar 3 -> filtered, 3 of 4 bars", [b.filtered, b.scans, fg.calls.length, bot.filter.checked, bot.filter.blocked, bot.filter.lastBlocked[bot.filter.lastBlocked.length - 1].why], [1, 0, 0, 4, 3, "quiet: moved 0 pips, need 10, 3 of 4 bars since last scan"]);
  // bar 4: heartbeat (4 bars since the last AI scan) -> the AI runs again
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 2700, 1.2750, 1.2752, 1.2748, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env4, NOW + 3600, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: 4 bars after the last scan (heartbeat) -> 1 AI call, LONG saved", [b.due, b.scans, b.filtered, fg.calls.length, bot.last[M15K].bias, bot.last[M15K].at, bot.bar[M15K], bot.filter.checked, bot.filter.passed, bot.filter.blocked], [1, 1, 0, 1, "LONG", NOW + 3600, NOW + 2700, 5, 2, 3]);
  // next bar, no move, but the last scan is a signal -> the AI checks the next candle again
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 3600, 1.2750, 1.2752, 1.2748, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  fg = fakeGemini(noneAns);
  b = await maybePatternBot(env4, NOW + 4500, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: last scan LONG -> next bar is checked (1 AI call, now NONE)", [b.due, b.scans, b.filtered, fg.calls.length, bot.last[M15K].bias, bot.last[M15K].at, bot.filter.checked, bot.filter.passed, bot.filter.blocked], [1, 1, 0, 1, "NONE", NOW + 4500, 6, 3, 3]);
  // next bar: last scan is NONE again and nothing moved -> blocked
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 4500, 1.2750, 1.2752, 1.2748, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  fg = fakeGemini(goodLong());
  b = await maybePatternBot(env4, NOW + 5400, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: NONE + quiet bar -> filtered again", [b.due, b.filtered, b.scans, fg.calls.length, bot.filter.checked, bot.filter.passed, bot.filter.blocked], [1, 1, 0, 0, 7, 3, 4]);
  // Scan enabled now (force) bypasses the filter
  fg = fakeGemini(noneAns);
  b = await maybePatternBot(env4, NOW + 5460, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0, force: true });
  bot = await readPatternBot(env4);
  eq("filter bot: force scan bypasses the filter -> 1 AI call, stats unchanged", [b.due, b.scans, b.filtered, fg.calls.length, bot.filter.checked, bot.filter.blocked], [1, 1, 0, 1, 7, 4]);
  // local filter OFF: a quiet bar gets an AI scan, stats unchanged
  await setPatternSettings(env4, { localFilter: false }, NOW + 5461);
  stG.m15charts.symbols.GBPUSD.m15.push([NOW + 5400, 1.2750, 1.2752, 1.2748, 1.2750]);
  await kv4.put("state", JSON.stringify(stG));
  fg = fakeGemini(noneAns);
  b = await maybePatternBot(env4, NOW + 6300, { geminiKey: "test-key", fetchImpl: fg, retryMs: 0 });
  bot = await readPatternBot(env4);
  eq("filter bot: local filter OFF -> quiet bar gets an AI scan, stats unchanged", [b.due, b.filtered, b.scans, fg.calls.length, bot.filter.checked, bot.filter.passed, bot.filter.blocked], [1, 0, 1, 1, 7, 3, 4]);

  // recordByTf + recentGraded
  const list = [
    mkScan({ tf: "M15", outcome: { res: "TP", bars: 10, at: NOW, gradedAt: NOW } }),
    mkScan({ tf: "M15", outcome: { res: "SL", bars: 5, at: NOW, gradedAt: NOW - 10 } }),
    mkScan({ tf: "M15", outcome: { res: "OPEN", bars: 0, at: NOW, gradedAt: 0 } }),
    mkScan({ tf: "M15", outcome: { res: "NODATA", bars: 0, at: NOW, gradedAt: NOW } }),
    mkScan({ outcome: { res: "NONE", bars: 24, at: NOW, gradedAt: NOW - 20 } }), // no tf -> H1
    mkScan({ tf: "H8", outcome: { res: "TP", bars: 24, at: NOW, gradedAt: NOW - 5 } }),
  ];
  const bt = recordByTf(list);
  eq("recordByTf: M15 row [scans, tp, sl, open, none, graded, hit] (NODATA skipped)", [bt[0].tf, bt[0].scans, bt[0].tp, bt[0].sl, bt[0].open, bt[0].none, bt[0].graded, bt[0].hit], ["M15", 3, 1, 1, 1, 0, 2, 0.5]);
  eq("recordByTf: old scan without tf counts as H1, H8 row", [bt[1].scans, bt[1].none, bt[1].graded, bt[2].scans, bt[2].tp, bt[2].hit], [1, 1, 0, 1, 1, 1]);
  eq("recentGraded: newest graded first with tf, NONE included, OPEN/NODATA left out", recentGraded(list, 15).map((x) => x.tf + ":" + x.res), ["M15:TP", "H8:TP", "M15:SL", "H1:NONE"]);
}

// ---------- 10. phone server bot routes: page, pairs, settings, run, bot / signals ----------
{
  const kvf = path.join(TMP, "kv-bot-route.json");
  const logs = [];
  const fakeWorker = { fetch: async () => new Response("{}"), scheduled: async () => {} };
  let fg = fakeGemini(goodLong());
  const app = createApp({
    worker: fakeWorker,
    env: { UI_KEY: "ui-key-test" },
    kvFile: kvf,
    tickenabled: false,
    log: (m) => logs.push(m),
    patternOpts: { geminiKey: "test-key", fetchImpl: (u, i) => fg(u, i), retryMs: 0 },
  });
  await app.env.ALERTS.put("state", JSON.stringify(STATE_TF));
  const addr = await app.start(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + addr.port;
  const post = async (path0, body, headers) => {
    const r = await fetch(base + path0, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text };
  };
  const get = async (path0) => {
    const r = await fetch(base + path0, { redirect: "manual" });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text, location: r.headers.get("location") || "" };
  };
  // page + empty views
  let r = await get("/pattern");
  // v3.63: the old Pattern Agent page link redirects to the MM Cycle Guide page.
  eq("page: GET /pattern -> 302 redirect to /mm-guide", [r.status, r.location], [302, "/mm-guide"]);
  r = await get("/pattern.html");
  eq("page: /pattern.html alias -> 302 redirect to /mm-guide", [r.status, r.location], [302, "/mm-guide"]);
  r = await get("/api/pattern/bot");
  ok("bot view: empty bot -> defaults (all tfs on, BOTH, local filter on, AI auto, slow local auto off, no pairs)", r.status === 200 && r.body.ok && r.body.pairs.length === 0 && JSON.stringify(r.body.settings) === JSON.stringify({ tfs: { M15: true, H1: true, H8: true }, side: "BOTH", localFilter: true, aiMode: "auto", localAuto: false }) && r.body.filter === null);
  r = await get("/api/pattern/signals");
  eq("signals view: empty -> last {}", [r.status, r.body.last], [200, {}]);
  // pairs from the app (loopback, no key)
  r = await post("/api/pattern/pairs", { pairs: ["GBPUSD", "GBPJPY"] });
  eq("pairs route: 200, pairs saved, no key needed on loopback, one log line", [r.status, r.body.pairs, logs.some((l) => /pattern pairs: GBPUSD,GBPJPY/.test(l))], [200, ["GBPUSD", "GBPJPY"], true]);
  r = await post("/api/pattern/pairs", { pairs: "GBPUSD" });
  eq("pairs route: bad body -> 400", r.status, 400);
  // settings
  r = await post("/api/pattern/settings", { tfs: { H8: false }, side: "LONG" }, { "x-ui-key": "ui-key-test" });
  ok("settings route: H8 off + LONG saved (x-ui-key ok), bot view returned", r.status === 200 && r.body.ok && r.body.settings.tfs.H8 === false && r.body.settings.tfs.M15 === true && r.body.settings.side === "LONG" && logs.some((l) => /pattern settings: tfs M15\+H1 side LONG/.test(l)));
  r = await post("/api/pattern/settings", { side: "SELL" });
  eq("settings route: bad side -> 400", r.status, 400);
  r = await get("/api/pattern/settings");
  eq("settings route: GET -> 405", r.status, 405);
  // run now: force = M15 + H1 for both pairs (H8 off; GBPJPY has no H8 chart) = 4 scans
  fg = fakeGemini(goodLong());
  r = await post("/api/pattern/run", {});
  ok("run route: 4 scans (2 pairs x M15 + H1), LONG saved for each pair|tf, log line", r.status === 200 && r.body.ok && JSON.stringify(r.body.scan) === JSON.stringify({ scans: 4, failed: 0, skippedScans: 0, due: 4 }) && r.body.last["GBPUSD|M15"].bias === "LONG" && r.body.last["GBPJPY|H1"].bias === "LONG" && r.body.last["GBPUSD|H8"] === undefined && logs.some((l) => /pattern scan now: 4 scan\(s\), 0 failed/.test(l)));
  ok("run route: bot view has no candle rows, signals view has them", r.body.last["GBPUSD|M15"].candles === undefined && (await get("/api/pattern/signals")).body.last["GBPUSD|M15"].candles.length === 72);
  // side LONG + SHORT-only setup: no directional scan saved, signal NONE with the side note
  fg = fakeGemini(goodShort());
  r = await post("/api/pattern/run", {});
  ok("run route: side LONG turns the SHORT setup into NONE with the side note", r.status === 200 && r.body.scan.scans === 4 && r.body.last["GBPUSD|M15"].bias === "NONE" && /side filter: LONG only/.test(r.body.last["GBPUSD|M15"].note));
  // remove the pairs -> bot stops, signals gone
  r = await post("/api/pattern/pairs", { pairs: [] });
  eq("pairs route: empty list stops the bot and clears signals", [r.status, r.body.pairs, Object.keys(r.body.last)], [200, [], []]);
  // replay route: 1 H1 cut of GBPUSD (fixture has 80 H1 bars), NONE, 200, nothing saved
  fg = fakeGemini({ bias: "NONE", note: "range not swept yet" });
  r = await post("/api/pattern/replay", { e8: "GBPUSD", tf: "H1" });
  ok("replay route: 200, 1 slice, log line", r.status === 200 && r.body.ok && r.body.replay.slices.length === 1 && r.body.replay.slices[0].bias === "NONE" && r.body.replay.none === 1 && logs.some((l) => /pattern replay GBPUSD H1: 0 signal\(s\), 1 none, 0 failed/.test(l)));
  r = await post("/api/pattern/replay", { e8: "GBPUSD", tf: "M5" });
  eq("replay route: bad tf -> 400", r.status, 400);
  r = await post("/api/pattern/replay", { e8: "GBPUSD" });
  ok("replay route: default tf M15, 0 slices (80 M15 bars left) -> 400", r.status === 400 || (r.status === 200 && r.body.replay.tf === "M15"));
  await app.close();
}

// ---------- v3.25 follow-ups ----------
{
  // 1. NONE note keeps the model reason
  let env = await seedKv("kv-none2.json");
  let rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "  range not swept yet  " }), retryMs: 0 });
  eq("none reason: note has the model reason", rr.ok && rr.result.note, "no clean setup \u00b7 range not swept yet \u00b7 07:00 ET");
  rr = await runPatternAgent(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "x".repeat(90) }), retryMs: 0 });
  ok("none reason: long reason cut to 60 chars", rr.ok && rr.result.note === "no clean setup \u00b7 " + "x".repeat(60) + " \u00b7 07:00 ET");
  ok("prompt: NONE note reason + Asia box rule", /"note":"short reason/.test(PATTERN_SYSTEM_PROMPT) && /asiaMid/.test(PATTERN_SYSTEM_PROMPT) && /Asia range TYP1, TYP2 and TYP3/.test(PATTERN_SYSTEM_PROMPT));

  // 5a. Asia box in the M15 brief (UTC day 00:00-07:00 only), H1 has null
  const a0 = Date.UTC(2026, 11, 24, 0, 0, 0) / 1000;
  const aRows = [];
  for (let i = 0; i < 96; i++) {
    const inAsia = i < 28;
    const h = inAsia ? (i === 10 ? 1.28123 : 1.279) : 1.285;
    const l = inAsia ? (i === 20 ? 1.26877 : 1.27) : 1.265;
    aRows.push([a0 + i * 900, 1.275, h, l, 1.275]);
  }
  const stAsia = { m15charts: { v: 1, symbols: { TEST: { e8: "TEST", prec: 5, pip: 0.0001, m15: aRows } } } };
  const iA = patternChartInfo(stAsia, "TEST", a0 + 86400, "M15");
  eq("asia: M15 box high/low/mid/pips/day from 00:00-07:00 UTC only", [iA.asiaHigh, iA.asiaLow, iA.asiaMid, iA.asiaPips, iA.asiaDay, iA.asiaForming], [1.28123, 1.26877, 1.275, 124.6, "2026-12-24", false]);
  const iA2 = patternChartInfo(stAsia, "TEST", a0 + 7 * 3600, "M15");
  ok("asia: box forming before 07:00 UTC", iA2 && iA2.asiaForming === true && iA2.asiaHigh === 1.28123 && iA2.asiaLow === 1.26877);
  const pA = buildPatternBriefPayload(iA, null, null, null, "BOTH");
  ok("asia: brief payload carries the 6 fields", pA.asiaHigh === 1.28123 && pA.asiaLow === 1.26877 && pA.asiaMid === 1.275 && pA.asiaPips === 124.6 && pA.asiaDay === "2026-12-24" && pA.asiaForming === false);
  ok("asia: H1 brief has null Asia fields", info.asiaHigh === null && info.asiaLow === null && info.asiaPips === null && buildPatternBriefPayload(info, null, null, null, "BOTH").asiaHigh === null);

  // 3. open scans with live status
  const iM = patternChartInfo(STATE_TF, "GBPUSD", NOW, "M15");
  const scOpen = { id: "x1", at: NOW - 4 * 900, e8: "GBPUSD", tf: "M15", bias: "LONG", setup: "TYP2", prob: 72, record: "", from: 1.27, live: 1.275, tp: 1.28, sl: 1.27, prec: 5, pip: 0.0001, lastTs: M15LAST - 3 * M15, outcome: { res: "OPEN", bars: 1 } };
  const scTp = { id: "x2", at: NOW - 9 * 900, e8: "GBPUSD", tf: "M15", bias: "LONG", setup: "TYP2", prob: 70, live: 1.275, tp: 1.28, sl: 1.27, prec: 5, pip: 0.0001, lastTs: M15LAST - 9 * M15, outcome: { res: "TP", bars: 4 } };
  const orows = openScanRows([scOpen, scTp], STATE_TF, NOW);
  const expPips = Math.round(((iM.live - 1.275) / 0.0001) * 10) / 10;
  const expProg = Math.max(0, Math.min(1, Math.round(((iM.live - 1.275) / 0.005) * 100) / 100));
  ok("open scans: only OPEN, live pips, progress, bars left", orows.length === 1 && orows[0].id === "x1" && orows[0].live === iM.live && orows[0].pips === expPips && orows[0].prog === expProg && orows[0].bars === 3 && orows[0].left === 93 && orows[0].entry === 1.275 && orows[0].tp === 1.28 && orows[0].sl === 1.27);
  eq("open scans: no open scans -> empty", openScanRows([scTp], STATE_TF, NOW).length, 0);

  // 8. next scan times
  eq("next scans: candle closes after 12:00 UTC", JSON.stringify(nextPatternScans(NOW)), JSON.stringify({ M15: NOW + 900, H1: NOW + 3600, H8: NOW + 4 * 3600 }));
  let nr = nextPatternRun({ pairs: ["GBPUSD"], settings: { tfs: { M15: true, H1: true, H8: false }, side: "BOTH" } }, NOW);
  ok("next run: earliest enabled TF + 60 s", nr.nextRunAt === NOW + 900 + 60 && nr.nextRunTf === "M15");
  nr = nextPatternRun({ pairs: ["GBPUSD"], settings: { tfs: { M15: false, H1: false, H8: true }, side: "BOTH" } }, NOW);
  ok("next run: H8 only", nr.nextRunAt === NOW + 4 * 3600 + 60 && nr.nextRunTf === "H8");
  nr = nextPatternRun({ pairs: [], settings: defaultPatternSettings() }, NOW);
  ok("next run: no pairs -> 0", nr.nextRunAt === 0 && nr.nextRunTf === "");

  // 7. scan history in the bot doc
  env = await seedKv("kv-hist.json", STATE_TF);
  await setPatternPairs(env, ["GBPUSD"], NOW - 60);
  await runPatternScan(env, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  await runPatternScan(env, NOW + 1, "GBPUSD", { tf: "M15", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "no sweep" }), retryMs: 0 });
  const bv = await patternBotState(env, NOW + 2);
  ok("history: 2 entries newest first with tf/bias/note", bv.history.length === 2 && bv.history[0].tf === "M15" && bv.history[0].bias === "NONE" && bv.history[0].note.includes("no sweep") && bv.history[1].bias === "LONG" && bv.history[1].e8 === "GBPUSD" && bv.history[1].ok === true && bv.history[0].ok === true);
  ok("bot state: nextRunAt/nextRunTf + open list", bv.nextRunAt === NOW + 900 + 60 && bv.nextRunTf === "M15" && Array.isArray(bv.open) && bv.nextAt && bv.nextAt.M15 === NOW + 900);
  ok("next run: bot pass failure logs an ERROR history row", await (async () => {
    const e2 = await seedKv("kv-hist2.json");
    await setPatternPairs(e2, ["GBPUSD"], NOW - 60);
    const r2 = await maybePatternBot(e2, NOW, { geminiKey: "test-key", fetchImpl: fakeGemini({ error: "boom" }, 500), retryMs: 0 });
    const b2 = await patternBotState(e2, NOW + 3);
    return r2.failed >= 1 && b2.history.length === r2.failed && b2.history[0].bias === "ERROR" && b2.history[0].ok === false && b2.history[0].e8 === "GBPUSD" && b2.history[0].note.length > 0;
  })());
  const sig = patternSignalsView(await readPatternBot(env), NOW + 2);
  ok("signals view: nextRunAt/nextRunTf for the widget hint", sig.nextRunAt === NOW + 900 + 60 && sig.nextRunTf === "M15");

  // 2. replay: older cuts, nothing saved
  const RNOW = NOW + 7200;
  env = await seedKv("kv-replay.json");
  const rp = await runPatternReplay(env, RNOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "range not swept yet" }), retryMs: 0 });
  ok("replay: 1 H1 cut 8 bars back, NONE, nothing saved", rp.ok && rp.replay.tf === "H1" && rp.replay.slices.length === 1 && rp.replay.none === 1 && rp.replay.signals === 0 && rp.replay.failed === 0 && rp.replay.slices[0].at === LAST_T - 8 * H1 + H1 && rp.replay.slices[0].bias === "NONE" && rp.replay.slices[0].note.includes("range not swept yet") && (await env.ALERTS.get(PATTERN_SCANS_KEY, "json")) === null && (await env.ALERTS.get("pattern_bot", "json")) === null);
  const rpBad = await runPatternReplay(env, RNOW, "bad pair!", { tf: "H1", geminiKey: "k" });
  eq("replay: bad pair -> 400", [rpBad.ok, rpBad.status], [false, 400]);
  const rpNoKey = await runPatternReplay(env, RNOW, "GBPUSD", { tf: "H1", geminiKey: "" });
  ok("replay: no key -> 503", !rpNoKey.ok && rpNoKey.status === 503);
  const rpFail = await runPatternReplay(env, RNOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ error: "boom" }, 500), retryMs: 0 });
  ok("replay: AI failure -> slice ERROR, failed 1", rpFail.ok && rpFail.replay.failed === 1 && rpFail.replay.slices[0].bias === "ERROR");
}

// ---------- 11. local model backup (Qwen3.5-0.8B) ----------
function fakeLocalChat(answer, status = 200) {
  const calls = [];
  const fn = async (url, init) => {
    const u = String(url);
    const method = (init && init.method) || "GET";
    calls.push({ url: u, method, body: init && init.body ? JSON.parse(init.body) : null });
    if (u.endsWith("/health")) return { ok: true, status: 200, json: async () => ({ status: "ok" }) };
    if (status !== 200) return { ok: false, status, text: async () => "fake local error" };
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: typeof answer === "string" ? answer : JSON.stringify(answer) }, finish_reason: "stop" }], usage: { prompt_tokens: 2739, completion_tokens: 30 } }),
    };
  };
  fn.calls = calls;
  return fn;
}
function fakeGeminiQuota() {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: init && init.body ? JSON.parse(init.body) : null });
    return { ok: false, status: 429, text: async () => '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}' };
  };
  fn.calls = calls;
  return fn;
}
const localOptsWith = (fetchImpl) => ({ base: "http://127.0.0.1:8089", fetchImpl, memAvailable: () => 2000, stopServer: async () => {} });
{
  // brief for the local model: no setups, last 40 candles as [o,h,l,c]
  const pl = { live: 1.2, setups: [{ name: "x" }], candles: Array.from({ length: 72 }, (_, i) => [1000 + i, 10 + i, 20 + i, i, 15 + i]), lessons: ["l"] };
  const lp = patternLocalPayload(pl);
  eq("local payload: setups dropped, last 40 candles as [o,h,l,c]", ["setups" in lp, lp.candles.length, lp.candles[0], lp.candles[39], lp.live, lp.lessons], [false, 40, [42, 52, 32, 47], [81, 91, 71, 86], 1.2, ["l"]]);
  ok("local payload: input not changed", pl.candles.length === 72 && Array.isArray(pl.setups) && pl.candles[0].length === 5);
  const few = patternLocalPayload({ candles: [[1, 2, 3, 4, 5]] });
  eq("local payload: fewer candles kept, no setups key needed", [few.candles.length, few.candles[0]], [1, [2, 3, 4, 5]]);
  eq(
    "local prompt/schema: short prompt, bias enum, bias required, 5x4 forecast",
    [PATTERN_LOCAL_CANDLES, PATTERN_SYSTEM_PROMPT_LOCAL.length > 2000 && PATTERN_SYSTEM_PROMPT_LOCAL.length < 2600 && PATTERN_SYSTEM_PROMPT_LOCAL.includes("not financial advice"), PATTERN_LOCAL_SCHEMA.properties.bias.enum, PATTERN_LOCAL_SCHEMA.required, PATTERN_LOCAL_SCHEMA.properties.forecast.minItems, PATTERN_LOCAL_SCHEMA.properties.forecast.items.minItems],
    [40, true, ["LONG", "SHORT", "NONE"], ["bias"], 5, 4]
  );

  // local path: good LONG, no Gemini key, short brief + grammar
  const fl = fakeLocalChat(goodLong());
  const envL = await seedKv("kv-local-agent.json");
  const rl = await runPatternAgent(envL, NOW, "GBPUSD", { tf: "H1", local: true, localOpts: localOptsWith(fl) });
  ok("local agent: good LONG, model local:qwen3.5-0.8b, no Gemini key needed", rl.ok && rl.result.bias === "LONG" && rl.result.model === "local:qwen3.5-0.8b" && rl.result.prob === 72 && rl.result.probAi === 72);
  const postL = fl.calls.find((c) => c.method === "POST");
  const uTxt = postL.body.messages[1].content;
  const briefL = JSON.parse(uTxt.slice(0, uTxt.indexOf("\nScan ")));
  const exp = STATE.h1charts.symbols.GBPUSD.h1.slice(-40).map((c) => [c[1], c[2], c[3], c[4]]);
  eq(
    "local agent: short system prompt, grammar schema, 40 candles as [o,h,l,c], no setups",
    [postL.body.messages[0].content === PATTERN_SYSTEM_PROMPT_LOCAL, postL.body.response_format.type, postL.body.response_format.json_schema.name, briefL.setups, briefL.candles.length, briefL.candles[0], briefL.candles[39], JSON.stringify(briefL.candles) === JSON.stringify(exp)],
    [true, "json_schema", "pattern_answer", undefined, 40, exp[0], exp[39], true]
  );
  // non-JSON reply twice -> 502
  const rb = await runPatternAgent(await seedKv("kv-local-bad.json"), NOW, "GBPUSD", { tf: "H1", local: true, localOpts: localOptsWith(fakeLocalChat("sorry, no JSON today")) });
  eq("local agent: non-JSON reply twice -> 502 AI reply was not JSON", [rb.ok, rb.status, rb.error], [false, 502, "AI reply was not JSON"]);
  // local model fails -> 503 with the local error
  const rf = await runPatternAgent(await seedKv("kv-local-fail.json"), NOW, "GBPUSD", { tf: "H1", local: true, localOpts: localOptsWith(fakeLocalChat("x", 500)) });
  ok("local agent: model failure -> 503 with local error", rf.ok === false && rf.status === 503 && /local model HTTP 500/.test(rf.error));

  // Gemini calls write ai_state: quota error, ok, single non-quota failure
  const envG = await seedKv("kv-gemini-quota-agent.json");
  const rq = await runPatternAgent(envG, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGeminiQuota(), retryMs: 0 });
  const aiG = await readAiState(envG);
  ok("gemini agent: 429 quota -> 502 and ai_state quota out", rq.ok === false && rq.status === 502 && aiG.quotaOut === true && aiG.quotaAt === NOW && /RESOURCE_EXHAUSTED/.test(aiG.quotaErr));
  const envOk = await seedKv("kv-gemini-ok-agent.json");
  const rok = await runPatternAgent(envOk, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  const aiOk = await readAiState(envOk);
  eq("gemini agent: ok -> ai_state lastGeminiOkAt, calls 1, not out", [rok.ok, aiOk.quotaOut, aiOk.lastGeminiOkAt, aiOk.geminiCalls, aiOk.failStreak], [true, false, NOW, 1, 0]);
  const envE = await seedKv("kv-gemini-err-agent.json");
  const rerr = await runPatternAgent(envE, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini("x", 500), retryMs: 0 });
  const aiE = await readAiState(envE);
  eq("gemini agent: one HTTP 500 -> not quota out, streak 1", [rerr.ok, rerr.status, aiE.quotaOut, aiE.failStreak], [false, 502, false, 1]);
}

// ---------- 11a. phone server route: manual ANALYZE with the local model ----------
{
  const kvf = path.join(TMP, "kv-route-local.json");
  const logs = [];
  const fakeWorker = { fetch: async () => new Response("{}"), scheduled: async () => {} };
  const fg = fakeGemini(goodLong());
  const fl = fakeLocalChat({ bias: "NONE", note: "no clean setup" });
  const localState = { mem: 2000, started: 0, stopped: 0, healthy: false };
  const localFetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith("/health")) return localState.healthy ? { ok: true, status: 200, json: async () => ({ status: "ok" }) } : { ok: false, status: 503, json: async () => ({ status: "loading" }) };
    return fl(u, init);
  };
  const localOpts = {
    base: "http://127.0.0.1:8089",
    fetchImpl: localFetch,
    memAvailable: () => localState.mem,
    startServer: async () => { localState.started++; localState.healthy = true; },
    stopServer: async () => { localState.stopped++; localState.healthy = false; },
  };
  const app = createApp({
    worker: fakeWorker,
    env: { UI_KEY: "ui-key-test" },
    kvFile: kvf,
    tickenabled: false,
    log: (m) => logs.push(m),
    patternOpts: { geminiKey: "test-key", fetchImpl: (u, i) => fg(u, i), retryMs: 0, localOpts },
  });
  await app.env.ALERTS.put("state", JSON.stringify(STATE_TF));
  const addr = await app.start(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + addr.port;
  const post = async (body) => {
    const r = await fetch(base + "/api/pattern/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j };
  };
  // local: true -> local model, no Gemini call
  let r = await post({ e8: "GBPUSD", tf: "M15", local: true });
  ok("route local: local:true -> 200, model local:qwen3.5-0.8b, NONE", r.status === 200 && r.body && r.body.ok === true && r.body.model === "local:qwen3.5-0.8b" && r.body.bias === "NONE" && r.body.tf === "M15");
  eq("route local: Gemini not called, local started + stopped, log says [local]", [fg.calls.length, localState.started, localState.stopped, localState.healthy, logs.some((l) => /pattern GBPUSD M15 ok NONE.*ms \[local\]$/.test(l))], [0, 1, 1, false, true]);
  const post1 = fl.calls.find((c) => c.method === "POST");
  const u1 = post1.body.messages[1].content;
  const brief1 = JSON.parse(u1.slice(0, u1.indexOf("\nScan ")));
  ok("route local: local call uses the short brief (40 candles [o,h,l,c], no setups) and the local prompt", post1.body.messages[0].content === PATTERN_SYSTEM_PROMPT_LOCAL && brief1.setups === undefined && brief1.candles.length === 40 && brief1.candles[0].length === 4);
  // Gemini quota out -> ANALYZE uses the local model automatically (no local flag)
  await writeAiState(app.env, { quotaOut: true, quotaAt: 100, quotaErr: "Gemini HTTP 429 quota" });
  r = await post({ e8: "GBPJPY", tf: "H1" });
  ok("route local: quota out -> ANALYZE uses the local model automatically", r.status === 200 && r.body && r.body.ok === true && r.body.model === "local:qwen3.5-0.8b" && r.body.bias === "NONE" && fg.calls.length === 0 && localState.started === 2 && localState.stopped === 2 && logs.some((l) => /pattern GBPJPY H1 ok NONE.*ms \[local\]$/.test(l)));
  // memory guard: not enough free memory -> 503, nothing started
  localState.mem = 900;
  r = await post({ e8: "GBPUSD", tf: "H1" });
  ok("route local: memory guard -> 503 with the error, no start", r.status === 503 && r.body && r.body.ok === false && /not enough free memory \(900 MB free, need 1500 MB\)/.test(r.body.error) && localState.started === 2 && logs.some((l) => /pattern GBPUSD H1 FAIL local model: not enough free memory/.test(l)));
  // Gemini only mode: quota out -> ANALYZE tries Gemini, never the local model
  await writeAiState(app.env, { quotaOut: true, quotaAt: 100, quotaErr: "Gemini HTTP 429 quota" });
  await setPatternSettings(app.env, { aiMode: "gemini" }, 101);
  localState.mem = 2000;
  const fgCallsB = fg.calls.length, locStartB = localState.started;
  r = await post({ e8: "GBPJPY", tf: "M15" });
  ok("route gemini only: quota out -> ANALYZE calls Gemini, no local model", r.status === 200 && r.body && r.body.ok === true && r.body.model !== "local:qwen3.5-0.8b" && fg.calls.length === fgCallsB + 1 && localState.started === locStartB && !logs.some((l) => /GBPJPY M15 ok .*\[local\]$/.test(l)));
  // Local only mode: ANALYZE uses the local model with no quota out and no Gemini call
  await setPatternSettings(app.env, { aiMode: "local" }, 102);
  const fgCallsC = fg.calls.length, locStartC = localState.started;
  r = await post({ e8: "GBPUSD", tf: "H8" });
  ok("route local only: ANALYZE uses the local model, no Gemini call", r.status === 200 && r.body && r.body.ok === true && r.body.model === "local:qwen3.5-0.8b" && fg.calls.length === fgCallsC && localState.started === locStartC + 1 && logs.some((l) => /pattern GBPUSD H8 ok NONE.*ms \[local\]$/.test(l)));
  // Local only mode: Scan enabled now starts one background local M15 scan, no Gemini call
  const pr = await fetch(base + "/api/pattern/pairs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pairs: ["GBPUSD"] }) });
  const rr = await fetch(base + "/api/pattern/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const rj = await rr.json();
  ok("route local only: Scan enabled now starts one background local M15 scan, no Gemini call", pr.status === 200 && rr.status === 200 && rj.ok === true && rj.scan && /^local scan started: GBPUSD M15$/.test(rj.scan.reason || "") && rj.scan.localAuto && rj.scan.localAuto.started === true && rj.scan.localAuto.tf === "M15" && fg.calls.length === fgCallsC && logs.some((l) => /pattern scan now: local scan started GBPUSD M15 \(slow local backup\)/.test(l)));
  await waitFor(async () => {
    const bj = await (await fetch(base + "/api/pattern/bot")).json();
    return !!(bj.last && bj.last["GBPUSD|M15"] && bj.last["GBPUSD|M15"].model === "local:qwen3.5-0.8b");
  });
  await app.close();
}

// ---------- 11b. Gemini quota out: auto scans pause, one tiny probe every 30 min ----------
{
  const envQ = await seedKv("kv-quota.json", STATE_TF);
  await setPatternPairs(envQ, ["GBPUSD", "GBPJPY"], NOW - 60);
  await writeAiState(envQ, { quotaOut: true, quotaAt: NOW - 100, probeAt: 0, quotaErr: "Gemini HTTP 429 quota" });
  let fq = fakeGemini(goodLong());
  let bq = await maybePatternBot(envQ, NOW, { geminiKey: "test-key", fetchImpl: fq, retryMs: 0 });
  eq("quota out: auto scans paused, no Gemini call", [bq.ok, bq.skipped, bq.reason, bq.scans, bq.probed === undefined, fq.calls.length], [true, true, "gemini quota out", 0, true, 0]);
  fq = fakeGemini(goodLong());
  bq = await maybePatternBot(envQ, NOW + 600, { geminiKey: "test-key", fetchImpl: fq, retryMs: 0 });
  eq("quota out: no probe before 30 min", [bq.reason, fq.calls.length, (await readAiState(envQ)).quotaOut], ["gemini quota out", 0, true]);
  // probe due at quotaAt + 1800 = NOW + 1700 -> fail: still out, probeAt saved, no scan
  const pf = fakeGeminiQuota();
  bq = await maybePatternBot(envQ, NOW + 1700, { geminiKey: "test-key", fetchImpl: pf, retryMs: 0 });
  const aiQ1 = await readAiState(envQ);
  eq("quota out: probe due -> one tiny call -> failed, still out", [bq.ok, bq.probed, bq.probeOk, bq.scans, pf.calls.length, aiQ1.quotaOut, aiQ1.probeAt, aiQ1.lastGeminiErr.indexOf("probe: Gemini HTTP 429") === 0], [true, 1, 0, 0, 1, true, NOW + 1700, true]);
  eq("quota out: probe asked a tiny JSON question", [pf.calls[0].body.contents[0].parts[0].text, pf.calls[0].body.system_instruction.parts[0].text], ['Reply with the JSON object {"ok":true}.', "Answer with one JSON object only."]);
  // next probe slot pushed 30 min: at +3400 no probe yet (probeAt + gap = NOW + 3500)
  fq = fakeGemini(goodLong());
  bq = await maybePatternBot(envQ, NOW + 3400, { geminiKey: "test-key", fetchImpl: fq, retryMs: 0 });
  eq("quota out: probe failed -> next probe 30 min later", [bq.probed === undefined, bq.reason, fq.calls.length], [true, "gemini quota out", 0]);
  // probe due again at probeAt + 1800 = NOW + 3500: Gemini answers -> quota cleared, no scans this pass
  const back = fakeGemini({ ok: true });
  bq = await maybePatternBot(envQ, NOW + 3500, { geminiKey: "test-key", fetchImpl: back, retryMs: 0 });
  const aiQ2 = await readAiState(envQ);
  eq("quota out: probe ok -> Gemini back, quota cleared, auto scans resume next pass", [bq.probed, bq.probeOk, bq.reason, bq.scans, back.calls.length, aiQ2.quotaOut, aiQ2.lastGeminiOkAt, aiQ2.probeAt], [1, 1, "gemini back (probe ok)", 0, 1, false, NOW + 3500, NOW + 3500]);
  fq = fakeGemini(goodLong());
  bq = await maybePatternBot(envQ, NOW + 3510, { geminiKey: "test-key", fetchImpl: fq, retryMs: 0 });
  eq("quota back: auto scans run again", [bq.ok, bq.scans, bq.failed, fq.calls.length], [true, 5, 0, 5]);

  // probe reply that is not JSON counts as failed
  const envP = await seedKv("kv-quota-nonjson.json", STATE_TF);
  await setPatternPairs(envP, ["GBPUSD"], NOW - 60);
  await writeAiState(envP, { quotaOut: true, quotaAt: NOW - 2000, probeAt: 0 });
  bq = await maybePatternBot(envP, NOW, { geminiKey: "test-key", fetchImpl: fakeGemini("not json at all"), retryMs: 0 });
  const aiP1 = await readAiState(envP);
  eq("quota out: probe reply that is not JSON -> still out, error says so", [bq.probeOk, aiP1.quotaOut, aiP1.lastGeminiErr, aiP1.probeAt], [0, true, "probe: probe reply was not JSON", NOW]);

  // auto pass runs into a quota 429: first scan fails, rest of the pass is paused, next tick paused
  const envM = await seedKv("kv-quota-mid.json", STATE_TF);
  await setPatternPairs(envM, ["GBPUSD", "GBPJPY"], NOW - 60);
  const fmq = fakeGeminiQuota();
  bq = await maybePatternBot(envM, NOW, { geminiKey: "test-key", fetchImpl: fmq, retryMs: 0 });
  eq("auto pass, quota 429: first scan fails, rest of the pass paused, quota out saved", [bq.ok, bq.due, bq.scans, bq.failed, fmq.calls.length, (await readAiState(envM)).quotaOut], [true, 5, 0, 1, 1, true]);
  fq = fakeGemini(goodLong());
  bq = await maybePatternBot(envM, NOW + 2, { geminiKey: "test-key", fetchImpl: fq, retryMs: 0 });
  eq("auto pass after quota out: next tick paused, no Gemini call", [bq.skipped, bq.reason, bq.scans, fq.calls.length], [true, "gemini quota out", 0, 0]);

  // force (\"Scan enabled now\") still tries Gemini when the quota is out; a working Gemini clears the flag
  const envFr = await seedKv("kv-quota-force.json", STATE_TF);
  await setPatternPairs(envFr, ["GBPUSD", "GBPJPY"], NOW - 60);
  await writeAiState(envFr, { quotaOut: true, quotaAt: NOW - 10, probeAt: 0 });
  const ff = fakeGemini(goodLong());
  bq = await maybePatternBot(envFr, NOW, { geminiKey: "test-key", fetchImpl: ff, retryMs: 0, force: true });
  eq("quota out + force: Gemini tried (never local), ok answer clears quota out", [bq.ok, bq.probed === undefined, bq.scans, bq.failed, ff.calls.length, (await readAiState(envFr)).quotaOut], [true, true, 5, 0, 5, false]);

  // weekly review not due while quota out -> skipped, no call; bot state carries the ai view
  const envRv = await seedKv("kv-quota-review.json", STATE_TF);
  await writeAiState(envRv, { quotaOut: true, quotaAt: 5 });
  const fRvNo = fakeGemini({ lessons: ["x"] });
  const rv = await maybePatternReview(envRv, NOW, { geminiKey: "test-key", fetchImpl: fRvNo });
  eq("review: not due while Gemini quota is out -> skipped, no call", [rv.ok, rv.skipped, rv.reason, fRvNo.calls.length], [true, true, "not due", 0]);
  const stV = await patternBotState(envRv, NOW);
  ok("bot state: ai view shows quota out + local model label", stV.ai && stV.ai.quotaOut === true && stV.ai.quotaAt === 5 && stV.ai.localModel === "local:qwen3.5-0.8b" && stV.ai.lastLocalOk === false);
  const stV0 = await patternBotState(await seedKv("kv-quota-view.json", STATE_TF), NOW);
  eq("bot state: ai view default (Gemini ok, no local job yet)", [stV0.ai.quotaOut, stV0.ai.localModel, stV0.ai.lastLocalAt, stV0.ai.geminiCallsToday], [false, "local:qwen3.5-0.8b", 0, 0]);
}

// ---------- 12. AI engine modes (auto / gemini / local), slow local auto, quota alert ----------
function waitFor(fn, ms = 3000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const step = async () => {
      let v = false;
      try {
        v = await fn();
      } catch (_) {}
      if (v) return resolve(true);
      if (Date.now() - t0 > ms) return reject(new Error("waitFor timeout"));
      setTimeout(step, 15);
    };
    step();
  });
}
{
  // ---- pure helpers: AI mode, ET night window, battery text ----
  eq("ai mode: valid keys only, case-insensitive", ["auto", "GEMINI", "Local", "cloud", "", null].map((x) => patternAiMode(x)), ["auto", "gemini", "local", null, null, null]);
  const NIGHT = Date.UTC(2026, 11, 26, 5, 0, 0) / 1000; // 00:00 ET (EST) Dec 26
  const NIGHT_START = Date.UTC(2026, 11, 26, 3, 0, 0) / 1000; // 22:00 ET Dec 25
  const NIGHT_END = Date.UTC(2026, 11, 26, 11, 0, 0) / 1000; // 06:00 ET Dec 26
  const EDGE_END = Date.UTC(2026, 11, 26, 12, 0, 0) / 1000; // 07:00 ET Dec 26
  const DAYT = Date.UTC(2026, 11, 25, 17, 0, 0) / 1000; // 12:00 ET Dec 25
  eq("local auto window: 22:00-07:00 ET (22:00 and 06:00 in, 07:00 and noon out)", [NIGHT_START, NIGHT, NIGHT_END, EDGE_END, DAYT].map((t) => patternInLocalAutoWindow(t)), [true, true, true, false, false]);
  eq("battery text: CHARGING / FULL -> charging; other or garbage -> not", [parseBatteryCharging(JSON.stringify({ plugged: "PLUGGED_AC", status: "CHARGING" })), parseBatteryCharging(JSON.stringify({ plugged: "PLUGGED_USB", status: "FULL" })), parseBatteryCharging(JSON.stringify({ plugged: "UNPLUGGED", status: "DISCHARGING" })), parseBatteryCharging(JSON.stringify({ plugged: "PLUGGED_AC", status: "NOT_CHARGING" })), parseBatteryCharging("not json"), parseBatteryCharging("")], [true, true, false, false, false, false]);

  // ---- slow local auto plan (pure decision) ----
  const planS = { tfs: { M15: true, H1: true, H8: true }, side: "BOTH", localFilter: true, aiMode: "auto", localAuto: true };
  const baseCtx = { settings: planS, ai: { quotaOut: true }, busy: false, pairs: ["GBPUSD", "GBPJPY"], bar: {}, state: STATE_TF, autoState: { day: "", count: 0, lastAt: 0, lastKey: "" }, charging: true };
  let pl = patternLocalAutoPlan(NIGHT, baseCtx);
  ok("local auto plan: auto + quota out + slow on at night charging -> GBPUSD M15, ET day 2026-12-26", pl.due === true && pl.pair === "GBPUSD" && pl.key === "GBPUSD|M15" && pl.barTs === NOW && pl.day === "2026-12-26");
  eq("local auto plan: auto with Gemini ok -> not due", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { ai: { quotaOut: false } })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { ai: { quotaOut: false } })).reason], [false, "Gemini is ok"]);
  eq("local auto plan: Gemini only -> never local, even with quota out", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { settings: Object.assign({}, planS, { aiMode: "gemini" }) })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { settings: Object.assign({}, planS, { aiMode: "gemini" }) })).reason], [false, "Gemini only mode"]);
  eq("local auto plan: slow local auto off -> not due (even in Local only)", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { settings: Object.assign({}, planS, { aiMode: "local", localAuto: false }) })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { settings: Object.assign({}, planS, { localAuto: false }) })).reason], [false, "Slow local auto is off"]);
  pl = patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { settings: Object.assign({}, planS, { aiMode: "local" }), ai: { quotaOut: false } }));
  ok("local auto plan: Local only mode works without quota out", pl.due === true && pl.pair === "GBPUSD");
  eq("local auto plan: busy local job -> not due", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { busy: true })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { busy: true })).reason], [false, "a local job is running"]);
  eq("local auto plan: daytime -> not due", [patternLocalAutoPlan(DAYT, baseCtx).due, patternLocalAutoPlan(DAYT, baseCtx).reason], [false, "outside 22:00-07:00 ET"]);
  eq("local auto plan: phone not charging -> not due", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { charging: false })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { charging: false })).reason], [false, "phone is not charging"]);
  eq("local auto plan: no pairs -> not due", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { pairs: [] })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { pairs: [] })).reason], [false, "no pairs"]);
  eq("local auto plan: all M15 bars marked -> no new bar", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { bar: { "GBPUSD|M15": NOW, "GBPJPY|M15": M15LAST } })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { bar: { "GBPUSD|M15": NOW, "GBPJPY|M15": M15LAST } })).reason], [false, "no new M15 bar"]);
  eq("local auto plan: rotation after GBPUSD|M15 -> GBPJPY|M15 (both pending)", patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: 1, lastAt: NIGHT - 1200, lastKey: "GBPUSD|M15" } })).pair, "GBPJPY");
  eq("local auto plan: rotation after GBPJPY|M15 -> GBPUSD|M15", patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: 2, lastAt: NIGHT - 1200, lastKey: "GBPJPY|M15" } })).pair, "GBPUSD");
  eq("local auto plan: only GBPUSD pending -> GBPUSD (rotation skips the marked bar)", patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { bar: { "GBPJPY|M15": M15LAST }, autoState: { day: "2026-12-26", count: 2, lastAt: NIGHT - 1200, lastKey: "GBPJPY|M15" } })).pair, "GBPUSD");
  eq("local auto plan: gap 20 min (1199 s -> wait, 1200 s -> due)", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: 1, lastAt: NIGHT - (PATTERN_LOCAL_AUTO_GAP_SEC - 1), lastKey: "GBPUSD|M15" } })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: 1, lastAt: NIGHT - PATTERN_LOCAL_AUTO_GAP_SEC, lastKey: "GBPUSD|M15" } })).due], [false, true]);
  eq("local auto plan: 18 scans today -> daily limit; the same count on another ET day is fine", [patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: PATTERN_LOCAL_AUTO_MAX_DAY, lastAt: 0 } })).due, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-26", count: PATTERN_LOCAL_AUTO_MAX_DAY, lastAt: 0 } })).reason, patternLocalAutoPlan(NIGHT, Object.assign({}, baseCtx, { autoState: { day: "2026-12-25", count: PATTERN_LOCAL_AUTO_MAX_DAY, lastAt: 0 } })).due], [false, "daily limit reached (18)", true]);

  // ---- slow local auto in the bot pass (background local scan) ----
  const envLA = await seedKv("kv-local-auto.json", STATE_TF);
  await setPatternPairs(envLA, ["GBPUSD", "GBPJPY"], NOW - 60);
  await setPatternSettings(envLA, { localAuto: true }, NOW - 50);
  await writeAiState(envLA, { quotaOut: true, quotaAt: NIGHT - 100000, probeAt: NIGHT + 100000, quotaErr: "Gemini HTTP 429 quota" });
  const logsLA = [];
  const gemLA = fakeGemini(goodLong());
  const locLA = fakeLocalChat(goodLong());
  let bLA = await maybePatternBot(envLA, NIGHT, { geminiKey: "test-key", fetchImpl: gemLA, retryMs: 0, charging: true, localOpts: localOptsWith(locLA), log: (m) => logsLA.push(m) });
  ok("local auto pass: starts one background local scan GBPUSD M15, no Gemini call, no wait for the model", bLA.ok === true && bLA.skipped === true && bLA.reason === "local auto started: GBPUSD M15" && bLA.localAuto && bLA.localAuto.started === true && bLA.localAuto.pair === "GBPUSD" && bLA.localAuto.tf === "M15" && gemLA.calls.length === 0 && locLA.calls.filter((c) => c.method === "POST").length === 0);
  await waitFor(async () => !!(await readPatternBot(envLA)).last["GBPUSD|M15"]);
  await new Promise((r) => setTimeout(r, 40));
  let botLA = await readPatternBot(envLA);
  let locPost = locLA.calls.filter((c) => c.method === "POST");
  let autoLA = await readPatternLocalAuto(envLA);
  ok("local auto pass: local scan saved, local prompt used, log [local], pattern_local_auto { day, count 1, lastAt, lastKey }", locPost.length === 1 && locPost[0].body.messages[0].content === PATTERN_SYSTEM_PROMPT_LOCAL && botLA.last["GBPUSD|M15"].model === "local:qwen3.5-0.8b" && botLA.last["GBPUSD|M15"].tf === "M15" && botLA.log[0].ok === true && botLA.log[0].tf === "M15" && logsLA.some((l) => /^pattern GBPUSD M15 ok LONG.* ms \[local\]$/.test(l)) && autoLA.day === "2026-12-26" && autoLA.count === 1 && autoLA.lastAt === NIGHT && autoLA.lastKey === "GBPUSD|M15");
  eq("local auto pass: Gemini state untouched (still quota out, no Gemini call)", [(await readAiState(envLA)).quotaOut, gemLA.calls.length], [true, 0]);
  bLA = await maybePatternBot(envLA, NIGHT + 120, { geminiKey: "test-key", fetchImpl: gemLA, retryMs: 0, charging: true, localOpts: localOptsWith(locLA), log: (m) => logsLA.push(m) });
  eq("local auto pass: 2 min later -> gap wait, no new local or Gemini call", [bLA.skipped, bLA.reason, bLA.localAuto && bLA.localAuto.started, gemLA.calls.length, locLA.calls.filter((c) => c.method === "POST").length], [true, "local auto: wait 18 min", undefined, 0, 1]);
  bLA = await maybePatternBot(envLA, NIGHT + 1200, { geminiKey: "test-key", fetchImpl: gemLA, retryMs: 0, charging: true, localOpts: localOptsWith(locLA), log: (m) => logsLA.push(m) });
  ok("local auto pass: after 20 min -> rotates to GBPJPY M15", bLA.localAuto && bLA.localAuto.started === true && bLA.localAuto.pair === "GBPJPY" && bLA.reason === "local auto started: GBPJPY M15");
  await waitFor(async () => !!(await readPatternBot(envLA)).last["GBPJPY|M15"]);
  await new Promise((r) => setTimeout(r, 40));
  autoLA = await readPatternLocalAuto(envLA);
  eq("local auto pass: doc count 2, lastKey GBPJPY|M15, same ET day", [autoLA.count, autoLA.lastKey, autoLA.day], [2, "GBPJPY|M15", "2026-12-26"]);

  const envLC = await seedKv("kv-local-auto-charge.json", STATE_TF);
  await setPatternPairs(envLC, ["GBPUSD"], NOW - 60);
  await setPatternSettings(envLC, { localAuto: true }, NOW - 50);
  await writeAiState(envLC, { quotaOut: true, quotaAt: NIGHT - 100000, probeAt: NIGHT + 100000 });
  const locLC = fakeLocalChat(goodLong());
  bLA = await maybePatternBot(envLC, NIGHT, { geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0, charging: false, localOpts: localOptsWith(locLC) });
  eq("local auto pass: not charging -> skipped, nothing started or saved", [bLA.skipped, bLA.reason, locLC.calls.length, (await readPatternLocalAuto(envLC)).count], [true, "local auto: phone is not charging", 0, 0]);
  await envLC.ALERTS.put(PATTERN_LOCAL_AUTO_KEY, JSON.stringify({ v: 1, day: "2026-12-26", count: PATTERN_LOCAL_AUTO_MAX_DAY, lastAt: NIGHT - 3600, lastKey: "GBPUSD|M15" }));
  bLA = await maybePatternBot(envLC, NIGHT, { geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0, charging: true, localOpts: localOptsWith(locLC) });
  eq("local auto pass: 18 scans today -> daily limit, nothing started", [bLA.skipped, bLA.reason, locLC.calls.length], [true, "local auto: daily limit reached (18)", 0]);

  // ---- Local only mode pass + Scan enabled now (force) ----
  const envLM = await seedKv("kv-local-mode.json", STATE_TF);
  await setPatternPairs(envLM, ["GBPUSD", "GBPJPY"], NOW - 60);
  await setPatternSettings(envLM, { aiMode: "local", localAuto: true }, NOW - 50);
  const gemLM = fakeGemini(goodLong());
  const locLM = fakeLocalChat(goodLong());
  bLA = await maybePatternBot(envLM, NIGHT, { geminiKey: "test-key", fetchImpl: gemLM, retryMs: 0, charging: true, localOpts: localOptsWith(locLM) });
  ok("local only pass: no quota out needed, slow local scan starts, no Gemini call", bLA.localAuto && bLA.localAuto.started === true && bLA.localAuto.pair === "GBPUSD" && gemLM.calls.length === 0);
  await waitFor(async () => !!(await readPatternBot(envLM)).last["GBPUSD|M15"]);
  await new Promise((r) => setTimeout(r, 40));
  await setPatternSettings(envLM, { localAuto: false }, NIGHT + 61);
  bLA = await maybePatternBot(envLM, NIGHT + 120, { geminiKey: "test-key", fetchImpl: gemLM, retryMs: 0, charging: true, localOpts: localOptsWith(locLM) });
  eq("local only pass: slow local auto off -> automatic scans off, no local or Gemini call", [bLA.skipped, bLA.reason, gemLM.calls.length, locLM.calls.filter((c) => c.method === "POST").length], [true, "local auto: Slow local auto is off", 0, 1]);
  bLA = await maybePatternBot(envLM, DAYT, { geminiKey: "test-key", fetchImpl: gemLM, retryMs: 0, charging: false, force: true, localOpts: localOptsWith(locLM) });
  ok("local only force: Scan enabled now starts one slow local M15 scan in the background (daytime, not charging, slow auto off)", bLA.ok === true && bLA.skipped === true && bLA.reason === "local scan started: GBPJPY M15" && bLA.localAuto && bLA.localAuto.started === true && bLA.localAuto.pair === "GBPJPY" && gemLM.calls.length === 0);
  await waitFor(async () => !!(await readPatternBot(envLM)).last["GBPJPY|M15"]);
  await new Promise((r) => setTimeout(r, 40));
  autoLA = await readPatternLocalAuto(envLM);
  ok("local only force: GBPJPY M15 saved (GBPUSD bar was done), doc day 2026-12-25 count 1, log [local]", (await readPatternBot(envLM)).last["GBPJPY|M15"].model === "local:qwen3.5-0.8b" && autoLA.day === "2026-12-25" && autoLA.count === 1 && autoLA.lastKey === "GBPJPY|M15" && locLM.calls.filter((c) => c.method === "POST").length === 2);

  // ---- one local job at a time: second pass while the model runs is skipped ----
  const envLB = await seedKv("kv-local-auto-busy.json", STATE_TF);
  await setPatternPairs(envLB, ["GBPUSD"], NOW - 60);
  await setPatternSettings(envLB, { localAuto: true }, NOW - 50);
  await writeAiState(envLB, { quotaOut: true, quotaAt: NIGHT - 100000, probeAt: NIGHT + 100000 });
  let releaseLB;
  const gateLB = new Promise((r) => { releaseLB = r; });
  const locBaseLB = fakeLocalChat(goodLong());
  const locLB = async (url, init) => {
    if (!(init && init.method === "POST")) return locBaseLB(url, init);
    await gateLB;
    return locBaseLB(url, init);
  };
  const optsLB = { geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0, charging: true, localOpts: localOptsWith(locLB) };
  bLA = await maybePatternBot(envLB, NIGHT, optsLB);
  ok("local auto busy: first pass starts the background scan", bLA.localAuto && bLA.localAuto.started === true);
  await new Promise((r) => setTimeout(r, 60));
  bLA = await maybePatternBot(envLB, NIGHT + 1300, optsLB);
  eq("local auto busy: second pass while the model runs -> skipped, no second local scan", [bLA.skipped, bLA.reason, locBaseLB.calls.filter((c) => c.method === "POST").length, (await readPatternLocalAuto(envLB)).count], [true, "local auto: a local job is running", 0, 1]);
  releaseLB();
  await waitFor(async () => !!(await readPatternBot(envLB)).last["GBPUSD|M15"]);
  await new Promise((r) => setTimeout(r, 40));
  eq("local auto busy: job done -> one POST, signal saved", [locBaseLB.calls.filter((c) => c.method === "POST").length, (await readPatternBot(envLB)).last["GBPUSD|M15"].bias], [1, "LONG"]);

  // ---- weekly review in Gemini only / Local only mode ----
  const gradedR = Array.from({ length: 6 }, (_, i) => mkScan({ id: "gr" + i, outcome: { res: i < 4 ? "TP" : "SL", bars: 2, at: NOW - 6000 - i, gradedAt: NOW - 6000 - i }, fc: { errPips: -3, dirOk: true, at: NOW - 6000 - i } }));
  const sunR = Date.UTC(2027, 0, 10, 12, 0) / 1000; // Sunday 2027-01-10 12:00 UTC
  let envRM = await seedKv("kv-review-gemini-mode.json", STATE, gradedR);
  await writeAiState(envRM, { quotaOut: true, quotaAt: 5 });
  await setPatternSettings(envRM, { aiMode: "gemini" }, 6);
  const fgRM = fakeGemini({ lessons: ["gemini must not be called while quota is out"] });
  const flRM = fakeLocalChat({ lessons: ["local must not be called in gemini only mode"] });
  let rvM = await maybePatternReview(envRM, sunR, { geminiKey: "test-key", fetchImpl: fgRM, retryMs: 0, localOpts: localOptsWith(flRM) });
  eq("review gemini only + quota out: skipped, no Gemini and no local call", [rvM.ok, rvM.skipped, rvM.reason, fgRM.calls.length, flRM.calls.length, await envRM.ALERTS.get(PATTERN_LESSONS_KEY, "json")], [true, true, "gemini quota out", 0, 0, null]);
  envRM = await seedKv("kv-review-gemini-429.json", STATE, gradedR);
  await setPatternSettings(envRM, { aiMode: "gemini" }, 6);
  const fgRM2 = fakeGeminiQuota();
  const flRM2 = fakeLocalChat({ lessons: ["local must not be called in gemini only mode"] });
  rvM = await maybePatternReview(envRM, sunR, { geminiKey: "test-key", fetchImpl: fgRM2, retryMs: 0, localOpts: localOptsWith(flRM2) });
  ok("review gemini only + Gemini 429: error says local backup is off, no local call, quota out saved", !rvM.ok && /local backup is off: AI engine is Gemini only/.test(rvM.error) && fgRM2.calls.length === 1 && flRM2.calls.length === 0 && (await readAiState(envRM)).quotaOut === true);
  const envRL = await seedKv("kv-review-local-mode.json", STATE, gradedR);
  await setPatternSettings(envRL, { aiMode: "local" }, 6);
  const fgRL = fakeGemini({ lessons: ["gemini must not be called in local only mode"] });
  const flRL = fakeLocalChat({ lessons: ["local only review: keep M15 Asia TYP2 trades small"] });
  rvM = await maybePatternReview(envRL, sunR, { fetchImpl: fgRL, retryMs: 0, localOpts: localOptsWith(flRL) });
  eq("review local only: local review saved, no Gemini call and no Gemini key needed", [rvM.ok, rvM.skipped, rvM.model, fgRL.calls.length, flRL.calls.filter((c) => c.method === "POST").length, (await envRL.ALERTS.get(PATTERN_LESSONS_KEY, "json")).lessons[0]], [true, undefined, "local:qwen3.5-0.8b", 0, 1, "local only review: keep M15 Asia TYP2 trades small"]);

  // ---- phone alert when the Gemini quota runs out ----
  const autoS = defaultPatternSettings();
  const bodyAuto = quotaAlertBody(autoS, { quotaOut: true });
  ok("quota alert body: auto (slow local off) mentions paused scans + local ANALYZE + 30 min test", /automatic scans paused/.test(bodyAuto) && /ANALYZE and the weekly review use the local backup model/.test(bodyAuto) && /30 minutes/.test(bodyAuto));
  ok("quota alert body: auto + slow local mentions slow local M15 first 2 pairs", /Slow local auto scans M15 on the first 2 pairs/.test(quotaAlertBody(Object.assign({}, autoS, { localAuto: true }), {})));
  ok("quota alert body: gemini only says no local backup; local only says Local only mode", /no local backup/.test(quotaAlertBody(Object.assign({}, autoS, { aiMode: "gemini" }), {})) && /Local only mode/.test(quotaAlertBody(Object.assign({}, autoS, { aiMode: "local" }), {})));
  const envQA = await seedKv("kv-quota-alert.json", { lastRun: 1, alerts: [] });
  const logsQA = [];
  let al = await maybeQuotaAlert(envQA, 600, { log: (m) => logsQA.push(m) });
  eq("quota alert: quota ok -> nothing queued, no log", [al.ok, al.sent, al.reason, (await envQA.ALERTS.get("state", "json")).alerts.length, logsQA.length], [true, false, "quota ok", 0, 0]);
  await writeAiState(envQA, { quotaOut: true, quotaAt: 500, quotaErr: "Gemini HTTP 429 quota" });
  al = await maybeQuotaAlert(envQA, 600, { log: (m) => logsQA.push(m) });
  const stQA = await envQA.ALERTS.get("state", "json");
  const aiQA = await readAiState(envQA);
  ok("quota alert: first tick of the episode queues one type ai alert in state.alerts, marks quotaAlertAt", al.ok === true && al.sent === true && al.muted === false && stQA.alerts.length === 1 && stQA.alerts[0].id === "ai-quota-500" && stQA.alerts[0].type === "ai" && stQA.alerts[0].t === 500 && stQA.alerts[0].title === "BTMMHACK \u00b7 Gemini quota out" && stQA.alerts[0].body === bodyAuto && stQA.alerts[0].muted === undefined && aiQA.quotaAlertAt === 500 && logsQA.some((l) => /pattern alert: Gemini quota out -> phone alert queued/.test(l)));
  eq("quota alert: termux client shows the ai title and body", [alertTitle(stQA.alerts[0]), alertBody(stQA.alerts[0])], ["BTMMHACK \u00b7 Gemini quota out", bodyAuto]);
  al = await maybeQuotaAlert(envQA, 1200);
  eq("quota alert: same episode again -> skipped, still one alert", [al.sent, al.reason, (await envQA.ALERTS.get("state", "json")).alerts.length], [false, "already sent", 1]);
  await writeAiState(envQA, { quotaOut: true, quotaAt: 900, quotaAlertAt: 500 });
  al = await maybeQuotaAlert(envQA, 1800);
  const stQA2 = await envQA.ALERTS.get("state", "json");
  ok("quota alert: new quota-out episode -> one new alert first in the list", al.sent === true && stQA2.alerts.length === 2 && stQA2.alerts[0].id === "ai-quota-900" && stQA2.alerts[1].id === "ai-quota-500" && (await readAiState(envQA)).quotaAlertAt === 900 && stQA2.lastRun === 1);
  const envQM = await seedKv("kv-quota-alert-muted.json", { alerts: [] });
  await envQM.ALERTS.put("alerts_switches", JSON.stringify({ week: false, month: false, asia: false }));
  await writeAiState(envQM, { quotaOut: true, quotaAt: 700 });
  const logsQM = [];
  al = await maybeQuotaAlert(envQM, 800, { log: (m) => logsQM.push(m) });
  const stQM = await envQM.ALERTS.get("state", "json");
  ok("quota alert: all three alert switches off -> queued muted, quotaAlertAt kept, log says muted", al.sent === true && al.muted === true && stQM.alerts[0].muted === true && (await readAiState(envQM)).quotaAlertAt === 700 && logsQM.some((l) => /phone alert queued \(muted: alerts off\)/.test(l)));
  const envQO = await seedKv("kv-quota-alert-off.json", { alerts: [] });
  await envQO.ALERTS.put("alerts_off", JSON.stringify({ off: true, at: 5 }));
  await writeAiState(envQO, { quotaOut: true, quotaAt: 700 });
  al = await maybeQuotaAlert(envQO, 800);
  eq("quota alert: legacy master switch off -> muted", [al.sent, al.muted, (await envQO.ALERTS.get("state", "json")).alerts[0].muted], [true, true, true]);
  const envQS = await seedKv("kv-quota-alert-sw.json", { alerts: [] });
  await envQS.ALERTS.put("alerts_off", JSON.stringify({ off: true, at: 5 }));
  await envQS.ALERTS.put("alerts_switches", JSON.stringify({ week: true, month: false, asia: false }));
  await writeAiState(envQS, { quotaOut: true, quotaAt: 700 });
  al = await maybeQuotaAlert(envQS, 800);
  eq("quota alert: one alert switch on wins over legacy off -> not muted", [al.sent, al.muted, (await envQS.ALERTS.get("state", "json")).alerts[0].muted], [true, false, undefined]);

  // phone server tick: maybePattern queues the quota alert once and logs it
  const kvfQA = path.join(TMP, "kv-quota-alert-route.json");
  const logsQA2 = [];
  const appQA = createApp({ worker: { fetch: async () => new Response("{}"), scheduled: async () => {} }, env: { UI_KEY: "ui-key-test" }, kvFile: kvfQA, tickenabled: false, log: (m) => logsQA2.push(m) });
  await appQA.env.ALERTS.put("state", JSON.stringify({ lastRun: 1, alerts: [], symbols: {} }));
  await writeAiState(appQA.env, { quotaOut: true, quotaAt: 500 });
  const addrQA = await appQA.start(0, "127.0.0.1");
  const mp1 = await appQA.maybePattern(NOW);
  const mp2 = await appQA.maybePattern(NOW + 120);
  const stQR = await appQA.env.ALERTS.get("state", "json");
  ok("maybePattern: tick queues one ai alert for the quota-out episode and logs it", !!addrQA && mp1.alert && mp1.alert.sent === true && mp2.alert && mp2.alert.sent === false && stQR.alerts.length === 1 && stQR.alerts[0].type === "ai" && stQR.alerts[0].id === "ai-quota-500" && logsQA2.filter((l) => /pattern alert: Gemini quota out -> phone alert queued/.test(l)).length === 1);
  await appQA.close();
}

// ---------- 13. trade journal: real trades tied to scans ----------
{
  eq("trade journal: result and side lists", [PATTERN_TRADE_RESULTS, PATTERN_TRADE_SIDES], [["OPEN", "WIN", "LOSS", "BE", "CANCELLED"], ["LONG", "SHORT"]]);
  eq("trade stats: empty list", patternTradeStats([]), { total: 0, open: 0, win: 0, loss: 0, be: 0, cancelled: 0, closed: 0, winRate: null, pips: 0, pipsCount: 0, avgR: null, rCount: 0 });
  const envJ = await seedKv("kv-journal.json", STATE_TF);
  eq("trade journal: empty at start", await readPatternTrades(envJ), []);
  // one directional scan + one NONE scan for the scan link and the picker
  const rscan = await runPatternScan(envJ, NOW, "GBPUSD", { tf: "M15", geminiKey: "test-key", fetchImpl: fakeGemini(goodLong()), retryMs: 0 });
  const sid1 = "GBPUSD-" + NOW;
  eq("journal setup: directional scan saved", [rscan.ok, rscan.result && rscan.result.bias], [true, "LONG"]);
  const savedScan = ((await envJ.ALERTS.get(PATTERN_SCANS_KEY, "json")) || []).find((s) => s.id === sid1);
  ok("journal setup: scan has id + pip", !!savedScan && savedScan.pip === 0.0001 && savedScan.bias === "LONG");
  await runPatternScan(envJ, NOW - 500, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fakeGemini({ bias: "NONE", note: "no sweep" }), retryMs: 0 });
  let jv = await patternTradesView(envJ, NOW);
  ok("journal view: scan choices hold the directional scan, not the NONE scan", jv.scanChoices.length === 1 && jv.scanChoices[0].id === sid1 && jv.scanChoices[0].e8 === "GBPUSD" && jv.scanChoices[0].tf === "M15" && jv.scanChoices[0].bias === "LONG" && jv.scanChoices[0].prob === 72 && jv.stats.total === 0);
  // add an open trade linked to the scan
  const added = await addPatternTrade(envJ, NOW, { e8: "gbpusd", tf: "m15", side: "long", entry: 1.275, stop: 1.2725, target: 1.28, size: 2.5, setup: "W · second leg", notes: "  first  real trade  ", scanId: sid1 });
  ok("trade add: OPEN long saved with id, scan link, pip snapshot, no exit, open time now", added.ok && added.trade.id === "tr-" + NOW && added.trade.e8 === "GBPUSD" && added.trade.tf === "M15" && added.trade.side === "LONG" && added.trade.result === "OPEN" && added.trade.exit === null && added.trade.exitAt === 0 && added.trade.at === NOW && added.trade.size === 2.5 && added.trade.pip === 0.0001 && added.trade.pips === null && added.trade.r === null && added.trade.scanId === sid1 && added.trade.notes === "first real trade" && added.trade.setup === "W · second leg" && added.trade.updatedAt === NOW);
  // closed trade added at once (no scan): pip from the phone chart, pips + R computed
  const added2 = await addPatternTrade(envJ, NOW, { e8: "GBPUSD", tf: "M15", side: "SHORT", entry: 1.275, stop: 1.278, target: 1.27, setup: "M second leg", exit: 1.2705, result: "WIN", notes: "closed at once" });
  ok("trade add: closed SHORT WIN stored at once, id suffix -2, exitAt now, +45 pips, R 1.5", added2.ok && added2.trade.id === "tr-" + NOW + "-2" && added2.trade.result === "WIN" && added2.trade.exitAt === NOW && added2.trade.exit === 1.2705 && added2.trade.pips === 45 && added2.trade.r === 1.5 && added2.trade.scanId === "" && added2.trade.pip === 0.0001);
  // validation (separate env so the counts above stay clean)
  const envJV = await seedKv("kv-journal-val.json", STATE_TF);
  const bad = async (body) => ((await addPatternTrade(envJV, NOW + 1, body)).error || "");
  const baseLong = { e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.2725, target: 1.28 };
  ok("trade validation: bad pair / tf / side messages", (await bad(Object.assign({}, baseLong, { e8: "bad pair!" }))).includes("Bad pair") && (await bad(Object.assign({}, baseLong, { tf: "M5" }))).includes("Bad time frame") && (await bad(Object.assign({}, baseLong, { side: "BUY" }))).includes("Bad side"));
  ok("trade validation: entry / stop / target must be positive numbers", (await bad(Object.assign({}, baseLong, { entry: "" }))).includes("Bad entry") && (await bad(Object.assign({}, baseLong, { stop: "x" }))).includes("Bad stop") && (await bad(Object.assign({}, baseLong, { target: -1 }))).includes("Bad target"));
  ok("trade validation: LONG needs stop < entry < target; SHORT needs target < entry < stop", /LONG trade needs stop < entry < target/.test(await bad(Object.assign({}, baseLong, { stop: 1.276 }))) && /SHORT trade needs target < entry < stop/.test(await bad({ e8: "GBPUSD", tf: "M15", side: "SHORT", entry: 1.275, stop: 1.27, target: 1.28 })));
  ok("trade validation: bad size / bad result messages", (await bad(Object.assign({}, baseLong, { size: 0 }))).includes("Bad size") && (await bad(Object.assign({}, baseLong, { result: "PARTIAL" }))).includes("Bad result"));
  ok("trade validation: WIN/LOSS/BE need an exit; WIN/LOSS exit must be on the right side", /positive exit price is needed/.test(await bad(Object.assign({}, baseLong, { result: "WIN" }))) && /WIN on a LONG trade needs exit > entry/.test(await bad(Object.assign({}, baseLong, { result: "WIN", exit: 1.27 }))) && /LOSS on a LONG trade needs exit < entry/.test(await bad(Object.assign({}, baseLong, { result: "LOSS", exit: 1.28 }))) && /WIN on a SHORT trade needs exit < entry/.test(await bad({ e8: "GBPUSD", tf: "M15", side: "SHORT", entry: 1.275, stop: 1.28, target: 1.27, result: "WIN", exit: 1.276 })) && /LOSS on a SHORT trade needs exit > entry/.test(await bad({ e8: "GBPUSD", tf: "M15", side: "SHORT", entry: 1.275, stop: 1.28, target: 1.27, result: "LOSS", exit: 1.274 })));
  ok("trade validation: bad scan id rejected; OPEN drops a sent exit; empty size allowed", (await bad(Object.assign({}, baseLong, { scanId: "bad id!" }))).includes("Bad scan id"));
  const openWithExit = await addPatternTrade(envJV, NOW + 2, Object.assign({}, baseLong, { result: "OPEN", exit: 1.29, size: "" }));
  ok("trade add: OPEN with a sent exit stores no exit, empty size -> null", openWithExit.ok && openWithExit.trade.exit === null && openWithExit.trade.size === null && openWithExit.trade.exitAt === 0 && openWithExit.trade.pips === null);
  // close, edit, reopen, close again
  let upd = await updatePatternTrade(envJ, NOW + 60, { id: added.trade.id, e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.2725, target: 1.28, size: 2.5, setup: "W · second leg", notes: "closed at target", scanId: sid1, exit: 1.28, result: "WIN" });
  ok("trade update: OPEN -> WIN sets exit, exitAt now, +50 pips, R 2, scan link kept, open time kept", upd.ok && upd.trade.id === added.trade.id && upd.trade.result === "WIN" && upd.trade.exit === 1.28 && upd.trade.exitAt === NOW + 60 && upd.trade.pips === 50 && upd.trade.r === 2 && upd.trade.scanId === sid1 && upd.trade.at === NOW && upd.trade.updatedAt === NOW + 60);
  upd = await updatePatternTrade(envJ, NOW + 120, Object.assign({}, upd.trade, { notes: "  note fixed  " }));
  ok("trade update: edit notes on a closed trade keeps exitAt, pips and R", upd.ok && upd.trade.exitAt === NOW + 60 && upd.trade.pips === 50 && upd.trade.r === 2 && upd.trade.notes === "note fixed" && upd.trade.updatedAt === NOW + 120);
  upd = await updatePatternTrade(envJ, NOW + 180, Object.assign({}, upd.trade, { result: "OPEN", exit: null }));
  ok("trade update: back to OPEN clears exit, exitAt, pips and R", upd.ok && upd.trade.result === "OPEN" && upd.trade.exit === null && upd.trade.exitAt === 0 && upd.trade.pips === null && upd.trade.r === null);
  upd = await updatePatternTrade(envJ, NOW + 240, Object.assign({}, upd.trade, { result: "LOSS", exit: 1.2725 }));
  ok("trade update: OPEN -> LOSS sets new exitAt, -25 pips, R -1", upd.ok && upd.trade.result === "LOSS" && upd.trade.exitAt === NOW + 240 && upd.trade.pips === -25 && upd.trade.r === -1);
  eq("trade update/delete: unknown id and bad id errors", [(await updatePatternTrade(envJ, NOW, { id: "tr-999", e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.272, target: 1.28 })).error, (await updatePatternTrade(envJ, NOW, { id: "bad id" })).error, (await deletePatternTrade(envJ, NOW, { id: "tr-999" })).error, (await deletePatternTrade(envJ, NOW, {})).error], ["Trade not found.", "Bad trade id.", "Trade not found.", "Bad trade id."]);
  // view + stats
  jv = await patternTradesView(envJ, NOW + 300);
  ok("journal view: newest first, linked scan summary, stats (win rate 50%, +20 pips, avg R 0.25)", jv.trades.length === 2 && jv.trades[0].id === added2.trade.id && jv.trades[0].scan === null && jv.trades[1].id === added.trade.id && jv.trades[1].scan && jv.trades[1].scan.id === sid1 && jv.trades[1].scan.bias === "LONG" && jv.trades[1].scan.prob === 72 && jv.trades[1].scan.setup === savedScan.setup && jv.trades[1].result === "LOSS" && jv.stats.total === 2 && jv.stats.open === 0 && jv.stats.win === 1 && jv.stats.loss === 1 && jv.stats.closed === 2 && jv.stats.winRate === 0.5 && jv.stats.pips === 20 && jv.stats.pipsCount === 2 && jv.stats.avgR === 0.25 && jv.stats.rCount === 2);
  const bstJ = await patternBotState(envJ, NOW + 300);
  ok("bot state: trades, tradeStats and scanChoices for the /pattern journal", Array.isArray(bstJ.trades) && bstJ.trades.length === 2 && bstJ.tradeStats.total === 2 && Array.isArray(bstJ.scanChoices) && bstJ.scanChoices.length === 1 && bstJ.scanChoices[0].id === sid1);
  const delJ = await deletePatternTrade(envJ, NOW + 400, { id: added.trade.id });
  jv = await patternTradesView(envJ, NOW + 400);
  eq("trade delete: one trade removed, stats update (100% win rate, +45 pips, R 1.5)", [delJ.ok, jv.trades.length, jv.stats.total, jv.stats.pips, jv.stats.winRate, jv.stats.avgR], [true, 1, 1, 45, 1, 1.5]);
  // read robustness + cap
  const envJB = await seedKv("kv-journal-broken.json", STATE_TF);
  await envJB.ALERTS.put(PATTERN_TRADES_KEY, JSON.stringify([{ id: "BAD ID", e8: "GBPUSD" }, null, { id: "tr-broken" }, { id: "tr-ok", e8: "gbpusd", tf: "H1", side: "LONG", entry: 1.2, stop: 1.1, target: 1.3, result: "OPEN", at: 5, exit: 1.4 }]));
  const brJ = await readPatternTrades(envJB);
  ok("trade read: broken rows dropped, lower case fixed, OPEN trade has no exit", brJ.length === 1 && brJ[0].id === "tr-ok" && brJ[0].e8 === "GBPUSD" && brJ[0].side === "LONG" && brJ[0].exit === null && brJ[0].at === 5);
  const envJC = await seedKv("kv-journal-cap.json", STATE_TF);
  const manyJ = Array.from({ length: PATTERN_TRADES_MAX }, (_, i) => ({ id: "tr-old-" + i, at: NOW - 1000 - i, exitAt: 0, e8: "GBPUSD", tf: "H1", side: "LONG", setup: "", entry: 1.275, stop: 1.27, target: 1.29, size: null, exit: null, result: "OPEN", notes: "", scanId: "", pip: 0.0001, pips: null, r: null, updatedAt: NOW - 1000 - i }));
  await envJC.ALERTS.put(PATTERN_TRADES_KEY, JSON.stringify(manyJ));
  const capAdd = await addPatternTrade(envJC, NOW, { e8: "GBPUSD", tf: "H1", side: "LONG", entry: 1.275, stop: 1.27, target: 1.29 });
  const capList = await readPatternTrades(envJC);
  eq("trade cap: 500 kept, newest first, the oldest one drops", [capAdd.ok, capList.length, capList[0].id, capList[499].id, capList.some((t) => t.id === "tr-old-" + (PATTERN_TRADES_MAX - 1))], [true, 500, "tr-" + NOW, "tr-old-" + (PATTERN_TRADES_MAX - 2), false]);

  // routes + page
  const kvfJ = path.join(TMP, "kv-journal-route.json");
  const logsJ = [];
  const appJ = createApp({ worker: { fetch: async () => new Response("{}"), scheduled: async () => {} }, env: { UI_KEY: "ui-key-test" }, kvFile: kvfJ, tickenabled: false, log: (m) => logsJ.push(m) });
  await appJ.env.ALERTS.put("state", JSON.stringify(STATE_TF));
  const addrJ = await appJ.start(0, "127.0.0.1");
  const baseJ = "http://127.0.0.1:" + addrJ.port;
  const postJ = async (p, b) => {
    const r = await fetch(baseJ + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    const t = await r.text();
    let j = null;
    try { j = JSON.parse(t); } catch (_) {}
    return { status: r.status, body: j, text: t };
  };
  const getJ = async (p) => {
    const r = await fetch(baseJ + p, { redirect: "manual" });
    const t = await r.text();
    let j = null;
    try { j = JSON.parse(t); } catch (_) {}
    return { status: r.status, body: j, text: t, location: r.headers.get("location") || "" };
  };
  let rJ = await getJ("/pattern");
  eq("journal page: GET /pattern -> 302 redirect to /mm-guide", [rJ.status, rJ.location], [302, "/mm-guide"]);
  rJ = await getJ("/api/pattern/trades");
  ok("journal route: GET /api/pattern/trades empty", rJ.status === 200 && rJ.body.ok === true && Array.isArray(rJ.body.trades) && rJ.body.trades.length === 0 && rJ.body.stats.total === 0 && Array.isArray(rJ.body.scanChoices));
  await appJ.env.ALERTS.put(PATTERN_SCANS_KEY, JSON.stringify([{ id: "GBPUSD-123", at: 123, e8: "GBPUSD", tf: "M15", bias: "LONG", prob: 72, setup: "W · second leg", pip: 0.0001, prec: 5 }]));
  rJ = await postJ("/api/pattern/trades", { e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.2725, target: 1.28, size: 1, setup: "W · second leg", notes: "from the app", scanId: "GBPUSD-123" });
  ok("journal route: POST add -> 200, trade + bot state with trades/tradeStats/scanChoices, log line", rJ.status === 200 && rJ.body.ok === true && rJ.body.trade && /^tr-\d+$/.test(rJ.body.trade.id) && rJ.body.trade.scanId === "GBPUSD-123" && rJ.body.trade.pip === 0.0001 && rJ.body.trades.length === 1 && rJ.body.trades[0].scan && rJ.body.trades[0].scan.id === "GBPUSD-123" && rJ.body.trades[0].scan.bias === "LONG" && rJ.body.tradeStats.open === 1 && rJ.body.scanChoices.length === 1 && logsJ.some((l) => /pattern trade added tr-\d+: GBPUSD M15 LONG OPEN/.test(l)));
  const tidJ = rJ.body.trade.id;
  rJ = await postJ("/api/pattern/trades", { id: tidJ, e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.2725, target: 1.28, size: 1, setup: "W · second leg", notes: "closed", scanId: "GBPUSD-123", result: "WIN", exit: 1.28 });
  ok("journal route: POST update (close trade) -> WIN, +50 pips, R 2, log line", rJ.status === 200 && rJ.body.ok === true && rJ.body.trade.id === tidJ && rJ.body.trade.result === "WIN" && rJ.body.trade.pips === 50 && rJ.body.trade.r === 2 && rJ.body.tradeStats.win === 1 && rJ.body.tradeStats.winRate === 1 && rJ.body.tradeStats.pips === 50 && logsJ.some((l) => new RegExp("pattern trade updated " + tidJ + ": GBPUSD M15 LONG WIN").test(l)));
  rJ = await postJ("/api/pattern/trades", { e8: "GBPUSD", tf: "M15", side: "LONG", entry: 1.275, stop: 1.29, target: 1.28 });
  eq("journal route: bad levels -> 400 with the error", [rJ.status, rJ.body.ok, /Bad levels/.test(rJ.body.error || "")], [400, false, true]);
  rJ = await postJ("/api/pattern/trades/delete", { id: tidJ });
  ok("journal route: POST delete -> 200, empty journal, log line", rJ.status === 200 && rJ.body.ok === true && rJ.body.trades.length === 0 && rJ.body.tradeStats.total === 0 && logsJ.some((l) => new RegExp("pattern trade deleted " + tidJ).test(l)));
  rJ = await postJ("/api/pattern/trades/delete", { id: tidJ });
  eq("journal route: delete unknown -> 400", [rJ.status, rJ.body.error], [400, "Trade not found."]);
  rJ = await getJ("/api/pattern/bot");
  ok("journal route: /api/pattern/bot carries trades, tradeStats, scanChoices", rJ.status === 200 && rJ.body.ok === true && Array.isArray(rJ.body.trades) && rJ.body.tradeStats && typeof rJ.body.tradeStats.total === "number" && Array.isArray(rJ.body.scanChoices));
  await appJ.close();
}

// ---------- 14. daily Gemini call soft cap (400 calls per UTC day) ----------
{
  const CAPD = "2026-12-24"; // UTC day of NOW
  ok("cap: default 400 calls a day; helper counts only the same UTC day", GEMINI_DAY_CAP === 400 && geminiDayCapped({ day: CAPD, geminiCalls: 400 }, NOW) === true && geminiDayCapped({ day: CAPD, geminiCalls: 399 }, NOW) === false && geminiDayCapped({ day: "2026-12-23", geminiCalls: 400 }, NOW) === false);
  const envCv = await seedKv("kv-cap-view.json", STATE_TF);
  const stCap0 = await patternBotState(envCv, NOW);
  ok("cap: bot state ai view has geminiCap 400, geminiCapped false at 0 calls", stCap0.ai.geminiCap === 400 && stCap0.ai.geminiCapped === false && stCap0.ai.geminiCallsToday === 0);
  const todayU = new Date().toISOString().slice(0, 10);
  await writeAiState(envCv, { day: todayU, geminiCalls: 400 });
  const stCap1 = await patternBotState(envCv, NOW);
  ok("cap: bot state ai view says capped at 400 calls today", stCap1.ai.geminiCap === 400 && stCap1.ai.geminiCapped === true && stCap1.ai.geminiCallsToday === 400);

  // agent: no Gemini call at the cap; local still works; midnight UTC resets
  const envCA = await seedKv("kv-cap-agent.json", STATE_TF);
  await writeAiState(envCA, { day: CAPD, geminiCalls: 400 });
  const fCA = fakeGemini(goodLong());
  const rCA = await runPatternAgent(envCA, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fCA, retryMs: 0 });
  ok("cap: runPatternAgent -> 429 Daily AI cap reached, no Gemini call", !rCA.ok && rCA.status === 429 && /Daily AI cap reached \(400 calls today\): no more model calls until 00:00 UTC/.test(rCA.error) && fCA.calls.length === 0);
  const rCAL = await runPatternAgent(envCA, NOW, "GBPUSD", { tf: "H1", local: true, localOpts: localOptsWith(fakeLocalChat(goodLong())) });
  ok("cap: local scan still works while Gemini is capped", rCAL.ok === true && rCAL.result.model === "local:qwen3.5-0.8b" && rCAL.result.tf === "H1");
  await writeAiState(envCA, { day: "2026-12-23", geminiCalls: 400 });
  const fCA2 = fakeGemini(goodLong());
  const rCA2 = await runPatternAgent(envCA, NOW, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fCA2, retryMs: 0 });
  const aiCA2 = await readAiState(envCA);
  ok("cap: next UTC day works again, counter restarts at 1 for today", rCA2.ok === true && fCA2.calls.length === 1 && aiCA2.day === CAPD && aiCA2.geminiCalls === 1);

  // auto pass: paused, no Gemini call, bars not marked, nothing logged
  const envCB = await seedKv("kv-cap-bot.json", STATE_TF);
  await setPatternPairs(envCB, ["GBPUSD", "GBPJPY"], NOW - 60);
  await writeAiState(envCB, { day: CAPD, geminiCalls: 400 });
  const fCB = fakeGemini(goodLong());
  const bCB = await maybePatternBot(envCB, NOW, { geminiKey: "test-key", fetchImpl: fCB, retryMs: 0 });
  const botCB = await readPatternBot(envCB);
  eq("cap: auto scans pause, no Gemini call, no bars marked, no history row", [bCB.ok, bCB.skipped, bCB.reason, bCB.scans, fCB.calls.length, Object.keys(botCB.bar).length, botCB.log.length], [true, true, "gemini daily cap reached", 0, 0, 0, 0]);

  // gemini only + Scan enabled now: skipped, no Gemini call
  const envCG = await seedKv("kv-cap-gemini.json", STATE_TF);
  await setPatternPairs(envCG, ["GBPUSD"], NOW - 60);
  await setPatternSettings(envCG, { aiMode: "gemini" }, NOW - 50);
  await writeAiState(envCG, { day: CAPD, geminiCalls: 400 });
  const fCG = fakeGemini(goodLong());
  const bCG = await maybePatternBot(envCG, NOW, { geminiKey: "test-key", fetchImpl: fCG, retryMs: 0, force: true });
  eq("cap: Gemini only + Scan enabled now -> skipped, no Gemini call", [bCG.ok, bCG.skipped, bCG.reason, bCG.scans, fCG.calls.length], [true, true, "gemini daily cap reached", 0, 0]);

  // quota out + capped: no Gemini probe either
  const envCQ = await seedKv("kv-cap-quota.json", STATE_TF);
  await setPatternPairs(envCQ, ["GBPUSD"], NOW - 60);
  await writeAiState(envCQ, { quotaOut: true, quotaAt: NOW - 5000, probeAt: 0, day: CAPD, geminiCalls: 400 });
  const fCQ = fakeGemini(goodLong());
  const bCQ = await maybePatternBot(envCQ, NOW, { geminiKey: "test-key", fetchImpl: fCQ, retryMs: 0 });
  eq("cap: quota out + capped -> no probe, no Gemini call", [bCQ.ok, bCQ.skipped, bCQ.reason, bCQ.probed === undefined, fCQ.calls.length], [true, true, "gemini quota out", true, 0]);

  // auto + Scan enabled now: one slow local M15 scan starts in the background, no Gemini call
  const envCF = await seedKv("kv-cap-force.json", STATE_TF);
  await setPatternPairs(envCF, ["GBPUSD"], NOW - 60);
  await writeAiState(envCF, { day: CAPD, geminiCalls: 400 });
  const fCF = fakeGemini(goodLong());
  const lCF = fakeLocalChat(goodLong());
  const logsCF = [];
  const bCF = await maybePatternBot(envCF, NOW, { geminiKey: "test-key", fetchImpl: fCF, retryMs: 0, force: true, localOpts: localOptsWith(lCF), log: (m) => logsCF.push(m) });
  ok("cap: Auto + Scan enabled now -> one slow local M15 scan started, no Gemini call", bCF.ok === true && bCF.skipped === true && bCF.reason === "local scan started: GBPUSD M15" && bCF.localAuto && bCF.localAuto.started === true && bCF.localAuto.pair === "GBPUSD" && bCF.localAuto.tf === "M15" && bCF.localAuto.count === 1 && fCF.calls.length === 0);
  await waitFor(async () => {
    const bj = await patternBotState(envCF, NOW);
    return !!(bj.last && bj.last["GBPUSD|M15"] && bj.last["GBPUSD|M15"].model === "local:qwen3.5-0.8b");
  });
  await new Promise((r) => setTimeout(r, 60));
  ok("cap: force local scan saved the signal + [local] log line", lCF.calls.filter((c) => c.method === "POST").length === 1 && logsCF.some((l) => /pattern GBPUSD M15 ok .*\[local\]$/.test(l)));

  // auto + slow local auto on at night + capped: slow local pass runs instead of Gemini
  const NIGHT_C = Date.UTC(2026, 11, 26, 5, 0, 0) / 1000; // 00:00 ET Dec 26 (UTC day 2026-12-26)
  const envCN = await seedKv("kv-cap-slow.json", STATE_TF);
  await setPatternPairs(envCN, ["GBPUSD", "GBPJPY"], NOW - 60);
  await setPatternSettings(envCN, { aiMode: "auto", localAuto: true }, NOW - 50);
  await writeAiState(envCN, { day: "2026-12-26", geminiCalls: 400 });
  const fCN = fakeGemini(goodLong());
  const lCN = fakeLocalChat(goodLong());
  const logsCN = [];
  const bCN = await maybePatternBot(envCN, NIGHT_C, { geminiKey: "test-key", fetchImpl: fCN, retryMs: 0, charging: true, localOpts: localOptsWith(lCN), log: (m) => logsCN.push(m) });
  ok("cap: Auto + slow local auto + capped at night charging -> slow local scan started, no Gemini call", bCN.ok === true && bCN.skipped === true && bCN.reason === "local auto started: GBPUSD M15" && bCN.localAuto && bCN.localAuto.started === true && bCN.localAuto.tf === "M15" && fCN.calls.length === 0);
  await waitFor(async () => {
    const bj = await patternBotState(envCN, NIGHT_C);
    return !!(bj.last && bj.last["GBPUSD|M15"] && bj.last["GBPUSD|M15"].model === "local:qwen3.5-0.8b");
  });
  await new Promise((r) => setTimeout(r, 60));
  ok("cap: slow local scan saved the signal + [local] log line", lCN.calls.filter((c) => c.method === "POST").length === 1 && logsCN.some((l) => /pattern GBPUSD M15 ok .*\[local\]$/.test(l)));

  // weekly review: direct -> error; Auto tick -> local review; Gemini only tick -> skipped
  const gradedC = Array.from({ length: 6 }, (_, i) => mkScan({ id: "gc" + i, outcome: { res: i < 4 ? "TP" : "SL", bars: 2, at: NOW - 6000 - i, gradedAt: NOW - 6000 - i }, fc: { errPips: -3, dirOk: true, at: NOW - 6000 - i } }));
  const sunC = Date.UTC(2026, 11, 27, 12, 0) / 1000; // Sunday 2026-12-27 12:00 UTC
  const envCR = await seedKv("kv-cap-review-direct.json", STATE, gradedC);
  await writeAiState(envCR, { day: "2026-12-27", geminiCalls: 400 });
  const fCR = fakeGemini({ lessons: ["must not be called when capped"] });
  const lCR = fakeLocalChat({ lessons: ["local must not be called in a direct non-local review"] });
  const rCR = await runPatternReview(envCR, sunC, { geminiKey: "test-key", fetchImpl: fCR, retryMs: 0, localOpts: localOptsWith(lCR) });
  ok("cap: review direct -> error Daily AI cap reached, no Gemini and no local call, lessons not saved", !rCR.ok && /Daily AI cap reached \(400 calls today\)/.test(rCR.error) && fCR.calls.length === 0 && lCR.calls.length === 0 && (await envCR.ALERTS.get(PATTERN_LESSONS_KEY, "json")) === null);
  const envCRL = await seedKv("kv-cap-review-auto.json", STATE, gradedC);
  await writeAiState(envCRL, { day: "2026-12-27", geminiCalls: 400 });
  const fCRL = fakeGemini({ lessons: ["gemini must not be called while capped"] });
  const lCRL = fakeLocalChat({ lessons: ["cap review: GBPUSD W second leg 4 of 6 TP"] });
  const rCRL = await maybePatternReview(envCRL, sunC, { geminiKey: "test-key", fetchImpl: fCRL, retryMs: 0, localOpts: localOptsWith(lCRL) });
  eq("cap: Auto + review due -> local review saved, no Gemini call", [rCRL.ok, rCRL.skipped, rCRL.reason, rCRL.model, fCRL.calls.length, lCRL.calls.filter((c) => c.method === "POST").length, (await envCRL.ALERTS.get(PATTERN_LESSONS_KEY, "json")).lessons[0]], [true, undefined, undefined, "local:qwen3.5-0.8b", 0, 1, "cap review: GBPUSD W second leg 4 of 6 TP"]);
  const envCRG = await seedKv("kv-cap-review-gemini.json", STATE, gradedC);
  await setPatternSettings(envCRG, { aiMode: "gemini" }, 6);
  await writeAiState(envCRG, { day: "2026-12-27", geminiCalls: 400 });
  const fCRG = fakeGemini({ lessons: ["no Gemini call while capped"] });
  const lCRG = fakeLocalChat({ lessons: ["local must not be called in gemini only mode"] });
  const rCRG = await maybePatternReview(envCRG, sunC, { geminiKey: "test-key", fetchImpl: fCRG, retryMs: 0, localOpts: localOptsWith(lCRG) });
  eq("cap: Gemini only + review due -> skipped, no Gemini and no local call", [rCRG.ok, rCRG.skipped, rCRG.reason, fCRG.calls.length, lCRG.calls.length, await envCRG.ALERTS.get(PATTERN_LESSONS_KEY, "json")], [true, true, "gemini daily cap reached", 0, 0, null]);

  // replay: blocked at the cap, no Gemini call
  const envCP = await seedKv("kv-cap-replay.json");
  await writeAiState(envCP, { day: CAPD, geminiCalls: 400 });
  const fCP = fakeGemini({ ok: true });
  const rCP = await runPatternReplay(envCP, NOW + 7200, "GBPUSD", { tf: "H1", geminiKey: "test-key", fetchImpl: fCP, retryMs: 0 });
  ok("cap: replay -> 429 Daily AI cap reached, no Gemini call", !rCP.ok && rCP.status === 429 && /Daily AI cap reached \(400 calls today\)/.test(rCP.error) && fCP.calls.length === 0);

  // routes: Auto + capped ANALYZE -> local model; Gemini only + capped -> 429 error; page notes
  const kvfC = path.join(TMP, "kv-cap-route.json");
  const logsC = [];
  const fgC = fakeGemini(goodLong());
  const flC = fakeLocalChat({ bias: "NONE", note: "no clean setup" });
  const lStateC = { mem: 2000, started: 0, stopped: 0, healthy: false };
  const lFetchC = async (url, init) => {
    if (String(url).endsWith("/health")) return lStateC.healthy ? { ok: true, status: 200, json: async () => ({ status: "ok" }) } : { ok: false, status: 503, json: async () => ({ status: "loading" }) };
    return flC(url, init);
  };
  const appC = createApp({
    worker: { fetch: async () => new Response("{}"), scheduled: async () => {} },
    env: { UI_KEY: "ui-key-test" },
    kvFile: kvfC,
    tickenabled: false,
    log: (m) => logsC.push(m),
    patternOpts: { geminiKey: "test-key", fetchImpl: (u, i) => fgC(u, i), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: lFetchC, memAvailable: () => lStateC.mem, startServer: async () => { lStateC.started++; lStateC.healthy = true; }, stopServer: async () => { lStateC.stopped++; lStateC.healthy = false; } } },
  });
  await appC.env.ALERTS.put("state", JSON.stringify(STATE_TF));
  const addrC = await appC.start(0, "127.0.0.1");
  const baseC = "http://127.0.0.1:" + addrC.port;
  const postC = async (p, body) => {
    const r = await fetch(baseC + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const t = await r.text();
    let j = null;
    try { j = JSON.parse(t); } catch (_) {}
    return { status: r.status, body: j, text: t };
  };
  await writeAiState(appC.env, { day: todayU, geminiCalls: 400 });
  let rC = await postC("/api/pattern/analyze", { e8: "GBPUSD", tf: "M15" });
  ok("cap route: Auto + capped -> ANALYZE uses the local model, no Gemini call", rC.status === 200 && rC.body && rC.body.ok === true && rC.body.model === "local:qwen3.5-0.8b" && fgC.calls.length === 0 && lStateC.started === 1 && lStateC.stopped === 1 && logsC.some((l) => /pattern GBPUSD M15 ok NONE.*ms \[local\]$/.test(l)));
  await setPatternSettings(appC.env, { aiMode: "gemini" }, Math.floor(Date.now() / 1000));
  rC = await postC("/api/pattern/analyze", { e8: "GBPJPY", tf: "M15" });
  ok("cap route: Gemini only + capped -> 429 Daily AI cap reached, no Gemini and no local call", rC.status === 429 && rC.body && rC.body.ok === false && /Daily AI cap reached \(400 calls today\)/.test(rC.body.error || "") && fgC.calls.length === 0 && lStateC.started === 1 && logsC.some((l) => /pattern GBPJPY M15 FAIL Daily AI cap reached/.test(l)));
  const rPageC = await fetch(baseC + "/pattern", { redirect: "manual" });
  eq("cap page: /pattern -> 302 redirect to /mm-guide", [rPageC.status, rPageC.headers.get("location") || ""], [302, "/mm-guide"]);
  await appC.close();
}

fs.rmSync(TMP, { recursive: true, force: true });
if (failed) {
  console.log("FAILED: " + failed);
  process.exit(1);
}
console.log("all pattern agent tests passed");
