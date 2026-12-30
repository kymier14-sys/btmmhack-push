// BTMMHACK Market Reversal Alerts (TODO item 15): the MQL5 "Market Reversal
// Alerts" rule (product 46295) as phone alerts. Alert only. No orders.
// Not financial advice.
//
// Rule (one pair + one time frame, closed candles only):
//   - new high = high above the highest high of the LOOKBACK closed bars
//     before it; new low = low below the lowest low of the LOOKBACK closed
//     bars before it.
//   - up leg: each new high sets the support rectangle = high / low of the
//     last DOWN candle at or before that bar (the rectangle trails price). A
//     close below the rectangle low is a SHIFT SHORT: the rectangle becomes
//     the reversal block, break close = close of the break candle.
//   - down leg: each new low sets the resistance rectangle = high / low of
//     the last UP candle. A close above the rectangle high is a SHIFT LONG.
//   - re-test: watched from bar break + 1 + PAUSE up to MAX_BARS bars after
//     the break. Price trades back into the block (SHORT: high >= block low;
//     LONG: low <= block high) and the candle closes beyond the break close
//     (SHORT: close < break close; LONG: close > break close) => RE-TEST
//     alert. Cancelled when a candle closes through the far side of the block
//     first (SHORT: close > block high; LONG: close < block low = failed
//     shift) or after MAX_BARS bars. One re-test per block.
// Direction at the start of the data: first candle colour.
//
// State lives in st.revAlerts = { v, syms: { "H1|GBPUSD": { lastBar } } }.
// Each tick re-walks the saved closed chart candles (deterministic); only
// bars with t > lastBar alert. The first look stores lastBar and sends
// nothing. Bars that closed more than REV_MAX_AGE_SEC before now do not
// alert (no burst after downtime). Pairs that are no longer selected lose
// their state.
// Alert kinds: REV_KINDS = ["shift", "retest"] (option A: both alerts).

export const REV_VERSION = 1;
export const REV_LOOKBACK = 5; // new high / low vs the LOOKBACK closed bars before
export const REV_PAUSE = 1; // bars to wait after the shift bar before a re-test
export const REV_MAX_BARS = 20; // bars a broken block stays watched for a re-test
export const REV_MAX_AGE_SEC = 1800; // a bar that closed longer ago than this does not alert
/** Alert kinds sent (user pick: option A, SHIFT + RE-TEST). */
export const REV_KINDS = ["shift", "retest"];

/** Watch-list chart sources: closed candles only, t + tfSec <= now. */
export const REV_TFS = [
  { tf: "H1", tfSec: 3600, key: "h1charts", rows: "h1" },
  { tf: "M15", tfSec: 900, key: "m15charts", rows: "m15" },
  { tf: "H8", tfSec: 28800, key: "h8charts", rows: "h8" },
];

const EPS = 1e-9;

export function emptyReversalAlerts() {
  return { v: REV_VERSION, syms: {} };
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
  // One candle per open time: a repeated time keeps the row read last.
  const dedup = [];
  for (const c of out) {
    if (dedup.length && dedup[dedup.length - 1].t === c.t) dedup[dedup.length - 1] = c;
    else dedup.push(c);
  }
  return dedup;
}

function rectTrail(rects) {
  const out = [];
  for (const x of rects) {
    const last = out[out.length - 1];
    if (!last || last.hi !== x.hi || last.lo !== x.lo || last.j !== x.j) {
      out.push({ hi: x.hi, lo: x.lo, j: x.j, from: x.i, to: x.i });
    } else {
      last.to = x.i;
    }
  }
  return out;
}

/**
 * Walk the closed candles with the Market Reversal rule (pure).
 *   opts: { lookback, pause, maxBars }
 * Returns { alerts, rects, blocks, trail, dirAtEnd }:
 *   alerts: { i, kind: "shift"|"retest", dir: "LONG"|"SHORT", zoneHi, zoneLo,
 *             breakClose, candle: {t,o,h,l,c}, blockIdx }
 *   blocks: { dir, hi, lo, from (break bar), to (last bar watched), j, end, retestBar? }
 *   rects : { i, hi, lo, j } trailing rectangle active at bar i
 *   trail : rects grouped into runs { hi, lo, j, from, to }
 */
export function simulate(cands, opts = {}) {
  const lookback = Number.isInteger(opts.lookback) && opts.lookback > 0 ? opts.lookback : REV_LOOKBACK;
  const pause = Number.isInteger(opts.pause) && opts.pause >= 0 ? opts.pause : REV_PAUSE;
  const maxBars = Number.isInteger(opts.maxBars) && opts.maxBars >= 0 ? opts.maxBars : REV_MAX_BARS;
  const cs = normCandles(cands);
  const n = cs.length;
  const hs = cs.map((c) => c.h);
  const ls = cs.map((c) => c.l);
  const alerts = [];
  const rects = [];
  const blocks = [];
  let direction = null;
  let rect = null;
  let pending = null;

  for (let i = 0; i < n; i++) {
    const c = cs[i];
    const o = c.o;
    const h = c.h;
    const l = c.l;
    const cl = c.c;
    let hiMax = -Infinity;
    let loMin = Infinity;
    if (i >= lookback) {
      for (let k = i - lookback; k < i; k++) {
        if (hs[k] > hiMax) hiMax = hs[k];
        if (ls[k] < loMin) loMin = ls[k];
      }
    }
    const newHigh = i >= lookback && h > hiMax;
    const newLow = i >= lookback && l < loMin;

    // Re-test watch on an earlier reversal block.
    if (pending !== null) {
      const p = pending;
      const age = i - p.breakBar;
      const blk = blocks[p.blockIdx];
      blk.to = i;
      const failed =
        (p.dir === "LONG" && cl < p.lo - EPS) || (p.dir === "SHORT" && cl > p.hi + EPS);
      if (failed || age > maxBars) {
        blk.end = failed ? "failed" : "expired";
        pending = null;
      } else if (age >= 1 + pause) {
        if (p.dir === "SHORT") {
          if (h >= p.lo - EPS) p.touched = true;
          if (p.touched && cl < p.breakClose - EPS) {
            alerts.push({
              i,
              kind: "retest",
              dir: "SHORT",
              zoneHi: p.hi,
              zoneLo: p.lo,
              breakClose: p.breakClose,
              candle: c,
              blockIdx: p.blockIdx,
            });
            blk.end = "retest";
            blk.retestBar = i;
            pending = null;
          }
        } else {
          if (l <= p.hi + EPS) p.touched = true;
          if (p.touched && cl > p.breakClose + EPS) {
            alerts.push({
              i,
              kind: "retest",
              dir: "LONG",
              zoneHi: p.hi,
              zoneLo: p.lo,
              breakClose: p.breakClose,
              candle: c,
              blockIdx: p.blockIdx,
            });
            blk.end = "retest";
            blk.retestBar = i;
            pending = null;
          }
        }
      }
    }

    if (direction === null) {
      if (cl > o) direction = "up";
      else if (cl < o) direction = "down";
      continue;
    }

    if (direction === "up") {
      let shifted = false;
      if (newHigh) {
        let j = i;
        while (j >= 0 && !(cs[j].c < cs[j].o)) j--;
        if (j >= 0) rect = { hi: hs[j], lo: ls[j], j, i };
      }
      if (rect !== null && cl < rect.lo - EPS) {
        blocks.push({ dir: "SHORT", hi: rect.hi, lo: rect.lo, from: i, to: i, j: rect.j, end: "" });
        pending = {
          dir: "SHORT",
          hi: rect.hi,
          lo: rect.lo,
          breakClose: cl,
          breakBar: i,
          touched: false,
          blockIdx: blocks.length - 1,
        };
        alerts.push({
          i,
          kind: "shift",
          dir: "SHORT",
          zoneHi: rect.hi,
          zoneLo: rect.lo,
          breakClose: cl,
          candle: c,
          blockIdx: blocks.length - 1,
        });
        rect = null;
        direction = "down";
        shifted = true;
      }
      if (!shifted && rect !== null) rects.push({ i, hi: rect.hi, lo: rect.lo, j: rect.j });
    } else {
      let shifted = false;
      if (newLow) {
        let j = i;
        while (j >= 0 && !(cs[j].c > cs[j].o)) j--;
        if (j >= 0) rect = { hi: hs[j], lo: ls[j], j, i };
      }
      if (rect !== null && cl > rect.hi + EPS) {
        blocks.push({ dir: "LONG", hi: rect.hi, lo: rect.lo, from: i, to: i, j: rect.j, end: "" });
        pending = {
          dir: "LONG",
          hi: rect.hi,
          lo: rect.lo,
          breakClose: cl,
          breakBar: i,
          touched: false,
          blockIdx: blocks.length - 1,
        };
        alerts.push({
          i,
          kind: "shift",
          dir: "LONG",
          zoneHi: rect.hi,
          zoneLo: rect.lo,
          breakClose: cl,
          candle: c,
          blockIdx: blocks.length - 1,
        });
        rect = null;
        direction = "up";
        shifted = true;
      }
      if (!shifted && rect !== null) rects.push({ i, hi: rect.hi, lo: rect.lo, j: rect.j });
    }
  }
  return { alerts, rects, blocks, trail: rectTrail(rects), dirAtEnd: direction };
}

/** Text of one Market Reversal alert: title + body (closed prices, chart prec). */
export function reversalAlertText(kind, dir, zoneHi, zoneLo, breakClose, price, prec) {
  const lo = fmtPrice(zoneLo, prec);
  const hi = fmtPrice(zoneHi, prec);
  const bc = fmtPrice(breakClose, prec);
  const px = fmtPrice(price, prec);
  const side = dir === "SHORT" ? "below" : "above";
  if (kind === "shift") {
    return "Shift " + dir + ": closed " + side + " the zone " + lo + "-" + hi + ". Price " + px + ".";
  }
  return (
    "Re-test " + dir + ": back in the zone " + lo + "-" + hi + " and closed " + side + " " + bc + ". Price " + px + "."
  );
}

function makeReversalAlert(chart, sym, src, a, now) {
  const prec = Number.isInteger(chart.prec) ? chart.prec : 2;
  const name = chart.name || sym;
  const dir = a.dir;
  const kind = a.kind;
  const barTs = a.candle.t;
  const side = dir === "SHORT" ? "HIGH" : "LOW";
  return {
    id: "rev-" + sym + "-" + src.tf + "-" + (kind === "shift" ? "S" : "R") + "-" + barTs,
    type: "rev",
    kind,
    dir,
    side,
    leg: kind,
    edge: dir + " zone",
    sym,
    name,
    tf: src.tf,
    tfSec: src.tfSec,
    t: now,
    candleTs: barTs,
    zoneHi: a.zoneHi,
    zoneLo: a.zoneLo,
    level: (a.zoneHi + a.zoneLo) / 2,
    breakClose: a.breakClose,
    price: a.candle.c,
    prec,
    pip: Number.isFinite(chart.pip) && chart.pip > 0 ? chart.pip : 1,
    title: "Market Reversal \u00b7 " + name + " " + src.tf,
    body: reversalAlertText(kind, dir, a.zoneHi, a.zoneLo, a.breakClose, a.candle.c, prec),
  };
}

/**
 * Run the Market Reversal alerts on the watch-list chart candles already
 * fetched this tick (pure, no E8 call). Mutates st.revAlerts and returns the
 * new alerts. Alerts OFF (muted) is applied by the caller.
 *   opts: { kinds, maxAgeSec, lookback, pause, maxBars }
 */
export function runReversalAlerts(st, now, opts = {}) {
  const ra =
    st.revAlerts && st.revAlerts.v === REV_VERSION && st.revAlerts.syms && typeof st.revAlerts.syms === "object"
      ? st.revAlerts
      : emptyReversalAlerts();
  st.revAlerts = ra;
  const selected = Array.isArray(st.selected) ? st.selected : [];
  const kinds = Array.isArray(opts.kinds) ? opts.kinds : REV_KINDS;
  const maxAge = Number.isFinite(opts.maxAgeSec) ? opts.maxAgeSec : REV_MAX_AGE_SEC;
  const simOpts = {};
  if (Number.isInteger(opts.lookback)) simOpts.lookback = opts.lookback;
  if (Number.isInteger(opts.pause)) simOpts.pause = opts.pause;
  if (Number.isInteger(opts.maxBars)) simOpts.maxBars = opts.maxBars;
  const out = [];
  const keep = new Set();

  for (const id of selected) {
    for (const src of REV_TFS) {
      const holder = st[src.key] && st[src.key].symbols;
      const chart = holder && holder[id];
      const rows = chart && Array.isArray(chart[src.rows]) ? chart[src.rows] : null;
      if (!rows || !rows.length) continue;
      const key = src.tf + "|" + id;
      keep.add(key);
      // Closed candles only: the forming candle (t + tfSec > now) is ignored.
      const cs = normCandles(rows).filter((c) => c.t + src.tfSec <= now);
      const newest = cs.length ? cs[cs.length - 1].t : 0;
      const prev = ra.syms[key] || null;
      if (!prev) {
        // First look at this pair + time frame: remember the newest closed
        // bar and send nothing for the earlier boxes of the history.
        ra.syms[key] = { lastBar: newest };
        continue;
      }
      const lastBar = Number(prev.lastBar) || 0;
      let nextBar = Math.max(lastBar, newest);
      const sim = simulate(cs, simOpts);
      for (const a of sim.alerts) {
        const barT = a.candle.t;
        if (barT <= lastBar) continue;
        if (barT > nextBar) nextBar = barT;
        if (kinds.indexOf(a.kind) < 0) continue;
        // A bar that closed more than maxAge before now does not alert.
        if (now - (barT + src.tfSec) > maxAge) continue;
        out.push(makeReversalAlert(chart, id, src, a, now));
      }
      ra.syms[key] = { lastBar: nextBar };
    }
  }

  // Pairs that are no longer selected (or lost their chart) keep no state.
  for (const k of Object.keys(ra.syms)) if (!keep.has(k)) delete ra.syms[k];
  return out;
}

// ---------- v3.77: Market Reversals dashboard view (home screen widget) ----------

export const REV_DASH_VERSION = 1;
/** Bars after a SHIFT / RE-TEST bar during which the dashboard cell keeps showing it. */
export const REV_DASH_SHOW_BARS = REV_MAX_BARS;

/**
 * One pair + one time frame summary for the Market Reversals dashboard
 * widget (pure, read only). cands: chart rows (closed and forming); tfSec:
 * the frame length in seconds; now: UTC seconds; pip: price step of the pair.
 *   state: "shift"  an open reversal block: a closed candle closed through
 *                   the trailing rectangle and the block is watched for a re-test
 *          "retest" a re-test fired within the last showBars bars
 *          "up" / "down"  the current leg; zoneHi / zoneLo = trailing
 *                   rectangle (last down / up candle) when there is one;
 *                   distPips = pips from the last close to the break edge
 *          "none"   not enough closed candles
 *   dir: "SHORT" | "LONG" for shift / retest, else "".
 *   bars: bars since the shift / re-test bar (0 = that bar).
 */
export function reversalCell(cands, tfSec, now, pip, opts = {}) {
  const step = Number.isFinite(tfSec) && tfSec > 0 ? tfSec : 3600;
  const none = { state: "none", dir: "", bars: 0, zoneHi: null, zoneLo: null, breakClose: null, distPips: null, close: null, bar: 0 };
  // Closed candles only: the forming candle (t + tfSec > now) is ignored.
  const cs = normCandles(cands).filter((c) => c.t + step <= now);
  if (cs.length < 2) return none;
  const sim = simulate(cs, opts);
  const last = cs.length - 1;
  const close = cs[last].c;
  const p = Number.isFinite(pip) && pip > 0 ? pip : 1;
  const showBars = Number.isInteger(opts.showBars) && opts.showBars >= 0 ? opts.showBars : REV_DASH_SHOW_BARS;
  const bIdx = sim.blocks.length - 1;
  const blk = bIdx >= 0 ? sim.blocks[bIdx] : null;
  const shiftAlert = blk ? sim.alerts.find((a) => a.blockIdx === bIdx && a.kind === "shift") : null;
  const shiftClose = shiftAlert ? shiftAlert.breakClose : null;
  if (blk && blk.end === "") {
    return { state: "shift", dir: blk.dir, bars: last - blk.from, zoneHi: blk.hi, zoneLo: blk.lo, breakClose: shiftClose, distPips: null, close, bar: cs[last].t };
  }
  if (blk && blk.end === "retest" && Number.isInteger(blk.retestBar) && last - blk.retestBar <= showBars) {
    return { state: "retest", dir: blk.dir, bars: last - blk.retestBar, zoneHi: blk.hi, zoneLo: blk.lo, breakClose: shiftClose, distPips: null, close, bar: cs[last].t };
  }
  const dir = sim.dirAtEnd === "down" ? "down" : sim.dirAtEnd === "up" ? "up" : "";
  if (!dir) return none;
  let zoneHi = null;
  let zoneLo = null;
  let distPips = null;
  const r = sim.rects.length ? sim.rects[sim.rects.length - 1] : null;
  if (r && r.i === last) {
    zoneHi = r.hi;
    zoneLo = r.lo;
    const raw = dir === "up" ? (close - zoneLo) / p : (zoneHi - close) / p;
    distPips = Math.round(Math.max(0, raw) * 10) / 10;
  }
  return { state: dir, dir: "", bars: 0, zoneHi, zoneLo, breakClose: null, distPips, close, bar: cs[last].t };
}

/**
 * Market Reversals dashboard view for the home screen widget (pure, read
 * only, no E8 call): one row per watch-list pair with the 3 time frame cells
 * (H1, M15, H8) and the newest Market Reversal alert for the footer.
 */
export function reversalDashboard(st, now = Math.floor(Date.now() / 1000)) {
  const selected = st && Array.isArray(st.selected) ? st.selected : [];
  const rows = [];
  for (const id of selected) {
    const cells = [];
    let name = id;
    for (const src of REV_TFS) {
      const holder = st && st[src.key] && st[src.key].symbols;
      const chart = holder && holder[id];
      if (chart && chart.name) name = chart.name;
      const pip = chart && Number.isFinite(chart.pip) && chart.pip > 0 ? chart.pip : 1;
      const list = chart && Array.isArray(chart[src.rows]) ? chart[src.rows] : [];
      cells.push(reversalCell(list, src.tfSec, now, pip));
    }
    rows.push({ e8: id, name, cells });
  }
  const hist = st && Array.isArray(st.alerts) ? st.alerts : [];
  const a = hist.find((x) => x && x.type === "rev");
  const last = a
    ? { kind: a.kind || "", dir: a.dir || "", e8: a.sym || "", name: a.name || a.sym || "", tf: a.tf || "", t: Number(a.t) || 0, candleTs: Number(a.candleTs) || 0 }
    : null;
  return {
    ok: true,
    v: REV_DASH_VERSION,
    now,
    lastRun: (st && Number(st.lastRun)) || 0,
    tfs: REV_TFS.map((s) => s.tf),
    rows,
    last,
  };
}
