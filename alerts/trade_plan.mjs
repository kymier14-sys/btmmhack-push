// Trade Plan module: the PROP FUNDING $500,000 plan from TradePlan.xlsx as a
// live widget on the phone server.
//
// Source: TradePlan.xlsx, sheet "11", section PROP FUNDING TRADE PLAN, first
// block (deposit $500,000): 17 steps, +0.5% per step, 1 MONTH at step 8,
// 2 MONTH at step 17, TP 50 / 375 / 250 pips (labelled Forex / Index / N/A).
// Step n: target = base * 1.005^n, profit = target - previous target,
// lots at TP pips = profit / (10 * TP pips). With base 500,000 this gives the
// exact sheet numbers (step 1: 502,500 / 2,500 / 5 / 0.6667 / 1).
//
// The sync (the "agent") is read only on the E8 side: e8_accounts_list,
// e8_account_info, e8_positions_list and e8_orders_list (FILLED + SETTLED,
// newest first). No orders, no cancel, no close. No AI model.
//
// State lives in its own KV key (tradePlan), separate from the big "state"
// key, so the 10-minute sync never rewrites the alert state.
//
// Not financial advice. Research UI only.

import { THEME_CSS, shellTop, SHELL_JS, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";
import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";

export const TRADE_PLAN_KEY = "tradePlan";
export const TRADE_PLAN_VERSION = 1;
export const PLAN = {
  id: "prop500k",
  title: "PROP FUNDING TRADE PLAN",
  sub: "$500K",
  source: "TradePlan.xlsx - PROP FUNDING TRADE PLAN - $500,000",
  steps: 17,
  stepPct: 0.005,
  start: 500000,
  monthStep: 8,
  month2Step: 17,
  tp: [50, 375, 250],
  tpLabels: ["Forex", "Index", "N/A"],
};
// Take-profit presets from the sheet: $500k prop, $4M TLCP, $40k, $100k.
export const TP_PRESETS = [
  [50, 375, 250],
  [50, 100, 500],
  [50, 100, 1500],
  [500, 1000, 1500],
];
// TP labels under the TP row, as printed in the sheet block each preset comes from
// ($500k prop: Forex / Index / N/A; $4M block: 15M-TP / 4H-TP / D1-TP; the other two
// blocks print marks only, so no labels).
export const TP_PRESET_LABELS = [
  ["Forex", "Index", "N/A"],
  ["15M-TP", "4H-TP", "D1-TP"],
  ["", "", ""],
  ["", "", ""],
];

/** Labels for the active TP values (custom values keep the $500k block labels). */
export function tpLabelsFor(tps) {
  const t = tps || PLAN.tp;
  for (let i = 0; i < TP_PRESETS.length; i++) {
    if (TP_PRESETS[i].every((v, j) => Math.abs(v - (num(t[j]) || 0)) < 1e-6)) return TP_PRESET_LABELS[i].slice();
  }
  return PLAN.tpLabels.slice();
}
// Risk % per step (the sheet CHANGE cell): the percent each ladder step adds
// to the starting balance. Stored in state.riskPct in percent units (0.5 =
// the sheet 0.005); ladder maths uses the fraction (stepPct). Editable on
// the page Controls with a Save risk button, like the TP pips.
export const RISK_PCT_DEFAULT = PLAN.stepPct * 100;
export const RISK_PCT_MIN = 0.01;
export const RISK_PCT_MAX = 100;
export const SYNC_EVERY_SEC = 600;
export const SYNC_MIN_GAP_SEC = 20;
// v3.82 live equity: one e8_account_info call at most every 30 s (the page
// and the widget poll GET /api/trade-plan, which calls refreshLiveEquity).
// Keeps balance, equity and the floating P&L fresh between the 10-minute
// full syncs. 1 call / 30 s = 2,880 calls a day while the page or widget is
// open (E8 budget: under 10,000 a day).
export const LIVE_EQUITY_EVERY_SEC = 30;
export const LIVE_EQUITY_TIMEOUT_MS = 8000;
export const CLOSED_MAX = 200;
export const ORDERS_PAGE_SIZE = 100;
export const ORDERS_MAX_PAGES = 3;
export const ORDERS_MAX_AGE_SEC = 90 * 86400;
export const ORDER_STATUSES = ["FILLED", "SETTLED"];
export const ACCOUNTS_TTL_SEC = 86400;

// ---------- small helpers ----------

export function num(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const s = v.replace(/[$,%\s]/g, "").replace(/,/g, "");
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function round2(v) {
  return Math.round(v * 100) / 100;
}

export function round4(v) {
  return Math.round(v * 1e4) / 1e4;
}

export function round6(v) {
  return Math.round(v * 1e6) / 1e6;
}

export function round10(v) {
  return Math.round(v * 1e10) / 1e10;
}

/** Unix seconds from a number (s or ms) or a date string; 0 when unknown. */
export function toSec(v) {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v <= 0) return 0;
    return v > 1e12 ? Math.floor(v / 1000) : Math.floor(v);
  }
  if (typeof v === "string") {
    const s = v.trim();
    if (/^\d+(\.\d+)?$/.test(s)) return toSec(Number(s));
    const t = Date.parse(s);
    return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
  }
  return 0;
}

function upper(v) {
  return String(v === null || v === undefined ? "" : v).trim().toUpperCase();
}

function firstDefined(o, keys) {
  if (!o || typeof o !== "object") return undefined;
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  }
  return undefined;
}

/** Find the array of rows inside an E8 payload (several shapes are possible). */
export function listFrom(payload, keys = ["accounts", "orders", "positions", "items", "rows", "result", "data"]) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const k of keys) {
    if (Array.isArray(payload[k])) return payload[k];
    const v = payload[k];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const kk of keys) if (Array.isArray(v[kk])) return v[kk];
      if (Array.isArray(v.data)) return v.data;
    }
  }
  return [];
}

// ---------- ladder maths ----------

/**
 * The 17-step ladder for a starting balance, 3 TP pips and a step percent
 * (stepPct is the fraction: 0.005 = +0.5% per step). Numbers use the
 * sheet precision: target 4 decimals, profit 6, lots 10 (all from the
 * unrounded values). Sheet column layout: month mark (1MONTH on step 8,
 * 2MONTH on step 17), step, balance (target), profit, lots TP1 / TP2 / TP3.
 */
export function ladderFor(base, tps = PLAN.tp, stepPct = PLAN.stepPct) {
  const out = [];
  let prev = base;
  const step = num(stepPct) !== null && num(stepPct) > 0 ? num(stepPct) : PLAN.stepPct;
  for (let n = 1; n <= PLAN.steps; n++) {
    const target = base * Math.pow(1 + step, n);
    const profit = target - prev;
    out.push({
      n,
      target: round4(target),
      profit: round6(profit),
      lots: tps.map((tp) => round10(profit / (10 * tp))),
      month: n === PLAN.monthStep ? "1 MONTH" : n === PLAN.month2Step ? "2 MONTH" : null,
      mark: n === PLAN.monthStep ? "1MONTH" : n === PLAN.month2Step ? "2MONTH" : null,
    });
    prev = target;
  }
  return out;
}

/** First ladder step whose target is above the balance; null when complete. */
export function stepOf(ladder, balance) {
  for (const row of ladder) {
    if (balance < row.target - 1e-4) return row.n;
  }
  return null;
}

/**
 * Progress of one money level on the ladder (closed balance or live equity):
 * { step, complete, frac, pct, steps, remaining }. frac is the filled part of
 * the current step (0..1); steps is the ladder position as a float
 * (5.4 = 5 full steps and 40% of step 6) for the overall bar.
 */
export function progressOf(ladder, base, value, stepPct = PLAN.stepPct) {
  const v = num(value);
  const rows = Array.isArray(ladder) ? ladder : [];
  if (v === null || !rows.length) return null;
  const sp = num(stepPct) !== null && num(stepPct) > 0 ? num(stepPct) : PLAN.stepPct;
  const b = num(base) !== null && num(base) > 0 ? num(base) : rows[0].target / (1 + sp);
  const s = stepOf(rows, v);
  if (s === null) {
    return { step: rows.length, complete: true, frac: 1, pct: 100, steps: rows.length, remaining: 0 };
  }
  const start = s === 1 ? b : rows[s - 2].target;
  const end = rows[s - 1].target;
  const f = end > start ? Math.max(0, Math.min(1, (v - start) / (end - start))) : 0;
  return {
    step: s,
    complete: false,
    frac: round4(f),
    pct: Math.min(100, Math.max(0, Math.round(f * 100))),
    steps: round4(s - 1 + f),
    remaining: Math.max(0, round2(end - v)),
  };
}

export function resultOf(pnl) {
  return pnl > 0 ? "WIN" : pnl < 0 ? "LOSS" : "FLAT";
}

export function statsOf(closed) {
  let wins = 0;
  let losses = 0;
  let flats = 0;
  let net = 0;
  for (const c of closed || []) {
    const p = num(c && c.pnl) || 0;
    net += p;
    if (p > 0) wins++;
    else if (p < 0) losses++;
    else flats++;
  }
  return { wins, losses, flats, net: round2(net), count: (closed || []).length };
}

export function monthNoteFor(step, complete) {
  if (complete) return "PLAN COMPLETE \u00b7 2 MONTH";
  if (step <= PLAN.monthStep) {
    const rem = PLAN.monthStep - step;
    return "Month 1 \u00b7 " + (rem === 0 ? "1 MONTH now" : "1 MONTH in " + rem + (rem === 1 ? " step" : " steps"));
  }
  const rem = PLAN.month2Step - step;
  return "Month 2 \u00b7 " + (rem === 0 ? "2 MONTH now" : "2 MONTH in " + rem + (rem === 1 ? " step" : " steps"));
}

/**
 * Title suffix of the plan for a linked account: the trading balance the ladder
 * starts from, whole dollars with the currency symbol ("$199,125"). The sheet
 * prints "$500K"; the live widget shows the real account balance instead.
 * Empty string when no account is linked.
 */
export function subFor(base, currency) {
  const b = num(base);
  if (b === null || !(b > 0)) return "";
  const cur = upper(currency);
  const sym = !cur || cur === "USD" ? "$" : cur === "EUR" ? "\u20ac" : cur === "GBP" ? "\u00a3" : cur + " ";
  return sym + Math.round(b).toLocaleString("en-US");
}

// ---------- E8 payload normalisers (field names confirmed live; several variants accepted) ----------

export function normAccounts(payload) {
  const rows = listFrom(payload);
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const id = String(firstDefined(r, ["id", "accountId", "account_id", "uuid"]) || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const bal = num(firstDefined(r, ["balance", "currentBalance"]));
    const eq = num(firstDefined(r, ["equity", "currentEquity"]));
    out.push({
      id,
      name: String(firstDefined(r, ["name", "accountName", "displayName", "accountNumber", "login"]) || id),
      type: String(firstDefined(r, ["type", "accountType", "kind", "plan", "category"]) || ""),
      status: upper(firstDefined(r, ["status", "state"])),
      currency: upper(firstDefined(r, ["currency", "currencyCode"])),
      balance: bal,
      equity: eq,
    });
  }
  return out;
}

export function normAccountInfo(payload) {
  let o = payload;
  if (o && typeof o === "object") {
    if (o.account && typeof o.account === "object") o = o.account;
    else if (o.data && typeof o.data === "object" && !Array.isArray(o.data)) o = o.data;
  }
  if (!o || typeof o !== "object") return { balance: null, equity: null, currency: "", marginUsed: null, freeMargin: null };
  const balance = num(firstDefined(o, ["balance", "currentBalance", "accountBalance"]));
  const equity = num(firstDefined(o, ["equity", "currentEquity", "netAssetValue"]));
  return {
    balance,
    equity: equity != null ? equity : balance,
    currency: upper(firstDefined(o, ["currency", "currencyCode"])),
    marginUsed: num(firstDefined(o, ["marginUsed", "margin", "usedMargin"])),
    freeMargin: num(firstDefined(o, ["freeMargin", "availableMargin", "usableMargin"])),
  };
}

export function normPositions(payload) {
  const rows = listFrom(payload);
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const sym = String(firstDefined(r, ["symbol", "sym", "instrument", "ticker"]) || "").trim();
    if (!sym) continue;
    let side = upper(firstDefined(r, ["side", "direction", "positionSide", "type"]));
    if (side === "LONG") side = "BUY";
    if (side === "SHORT") side = "SELL";
    out.push({
      sym,
      side,
      lots: num(firstDefined(r, ["lots", "volume", "size", "amount", "quantity", "units"])),
      pnl: num(firstDefined(r, ["pnl", "unrealizedPnl", "unrealizedPnL", "unrealizedPL", "upnl", "profit", "openPnl"])) || 0,
    });
  }
  return out;
}

const CLOSE_KEYS = ["closedAt", "closeTime", "closedTime", "settledAt", "closed_at", "close_time"];
const ANY_TIME_KEYS = CLOSE_KEYS.concat(["updatedAt", "filledAt", "matchedAt", "executedAt", "createdAt", "time", "timestamp"]);

export function orderTime(o) {
  return toSec(firstDefined(o, ANY_TIME_KEYS));
}

export function normClosedOrder(r) {
  if (!r || typeof r !== "object") return null;
  const pnl = num(firstDefined(r, ["pnl", "realizedPnl", "realizedPnL", "realizedPL", "profit", "netPnl", "grossPnl"]));
  if (pnl === null) return null;
  const hasClose = firstDefined(r, CLOSE_KEYS) !== undefined;
  const at = hasClose ? toSec(firstDefined(r, CLOSE_KEYS)) : orderTime(r);
  if (!at) return null;
  // Entry fills (pnl 0, no close time) are not trades; a 0 PnL with a real
  // close time is a breakeven (FLAT).
  if (pnl === 0 && !hasClose) return null;
  const sym = String(firstDefined(r, ["symbol", "sym", "instrument", "ticker"]) || "").trim();
  let side = upper(firstDefined(r, ["side", "direction", "positionSide"]));
  if (side === "LONG") side = "BUY";
  if (side === "SHORT") side = "SELL";
  const lots = num(firstDefined(r, ["lots", "volume", "size", "amount", "quantity"]));
  const id = String(firstDefined(r, ["id", "orderId", "order_id", "ticket", "dealId"]) || (sym + "-" + at + "-" + pnl));
  return { id, at, sym, side, lots, pnl: round2(pnl), result: resultOf(pnl) };
}

export function closedFromOrders(orders, since, now) {
  const byId = new Map();
  for (const r of orders || []) {
    const c = normClosedOrder(r);
    if (!c) continue;
    if (since && c.at < since) continue;
    if (now && c.at > now + 86400) continue;
    const prev = byId.get(c.id);
    if (!prev || (c.pnl !== 0 && prev.pnl === 0)) byId.set(c.id, c);
  }
  return Array.from(byId.values()).sort((a, b) => b.at - a.at || String(b.id).localeCompare(String(a.id)));
}

// ---------- state ----------

export function emptyTradePlanState() {
  return {
    v: TRADE_PLAN_VERSION,
    activeAccountId: null,
    accounts: [],
    accountsAt: 0,
    tps: PLAN.tp.slice(),
    riskPct: RISK_PCT_DEFAULT,
    auto: { lastAt: 0, lastOk: null, lastErr: null, lastMs: 0, calls: 0 },
    perAccount: {},
    updatedAt: 0,
  };
}

export function normTps(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = [];
  for (const x of v) {
    const n = num(x);
    if (n === null || n < 1 || n > 100000) return null;
    out.push(Math.round(n * 100) / 100);
  }
  return out;
}

/** Risk % per step: a number from 0.01 to 100 (percent units), 4 decimals. */
export function normRiskPct(v) {
  const n = num(v);
  if (n === null || n < RISK_PCT_MIN || n > RISK_PCT_MAX) return null;
  return round4(n);
}

/** Turn a raw KV value into a valid state object (never null). */
export function normalizeState(raw) {
  const st = emptyTradePlanState();
  if (!raw || typeof raw !== "object") return st;
  if (raw.v !== TRADE_PLAN_VERSION) return st;
  st.activeAccountId = raw.activeAccountId ? String(raw.activeAccountId) : null;
  st.accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  st.accountsAt = Number(raw.accountsAt) || 0;
  st.tps = normTps(raw.tps) || PLAN.tp.slice();
  st.riskPct = normRiskPct(raw.riskPct) || RISK_PCT_DEFAULT;
  if (raw.auto && typeof raw.auto === "object") {
    st.auto = {
      lastAt: Number(raw.auto.lastAt) || 0,
      lastOk: raw.auto.lastOk === true ? true : raw.auto.lastOk === false ? false : null,
      lastErr: raw.auto.lastErr ? String(raw.auto.lastErr) : null,
      lastMs: Number(raw.auto.lastMs) || 0,
      calls: Number(raw.auto.calls) || 0,
    };
  }
  st.perAccount = raw.perAccount && typeof raw.perAccount === "object" && !Array.isArray(raw.perAccount) ? raw.perAccount : {};
  st.updatedAt = Number(raw.updatedAt) || 0;
  return st;
}

export async function readTradePlan(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(TRADE_PLAN_KEY, "json");
  } catch (_) {}
  return normalizeState(raw);
}

/** First ACTIVE account, a SIM demo account first when present; else the first account. */
export function pickDefaultAccount(accounts) {
  const list = accounts || [];
  const active = list.filter((a) => upper(a.status) === "ACTIVE");
  const pool = active.length ? active : list;
  const demo = pool.find((a) => /^SIM-/i.test(a.id) || /demo|sim/i.test(a.type + " " + a.name));
  return demo ? demo.id : pool.length ? pool[0].id : null;
}

function activeAccount(st) {
  return st && st.activeAccountId && st.perAccount ? st.perAccount[st.activeAccountId] || null : null;
}

// ---------- settings / reset (pure on the state object) ----------

export function applyTradePlanSettings(st, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, err: "bad request" };
  const out = { ok: true, changed: false, needSync: false };
  if (body.tps !== undefined) {
    const t = normTps(body.tps);
    if (!t) return { ok: false, err: "tps must be three numbers from 1 to 100000" };
    if (t.some((x, i) => x !== st.tps[i])) {
      st.tps = t;
      out.changed = true;
    }
  }
  if (body.riskPct !== undefined) {
    const r = normRiskPct(body.riskPct);
    if (r === null) return { ok: false, err: "riskPct must be a number from 0.01 to 100" };
    if (r !== (normRiskPct(st.riskPct) || RISK_PCT_DEFAULT)) {
      st.riskPct = r;
      out.changed = true;
    }
  }
  if (body.accountId !== undefined) {
    const id = String(body.accountId || "").trim();
    if (!st.accounts.some((a) => a.id === id)) return { ok: false, err: "unknown account" };
    if (st.activeAccountId !== id) {
      st.activeAccountId = id;
      out.changed = true;
      out.needSync = true;
    }
  }
  if (!out.changed) return { ...out, ok: true };
  return out;
}

export function resetTradePlanState(st, now) {
  const acc = activeAccount(st);
  if (!acc || !acc.snap || num(acc.snap.balance) === null) return { ok: false, err: "no account snapshot yet - run a sync first" };
  acc.base = num(acc.snap.balance);
  acc.since = now;
  acc.closed = [];
  return { ok: true };
}

// ---------- the sync (the "agent") ----------

function acctOf(st, id) {
  return (st.accounts || []).find((a) => a.id === id) || null;
}

/**
 * Sync the active E8 account into the trade plan state.
 * opts.force: run even inside the 10-minute window (manual "Sync now").
 * opts.ignoreGap: skip the 20 s manual gap (explicit account switch).
 * Returns { ok, skipped?, reason?, err?, state, view, calls }.
 */
export async function syncTradePlan(env, now, e8Call, opts = {}) {
  const t0 = Date.now();
  const nowSec = now || Math.floor(t0 / 1000);
  const st = await readTradePlan(env);
  const gap = st.auto.lastAt ? nowSec - st.auto.lastAt : Infinity;
  if (!opts.force && gap < SYNC_EVERY_SEC) {
    return { ok: true, skipped: true, reason: "not due", state: st, view: tradePlanView(st, nowSec) };
  }
  if (opts.force && !opts.ignoreGap && gap < SYNC_MIN_GAP_SEC) {
    return { ok: true, skipped: true, reason: "too soon", state: st, view: tradePlanView(st, nowSec) };
  }
  let calls = 0;
  const finish = async (ok, err) => {
    st.auto.lastAt = nowSec;
    st.auto.lastOk = ok;
    st.auto.lastErr = err || null;
    st.auto.lastMs = Date.now() - t0;
    st.auto.calls = calls;
    st.updatedAt = nowSec;
    try {
      await env.ALERTS.put(TRADE_PLAN_KEY, JSON.stringify(st));
    } catch (_) {}
    return { ok, err: err || null, state: st, view: tradePlanView(st, nowSec), calls };
  };
  if (!env.E8_API_KEY) return finish(false, "no E8 key");
  const call = async (tool, args) => {
    calls++;
    return e8Call(env, tool, args);
  };
  const aid = st.activeAccountId;
  try {
    // 1) Accounts list: once a day, or when empty.
    if (!st.accounts.length || !st.accountsAt || nowSec - st.accountsAt > ACCOUNTS_TTL_SEC) {
      const list = normAccounts(await call("e8_accounts_list", {}));
      if (!list.length) throw new Error("E8 accounts list is empty");
      st.accounts = list;
      st.accountsAt = nowSec;
    }
    // 2) Active account (default: first ACTIVE, a SIM demo first).
    let id = aid;
    if (!id || !acctOf(st, id)) id = pickDefaultAccount(st.accounts);
    if (!id) throw new Error("no E8 account");
    st.activeAccountId = id;
    // 3) Account snapshot.
    const info = normAccountInfo(await call("e8_account_info", { accountId: id }));
    if (info.balance === null) throw new Error("E8 account info has no balance");
    // 4) Open positions.
    const open = normPositions(await call("e8_positions_list", { accountId: id }));
    // 5) Closed orders: FILLED + SETTLED, newest first, paged while useful.
    let acc = st.perAccount[id];
    if (!acc || typeof acc !== "object") {
      acc = { id, name: (acctOf(st, id) || {}).name || id, base: info.balance, since: nowSec, closed: [], snap: null, syncAt: 0, syncOk: null, syncErr: null };
    }
    if (num(acc.base) === null) acc.base = info.balance;
    if (!Number.isFinite(acc.since)) acc.since = nowSec;
    const rawOrders = [];
    for (const status of ORDER_STATUSES) {
      for (let page = 1; page <= ORDERS_MAX_PAGES; page++) {
        const p = await call("e8_orders_list", { accountId: id, status, page, pageSize: ORDERS_PAGE_SIZE });
        const list = listFrom(p, ["orders", "items", "rows", "result", "data"]);
        for (const o of list) rawOrders.push(o);
        if (list.length < ORDERS_PAGE_SIZE) break;
        const times = list.map(orderTime).filter((t) => t > 0);
        const oldest = times.length ? Math.min.apply(null, times) : 0;
        if (!oldest || oldest < acc.since || oldest < nowSec - ORDERS_MAX_AGE_SEC) break;
      }
    }
    const closed = closedFromOrders(rawOrders, acc.since, nowSec).slice(0, CLOSED_MAX);
    acc.snap = {
      at: nowSec,
      balance: info.balance,
      equity: info.equity !== null ? info.equity : info.balance,
      currency: info.currency || (acctOf(st, id) || {}).currency || "",
      marginUsed: info.marginUsed,
      freeMargin: info.freeMargin,
      open,
      openPnl: round2(open.reduce((s, p) => s + (p.pnl || 0), 0)),
      openCount: open.length,
    };
    acc.closed = closed;
    acc.syncAt = nowSec;
    acc.syncOk = true;
    acc.syncErr = null;
    acc.eqAt = nowSec;
    acc.eqTryAt = nowSec;
    acc.eqErr = null;
    st.perAccount[id] = acc;
    const a = acctOf(st, id);
    if (a) {
      a.balance = info.balance;
      a.equity = acc.snap.equity;
      if (acc.snap.currency) a.currency = acc.snap.currency;
    }
    return finish(true, null);
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (st.activeAccountId && st.perAccount[st.activeAccountId]) st.perAccount[st.activeAccountId].syncErr = msg;
    return finish(false, msg);
  }
}

/**
 * Live equity refresh (v3.82, read only): one e8_account_info call for the
 * active account, at most once every LIVE_EQUITY_EVERY_SEC (30 s). Updates the
 * balance, equity and floating P&L (equity - balance) of the stored snapshot
 * so the live step and the wave follow open trades between the 10-minute full
 * syncs. The ladder base and targets never change here. opts.force bypasses
 * the 30 s gate. Returns { ok, skipped?, reason?, err?, state, view, calls }.
 */
export async function refreshLiveEquity(env, now, e8Call, opts = {}) {
  const nowSec = now || Math.floor(Date.now() / 1000);
  const st = await readTradePlan(env);
  const acc = activeAccount(st);
  if (!st.activeAccountId || !acc) {
    return { ok: true, skipped: true, reason: "no account", state: st, view: tradePlanView(st, nowSec), calls: 0 };
  }
  const lastTry = Math.max(Number(acc.eqTryAt) || 0, Number(acc.eqAt) || 0);
  if (!opts.force && lastTry && nowSec - lastTry >= 0 && nowSec - lastTry < LIVE_EQUITY_EVERY_SEC) {
    return { ok: true, skipped: true, reason: "not due", state: st, view: tradePlanView(st, nowSec), calls: 0 };
  }
  if (!env.E8_API_KEY) {
    return { ok: false, skipped: true, reason: "no E8 key", err: "no E8 key", state: st, view: tradePlanView(st, nowSec), calls: 0 };
  }
  let calls = 0;
  acc.eqTryAt = nowSec;
  try {
    calls++;
    const raw = await e8Call(env, "e8_account_info", { accountId: st.activeAccountId }, { timeoutMs: LIVE_EQUITY_TIMEOUT_MS });
    const info = normAccountInfo(raw);
    if (info.balance === null) throw new Error("E8 account info has no balance");
    const snap = acc.snap && typeof acc.snap === "object" ? acc.snap : {};
    const equity = info.equity !== null ? info.equity : info.balance;
    snap.balance = info.balance;
    snap.equity = equity;
    snap.openPnl = round2(equity - info.balance); // live floating P&L
    snap.eqAt = nowSec;
    if (info.currency) snap.currency = info.currency;
    if (info.marginUsed !== null) snap.marginUsed = info.marginUsed;
    if (info.freeMargin !== null) snap.freeMargin = info.freeMargin;
    acc.snap = snap;
    acc.eqAt = nowSec;
    acc.eqErr = null;
    const a = acctOf(st, st.activeAccountId);
    if (a) {
      a.balance = info.balance;
      a.equity = equity;
      if (snap.currency) a.currency = snap.currency;
    }
    st.updatedAt = nowSec;
    try {
      await env.ALERTS.put(TRADE_PLAN_KEY, JSON.stringify(st));
    } catch (_) {}
    return { ok: true, state: st, view: tradePlanView(st, nowSec), calls };
  } catch (e) {
    const msg = String((e && e.message) || e);
    acc.eqErr = msg;
    st.updatedAt = nowSec;
    try {
      await env.ALERTS.put(TRADE_PLAN_KEY, JSON.stringify(st));
    } catch (_) {}
    return { ok: false, err: msg, state: st, view: tradePlanView(st, nowSec), calls };
  }
}

// ---------- view ----------

export function tradePlanView(state, now) {
  const st = normalizeState(state);
  const nowSec = now || Math.floor(Date.now() / 1000);
  const acc = activeAccount(st);
  const snap = acc && acc.snap && typeof acc.snap === "object" ? acc.snap : null;
  const balance = snap && num(snap.balance) !== null ? num(snap.balance) : null;
  const base = acc && num(acc.base) !== null && num(acc.base) > 0 ? num(acc.base) : PLAN.start;
  const riskPct = normRiskPct(st.riskPct) || RISK_PCT_DEFAULT;
  const stepPct = riskPct / 100;
  const ladder = ladderFor(base, st.tps, stepPct);
  const closed = acc && Array.isArray(acc.closed) ? acc.closed : [];
  let step = 1;
  let complete = false;
  if (balance !== null) {
    const s = stepOf(ladder, balance);
    if (s === null) {
      complete = true;
      step = ladder.length;
    } else step = s;
  }
  const current = ladder[step - 1];
  const nextTarget = current.target;
  const remaining = complete ? 0 : balance !== null ? Math.max(0, round2(nextTarget - balance)) : null;
  const open = snap && Array.isArray(snap.open) ? snap.open : [];
  const equity = snap && num(snap.equity) !== null ? num(snap.equity) : balance;
  const livePnl = equity !== null && balance !== null ? round2(equity - balance) : null;
  const closedProg = progressOf(ladder, base, balance, stepPct);
  const liveProg = progressOf(ladder, base, equity, stepPct);
  const currency = (snap && snap.currency) || (acc && acc.id ? (acctOf(st, acc.id) || {}).currency || "" : "");
  const accounts = (st.accounts || []).map((a) => ({
    id: a.id,
    name: a.name || a.id,
    type: a.type || "",
    status: a.status || "",
    selected: a.id === st.activeAccountId,
  }));
  return {
    ok: true,
    v: TRADE_PLAN_VERSION,
    now: nowSec,
    plan: {
      id: PLAN.id,
      title: PLAN.title,
      sub: acc ? subFor(base, currency) : "",
      source: PLAN.source,
      steps: PLAN.steps,
      stepPct,
      monthStep: PLAN.monthStep,
      month2Step: PLAN.month2Step,
      tpLabels: tpLabelsFor(st.tps),
    },
    activeAccountId: st.activeAccountId || null,
    accounts,
    tps: st.tps.slice(),
    riskPct,
    presets: TP_PRESETS.map((x) => x.slice()),
    linked: !!acc,
    base,
    since: acc ? acc.since || 0 : 0,
    balance,
    equity,
    livePnl,
    currency,
    step,
    steps: PLAN.steps,
    complete,
    month: step <= PLAN.monthStep ? 1 : 2,
    monthNote: monthNoteFor(step, complete),
    ladder,
    current,
    nextTarget,
    remaining,
    stats: statsOf(closed),
    open,
    openCount: open.length,
    openPnl: snap && num(snap.openPnl) !== null ? num(snap.openPnl) : round2(open.reduce((s, p) => s + (num(p.pnl) || 0), 0)),
    liveStep: liveProg ? liveProg.step : step,
    liveComplete: liveProg ? !!liveProg.complete : false,
    liveFrac: liveProg ? liveProg.frac : 0,
    livePct: liveProg ? liveProg.pct : 0,
    liveRemaining: liveProg ? liveProg.remaining : null,
    liveSteps: liveProg ? liveProg.steps : 0,
    closedFrac: closedProg ? (closedProg.complete ? 1 : closedProg.frac) : 0,
    closedSteps: closedProg ? closedProg.steps : 0,
    closed,
    auto: {
      everySec: SYNC_EVERY_SEC,
      lastAt: st.auto.lastAt,
      lastOk: st.auto.lastOk,
      lastErr: st.auto.lastErr,
      lastMs: st.auto.lastMs,
      calls: st.auto.calls,
      syncAt: acc ? acc.syncAt || 0 : 0,
      syncOk: acc ? acc.syncOk : null,
      syncErr: acc ? acc.syncErr || null : null,
      eqAt: acc ? acc.eqAt || 0 : 0,
      eqErr: acc ? acc.eqErr || null : null,
      liveEverySec: LIVE_EQUITY_EVERY_SEC,
    },
    updatedAt: st.updatedAt,
  };
}

/** Compact view for the widget: keeps the 17-row ladder (the mirror table), newest 6 closed trades. */
export function tradePlanCompactView(view) {
  const v = { ...view };
  v.closed = (view.closed || []).slice(0, 6);
  return v;
}

/** One-line summary for the phone server health / tick log. */
export function tradePlanSummary(state) {
  const st = normalizeState(state);
  if (!st.activeAccountId || !st.perAccount[st.activeAccountId]) return null;
  const v = tradePlanView(st, st.updatedAt || 1);
  return { account: st.activeAccountId, step: v.step, complete: v.complete, closed: v.stats.count, balance: v.balance, lastAt: st.auto.lastAt, lastOk: st.auto.lastOk, lastErr: st.auto.lastErr };
}

// ---------- web page (/trade-plan) ----------

export const TRADE_PLAN_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Trade Plan</title>
<style>
  .pill { display: inline-block; font-size: 11px; font-weight: 800; letter-spacing: .4px; padding: 3px 9px; border-radius: 999px; background: #2A2440; color: var(--dim); white-space: nowrap; }
  .pill.green { background: var(--good); color: #052E1C; }
  .pill.amber { background: var(--warn); color: #1A1305; }
  .pill.red { background: var(--bad); color: #fff; }
  .pill.gray { background: #2A2440; color: var(--dim); }
  input[type=number] { width: 74px; background: #110E22; color: var(--txt); border: 1px solid var(--line); border-radius: 10px; padding: 6px 8px; font-size: 12px; font-family: inherit; }
  button.warn { background: #3A1524; border-color: #7F1D3D; color: #FFD5DE; }
  .banner { border-radius: 14px; padding: 9px 12px; margin: 10px 0 0; font-size: 13px; border: 1px solid var(--line); background: var(--card); }
  .banner.err { background: #3B1226; border-color: #7F1D3D; color: #FFC9D6; }
  .banner.ok { background: #12253B; border-color: #1E4A72; color: #BFE0FF; }
  .banner.warn { background: #2A2108; border-color: #A97F12; color: #FFE9A3; }
  .big { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: .3px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px 14px; margin-top: 8px; }
  .k { color: var(--dim); font-size: 11px; text-transform: uppercase; letter-spacing: .5px; font-weight: 700; }
  .v { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .v.pos { color: var(--good); }
  .v.neg { color: var(--bad); }
  .bar { position: relative; height: 8px; border-radius: 999px; background: #110E22; border: 1px solid var(--line); overflow: hidden; margin-top: 8px; }
  .bar > i { position: absolute; left: 0; top: 0; bottom: 0; display: block; border-radius: 999px; }
  .bar > i.b-solid { z-index: 2; background: linear-gradient(90deg, #3B82F6, #22D3EE); }
  .bar > i.b-wave { z-index: 1; background: linear-gradient(90deg, rgba(59,130,246,.50), rgba(34,211,238,.34)); }
  /* Ladder (v3.82): grid rows with a closed fill, a live wave and check marks. */
  .lad { min-width: 560px; }
  .lhead, .lrow { display: grid; grid-template-columns: 60px 1.06fr .86fr .72fr .72fr .72fr 1.18fr; align-items: stretch; }
  .lhead { border-bottom: 1px solid var(--line); }
  .lhead > div { padding: 8px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; color: var(--dim); font-weight: 700; white-space: nowrap; border-right: 1px solid #22314d; }
  .lhead > div:last-child { border-right: 0; }
  .lhead > div.r { text-align: right; }
  .lrow { position: relative; border-top: 1px solid var(--line2); }
  .lrow:first-child { border-top: 0; }
  .lrow.current { background: linear-gradient(90deg, rgba(59,130,246,.09), rgba(59,130,246,.02)); }
  .lrow > .lc { position: relative; z-index: 1; padding: 8px; font-size: 13px; font-variant-numeric: tabular-nums; display: flex; align-items: center; gap: 6px; min-height: 34px; border-right: 1px solid #22314d; }
  .lrow > .lc:last-child { border-right: 0; }
  .lc.r { justify-content: flex-end; }
  .lc.snum { font-weight: 800; color: var(--txt); white-space: nowrap; }
  .lrow.done > .lc, .lrow.floating > .lc, .lrow.current > .lc { color: var(--txt); }
  .lrow.future > .lc { color: var(--dim2); }
  .lfill { position: absolute; left: 0; right: 0; top: 0; bottom: 0; z-index: 0; overflow: hidden; pointer-events: none; }
  .lfill i { position: absolute; left: 0; top: 0; bottom: 0; display: block; }
  .lf-solid { background: linear-gradient(90deg, rgba(59,130,246,.52), rgba(34,211,238,.36)); }
  .lrow.done .lf-solid { background: linear-gradient(90deg, rgba(59,130,246,.30), rgba(34,211,238,.07)); }
  .lrow.done .lfill::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: linear-gradient(180deg, #3B82F6, #22D3EE); z-index: 1; }
  .lf-wave { background-image: linear-gradient(90deg, rgba(59,130,246,.22), rgba(34,211,238,.09)), linear-gradient(105deg, rgba(255,255,255,0) 38%, rgba(255,255,255,.20) 50%, rgba(255,255,255,0) 62%); background-size: 100% 100%, 240% 100%; background-repeat: no-repeat; background-position: 0 0, 170% 0; animation: lwave 3.4s linear infinite; }
  .lf-wave.part { -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'%3E%3Cpath d='M0 0 H97.5 C94 5 94 7 95.5 10 C97 13 99.5 16 97.5 20 H0 Z' fill='%23000'/%3E%3C/svg%3E"); mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'%3E%3Cpath d='M0 0 H97.5 C94 5 94 7 95.5 10 C97 13 99.5 16 97.5 20 H0 Z' fill='%23000'/%3E%3C/svg%3E"); -webkit-mask-size: 100% 100%; mask-size: 100% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; filter: drop-shadow(2px 0 5px rgba(125,211,252,.45)); }
  .lf-sweep { opacity: 0; background: linear-gradient(100deg, rgba(255,255,255,0) 36%, rgba(255,255,255,.40) 50%, rgba(255,255,255,0) 64%); background-size: 60% 100%; background-repeat: no-repeat; background-position: -140% 0; }
  .lrow.justdone .lf-sweep { animation: lsweep 1.05s ease-out 1; }
  .lrow.justdone .chk { animation: chkpop .5s ease-out 1; }
  .chk { width: 16px; height: 16px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 900; color: #fff; background: linear-gradient(135deg, #3B82F6, #22D3EE); box-shadow: 0 0 10px -2px rgba(34,211,238,.7); flex: none; }
  .chk.fl { background: rgba(59,130,246,.14); color: #7DD3FC; box-shadow: inset 0 0 0 1.6px #38BDF8; }
  .tri { color: #7DD3FC; font-size: 10px; line-height: 1; }
  .mmark { color: var(--warn); font-size: 10px; font-weight: 800; letter-spacing: .4px; text-transform: uppercase; white-space: nowrap; }
  .pillx { display: inline-block; font-size: 9.5px; font-weight: 800; letter-spacing: .4px; padding: 2px 7px; border-radius: 999px; white-space: nowrap; background: rgba(59,130,246,.16); color: #93C5FD; box-shadow: inset 0 0 0 1px #3B82F6; }
  @keyframes lwave { 0% { background-position: 0 0, 170% 0; } 100% { background-position: 0 0, -170% 0; } }
  @keyframes lsweep { 0% { background-position: -140% 0; opacity: 1; } 100% { background-position: 240% 0; opacity: 0; } }
  @keyframes chkpop { 0% { transform: scale(.35); } 70% { transform: scale(1.2); } 100% { transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) { .lf-wave { animation: none; } .lrow.justdone .lf-sweep, .lrow.justdone .chk { animation: none; } }
  .wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid var(--line); border-radius: 16px; background: var(--card); margin-top: 8px; }
  table { width: 100%; border-collapse: collapse; min-width: 560px; }
  th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; color: var(--dim); padding: 8px 8px; border-bottom: 1px solid var(--line); border-right: 1px solid #22314d; white-space: nowrap; }
  td { padding: 8px 8px; border-top: 1px solid var(--line2); border-right: 1px solid #22314d; font-size: 13px; vertical-align: top; }
  td.r, th.r { text-align: right; font-variant-numeric: tabular-nums; }
  td.t { white-space: nowrap; font-variant-numeric: tabular-nums; }
  th:last-child, td:last-child { border-right: 0; }
  tr.now td { background: rgba(255,255,255,.06); }
  tr.done td { color: var(--dim); }
  .win { color: var(--good); font-weight: 700; }
  .loss { color: var(--bad); font-weight: 700; }
  .flat { color: var(--warn); font-weight: 700; }
  .muted { color: var(--dim); font-size: 12px; }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="trade-plan">
<div class="shell">${shellTop("trade-plan")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("trade-plan")}
      <h1>Trade Plan</h1>
      <div class="sub">The plan, the ladder and the paper trades. Read only from your E8 account.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span id="state" class="pill gray">LOADING</span>
      <a class="btn small ghost" href="/api/trade-plan">JSON</a>
    </div>
  </div>
  <div class="row">
    <span id="acctInfo" class="note"></span>
    <span id="autoInfo" class="live"></span>
  </div>

  <div class="tiles" id="tptiles" style="margin-top:10px"></div>

  <div id="banner" class="banner ok">Loading the trade plan...</div>
  <div id="editNote" class="muted"></div>

  <h2>Plan</h2>
  <div class="card" id="card"><div class="muted">Loading...</div></div>

  <h2>Ladder</h2>
  <div class="wrap"><div class="lad" role="table" aria-label="Trade Plan ladder">
    <div class="lhead" role="row"><div>Step</div><div class="r">Target balance</div><div class="r">Profit</div><div class="r">Lots TP1</div><div class="r">Lots TP2</div><div class="r">Lots TP3</div><div>Mark</div></div>
    <div id="ladderRows" role="rowgroup"></div>
  </div></div>
  <div class="muted" style="margin-top:6px">Solid fill = closed balance · wave = live equity (open P&amp;L) · blue check = step done · outlined check = live equity only (can drop back) · &#9664; = live progress in that row.</div>

  <h2>Open trades</h2>
  <div class="wrap"><table>
    <thead><tr><th>Symbol</th><th>Side</th><th class="r">Lots</th><th class="r">Open P&amp;L</th></tr></thead>
    <tbody id="openRows"></tbody>
  </table></div>

  <h2>Closed trades (auto log)</h2>
  <div class="wrap"><table>
    <thead><tr><th>Closed (ET)</th><th>Symbol</th><th>Side</th><th class="r">Lots</th><th class="r">P&amp;L</th><th>Result</th></tr></thead>
    <tbody id="closedRows"></tbody>
  </table></div>

  <h2>Account</h2>
  <div class="card"><div class="row" id="accts" style="margin-top:0"></div><div class="note" style="margin-top:6px">Tap an account to use it for the plan.</div></div>

  <h2>Controls</h2>
  <div class="card">
    <div class="row">
      <button id="syncBtn" class="primary">Sync now</button>
      <span class="cap">TP pips</span>
      <input id="tp0" type="number" min="1" max="100000" step="0.01" aria-label="Take profit 1 in pips">
      <input id="tp1" type="number" min="1" max="100000" step="0.01" aria-label="Take profit 2 in pips">
      <input id="tp2" type="number" min="1" max="100000" step="0.01" aria-label="Take profit 3 in pips">
      <button id="saveTp">Save TP</button>
      <span class="cap">Risk %</span>
      <input id="riskPct" type="number" min="0.01" max="100" step="0.01" aria-label="Risk percent per step (0.5 = 0.5% per step)" title="Percent each ladder step adds to the starting balance. The sheet value is 0.5.">
      <button id="saveRisk">Save risk</button>
      <button id="resetBtn" class="warn">Reset log</button>
    </div>
    <div class="note" style="margin-top:6px">Risk % is the percent each ladder step adds (the sheet value is 0.5). TP pips set the lots; Risk % sets the targets, profits and lots. Both apply to every account.</div>
    <div id="msg" class="note" style="margin-top:6px"></div>
  </div>

  ${stepNextCard("trade-plan")}
  ${infoPanel("what", "What this means", "<ul><li><b>Plan:</b> a ladder of 17 steps. Each step adds the risk % to the starting balance (0.5% is the sheet value; change it in Controls).</li><li><b>Step:</b> the first target above your real account balance. When the balance reaches it, you move up one step.</li><li><b>Live step:</b> the first target above your equity (balance + open P&amp;L). It can move up and down while trades are open.</li><li><b>Ladder:</b> target balance, profit and the lots at each take profit (TP) size. A blue full row with a blue check is a done step (closed balance). A light wave row with an outlined check is live equity only, so it can drop back. The wave inside a row with &#9664; is where live progress is now.</li><li><b>Open trades:</b> trades that are open now. The numbers come from E8.</li><li><b>Closed trades:</b> finished trades. This log fills in by itself from your E8 order history.</li><li><b>Controls:</b> TP pips change the lots columns. Risk % changes the percent each step adds, so the 17 targets, profits and lots change. Both are saved for every account.</li><li>Equity refreshes from E8 about every 30 seconds while this page or the widget is open; the full sync (positions, order history) runs every 10 minutes, or tap <b>Sync now</b>. The app only reads. It never sends orders.</li></ul>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var V = null;
  var resetArmed = 0;
  var doneSeen = {};
  var ladderReady = false;
  function headers(post) {
    var h = { "Accept": "application/json" };
    if (post) h["Content-Type"] = "application/json";
    if (KEY) h["x-ui-key"] = KEY;
    return h;
  }
  function post(path, body) {
    return fetch(path, { method: "POST", headers: headers(true), body: JSON.stringify(body || {}) }).then(function (r) { return r.json(); });
  }
  function load() {
    return fetch("/api/trade-plan", { headers: headers(false), cache: "no-store" }).then(function (r) { return r.json(); }).then(function (v) {
      V = v; render();
    }).catch(function (e) {
      $("banner").className = "banner err";
      $("banner").textContent = "Cannot load the trade plan: " + e;
    });
  }
  function curSym(c) { return c === "USD" || !c ? "$" : c === "EUR" ? "\u20ac" : c === "GBP" ? "\u00a3" : c + " "; }
  function money(v, c) {
    if (v === null || v === undefined || !isFinite(v)) return "\u2014";
    var n = Math.round(v);
    var s = Math.abs(n).toLocaleString("en-US");
    return (n < 0 ? "-" : "") + curSym(c) + s;
  }
  function signed(v, c) {
    if (v === null || v === undefined || !isFinite(v)) return "\u2014";
    return (v > 0 ? "+" : "") + money(v, c);
  }
  function lots(v) {
    if (v === null || v === undefined || !isFinite(v)) return "\u2014";
    return String(Number(v.toFixed(2)));
  }
  function pctNum(v) {
    if (v === null || v === undefined || !isFinite(v)) return "\u2014";
    return String(Number(Number(v).toFixed(4)));
  }
  function etTime(sec) {
    if (!sec) return "\u2014";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(sec * 1000)) + " ET";
    } catch (e) { return String(sec); }
  }
  function etClock(sec) {
    if (!sec) return "—";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(sec * 1000)) + " ET";
    } catch (e) { return String(sec); }
  }
  function pnlNow() {
    if (!V) return null;
    return (V.livePnl !== null && V.livePnl !== undefined) ? V.livePnl : V.openPnl;
  }
  function progFor(v) {
    if (v === null || v === undefined || !isFinite(v) || !V.ladder || !V.ladder.length) return null;
    var lad = V.ladder;
    var base = (V.base !== null && V.base !== undefined && V.base > 0) ? V.base : lad[0].target / (1 + ((V.plan && V.plan.stepPct > 0) ? V.plan.stepPct : 0.005));
    var s = null;
    for (var i = 0; i < lad.length; i++) { if (v < lad[i].target - 1e-4) { s = lad[i].n; break; } }
    if (s === null) return { step: lad.length, complete: true, frac: 1, pct: 100, steps: lad.length, remaining: 0 };
    var start = s === 1 ? base : lad[s - 2].target;
    var end = lad[s - 1].target;
    var f = end > start ? Math.max(0, Math.min(1, (v - start) / (end - start))) : 0;
    return { step: s, complete: false, frac: f, pct: Math.round(f * 100), steps: (s - 1) + f, remaining: Math.max(0, end - v) };
  }
  function livePillHtml(lp) {
    if (!lp) return "";
    return '<span class="pill" style="background:rgba(59,130,246,.18);color:#93C5FD;box-shadow:inset 0 0 0 1px #3B82F6">' + (lp.complete ? "LIVE DONE" : "LIVE " + lp.step + " · " + lp.pct + "%") + "</span>";
  }
  function pill(text, cls) { return '<span class="pill ' + (cls || "gray") + '">' + esc(text) + "</span>"; }
  function render() {
    if (!V || !V.ok) return;
    var cur = V.currency || "USD";
    var step = V.step, complete = !!V.complete;
    $("state").textContent = complete ? "PLAN COMPLETE" : "STEP " + step + " / " + V.steps;
    $("state").className = "pill " + (complete ? "green" : V.linked ? "amber" : "gray");
    var acct = null;
    for (var i = 0; i < V.accounts.length; i++) if (V.accounts[i].selected) acct = V.accounts[i];
    $("acctInfo").textContent = acct ? (acct.name + " \u00b7 " + (acct.status || "?") + (acct.type ? " \u00b7 " + acct.type : "")) : "No account linked yet";
    $("autoInfo").textContent = (V.auto.lastAt ? ("Synced " + etTime(V.auto.lastAt) + (V.auto.lastOk === false ? " - failed" : " - ok") + " · " + V.auto.calls + " E8 calls") : "Not synced yet") + (V.auto.eqAt ? (" · equity " + etClock(V.auto.eqAt)) : "") + (V.auto.eqErr ? (" · live error: " + V.auto.eqErr) : "");
    if (KEY) $("editNote").textContent = "";
    else $("editNote").textContent = "Read-only here. To use the buttons, open this page on the phone (127.0.0.1:8787/trade-plan) or add ?key=YOUR_UI_KEY to the link.";

    // Banner: sync error or state.
    if (V.auto.lastErr) { $("banner").className = "banner err"; $("banner").textContent = "Sync failed: " + V.auto.lastErr + ". You see the last good copy."; }
    else if (!V.linked) { $("banner").className = "banner warn"; $("banner").textContent = "No account linked yet. Tap Sync now, or wait 10 minutes for the next sync."; }
    else { $("banner").className = "banner ok"; $("banner").textContent = "Synced with E8. Balance " + money(V.balance, cur) + " · equity (live) " + money(V.equity, cur) + " · open P&L " + signed(pnlNow(), cur) + " · " + V.openCount + " open."; }

    // Accounts.
    var ah = "";
    for (var a = 0; a < V.accounts.length; a++) {
      var x = V.accounts[a];
      ah += '<button class="' + (x.selected ? "on" : "") + '" data-acct="' + esc(x.id) + '">' + esc(x.name) + (x.status ? " \u00b7 " + esc(x.status) : "") + "</button>";
    }
    $("accts").innerHTML = ah || '<span class="muted">No E8 accounts loaded yet.</span>';

    // Plan card (v3.82): closed balance step + live equity step, two-layer bar.
    var cr = V.current;
    var cp = progFor(V.balance);
    var lp = progFor(V.equity);
    var pnl = pnlNow();
    var closedPct = cp ? Math.min(100, Math.round((cp.complete ? V.steps : cp.steps) / V.steps * 100)) : 0;
    var livePct = lp ? Math.min(100, Math.round((lp.complete ? V.steps : lp.steps) / V.steps * 100)) : 0;
    var netCls = V.stats.net > 0 ? "pos" : V.stats.net < 0 ? "neg" : "";
    // Top tiles: the same numbers as below, in short form.
    var closedN = V.stats.count;
    var wr = closedN > 0 ? Math.round((V.stats.wins / closedN) * 100) : null;
    $("tptiles").innerHTML =
      uiTile({ label: "Plan step", value: complete ? "Done" : String(step), sub: complete ? "All " + V.steps + " steps done" : "of " + V.steps + " steps" + (lp ? " · live " + (lp.complete ? "done" : lp.step + " (" + lp.pct + "%)") : ""), pct: closedPct }) +
      uiTile({ label: "Balance", value: money(V.balance, cur), sub: "Equity (live) " + money(V.equity, cur) }) +
      uiTile({ label: "Open trades", value: String(V.openCount), sub: "Open P&L " + signed(pnl, cur) }) +
      (wr === null
        ? uiTile({ label: "Win rate", value: "-", sub: "No closed trades yet" })
        : uiTile({ label: "Win rate", value: wr + "%", sub: V.stats.wins + " win / " + V.stats.losses + " loss" + (V.stats.flats ? " / " + V.stats.flats + " flat" : ""), pct: wr }));
    $("card").innerHTML =
      '<div class="row" style="margin-top:0">' + pill(V.plan.title + (V.plan.sub ? " · " + V.plan.sub : ""), "amber") + pill(complete ? "PLAN COMPLETE" : "STEP " + step + " / " + V.steps, "gray") + livePillHtml(lp) + '<span class="muted">' + esc(V.monthNote) + "</span></div>" +
      '<div class="big" style="margin-top:8px">' + money(V.balance, cur) + '</div>' +
      '<div class="muted">Closed balance' + (V.base !== null ? " · ladder base " + money(V.base, cur) + " · linked " + etTime(V.since) : "") + "</div>" +
      (lp ? '<div class="muted" style="margin-top:2px;color:#93C5FD">Live equity ' + money(V.equity, cur) + " · " + (lp.complete ? "all steps reached" : "step " + lp.step + " · " + lp.pct + "% · " + money(lp.remaining, cur) + " to target " + money(V.ladder[lp.step - 1].target, cur)) + "</div>" : "") +
      '<div class="bar"><i class="b-wave" style="width:' + livePct + '%"></i><i class="b-solid" style="width:' + closedPct + '%"></i></div>' +
      '<div class="muted" style="margin-top:4px">Solid = closed balance · Wave = live equity</div>' +
      '<div class="grid">' +
        '<div><div class="k">Equity · live</div><div class="v">' + money(V.equity, cur) + "</div></div>" +
        '<div><div class="k">Next target (balance)</div><div class="v">' + money(V.nextTarget, cur) + "</div></div>" +
        '<div><div class="k">Still needed (balance)</div><div class="v">' + (V.remaining === null ? "—" : "+" + money(V.remaining, cur)) + "</div></div>" +
        '<div><div class="k">Profit at this step</div><div class="v">' + money(cr.profit, cur) + "</div></div>" +
        '<div><div class="k">Open P&amp;L (live, ' + V.openCount + ')</div><div class="v ' + (pnl > 0 ? "pos" : pnl < 0 ? "neg" : "") + '">' + signed(pnl, cur) + "</div></div>" +
        '<div><div class="k">Closed: ' + V.stats.wins + " W / " + V.stats.losses + " L" + (V.stats.flats ? " / " + V.stats.flats + " flat" : "") + '</div><div class="v ' + netCls + '">' + signed(V.stats.net, cur) + "</div></div>" +
      "</div>" +
      '<div class="grid">' +
        '<div><div class="k">Lots to use at TP ' + esc(V.tps.join(" / ")) + " pips" + (V.plan.tpLabels.join("") ? " (" + esc(V.plan.tpLabels.join(" / ")) + ")" : "") + '</div><div class="v">' + cr.lots.map(lots).join(" · ") + "</div></div>" +
        '<div><div class="k">Risk % per step</div><div class="v">' + pctNum(V.riskPct) + "%</div></div>" +
      "</div>";

    // TP inputs (only when not focused, so typing is not overwritten).
    for (var t = 0; t < 3; t++) {
      var inp = $("tp" + t);
      if (document.activeElement !== inp) inp.value = V.tps[t];
    }
    var rinp = $("riskPct");
    if (document.activeElement !== rinp) rinp.value = pctNum(V.riskPct);

    // Open trades.
    var oh = "";
    for (var o = 0; o < V.open.length; o++) {
      var p = V.open[o];
      oh += "<tr><td>" + esc(p.sym) + "</td><td>" + esc(p.side) + '</td><td class="r">' + (p.lots === null ? "\u2014" : lots(p.lots)) + '</td><td class="r ' + (p.pnl > 0 ? "win" : p.pnl < 0 ? "loss" : "") + '">' + signed(p.pnl, cur) + "</td></tr>";
    }
    $("openRows").innerHTML = oh || '<tr><td colspan="4" class="muted">No open trades now.</td></tr>';

    // Closed trades.
    var ch = "";
    for (var c = 0; c < V.closed.length; c++) {
      var q = V.closed[c];
      var cls = q.result === "WIN" ? "win" : q.result === "LOSS" ? "loss" : "flat";
      ch += '<tr><td class="t">' + esc(etTime(q.at)) + "</td><td>" + esc(q.sym) + "</td><td>" + esc(q.side) + '</td><td class="r">' + (q.lots === null ? "\u2014" : lots(q.lots)) + '</td><td class="r ' + cls + '">' + signed(q.pnl, cur) + '</td><td class="' + cls + '">' + esc(q.result) + "</td></tr>";
    }
    $("closedRows").innerHTML = ch || '<tr><td colspan="6" class="muted">No closed trades yet. Finished trades from your E8 account show here on their own.</td></tr>';

    // Ladder (v3.82): done = solid fill + blue check, floating = wave + outline check, current = live wave + marker.
    var lad = V.ladder || [];
    var base = (V.base !== null && V.base !== undefined && V.base > 0) ? V.base : (lad.length ? lad[0].target / (1 + ((V.plan && V.plan.stepPct > 0) ? V.plan.stepPct : 0.005)) : 0);
    var lp2 = progFor(V.equity);
    var lh = "";
    for (var l = 0; l < lad.length; l++) {
      var r = lad[l];
      var start = l === 0 ? base : lad[l - 1].target;
      var span = r.target - start;
      var cFrac = (V.balance === null || V.balance === undefined || !(span > 0)) ? 0 : Math.max(0, Math.min(1, (V.balance - start) / span));
      var wFrac = (V.equity === null || V.equity === undefined || !(span > 0)) ? 0 : Math.max(0, Math.min(1, (V.equity - start) / span));
      var isDone = V.balance !== null && V.balance !== undefined && V.balance >= r.target - 1e-4;
      var isFloat = !isDone && V.equity !== null && V.equity !== undefined && V.equity >= r.target - 1e-4;
      var isCur = !isDone && !isFloat && lp2 && !lp2.complete && r.n === lp2.step;
      var st = isDone ? "done" : isFloat ? "floating" : isCur ? "current" : "future";
      var solidPct = isDone ? 100 : Math.max(0, Math.min(100, cFrac * 100));
      var wavePct = isDone ? 0 : Math.max(0, Math.min(100, wFrac * 100));
      var newly = isDone && ladderReady && !doneSeen[r.n];
      if (isDone) doneSeen[r.n] = true; else delete doneSeen[r.n];
      var mark = "";
      if (isFloat) mark += '<span class="pillx">FLOATING</span>';
      if (isCur) mark += '<span class="pillx">LIVE ' + (lp2 ? lp2.pct : 0) + "%</span>";
      if (r.month) mark += '<span class="mmark">' + esc(r.month) + "</span>";
      lh += '<div class="lrow ' + st + (newly ? " justdone" : "") + '" data-n="' + r.n + '">' +
        '<div class="lfill"><i class="lf-wave' + (wavePct > 0.5 && wavePct < 99.5 ? " part" : "") + '" style="width:' + wavePct.toFixed(2) + '%"></i><i class="lf-solid" style="width:' + solidPct.toFixed(2) + '%"></i><i class="lf-sweep"></i></div>' +
        '<div class="lc snum">' + (isDone ? '<span class="chk">&#10003;</span>' : isFloat ? '<span class="chk fl">&#10003;</span>' : isCur ? '<span class="tri">&#9664;</span>' : "") + "<span>" + r.n + "</span></div>" +
        '<div class="lc r">' + money(r.target, cur) + "</div>" +
        '<div class="lc r">' + money(r.profit, cur) + "</div>" +
        '<div class="lc r">' + lots(r.lots[0]) + "</div>" +
        '<div class="lc r">' + lots(r.lots[1]) + "</div>" +
        '<div class="lc r">' + lots(r.lots[2]) + "</div>" +
        '<div class="lc mark">' + mark + "</div>" +
        "</div>";
      if (newly) (function (nn) { setTimeout(function () { var el = document.querySelector('.lrow[data-n="' + nn + '"]'); if (el) el.classList.remove("justdone"); }, 1300); })(r.n);
    }
    $("ladderRows").innerHTML = lh;
    ladderReady = true;
    $("resetBtn").textContent = resetArmed ? "Tap again to reset" : "Reset log";
  }
  function msg(t, err) { $("msg").textContent = t || ""; $("msg").style.color = err ? "#FF8FA3" : "#A79FC8"; }
  function after(r, okText) {
    if (r && r.ok) { V = r; render(); msg(okText || ""); }
    else msg((r && r.error) || "failed", true);
  }
  $("accts").addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("button[data-acct]") : null;
    if (!b || !V || !V.accounts.length) return;
    var id = b.getAttribute("data-acct");
    if (V.activeAccountId === id) return;
    msg("Switching account...");
    post("/api/trade-plan/settings", { accountId: id }).then(function (r) { after(r, "Account switched."); }).catch(function (e) { msg("Switch failed: " + e, true); });
  });
  $("syncBtn").addEventListener("click", function () {
    msg("Syncing with E8...");
    post("/api/trade-plan/sync", {}).then(function (r) {
      if (r && r.ok) { V = r; render(); msg(V.auto.lastOk === false ? ("Sync failed: " + (V.auto.lastErr || "unknown")) : "Synced with E8."); if (V.auto.lastOk === false) $("msg").style.color = "#FF8FA3"; }
      else msg((r && r.error) || "Sync failed", true);
    }).catch(function (e) { msg("Sync failed: " + e, true); });
  });
  $("saveTp").addEventListener("click", function () {
    var tps = [Number($("tp0").value), Number($("tp1").value), Number($("tp2").value)];
    msg("Saving TP pips...");
    post("/api/trade-plan/settings", { tps: tps }).then(function (r) { after(r, "TP pips saved: " + tps.join(" / ") + "."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("saveRisk").addEventListener("click", function () {
    var risk = Number($("riskPct").value);
    msg("Saving risk %...");
    post("/api/trade-plan/settings", { riskPct: risk }).then(function (r) {
      after(r, r && r.ok ? ("Risk % saved: " + pctNum(r.riskPct) + "% per step. The ladder is rebuilt.") : "");
    }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("resetBtn").addEventListener("click", function () {
    if (!resetArmed) {
      resetArmed = Date.now();
      $("resetBtn").textContent = "Tap again to reset";
      msg("Reset clears the log and starts the ladder from the current balance. Tap again within 6 seconds to confirm.");
      setTimeout(function () { if (resetArmed && Date.now() - resetArmed >= 5800) { resetArmed = 0; if (V) render(); } }, 6000);
      return;
    }
    resetArmed = 0;
    msg("Resetting...");
    post("/api/trade-plan/reset", {}).then(function (r) { after(r, "Log reset. The ladder now starts from the current balance."); }).catch(function (e) { msg("Reset failed: " + e, true); });
  });
  load();
  setInterval(function () { if (!resetArmed) load(); }, 15000);
})();
</script>
</body>
</html>`;
