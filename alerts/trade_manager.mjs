// BTMMHACK Trade Manager 4 Lite (TODO item 17, Option C): typed trade plans,
// an order checklist and phone alerts to move the stop. Alerts only: no
// orders, no close buttons, no spread check. Not financial advice.
//
// KV key trade_manager: { v: 1, updatedAt, plans: { GBPUSD: plan } }
//   plan = { pair, side, entry, sl, tp, lots, be, trail, tpsl,
//            bePips, trailFrom, trailStep, at }
//   side = "BUY" | "SELL"; be / trail / tpsl = the 3 alert switches.
// Watcher state in the big state value (same as st.revAlerts / st.mpAlerts):
//   st.tmAlerts = { v: 1, plans: { GBPUSD: { at, beFired, tpFired, slFired, trailK } } }
//
// Alert type "tm" (kinds: be break-even, trail, tp take profit, sl stop).
// The plan is typed by hand: the E8 open-position feed has no entry price, SL
// or TP, so the manager cannot follow a live E8 order. You move the stop in
// MT4 when the phone tells you. Prices come from the Pair Chart data already
// in the state (fresh tick, else the last 1-minute close): no extra E8 call,
// no new E8 call at all.
// Design: docs/superpowers/specs/2026-12-27-trade-manager-design.md

import { ticksView } from "./pair_chart.mjs";
import { readTradePlan, tradePlanView } from "./trade_plan.mjs";
import { readKillSwitch, KILL_MSG } from "./kill_switch.mjs";

export const TRADE_MANAGER_KEY = "trade_manager";
export const TM_VERSION = 1;
export const TM_ALERTS_VERSION = 1;
export const TM_DEFAULTS = { bePips: 15, trailFrom: 20, trailStep: 10 };
export const TM_SWITCH_KEYS = ["be", "trail", "tpsl"];
export const TM_STOP_MAX = 40; // stop distance, pips (same hard max as Pattern Agent)
export const TM_TP_MAX = 5000; // target distance, pips
export const TM_PIPS_MIN = 1; // rule values and stop minimum, pips
export const TM_PIPS_MAX = 500; // break-even / trailing rule values, pips
export const TM_LOTS_MIN = 0.01;
export const TM_LOTS_MAX = 100;
export const TM_RISK_MAX_PCT = 1; // risk $ must stay under 1% of the balance
export const TM_ALERTS_OFF_MSG = "Phone alerts are OFF: turn them on first.";
const EPS = 1e-6;

// ---------------------------------------------------------------- helpers

function isObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function fin(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/** Number from a JSON value (number or numeric string); null when not a number. */
function num(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function r2(v) {
  return Math.round(v * 100) / 100;
}

function commas(n) {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function curSym(c) {
  const u = String(c || "").toUpperCase();
  return !u || u === "USD" ? "$" : u === "EUR" ? "\u20ac" : u === "GBP" ? "\u00a3" : u + " ";
}

/** Whole money with the currency sign: 40 -> "$40", 199124.78 -> "$199,125". */
export function tmMoney(v, cur) {
  const n = Math.round(Number(v));
  return (n < 0 ? "-" : "") + curSym(cur) + commas(n);
}

/** Plain integer string with signs: 11 -> "+11", -20 -> "-20", 0 -> "0". */
export function tmSigned(n) {
  const r = Math.round(Number(n));
  return (r > 0 ? "+" : "") + String(r);
}

/** R:R text: 2 -> "1:2", 1.5 -> "1:1.5" (one decimal only when not round). */
export function tmRR(rr) {
  const v = Math.abs(Number(rr));
  if (!Number.isFinite(v)) return "1:0";
  const near = Math.round(v);
  return "1:" + (Math.abs(v - near) < 0.05 ? String(near) : v.toFixed(1));
}

export function tmPrice(v, prec) {
  return Number(v).toFixed(Number.isInteger(prec) ? prec : 2);
}

/** $ per pip for 1.00 lot: $10 for FX pairs quoted in USD, else null. */
export function usdPerPip(pair, pip) {
  const s = String(pair || "").toUpperCase();
  return s.length === 6 && s.slice(3) === "USD" && Math.abs(Number(pip) - 0.0001) < 1e-9 ? 10 : null;
}

/** Profit in pips of `price` against `entry` (positive = in profit). */
export function tmPips(side, entry, price, pip) {
  return ((side === "SELL" ? entry - price : price - entry) + 0) / pip;
}

/** Stop distance, target distance and R:R of a plan (pips). */
export function planMath(plan, pip) {
  const stopPips = Math.abs(plan.entry - plan.sl) / pip;
  const tpPips = Math.abs(plan.tp - plan.entry) / pip;
  const rr = stopPips > 0 ? tpPips / stopPips : 0;
  return { stopPips, tpPips, rr };
}

/** BE trigger level of a plan. */
export function beLevelOf(plan, pip) {
  return plan.side === "SELL" ? plan.entry - plan.bePips * pip : plan.entry + plan.bePips * pip;
}

// ---------------------------------------------------------------- the KV doc

export function emptyTradeManager() {
  return { v: TM_VERSION, updatedAt: 0, plans: {} };
}

function intIn(v, d) {
  return Number.isInteger(v) && v >= TM_PIPS_MIN && v <= TM_PIPS_MAX ? v : d;
}

/** Clean one stored plan; null when the numbers are unusable. */
export function normPlan(raw) {
  if (!isObj(raw)) return null;
  const pair = String(raw.pair || "").toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(pair)) return null;
  const side = raw.side === "SELL" ? "SELL" : raw.side === "BUY" ? "BUY" : null;
  if (!side) return null;
  const entry = num(raw.entry), sl = num(raw.sl), tp = num(raw.tp), lots = num(raw.lots);
  if (![entry, sl, tp, lots].every((x) => x !== null && x > 0)) return null;
  return {
    pair,
    side,
    entry,
    sl,
    tp,
    lots: r2(lots),
    be: raw.be !== false,
    trail: raw.trail !== false,
    tpsl: raw.tpsl !== false,
    bePips: intIn(raw.bePips, TM_DEFAULTS.bePips),
    trailFrom: intIn(raw.trailFrom, TM_DEFAULTS.trailFrom),
    trailStep: intIn(raw.trailStep, TM_DEFAULTS.trailStep),
    at: Number.isFinite(Number(raw.at)) ? Number(raw.at) : 0,
  };
}

export function normTradeManager(raw) {
  const out = emptyTradeManager();
  if (!isObj(raw)) return out;
  out.updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0;
  if (isObj(raw.plans)) {
    for (const k of Object.keys(raw.plans)) {
      const p = normPlan(raw.plans[k]);
      if (p) out.plans[p.pair] = p;
    }
  }
  return out;
}

/** Read the trade_manager key (never throws; missing -> empty doc). */
export async function readTradeManager(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(TRADE_MANAGER_KEY, "json");
  } catch (_) {}
  return normTradeManager(raw);
}

// ---------------------------------------------------------------- the checklist

/**
 * Order checklist rows of a complete plan. ctx: { pip, prec, balance,
 * currency, alertsOn, killOff }. Returns 6 rows { key, text, state, blocking }:
 * key = risk | reward | stop | be | trail | alerts; state = pass | fail | on
 * | off. Blocking rows: risk, reward, stop, alerts.
 */
export function checkPlan(plan, ctx) {
  const pip = ctx.pip;
  const cur = ctx.currency || "";
  const m = planMath(plan, pip);
  const stopPips = Math.round(m.stopPips);
  const tpPips = Math.round(m.tpPips);
  const upp = usdPerPip(plan.pair, pip);
  const lots = plan.lots;
  const risk = upp !== null ? m.stopPips * lots * upp : null;
  const reward = upp !== null ? m.tpPips * lots * upp : null;
  const bal =
    ctx.balance !== null && ctx.balance !== undefined && Number.isFinite(Number(ctx.balance)) && Number(ctx.balance) > 0
      ? Number(ctx.balance)
      : null;
  const riskPct = risk !== null && bal !== null ? (risk / bal) * 100 : null;
  const rows = [];

  // 1. Risk: risk $ under 1% of the balance (or the stop range when unknown).
  const stopOk = m.stopPips >= TM_PIPS_MIN - EPS && m.stopPips <= TM_STOP_MAX + EPS;
  let riskText, riskState;
  if (risk !== null && riskPct !== null) {
    riskText =
      "Risk " + tmMoney(risk, cur) + " \u00b7 " + (riskPct < 0.01 ? "<0.01%" : riskPct.toFixed(2) + "%") + " of " + tmMoney(bal, cur);
    riskState = riskPct <= TM_RISK_MAX_PCT + 1e-9 ? "pass" : "fail";
  } else if (risk !== null) {
    riskText = "Risk " + tmMoney(risk, cur) + " \u00b7 balance not loaded";
    riskState = stopOk ? "pass" : "fail";
  } else {
    riskText = "Risk " + stopPips + " pips \u00b7 no $ value for this pair";
    riskState = stopOk ? "pass" : "fail";
  }
  rows.push({ key: "risk", text: riskText, state: riskState, blocking: true });

  // 2. Reward: target on the right side and R:R 1:1 or better.
  const dirOk =
    plan.side === "SELL" ? plan.tp < plan.entry && plan.sl > plan.entry : plan.tp > plan.entry && plan.sl < plan.entry;
  const rewardText = (reward !== null ? "Reward " + tmMoney(reward, cur) : "Reward " + tpPips + " pips") + " \u00b7 R:R " + tmRR(m.rr);
  rows.push({ key: "reward", text: rewardText, state: dirOk && m.tpPips > EPS && m.rr >= 1 - EPS ? "pass" : "fail", blocking: true });

  // 3. Stop: 1..40 pips.
  rows.push({ key: "stop", text: "Stop " + stopPips + " pips (max " + TM_STOP_MAX + ")", state: stopOk ? "pass" : "fail", blocking: true });

  // 4. Break-even switch.
  let beState = "off";
  if (plan.be) beState = plan.bePips < m.tpPips - 1e-9 ? "on" : "fail";
  rows.push({ key: "be", text: "Break-even at +" + plan.bePips + " pips \u2192 SL to entry", state: beState, blocking: false });

  // 5. Trailing switch.
  let trState = "off";
  if (plan.trail) trState = plan.trailFrom < m.tpPips - 1e-9 ? "on" : "fail";
  rows.push({
    key: "trail",
    text: "Trailing from +" + plan.trailFrom + " pips \u00b7 " + plan.trailStep + "-pip steps",
    state: trState,
    blocking: false,
  });

  // 6. Phone alerts + kill switch.
  let aState = "pass";
  let aText = "Phone alerts ON \u00b7 kill switch ON";
  if (ctx.killOff) {
    aState = "fail";
    aText = "Kill switch OFF";
  } else if (!ctx.alertsOn) {
    aState = "fail";
    aText = "Phone alerts OFF";
  }
  rows.push({ key: "alerts", text: aText, state: aState, blocking: true });
  return rows;
}

// ---------------------------------------------------------------- save / clear

/**
 * Validate a plan sent by the page. ctx: { watch: [{ e8, name, pip, prec }],
 * balance, currency }. Returns { ok: true, plan } or { ok: false, err }.
 */
export function validatePlan(raw, ctx) {
  if (!isObj(raw)) return { ok: false, err: "bad request: send { action: \"save\", plan }" };
  const pair = String(raw.pair || "").toUpperCase();
  const w = (ctx.watch || []).find((x) => x.e8 === pair);
  if (!w || !(w.pip > 0)) return { ok: false, err: "pair is not in the watch list" };
  const side = raw.side;
  if (side !== "BUY" && side !== "SELL") return { ok: false, err: "side must be BUY or SELL" };
  const entry = num(raw.entry), sl = num(raw.sl), tp = num(raw.tp), lots = num(raw.lots);
  if (![entry, sl, tp].every((x) => x !== null && x > 0)) {
    return { ok: false, err: "entry, stop loss and take profit must be numbers above 0" };
  }
  if (
    lots === null ||
    lots < TM_LOTS_MIN - EPS ||
    lots > TM_LOTS_MAX + EPS ||
    Math.abs(lots * 100 - Math.round(lots * 100)) > 1e-6
  ) {
    return { ok: false, err: "lots must be " + TM_LOTS_MIN + " to " + TM_LOTS_MAX + " (2 decimals)" };
  }
  if (side === "BUY" ? !(sl < entry && entry < tp) : !(tp < entry && entry < sl)) {
    return { ok: false, err: side === "BUY" ? "BUY needs stop < entry < target" : "SELL needs target < entry < stop" };
  }
  const m = planMath({ entry, sl, tp }, w.pip);
  if (m.stopPips < TM_PIPS_MIN - EPS) return { ok: false, err: "stop under " + TM_PIPS_MIN + " pip" };
  if (m.stopPips > TM_STOP_MAX + EPS) return { ok: false, err: "stop over " + TM_STOP_MAX + " pips" };
  if (m.tpPips > TM_TP_MAX + EPS) return { ok: false, err: "target over " + TM_TP_MAX + " pips" };
  if (m.rr < 1 - EPS) return { ok: false, err: "R:R below 1:1" };
  const be = raw.be === true, trail = raw.trail === true, tpsl = raw.tpsl === true;
  if (!be && !trail && !tpsl) return { ok: false, err: "turn on at least one alert switch" };
  const intOk = (v) => Number.isInteger(v) && v >= TM_PIPS_MIN && v <= TM_PIPS_MAX;
  const bePips = raw.bePips, trailFrom = raw.trailFrom, trailStep = raw.trailStep;
  if (!intOk(bePips) || !intOk(trailFrom) || !intOk(trailStep)) {
    return { ok: false, err: "rule values must be whole numbers " + TM_PIPS_MIN + ".." + TM_PIPS_MAX };
  }
  if (be && !(bePips < m.tpPips - 1e-9)) return { ok: false, err: "break-even must be below the target" };
  if (trail && !(trailFrom < m.tpPips - 1e-9)) return { ok: false, err: "trailing must start below the target" };
  const upp = usdPerPip(pair, w.pip);
  const bal =
    ctx.balance !== null && ctx.balance !== undefined && Number.isFinite(Number(ctx.balance)) && Number(ctx.balance) > 0
      ? Number(ctx.balance)
      : null;
  if (upp !== null && bal !== null) {
    const pct = (m.stopPips * lots * upp) / bal * 100;
    if (pct > TM_RISK_MAX_PCT + 1e-9) return { ok: false, err: "risk over " + TM_RISK_MAX_PCT + "% of the balance" };
  }
  return {
    ok: true,
    plan: { pair, side, entry, sl, tp, lots: r2(lots), be, trail, tpsl, bePips, trailFrom, trailStep, at: 0 },
  };
}

/**
 * Apply a POST body (save / clear) to a trade_manager doc. ctx: { watch,
 * balance, currency }. Returns { ok, doc?, log?, plan?, err? }.
 */
export function applyTradeManager(doc, now, body, ctx) {
  if (!isObj(body)) return { ok: false, err: "bad request: action must be save or clear" };
  if (body.action === "save") {
    const r = validatePlan(body.plan, ctx);
    if (!r.ok) return r;
    r.plan.at = now;
    doc.plans[r.plan.pair] = r.plan;
    doc.updatedAt = now;
    return {
      ok: true,
      doc,
      plan: r.plan,
      log:
        "trade manager: save " + r.plan.pair + " " + r.plan.side + " " + r.plan.entry + "/" + r.plan.sl + "/" + r.plan.tp +
        " " + r.plan.lots.toFixed(2) + " lots",
    };
  }
  if (body.action === "clear") {
    const pair = String(body.pair || "").toUpperCase();
    if (!pair) return { ok: false, err: "bad request: send { action: \"clear\", pair }" };
    const had = !!doc.plans[pair];
    if (had) delete doc.plans[pair];
    doc.updatedAt = now;
    return { ok: true, doc, cleared: had, log: "trade manager: clear " + pair + (had ? "" : " (no plan)") };
  }
  return { ok: false, err: "bad request: action must be save or clear" };
}

/** Apply + save a POST body (kill switch and alerts gates first). */
export async function tradeManagerPost(env, st, now, body) {
  const action = isObj(body) ? body.action : "";
  if (action !== "save" && action !== "clear") {
    return { status: 400, body: { ok: false, error: "bad request: action must be save or clear" } };
  }
  // Gates apply to arming a plan. Clear always works: a watch can always be removed.
  if (action === "save") {
    let killOff = false;
    try {
      killOff = (await readKillSwitch(env)).off;
    } catch (_) {}
    if (killOff) return { status: 409, body: { ok: false, error: KILL_MSG } };
    const al = await readAlertsState(env);
    if (!al.alertsOn) return { status: 409, body: { ok: false, error: TM_ALERTS_OFF_MSG } };
  }
  const doc = await readTradeManager(env);
  const watch = watchList(st).filter((w) => w.pip > 0);
  let tp = null;
  try {
    tp = tradePlanView(await readTradePlan(env), now);
  } catch (_) {
    tp = null;
  }
  const balance = tp && tp.linked && tp.balance !== null && tp.balance !== undefined ? Number(tp.balance) : null;
  const r = applyTradeManager(doc, now, body, { watch, balance, currency: (tp && tp.currency) || "" });
  if (!r.ok) return { status: 400, body: { ok: false, error: r.err } };
  await env.ALERTS.put(TRADE_MANAGER_KEY, JSON.stringify(doc));
  return { status: 200, body: { ok: true, log: r.log } };
}

// ---------------------------------------------------------------- prices + watch

/** Watch-list pairs from the state: [{ e8, name, pip, prec }] (st.selected order). */
export function watchList(st) {
  const selected = st && Array.isArray(st.selected) ? st.selected : [];
  const out = [];
  for (const id of selected) {
    const s = st.symbols && st.symbols[id];
    const c = st.h1charts && st.h1charts.symbols && st.h1charts.symbols[id];
    const pip = (s && s.pip) || (c && c.pip) || null;
    const prec = s && Number.isInteger(s.prec) ? s.prec : c && Number.isInteger(c.prec) ? c.prec : 2;
    const name = (s && s.name) || (c && c.name) || id;
    out.push({ e8: id, name, pip, prec });
  }
  return out;
}

/**
 * Price of one pair for a plan side: fresh tick first (BUY bid / SELL ask),
 * else the last 1-minute close (st.symbols[id].price, or the newest h1 close).
 * Returns { price, live } or null.
 */
export function priceFor(st, w, side, tick) {
  if (tick && tick.q && tick.q[w.e8]) {
    const q = tick.q[w.e8];
    const v = side === "SELL" ? q.ask : q.bid;
    if (Number.isFinite(v) && v > 0) return { price: v, live: true };
  }
  const s = st && st.symbols && st.symbols[w.e8];
  const c = st && st.h1charts && st.h1charts.symbols && st.h1charts.symbols[w.e8];
  let last = s && Number.isFinite(s.price) ? s.price : null;
  if (last === null && c && Array.isArray(c.h1) && c.h1.length) {
    const row = c.h1[c.h1.length - 1];
    const close = Array.isArray(row) ? Number(row[4]) : Number(row && (row.c != null ? row.c : row.close));
    if (Number.isFinite(close)) last = close;
  }
  return last === null ? null : { price: last, live: false };
}

async function readAlertsState(env) {
  let off = { off: false };
  try {
    const v = await env.ALERTS.get("alerts_off", "json");
    if (v && v.off === true) off = { off: true };
  } catch (_) {}
  const sw = { week: true, month: true, asia: true };
  try {
    const s = await env.ALERTS.get("alerts_switches", "json");
    if (isObj(s)) {
      for (const k of ["week", "month", "asia"]) if (typeof s[k] === "boolean") sw[k] = s[k];
    }
  } catch (_) {}
  const allOff = !sw.week && !sw.month && !sw.asia;
  return { off: off.off, alertsOn: !off.off && !allOff };
}

// ---------------------------------------------------------------- alert texts

/**
 * Alert body for kind = be | trail | tp | sl. k = trailing step index (0, 1,
 * ...). ASCII text, signed whole pips, prices with `prec` decimals.
 */
export function tmAlertText(kind, plan, level, price, k, pip, prec) {
  const pp = Number.isInteger(prec) ? prec : 2;
  const lvl = tmPrice(level, pp);
  const m = planMath(plan, pip || 1);
  if (kind === "be") {
    return (
      "Break-even hit: price +" + plan.bePips + " pips (" + lvl + "). Move SL to entry " + tmPrice(plan.entry, pp) + "."
    );
  }
  if (kind === "trail") {
    const tpips = plan.trailFrom + (Number.isInteger(k) && k > 0 ? k : 0) * plan.trailStep;
    const slP = plan.side === "SELL" ? level + plan.trailStep * pip : level - plan.trailStep * pip;
    return (
      "Trailing stop: price +" + tpips + " pips (" + lvl + "). Move SL to " + tmPrice(slP, pp) + " (" + plan.trailStep +
      " pips behind price)."
    );
  }
  if (kind === "tp") {
    return "Take profit level reached: price " + tmPrice(plan.tp, pp) + " (+" + Math.round(m.tpPips) + " pips).";
  }
  if (kind === "sl") {
    return "Stop level reached: price " + tmPrice(plan.sl, pp) + " (-" + Math.round(m.stopPips) + " pips).";
  }
  return "";
}

/**
 * Next alert line of an armed plan at `price` (no state change). Returns
 * { kind, level, pipsAway, name, text, title, body } or null.
 */
export function tmNextAlert(plan, stt, price, pip, prec) {
  if (price === null || price === undefined || !Number.isFinite(Number(price))) return null;
  const q = tmPips(plan.side, plan.entry, price, pip);
  const m = planMath(plan, pip);
  if (plan.tpsl && (stt.tpFired || stt.slFired)) return null;
  const sign = plan.side === "SELL" ? -1 : 1;
  const cands = [];
  if (plan.be && !stt.beFired) cands.push({ kind: "be", pipsLvl: plan.bePips, name: "break-even alert" });
  if (plan.trail) {
    const kNext = stt.trailK < 0 ? 0 : stt.trailK + 1;
    cands.push({ kind: "trail", k: kNext, pipsLvl: plan.trailFrom + kNext * plan.trailStep, name: "trailing alert" });
  }
  if (plan.tpsl && !stt.tpFired) cands.push({ kind: "tp", pipsLvl: m.tpPips, name: "take-profit alert" });
  const ahead = cands.filter((c) => c.pipsLvl >= q - 1e-9).sort((a, b) => a.pipsLvl - b.pipsLvl);
  let pick = ahead.length ? ahead[0] : null;
  let dist;
  if (pick) {
    dist = Math.max(0, Math.round(pick.pipsLvl - q));
  } else if (plan.tpsl && !stt.slFired) {
    pick = { kind: "sl", pipsLvl: -m.stopPips, name: "stop-loss alert" };
    dist = Math.max(0, Math.round(q + m.stopPips));
  } else {
    return null;
  }
  let level;
  if (pick.kind === "sl") level = plan.sl;
  else if (pick.kind === "tp") level = plan.tp;
  else if (pick.kind === "be") level = plan.entry + sign * plan.bePips * pip;
  else level = plan.entry + sign * pick.pipsLvl * pip;
  return {
    kind: pick.kind,
    level,
    pipsAway: dist,
    name: pick.name,
    text: "Next: " + pick.name + " at " + tmPrice(level, prec) + " \u00b7 " + dist + (dist === 1 ? " pip" : " pips") + " away",
    title: "Trade Manager \u00b7 " + plan.pair,
    body: tmAlertText(pick.kind, plan, level, price, pick.kind === "trail" ? pick.k : 0, pip, prec),
  };
}

// ---------------------------------------------------------------- the watcher

export function emptyTmAlerts() {
  return { v: TM_ALERTS_VERSION, plans: {} };
}

/**
 * Run the Trade Manager alerts on the prices already in `st` (pure given st:
 * mutates st.tmAlerts; no E8 call, no timer). Alerts OFF / kill switch mute
 * is applied by the caller. Returns the new alerts (type "tm").
 *
 * Rules (live price, each tick): the first look at a plan (no state, or a new
 * plan.at) marks the levels already reached and sends nothing. After that:
 * stop -> SL alert (done); target -> TP alert (done); break-even -> one alert
 * at bePips; trailing -> one alert at trailFrom and again at every +trailStep
 * (trailK). Edit / save again = a new plan.at = first look again.
 */
export function runTradeManagerAlerts(st, doc, now, opts = {}) {
  if (!st || typeof st !== "object") return [];
  const cur =
    st.tmAlerts && st.tmAlerts.v === TM_ALERTS_VERSION && isObj(st.tmAlerts.plans) ? st.tmAlerts : emptyTmAlerts();
  st.tmAlerts = cur;
  const out = [];
  const plans = doc && isObj(doc.plans) ? doc.plans : {};
  const selected = Array.isArray(st.selected) ? st.selected : [];
  const tick = opts && opts.tick !== undefined ? opts.tick : ticksView(st, now);
  const keep = new Set();

  for (const id of selected) {
    const p = normPlan(plans[id]);
    if (!p) continue;
    const s = st.symbols && st.symbols[id];
    const c = st.h1charts && st.h1charts.symbols && st.h1charts.symbols[id];
    const pip = (s && s.pip) || (c && c.pip) || null;
    if (!pip) continue;
    const prec = s && Number.isInteger(s.prec) ? s.prec : c && Number.isInteger(c.prec) ? c.prec : 2;
    const name = (s && s.name) || (c && c.name) || id;
    keep.add(id);
    const pr = priceFor(st, { e8: id }, p.side, tick);
    if (!pr || !(pr.price > 0)) continue;
    const px = pr.price;
    const q = tmPips(p.side, p.entry, px, pip);
    const m = planMath(p, pip);
    const stt = cur.plans[id];

    if (!stt || stt.at !== p.at) {
      // First look at this plan: remember what price has already reached,
      // send nothing for the earlier levels.
      cur.plans[id] = {
        at: p.at,
        beFired: q >= p.bePips - EPS,
        tpFired: p.tpsl ? q >= m.tpPips - EPS : false,
        slFired: p.tpsl ? q <= -m.stopPips + EPS : false,
        trailK: q >= p.trailFrom - EPS ? Math.floor((q - p.trailFrom + EPS) / p.trailStep) : -1,
      };
      continue;
    }
    if (p.tpsl && (stt.tpFired || stt.slFired)) continue;

    const mk = (kind, level, k) => ({
      id: "tm-" + id + "-" + kind + "-" + (k || 0) + "-" + now,
      type: "tm",
      kind,
      sym: id,
      name,
      side: p.side,
      title: "Trade Manager \u00b7 " + name,
      body: tmAlertText(kind, p, level, px, k || 0, pip, prec),
      level,
      price: px,
      pips: Math.round(q),
      prec,
      pip,
      lots: p.lots,
      t: now,
    });

    if (p.tpsl && q <= -m.stopPips + EPS) {
      stt.slFired = true;
      out.push(mk("sl", p.sl, 0));
      continue;
    }
    if (p.tpsl && q >= m.tpPips - EPS) {
      stt.tpFired = true;
      out.push(mk("tp", p.tp, 0));
      continue;
    }
    if (p.be && !stt.beFired && q >= p.bePips - EPS) {
      stt.beFired = true;
      out.push(mk("be", beLevelOf(p, pip), 0));
    }
    if (p.trail && q >= p.trailFrom - EPS) {
      const k = Math.floor((q - p.trailFrom + EPS) / p.trailStep);
      if (k > (Number.isInteger(stt.trailK) ? stt.trailK : -1)) {
        stt.trailK = k;
        const tpips = p.trailFrom + k * p.trailStep;
        out.push(mk("trail", p.side === "SELL" ? p.entry - tpips * pip : p.entry + tpips * pip, k));
      }
    }
  }

  // State of pairs with no plan (or no longer on the watch list) is dropped.
  for (const k of Object.keys(cur.plans)) if (!keep.has(k)) delete cur.plans[k];
  return out;
}

// ---------------------------------------------------------------- view

/** GET /api/trade-manager: plans with prices, checks, state and next lines. */
export async function tradeManagerView(env, st, now) {
  const nowSec = Number.isFinite(now) ? now : Math.floor(Date.now() / 1000);
  const doc = await readTradeManager(env);
  let tp = null;
  try {
    tp = tradePlanView(await readTradePlan(env), nowSec);
  } catch (_) {
    tp = null;
  }
  const linked = !!(tp && tp.linked);
  const balance =
    linked && tp.balance !== null && tp.balance !== undefined && Number.isFinite(Number(tp.balance)) ? Number(tp.balance) : null;
  const currency = (tp && tp.currency) || "";
  const syncedAt = tp && tp.auto ? Number(tp.auto.lastAt) || 0 : 0;
  const accounts = tp && Array.isArray(tp.accounts) ? tp.accounts : [];
  const activeAccountId = tp ? tp.activeAccountId || null : null;
  let killOff = false;
  try {
    killOff = (await readKillSwitch(env)).off;
  } catch (_) {}
  let alertsOn = true;
  try {
    alertsOn = (await readAlertsState(env)).alertsOn;
  } catch (_) {}
  const tick = ticksView(st, nowSec);
  const watch = watchList(st);
  const wmap = {};
  for (const w of watch) wmap[w.e8] = w;
  const tm =
    st && st.tmAlerts && st.tmAlerts.v === TM_ALERTS_VERSION && isObj(st.tmAlerts.plans) ? st.tmAlerts : emptyTmAlerts();

  const wv = watch.map((w) => {
    const pr = w.pip > 0 ? priceFor(st, w, "BUY", tick) : null;
    return { e8: w.e8, name: w.name, pip: w.pip, prec: w.prec, price: pr ? pr.price : null, live: !!(pr && pr.live) };
  });

  const list = Object.keys(doc.plans)
    .map((k) => doc.plans[k])
    .sort((a, b) => (b.at || 0) - (a.at || 0) || (a.pair < b.pair ? -1 : a.pair > b.pair ? 1 : 0));

  const plans = [];
  for (const p of list) {
    const w = wmap[p.pair] || null;
    const watching = !!(w && w.pip > 0);
    const pr = watching ? priceFor(st, w, p.side, tick) : null;
    const price = pr ? pr.price : null;
    const pip = watching ? w.pip : null;
    const prec = watching ? w.prec : 2;
    const m = watching ? planMath(p, pip) : null;
    const upp = watching ? usdPerPip(p.pair, pip) : null;
    const risk = m && upp !== null ? m.stopPips * p.lots * upp : null;
    const reward = m && upp !== null ? m.tpPips * p.lots * upp : null;
    const riskPct = risk !== null && balance !== null ? (risk / balance) * 100 : null;
    const stt =
      tm.plans[p.pair] && tm.plans[p.pair].at === p.at
        ? tm.plans[p.pair]
        : { at: p.at, beFired: false, tpFired: false, slFired: false, trailK: -1 };
    const beLevel = watching ? beLevelOf(p, pip) : null;
    const pips = price !== null && watching ? Math.round(tmPips(p.side, p.entry, price, pip)) : null;
    const done = p.tpsl && (stt.tpFired || stt.slFired) ? (stt.tpFired ? "tp" : "sl") : null;
    const checks = watching ? checkPlan(p, { pip, prec, balance, currency, alertsOn, killOff }) : [];
    const next = watching && price !== null && !done ? tmNextAlert(p, stt, price, pip, prec) : null;
    plans.push({
      pair: p.pair,
      name: (w && w.name) || p.pair,
      side: p.side,
      entry: p.entry,
      sl: p.sl,
      tp: p.tp,
      lots: p.lots,
      be: p.be,
      trail: p.trail,
      tpsl: p.tpsl,
      bePips: p.bePips,
      trailFrom: p.trailFrom,
      trailStep: p.trailStep,
      at: p.at,
      prec,
      pip,
      watching,
      live: !!(pr && pr.live),
      price,
      pips,
      stopPips: m ? Math.round(m.stopPips) : null,
      tpPips: m ? Math.round(m.tpPips) : null,
      rr: m ? r2(m.rr) : null,
      risk: risk !== null ? r2(risk) : null,
      reward: reward !== null ? r2(reward) : null,
      riskPct: riskPct !== null ? Math.round(riskPct * 10000) / 10000 : null,
      checks,
      beFired: !!stt.beFired,
      tpFired: !!stt.tpFired,
      slFired: !!stt.slFired,
      trailK: Number.isInteger(stt.trailK) ? stt.trailK : -1,
      done,
      beLevel,
      next,
      track: { sl: p.sl, entry: p.entry, be: beLevel, tp: p.tp, now: price },
    });
  }

  return {
    ok: true,
    v: TM_VERSION,
    now: nowSec,
    linked,
    balance,
    currency,
    syncedAt,
    accounts,
    activeAccountId,
    alertsOn,
    killOff,
    watch: wv,
    plans,
  };
}
