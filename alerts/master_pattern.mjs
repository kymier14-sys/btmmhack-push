// BTMMHACK Master Pattern alerts (TODO item 6): "box confirmed" and "back at
// the sensitive level". Alert only. No orders. Not financial advice.
//
// JS port of the widget's Master Pattern rules (MasterPattern.java, look B):
//   - swing high / low: 3 higher highs / 3 lower lows on the left and 3 on the
//     right (3 + 3 fractals); two swings of the same type in a row keep the
//     more extreme one (simple zigzag);
//   - contraction: 2 lower swing highs + 2 higher swing lows in a row (four
//     alternating swings H-L-H-L or L-H-L-H); overlapping windows merge;
//   - box = highest high and lowest low of the zone (first swing bar to last
//     swing bar); centre = (box high + box low) / 2 = sensitive level;
//   - expansion legs in the 20 bars after the zone: leg 1 = lowest low below
//     the box low, leg 2 = first high above the box high after leg 1 (the
//     highest high up to that bar); the box is confirmed when both exist;
//   - the last 5 boxes are kept.
//
// Alerts (closed candles only, t + tfSec <= now; the forming candle never
// fires and a box never repaints; no M1 alerts):
//   - kind "confirmed": once per box, on the first run whose closed candles
//     confirm it. candleTs = the leg 2 candle.
//   - kind "level": once per box, the first later closed candle (bar index >
//     leg 2) that trades across the centre level (low <= centre <= high).
// State lives in st.mpAlerts = { v, seen: { "<TF>|<SYM>|<boxStartTs>|<boxEndTs>|<kind>": ts } }
// (the 400 newest entries are kept). A trigger candle that closed more than
// MP_MAX_AGE_SEC before now is recorded as seen but sends no alert (no burst
// after downtime, no old boxes on the first run).

export const MP_VERSION = 1;
export const MP_LEFT = 3;
export const MP_RIGHT = 3;
export const MP_CONFIRM_BARS = 20;
export const MP_MAX_BOXES = 6; // v3.51: 6 boxes kept (was 5), same as MasterPattern.java (MP box-count chip on the widget)
export const MP_MAX_AGE_SEC = 1800; // a trigger candle that closed longer ago does not alert
export const MP_KINDS = ["confirmed", "level"];
export const MP_SEEN_KEEP = 400;

/** Watch-list chart sources: closed candles only, t + tfSec <= now. */
export const MP_TFS = [
  { tf: "H1", tfSec: 3600, key: "h1charts", rows: "h1" },
  { tf: "M15", tfSec: 900, key: "m15charts", rows: "m15" },
  { tf: "H8", tfSec: 28800, key: "h8charts", rows: "h8" },
];

export function emptyMasterPatternAlerts() {
  return { v: MP_VERSION, seen: {} };
}

function fmtPrice(v, prec) {
  const p = Math.max(0, Math.min(8, Number.isInteger(prec) ? prec : 2));
  return Number(v).toFixed(p);
}

/** Rows [t,o,h,l,c] or objects {t,o,h,l,c} (also timestamp/open/high/low/close) -> sorted candles. */
export function normCandles(cands) {
  const out = [];
  for (const c of Array.isArray(cands) ? cands : []) {
    let t, o, h, l, cl;
    if (Array.isArray(c) && c.length >= 5) {
      t = Number(c[0]);
      o = Number(c[1]);
      h = Number(c[2]);
      l = Number(c[3]);
      cl = Number(c[4]);
    } else if (c && typeof c === "object") {
      t = Number(c.t != null ? c.t : c.timestamp);
      o = Number(c.o != null ? c.o : c.open);
      h = Number(c.h != null ? c.h : c.high);
      l = Number(c.l != null ? c.l : c.low);
      cl = Number(c.c != null ? c.c : c.close);
    } else {
      continue;
    }
    if (![t, o, h, l, cl].every(Number.isFinite)) continue;
    out.push({ t, o, h, l, c: cl });
  }
  out.sort((a, b) => a.t - b.t);
  const dedup = [];
  for (const c of out) {
    if (dedup.length && dedup[dedup.length - 1].t === c.t) dedup[dedup.length - 1] = c;
    else dedup.push(c);
  }
  return dedup;
}

/** Highest high and lowest low of the bars [start, end] plus the centre price. */
function setHL(cs, b) {
  let h = -Infinity;
  let l = Infinity;
  for (let i = b.start; i <= b.end; i++) {
    const c = cs[i];
    if (c.h > h) h = c.h;
    if (c.l < l) l = c.l;
  }
  b.hi = h;
  b.lo = l;
  b.centre = (h + l) * 0.5;
}

/**
 * Detect the contraction boxes of one candle list (oldest first, at most the
 * last 5). Pure port of MasterPattern.detect (MasterPattern.java).
 * Returns [{ start, end, hi, lo, centre, confirmed, leg1, leg2, leg1Low, leg2High }].
 */
export function detect(cands) {
  const cs = normCandles(cands);
  const out = [];
  if (cs.length < 2 * MP_LEFT + 2) return out;
  const n = cs.length;

  // 1. Swing highs / lows (3 left + 3 right) and a simple zigzag.
  const sw = []; // { i, high }
  for (let i = MP_LEFT; i < n - MP_RIGHT; i++) {
    const c = cs[i];
    let high = true;
    let low = true;
    for (let k = 1; k <= MP_LEFT && (high || low); k++) {
      const a = cs[i - k];
      if (c.h <= a.h) high = false;
      if (c.l >= a.l) low = false;
    }
    for (let k = 1; k <= MP_RIGHT && (high || low); k++) {
      const a = cs[i + k];
      if (c.h <= a.h) high = false;
      if (c.l >= a.l) low = false;
    }
    if (high === low) continue; // no swing, or an outside bar (both): skipped
    if (sw.length) {
      const last = sw[sw.length - 1];
      if (last.high === high) {
        const lp = last.high ? cs[last.i].h : cs[last.i].l;
        const np = high ? c.h : c.l;
        if (high ? np > lp : np < lp) last.i = i;
        continue;
      }
    }
    sw.push({ i, high });
  }

  // 2. Contraction zones: 2 lower swing highs + 2 higher swing lows in a row.
  for (let k = 3; k < sw.length; k++) {
    const w0 = sw[k - 3];
    const w1 = sw[k - 2];
    const w2 = sw[k - 1];
    const w3 = sw[k];
    let ok;
    if (w0.high) {
      // H L H L: w2 lower high than w0, w3 higher low than w1
      ok = cs[w2.i].h < cs[w0.i].h && cs[w3.i].l > cs[w1.i].l;
    } else {
      // L H L H: w2 higher low than w0, w3 lower high than w1
      ok = cs[w2.i].l > cs[w0.i].l && cs[w3.i].h < cs[w1.i].h;
    }
    if (!ok) continue;
    const a = w0.i;
    const b = w3.i;
    if (out.length) {
      const last = out[out.length - 1];
      if (a <= last.end) {
        // Overlapping window: the same contraction extended.
        if (b > last.end) last.end = b;
        setHL(cs, last);
        continue;
      }
    }
    const bx = {
      start: a,
      end: b,
      hi: 0,
      lo: 0,
      centre: 0,
      confirmed: false,
      leg1: -1,
      leg2: -1,
      leg1Low: 0,
      leg2High: 0,
    };
    setHL(cs, bx);
    out.push(bx);
  }

  // 3. Expansion legs and confirmation (20 bars after the zone).
  for (const bx of out) {
    const from = bx.end + 1;
    const to = Math.min(n - 1, bx.end + MP_CONFIRM_BARS);
    let loIdx = -1;
    let confirm = -1;
    for (let i = from; i <= to; i++) {
      const c = cs[i];
      if (c.l < bx.lo && (loIdx < 0 || c.l < cs[loIdx].l)) loIdx = i; // leg 1: lowest low below the box low
      if (loIdx >= 0 && c.h > bx.hi) {
        // leg 2: first high above the box high after leg 1
        confirm = i;
        break;
      }
    }
    if (confirm < 0) continue; // waiting box (no legs)
    let hiIdx = confirm;
    for (let i = loIdx + 1; i <= confirm; i++) {
      if (cs[i].h > cs[hiIdx].h) hiIdx = i;
    }
    bx.confirmed = true;
    bx.leg1 = loIdx;
    bx.leg1Low = cs[loIdx].l;
    bx.leg2 = hiIdx;
    bx.leg2High = cs[hiIdx].h;
  }

  while (out.length > MP_MAX_BOXES) out.shift();
  return out;
}

/** "HH:MM" in Eastern Time (America/New_York, h23), e.g. "10:00". */
export function etHHMM(ts) {
  if (ts == null || ts === "") return "--:--";
  const t = Number(ts);
  if (!Number.isFinite(t)) return "--:--";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(t * 1000));
  } catch (_) {
    const d = new Date((t - 5 * 3600) * 1000);
    return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
  }
}

function baseAlert(chart, sym, src, bx, cs, now) {
  const prec = Number.isInteger(chart.prec) ? chart.prec : 2;
  const name = chart.name || sym;
  const boxHi = bx.hi;
  const boxLo = bx.lo;
  const startTs = cs[bx.start].t;
  const endTs = cs[bx.end].t;
  const leg1Ts = cs[bx.leg1].t;
  const leg2Ts = cs[bx.leg2].t;
  return {
    prec,
    name,
    startTs,
    endTs,
    leg1Ts,
    leg2Ts,
    boxHi,
    boxLo,
    level: bx.centre,
    leg1Low: bx.leg1Low,
    leg2High: bx.leg2High,
    title: "Master Pattern \u00b7 " + name + " " + src.tf,
    boxText: "(" + "box " + fmtPrice(boxLo, prec) + "-" + fmtPrice(boxHi, prec) + ")",
    levelText: fmtPrice(bx.centre, prec),
  };
}

function makeConfirmedAlert(chart, sym, src, bx, cs, now) {
  const b = baseAlert(chart, sym, src, bx, cs, now);
  const bar = cs[bx.leg2];
  const px = fmtPrice(bar.c, b.prec);
  const body =
    "Box confirmed. Sensitive level " +
    b.levelText +
    " " +
    b.boxText +
    ". Leg 1 low " +
    fmtPrice(bx.leg1Low, b.prec) +
    ", leg 2 high " +
    fmtPrice(bx.leg2High, b.prec) +
    ". Price " +
    px +
    ".";
  return {
    id: "mp-" + sym + "-" + src.tf + "-C-" + b.startTs + "-" + b.leg2Ts,
    type: "mp",
    kind: "confirmed",
    sym,
    name: b.name,
    tf: src.tf,
    tfSec: src.tfSec,
    t: now,
    candleTs: b.leg2Ts,
    level: b.level,
    boxHi: b.boxHi,
    boxLo: b.boxLo,
    prec: b.prec,
    price: bar.c,
    leg1Low: b.leg1Low,
    leg2High: b.leg2High,
    leg1Ts: b.leg1Ts,
    leg2Ts: b.leg2Ts,
    title: b.title,
    body,
  };
}

function makeLevelAlert(chart, sym, src, bx, cs, j, now) {
  const b = baseAlert(chart, sym, src, bx, cs, now);
  const bar = cs[j];
  const px = fmtPrice(bar.c, b.prec);
  const body =
    "Back at the sensitive level " +
    b.levelText +
    " " +
    b.boxText +
    ". Box confirmed " +
    etHHMM(b.leg2Ts) +
    " ET. Price " +
    px +
    ".";
  return {
    id: "mp-" + sym + "-" + src.tf + "-L-" + b.startTs + "-" + bar.t,
    type: "mp",
    kind: "level",
    sym,
    name: b.name,
    tf: src.tf,
    tfSec: src.tfSec,
    t: now,
    candleTs: bar.t,
    level: b.level,
    boxHi: b.boxHi,
    boxLo: b.boxLo,
    prec: b.prec,
    price: bar.c,
    leg1Low: b.leg1Low,
    leg2High: b.leg2High,
    leg1Ts: b.leg1Ts,
    leg2Ts: b.leg2Ts,
    title: b.title,
    body,
  };
}

function pruneSeen(seen, keep) {
  const keys = Object.keys(seen);
  if (keys.length <= keep) return;
  keys.sort((a, b) => (Number(seen[b]) || 0) - (Number(seen[a]) || 0));
  for (let i = keep; i < keys.length; i++) delete seen[keys[i]];
}

/**
 * Run the Master Pattern alerts on the watch-list chart candles already
 * fetched this tick (pure, no E8 call). Mutates st.mpAlerts and returns the
 * new alerts (oldest last: confirmed then level per box as found).
 *   opts: { maxAgeSec, kinds, keep }
 */
export function runMasterPatternAlerts(st, now, opts = {}) {
  const mp =
    st.mpAlerts && st.mpAlerts.v === MP_VERSION && st.mpAlerts.seen && typeof st.mpAlerts.seen === "object"
      ? st.mpAlerts
      : emptyMasterPatternAlerts();
  st.mpAlerts = mp;
  const selected = Array.isArray(st.selected) ? st.selected : [];
  const maxAge = Number.isFinite(opts.maxAgeSec) ? opts.maxAgeSec : MP_MAX_AGE_SEC;
  const kinds = Array.isArray(opts.kinds) ? opts.kinds : MP_KINDS;
  const keep = Number.isFinite(opts.keep) && opts.keep > 0 ? Math.floor(opts.keep) : MP_SEEN_KEEP;
  const out = [];

  for (const id of selected) {
    for (const src of MP_TFS) {
      const holder = st[src.key] && st[src.key].symbols;
      const chart = holder && holder[id];
      const rows = chart && Array.isArray(chart[src.rows]) ? chart[src.rows] : null;
      if (!rows || !rows.length) continue;
      // Closed candles only: the forming candle (t + tfSec > now) is ignored.
      const cs = normCandles(rows).filter((c) => c.t + src.tfSec <= now);
      if (cs.length < 2 * MP_LEFT + 2) continue;
      const boxes = detect(cs);
      for (const bx of boxes) {
        if (!bx.confirmed) continue;
        const startTs = cs[bx.start].t;
        const endTs = cs[bx.end].t;
        const base = src.tf + "|" + id + "|" + startTs + "|" + endTs + "|";
        // 1) box confirmed: the leg 2 candle is the trigger.
        const kC = base + "confirmed";
        if (!mp.seen[kC]) {
          mp.seen[kC] = now;
          const leg2 = cs[bx.leg2];
          if (kinds.indexOf("confirmed") >= 0 && now - (leg2.t + src.tfSec) <= maxAge) {
            out.push(makeConfirmedAlert(chart, id, src, bx, cs, now));
          }
        }
        // 2) back at the sensitive level: first later closed candle that
        // trades across the centre level (low <= centre <= high).
        const kL = base + "level";
        if (!mp.seen[kL]) {
          let j = -1;
          for (let i = bx.leg2 + 1; i < cs.length; i++) {
            if (cs[i].l <= bx.centre && cs[i].h >= bx.centre) {
              j = i;
              break;
            }
          }
          if (j >= 0) {
            mp.seen[kL] = now;
            if (kinds.indexOf("level") >= 0 && now - (cs[j].t + src.tfSec) <= maxAge) {
              out.push(makeLevelAlert(chart, id, src, bx, cs, j, now));
            }
          }
        }
      }
    }
  }

  pruneSeen(mp.seen, keep);
  return out;
}
