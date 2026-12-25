#!/usr/bin/env node
// Multi-timeframe Peak Formation study (6-month E8 5m data, 12 symbols).
//
// Question: the live tracker detects Peak Formation High/Low (PFH/PFL) on
// closed 15m bars. Do other bar sizes (30m, 1h, 2h, 4h, 1D) give cleaner and
// more accurate peak formations? And does a higher-timeframe filter improve
// the 15m signals?
//
// Method: the SAME causal rule as the live tracker (alerts/adr_tracker.mjs
// replayCycle) is replayed on closed bars of each timeframe, built from 5m
// candles: 5 UTC day high/low, extreme made within the last 2 UTC days, close
// >= 0.35x ADR (or 15 pips) back from it AND beyond EMA50 of that timeframe;
// opposite peak only after Level III (1.5x ADR from the peak). The daily
// context (UTC days, ADR(14), complete-day rule) is the same for all
// timeframes. Read-only: no network, no orders, not financial advice.
//
// Forward outcomes use 5m bars after the confirmation close:
//   MFE / MAE  = best / worst move in cycle direction, in ADR(14) units
//   over       = how far price trades beyond the peak extreme against the
//                cycle (0 = the peak extreme holds)
//   trade      = +1.0 ADR in cycle direction happens before -0.5 ADR against
// Horizons: 1d, 3d, 5d. Only peaks whose full horizon is inside the sample
// are counted in that horizon.
//
// Outputs: out/pf_timeframe_study.md, out/pf_timeframe_study.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDailyContext,
  replayCycle,
  dateOf,
  hhmmOf,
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
  GBPAUD: "5m6m_GBPAUD.json",
  GBPCAD: "5m6m_GBPCAD.json",
  GBPNZD: "5m6m_GBPNZD.json",
};
const PIP = { DOW: 1, NSDQ: 1, SP: 1, NIKKEI: 1, DAX: 1, BTCUSD: 1, GBPUSD: 0.0001, GBPJPY: 0.01, GBPCHF: 0.0001, GBPAUD: 0.0001, GBPCAD: 0.0001, GBPNZD: 0.0001 };
const PREC = { DOW: 2, NSDQ: 2, SP: 2, NIKKEI: 2, DAX: 2, BTCUSD: 2, GBPUSD: 5, GBPJPY: 3, GBPCHF: 5, GBPAUD: 5, GBPCAD: 5, GBPNZD: 5 };
const GBP = ["GBPUSD", "GBPJPY", "GBPCHF", "GBPAUD", "GBPCAD", "GBPNZD"];
const TFS = [
  { name: "15m", sec: 900 },
  { name: "30m", sec: 1800 },
  { name: "1h", sec: 3600 },
  { name: "2h", sec: 7200 },
  { name: "4h", sec: 14400 },
  { name: "1D", sec: 86400 },
];
const TF_NAMES = TFS.map((t) => t.name);
const TF_BY_NAME = Object.fromEntries(TFS.map((t) => [t.name, t]));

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
function pct(n, d) {
  return d ? Math.round((1000 * n) / d) / 10 : null;
}
function r2(v) {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;
}
function fmt(v, dp = 2) {
  return v == null || !Number.isFinite(v) ? "-" : Number(v).toFixed(dp);
}
function pctS(v, dp = 1) {
  return v == null || !Number.isFinite(v) ? "-" : Number(v).toFixed(dp) + "%";
}
function mdTable(headers, rows) {
  const out = ["| " + headers.join(" | ") + " |", "|" + headers.map(() => "---").join("|") + "|"];
  for (const row of rows) out.push("| " + row.join(" | ") + " |");
  return out.join("\n");
}
function fmtTs(ts) {
  return dateOf(ts) + " " + hhmmOf(ts);
}

function tfBars(bars5, tfSec) {
  const by = new Map();
  for (const b of bars5) {
    const k = b.t - (b.t % tfSec);
    let x = by.get(k);
    if (!x) {
      x = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 0 };
      by.set(k, x);
    }
    x.n++;
    if (b.h > x.h) x.h = b.h;
    if (b.l < x.l) x.l = b.l;
    x.c = b.c;
  }
  return Array.from(by.values()).sort((a, b) => a.t - b.t);
}

function ema50Series(bars) {
  const N = 50;
  const out = new Array(bars.length).fill(null);
  let ema = null;
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    const c = bars[i].c;
    if (i < N - 1) sum += c;
    else if (i === N - 1) {
      sum += c;
      ema = sum / N;
      out[i] = ema;
    } else {
      ema = ema + (2 / (N + 1)) * (c - ema);
      out[i] = ema;
    }
  }
  return out;
}

function lowerBoundT(bars, t) {
  let lo = 0;
  let hi = bars.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (bars[m].t < t) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** Last TF bar index whose close (bar open + tfSec) is at or before T, or -1. */
function lastClosedIndex(barsTF, tfSec, T) {
  let lo = 0;
  let hi = barsTF.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (barsTF[m].t + tfSec <= T) lo = m + 1;
    else hi = m;
  }
  return lo - 1;
}

/** Cycle direction known at time T: +1 UP, -1 DOWN, 0 no cycle. */
function stateDirAt(rep, barsTF, tfSec, T) {
  const j = lastClosedIndex(barsTF, tfSec, T);
  if (j < 0) return 0;
  const st = j + 1 < rep.timeline.length ? rep.timeline[j + 1] : rep.cycle;
  return st ? (st.dir === "UP" ? 1 : -1) : 0;
}

/** Forward path on 5m bars from the confirmation close. Returns null if the horizon passes the sample end. */
function forward(bars5s, startT, horizonSec, dir, entry, adr, peakPrice, studyEnd) {
  const end = startT + horizonSec;
  if (end > studyEnd) return null;
  let i = lowerBoundT(bars5s, startT);
  let mfe = 0;
  let mae = 0;
  let maxOver = 0;
  let hitFavT = null;
  let hitAdvT = null;
  for (; i < bars5s.length; i++) {
    const b = bars5s[i];
    if (b.t >= end) break;
    const fav = dir === 1 ? b.h - entry : entry - b.l;
    const adv = dir === 1 ? entry - b.l : b.h - entry;
    if (fav > mfe) mfe = fav;
    if (adv > mae) mae = adv;
    const over = dir === 1 ? peakPrice - b.l : b.h - peakPrice;
    if (over > maxOver) maxOver = over;
    if (hitFavT == null && fav >= adr) hitFavT = b.t;
    if (hitAdvT == null && adv >= 0.5 * adr) hitAdvT = b.t;
  }
  return {
    mfe: mfe / adr,
    mae: mae / adr,
    over: maxOver / adr,
    hold: maxOver <= 0,
    trade: hitFavT != null && (hitAdvT == null || hitFavT < hitAdvT),
  };
}

/** Pooled stats for a list of peak records. */
function sumStats(recs) {
  const n = recs.length;
  const f3 = recs.map((r) => r.f3).filter(Boolean);
  const f5 = recs.map((r) => r.f5).filter(Boolean);
  const mfe3 = mean(f3.map((x) => x.mfe));
  const mae3 = mean(f3.map((x) => x.mae));
  const mfe5 = mean(f5.map((x) => x.mfe));
  const mae5 = mean(f5.map((x) => x.mae));
  return {
    n,
    mfe3: r2(mfe3),
    mae3: r2(mae3),
    edge3: r2(mfe3 != null && mae3 != null ? mfe3 - mae3 : null),
    over3: r2(mean(f3.map((x) => x.over))),
    n3: f3.length,
    win3: pct(f3.filter((x) => x.mfe > x.mae).length, f3.length),
    hold3: pct(f3.filter((x) => x.hold).length, f3.length),
    trade3: pct(f3.filter((x) => x.trade).length, f3.length),
    n5: f5.length,
    mfe5: r2(mfe5),
    mae5: r2(mae5),
    edge5: r2(mfe5 != null && mae5 != null ? mfe5 - mae5 : null),
    win5: pct(f5.filter((x) => x.mfe > x.mae).length, f5.length),
    hold5: pct(f5.filter((x) => x.hold).length, f5.length),
    trade5: pct(f5.filter((x) => x.trade).length, f5.length),
    l1: pct(recs.filter((r) => r.l1).length, n),
    l2: pct(recs.filter((r) => r.l2).length, n),
    l3: pct(recs.filter((r) => r.l3).length, n),
    medL3AfterH: median(recs.filter((r) => r.l3 && r.l3AfterH != null).map((r) => r.l3AfterH)),
    medDelayH: median(recs.map((r) => r.delayH)),
  };
}

function main() {
  const generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const allPeaks = [];
  const symOut = {};
  const pairAgg = {};
  for (let i = 0; i < TF_NAMES.length; i++) {
    for (let j = i + 1; j < TF_NAMES.length; j++) pairAgg[TF_NAMES[i] + "|" + TF_NAMES[j]] = { agree: 0, total: 0 };
  }
  const filterRefs = ["30m", "1h", "2h", "4h", "1D"];
  const filterCycle = {};
  const filterEma = {};
  for (const r of filterRefs) {
    filterCycle[r] = { agree: [], conflict: [], none: [] };
    filterEma[r] = { emaAgree: [], emaConflict: [] };
  }
  let totalDays = 0;
  const tenDaysAgoTs = Date.UTC(2026, 10, 10) / 1000;
  const gbpDetail = {};

  for (const sym of Object.keys(FILES)) {
    const file = path.join(DATA, FILES[sym]);
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const bars5 = raw.candles.map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c })).sort((a, b) => a.t - b.t);
    const bars15all = tfBars(bars5, 900);
    const lastTs = bars5[bars5.length - 1].t;
    const ctxAll = buildDailyContext(bars15all, lastTs + 900);
    const complete = ctxAll.days.filter((d) => d.complete);
    const lastComplete = complete[complete.length - 1];
    const studyEnd = lastComplete.ts + DAY;
    const bars5s = bars5.filter((b) => b.t < studyEnd);
    const bars15s = bars15all.filter((b) => b.t < studyEnd);
    const ctx = buildDailyContext(bars15s, studyEnd + 60);
    const evalDays = ctx.days.filter((d) => d.complete && ctx.adrByTs[d.ts] != null).length;
    totalDays += evalDays;
    const symInfo = { e8: sym, name: sym, pip: PIP[sym], prec: PREC[sym] };
    const rec = {
      e8: sym,
      firstDay: dateOf(bars5s[0].t),
      lastCompleteDay: dateOf(studyEnd - DAY),
      completeDays: evalDays,
      tfs: {},
    };
    const reps = {};
    const tfBarsMap = {};
    const tfEma = {};
    const symPeaks = [];
    const peaks15 = [];

    for (const tf of TFS) {
      const barsTF = tfBars(bars5s, tf.sec);
      const rep = replayCycle(barsTF, ctx, symInfo, studyEnd + 60, { collectEvents: true, collectTimeline: true });
      reps[tf.name] = rep;
      tfBarsMap[tf.name] = barsTF;
      tfEma[tf.name] = ema50Series(barsTF);
      const peaks = rep.events.filter((e) => e.type === "new_peak");
      const lev = new Map();
      for (const e of rep.events) {
        if (e.type !== "cycle_level") continue;
        const k = e.peakTs + "|" + e.peakPrice;
        let x = lev.get(k);
        if (!x) {
          x = {};
          lev.set(k, x);
        }
        if (x[e.level] == null) x[e.level] = e.ts;
      }
      let prevConfirm = null;
      const tfPeaks = [];
      for (const p of peaks) {
        const k = p.peakTs + "|" + p.peakPrice;
        const lv = lev.get(k) || {};
        const confirmCloseT = p.ts + tf.sec;
        const r = {
          sym,
          tf: tf.name,
          label: p.peakLabel,
          dir: p.dir,
          peakTs: p.peakTs,
          peakPrice: p.peakPrice,
          confirmTs: p.ts,
          confirmCloseT,
          confirmClose: p.price,
          adr: p.adr,
          delayH: (p.ts - p.peakTs) / 3600,
          gapDays: prevConfirm != null ? (p.ts - prevConfirm) / DAY : null,
          l1: lv[1] != null,
          l2: lv[2] != null,
          l3: lv[3] != null,
          l3AfterH: lv[3] != null ? (lv[3] - p.ts) / 3600 : null,
          f1: forward(bars5s, confirmCloseT, DAY, p.dir, p.price, p.adr, p.peakPrice, studyEnd),
          f3: forward(bars5s, confirmCloseT, 3 * DAY, p.dir, p.price, p.adr, p.peakPrice, studyEnd),
          f5: forward(bars5s, confirmCloseT, 5 * DAY, p.dir, p.price, p.adr, p.peakPrice, studyEnd),
        };
        prevConfirm = p.ts;
        allPeaks.push(r);
        symPeaks.push(r);
        tfPeaks.push(r);
        if (tf.name === "15m") peaks15.push(r);
      }
      const gaps = tfPeaks.map((r) => r.gapDays).filter((x) => x != null);
      const closed = rep.cycle;
      rec.tfs[tf.name] = {
        flips: tfPeaks.length,
        medGapDays: r2(median(gaps)),
        stats: sumStats(tfPeaks),
        now: closed
          ? {
              dir: closed.dir,
              label: closed.peakLabel,
              peakPrice: closed.peakPrice,
              peakTs: closed.peakTs,
              peakTime: fmtTs(closed.peakTs),
              confirmedTs: closed.confirmedTs,
              confirmedTime: fmtTs(closed.confirmedTs),
              phase: closed.phase,
              levels: { 1: !!closed.levels[1], 2: !!closed.levels[2], 3: !!closed.levels[3] },
            }
          : null,
        sinceNov10: tfPeaks
          .filter((r) => r.confirmTs >= tenDaysAgoTs)
          .map((r) => ({
            label: r.label,
            dir: r.dir,
            peakTime: fmtTs(r.peakTs),
            peakPrice: r.peakPrice,
            confirmedTime: fmtTs(r.confirmTs),
            confirmClose: r.confirmClose,
          })),
      };
    }

    // Agreement on the 15m bar grid (close times), only bars where both TFs have a cycle.
    const grid = bars15s.map((b) => b.t + 900);
    const dirs = {};
    for (const tf of TFS) dirs[tf.name] = new Int8Array(grid.length);
    for (const tf of TFS) {
      const rep = reps[tf.name];
      const barsTF = tfBarsMap[tf.name];
      const timeline = rep.timeline;
      let j = -1;
      const arr = dirs[tf.name];
      for (let g = 0; g < grid.length; g++) {
        const T = grid[g];
        while (j + 1 < barsTF.length && barsTF[j + 1].t + tf.sec <= T) j++;
        if (j < 0) continue;
        const st = j + 1 < timeline.length ? timeline[j + 1] : rep.cycle;
        arr[g] = st ? (st.dir === "UP" ? 1 : -1) : 0;
      }
    }
    for (let g = 0; g < grid.length; g++) {
      for (let i = 0; i < TFS.length; i++) {
        for (let j = i + 1; j < TFS.length; j++) {
          const a = dirs[TFS[i].name][g];
          const b = dirs[TFS[j].name][g];
          if (!a || !b) continue;
          const key = TFS[i].name + "|" + TFS[j].name;
          pairAgg[key].total++;
          if (a === b) pairAgg[key].agree++;
        }
      }
    }

    // 15m peaks split by the higher-timeframe direction and EMA50 side at the 15m confirmation close.
    for (const p of peaks15) {
      const Tc = p.confirmCloseT;
      for (const ref of filterRefs) {
        const rd = stateDirAt(reps[ref], tfBarsMap[ref], TF_BY_NAME[ref].sec, Tc);
        const bucket = rd === 0 ? "none" : rd === p.dir ? "agree" : "conflict";
        filterCycle[ref][bucket].push(p);
        const eIdx = lastClosedIndex(tfBarsMap[ref], TF_BY_NAME[ref].sec, Tc);
        const ema = eIdx >= 0 ? tfEma[ref][eIdx] : null;
        if (ema != null) {
          const side = tfBarsMap[ref][eIdx].c > ema ? 1 : -1;
          filterEma[ref][side === p.dir ? "emaAgree" : "emaConflict"].push(p);
        }
      }
    }

    if (GBP.includes(sym)) {
      // Highest high of Dec 5-12 UTC (the "2 weeks ago" high) and the lowest low after it.
      const winA = Date.UTC(2026, 11, 5) / 1000;
      const winB = Date.UTC(2026, 11, 13) / 1000;
      let hi = -Infinity;
      let hiTs = 0;
      for (const b of bars5s) {
        if (b.t < winA || b.t >= winB) continue;
        if (b.h > hi) {
          hi = b.h;
          hiTs = b.t;
        }
      }
      let loAfter = Infinity;
      let loAfterTs = 0;
      for (const b of bars5s) {
        if (b.t < hiTs) continue;
        if (b.l < loAfter) {
          loAfter = b.l;
          loAfterTs = b.t;
        }
      }
      const lastClose = bars5s[bars5s.length - 1].c;
      const atHigh = {};
      for (const tf of TFS) {
        const ts = rec.tfs[tf.name];
        const hit = ts.sinceNov10.find((e) => e.label === "PFH" && Math.abs(e.peakPrice - hi) < 1e-9);
        atHigh[tf.name] = {
          pfhAtHigh: hit ? hit.confirmedTime : null,
          now: ts.now ? ts.now.dir + " " + ts.now.label : null,
          nowPeakTime: ts.now ? ts.now.peakTime : null,
        };
      }
      gbpDetail[sym] = {
        bigHigh: { time: fmtTs(hiTs), price: hi },
        lowAfter: { time: fmtTs(loAfterTs), price: loAfter },
        lastClose,
        atHigh,
        flipsSinceNov10: rec.tfs,
      };
    }
    symOut[sym] = rec;
  }

  // ---------- pooled tables ----------
  const tfSummary = {};
  for (const tf of TF_NAMES) {
    const recs = allPeaks.filter((p) => p.tf === tf);
    const gaps = recs.map((r) => r.gapDays).filter((x) => x != null);
    const st = sumStats(recs);
    const flipsPerMonth = totalDays ? Math.round((1000 * recs.length * 30) / totalDays) / 1000 : null;
    tfSummary[tf] = {
      flips: recs.length,
      flipsPerSymMonth: flipsPerMonth,
      medGapDays: r2(median(gaps)),
      medDelayH: r2(st.medDelayH),
      ...st,
    };
  }
  const agreement = {};
  for (const key of Object.keys(pairAgg)) {
    const x = pairAgg[key];
    agreement[key] = { pct: pct(x.agree, x.total), bars: x.total };
  }
  const filterOut = {};
  for (const ref of filterRefs) {
    filterOut[ref] = {
      cycle: {
        agree: sumStats(filterCycle[ref].agree),
        conflict: sumStats(filterCycle[ref].conflict),
        none: sumStats(filterCycle[ref].none),
      },
      ema: {
        agree: sumStats(filterEma[ref].emaAgree),
        conflict: sumStats(filterEma[ref].emaConflict),
      },
    };
  }

  const outJson = {
    generatedAt,
    study: {
      data: "E8 5m candles, 6 months (GBPAUD/GBPCAD/GBPNZD 180 d), 12 symbols, read-only",
      rule: "live tracker cycle rule (alerts/adr_tracker.mjs replayCycle) replayed on closed bars of each timeframe: 5 UTC day extreme, fresh within 2 days, close >= 0.35x ADR (or 15 pips) back AND beyond EMA50(TF); opposite peak only after Level III",
      forward: "5m bars after the confirmation close, entry = confirmation close, 1 ADR = ADR(14) at the confirmation day; MFE/MAE in cycle direction; over = ADR traded beyond the peak extreme against the cycle; trade = +1.0 ADR in cycle direction before -0.5 ADR against",
      generatedAt,
    },
    totalCompleteSymbolDays: totalDays,
    timeframeSummary: tfSummary,
    symbols: symOut,
    agreement,
    filter: filterOut,
    gbp: gbpDetail,
    peaks: allPeaks.map((p) => ({
      sym: p.sym, tf: p.tf, label: p.label, dir: p.dir, peakTime: fmtTs(p.peakTs), peakPrice: p.peakPrice,
      confirmedTime: fmtTs(p.confirmTs), confirmClose: p.confirmClose, adr: p.adr, delayH: r2(p.delayH),
      gapDays: r2(p.gapDays), l1: p.l1, l2: p.l2, l3: p.l3, l3AfterH: r2(p.l3AfterH),
      f1: p.f1 && { mfe: r2(p.f1.mfe), mae: r2(p.f1.mae), over: r2(p.f1.over), hold: p.f1.hold, trade: p.f1.trade },
      f3: p.f3 && { mfe: r2(p.f3.mfe), mae: r2(p.f3.mae), over: r2(p.f3.over), hold: p.f3.hold, trade: p.f3.trade },
      f5: p.f5 && { mfe: r2(p.f5.mfe), mae: r2(p.f5.mae), over: r2(p.f5.over), hold: p.f5.hold, trade: p.f5.trade },
    })),
  };
  fs.writeFileSync(path.join(OUT, "pf_timeframe_study.json"), JSON.stringify(outJson, null, 1));

  // ---------- markdown ----------
  const md = [];
  md.push("# Peak Formation timeframe study (12 symbols, 6-month E8 5m data)");
  md.push("");
  md.push("Generated " + generatedAt + ". Read-only study. No orders, no costs, no stops. Not financial advice.");
  md.push("");
  md.push("**Question:** the live tracker detects Peak Formation High/Low (PFH = peak formation high, PFL = peak formation low) on closed **15m** bars. Does another bar size (30m, 1h, 2h, 4h, 1D) give cleaner and more accurate peak formations? And does a higher-timeframe filter improve the 15m signals?");
  md.push("");
  md.push("**Method:** the same causal rule as the live tracker (`alerts/adr_tracker.mjs` `replayCycle`) is replayed on closed bars of each timeframe, built from 5m candles:");
  md.push("- 5 UTC day high/low (5-day extreme), the extreme must be made within the last 2 UTC days;");
  md.push("- PFH: a TF close >= 0.35x ADR (or 15 pips) below that high AND below EMA50(TF); PFL is the mirror;");
  md.push("- cycle levels: 0.5 / 1.0 / 1.5 x ADR from the peak; an opposite peak can confirm only after Level III; a new extreme in the cycle direction replaces the peak;");
  md.push("- daily context (UTC days, ADR(14), complete-day rule) is identical for every timeframe. Only the confirmation bars and the EMA50 are from the tested timeframe.");
  md.push("- forward outcomes use 5m bars after the confirmation close: entry = confirmation close, 1 ADR = ADR(14) at the confirmation day; **MFE / MAE** = best / worst move in cycle direction; **over** = ADR traded beyond the peak extreme against the cycle; **trade** = +1.0 ADR in cycle direction before -0.5 ADR against; **holds** = price never trades beyond the peak extreme in the horizon. Only peaks whose full horizon is inside the sample count.");
  md.push("");
  md.push("Symbols: " + Object.keys(FILES).join(", ") + ". Complete days: " + totalDays + " symbol-days. GBPAUD/GBPCAD/GBPNZD have 180 days of 5m data; the others about 215.");
  md.push("");
  md.push("## 1. Pooled results by timeframe (all 12 symbols)");
  md.push("");
  md.push(mdTable(
    ["TF", "Flips", "Flips / symbol-month", "Median cycle (days)", "Median confirm delay (h)", "Reached L1", "Reached L2", "Reached L3"],
    TF_NAMES.map((tf) => {
      const s = tfSummary[tf];
      return [tf, s.flips, fmt(s.flipsPerSymMonth, 2), fmt(s.medGapDays, 2), fmt(s.medDelayH, 1), pctS(s.l1), pctS(s.l2), pctS(s.l3)];
    })
  ));
  md.push("");
  md.push("Levels I/II/III are counted on the final peak extreme of each cycle (0.5 / 1.0 / 1.5 x ADR), touched at or after the confirmation bar. Level timing is not compared across timeframes because a 1D bar spans 24 h while a 15m bar spans 15 min. Median cycle = days between consecutive confirmation bars (pooled); confirm delay = peak bar to confirmation bar, in hours.");
  md.push("");
  md.push("Forward outcomes, 3 days after the confirmation close (ADR units):");
  md.push("");
  md.push(mdTable(
    ["TF", "Peaks (3d)", "MFE", "MAE", "Edge (MFE-MAE)", "Right direction %", "Peak holds 3d %", "Over beyond peak", "+1 ADR before -0.5 ADR %"],
    TF_NAMES.map((tf) => {
      const s = tfSummary[tf];
      return [tf, s.n3, fmt(s.mfe3, 2), fmt(s.mae3, 2), fmt(s.edge3, 2), pctS(s.win3), pctS(s.hold3), fmt(s.over3, 2), pctS(s.trade3)];
    })
  ));
  md.push("");
  md.push("Forward outcomes, 5 days after the confirmation close (ADR units):");
  md.push("");
  md.push(mdTable(
    ["TF", "Peaks (5d)", "MFE", "MAE", "Edge (MFE-MAE)", "Right direction %", "Peak holds 5d %", "+1 ADR before -0.5 ADR %"],
    TF_NAMES.map((tf) => {
      const s = tfSummary[tf];
      return [tf, s.n5, fmt(s.mfe5, 2), fmt(s.mae5, 2), fmt(s.edge5, 2), pctS(s.win5), pctS(s.hold5), pctS(s.trade5)];
    })
  ));
  md.push("");
  md.push("## 2. Flips per symbol and timeframe (number of direction flips / 3d right-direction %)");
  md.push("");
  md.push(mdTable(
    ["Symbol", ...TF_NAMES],
    Object.keys(FILES).map((sym) => [sym, ...TF_NAMES.map((tf) => {
      const s = symOut[sym].tfs[tf].stats;
      return symOut[sym].tfs[tf].flips + " / " + (s.win3 == null ? "-" : Math.round(s.win3) + "%");
    })])
  ));
  md.push("");
  md.push("## 3. Agreement between timeframes (% of 15m bar closes where both are in a cycle with the same direction)");
  md.push("");
  const agreeRows = [];
  for (let i = 0; i < TF_NAMES.length; i++) {
    const row = [TF_NAMES[i]];
    for (let j = 0; j < TF_NAMES.length; j++) {
      if (i === j) row.push("100%");
      else {
        const a = TF_NAMES[Math.min(i, j)];
        const b = TF_NAMES[Math.max(i, j)];
        row.push(pctS(agreement[a + "|" + b].pct));
      }
    }
    agreeRows.push(row);
  }
  md.push(mdTable(["TF", ...TF_NAMES], agreeRows));
  md.push("");
  md.push("## 4. 15m flips split by the higher-timeframe state at the 15m confirmation close");
  md.push("");
  md.push("Cycle direction of the higher timeframe (agree = same direction as the 15m flip, conflict = opposite):");
  md.push("");
  const filtRows = [];
  for (const ref of filterRefs) {
    for (const bucket of ["agree", "conflict", "none"]) {
      const s = filterOut[ref].cycle[bucket];
      if (!s.n) continue;
      filtRows.push([ref, bucket, s.n, fmt(s.mfe3, 2), fmt(s.mae3, 2), fmt(s.edge3, 2), pctS(s.win3), pctS(s.hold3), pctS(s.trade3)]);
    }
  }
  md.push(mdTable(["Higher TF", "Bucket", "15m flips", "3d MFE", "3d MAE", "Edge", "Right direction %", "Peak holds 3d %", "+1 ADR before -0.5 ADR %"], filtRows));
  md.push("");
  md.push("Higher-timeframe EMA50 side at the 15m confirmation close (emaAgree = 15m cycle direction matches the EMA50 side of that timeframe):");
  md.push("");
  const emaRows = [];
  for (const ref of filterRefs) {
    for (const bucket of ["agree", "conflict"]) {
      const s = filterOut[ref].ema[bucket];
      emaRows.push([ref, "ema" + bucket[0].toUpperCase() + bucket.slice(1), s.n, fmt(s.mfe3, 2), fmt(s.mae3, 2), fmt(s.edge3, 2), pctS(s.win3), pctS(s.hold3), pctS(s.trade3)]);
    }
  }
  md.push(mdTable(["Higher TF", "Bucket", "15m flips", "3d MFE", "3d MAE", "Edge", "Right direction %", "Peak holds 3d %", "+1 ADR before -0.5 ADR %"], emaRows));
  md.push("");
  md.push("## 5. GBP pairs: what each timeframe says now (last complete day " + dateOf(Date.UTC(2026, 11, 22) / 1000 - DAY) + ")");
  md.push("");
  const nowRows = [];
  for (const sym of GBP) {
    const row = [sym];
    for (const tf of TF_NAMES) {
      const n = symOut[sym].tfs[tf].now;
      if (!n) {
        row.push("-");
        continue;
      }
      const pr = tf === "1D" ? dateOf(n.peakTs) : dateOf(n.peakTs) + " " + hhmmOf(n.peakTs);
      row.push((n.dir === "UP" ? "UP PFL" : "DOWN PFH") + " " + pr + " " + Number(n.peakPrice).toFixed(PREC[sym]) + " (" + (n.levels[3] ? "L3" : n.phase) + ")");
    }
    nowRows.push(row);
  }
  md.push(mdTable(["Pair", ...TF_NAMES], nowRows));
  md.push("");
  md.push("## 6. GBP pairs: the big high of 5-12 December (the \"2 weeks ago\" high)");
  md.push("");
  const bigRows = [];
  for (const sym of GBP) {
    const g = gbpDetail[sym];
    const hit = TF_NAMES.filter((tf) => g.atHigh[tf].pfhAtHigh).map((tf) => tf + " confirmed " + g.atHigh[tf].pfhAtHigh);
    const downNow = TF_NAMES.filter((tf) => g.atHigh[tf].now && g.atHigh[tf].now.startsWith("DOWN")).join(", ") || "-";
    const upNow = TF_NAMES.filter((tf) => g.atHigh[tf].now && g.atHigh[tf].now.startsWith("UP")).join(", ") || "-";
    bigRows.push([sym, g.bigHigh.price.toFixed(PREC[sym]) + " at " + g.bigHigh.time, hit.join("; ") || "none", downNow, upNow, g.lowAfter.price.toFixed(PREC[sym]) + " at " + g.lowAfter.time, Number(g.lastClose).toFixed(PREC[sym])]);
  }
  md.push(mdTable(["Pair", "Big high 5-12 Dec", "PFH confirmed at that high", "DOWN now on", "UP now on", "Low after that high", "Close 21 Dec"], bigRows));
  md.push("");
  md.push("## 7. GBP pairs: flips since 10 November (15m vs 1h vs 2h vs 4h vs 1D)");
  md.push("");
  for (const sym of GBP) {
    md.push("**" + sym + "**");
    for (const tf of TF_NAMES) {
      const flips = symOut[sym].tfs[tf].sinceNov10;
      md.push("- " + tf + ": " + (flips.length ? flips.map((f) => f.label + " " + Number(f.peakPrice).toFixed(PREC[sym]) + " (peak " + f.peakTime + ", confirmed " + f.confirmedTime + ")").join(" → ") : "-"));
    }
    md.push("");
  }
  md.push("## 8. Reading of the results");
  md.push("");
  md.push("### 8.1 Which timeframe is more accurate for the peak formation");
  md.push("");
  md.push("- **15m (the current tracker timeframe) is the least accurate at marking the peak itself.** Only 43.5% of confirmed 15m peaks hold for 3 days (price never trades beyond the peak extreme), only 36.9% of cycles reach Level III, and it flips most often (5.7 per symbol-month). Its cycle direction disagrees with 2h 34% of the time and with 4h 46% of the time. This is the \"mixing up\" the Sole Trader saw on GBP.");
  md.push("- **Higher timeframes mark cleaner peaks:** peak holds 3 days 43.5% (15m) → 53.3% (30m) → 63.9% (1h) → 70.2% (2h) → 70.9% (4h) → 74.0% (1D); Level III reach 36.9% → 45.0% → 54.9% → 65.6% → 70.5% → 72.6%. 30m is almost the same as 15m (93.4% same direction).");
  md.push("- **1D is too rare to time a cycle:** 73 peaks in 6 months (1.3 per symbol-month, 2–12 per symbol), median cycle 18 days pooled (per-symbol medians 7–60 days). **4h is clean but slow:** median 24 h from peak bar to confirmation; the GBPUSD 4h PFL of 9 Dec was a whipsaw (hold3 for 4h GBPUSD = 50%).");
  md.push("- **2h is the best balance:** 70.2% holds 3 days, 65.6% reach Level III, 4.7 flips per symbol-month, median cycle 7.0 days, median confirm delay 18 h, and the highest \"+1 ADR before -0.5 ADR\" rate (25.2%). 1h is faster (12.5 h delay) but less clean (63.9% holds, 54.9% L3).");
  md.push("- **No timeframe has a positive directional edge from the confirmation close:** Edge3 = -0.04 (15m), -0.01 (1h), -0.01 (2h), -0.09 (4h), -0.19 (1D); right direction 48–52%; +1 ADR before -0.5 ADR 19–25%. A confirmed peak is a late entry on every timeframe. The gain from a higher timeframe is a more accurate peak label and cleaner levels, not a profitable entry by itself.");
  md.push("- **The 15m signal did better only when it agreed with the higher-timeframe trend.** 15m flips with price on the same side of the 2h EMA50 (for example PFL with price above the 2h EMA50) had Edge3 +0.58 and 39.0% \"+1 ADR before -0.5 ADR\" (n=41), against -0.13 and 22.1% when against the EMA50 (n=276). With the 1h EMA50: +0.48 and 41.7% (n=36) against -0.10 and 22.1% (n=281). When the higher-timeframe cycle direction already matched the new 15m direction: 1h Edge3 +0.76 (n=24), 4h +0.16 (n=81). Counts are small: use this as a filter, not as a proven system.");
  md.push("");
  md.push("### 8.2 What the GBP charts show now");
  md.push("");
  md.push("- The live tracker (15m) shows all 6 GBP pairs UP (PFL) on 22 Dec: GBPUSD 1.27145 (peak 17 Dec), GBPJPY 205.415 (17 Dec), GBPAUD/GBPCAD/GBPCHF/GBPNZD new lows on 22 Dec.");
  md.push("- **GBPUSD:** the 5–12 Dec high was 1.30626 on 9 Dec. The 2h PFH from that high is still DOWN (confirmed 10 Dec, Level III reached) and the 1D cycle is DOWN from the 1.35031 high of 4 Nov. The 15m, 30m, 1h and 4h rules have flipped UP. The 4h flip (9 Dec at 1.29709) was a whipsaw.");
  md.push("- **GBPJPY:** the high was 210.580 on 9 Dec. The 2h, 4h and 1D cycles are still DOWN from that high (confirmed 10 Dec, Level III reached). Only 15m, 30m and 1h have flipped UP (PFL 205.415, 17–18 Dec).");
  md.push("- **GBPAUD:** 2h PFH from the 1.99093 high of 11 Dec (peak moved to 1.99949 on 16 Dec); 30m, 1h, 2h and 4h still DOWN. 15m is UP.");
  md.push("- **GBPCAD:** 1h/2h/4h PFH from the 1.86708 high of 10 Dec; 4h and 1D still DOWN. 15m–2h are UP.");
  md.push("- **GBPNZD:** 1D PFH 2.40563 confirmed 18 Dec; 15m–4h are UP.");
  md.push("- **GBPCHF:** no PFH at the 1.12001 high of 10 Dec; all 6 timeframes are UP now.");
  md.push("- So the Sole Trader is right for GBPUSD and GBPJPY: the 15m/1h UP is a bounce after the 9 Dec high, inside 2h/4h/1D DOWN formations. The 1h coded rule is not enough here: it already flipped UP on GBPUSD (17 Dec) and GBPJPY (18 Dec) after the bounce passed the 0.35x ADR + EMA50 test.");
  md.push("");
  md.push("### 8.3 Recommendation");
  md.push("");
  md.push("- **Use 2h as the main Peak Formation timeframe** (cycle direction, peaks, levels), with **4h/1D as the bigger bias check**. Use **15m only for entry timing**, and only in the 2h direction (same side of the 2h EMA50). Mark 15m PFL/PFH flips that go against the 2h cycle as **counter-trend**. 30m adds nothing over 15m; 1D is too slow.");
  md.push("- **Tracker:** show the 2h cycle (direction + peak) next to each 15m row and flag a 15m flip when it is against the 2h cycle. This is not built yet: it needs a Worker change and a deploy. The tracker rule is unchanged for now.");
  md.push("- **Limits:** no timeframe shows an edge from the confirmation close by itself. Stops, targets, costs and session timing were not tested. This is not a trading system and not financial advice.");
  md.push("");
  md.push("### 8.4 Gemini review (red-team)");
  md.push("");
  md.push("Files: `out/gemini_brief_pf_timeframes.md`, `out/gemini_review_pf_timeframes.md`. Verdict: **CAUTION**, numbers check ok.");
  md.push("- Flags: small samples in the aligned buckets (n=24–41) risk overfitting; six timeframes mean multiple comparisons; a blind entry at the confirmation close ignores BTMM session windows (London/New York) and strike zones; 2h is too slow for a 27-pip stop, so 15m stays for execution.");
  md.push("- Agrees with the reading: 2h for cycle bias and strike zones, 15m strictly for execution inside London/New York windows; tracker: add a 2h cycle direction column and colour-code 15m counter-trend flips; GBP: respect the 2h/4h DOWN bias from 9 Dec, do not trust 15m UP calls unless they align with the higher timeframe at a strike zone.");
  md.push("- Next test Gemini proposes: execution only during London/New York windows with a 27-pip stop and 50-pip target, filtered by the 2h EMA50. Not run in this study.");
  md.push("");
  md.push("## 9. Caveats");
  md.push("- 6 months, 12 symbols, one market regime. Peak counts per timeframe are small (tens), so differences of a few points are noise. GBPAUD/GBPCAD/GBPNZD have 180 days of 5m data (not 215). WTI has no 6-month 5m file and is not in this study.");
  md.push("- Only the confirmation bars and EMA50 change with the timeframe; the 5-day window, 2-day freshness, 0.35x ADR threshold and Level III gate stay the same. No threshold search was done.");
  md.push("- \"Right direction\" (MFE > MAE) and \"+1 ADR before -0.5 ADR\" are simple path measures in ADR(14) units, without stops, costs, slippage or session windows. Entry is the confirmation close.");
  md.push("- Levels I/II/III are counted from the final peak extreme and can be touched on the confirmation bar itself; level timing is not compared across timeframes.");
  md.push("- The replay is causal: a cycle is confirmed at the close of a bar, and forward outcomes use later 5m bars. Daily ADR context uses completed UTC days only. Gemini noted a generic look-ahead caution; no look-ahead was found in the code.");
  md.push("- This is our coding of the BTMM Peak Formation rule, not Steve Mauro's exact subjective chart reading. M/W and H&S stay human review. Not financial advice.");
  md.push("");
  md.push("## Files");
  md.push("- `out/pf_timeframe_study.json`: all numbers, per-timeframe and per-symbol stats, agreement matrix, filter buckets, GBP detail, every peak.");
  md.push("- `scripts/pf_timeframe_study.mjs`: this script (read-only, no network).");
  fs.writeFileSync(path.join(OUT, "pf_timeframe_study.md"), md.join("\n") + "\n");

  // console summary
  console.log("total symbol-days", totalDays, "peaks", allPeaks.length);
  console.log(mdTable(["TF", "flips", "perSymMonth", "medCycleD", "delayH", "L3%", "n3", "MFE3", "MAE3", "edge3", "win3", "hold3", "trade3", "win5", "hold5", "trade5"], TF_NAMES.map((tf) => {
    const s = tfSummary[tf];
    return [tf, s.flips, fmt(s.flipsPerSymMonth, 2), fmt(s.medGapDays, 2), fmt(s.medDelayH, 1), pctS(s.l3), s.n3, fmt(s.mfe3, 2), fmt(s.mae3, 2), fmt(s.edge3, 2), pctS(s.win3), pctS(s.hold3), pctS(s.trade3), pctS(s.win5), pctS(s.hold5), pctS(s.trade5)];
  })));
  console.log("\nAgreement 15m/1h/2h/4h/1D:");
  for (const key of ["15m|30m", "15m|1h", "15m|2h", "15m|4h", "15m|1D", "1h|2h", "1h|4h", "1h|1D", "2h|4h", "2h|1D", "4h|1D"]) {
    console.log("  " + key + ": " + pctS(agreement[key].pct) + " (" + agreement[key].bars + " bars)");
  }
  console.log("\nFilter (15m flips by higher-TF cycle direction):");
  for (const ref of filterRefs) {
    for (const b of ["agree", "conflict", "none"]) {
      const s = filterOut[ref].cycle[b];
      if (s.n) console.log("  " + ref + " " + b.padEnd(8) + " n=" + String(s.n).padStart(3) + " edge3=" + fmt(s.edge3, 2) + " win3=" + pctS(s.win3) + " hold3=" + pctS(s.hold3) + " trade3=" + pctS(s.trade3));
    }
  }
  console.log("\nFilter (15m flips by higher-TF EMA50 side):");
  for (const ref of filterRefs) {
    for (const b of ["agree", "conflict"]) {
      const s = filterOut[ref].ema[b];
      console.log("  " + ref + " " + b.padEnd(11) + " n=" + String(s.n).padStart(3) + " edge3=" + fmt(s.edge3, 2) + " win3=" + pctS(s.win3) + " hold3=" + pctS(s.hold3) + " trade3=" + pctS(s.trade3));
    }
  }
}

main();
