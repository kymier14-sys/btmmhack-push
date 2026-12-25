// BTMMHACK alerts - Cloudflare Worker code (also runs on the phone server)
//
// Cron (every 2 minutes): reads E8 Markets 1-minute candles through the E8 MCP
// API, updates the Pair Chart boxes and keeps the state in Workers KV.
//
// Notification service: High Low Alerts (pair_alerts.mjs). Each gold box edge
// of the three cards sends leg A when price touches the edge, marks a sweep
// after 25 pips or more beyond the edge, then sends leg B (phase 2, potential
// second leg) when price comes back and touches the edge again.
//   H1 card  : last week high/low    (st.h1charts boxH/boxL)
//   H8 card  : last month high/low   (st.h8charts boxH/boxL)
//   M15 card : Asia range 00:00-07:00 UTC high/low (st.m15charts rows)
// Three phone-alert switches (KV alerts_switches: week / month / asia, default
// all ON) mute the phone alerts of one group; the states keep updating.
// The High/Low Break widget (5-minute candles + previous period high/low
// lines, 15m / 1h / 4h) is charts only: no alerts (v3.15).
// The M1 card (1-minute candles, first half hour of each hour boxed, dashed
// high/low extension lines) is charts only: no alerts. The M15 and M5 cards
// were removed (v3.14); widgets on M15 now show the H1 card, widgets on M5
// now show the M1 card.
// Alerts are stored in st.alerts (type "pair"). The phone alert client polls
// /api/status and shows one Android notification per alert. There is no ntfy
// push anymore. The dashboard page (/) is the High Low Alerts page
// (high_low_page.mjs): three alert switches + a HIGH / LOW matrix per pair.
//
// The weekly high/low levels (st.symbols) are still computed for the legacy
// highState / lowState status fields; they send no alert and no push.
// The box sweeps page, the ADR & Peak Formation tracker page and the Asia bias
// report page stay, but they send no alert and no push either.
//
// Pairs: the page lists all E8 pairs (forex, indices, commodities, crypto)
// grouped by type. The selected pairs are stored in KV and only they are
// polled (max 12, to stay inside the E8 daily call limit).
//
// The same code serves the ADR & Peak Formation tracker (/tracker page,
// /api/tracker, adr_tracker.mjs), the Pair Chart data (/api/charts,
// pair_chart.mjs) and the economic release calendar for the News Releases
// widget (/api/news and /news, news_calendar.mjs, fetched every 10 minutes).

import {
  TRACKER_VERSION,
  TRACKER_HIST_DAYS,
  TRACKER_PAGE_HTML,
  emptyTracker,
  buildTrackerSymbol,
  stepTrackerSymbol,
  mergeTrackerEvents,
  scoreEventsWith15m,
  updateOutcomes1m,
  buildTrackerStatus,
  dayStartOf,
  dateOf,
} from "./adr_tracker.mjs";
import { refreshCharts, refreshH1Charts, refreshH8Charts, refreshShortCharts, refreshHl5Charts, refreshM15Charts, refreshTicks, buildChartsStatus } from "./pair_chart.mjs";
import { runPairAlerts, emptyPairAlerts } from "./pair_alerts.mjs";
import { refreshNews, buildNewsStatus, NEWS_PAGE_HTML } from "./news_calendar.mjs";
import { HIGH_LOW_PAGE_HTML } from "./high_low_page.mjs";
import { runBoxAlerts, buildBoxStatus, BOX_PAGE_HTML } from "./box_alert.mjs";
import { readWidgetChips, chipsView, applyChipSettings, WIDGET_CHIPS_KEY } from "./widget_chips.mjs";
import { ASIA_PAGE_HTML, ASIA_REPORT_KEY, ASIA_DEFAULT_TZ, ASIA_DEFAULT_TIME, runAsiaReport } from "./asia_report.mjs";
import {
  TRADE_PLAN_KEY,
  TRADE_PLAN_PAGE_HTML,
  readTradePlan,
  tradePlanView,
  syncTradePlan,
  applyTradePlanSettings,
  resetTradePlanState,
} from "./trade_plan.mjs";

export const CONFIG = {
  cutoffPips: 25,
  warnPips: 50,
  maxSelected: 12,
  defaultSelected: ["DOW", "NSDQ", "SP", "NIKKEI", "DAX", "BTCUSD", "GBPUSD", "GBPJPY", "GBPCHF"],
  cfdSymbols: ["ASX", "BRENT", "DAX", "DOW", "NIKKEI", "NSDQ", "SP", "WTI", "XAGUSD", "XAUUSD"],
  indexSymbols: ["ASX", "DAX", "DOW", "NIKKEI", "NSDQ", "SP"],
};

const SHORT_NAMES = { DOW: "US30", NSDQ: "NAS100", SP: "SPX", NIKKEI: "JP225", DAX: "GER30", ASX: "AUS200" };
const GROUPS = [
  { key: "forex", label: "Forex" },
  { key: "indices", label: "Indices" },
  { key: "commodities", label: "Commodities" },
  { key: "crypto", label: "Crypto" },
];

const MCP_URL = "https://trade.e8markets.com/api/mcp";
const STATE_KEY = "state";
const CATALOG_KEY = "catalog";
const STATE_VERSION = 2;
const CATALOG_TTL = 86400;
const LEVEL_METHOD = "15m-rollup";
const ALERTS_OFF_KEY = "alerts_off";
const ALERTS_SWITCHES_KEY = "alerts_switches";
export const ALERT_SWITCH_KEYS = ["week", "month", "asia"];

// ---------- helpers ----------

export function weekStartOf(ts) {
  // Sunday 00:00 UTC of the week that contains ts.
  const d = new Date(ts * 1000);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
  return midnight - d.getUTCDay() * 86400;
}

export function fmtPrice(v, prec) {
  return Number(v).toFixed(prec);
}

// Roll up intraday E8 candles into last week's high/low and this week's running
// high/low. weekStart = Sunday 00:00 UTC in seconds. Last week is
// [weekStart - 7 days, weekStart); this week is [weekStart, ...).
// E8 daily (D) candles are incomplete on many dates, so the weekly levels come
// from the 15-minute feed instead.
export function weeklyLevelsFromIntraday(candles, weekStart) {
  const prevFrom = weekStart - 604800;
  let levelHigh = null;
  let levelLow = null;
  let weekHigh = null;
  let weekLow = null;
  for (const c of candles || []) {
    if (!c || typeof c.timestamp !== "number") continue;
    if (c.timestamp >= prevFrom && c.timestamp < weekStart) {
      if (levelHigh === null || c.high > levelHigh) levelHigh = c.high;
      if (levelLow === null || c.low < levelLow) levelLow = c.low;
    } else if (c.timestamp >= weekStart) {
      if (weekHigh === null || c.high > weekHigh) weekHigh = c.high;
      if (weekLow === null || c.low < weekLow) weekLow = c.low;
    }
  }
  return { levelHigh, levelLow, weekHigh, weekLow };
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function stepLevel(side, level, lvlState, cut, candle) {
  // side: "HIGH" | "LOW"; level: last week's high or low; cut: cutoff distance.
  const eps = Math.max(1e-9, Math.abs(level) * 1e-12);
  const touch = candle.low <= level + eps && candle.high >= level - eps;
  const beyond = side === "HIGH" ? candle.high > level + cut + eps : candle.low < level - cut - eps;
  let state = lvlState.state;
  let alertTs = lvlState.alertTs || 0;
  let fired = false;
  let kind = null;

  if (state === "ARMED") {
    if (touch) {
      if (candle.timestamp > alertTs) {
        fired = true;
        alertTs = candle.timestamp;
        kind = "touch";
      }
      state = "FIRED";
    }
    if (beyond) state = "BEYOND";
  } else if (state === "FIRED") {
    if (beyond) state = "BEYOND";
  } else {
    // BEYOND
    if (touch) {
      if (candle.timestamp > alertTs) {
        fired = true;
        alertTs = candle.timestamp;
        kind = "retest";
      }
      state = "FIRED";
    }
    if (beyond) state = "BEYOND";
  }
  return { state, alertTs, fired, kind };
}

// ---------- E8 Markets MCP ----------

export async function e8Call(env, tool, args) {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: tool, arguments: args },
  });
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: "Bearer " + env.E8_API_KEY,
    },
    body,
  });
  if (res.status === 401 || res.status === 403) {
    const e = new Error("E8 credential rejected (" + res.status + ")");
    e.fatal = true;
    throw e;
  }
  if (res.status === 429) {
    throw new Error("E8 rate limited (429), retry-after " + (res.headers.get("retry-after") || "?"));
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    throw new Error("E8 returned non-JSON (HTTP " + res.status + ")");
  }
  if (data.error) {
    const msg = data.error.message || JSON.stringify(data.error);
    const e = new Error(tool + ": " + msg);
    if (/insufficient permissions/i.test(msg)) e.fatal = true;
    throw e;
  }
  const payload = data && data.result && data.result.content && data.result.content[0] && data.result.content[0].text;
  if (payload == null) throw new Error(tool + ": empty result");
  try {
    return JSON.parse(payload);
  } catch (_) {
    throw new Error(tool + ": unexpected payload " + String(payload).slice(0, 120));
  }
}

// ---------- E8 pair catalog ----------

// One E8 asset -> catalog item, or null if we do not offer it for monitoring.
export function classifyAsset(a) {
  const symbol = a && a.symbol;
  if (!symbol || symbol.startsWith("HL_")) return null;
  if (a.class === "forex" && /^[A-Z]{6}$/.test(symbol)) {
    const quote = symbol.slice(3);
    return {
      symbol,
      name: symbol,
      e8Name: a.name || symbol,
      cls: "forex",
      group: "forex",
      quote,
      pip: quote === "JPY" ? 0.01 : 0.0001,
      prec: a.pricePrecision || (quote === "JPY" ? 3 : 5),
    };
  }
  if (a.class === "futures" && symbol.endsWith("USD")) {
    return {
      symbol,
      name: symbol,
      e8Name: a.name || symbol,
      cls: "futures",
      group: "crypto",
      quote: "USD",
      pip: 1,
      prec: a.pricePrecision || 2,
    };
  }
  if (a.class === "cfd" && CONFIG.cfdSymbols.indexOf(symbol) >= 0) {
    return {
      symbol,
      name: SHORT_NAMES[symbol] || symbol,
      e8Name: a.name || symbol,
      cls: "cfd",
      group: CONFIG.indexSymbols.indexOf(symbol) >= 0 ? "indices" : "commodities",
      quote: "USD",
      pip: 1,
      prec: a.pricePrecision || 2,
    };
  }
  return null;
}

// Build the catalog from E8: all forex pairs (assetClass=forex), all *USD
// crypto futures (search "<letter>USD") and the known CFD symbols.
// E8's assetClass filter only works for "forex", and limit is max 100, so the
// other groups are found with narrow search queries. Runs once a day at most.
export async function buildCatalog(env) {
  const items = {};
  const add = (assets) => {
    for (const a of assets || []) {
      const it = classifyAsset(a);
      if (it) items[it.symbol] = it;
    }
  };
  const thunks = [() => e8Call(env, "e8_trade_asset_list", { assetClass: "forex", limit: 100 })];
  for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    thunks.push(() => e8Call(env, "e8_trade_asset_list", { search: L + "USD", limit: 100 }));
  }
  for (const s of CONFIG.cfdSymbols) {
    thunks.push(() => e8Call(env, "e8_trade_asset_list", { search: s, limit: 100 }));
  }
  for (let i = 0; i < thunks.length; i += 8) {
    const batch = thunks.slice(i, i + 8);
    const results = await Promise.all(batch.map((fn) => fn()));
    for (const r of results) add(r && r.assets);
  }
  if (!Object.keys(items).length) throw new Error("E8 asset list returned no usable pairs");
  const catalog = { ts: Math.floor(Date.now() / 1000), items };
  await env.ALERTS.put(CATALOG_KEY, JSON.stringify(catalog));
  return catalog;
}

export async function getCatalog(env, allowBuild = true) {
  let c = null;
  try {
    c = await env.ALERTS.get(CATALOG_KEY, "json");
  } catch (_) {}
  const fresh = c && c.items && Math.floor(Date.now() / 1000) - c.ts < CATALOG_TTL;
  if (fresh) return c;
  if (!allowBuild) return c && c.items ? c : null;
  return await buildCatalog(env);
}

export function catalogView(catalog) {
  const groups = GROUPS.map((g) => ({ key: g.key, label: g.label, items: [] }));
  const byKey = {};
  for (const g of groups) byKey[g.key] = g;
  const items = (catalog && catalog.items) || {};
  for (const k of Object.keys(items)) {
    const it = items[k];
    if (byKey[it.group]) byKey[it.group].items.push({ symbol: it.symbol, name: it.name, e8Name: it.e8Name, prec: it.prec, pip: it.pip });
  }
  for (const g of groups) g.items.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return groups;
}

// ---------- the check ----------

export async function runCheck(env, now = Math.floor(Date.now() / 1000), preloadedSt = null) {
  const weekStart = weekStartOf(now);
  let st = preloadedSt || (await env.ALERTS.get(STATE_KEY, "json"));
  if (!st || st.v !== STATE_VERSION) {
    st = {
      v: STATE_VERSION,
      weekStart: 0,
      selected: CONFIG.defaultSelected.slice(),
      symbols: {},
      alerts: [],
      lastRun: 0,
      errors: [],
      fatal: null,
    };
  }
  if (!Array.isArray(st.selected) || !st.selected.length) st.selected = CONFIG.defaultSelected.slice();
  st.selected = st.selected.slice(0, CONFIG.maxSelected);
  const freshWeek = st.weekStart !== weekStart;
  if (freshWeek) st.weekStart = weekStart;
  if (!st.tracker || st.tracker.v !== TRACKER_VERSION) st.tracker = emptyTracker();
  if (!st.tracker.symbols) st.tracker.symbols = {};
  if (!Array.isArray(st.tracker.events)) st.tracker.events = [];
  if (!Array.isArray(st.tracker.errors)) st.tracker.errors = [];
  // Pair Chart alert service: state in st.pairAlerts. The first run after the
  // upgrade starts a clean alert list (the old weekly, box, tracker and Asia
  // alert records are dropped; those sources send no alert anymore).
  if (!st.pairAlerts) {
    st.pairAlerts = emptyPairAlerts();
    st.alerts = [];
  }

  const errors = [];
  const trackerErrors = [];
  const newAlerts = [];
  const chartSyms = [];
  const recentByE8 = {};
  let fatal = null;

  // Catalog from KV only (no rebuild here, so a cron run stays small).
  let catalog = null;
  try {
    catalog = await getCatalog(env, false);
  } catch (_) {}

  // Pairs that are no longer selected keep no state.
  for (const key of Object.keys(st.symbols)) {
    if (st.selected.indexOf(key) < 0) delete st.symbols[key];
  }
  for (const key of Object.keys(st.tracker.symbols)) {
    if (st.selected.indexOf(key) < 0) delete st.tracker.symbols[key];
  }

  for (const id of st.selected) {
    let s = st.symbols[id];
    const cat = catalog && catalog.items && catalog.items[id];
    const sym = cat
      ? { e8: id, name: cat.name, pip: cat.pip, prec: cat.prec }
      : s && s.pip
      ? { e8: id, name: s.name || id, pip: s.pip, prec: s.prec || 2 }
      : null;
    if (!sym) {
      const msg = "not in the E8 pair list yet (open the page to load the list)";
      errors.push(id + ": " + msg);
      continue;
    }
    chartSyms.push(sym);
    let recent1m = [];
    try {
      // 1) Levels: last week's high/low rolled up from E8 15-minute candles
      // (once per week; also rebuilt once after a deploy with an old method).
      if (freshWeek || !s || s.levelWeek !== weekStart || s.levelMethod !== LEVEL_METHOD) {
        const m = await e8Call(env, "e8_trade_history", {
          symbol: sym.e8,
          resolution: "15",
          from: weekStart - 604800,
          to: now,
        });
        const lv = weeklyLevelsFromIntraday(m.candles || [], weekStart);
        if (lv.levelHigh == null) throw new Error("no 15m candles for last week");
        s = {
          e8: sym.e8,
          name: sym.name,
          pip: sym.pip,
          prec: sym.prec,
          levelWeek: weekStart,
          levelMethod: LEVEL_METHOD,
          levelHigh: lv.levelHigh,
          levelLow: lv.levelLow,
          high: { state: "ARMED", alertTs: 0 },
          low: { state: "ARMED", alertTs: 0 },
          price: null,
          priceTs: 0,
          weekHigh: lv.weekHigh,
          weekLow: lv.weekLow,
          lastCandleTs: 0,
          bootstrapped: false,
          error: null,
        };
        st.symbols[sym.e8] = s;
      } else {
        s.name = sym.name;
        s.pip = sym.pip;
        s.prec = sym.prec;
      }

      // 2) Recent 1-minute candles.
      const h = await e8Call(env, "e8_trade_history", { symbol: sym.e8, resolution: "1", countBack: 8 });
      const cs = (h.candles || []).filter((c) => c.timestamp >= weekStart).sort((a, b) => a.timestamp - b.timestamp);
      recent1m = cs;
      recentByE8[sym.e8] = cs; // reused by the day chart (no extra E8 call)
      const cut = sym.pip * CONFIG.cutoffPips;

      if (!s.bootstrapped) {
        // First look after deploy, a new selection or a week rollover: set the
        // states from the current price and do not alert on past candles.
        if (!cs.length) {
          s.error = "no candles in this week yet";
          errors.push(sym.e8 + ": " + s.error);
          continue;
        }
        const last = cs[cs.length - 1];
        let lastCompleted = 0;
        for (const c of cs) {
          s.weekHigh = s.weekHigh == null ? c.high : Math.max(s.weekHigh, c.high);
          s.weekLow = s.weekLow == null ? c.low : Math.min(s.weekLow, c.low);
          if (c.timestamp + 60 <= now) lastCompleted = Math.max(lastCompleted, c.timestamp);
        }
        s.price = last.close;
        s.priceTs = last.timestamp;
        s.lastCandleTs = lastCompleted;
        s.high = { state: s.price > s.levelHigh + cut ? "BEYOND" : "ARMED", alertTs: 0 };
        s.low = { state: s.price < s.levelLow - cut ? "BEYOND" : "ARMED", alertTs: 0 };
        s.bootstrapped = true;
        s.error = null;
        continue;
      }

      // 3) Walk every candle newer than the last processed one.
      let maxCompleted = s.lastCandleTs;
      for (const c of cs) {
        if (c.timestamp <= s.lastCandleTs) continue;
        // Weekly level state for the dashboard table only (no alert, no push).
        const rH = stepLevel("HIGH", s.levelHigh, s.high, cut, c);
        s.high = { state: rH.state, alertTs: rH.alertTs };
        const rL = stepLevel("LOW", s.levelLow, s.low, cut, c);
        s.low = { state: rL.state, alertTs: rL.alertTs };
        s.price = c.close;
        s.priceTs = c.timestamp;
        s.weekHigh = s.weekHigh == null ? c.high : Math.max(s.weekHigh, c.high);
        s.weekLow = s.weekLow == null ? c.low : Math.min(s.weekLow, c.low);
        if (c.timestamp + 60 <= now) maxCompleted = Math.max(maxCompleted, c.timestamp);
      }
      s.lastCandleTs = Math.max(s.lastCandleTs, maxCompleted);
      s.error = null;
    } catch (err) {
      const msg = String((err && err.message) || err);
      errors.push(sym.e8 + ": " + msg);
      if (s) s.error = msg;
      if (err && err.fatal) {
        fatal = msg;
        break;
      }
    }

    // ADR ladder + Peak Formation tracker. Separate try/catch: a tracker
    // error must never stop the weekly alerts. The tracker reuses recent1m
    // and fetches 15m history + today's 1m candles once per UTC day.
    try {
      const e8 = sym.e8;
      const tDayStart = dayStartOf(now);
      const tDate = dateOf(now);
      const tState = st.tracker.symbols[e8];
      const needDaily =
        !tState ||
        tState.dayStart !== tDayStart ||
        tState.histDay !== tDate ||
        (tState.ladder && tState.ladder.dayOpen == null && (tState.ladder.openTries || 0) < 3 && now - tDayStart < 3600);
      const boot = !tState;
      if (needDaily) {
        const h15 = await e8Call(env, "e8_trade_history", {
          symbol: e8,
          resolution: "15",
          from: now - TRACKER_HIST_DAYS * 86400,
          to: now,
        });
        const m1d = await e8Call(env, "e8_trade_history", { symbol: e8, resolution: "1", from: tDayStart, to: now });
        const built = buildTrackerSymbol({
          sym,
          hist15: h15.candles || [],
          day1m: m1d.candles || [],
          now,
          existing: tState,
          boot,
        });
        st.tracker.symbols[e8] = built.state;
        mergeTrackerEvents(st.tracker, built.events);
        scoreEventsWith15m(st.tracker.events, e8, built.closed15, now);
        updateOutcomes1m(st.tracker.events, e8, built.c1, built.state, now);
        if (!st.tracker.bootAt) st.tracker.bootAt = now;
      } else {
        const step = stepTrackerSymbol(tState, recent1m, now, sym);
        mergeTrackerEvents(st.tracker, step.events);
        updateOutcomes1m(st.tracker.events, e8, step.candles, tState, now);
        tState.name = sym.name;
        tState.pip = sym.pip;
        tState.prec = sym.prec;
      }
    } catch (terr) {
      const tmsg = String((terr && terr.message) || terr);
      trackerErrors.push(sym.e8 + ": " + tmsg);
      const cur = st.tracker.symbols[sym.e8];
      if (cur) cur.error = tmsg;
      if (terr && terr.fatal) {
        fatal = tmsg;
        break;
      }
    }
  }

  // 4) Alerts OFF switch (dashboard button): alerts are still recorded in the
  // list, marked muted, so the phone client shows no notification for them.
  const offSwitch = await readAlertsOff(env);

  // 5) A failing feed must be visible on the page and in the state.
  st.fatal = fatal || null;

  // 6) Pair Chart widget data: H1 candles of last week + this week with the
  // last week high/low box (st.h1charts). Merged from the 1-minute candles
  // fetched above; a full 60-minute history fetch runs once per UTC day per
  // pair (or after a gap). Stored in the same state (no extra KV write).
  if (!fatal) {
    try {
      await refreshH1Charts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the H1 charts saved last time; the next run tries again.
    }
  }

  // 6b) Pair Chart H8 last-month box card (st.h8charts): 8-hour candles (00:00,
  // 08:00, 16:00 UTC) of last month + this month and the last month high/low
  // box. 8-hour candles come from the 60-minute E8 candles (8 rows per bucket).
  // Merged from the 1-minute candles fetched above; a full 60-minute history
  // fetch (two calls per pair: last month and this month) runs once per UTC
  // day per pair, on a new month, or after a gap. Stored in the same state
  // (no extra KV write).
  if (!fatal) {
    try {
      await refreshH8Charts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the H8 charts saved last time; the next run tries again.
    }
  }

  // 6a) Live M5 candles (today 00:00 UTC to the newest candle, no candle limit)
  // + Asia range (00:00-07:00 UTC) for the box sweep alerts, the Pair Chart
  // alerts and the daily Asia report. Stored in the same state (no extra KV
  // write). Merged from the 1-minute candles fetched above (no extra E8 call;
  // a backfill runs only after gaps).
  if (!fatal) {
    try {
      await refreshCharts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the charts saved last time; the next run tries again.
    }
  }

  // 6b2) Pair Chart short card (st.shortcharts): 1-minute candles of the
  // last 2.5 hours for the M1 card (first half hour of each hour, HH:00-HH:30
  // UTC, boxed + dashed high/low extension lines). Merged from the 1-minute
  // candles fetched above (no extra E8 call); a full history fetch (one call
  // per pair: resolution "1", from = now - 2.5 h to now) runs only on the
  // first run of a pair and after a gap longer than 7 min. Stored in the same
  // state (no extra KV write). Charts only: no alerts.
  if (!fatal) {
    try {
      await refreshShortCharts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the short charts saved last time; the next run tries again.
    }
  }

  // 6b2b) High/Low Break widget chart (st.hl5charts, v1): the last 12 hours
  // of 5-minute candles for the 15m / 1h / 4h previous-period lines and the
  // 5-minute chart of the High/Low Break widget. Merged from the 1-minute
  // candles fetched above (no extra E8 call); a full history fetch (one call
  // per pair: resolution "5", from = now - 12 h to now) runs only on the
  // first run of a pair and after a gap longer than 7 min. Stored in the
  // same state (no extra KV write). Charts only: no alerts.
  if (!fatal) {
    try {
      await refreshHl5Charts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the High/Low Break chart saved last time; the next run tries again.
    }
  }

  // 6b2c) Pair Chart M15 Asia range card (st.m15charts, v1): 15-minute candles
  // of the last 48 hours (192 buckets, ending at the newest candle). Merged
  // from the 1-minute candles fetched above (no extra E8 call); a full
  // history fetch (one call per pair: resolution "15", from = now - 58 h to
  // now) runs only on the first run of a pair and after a gap longer than
  // 7 min. Stored in the same state (no extra KV write). Charts only: no alerts.
  if (!fatal) {
    try {
      await refreshM15Charts(env, st, now, e8Call, chartSyms, recentByE8);
    } catch (_) {
      // Keep the M15 charts saved last time; the next run tries again.
    }
  }

  // 6b3) Live bid/ask quotes for the spread on the Pair Chart live price label
  // (st.ticks). Public E8 terminal ticks endpoint (no key, no E8 MCP call):
  // GET https://trade.e8markets.com/api/ticks?symbols=GBPUSD,DOW,...
  // Stored in the same state (no extra KV write). A failed fetch keeps the
  // saved quotes; it never fails the run. /api/charts serves bid/ask from
  // st.ticks while the quotes are fresh (TICKS_FRESH_SEC).
  if (!fatal) {
    try {
      await refreshTicks(st, now, chartSyms.map((s) => s.e8));
    } catch (_) {
      // Keep the quotes saved last time; the next run tries again.
    }
  }

  // 6c) High Low Alerts: the notification service. Runs after the chart
  // boxes are refreshed above, on the completed 1-minute candles already
  // fetched this run (no extra E8 call). One state per box edge in
  // st.pairAlerts (H1 week, H8 month, M15 Asia range). Alerts are recorded in
  // st.alerts (type "pair"); the phone alert client polls /api/status and
  // shows them, unless alerts are OFF or the switch of that group is OFF.
  if (!fatal) {
    try {
      const switches = await readAlertSwitches(env);
      const pairAlerts = runPairAlerts(st, now, recentByE8);
      for (const a of pairAlerts) {
        const grp = a.tf === "H1" ? "week" : a.tf === "H8" ? "month" : a.tf === "M15" ? "asia" : null;
        if (offSwitch.off || (grp && switches[grp] === false)) a.muted = true;
        newAlerts.push(a);
      }
    } catch (_) {
      // Keep the tracker, charts and the rest of the run going.
    }
  }

  // 6d) Box sweep paper record for the /box page only (no alert, no push).
  // Runs on the 5-minute bars refreshed just above; state lives in st.box
  // (same KV state value, no extra write, no extra E8 call).
  if (!fatal) {
    try {
      runBoxAlerts(st, now);
    } catch (_) {
      // Keep the other work going.
    }
  }

  // 6b) High-priority economic calendar for the News Releases widget and the
  // /news page. Fetched every ~10 minutes (NEWS_REFRESH_SEC) from the
  // ShowMyTrades public calendar and stored in the same state value (no extra
  // KV write). A failed fetch keeps the saved list; it never fails the run.
  try {
    await refreshNews(env, st, now);
  } catch (_) {
    // Keep the calendar saved last time; the next run tries again.
  }

  // Newest alert first. Within one run, the later candle comes first.
  newAlerts.sort((a, b) => (b.candleTs || 0) - (a.candleTs || 0) || (b.t || 0) - (a.t || 0));
  st.alerts = newAlerts.concat(st.alerts || []).slice(0, 100);
  st.lastRun = now;
  st.errors = errors;
  st.tracker.errors = trackerErrors.slice(-20);
  st.tracker.lastRun = now;
  await env.ALERTS.put(STATE_KEY, JSON.stringify(st));
  return st;
}

// ---------- status for the page ----------

// Master alerts switch (dashboard button). Stored in its own KV key so the
// 2-minute check, which writes the big state key, cannot overwrite it.
export async function readAlertsOff(env) {
  try {
    const v = await env.ALERTS.get(ALERTS_OFF_KEY, "json");
    if (v && v.off === true) return { off: true, at: Number(v.at) || 0 };
  } catch (_) {}
  return { off: false, at: 0 };
}

/**
 * Three phone-alert switches (KV alerts_switches): week (last week high/low,
 * H1 card), month (last month high/low, H8 card), asia (Asia range 15m,
 * M15 card). Missing fields default true. Without the key yet: all false when
 * the legacy alerts_off key is off, else all true.
 */
export async function readAlertSwitches(env) {
  const out = { week: true, month: true, asia: true };
  try {
    const v = await env.ALERTS.get(ALERTS_SWITCHES_KEY, "json");
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const k of ALERT_SWITCH_KEYS) if (typeof v[k] === "boolean") out[k] = v[k];
      return out;
    }
  } catch (_) {}
  try {
    const off = await env.ALERTS.get(ALERTS_OFF_KEY, "json");
    if (off && off.off === true) return { week: false, month: false, asia: false };
  } catch (_) {}
  return out;
}

/** Switches for buildStatus: explicit switches win; else the legacy off flag. */
function normSwitches(switches, o) {
  const out = { week: true, month: true, asia: true };
  if (switches && typeof switches === "object" && !Array.isArray(switches)) {
    for (const k of ALERT_SWITCH_KEYS) if (typeof switches[k] === "boolean") out[k] = switches[k];
    return out;
  }
  if (o && o.off === true) return { week: false, month: false, asia: false };
  return out;
}

/** One level group of the High Low table: HIGH / LOW price and ARMED / FIRED / BEYOND state. */
function edgeState(e) {
  if (!e) return "";
  if (e.state === "ARMED") return "ARMED";
  if (e.state === "TOUCHED") return "FIRED";
  if (e.state === "SWEPT") return "BEYOND";
  return "";
}

function levelsOf(st, id) {
  const edges = (st && st.pairAlerts && st.pairAlerts.edges) || {};
  const grp = (tf) => {
    const hi = edges[tf + "|" + id + "|HIGH"];
    const lo = edges[tf + "|" + id + "|LOW"];
    return {
      high: hi ? numOrNull(hi.edge) : null,
      low: lo ? numOrNull(lo.edge) : null,
      hiState: edgeState(hi),
      loState: edgeState(lo),
    };
  };
  return { week: grp("H1"), month: grp("H8"), asia: grp("M15") };
}

function numOrNull(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function buildStatus(st, now = Math.floor(Date.now() / 1000), off = null, switches = null) {
  const o = off === true ? { off: true, at: 0 } : off && typeof off === "object" ? off : {};
  const sw = normSwitches(switches, o);
  const allOff = !sw.week && !sw.month && !sw.asia;
  const selected = st && Array.isArray(st.selected) && st.selected.length ? st.selected : CONFIG.defaultSelected;
  const out = {
    now,
    alertsOff: allOff,
    alertsOffAt: allOff && o.off === true ? Number(o.at) || 0 : 0,
    switches: sw,
    weekStart: (st && st.weekStart) || weekStartOf(now),
    lastRun: (st && st.lastRun) || 0,
    fatal: (st && st.fatal) || null,
    errors: (st && st.errors) || [],
    alerts: (st && st.alerts) || [],
    box: buildBoxStatus(st, now),
    selected,
    maxSelected: CONFIG.maxSelected,
    cutoffPips: CONFIG.cutoffPips,
    warnPips: CONFIG.warnPips,
    symbols: [],
  };
  for (const id of selected) {
    const s = st && st.symbols && st.symbols[id];
    if (!s || !s.pip) continue;
    const pip = s.pip;
    const findLast = (side) => {
      for (const a of out.alerts) if (a.sym === id && a.side === side) return a.t;
      return 0;
    };
    const rawH = s.price == null ? null : (s.price - s.levelHigh) / pip;
    const rawL = s.price == null ? null : (s.price - s.levelLow) / pip;
    out.symbols.push({
      e8: id,
      name: s.name || id,
      prec: s.prec || 2,
      pip,
      cutPips: CONFIG.cutoffPips,
      warnPips: CONFIG.warnPips,
      levelHigh: s.levelHigh,
      levelLow: s.levelLow,
      highState: s.high.state,
      lowState: s.low.state,
      price: s.price,
      priceTs: s.priceTs,
      weekHigh: s.weekHigh,
      weekLow: s.weekLow,
      error: s.error || null,
      distHigh: rawH === null ? null : round1(rawH),
      distLow: rawL === null ? null : round1(rawL),
      nearHigh: rawH !== null && Math.abs(rawH) <= CONFIG.warnPips + 1e-9,
      nearLow: rawL !== null && Math.abs(rawL) <= CONFIG.warnPips + 1e-9,
      lastAlertHigh: findLast("HIGH"),
      lastAlertLow: findLast("LOW"),
      levels: levelsOf(st, id),
    });
  }
  return out;
}


// ---------- worker entry ----------

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      runCheck(env).catch(async (e) => {
        try {
          const st = (await env.ALERTS.get(STATE_KEY, "json")) || {
            v: STATE_VERSION,
            weekStart: 0,
            selected: CONFIG.defaultSelected.slice(),
            symbols: {},
            alerts: [],
            errors: [],
          };
          st.lastRun = Math.floor(Date.now() / 1000);
          st.fatal = String((e && e.message) || e);
          st.errors = [st.fatal];
          await env.ALERTS.put(STATE_KEY, JSON.stringify(st));
        } catch (_) {}
      })
    );
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/run") {
      // Manual check trigger for testing: needs the x-ui-key header (UI_KEY).
      const key = request.headers.get("x-ui-key") || "";
      if (!env.UI_KEY || key !== env.UI_KEY) {
        return jsonResp({ ok: false, error: "forbidden" }, 403);
      }
      try {
        const st = await runCheck(env);
        return jsonResp({ ok: true, ...buildStatus(st, Math.floor(Date.now() / 1000), null, await readAlertSwitches(env)) });
      } catch (e) {
        return jsonResp({ error: String((e && e.stack) || e) }, 500);
      }
    }
    if (url.pathname === "/api/status") {
      let st = null;
      let off = { off: false, at: 0 };
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      off = await readAlertsOff(env);
      return jsonResp({ ok: true, ...buildStatus(st, Math.floor(Date.now() / 1000), off, await readAlertSwitches(env)) });
    }
    if (url.pathname === "/api/alert-switches" && request.method === "POST") {
      // Three phone-alert switches (dashboard): week = last week high/low (H1
      // card), month = last month high/low (H8 card), asia = Asia range 15m
      // (M15 card). They mute the phone notifications of that group; the
      // check and the ARMED / FIRED / BEYOND states keep updating.
      // The dashboard page needs the page edit key (x-ui-key: UI_KEY). The
      // widget app on this phone posts from loopback (x-btmm-local: 1, set by
      // phone_server.mjs), like the other widget routes.
      const localSw = request.headers.get("x-btmm-local") === "1";
      const keySw = !!env.UI_KEY && (request.headers.get("x-ui-key") || "") === env.UI_KEY;
      if (!localSw && !keySw) {
        if (!env.UI_KEY) return jsonResp({ ok: false, error: "Editing is not set up yet (missing UI_KEY secret)." }, 503);
        return jsonResp({ ok: false, error: "Read-only: wrong or missing key. Open the page with your private link (?key=...)." }, 403);
      }
      let body = null;
      try {
        body = await request.json();
      } catch (_) {}
      const patch = {};
      if (body && typeof body === "object" && !Array.isArray(body)) {
        for (const k of ALERT_SWITCH_KEYS) if (typeof body[k] === "boolean") patch[k] = body[k];
      }
      if (!Object.keys(patch).length) {
        return jsonResp({ ok: false, error: "Bad request: send { week, month or asia: true|false }." }, 400);
      }
      const cur = await readAlertSwitches(env);
      const next = { week: cur.week, month: cur.month, asia: cur.asia };
      for (const k of Object.keys(patch)) next[k] = patch[k];
      try {
        await env.ALERTS.put(ALERTS_SWITCHES_KEY, JSON.stringify(next));
      } catch (e) {
        return jsonResp({ ok: false, error: "Cannot save the alert switches: " + String((e && e.message) || e) }, 502);
      }
      return jsonResp({ ok: true, switches: next });
    }
    if (url.pathname === "/api/alerts-off" && request.method === "POST") {
      // Master alerts switch from the dashboard (mutes phone notifications
      // and browser alerts; the check and state keep running).
      // Needs the page edit key (secret UI_KEY), same as the pair selection.
      if (!env.UI_KEY) return jsonResp({ ok: false, error: "Editing is not set up yet (missing UI_KEY secret)." }, 503);
      if ((request.headers.get("x-ui-key") || "") !== env.UI_KEY) {
        return jsonResp({ ok: false, error: "Read-only: wrong or missing key. Open the page with your private link (?key=...)." }, 403);
      }
      let body = null;
      try {
        body = await request.json();
      } catch (_) {}
      if (!body || typeof body.off !== "boolean") {
        return jsonResp({ ok: false, error: "Bad request: send { off: true } or { off: false }." }, 400);
      }
      const now = Math.floor(Date.now() / 1000);
      const off = { off: body.off, at: body.off ? now : 0 };
      // The legacy master switch also sets the three group switches (all off
      // or all on), so the new page and /api/status always agree.
      const sw = { week: !body.off, month: !body.off, asia: !body.off };
      try {
        await env.ALERTS.put(ALERTS_OFF_KEY, JSON.stringify(off));
        await env.ALERTS.put(ALERTS_SWITCHES_KEY, JSON.stringify(sw));
      } catch (e) {
        return jsonResp({ ok: false, error: "Cannot save the alerts switch: " + String((e && e.message) || e) }, 502);
      }
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      return jsonResp({ ok: true, ...buildStatus(st, now, off, sw) });
    }
    if (url.pathname === "/api/tracker") {
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      return jsonResp(buildTrackerStatus(st, Math.floor(Date.now() / 1000)));
    }
    if (url.pathname === "/api/charts") {
      // Pair Chart widget and High/Low Break widget data (read only, wire
      // v8): H1 last-week box card (last week + this week candles, boxH/boxL),
      // H8 last-month box card (monthStart, h8 candles, h8BoxH/h8BoxL), M1
      // card (last 2 hours of 1-minute candles + first-half-hour boxes), plus
      // live bid/ask (spread label) and the High/Low Break 5-minute chart
      // (hlFrom, hl5), built from st.h1charts + st.h8charts + st.shortcharts +
      // st.hl5charts + st.ticks. The M15 and M5 cards of wire v6 are removed
      // (v3.14).
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      return jsonResp(buildChartsStatus(st, Math.floor(Date.now() / 1000)));
    }
    if (url.pathname === "/api/box") {
      // Box sweep alerts + live paper record (read only).
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      return jsonResp(buildBoxStatus(st, Math.floor(Date.now() / 1000)));
    }
    if (url.pathname === "/box" || url.pathname === "/box.html") {
      return new Response(BOX_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/asia-report") {
      // Latest daily Asia bias report (read only).
      let rep = null;
      try {
        rep = await env.ALERTS.get(ASIA_REPORT_KEY, "json");
      } catch (_) {}
      return jsonResp({
        ok: true,
        now: Math.floor(Date.now() / 1000),
        schedule: { tz: (rep && rep.tz) || ASIA_DEFAULT_TZ, at: (rep && rep.at) || ASIA_DEFAULT_TIME },
        report: rep || null,
      });
    }
    if (url.pathname === "/api/asia-report/run" && request.method === "POST") {
      // Manual report run (needs the page edit key, like /api/selection).
      if (!env.UI_KEY) return jsonResp({ ok: false, error: "Editing is not set up yet (missing UI_KEY secret)." }, 503);
      if ((request.headers.get("x-ui-key") || "") !== env.UI_KEY) {
        return jsonResp({ ok: false, error: "Read-only: wrong or missing key. Open the page with your private link (?key=...)." }, 403);
      }
      // No push: the Asia report is a page only (the notification service is
      // the Pair Chart alerts).
      const r = await runAsiaReport(env, Math.floor(Date.now() / 1000), {});
      if (!r.ok) return jsonResp({ ok: false, error: r.err || "report failed" }, 422);
      return jsonResp({ ok: true, report: r.report });
    }
    if (url.pathname === "/asia" || url.pathname === "/asia.html") {
      return new Response(ASIA_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/news") {
      // High-priority economic calendar for the News Releases widget (read only).
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      return jsonResp(buildNewsStatus(st, Math.floor(Date.now() / 1000)));
    }
    if (url.pathname === "/news" || url.pathname === "/news.html") {
      return new Response(NEWS_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/tracker" || url.pathname === "/tracker.html") {
      return new Response(TRACKER_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/chip-settings") {
      // Widget chip text sizes (percent per chip, 100 % = Option A sizes).
      // GET: the widget app (every 30 s) and the page panel. POST: the page
      // panel (x-ui-key: UI_KEY) or the phone app on this phone (loopback).
      if (request.method === "POST") {
        const local = request.headers.get("x-btmm-local") === "1";
        const keyOk = !!env.UI_KEY && (request.headers.get("x-ui-key") || "") === env.UI_KEY;
        if (!local && !keyOk) {
          return jsonResp({ ok: false, error: "Forbidden: only the phone app on this phone or the page edit key." }, 403);
        }
        let body = null;
        try {
          body = await request.json();
        } catch (_) {}
        const doc = await readWidgetChips(env);
        const r = applyChipSettings(doc, body, Math.floor(Date.now() / 1000));
        if (!r.ok) return jsonResp({ ok: false, error: r.err }, 400);
        await env.ALERTS.put(WIDGET_CHIPS_KEY, JSON.stringify(doc));
        return jsonResp(chipsView(doc));
      }
      return jsonResp(chipsView(await readWidgetChips(env)));
    }
    if (url.pathname === "/api/catalog") {
      // Full E8 pair list, grouped. Rebuilt at most once a day.
      try {
        const catalog = await getCatalog(env, true);
        let st = null;
        try {
          st = await env.ALERTS.get(STATE_KEY, "json");
        } catch (_) {}
        return jsonResp({
          ok: true,
          ts: catalog.ts,
          groups: catalogView(catalog),
          selected: (st && Array.isArray(st.selected) && st.selected.length ? st.selected : CONFIG.defaultSelected),
          widgetPairs: (st && Array.isArray(st.widgetPairs) ? st.widgetPairs : []),
          maxSelected: CONFIG.maxSelected,
          cutoffPips: CONFIG.cutoffPips,
          warnPips: CONFIG.warnPips,
          canEdit: !!env.UI_KEY,
        });
      } catch (e) {
        return jsonResp({ ok: false, error: String((e && e.message) || e) }, 502);
      }
    }
    if (url.pathname === "/api/selection" && request.method === "POST") {
      // Change the monitored pairs. Needs the page edit key (secret UI_KEY).
      if (!env.UI_KEY) return jsonResp({ ok: false, error: "Editing is not set up yet (missing UI_KEY secret)." }, 503);
      if ((request.headers.get("x-ui-key") || "") !== env.UI_KEY) {
        return jsonResp({ ok: false, error: "Read-only: wrong or missing key. Open the page with your private link (?key=...)." }, 403);
      }
      let body = null;
      try {
        body = await request.json();
      } catch (_) {}
      const raw = body && Array.isArray(body.symbols) ? body.symbols.filter((x) => typeof x === "string") : null;
      if (!raw) return jsonResp({ ok: false, error: "Bad request: send { symbols: [...] }." }, 400);
      const want = Array.from(new Set(raw));
      if (want.length < 1) return jsonResp({ ok: false, error: "Select at least one pair." }, 400);
      if (want.length > CONFIG.maxSelected) {
        return jsonResp({ ok: false, error: "Too many pairs: maximum " + CONFIG.maxSelected + " at the same time." }, 400);
      }
      let catalog;
      try {
        catalog = await getCatalog(env, true);
      } catch (e) {
        return jsonResp({ ok: false, error: "Cannot load the E8 pair list: " + String((e && e.message) || e) }, 502);
      }
      const bad = want.filter((x) => !catalog.items[x]);
      if (bad.length) return jsonResp({ ok: false, error: "Not on E8: " + bad.join(", ") }, 400);
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      if (!st || st.v !== STATE_VERSION) {
        st = {
          v: STATE_VERSION,
          weekStart: 0,
          selected: CONFIG.defaultSelected.slice(),
          symbols: {},
          alerts: [],
          lastRun: 0,
          errors: [],
          fatal: null,
        };
      }
      st.selected = want;
      // runCheck drops state of removed pairs and bootstraps new ones at once.
      const st2 = await runCheck(env, Math.floor(Date.now() / 1000), st);
      return jsonResp({ ok: true, ...buildStatus(st2, Math.floor(Date.now() / 1000), null, await readAlertSwitches(env)) });
    }
    if (url.pathname === "/api/widget-pairs" && request.method === "POST") {
      // Pairs of the Pair Chart widgets on the phone home screen. They set the
      // monitored pairs (st.selected): the 2 Page Dashboard widget, the Pair
      // Chart alerts, the tracker and the charts follow the widget list.
      // Local phone app only (header x-btmm-local: 1, set by the phone server
      // for loopback calls) or the page edit key (x-ui-key).
      const local = request.headers.get("x-btmm-local") === "1";
      const keyOk = !!env.UI_KEY && (request.headers.get("x-ui-key") || "") === env.UI_KEY;
      if (!local && !keyOk) {
        return jsonResp({ ok: false, error: "Forbidden: only the phone app on this phone or the page edit key." }, 403);
      }
      let body = null;
      try {
        body = await request.json();
      } catch (_) {}
      if (!body || !Array.isArray(body.pairs) || body.pairs.some((x) => typeof x !== "string")) {
        return jsonResp({ ok: false, error: "Bad request: send { pairs: [...] }." }, 400);
      }
      const want = Array.from(new Set(body.pairs.map((x) => x.trim()).filter((x) => x.length > 0)));
      if (want.length > CONFIG.maxSelected) {
        return jsonResp({ ok: false, error: "Too many pairs: maximum " + CONFIG.maxSelected + " at the same time." }, 400);
      }
      if (want.length) {
        let catalog;
        try {
          catalog = await getCatalog(env, true);
        } catch (e) {
          return jsonResp({ ok: false, error: "Cannot load the E8 pair list: " + String((e && e.message) || e) }, 502);
        }
        const bad = want.filter((x) => !catalog.items[x]);
        if (bad.length) return jsonResp({ ok: false, error: "Not on E8: " + bad.join(", ") }, 400);
      }
      let st = null;
      try {
        st = await env.ALERTS.get(STATE_KEY, "json");
      } catch (_) {}
      if (!st || st.v !== STATE_VERSION) {
        st = {
          v: STATE_VERSION,
          weekStart: 0,
          selected: CONFIG.defaultSelected.slice(),
          symbols: {},
          alerts: [],
          lastRun: 0,
          errors: [],
          fatal: null,
        };
      }
      if (!Array.isArray(st.selected) || !st.selected.length) st.selected = CONFIG.defaultSelected.slice();
      st.selected = st.selected.slice(0, CONFIG.maxSelected);
      const prevSel = st.selected.slice();
      st.widgetPairs = want;
      if (!want.length) {
        // No Pair Chart widgets on the home screen: the monitored list stays.
        await env.ALERTS.put(STATE_KEY, JSON.stringify(st));
        return jsonResp({ ok: true, applied: false, widgetPairs: [], selected: prevSel, maxSelected: CONFIG.maxSelected });
      }
      // Pairs already selected keep their place first; new pairs follow in widget order.
      const next = prevSel.filter((x) => want.includes(x)).concat(want.filter((x) => !prevSel.includes(x)));
      const changed = next.length !== prevSel.length || next.some((x, i) => x !== prevSel[i]);
      if (!changed) {
        await env.ALERTS.put(STATE_KEY, JSON.stringify(st));
        return jsonResp({ ok: true, applied: false, widgetPairs: st.widgetPairs, selected: prevSel, maxSelected: CONFIG.maxSelected });
      }
      st.selected = next;
      // runCheck drops state of removed pairs and bootstraps new ones at once.
      const st2 = await runCheck(env, Math.floor(Date.now() / 1000), st);
      return jsonResp({ ok: true, applied: true, widgetPairs: want, selected: st2.selected, maxSelected: CONFIG.maxSelected });
    }
    // Trade Plan widget + page (/trade-plan): the $500k PROP FUNDING plan
    // synced from the active E8 account (read only; see trade_plan.mjs).
    if (url.pathname === "/trade-plan" || url.pathname === "/trade-plan.html") {
      return new Response(TRADE_PLAN_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/trade-plan") {
      const tp = await readTradePlan(env);
      return jsonResp(tradePlanView(tp, Math.floor(Date.now() / 1000)));
    }
    const planAction = url.pathname.indexOf("/api/trade-plan/") === 0 ? url.pathname.slice("/api/trade-plan/".length) : "";
    if (planAction) {
      if (request.method !== "POST") return jsonResp({ ok: false, error: "Bad request: use POST." }, 405);
      const local = request.headers.get("x-btmm-local") === "1";
      const keyOk = !!env.UI_KEY && (request.headers.get("x-ui-key") || "") === env.UI_KEY;
      if (!local && !keyOk) {
        return jsonResp({ ok: false, error: "Forbidden: only the phone app on this phone or the page edit key." }, 403);
      }
      const now = Math.floor(Date.now() / 1000);
      if (planAction === "sync") {
        const r = await syncTradePlan(env, now, e8Call, { force: true, reason: "manual" });
        return jsonResp({ ...r.view, sync: { ok: r.ok, skipped: !!r.skipped, reason: r.reason || null, err: r.err || null } });
      }
      if (planAction === "reset") {
        const tp = await readTradePlan(env);
        const r = resetTradePlanState(tp, now);
        if (!r.ok) return jsonResp({ ok: false, error: r.err }, 409);
        tp.updatedAt = now;
        await env.ALERTS.put(TRADE_PLAN_KEY, JSON.stringify(tp));
        return jsonResp(tradePlanView(tp, now));
      }
      if (planAction === "settings") {
        let body = null;
        try {
          body = await request.json();
        } catch (_) {}
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return jsonResp({ ok: false, error: "Bad request: send { accountId } or { tps: [a, b, c] }." }, 400);
        }
        const tp = await readTradePlan(env);
        const r = applyTradePlanSettings(tp, body);
        if (!r.ok) return jsonResp({ ok: false, error: r.err }, 400);
        tp.updatedAt = now;
        await env.ALERTS.put(TRADE_PLAN_KEY, JSON.stringify(tp));
        let view = tradePlanView(tp, now);
        if (r.needSync) {
          const s = await syncTradePlan(env, now, e8Call, { force: true, ignoreGap: true, reason: "switch" });
          view = s.view;
        }
        return jsonResp(view);
      }
      return jsonResp({ ok: false, error: "Not found" }, 404);
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(HIGH_LOW_PAGE_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
};
