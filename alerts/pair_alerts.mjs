// BTMMHACK High Low Alerts: the notification service driven by the three
// zone cards (H1 last-week box, H8 last-month box, M15 Asia range box
// 00:00-07:00 UTC).
// Alert only. No orders, no trades. Not financial advice.
//
// Rule per box edge (top or bottom of one card's gold box). Each edge has its
// own state and its own period (the box it belongs to):
//   ARMED   -> a 1-minute candle touches the edge      => LEG A alert (phase 1),
//                                                         state TOUCHED
//   TOUCHED -> price goes 25 pips or more past the edge => SWEPT, no alert.
//              The sweep size in pips is kept for the LEG B text.
//   SWEPT   -> price comes back and touches the edge   => LEG B alert (phase 2,
//                                                         potential second leg),
//                                                         state TOUCHED again
// A plain touch after leg B sends nothing: only a new 25-pip sweep and return
// sends a new leg B. A touch with less than a 25-pip sweep sends no leg B.
// A new box resets the edge to ARMED: new UTC week for H1 (Sunday 00:00 UTC),
// new UTC month for H8 and a new UTC day for the M15 Asia range (00:00-07:00
// UTC, the edge becomes active when the range closes at 07:00 UTC).
//
// Box values are the same values that feed /api/charts:
//   H1  : st.h1charts.symbols[X].boxH / boxL   (last week high / low)
//   H8  : st.h8charts.symbols[X].boxH / boxL   (last month high / low)
//   M15 : st.m15charts.symbols[X].m15 rows of the most recent completed Asia
//         window (00:00-07:00 UTC): high / low of those rows
// The pip size is the symbol pip from the same state (same as the card footer).
// Only completed 1-minute candles are used (a candle is complete 60 s after its
// open), so one candle is never processed twice. State lives in st.pairAlerts:
//   { v, edges: { "TF|SYM|SIDE": { period, state, sweepPips, edge, legAId, ... } },
//     syms: { SYM: { lastTs } } }.
//
// When an edge state is created for the first time (first deploy, new pair) the
// state comes from the current price and no past candle alerts: price 25 pips
// or more past the edge -> SWEPT, price past (or at) the edge -> TOUCHED, else
// ARMED. When the engine itself sees a fresh box start (within BOOT_WINDOW_SEC
// of the box start), the edge starts ARMED and its first candles are scanned,
// so the first touch of the new box sends leg A.

export const PAIR_ALERT_VERSION = 1;
export const SWEEP_PIPS = 25;
export const BOOT_WINDOW_SEC = 600; // 10 min: a box this young scans its first candles
export const ASIA_END_SEC = 7 * 3600; // 07:00 UTC: the Asia range 00:00-07:00 UTC closes here
export const PAIR_KEEP = 100; // alert list length kept in st.alerts (worker)

const PIPS_EPS = 1e-6;
const EDGE_EPS = 1e-9;

export function emptyPairAlerts() {
  return { v: PAIR_ALERT_VERSION, edges: {}, syms: {} };
}

export function utcDate(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

export function pairEdgeKey(tf, sym, side) {
  return tf + "|" + sym + "|" + (side === "HIGH" ? "HIGH" : "LOW");
}

/** "last week high", "Asia low", "last month high" ... */
export function edgeLabel(tf, side) {
  const box = tf === "H1" ? "last week" : tf === "M15" ? "Asia" : tf === "H8" ? "last month" : tf;
  return box + " " + (side === "HIGH" ? "high" : "low");
}

export function fmtPrice(v, prec) {
  const p = Math.max(0, Math.min(8, Number.isInteger(prec) ? prec : 2));
  return Number(v).toFixed(p);
}

export function pairAlertId(tf, e8, side, leg, ts) {
  return e8 + "-" + tf + "-" + (side === "HIGH" ? "HIGH" : "LOW") + "-" + leg + "-" + ts;
}

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * The three alert boxes of one pair at time now (H1 last week, H8 last month,
 * M15 Asia range). Each card has: tf, e8, name, prec, pip, period (box
 * identity), activeFrom (box start, s), high, low (box edges or null).
 * M15 Asia range: the most recent COMPLETED window 00:00-07:00 UTC (today's
 * after 07:00 UTC, else yesterday's); high / low come from the M15 rows of
 * st.m15charts.
 */
export function pairCards(st, id, now) {
  const out = [];
  const h1 = st && st.h1charts && st.h1charts.symbols && st.h1charts.symbols[id];
  if (h1 && h1.weekStart > 0 && Number.isFinite(h1.pip) && h1.pip > 0) {
    out.push({
      tf: "H1",
      e8: id,
      name: h1.name || id,
      prec: h1.prec == null ? 2 : h1.prec,
      pip: h1.pip,
      period: "W" + h1.weekStart,
      activeFrom: h1.weekStart,
      high: num(h1.boxH),
      low: num(h1.boxL),
    });
  }
  const h8 = st && st.h8charts && st.h8charts.symbols && st.h8charts.symbols[id];
  if (h8 && h8.monthStart > 0 && Number.isFinite(h8.pip) && h8.pip > 0) {
    out.push({
      tf: "H8",
      e8: id,
      name: h8.name || id,
      prec: h8.prec == null ? 2 : h8.prec,
      pip: h8.pip,
      period: "M" + h8.monthStart,
      activeFrom: h8.monthStart,
      high: num(h8.boxH),
      low: num(h8.boxL),
    });
  }
  const m15 = st && st.m15charts && st.m15charts.symbols && st.m15charts.symbols[id];
  if (m15 && Array.isArray(m15.m15) && Number.isFinite(m15.pip) && m15.pip > 0) {
    const dayStart = Math.floor(now / 86400) * 86400;
    // The Asia range closes at 07:00 UTC. Before that, yesterday's window is
    // the most recent completed one.
    const s0 = now >= dayStart + ASIA_END_SEC ? dayStart : dayStart - 86400;
    const end = s0 + ASIA_END_SEC;
    let high = null;
    let low = null;
    for (const r of m15.m15) {
      if (!Array.isArray(r) || r.length < 5) continue;
      const t = Number(r[0]);
      if (!(t >= s0 && t < end)) continue;
      const h = Number(r[2]);
      const l = Number(r[3]);
      if (!Number.isFinite(h) || !Number.isFinite(l)) continue;
      if (high === null || h > high) high = h;
      if (low === null || l < low) low = l;
    }
    if (high !== null && low !== null && high > low) {
      out.push({
        tf: "M15",
        e8: id,
        name: m15.name || id,
        prec: m15.prec == null ? 2 : m15.prec,
        pip: m15.pip,
        period: "A" + s0,
        activeFrom: end,
        high,
        low,
      });
    }
  }
  return out;
}

/** State of a brand-new edge when there is no prior history to scan. */
export function bootState(side, edge, pip, price) {
  if (!Number.isFinite(price)) return { state: "ARMED", sweepPips: 0 };
  const p = pip > 0 ? pip : 1;
  const dist = (side === "HIGH" ? price - edge : edge - price) / p;
  if (dist >= SWEEP_PIPS - PIPS_EPS) return { state: "SWEPT", sweepPips: Math.max(1, Math.round(dist)) };
  if (dist >= -PIPS_EPS) return { state: "TOUCHED", sweepPips: 0 };
  return { state: "ARMED", sweepPips: 0 };
}

/**
 * Walk one completed 1-minute candle across one edge.
 *   side: "HIGH" (top edge of the box) or "LOW" (bottom edge)
 *   edge: box edge price; pip: symbol pip size
 *   st:   { state, sweepPips, legAId, alertTs }
 *   candle: E8 1-minute candle { timestamp, open, high, low, close }
 * Returns { state, sweepPips, legAId, alertTs, events } where events is a list
 * of { leg: "A" | "B" } in the order they fired on this candle (0 or 1 item).
 */
export function stepPairEdge(side, edge, pip, st, candle) {
  const eps = Math.max(EDGE_EPS, Math.abs(edge) * 1e-12);
  const p = pip > 0 ? pip : 1;
  const low = Number(candle.low);
  const high = Number(candle.high);
  const touch = low <= edge + eps && high >= edge - eps;
  const ext = side === "HIGH" ? high : low;
  const distPips = (side === "HIGH" ? ext - edge : edge - ext) / p;
  const beyond = Number.isFinite(distPips) && distPips >= SWEEP_PIPS - PIPS_EPS;
  let state = st && st.state ? st.state : "ARMED";
  let sweepPips = (st && st.sweepPips) || 0;
  let legAId = (st && st.legAId) || null;
  let alertTs = (st && st.alertTs) || 0;
  const events = [];
  // A candle that is not newer than the last alert candle of this edge is a
  // re-run of a candle already handled: do nothing.
  if (alertTs && candle.timestamp <= alertTs) {
    return { state, sweepPips, legAId, alertTs, events };
  }
  if (state === "ARMED") {
    if (touch) {
      events.push({ leg: "A" });
      state = "TOUCHED";
      alertTs = candle.timestamp;
    }
    if (beyond) {
      // Beyond the edge in the same candle as the touch, or a gap beyond the
      // edge without a touch: the sweep starts here.
      state = "SWEPT";
      sweepPips = distPips;
    }
  } else if (state === "TOUCHED") {
    if (beyond) {
      // A new sweep: its size replaces the size kept from an earlier cycle.
      state = "SWEPT";
      sweepPips = distPips;
    }
  } else {
    // SWEPT: price is beyond the edge and waits to come back to it.
    if (beyond) sweepPips = Math.max(sweepPips, distPips);
    if (touch) {
      events.push({ leg: "B" });
      state = "TOUCHED";
      alertTs = candle.timestamp;
    }
  }
  return { state, sweepPips, legAId, alertTs, events };
}

function makePairAlert(card, side, edge, leg, candle, now, sweepPips, notifyId, ownId) {
  const label = edgeLabel(card.tf, side);
  const lvl = fmtPrice(edge, card.prec);
  const px = fmtPrice(candle.close, card.prec);
  const sw = Math.max(1, Math.round(sweepPips || 0));
  const title = "Pair Chart \u00b7 " + (card.name || card.e8) + " " + card.tf;
  const body =
    leg === "A"
      ? "leg A: touched " + label + " " + lvl + ". Price " + px + "."
      : "leg B: back at " + label + " " + lvl + " after a " + sw + "-pip sweep. Potential second leg. Price " + px + ".";
  return {
    id: ownId,
    type: "pair",
    leg,
    t: now,
    candleTs: candle.timestamp,
    sym: card.e8,
    name: card.name || card.e8,
    tf: card.tf,
    side,
    edge: label,
    level: edge,
    price: candle.close,
    prec: card.prec,
    sweepPips: leg === "B" ? sw : 0,
    notifyId: leg === "B" ? notifyId || ownId : ownId,
    title,
    body,
  };
}

/**
 * Scan the completed 1-minute candles already fetched this run against every
 * box edge of every selected pair. Mutates st.pairAlerts and returns the new
 * alerts, oldest first. Alerts OFF (muted) is applied by the caller.
 *   recentByE8[e8] = E8 1-minute candles ({ timestamp, open, high, low, close })
 */
export function runPairAlerts(st, now, recentByE8) {
  const pa =
    st.pairAlerts && st.pairAlerts.v === PAIR_ALERT_VERSION && st.pairAlerts.edges && st.pairAlerts.syms
      ? st.pairAlerts
      : emptyPairAlerts();
  st.pairAlerts = pa;
  const selected = Array.isArray(st.selected) ? st.selected : [];
  const recent = recentByE8 || {};
  const alerts = [];
  const keepEdges = new Set();
  const keepSyms = new Set();

  for (const id of selected) {
    const cards = pairCards(st, id, now);
    if (!cards.length) continue;
    const knownSym = !!pa.syms[id];
    const symState = pa.syms[id] || { lastTs: 0 };
    pa.syms[id] = symState;
    keepSyms.add(id);
    const bars = (Array.isArray(recent[id]) ? recent[id] : [])
      .filter((c) => c && typeof c.timestamp === "number")
      .sort((a, b) => a.timestamp - b.timestamp);
    // Completed candles only: a 1-minute candle is complete 60 s after its open.
    const completed = bars.filter((c) => c.timestamp + 60 <= now);
    const newest = completed.length ? completed[completed.length - 1].timestamp : 0;
    const lastBar = bars.length ? bars[bars.length - 1] : completed.length ? completed[completed.length - 1] : null;
    const lastPrice = lastBar ? Number(lastBar.close) : NaN;

    for (const card of cards) {
      for (const side of ["HIGH", "LOW"]) {
        const edge = side === "HIGH" ? card.high : card.low;
        if (edge === null || !Number.isFinite(edge)) continue;
        const key = pairEdgeKey(card.tf, id, side);
        keepEdges.add(key);
        const prev = pa.edges[key] || null;
        const reset =
          !prev ||
          prev.period !== card.period ||
          prev.pip !== card.pip ||
          Math.abs(prev.edge - edge) > Math.max(EDGE_EPS, Math.abs(edge) * 1e-12);
        let state;
        let sweepPips = 0;
        let legAId = null;
        let alertTs = 0;
        let from = 0;
        if (reset) {
          const freshStart = knownSym && now >= card.activeFrom && now - card.activeFrom <= BOOT_WINDOW_SEC;
          if (freshStart) {
            // The engine saw the box start: wait for its first touch in the first candles.
            state = "ARMED";
            from = card.activeFrom;
          } else {
            // First look at this box (deploy, new pair, missed box start): set the
            // state from the current price; do not alert on past candles.
            const b = bootState(side, edge, card.pip, lastPrice);
            state = b.state;
            sweepPips = b.sweepPips;
            from = Infinity;
          }
        } else {
          state = prev.state;
          sweepPips = prev.sweepPips || 0;
          legAId = prev.legAId || null;
          alertTs = prev.alertTs || 0;
          from = symState.lastTs + 1; // candles newer than the last processed candle
        }
        for (const c of completed) {
          if (c.timestamp < from) continue;
          const r = stepPairEdge(side, edge, card.pip, { state, sweepPips, legAId, alertTs }, c);
          state = r.state;
          sweepPips = r.sweepPips;
          legAId = r.legAId;
          alertTs = r.alertTs;
          for (const ev of r.events) {
            const ownId = pairAlertId(card.tf, id, side, ev.leg, c.timestamp);
            if (ev.leg === "A") legAId = ownId;
            alerts.push(makePairAlert(card, side, edge, ev.leg, c, now, sweepPips, legAId, ownId));
          }
        }
        pa.edges[key] = {
          period: card.period,
          tf: card.tf,
          sym: id,
          side,
          edge,
          pip: card.pip,
          prec: card.prec,
          name: card.name || id,
          state,
          sweepPips,
          legAId,
          alertTs,
          updatedAt: now,
        };
      }
    }
    if (newest > symState.lastTs) symState.lastTs = newest;
  }

  // Pairs and edges that are no longer selected keep no state.
  for (const k of Object.keys(pa.edges)) if (!keepEdges.has(k)) delete pa.edges[k];
  for (const k of Object.keys(pa.syms)) if (!keepSyms.has(k)) delete pa.syms[k];
  return alerts;
}

/** Edge states for the selected pairs, for the page / tests (read only). */
export function pairAlertsView(st) {
  const pa = st && st.pairAlerts && Array.isArray(st.selected) ? st.pairAlerts : null;
  const out = [];
  if (!pa || !pa.edges) return out;
  for (const k of Object.keys(pa.edges).sort()) {
    const e = pa.edges[k];
    if (!e || !Array.isArray(st.selected) || st.selected.indexOf(e.sym) < 0) continue;
    out.push({
      edge: e.edge,
      state: e.state,
      sweepPips: e.sweepPips ? Math.round(e.sweepPips) : 0,
      tf: e.tf,
      sym: e.sym,
      side: e.side,
      period: e.period,
      updatedAt: e.updatedAt || 0,
    });
  }
  return out;
}
