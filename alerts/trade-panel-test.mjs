// Local tests for the AI Desk TRADE panel (trade_panel.mjs + worker route
// /api/trade-panel + e8Call error classes). Fake E8, fake ticks, fake KV: no
// network and no order. Run: node alerts/trade-panel-test.mjs
import worker, { e8Call } from "./worker.mjs";
import { createApp } from "./phone_server.mjs";
import {
  TRADE_PANEL_KEY,
  TP_OFF_MSG,
  TP_BUSY_MSG,
  TP_ACCOUNT_CHANGED_MSG,
  TP_NO_ACCOUNT_MSG,
  TP_SIM_MSG,
  TP_ORDER_TYPE_MSG,
  TP_ORDER_PRICE_MSG,
  TP_CID_USED_MSG,
  TP_ACTIONS_MAX,
  TP_VIEW_ACTIONS,
  TP_ORDERS_CACHE_MS,
  lotsError,
  validClientOrderId,
  parseOptPrice,
  parseLimits,
  limitsGate,
  parseAsset,
  extractOrder,
  listOrders,
  listPositions,
  mapOrderStatus,
  classifyE8Error,
  normOrderType,
  orderKind,
  isProtectiveOrder,
  normWorkingOrder,
  normPositionRow,
  normAction,
  normTradePanel,
  viewAttempt,
  viewAction,
  viewWorkingOrder,
  clearTradePanelCache,
  tradePanelView,
  tradePanelPost,
  openPositionsView,
  chartOrdersView,
  etDayStartSec,
} from "./trade_panel.mjs";
import { KILL_MSG } from "./kill_switch.mjs";
import { checkDeskTap, deskTapLabel, addDeskTap } from "./ai_desk.mjs";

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
const realFetch = globalThis.fetch;

// ------------------------------------------------------------------ fixtures
const NOW = Math.floor(Date.UTC(2026, 11, 27, 16, 0, 0) / 1000);
const NOW_MS = NOW * 1000;
const WATCH = ["BTCUSD", "GBPUSD", "NSDQ"];
const SIM_ID = "2c8a";
const SIM_NAME = "SIM-MXVC10Y1F1FC";
const CID = "btmm-m4z1ab-7f3c";
const CID2 = "btmm-m4z1ac-11aa";

function fakeKV() {
  const m = new Map();
  return {
    map: m,
    failPut: null,
    async get(k, type) {
      const v = m.has(k) ? m.get(k) : null;
      if (v === null || v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) {
      if (this.failPut && this.failPut(k, String(v)) === true) throw new Error("kv write failed");
      m.set(k, String(v));
    },
    async delete(k) { m.delete(k); },
  };
}

function mkSt(ticks = true, extra = {}) {
  const symbols = {
    BTCUSD: { e8: "BTCUSD", name: "BTCUSD", pip: 1, prec: 2, price: 49946.82 },
    GBPUSD: { e8: "GBPUSD", name: "GBPUSD", pip: 0.0001, prec: 5, price: 1.26702 },
    NSDQ: { e8: "NSDQ", name: "NSDQ", pip: 1, prec: 2, price: 25000 },
  };
  return Object.assign(
    {
      selected: WATCH.slice(),
      symbols,
      h1charts: null,
      ticks: ticks ? { ts: NOW - 30, q: { BTCUSD: { bid: 49946.82, ask: 49951.2 }, GBPUSD: { bid: 1.26702, ask: 1.26734 }, NSDQ: { bid: 25000, ask: 25002 } } } : null,
    },
    extra
  );
}

function tpState(accountName = SIM_NAME, accountId = SIM_ID) {
  return {
    v: 1,
    activeAccountId: accountId,
    accounts: [{ id: accountId, name: accountName, status: "ACTIVE" }],
    accountsAt: NOW,
    tps: [50, 375, 250],
    auto: { lastAt: NOW - 120, lastOk: true, lastErr: null, calls: 4 },
    perAccount: {
      [accountId]: {
        id: accountId,
        name: accountName,
        base: 500000,
        since: NOW - 3600,
        closed: [],
        snap: { at: NOW - 120, balance: 199124.78, equity: 199124.78, currency: "", open: [], openPnl: 0, openCount: 0 },
      },
    },
    updatedAt: NOW - 120,
  };
}

function mkEnv({ doc = null, tp = tpState(), kill = null, key = "test-key", extraKv = {}, state = null } = {}) {
  const kv = fakeKV();
  if (doc) kv.map.set(TRADE_PANEL_KEY, JSON.stringify(doc));
  if (tp) kv.map.set("tradePlan", JSON.stringify(tp));
  if (kill) kv.map.set("kill_switch", JSON.stringify(kill));
  if (state) kv.map.set("state", JSON.stringify(state));
  for (const k of Object.keys(extraKv)) kv.map.set(k, JSON.stringify(extraKv[k]));
  const env = { ALERTS: kv, UI_KEY: "ui-key-test" };
  if (key) env.E8_API_KEY = key;
  return env;
}

function docEnabled(extra = {}) {
  return Object.assign({ v: 1, enabled: true, updatedAt: NOW - 60, attempts: [] }, extra);
}

const LIMITS = {
  accountId: "2c8a3632-0d75-4c71-a952-797a3054561d",
  status: "ACTIVE",
  balance: 199124.7799,
  equity: 199124.7799,
  limits: { maxDailyLossPct: 4, maxTotalLossPct: 6, profitTargetPct: 6, marginStopOutPct: 100 },
  room: { dailyPct: 4, totalPct: 5.562389949999997 },
  breached: { daily: false, total: false, margin: false },
  positionsCount: 0,
};
const ASSET_OPEN = { symbol: "BTCUSD", class: "futures", minSize: 0.01, sizePrecision: 2, pricePrecision: 2, tickSize: 0.01, lastPrice: 50094.2, isMarketOpen: true, nextOpenLabel: null };
const ASSET_CLOSED = { symbol: "GBPUSD", class: "forex", minSize: 0.01, sizePrecision: 2, pricePrecision: 5, tickSize: 0.00001, lastPrice: 0, isMarketOpen: false, nextOpenLabel: "Opens Mon 00:05 EET" };
const PLACE_OK = { order: { id: "864b9223-aaaa-bbbb-cccc-1234567890ab", status: "FILLED", fillPrice: 49951.2, clientOrderId: CID } };

function mkTicks(d = { bid: 49946.82, ask: 49951.2 }) {
  return async (symbol) => (symbol === "BTCUSD" ? { ok: true, bid: d.bid, ask: d.ask } : { ok: true, bid: 1.26702, ask: 1.26734 });
}

function mkE8(over = {}) {
  const calls = [];
  const e8 = async (tool, args, opts) => {
    calls.push({ tool, args, timeoutMs: opts && opts.timeoutMs });
    if (Object.prototype.hasOwnProperty.call(over, tool)) {
      const h = over[tool];
      if (typeof h === "function") return h(args, opts, calls);
      if (h instanceof Error) throw h;
      return h;
    }
    if (tool === "e8_account_limits") return LIMITS;
    if (tool === "e8_trade_asset_get") return args.symbol === "BTCUSD" ? ASSET_OPEN : ASSET_CLOSED;
    if (tool === "e8_orders_list") return { orders: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
    if (tool === "e8_positions_list") return { positions: [] };
    if (tool === "e8_order_place") return PLACE_OK;
    if (tool === "e8_order_get") return { order: PLACE_OK.order };
    throw new Error("unexpected tool " + tool);
  };
  e8.calls = calls;
  return e8;
}

function orderBody(over = {}) {
  return Object.assign(
    { action: "order", clientOrderId: CID, accountName: SIM_NAME, symbol: "BTCUSD", side: "BUY", lots: 0.1, sl: null, tp: null },
    over
  );
}

function makeOne(over = {}) {
  clearTradePanelCache();
  const env = mkEnv({ doc: docEnabled(), state: mkSt(), ...(over.env || {}) });
  const e8 = mkE8(over.e8 || {});
  const logs = [];
  const st = over.st || mkSt();
  return { env, e8, logs, st, opts: { e8, log: (m) => logs.push(m), nowMs: NOW_MS, fetchTicks: over.fetchTicks || mkTicks() } };
}

function e8Err(message, props = {}) {
  const e = new Error(message);
  Object.assign(e, props);
  return e;
}

// e8_orders_list calls that are NOT the view's working-orders fetch (no status filter).
function histCalls(t) {
  return t.e8.calls.filter((c) => c.tool === "e8_orders_list" && !c.args.status).length;
}
// E8 write calls (place / cancel / close / close_all) in call order, as tool names.
function writeCalls(t) {
  return t.e8.calls.filter((c) => ["e8_order_place", "e8_order_cancel", "e8_position_close", "e8_positions_close_all"].indexOf(c.tool) >= 0).map((c) => c.tool);
}
// E8 read calls of one tool, in call order, with args.
function callsOf(t, tool) {
  return t.e8.calls.filter((c) => c.tool === tool);
}
const SL_ID = "295db8ad-1111-2222-3333-444455556666";
const TP_ID = "77778888-aaaa-bbbb-cccc-ddddeeeeffff";
const SL_CID = "sl-" + SIM_ID + "-BTCUSD:" + SL_ID;
const TP_CID = "tp-" + SIM_ID + "-BTCUSD:" + TP_ID;
function slRow(over = {}) {
  return Object.assign({ id: SL_ID, symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, limitPrice: 50400, status: "VALIDATED", clientOrderId: SL_CID, createdAt: NOW - 500 }, over);
}
function tpRow(over = {}) {
  return Object.assign({ id: TP_ID, symbol: "BTCUSD", side: "SELL", orderType: "LIMIT", amount: 0.2, limitPrice: 47000, status: "VALIDATED", clientOrderId: TP_CID, createdAt: NOW - 400 }, over);
}
function posRow(over = {}) {
  return Object.assign({ symbol: "BTCUSD", side: "short", size: 0.2, entryPrice: 50128.71, markPrice: 48394.95, unrealizedPnl: 346.75, margin: 1002.57, leverage: 5 }, over);
}
function actDone(over = {}) {
  return Object.assign({ clientOrderId: CID2, at: NOW - 30, accountId: SIM_ID, accountName: SIM_NAME, kind: "cancel", orderId: SL_ID, symbol: "BTCUSD", side: "BUY", lots: 0.2, orderType: "stop", price: 50400, status: "done", msg: "Order cancelled.", protectIds: [], updatedAt: NOW - 20 }, over);
}

// ------------------------------------------------------------------ 1. pure helpers
{
  eq("constants: off msg + busy msg", [TP_OFF_MSG, TP_BUSY_MSG, TP_ACCOUNT_CHANGED_MSG, TP_NO_ACCOUNT_MSG, TP_SIM_MSG], [
    "Trading is OFF. Tap OFF to turn it on.",
    "Another trade action is being sent. Wait.",
    "Active account changed. Check the ticket again.",
    "No active account in Trade Plan.",
    "SIM only in this build.",
  ]);
  const LM = "Lots must be 0.01 to 5.00 (2 decimals).";
  eq("lots: valid values", [lotsError(0.01), lotsError(0.1), lotsError(0.15), lotsError(1), lotsError(5), lotsError(4.99)], [null, null, null, null, null, null]);
  eq("lots: invalid values", [lotsError(0), lotsError(5.01), lotsError(0.015), lotsError(-1), lotsError(NaN), lotsError(null), lotsError("0.1")], [LM, LM, LM, LM, LM, LM, LM]);
  ok("clientOrderId: valid btmm ids", validClientOrderId(CID) && validClientOrderId(CID2) && validClientOrderId("btmm-12345678"));
  ok("clientOrderId: bad format", !validClientOrderId("btmm-x") && !validClientOrderId("BTC-12345678") && !validClientOrderId("btmm-M4Z1AB-7F3C") && !validClientOrderId("btmm-abc_def") && !validClientOrderId("btmm-" + "a".repeat(60)) && !validClientOrderId(null));
  ok("clientOrderId: reserved prefixes refused", ["liq-12345678", "tp-12345678", "sl-12345678", "auto-close-12345678"].every((x) => !validClientOrderId(x) && !validClientOrderId(x)));
  eq("opt price: OFF / number / bad", [parseOptPrice(null), parseOptPrice(undefined), parseOptPrice(""), parseOptPrice(49000), parseOptPrice("49000.5"), parseOptPrice(0), parseOptPrice(-2), parseOptPrice("abc")], [
    { ok: true, value: null }, { ok: true, value: null }, { ok: true, value: null }, { ok: true, value: 49000 }, { ok: true, value: 49000.5 }, { ok: false, value: null }, { ok: false, value: null }, { ok: false, value: null },
  ]);
  const lim = parseLimits(LIMITS);
  eq("parseLimits: live shape", lim, { status: "ACTIVE", balance: 199124.7799, equity: 199124.7799, dailyRoomPct: 4, totalRoomPct: 5.562389949999997, maxDailyLossPct: 4, maxTotalLossPct: 6, breached: false, positionsCount: 0 });
  eq("limitsGate: active + room 4 = ok", limitsGate(lim), { ok: true });
  ok("limitsGate: not ACTIVE", limitsGate({ ...lim, status: "BREACHED" }).ok === false && /not ACTIVE/.test(limitsGate({ ...lim, status: "BREACHED" }).error));
  ok("limitsGate: breached", limitsGate({ ...lim, breached: true }).error === "Account limits breached.");
  ok("limitsGate: room missing = fail closed", limitsGate({ ...lim, dailyRoomPct: null }).error === "Daily loss room is not available from E8.");
  ok("limitsGate: room 1.2 low", limitsGate({ ...lim, dailyRoomPct: 1.2 }).error === "Daily loss room is low: 1.20% left (need 2.00%).");
  ok("limitsGate: room 2.00 passes", limitsGate({ ...lim, dailyRoomPct: 2 }).ok === true);
  eq("parseAsset: live open", parseAsset(ASSET_OPEN), { symbol: "BTCUSD", cls: "futures", marketOpen: true, nextOpenLabel: null, minSize: 0.01, sizePrecision: 2, pricePrecision: 2, tickSize: 0.01, lastPrice: 50094.2 });
  ok("parseAsset: closed + nextOpenLabel", parseAsset(ASSET_CLOSED).marketOpen === false && parseAsset(ASSET_CLOSED).nextOpenLabel === "Opens Mon 00:05 EET");
  ok("mapOrderStatus: filled / accepted / rejected / unknown", mapOrderStatus("FILLED") === "filled" && mapOrderStatus("SETTLED") === "filled" && mapOrderStatus("MATCHING") === "accepted" && mapOrderStatus("PENDING") === "accepted" && mapOrderStatus("REJECTED") === "rejected" && mapOrderStatus("FAILED") === "rejected" && mapOrderStatus("WEIRD") === "");
  eq("listOrders + extractOrder: revision order row", extractOrder({ orders: [{ id: "864b9223-7", status: "FILLED", executedPrice: "49951.2", reason: "" }], pagination: {} }), { id: "864b9223-7", status: "FILLED", fillPrice: 49951.2, msg: "", clientOrderId: "" });
  ok("extractOrder: top level + order wrapper + empty", extractOrder({ id: "o1", status: "MATCHING" }).status === "MATCHING" && extractOrder({ order: { orderId: "o2", status: "REJECTED", reason: "no funds" } }).msg === "no funds" && extractOrder({}) === null && listOrders({ orders: [1, 2] }).length === 2);
  ok("classifyE8Error: definite", classifyE8Error(e8Err("e8_order_place: Market closed")) === "rejected" && classifyE8Error(e8Err("x", { errKind: "http", httpStatus: 429 })) === "rejected" && classifyE8Error(e8Err("x", { errKind: "http", httpStatus: 403 })) === "rejected" && classifyE8Error(e8Err("e8_order_place: Insufficient permissions", { errKind: "result" })) === "rejected" && classifyE8Error(e8Err("invalid volume")) === "rejected");
  ok("classifyE8Error: unknown", classifyE8Error(e8Err("x", { errKind: "timeout", unknownOutcome: true })) === "unknown" && classifyE8Error(e8Err("x", { errKind: "network" })) === "unknown" && classifyE8Error(e8Err("x", { errKind: "http", httpStatus: 500, unknownOutcome: true })) === "unknown" && classifyE8Error(e8Err("x", { errKind: "http", httpStatus: 408, unknownOutcome: true })) === "unknown" && classifyE8Error(e8Err("boom")) === "unknown" && classifyE8Error(null) === "unknown");
}

// ------------------------------------------------------------------ 2. view
{
  clearTradePanelCache();
  const env = mkEnv({ doc: { v: 1, enabled: true, updatedAt: NOW - 10, attempts: [] }, state: mkSt() });
  const e8 = mkE8();
  const logs = [];
  const v = await tradePanelView(env, mkSt(), NOW, { e8, log: (m) => logs.push(m), nowMs: NOW_MS });
  eq("view: ok v1 simOnly enabled, kill on, reason null (armed)", [v.ok, v.v, v.simOnly, v.enabled, v.killOff, v.reason], [true, 1, true, true, false, null]);
  eq("view: active SIM account", [v.account, v.limits], [{ name: SIM_NAME, kind: "SIM", status: "ACTIVE", balance: 199124.7799, equity: 199124.7799, currency: "" }, { dailyRoomPct: 4, totalRoomPct: 5.562389949999997, maxDailyLossPct: 4, maxTotalLossPct: 6, breached: false, positionsCount: 0, minLots: 0.01, maxLots: 5, minDailyRoomPct: 2 }]);
  eq("view: watch rows (quotes fresh, open state from assets)", v.watch.map((w) => [w.e8, w.bid, w.ask, w.live, w.marketOpen, w.nextOpenLabel]), [
    ["BTCUSD", 49946.82, 49951.2, true, true, null],
    ["GBPUSD", 1.26702, 1.26734, true, false, "Opens Mon 00:05 EET"],
    ["NSDQ", 25000, 25002, true, false, "Opens Mon 00:05 EET"],
  ]);
  eq("view: E8 calls = limits, working orders x2, positions, 3 assets", e8.calls.map((c) => c.tool), ["e8_account_limits", "e8_orders_list", "e8_orders_list", "e8_positions_list", "e8_trade_asset_get", "e8_trade_asset_get", "e8_trade_asset_get"]);
  eq("view: working orders + positions list calls use PENDING / VALIDATED and pageSize 100", [e8.calls[1].args, e8.calls[2].args, e8.calls[3].args], [{ accountId: SIM_ID, status: "PENDING", page: 1, pageSize: 100 }, { accountId: SIM_ID, status: "VALIDATED", page: 1, pageSize: 100 }, { accountId: SIM_ID }]);
  // second view 5 s later: caches hit (no E8 calls)
  e8.calls.length = 0;
  const v2 = await tradePanelView(env, mkSt(), NOW + 5, { e8, nowMs: NOW_MS + 5000 });
  eq("view: 5 s later uses limits + asset caches (0 E8 calls)", [e8.calls.length, v2.watch[0].marketOpen, v2.account.name], [0, true, SIM_NAME]);
  // 20 s later: limits + orders/positions caches expired (15 s), assets still cached (60 s)
  const v3 = await tradePanelView(env, mkSt(), NOW + 20, { e8, nowMs: NOW_MS + 20000 });
  eq("view: 20 s later limits + working orders + positions refreshed, assets still cached", e8.calls.map((c) => c.tool), ["e8_account_limits", "e8_orders_list", "e8_orders_list", "e8_positions_list"]);
  ok("view: timeouts passed to E8 calls", e8.calls.every((c) => c.timeoutMs > 0));

  // stale ticks -> live false, bid/ask null
  clearTradePanelCache();
  const envS = mkEnv({ doc: docEnabled(), state: mkSt(false, { ticks: { ts: NOW - 500, q: { BTCUSD: { bid: 1, ask: 2 } } } }) });
  const vS = await tradePanelView(envS, mkSt(false, { ticks: { ts: NOW - 500, q: { BTCUSD: { bid: 1, ask: 2 } } } }), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view: stale ticks -> live false, bid/ask null", vS.watch.map((w) => [w.live, w.bid, w.ask]), [[false, null, null], [false, null, null], [false, null, null]]);

  // trading OFF reason
  clearTradePanelCache();
  const envOff = mkEnv({ doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] }, state: mkSt() });
  const vOff = await tradePanelView(envOff, mkSt(), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view: trading OFF -> enabled false, reason TP_OFF_MSG", [vOff.enabled, vOff.reason], [false, TP_OFF_MSG]);

  // attempts newest 5, newest first, no accountId
  clearTradePanelCache();
  const many = [];
  for (let i = 0; i < 7; i++) many.push({ clientOrderId: "btmm-attempt-" + i + "-aa", at: NOW - 100 + i, accountId: SIM_ID, accountName: SIM_NAME, symbol: "BTCUSD", side: "BUY", lots: 0.01, sl: null, tp: null, status: "filled", orderId: "id" + i, fillPrice: 50000 + i, e8Status: "FILLED", msg: "", updatedAt: NOW });
  const envA = mkEnv({ doc: { v: 1, enabled: true, updatedAt: NOW, attempts: many }, state: mkSt() });
  const vA = await tradePanelView(envA, mkSt(), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view: attempts = newest 5, newest first, no accountId", [vA.attempts.map((a) => a.clientOrderId), vA.attempts.every((a) => !("accountId" in a))], [["btmm-attempt-6-aa", "btmm-attempt-5-aa", "btmm-attempt-4-aa", "btmm-attempt-3-aa", "btmm-attempt-2-aa"], true]);

  // kill switch OFF auto-disarms and saves
  clearTradePanelCache();
  const envK = mkEnv({ doc: docEnabled(), kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null }, state: mkSt() });
  const logsK = [];
  const vK = await tradePanelView(envK, mkSt(), NOW, { e8: mkE8(), log: (m) => logsK.push(m), nowMs: NOW_MS });
  const savedK = JSON.parse(envK.ALERTS.map.get(TRADE_PANEL_KEY));
  eq("view: kill switch OFF -> disarmed, saved, reason KILL_MSG, log once", [vK.enabled, vK.killOff, vK.reason, savedK.enabled, logsK], [false, true, KILL_MSG, false, ["trade panel: disarmed (kill switch OFF)"]]);
  const logsK2 = [];
  await tradePanelView(envK, mkSt(), NOW + 10, { e8: mkE8(), log: (m) => logsK2.push(m), nowMs: NOW_MS + 10000 });
  eq("view: second look while disarmed logs nothing", logsK2, []);

  // no E8 key -> not ready, no E8 calls
  clearTradePanelCache();
  const envN = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const e8N = mkE8();
  const vN = await tradePanelView(envN, mkSt(), NOW, { e8: e8N, nowMs: NOW_MS });
  eq("view: no E8 key -> account name shown, limits null, reason not ready, 0 E8 calls", [vN.account.name, vN.limits, vN.reason, e8N.calls.length, vN.watch.map((w) => w.marketOpen)], [SIM_NAME, null, "E8 is not ready on the phone server.", 0, [null, null, null]]);

  // limits E8 error -> reason
  clearTradePanelCache();
  const envE = mkEnv({ doc: docEnabled(), state: mkSt() });
  const e8E = mkE8({ e8_account_limits: e8Err("e8_account_limits: boom") });
  const vE = await tradePanelView(envE, mkSt(), NOW, { e8: e8E, nowMs: NOW_MS });
  eq("view: limits E8 error -> limits null + reason", [vE.limits, vE.account.name, vE.reason], [null, SIM_NAME, "E8 limits failed: boom"]);

  // asset error -> marketOpen null
  clearTradePanelCache();
  const envAs = mkEnv({ doc: docEnabled(), state: mkSt() });
  const e8As = mkE8({ e8_trade_asset_get: e8Err("asset down") });
  const vAs = await tradePanelView(envAs, mkSt(), NOW, { e8: e8As, nowMs: NOW_MS });
  eq("view: asset error -> marketOpen null (disabled for that pair)", vAs.watch.map((w) => w.marketOpen), [null, null, null]);

  // low room / live account / no account reasons
  clearTradePanelCache();
  const envLow = mkEnv({ doc: docEnabled(), state: mkSt() });
  const vLow = await tradePanelView(envLow, mkSt(), NOW, { e8: mkE8({ e8_account_limits: { ...LIMITS, room: { dailyPct: 1.2, totalPct: 4 } } }), nowMs: NOW_MS });
  eq("view: low daily room reason", vLow.reason, "Daily loss room is low: 1.20% left (need 2.00%).");
  clearTradePanelCache();
  const envLive = mkEnv({ doc: docEnabled(), tp: tpState("LIVE-12345678", "live1"), state: mkSt() });
  const vLive = await tradePanelView(envLive, mkSt(), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view: live account -> SIM only, account null", [vLive.account, vLive.reason], [null, TP_SIM_MSG]);
  clearTradePanelCache();
  const envNo = mkEnv({ doc: docEnabled(), tp: { ...tpState(), activeAccountId: null }, state: mkSt() });
  const vNo = await tradePanelView(envNo, mkSt(), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view: no active account -> reason", [vNo.account, vNo.reason], [null, TP_NO_ACCOUNT_MSG]);
}

// ------------------------------------------------------------------ 3. arm
async function runArm(over = {}, body = { action: "arm", on: true }) {
  const t = makeOne(over);
  const r = await tradePanelPost(t.env, t.st, NOW, body, t.opts);
  return { r, t };
}
{
  let { r, t } = await runArm({ env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] } } });
  let saved = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY));
  eq("arm ON: 200, enabled in view + saved doc, log, no order call", [r.status, r.body.ok, r.body.enabled, saved.enabled, t.logs, t.e8.calls.some((c) => c.tool === "e8_order_place")], [200, true, true, true, ["trade panel: arm ON for " + SIM_NAME], false]);
  eq("arm ON: fresh limits calls use explicit accountId", t.e8.calls.filter((c) => c.tool === "e8_account_limits").map((c) => c.args), [{ accountId: SIM_ID }, { accountId: SIM_ID }]);
  ({ r, t } = await runArm({ env: { doc: docEnabled(), kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null }, state: mkSt() } }, { action: "arm", on: false }));
  saved = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY));
  eq("arm OFF: always allowed (even kill OFF), saved false, log", [r.status, r.body.enabled, r.body.killOff, saved.enabled, t.logs], [200, false, true, false, ["trade panel: arm OFF"]]);
  ({ r, t } = await runArm({ env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] }, kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null }, state: mkSt() } }));
  eq("arm ON with kill switch OFF -> 409 KILL_MSG, no E8 calls", [r.status, r.body.error, t.e8.calls.length], [409, KILL_MSG, 0]);
  ({ r, t } = await runArm({ env: { key: null } }));
  eq("arm ON without E8 key -> 502", [r.status, r.body.error], [502, "E8 is not ready on the phone server."]);
  ({ r, t } = await runArm({ env: { key: null } }, { action: "arm", on: false }));
  eq("arm OFF without E8 key still works", [r.status, r.body.ok], [200, true]);
  ({ r, t } = await runArm({ env: { tp: tpState("LIVE-99999999", "live1") } }));
  eq("arm ON live account -> 409 SIM only", [r.status, r.body.error, t.e8.calls.length], [409, TP_SIM_MSG, 0]);
  ({ r, t } = await runArm({ env: { tp: { ...tpState(), activeAccountId: null } } }));
  eq("arm ON no active account -> 409", [r.status, r.body.error], [409, TP_NO_ACCOUNT_MSG]);
  ({ r, t } = await runArm({ e8: { e8_account_limits: { ...LIMITS, breached: { daily: true, total: false, margin: false } } } }));
  eq("arm ON breached -> 409", [r.status, r.body.error], [409, "Account limits breached."]);
  ({ r, t } = await runArm({ e8: { e8_account_limits: { ...LIMITS, room: { dailyPct: 1.2, totalPct: 4 } } } }));
  eq("arm ON low daily room -> 409", [r.status, r.body.error], [409, "Daily loss room is low: 1.20% left (need 2.00%)."]);
  ({ r, t } = await runArm({ e8: { e8_account_limits: { ...LIMITS, room: { dailyPct: null, totalPct: 4 } } } }));
  eq("arm ON missing daily room -> 409 fail closed", [r.status, r.body.error], [409, "Daily loss room is not available from E8."]);
  ({ r, t } = await runArm({}, { action: "arm", on: "yes" }));
  eq("arm bad body -> 400", [r.status, r.body.error], [400, "Bad request: send { action: \"arm\", on: true|false }."]);
  ({ r, t } = await runArm({}, { action: "nope" }));
  eq("bad action -> 400", r.status, 400);
  ({ r, t } = await runArm({}, null));
  eq("null body -> 400", r.status, 400);
  ({ r, t } = await runArm({ env: { tp: null } }));
  eq("arm ON with no Trade Plan state -> 409 no account", [r.status, r.body.error], [409, TP_NO_ACCOUNT_MSG]);
}

// ------------------------------------------------------------------ 4. order gates
async function runOrder(over = {}) {
  const t = makeOne(over);
  const r = await tradePanelPost(t.env, t.st, NOW, orderBody(over.body || {}), t.opts);
  return { r, t, placed: t.e8.calls.some((c) => c.tool === "e8_order_place") };
}
{
  const KILL = { v: 1, off: true, at: NOW, onAt: 0, snapshot: null };
  const cases = [
    ["trading OFF", { env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] } } }, 409, TP_OFF_MSG],
    ["kill switch OFF", { env: { kill: KILL } }, 409, KILL_MSG],
    ["no active account", { env: { tp: { ...tpState(), activeAccountId: null } } }, 409, TP_NO_ACCOUNT_MSG],
    ["live account", { env: { tp: tpState("LIVE-99999999", "live1") } }, 409, TP_SIM_MSG],
    ["account not ACTIVE", { e8: { e8_account_limits: { ...LIMITS, status: "BREACHED" } } }, 409, "Account is not ACTIVE (BREACHED)."],
    ["breached", { e8: { e8_account_limits: { ...LIMITS, breached: { daily: false, total: true, margin: false } } } }, 409, "Account limits breached."],
    ["daily room low", { e8: { e8_account_limits: { ...LIMITS, room: { dailyPct: 1.5, totalPct: 4 } } } }, 409, "Daily loss room is low: 1.50% left (need 2.00%)."],
    ["daily room missing", { e8: { e8_account_limits: { ...LIMITS, room: { dailyPct: null, totalPct: 4 } } } }, 409, "Daily loss room is not available from E8."],
    ["limits call error", { e8: { e8_account_limits: e8Err("e8_account_limits: down") } }, 502, "E8 limits failed: down"],
    ["account name changed", { body: { accountName: "SIM-OTHER0000000" } }, 409, TP_ACCOUNT_CHANGED_MSG],
    ["account name missing", { body: { accountName: undefined } }, 409, TP_ACCOUNT_CHANGED_MSG],
    ["symbol missing", { body: { symbol: "" } }, 400, "Pair is not in the watch list."],
    ["symbol not in watch list", { body: { symbol: "EURUSD" } }, 400, "Pair is not in the watch list."],
    ["HL_ symbol", { body: { symbol: "HL_GBPUSD" } }, 400, "Market orders support Classic Markets symbols only."],
    ["bad side", { body: { side: "HOLD" } }, 400, "Side must be BUY or SELL."],
    ["lots 0", { body: { lots: 0 } }, 400, "Lots must be 0.01 to 5.00 (2 decimals)."],
    ["lots 5.01", { body: { lots: 5.01 } }, 400, "Lots must be 0.01 to 5.00 (2 decimals)."],
    ["lots 0.015", { body: { lots: 0.015 } }, 400, "Lots must be 0.01 to 5.00 (2 decimals)."],
    ["lots missing", { body: { lots: null } }, 400, "Lots must be 0.01 to 5.00 (2 decimals)."],
    ["stop loss not a number", { body: { sl: "abc" } }, 400, "Stop loss must be a number or OFF."],
    ["take profit zero", { body: { tp: 0 } }, 400, "Take profit must be a number or OFF."],
    ["no live quote", { fetchTicks: async () => ({ ok: false, error: "no quote" }) }, 409, "No live quote for BTCUSD. Try again."],
    ["BUY stop loss at ask", { body: { sl: 49951.2 } }, 400, "Stop loss must be below the ask."],
    ["BUY stop loss above ask", { body: { sl: 50000 } }, 400, "Stop loss must be below the ask."],
    ["BUY take profit at ask", { body: { tp: 49951.2 } }, 400, "Take profit must be above the ask."],
    ["BUY take profit below ask", { body: { tp: 49000 } }, 400, "Take profit must be above the ask."],
    ["SELL stop loss at bid", { body: { side: "SELL", sl: 49946.82 } }, 400, "Stop loss must be above the bid."],
    ["SELL stop loss below bid", { body: { side: "SELL", sl: 49000 } }, 400, "Stop loss must be above the bid."],
    ["SELL take profit at bid", { body: { side: "SELL", tp: 49946.82 } }, 400, "Take profit must be below the bid."],
    ["SELL take profit above bid", { body: { side: "SELL", tp: 51000 } }, 400, "Take profit must be below the bid."],
    ["market closed", { body: { symbol: "GBPUSD" } }, 409, "Market closed: Opens Mon 00:05 EET."],
    ["asset check error", { e8: { e8_trade_asset_get: e8Err("asset down") } }, 502, "Could not check the market. No order was placed. Try again."],
    ["bad clientOrderId", { body: { clientOrderId: "btmm-x" } }, 400, undefined],
    ["reserved clientOrderId", { body: { clientOrderId: "tp-12345678" } }, 400, undefined],
    ["no E8 key", { env: { key: null } }, 502, "E8 is not ready on the phone server."],
  ];
  for (const [name, over, status, error] of cases) {
    const { r, placed } = await runOrder(over);
    const em = error === undefined ? (r.status === 400 && typeof r.body.error === "string" && r.body.error.startsWith("Bad request: clientOrderId")) : r.body.error === error;
    eq("gate " + name + " -> " + status + ", no place", [r.status, em, placed, r.body.ok], [status, true, false, false]);
  }
  // kill switch OFF gate also disarms and saves
  let { t, placed } = await runOrder({ env: { kill: KILL } });
  const saved = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY));
  eq("gate kill switch OFF: doc disarmed + saved + logged", [saved.enabled, t.logs], [false, ["trade panel: disarmed (kill switch OFF)"]]);
  // wrong accountName is checked before any E8 call
  ({ t } = await runOrder({ body: { accountName: "SIM-OTHER0000000" } }));
  eq("gate account name changed before E8 calls", t.e8.calls.length, 0);
  // SL / TP valid when on the right side do reach the place call
  ({ t, placed } = await runOrder({ body: { side: "SELL", sl: 50000, tp: 49900 }, fetchTicks: async () => ({ ok: true, bid: 49946.82, ask: 49951.2 }) }));
  eq("gate SELL with SL above bid and TP below bid passes", placed, true);
  ({ t, placed } = await runOrder({ body: { lots: 5 } }));
  eq("gate max lots 5.00 passes", placed, true);
}

// ------------------------------------------------------------------ 5. order success
{
  let { r, t, placed } = await runOrder({});
  const placeCall = t.e8.calls.find((c) => c.tool === "e8_order_place");
  const listCall = t.e8.calls.find((c) => c.tool === "e8_orders_list");
  eq("success: 200, filled attempt, duplicate false", [r.status, r.body.ok, r.body.duplicate, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.fillPrice, r.body.attempt.e8Status, r.body.attempt.symbol, r.body.attempt.side, r.body.attempt.lots, r.body.attempt.accountName], [200, true, false, "filled", "864b9223-aaaa-bbbb-cccc-1234567890ab", 49951.2, "FILLED", "BTCUSD", "BUY", 0.1, SIM_NAME]);
  ok("success: attempt in view has no accountId", r.body.attempt && !("accountId" in r.body.attempt));
  eq("success: exact e8_order_place args (no SL/TP keys, no leverage/slippage/limitPrice)", placeCall.args, { accountId: SIM_ID, symbol: "BTCUSD", side: "buy", type: "market", amount: 0.1, clientOrderId: CID });
  eq("success: place timeout 35 s; history lookup args + 10 s", [placeCall.timeoutMs, listCall.args, listCall.timeoutMs], [35000, { accountId: SIM_ID, symbol: "BTCUSD", page: 1, pageSize: 20 }, 10000]);
  ok("success: order_get confirm after place, place exactly once", t.e8.calls.filter((c) => c.tool === "e8_order_place").length === 1 && t.e8.calls.some((c) => c.tool === "e8_order_get" && c.args.orderId === "864b9223-aaaa-bbbb-cccc-1234567890ab"));
  eq("success: logs placing + outcome", t.logs, ["trade order: " + SIM_NAME + " BTCUSD BUY 0.10 SL off TP off client " + CID + " -> placing", "trade order: " + SIM_NAME + " BTCUSD BUY 0.10 -> filled 864b9223 @ 49951.2"]);
  const saved = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY));
  eq("success: saved doc attempt (full fields)", saved.attempts, [{ clientOrderId: CID, at: NOW, accountId: SIM_ID, accountName: SIM_NAME, symbol: "BTCUSD", side: "BUY", lots: 0.1, sl: null, tp: null, orderType: "market", price: null, status: "filled", orderId: "864b9223-aaaa-bbbb-cccc-1234567890ab", fillPrice: 49951.2, e8Status: "FILLED", msg: "", updatedAt: NOW }]);

  // optional SL / TP passed
  ({ r, t, placed } = await runOrder({ body: { sl: 49000, tp: 51000 } }));
  const pc = t.e8.calls.find((c) => c.tool === "e8_order_place");
  eq("success: SL/TP sent as stopLoss / takeProfit", [pc.args.stopLoss, pc.args.takeProfit, r.body.attempt.sl, r.body.attempt.tp, Object.keys(pc.args).sort()], [49000, 51000, 49000, 51000, ["accountId", "amount", "clientOrderId", "side", "stopLoss", "symbol", "takeProfit", "type"]]);

  // accepted (MATCHING), order_get agrees
  const acc = { order: { id: "acc12345-0000", status: "MATCHING" } };
  ({ r, t, placed } = await runOrder({ e8: { e8_order_place: acc, e8_order_get: acc } }));
  eq("success: E8 MATCHING -> accepted (no fill price)", [r.body.attempt.status, r.body.attempt.e8Status, r.body.attempt.fillPrice, r.body.attempt.orderId], ["accepted", "MATCHING", null, "acc12345-0000"]);
  eq("success: accepted log line", t.logs[1], "trade order: " + SIM_NAME + " BTCUSD BUY 0.10 -> accepted acc12345");

  // order_get failure keeps the place reply
  ({ r, t, placed } = await runOrder({ e8: { e8_order_get: e8Err("get down") } }));
  eq("success: order_get failure keeps FILLED reply", [r.body.attempt.status, r.body.attempt.fillPrice], ["filled", 49951.2]);

  // place reply says REJECTED with reason
  const rej = { order: { id: "rej12345-0000", status: "REJECTED", reason: "Market closed" } };
  ({ r, t, placed } = await runOrder({ e8: { e8_order_place: rej, e8_order_get: e8Err("get down") } }));
  eq("success: place reply REJECTED -> rejected with reason, no reconcile lookup", [r.status, r.body.attempt.status, r.body.attempt.msg, histCalls(t)], [200, "rejected", "Market closed", 1]);

  // place reply has no id -> one reconcile lookup; not found -> unknown
  ({ r, t, placed } = await runOrder({ e8: { e8_order_place: { status: "MATCHING" } } }));
  eq("success: no order id -> unknown + lookup + client id in log", [r.status, r.body.attempt.status, r.body.attempt.msg, histCalls(t), t.e8.calls.filter((c) => c.tool === "e8_order_place").length], [200, "unknown", "E8 accepted the call but returned no order id. Check E8.", 2, 1]);
}

// ------------------------------------------------------------------ 6. duplicate / timing
const TP_UNKNOWN_MSG = "Order status unknown. Check E8 before you try again.";
const TP_NOT_FOUND_MSG = "E8 has no order with that id yet. Check E8 again.";
function att(over = {}) {
  return Object.assign({ clientOrderId: CID, at: NOW - 50, accountId: SIM_ID, accountName: SIM_NAME, symbol: "BTCUSD", side: "BUY", lots: 0.1, sl: null, tp: null, status: "filled", orderId: "oldorder1", fillPrice: 50000, e8Status: "FILLED", msg: "", updatedAt: NOW - 40 }, over);
}
function histRow(over = {}) {
  return Object.assign({ id: "hist0001-0000", symbol: "BTCUSD", side: "BUY", status: "FILLED", amount: "0.05", clientOrderId: CID, executedPrice: "49900.5" }, over);
}
function orderListFn(callsSpec) {
  let n = 0;
  return () => {
    const r = callsSpec[Math.min(n, callsSpec.length - 1)];
    n++;
    return r;
  };
}
{
  // local final duplicate
  let { r, t, placed } = await runOrder({ env: { doc: docEnabled({ attempts: [att()] }) } });
  eq("duplicate local final: 200 duplicate, existing attempt, no place, no history call", [r.status, r.body.duplicate, r.body.attempt.status, r.body.attempt.orderId, placed, histCalls(t) > 0], [200, true, "filled", "oldorder1", false, false]);

  // local unknown -> lookup finds it
  ({ r, t, placed } = await runOrder({ env: { doc: docEnabled({ attempts: [att({ status: "unknown", orderId: "", fillPrice: null, e8Status: "", msg: TP_UNKNOWN_MSG })] }) }, e8: { e8_orders_list: { orders: [histRow()] } } }));
  eq("duplicate local unknown: lookup finds FILLED, saved, no place", [r.status, r.body.duplicate, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.fillPrice, placed, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).attempts[0].status], [200, true, "filled", "hist0001-0000", 49900.5, false, "filled"]);

  // stale placing -> lookup finds nothing -> unknown, no place
  ({ r, t, placed } = await runOrder({ env: { doc: docEnabled({ attempts: [att({ status: "placing", orderId: "", fillPrice: null, e8Status: "", msg: "" })] }) } }));
  eq("duplicate stale placing: unknown + not-found message, no place", [r.status, r.body.duplicate, r.body.attempt.status, r.body.attempt.msg, placed], [200, true, "unknown", TP_NOT_FOUND_MSG, false]);
  eq("duplicate stale placing: lookup uses stored accountId", t.e8.calls.filter((c) => c.tool === "e8_orders_list" && !c.args.status).map((c) => c.args.accountId), [SIM_ID]);

  // same id in E8 history, no local attempt
  ({ r, t, placed } = await runOrder({ e8: { e8_orders_list: { orders: [histRow()] } } }));
  eq("history duplicate: found before place, 200 duplicate, attempt saved, no place", [r.status, r.body.duplicate, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.fillPrice, placed, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).attempts.length, t.logs], [200, true, "filled", "hist0001-0000", 49900.5, false, 1, ["trade order: " + SIM_NAME + " BTCUSD BUY 0.10 -> found in E8 history (filled)"]]);

  // pre-place history lookup fails -> 502, no place
  ({ r, t, placed } = await runOrder({ e8: { e8_orders_list: e8Err("e8_orders_list: down") } }));
  eq("history lookup failure: 502, no place, no attempt saved", [r.status, r.body.error, placed, t.e8.calls.filter((c) => c.tool === "e8_order_place").length], [502, "Could not check open orders. No order was placed. Try again.", false, 0]);

  // timeout -> lookup finds order -> filled; place once
  let ordersFn = orderListFn([{ orders: [] }, { orders: [histRow({ id: "late0001-0000", executedPrice: "49960" })] }]);
  ({ r, t, placed } = await runOrder({ e8: { e8_order_place: e8Err("e8_order_place: timeout after 35000 ms", { errKind: "timeout", unknownOutcome: true }), e8_orders_list: ordersFn } }));
  eq("timeout -> lookup finds FILLED: place once, 2 history calls, filled", [r.status, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.fillPrice, t.e8.calls.filter((c) => c.tool === "e8_order_place").length, histCalls(t), t.logs[1]], [200, "filled", "late0001-0000", 49960, 1, 2, "trade order: " + SIM_NAME + " BTCUSD BUY 0.10 -> filled late0001 @ 49960"]);

  // timeout -> lookup finds nothing -> unknown; place once
  ({ r, t } = await runOrder({ e8: { e8_order_place: e8Err("e8_order_place: timeout after 35000 ms", { errKind: "timeout", unknownOutcome: true }) } }));
  eq("timeout -> no match: unknown, msg, place once, 2 history calls", [r.status, r.body.attempt.status, r.body.attempt.msg, t.e8.calls.filter((c) => c.tool === "e8_order_place").length, histCalls(t), JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).attempts[0].status], [200, "unknown", TP_UNKNOWN_MSG, 1, 2, "unknown"]);
  eq("timeout -> log line with client id", t.logs[1], "trade order: " + SIM_NAME + " BTCUSD BUY 0.10 -> unknown (client " + CID + ")");

  // clear rejection error classes: no reconcile lookup after place
  const errCases = [
    ["rpc market closed", e8Err("e8_order_place: Market closed", { errKind: "rpc" }), "rejected", "Market closed", 1],
    ["result insufficient permissions", e8Err("e8_order_place: Insufficient permissions", { errKind: "result" }), "rejected", "Insufficient permissions", 1],
    ["http 429", e8Err("E8 rate limited (429), retry-after 5", { errKind: "http", httpStatus: 429, unknownOutcome: false }), "rejected", "E8 rate limited (429), retry-after 5", 1],
    ["http 403", e8Err("E8 credential rejected (403)", { errKind: "http", httpStatus: 403, unknownOutcome: false, fatal: true }), "rejected", "E8 credential rejected (403)", 1],
    ["http 500", e8Err("e8_order_place: E8 HTTP 500", { errKind: "http", httpStatus: 500, unknownOutcome: true }), "unknown", TP_UNKNOWN_MSG, 2],
    ["plain unknown error", e8Err("boom"), "unknown", TP_UNKNOWN_MSG, 2],
  ];
  for (const [name, err, wantStatus, wantMsg, wantLists] of errCases) {
    ({ r, t } = await runOrder({ e8: { e8_order_place: err } }));
    eq("place error " + name + " -> " + wantStatus, [r.status, r.body.attempt.status, r.body.attempt.msg, t.e8.calls.filter((c) => c.tool === "e8_order_place").length, histCalls(t)], [200, wantStatus, wantMsg, 1, wantLists]);
  }

  // KV write failure before the place call
  ({ r, t, placed } = await runOrder({}));
}
{
  const t = makeOne();
  t.env.ALERTS.failPut = (k, v) => v.indexOf('"status":"placing"') >= 0;
  const r = await tradePanelPost(t.env, t.st, NOW, orderBody(), t.opts);
  eq("KV placing save fails -> 502, no E8 place call", [r.status, r.body.error, t.e8.calls.some((c) => c.tool === "e8_order_place")], [502, "Could not save the order attempt. No order was placed.", false]);
}
{
  // one order at a time: second order and reconcile are 409 while the first is in flight
  let release;
  const hold = new Promise((res) => { release = res; });
  const t = makeOne({ e8: { e8_order_place: () => hold.then(() => PLACE_OK) } });
  const p1 = tradePanelPost(t.env, t.st, NOW, orderBody(), t.opts);
  await new Promise((res) => setTimeout(res, 25));
  const r2 = await tradePanelPost(t.env, t.st, NOW, orderBody({ clientOrderId: CID2 }), t.opts);
  const r3 = await tradePanelPost(t.env, t.st, NOW, { action: "reconcile", clientOrderId: CID }, t.opts);
  const midDoc = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY));
  release();
  const r1 = await p1;
  eq("in-flight: placing saved first, second order 409, reconcile 409, first finishes once", [midDoc.attempts.map((a) => a.status), r2.status, r2.body.error, r3.status, r3.body.error, r1.status, r1.body.attempt.status, t.e8.calls.filter((c) => c.tool === "e8_order_place").length], [["placing"], 409, TP_BUSY_MSG, 409, TP_BUSY_MSG, 200, "filled", 1]);
  // after the first finishes the busy flag is clear
  const r4 = await tradePanelPost(t.env, t.st, NOW, { action: "reconcile", clientOrderId: CID }, t.opts);
  eq("in-flight: busy flag cleared after first (reconcile final 200)", r4.status, 200);
}

// ------------------------------------------------------------------ 7. reconcile action
{
  const rec = (over = {}, body = { action: "reconcile", clientOrderId: CID }) => {
    const t = makeOne(over);
    return tradePanelPost(t.env, t.st, NOW, body, t.opts).then((r) => ({ r, t }));
  };
  let { r, t } = await rec({ env: { doc: docEnabled() } });
  eq("reconcile missing attempt -> 404", [r.status, r.body.error], [404, "No order attempt with that id."]);
  ({ r, t } = await rec({ env: { doc: docEnabled() } }, { action: "reconcile" }));
  eq("reconcile missing clientOrderId -> 400", r.status, 400);
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [att()] }) } }));
  eq("reconcile final attempt -> 200, no history lookup, no place", [r.status, r.body.attempt.status, histCalls(t) > 0, t.e8.calls.some((c) => c.tool === "e8_order_place")], [200, "filled", false, false]);

  // unknown found, stored accountId used even when the active account is another one
  const oldAcc = att({ accountId: "old-acct-1", status: "unknown", orderId: "", fillPrice: null, e8Status: "", msg: TP_UNKNOWN_MSG });
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [oldAcc] }) }, e8: { e8_orders_list: { orders: [histRow({ id: "rec00001-0000", executedPrice: "49970" })] } } }));
  eq("reconcile unknown found: uses attempt accountId, filled, saved, logged", [r.status, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.fillPrice, t.e8.calls.filter((c) => c.tool === "e8_orders_list" && !c.args.status).map((c) => c.args), t.e8.calls.some((c) => c.tool === "e8_order_place"), t.logs, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).attempts[0].status], [200, "filled", "rec00001-0000", 49970, [{ accountId: "old-acct-1", symbol: "BTCUSD", page: 1, pageSize: 20 }], false, ["trade order: " + SIM_NAME + " BTCUSD BUY 0.10 reconcile -> filled rec00001"], "filled"]);

  // unknown not found -> stays unknown with the check-again message
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [att({ status: "unknown", orderId: "", fillPrice: null, e8Status: "", msg: TP_UNKNOWN_MSG })] }) } }));
  eq("reconcile unknown not found -> unknown + check again message", [r.status, r.body.attempt.status, r.body.attempt.msg, t.logs], [200, "unknown", TP_NOT_FOUND_MSG, ["trade order: " + SIM_NAME + " BTCUSD BUY 0.10 reconcile -> unknown"]]);

  // lookup failure stays unknown
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [att({ status: "unknown", orderId: "", fillPrice: null, e8Status: "", msg: TP_UNKNOWN_MSG })] }) }, e8: { e8_orders_list: e8Err("e8_orders_list: down") } }));
  eq("reconcile lookup failure -> stays unknown + unknown message", [r.status, r.body.attempt.status, r.body.attempt.msg], [200, "unknown", TP_UNKNOWN_MSG]);

  // stale placing row is looked up too
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [att({ status: "placing", orderId: "", fillPrice: null, e8Status: "", msg: "" })] }) }, e8: { e8_orders_list: { orders: [histRow({ id: "stale001-0000", status: "MATCHING", executedPrice: "" })] } } }));
  eq("reconcile stale placing -> accepted", [r.status, r.body.attempt.status, r.body.attempt.orderId, r.body.attempt.e8Status, r.body.attempt.fillPrice], [200, "accepted", "stale001-0000", "MATCHING", null]);

  // no E8 key
  ({ r, t } = await rec({ env: { doc: docEnabled({ attempts: [att({ status: "unknown" })] }), key: null } }));
  eq("reconcile without E8 key -> 502", [r.status, r.body.error], [502, "E8 is not ready on the phone server."]);
}

// ------------------------------------------------------------------ 10. build 2: limit / stop order validation
{
  const cases = [
    ["bad orderType", { orderType: "TRAIL" }, 400, TP_ORDER_TYPE_MSG, false],
    ["orderType not a string", { orderType: 5 }, 400, TP_ORDER_TYPE_MSG, false],
    ["LIMIT without price", { orderType: "LIMIT" }, 400, TP_ORDER_PRICE_MSG, false],
    ["LIMIT price 0", { orderType: "LIMIT", price: 0 }, 400, TP_ORDER_PRICE_MSG, false],
    ["LIMIT price text", { orderType: "LIMIT", price: "abc" }, 400, TP_ORDER_PRICE_MSG, false],
    ["STOP without price", { orderType: "STOP" }, 400, TP_ORDER_PRICE_MSG, false],
    ["LIMIT BUY at ask", { orderType: "LIMIT", price: 49951.2 }, 400, "Limit buy must be below the ask.", false],
    ["LIMIT BUY above ask", { orderType: "LIMIT", price: 50000 }, 400, "Limit buy must be below the ask.", false],
    ["LIMIT SELL at bid", { orderType: "LIMIT", side: "SELL", price: 49946.82 }, 400, "Limit sell must be above the bid.", false],
    ["LIMIT SELL below bid", { orderType: "LIMIT", side: "SELL", price: 49000 }, 400, "Limit sell must be above the bid.", false],
    ["STOP BUY at ask", { orderType: "STOP", price: 49951.2 }, 400, "Stop buy must be above the ask.", false],
    ["STOP BUY below ask", { orderType: "STOP", price: 49000 }, 400, "Stop buy must be above the ask.", false],
    ["STOP SELL at bid", { orderType: "STOP", side: "SELL", price: 49946.82 }, 400, "Stop sell must be below the bid.", false],
    ["STOP SELL above bid", { orderType: "STOP", side: "SELL", price: 50000 }, 400, "Stop sell must be below the bid.", false],
    ["LIMIT BUY SL above order price", { orderType: "LIMIT", price: 49000, sl: 49500 }, 400, "Stop loss must be below the order price.", false],
    ["LIMIT BUY TP below order price", { orderType: "LIMIT", price: 49000, tp: 48500 }, 400, "Take profit must be above the order price.", false],
    ["LIMIT SELL SL below order price", { orderType: "LIMIT", side: "SELL", price: 50000, sl: 49900 }, 400, "Stop loss must be above the order price.", false],
    ["LIMIT SELL TP above order price", { orderType: "LIMIT", side: "SELL", price: 50000, tp: 50100 }, 400, "Take profit must be below the order price.", false],
    ["STOP BUY SL at order price", { orderType: "STOP", price: 50000, sl: 50000 }, 400, "Stop loss must be below the order price.", false],
    ["STOP SELL TP at order price", { orderType: "STOP", side: "SELL", price: 49900, tp: 49900 }, 400, "Take profit must be below the order price.", false],
    ["HL_ symbol with LIMIT", { orderType: "LIMIT", price: 49000, symbol: "HL_GBPUSD" }, 400, "Market orders support Classic Markets symbols only.", false],
    ["LIMIT BUY valid with SL + TP around the order price", { orderType: "LIMIT", price: 49000, sl: 48500, tp: 49500 }, 200, undefined, true],
    ["LIMIT SELL valid", { orderType: "LIMIT", side: "SELL", price: 50000, sl: 50500, tp: 49500 }, 200, undefined, true],
    ["STOP BUY valid", { orderType: "STOP", price: 50000, sl: 49500, tp: 50500 }, 200, undefined, true],
    ["STOP SELL valid", { orderType: "STOP", side: "SELL", price: 49500, sl: 49800, tp: 49000 }, 200, undefined, true],
  ];
  for (const [name, body, status, error, wantPlace] of cases) {
    const { r, t, placed } = await runOrder({ body });
    eq("limit/stop: " + name + " -> " + status, [r.status, error === undefined ? true : r.body.error === error, placed], [status, true, wantPlace]);
  }
}

// ------------------------------------------------------------------ 11. build 2: limit / stop order success
{
  const pend = { order: { id: "864b9223-aaaa-bbbb-cccc-1234567890ab", status: "PENDING", clientOrderId: CID } };
  const val = { order: { id: "864b9223-aaaa-bbbb-cccc-1234567890ab", status: "VALIDATED", clientOrderId: CID } };
  let { r, t } = await runOrder({ body: { orderType: "LIMIT", price: 49500 }, e8: { e8_order_place: pend, e8_order_get: pend } });
  const pc = t.e8.calls.find((c) => c.tool === "e8_order_place");
  eq("limit BUY: 200 accepted PENDING with orderType + price", [r.status, r.body.attempt.status, r.body.attempt.e8Status, r.body.attempt.orderType, r.body.attempt.price, r.body.attempt.orderId, r.body.duplicate], [200, "accepted", "PENDING", "limit", 49500, "864b9223-aaaa-bbbb-cccc-1234567890ab", false]);
  eq("limit BUY: exact e8_order_place args (type limit + limitPrice, no SL/TP keys)", pc.args, { accountId: SIM_ID, symbol: "BTCUSD", side: "buy", type: "limit", amount: 0.1, clientOrderId: CID, limitPrice: 49500 });
  eq("limit BUY: place timeout 35 s, one place, logs with type + price", [pc.timeoutMs, writeCalls(t), t.logs], [35000, ["e8_order_place"], ["trade order: " + SIM_NAME + " BTCUSD BUY LIMIT 0.10 @ 49500 SL off TP off client " + CID + " -> placing", "trade order: " + SIM_NAME + " BTCUSD BUY LIMIT 0.10 @ 49500 -> accepted 864b9223"]]);
  ok("limit BUY: attempt in view has no accountId", !("accountId" in r.body.attempt));
  eq("limit BUY: saved doc attempt orderType/price", (() => { const a = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).attempts[0]; return [a.orderType, a.price, a.status]; })(), ["limit", 49500, "accepted"]);

  ({ r, t } = await runOrder({ body: { orderType: "STOP", side: "SELL", price: 49500, sl: 49800, tp: 49000 }, e8: { e8_order_place: val, e8_order_get: val } }));
  const pc2 = t.e8.calls.find((c) => c.tool === "e8_order_place");
  eq("stop SELL: accepted VALIDATED, args type stop + limitPrice + stopLoss + takeProfit", [r.status, r.body.attempt.status, r.body.attempt.e8Status, r.body.attempt.orderType, r.body.attempt.price, pc2.args, t.logs[1]], [200, "accepted", "VALIDATED", "stop", 49500, { accountId: SIM_ID, symbol: "BTCUSD", side: "sell", type: "stop", amount: 0.1, clientOrderId: CID, limitPrice: 49500, stopLoss: 49800, takeProfit: 49000 }, "trade order: " + SIM_NAME + " BTCUSD SELL STOP 0.10 @ 49500 -> accepted 864b9223"]);

  // the reply view is fresh after a place: the new working order shows in r.body.working
  const work = { e8_orders_list: (args) => args.status === "PENDING" ? { orders: [slRow({ id: "864b9223-aaaa-bbbb-cccc-1234567890ab", status: "PENDING", clientOrderId: CID, orderType: "LIMIT", side: "BUY", amount: 0.1, limitPrice: 49500, createdAt: 0 })] } : { orders: [] }, e8_order_place: pend, e8_order_get: pend };
  ({ r, t } = await runOrder({ body: { orderType: "LIMIT", price: 49500 }, e8: work }));
  eq("limit BUY: reply view working list has the new ENTRY order, positions/actions empty", [r.body.working, r.body.positions, r.body.actions, r.body.workingErr, r.body.positionsErr], [[{ id: "864b9223-aaaa-bbbb-cccc-1234567890ab", symbol: "BTCUSD", side: "BUY", orderType: "LIMIT", amount: 0.1, price: 49500, status: "PENDING", kind: "ENTRY", clientOrderId: CID, createdAt: 0 }], [], [], "", ""]);
}

// ------------------------------------------------------------------ 12. build 2: view working orders, positions, actions
{
  clearTradePanelCache();
  const entryRow = { id: "entry001-0000", symbol: "BTCUSD", side: "buy", orderType: "LIMIT", amount: "0.10", limitPrice: "49500.5", status: "PENDING", clientOrderId: CID, createdAt: NOW - 30 };
  const e8 = mkE8({
    e8_orders_list: (args) => args.status === "PENDING" ? { orders: [entryRow, slRow({ status: "FILLED" })] } : { orders: [slRow(), tpRow({ createdAt: new Date((NOW - 200) * 1000).toISOString() })] },
    e8_positions_list: { positions: [posRow(), posRow({ symbol: "XAUUSD", side: "long", size: 0.5, entryPrice: 2400.5, markPrice: 2410, unrealizedPnl: -12.5, margin: null, leverage: null })] },
  });
  const env = mkEnv({ doc: docEnabled(), state: mkSt() });
  const v = await tradePanelView(env, mkSt(), NOW, { e8, nowMs: NOW_MS });
  eq("view2: working orders shape, newest first, kinds, no accountId", v.working, [
    { id: "entry001-0000", symbol: "BTCUSD", side: "BUY", orderType: "LIMIT", amount: 0.1, price: 49500.5, status: "PENDING", kind: "ENTRY", clientOrderId: CID, createdAt: NOW - 30 },
    { id: TP_ID, symbol: "BTCUSD", side: "SELL", orderType: "LIMIT", amount: 0.2, price: 47000, status: "VALIDATED", kind: "TP", clientOrderId: TP_CID, createdAt: NOW - 200 },
    { id: SL_ID, symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, price: 50400, status: "VALIDATED", kind: "SL", clientOrderId: SL_CID, createdAt: NOW - 500 },
  ]);
  ok("view2: working rows have no accountId; errors empty", v.working.every((o) => !("accountId" in o)) && v.workingErr === "" && v.positionsErr === "");
  eq("view2: positions shape (short -> SELL, size -> lots, unrealizedPnl -> pnl)", v.positions, [
    { symbol: "BTCUSD", side: "SELL", lots: 0.2, entryPrice: 50128.71, markPrice: 48394.95, pnl: 346.75, margin: 1002.57, leverage: 5 },
    { symbol: "XAUUSD", side: "BUY", lots: 0.5, entryPrice: 2400.5, markPrice: 2410, pnl: -12.5, margin: null, leverage: null },
  ]);
  eq("view2: list calls use PENDING / VALIDATED pageSize 100, positions { accountId }, timeout 10 s", [e8.calls[1].args, e8.calls[2].args, e8.calls[3].args, e8.calls[1].timeoutMs, e8.calls[2].timeoutMs, e8.calls[3].timeoutMs], [{ accountId: SIM_ID, status: "PENDING", page: 1, pageSize: 100 }, { accountId: SIM_ID, status: "VALIDATED", page: 1, pageSize: 100 }, { accountId: SIM_ID }, 10000, 10000, 10000]);
  e8.calls.length = 0;
  const v2 = await tradePanelView(env, mkSt(), NOW + 5, { e8, nowMs: NOW_MS + 5000 });
  eq("view2: 5 s later: 0 E8 calls, same lists", [e8.calls.length, v2.working.length, v2.positions.length], [0, 3, 2]);
  const v3 = await tradePanelView(env, mkSt(), NOW + 16, { e8, nowMs: NOW_MS + 16000 });
  eq("view2: 16 s later: limits + orders x2 + positions refetched, assets cached", e8.calls.map((c) => c.tool), ["e8_account_limits", "e8_orders_list", "e8_orders_list", "e8_positions_list"]);
  ok("view2: TP_ORDERS_CACHE_MS is 15 s", TP_ORDERS_CACHE_MS === 15000 && v3.working.length === 3);

  // fetch failure: keep last list + set workingErr / positionsErr, cached 15 s
  clearTradePanelCache();
  const state = { fail: false };
  const e8f = mkE8({
    e8_orders_list: (args) => { if (state.fail) throw e8Err("e8_orders_list: down"); return args.status === "PENDING" ? { orders: [entryRow] } : { orders: [] }; },
    e8_positions_list: () => { if (state.fail) throw e8Err("e8_positions_list: down"); return { positions: [posRow()] }; },
  });
  const envF = mkEnv({ doc: docEnabled(), state: mkSt() });
  const vf1 = await tradePanelView(envF, mkSt(), NOW, { e8: e8f, nowMs: NOW_MS });
  ok("view2: first good view", vf1.working.length === 1 && vf1.positions.length === 1 && vf1.workingErr === "" && vf1.positionsErr === "");
  state.fail = true;
  const vf2 = await tradePanelView(envF, mkSt(), NOW + 16, { e8: e8f, nowMs: NOW_MS + 16000 });
  eq("view2: fetch failure keeps last list + sets workingErr / positionsErr", [vf2.working.length, vf2.working[0].id, vf2.workingErr, vf2.positions.length, vf2.positions[0].symbol, vf2.positionsErr], [1, "entry001-0000", "E8 working orders failed: down", 1, "BTCUSD", "E8 positions failed: down"]);
  e8f.calls.length = 0;
  const vf3 = await tradePanelView(envF, mkSt(), NOW + 20, { e8: e8f, nowMs: NOW_MS + 20000 });
  ok("view2: failure is cached too (no new list calls within 15 s)", vf3.workingErr === "E8 working orders failed: down" && e8f.calls.filter((c) => c.tool === "e8_orders_list" || c.tool === "e8_positions_list").length === 0);

  // actions: newest 5, newest first, view shape (no accountId / protectIds)
  clearTradePanelCache();
  const manyActs = [];
  for (let i = 0; i < 7; i++) manyActs.push(actDone({ clientOrderId: "btmm-action-" + i + "-aa", kind: i % 2 ? "close" : "cancel", symbol: i % 2 ? "BTCUSD" : "", side: i % 2 ? "SELL" : "", lots: i % 2 ? 0.2 : null, protectIds: ["p1"], at: NOW - 100 + i }));
  const envA = mkEnv({ doc: docEnabled({ actions: manyActs }), state: mkSt() });
  const vA = await tradePanelView(envA, mkSt(), NOW, { e8: mkE8(), nowMs: NOW_MS });
  eq("view2: actions = newest 5, newest first", vA.actions.map((a) => a.clientOrderId), ["btmm-action-6-aa", "btmm-action-5-aa", "btmm-action-4-aa", "btmm-action-3-aa", "btmm-action-2-aa"]);
  eq("view2: action view shape (no accountId / protectIds)", Object.keys(vA.actions[0]), ["clientOrderId", "at", "kind", "accountName", "orderId", "symbol", "side", "lots", "orderType", "price", "status", "msg", "updatedAt"]);
  ok("view2: actions capped at TP_ACTIONS_MAX=20 in the doc; TP_VIEW_ACTIONS=5 in the view", TP_ACTIONS_MAX === 20 && TP_VIEW_ACTIONS === 5 && normTradePanel({ actions: manyActs.concat(manyActs).concat(manyActs) }).actions.length === 20);

  // kill switch OFF / no E8 key: no working / positions calls
  clearTradePanelCache();
  const e8k = mkE8();
  const envK = mkEnv({ doc: docEnabled(), kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null }, state: mkSt() });
  const vK = await tradePanelView(envK, mkSt(), NOW, { e8: e8k, nowMs: NOW_MS });
  ok("view2: kill switch OFF -> working [], positions [], 0 E8 calls", vK.working.length === 0 && vK.positions.length === 0 && vK.actions.length === 0 && e8k.calls.length === 0);
  clearTradePanelCache();
  const e8n = mkE8();
  const envN = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const vN = await tradePanelView(envN, mkSt(), NOW, { e8: e8n, nowMs: NOW_MS });
  ok("view2: no E8 key -> empty lists, 0 E8 calls", vN.working.length === 0 && vN.positions.length === 0 && e8n.calls.length === 0);
}

// ------------------------------------------------------------------ 13. build 2: pure helpers
{
  eq("normOrderType: market / limit / stop / bad", [normOrderType("MARKET"), normOrderType("limit"), normOrderType(" Stop "), normOrderType(""), normOrderType(null), normOrderType("trail")], ["market", "limit", "stop", "market", "market", "market"]);
  eq("orderKind: SL / TP / ENTRY / ORDER", [orderKind("sl-abc-BTCUSD:1"), orderKind("TP-abc-BTCUSD:1"), orderKind(CID), orderKind("e8-order-1"), orderKind(null)], ["SL", "TP", "ENTRY", "ORDER", "ORDER"]);
  ok("isProtectiveOrder: sl- / tp- on the same symbol only", isProtectiveOrder({ symbol: "BTCUSD", clientOrderId: "sl-2c8a-BTCUSD:abc" }, "BTCUSD") === true && isProtectiveOrder({ symbol: "BTCUSD", clientOrderId: "TP-2c8a-BTCUSD:abc" }, "BTCUSD") === true && isProtectiveOrder({ symbol: "BTCUSD", clientOrderId: "btmm-m4z1ab-7f3c" }, "BTCUSD") === false && isProtectiveOrder({ symbol: "GBPUSD", clientOrderId: "sl-2c8a-BTCUSD:abc" }, "BTCUSD") === false && isProtectiveOrder({ symbol: "BTCUSD", clientOrderId: "" }, "BTCUSD") === false && isProtectiveOrder(null, "BTCUSD") === false && isProtectiveOrder({ symbol: "BTCUSD", clientOrderId: "sl-2c8a-BTCUSD:abc" }) === true);
  eq("normWorkingOrder: live row aliases + internal accountId", normWorkingOrder({ id: "o1", symbol: "btcusd", side: "buy", orderType: "stop", amount: "0.2", limitPrice: "50400.5", status: "validated", clientOrderId: SL_CID, createdAt: NOW - 5 }), { id: "o1", symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, price: 50400.5, status: "VALIDATED", kind: "SL", clientOrderId: SL_CID, createdAt: NOW - 5, accountId: "" });
  const w2 = normWorkingOrder({ id: "o2", symbol: "BTCUSD", direction: "short", accountId: "acc" }, "PENDING");
  ok("normWorkingOrder: fallback status, SHORT -> SELL, bad rows null, view hides accountId", w2.status === "PENDING" && w2.side === "SELL" && normWorkingOrder({}) === null && normWorkingOrder(null) === null && viewWorkingOrder(w2).id === "o2" && !("accountId" in viewWorkingOrder(w2)));
  ok("normPositionRow: bad rows null; listPositions reads positions / data.positions", normPositionRow({}) === null && normPositionRow(null) === null && listPositions({ positions: [1] }).length === 1 && listPositions({ data: { positions: [1, 2] } }).length === 2 && listPositions(null).length === 0);
  eq("viewAttempt: orderType defaults to market for old rows, price null", (() => { const a = viewAttempt(normTradePanel({ attempts: [{ clientOrderId: CID, symbol: "BTCUSD", side: "BUY", lots: 0.1, status: "filled" }] }).attempts[0]); return [a.orderType, a.price, a.status]; })(), ["market", null, "filled"]);
  const aOK = normAction({ clientOrderId: CID, kind: "close", symbol: "BTCUSD", side: "SELL", lots: 0.2, protectIds: ["x"], accountId: "acc" });
  ok("normAction / viewAction: bad kind or missing id dropped; protectIds + accountId stay internal", normAction({ clientOrderId: CID, kind: "nope" }) === null && normAction({ kind: "cancel" }) === null && viewAction(aOK).protectIds === undefined && !("accountId" in viewAction(aOK)) && aOK.protectIds.length === 1);
  eq("emptyTradePanel + normTradePanel: actions array default []", [normTradePanel(null).actions, normTradePanel({ enabled: true }).actions, normTradePanel({ actions: [{ clientOrderId: CID, kind: "cancel", status: "done" }] }).actions.length], [[], [], 1]);
}

// ------------------------------------------------------------------ 14. build 2: cancel action
{
  const cancelRun = async (over = {}, body = {}) => {
    const t = makeOne(over);
    const r = await tradePanelPost(t.env, t.st, NOW, Object.assign({ action: "cancel", clientOrderId: CID2, accountName: SIM_NAME, orderId: SL_ID }, body), t.opts);
    return { r, t };
  };
  const workingOrder = { id: SL_ID, symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, limitPrice: 50400, status: "VALIDATED", clientOrderId: SL_CID, accountId: SIM_ID };
  const cancelledOrder = Object.assign({}, workingOrder, { status: "CANCELLED" });
  const timeoutErr = () => e8Err("e8_order_cancel: timeout after 35000 ms", { errKind: "timeout", unknownOutcome: true });
  let seq = 0;
  let { r, t } = await cancelRun({ e8: { e8_order_get: () => (++seq === 1 ? { order: workingOrder } : { order: cancelledOrder }), e8_order_cancel: { ok: true } } });
  const gets = callsOf(t, "e8_order_get");
  const cans = callsOf(t, "e8_order_cancel");
  eq("cancel happy: 200 done, action fields, duplicate false", [r.status, r.body.ok, r.body.duplicate, r.body.action.status, r.body.action.msg, r.body.action.kind, r.body.action.orderId, r.body.action.symbol, r.body.action.side, r.body.action.lots, r.body.action.orderType, r.body.action.price, r.body.action.accountName, r.body.action.clientOrderId], [200, true, false, "done", "Order cancelled.", "cancel", SL_ID, "BTCUSD", "BUY", 0.2, "stop", 50400, SIM_NAME, CID2]);
  eq("cancel happy: get (pre-check + verify, 8 s), one cancel (orderId, 35 s), no place / close", [gets.length, gets[0].args, gets[0].timeoutMs, cans.length, cans[0].args, cans[0].timeoutMs, writeCalls(t)], [2, { orderId: SL_ID }, 8000, 1, { orderId: SL_ID }, 35000, ["e8_order_cancel"]]);
  eq("cancel happy: logs sending + cancelled", t.logs, ["trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad client " + CID2 + " -> sending", "trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad -> cancelled"]);
  ok("cancel happy: action view has no accountId / protectIds; reply actions list has it", r.body.action && !("accountId" in r.body.action) && !("protectIds" in r.body.action) && Array.isArray(r.body.actions) && r.body.actions[0].clientOrderId === CID2);
  eq("cancel happy: saved doc action (full fields)", JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions, [{ clientOrderId: CID2, at: NOW, accountId: SIM_ID, accountName: SIM_NAME, kind: "cancel", orderId: SL_ID, symbol: "BTCUSD", side: "BUY", lots: 0.2, orderType: "stop", price: 50400, status: "done", msg: "Order cancelled.", protectIds: [], updatedAt: NOW }]);

  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: Object.assign({}, workingOrder, { status: "FILLED" }) }, e8_order_cancel: { ok: true } } }));
  eq("cancel: order no longer working (FILLED) -> 409, no cancel call, no action saved", [r.status, r.body.error, writeCalls(t), JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions || []], [409, "Order is no longer working (FILLED). Nothing was cancelled.", [], []]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: Object.assign({}, workingOrder, { accountId: "other-acc" }) } } }));
  eq("cancel: order of another account -> 409, no cancel call", [r.status, r.body.error, writeCalls(t)], [409, "Order belongs to another account. Nothing was cancelled.", []]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: {} } } }));
  eq("cancel: order_get empty order -> 409 not found, no cancel call", [r.status, r.body.error, writeCalls(t)], [409, "Order not found. Nothing was cancelled.", []]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: {} } }));
  eq("cancel: order_get null payload -> 409 not found", [r.status, r.body.error], [409, "Order not found. Nothing was cancelled."]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: e8Err("e8_order_get: timeout", { errKind: "timeout", unknownOutcome: true }) } }));
  eq("cancel: pre-check get failure -> 502, nothing sent, no action saved", [r.status, r.body.error, writeCalls(t), JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions || []], [502, "Could not check the order. Nothing was cancelled. Try again.", [], []]);

  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: workingOrder }, e8_order_cancel: e8Err("e8_order_cancel: Invalid order state", { errKind: "http", httpStatus: 400, unknownOutcome: false }) } }));
  eq("cancel: definite E8 refusal -> rejected, msg, no verify get", [r.status, r.body.action.status, r.body.action.msg, callsOf(t, "e8_order_get").length, writeCalls(t), t.logs[1]], [200, "rejected", "Invalid order state", 1, ["e8_order_cancel"], "trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad -> rejected: Invalid order state"]);

  seq = 0;
  ({ r, t } = await cancelRun({ e8: { e8_order_get: () => (++seq === 1 ? { order: workingOrder } : { order: cancelledOrder }), e8_order_cancel: timeoutErr() } }));
  eq("cancel timeout: verify get CANCELLED -> done, one cancel call", [r.body.action.status, r.body.action.msg, writeCalls(t), callsOf(t, "e8_order_get").length], ["done", "Order cancelled.", ["e8_order_cancel"], 2]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: workingOrder }, e8_order_cancel: timeoutErr() } }));
  eq("cancel timeout: verify get still VALIDATED -> unknown, pending msg + log", [r.body.action.status, r.body.action.msg, t.logs[1]], ["unknown", "E8 has not confirmed the cancel. Check the order.", "trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad -> unknown (client " + CID2 + ")"]);
  seq = 0;
  ({ r, t } = await cancelRun({ e8: { e8_order_get: () => { if (++seq === 1) return { order: workingOrder }; throw e8Err("e8_order_get: down"); }, e8_order_cancel: timeoutErr() } }));
  eq("cancel timeout: verify get fails -> unknown, retry-safe msg", [r.body.action.status, r.body.action.msg], ["unknown", "E8 did not answer in time. Check the order before you try again."]);
  ({ r, t } = await cancelRun({ e8: { e8_order_get: { order: Object.assign({}, workingOrder, { status: "PENDING" }) }, e8_order_cancel: { ok: true } } }));
  eq("cancel ok but verify still PENDING -> unknown", [r.body.action.status, r.body.action.msg], ["unknown", "E8 has not confirmed the cancel. Check the order."]);
  seq = 0;
  ({ r, t } = await cancelRun({ e8: { e8_order_get: () => (++seq === 1 ? { order: workingOrder } : { order: Object.assign({}, workingOrder, { status: "FILLED" }) }), e8_order_cancel: { ok: true } } }));
  eq("cancel ok but order filled first -> rejected with filled msg", [r.body.action.status, r.body.action.msg], ["rejected", "The order filled before the cancel."]);

  // body validation + gates
  ({ r, t } = await cancelRun({}, { orderId: "" }));
  eq("cancel: missing orderId -> 400, no E8 calls", [r.status, r.body.error, t.e8.calls.length], [400, "Bad request: orderId is required.", 0]);
  ({ r, t } = await cancelRun({}, { orderId: "x".repeat(81) }));
  eq("cancel: long orderId -> 400", [r.status, r.body.error], [400, "Bad request: orderId is required."]);
  ({ r, t } = await cancelRun({}, { clientOrderId: "btmm-x" }));
  eq("cancel: bad clientOrderId -> 400, no E8 calls", [r.status, r.body.error.startsWith("Bad request: clientOrderId"), t.e8.calls.length], [400, true, 0]);
  const KILL = { v: 1, off: true, at: NOW, onAt: 0, snapshot: null };
  for (const [name, over, body, status, error] of [
    ["trading OFF", { env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] } } }, {}, 409, TP_OFF_MSG],
    ["kill switch OFF", { env: { kill: KILL } }, {}, 409, KILL_MSG],
    ["no active account", { env: { tp: { ...tpState(), activeAccountId: null } } }, {}, 409, TP_NO_ACCOUNT_MSG],
    ["live account", { env: { tp: tpState("LIVE-99999999", "live1") } }, {}, 409, TP_SIM_MSG],
    ["account name changed", {}, { accountName: "SIM-OTHER0000000" }, 409, TP_ACCOUNT_CHANGED_MSG],
    ["no E8 key", { env: { key: null } }, {}, 502, "E8 is not ready on the phone server."],
  ]) {
    const out = await cancelRun(over, body);
    eq("cancel gate " + name + " -> " + status + ", no E8 calls", [out.r.status, out.r.body.error, out.t.e8.calls.length], [status, error, 0]);
  }
  ({ r, t } = await cancelRun({ env: { kill: KILL } }));
  eq("cancel gate kill switch OFF: doc disarmed + logged", [JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).enabled, t.logs], [false, ["trade panel: disarmed (kill switch OFF)"]]);
  seq = 0;
  ({ r, t } = await cancelRun({ e8: { e8_order_get: () => (++seq === 1 ? { order: workingOrder } : { order: cancelledOrder }), e8_order_cancel: { ok: true }, e8_account_limits: { ...LIMITS, status: "BREACHED", breached: { daily: true, total: false, margin: false }, room: { dailyPct: 1.2, totalPct: 4 } } } }));
  ok("cancel: breached / low-room limits do NOT block (limits read only by the reply view, after the cancel)", r.status === 200 && r.body.action.status === "done" && t.e8.calls.findIndex((c) => c.tool === "e8_order_cancel") < t.e8.calls.findIndex((c) => c.tool === "e8_account_limits"));

  // duplicates
  ({ r, t } = await cancelRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2 })] }) }, e8: { e8_order_cancel: { ok: true } } }));
  eq("cancel duplicate final: 200 duplicate true, saved action, no write, no get", [r.status, r.body.duplicate, r.body.action.status, r.body.action.clientOrderId, writeCalls(t), callsOf(t, "e8_order_get").length, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions.length], [200, true, "done", CID2, [], 0, 1]);
  ({ r, t } = await cancelRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2, status: "unknown", msg: "E8 did not answer in time. Check the order before you try again." })] }) }, e8: { e8_order_get: { order: cancelledOrder }, e8_order_cancel: { ok: true } } }));
  eq("cancel duplicate non-final (unknown): reconcile once -> done, no second cancel call", [r.status, r.body.duplicate, r.body.action.status, writeCalls(t), callsOf(t, "e8_order_get").length, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions[0].status], [200, true, "done", [], 1, "done"]);
  ({ r, t } = await cancelRun({ env: { doc: docEnabled({ attempts: [att({ clientOrderId: CID2 })] }) } }));
  eq("cancel: request id already used by an order -> 409, no E8 calls", [r.status, r.body.error, writeCalls(t), callsOf(t, "e8_order_get").length], [409, TP_CID_USED_MSG, [], 0]);
}

// ------------------------------------------------------------------ 15. build 2: close action
{
  const closeRun = async (over = {}, body = {}) => {
    const t = makeOne(over);
    const r = await tradePanelPost(t.env, t.st, NOW, Object.assign({ action: "close", clientOrderId: CID2, accountName: SIM_NAME, symbol: "BTCUSD" }, body), t.opts);
    return { r, t };
  };
  const P_BTC = posRow();
  const P_GBP = posRow({ symbol: "GBPUSD", side: "long", size: 0.1, entryPrice: 1.267, markPrice: 1.268, unrealizedPnl: 10, margin: 25, leverage: 30 });
  const bothOrders = (args) => args.status === "VALIDATED" ? { orders: [slRow(), tpRow()] } : { orders: [] };
  const seqPos = (first, second) => { let n = 0; return () => (++n === 1 ? first : second); };

  let { r, t } = await closeRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC, P_GBP] }, { positions: [P_GBP] }), e8_orders_list: bothOrders, e8_position_close: { ok: true }, e8_order_cancel: { ok: true } } });
  const pcl = callsOf(t, "e8_position_close");
  const can = callsOf(t, "e8_order_cancel");
  eq("close happy: 200 done, msg with protective cancel, action fields", [r.status, r.body.duplicate, r.body.action.status, r.body.action.msg, r.body.action.kind, r.body.action.symbol, r.body.action.side, r.body.action.lots, r.body.action.protectIds], [200, false, "done", "Position closed. Cancelled 2 stop/target orders.", "close", "BTCUSD", "SELL", 0.2, undefined]);
  eq("close happy: one close call (accountId + symbol, 35 s), protective orders cancelled once (8 s, newest first)", [pcl.length, pcl[0].args, pcl[0].timeoutMs, can.map((c) => c.args.orderId), can.map((c) => c.timeoutMs), writeCalls(t)], [1, { accountId: SIM_ID, symbol: "BTCUSD" }, 35000, [TP_ID, SL_ID], [8000, 8000], ["e8_position_close", "e8_order_cancel", "e8_order_cancel"]]);
  eq("close happy: logs sending + closed", t.logs, ["trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> sending (2 stop/target orders)", "trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> closed (cancelled 2 stop/target orders)"]);
  eq("close happy: working orders fetch for the symbol uses symbol + PENDING / VALIDATED", t.e8.calls.filter((c) => c.tool === "e8_orders_list" && c.args.symbol === "BTCUSD" && c.args.status).slice(0, 2).map((c) => c.args), [{ accountId: SIM_ID, status: "PENDING", page: 1, pageSize: 100, symbol: "BTCUSD" }, { accountId: SIM_ID, status: "VALIDATED", page: 1, pageSize: 100, symbol: "BTCUSD" }]);
  const savedClose = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions[0];
  eq("close happy: saved doc action protectIds (newest first)", [savedClose.protectIds, savedClose.status, savedClose.msg], [[TP_ID, SL_ID], "done", "Position closed. Cancelled 2 stop/target orders."]);
  ok("close happy: action view has no protectIds / accountId", !("protectIds" in r.body.action) && !("accountId" in r.body.action));
  eq("close happy: reply view positions shows the remaining GBPUSD position", r.body.positions.map((p) => p.symbol), ["GBPUSD"]);

  ({ r, t } = await closeRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_position_close: { ok: true } } }));
  eq("close without protective orders: done, msg 'Position closed.', logs", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs], ["done", "Position closed.", ["e8_position_close"], ["trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> sending (no stop/target orders)", "trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> closed"]]);

  ({ r, t } = await closeRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_orders_list: bothOrders, e8_position_close: { ok: true }, e8_order_cancel: (args) => { if (args.orderId === TP_ID) throw e8Err("e8_order_cancel: rejected by E8", { errKind: "http", httpStatus: 400, unknownOutcome: false }); return { ok: true }; } } }));
  eq("close: protective cancel failure -> msg note + partial log, close still done", [r.body.action.status, r.body.action.msg, t.logs[1]], ["done", "Position closed. Cancelled 1 stop/target order. Could not cancel 1 stop/target order: rejected by E8", "trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> closed (cancelled 1 of 2 stop/target orders)"]);

  ({ r, t } = await closeRun({ e8: { e8_positions_list: { positions: [P_GBP] } } }));
  eq("close: no open position for the symbol -> 409, no close call", [r.status, r.body.error, writeCalls(t)], [409, "No open position for BTCUSD.", []]);
  ({ r, t } = await closeRun({ e8: { e8_positions_list: e8Err("e8_positions_list: down") } }));
  eq("close: positions lookup failure -> 502, nothing sent, no action saved", [r.status, r.body.error, writeCalls(t), JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions || []], [502, "Could not check open positions. Nothing was closed. Try again.", [], []]);
  ({ r, t } = await closeRun({ e8: { e8_positions_list: { positions: [P_BTC] }, e8_position_close: e8Err("e8_position_close: Market closed", { errKind: "rpc" }) } }));
  eq("close: definite E8 refusal -> rejected, msg, no verify positions call", [r.status, r.body.action.status, r.body.action.msg, writeCalls(t), callsOf(t, "e8_positions_list").length], [200, "rejected", "Market closed", ["e8_position_close"], 2]);

  const tout = () => e8Err("e8_position_close: timeout after 35000 ms", { errKind: "timeout", unknownOutcome: true });
  ({ r, t } = await closeRun({ e8: { e8_positions_list: { positions: [P_BTC] }, e8_position_close: tout() } }));
  eq("close timeout: positions still show the symbol -> unknown, no protective cancel", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs[1]], ["unknown", "E8 has not confirmed the close. Check the positions.", ["e8_position_close"], "trade close: " + SIM_NAME + " BTCUSD SELL 0.20 -> unknown (client " + CID2 + ")"]);
  ({ r, t } = await closeRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_position_close: tout() } }));
  eq("close timeout: verify positions empty -> done", [r.body.action.status, r.body.action.msg, writeCalls(t)], ["done", "Position closed.", ["e8_position_close"]]);
  ({ r, t } = await closeRun({ e8: { e8_positions_list: { positions: [P_BTC] }, e8_position_close: { ok: true } } }));
  eq("close ok but verify still shows the symbol -> unknown", [r.body.action.status, r.body.action.msg], ["unknown", "E8 has not confirmed the close. Check the positions."]);
  let k = 0;
  ({ r, t } = await closeRun({ e8: { e8_positions_list: () => { if (++k === 1) return { positions: [P_BTC] }; throw e8Err("e8_positions_list: down"); }, e8_position_close: tout() } }));
  eq("close timeout + verify lookup fails -> unknown", [r.body.action.status, r.body.action.msg], ["unknown", "E8 has not confirmed the close. Check the positions."]);

  ({ r, t } = await closeRun({}, { symbol: "" }));
  eq("close: missing symbol -> 400, no E8 calls", [r.status, r.body.error, t.e8.calls.length], [400, "Bad request: symbol is required.", 0]);
  ({ r, t } = await closeRun({}, { symbol: "B" }));
  eq("close: too short symbol -> 400", [r.status, r.body.error], [400, "Bad request: symbol is required."]);
  ({ r, t } = await closeRun({}, { symbol: "BTC/USD" }));
  eq("close: symbol with bad characters -> 400", [r.status, r.body.error], [400, "Bad request: symbol is required."]);
  ({ r, t } = await closeRun({}, { clientOrderId: "btmm-x" }));
  eq("close: bad clientOrderId -> 400, no E8 calls", [r.status, r.body.error.startsWith("Bad request: clientOrderId"), t.e8.calls.length], [400, true, 0]);
  for (const [name, over, body, status, error] of [
    ["trading OFF", { env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] } } }, {}, 409, TP_OFF_MSG],
    ["kill switch OFF", { env: { kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null } } }, {}, 409, KILL_MSG],
    ["no active account", { env: { tp: { ...tpState(), activeAccountId: null } } }, {}, 409, TP_NO_ACCOUNT_MSG],
    ["live account", { env: { tp: tpState("LIVE-99999999", "live1") } }, {}, 409, TP_SIM_MSG],
    ["account name changed", {}, { accountName: "SIM-OTHER0000000" }, 409, TP_ACCOUNT_CHANGED_MSG],
    ["no E8 key", { env: { key: null } }, {}, 502, "E8 is not ready on the phone server."],
  ]) {
    const out = await closeRun(over, body);
    eq("close gate " + name + " -> " + status + ", no E8 calls", [out.r.status, out.r.body.error, out.t.e8.calls.length], [status, error, 0]);
  }
  ({ r, t } = await closeRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_position_close: { ok: true }, e8_account_limits: { ...LIMITS, status: "BREACHED", breached: { daily: true, total: false, margin: false }, room: { dailyPct: 1.2, totalPct: 4 } } } }));
  ok("close: breached / low-room limits do NOT block (limits read only by the reply view)", r.status === 200 && r.body.action.status === "done" && t.e8.calls.findIndex((c) => c.tool === "e8_position_close") < t.e8.calls.findIndex((c) => c.tool === "e8_account_limits"));

  ({ r, t } = await closeRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2, kind: "close", symbol: "BTCUSD", side: "SELL", lots: 0.2, msg: "Position closed." })] }) } }));
  eq("close duplicate final: 200 duplicate true, no close call, lists only from the reply view", [r.status, r.body.duplicate, r.body.action.kind, r.body.action.status, writeCalls(t), callsOf(t, "e8_positions_list").length, callsOf(t, "e8_orders_list").length], [200, true, "close", "done", [], 1, 2]);
  ({ r, t } = await closeRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2, kind: "close", symbol: "BTCUSD", side: "SELL", lots: 0.2, status: "unknown", msg: "E8 has not confirmed the close. Check the positions." })] }) }, e8: { e8_positions_list: { positions: [] } } }));
  eq("close duplicate non-final: reconcile once -> done, no second close call", [r.status, r.body.duplicate, r.body.action.status, r.body.action.msg, writeCalls(t), callsOf(t, "e8_positions_list").length], [200, true, "done", "Position closed. Check the stop/target orders.", [], 2]);
}

// ------------------------------------------------------------------ 16. build 2: close_all action
{
  const closeAllRun = async (over = {}, body = {}) => {
    const t = makeOne(over);
    const r = await tradePanelPost(t.env, t.st, NOW, Object.assign({ action: "close_all", clientOrderId: CID2, accountName: SIM_NAME }, body), t.opts);
    return { r, t };
  };
  const P_BTC = posRow();
  const P_GBP = posRow({ symbol: "GBPUSD", side: "long", size: 0.1, entryPrice: 1.267, markPrice: 1.268, unrealizedPnl: 10, margin: 25, leverage: 30 });
  const SL_GBP_ID = "99990000-1111-2222-3333-444455556666";
  const SL_GBP = { id: SL_GBP_ID, symbol: "GBPUSD", side: "SELL", orderType: "STOP", amount: 0.1, limitPrice: 1.25, status: "VALIDATED", clientOrderId: "sl-" + SIM_ID + "-GBPUSD:" + SL_GBP_ID, createdAt: NOW - 300 };
  const XAU_ROW = { id: "other-1", symbol: "XAUUSD", side: "BUY", orderType: "LIMIT", amount: 0.1, limitPrice: 2300, status: "VALIDATED", clientOrderId: "sl-x-XAUUSD:1" };
  const ordersFn = (args) => args.status === "VALIDATED" ? { orders: [slRow(), tpRow(), SL_GBP, XAU_ROW] } : { orders: [] };
  const seqPos = (first, second) => { let n = 0; return () => (++n === 1 ? first : second); };

  let { r, t } = await closeAllRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC, P_GBP] }, { positions: [] }), e8_orders_list: ordersFn, e8_positions_close_all: { ok: true }, e8_order_cancel: { ok: true } } });
  const pca = callsOf(t, "e8_positions_close_all");
  const can = callsOf(t, "e8_order_cancel");
  eq("close_all happy: 200 done, msg, lots = position count", [r.status, r.body.duplicate, r.body.action.status, r.body.action.msg, r.body.action.kind, r.body.action.symbol, r.body.action.lots], [200, false, "done", "Closed 2 positions. Cancelled 3 stop/target orders.", "close_all", "", 2]);
  eq("close_all happy: one close_all call (accountId, 35 s), 3 protective cancels (XAUUSD stop untouched)", [pca.length, pca[0].args, pca[0].timeoutMs, can.map((c) => c.args.orderId), can.map((c) => c.timeoutMs), writeCalls(t)], [1, { accountId: SIM_ID }, 35000, [SL_GBP_ID, TP_ID, SL_ID], [8000, 8000, 8000], ["e8_positions_close_all", "e8_order_cancel", "e8_order_cancel", "e8_order_cancel"]]);
  eq("close_all happy: logs sending + closed", t.logs, ["trade close_all: " + SIM_NAME + " 2 positions -> sending (3 stop/target orders)", "trade close_all: " + SIM_NAME + " 2 positions -> closed (cancelled 3 stop/target orders)"]);
  eq("close_all happy: saved protectIds", JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions[0].protectIds, [SL_GBP_ID, TP_ID, SL_ID]);

  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_orders_list: ordersFn, e8_positions_close_all: { ok: true }, e8_order_cancel: { ok: true } } }));
  eq("close_all one position: singular msg + logs (only orders of open symbols cancelled)", [r.body.action.status, r.body.action.msg, t.logs], ["done", "Closed 1 position. Cancelled 2 stop/target orders.", ["trade close_all: " + SIM_NAME + " 1 position -> sending (2 stop/target orders)", "trade close_all: " + SIM_NAME + " 1 position -> closed (cancelled 2 stop/target orders)"]]);

  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: { positions: [] } } }));
  eq("close_all: no positions -> 409, no close_all call", [r.status, r.body.error, writeCalls(t)], [409, "No open positions.", []]);
  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: e8Err("e8_positions_list: down") } }));
  eq("close_all: positions lookup failure -> 502, nothing sent", [r.status, r.body.error, writeCalls(t)], [502, "Could not check open positions. Nothing was closed. Try again.", []]);

  const tout = () => e8Err("e8_positions_close_all: timeout after 35000 ms", { errKind: "timeout", unknownOutcome: true });
  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC, P_GBP] }, { positions: [P_GBP] }), e8_positions_close_all: tout() } }));
  eq("close_all timeout: positions still open -> unknown, no protective cancel", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs[1]], ["unknown", "E8 has not confirmed the close. Check the positions.", ["e8_positions_close_all"], "trade close_all: " + SIM_NAME + " 2 positions -> unknown (client " + CID2 + ")"]);
  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: seqPos({ positions: [P_BTC] }, { positions: [] }), e8_positions_close_all: tout() } }));
  eq("close_all timeout: verify positions empty -> done", [r.body.action.status, r.body.action.msg], ["done", "Closed 1 position."]);
  ({ r, t } = await closeAllRun({ e8: { e8_positions_list: { positions: [P_BTC] }, e8_positions_close_all: e8Err("e8_positions_close_all: Trading disabled", { errKind: "rpc" }) } }));
  eq("close_all: definite E8 refusal -> rejected", [r.body.action.status, r.body.action.msg, writeCalls(t)], ["rejected", "Trading disabled", ["e8_positions_close_all"]]);

  for (const [name, over, body, status, error] of [
    ["trading OFF", { env: { doc: { v: 1, enabled: false, updatedAt: 1, attempts: [] } } }, {}, 409, TP_OFF_MSG],
    ["kill switch OFF", { env: { kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null } } }, {}, 409, KILL_MSG],
    ["no active account", { env: { tp: { ...tpState(), activeAccountId: null } } }, {}, 409, TP_NO_ACCOUNT_MSG],
    ["account name changed", {}, { accountName: "SIM-OTHER0000000" }, 409, TP_ACCOUNT_CHANGED_MSG],
    ["no E8 key", { env: { key: null } }, {}, 502, "E8 is not ready on the phone server."],
  ]) {
    const out = await closeAllRun(over, body);
    eq("close_all gate " + name + " -> " + status + ", no E8 calls", [out.r.status, out.r.body.error, out.t.e8.calls.length], [status, error, 0]);
  }
  // capped at TP_ACTIONS_MAX in the doc
  const fullActs = [];
  for (let i = 0; i < TP_ACTIONS_MAX; i++) fullActs.push(actDone({ clientOrderId: "btmm-old-" + String(1000 + i) + "-aa", status: "done" }));
  ({ r, t } = await closeAllRun({ env: { doc: docEnabled({ actions: fullActs }) }, e8: { e8_positions_list: { positions: [P_BTC] }, e8_orders_list: ordersFn, e8_positions_close_all: { ok: true }, e8_order_cancel: { ok: true } } }));
  const savedAll = JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions;
  eq("close_all: doc actions capped at 20 (oldest dropped, new one kept)", [r.status, savedAll.length, savedAll[0].clientOrderId, savedAll[19].clientOrderId], [200, 20, "btmm-old-1001-aa", CID2]);

  ({ r, t } = await closeAllRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2, kind: "close_all", status: "done", msg: "Closed 2 positions.", lots: 2 })] }) } }));
  eq("close_all duplicate final: 200 duplicate true, no close_all call", [r.status, r.body.duplicate, r.body.action.kind, writeCalls(t)], [200, true, "close_all", []]);
}

// ------------------------------------------------------------------ 17. build 2: reconcile cancel / close / close_all
{
  const recRun = async (over = {}, body = {}) => {
    const t = makeOne(over);
    const r = await tradePanelPost(t.env, t.st, NOW, Object.assign({ action: "reconcile", clientOrderId: CID2 }, body), t.opts);
    return { r, t };
  };
  const actUnknown = (over = {}) => actDone(Object.assign({ clientOrderId: CID2, status: "unknown", msg: "E8 did not answer in time. Check the order before you try again." }, over));
  const workingOrder = { id: SL_ID, symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, limitPrice: 50400, status: "VALIDATED", clientOrderId: SL_CID, accountId: SIM_ID };

  let { r, t } = await recRun({ env: { doc: docEnabled({ actions: [actDone({ clientOrderId: CID2 })] }) } });
  eq("reconcile action final: 200, action returned, no order_get / writes", [r.status, r.body.action.status, r.body.action.clientOrderId, callsOf(t, "e8_order_get").length, writeCalls(t), r.body.attempt], [200, "done", CID2, 0, [], undefined]);

  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }) }, e8: { e8_order_get: { order: Object.assign({}, workingOrder, { status: "CANCELLED" }) } } }));
  eq("reconcile cancel unknown -> CANCELLED: done, one get, no cancel call, log", [r.status, r.body.action.status, r.body.action.msg, writeCalls(t), callsOf(t, "e8_order_get").length, t.logs, JSON.parse(t.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions[0].status], [200, "done", "Order cancelled.", [], 1, ["trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad reconcile -> done"], "done"]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }) }, e8: { e8_order_get: { order: workingOrder } } }));
  eq("reconcile cancel unknown -> still PENDING: unknown, check-again msg, log", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs], ["unknown", "E8 has no cancel for this order yet. Check again.", [], ["trade cancel: " + SIM_NAME + " BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad reconcile -> unknown"]]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }) }, e8: { e8_order_get: { order: Object.assign({}, workingOrder, { status: "FILLED" }) } } }));
  eq("reconcile cancel unknown -> FILLED: rejected, filled msg", [r.body.action.status, r.body.action.msg], ["rejected", "The order filled before the cancel."]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }) }, e8: { e8_order_get: e8Err("e8_order_get: down") } }));
  eq("reconcile cancel unknown -> get fails: unknown, check-again msg", [r.body.action.status, r.body.action.msg], ["unknown", "E8 has no cancel for this order yet. Check again."]);

  const closeUnk = actUnknown({ kind: "close", symbol: "BTCUSD", side: "SELL", lots: 0.2, orderType: "market", price: null, protectIds: [SL_ID], msg: "E8 has not confirmed the close. Check the positions." });
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [closeUnk] }) }, e8: { e8_positions_list: { positions: [] } } }));
  eq("reconcile close unknown -> positions empty: done, msg notes stop/target orders, no write", [r.status, r.body.action.status, r.body.action.msg, writeCalls(t), callsOf(t, "e8_positions_list").length, t.logs], [200, "done", "Position closed. Check the stop/target orders.", [], 2, ["trade close: " + SIM_NAME + " BTCUSD SELL 0.20 reconcile -> done"]]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [closeUnk] }) }, e8: { e8_positions_list: { positions: [posRow()] } } }));
  eq("reconcile close unknown -> still open: unknown, msg, log", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs], ["unknown", "The position is still open. Close it again if you want.", [], ["trade close: " + SIM_NAME + " BTCUSD SELL 0.20 reconcile -> unknown"]]);
  const allUnk = actUnknown({ kind: "close_all", symbol: "", side: "", lots: 2, orderType: "market", price: null, protectIds: [], msg: "E8 has not confirmed the close. Check the positions." });
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [allUnk] }) }, e8: { e8_positions_list: { positions: [] } } }));
  eq("reconcile close_all unknown -> positions empty: done, msg note, log", [r.body.action.status, r.body.action.msg, writeCalls(t), t.logs], ["done", "Positions closed. Check the stop/target orders.", [], ["trade close_all: " + SIM_NAME + " reconcile -> done"]]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [allUnk] }) }, e8: { e8_positions_list: { positions: [posRow()] } } }));
  eq("reconcile close_all unknown -> still open: unknown, msg, log", [r.body.action.status, r.body.action.msg, t.logs], ["unknown", "Positions are still open. Close them again if you want.", ["trade close_all: " + SIM_NAME + " reconcile -> unknown"]]);

  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }) } }, { clientOrderId: CID }));
  eq("reconcile: id not in attempts or actions -> 404", [r.status, r.body.error], [404, "No order attempt with that id."]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ actions: [actUnknown()] }), key: null } }));
  eq("reconcile non-final action without E8 key -> 502", [r.status, r.body.error], [502, "E8 is not ready on the phone server."]);
  ({ r, t } = await recRun({ env: { doc: docEnabled({ attempts: [att()], actions: [actDone({ clientOrderId: CID2 })] }) } }, { clientOrderId: CID }));
  eq("reconcile: attempt id found first -> reply has attempt, no action key", [r.status, r.body.attempt.status, r.body.action], [200, "filled", undefined]);
}

// ------------------------------------------------------------------ 18. build 2: busy lock and route guard
{
  let release;
  const hold = new Promise((res) => { release = res; });
  const t = makeOne({ e8: { e8_order_place: () => hold.then(() => PLACE_OK) } });
  const p1 = tradePanelPost(t.env, t.st, NOW, orderBody(), t.opts);
  await new Promise((res) => setTimeout(res, 25));
  const rCancel = await tradePanelPost(t.env, t.st, NOW, { action: "cancel", clientOrderId: CID2, accountName: SIM_NAME, orderId: SL_ID }, t.opts);
  const rClose = await tradePanelPost(t.env, t.st, NOW, { action: "close", clientOrderId: "btmm-m4z1ad-22bb", accountName: SIM_NAME, symbol: "BTCUSD" }, t.opts);
  const rAll = await tradePanelPost(t.env, t.st, NOW, { action: "close_all", clientOrderId: "btmm-m4z1ae-33cc", accountName: SIM_NAME }, t.opts);
  release();
  const r1 = await p1;
  eq("busy: cancel / close / close_all during an order -> 409 busy, no extra gets / writes", [rCancel.status, rCancel.body.error, rClose.status, rClose.body.error, rAll.status, rAll.body.error, r1.body.attempt.status, callsOf(t, "e8_order_get").length, writeCalls(t)], [409, TP_BUSY_MSG, 409, TP_BUSY_MSG, 409, TP_BUSY_MSG, "filled", 1, ["e8_order_place"]]);

  let releaseC;
  const holdC = new Promise((res) => { releaseC = res; });
  let g = 0;
  const wOrder = { id: SL_ID, symbol: "BTCUSD", side: "BUY", orderType: "STOP", amount: 0.2, limitPrice: 50400, status: "VALIDATED", clientOrderId: SL_CID };
  const t2 = makeOne({ e8: { e8_order_get: () => (++g === 1 ? { order: wOrder } : { order: Object.assign({}, wOrder, { status: "CANCELLED" }) }), e8_order_cancel: () => holdC.then(() => ({ ok: true })) } });
  const pc = tradePanelPost(t2.env, t2.st, NOW, { action: "cancel", clientOrderId: CID2, accountName: SIM_NAME, orderId: SL_ID }, t2.opts);
  await new Promise((res) => setTimeout(res, 25));
  const rC2 = await tradePanelPost(t2.env, t2.st, NOW, { action: "cancel", clientOrderId: "btmm-m4z1ad-22bb", accountName: SIM_NAME, orderId: SL_ID }, t2.opts);
  const rCl2 = await tradePanelPost(t2.env, t2.st, NOW, { action: "close", clientOrderId: "btmm-m4z1ae-33cc", accountName: SIM_NAME, symbol: "BTCUSD" }, t2.opts);
  const rRec = await tradePanelPost(t2.env, t2.st, NOW, { action: "reconcile", clientOrderId: CID }, t2.opts);
  const mid = JSON.parse(t2.env.ALERTS.map.get(TRADE_PANEL_KEY)).actions;
  releaseC();
  const c1 = await pc;
  eq("busy: cancel in flight -> second cancel + close + reconcile 409 busy; action saved 'sending' first; cancel once", [mid.length, mid[0].status, rC2.status, rC2.body.error, rCl2.status, rCl2.body.error, rRec.status, rRec.body.error, c1.status, c1.body.action.status, callsOf(t2, "e8_order_cancel").length], [1, "sending", 409, TP_BUSY_MSG, 409, TP_BUSY_MSG, 409, TP_BUSY_MSG, 200, "done", 1]);

  // route guard: non-loopback 403 for the new actions, unknown action 400, no E8 key 502
  const env = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const call = (p, opts) => worker.fetch(new Request("http://phone.local" + p, opts), env, { waitUntil() {} });
  const postNoLocal = (body) => call("/api/trade-panel", { method: "POST", headers: { "x-ui-key": "ui-key-test", "content-type": "application/json" }, body: JSON.stringify(body) });
  let res = await postNoLocal({ action: "cancel", clientOrderId: CID2, accountName: SIM_NAME, orderId: SL_ID });
  const j1 = await res.json();
  eq("route: POST cancel without loopback header -> 403", [res.status, j1.ok], [403, false]);
  res = await postNoLocal({ action: "close", clientOrderId: CID2, accountName: SIM_NAME, symbol: "BTCUSD" });
  eq("route: POST close without loopback header -> 403", res.status, 403);
  res = await postNoLocal({ action: "close_all", clientOrderId: CID2, accountName: SIM_NAME });
  eq("route: POST close_all without loopback header -> 403", res.status, 403);
  const LOCAL = { "x-btmm-local": "1", "content-type": "application/json" };
  res = await call("/api/trade-panel", { method: "POST", headers: LOCAL, body: JSON.stringify({ action: "wat" }) });
  eq("route: unknown action -> 400 (bad body message lists cancel / close / close_all)", [res.status, (await res.json()).error.indexOf("cancel") > 0], [400, true]);
  res = await call("/api/trade-panel", { method: "POST", headers: LOCAL, body: JSON.stringify({ action: "cancel", clientOrderId: CID2, accountName: SIM_NAME, orderId: SL_ID }) });
  eq("route: POST cancel (no E8 key) -> 502 not ready, no network", [res.status, (await res.json()).error], [502, "E8 is not ready on the phone server."]);
}

// ------------------------------------------------------------------ 8. routes, tap label, phone_server loopback
{
  const routeTicks = { ts: Math.floor(Date.now() / 1000) - 30, q: { BTCUSD: { bid: 49946.82, ask: 49951.2 }, GBPUSD: { bid: 1.26702, ask: 1.26734 }, NSDQ: { bid: 25000, ask: 25002 } } };
  let env = mkEnv({ doc: docEnabled(), state: mkSt(true, { ticks: routeTicks }), key: null });
  const call = (p, opts) => worker.fetch(new Request("http://phone.local" + p, opts), env, { waitUntil() {} });
  const LOCAL = { "x-btmm-local": "1", "content-type": "application/json" };
  const post = (body, headers = LOCAL) => call("/api/trade-panel", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
  let res = await call("/api/trade-panel");
  let j = await res.json();
  eq("route GET without loopback header -> 403", [res.status, j.ok, j.error], [403, false, "Forbidden: only the trade panel on this phone can use this route."]);
  res = await call("/api/trade-panel", { headers: { "x-ui-key": "ui-key-test" } });
  eq("route GET with only x-ui-key -> 403", res.status, 403);
  res = await post({ action: "arm", on: false }, { "x-ui-key": "ui-key-test", "content-type": "application/json" });
  eq("route POST with only x-ui-key -> 403", res.status, 403);
  res = await call("/api/trade-panel", { method: "PUT", headers: LOCAL, body: "{}" });
  eq("route PUT -> 405", res.status, 405);
  res = await call("/api/trade-panel", { headers: LOCAL });
  j = await res.json();
  eq("route GET loopback (no E8 key): 200 view, no network", [res.status, j.ok, j.v, j.account.name, j.limits, j.enabled, j.reason, j.watch.length, j.watch[0].live, j.watch[0].marketOpen], [200, true, 1, SIM_NAME, null, true, "E8 is not ready on the phone server.", 3, true, null]);
  res = await call("/trade");
  eq("route /trade does not exist -> 404", res.status, 404);
  res = await call("/trade-panel");
  eq("route /trade-panel page does not exist -> 404", res.status, 404);
  res = await post({ action: "arm", on: false });
  j = await res.json();
  eq("route POST arm off loopback -> 200, saved false", [res.status, j.ok, j.enabled, JSON.parse(env.ALERTS.map.get(TRADE_PANEL_KEY)).enabled], [200, true, false, false]);
  res = await post(orderBody());
  j = await res.json();
  eq("route POST order with trading OFF -> 409, no network", [res.status, j.ok, j.error], [409, false, TP_OFF_MSG]);
  res = await post(orderBody({ accountName: "SIM-OTHER0000000" }));
  j = await res.json();
  eq("route POST order after arm off -> still trading OFF (409)", [res.status, j.error], [409, TP_OFF_MSG]);
  // write enabled true in KV, no E8 key: account name gate first, then E8 not ready
  await env.ALERTS.put(TRADE_PANEL_KEY, JSON.stringify(docEnabled()));
  res = await post(orderBody({ accountName: "SIM-OTHER0000000" }));
  j = await res.json();
  eq("route POST order wrong accountName (no E8 key) -> 409 account changed first", [res.status, j.error], [409, TP_ACCOUNT_CHANGED_MSG]);
  res = await post(orderBody());
  j = await res.json();
  eq("route POST order (no E8 key) -> 502 not ready, no network", [res.status, j.error], [502, "E8 is not ready on the phone server."]);
  res = await post("not json");
  eq("route POST bad JSON -> 400", res.status, 400);
  res = await post({ action: "arm", on: true }, LOCAL);
  eq("route POST arm on without E8 key -> 502", [res.status, (await res.json()).error], [502, "E8 is not ready on the phone server."]);
  // kill switch OFF gate + auto disarm, no network
  env = mkEnv({ doc: docEnabled(), kill: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null }, state: mkSt(), key: null });
  res = await post(orderBody());
  j = await res.json();
  eq("route POST order with kill switch OFF -> 409 KILL_MSG, disarmed in KV", [res.status, j.error, JSON.parse(env.ALERTS.map.get(TRADE_PANEL_KEY)).enabled], [409, KILL_MSG, false]);

  // AI Desk tap: which:"trade" accepted and labelled; existing labels unchanged
  eq("desk tap: cat trade accepted + label", [checkDeskTap({ k: "cat", which: "trade" }), deskTapLabel({ k: "cat", which: "trade" }), deskTapLabel({ k: "cat", which: "ai" }), deskTapLabel({ k: "cat", which: "dash" })], [{ ok: true, tap: { k: "cat", which: "trade" } }, "AI Desk menu \u00b7 TRADE", "AI Desk menu \u00b7 AI DESK", "AI Desk menu \u00b7 DASHBOARDS"]);
  const kvTap = fakeKV();
  const tapRes = await addDeskTap({ ALERTS: kvTap }, NOW, { k: "cat", which: "trade" });
  eq("desk tap: saved with TRADE label", [tapRes.ok, tapRes.label, JSON.parse(kvTap.map.get("ai_desk_taps")).taps[0].label], [true, "AI Desk menu \u00b7 TRADE", "AI Desk menu \u00b7 TRADE"]);
}
{
  // phone_server: loopback sets x-btmm-local: 1 and drops a spoofed value
  let seen = null;
  const fakeWorker = {
    async fetch(request) {
      seen = request.headers.get("x-btmm-local");
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    },
  };
  const app = createApp({ worker: fakeWorker, env: { ALERTS: fakeKV() }, tickenabled: false, log: () => {} });
  let addr = null;
  try {
    addr = await app.start(0, "127.0.0.1");
    const rr = await realFetch("http://127.0.0.1:" + addr.port + "/api/trade-panel", { headers: { "x-btmm-local": "0" } });
    eq("phone_server: loopback sets x-btmm-local 1, drops spoofed 0", [rr.status, seen], [200, "1"]);
  } finally {
    await app.close();
  }
}

// ------------------------------------------------------------------ 9. e8Call error classes + timeout
{
  const env = { E8_API_KEY: "test-key" };
  const calls = [];
  const mock = (fn) => { globalThis.fetch = async (url, init) => { calls.push({ url, init }); return fn(url, init); }; };
  const rpcOk = (payload) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(payload) }] } }), { status: 200 });
  const catchErr = async (tool, args, opts) => {
    try { await e8Call(env, tool, args, opts); } catch (e) { return e; }
    return null;
  };
  try {
    // normal two-argument call
    mock(() => rpcOk({ ok: true, items: [1] }));
    let out = await e8Call(env, "e8_account_limits", { accountId: "a" });
    eq("e8Call normal: payload returned, Authorization header, no signal without opts", [out, calls[0].init.headers.authorization, calls[0].init.signal === undefined, calls[0].init.method], [{ ok: true, items: [1] }, "Bearer test-key", true, "POST"]);
    // timeout abort
    let sawSignal = false;
    globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
      if (init && init.signal) { sawSignal = true; init.signal.addEventListener("abort", () => { const e = new Error("aborted"); e.name = "AbortError"; reject(e); }); }
    });
    let err = await catchErr("e8_order_place", {}, { timeoutMs: 25 });
    ok("e8Call timeout: errKind timeout, unknownOutcome, message", sawSignal && err && err.errKind === "timeout" && err.unknownOutcome === true && /timeout after 25 ms/.test(err.message) && classifyE8Error(err) === "unknown");
    // HTTP 500
    mock(() => new Response("oops", { status: 500 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call HTTP 500: http kind, status, unknownOutcome, classified unknown", err && err.errKind === "http" && err.httpStatus === 500 && err.unknownOutcome === true && classifyE8Error(err) === "unknown" && /E8 HTTP 500/.test(err.message));
    // HTTP 429
    mock(() => new Response("{}", { status: 429, headers: { "retry-after": "5" } }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call HTTP 429: keeps rate-limit message, definite rejection", err && err.errKind === "http" && err.httpStatus === 429 && err.unknownOutcome === false && err.message === "E8 rate limited (429), retry-after 5" && classifyE8Error(err) === "rejected");
    // HTTP 403
    mock(() => new Response("{}", { status: 403 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call HTTP 403: keeps credential message, fatal, definite rejection", err && err.errKind === "http" && err.httpStatus === 403 && err.fatal === true && err.unknownOutcome === false && err.message === "E8 credential rejected (403)" && classifyE8Error(err) === "rejected");
    // HTTP 400 with detail
    mock(() => new Response(JSON.stringify({ error: { message: "bad symbol" } }), { status: 400 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call HTTP 400: definite rejection with detail text", err && err.httpStatus === 400 && err.unknownOutcome === false && /bad symbol/.test(err.message) && classifyE8Error(err) === "rejected");
    // JSON-RPC error (HTTP 200)
    mock(() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "Insufficient permissions" } }), { status: 200 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call JSON-RPC error: same message, fatal, rpcCode, definite rejection", err && err.errKind === "rpc" && err.rpcCode === -32000 && err.fatal === true && err.message === "e8_order_place: Insufficient permissions" && classifyE8Error(err) === "rejected");
    mock(() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32001, message: "Market closed" } }), { status: 200 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call JSON-RPC error (non-fatal): message + rejected class", err && err.errKind === "rpc" && !err.fatal && err.message === "e8_order_place: Market closed" && classifyE8Error(err) === "rejected");
    // result.isError
    mock(() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: "Insufficient permissions" }] } }), { status: 200 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call result.isError: errKind result + message + rejected class", err && err.errKind === "result" && err.message === "e8_order_place: Insufficient permissions" && classifyE8Error(err) === "rejected");
    // non-JSON 200
    mock(() => new Response("not json", { status: 200 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call non-JSON 200: parse kind, unknownOutcome, unknown class", err && err.errKind === "parse" && err.unknownOutcome === true && /non-JSON/.test(err.message) && classifyE8Error(err) === "unknown");
    // empty result
    mock(() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [] } }), { status: 200 }));
    err = await catchErr("e8_order_place", {});
    ok("e8Call empty result: empty kind, unknownOutcome, unknown class", err && err.errKind === "empty" && err.unknownOutcome === true && err.message === "e8_order_place: empty result" && classifyE8Error(err) === "unknown");
    // network failure
    globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
    err = await catchErr("e8_account_limits", {});
    ok("e8Call network error: network kind, unknownOutcome, original message kept", err && err.errKind === "network" && err.unknownOutcome === true && err.message === "fetch failed" && classifyE8Error(err) === "unknown");
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ------------------------------------------------------------------ 13. open positions for the widgets (v3.73)
{
  clearTradePanelCache();
  const e8 = mkE8({ e8_positions_list: { positions: [{ symbol: "DOW", side: "sell", size: 2, entryPrice: 50353.11, markPrice: 50424.14, unrealizedPnl: -710.3 }] } });
  const env = mkEnv({ doc: docEnabled(), state: mkSt() });
  const v = await openPositionsView(env, NOW, { e8, nowMs: NOW_MS });
  eq("open positions view: DOW row with live pnl", [v.ok, v.account, v.positions, v.error, e8.calls.map((c) => c.tool)], [true, SIM_ID, [{ symbol: "DOW", side: "SELL", lots: 2, entryPrice: 50353.11, markPrice: 50424.14, pnl: -710.3, margin: null, leverage: null }], "", ["e8_positions_list"]]);
  const v2 = await openPositionsView(env, NOW + 5, { e8, nowMs: NOW_MS + 5000 });
  eq("open positions view: cached 15 s, no E8 call", [v2.ok, v2.positions.length, e8.calls.length], [true, 1, 1]);
  // The trade panel view shares the same 15 s positions cache.
  await tradePanelView(env, mkSt(), NOW + 8, { e8, nowMs: NOW_MS + 8000 });
  eq("open positions view: trade panel view did not refetch positions inside 15 s", e8.calls.filter((c) => c.tool === "e8_positions_list").length, 1);
  // Failure after a good reply keeps the last list and reports the error.
  const e8f = mkE8({ e8_positions_list: () => { throw e8Err("e8_positions_list: down"); } });
  const vf = await openPositionsView(env, NOW + 20, { e8: e8f, nowMs: NOW_MS + 20000 });
  eq("open positions view: failure keeps last list + error", [vf.ok, vf.positions.length, vf.positions[0].symbol, vf.error], [true, 1, "DOW", "E8 positions failed: down"]);
  // No E8 key: empty list + error, no network.
  const envN = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const e8n = mkE8();
  const vn = await openPositionsView(envN, NOW, { e8: e8n, nowMs: NOW_MS });
  eq("open positions view: no E8 key -> empty list + error, no E8 call", [vn.ok, vn.account, vn.positions, vn.error, e8n.calls.length], [true, SIM_ID, [], "E8 is not ready on the phone server.", 0]);
  // No account: empty list + error.
  const envA = mkEnv({ doc: docEnabled(), state: mkSt(), tp: { ...tpState(), activeAccountId: null } });
  const va = await openPositionsView(envA, NOW, { e8, nowMs: NOW_MS });
  eq("open positions view: no active account -> empty list + error", [va.ok, va.account, va.positions, va.error], [true, null, [], TP_NO_ACCOUNT_MSG]);

  // Route: loopback only, GET only.
  const envR = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const call = (p, opts) => worker.fetch(new Request("http://phone.local" + p, opts), envR, { waitUntil() {} });
  let res = await call("/api/open-positions");
  eq("route GET /api/open-positions without loopback header -> 403", [res.status, (await res.json()).ok], [403, false]);
  res = await call("/api/open-positions", { headers: { "x-ui-key": "ui-key-test" } });
  eq("route GET /api/open-positions with only x-ui-key -> 403", res.status, 403);
  res = await call("/api/open-positions", { headers: { "x-btmm-local": "1" } });
  let j = await res.json();
  eq("route GET /api/open-positions loopback (no E8 key) -> 200 empty list + error", [res.status, j.ok, j.account, j.positions, j.error], [200, true, SIM_ID, [], "E8 is not ready on the phone server."]);
  res = await call("/api/open-positions", { method: "POST", headers: { "x-btmm-local": "1", "content-type": "application/json" }, body: "{}" });
  eq("route POST /api/open-positions -> 405", res.status, 405);
}

// ------------------------------------------------------------------ 20. v3.81: Pair Chart order dots view
{
  // ET day start: EST (UTC-5), EDT (UTC-4) and the midnight ET boundary.
  eq("etDayStartSec: 16:00 UTC Dec 27 (EST) -> 05:00 UTC same day", etDayStartSec(NOW), NOW - 11 * 3600);
  eq("etDayStartSec: 00:00 ET = same day; 1 s before = the day before", [etDayStartSec(NOW - 11 * 3600), etDayStartSec(NOW - 11 * 3600 - 1), etDayStartSec(NOW - 35 * 3600 - 1)], [NOW - 11 * 3600, NOW - 35 * 3600, NOW - 59 * 3600]);
  eq("etDayStartSec: 12:00 UTC Jul 1 (EDT) -> 04:00 UTC same day", etDayStartSec(Date.UTC(2026, 6, 1, 12, 0, 0) / 1000), Date.UTC(2026, 6, 1, 4, 0, 0) / 1000);

  clearTradePanelCache();
  const todayStart = NOW - 11 * 3600;
  const iso = (s) => new Date(s * 1000).toISOString();
  const P_DOW = posRow({ symbol: "DOW", side: "short", size: 2, entryPrice: 50353.11, markPrice: 50469.89, unrealizedPnl: -1167.8 });
  const workEntry = { id: "w-entry", symbol: "DOW", side: "buy", orderType: "LIMIT", amount: "1", limitPrice: "50200.5", status: "PENDING", clientOrderId: "btmm-work-1", createdAt: NOW - 60 };
  const workDup = { id: "w-dup", symbol: "DOW", side: "buy", orderType: "LIMIT", amount: "1", limitPrice: "50353.11", status: "PENDING", clientOrderId: "btmm-work-2", createdAt: NOW - 50 };
  const workSl = slRow({ id: "w-sl", symbol: "BTCUSD", limitPrice: 51000 });
  const workTp = tpRow({ id: "w-tp", symbol: "BTCUSD", limitPrice: 46000 });
  const filledToday = [
    { id: "f1", symbol: "DOW", side: "sell", amount: "2", status: "FILLED", clientOrderId: "btmm-my98pmkx-cc39", executedPrice: "50462.76", limitPrice: "50462.76", matchedAt: iso(NOW - 3600) },
    { id: "f2", symbol: "DOW", side: "buy", amount: "0.25", status: "FILLED", clientOrderId: "tp-2c8a-DOW:9", executedPrice: "50393.08", limitPrice: "50395.32", matchedAt: iso(NOW - 1800) },
    { id: "f3", symbol: "BTCUSD", side: "sell", amount: "0.05", status: "FILLED", clientOrderId: "btmm-asia-btc-1", executedPrice: "48000.25", matchedAt: iso(todayStart) },
    { id: "f4", symbol: "DOW", side: "sell", amount: "0.49", status: "FILLED", clientOrderId: "btmm-old-1", executedPrice: "50000.5", matchedAt: iso(todayStart - 1) },
    { id: "f6", symbol: "BTCUSD", side: "buy", amount: "0.2", status: "FILLED", clientOrderId: "sl-2c8a-BTCUSD:7", executedPrice: "50505.25", matchedAt: iso(NOW - 900) },
  ];
  const e8 = mkE8({
    e8_orders_list: (args) => {
      if (args.status === "FILLED") return { orders: args.page === 1 ? filledToday : [], pagination: { page: args.page, pageSize: 100, total: filledToday.length } };
      return args.status === "PENDING" ? { orders: [workEntry, workDup] } : { orders: [workSl, workTp] };
    },
    e8_positions_list: { positions: [posRow(), P_DOW] },
  });
  const env = mkEnv({ doc: docEnabled(), state: mkSt() });
  const v = await chartOrdersView(env, NOW, { e8, nowMs: NOW_MS });
  eq("chart orders: ok, account, dayStart, no error", [v.ok, v.account, v.dayStart, v.error], [true, SIM_ID, todayStart, ""]);
  eq("chart orders: E8 calls = positions, PENDING, VALIDATED, FILLED page 1", e8.calls.map((c) => c.tool + ":" + (c.args.status || "")), ["e8_positions_list:", "e8_orders_list:PENDING", "e8_orders_list:VALIDATED", "e8_orders_list:FILLED"]);
  eq("chart orders: DOW dots = working entry, position entry (deduped), TP fill, entry fill; no yesterday ET fill", v.pairs.DOW, [
    { k: "o", p: 50200.5 }, { k: "o", p: 50353.11 }, { k: "t", p: 50393.08 }, { k: "o", p: 50462.76 },
  ]);
  eq("chart orders: BTCUSD dots = working TP, entry fill at 00:00 ET, position entry, SL fill, working SL", v.pairs.BTCUSD, [
    { k: "t", p: 46000 }, { k: "o", p: 48000.25 }, { k: "o", p: 50128.71 }, { k: "s", p: 50505.25 }, { k: "s", p: 51000 },
  ]);
  eq("chart orders: XAUUSD none, no other pairs", Object.keys(v.pairs).sort(), ["BTCUSD", "DOW"]);
  const n1 = e8.calls.length;
  const v2 = await chartOrdersView(env, NOW + 30, { e8, nowMs: NOW_MS + 30000 });
  eq("chart orders: cached 60 s, no new E8 call", [v2.ok, e8.calls.length, v2.pairs.DOW.length], [true, n1, 4]);
  await tradePanelView(env, mkSt(), NOW + 8, { e8, nowMs: NOW_MS + 8000 });
  eq("chart orders: trade panel view reuses the positions + orders caches set by the chart view", [e8.calls.filter((c) => c.tool === "e8_positions_list").length, e8.calls.filter((c) => c.args.status === "PENDING").length, e8.calls.filter((c) => c.args.status === "VALIDATED").length], [1, 1, 1]);
  const n2 = e8.calls.length;
  await chartOrdersView(env, NOW + 61, { e8, nowMs: NOW_MS + 61000 });
  eq("chart orders: after 60 s refetched (positions, PENDING, VALIDATED, FILLED)", e8.calls.slice(n2).map((c) => c.tool + ":" + (c.args.status || "")), ["e8_positions_list:", "e8_orders_list:PENDING", "e8_orders_list:VALIDATED", "e8_orders_list:FILLED"]);

  // Filled today on page 1 = 100 rows -> page 2 is read too, then stops.
  clearTradePanelCache();
  const full = [];
  for (let i = 0; i < 100; i++) full.push({ id: "p1-" + i, symbol: "DOW", side: "buy", executedPrice: "50400", clientOrderId: "btmm-p1-" + i, matchedAt: iso(NOW - 60 - i) });
  const e8p = mkE8({
    e8_orders_list: (args) => {
      if (args.status === "FILLED") {
        if (args.page === 1) return { orders: full, pagination: { page: 1, pageSize: 100, total: 101, totalPages: 2 } };
        return { orders: [{ id: "p2-0", symbol: "DOW", side: "sell", executedPrice: "50300.5", clientOrderId: "btmm-p2-0", matchedAt: iso(todayStart + 5) }], pagination: { page: 2, pageSize: 100, total: 101, totalPages: 2 } };
      }
      return { orders: [] };
    },
    e8_positions_list: { positions: [] },
  });
  const vp = await chartOrdersView(env, NOW, { e8: e8p, nowMs: NOW_MS });
  eq("chart orders: full page 1 -> page 2 read, 2 DOW dots", [e8p.calls.filter((c) => c.args.status === "FILLED").map((c) => c.args.page), vp.pairs.DOW], [[1, 2], [{ k: "o", p: 50300.5 }, { k: "o", p: 50400 }]]);

  // Filled orders failure: position + working dots stay, error is reported.
  clearTradePanelCache();
  const e8f = mkE8({
    e8_orders_list: (args) => { if (args.status === "FILLED") throw e8Err("e8_orders_list: down"); return { orders: [] }; },
    e8_positions_list: { positions: [P_DOW] },
  });
  const vf = await chartOrdersView(env, NOW, { e8: e8f, nowMs: NOW_MS });
  eq("chart orders: filled list failure keeps position dots + error", [vf.ok, vf.pairs.DOW, vf.error], [true, [{ k: "o", p: 50353.11 }], "E8 filled orders failed: down"]);

  // No E8 key: empty pairs + error, no E8 call.
  const envN = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const e8n = mkE8();
  const vn = await chartOrdersView(envN, NOW, { e8: e8n, nowMs: NOW_MS });
  eq("chart orders: no E8 key -> empty pairs + error, no E8 call", [vn.ok, vn.account, vn.pairs, vn.error, e8n.calls.length], [true, SIM_ID, {}, "E8 is not ready on the phone server.", 0]);
  // No active account: empty pairs + error.
  const envA = mkEnv({ doc: docEnabled(), state: mkSt(), tp: { ...tpState(), activeAccountId: null } });
  const va = await chartOrdersView(envA, NOW, { e8, nowMs: NOW_MS });
  eq("chart orders: no active account -> empty pairs + error", [va.ok, va.account, va.pairs, va.error], [true, null, {}, TP_NO_ACCOUNT_MSG]);

  // Route: loopback only, GET only.
  const envR = mkEnv({ doc: docEnabled(), state: mkSt(), key: null });
  const call = (p, opts) => worker.fetch(new Request("http://phone.local" + p, opts), envR, { waitUntil() {} });
  let res = await call("/api/chart-orders");
  eq("route GET /api/chart-orders without loopback header -> 403", [res.status, (await res.json()).ok], [403, false]);
  res = await call("/api/chart-orders", { headers: { "x-ui-key": "ui-key-test" } });
  eq("route GET /api/chart-orders with only x-ui-key -> 403", res.status, 403);
  res = await call("/api/chart-orders", { headers: { "x-btmm-local": "1" } });
  let jc = await res.json();
  eq("route GET /api/chart-orders loopback (no E8 key) -> 200 empty pairs + error", [res.status, jc.ok, jc.account, jc.pairs, jc.error, typeof jc.dayStart], [200, true, SIM_ID, {}, "E8 is not ready on the phone server.", "number"]);
  res = await call("/api/chart-orders", { method: "POST", headers: { "x-btmm-local": "1", "content-type": "application/json" }, body: "{}" });
  eq("route POST /api/chart-orders -> 405", res.status, 405);
}

console.log(failed ? "\n" + failed + " FAILED" : "\nALL PASS");
process.exit(failed ? 1 : 0);
