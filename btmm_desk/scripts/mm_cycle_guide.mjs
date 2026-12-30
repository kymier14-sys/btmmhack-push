#!/usr/bin/env node
// Market maker cycle GUIDE (not a bot, no orders). Built 2026-12-28.
//
// User ask (2026-12-28 ~22:00 UTC): "what if we come up with a [tool] that tries
// to project or predict the market maker cycle template with an overlay of a
// line schematic; instead of creating a bot to trade we just create things that
// guide us to leading us to believable perceived market to trade".
//
// What this script does:
// 1. Reads E8 1-minute data for BTCUSD and NSDQ (cached in data/mm_guide_*.json;
//    --fetch refreshes 40 days read-only from the E8 MCP).
// 2. Resamples to 15m (15-minute bars only), builds the UTC-day Asia box
//    (00:00-07:00) and scans the London template from the 2026-12-28 video study
//    (ETM FX / Steel NQ) and the Steve Mauro MMM PDF notes:
//      ACCUMULATION (Asia box, small range)
//      -> MANIPULATION (wick outside box + close back inside = raid)
//      -> SHIFT (15m close beyond the opposite box edge before 12:30 UTC)
//      -> RETURN / RTO (price back at the broken edge)
//      -> DISTRIBUTION (NY window 13:00-16:00 UTC = 8-11 AM ET, targets:
//         1x box measured move, then PDL/PDH or ADR band).
//    The engine is causal: a state as of time T uses closed bars <= T only.
// 3. Writes a self-contained guide + backtest page (out/mm_cycle_guide/index.html)
//    from scripts/mm_cycle_guide_page.html: candles + box + PDF levels + a line
//    schematic overlay, a replay slider, a guide panel ("what the crowd
//    believes" vs "MM intent", checklist, levels), a BACKTEST tab (mark
//    ENTER LONG / ENTER SHORT / EXIT at the replay bar, saved to the phone
//    server via /api/mm-backtest), a template explainer and a next-session
//    playbook schematic. The same HTML is written to alerts/mm_guide_page.mjs
//    so the phone server can serve it at /mm-guide.
// 4. Writes out/mm_cycle_guide/data.json, guide_report.md and a short text log.
//    Also writes alerts/mm_playbook_data.mjs: the small next-session playbook
//    payload for the MM Playbook home-screen widget (GET /api/mm-playbook).
//
// Research / education only. No orders, no bot, no phone server change. The
// 6-month study (mm_model_study.py, 2026-12-28) showed the mechanical versions
// of these rules had no edge at desk costs; this tool is a lens for reading the
// cycle and staying honest, NOT a profit promise. Not financial advice.
//
// Usage:
//   node btmm_desk/scripts/mm_cycle_guide.mjs                  # cached data -> page + playbook
//   node btmm_desk/scripts/mm_cycle_guide.mjs --fetch          # refresh 40d 1m + all-pair 15m playbook
//   node btmm_desk/scripts/mm_cycle_guide.mjs --fetch-playbook # refresh only the all-pair playbook 15m cache
//   node btmm_desk/scripts/mm_cycle_guide.mjs --selftest       # synthetic rule checks
//   node btmm_desk/scripts/mm_cycle_guide.mjs --diag           # print day states
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(ROOT, "out", "mm_cycle_guide");
const PAGE_TMPL = path.join(HERE, "mm_cycle_guide_page.html");
const CATALOG_FILE = path.join(DATA, "e8_catalog.json"); // E8 catalog copy (all pairs grouped) for the MM Playbook widget
const PLAYBOOK_CACHE = path.join(DATA, "mm_playbook_days.json"); // compact daily summaries of 15m bars per pair

export const DAY = 86400;
export const BAR = 900; // 15-minute bars only (user ask 2026-12-29: 5m chart -> 15m chart solely)
export const TF_LABEL = "15m";
export const ASIA_MIN_BARS = 23; // of 28 possible 15m bars in 00:00-07:00 UTC (old 68 of 84 5m bars)
export const MIN_PREV_BARS = 7; // ~105 min of 15m bars (old 20 x 5m bars)
export const MIN_ADR_BARS = 20; // 5 hours of 15m bars (old 60 x 5m bars)
export const T7 = 7 * 3600;
export const T1230 = 12.5 * 3600;
export const T13 = 13 * 3600;
export const T16 = 16 * 3600;
export const T20 = 20 * 3600;
export const SMALL_BOX_PCT = 0.55; // Asia range <= 0.55 x ADR(14) = "small" (median ~0.44)
export const FETCH_DAYS = 40;
export const EMBED_DAYS = 20;
export const PLAYBOOK_FETCH_DAYS = 26; // 15m history window for the all-pair MM Playbook widget payload
const EPS = 1e-9;
const SYMS = [
  { e8: "BTCUSD", name: "Bitcoin", decimals: 1 },
  { e8: "NSDQ", name: "Nasdaq 100", decimals: 1 },
];

// ------------------------------------------------------------------ helpers
function mean(a) {
  const xs = a.filter((x) => Number.isFinite(x));
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
}
function round(x, d = 1) {
  if (x == null || !Number.isFinite(x)) return x;
  const k = 10 ** d;
  return Math.round(x * k) / k;
}
function fmtPx(x, decimals = 1) {
  if (x == null || !Number.isFinite(x)) return "—";
  return x.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
function pad2(n) {
  return String(n).padStart(2, "0");
}
function hhmm(rel) {
  const s = ((Math.round(rel) % DAY) + DAY) % DAY;
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}`;
}
function dateStr(ds) {
  return new Date(ds * 1000).toISOString().slice(0, 10);
}
function dayLabel(ds) {
  const d = new Date(ds * 1000);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${wd} ${d.getUTCDate()} ${mo}`;
}
function nextWeekday(ds) {
  let t = ds + DAY;
  for (let i = 0; i < 7; i++) {
    const wd = new Date(t * 1000).getUTCDay();
    if (wd !== 0 && wd !== 6) return t;
    t += DAY;
  }
  return t;
}

// ------------------------------------------------------------------ data load / fetch
async function fetchM1(sym, days = FETCH_DAYS) {
  const key = (process.env.E8_API_KEY || "").trim();
  if (!key) throw new Error("E8_API_KEY is not set in this environment.");
  const now = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "e8_trade_history", arguments: { symbol: sym, resolution: "1", from: now - days * DAY, to: now } },
  });
  const res = await fetch("https://trade.e8markets.com/api/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: "Bearer " + key,
    },
    body,
  });
  if (!res.ok) throw new Error(`E8 MCP HTTP ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error("E8 MCP error: " + JSON.stringify(j.error));
  const txt = j.result?.content?.[0]?.text;
  if (!txt) throw new Error("E8 MCP: empty reply");
  const d = JSON.parse(txt);
  const cs = (d.candles || [])
    .map((c) => ({ t: Number(c.timestamp), o: Number(c.open), h: Number(c.high), l: Number(c.low), c: Number(c.close) }))
    .sort((a, b) => a.t - b.t);
  if (!cs.length) throw new Error(`E8 MCP: no candles for ${sym}`);
  const out = { fetchedAt: now, symbol: sym, resolution: "1", days, candles: cs };
  fs.writeFileSync(path.join(DATA, `mm_guide_${sym}.json`), JSON.stringify(out));
  return out;
}

function loadM1(sym) {
  const p = path.join(DATA, `mm_guide_${sym}.json`);
  if (!fs.existsSync(p)) throw new Error(`Missing ${p}; run with --fetch`);
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  const rows = d.candles || d;
  return {
    fetchedAt: d.fetchedAt || null,
    symbol: sym,
    candles: rows
      .map((c) => ({ t: Number(c.t), o: Number(c.o), h: Number(c.h), l: Number(c.l), c: Number(c.c) }))
      .sort((a, b) => a.t - b.t),
  };
}

// ------------------------------------------------------------------ all-pair playbook data (15m)
// The guide page (BTCUSD + NSDQ) reads 40 days of 1m bars. The MM Playbook
// widget can show every pair in the E8 catalog, so for the other pairs we keep
// only compact daily summaries of 15m bars (open, high, low, close, bars, Asia
// box 00:00-07:00) in data/mm_playbook_days.json. The next-session projection
// uses the same rules as the guide: ADR(14) from up to 14 prior full days
// (>= MIN_ADR_BARS bars), latest day with a valid Asia box (>= ASIA_MIN_BARS),
// then buildNext().
export function catalogSymbols() {
  const out = [];
  try {
    const j = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"));
    for (const g of j.groups || []) {
      const group = String(g.key || g.label || "").toLowerCase();
      for (const it of g.items || []) {
        if (!it || !it.symbol || out.some((x) => x.e8 === it.symbol)) continue;
        const guide = SYMS.find((s) => s.e8 === it.symbol);
        out.push({
          e8: it.symbol,
          name: guide ? guide.name : it.e8Name || it.name || it.symbol,
          group,
          prec: Number.isFinite(it.prec) ? it.prec : 2,
          decimals: guide ? guide.decimals : null,
        });
      }
    }
  } catch (_) {
    // Fallback to the guide symbols below.
  }
  for (const s of SYMS) {
    if (!out.some((x) => x.e8 === s.e8)) out.push({ e8: s.e8, name: s.name, group: "", prec: 1, decimals: s.decimals });
  }
  return out;
}

/** Decimals shown by the MM Playbook widget for one symbol (FX 5/3, indices 2, crypto by price size). */
export function playbookDecimals(info, price) {
  if (!info) return 1;
  if (info.e8 === "BTCUSD" || info.e8 === "NSDQ") return 1;
  if (info.decimals != null) return info.decimals;
  if (info.group === "forex") return Math.min(5, Math.max(0, info.prec || 5));
  if (info.group === "crypto") {
    const p = Math.abs(Number(price) || 0);
    if (p >= 100) return 2;
    if (p >= 10) return 3;
    if (p >= 1) return 4;
    if (p >= 0.1) return 5;
    return 6;
  }
  return Math.min(5, Math.max(0, info.prec || 2));
}

async function fetch15mSummary(sym, days = PLAYBOOK_FETCH_DAYS) {
  const key = (process.env.E8_API_KEY || "").trim();
  if (!key) throw new Error("E8_API_KEY is not set in this environment.");
  const now = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "e8_trade_history", arguments: { symbol: sym, resolution: "15", from: now - days * DAY, to: now } },
  });
  const res = await fetch("https://trade.e8markets.com/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: "Bearer " + key },
    body,
  });
  if (!res.ok) throw new Error(`E8 MCP HTTP ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error("E8 MCP error: " + JSON.stringify(j.error));
  const txt = j.result?.content?.[0]?.text;
  if (!txt) throw new Error("E8 MCP: empty reply");
  const d = JSON.parse(txt);
  const cs = (d.candles || [])
    .map((c) => ({ t: Number(c.timestamp), o: Number(c.open), h: Number(c.high), l: Number(c.low), c: Number(c.close) }))
    .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.h) && Number.isFinite(c.l) && Number.isFinite(c.c))
    .sort((a, b) => a.t - b.t);
  if (!cs.length) throw new Error(`E8 MCP: no 15m candles for ${sym}`);
  const map = new Map();
  for (const c of cs) {
    const ds = Math.floor(c.t / DAY) * DAY;
    const inAsia = c.t - ds < T7;
    let x = map.get(ds);
    if (!x) {
      x = { start: ds, open: c.o, high: c.h, low: c.l, close: c.c, n: 1, asiaN: inAsia ? 1 : 0, asiaH: inAsia ? c.h : null, asiaL: inAsia ? c.l : null };
      map.set(ds, x);
    } else {
      if (c.h > x.high) x.high = c.h;
      if (c.l < x.low) x.low = c.l;
      x.close = c.c;
      x.n++;
      if (inAsia) {
        x.asiaN++;
        if (x.asiaH == null || c.h > x.asiaH) x.asiaH = c.h;
        if (x.asiaL == null || c.l < x.asiaL) x.asiaL = c.l;
      }
    }
  }
  const r8 = (v) => (v == null ? null : Math.round(v * 1e8) / 1e8);
  const out = [...map.values()]
    .sort((a, b) => a.start - b.start)
    .map((x) => ({
      start: x.start,
      open: r8(x.open),
      high: r8(x.high),
      low: r8(x.low),
      close: r8(x.close),
      n: x.n,
      asiaN: x.asiaN,
      asiaH: r8(x.asiaH),
      asiaL: r8(x.asiaL),
    }));
  return { fetchedAt: now, resolution: "15", days: out };
}

function readPlaybookCache() {
  try {
    const j = JSON.parse(fs.readFileSync(PLAYBOOK_CACHE, "utf8"));
    if (j && j.symbols) return j;
  } catch (_) {}
  return { v: 1, fetchedAt: 0, symbols: {} };
}

async function refreshPlaybookCache(cache, force) {
  const list = catalogSymbols().filter((s) => s.e8 !== "BTCUSD" && s.e8 !== "NSDQ");
  let changed = false;
  for (const info of list) {
    const have = cache.symbols[info.e8];
    if (!force && have && Array.isArray(have.days) && have.days.length) continue;
    try {
      const t0 = Date.now();
      const got = await fetch15mSummary(info.e8);
      cache.symbols[info.e8] = got;
      changed = true;
      console.log(`fetched playbook ${info.e8}: ${got.days.length} days in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
    } catch (e) {
      console.warn(`playbook fetch ${info.e8} failed: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  if (changed) {
    cache.v = 1;
    cache.fetchedAt = Math.floor(Date.now() / 1000);
    fs.writeFileSync(PLAYBOOK_CACHE, JSON.stringify(cache));
    console.log(`wrote ${PLAYBOOK_CACHE} (${(fs.statSync(PLAYBOOK_CACHE).size / 1024).toFixed(0)} KB)`);
  }
  return cache;
}

/** Latest day with a valid Asia box and its ADR(14) from compact 15m daily summaries (same rules as buildSymbol). */
export function latestForPlaybook(days) {
  let latest = null;
  if (!Array.isArray(days)) return null;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const prior = days.slice(0, i).filter((x) => x.n >= MIN_ADR_BARS && x.high > x.low);
    const adr = prior.length >= 5 ? mean(prior.slice(-14).map((x) => x.high - x.low)) : null;
    if (!adr) continue;
    if (!(d.asiaN >= ASIA_MIN_BARS) || !(d.asiaH > d.asiaL)) continue;
    latest = { start: d.start, lastPrice: d.close, dh: d.high, dl: d.low, adr };
  }
  return latest;
}

// ------------------------------------------------------------------ engine
export function resampleBars(m1) {
  const map = new Map();
  for (const c of m1) {
    const b = Math.floor(c.t / BAR) * BAR;
    const x = map.get(b);
    if (!x) map.set(b, { t: b, o: c.o, h: c.h, l: c.l, c: c.c });
    else {
      if (c.h > x.h) x.h = c.h;
      if (c.l < x.l) x.l = c.l;
      x.c = c.c;
    }
  }
  return [...map.values()].sort((a, b) => a.t - b.t);
}

function target2For(plan, H, L, R, dayOpen, adr, pdh, pdl) {
  const t1 = plan === "short" ? L - R : H + R;
  const cands = [];
  if (plan === "short") {
    if (pdl != null && pdl < t1 - EPS) cands.push({ px: pdl, src: "PDL" });
    if (adr != null && dayOpen != null) {
      const a = dayOpen - adr;
      if (a < t1 - EPS) cands.push({ px: a, src: "ADR band" });
    }
    cands.sort((a, b) => b.px - a.px); // nearest below T1 first
  } else {
    if (pdh != null && pdh > t1 + EPS) cands.push({ px: pdh, src: "PDH" });
    if (adr != null && dayOpen != null) {
      const a = dayOpen + adr;
      if (a > t1 + EPS) cands.push({ px: a, src: "ADR band" });
    }
    cands.sort((a, b) => a.px - b.px); // nearest above T1 first
  }
  if (cands.length) return { t1, t2: cands[0].px, t2Src: cands[0].src };
  return { t1, t2: plan === "short" ? t1 - 0.5 * R : t1 + 0.5 * R, t2Src: "1.5R" };
}

function emptyEvents() {
  return {
    breach: null,
    raid: null,
    shift: null,
    lateShift: null,
    trapFailed: null,
    doubleSweep: null,
    rto: null,
    stopLevel: null,
    hitT1: null,
    hitT2: null,
    stop: null,
  };
}

// Events on closed 15m bars of one UTC day. All times are seconds from 00:00 UTC
// at the CLOSE of the bar (a 15m bar closing at 07:30 has t = 27000).
export function findEvents(d) {
  const E = emptyEvents();
  const { bars, asia, adr, dayOpen, pdh, pdl } = d;
  if (!asia.valid) return E;
  const H = asia.h;
  const L = asia.l;
  const R = asia.r;
  if (!(R > 0)) return E;

  // Targets for both sides (used even before a raid, for the conditional overlay).
  d.targets = {
    short: target2For("short", H, L, R, dayOpen, adr, pdh, pdl),
    long: target2For("long", H, L, R, dayOpen, adr, pdh, pdl),
  };
  E.targets = d.targets;

  // London bars: closed inside 07:00-12:30 UTC (15m bar closes 07:15 .. 12:30).
  const london = bars.filter((b) => b.t > T7 && b.t <= T1230);
  // 1) first edge breach
  let bi = -1;
  let side = null;
  for (let i = 0; i < london.length; i++) {
    const b = london[i];
    const up = b.h > H + EPS;
    const dn = b.l < L - EPS;
    if (up || dn) {
      bi = i;
      side = up && dn ? (b.h - H >= L - b.l ? "up" : "down") : up ? "up" : "down";
      E.breach = { side, t: b.t, px: side === "up" ? b.h : b.l };
      break;
    }
  }
  if (bi < 0) return E;

  // 2) raid: first close back INSIDE the box within 4 bars of the breach.
  //    (strict = same bar; multi = within the next 4 bars; up to 60 min on 15m)
  let raidEnd = -1;
  for (let j = bi; j < Math.min(london.length, bi + 5); j++) {
    const b = london[j];
    const inside = b.c < H - EPS && b.c > L + EPS;
    if (side === "up") {
      if (b.c < L - EPS) break; // closed through the other side first: no trap
      if (inside) {
        raidEnd = j;
        break;
      }
    } else {
      if (b.c > H + EPS) break;
      if (inside) {
        raidEnd = j;
        break;
      }
    }
  }
  if (raidEnd < 0) return E;

  let ext = side === "up" ? -Infinity : Infinity;
  for (let j = bi; j <= raidEnd; j++) {
    const b = london[j];
    if (side === "up") ext = Math.max(ext, b.h);
    else ext = Math.min(ext, b.l);
  }
  E.raid = { side, startT: london[bi].t, endT: london[raidEnd].t, extreme: ext, kind: raidEnd === bi ? "strict" : "multi" };

  // 3) after the raid: trap failed (close beyond the raided edge), opposite
  //    sweep (double sweep), or shift (close beyond opposite edge) by 12:30.
  for (let j = raidEnd + 1; j < london.length; j++) {
    const b = london[j];
    if (side === "up") {
      if (!E.doubleSweep && b.l < L - EPS && b.c > L + EPS && b.c < H - EPS) E.doubleSweep = { t: b.t, px: b.l };
      if (b.c > H + EPS) {
        E.trapFailed = { t: b.t, px: b.c };
        break;
      }
      if (b.c < L - EPS) {
        E.shift = { side: "short", t: b.t, px: b.c };
        break;
      }
    } else {
      if (!E.doubleSweep && b.h > H + EPS && b.c < H - EPS && b.c > L + EPS) E.doubleSweep = { t: b.t, px: b.h };
      if (b.c < L - EPS) {
        E.trapFailed = { t: b.t, px: b.c };
        break;
      }
      if (b.c > H + EPS) {
        E.shift = { side: "long", t: b.t, px: b.c };
        break;
      }
    }
  }

  // 4) late shift (after 12:30, by 20:00) noted for the expired state.
  if (!E.shift && !E.trapFailed) {
    for (const b of bars) {
      if (b.t <= T1230 || b.t > T20) continue;
      if (side === "up" && b.c < L - EPS) {
        E.lateShift = { side: "short", t: b.t, px: b.c };
        break;
      }
      if (side === "down" && b.c > H + EPS) {
        E.lateShift = { side: "long", t: b.t, px: b.c };
        break;
      }
    }
  }

  const plan = E.shift ? E.shift.side : side === "up" ? "short" : "long";
  E.plan = plan;
  const tgs = d.targets[plan];
  E.stopLevel = plan === "short" ? E.raid.extreme + 0.1 * R : E.raid.extreme - 0.1 * R;

  if (E.shift) {
    const short = E.shift.side === "short";
    // 5) RTO: first return to the broken edge after the shift (by 20:00 UTC)
    for (const b of bars) {
      if (b.t <= E.shift.t || b.t > T20) continue;
      if (short && b.h >= L - EPS) {
        E.rto = { t: b.t, px: L };
        break;
      }
      if (!short && b.l <= H + EPS) {
        E.rto = { t: b.t, px: H };
        break;
      }
    }
    // 6) outcome scan after the shift (to 20:00 UTC): stop, T1, T2 first touches
    for (const b of bars) {
      if (b.t <= E.shift.t || b.t > T20) continue;
      if (short) {
        if (!E.stop && b.h >= E.stopLevel - EPS) E.stop = { t: b.t, px: E.stopLevel };
        if (!E.hitT1 && b.l <= tgs.t1 + EPS) E.hitT1 = { t: b.t, px: tgs.t1 };
        if (!E.hitT2 && b.l <= tgs.t2 + EPS) E.hitT2 = { t: b.t, px: tgs.t2 };
      } else {
        if (!E.stop && b.l <= E.stopLevel + EPS) E.stop = { t: b.t, px: E.stopLevel };
        if (!E.hitT1 && b.h >= tgs.t1 - EPS) E.hitT1 = { t: b.t, px: tgs.t1 };
        if (!E.hitT2 && b.h >= tgs.t2 - EPS) E.hitT2 = { t: b.t, px: tgs.t2 };
      }
    }
  }
  return E;
}

function toneFor(key, stopFirst) {
  if (key === "cycle_long" || key === "cycle_short") return stopFirst ? "bad" : "good";
  if (key === "trap_failed") return "bad";
  if (key === "raid_only") return "warn";
  if (key === "breakout") return "warn";
  return "grey";
}

export function resultOf(d) {
  const E = d.events;
  if (!d.asia.valid) return { key: "invalid", tone: "grey", label: "No Asia box", short: "No box" };
  if (E.raid && E.shift) {
    const short = E.shift.side === "short";
    const key = short ? "cycle_short" : "cycle_long";
    const stopFirst = !!E.stop && (!E.hitT1 || E.stop.t < E.hitT1.t);
    let sub = "time";
    let subLabel = "window exit";
    if (stopFirst) {
      sub = "stopped";
      subLabel = "stopped";
    } else if (E.hitT2) {
      sub = "t2";
      subLabel = "T1+T2 hit";
    } else if (E.hitT1) {
      sub = "t1";
      subLabel = "T1 hit";
    } else if (E.rto) {
      sub = "rto_notarget";
      subLabel = "RTO, no target";
    } else {
      sub = "no_rto";
      subLabel = "no RTO, no target";
    }
    return {
      key,
      sub,
      side: E.shift.side,
      tone: toneFor(key, stopFirst),
      label: `${short ? "Short" : "Long"} cycle · ${subLabel}`,
      short: short ? "Short cycle" : "Long cycle",
      subLabel,
    };
  }
  if (E.raid && E.trapFailed) return { key: "trap_failed", side: E.raid.side, tone: "bad", label: "Trap failed", short: "Trap failed" };
  if (E.raid) {
    return {
      key: "raid_only",
      side: E.raid.side,
      tone: "warn",
      label: E.lateShift ? "Raid only · late shift after 12:30" : "Raid only · no shift by 12:30",
      short: "Raid only",
    };
  }
  if (E.breach) return { key: "breakout", side: E.breach.side, tone: "warn", label: "Breakout, no trap", short: "Breakout" };
  return { key: "no_raid", tone: "grey", label: "No raid · no cycle", short: "No raid" };
}

export function stateAt(d, T) {
  const A = d.asia;
  const E = d.events;
  const out = { t: Math.round(T) };
  if (!A.valid) {
    return { ...out, key: "invalid_box", bias: "none", mode: "none", plan: null, step: 0, tone: "grey", failed: true, status: "Not enough Asia bars for a valid box" };
  }
  const H = A.h;
  const L = A.l;
  const plan = E.raid ? (E.shift ? E.shift.side : E.raid.side === "up" ? "short" : "long") : null;
  const biasCycle = plan;
  if (T < T7) {
    return {
      ...out,
      key: "accumulation",
      bias: "none",
      mode: "conditional",
      plan: null,
      step: 1,
      tone: "gold",
      failed: false,
      status: `Asia box forms until 07:00 UTC · ${Math.max(0, Math.ceil((T7 - T) / BAR))} bars left`,
    };
  }
  const shiftDone = E.shift && E.shift.t <= T;
  const stopFirst = !!E.stop && (!E.hitT1 || E.stop.t < E.hitT1.t);

  if (shiftDone) {
    const side = E.shift.side;
    if (stopFirst && E.stop.t <= T) {
      return {
        ...out,
        key: "invalidated",
        bias: side,
        mode: "cycle",
        plan: side,
        step: 5,
        tone: "bad",
        failed: true,
        status: `Stop hit ${hhmm(E.stop.t)} UTC — raid extreme taken out`,
      };
    }
    if (E.hitT1 && E.hitT1.t <= T) {
      const t2 = E.hitT2 && E.hitT2.t <= T;
      return {
        ...out,
        key: "complete",
        bias: side,
        mode: "cycle",
        plan: side,
        step: 5,
        tone: t2 ? "good" : "good",
        failed: false,
        status: `${t2 ? "T2" : "T1"} hit ${hhmm((t2 ? E.hitT2 : E.hitT1).t)} UTC`,
      };
    }
    if (T >= T16) {
      return {
        ...out,
        key: "window_over",
        bias: side,
        mode: "cycle",
        plan: side,
        step: 5,
        tone: "grey",
        failed: false,
        status: "16:00 UTC passed · T1 not hit",
      };
    }
    if (T >= T13) {
      return {
        ...out,
        key: "distribution",
        bias: side,
        mode: "cycle",
        plan: side,
        step: 5,
        tone: side === "short" ? "red" : "green",
        failed: false,
        noRto: !(E.rto && E.rto.t <= T),
        status: E.rto && E.rto.t <= T ? `NY window · RTO was ${hhmm(E.rto.t)} UTC` : "NY window · no RTO yet — do not chase",
      };
    }
    if (E.rto && E.rto.t <= T) {
      return {
        ...out,
        key: "rto",
        bias: side,
        mode: "cycle",
        plan: side,
        step: 4,
        tone: side === "short" ? "red" : "green",
        failed: false,
        status: `Return to edge ${hhmm(E.rto.t)} UTC — entry zone`,
      };
    }
    return {
      ...out,
      key: "shift",
      bias: side,
      mode: "cycle",
      plan: side,
      step: 3,
      tone: side === "short" ? "red" : "green",
      failed: false,
      status: `Shift ${hhmm(E.shift.t)} UTC — waiting for return to the edge`,
    };
  }

  // No shift yet.
  if (E.raid && E.trapFailed && E.trapFailed.t <= T) {
    const side = E.raid.side;
    return {
      ...out,
      key: "trap_failed",
      bias: side === "up" ? "long" : "short",
      mode: "breakout",
      plan: null,
      step: 2,
      tone: "bad",
      failed: true,
      status: `Close back beyond the raided edge ${hhmm(E.trapFailed.t)} UTC — sweep failed`,
    };
  }
  if (T >= T1230) {
    if (E.raid) {
      if (E.lateShift && E.lateShift.t <= T) {
        return {
          ...out,
          key: "expired",
          bias: "none",
          mode: "none",
          plan: biasCycle,
          step: 2,
          tone: "grey",
          failed: true,
          status: `Raid ${hhmm(E.raid.endT)} UTC · late shift ${hhmm(E.lateShift.t)} UTC (after 12:30, low quality)`,
        };
      }
      return {
        ...out,
        key: "expired",
        bias: "none",
        mode: "none",
        plan: biasCycle,
        step: 2,
        tone: "grey",
        failed: true,
        status: `Raid ${hhmm(E.raid.endT)} UTC · no shift by 12:30 UTC`,
      };
    }
    if (E.breach) {
      return {
        ...out,
        key: "breakout",
        bias: E.breach.side === "up" ? "long" : "short",
        mode: "breakout",
        plan: null,
        step: 2,
        tone: "warn",
        failed: true,
        status: `Price accepted outside the box from ${hhmm(E.breach.t)} UTC`,
      };
    }
    return { ...out, key: "no_raid", bias: "none", mode: "none", plan: null, step: 2, tone: "grey", failed: true, status: "No edge taken in London" };
  }
  if (E.raid && E.raid.endT <= T) {
    return {
      ...out,
      key: "manipulation",
      bias: biasCycle,
      mode: "cycle",
      plan: biasCycle,
      step: 2,
      tone: "warn",
      failed: false,
      status: `Raid ${hhmm(E.raid.endT)} UTC (${E.raid.kind}) · waiting for shift before 12:30 UTC`,
    };
  }
  if (E.breach && E.breach.t <= T) {
    return {
      ...out,
      key: "breach",
      bias: "none",
      mode: "conditional",
      plan: null,
      step: 2,
      tone: "warn",
      failed: false,
      status: E.raid ? "Price outside the box · watching for a close back inside" : "Price outside the box · no trap yet",
    };
  }
  return {
    ...out,
    key: "london_wait",
    bias: "none",
    mode: "conditional",
    plan: null,
    step: 2,
    tone: "gold",
    failed: false,
    status: "London open · waiting for the first raid of the box edges",
  };
}

function buildTimeline(d) {
  const E = d.events;
  const lastT = d.bars.length ? d.bars[d.bars.length - 1].t : 0;
  const ts = new Set([0, T7, T1230, T13, T16, T20, lastT]);
  for (const k of ["breach", "raid", "trapFailed", "shift", "lateShift", "rto", "hitT1", "hitT2", "stop", "doubleSweep"]) {
    const e = E[k];
    if (!e) continue;
    if (e.startT != null && e.startT <= lastT) ts.add(e.startT);
    if (e.endT != null && e.endT <= lastT) ts.add(e.endT);
    if (e.t != null && e.t <= lastT) ts.add(e.t);
  }
  // Collapse points at or before the previous boundary + a point just after each
  // session boundary so the state at T=12:30 / 16:00 flips exactly on time.
  const times = [...ts].filter((t) => t >= 0 && t <= lastT).sort((a, b) => a - b);
  const out = [];
  for (const t of times) {
    const s = stateAt(d, t);
    const prev = out[out.length - 1];
    // keep all boundary times; skip only duplicates of the same key + status at the same time
    if (prev && prev.t === s.t) continue;
    out.push(s);
  }
  // Ensure a state entry exists for the end of available data.
  if (!out.length || out[out.length - 1].t < lastT) out.push(stateAt(d, lastT));
  return out;
}

export function buildDay(ds, bars15, prevDay, adr) {
  // bars: only those in this UTC day; stored with t = close time relative to ds
  const bars = bars15.filter((b) => b.t - ds >= 0 && b.t - ds < DAY).map((b) => ({ t: b.t - ds + BAR, o: b.o, h: b.h, l: b.l, c: b.c }));
  // (b.t is the bucket start; keep only buckets that start inside this UTC day;
  //  +BAR = close time, so closes run 00:15 .. 24:00)
  const n = bars.length;
  const asiaBars = bars.filter((b) => b.t <= T7);
  const H = asiaBars.length ? Math.max(...asiaBars.map((b) => b.h)) : null;
  const L = asiaBars.length ? Math.min(...asiaBars.map((b) => b.l)) : null;
  const M = H != null ? (H + L) / 2 : null;
  const R = H != null ? H - L : null;
  const asia = { valid: asiaBars.length >= ASIA_MIN_BARS && R > 0, bars: asiaBars.length, h: H, l: L, m: M, r: R };
  const dayOpen = bars.length ? bars[0].o : null;
  const d = {
    start: ds,
    date: dateStr(ds),
    label: dayLabel(ds),
    dayOpen,
    n,
    pdh: prevDay && prevDay.n >= MIN_PREV_BARS ? prevDay.dh : null,
    pdl: prevDay && prevDay.n >= MIN_PREV_BARS ? prevDay.dl : null,
    dh: n ? Math.max(...bars.map((b) => b.h)) : null,
    dl: n ? Math.min(...bars.map((b) => b.l)) : null,
    range: n ? Math.max(...bars.map((b) => b.h)) - Math.min(...bars.map((b) => b.l)) : 0,
    adr: adr ?? null,
    asia,
    bars,
  };
  d.pct = d.adr && asia.r != null ? asia.r / d.adr : null;
  d.smallBox = d.pct != null ? d.pct <= SMALL_BOX_PCT : null;
  d.events = findEvents(d);
  d.result = resultOf(d);
  d.timeline = buildTimeline(d);
  // last state as of the last available bar
  d.lastT = bars.length ? bars[bars.length - 1].t : 0;
  d.lastPrice = bars.length ? bars[bars.length - 1].c : null;
  return d;
}

export function buildSymbol(symInfo, raw) {
  const m1 = raw.candles;
  const bars15 = resampleBars(m1);
  const allStarts = [...new Set(bars15.map((b) => Math.floor(b.t / DAY) * DAY))].sort((a, b) => a - b);
  const all = [];
  for (const ds of allStarts) {
    let prev = null;
    for (let k = all.length - 1; k >= 0; k--) {
      if (all[k].n >= MIN_PREV_BARS) {
        prev = all[k];
        break;
      }
    }
    // ADR(14): mean range of the last up-to-14 prior full days (>= 5 hours of 15m bars)
    const priorRanges = all
      .filter((x) => x.n >= MIN_ADR_BARS && Number.isFinite(x.range))
      .slice(-14)
      .map((x) => x.range);
    const adr = priorRanges.length >= 5 ? mean(priorRanges) : null;
    const d = buildDay(ds, bars15, prev, adr);
    all.push(d);
  }
  // Keep the last EMBED_DAYS days with a valid Asia box.
  const validDays = all.filter((d) => d.asia.valid);
  const keep = validDays.slice(-EMBED_DAYS);
  const days = keep.map((d) => ({
    start: d.start,
    date: d.date,
    label: d.label,
    dayOpen: round(d.dayOpen, 2),
    pdh: round(d.pdh, 2),
    pdl: round(d.pdl, 2),
    dh: round(d.dh, 2),
    dl: round(d.dl, 2),
    adr: round(d.adr, 2),
    pct: round(d.pct, 4),
    smallBox: d.smallBox,
    asia: {
      valid: d.asia.valid,
      bars: d.asia.bars,
      h: round(d.asia.h, 2),
      l: round(d.asia.l, 2),
      m: round(d.asia.m, 2),
      r: round(d.asia.r, 2),
    },
    targets: {
      short: { t1: round(d.targets?.short?.t1, 2), t2: round(d.targets?.short?.t2, 2), t2Src: d.targets?.short?.t2Src || "1.5R" },
      long: { t1: round(d.targets?.long?.t1, 2), t2: round(d.targets?.long?.t2, 2), t2Src: d.targets?.long?.t2Src || "1.5R" },
    },
    events: mapEvents(d.events),
    result: d.result,
    timeline: d.timeline,
    lastT: d.lastT,
    lastPrice: round(d.lastPrice, 2),
    complete: d.start + DAY <= (raw.fetchedAt || Math.floor(Date.now() / 1000)) - 3600,
    bars: d.bars.map((b) => [b.t, round(b.o, 2), round(b.h, 2), round(b.l, 2), round(b.c, 2)]),
  }));
  // stats over ALL valid days in the 40-day cache (not only the embedded 20)
  const vd = all.filter((d) => d.asia.valid);
  const cnt = {};
  for (const d of vd) cnt[d.result.key] = (cnt[d.result.key] || 0) + 1;
  const stats = {
    days: vd.length,
    windowFrom: vd.length ? vd[0].date : null,
    windowTo: vd.length ? vd[vd.length - 1].date : null,
    cycle: (cnt.cycle_short || 0) + (cnt.cycle_long || 0),
    cycleShort: cnt.cycle_short || 0,
    cycleLong: cnt.cycle_long || 0,
    cycleT1: vd.filter((d) => d.result.key.startsWith("cycle") && (d.result.sub === "t1" || d.result.sub === "t2")).length,
    cycleStopped: vd.filter((d) => d.result.sub === "stopped").length,
    raidOnly: cnt.raid_only || 0,
    trapFailed: cnt.trap_failed || 0,
    breakout: cnt.breakout || 0,
    noRaid: cnt.no_raid || 0,
    raidDays: vd.filter((d) => d.events.raid).length,
    smallBoxPct: round((vd.filter((d) => d.smallBox).length / Math.max(1, vd.length)) * 100, 1),
    medianBoxPct: round(median(vd.map((d) => d.pct).filter((x) => x != null)), 3),
  };
  const latest = days[days.length - 1];
  const next = buildNext(symInfo, latest, raw);
  return {
    e8: symInfo.e8,
    name: symInfo.name,
    decimals: symInfo.decimals,
    fetchedAt: raw.fetchedAt || null,
    days,
    stats,
    next,
    lastPrice: latest ? latest.lastPrice : null,
    lastTs: latest ? latest.start + latest.lastT : null,
    // latest full-day state for the report
    latestState: latest ? stateAtInternal(latest) : null,
  };
}

function mapEvents(E) {
  const pick = (e) => (e ? { ...e, t: round(e.t, 0), px: round(e.px, 2) } : null);
  const out = {
    breach: pick(E.breach),
    raid: E.raid ? { side: E.raid.side, startT: E.raid.startT, endT: E.raid.endT, extreme: round(E.raid.extreme, 2), kind: E.raid.kind } : null,
    shift: pick(E.shift),
    lateShift: pick(E.lateShift),
    trapFailed: pick(E.trapFailed),
    doubleSweep: pick(E.doubleSweep),
    rto: pick(E.rto),
    stopLevel: round(E.stopLevel, 2),
    hitT1: pick(E.hitT1),
    hitT2: pick(E.hitT2),
    stop: pick(E.stop),
    plan: E.plan || null,
  };
  return out;
}

function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function stateAtInternal(day) {
  // day is the embedded (rounded) day; timeline is already computed from full data
  return day.timeline[day.timeline.length - 1];
}

export function buildNext(symInfo, latest, raw) {
  const close = latest.lastPrice;
  const adr = latest.adr;
  // Round levels to the decimals of this symbol (BTCUSD / NSDQ keep 1 decimal;
  // FX 5 or 3, indices and commodities 2, crypto by price size).
  const dec = symInfo && Number.isInteger(symInfo.decimals) ? symInfo.decimals : 1;
  const R1 = (x) => round(x, dec);
  const boxR = R1(0.45 * adr); // median Asia range / ADR over the 6m sample ~0.44-0.45
  const boxH = R1(close + boxR / 2);
  const boxL = R1(close - boxR / 2);
  const R = R1(boxH - boxL);
  const nextStart = nextWeekday(latest.start);
  const pdh = latest.dh;
  const pdl = latest.dl;
  const dayOpenProxy = close; // next day open is not known; use last close for the ADR rails
  const bearT = target2For("short", boxH, boxL, R, dayOpenProxy, adr, pdh, pdl);
  const bullT = target2For("long", boxH, boxL, R, dayOpenProxy, adr, pdh, pdl);
  const bearRaid = R1(boxH + 0.3 * R);
  const bullRaid = R1(boxL - 0.3 * R);
  return {
    date: dateStr(nextStart),
    label: dayLabel(nextStart),
    lastClose: R1(close),
    adr: adr,
    boxR: R,
    boxH,
    boxL,
    boxM: R1((boxH + boxL) / 2),
    adrUp: R1(dayOpenProxy + adr),
    adrDn: R1(dayOpenProxy - adr),
    pdh: R1(pdh),
    pdl: R1(pdl),
    bear: {
      raid: bearRaid,
      stop: R1(bearRaid + 0.1 * R),
      shift: boxL,
      rto: boxL,
      t1: R1(bearT.t1),
      t2: R1(bearT.t2),
      t2Src: bearT.t2Src,
    },
    bull: {
      raid: bullRaid,
      stop: R1(bullRaid - 0.1 * R),
      shift: boxH,
      rto: boxH,
      t1: R1(bullT.t1),
      t2: R1(bullT.t2),
      t2Src: bullT.t2Src,
    },
  };
}

// ------------------------------------------------------------------ state copy
export const STATE_COPY = {
  accumulation: {
    title: "ACCUMULATION",
    chip: "ASIA BOX FORMING",
    crowd: "Quiet range. Breakout traders park stops just outside both edges.",
    mm: "Build inventory inside the box. The raid is being prepared.",
    guide: "Wait. Mark Asia high, low and mid. No trade inside the box.",
  },
  london_wait: {
    title: "LONDON OPEN · HUNTING",
    chip: "WAITING FOR THE RAID",
    crowd: "The range is still boring. Breakout orders wait at the edges.",
    mm: "Hunt stops on one side. The first break is usually the trap.",
    guide: "Wait for a wick outside the box and a close back inside (the raid).",
  },
  breach: {
    title: "EDGE BREACH · NO TRAP YET",
    chip: "WATCH THE EDGE",
    crowd: "Breakout! Join the move.",
    mm: "Could be a raid forming, or real acceptance. Not decided.",
    guide: "No close back inside = no trap. Do not fade it yet. Watch the edge.",
  },
  manipulation: {
    title: "MANIPULATION · RAID SET",
    chip: "WAITING FOR SHIFT",
    crowd: "The breakout failed. Traders chase the reversal.",
    mm: "Stops are taken and inventory is filled. Now it needs a body close beyond the opposite edge.",
    guide: "Wait for a 15m close beyond the opposite box edge before 12:30 UTC. No shift = no cycle.",
  },
  trap_failed: {
    title: "TRAP FAILED",
    chip: "SWEEP DID NOT HOLD",
    crowd: "The original breakout is back on.",
    mm: "The sweep did not hold. The reversal template failed.",
    guide: "Stand aside. Do not force the reversal. The trend day may continue.",
  },
  shift: {
    title: "SHIFT · CYCLE CONFIRMED",
    chip: "CYCLE CONFIRMED",
    crowd: "Breakout confirmed! Chase the breakdown.",
    mm: "Displacement started. Late orders will be filled on a return to the edge.",
    guide: "Wait for the return to the broken edge (RTO) or the OB/FVG. Do not chase the far edge.",
  },
  rto: {
    title: "RETURN · ENTRY ZONE",
    chip: "RTO AT THE EDGE",
    crowd: "Pullback to sell/buy better.",
    mm: "Last fill before delivery toward opposing liquidity.",
    guide: "Textbook entry zone. Stop beyond the raid extreme + 10% of the box. Targets: T1 measured move, T2 magnet.",
  },
  distribution: {
    title: "DISTRIBUTION · DELIVERY",
    chip: "NY WINDOW",
    crowd: "The trend is real. Chase the move.",
    mm: "Deliver price to opposing liquidity (box measured move, PDL/PDH, ADR band).",
    guide: "Manage to targets. Time stop: 16:00 UTC (11:00 ET), end of the PDF best hours.",
  },
  complete: {
    title: "CYCLE COMPLETE · TARGET HIT",
    chip: "T1 / T2 REACHED",
    crowd: "Trend followers pile in late.",
    mm: "Inventory is delivered into the waiting orders.",
    guide: "The template played out. Do not chase the end of the move; wait for the next cycle.",
  },
  invalidated: {
    title: "STOPPED · TEMPLATE FAILED",
    chip: "RAID EXTREME TAKEN",
    crowd: "The reversal failed; breakout traders win.",
    mm: "The sweep was real acceptance. The cycle is invalid.",
    guide: "Exit. The template failed; no revenge trade.",
  },
  expired: {
    title: "RAID ONLY · NO SHIFT",
    chip: "NO CONFIRMED CYCLE",
    crowd: "Chop. Breakout traders get chopped both ways.",
    mm: "The stops were taken, but no distribution leg started in London.",
    guide: "No confirmed cycle. Stand aside. The next session gets a fresh template.",
  },
  no_raid: {
    title: "NO RAID · NO CYCLE",
    chip: "NO CYCLE",
    crowd: "Nothing to see; the range continues.",
    mm: "No stop run, no inventory fill, no cycle.",
    guide: "No cycle. Re-check the next session.",
  },
  breakout: {
    title: "BREAKOUT · NO TRAP",
    chip: "ACCEPTANCE, NOT A REVERSAL",
    crowd: "Breakout traders finally get their move.",
    mm: "Trend delivery, not a reversal cycle. No raid happened.",
    guide: "No reversal template. Do not fade the breakout. Re-check tomorrow.",
  },
  window_over: {
    title: "WINDOW OVER",
    chip: "AFTER 16:00 UTC",
    crowd: "Late traders chase the move.",
    mm: "The distribution window is closing.",
    guide: "Best hours are over. Manage or close; plan the next session.",
  },
  invalid_box: {
    title: "NO VALID ASIA BOX",
    chip: "TEMPLATE N/A",
    crowd: "Gaps and thin data.",
    mm: "No clean accumulation; the template does not apply.",
    guide: "Wait for the next session.",
  },
};

export const TEMPLATE = {
  phases: [
    { n: 1, key: "accumulation", name: "ACCUMULATION", utc: "00:00–07:00 UTC", et: "19:00–02:00 ET", what: "Small Asia box. High, low and mid." },
    { n: 2, key: "manipulation", name: "MANIPULATION", utc: "07:00–12:30 UTC", et: "02:00–07:30 ET", what: "Wick outside the box, close back inside (raid)." },
    { n: 3, key: "shift", name: "SHIFT", utc: "before 12:30 UTC", et: "before 07:30 ET", what: "15m body close beyond the opposite box edge." },
    { n: 4, key: "rto", name: "RETURN", utc: "London → NY open", et: "03:00–08:00 ET", what: "Price returns to the broken edge (RTO / OB / FVG)." },
    { n: 5, key: "distribution", name: "DISTRIBUTION", utc: "13:00–16:00 UTC", et: "08:00–11:00 ET", what: "Run to T1 (1× box) and T2 (PDL/PDH or ADR band)." },
  ],
  smallBoxPct: SMALL_BOX_PCT,
  barSec: BAR,
  timeframe: TF_LABEL,
  asiaMinBars: ASIA_MIN_BARS,
  asiaBars: Math.round(T7 / BAR),
  raidBars: 4,
  shiftDeadline: "12:30 UTC",
  window: "13:00–16:00 UTC",
};

// ------------------------------------------------------------------ page data
function buildGuideData(syms) {
  const now = Math.floor(Date.now() / 1000);
  const symbols = {};
  for (const s of syms) symbols[s.e8] = s;
  return {
    generatedAt: now,
    generatedAtIso: new Date(now * 1000).toISOString(),
    template: TEMPLATE,
    copy: STATE_COPY,
    order: SYMS.map((s) => s.e8),
    symbols,
    notes: {
      guideOnly: true,
      disclaimer: "Guide only. No orders, no signal bot. The 6-month mechanical test of the sweep → shift → entry rules had no edge at desk costs; use this to read the cycle and stay honest. Not financial advice.",
    },
  };
}

// Compact next-session playbook payload for the MM Playbook home-screen widget.
// The widget only needs the next-session projection per symbol (15m guide data).
export function buildPlaybook(data, all = null) {
  const symbols = {};
  const order = [];
  const list = Array.isArray(all) && all.length
    ? all
    : data.order.map((sym) => {
        const s = data.symbols[sym];
        const def = SYMS.find((x) => x.e8 === sym) || { name: sym, decimals: 1 };
        return { e8: sym, name: def.name, decimals: def.decimals, next: s.next };
      });
  for (const s of list) {
    if (!s || !s.e8 || !s.next) continue;
    symbols[s.e8] = {
      e8: s.e8,
      name: s.name || s.e8,
      decimals: Number.isFinite(s.decimals) ? s.decimals : 1,
      next: s.next,
    };
    order.push(s.e8);
  }
  return {
    v: 1,
    generatedAt: data.generatedAt,
    generatedAtIso: data.generatedAtIso,
    timeframe: TF_LABEL,
    barSec: BAR,
    source: "MM Cycle Guide - next session playbook",
    order,
    symbols,
    notes: {
      guideOnly: true,
      readOnly: true,
      disclaimer: data.notes && data.notes.disclaimer ? data.notes.disclaimer : "Guide only. No orders. Not financial advice.",
    },
  };
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ------------------------------------------------------------------ report
function reportMd(data) {
  const L = [];
  const gen = new Date(data.generatedAt * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  L.push("# Market maker cycle guide (15-minute bars): BTCUSD + NSDQ");
  L.push("");
  L.push(`Generated ${gen}. Guide only. No orders. Not financial advice.`);
  L.push("");
  L.push("## What this is");
  L.push("");
  L.push("A guide tool, not a trading bot. It draws the market maker cycle template from the 2026-12-28 video study (ETM FX, Steel NQ, Traders Reality) and the Steve Mauro MMM PDF notes as a line schematic over the BTCUSD and NSDQ 15-minute chart. Every rule uses closed 15-minute bars only (no 5-minute bars). It reads the cycle in five phases:");
  L.push("");
  L.push("1. **Accumulation** - Asia box 00:00-07:00 UTC (19:00-02:00 ET); needs a small range (<= 0.55 x ADR(14)).");
  L.push("2. **Manipulation** - London 07:00-12:30 UTC: wick outside the box and a close back inside (the raid) within 4 bars (15m bars, up to 60 min after the breach bar).");
  L.push("3. **Shift** - 15m body close beyond the opposite box edge before 12:30 UTC.");
  L.push("4. **Return (RTO)** - price comes back to the broken edge (the entry zone).");
  L.push("5. **Distribution** - NY best hours 13:00-16:00 UTC (8-11 AM ET): target 1 = 1x box measured move; target 2 = PDL/PDH or ADR(14) band; time stop 16:00 UTC.");
  L.push("");
  L.push("At every step the guide shows the two stories: **what the crowd believes** (the perceived market) and **what the market maker likely intends**. A second panel projects the same template for the next session.");
  L.push("");
  L.push("## Latest session read (E8 1m data resampled to closed 15m bars)");
  L.push("");
  for (const sym of data.order) {
    const s = data.symbols[sym];
    const d = s.days[s.days.length - 1];
    const E = d.events;
    const st = d.timeline[d.timeline.length - 1];
    const copy = STATE_COPY[st.key] || STATE_COPY.no_raid;
    L.push(`### ${sym} (${s.name}) - ${d.label} (${d.date})`);
    L.push("");
    L.push(`- Data to ${hhmm(d.lastT)} UTC; last price ${fmtPx(d.lastPrice)}.`);
    L.push(`- ADR(14) ${fmtPx(d.adr)}. Asia box ${fmtPx(d.asia.l)} - ${fmtPx(d.asia.h)} (mid ${fmtPx(d.asia.m)}), range ${fmtPx(d.asia.r)} = ${(d.pct * 100).toFixed(0)}% of ADR -> ${d.smallBox ? "small (valid accumulation)" : "wide (caution: not a small Asian range)"}.`);
    L.push(`- Prior day high/low: ${fmtPx(d.pdh)} / ${fmtPx(d.pdl)}. Day open ${fmtPx(d.dayOpen)}.`);
    if (E.breach) L.push(`- First edge breach: ${E.breach.side === "up" ? "above Asia high" : "below Asia low"} at ${hhmm(E.breach.t)} UTC.`);
    if (E.raid) L.push(`- Raid: swept the Asia ${E.raid.side === "up" ? "high" : "low"} to ${fmtPx(E.raid.extreme)} and closed back inside at ${hhmm(E.raid.endT)} UTC (${E.raid.kind === "strict" ? "one bar" : "multi-bar"}).`);
    if (E.shift) L.push(`- Shift: 15m close ${E.shift.side === "short" ? "below Asia low" : "above Asia high"} at ${hhmm(E.shift.t)} UTC (${fmtPx(E.shift.px)}).`);
    if (E.rto) L.push(`- RTO: back at the broken edge at ${hhmm(E.rto.t)} UTC.`);
    if (E.hitT1) L.push(`- T1 hit at ${hhmm(E.hitT1.t)} UTC (${fmtPx(E.hitT1.px)}).`);
    if (E.stop) L.push(`- Stop level touched at ${hhmm(E.stop.t)} UTC (${fmtPx(E.stop.px)}).`);
    if (E.lateShift) L.push(`- Late shift at ${hhmm(E.lateShift.t)} UTC (after 12:30, outside the London window, low quality).`);
    L.push(`- **State: ${copy.title}** - ${st.status}.`);
    L.push(`- Crowd believes: ${copy.crowd}`);
    L.push(`- MM intent: ${copy.mm}`);
    L.push(`- Guide: ${copy.guide}`);
    if (E.plan) {
      const tg = d.targets[E.plan];
      L.push(`- Template levels (${E.plan} attempt): shift ${fmtPx(E.plan === "short" ? d.asia.l : d.asia.h)}, invalidation ${fmtPx(E.stopLevel)}, T1 ${fmtPx(tg.t1)}, T2 ${fmtPx(tg.t2)} (${tg.t2Src}).`);
    }
    L.push("");
  }
  L.push("## Base rates in the 40-day cache");
  L.push("");
  L.push("| Symbol | Valid sessions | Window | Raid days | Full cycle (raid+shift) | T1 hit | Stopped | Raid only | Trap failed | Breakout (no trap) | No raid | Small box share | Median box / ADR |");
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const sym of data.order) {
    const s = data.symbols[sym];
    const q = s.stats;
    L.push(`| ${sym} | ${q.days} | ${q.windowFrom} .. ${q.windowTo} | ${q.raidDays} | ${q.cycle} (${q.cycleShort}S / ${q.cycleLong}L) | ${q.cycleT1} | ${q.cycleStopped} | ${q.raidOnly} | ${q.trapFailed} | ${q.breakout} | ${q.noRaid} | ${q.smallBoxPct}% | ${(q.medianBoxPct * 100).toFixed(0)}% |`);
  }
  L.push("");
  L.push("The full raid -> shift cycle is rare: most sessions end as trap failed, raid only, breakout or no raid. That matches the 6-month study (`out/mm_model/report.md`): the strict London cycle almost never completed, and the mechanical sweep -> structure -> FVG/OB entries had no edge at desk costs. The guide is for reading context and avoiding forced trades, not a promise of profit.");
  L.push("");
  L.push("## Next-session playbook (schematic projection)");
  L.push("");
  L.push("These numbers use the last close and 14-day ADR; the real Asia box replaces the projected box after 07:00 UTC. They are scenario levels, not orders.");
  L.push("");
  for (const sym of data.order) {
    const s = data.symbols[sym];
    const n = s.next;
    L.push(`### ${sym} -> next weekday session ${n.label} (${n.date})`);
    L.push("");
    L.push(`- Last close ${fmtPx(n.lastClose)}; ADR(14) ${fmtPx(n.adr)}; projected Asia box ${fmtPx(n.boxL)} - ${fmtPx(n.boxH)} (range ${fmtPx(n.boxR)} = 0.45 x ADR); PDF rails: PDL ${fmtPx(n.pdl)}, PDH ${fmtPx(n.pdh)}, ADR -1x ${fmtPx(n.adrDn)}, ADR +1x ${fmtPx(n.adrUp)}.`);
    L.push(`- **Bearish cycle:** sweep above ${fmtPx(n.boxH)} to about ${fmtPx(n.bear.raid)} (invalidation above ${fmtPx(n.bear.stop)}) -> 15m close below ${fmtPx(n.bear.shift)} -> RTO at ${fmtPx(n.bear.rto)} -> T1 ${fmtPx(n.bear.t1)}, T2 ${fmtPx(n.bear.t2)} (${n.bear.t2Src}).`);
    L.push(`- **Bullish cycle:** sweep below ${fmtPx(n.boxL)} to about ${fmtPx(n.bull.raid)} (invalidation below ${fmtPx(n.bull.stop)}) -> 15m close above ${fmtPx(n.bull.shift)} -> RTO at ${fmtPx(n.bull.rto)} -> T1 ${fmtPx(n.bull.t1)}, T2 ${fmtPx(n.bull.t2)} (${n.bull.t2Src}).`);
    L.push("- Rule: no raid + close back inside, or no shift before 12:30 UTC = no cycle. Do not force it.");
    L.push("");
  }
  L.push("## Files");
  L.push("");
  L.push("- `btmm_desk/scripts/mm_cycle_guide.mjs` - data build, phase engine, page + report generator.");
  L.push("- `btmm_desk/scripts/mm_cycle_guide_page.html` - page template (HTML/CSS/JS canvas renderer).");
  L.push("- `btmm_desk/out/mm_cycle_guide/index.html` - self-contained guide page (open this).");
  L.push("- `btmm_desk/out/mm_cycle_guide/data.json` - computed days, phases, schematic inputs.");
  L.push("- `btmm_desk/out/mm_cycle_guide/guide_report.md` - this report.");
  L.push("- `btmm_desk/data/mm_guide_BTCUSD.json`, `mm_guide_NSDQ.json` - 40-day E8 1m cache.");
  L.push("- Prior study: `btmm_desk/out/mm_model/report.md`.");
  L.push("");
  L.push("## Limits");
  L.push("");
  L.push("- The videos give no stop, target distance, bar window or box threshold; the 4-bar raid, 23-bar Asia minimum (of 28), 0.55 x ADR small-box rule, 10% stop buffer and 1x box target are desk choices.");
  L.push("- The phase engine uses closed 15m bars only, resampled from E8 1m data (crypto 24/7; NSDQ has a daily break / holidays). Times are UTC; ET = UTC-5 in winter.");
  L.push("- The next-session box is an estimate from the last close and 0.45 x ADR, not a forecast. Replace it with the real box at 07:00 UTC.");
  L.push("- No orders, no bot, no phone server change. Not financial advice.");
  L.push("");
  return L.join("\n");
}

// ------------------------------------------------------------------ selftest
function mkDayFromBars(ymd, barsSpec, adr = 100, pdh = null, pdl = null) {
  // barsSpec: [[relCloseSec, o,h,l,c], ...]
  const ds = Math.floor(Date.parse(ymd + "T00:00:00Z") / 1000);
  const bars = barsSpec.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
  const asiaBars = bars.filter((b) => b.t <= T7);
  const H = Math.max(...asiaBars.map((b) => b.h));
  const L = Math.min(...asiaBars.map((b) => b.l));
  const d = {
    start: ds,
    date: ymd,
    label: ymd,
    dayOpen: bars[0].o,
    n: bars.length,
    pdh,
    pdl,
    dh: Math.max(...bars.map((b) => b.h)),
    dl: Math.min(...bars.map((b) => b.l)),
    adr,
    asia: { valid: asiaBars.length >= ASIA_MIN_BARS && H > L, bars: asiaBars.length, h: H, l: L, m: (H + L) / 2, r: H - L },
    bars,
  };
  d.pct = d.adr ? d.asia.r / d.adr : null;
  d.smallBox = d.pct != null ? d.pct <= SMALL_BOX_PCT : null;
  d.events = findEvents(d);
  d.result = resultOf(d);
  d.timeline = buildTimeline(d);
  return d;
}

function synthDay(ymd, { raidSide = "up", raidCloseBack = true, shift = true, shiftLate = false, trapFail = false, box = [90, 110], adr = 100, pdh = 140, pdl = 60 } = {}) {
  const [L, H] = box;
  const spec = [];
  // Asia: 28 bars 00:00-07:00 (15m closes 900..25200) touching the box edges exactly
  for (let i = 1; i <= 28; i++) {
    const t = i * BAR;
    const c = i % 2 ? L : H;
    spec.push([t, c, c, c, c]);
  }
  // helper to add a bar at close time t
  const add = (t, o, h, l, c) => spec.push([t, o, h, l, c]);
  // London flat bars up to raid time
  let t = T7 + BAR;
  while (t < 8 * 3600) {
    add(t, (L + H) / 2, (L + H) / 2 + 1, (L + H) / 2 - 1, (L + H) / 2);
    t += BAR;
  }
  if (raidSide === "up") {
    // breach above H at 08:15: strict = close back inside same bar; multi = close
    // outside first, then close back inside at 08:30; false = accept outside.
    if (raidCloseBack === "multi") {
      add(8 * 3600 + BAR, 100, H + 6, 99, H + 3);
      add(8 * 3600 + 2 * BAR, H + 3, H + 8, H + 2, H - 4);
      t = 8 * 3600 + 3 * BAR;
    } else if (raidCloseBack) {
      add(8 * 3600 + BAR, 100, H + 6, 99, H - 6);
      t = 8 * 3600 + 2 * BAR;
    } else {
      // acceptance: stay outside the box through London (closes above H)
      for (let x = 8 * 3600 + BAR; x <= T1230; x += BAR) add(x, H + 4, H + 6, H + 1, H + 4);
      t = T1230 + BAR;
    }
  } else {
    if (raidCloseBack === "multi") {
      add(8 * 3600 + BAR, 100, 101, L - 3, L + 2);
      add(8 * 3600 + 2 * BAR, L + 2, L + 8, L + 1, L + 6);
      t = 8 * 3600 + 3 * BAR;
    } else if (raidCloseBack) {
      add(8 * 3600 + BAR, 100, 101, L - 6, L + 6);
      t = 8 * 3600 + 2 * BAR;
    } else {
      for (let x = 8 * 3600 + BAR; x <= T1230; x += BAR) add(x, L - 4, L - 1, L - 6, L - 4);
      t = T1230 + BAR;
    }
  }
  const flatUntil = (endT) => {
    while (t < endT) {
      const c = (L + H) / 2;
      add(t, c, c + 1, c - 1, c);
      t += BAR;
    }
  };
  if (raidCloseBack === false) {
    // acceptance day: keep flat outside the box to the end
    let c = raidSide === "up" ? H + 4 : L - 4;
    while (t <= T20 + BAR) {
      add(t, c, c + 2, c - 2, c);
      t += BAR;
    }
  } else {
  flatUntil(9 * 3600);
  if (trapFail) {
    if (raidSide === "up") add(9 * 3600 + BAR, 100, H + 12, 99, H + 10);
    else add(9 * 3600 + BAR, 100, 101, L - 12, L - 10);
    t = 9 * 3600 + 2 * BAR;
  } else if (shift && !shiftLate) {
    if (raidSide === "up") add(9 * 3600 + BAR, H - 6, H - 2, L - 10, L - 8);
    else add(9 * 3600 + BAR, L + 6, H + 10, L + 2, H + 8);
    t = 9 * 3600 + 2 * BAR;
  }
  flatUntil(10 * 3600);
  if (shift && !shiftLate && !trapFail) {
    // RTO bar back to the broken edge
    if (raidSide === "up") {
      add(10 * 3600 + BAR, L - 10, L + 3, L - 12, L - 8);
      add(10 * 3600 + 2 * BAR, L - 8, L - 2, L - 14, L - 10);
    } else {
      add(10 * 3600 + BAR, H + 10, H + 12, H - 2, H + 8);
      add(10 * 3600 + 2 * BAR, H + 8, H + 10, H + 2, H + 6);
    }
    t = 10 * 3600 + 3 * BAR;
  }
  flatUntil(13 * 3600);
  if (shift && !shiftLate && !trapFail) {
    // distribution to T1 (2R from edge: box R=20)
    if (raidSide === "up") {
      const t1 = L - (H - L);
      add(14 * 3600 + BAR, L - 10, L - 6, t1 - 4, t1 + 2);
    } else {
      const t1 = H + (H - L);
      add(14 * 3600 + BAR, H + 10, t1 + 4, H + 6, t1 - 2);
    }
    t = 14 * 3600 + 2 * BAR;
  }
  if (shiftLate) {
    // keep flat until 13:30, then shift at 13:45 (late)
    flatUntil(13 * 3600 + 1800);
    const lateT = 13 * 3600 + 3 * BAR; // 13:45
    if (raidSide === "up") add(lateT, L + 10, L + 12, L - 10, L - 8);
    else add(lateT, H - 10, H + 10, H - 12, H + 8);
    t = lateT + BAR;
  }
  flatUntil(T16 + 1800 >= t ? T16 + 1800 : t + BAR);
  // finish rest of the day flat at last close up to 20:15
  let last = spec[spec.length - 1][4];
  while (t <= T20 + BAR) {
    add(t, last, last + 1, last - 1, last);
    t += BAR;
  }
  }
  // sort + dedupe (spec built in order; keep last per t)
  const byT = new Map();
  for (const s of spec) byT.set(s[0], s);
  return mkDayFromBars(ymd, [...byT.values()].sort((a, b) => a[0] - b[0]), adr, pdh, pdl);
}

export function selftest() {
  let pass = 0;
  let fail = 0;
  const ok = (name, cond, extra = "") => {
    if (cond) {
      pass++;
      console.log(`  PASS ${name}`);
    } else {
      fail++;
      console.log(`  FAIL ${name} ${extra}`);
    }
  };
  console.log("mm_cycle_guide selftest");
  // 0. resample: 1m bars -> 15m buckets only (BAR = 900)
  const rs = resampleBars([
    { t: 0, o: 100, h: 101, l: 99, c: 100 },
    { t: 300, o: 100, h: 105, l: 98, c: 104 },
    { t: 600, o: 104, h: 104, l: 97, c: 103 },
    { t: 900, o: 103, h: 106, l: 102, c: 105 },
  ]);
  ok("15m resample: 1m bars -> 15m buckets, OHLC correct", BAR === 900 && rs.length === 2 && rs[0].t === 0 && rs[0].o === 100 && rs[0].h === 105 && rs[0].l === 97 && rs[0].c === 103 && rs[1].t === 900 && rs[1].o === 103 && rs[1].c === 105, JSON.stringify(rs));
  // 1. bearish cycle: raid up, shift short, RTO, T1 hit
  const d1 = synthDay("2026-12-01", { raidSide: "up", raidCloseBack: true, shift: true });
  ok("bear: Asia box 28 15m bars, valid, small (20% ADR)", d1.asia.valid && d1.asia.bars === 28 && d1.asia.h === 110 && d1.asia.l === 90 && d1.smallBox === true, JSON.stringify(d1.asia));
  ok("bear: strict raid up at 08:15 (one-bar wick, extreme 116)", d1.events.raid && d1.events.raid.side === "up" && d1.events.raid.kind === "strict" && d1.events.raid.extreme === 116 && d1.events.raid.endT === 8 * 3600 + BAR, JSON.stringify(d1.events.raid));
  ok("bear: shift short detected", d1.events.shift && d1.events.shift.side === "short", JSON.stringify(d1.events.shift));
  ok("bear: RTO detected at L", d1.events.rto && d1.events.rto.px === 90, JSON.stringify(d1.events.rto));
  ok("bear: T1 = L - R = 70 hit", d1.targets.short.t1 === 70 && d1.events.hitT1 && d1.events.hitT1.px === 70, JSON.stringify({ t: d1.targets.short, h: d1.events.hitT1 }));
  ok("bear: result cycle_short + T1", d1.result.key === "cycle_short" && d1.result.sub === "t1", JSON.stringify(d1.result));
  ok("bear: stopLevel = raid extreme + 2 (10% of 20)", Math.abs(d1.events.stopLevel - (d1.events.raid.extreme + 2)) < 1e-9, String(d1.events.stopLevel));
  // timeline: 06:00 accumulation, 08:15 manipulation, 09:15 shift, 10:15 rto, 13:00 distribution, 14:15 complete
  const st = (d, T) => {
    let s = null;
    for (const e of d.timeline) if (e.t <= T) s = e;
    return s;
  };
  ok("bear timeline 06:00 accumulation", st(d1, 6 * 3600).key === "accumulation", JSON.stringify(st(d1, 6 * 3600)));
  ok("bear timeline 08:15 manipulation (strict raid done on the breach bar)", st(d1, 8 * 3600 + BAR).key === "manipulation", JSON.stringify(st(d1, 8 * 3600 + BAR)));
  ok("bear timeline 09:15 shift", st(d1, 9 * 3600 + BAR).key === "shift", JSON.stringify(st(d1, 9 * 3600 + BAR)));
  ok("bear timeline 10:15 rto", st(d1, 10 * 3600 + BAR).key === "rto", JSON.stringify(st(d1, 10 * 3600 + BAR)));
  ok("bear timeline 13:00 distribution", st(d1, 13 * 3600).key === "distribution", JSON.stringify(st(d1, 13 * 3600)));
  ok("bear timeline 14:15 complete", st(d1, 14 * 3600 + BAR).key === "complete", JSON.stringify(st(d1, 14 * 3600 + BAR)));

  // 2. bullish mirror
  const d2 = synthDay("2026-12-02", { raidSide: "down", raidCloseBack: true, shift: true });
  ok("bull: raid down, shift long, T1 hit", d2.events.raid?.side === "down" && d2.events.shift?.side === "long" && d2.result.key === "cycle_long" && d2.result.sub === "t1", JSON.stringify(d2.result));
  ok("bull: T1 = H + R = 130 hit", d2.targets.long.t1 === 130 && d2.events.hitT1?.px === 130, JSON.stringify({ t: d2.targets.long, h: d2.events.hitT1 }));

  // 3. raid only (no shift by 12:30) -> expired
  const d3 = synthDay("2026-12-03", { raidSide: "up", raidCloseBack: true, shift: false });
  ok("raid only: expired at 12:30", d3.result.key === "raid_only" && st(d3, 12.5 * 3600).key === "expired" && st(d3, 9 * 3600).key === "manipulation", JSON.stringify(d3.result));
  ok("raid only: plan short, T1 not hit", d3.events.plan === "short" && !d3.events.hitT1 && d3.targets.short.t1 === 70);

  // 4. late shift after 12:30 -> expired + lateShift note
  const d4 = synthDay("2026-12-04", { raidSide: "up", raidCloseBack: true, shift: true, shiftLate: true });
  ok("late shift: raid only + lateShift recorded", d4.result.key === "raid_only" && !!d4.events.lateShift && d4.events.shift === null, JSON.stringify(d4.result));

  // 5. acceptance (no close back inside) -> breakout
  const d5 = synthDay("2026-12-07", { raidSide: "up", raidCloseBack: false });
  ok("acceptance: no raid, breakout up", d5.events.raid === null && d5.result.key === "breakout" && d5.result.side === "up", JSON.stringify(d5.result));
  ok("acceptance: breakout state at 08:15 is breach, at 12:30 breakout", st(d5, 8 * 3600 + BAR).key === "breach" && st(d5, 12.5 * 3600).key === "breakout");

  // 6. trap failed (close beyond raided edge after raid) -> trap_failed
  const d6 = synthDay("2026-12-08", { raidSide: "up", raidCloseBack: true, shift: false, trapFail: true });
  ok("trap failed: result trap_failed", d6.result.key === "trap_failed" && !!d6.events.trapFailed, JSON.stringify(d6.result));

  // 7. no raid -> no_raid (flat day strictly inside the Asia box edges)
  const flatSpec = [];
  for (let i = 1; i <= 28; i++) flatSpec.push([i * BAR, 100, 105, 95, 100]);
  let tt = T7 + BAR;
  while (tt <= T20 + BAR) {
    flatSpec.push([tt, 100, 104, 96, 100]);
    tt += BAR;
  }
  const d7b = mkDayFromBars("2026-12-10", flatSpec, 100, 140, 60);
  ok("no raid: no_raid", d7b.result.key === "no_raid" && d7b.events.raid === null && st(d7b, 12.5 * 3600).key === "no_raid", JSON.stringify(d7b.result));

  // 8. multi-bar raid kind + breach state between the breach bar and the close-back bar
  const d8 = synthDay("2026-12-11", { raidSide: "up", raidCloseBack: "multi", shift: true });
  ok("multi-bar raid: kind multi, extreme H+8, shift + T1", d8.events.raid?.kind === "multi" && d8.events.raid?.extreme === 118 && d8.result.key === "cycle_short" && d8.result.sub === "t1", JSON.stringify({ raid: d8.events.raid, res: d8.result }));
  ok("multi-bar timeline: 08:15 breach, 08:30 manipulation", st(d8, 8 * 3600 + BAR).key === "breach" && st(d8, 8 * 3600 + 2 * BAR).key === "manipulation", JSON.stringify({ a: st(d8, 8 * 3600 + BAR), b: st(d8, 8 * 3600 + 2 * BAR) }));
  ok("strict raid: kind strict (one-bar wick)", d2.events.raid?.kind === "strict", JSON.stringify(d2.events.raid));

  // 9. ADR small box threshold (20% ADR = small, 60% ADR = wide)
  const wideSpec = [];
  for (let i = 1; i <= 28; i++) wideSpec.push([i * BAR, 100, 110, 90, 100]);
  tt = T7 + BAR;
  while (tt <= T20 + BAR) {
    wideSpec.push([tt, 100, 104, 96, 100]);
    tt += BAR;
  }
  const dWide = mkDayFromBars("2026-12-12", wideSpec, 33, 140, 60);
  ok("smallBox: 20% ADR true, wide 60% false", d1.smallBox === true && dWide.smallBox === false, JSON.stringify({ p: d1.pct, w: dWide.pct }));

  console.log(`selftest: ${pass} pass, ${fail} fail`);
  return fail === 0 ? 0 : 1;
}

// ------------------------------------------------------------------ diag
function diag(data) {
  for (const sym of data.order) {
    const s = data.symbols[sym];
    console.log(`\n==== ${sym} (${s.days.length} embedded days; stats ${s.stats.days} valid, from ${s.stats.windowFrom})`);
    console.log("stats:", JSON.stringify(s.stats));
    for (const d of s.days.slice(-8)) {
      const st = d.timeline[d.timeline.length - 1];
      const E = d.events;
      console.log(
        `${d.date} box ${d.asia.l}-${d.asia.h} (${(d.pct * 100).toFixed(0)}%AD)`,
        `raid ${E.raid ? E.raid.side + "@" + hhmm(E.raid.endT) + "(" + E.raid.kind + ")" : "-"}`,
        `shift ${E.shift ? E.shift.side + "@" + hhmm(E.shift.t) : "-"}`,
        `rto ${E.rto ? hhmm(E.rto.t) : "-"}`,
        `T1 ${E.hitT1 ? hhmm(E.hitT1.t) : "-"}`,
        `stop ${E.stop ? hhmm(E.stop.t) : "-"}`,
        `late ${E.lateShift ? hhmm(E.lateShift.t) : "-"}`,
        `=> ${d.result.key}/${d.result.sub || ""} | last state ${st.key}: ${st.status}`
      );
    }
    console.log("next:", JSON.stringify(s.next));
  }
}

// ------------------------------------------------------------------ main
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) {
    process.exit(selftest());
  }
  const doFetch = args.includes("--fetch");
  const doFetchPlaybook = doFetch || args.includes("--fetch-playbook");
  fs.mkdirSync(OUT, { recursive: true });
  const syms = [];
  for (const info of SYMS) {
    let raw;
    if (doFetch) {
      const t0 = Date.now();
      raw = await fetchM1(info.e8, FETCH_DAYS);
      console.log(`fetched ${info.e8}: ${raw.candles.length} 1m bars in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } else {
      raw = loadM1(info.e8);
    }
    const built = buildSymbol(info, raw);
    syms.push(built);
  }
  const data = buildGuideData(syms);
  fs.writeFileSync(path.join(OUT, "data.json"), JSON.stringify(data));
  fs.writeFileSync(path.join(OUT, "guide_report.md"), reportMd(data));
  // Phone server widget payload (worker.mjs serves GET /api/mm-playbook): all E8 catalog pairs.
  const playbookCache = await refreshPlaybookCache(readPlaybookCache(), doFetchPlaybook);
  const cat = catalogSymbols();
  const allPlaybook = [];
  for (const info of cat) {
    const g = data.symbols[info.e8];
    if (g && g.next) {
      allPlaybook.push({ e8: info.e8, name: info.name, decimals: g.decimals || 1, next: g.next });
      continue;
    }
    const c = playbookCache.symbols[info.e8];
    if (!c || !Array.isArray(c.days)) {
      console.warn(`playbook: no cached 15m data for ${info.e8} (run with --fetch-playbook)`);
      continue;
    }
    const latest = latestForPlaybook(c.days);
    if (!latest) {
      console.warn(`playbook: no valid session for ${info.e8}`);
      continue;
    }
    // Do not show a projection for a session that is already in the past (e.g. a
    // market with too few Asia bars on the latest trading days).
    const todayStart = Math.floor(Date.now() / 1000 / DAY) * DAY;
    if (nextWeekday(latest.start) < todayStart) {
      console.warn(`playbook: latest valid session for ${info.e8} is stale (${dateStr(latest.start)}); skipped`);
      continue;
    }
    const dec = playbookDecimals(info, latest.lastPrice);
    allPlaybook.push({ e8: info.e8, name: info.name, decimals: dec, next: buildNext({ e8: info.e8, name: info.name, decimals: dec }, latest) });
  }
  const playbook = buildPlaybook(data, allPlaybook);
  const alertsPlaybook = path.resolve(ROOT, "..", "alerts", "mm_playbook_data.mjs");
  fs.writeFileSync(
    alertsPlaybook,
    "// Generated by btmm_desk/scripts/mm_cycle_guide.mjs. Do not edit by hand.\n" +
      "// Compact next-session playbook data for the MM Playbook widget (GET /api/mm-playbook).\n" +
      "export const MM_PLAYBOOK = " + JSON.stringify(playbook) + ";\n"
  );
  console.log(`wrote ${alertsPlaybook} (${(fs.statSync(alertsPlaybook).size / 1024).toFixed(1)} KB, ${playbook.order.length} of ${cat.length} pairs)`);
  let html = null;
  if (fs.existsSync(PAGE_TMPL)) {
    const tmpl = fs.readFileSync(PAGE_TMPL, "utf8");
    if (!tmpl.includes("__MM_GUIDE_DATA__")) throw new Error("page template has no __MM_GUIDE_DATA__ placeholder");
    html = tmpl.replace("__MM_GUIDE_DATA__", () => JSON.stringify(data));
    fs.writeFileSync(path.join(OUT, "index.html"), html);
  } else {
    console.log("page template not found, skipped index.html");
  }
  if (html) {
    // Phone server page module (worker.mjs serves it at /mm-guide and /api/mm-backtest).
    const alertsPage = path.resolve(ROOT, "..", "alerts", "mm_guide_page.mjs");
    fs.writeFileSync(
      alertsPage,
      "// Generated by btmm_desk/scripts/mm_cycle_guide.mjs. Do not edit by hand.\n" +
        "// Self-contained MM Cycle Guide + Backtest page served at /mm-guide.\n" +
        "export const MM_GUIDE_PAGE_HTML = " + JSON.stringify(html) + ";\n"
    );
    console.log(`wrote ${alertsPage} (${(fs.statSync(alertsPage).size / 1024).toFixed(0)} KB)`);
  }
  console.log(`wrote ${OUT}/data.json (${(fs.statSync(path.join(OUT, "data.json")).size / 1024).toFixed(0)} KB)`);
  if (fs.existsSync(path.join(OUT, "index.html"))) console.log(`wrote ${OUT}/index.html (${(fs.statSync(path.join(OUT, "index.html")).size / 1024).toFixed(0)} KB)`);
  console.log(`wrote ${OUT}/guide_report.md`);
  if (args.includes("--diag")) diag(data);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
