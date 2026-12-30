// BTMMHACK AI Desk TRADE panel: manual Market / Limit / Stop orders, working
// orders and open positions on the E8 SIM account, with Cancel / Close / Close all.
// Designs: docs/superpowers/specs/2026-12-27-ai-desk-trade-panel-design.md (build 1)
//          docs/superpowers/specs/2026-12-28-trade-panel-build2-design.md (build 2)
//
// SIM only, trading switch OFF by default, max 5.00 lots per order, daily room
// at least 2.00 percentage points (new orders only), market open, fresh quote,
// confirm step on the phone, one clientOrderId per confirm, no auto-retry. A
// timeout or a network error is UNKNOWN and is looked up once in E8; no place,
// cancel, close or close_all call is ever sent twice.
//
// KV key trade_panel: { v: 1, enabled, updatedAt, attempts: [attempt], actions: [action] }
//   attempt = { clientOrderId, at, accountId, accountName, symbol, side, lots,
//               sl, tp, orderType: market|limit|stop, price,
//               status: placing|filled|accepted|rejected|unknown,
//               orderId, fillPrice, e8Status, msg, updatedAt }
//   action  = { clientOrderId, at, accountId, accountName,
//               kind: cancel|close|close_all, orderId, symbol, side, lots,
//               orderType, price, status: sending|done|rejected|unknown, msg,
//               protectIds: [orderId], updatedAt }
//
// Routes: GET / POST /api/trade-panel (loopback only, in worker.mjs).
// Not financial advice.

import { watchList } from "./trade_manager.mjs";
import { ticksView, TICKS_URL } from "./pair_chart.mjs";
import { readTradePlan, tradePlanView, toSec } from "./trade_plan.mjs";
import { readKillSwitch, KILL_MSG } from "./kill_switch.mjs";

export const TRADE_PANEL_KEY = "trade_panel";
export const TP_VERSION = 1;
export const TP_MIN_LOTS = 0.01;
export const TP_MAX_LOTS = 5.0; // hard cap per order (lots)
export const TP_LOT_STEP = 0.01;
export const TP_MIN_DAILY_ROOM_PCT = 2; // percentage points still available
export const TP_SIM_ONLY = true;
export const TP_ORDER_TIMEOUT_MS = 35000;
export const TP_RECONCILE_TIMEOUT_MS = 10000;
export const TP_VIEW_TIMEOUT_MS = 10000;
export const TP_ASSET_TIMEOUT_MS = 8000;
export const TP_TICKS_TIMEOUT_MS = 8000;
export const TP_ATTEMPTS_MAX = 20; // kept in the KV doc
export const TP_ACTIONS_MAX = 20; // cancel / close / close_all actions kept in the KV doc
export const TP_VIEW_ATTEMPTS = 5; // sent in the view (newest first)
export const TP_VIEW_ACTIONS = 5; // sent in the view (newest first)
export const TP_ACCOUNT_CACHE_MS = 15000; // view cache for account limits
export const TP_ASSET_CACHE_MS = 60000; // view cache for asset open state
export const TP_ASSET_FAIL_TTL_MS = 15000;
export const TP_ORDERS_CACHE_MS = 15000; // view cache for working orders + positions
export const TP_ORDER_PAGE_SIZE = 20; // history lookup for clientOrderId
export const TP_WORKING_PAGE_SIZE = 100; // working orders list (PENDING + VALIDATED)
export const TP_CHART_ORDERS_CACHE_MS = 60000; // v3.81: Pair Chart order dots view (positions + working + filled today)
export const TP_CHART_FILL_PAGES_MAX = 3; // v3.81: filled orders pages read for the chart dots (100 rows each)
export const TP_ORDER_TYPES = ["MARKET", "LIMIT", "STOP"];
export const TP_PROTECT_RE = /^(sl|tp)-/i;

export const TP_CLIENT_ID_RE = /^btmm-[a-z0-9-]{8,40}$/;
export const TP_RESERVED_PREFIXES = ["liq-", "tourn-", "tilt-", "dp-", "auto-close-", "tp-", "sl-"];
export const TP_OFF_MSG = "Trading is OFF. Tap OFF to turn it on.";
export const TP_BUSY_MSG = "Another trade action is being sent. Wait.";
export const TP_ACCOUNT_CHANGED_MSG = "Active account changed. Check the ticket again.";
export const TP_NO_ACCOUNT_MSG = "No active account in Trade Plan.";
export const TP_SIM_MSG = "SIM only in this build.";
export const TP_BAD_BODY_MSG = "Bad request: send { action: \"arm\", on: true|false }, { action: \"order\", ... }, { action: \"cancel\", ... }, { action: \"close\", ... }, { action: \"close_all\", ... } or { action: \"reconcile\", clientOrderId }.";
export const TP_CID_MSG = "Bad request: clientOrderId must match btmm-... (lowercase letters, digits, dashes; no reserved prefix).";
export const TP_CID_USED_MSG = "That request id was already used by an order. Tap again.";
export const TP_ORDER_TYPE_MSG = "Order type must be MARKET, LIMIT or STOP.";
export const TP_ORDER_PRICE_MSG = "Limit / Stop price must be a number above 0.";
const EPS = 1e-9;

// ---------- small helpers ----------

function isObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function num(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function upper(v) {
  return String(v === null || v === undefined ? "" : v).trim().toUpperCase();
}

export function cleanE8Msg(e) {
  const raw = e && typeof e === "object" && e.message ? e.message : String(e == null ? "" : e);
  return raw.replace(/^[a-zA-Z0-9_]+:\s*/, "").replace(/\s+/g, " ").trim().slice(0, 240);
}

export function fmtLots(n) {
  return Number(n).toFixed(2);
}

function fmtOpt(v) {
  return v === null || v === undefined ? "off" : String(v);
}

/** First defined (not null / undefined) value among keys. */
function pick(o, keys) {
  if (!isObj(o)) return undefined;
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null) return o[k];
  }
  return undefined;
}

/** order type as stored in the KV doc: market | limit | stop (bad / missing -> market). */
export function normOrderType(v) {
  const s = upper(v);
  return s === "LIMIT" || s === "STOP" ? s.toLowerCase() : "market";
}

/** Working-order kind from its clientOrderId: SL / TP / ENTRY / ORDER. */
export function orderKind(cid) {
  const s = String(cid === null || cid === undefined ? "" : cid).toLowerCase();
  if (s.startsWith("sl-")) return "SL";
  if (s.startsWith("tp-")) return "TP";
  if (s.startsWith("btmm-")) return "ENTRY";
  return "ORDER";
}

/** A stop-loss / take-profit order tied to this symbol (E8 clientOrderId sl-... / tp-...). */
export function isProtectiveOrder(row, symbol) {
  if (!isObj(row)) return false;
  const rowSym = upper(pick(row, ["symbol", "instrument", "ticker"]));
  const sym = upper(symbol !== undefined ? symbol : rowSym);
  if (!sym || rowSym !== sym) return false;
  const cid = String(pick(row, ["clientOrderId", "client_order_id"]) || "");
  return TP_PROTECT_RE.test(cid);
}

function id8(v) {
  return String(v || "").slice(0, 8);
}

export function validClientOrderId(id) {
  if (typeof id !== "string" || !TP_CLIENT_ID_RE.test(id)) return false;
  const low = id.toLowerCase();
  for (const p of TP_RESERVED_PREFIXES) if (low.startsWith(p)) return false;
  return true;
}

/** Error text for the lots field, or null when 0.01..5.00 in steps of 0.01. */
export function lotsError(v) {
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n)) return "Lots must be 0.01 to 5.00 (2 decimals).";
  if (n < TP_MIN_LOTS - EPS || n > TP_MAX_LOTS + EPS) return "Lots must be 0.01 to 5.00 (2 decimals).";
  const cents = Math.round(n * 100);
  if (Math.abs(n * 100 - cents) > 1e-6) return "Lots must be 0.01 to 5.00 (2 decimals).";
  return null;
}

/** Optional price (SL / TP): null when OFF, a number when set, undefined when bad. */
export function parseOptPrice(v) {
  if (v === null || v === undefined || v === "") return { ok: true, value: null };
  const n = num(v);
  if (n === null || n <= 0) return { ok: false, value: null };
  return { ok: true, value: n };
}

// ---------- the KV doc ----------

export function emptyTradePanel() {
  return { v: TP_VERSION, enabled: false, updatedAt: 0, attempts: [], actions: [] };
}

const ATTEMPT_STATUS = ["placing", "filled", "accepted", "rejected", "unknown"];
const ACT_STATUS = ["sending", "done", "rejected", "unknown"];
const ACT_KINDS = ["cancel", "close", "close_all"];

export function normAttempt(raw) {
  if (!isObj(raw)) return null;
  const clientOrderId = typeof raw.clientOrderId === "string" ? raw.clientOrderId : "";
  if (!clientOrderId) return null;
  return {
    clientOrderId,
    at: Number(raw.at) || 0,
    accountId: typeof raw.accountId === "string" ? raw.accountId : "",
    accountName: typeof raw.accountName === "string" ? raw.accountName : "",
    symbol: upper(raw.symbol),
    side: upper(raw.side),
    lots: num(raw.lots),
    sl: num(raw.sl),
    tp: num(raw.tp),
    orderType: normOrderType(raw.orderType),
    price: num(raw.price),
    status: ATTEMPT_STATUS.indexOf(raw.status) >= 0 ? raw.status : "unknown",
    orderId: typeof raw.orderId === "string" ? raw.orderId : raw.orderId != null ? String(raw.orderId) : "",
    fillPrice: num(raw.fillPrice),
    e8Status: typeof raw.e8Status === "string" ? raw.e8Status : "",
    msg: typeof raw.msg === "string" ? raw.msg.slice(0, 240) : "",
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export function normAction(raw) {
  if (!isObj(raw)) return null;
  const clientOrderId = typeof raw.clientOrderId === "string" ? raw.clientOrderId : "";
  if (!clientOrderId) return null;
  const kind = ACT_KINDS.indexOf(raw.kind) >= 0 ? raw.kind : "";
  if (!kind) return null;
  return {
    clientOrderId,
    at: Number(raw.at) || 0,
    accountId: typeof raw.accountId === "string" ? raw.accountId : "",
    accountName: typeof raw.accountName === "string" ? raw.accountName : "",
    kind,
    orderId: raw.orderId != null ? String(raw.orderId) : "",
    symbol: upper(raw.symbol),
    side: upper(raw.side),
    lots: num(raw.lots),
    orderType: normOrderType(raw.orderType),
    price: num(raw.price),
    status: ACT_STATUS.indexOf(raw.status) >= 0 ? raw.status : "unknown",
    msg: typeof raw.msg === "string" ? raw.msg.slice(0, 240) : "",
    protectIds: Array.isArray(raw.protectIds) ? raw.protectIds.filter((x) => typeof x === "string" && x) : [],
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export function normTradePanel(raw) {
  const d = emptyTradePanel();
  if (!isObj(raw)) return d;
  d.enabled = raw.enabled === true;
  d.updatedAt = Number(raw.updatedAt) || 0;
  const list = Array.isArray(raw.attempts) ? raw.attempts : [];
  for (const a of list) {
    const n = normAttempt(a);
    if (n) d.attempts.push(n);
  }
  if (d.attempts.length > TP_ATTEMPTS_MAX) d.attempts = d.attempts.slice(-TP_ATTEMPTS_MAX);
  const acts = Array.isArray(raw.actions) ? raw.actions : [];
  for (const a of acts) {
    const n = normAction(a);
    if (n) d.actions.push(n);
  }
  if (d.actions.length > TP_ACTIONS_MAX) d.actions = d.actions.slice(-TP_ACTIONS_MAX);
  return d;
}

export async function readTradePanel(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(TRADE_PANEL_KEY, "json");
  } catch (_) {}
  return normTradePanel(raw);
}

async function saveTradePanel(env, doc) {
  await env.ALERTS.put(TRADE_PANEL_KEY, JSON.stringify(doc));
}

function pushAttempt(doc, attempt) {
  doc.attempts.push(attempt);
  if (doc.attempts.length > TP_ATTEMPTS_MAX) doc.attempts = doc.attempts.slice(-TP_ATTEMPTS_MAX);
}

function pushAction(doc, action) {
  if (!Array.isArray(doc.actions)) doc.actions = [];
  doc.actions.push(action);
  if (doc.actions.length > TP_ACTIONS_MAX) doc.actions = doc.actions.slice(-TP_ACTIONS_MAX);
}

/** Attempt as shown to the app (no internal account id). */
export function viewAttempt(a) {
  if (!a) return null;
  return {
    clientOrderId: a.clientOrderId,
    at: a.at,
    accountName: a.accountName,
    symbol: a.symbol,
    side: a.side,
    lots: a.lots,
    sl: a.sl,
    tp: a.tp,
    orderType: a.orderType || "market",
    price: a.price,
    status: a.status,
    orderId: a.orderId || "",
    fillPrice: a.fillPrice,
    e8Status: a.e8Status || "",
    msg: a.msg || "",
    updatedAt: a.updatedAt,
  };
}

/** Cancel / close / close_all action as shown to the app (no account id, no protectIds). */
export function viewAction(a) {
  if (!a) return null;
  return {
    clientOrderId: a.clientOrderId,
    at: a.at,
    kind: a.kind,
    accountName: a.accountName,
    orderId: a.orderId || "",
    symbol: a.symbol,
    side: a.side,
    lots: a.lots,
    orderType: a.orderType || "market",
    price: a.price,
    status: a.status,
    msg: a.msg || "",
    updatedAt: a.updatedAt,
  };
}

// ---------- module caches (view only) ----------

const limitsCache = new Map(); // accountId -> { at: ms, limits }
const assetCache = new Map(); // symbol -> { at: ms, ttl: ms, info }
const ordersCache = new Map(); // accountId -> { at: ms, list, err }
const positionsCache = new Map(); // accountId -> { at: ms, list, err }
const chartOrdersCache = new Map(); // accountId -> { at: ms, dayStart, pairs, err } (v3.81 Pair Chart dots)

export function clearTradePanelCache() {
  limitsCache.clear();
  assetCache.clear();
  ordersCache.clear();
  positionsCache.clear();
  chartOrdersCache.clear();
}

/** Clear only the working-orders, positions and chart order dots caches (after an E8 write). */
function clearWorkingCaches() {
  ordersCache.clear();
  positionsCache.clear();
  chartOrdersCache.clear();
}

// ---------- active account + limits + assets ----------

async function readPlanView(env, now) {
  try {
    return tradePlanView(await readTradePlan(env), now);
  } catch (_) {
    return null;
  }
}

/** Active account from the Trade Plan view: { ok, id, name, kind } or { ok:false, error }. */
export function resolveAccount(plan) {
  const id = plan && plan.activeAccountId ? String(plan.activeAccountId) : "";
  if (!id) return { ok: false, error: TP_NO_ACCOUNT_MSG };
  const list = plan && Array.isArray(plan.accounts) ? plan.accounts : [];
  const acct = list.find((a) => a && a.id === id);
  const name = acct && acct.name ? String(acct.name) : "";
  if (!name) return { ok: false, error: TP_NO_ACCOUNT_MSG };
  const kind = /^SIM-/i.test(name) ? "SIM" : "LIVE";
  if (TP_SIM_ONLY && kind !== "SIM") return { ok: false, error: TP_SIM_MSG };
  return { ok: true, id, name, kind };
}

/** Live e8_account_limits shape -> plain limits. */
export function parseLimits(payload) {
  let x = isObj(payload) ? payload : {};
  if (isObj(x.data) && !x.room && !x.limits) x = x.data;
  const lim = isObj(x.limits) ? x.limits : {};
  const room = isObj(x.room) ? x.room : {};
  const br = isObj(x.breached) ? x.breached : {};
  return {
    status: upper(x.status),
    balance: num(x.balance),
    equity: num(x.equity),
    dailyRoomPct: num(room.dailyPct),
    totalRoomPct: num(room.totalPct),
    maxDailyLossPct: num(lim.maxDailyLossPct),
    maxTotalLossPct: num(lim.maxTotalLossPct),
    breached: br.daily === true || br.total === true || br.margin === true,
    positionsCount: num(x.positionsCount) === null ? 0 : num(x.positionsCount),
  };
}

/** Rule check on the limits: ACTIVE, no breach, daily room >= 2.00 (fail closed when missing). */
export function limitsGate(lim) {
  if (!lim) return { ok: false, error: "E8 limits failed." };
  if (lim.status !== "ACTIVE") {
    return { ok: false, error: "Account is not ACTIVE" + (lim.status ? " (" + lim.status + ")." : ".") };
  }
  if (lim.breached) return { ok: false, error: "Account limits breached." };
  if (lim.dailyRoomPct === null || !Number.isFinite(lim.dailyRoomPct)) {
    return { ok: false, error: "Daily loss room is not available from E8." };
  }
  if (lim.dailyRoomPct < TP_MIN_DAILY_ROOM_PCT) {
    return {
      ok: false,
      error: "Daily loss room is low: " + lim.dailyRoomPct.toFixed(2) + "% left (need " + TP_MIN_DAILY_ROOM_PCT.toFixed(2) + "%).",
    };
  }
  return { ok: true };
}

async function fetchLimits(e8, accountId, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? opts.timeoutMs : TP_VIEW_TIMEOUT_MS;
  try {
    const payload = await e8("e8_account_limits", { accountId }, { timeoutMs });
    const lim = parseLimits(payload);
    if (opts.cacheAt !== undefined) limitsCache.set(accountId, { at: opts.cacheAt, limits: lim });
    const gate = limitsGate(lim);
    if (!gate.ok) return { ok: false, status: 409, error: gate.error, limits: lim };
    return { ok: true, status: 200, limits: lim };
  } catch (e) {
    return { ok: false, status: 502, error: "E8 limits failed: " + cleanE8Msg(e), limits: null };
  }
}

/** Live e8_trade_asset_get shape -> market state. */
export function parseAsset(payload) {
  let x = isObj(payload) ? payload : {};
  if (isObj(x.asset)) x = x.asset;
  else if (isObj(x.data) && !("isMarketOpen" in x)) x = x.data;
  return {
    symbol: upper(x.symbol),
    cls: typeof x.class === "string" ? x.class : "",
    marketOpen: x.isMarketOpen === true ? true : x.isMarketOpen === false ? false : null,
    nextOpenLabel: typeof x.nextOpenLabel === "string" && x.nextOpenLabel ? x.nextOpenLabel : null,
    minSize: num(x.minSize),
    sizePrecision: num(x.sizePrecision),
    pricePrecision: num(x.pricePrecision),
    tickSize: num(x.tickSize),
    lastPrice: num(x.lastPrice),
  };
}

// ---------- working orders + positions (view, close, close_all) ----------

/** Rows of an e8_positions_list reply. */
export function listPositions(payload) {
  if (Array.isArray(payload)) return payload;
  if (!isObj(payload)) return [];
  for (const k of ["positions", "items", "rows", "data", "result"]) {
    const v = payload[k];
    if (Array.isArray(v)) return v;
  }
  if (isObj(payload.data) && Array.isArray(payload.data.positions)) return payload.data.positions;
  return [];
}

/** The raw order row of an e8_order_get / e8_orders_list reply (or null). */
function rawOrder(payload) {
  if (!isObj(payload)) return null;
  if (isObj(payload.order)) return payload.order;
  if (isObj(payload.data) && isObj(payload.data.order)) return payload.data.order;
  const rows = listOrders(payload);
  if (rows.length && isObj(rows[0])) return rows[0];
  if ("id" in payload || "orderId" in payload || "status" in payload) return payload;
  return null;
}

/**
 * Normalize one working order row (internal shape: also accountId). Returns null
 * when the row has no id, symbol or status.
 */
export function normWorkingOrder(raw, fallbackStatus = "") {
  if (!isObj(raw)) return null;
  const id = raw.id != null ? String(raw.id) : raw.orderId != null ? String(raw.orderId) : raw.order_id != null ? String(raw.order_id) : "";
  const symbol = upper(pick(raw, ["symbol", "instrument", "ticker"]));
  const clientOrderId = raw.clientOrderId != null ? String(raw.clientOrderId) : raw.client_order_id != null ? String(raw.client_order_id) : "";
  const status = upper(pick(raw, ["status", "orderStatus", "state"])) || upper(fallbackStatus);
  if (!id && !symbol && !status) return null;
  let side = upper(pick(raw, ["side", "direction"]));
  if (side === "LONG") side = "BUY";
  if (side === "SHORT") side = "SELL";
  const amt = num(pick(raw, ["amount", "lots", "volume", "size", "quantity"]));
  const px = num(pick(raw, ["limitPrice", "price", "stopPrice", "triggerPrice"]));
  const acctRaw = pick(raw, ["accountId", "account_id", "account"]);
  let accountId = "";
  if (typeof acctRaw === "string") accountId = acctRaw;
  else if (isObj(acctRaw) && acctRaw.id != null) accountId = String(acctRaw.id);
  return {
    id,
    symbol,
    side,
    orderType: upper(pick(raw, ["orderType", "type"])),
    amount: amt === null ? 0 : amt,
    price: px !== null && px > 0 ? px : null,
    status,
    kind: orderKind(clientOrderId),
    clientOrderId,
    createdAt: toSec(pick(raw, ["createdAt", "created", "createTime", "created_at", "time", "timestamp"])),
    accountId,
  };
}

/** Working order as shown to the app (no account id). */
export function viewWorkingOrder(w) {
  if (!w) return null;
  return {
    id: w.id,
    symbol: w.symbol,
    side: w.side,
    orderType: w.orderType,
    amount: w.amount,
    price: w.price,
    status: w.status,
    kind: w.kind,
    clientOrderId: w.clientOrderId,
    createdAt: w.createdAt,
  };
}

/** One open position row -> view shape (null when it has no symbol). */
export function normPositionRow(raw) {
  if (!isObj(raw)) return null;
  const symbol = upper(pick(raw, ["symbol", "instrument", "ticker"]));
  if (!symbol) return null;
  let side = upper(pick(raw, ["side", "direction", "positionSide"]));
  if (side === "LONG") side = "BUY";
  if (side === "SHORT") side = "SELL";
  const lots = num(pick(raw, ["lots", "size", "volume", "amount", "quantity", "units"]));
  return {
    symbol,
    side,
    lots: lots === null ? 0 : lots,
    entryPrice: num(pick(raw, ["entryPrice", "openPrice", "entry", "priceOpen", "avgPrice"])),
    markPrice: num(pick(raw, ["markPrice", "currentPrice", "marketPrice", "lastPrice", "price"])),
    pnl: num(pick(raw, ["pnl", "unrealizedPnl", "unrealizedPnL", "unrealizedPL", "upnl", "profit", "openPnl"])),
    margin: num(pick(raw, ["margin", "marginUsed", "usedMargin"])),
    leverage: num(pick(raw, ["leverage", "leverageRatio"])),
  };
}

/**
 * Working orders (PENDING + VALIDATED) of one account: two e8_orders_list calls.
 * opts: { symbol, timeoutMs }. Returns { ok, orders: [view shape], error }.
 */
async function fetchWorkingOrders(e8, accountId, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? opts.timeoutMs : TP_VIEW_TIMEOUT_MS;
  const out = [];
  const seen = new Set();
  for (const status of ["PENDING", "VALIDATED"]) {
    const args = { accountId, status, page: 1, pageSize: TP_WORKING_PAGE_SIZE };
    if (opts.symbol) args.symbol = opts.symbol;
    try {
      const payload = await e8("e8_orders_list", args, { timeoutMs });
      for (const row of listOrders(payload)) {
        const w = normWorkingOrder(row, status);
        if (!w) continue;
        if (w.status !== "PENDING" && w.status !== "VALIDATED") continue;
        if (w.id && seen.has(w.id)) continue;
        if (w.id) seen.add(w.id);
        out.push(w);
      }
    } catch (e) {
      return { ok: false, orders: [], error: "E8 working orders failed: " + cleanE8Msg(e) };
    }
  }
  out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { ok: true, orders: out.map(viewWorkingOrder), error: "" };
}

/** Open positions of one account: one e8_positions_list call. Returns { ok, positions, error }. */
async function fetchPositions(e8, accountId, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? opts.timeoutMs : TP_VIEW_TIMEOUT_MS;
  try {
    const payload = await e8("e8_positions_list", { accountId }, { timeoutMs });
    const out = [];
    for (const row of listPositions(payload)) {
      const p = normPositionRow(row);
      if (p) out.push(p);
    }
    return { ok: true, positions: out, error: "" };
  } catch (e) {
    return { ok: false, positions: [], error: "E8 positions failed: " + cleanE8Msg(e) };
  }
}

// ---------- view ----------

/**
 * GET /api/trade-panel view. opts: { e8, log, nowMs, doc }.
 * Account limits are cached 15 s, asset open state 60 s (view only).
 * Kill switch OFF auto-disarms the trading switch.
 */
export async function tradePanelView(env, st, now, opts = {}) {
  const nowSec = Number.isFinite(now) ? now : Math.floor(Date.now() / 1000);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  const e8Ready = !!(e8 && env && env.E8_API_KEY);
  let doc = opts.doc ? normTradePanel(opts.doc) : await readTradePanel(env);

  let killOff = false;
  try {
    killOff = (await readKillSwitch(env)).off;
  } catch (_) {}
  if (killOff && doc.enabled) {
    doc.enabled = false;
    doc.updatedAt = nowSec;
    try {
      await saveTradePanel(env, doc);
      log("trade panel: disarmed (kill switch OFF)");
    } catch (_) {}
  }

  const plan = await readPlanView(env, nowSec);
  const acct = resolveAccount(plan);
  let limits = null;
  let limitErr = null;

  if (acct.ok && e8Ready && !killOff) {
    const c = limitsCache.get(acct.id);
    if (c && nowMs - c.at >= 0 && nowMs - c.at < TP_ACCOUNT_CACHE_MS) {
      limits = c.limits;
    } else {
      const r = await fetchLimits(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS, cacheAt: nowMs });
      if (r.ok || r.limits) limits = r.limits;
      if (!r.ok) limitErr = r.error;
    }
  }

  // Working orders + open positions: cached 15 s per account (view only).
  const working = [];
  const positions = [];
  let workingErr = "";
  let positionsErr = "";
  if (acct.ok && e8Ready && !killOff) {
    const wc = ordersCache.get(acct.id);
    if (wc && nowMs - wc.at >= 0 && nowMs - wc.at < TP_ORDERS_CACHE_MS) {
      working.push(...wc.list);
      workingErr = wc.err || "";
    } else {
      const r = await fetchWorkingOrders(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
      const keep = r.ok ? r.orders : wc ? wc.list : [];
      ordersCache.set(acct.id, { at: nowMs, list: keep, err: r.ok ? "" : r.error });
      working.push(...keep);
      workingErr = r.ok ? "" : r.error;
    }
    const pc = positionsCache.get(acct.id);
    if (pc && nowMs - pc.at >= 0 && nowMs - pc.at < TP_ORDERS_CACHE_MS) {
      positions.push(...pc.list);
      positionsErr = pc.err || "";
    } else {
      const r = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
      const keep = r.ok ? r.positions : pc ? pc.list : [];
      positionsCache.set(acct.id, { at: nowMs, list: keep, err: r.ok ? "" : r.error });
      positions.push(...keep);
      positionsErr = r.ok ? "" : r.error;
    }
  }

  const watch = [];
  const tick = ticksView(st, nowSec);
  for (const w of watchList(st)) {
    const q = tick && tick.q && tick.q[w.e8];
    const bid = q ? num(q.bid) : null;
    const ask = q ? num(q.ask) : null;
    const live = bid !== null && ask !== null && bid > 0 && ask >= bid;
    let info = null;
    if (e8Ready && !killOff) {
      const c = assetCache.get(w.e8);
      if (c && nowMs - c.at >= 0 && nowMs - c.at < c.ttl) {
        info = c.info;
      } else {
        try {
          const p = await e8("e8_trade_asset_get", { symbol: w.e8 }, { timeoutMs: TP_ASSET_TIMEOUT_MS });
          const ai = parseAsset(p);
          info = { marketOpen: ai.marketOpen, nextOpenLabel: ai.nextOpenLabel, cls: ai.cls };
          assetCache.set(w.e8, { at: nowMs, ttl: TP_ASSET_CACHE_MS, info });
        } catch (_) {
          info = { marketOpen: null, nextOpenLabel: null, cls: "" };
          assetCache.set(w.e8, { at: nowMs, ttl: TP_ASSET_FAIL_TTL_MS, info });
        }
      }
    }
    watch.push({
      e8: w.e8,
      name: w.name,
      pip: w.pip,
      prec: w.prec,
      bid: live ? bid : null,
      ask: live ? ask : null,
      live,
      marketOpen: info ? info.marketOpen : null,
      nextOpenLabel: info ? info.nextOpenLabel : null,
    });
  }

  let reason = null;
  if (killOff) reason = KILL_MSG;
  else if (!acct.ok) reason = acct.error;
  else if (!e8Ready) reason = "E8 is not ready on the phone server.";
  else if (!limits) reason = limitErr || "E8 limits failed.";
  else {
    const gate = limitsGate(limits);
    if (!gate.ok) reason = gate.error;
  }
  if (!reason && !doc.enabled) reason = TP_OFF_MSG;

  const accountView = acct.ok
    ? {
        name: acct.name,
        kind: acct.kind,
        status: limits ? limits.status : "",
        balance: limits ? limits.balance : null,
        equity: limits ? limits.equity : null,
        currency: "",
      }
    : null;
  const limitsView = limits
    ? {
        dailyRoomPct: limits.dailyRoomPct,
        totalRoomPct: limits.totalRoomPct,
        maxDailyLossPct: limits.maxDailyLossPct,
        maxTotalLossPct: limits.maxTotalLossPct,
        breached: limits.breached,
        positionsCount: limits.positionsCount,
        minLots: TP_MIN_LOTS,
        maxLots: TP_MAX_LOTS,
        minDailyRoomPct: TP_MIN_DAILY_ROOM_PCT,
      }
    : null;

  return {
    ok: true,
    v: TP_VERSION,
    now: nowSec,
    simOnly: TP_SIM_ONLY,
    enabled: killOff ? false : doc.enabled === true,
    killOff,
    account: accountView,
    limits: limitsView,
    watch,
    reason,
    attempts: doc.attempts.slice(-TP_VIEW_ATTEMPTS).reverse().map(viewAttempt),
    actions: doc.actions.slice(-TP_VIEW_ACTIONS).reverse().map(viewAction),
    working,
    positions,
    workingErr,
    positionsErr,
  };
}

// ---------- open positions for the widgets (v3.73) ----------

/**
 * GET /api/open-positions view for the widget P/L lines: the open positions
 * of the active SIM account, read only. One e8_positions_list call, cached
 * 15 s (the same cache as the trade panel view). Position rows carry the E8
 * live profit or loss (pnl) plus entry and mark price.
 * Returns { ok, at, account, positions: [{symbol, side, lots, entryPrice, markPrice, pnl, margin, leverage}], error }.
 */
export async function openPositionsView(env, now, opts = {}) {
  const nowSec = Number.isFinite(now) ? now : Math.floor(Date.now() / 1000);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  const e8Ready = !!(e8 && env && env.E8_API_KEY);
  const plan = await readPlanView(env, nowSec);
  const acct = resolveAccount(plan);
  if (!acct.ok) return { ok: true, at: nowSec, account: null, positions: [], error: acct.error };
  if (!e8Ready) return { ok: true, at: nowSec, account: acct.id, positions: [], error: "E8 is not ready on the phone server." };
  const pc = positionsCache.get(acct.id);
  if (pc && nowMs - pc.at >= 0 && nowMs - pc.at < TP_ORDERS_CACHE_MS) {
    return { ok: true, at: Math.floor(pc.at / 1000), account: acct.id, positions: pc.list, error: pc.err || "" };
  }
  const r = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
  const keep = r.ok ? r.positions : pc ? pc.list : [];
  positionsCache.set(acct.id, { at: nowMs, list: keep, err: r.ok ? "" : r.error });
  return { ok: true, at: nowSec, account: acct.id, positions: keep, error: r.ok ? "" : r.error };
}

// ---------- Pair Chart order dots (v3.81) ----------

const ET_PARTS_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Unix seconds of 00:00 ET (America/New_York) of the ET day that holds sec. */
export function etDayStartSec(sec) {
  const nowSec = Number.isFinite(sec) ? sec : Math.floor(Date.now() / 1000);
  const ms = nowSec * 1000;
  const p = {};
  for (const part of ET_PARTS_FMT.formatToParts(new Date(ms))) {
    if (part.type !== "literal") p[part.type] = part.value;
  }
  const wallMs = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day));
  const secOfDay = Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  const offsetSec = Math.round((wallMs + secOfDay * 1000 - ms) / 1000); // ET wall clock minus UTC
  return Math.floor(wallMs / 1000) - offsetSec;
}

/**
 * GET /api/chart-orders view for the Pair Chart widget dots (v3.81): the E8
 * SIM order price levels of the active account, read only.
 *   o = order: open position entry prices, working entry orders, filled orders today
 *   s = stop loss: working SL orders + SL fills today (clientOrderId sl-...)
 *   t = take profit: working TP orders + TP fills today (clientOrderId tp-...)
 * Positions and working orders share the 15 s trade panel caches. Filled
 * orders (status FILLED, newest first, 100 rows a page) are read only on a
 * chart-orders cache miss, from 00:00 ET of the current ET day. The whole
 * view is cached TP_CHART_ORDERS_CACHE_MS (60 s).
 * Returns { ok, at, dayStart, account, pairs: { SYMBOL: [{k: "o"|"s"|"t", p}] }, error }.
 * Dots are keyed by the E8 symbol; the app maps them to its pair names.
 */
export async function chartOrdersView(env, now, opts = {}) {
  const nowSec = Number.isFinite(now) ? now : Math.floor(Date.now() / 1000);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  const e8Ready = !!(e8 && env && env.E8_API_KEY);
  const dayStart = etDayStartSec(nowSec);
  const plan = await readPlanView(env, nowSec);
  const acct = resolveAccount(plan);
  if (!acct.ok) return { ok: true, at: nowSec, dayStart, account: null, pairs: {}, error: acct.error };
  if (!e8Ready) return { ok: true, at: nowSec, dayStart, account: acct.id, pairs: {}, error: "E8 is not ready on the phone server." };
  const cc = chartOrdersCache.get(acct.id);
  if (!opts.force && cc && cc.dayStart === dayStart && nowMs - cc.at >= 0 && nowMs - cc.at < TP_CHART_ORDERS_CACHE_MS) {
    return { ok: true, at: Math.floor(cc.at / 1000), dayStart, account: acct.id, pairs: cc.pairs, error: cc.err || "" };
  }

  const errs = [];
  let positions = [];
  const pc = positionsCache.get(acct.id);
  if (pc && nowMs - pc.at >= 0 && nowMs - pc.at < TP_ORDERS_CACHE_MS) {
    positions = pc.list;
    if (pc.err) errs.push(pc.err);
  } else {
    const r = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
    const keep = r.ok ? r.positions : pc ? pc.list : [];
    positionsCache.set(acct.id, { at: nowMs, list: keep, err: r.ok ? "" : r.error });
    positions = keep;
    if (!r.ok) errs.push(r.error);
  }
  let working = [];
  const wc = ordersCache.get(acct.id);
  if (wc && nowMs - wc.at >= 0 && nowMs - wc.at < TP_ORDERS_CACHE_MS) {
    working = wc.list;
    if (wc.err) errs.push(wc.err);
  } else {
    const r = await fetchWorkingOrders(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
    const keep = r.ok ? r.orders : wc ? wc.list : [];
    ordersCache.set(acct.id, { at: nowMs, list: keep, err: r.ok ? "" : r.error });
    working = keep;
    if (!r.ok) errs.push(r.error);
  }
  // Filled orders from 00:00 ET today (newest first; more pages only while
  // the page still has rows from today).
  const filled = [];
  try {
    for (let page = 1; page <= TP_CHART_FILL_PAGES_MAX; page++) {
      const payload = await e8(
        "e8_orders_list",
        { accountId: acct.id, status: "FILLED", page, pageSize: TP_WORKING_PAGE_SIZE },
        { timeoutMs: TP_VIEW_TIMEOUT_MS }
      );
      const rows = listOrders(payload);
      let oldest = Infinity;
      let today = 0;
      for (const row of rows) {
        if (!isObj(row)) continue;
        const t = toSec(pick(row, ["matchedAt", "updatedAt", "createdAt"]));
        if (t > 0 && t < oldest) oldest = t;
        if (t >= dayStart) {
          filled.push(row);
          today++;
        }
      }
      if (rows.length < TP_WORKING_PAGE_SIZE || today === 0 || oldest < dayStart) break;
    }
  } catch (e) {
    errs.push("E8 filled orders failed: " + cleanE8Msg(e));
  }

  const pairs = {};
  const seen = new Set();
  const add = (symbol, k, price) => {
    const s = upper(symbol);
    const p = num(price);
    if (!s || p === null || !(p > 0)) return;
    const key = s + "|" + k + "|" + p.toFixed(6);
    if (seen.has(key)) return;
    seen.add(key);
    if (!pairs[s]) pairs[s] = [];
    pairs[s].push({ k, p });
  };
  for (const pos of positions) add(pos.symbol, "o", pos.entryPrice);
  for (const w of working) add(w.symbol, w.kind === "SL" ? "s" : w.kind === "TP" ? "t" : "o", w.price);
  for (const row of filled) {
    const kind = orderKind(pick(row, ["clientOrderId", "client_order_id"]));
    const k = kind === "SL" ? "s" : kind === "TP" ? "t" : "o";
    add(pick(row, ["symbol", "instrument", "ticker"]), k, pick(row, ["executedPrice", "fillPrice", "limitPrice", "price"]));
  }
  for (const s of Object.keys(pairs)) {
    pairs[s].sort((a, b) => a.p - b.p || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
  }
  const err = errs.join(" ");
  chartOrdersCache.set(acct.id, { at: nowMs, dayStart, pairs, err });
  return { ok: true, at: nowSec, dayStart, account: acct.id, pairs, error: err };
}

// ---------- arm ----------

/**
 * Arm ON / OFF. Returns { status, body, log, doc }.
 * ON needs the kill switch ON and a valid active SIM account (fresh limits).
 */
export async function applyArm(env, now, doc, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  if (!isObj(body) || typeof body.on !== "boolean") {
    return { status: 400, body: { ok: false, error: "Bad request: send { action: \"arm\", on: true|false }." } };
  }
  const on = body.on;
  let killOff = false;
  try {
    killOff = (await readKillSwitch(env)).off;
  } catch (_) {}
  if (!on) {
    const changed = doc.enabled === true;
    doc.enabled = false;
    doc.updatedAt = now;
    try {
      await saveTradePanel(env, doc);
    } catch (e) {
      return { status: 502, body: { ok: false, error: "Cannot save the trading switch: " + cleanE8Msg(e) } };
    }
    const line = "trade panel: arm OFF" + (changed ? "" : " (already OFF)");
    log(line);
    return { status: 200, body: { ok: true }, log: line, doc };
  }
  if (killOff) return { status: 409, body: { ok: false, error: KILL_MSG } };
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  if (!e8 || !env || !env.E8_API_KEY) return { status: 502, body: { ok: false, error: "E8 is not ready on the phone server." } };
  const plan = await readPlanView(env, now);
  const acct = resolveAccount(plan);
  if (!acct.ok) return { status: 409, body: { ok: false, error: acct.error } };
  const lim = await fetchLimits(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
  if (!lim.ok) return { status: lim.status, body: { ok: false, error: lim.error } };
  doc.enabled = true;
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (e) {
    return { status: 502, body: { ok: false, error: "Cannot save the trading switch: " + cleanE8Msg(e) } };
  }
  const line = "trade panel: arm ON for " + acct.name;
  log(line);
  return { status: 200, body: { ok: true }, log: line, doc };
}

// ---------- quote, order parsing, error classes ----------

/** Fresh public E8 terminal bid/ask for one symbol (no key). */
export async function fetchLiveTicks(symbol, timeoutMs = TP_TICKS_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(TICKS_URL + encodeURIComponent(symbol), {
      headers: {
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36",
      },
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, error: "ticks HTTP " + res.status };
    const j = await res.json();
    const v = j && j[symbol];
    const bid = v ? num(v.bid) : null;
    const ask = v ? num(v.ask) : null;
    if (bid === null || ask === null || bid <= 0 || ask < bid) return { ok: false, error: "no quote" };
    return { ok: true, bid, ask };
  } catch (e) {
    return { ok: false, error: cleanE8Msg(e) || "ticks failed" };
  } finally {
    clearTimeout(timer);
  }
}

/** Rows of an e8_orders_list / e8_order_get reply. */
export function listOrders(payload) {
  if (Array.isArray(payload)) return payload;
  if (!isObj(payload)) return [];
  for (const k of ["orders", "items", "rows", "data", "result"]) {
    const v = payload[k];
    if (Array.isArray(v)) return v;
  }
  if (isObj(payload.data) && Array.isArray(payload.data.orders)) return payload.data.orders;
  return [];
}

/** Normalize one order from a place / get / list reply (or null). */
export function extractOrder(payload) {
  if (!isObj(payload)) return null;
  const cands = [];
  if (isObj(payload.order)) cands.push(payload.order);
  if (isObj(payload.data) && isObj(payload.data.order)) cands.push(payload.data.order);
  const rows = listOrders(payload);
  if (rows.length && isObj(rows[0])) cands.push(rows[0]);
  if ("id" in payload || "orderId" in payload || "status" in payload) cands.push(payload);
  for (const c of cands) {
    const id = c.id != null ? String(c.id) : c.orderId != null ? String(c.orderId) : c.order_id != null ? String(c.order_id) : "";
    const status = upper(c.status || c.orderStatus || c.state || "");
    const fillRaw =
      c.fillPrice != null ? c.fillPrice
        : c.avgFillPrice != null ? c.avgFillPrice
          : c.averageFillPrice != null ? c.averageFillPrice
            : c.executedPrice != null ? c.executedPrice
              : c.price;
    const fp = num(fillRaw);
    const msgRaw =
      c.error != null ? c.error
        : c.reason != null ? c.reason
          : c.message != null ? c.message
            : c.rejectReason != null ? c.rejectReason : "";
    const msg = (typeof msgRaw === "string" ? msgRaw : JSON.stringify(msgRaw) || "").slice(0, 240);
    const clientOrderId = c.clientOrderId != null ? String(c.clientOrderId) : "";
    if (id || status || msg) {
      return { id, status, fillPrice: fp !== null && fp > 0 ? fp : null, msg, clientOrderId };
    }
  }
  return null;
}

/** E8 order status -> attempt status ("" when the status is not known). */
export function mapOrderStatus(st) {
  const s = upper(st);
  if (s === "FILLED" || s === "SETTLED") return "filled";
  if (["PENDING", "VALIDATED", "MATCHING", "NEW", "OPEN", "WORKING", "PARTIALLY_FILLED"].indexOf(s) >= 0) return "accepted";
  if (["REJECTED", "FAILED", "CANCELLED", "CANCELED", "EXPIRED"].indexOf(s) >= 0) return "rejected";
  return "";
}

const TP_REJECT_RE = /insufficient (permissions?|margin|funds|balance|free margin)|not enough (margin|funds|free margin)|market (is )?closed|market_closed|trading (is )?(disabled|closed|paused|halted|not allowed)|trading_disabled|symbol .*(not (permitted|allowed|supported|tradable)|unsupported)|not permitted|invalid (volume|amount|lots?|size|stop ?loss|take ?profit|price|order)|invalid_(volume|amount|size|stop|order)|exceeds? (the )?(max|maximum|limit)|too (large|small)|min(imum)? (lot|size|volume)|max(imum)? (lot|size|volume|order)|leverage|position .*(limit|max)|order_rejected/i;

/** "rejected" only for a definite refusal; everything else is "unknown" (look it up). */
export function classifyE8Error(err) {
  if (!err) return "unknown";
  if (err.unknownOutcome === true) return "unknown";
  const k = String(err.errKind || "");
  if (k === "timeout" || k === "network" || k === "parse" || k === "empty") return "unknown";
  if (k === "http") {
    const s = Number(err.httpStatus) || 0;
    if (s === 408 || s >= 500 || s === 0) return "unknown";
    if (s >= 400) return "rejected";
    return "unknown";
  }
  const raw = String(err.message || err);
  const code = [err.rpcCode, err.code, err.errorCode].filter((x) => x !== undefined && x !== null).join(" ");
  if (TP_REJECT_RE.test(raw + " " + code)) return "rejected";
  return "unknown";
}

// ---------- order attempt helpers ----------

function bad(status, error) {
  return { status, body: { ok: false, error } };
}

function newAttempt(cid, now, acct, symbol, side, lots, sl, tp, orderType = "market", price = null) {
  return {
    clientOrderId: cid,
    at: now,
    accountId: acct.id,
    accountName: acct.name,
    symbol,
    side,
    lots,
    sl,
    tp,
    orderType: normOrderType(orderType),
    price: num(price),
    status: "placing",
    orderId: "",
    fillPrice: null,
    e8Status: "",
    msg: "",
    updatedAt: now,
  };
}

function newAction(cid, now, acct, kind, fields = {}) {
  return {
    clientOrderId: cid,
    at: now,
    accountId: acct.id,
    accountName: acct.name,
    kind,
    orderId: fields.orderId || "",
    symbol: fields.symbol || "",
    side: fields.side || "",
    lots: fields.lots === undefined || fields.lots === null ? null : fields.lots,
    orderType: normOrderType(fields.orderType),
    price: num(fields.price),
    status: "sending",
    msg: "",
    protectIds: Array.isArray(fields.protectIds) ? fields.protectIds.slice() : [],
    updatedAt: now,
  };
}

function isFinalAttempt(a) {
  return a.status === "filled" || a.status === "accepted" || a.status === "rejected";
}

function isFinalAction(a) {
  return a.status === "done" || a.status === "rejected";
}

/** Order head for logs: market keeps the build-1 text; limit / stop add TYPE and @ price. */
function orderHead(acctName, symbol, side, orderType, lots, price) {
  if (orderType === "MARKET") return acctName + " " + symbol + " " + side + " " + fmtLots(lots);
  return acctName + " " + symbol + " " + side + " " + orderType + " " + fmtLots(lots) + " @ " + price;
}

/** Cancel action head for logs: account SYMBOL SIDE TYPE lots @ price. */
function cancelHead(a) {
  const t = a.orderType && a.orderType !== "market" ? " " + a.orderType.toUpperCase() : "";
  const lotsTxt = a.lots === null || a.lots === undefined ? "" : " " + fmtLots(a.lots);
  const px = a.price === null || a.price === undefined ? "" : " @ " + a.price;
  return (a.accountName || "SIM") + " " + (a.symbol || "") + (a.side ? " " + a.side : "") + t + lotsTxt + px;
}

/** Close action head for logs: account SYMBOL SIDE lots. */
function closeHead(a) {
  const lotsTxt = a.lots === null || a.lots === undefined ? "" : " " + fmtLots(a.lots);
  return (a.accountName || "SIM") + " " + (a.symbol || "") + (a.side ? " " + a.side : "") + lotsTxt;
}

function protectTxt(n) {
  if (!n) return "(no stop/target orders)";
  return "(" + n + " stop/target order" + (n === 1 ? "" : "s") + ")";
}

function cancelledSuffix(total, okN) {
  if (!total) return "";
  const s = total === 1 ? "" : "s";
  if (okN === total) return " (cancelled " + okN + " stop/target order" + s + ")";
  return " (cancelled " + okN + " of " + total + " stop/target orders)";
}


function applyOrderToAttempt(att, order, now) {
  if (!order) return att;
  const mapped = mapOrderStatus(order.status);
  att.status = mapped || "accepted";
  if (order.id) att.orderId = order.id;
  if (order.status) att.e8Status = order.status;
  if (order.fillPrice !== null && order.fillPrice !== undefined) att.fillPrice = order.fillPrice;
  if (att.status === "rejected") att.msg = (order.msg || "Order rejected by E8.").slice(0, 240);
  else att.msg = "";
  att.updatedAt = now;
  return att;
}

async function lookupOrder(e8, accountId, symbol, clientOrderId, timeoutMs) {
  try {
    const payload = await e8(
      "e8_orders_list",
      { accountId, symbol, page: 1, pageSize: TP_ORDER_PAGE_SIZE },
      { timeoutMs: timeoutMs || TP_RECONCILE_TIMEOUT_MS }
    );
    let hit = null;
    for (const o of listOrders(payload)) {
      if (isObj(o) && typeof o.clientOrderId === "string" && o.clientOrderId === clientOrderId) {
        hit = o;
        break;
      }
    }
    return { ok: true, order: hit };
  } catch (e) {
    return { ok: false, error: cleanE8Msg(e) };
  }
}

/** One lookup by clientOrderId in the attempt's own account; updates the attempt when found. */
async function lookupAndApply(e8, att, now) {
  if (!e8 || !att.accountId) return { found: false, lookupOk: false };
  const r = await lookupOrder(e8, att.accountId, att.symbol, att.clientOrderId, TP_RECONCILE_TIMEOUT_MS);
  if (!r.ok) return { found: false, lookupOk: false };
  if (!r.order) return { found: false, lookupOk: true };
  const ord = extractOrder({ orders: [r.order] });
  if (!ord) return { found: false, lookupOk: true };
  applyOrderToAttempt(att, ord, now);
  return { found: true, lookupOk: true };
}

const TP_NOT_FOUND_MSG = "E8 has no order with that id yet. Check E8 again.";
const TP_UNKNOWN_MSG = "Order status unknown. Check E8 before you try again.";

// ---------- order action ----------

async function orderAction(env, st, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const cid = body.clientOrderId;
  if (!validClientOrderId(cid)) {
    return bad(400, TP_CID_MSG);
  }

  let killOff = false;
  try {
    killOff = (await readKillSwitch(env)).off;
  } catch (_) {}
  const doc = await readTradePanel(env);
  if (killOff) {
    if (doc.enabled) {
      doc.enabled = false;
      doc.updatedAt = now;
      try {
        await saveTradePanel(env, doc);
      } catch (_) {}
      log("trade panel: disarmed (kill switch OFF)");
    }
    return bad(409, KILL_MSG);
  }
  if (doc.enabled !== true) return bad(409, TP_OFF_MSG);

  const plan = await readPlanView(env, now);
  const acct = resolveAccount(plan);
  if (!acct.ok) return bad(409, acct.error);
  if (typeof body.accountName !== "string" || body.accountName !== acct.name) return bad(409, TP_ACCOUNT_CHANGED_MSG);
  if (!e8 || !env || !env.E8_API_KEY) return bad(502, "E8 is not ready on the phone server.");

  // Fresh account limits (always, never the view cache).
  const lim = await fetchLimits(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS, cacheAt: nowMs });
  if (!lim.ok) return bad(lim.status, lim.error);

  // Symbol, side, lots, optional SL / TP.
  const symbol = upper(body.symbol);
  if (!symbol) return bad(400, "Pair is not in the watch list.");
  if (symbol.startsWith("HL_")) return bad(400, "Market orders support Classic Markets symbols only.");
  if (!watchList(st).some((w) => w.e8 === symbol)) return bad(400, "Pair is not in the watch list.");
  const side = upper(body.side);
  if (side !== "BUY" && side !== "SELL") return bad(400, "Side must be BUY or SELL.");
  const lerr = lotsError(body.lots);
  if (lerr) return bad(400, lerr);
  const lots = Math.round(Number(body.lots) * 100) / 100;
  // Build 2: MARKET (default), LIMIT or STOP with a required price.
  const otRaw = body.orderType === undefined || body.orderType === null || body.orderType === "" ? "market" : body.orderType;
  const orderType = typeof otRaw === "string" ? otRaw.trim().toUpperCase() : "";
  if (TP_ORDER_TYPES.indexOf(orderType) < 0) return bad(400, TP_ORDER_TYPE_MSG);
  let price = null;
  if (orderType !== "MARKET") {
    const p = num(body.price);
    if (p === null || p <= 0) return bad(400, TP_ORDER_PRICE_MSG);
    price = p;
  }
  const slp = parseOptPrice(body.sl);
  if (!slp.ok) return bad(400, "Stop loss must be a number or OFF.");
  const tpp = parseOptPrice(body.tp);
  if (!tpp.ok) return bad(400, "Take profit must be a number or OFF.");
  const sl = slp.value;
  const tp = tpp.value;

  // Fresh live quote: needed for every order (price checks and SL / TP direction).
  const fetchTicks = typeof opts.fetchTicks === "function" ? opts.fetchTicks : (sym) => fetchLiveTicks(sym, TP_TICKS_TIMEOUT_MS);
  let q = null;
  try {
    q = await fetchTicks(symbol);
  } catch (_) {
    q = null;
  }
  if (!q || q.ok !== true || !(q.bid > 0) || !(q.ask >= q.bid)) {
    return bad(409, "No live quote for " + symbol + ". Try again.");
  }
  const bid = q.bid;
  const ask = q.ask;
  if (orderType === "LIMIT") {
    if (side === "BUY" && !(price < ask)) return bad(400, "Limit buy must be below the ask.");
    if (side === "SELL" && !(price > bid)) return bad(400, "Limit sell must be above the bid.");
  } else if (orderType === "STOP") {
    if (side === "BUY" && !(price > ask)) return bad(400, "Stop buy must be above the ask.");
    if (side === "SELL" && !(price < bid)) return bad(400, "Stop sell must be below the bid.");
  }
  // SL / TP direction: for LIMIT / STOP the order price is the reference; market uses ask / bid.
  const ref = orderType === "MARKET" ? (side === "BUY" ? ask : bid) : price;
  const slBelow = orderType === "MARKET" ? "Stop loss must be below the ask." : "Stop loss must be below the order price.";
  const slAbove = orderType === "MARKET" ? "Stop loss must be above the bid." : "Stop loss must be above the order price.";
  const tpAbove = orderType === "MARKET" ? "Take profit must be above the ask." : "Take profit must be above the order price.";
  const tpBelow = orderType === "MARKET" ? "Take profit must be below the bid." : "Take profit must be below the order price.";
  if (side === "BUY") {
    if (sl !== null && !(sl < ref)) return bad(400, slBelow);
    if (tp !== null && !(tp > ref)) return bad(400, tpAbove);
  } else {
    if (sl !== null && !(sl > ref)) return bad(400, slAbove);
    if (tp !== null && !(tp < ref)) return bad(400, tpBelow);
  }

  // Fresh market-open check.
  let asset = null;
  try {
    asset = parseAsset(await e8("e8_trade_asset_get", { symbol }, { timeoutMs: TP_ASSET_TIMEOUT_MS }));
  } catch (_) {
    return bad(502, "Could not check the market. No order was placed. Try again.");
  }
  if (asset.marketOpen !== true) {
    return bad(409, "Market closed: " + (asset.nextOpenLabel || "market is closed") + (asset.nextOpenLabel ? "." : ""));
  }

  // Seed the view caches with the fresh checks above.
  if (lim.limits) limitsCache.set(acct.id, { at: nowMs, limits: lim.limits });
  assetCache.set(symbol, { at: nowMs, ttl: TP_ASSET_CACHE_MS, info: { marketOpen: true, nextOpenLabel: null, cls: asset.cls } });

  // 1) Same clientOrderId already in the local attempt log: never place again.
  const existing = doc.attempts.find((a) => a.clientOrderId === cid);
  if (existing) {
    if (!isFinalAttempt(existing)) {
      const lk = await lookupAndApply(e8, existing, now);
      if (!isFinalAttempt(existing)) {
        existing.status = "unknown";
        existing.msg = lk.lookupOk ? TP_NOT_FOUND_MSG : TP_UNKNOWN_MSG;
        existing.updatedAt = now;
      }
      doc.updatedAt = now;
      try {
        await saveTradePanel(env, doc);
      } catch (_) {}
    }
    const view = await tradePanelView(env, st, now, { ...opts, doc });
    return { status: 200, body: { ...view, attempt: viewAttempt(existing), duplicate: true } };
  }

  // 2) Look in the E8 order history before placing (clientOrderId is not deduplicated by E8).
  const hist = await lookupOrder(e8, acct.id, symbol, cid, TP_RECONCILE_TIMEOUT_MS);
  if (!hist.ok) return bad(502, "Could not check open orders. No order was placed. Try again.");
  if (hist.order) {
    const att = newAttempt(cid, now, acct, symbol, side, lots, sl, tp, orderType, price);
    applyOrderToAttempt(att, extractOrder({ orders: [hist.order] }), now);
    pushAttempt(doc, att);
    doc.updatedAt = now;
    try {
      await saveTradePanel(env, doc);
    } catch (_) {
      return bad(502, "Could not save the order attempt. No order was placed.");
    }
    clearWorkingCaches();
    log("trade order: " + orderHead(acct.name, symbol, side, orderType, lots, price) + " -> found in E8 history (" + att.status + ")");
    const view = await tradePanelView(env, st, now, { ...opts, doc });
    return { status: 200, body: { ...view, attempt: viewAttempt(att), duplicate: true } };
  }

  // 3) Save the attempt as 'placing' BEFORE the E8 call.
  const att = newAttempt(cid, now, acct, symbol, side, lots, sl, tp, orderType, price);
  pushAttempt(doc, att);
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {
    return bad(502, "Could not save the order attempt. No order was placed.");
  }
  log(
    "trade order: " + orderHead(acct.name, symbol, side, orderType, lots, price) + " SL " + fmtOpt(sl) + " TP " + fmtOpt(tp) +
      " client " + cid + " -> placing"
  );

  // 4) ONE place call. No retry, ever.
  const args = { accountId: acct.id, symbol, side: side.toLowerCase(), type: orderType.toLowerCase(), amount: lots, clientOrderId: cid };
  if (orderType !== "MARKET") args.limitPrice = price;
  if (sl !== null) args.stopLoss = sl;
  if (tp !== null) args.takeProfit = tp;
  let placeErr = null;
  let placeRes = null;
  try {
    placeRes = await e8("e8_order_place", args, { timeoutMs: TP_ORDER_TIMEOUT_MS });
  } catch (e) {
    placeErr = e;
  }

  if (placeErr) {
    const cls = classifyE8Error(placeErr);
    const msg = cleanE8Msg(placeErr) || "E8 error";
    att.updatedAt = now;
    if (cls === "rejected") {
      att.status = "rejected";
      att.msg = (msg || "Order rejected by E8.").slice(0, 240);
    } else {
      att.status = "unknown";
      att.msg = TP_UNKNOWN_MSG;
      await lookupAndApply(e8, att, now);
      if (att.status === "unknown") att.msg = TP_UNKNOWN_MSG;
    }
  } else {
    const ord0 = extractOrder(placeRes);
    const orderId = ord0 && ord0.id ? ord0.id : "";
    if (orderId) {
      let order = ord0;
      // Confirm once with e8_order_get; a failure keeps the place reply.
      try {
        const got = extractOrder(await e8("e8_order_get", { orderId }, { timeoutMs: TP_ASSET_TIMEOUT_MS }));
        if (got && (got.id || got.status)) {
          if (!got.id) got.id = orderId;
          if (!got.status) got.status = order.status;
          if (got.fillPrice === null) got.fillPrice = order.fillPrice;
          if (!got.msg) got.msg = order.msg;
          order = got;
        }
      } catch (_) {}
      const mapped = mapOrderStatus(order.status);
      att.orderId = orderId;
      att.e8Status = order.status || "";
      att.fillPrice = order.fillPrice !== undefined ? order.fillPrice : null;
      att.updatedAt = now;
      if (mapped === "filled") {
        att.status = "filled";
        att.msg = "";
      } else if (mapped === "rejected") {
        att.status = "rejected";
        att.msg = (order.msg || "Order rejected by E8.").slice(0, 240);
      } else {
        att.status = "accepted";
        att.msg = "";
      }
    } else {
      att.status = "unknown";
      att.e8Status = ord0 && ord0.status ? ord0.status : "";
      att.updatedAt = now;
      await lookupAndApply(e8, att, now);
      if (att.status === "unknown") att.msg = "E8 accepted the call but returned no order id. Check E8.";
    }
  }

  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {}
  clearWorkingCaches();
  log(
    "trade order: " + orderHead(acct.name, symbol, side, orderType, lots, price) + " -> " + att.status +
      (att.orderId ? " " + att.orderId.slice(0, 8) : "") +
      (att.status === "filled" && att.fillPrice !== null ? " @ " + att.fillPrice : "") +
      (att.status === "rejected" ? ": " + att.msg : "") +
      (att.status === "unknown" ? " (client " + cid + ")" : "")
  );
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, attempt: viewAttempt(att), duplicate: false } };
}

// ---------- cancel / close / close_all actions ----------

const TP_FILLED_CANCEL_MSG = "The order filled before the cancel.";
const TP_PENDING_CANCEL_MSG = "E8 has not confirmed the cancel. Check the order.";
const TP_UNKNOWN_CANCEL_MSG = "E8 did not answer in time. Check the order before you try again.";
const TP_UNKNOWN_CLOSE_MSG = "E8 has not confirmed the close. Check the positions.";
const TP_RECONCILE_CANCEL_MSG = "E8 has no cancel for this order yet. Check again.";
const TP_RECONCILE_CLOSE_MSG = "The position is still open. Close it again if you want.";
const TP_RECONCILE_CLOSE_ALL_MSG = "Positions are still open. Close them again if you want.";

/**
 * Shared gates for cancel / close / close_all: kill switch ON, trading ON, active
 * SIM account, accountName match, E8 ready. No limits / daily-room gate (these
 * actions reduce risk). Returns { ok:true, doc, acct, e8 } or a bad() reply.
 */
async function tradePrecheck(env, now, body, opts, log) {
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  let killOff = false;
  try {
    killOff = (await readKillSwitch(env)).off;
  } catch (_) {}
  const doc = await readTradePanel(env);
  if (killOff) {
    if (doc.enabled) {
      doc.enabled = false;
      doc.updatedAt = now;
      try {
        await saveTradePanel(env, doc);
      } catch (_) {}
      log("trade panel: disarmed (kill switch OFF)");
    }
    return bad(409, KILL_MSG);
  }
  if (doc.enabled !== true) return bad(409, TP_OFF_MSG);
  const plan = await readPlanView(env, now);
  const acct = resolveAccount(plan);
  if (!acct.ok) return bad(409, acct.error);
  if (typeof body.accountName !== "string" || body.accountName !== acct.name) return bad(409, TP_ACCOUNT_CHANGED_MSG);
  if (!e8 || !env || !env.E8_API_KEY) return bad(502, "E8 is not ready on the phone server.");
  return { ok: true, doc, acct, e8 };
}

/** Cancel result from an e8_order_get row (verify step or after a timeout). */
function cancelOutcomeFromRow(row) {
  const st = row ? row.status : "";
  if (st === "CANCELLED" || st === "CANCELED" || st === "EXPIRED") return { status: "done", msg: "Order cancelled." };
  if (st === "FILLED" || st === "SETTLED") return { status: "rejected", msg: TP_FILLED_CANCEL_MSG };
  if (["PENDING", "VALIDATED", "MATCHING", "NEW", "OPEN", "WORKING"].indexOf(st) >= 0) {
    return { status: "unknown", msg: TP_PENDING_CANCEL_MSG };
  }
  return { status: "unknown", msg: TP_UNKNOWN_CANCEL_MSG };
}

/** One read-only e8_order_get for cancel pre-check / verify (null on failure or no row). */
async function orderGetRow(e8, orderId) {
  try {
    return normWorkingOrder(rawOrder(await e8("e8_order_get", { orderId }, { timeoutMs: TP_ASSET_TIMEOUT_MS })));
  } catch (_) {
    return null;
  }
}

/** Best-effort cancel of protective orders after a confirmed close; each once, no retry. */
async function cancelProtective(e8, ids) {
  let okN = 0;
  let failMsg = "";
  for (const pid of ids || []) {
    try {
      await e8("e8_order_cancel", { orderId: pid }, { timeoutMs: TP_ASSET_TIMEOUT_MS });
      okN++;
    } catch (e) {
      if (!failMsg) failMsg = cleanE8Msg(e) || "E8 error";
    }
  }
  return { okN, failMsg, failed: (ids || []).length - okN };
}

/** Result message after a confirmed close / close_all: base + protective-order note. */
function closedMsg(base, total, okN, failMsg) {
  if (!total) return base;
  const failed = total - okN;
  const okPart = okN > 0 ? " Cancelled " + okN + " stop/target order" + (okN === 1 ? "" : "s") + "." : "";
  if (!failed) return base + okPart;
  return base + okPart + " Could not cancel " + failed + " stop/target order" + (failed === 1 ? "" : "s") + ": " + failMsg;
}

/** Reconcile one action by reading E8 once (never a write). Updates the action in place. */
async function resolveActionOnce(e8, act, now, log) {
  if (act.kind === "cancel") {
    const row = await orderGetRow(e8, act.orderId);
    const out = cancelOutcomeFromRow(row);
    act.status = out.status;
    act.msg = out.status === "unknown" ? TP_RECONCILE_CANCEL_MSG : out.msg;
    act.updatedAt = now;
    log("trade cancel: " + cancelHead(act) + " order " + id8(act.orderId) + " reconcile -> " + act.status);
    return;
  }
  const r = await fetchPositions(e8, act.accountId || "", { timeoutMs: TP_VIEW_TIMEOUT_MS });
  act.updatedAt = now;
  if (act.kind === "close") {
    const still = r.ok && r.positions.some((p) => p.symbol === act.symbol);
    if (r.ok && !still) {
      act.status = "done";
      act.msg = "Position closed. Check the stop/target orders.";
    } else {
      act.status = "unknown";
      act.msg = TP_RECONCILE_CLOSE_MSG;
    }
    log("trade close: " + closeHead(act) + " reconcile -> " + act.status);
  } else {
    const any = r.ok && r.positions.length > 0;
    if (r.ok && !any) {
      act.status = "done";
      act.msg = "Positions closed. Check the stop/target orders.";
    } else {
      act.status = "unknown";
      act.msg = TP_RECONCILE_CLOSE_ALL_MSG;
    }
    log("trade close_all: " + (act.accountName || "SIM") + " reconcile -> " + act.status);
  }
}

/** Same clientOrderId again for an action: final -> return it; else reconcile once. Never sends again. */
async function duplicateActionReply(env, st, now, doc, existing, opts, log) {
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  if (!isFinalAction(existing)) {
    if (e8 && env && env.E8_API_KEY) {
      await resolveActionOnce(e8, existing, now, log);
      if (isFinalAction(existing)) clearWorkingCaches();
    } else {
      existing.status = "unknown";
      existing.msg = existing.msg || "Check E8.";
      existing.updatedAt = now;
    }
    doc.updatedAt = now;
    try {
      await saveTradePanel(env, doc);
    } catch (_) {}
  }
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, action: viewAction(existing), duplicate: true } };
}

async function cancelAction(env, st, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const cid = body.clientOrderId;
  if (!validClientOrderId(cid)) return bad(400, TP_CID_MSG);
  const orderId = body.orderId === null || body.orderId === undefined ? "" : String(body.orderId).trim();
  if (!orderId || orderId.length > 80) return bad(400, "Bad request: orderId is required.");
  const pre = await tradePrecheck(env, now, body, opts, log);
  if (pre.ok !== true) return pre;
  const { doc, acct, e8 } = pre;
  const existing = doc.actions.find((a) => a.clientOrderId === cid);
  if (existing) return duplicateActionReply(env, st, now, doc, existing, opts, log);
  if (doc.attempts.some((a) => a.clientOrderId === cid)) return bad(409, TP_CID_USED_MSG);

  // Pre-check: the order exists, is ours, and is still working. Nothing is sent on a failed check.
  let raw = null;
  try {
    raw = rawOrder(await e8("e8_order_get", { orderId }, { timeoutMs: TP_ASSET_TIMEOUT_MS }));
  } catch (_) {
    return bad(502, "Could not check the order. Nothing was cancelled. Try again.");
  }
  const ord = raw ? normWorkingOrder(raw, "") : null;
  if (!ord) return bad(409, "Order not found. Nothing was cancelled.");
  if (ord.accountId && ord.accountId !== acct.id) return bad(409, "Order belongs to another account. Nothing was cancelled.");
  if (ord.status !== "PENDING" && ord.status !== "VALIDATED") {
    return bad(409, "Order is no longer working (" + (ord.status || "UNKNOWN") + "). Nothing was cancelled.");
  }

  const act = newAction(cid, now, acct, "cancel", {
    orderId: ord.id || orderId,
    symbol: ord.symbol,
    side: ord.side,
    lots: ord.amount,
    orderType: ord.orderType,
    price: ord.price,
  });
  pushAction(doc, act);
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {
    return bad(502, "Could not save the cancel request. Nothing was cancelled.");
  }
  const head = cancelHead(act);
  const refTxt = " order " + id8(act.orderId);
  log("trade cancel: " + head + refTxt + " client " + cid + " -> sending");

  // ONE cancel call. No retry, ever.
  let writeErr = null;
  try {
    await e8("e8_order_cancel", { orderId: act.orderId }, { timeoutMs: TP_ORDER_TIMEOUT_MS });
  } catch (e) {
    writeErr = e;
  }
  act.updatedAt = now;
  if (writeErr && classifyE8Error(writeErr) === "rejected") {
    act.status = "rejected";
    act.msg = (cleanE8Msg(writeErr) || "E8 refused the cancel.").slice(0, 240);
  } else {
    // Verify once (or check whether a timed-out cancel landed anyway).
    const out = cancelOutcomeFromRow(await orderGetRow(e8, act.orderId));
    act.status = out.status;
    act.msg = out.msg;
  }
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {}
  clearWorkingCaches();
  log(
    "trade cancel: " + head + refTxt + " -> " +
      (act.status === "done" ? "cancelled" : act.status === "rejected" ? "rejected: " + act.msg : "unknown (client " + cid + ")")
  );
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, action: viewAction(act), duplicate: false } };
}

async function closeAction(env, st, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const cid = body.clientOrderId;
  if (!validClientOrderId(cid)) return bad(400, TP_CID_MSG);
  const symbol = upper(body.symbol);
  if (!/^[A-Z0-9.]{2,20}$/.test(symbol)) return bad(400, "Bad request: symbol is required.");
  const pre = await tradePrecheck(env, now, body, opts, log);
  if (pre.ok !== true) return pre;
  const { doc, acct, e8 } = pre;
  const existing = doc.actions.find((a) => a.clientOrderId === cid);
  if (existing) return duplicateActionReply(env, st, now, doc, existing, opts, log);
  if (doc.attempts.some((a) => a.clientOrderId === cid)) return bad(409, TP_CID_USED_MSG);

  // Fresh positions: the symbol must be open.
  const posRes = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
  if (!posRes.ok) return bad(502, "Could not check open positions. Nothing was closed. Try again.");
  const pos = posRes.positions.find((p) => p.symbol === symbol);
  if (!pos) return bad(409, "No open position for " + symbol + ".");
  // Protective (stop-loss / take-profit) orders tied to the symbol; failures tolerated.
  const wo = await fetchWorkingOrders(e8, acct.id, { symbol, timeoutMs: TP_VIEW_TIMEOUT_MS });
  const protectIds = (wo.ok ? wo.orders : []).filter((o) => isProtectiveOrder(o, symbol) && o.id).map((o) => o.id);

  const act = newAction(cid, now, acct, "close", { symbol, side: pos.side, lots: pos.lots, protectIds });
  pushAction(doc, act);
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {
    return bad(502, "Could not save the close request. Nothing was closed.");
  }
  const head = closeHead(act);
  log("trade close: " + head + " -> sending " + protectTxt(protectIds.length));

  // ONE close call. No retry, ever.
  let writeErr = null;
  try {
    await e8("e8_position_close", { accountId: acct.id, symbol }, { timeoutMs: TP_ORDER_TIMEOUT_MS });
  } catch (e) {
    writeErr = e;
  }
  act.updatedAt = now;
  if (writeErr && classifyE8Error(writeErr) === "rejected") {
    act.status = "rejected";
    act.msg = (cleanE8Msg(writeErr) || "E8 refused the close.").slice(0, 240);
  } else {
    // Verify once with a fresh positions list.
    const vr = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
    const still = vr.positions.some((p) => p.symbol === symbol);
    if (vr.ok && !still) {
      act.status = "done";
    } else {
      act.status = "unknown";
      act.msg = TP_UNKNOWN_CLOSE_MSG;
    }
  }
  let okN = 0;
  if (act.status === "done") {
    const pr = await cancelProtective(e8, act.protectIds);
    okN = pr.okN;
    act.msg = closedMsg("Position closed.", act.protectIds.length, pr.okN, pr.failMsg);
  }
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {}
  clearWorkingCaches();
  log(
    "trade close: " + head + " -> " +
      (act.status === "done" ? "closed" + cancelledSuffix(act.protectIds.length, okN)
        : act.status === "rejected" ? "rejected: " + act.msg
          : "unknown (client " + cid + ")")
  );
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, action: viewAction(act), duplicate: false } };
}

async function closeAllAction(env, st, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const cid = body.clientOrderId;
  if (!validClientOrderId(cid)) return bad(400, TP_CID_MSG);
  const pre = await tradePrecheck(env, now, body, opts, log);
  if (pre.ok !== true) return pre;
  const { doc, acct, e8 } = pre;
  const existing = doc.actions.find((a) => a.clientOrderId === cid);
  if (existing) return duplicateActionReply(env, st, now, doc, existing, opts, log);
  if (doc.attempts.some((a) => a.clientOrderId === cid)) return bad(409, TP_CID_USED_MSG);

  const posRes = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
  if (!posRes.ok) return bad(502, "Could not check open positions. Nothing was closed. Try again.");
  const positions = posRes.positions;
  if (!positions.length) return bad(409, "No open positions.");
  const syms = positions.map((p) => p.symbol);
  const wo = await fetchWorkingOrders(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
  const protectIds = [];
  for (const o of (wo.ok ? wo.orders : [])) {
    if (syms.indexOf(o.symbol) >= 0 && isProtectiveOrder(o, o.symbol) && o.id && protectIds.indexOf(o.id) < 0) protectIds.push(o.id);
  }
  const count = positions.length;
  const posTxt = count + " position" + (count === 1 ? "" : "s");
  // close_all stores the position count in `lots` (viewAction has no positionCount field).
  const act = newAction(cid, now, acct, "close_all", { lots: count, protectIds });
  pushAction(doc, act);
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {
    return bad(502, "Could not save the close request. Nothing was closed.");
  }
  log("trade close_all: " + acct.name + " " + posTxt + " -> sending " + protectTxt(protectIds.length));

  // ONE close-all call. No retry, ever.
  let writeErr = null;
  try {
    await e8("e8_positions_close_all", { accountId: acct.id }, { timeoutMs: TP_ORDER_TIMEOUT_MS });
  } catch (e) {
    writeErr = e;
  }
  act.updatedAt = now;
  if (writeErr && classifyE8Error(writeErr) === "rejected") {
    act.status = "rejected";
    act.msg = (cleanE8Msg(writeErr) || "E8 refused the close.").slice(0, 240);
  } else {
    const vr = await fetchPositions(e8, acct.id, { timeoutMs: TP_VIEW_TIMEOUT_MS });
    if (vr.ok && vr.positions.length === 0) {
      act.status = "done";
    } else {
      act.status = "unknown";
      act.msg = TP_UNKNOWN_CLOSE_MSG;
    }
  }
  let okN = 0;
  if (act.status === "done") {
    const pr = await cancelProtective(e8, act.protectIds);
    okN = pr.okN;
    act.msg = closedMsg("Closed " + posTxt + ".", act.protectIds.length, pr.okN, pr.failMsg);
  }
  doc.updatedAt = now;
  try {
    await saveTradePanel(env, doc);
  } catch (_) {}
  clearWorkingCaches();
  log(
    "trade close_all: " + acct.name + " " + posTxt + " -> " +
      (act.status === "done" ? "closed" + cancelledSuffix(act.protectIds.length, okN)
        : act.status === "rejected" ? "rejected: " + act.msg
          : "unknown (client " + cid + ")")
  );
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, action: viewAction(act), duplicate: false } };
}

// ---------- reconcile action ----------

async function reconcileAction(env, st, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const e8 = typeof opts.e8 === "function" ? opts.e8 : null;
  const cid = typeof body.clientOrderId === "string" ? body.clientOrderId : "";
  if (!cid) return bad(400, 'Bad request: send { action: "reconcile", clientOrderId }.');
  if (orderBusy) return bad(409, TP_BUSY_MSG);
  const doc = await readTradePanel(env);
  const att = doc.attempts.find((a) => a.clientOrderId === cid);
  if (att) {
    if (!isFinalAttempt(att)) {
      if (!e8 || !env || !env.E8_API_KEY) return bad(502, "E8 is not ready on the phone server.");
      const lk = await lookupAndApply(e8, att, now);
      if (!isFinalAttempt(att)) {
        att.status = "unknown";
        att.msg = lk.lookupOk ? TP_NOT_FOUND_MSG : TP_UNKNOWN_MSG;
        att.updatedAt = now;
      }
      doc.updatedAt = now;
      try {
        await saveTradePanel(env, doc);
      } catch (e) {
        return bad(502, "Could not save the order status: " + cleanE8Msg(e));
      }
      log(
        "trade order: " + (att.accountName || "SIM") + " " + att.symbol + " " + att.side + " " + fmtLots(att.lots || 0) +
          " reconcile -> " + att.status + (att.orderId ? " " + att.orderId.slice(0, 8) : "")
      );
    }
    const view = await tradePanelView(env, st, now, { ...opts, doc });
    return { status: 200, body: { ...view, attempt: viewAttempt(att) } };
  }
  const act = doc.actions.find((a) => a.clientOrderId === cid);
  if (!act) return bad(404, "No order attempt with that id.");
  if (!isFinalAction(act)) {
    if (!e8 || !env || !env.E8_API_KEY) return bad(502, "E8 is not ready on the phone server.");
    await resolveActionOnce(e8, act, now, log);
    if (isFinalAction(act)) clearWorkingCaches();
    doc.updatedAt = now;
    try {
      await saveTradePanel(env, doc);
    } catch (e) {
      return bad(502, "Could not save the order status: " + cleanE8Msg(e));
    }
  }
  const view = await tradePanelView(env, st, now, { ...opts, doc });
  return { status: 200, body: { ...view, action: viewAction(act) } };
}

// ---------- POST /api/trade-panel ----------

let orderBusy = false; // one order / cancel / close / close_all POST at a time in this server process

export async function tradePanelPost(env, st, now, body, opts = {}) {
  if (!isObj(body)) return bad(400, TP_BAD_BODY_MSG);
  const action = typeof body.action === "string" ? body.action : "";
  if (action === "arm") {
    const doc = await readTradePanel(env);
    const r = await applyArm(env, now, doc, body, opts);
    if (r.status !== 200) return r;
    const view = await tradePanelView(env, st, now, { ...opts, doc: r.doc });
    return { status: 200, body: { ...view, ok: true } };
  }
  if (action === "reconcile") return reconcileAction(env, st, now, body, opts);
  const fn = action === "order" ? orderAction : action === "cancel" ? cancelAction : action === "close" ? closeAction : action === "close_all" ? closeAllAction : null;
  if (!fn) return bad(400, TP_BAD_BODY_MSG);
  if (orderBusy) return bad(409, TP_BUSY_MSG);
  orderBusy = true;
  try {
    return await fn(env, st, now, body, opts);
  } finally {
    orderBusy = false;
  }
}
