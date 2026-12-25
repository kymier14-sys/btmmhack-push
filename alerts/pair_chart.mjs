// BTMMHACK: chart data for the Android "Pair Chart" widget and the M5 bars
// used by the box sweep alerts and the daily Asia report.
//
// Read only research data. No orders, no signals, no costs. Not financial advice.
//
// 1) H1 last-week box chart (Pair Chart widget, wire v3, saved in st.h1charts).
//    The widget shows 1-hour candles of last week + this week, with a gold box
//    around last week's price action: top = last week high, bottom = last week
//    low (week = Sunday 00:00 UTC to Sunday 00:00 UTC, the same week rule as the
//    weekly alerts). Each 2-minute run merges the 1-minute candles the Worker
//    already fetched (no extra E8 call in the normal path). A full 60-minute
//    history fetch (resolution "60", from = last week start to now) runs once
//    per UTC day per pair, on a new week, or after a gap longer than
//    H1_BACKFILL_AFTER_SEC. Saved in the same KV state value (st.h1charts), so
//    it adds no KV writes.
//    Wire (GET /api/charts, v8): { ok, v:8, now, builtAt, weekStart, from,
//      monthStart, monthFrom, h1:3600, m15:900, h8:28800,
//      m1:60, m1Win:7200, m1Box:1800, ext:5, ticksAt,
//      symbols:[{ e8, name, prec, pip, bid, ask,
//      weekStart, h1:[[t,o,h,l,c]], boxH, boxL, updatedAt,             <- H1 card
//      monthStart, h8:[[t,o,h,l,c]], h8BoxH, h8BoxL, h8UpdatedAt,       <- H8 card
//      m1:[[t,o,h,l,c]], m1From, m1Boxes:[{from,high,low}],             <- M1 card
//      m15:[[t,o,h,l,c]], m15From, m15UpdatedAt,                        <- M15 Asia card
//      hlFrom, hl5:[[t,o,h,l,c]], hl5UpdatedAt,                         <- High/Low Break widget
//      shortUpdatedAt }], errors }.
//    The M5 card of wire v6 is removed (v3.14).
//    Wire v8 adds the High/Low Break widget data (v3.15): hl5 = the rolling
//    5-minute candles of the last 12 h (v3.17; at most 144 rows; older app
//    versions only use the rows from the previous 4-hour period start).
//    v3.18 (same wire v8) adds the M15 Asia range card: m15 = the 15-minute
//    candles of the last 48 h (at most 192 rows, window starts at m15From);
//    the fields are optional, older apps ignore them.
//
// 5) Rolling 5-minute chart for the High/Low Break widget (st.hl5charts, v1):
//    the last 12 hours of 5-minute candles per selected pair. The widget
//    shows the last 12 hours of 5-minute candles (up to 144) and the previous
//    high/low of each time frame (15m, 1h, 4h) rolled up from these rows on
//    the phone.
//    Each 2-minute run merges the 1-minute candles the Worker already fetched
//    (no extra E8 call in the normal path). A full history fetch (resolution
//    "5", from = now - 12 h to now) runs on the first run of a pair and after
//    a gap longer than 7 min. The wire view is built on read (hl5View).
//    Charts only: no alerts.
//
// 6) Rolling 15-minute chart for the Pair Chart M15 Asia range card
//    (st.m15charts, v1): 15-minute candles of the last 48 hours (192
//    buckets), ending at the newest candle. Each 2-minute run merges the
//    1-minute candles the Worker already fetched into a rolling 58-hour
//    buffer (no extra E8 call in the normal path). A full history fetch
//    (resolution "15", from = now - 58 h to now) runs on the first run of a
//    pair and after a gap longer than 7 min. The wire view is built on read
//    (m15View). Charts only: no alerts.
//
// 4) Short rolling chart (Pair Chart widget, saved in st.shortcharts, v2):
//    the M1 card shows the last 2 hours of 1-minute candles with a gold box
//    on the first half hour of each hour (HH:00-HH:30 UTC). Each 2-minute run
//    merges the 1-minute candles the Worker already fetched into a rolling
//    2.5-hour buffer, so the normal path makes NO extra E8 call. A full fetch
//    (resolution "1", from = now - 2.5 h to now) runs on the first run of a
//    pair and after a gap longer than 7 min. The wire view is built on read
//    (shortView). Charts only: no alerts.
//
// 3) H8 last-month box chart (Pair Chart widget, saved in st.h8charts): the
//    widget shows 8-hour candles (00:00, 08:00, 16:00 UTC) of last month +
//    this month, with a gold box around last month's price action (UTC
//    calendar months). 8-hour candles are built from the 60-minute E8 candles
//    (8 rows per bucket). Each 2-minute run merges the 1-minute candles the
//    Worker already fetched into the current month (no extra E8 call in the
//    normal path). A full 60-minute history fetch (two calls per pair: last
//    month and this month) runs once per UTC day per pair, on a new month, or
//    after a gap longer than H8_BACKFILL_AFTER_SEC. Saved in the same KV state
//    value (st.h8charts), so it adds no KV writes.
//
// 2) M5 day charts (internal, st.charts, v2): today's UTC day in 5-minute
//    candles, from 00:00 UTC (Asia open) to the newest candle, plus the Asia
//    range (Asia window 00:00-07:00 UTC). The box sweep alerts, the Pair Chart
//    alerts and the daily Asia report read st.charts: no extra state, KV
//    write or E8 call.
//    Source: the 1-minute candles the 2-minute Worker cron already fetches for
//    every watchlist pair (e8_trade_history resolution "1", countBack 8, last 8
//    minutes including the forming minute). Each run merges them into 5-minute
//    buckets, so the normal path makes NO extra E8 call. A backfill call
//    (resolution "1", from 00:00 UTC to now) runs only when the saved day is
//    older than CHART_BACKFILL_AFTER_SEC (missed cron runs, or the first run of
//    the day after 00:07 UTC), and only while the pair has bars today.
//    The next UTC day starts a new list. When a day has no candles yet
//    (weekend, holiday, before the first candle) the last saved day is served
//    (up to CHART_KEEP_DAYS days old).

export const CHART_VERSION = 2;
export const ASIA_START_SEC = 0; // 00:00 UTC (Asia open, start of the Asia range box)
export const ASIA_END_SEC = 7 * 3600; // 07:00 UTC (London open, end of the Asia range box)
export const CHART_END_SEC = 24 * 3600; // 24:00 UTC: candles keep merging all day (no candle limit)
export const M5_SEC = 300; // 5-minute candles
export const ASIA_BUCKETS = ASIA_END_SEC / M5_SEC; // 84 buckets of the Asia range window
export const CHART_BUCKETS = CHART_END_SEC / M5_SEC; // 288 buckets across the UTC day
export const CHART_BACKFILL_AFTER_SEC = 420; // backfill when the last merge is older than 7 min
export const CHART_KEEP_DAYS = 4; // serve the last saved session up to this age (weekend)
export const CHARTS_WIRE_VERSION = 8; // GET /api/charts reply version (H1, H8 and M1 Pair Chart cards + High/Low Break chart)
export const TICKS_URL = "https://trade.e8markets.com/api/ticks?symbols="; // E8 terminal live bid/ask (public, no key)
export const TICKS_FRESH_SEC = 420; // a tick quote counts as live for 7 min (tick runs every 2 min)

const DAY = 86400;

export function dateOf(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

export function dayStartOf(ts) {
  return Math.floor(ts / DAY) * DAY;
}

export function roundTo(v, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const k = Math.pow(10, p);
  return Math.round(v * k) / k;
}

function normBar(c) {
  if (!c) return null;
  if (Array.isArray(c)) {
    const [t, o, h, l, cl] = c;
    if (![t, o, h, l, cl].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
    return { t, o, h, l, c: cl };
  }
  const t = typeof c.timestamp === "number" ? c.timestamp : typeof c.t === "number" ? c.t : null;
  const o = c.open !== undefined ? c.open : c.o;
  const h = c.high !== undefined ? c.high : c.h;
  const l = c.low !== undefined ? c.low : c.l;
  const cl = c.close !== undefined ? c.close : c.c;
  if (t === null || ![o, h, l, cl].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  return { t, o, h, l, c: cl };
}

// Merge 1-minute bars into the 5-minute bucket list of one UTC day.
//   m5       existing [[t, o, h, l, c], ...] (t = bucket start, ascending)
//   bars1m   E8 1-minute candles ({timestamp, open, high, low, close}) or [t,o,h,l,c]
//   dayStart UTC midnight of that day in epoch seconds
// Only 1-minute bars that start in [dayStart + from, dayStart + to) are used;
// the default window is the whole UTC day (0 .. CHART_END_SEC, no candle
// limit). opts.asiaFrom / opts.asiaTo are the old names for opts.from /
// opts.to and still work (e.g. asiaTo: ASIA_END_SEC for the Asia window only).
// The open of a bucket is its first 1-minute open, the close is the last
// merged 1-minute close, high/low are the max/min. Returns a new sorted list.
export function mergeM5(m5, bars1m, dayStart, opts = {}) {
  const f = opts.from != null ? opts.from : opts.asiaFrom != null ? opts.asiaFrom : 0;
  const t = opts.to != null ? opts.to : opts.asiaTo != null ? opts.asiaTo : CHART_END_SEC;
  const from = dayStart + f;
  const to = dayStart + t;
  const prec = opts.prec == null ? 2 : opts.prec;
  const map = new Map();
  for (const row of m5 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= from && t < to) || map.has(t)) continue;
    // Saved buckets already hold their first minute (atStart): only a bar that
    // starts exactly on the bucket start may replace their open.
    map.set(t, { t, o: row[1], h: row[2], l: row[3], c: row[4], first: t, atStart: true });
  }
  const bars = (bars1m || []).map(normBar).filter(Boolean).sort((a, b) => a.t - b.t);
  for (const b of bars) {
    if (!(b.t >= from && b.t < to)) continue;
    const bt = dayStart + Math.floor((b.t - dayStart) / M5_SEC) * M5_SEC;
    const k = map.get(bt);
    if (!k) {
      map.set(bt, { t: bt, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t, atStart: b.t === bt });
      continue;
    }
    if (b.t === bt) {
      k.o = b.o; // the bucket's first minute: always the open
      k.first = b.t;
      k.atStart = true;
    } else if (!k.atStart && b.t < k.first) {
      k.o = b.o; // backfill supplied an earlier minute than any seen so far
      k.first = b.t;
    }
    if (b.h > k.h) k.h = b.h;
    if (b.l < k.l) k.l = b.l;
    k.c = b.c; // bars are in time order, so the last one merged is the newest
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((k) => [k.t, roundTo(k.o, prec), roundTo(k.h, prec), roundTo(k.l, prec), roundTo(k.c, prec)]);
}

// Asia range of one session: highest high and lowest low of the 5-minute list.
// Rows at or after toTs (epoch seconds) are left out (the Asia window ends at
// 07:00 UTC); without toTs every row counts.
export function asiaRange(m5, toTs) {
  let h = null;
  let l = null;
  let n = 0;
  for (const row of m5 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    if (toTs != null && row[0] >= toTs) continue;
    n++;
    if (h === null || row[2] > h) h = row[2];
    if (l === null || row[3] < l) l = row[3];
  }
  return { h, l, n };
}

export function emptyCharts() {
  return { v: CHART_VERSION, builtAt: 0, day: "", triedAt: 0, symbols: {}, errors: [] };
}

// Age in days of a saved session date ("YYYY-MM-DD") from the current UTC day start.
function ageOfDay(dayStr, dayStart) {
  const t = Date.parse(String(dayStr || "") + "T00:00:00Z");
  if (!Number.isFinite(t)) return 1e9;
  return Math.round((dayStart - t / 1000) / DAY);
}

// Update st.charts from the 1-minute candles the worker already fetched this run.
// closed in a symbol = the Asia range window (07:00 UTC) is complete; the M5
// list keeps growing after 07:00 UTC until 00:00 UTC.
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used only for backfill)
// syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps its
// previous session (marked in errors).
export async function refreshCharts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.charts && st.charts.v === CHART_VERSION && st.charts.symbols ? st.charts : emptyCharts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const dayStart = dayStartOf(now);
  const today = dateOf(now);
  const windowEnd = dayStart + CHART_END_SEC; // next 00:00 UTC: candles merge all day (no candle limit)
  const asiaEnd = dayStart + ASIA_END_SEC; // 07:00 UTC: the Asia range box closes here
  const next = { v: CHART_VERSION, builtAt: now, day: today, triedAt: now, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      const sameDay = !!old && old.day === today;
      const lastMerge = sameDay ? old.updatedAt || 0 : 0;
      // 1-minute bars of today inside the day window (the forming minute included).
      const todayBars = bars.filter((b) => b && b.timestamp >= dayStart && b.timestamp < windowEnd);
      let merged = mergeM5(sameDay ? old.m5 : [], bars, dayStart, { prec });
      // Backfill only when bars cannot cover the gap: missed cron runs (last
      // merge older than 7 min) or a late first run of the day. Only while the
      // pair trades today (has at least one candle in the last minutes).
      const late = sameDay ? now - lastMerge > CHART_BACKFILL_AFTER_SEC : now - dayStart > CHART_BACKFILL_AFTER_SEC;
      if (late && todayBars.length > 0) {
        const h = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "1", from: dayStart, to: now });
        merged = mergeM5(merged, (h && h.candles) || [], dayStart, { prec });
      }
      if (!merged.length) {
        // No candle yet today (weekend, holiday, before the first candle): serve
        // the last saved day while it is recent.
        if (old && ageOfDay(old.day, dayStart) <= CHART_KEEP_DAYS) next.symbols[sym.e8] = old;
        continue;
      }
      // The gold box only covers the Asia window 00:00-07:00 UTC.
      const ar = asiaRange(merged, asiaEnd);
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        day: today,
        m5: merged,
        asiaH: ar.h,
        asiaL: ar.l,
        closed: now >= asiaEnd,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.charts = next;
  return next;
}

// ---------- H1 last-week box chart (Pair Chart widget, wire v3) ----------

export const H1_CHART_VERSION = 3;
export const H1_SEC = 3600; // 1-hour candles
export const WEEK_SEC = 604800; // 7 days: one week window
export const H1_BACKFILL_AFTER_SEC = 420; // full 60m fetch after a gap of 7 min

// Sunday 00:00 UTC of the week that holds ts (same rule as the weekly alerts).
export function h1WeekStart(ts) {
  const d = new Date(ts * 1000);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
  return midnight - d.getUTCDay() * DAY;
}

// E8 candles ({timestamp, open, high, low, close} or [t,o,h,l,c]) -> sorted
// [[t,o,h,l,c]] inside [from, to], rounded to prec. Bad rows skipped.
export function normalizeBars(candles, from, to, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const map = new Map();
  for (const row of candles || []) {
    const b = normBar(row);
    if (!b) continue;
    if (from != null && b.t < from) continue;
    if (to != null && b.t > to) continue;
    if (map.has(b.t)) continue;
    map.set(b.t, [b.t, roundTo(b.o, p), roundTo(b.h, p), roundTo(b.l, p), roundTo(b.c, p)]);
  }
  return Array.from(map.values()).sort((a, b) => a[0] - b[0]);
}

// E8 1-hour candles ({timestamp, open, high, low, close} or [t,o,h,l,c]) ->
// sorted [[t,o,h,l,c]] inside [from, to], rounded to prec. Bad rows skipped.
export function normalizeH1(candles, from, to, prec) {
  return normalizeBars(candles, from, to, prec);
}

// Merge 1-minute bars into the H1 buckets of the current week (bucket =
// weekStart + n * 3600), like mergeM5. Last week's buckets are kept as they
// are (only 1m bars at or after weekStart are merged). opts.windowFrom =
// start of the kept window (default weekStart - 7 days = last week start).
// A saved bucket holds its real open, so only a 1m bar that starts on the
// bucket start may replace the open; high/low are max/min and the close is the
// newest merged 1m close. Returns a new sorted list.
export function mergeH1(h1, bars1m, weekStart, opts = {}) {
  const winFrom = opts.windowFrom != null ? opts.windowFrom : weekStart - WEEK_SEC;
  const winTo = weekStart + WEEK_SEC;
  const prec = opts.prec == null ? 2 : opts.prec;
  const map = new Map();
  for (const row of h1 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= winFrom && t < winTo) || map.has(t)) continue;
    map.set(t, { t, o: row[1], h: row[2], l: row[3], c: row[4], first: t, atStart: true });
  }
  const bars = (bars1m || []).map(normBar).filter(Boolean).sort((a, b) => a.t - b.t);
  for (const b of bars) {
    if (!(b.t >= weekStart && b.t < winTo)) continue;
    const bt = weekStart + Math.floor((b.t - weekStart) / H1_SEC) * H1_SEC;
    const k = map.get(bt);
    if (!k) {
      map.set(bt, { t: bt, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t, atStart: b.t === bt });
      continue;
    }
    if (b.t === bt) {
      k.o = b.o; // the bucket's first minute: always the open
      k.first = b.t;
      k.atStart = true;
    } else if (!k.atStart && b.t < k.first) {
      k.o = b.o; // backfill supplied an earlier minute than any seen so far
      k.first = b.t;
    }
    if (b.h > k.h) k.h = b.h;
    if (b.l < k.l) k.l = b.l;
    k.c = b.c; // bars are in time order, so the last one merged is the newest
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((k) => [k.t, roundTo(k.o, prec), roundTo(k.h, prec), roundTo(k.l, prec), roundTo(k.c, prec)]);
}

// Last week box of one symbol: highest high and lowest low of the H1 candles
// in [from, weekStart). Returns { high, low, n } (high/low null when no bar).
export function h1Box(h1, from, weekStart) {
  let high = null;
  let low = null;
  let n = 0;
  for (const row of h1 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    if (!(row[0] >= from && row[0] < weekStart)) continue;
    n++;
    if (high === null || row[2] > high) high = row[2];
    if (low === null || row[3] < low) low = row[3];
  }
  return { high, low, n };
}

export function emptyH1Charts() {
  return { v: H1_CHART_VERSION, builtAt: 0, triedAt: 0, weekStart: 0, day: "", symbols: {}, errors: [] };
}

// Update st.h1charts for the Pair Chart widget (H1 candles of last week + this
// week and the last week high/low box).
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used for the full
//   60-minute history fetch: once per UTC day per pair, on a new week, or
//   after a gap longer than H1_BACKFILL_AFTER_SEC)
//   syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps
//   its previous chart (marked in errors); a fatal error is rethrown.
export async function refreshH1Charts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.h1charts && st.h1charts.v === H1_CHART_VERSION && st.h1charts.symbols ? st.h1charts : emptyH1Charts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const weekStart = h1WeekStart(now);
  const from = weekStart - WEEK_SEC;
  const today = dateOf(now);
  const next = { v: H1_CHART_VERSION, builtAt: now, triedAt: now, weekStart, day: today, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const sameWeek = !!old && old.weekStart === weekStart && Array.isArray(old.h1);
      const needFull = !sameWeek || old.day !== today;
      const gap = sameWeek && now - (old.updatedAt || 0) > H1_BACKFILL_AFTER_SEC;
      let h1;
      if (needFull || gap) {
        const h = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "60", from, to: now });
        h1 = normalizeH1((h && h.candles) || [], from, now, prec);
      } else {
        h1 = old.h1;
      }
      // Normal path: merge the 1-minute candles already fetched for this run.
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      h1 = mergeH1(h1, bars, weekStart, { windowFrom: from, prec });
      if (!h1.length) {
        if (old) next.symbols[sym.e8] = old;
        continue;
      }
      const bx = h1Box(h1, from, weekStart);
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        weekStart,
        day: today,
        h1,
        boxH: bx.high,
        boxL: bx.low,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.h1charts = next;
  return next;
}

// ---------- H8 last-month box chart (Pair Chart widget, wire v5) ----------

export const H8_CHART_VERSION = 4;
export const H8_SEC = 28800; // 8-hour candles (00:00, 08:00, 16:00 UTC)
export const H8_BACKFILL_AFTER_SEC = 420; // full 60m fetch after a gap of 7 min

// 00:00 UTC on the 1st of the UTC month that holds ts.
export function monthStartOf(ts) {
  const d = new Date(ts * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
}

// 00:00 UTC on the 1st of the UTC month before the month of monthStart.
export function prevMonthStart(monthStart) {
  const d = new Date(monthStart * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) / 1000;
}

// 00:00 UTC on the 1st of the UTC month after the month of monthStart.
export function nextMonthStart(monthStart) {
  const d = new Date(monthStart * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
}

// E8 60-minute candles ({timestamp, open, high, low, close} or [t,o,h,l,c]) ->
// 8-hour candles [[t,o,h,l,c], ...] sorted by time, rounded to prec. Buckets
// start at 00:00, 08:00 and 16:00 UTC (bucket = floor(t / 28800) * 28800).
// Only rows inside [from, to] count; bad rows are skipped. open = first hour's
// open, high/low = max/min, close = last hour's close.
export function buildH8(h1, from, to, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const map = new Map();
  const bars = (h1 || [])
    .map(normBar)
    .filter((b) => b && (from == null || b.t >= from) && (to == null || b.t <= to))
    .sort((a, b) => a.t - b.t);
  for (const b of bars) {
    const bt = Math.floor(b.t / H8_SEC) * H8_SEC;
    const k = map.get(bt);
    if (!k) {
      map.set(bt, { t: bt, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t, atStart: b.t === bt });
      continue;
    }
    if (b.t === bt) {
      k.o = b.o; // the hour on the bucket start: always the open
      k.first = b.t;
      k.atStart = true;
    } else if (!k.atStart && b.t < k.first) {
      k.o = b.o;
      k.first = b.t;
    }
    if (b.h > k.h) k.h = b.h;
    if (b.l < k.l) k.l = b.l;
    k.c = b.c; // bars are in time order, so the last one merged is the newest
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((k) => [k.t, roundTo(k.o, p), roundTo(k.h, p), roundTo(k.l, p), roundTo(k.c, p)]);
}

// Merge 1-minute bars into the H8 buckets of the current month (00:00, 08:00,
// 16:00 UTC buckets), like mergeH1. Last month's buckets are kept as they are
// (only 1m bars at or after monthStart are merged). opts.windowFrom = start
// of the kept window (default: start of last month); opts.windowTo = end of
// the window (default: start of next month). Returns a new sorted list.
export function mergeH8(h8, bars1m, monthStart, opts = {}) {
  const winFrom = opts.windowFrom != null ? opts.windowFrom : prevMonthStart(monthStart);
  const winTo = opts.windowTo != null ? opts.windowTo : nextMonthStart(monthStart);
  const prec = opts.prec == null ? 2 : opts.prec;
  const map = new Map();
  for (const row of h8 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= winFrom && t < winTo) || map.has(t)) continue;
    map.set(t, { t, o: row[1], h: row[2], l: row[3], c: row[4], first: t, atStart: true });
  }
  const bars = (bars1m || []).map(normBar).filter(Boolean).sort((a, b) => a.t - b.t);
  for (const b of bars) {
    if (!(b.t >= monthStart && b.t < winTo)) continue;
    const bt = Math.floor(b.t / H8_SEC) * H8_SEC;
    const k = map.get(bt);
    if (!k) {
      map.set(bt, { t: bt, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t, atStart: b.t === bt });
      continue;
    }
    if (b.t === bt) {
      k.o = b.o; // 1m bar on the bucket start: always the open
      k.first = b.t;
      k.atStart = true;
    } else if (!k.atStart && b.t < k.first) {
      k.o = b.o; // backfill supplied an earlier minute than any seen so far
      k.first = b.t;
    }
    if (b.h > k.h) k.h = b.h;
    if (b.l < k.l) k.l = b.l;
    k.c = b.c; // bars are in time order, so the last one merged is the newest
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((k) => [k.t, roundTo(k.o, prec), roundTo(k.h, prec), roundTo(k.l, prec), roundTo(k.c, prec)]);
}

// Last month box of one symbol: highest high and lowest low of the H8 candles
// in [from, monthStart). Returns { high, low, n } (high/low null when no bar).
export function h8Box(h8, from, monthStart) {
  let high = null;
  let low = null;
  let n = 0;
  for (const row of h8 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    if (!(row[0] >= from && row[0] < monthStart)) continue;
    n++;
    if (high === null || row[2] > high) high = row[2];
    if (low === null || row[3] < low) low = row[3];
  }
  return { high, low, n };
}

export function emptyH8Charts() {
  return { v: H8_CHART_VERSION, builtAt: 0, triedAt: 0, monthStart: 0, from: 0, day: "", symbols: {}, errors: [] };
}

// Update st.h8charts for the Pair Chart widget (8-hour candles of last month +
// this month and the last month high/low box).
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used for the full
//   60-minute history fetch: two calls per pair, last month and this month;
//   once per UTC day per pair, on a new month, or after a gap longer than
//   H8_BACKFILL_AFTER_SEC)
//   syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps
//   its previous chart (marked in errors); a fatal error is rethrown.
export async function refreshH8Charts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.h8charts && st.h8charts.v === H8_CHART_VERSION && st.h8charts.symbols ? st.h8charts : emptyH8Charts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const monthStart = monthStartOf(now);
  const from = prevMonthStart(monthStart);
  const to = nextMonthStart(monthStart);
  const today = dateOf(now);
  const next = { v: H8_CHART_VERSION, builtAt: now, triedAt: now, monthStart, from, day: today, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const sameMonth = !!old && old.monthStart === monthStart && Array.isArray(old.h8);
      const needFull = !sameMonth || old.day !== today;
      const gap = sameMonth && now - (old.updatedAt || 0) > H8_BACKFILL_AFTER_SEC;
      let h8;
      if (needFull || gap) {
        // Last month and this month in two 60-minute requests (under 750 rows each).
        const a = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "60", from, to: monthStart });
        const b = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "60", from: monthStart, to: now });
        h8 = buildH8([...((a && a.candles) || []), ...((b && b.candles) || [])], from, now, prec);
      } else {
        h8 = old.h8;
      }
      // Normal path: merge the 1-minute candles already fetched for this run.
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      h8 = mergeH8(h8, bars, monthStart, { windowFrom: from, windowTo: to, prec });
      if (!h8.length) {
        if (old) next.symbols[sym.e8] = old;
        continue;
      }
      const bx = h8Box(h8, from, monthStart);
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        monthStart,
        from,
        day: today,
        h8,
        boxH: bx.high,
        boxL: bx.low,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.h8charts = next;
  return next;
}

// ---------- Short rolling chart: M1 card (wire v7) ----------
// v2: M1 only. The M5 card of v1 is removed (v3.14); v1 state is ignored.

export const SHORT_CHART_VERSION = 2;
export const M1_SEC = 60; // 1-minute candles
export const SHORT_WIN_SEC = 7200; // 2 hours on the M1 card
export const M1_WIN_BUCKETS = SHORT_WIN_SEC / M1_SEC; // 120 one-minute slots
export const M1_BOX_SEC = 1800; // M1 gold box = the first half hour of each hour (HH:00-HH:30 UTC)
export const M1_BOX_BUCKETS = M1_BOX_SEC / M1_SEC; // 30
export const SHORT_KEEP_SEC = 9000; // 2.5 hours kept in the rolling buffer
export const M1_KEEP_BUCKETS = SHORT_KEEP_SEC / M1_SEC; // 150
export const SHORT_BACKFILL_AFTER_SEC = 420; // full fetch after a gap of 7 min
export const SHORT_EXT_SLOTS = 5; // dashed high/low extension slots right of a box

// ---------- Rolling 5-minute chart: High/Low Break widget (wire v8) ----------

export const HL5_CHART_VERSION = 1;
export const HL5_KEEP_SEC = 12 * 3600; // 12 hours of 5-minute buckets kept per pair
export const HL5_KEEP_BUCKETS = HL5_KEEP_SEC / M5_SEC; // 144
export const HL5_BACKFILL_AFTER_SEC = 420; // full fetch after a gap of 7 min
export const HL4_SEC = 4 * 3600; // widest high/low time frame (4h); wire window = 2 x 4h

// Merge 1-minute bars into a rolling list of 1-minute candles.
//   m1       existing [[t, o, h, l, c], ...] (t = candle start, ascending)
//   bars1m   E8 1-minute candles ({timestamp, ...}) or [t,o,h,l,c]
//   from, to keep window [from, to) in epoch seconds; prec = rounding digits
// A 1-minute bar replaces the saved candle of the same minute (newest close).
// Returns a new sorted list.
export function mergeM1(m1, bars1m, from, to, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const map = new Map();
  for (const row of m1 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= from && t < to) || map.has(t)) continue;
    map.set(t, [t, row[1], row[2], row[3], row[4]]);
  }
  const bars = (bars1m || []).map(normBar).filter(Boolean).sort((a, b) => a.t - b.t);
  for (const b of bars) {
    if (!(b.t >= from && b.t < to)) continue;
    const bt = Math.floor(b.t / M1_SEC) * M1_SEC;
    map.set(bt, [bt, b.o, b.h, b.l, b.c]);
  }
  return Array.from(map.values())
    .sort((a, b) => a[0] - b[0])
    .map((r) => [r[0], roundTo(r[1], p), roundTo(r[2], p), roundTo(r[3], p), roundTo(r[4], p)]);
}

// M1 card boxes: the first half hour of each UTC hour (HH:00-HH:30) that has
// at least one 1-minute candle in [from, to). Returns sorted
// [{ from: hour start, high, low }]. Candles of the second half hour belong
// to no box.
export function buildM1Boxes(rows, from, to) {
  const map = new Map();
  for (const row of rows || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= from && t < to)) continue;
    const h = Math.floor(t / 3600) * 3600;
    if (t >= h + M1_BOX_SEC) continue; // second half hour: no box
    const k = map.get(h) || { from: h, high: row[2], low: row[3] };
    if (row[2] > k.high) k.high = row[2];
    if (row[3] < k.low) k.low = row[3];
    map.set(h, k);
  }
  return Array.from(map.values()).sort((a, b) => a.from - b.from);
}

// Wire view of one saved short chart (read only, no state change): the last
// 2 hours of 1-minute candles + their first-half-hour boxes. The window ends
// at the newest candle (so a closed market keeps showing the last saved
// candles).
const EMPTY_SHORT_VIEW = Object.freeze({ m1: [], m1From: 0, m1Boxes: [] });
export function shortView(rec) {
  const out = { m1: [], m1From: 0, m1Boxes: [] };
  if (!rec || typeof rec !== "object") return out;
  const all1 = (Array.isArray(rec.m1) ? rec.m1 : [])
    .filter((r) => Array.isArray(r) && r.length >= 5 && typeof r[0] === "number")
    .slice()
    .sort((a, b) => a[0] - b[0]);
  if (all1.length) {
    const newest = all1[all1.length - 1][0];
    out.m1From = newest - (M1_WIN_BUCKETS - 1) * M1_SEC;
    out.m1 = all1.filter((r) => r[0] >= out.m1From && r[0] <= newest);
    out.m1Boxes = buildM1Boxes(out.m1, out.m1From, newest + M1_SEC);
  }
  return out;
}

export function emptyShortCharts() {
  return { v: SHORT_CHART_VERSION, builtAt: 0, symbols: {}, errors: [] };
}

// Update st.shortcharts for the Pair Chart M1 card (v2: M1 only).
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used for the full
//   history fetch: resolution "1", from = now - 2.5 h to now; first run of a
//   pair, a new pair, or a gap longer than 7 min: one E8 call)
//   syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps
//   its previous data (marked in errors); a fatal error is rethrown.
export async function refreshShortCharts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.shortcharts && st.shortcharts.v === SHORT_CHART_VERSION && st.shortcharts.symbols ? st.shortcharts : emptyShortCharts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const next = { v: SHORT_CHART_VERSION, builtAt: now, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const same = !!old && Array.isArray(old.m1);
      const gap = same && now - (old.updatedAt || 0) > SHORT_BACKFILL_AFTER_SEC;
      let m1 = same ? old.m1 : [];
      if (!same || gap) {
        const from = now - SHORT_KEEP_SEC;
        const b = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "1", from, to: now });
        const f1 = normalizeBars((b && b.candles) || [], from, now + M1_SEC, prec);
        // A closed market (weekend): the full fetch is empty, keep the saved candles.
        if (f1.length) m1 = f1;
      }
      // Normal path: merge the 1-minute candles already fetched for this run.
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      m1 = mergeM1(m1, bars, 0, now + M1_SEC, prec);
      // Trim the rolling buffer: newest 150 minutes.
      if (m1.length) {
        const keepFrom = m1[m1.length - 1][0] - (M1_KEEP_BUCKETS - 1) * M1_SEC;
        m1 = m1.filter((r) => r[0] >= keepFrom);
      }
      if (!m1.length) {
        if (old) next.symbols[sym.e8] = old;
        continue;
      }
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        m1,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.shortcharts = next;
  return next;
}

// ---------- Rolling 5-minute chart: High/Low Break widget (wire v8) ----------

export function emptyHl5Charts() {
  return { v: HL5_CHART_VERSION, builtAt: 0, symbols: {}, errors: [] };
}

// Update st.hl5charts: the last 12 hours of 5-minute candles per selected pair
// (the High/Low Break widget shows the last 12 hours of 5-minute candles, up
// to 144 rows, and the previous high/low of the 15m / 1h / 4h period).
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used for the full
//   fetch: resolution "5", from = now - 12 h to now; first run of a pair, a
//   new pair, or a gap longer than 7 min: one E8 call)
//   syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps
//   its previous data (marked in errors); a fatal error is rethrown.
export async function refreshHl5Charts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.hl5charts && st.hl5charts.v === HL5_CHART_VERSION && st.hl5charts.symbols ? st.hl5charts : emptyHl5Charts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const next = { v: HL5_CHART_VERSION, builtAt: now, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const same = !!old && Array.isArray(old.m5);
      const gap = same && now - (old.updatedAt || 0) > HL5_BACKFILL_AFTER_SEC;
      let m5 = same ? old.m5 : [];
      if (!same || gap) {
        const from = now - HL5_KEEP_SEC;
        const a = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "5", from, to: now });
        const f5 = normalizeBars((a && a.candles) || [], from, now + M5_SEC, prec);
        // A closed market (weekend): the full fetch is empty, keep the saved candles.
        if (f5.length) m5 = f5;
      }
      // Normal path: merge the 1-minute candles already fetched for this run.
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      m5 = mergeM5(m5, bars, 0, { from: 0, to: now + M5_SEC, prec });
      // Trim the rolling buffer: newest 144 five-minute buckets (12 hours).
      if (m5.length) {
        const keepFrom = m5[m5.length - 1][0] - (HL5_KEEP_BUCKETS - 1) * M5_SEC;
        m5 = m5.filter((r) => r[0] >= keepFrom);
      }
      if (!m5.length) {
        if (old) next.symbols[sym.e8] = old;
        continue;
      }
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        m5,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.hl5charts = next;
  return next;
}

// Wire view of one saved High/Low Break 5-minute chart (read only, v3.17):
// hl5 = the 5-minute candles of the last 12 hours (the 144 aligned five-minute
// buckets that end with the current bucket; the Candles card of the widget
// and the Renko / Range / P&F chart types use them). hlFrom stays the start of
// the previous 4-hour period (UTC 00:00 / 04:00 / 08:00 / 12:00 / 16:00 /
// 20:00): the window of the previous high/low of the widget. Older app
// versions drop the rows before hlFrom, so they keep working. The 1-hour and
// 15-minute windows of the widget are subsets of these rows.
// Returns { hlFrom, hl5 }.
export function hl5View(rec, now) {
  const cur = Math.floor(now / HL4_SEC) * HL4_SEC;
  const from = cur - HL4_SEC;
  const b = Math.floor(now / M5_SEC) * M5_SEC;
  const winFrom = b - (HL5_KEEP_BUCKETS - 1) * M5_SEC; // 144 buckets, newest = current bucket
  const rows = rec && Array.isArray(rec.m5)
    ? rec.m5.filter((r) => Array.isArray(r) && r.length >= 5 && typeof r[0] === "number" && r[0] >= winFrom && r[0] <= now).slice().sort((a, c) => a[0] - c[0])
    : [];
  return { hlFrom: from, hl5: rows };
}

// ---------- Rolling 15-minute chart: M15 Asia range card (wire v8) ----------

export const M15_CHART_VERSION = 1;
export const M15_SEC = 900; // 15-minute candles
export const M15_WIN_SEC = 48 * 3600; // 48 hours on the M15 card (192 candles)
export const M15_WIN_BUCKETS = M15_WIN_SEC / M15_SEC; // 192
export const M15_KEEP_SEC = 58 * 3600; // 58 hours kept in the rolling buffer
export const M15_KEEP_BUCKETS = M15_KEEP_SEC / M15_SEC; // 232
export const M15_BACKFILL_AFTER_SEC = 420; // full fetch after a gap of 7 min

export function emptyM15Charts() {
  return { v: M15_CHART_VERSION, builtAt: 0, symbols: {}, errors: [] };
}

// Merge 1-minute bars into a list of 15-minute buckets (same rules as mergeM5:
// the open of a bucket is its first 1-minute open, the close is the last
// merged 1-minute close, high/low are the max/min).
//   m15      existing [[t, o, h, l, c], ...] (t = bucket start, ascending)
//   bars1m   E8 1-minute candles ({timestamp, ...}) or [t,o,h,l,c]
//   from, to keep window [from, to) in epoch seconds; prec = rounding digits
// A saved bucket already holds its first minute: only a bar that starts
// exactly on the bucket start replaces its open. Returns a new sorted list.
export function mergeM15(m15, bars1m, from, to, prec) {
  const p = Math.max(0, Math.min(8, prec == null ? 2 : prec));
  const map = new Map();
  for (const row of m15 || []) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = row[0];
    if (typeof t !== "number" || !(t >= from && t < to) || map.has(t)) continue;
    map.set(t, { t, o: row[1], h: row[2], l: row[3], c: row[4], first: t, atStart: true });
  }
  const bars = (bars1m || []).map(normBar).filter(Boolean).sort((a, b) => a.t - b.t);
  for (const b of bars) {
    if (!(b.t >= from && b.t < to)) continue;
    const bt = Math.floor(b.t / M15_SEC) * M15_SEC;
    const k = map.get(bt);
    if (!k) {
      map.set(bt, { t: bt, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t, atStart: b.t === bt });
      continue;
    }
    if (b.t === bt) {
      k.o = b.o; // the bucket's first minute: always the open
      k.first = b.t;
      k.atStart = true;
    } else if (!k.atStart && b.t < k.first) {
      k.o = b.o; // backfill supplied an earlier minute than any seen so far
      k.first = b.t;
    }
    if (b.h > k.h) k.h = b.h;
    if (b.l < k.l) k.l = b.l;
    k.c = b.c; // bars are in time order, so the last one merged is the newest
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((k) => [k.t, roundTo(k.o, p), roundTo(k.h, p), roundTo(k.l, p), roundTo(k.c, p)]);
}

// Update st.m15charts for the Pair Chart M15 Asia range card (v1).
//   recentByE8[e8] = E8 1-minute candles of the last minutes (newest last)
//   e8Call(env, tool, args) is the worker's E8 MCP helper (used for the full
//   history fetch: resolution "15", from = now - 58 h to now; first run of a
//   pair, a new pair, or a gap longer than 7 min: one E8 call)
//   syms = [{ e8, name, prec, pip }] in watchlist order. A failed pair keeps
//   its previous data (marked in errors); a fatal error is rethrown.
export async function refreshM15Charts(env, st, now, e8Call, syms, recentByE8) {
  const list = syms || [];
  const cur = st.m15charts && st.m15charts.v === M15_CHART_VERSION && st.m15charts.symbols ? st.m15charts : emptyM15Charts();
  const prev = cur.symbols || {};
  const recent = recentByE8 || {};
  const next = { v: M15_CHART_VERSION, builtAt: now, symbols: {}, errors: [] };
  for (const sym of list) {
    const old = prev[sym.e8] || null;
    const prec = sym.prec == null ? 2 : sym.prec;
    try {
      const same = !!old && Array.isArray(old.m15);
      const gap = same && now - (old.updatedAt || 0) > M15_BACKFILL_AFTER_SEC;
      let m15 = same ? old.m15 : [];
      if (!same || gap) {
        const from = now - M15_KEEP_SEC;
        const a = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "15", from, to: now });
        const f15 = normalizeBars((a && a.candles) || [], from, now + M15_SEC, prec);
        // A closed market (weekend): the full fetch is empty, keep the saved candles.
        if (f15.length) m15 = f15;
      }
      // Normal path: merge the 1-minute candles already fetched for this run.
      const bars = Array.isArray(recent[sym.e8]) ? recent[sym.e8] : [];
      m15 = mergeM15(m15, bars, 0, now + M15_SEC, prec);
      // Trim the rolling buffer: newest 232 fifteen-minute buckets (58 hours).
      if (m15.length) {
        const keepFrom = m15[m15.length - 1][0] - (M15_KEEP_BUCKETS - 1) * M15_SEC;
        m15 = m15.filter((r) => r[0] >= keepFrom);
      }
      if (!m15.length) {
        if (old) next.symbols[sym.e8] = old;
        continue;
      }
      next.symbols[sym.e8] = {
        e8: sym.e8,
        name: sym.name || sym.e8,
        prec,
        pip: sym.pip || 1,
        m15,
        updatedAt: now,
      };
    } catch (e) {
      const msg = String((e && e.message) || e);
      next.errors.push(sym.e8 + ": " + msg);
      if (old) next.symbols[sym.e8] = old;
      if (e && e.fatal) throw e;
    }
  }
  st.m15charts = next;
  return next;
}

// Wire view of one saved M15 chart (read only, no state change): the 15-minute
// candles of the last 48 hours (at most 192 rows). The window is anchored at
// the newest saved bucket (m15From = newest - 191 * 15 min), so a closed
// market keeps showing the last saved candles. The Asia range boxes are built
// on the phone from these rows (UTC day 00:00-07:00).
// Returns { m15, m15From }.
export function m15View(rec, now) {
  const out = { m15: [], m15From: 0 };
  const all = rec && Array.isArray(rec.m15)
    ? rec.m15
        .filter((r) => Array.isArray(r) && r.length >= 5 && typeof r[0] === "number" && r[0] <= now)
        .slice()
        .sort((a, b) => a[0] - b[0])
    : [];
  if (!all.length) return out;
  const newest = Math.floor(all[all.length - 1][0] / M15_SEC) * M15_SEC;
  out.m15From = newest - (M15_WIN_BUCKETS - 1) * M15_SEC;
  out.m15 = all.filter((r) => r[0] >= out.m15From);
  return out;
}

// JSON for GET /api/charts (read only, no keys), wire v8: for the selected
// pairs, the Pair Chart cards and the High/Low Break chart in one reply:
//   - H1 last-week box card: weekStart, h1 candles of last week + this week,
//     boxH / boxL (last week high / low), updatedAt  (from st.h1charts, v3);
//   - H8 last-month box card: monthStart, h8 candles of last month + this
//     month (8-hour buckets 00:00 / 08:00 / 16:00 UTC), h8BoxH / h8BoxL (last
//     month high / low), h8UpdatedAt  (from st.h8charts, v4);
//   - M1 card: m1 candles of the last 2 hours (newest 120 minutes), m1From
//     (window start), m1Boxes (HH:00-HH:30 boxes in the window, with
//     high / low); built on read from st.shortcharts, v2 (shortView).
//   - M15 Asia range card: m15 candles of the last 48 hours (at most 192
//     rows, window start m15From, anchored at the newest candle) from
//     st.m15charts, v1 (m15View); m15UpdatedAt (v3.18).
//   - High/Low Break chart: hlFrom (start of the previous 4-hour period) and
//     hl5 (the 5-minute candles of the last 12 h: at most 144 rows) from
//     st.hl5charts, v1 (hl5View); hl5UpdatedAt.
// Plus bid / ask per symbol and ticksAt from st.ticks (live spread) while the
// quotes are fresh (ticksView). The M5 card of wire v6 is removed (v3.14).
export function buildChartsStatus(st, now) {
  const c = st && st.h1charts && st.h1charts.v === H1_CHART_VERSION ? st.h1charts : null;
  const c8 = st && st.h8charts && st.h8charts.v === H8_CHART_VERSION && st.h8charts.symbols ? st.h8charts : null;
  const sc = st && st.shortcharts && st.shortcharts.v === SHORT_CHART_VERSION && st.shortcharts.symbols ? st.shortcharts : null;
  const hc = st && st.hl5charts && st.hl5charts.v === HL5_CHART_VERSION && st.hl5charts.symbols ? st.hl5charts : null;
  const mc = st && st.m15charts && st.m15charts.v === M15_CHART_VERSION && st.m15charts.symbols ? st.m15charts : null;
  const tk = ticksView(st, now);
  const weekStart = (c && c.weekStart) || h1WeekStart(now);
  const monthStart = (c8 && c8.monthStart) || monthStartOf(now);
  const base = {
    ok: true,
    v: CHARTS_WIRE_VERSION,
    now,
    builtAt: 0,
    weekStart,
    from: weekStart - WEEK_SEC,
    monthStart,
    monthFrom: prevMonthStart(monthStart),
    h1: H1_SEC,
    m15: M15_SEC,
    h8: H8_SEC,
    m1: M1_SEC,
    m1Win: SHORT_WIN_SEC,
    m1Box: M1_BOX_SEC,
    ext: SHORT_EXT_SLOTS,
    ticksAt: tk ? tk.ts : 0, // time of the live bid/ask quotes (0 = none fresh)
    symbols: [],
    errors: [],
  };
  if (!c && !c8 && !sc && !hc && !mc) return base;
  const selected = st && Array.isArray(st.selected) && st.selected.length ? st.selected.slice() : [];
  const symbols = [];
  for (const id of selected) {
    const s = c && c.symbols && c.symbols[id];
    const m = c8 && c8.symbols && c8.symbols[id];
    const t = sc && sc.symbols && sc.symbols[id];
    const h5 = hc && hc.symbols && hc.symbols[id];
    const q15 = mc && mc.symbols && mc.symbols[id];
    if (!s && !m && !t && !h5 && !q15) continue;
    const first = s || m || t || h5 || q15;
    const prec = first.prec != null ? first.prec : 2;
    const pip = first.pip != null ? first.pip : 1;
    const sv = shortView(t);
    const hv = hl5View(h5, now);
    const mv = m15View(q15, now);
    const out = {
      e8: id,
      name: first.name || id,
      prec,
      pip,
      bid: tk && tk.q[id] ? tk.q[id].bid : null, // live bid (spread on the live price label)
      ask: tk && tk.q[id] ? tk.q[id].ask : null, // live ask
      weekStart: s ? s.weekStart : weekStart,
      h1: s ? s.h1 : [],
      boxH: s ? s.boxH : null,
      boxL: s ? s.boxL : null,
      updatedAt: s ? s.updatedAt : 0,
      monthStart: m ? m.monthStart : monthStart,
      h8: m ? m.h8 : [],
      h8BoxH: m ? m.boxH : null,
      h8BoxL: m ? m.boxL : null,
      h8UpdatedAt: m ? m.updatedAt : 0,
      m1: sv.m1,
      m1From: sv.m1From,
      m1Boxes: sv.m1Boxes,
      shortUpdatedAt: t ? t.updatedAt || 0 : 0,
      m15: mv.m15,
      m15From: mv.m15From,
      m15UpdatedAt: q15 ? q15.updatedAt || 0 : 0,
      hlFrom: hv.hlFrom,
      hl5: hv.hl5,
      hl5UpdatedAt: h5 ? h5.updatedAt || 0 : 0,
    };
    symbols.push(out);
  }
  return Object.assign(base, {
    builtAt: Math.max((c && c.builtAt) || 0, (c8 && c8.builtAt) || 0, (sc && sc.builtAt) || 0, (hc && hc.builtAt) || 0, (mc && mc.builtAt) || 0),
    symbols,
    errors: [...((c && c.errors) || []), ...((c8 && c8.errors) || []), ...((sc && sc.errors) || []), ...((hc && hc.errors) || []), ...((mc && mc.errors) || [])],
  });
}

// ---------- live bid/ask quotes (spread on the Pair Chart live price label) ----------

/**
 * Fresh tick quotes from st.ticks: { ts, q: { GBPUSD: { bid, ask }, ... } } or
 * null when missing, too old (TICKS_FRESH_SEC) or stamped in the future.
 */
export function ticksView(st, now) {
  const t = st && st.ticks;
  if (!t || !t.q || !(Number(t.ts) > 0)) return null;
  if (now - t.ts > TICKS_FRESH_SEC || now - t.ts < -120) return null;
  return { ts: t.ts, q: t.q };
}

/**
 * Live bid/ask quotes from the E8 terminal ticks endpoint (public, no key):
 * GET https://trade.e8markets.com/api/ticks?symbols=GBPUSD,GBPJPY,...
 * Reply: { "GBPUSD": { bid, ask, mid }, ... }. ids are the E8 terminal symbols
 * (same codes as the selected pairs: GBPUSD, DOW, NSDQ, SP, XAUUSD ...).
 * Stored in st.ticks = { ts, q: { id: { bid, ask } } } (same KV state value,
 * no extra write). Throws on HTTP error or no quotes; the caller keeps the
 * saved quotes then.
 */
export async function refreshTicks(st, now, ids) {
  const list = (ids || []).filter((x) => typeof x === "string" && x.length > 0);
  if (!list.length) return null;
  const res = await fetch(TICKS_URL + encodeURIComponent(list.join(",")), {
    headers: {
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36",
    },
  });
  if (!res.ok) throw new Error("ticks HTTP " + res.status);
  const j = await res.json();
  const q = {};
  for (const id of list) {
    const v = j && j[id];
    if (v && typeof v.bid === "number" && typeof v.ask === "number" && v.bid > 0 && v.ask >= v.bid) {
      q[id] = { bid: roundTo(v.bid, 8), ask: roundTo(v.ask, 8) };
    }
  }
  if (!Object.keys(q).length) throw new Error("ticks: no quotes");
  st.ticks = { ts: now, q };
  return st.ticks;
}
