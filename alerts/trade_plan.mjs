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
export const SYNC_EVERY_SEC = 600;
export const SYNC_MIN_GAP_SEC = 20;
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
 * The 17-step ladder for a starting balance and 3 TP pips. Numbers use the
 * sheet precision: target 4 decimals, profit 6, lots 10 (all from the
 * unrounded values). Sheet column layout: month mark (1MONTH on step 8,
 * 2MONTH on step 17), step, balance (target), profit, lots TP1 / TP2 / TP3.
 */
export function ladderFor(base, tps = PLAN.tp) {
  const out = [];
  let prev = base;
  for (let n = 1; n <= PLAN.steps; n++) {
    const target = base * Math.pow(1 + PLAN.stepPct, n);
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

/** Turn a raw KV value into a valid state object (never null). */
export function normalizeState(raw) {
  const st = emptyTradePlanState();
  if (!raw || typeof raw !== "object") return st;
  if (raw.v !== TRADE_PLAN_VERSION) return st;
  st.activeAccountId = raw.activeAccountId ? String(raw.activeAccountId) : null;
  st.accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  st.accountsAt = Number(raw.accountsAt) || 0;
  st.tps = normTps(raw.tps) || PLAN.tp.slice();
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

// ---------- view ----------

export function tradePlanView(state, now) {
  const st = normalizeState(state);
  const nowSec = now || Math.floor(Date.now() / 1000);
  const acc = activeAccount(st);
  const snap = acc && acc.snap && typeof acc.snap === "object" ? acc.snap : null;
  const balance = snap && num(snap.balance) !== null ? num(snap.balance) : null;
  const base = acc && num(acc.base) !== null && num(acc.base) > 0 ? num(acc.base) : PLAN.start;
  const ladder = ladderFor(base, st.tps);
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
      stepPct: PLAN.stepPct,
      monthStep: PLAN.monthStep,
      month2Step: PLAN.month2Step,
      tpLabels: tpLabelsFor(st.tps),
    },
    activeAccountId: st.activeAccountId || null,
    accounts,
    tps: st.tps.slice(),
    presets: TP_PRESETS.map((x) => x.slice()),
    linked: !!acc,
    base,
    since: acc ? acc.since || 0 : 0,
    balance,
    equity: snap && num(snap.equity) !== null ? num(snap.equity) : balance,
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
<meta name="theme-color" content="#0b1220">
<title>BTMMHACK - Trade Plan</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b1220; color: #e6edf6; font: 14px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  header { padding: 13px 14px 10px; border-bottom: 1px solid #1d2b44; position: sticky; top: 0; background: #0b1220ee; backdrop-filter: blur(6px); z-index: 5; }
  h1 { margin: 0; font-size: 18px; letter-spacing: .3px; }
  h1 span { color: #4da3ff; }
  .sub { color: #8aa0bd; font-size: 12px; margin-top: 3px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
  a.btn { background: #17325a; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 6px 10px; font-size: 12px; text-decoration: none; }
  button { background: #17325a; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; }
  button.on { background: #1f5aa8; border-color: #4da3ff; color: #fff; font-weight: 700; }
  button.warn { background: #4a1d1d; border-color: #a33c3c; }
  button:disabled { opacity: .5; cursor: default; }
  input[type=number] { width: 74px; background: #0c1627; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 5px 7px; font-size: 12px; }
  .pill { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: .4px; padding: 3px 9px; border-radius: 999px; border: 1px solid #2b4e82; background: #0c1627; color: #8aa0bd; }
  .pill.green { color: #7ee2a8; border-color: #2e9e57; }
  .pill.amber { color: #ffd84d; border-color: #a97f12; }
  .pill.red { color: #ffb1bf; border-color: #7f1d2d; }
  .pill.gray { color: #8aa0bd; border-color: #2b4e82; }
  main { padding: 10px 10px 40px; max-width: 1080px; margin: 0 auto; }
  .banner { border-radius: 10px; padding: 9px 11px; margin: 8px 0; font-size: 13px; }
  .banner.err { background: #3b1219; border: 1px solid #7f1d2d; color: #ffc9d2; }
  .banner.ok { background: #10233d; border: 1px solid #1e3a61; color: #b8d4f5; }
  .banner.warn { background: #2a2108; border: 1px solid #a97f12; color: #ffe9a3; }
  .card { border: 1px solid #1d2b44; border-radius: 12px; background: #101a2d; padding: 12px 14px; margin-top: 10px; }
  .big { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: .3px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px 14px; margin-top: 8px; }
  .k { color: #8aa0bd; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
  .v { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .v.pos { color: #7ee2a8; }
  .v.neg { color: #ff9fb0; }
  .bar { height: 8px; border-radius: 999px; background: #0c1627; border: 1px solid #1d2b44; overflow: hidden; margin-top: 8px; }
  .bar > i { display: block; height: 100%; background: linear-gradient(90deg, #1f5aa8, #4da3ff); }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .6px; color: #8aa0bd; margin: 18px 0 0; }
  .wrap { overflow-x: auto; border: 1px solid #1d2b44; border-radius: 12px; background: #101a2d; margin-top: 8px; }
  table { width: 100%; border-collapse: collapse; min-width: 560px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: #8aa0bd; padding: 8px 8px; border-bottom: 1px solid #1d2b44; border-right: 1px solid #22314d; white-space: nowrap; }
  td { padding: 7px 8px; border-top: 1px dashed #1b2a42; border-right: 1px solid #22314d; font-size: 13px; vertical-align: top; }
  td.r, th.r { text-align: right; font-variant-numeric: tabular-nums; }
  td.t { white-space: nowrap; font-variant-numeric: tabular-nums; }
  th:last-child, td:last-child { border-right: 0; }
  tr.now td { background: #12294a; border-right-color: #2f5a91; }
  tr.done td { color: #7f95b3; }
  .win { color: #7ee2a8; font-weight: 700; }
  .loss { color: #ff9fb0; font-weight: 700; }
  .flat { color: #ffd84d; font-weight: 700; }
  .muted { color: #7f95b3; font-size: 12px; }
  footer { color: #7f95b3; font-size: 12px; margin-top: 14px; line-height: 1.6; }
  footer a { color: #8cc4ff; }
</style>
</head>
<body>
<header>
  <h1>BTMMHACK <span>&middot; Trade Plan</span></h1>
  <div class="sub">PROP FUNDING TRADE PLAN from TradePlan.xlsx, scaled to the linked E8 account balance and synced every 10 minutes. Read only on the E8 side: no orders. Not financial advice.</div>
  <div class="row">
    <span id="state" class="pill gray">LOADING</span>
    <span id="acctInfo" class="muted"></span>
    <span id="autoInfo" class="muted"></span>
  </div>
  <div class="row">
    <a class="btn" href="/">Weekly alerts</a>
    <a class="btn" href="/tracker">ADR tracker</a>
    <a class="btn" href="/news">News</a>
    <a class="btn" href="/asia">Asia report</a>
    <a class="btn" href="/box">Box sweeps</a>
    <a class="btn" href="/api/trade-plan">JSON</a>
  </div>
</header>
<main>
  <div id="banner" class="banner ok">Loading trade plan...</div>
  <div id="editNote" class="muted"></div>

  <h2>Account</h2>
  <div class="row" id="accts"></div>

  <h2>Plan</h2>
  <div class="card" id="card"><div class="muted">Loading...</div></div>

  <h2>Controls</h2>
  <div class="card">
    <div class="row">
      <button id="syncBtn">Sync now</button>
      <span class="muted">|</span>
      <span class="muted">TP pips</span>
      <input id="tp0" type="number" min="1" max="100000" step="0.01">
      <input id="tp1" type="number" min="1" max="100000" step="0.01">
      <input id="tp2" type="number" min="1" max="100000" step="0.01">
      <button id="saveTp">Save TP</button>
      <span class="muted">|</span>
      <button id="resetBtn" class="warn">Reset log</button>
    </div>
    <div id="msg" class="muted" style="margin-top:6px"></div>
  </div>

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

  <h2>Ladder</h2>
  <div class="wrap"><table>
    <thead><tr><th>Step</th><th class="r">Target balance</th><th class="r">Profit</th><th class="r">Lots TP1</th><th class="r">Lots TP2</th><th class="r">Lots TP3</th><th>Mark</th></tr></thead>
    <tbody id="ladderRows"></tbody>
  </table></div>

  <footer>
    Plan imported from TradePlan.xlsx, sheet "11", PROP FUNDING TRADE PLAN, $500,000 block: 17 steps, +0.5% per step, 1 MONTH at step 8, 2 MONTH at step 17, TP 50 / 375 / 250 pips (Forex / Index / N/A). Lots = step profit / (10 x TP pips).
    The ladder starts from the account balance when the account was linked (or last reset). The step is the first ladder target above the real account balance.
    The auto log is rebuilt from the E8 order history (FILLED and SETTLED orders with a realized P&amp;L); open trades and P&amp;L come from the E8 positions list. Sync runs every 10 minutes on the phone server and on Sync now. Research UI only; no orders. Not financial advice.
  </footer>
</main>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var V = null;
  var resetArmed = 0;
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
  function etTime(sec) {
    if (!sec) return "\u2014";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(sec * 1000)) + " ET";
    } catch (e) { return String(sec); }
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
    $("acctInfo").textContent = acct ? (acct.name + " \u00b7 " + (acct.status || "?") + (acct.type ? " \u00b7 " + acct.type : "")) : "no account linked yet";
    $("autoInfo").textContent = V.auto.lastAt ? ("sync " + etTime(V.auto.lastAt) + (V.auto.lastOk === false ? " FAILED" : " ok") + " \u00b7 " + V.auto.calls + " E8 calls") : "not synced yet";
    if (KEY) $("editNote").textContent = "";
    else $("editNote").textContent = "Read-only here. Open this page on the phone (127.0.0.1:8787/trade-plan) or add ?key=YOUR_UI_KEY to the link to use the buttons.";

    // Banner: sync error or state.
    if (V.auto.lastErr) { $("banner").className = "banner err"; $("banner").textContent = "Sync error: " + V.auto.lastErr + " (showing the last good snapshot)"; }
    else if (!V.linked) { $("banner").className = "banner warn"; $("banner").textContent = "No account linked yet. Tap Sync now to read the E8 accounts, or wait for the 10-minute sync."; }
    else { $("banner").className = "banner ok"; $("banner").textContent = "Synced with E8. Balance " + money(V.balance, cur) + " \u00b7 equity " + money(V.equity, cur) + " \u00b7 " + V.openCount + " open."; }

    // Accounts.
    var ah = "";
    for (var a = 0; a < V.accounts.length; a++) {
      var x = V.accounts[a];
      ah += '<button class="' + (x.selected ? "on" : "") + '" data-acct="' + esc(x.id) + '">' + esc(x.name) + (x.status ? " \u00b7 " + esc(x.status) : "") + "</button>";
    }
    $("accts").innerHTML = ah || '<span class="muted">No E8 accounts loaded yet.</span>';

    // Plan card.
    var cr = V.current;
    var pct = complete ? 100 : Math.max(0, Math.min(100, Math.round(((step - 1) / V.steps) * 100)));
    var netCls = V.stats.net > 0 ? "pos" : V.stats.net < 0 ? "neg" : "";
    $("card").innerHTML =
      '<div class="row" style="margin-top:0">' + pill(V.plan.title + (V.plan.sub ? " \u00b7 " + V.plan.sub : ""), "amber") + pill(complete ? "PLAN COMPLETE" : "STEP " + step + " / " + V.steps, "gray") + '<span class="muted">' + esc(V.monthNote) + "</span></div>" +
      '<div class="big" style="margin-top:8px">' + money(V.balance, cur) + '</div>' +
      '<div class="muted">Account balance' + (V.base !== null ? " \u00b7 ladder base " + money(V.base, cur) + " \u00b7 linked " + etTime(V.since) : "") + "</div>" +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="grid">' +
        '<div><div class="k">Equity</div><div class="v">' + money(V.equity, cur) + "</div></div>" +
        '<div><div class="k">Next target</div><div class="v">' + money(V.nextTarget, cur) + "</div></div>" +
        '<div><div class="k">Need to reach it</div><div class="v">' + (V.remaining === null ? "\u2014" : "+" + money(V.remaining, cur)) + "</div></div>" +
        '<div><div class="k">Step profit</div><div class="v">' + money(cr.profit, cur) + "</div></div>" +
        '<div><div class="k">Open P&amp;L (' + V.openCount + ')</div><div class="v ' + (V.openPnl > 0 ? "pos" : V.openPnl < 0 ? "neg" : "") + '">' + signed(V.openPnl, cur) + "</div></div>" +
        '<div><div class="k">Closed: ' + V.stats.wins + " W / " + V.stats.losses + " L" + (V.stats.flats ? " / " + V.stats.flats + " flat" : "") + '</div><div class="v ' + netCls + '">' + signed(V.stats.net, cur) + "</div></div>" +
      "</div>" +
      '<div class="grid">' +
        '<div><div class="k">Lots at TP ' + esc(V.tps.join(" / ")) + " pips" + (V.plan.tpLabels.join("") ? " (" + esc(V.plan.tpLabels.join(" / ")) + ")" : "") + '</div><div class="v">' + cr.lots.map(lots).join(" \u00b7 ") + "</div></div>" +
      "</div>";

    // TP inputs (only when not focused, so typing is not overwritten).
    for (var t = 0; t < 3; t++) {
      var inp = $("tp" + t);
      if (document.activeElement !== inp) inp.value = V.tps[t];
    }

    // Open trades.
    var oh = "";
    for (var o = 0; o < V.open.length; o++) {
      var p = V.open[o];
      oh += "<tr><td>" + esc(p.sym) + "</td><td>" + esc(p.side) + '</td><td class="r">' + (p.lots === null ? "\u2014" : lots(p.lots)) + '</td><td class="r ' + (p.pnl > 0 ? "win" : p.pnl < 0 ? "loss" : "") + '">' + signed(p.pnl, cur) + "</td></tr>";
    }
    $("openRows").innerHTML = oh || '<tr><td colspan="4" class="muted">No open trades.</td></tr>';

    // Closed trades.
    var ch = "";
    for (var c = 0; c < V.closed.length; c++) {
      var q = V.closed[c];
      var cls = q.result === "WIN" ? "win" : q.result === "LOSS" ? "loss" : "flat";
      ch += '<tr><td class="t">' + esc(etTime(q.at)) + "</td><td>" + esc(q.sym) + "</td><td>" + esc(q.side) + '</td><td class="r">' + (q.lots === null ? "\u2014" : lots(q.lots)) + '</td><td class="r ' + cls + '">' + signed(q.pnl, cur) + '</td><td class="' + cls + '">' + esc(q.result) + "</td></tr>";
    }
    $("closedRows").innerHTML = ch || '<tr><td colspan="6" class="muted">No closed trades yet. Closed trades from the E8 account appear here by themselves.</td></tr>';

    // Ladder.
    var lh = "";
    var curN = step;
    for (var l = 0; l < V.ladder.length; l++) {
      var r = V.ladder[l];
      var isNow = !complete && r.n === curN;
      var isDone = complete || r.n < curN || (V.balance !== null && V.balance >= r.target);
      lh += '<tr class="' + (isNow ? "now" : isDone ? "done" : "") + '"><td>' + r.n + (isNow ? " \u25c0" : "") + '</td><td class="r">' + money(r.target, cur) + '</td><td class="r">' + money(r.profit, cur) + '</td><td class="r">' + lots(r.lots[0]) + '</td><td class="r">' + lots(r.lots[1]) + '</td><td class="r">' + lots(r.lots[2]) + "</td><td>" + (r.month ? esc(r.month) : "") + "</td></tr>";
    }
    $("ladderRows").innerHTML = lh;
    $("resetBtn").textContent = resetArmed ? "Click again to reset" : "Reset log";
  }
  function msg(t, err) { $("msg").textContent = t || ""; $("msg").style.color = err ? "#ff9fb0" : "#7f95b3"; }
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
      if (r && r.ok) { V = r; render(); msg(V.auto.lastOk === false ? ("Sync failed: " + (V.auto.lastErr || "unknown")) : "Synced with E8."); if (V.auto.lastOk === false) $("msg").style.color = "#ff9fb0"; }
      else msg((r && r.error) || "Sync failed", true);
    }).catch(function (e) { msg("Sync failed: " + e, true); });
  });
  $("saveTp").addEventListener("click", function () {
    var tps = [Number($("tp0").value), Number($("tp1").value), Number($("tp2").value)];
    msg("Saving TP pips...");
    post("/api/trade-plan/settings", { tps: tps }).then(function (r) { after(r, "TP pips saved: " + tps.join(" / ") + "."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("resetBtn").addEventListener("click", function () {
    if (!resetArmed) {
      resetArmed = Date.now();
      $("resetBtn").textContent = "Click again to reset";
      msg("Reset clears the log and starts the ladder from the current balance. Click again within 6 s to confirm.");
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
