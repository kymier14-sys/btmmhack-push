// Local tests for Trade Manager 4 Lite, Option C (trade_manager.mjs,
// trade_manager_page.mjs, TODO item 17): pure maths + checks, validation, the
// watcher, the worker tick, the routes / API, the test alert, menu + theme and
// the page script in a fake DOM. No network. Run: node alerts/trade-manager-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import worker, { runCheck, weekStartOf } from "./worker.mjs";
import { createApp } from "./phone_server.mjs";
import {
  TRADE_MANAGER_KEY,
  TM_DEFAULTS,
  planMath,
  beLevelOf,
  usdPerPip,
  tmPips,
  tmRR,
  tmMoney,
  tmNextAlert,
  checkPlan,
  validatePlan,
  applyTradeManager,
  emptyTradeManager,
  runTradeManagerAlerts,
  emptyTmAlerts,
  tradeManagerView,
  tmAlertText,
} from "./trade_manager.mjs";
import { TRADE_MANAGER_PAGE_HTML } from "./trade_manager_page.mjs";
import { HIGH_LOW_PAGE_HTML } from "./high_low_page.mjs";
import { alertTitle, alertBody } from "./termux-client.mjs";
import { EXTRAS, PAGES, STEPS, icon } from "./ui_theme.mjs";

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
function near(a, b, eps = 1e-6) {
  return Number.isFinite(a) && Math.abs(a - b) <= eps;
}
const realFetch = globalThis.fetch;

// ------------------------------------------------------------------ fixtures
const NOW = Math.floor(Date.UTC(2026, 11, 27, 16, 0, 0) / 1000);
const WATCH = ["GBPUSD", "EURUSD", "GBPJPY", "XAUUSD"];
const PLAN = { pair: "GBPUSD", side: "BUY", entry: 1.268, sl: 1.266, tp: 1.272, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10, at: NOW - 600 };
const PLAN_EUR = { pair: "EURUSD", side: "BUY", entry: 1.085, sl: 1.083, tp: 1.089, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10, at: NOW };
const PLAN_SELL = { pair: "GBPUSD", side: "SELL", entry: 1.268, sl: 1.27, tp: 1.264, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10, at: NOW - 600 };
const DOC1 = { v: 1, updatedAt: NOW - 600, plans: { GBPUSD: PLAN } };
const CTX = { pip: 0.0001, prec: 5, balance: 199124.78, currency: "", alertsOn: true, killOff: false };
const VALID_CTX = { watch: [{ e8: "GBPUSD", pip: 0.0001 }, { e8: "EURUSD", pip: 0.0001 }, { e8: "GBPJPY", pip: 0.01 }, { e8: "XAUUSD", pip: 1 }], balance: 199124.78, currency: "" };

function fakeKV() {
  const m = new Map();
  return {
    map: m,
    async get(k, type) {
      const v = m.has(k) ? m.get(k) : null;
      if (v === null || v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list() { return { keys: [...m.keys()].map((name) => ({ name })) }; },
  };
}
function mkSt(prices = {}, extra = {}) {
  const P = Object.assign({ GBPUSD: 1.2691, EURUSD: 1.085, GBPJPY: 195.0, XAUUSD: 2620.0 }, prices);
  const symbols = {};
  for (const id of WATCH) {
    const pip = id === "GBPJPY" ? 0.01 : id === "XAUUSD" ? 1 : 0.0001;
    const prec = id === "GBPJPY" ? 3 : id === "XAUUSD" ? 2 : 5;
    symbols[id] = { e8: id, name: id, pip, prec, price: P[id], priceTs: 0, levelHigh: 1.3, levelLow: 1.2, weekHigh: 1.3, weekLow: 1.2, high: { state: "ARMED", alertTs: 0 }, low: { state: "ARMED", alertTs: 0 } };
  }
  return Object.assign({ selected: WATCH.slice(), symbols, h1charts: null, ticks: null }, extra);
}
function tpState(balance = 199124.78) {
  return {
    v: 1, activeAccountId: "2c8a", accounts: [{ id: "2c8a", name: "SIM-MXVC10Y1F1FC", status: "ACTIVE" }], accountsAt: NOW, tps: [50, 375, 250],
    auto: { lastAt: NOW - 120, lastOk: true, lastErr: null, calls: 4 },
    perAccount: { "2c8a": { id: "2c8a", name: "SIM-MXVC10Y1F1FC", base: 500000, since: NOW - 3600, closed: [], snap: { at: NOW - 120, balance, equity: balance, currency: "", open: [], openPnl: 0, openCount: 0 } } },
  };
}
function mkEnv(doc, tp = tpState(), extraKv = {}) {
  const kv = fakeKV();
  if (doc) kv.map.set("trade_manager", JSON.stringify(doc));
  if (tp) kv.map.set("tradePlan", JSON.stringify(tp));
  for (const k of Object.keys(extraKv)) kv.map.set(k, JSON.stringify(extraKv[k]));
  return { ALERTS: kv, UI_KEY: "ui-key-test" };
}

// ------------------------------------------------------------------ 1. pure maths + checklist
{
  eq("constants: key, defaults, stop max", [TRADE_MANAGER_KEY, TM_DEFAULTS, emptyTradeManager()], ["trade_manager", { bePips: 15, trailFrom: 20, trailStep: 10 }, { v: 1, updatedAt: 0, plans: {} }]);
  const m = planMath(PLAN, 0.0001);
  ok("example plan: stopPips 20, tpPips 40, rr 2", near(m.stopPips, 20) && near(m.tpPips, 40) && near(m.rr, 2));
  ok("pips: +11 at 1.26910 (BUY)", near(tmPips("BUY", 1.268, 1.2691, 0.0001), 11));
  eq("usdPerPip: $10 for FX pairs quoted in USD, else null", [usdPerPip("GBPUSD", 0.0001), usdPerPip("EURUSD", 0.0001), usdPerPip("AUDUSD", 0.0001), usdPerPip("GBPJPY", 0.01), usdPerPip("XAUUSD", 1), usdPerPip("USDJPY", 0.01)], [10, 10, 10, null, null, null]);
  eq("text helpers", [tmMoney(40, ""), tmMoney(199124.78, ""), tmMoney(-40, "USD"), tmRR(2), tmRR(1.5), tmRR(0.5), beLevelOf(PLAN, 0.0001)], ["$40", "$199,125", "-$40", "1:2", "1:1.5", "1:0.5", 1.2695]);

  const rows = checkPlan(PLAN, CTX);
  eq("checklist keys", rows.map((r) => r.key), ["risk", "reward", "stop", "be", "trail", "alerts"]);
  eq("checklist rows of the example plan", rows.map((r) => [r.text, r.state, r.blocking]), [
    ["Risk $40 · 0.02% of $199,125", "pass", true],
    ["Reward $80 · R:R 1:2", "pass", true],
    ["Stop 20 pips (max 40)", "pass", true],
    ["Break-even at +15 pips → SL to entry", "on", false],
    ["Trailing from +20 pips · 10-pip steps", "on", false],
    ["Phone alerts ON · kill switch ON", "pass", true],
  ]);

  // SELL mirror
  const ms = planMath(PLAN_SELL, 0.0001);
  ok("SELL mirror: stopPips 20, tpPips 40, BE level 1.26650 (15 pips below entry), +11 pips at 1.26690", near(ms.stopPips, 20) && near(ms.tpPips, 40) && near(beLevelOf(PLAN_SELL, 0.0001), 1.2665) && near(tmPips("SELL", 1.268, 1.2669, 0.0001), 11));
  ok("SELL mirror: checklist passes", checkPlan(PLAN_SELL, CTX).every((r) => r.state === "pass" || r.state === "on"));

  // FAIL cases
  const row = (p, ctx, key) => checkPlan(p, Object.assign({}, CTX, ctx || {})).find((r) => r.key === key);
  eq("stop 41 pips -> Stop FAIL", [row(Object.assign({}, PLAN, { sl: 1.2639, tp: 1.272 }), null, "stop").text, row(Object.assign({}, PLAN, { sl: 1.2639, tp: 1.272 }), null, "stop").state], ["Stop 41 pips (max 40)", "fail"]);
  eq("R:R 0.5 -> Reward FAIL", [row(Object.assign({}, PLAN, { tp: 1.269 }), null, "reward").text, row(Object.assign({}, PLAN, { tp: 1.269 }), null, "reward").state], ["Reward $20 · R:R 1:0.5", "fail"]);
  eq("risk over 1% of a small balance -> Risk FAIL", [row(PLAN, { balance: 1000 }, "risk").text, row(PLAN, { balance: 1000 }, "risk").state], ["Risk $40 · 4.00% of $1,000", "fail"]);
  eq("BUY with TP below entry -> Reward FAIL", row(Object.assign({}, PLAN, { tp: 1.265 }), null, "reward").state, "fail");
  eq("BE value >= target with be on -> FAIL", row(Object.assign({}, PLAN, { bePips: 40 }), null, "be").state, "fail");
  eq("trail from >= target with trail on -> FAIL", row(Object.assign({}, PLAN, { trailFrom: 40 }), null, "trail").state, "fail");
  eq("switches off -> OFF rows", ["be", "trail"].map((k) => { const r = row(Object.assign({}, PLAN, { be: false, trail: false }), null, k); return [r.state, r.text]; }), [["off", "Break-even at +15 pips → SL to entry"], ["off", "Trailing from +20 pips · 10-pip steps"]]);
  eq("alerts OFF row", [row(PLAN, { alertsOn: false }, "alerts").text, row(PLAN, { alertsOn: false }, "alerts").state], ["Phone alerts OFF", "fail"]);
  eq("kill switch OFF row", [row(PLAN, { killOff: true }, "alerts").text, row(PLAN, { killOff: true }, "alerts").state], ["Kill switch OFF", "fail"]);

  // pairs with no $ value, no balance
  const jpy = { pair: "GBPJPY", side: "BUY", entry: 195.0, sl: 194.8, tp: 195.4, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10 };
  const jr = checkPlan(jpy, { pip: 0.01, prec: 3, balance: 199124.78, currency: "", alertsOn: true, killOff: false });
  eq("GBPJPY (pip 0.01): pips-only rows", [jr[0].text, jr[0].state, jr[1].text, jr[1].state, jr[2].text], ["Risk 20 pips · no $ value for this pair", "pass", "Reward 40 pips · R:R 1:2", "pass", "Stop 20 pips (max 40)"]);
  const xau = { pair: "XAUUSD", side: "BUY", entry: 2620, sl: 2615, tp: 2630, lots: 0.1, be: true, trail: true, tpsl: true, bePips: 5, trailFrom: 8, trailStep: 4 };
  const xr = checkPlan(xau, { pip: 1, prec: 2, balance: 199124.78, currency: "", alertsOn: true, killOff: false });
  eq("XAUUSD (pip 1): pips-only rows", [xr[0].text, xr[0].state, xr[2].text, xr[2].state], ["Risk 5 pips · no $ value for this pair", "pass", "Stop 5 pips (max 40)", "pass"]);
  eq("no balance -> balance not loaded (stop range decides)", [row(PLAN, { balance: null }, "risk").text, row(PLAN, { balance: null }, "risk").state, row(Object.assign({}, PLAN, { sl: 1.2639, tp: 1.272 }), { balance: null }, "risk").state], ["Risk $40 · balance not loaded", "pass", "fail"]);

  // validation
  const v = (over) => validatePlan(Object.assign({}, PLAN, over || {}), VALID_CTX);
  eq("validate: example plan ok", [v().ok, v().plan.at], [true, 0]);
  const vBig = (over) => validatePlan(Object.assign({}, PLAN, over || {}), Object.assign({}, VALID_CTX, { balance: 10000000 }));
  eq("validate: lots 0.00 / 0.001 / 100.01 rejected", [v({ lots: 0 }).ok, v({ lots: 0.001 }).ok, v({ lots: 100.01 }).ok, vBig({ lots: 100 }).ok, v({ lots: 0.01 }).ok], [false, false, false, true, true]);
  eq("validate: lots error text", v({ lots: 0.001 }).err, "lots must be 0.01 to 100 (2 decimals)");
  eq("validate: at least one switch", [v({ be: false, trail: false, tpsl: false }).err, v({ be: false, trail: false, tpsl: true }).ok], ["turn on at least one alert switch", true]);
  eq("validate: rule values 0 or 501 rejected", [v({ bePips: 0 }).ok, v({ bePips: 501 }).ok, v({ trailFrom: 0 }).ok, v({ trailFrom: 501 }).ok, v({ trailStep: 0 }).ok, v({ trailStep: 501 }).ok, v({ bePips: "15" }).ok], [false, false, false, false, false, false, false]);
  eq("validate: tpPips over 5000 rejected", [v({ tp: 1.7681 }).ok, v({ tp: 1.7681 }).err], [false, "target over 5000 pips"]);
  eq("validate: stop / R:R / risk / pair / side / order errors", [v({ sl: 1.2639 }).err, v({ tp: 1.269 }).err, validatePlan(PLAN, Object.assign({}, VALID_CTX, { balance: 1000 })).err, v({ pair: "USDJPY" }).err, v({ side: "LONG" }).err, v({ sl: 1.27 }).err, v({ tp: 1.264 }).err], ["stop over 40 pips", "R:R below 1:1", "risk over 1% of the balance", "pair is not in the watch list", "side must be BUY or SELL", "BUY needs stop < entry < target", "BUY needs stop < entry < target"]);
  eq("validate: BE / trail below target", [v({ bePips: 40 }).err, v({ trailFrom: 40 }).err, v({ bePips: 40, be: false }).ok], ["break-even must be below the target", "trailing must start below the target", true]);
  eq("validate: SELL order", [validatePlan(Object.assign({}, PLAN_SELL), VALID_CTX).ok, validatePlan(Object.assign({}, PLAN_SELL, { side: "BUY" }), VALID_CTX).ok], [true, false]);

  // applyTradeManager log lines
  const doc = emptyTradeManager();
  const rSave = applyTradeManager(doc, 111, { action: "save", plan: PLAN }, VALID_CTX);
  eq("apply: save log line", [rSave.ok, rSave.log, doc.plans.GBPUSD.at, doc.updatedAt], [true, "trade manager: save GBPUSD BUY 1.268/1.266/1.272 0.20 lots", 111, 111]);
  const rClear = applyTradeManager(doc, 222, { action: "clear", pair: "GBPUSD" }, VALID_CTX);
  eq("apply: clear log line + plan removed", [rClear.ok, rClear.log, Object.keys(doc.plans).length], [true, "trade manager: clear GBPUSD", 0]);
  eq("apply: bad action", applyTradeManager(doc, 333, { action: "x" }, VALID_CTX).err, "bad request: action must be save or clear");
}

// ------------------------------------------------------------------ 2. watcher
{
  const doc = DOC1;
  // first look at +11: nothing sent, state saved
  const st = mkSt();
  eq("first look: no alerts", runTradeManagerAlerts(st, doc, NOW), []);
  eq("first look: state saved (at, flags, trailK)", st.tmAlerts.plans.GBPUSD, { at: NOW - 600, beFired: false, tpFired: false, slFired: false, trailK: -1 });

  // bid under the BE level (14.5 pips) -> no alert; bid 1.26950 -> one be alert
  st.ticks = { ts: NOW + 1, q: { GBPUSD: { bid: 1.26945, ask: 1.2696 } } };
  eq("BUY uses the bid: 1.26945 (14.5 pips) -> no be alert", runTradeManagerAlerts(st, doc, NOW + 1), []);
  st.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.2695, ask: 1.26965 } } };
  const aBe = runTradeManagerAlerts(st, doc, NOW + 2);
  eq("bid 1.26950 (+15 pips) -> one be alert", aBe.map((a) => [a.id, a.type, a.kind, a.sym, a.name, a.side, a.title, a.body, a.level, a.price, a.pips, a.prec, a.pip, a.lots, a.t]), [
    ["tm-GBPUSD-be-0-" + (NOW + 2), "tm", "be", "GBPUSD", "GBPUSD", "BUY", "Trade Manager · GBPUSD", "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.", 1.2695, 1.2695, 15, 5, 0.0001, 0.2, NOW + 2],
  ]);
  eq("same tick again -> no second alert", runTradeManagerAlerts(st, doc, NOW + 2), []);
  st.ticks = { ts: NOW + 120, q: { GBPUSD: { bid: 1.27, ask: 1.2701 } } };
  const aTr0 = runTradeManagerAlerts(st, doc, NOW + 120);
  eq("1.27000 (+20) -> one trail alert (SL 1.26900)", aTr0.map((a) => [a.id, a.kind, a.level, a.body, a.pips]), [["tm-GBPUSD-trail-0-" + (NOW + 120), "trail", 1.27, "Trailing stop: price +20 pips (1.27000). Move SL to 1.26900 (10 pips behind price).", 20]]);
  st.ticks = { ts: NOW + 240, q: { GBPUSD: { bid: 1.2705, ask: 1.2706 } } };
  eq("1.27050 (+25) -> no alert inside the 10-pip step", runTradeManagerAlerts(st, doc, NOW + 240), []);
  st.ticks = { ts: NOW + 360, q: { GBPUSD: { bid: 1.271, ask: 1.2711 } } };
  eq("1.27100 (+30) -> one trail alert (SL 1.27000)", runTradeManagerAlerts(st, doc, NOW + 360).map((a) => [a.id, a.kind, a.level, a.body]), [["tm-GBPUSD-trail-1-" + (NOW + 360), "trail", 1.271, "Trailing stop: price +30 pips (1.27100). Move SL to 1.27000 (10 pips behind price)."]]);
  st.ticks = { ts: NOW + 480, q: { GBPUSD: { bid: 1.272, ask: 1.2721 } } };
  eq("1.27200 (+40) -> one tp alert, done", runTradeManagerAlerts(st, doc, NOW + 480).map((a) => [a.id, a.kind, a.level, a.body, a.pips]), [["tm-GBPUSD-tp-0-" + (NOW + 480), "tp", 1.272, "Take profit level reached: price 1.27200 (+40 pips).", 40]]);
  eq("after tp: state done", [st.tmAlerts.plans.GBPUSD.tpFired, st.tmAlerts.plans.GBPUSD.slFired], [true, false]);
  st.ticks = { ts: NOW + 600, q: { GBPUSD: { bid: 1.268, ask: 1.2681 } } };
  eq("after tp: later prices send nothing (no sl alert)", runTradeManagerAlerts(st, doc, NOW + 600), []);

  // stop path
  const stS = mkSt();
  runTradeManagerAlerts(stS, doc, NOW);
  stS.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.2659, ask: 1.266 } } };
  eq("stop path: bid 1.26590 (21 pips under entry) -> one sl alert at the stop level, done", [runTradeManagerAlerts(stS, doc, NOW + 2).map((a) => [a.id, a.kind, a.level, a.body, a.pips]), stS.tmAlerts.plans.GBPUSD.slFired, stS.tmAlerts.plans.GBPUSD.tpFired], [[["tm-GBPUSD-sl-0-" + (NOW + 2), "sl", 1.266, "Stop level reached: price 1.26600 (-20 pips).", -21]], true, false]);
  stS.ticks = { ts: NOW + 4, q: { GBPUSD: { bid: 1.2725, ask: 1.2726 } } };
  eq("stop path: later prices send nothing", runTradeManagerAlerts(stS, doc, NOW + 4), []);
  const stSL = mkSt({ GBPUSD: 1.2659 });
  eq("first look already below the stop: no alert, slFired marked, never alerts", [runTradeManagerAlerts(stSL, doc, NOW), stSL.tmAlerts.plans.GBPUSD.slFired, runTradeManagerAlerts(stSL, doc, NOW + 120)], [[], true, []]);

  // SELL plan uses the ask + mirrored levels
  const docS = { v: 1, updatedAt: NOW, plans: { GBPUSD: PLAN_SELL } };
  const stSel = mkSt({ GBPUSD: 1.27 }, { ticks: { ts: NOW, q: { GBPUSD: { bid: 1.26685, ask: 1.2669 } } } });
  eq("SELL ask 1.26690 (+11 pips): first look, no alert", [runTradeManagerAlerts(stSel, docS, NOW).length, stSel.tmAlerts.plans.GBPUSD.beFired], [0, false]);
  stSel.ticks = { ts: NOW + 60, q: { GBPUSD: { bid: 1.2674, ask: 1.2675 } } };
  eq("SELL ask 1.26750 (+5 pips): no alert", runTradeManagerAlerts(stSel, docS, NOW + 60), []);
  stSel.ticks = { ts: NOW + 120, q: { GBPUSD: { bid: 1.26645, ask: 1.2665 } } };
  eq("SELL ask 1.26650 (+15): be alert at 1.26650 (15 pips below entry)", runTradeManagerAlerts(stSel, docS, NOW + 120).map((a) => [a.kind, a.level, a.price, a.body]), [["be", 1.2665, 1.2665, "Break-even hit: price +15 pips (1.26650). Move SL to entry 1.26800."]]);
  stSel.ticks = { ts: NOW + 180, q: { GBPUSD: { bid: 1.26595, ask: 1.266 } } };
  eq("SELL ask 1.26600 (+20): trail alert, SL 1.26700 (10 pips above the price)", runTradeManagerAlerts(stSel, docS, NOW + 180).map((a) => [a.kind, a.level, a.body]), [["trail", 1.266, "Trailing stop: price +20 pips (1.26600). Move SL to 1.26700 (10 pips behind price)."]]);
  stSel.ticks = { ts: NOW + 240, q: { GBPUSD: { bid: 1.26395, ask: 1.264 } } };
  eq("SELL ask 1.26400 (+40): tp alert", runTradeManagerAlerts(stSel, docS, NOW + 240).map((a) => [a.kind, a.level, a.body]), [["tp", 1.264, "Take profit level reached: price 1.26400 (+40 pips)."]]);

  // stale tick falls back to st.symbols[id].price
  const stOld = mkSt({ GBPUSD: 1.2691 }, { ticks: { ts: NOW, q: { GBPUSD: { bid: 1.2691, ask: 1.2692 } } } });
  runTradeManagerAlerts(stOld, doc, NOW);
  stOld.ticks = { ts: NOW - 1000, q: { GBPUSD: { bid: 1.3, ask: 1.3001 } } };
  stOld.symbols.GBPUSD.price = 1.2695;
  eq("stale tick: falls back to the last 1-minute close (1.26950 -> be alert)", [runTradeManagerAlerts(stOld, doc, NOW + 120).map((a) => [a.kind, a.price, a.pips])], [[["be", 1.2695, 15]]]);

  // switches
  const docNoBe = { v: 1, updatedAt: NOW, plans: { GBPUSD: Object.assign({}, PLAN, { be: false }) } };
  const stNb = mkSt();
  runTradeManagerAlerts(stNb, docNoBe, NOW);
  stNb.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.27, ask: 1.2701 } } };
  eq("be off: skips break-even, trail alert only", runTradeManagerAlerts(stNb, docNoBe, NOW + 2).map((a) => a.kind), ["trail"]);
  const docNoTr = { v: 1, updatedAt: NOW, plans: { GBPUSD: Object.assign({}, PLAN, { trail: false }) } };
  const stNt = mkSt();
  runTradeManagerAlerts(stNt, docNoTr, NOW);
  stNt.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.2705, ask: 1.2706 } } };
  eq("trail off: be alert only at +25", runTradeManagerAlerts(stNt, docNoTr, NOW + 2).map((a) => a.kind), ["be"]);
  stNt.ticks = { ts: NOW + 4, q: { GBPUSD: { bid: 1.271, ask: 1.2711 } } };
  eq("trail off: no trail alert later", runTradeManagerAlerts(stNt, docNoTr, NOW + 4), []);
  const docNone = { v: 1, updatedAt: NOW, plans: { GBPUSD: Object.assign({}, PLAN, { be: false, trail: false, tpsl: false }) } };
  const stNo = mkSt();
  runTradeManagerAlerts(stNo, docNone, NOW);
  stNo.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.273, ask: 1.2731 } } };
  const n1 = runTradeManagerAlerts(stNo, docNone, NOW + 2);
  stNo.ticks = { ts: NOW + 4, q: { GBPUSD: { bid: 1.265, ask: 1.2651 } } };
  const n2 = runTradeManagerAlerts(stNo, docNone, NOW + 4);
  eq("tpsl off: no target and no stop alert, watch keeps running", [n1, n2, stNo.tmAlerts.plans.GBPUSD.tpFired, stNo.tmAlerts.plans.GBPUSD.slFired, stNo.tmAlerts.plans.GBPUSD.at], [[], [], false, false, NOW - 600]);

  // edit (new at) = first look again
  const stE = mkSt();
  runTradeManagerAlerts(stE, doc, NOW);
  stE.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.27, ask: 1.2701 } } };
  runTradeManagerAlerts(stE, doc, NOW + 2); // be + trail
  const docEdit = { v: 1, updatedAt: NOW + 50, plans: { GBPUSD: Object.assign({}, PLAN, { at: NOW + 50 }) } };
  const e1 = runTradeManagerAlerts(stE, docEdit, NOW + 60);
  eq("edit: new at -> first look again (no bursts), state marks reached levels", [e1, stE.tmAlerts.plans.GBPUSD, stE.tmAlerts.plans.GBPUSD.at], [[], { at: NOW + 50, beFired: true, tpFired: false, slFired: false, trailK: 0 }, NOW + 50]);
  stE.ticks = { ts: NOW + 120, q: { GBPUSD: { bid: 1.271, ask: 1.2711 } } };
  eq("edit: next step after the edit fires the trail alert", runTradeManagerAlerts(stE, docEdit, NOW + 120).map((a) => [a.kind, a.level]), [["trail", 1.271]]);

  // gap from below BE to +25 sends be then one trail
  const stG = mkSt();
  runTradeManagerAlerts(stG, doc, NOW);
  stG.ticks = { ts: NOW + 2, q: { GBPUSD: { bid: 1.2705, ask: 1.2706 } } };
  eq("gap to +25: be then one trail for the reached step k=0 (+20 level, SL 10 pips behind it)", runTradeManagerAlerts(stG, doc, NOW + 2).map((a) => [a.kind, a.body]), [["be", "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800."], ["trail", "Trailing stop: price +20 pips (1.27000). Move SL to 1.26900 (10 pips behind price)."]]);

  // pair not in the watch list / no price: skipped, state rules
  const stNoWatch = mkSt();
  runTradeManagerAlerts(stNoWatch, doc, NOW);
  stNoWatch.selected = ["EURUSD"];
  eq("pair not in the watch list: skipped, removed plan state dropped", [runTradeManagerAlerts(stNoWatch, doc, NOW + 2), Object.keys(stNoWatch.tmAlerts.plans)], [[], []]);
  const stNoPrice = mkSt();
  runTradeManagerAlerts(stNoPrice, doc, NOW);
  stNoPrice.symbols.GBPUSD.price = null;
  eq("no price: skipped, state kept", [runTradeManagerAlerts(stNoPrice, doc, NOW + 2), stNoPrice.tmAlerts.plans.GBPUSD && stNoPrice.tmAlerts.plans.GBPUSD.at], [[], NOW - 600]);

  // next line + view
  const stt = { at: PLAN.at, beFired: true, tpFired: false, slFired: false, trailK: 0 };
  const nx = tmNextAlert(PLAN, stt, 1.2705, 0.0001, 5);
  eq("next line: after be + trail 0 at 1.27050 -> trailing at 1.27100, 5 pips away", [nx.kind, nx.level, nx.pipsAway, nx.name, nx.text, nx.title, nx.body], ["trail", 1.271, 5, "trailing alert", "Next: trailing alert at 1.27100 · 5 pips away", "Trade Manager · GBPUSD", "Trailing stop: price +30 pips (1.27100). Move SL to 1.27000 (10 pips behind price)."]);
  const nxStop = tmNextAlert(Object.assign({}, PLAN, { trail: false }), { at: PLAN.at, beFired: true, tpFired: false, slFired: false, trailK: -1 }, 1.2724, 0.0001, 5);
  eq("next line fallback: no level above the price -> stop-loss alert", [nxStop && nxStop.kind, nxStop && nxStop.text, nxStop && nxStop.body], ["sl", "Next: stop-loss alert at 1.26600 · 64 pips away", "Stop level reached: price 1.26600 (-20 pips)."]);
  eq("next line: done -> null", [tmNextAlert(PLAN, { at: 1, beFired: true, tpFired: true, slFired: false, trailK: 2 }, 1.271, 0.0001, 5), tmNextAlert(PLAN, { at: 1, beFired: false, tpFired: false, slFired: true, trailK: -1 }, 1.271, 0.0001, 5)], [null, null]);
  eq("alert text helper: tp / sl / SELL be", [tmAlertText("tp", PLAN, 1.272, 1.272, 0, 0.0001, 5), tmAlertText("sl", PLAN, 1.266, 1.266, 0, 0.0001, 5), tmAlertText("be", PLAN_SELL, 1.2665, 1.2665, 0, 0.0001, 5)], ["Take profit level reached: price 1.27200 (+40 pips).", "Stop level reached: price 1.26600 (-20 pips).", "Break-even hit: price +15 pips (1.26650). Move SL to entry 1.26800."]);
  eq("emptyTmAlerts shape", emptyTmAlerts(), { v: 1, plans: {} });
}

// ------------------------------------------------------------------ 3. worker tick (fake E8 feed)
async function workerTick(kv, now) {
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith("https://trade.e8markets.com/")) {
      let req = {};
      try {
        req = JSON.parse(init.body);
      } catch (_) {}
      const p = (req && req.params) || {};
      const args = p.arguments || {};
      if (p.name === "e8_trade_history" && args.resolution === "1" && args.countBack === 8) {
        const payload = { symbol: args.symbol, resolution: "1", candles: [] };
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(payload) }] } }), { status: 200 });
      }
      throw new Error("mock: E8 call " + p.name + " " + JSON.stringify(args));
    }
    throw new Error("mock: fetch " + url);
  };
  const env = {
    E8_API_KEY: "test-key",
    ALERTS: {
      get: async (k) => (kv[k] != null ? JSON.parse(kv[k]) : null),
      put: async (k, v) => {
        kv[k] = String(v);
      },
    },
  };
  return runCheck(env, now);
}
const TM_PLAN_W = { pair: "GBPUSD", side: "BUY", entry: 1.1, sl: 1.098, tp: 1.104, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10, at: 100 };
function tmWorkerKv(now) {
  const ws = weekStartOf(now);
  const st = {
    v: 2, weekStart: ws, selected: ["GBPUSD"],
    symbols: {
      GBPUSD: {
        e8: "GBPUSD", name: "GBPUSD", pip: 0.0001, prec: 5, levelWeek: ws, levelMethod: "15m-rollup", levelHigh: 1.2, levelLow: 1.0,
        high: { state: "ARMED", alertTs: 0 }, low: { state: "ARMED", alertTs: 0 }, price: 1.1005, priceTs: now - 60, weekHigh: 1.2, weekLow: 1.0, lastCandleTs: now - 600, bootstrapped: true, error: null,
      },
    },
    alerts: [], lastRun: 0, errors: [], fatal: null, pairAlerts: { v: 1, edges: {}, syms: {} },
  };
  return {
    state: JSON.stringify(st),
    catalog: JSON.stringify({ ts: now, items: { GBPUSD: { symbol: "GBPUSD", name: "GBPUSD", e8Name: "GBPUSD", cls: "forex", group: "forex", quote: "USD", pip: 0.0001, prec: 5 } } }),
    trade_manager: JSON.stringify({ v: 1, updatedAt: 1, plans: { GBPUSD: TM_PLAN_W } }),
  };
}
{
  const W0 = NOW;
  const kv1 = tmWorkerKv(W0);
  const st1 = await workerTick(kv1, W0);
  eq("worker: first tick with a new plan = first look (no tm alert), state saved", [st1.alerts.filter((a) => a.type === "tm").length, st1.tmAlerts.v, st1.tmAlerts.plans.GBPUSD], [0, 1, { at: 100, beFired: false, tpFired: false, slFired: false, trailK: -1 }]);
  const sd = JSON.parse(kv1.state);
  sd.symbols.GBPUSD.price = 1.1015; // +15 pips
  kv1.state = JSON.stringify(sd);
  const st2 = await workerTick(kv1, W0 + 120);
  const a2 = st2.alerts.filter((a) => a.type === "tm");
  eq("worker tick: +15 pips fires one tm be alert (not muted, saved in st.alerts)", a2.map((a) => [a.type, a.kind, a.id, a.title, a.body, a.muted === true, a.t]), [["tm", "be", "tm-GBPUSD-be-0-" + (W0 + 120), "Trade Manager · GBPUSD", "Break-even hit: price +15 pips (1.10150). Move SL to entry 1.10000.", false, W0 + 120]]);
  const sd2 = JSON.parse(kv1.state);
  sd2.symbols.GBPUSD.price = 1.102; // +20 pips
  kv1.state = JSON.stringify(sd2);
  const st3 = await workerTick(kv1, W0 + 240);
  eq("worker tick: +20 pips fires the trailing alert (SL 1.10100), newest first", st3.alerts.filter((a) => a.type === "tm").map((a) => [a.kind, a.body, a.muted === true]), [["trail", "Trailing stop: price +20 pips (1.10200). Move SL to 1.10100 (10 pips behind price).", false], ["be", "Break-even hit: price +15 pips (1.10150). Move SL to entry 1.10000.", false]]);

  // alerts OFF: recorded muted
  const kv2 = tmWorkerKv(W0);
  kv2.alerts_off = JSON.stringify({ off: true, at: W0 });
  await workerTick(kv2, W0);
  const sdO = JSON.parse(kv2.state);
  sdO.symbols.GBPUSD.price = 1.1015;
  kv2.state = JSON.stringify(sdO);
  const stO = await workerTick(kv2, W0 + 120);
  eq("worker, alerts OFF: tm alert recorded muted", stO.alerts.filter((a) => a.type === "tm").map((a) => [a.kind, a.muted]), [["be", true]]);

  // group switches off do not mute tm alerts (only alerts OFF and the kill switch do)
  const kv3 = tmWorkerKv(W0);
  kv3.alerts_switches = JSON.stringify({ week: false, month: false, asia: false });
  await workerTick(kv3, W0);
  const sdG = JSON.parse(kv3.state);
  sdG.symbols.GBPUSD.price = 1.1015;
  kv3.state = JSON.stringify(sdG);
  const stG = await workerTick(kv3, W0 + 120);
  ok("worker, three group switches off: tm alert kept, not muted by them", stG.alerts.filter((a) => a.type === "tm").length === 1 && !stG.alerts.filter((a) => a.type === "tm")[0].muted);

  // missing st.tmAlerts is initialised, old alerts kept
  const kv4 = tmWorkerKv(W0);
  const doc4 = JSON.parse(kv4.state);
  delete doc4.tmAlerts;
  doc4.alerts = [{ id: "keep-me", type: "pair", t: 1 }];
  kv4.state = JSON.stringify(doc4);
  const st4 = await workerTick(kv4, W0);
  eq("worker: missing st.tmAlerts is initialised, old alerts kept", [st4.tmAlerts.v, st4.alerts.some((a) => a.id === "keep-me"), Object.keys(st4.tmAlerts.plans)], [1, true, ["GBPUSD"]]);
}
globalThis.fetch = realFetch;

// ------------------------------------------------------------------ 4. routes and API (worker.fetch, temp KV)
{
  const env = mkEnv(DOC1);
  env.ALERTS.map.set("state", JSON.stringify(mkSt()));
  const call = (p, opts) => worker.fetch(new Request("http://phone.local" + p, opts), env, { waitUntil() {} });
  const post = (body, key = "ui-key-test") => call("/api/trade-manager", { method: "POST", headers: Object.assign({ "content-type": "application/json" }, key === null ? {} : { "x-ui-key": key }), body: typeof body === "string" ? body : JSON.stringify(body) });

  let res = await call("/trade-manager");
  let text = await res.text();
  ok("route: GET /trade-manager -> 200 html (TRADE_MANAGER_PAGE_HTML, no-store)", res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && res.headers.get("cache-control") === "no-store" && text === TRADE_MANAGER_PAGE_HTML);
  res = await call("/trade-manager.html");
  ok("route: GET /trade-manager.html -> 200 html", res.status === 200 && (await res.text()) === TRADE_MANAGER_PAGE_HTML);

  res = await call("/api/trade-manager");
  let j = await res.json();
  ok("GET /api/trade-manager: ok view + balance + sync + gates", res.status === 200 && j.ok === true && j.v === 1 && j.linked === true && j.balance === 199124.78 && j.currency === "" && j.syncedAt === NOW - 120 && j.alertsOn === true && j.killOff === false && j.now > 1700000000);
  eq("GET view: watch list in selected order with prices (no live tick)", j.watch.map((w) => [w.e8, w.price, w.live]), [["GBPUSD", 1.2691, false], ["EURUSD", 1.085, false], ["GBPJPY", 195, false], ["XAUUSD", 2620, false]]);
  const p0 = j.plans[0];
  eq("GET view: example plan numbers", [p0.pair, p0.name, p0.side, p0.entry, p0.sl, p0.tp, p0.lots, p0.at, p0.watching, p0.live, p0.price, p0.pips, p0.stopPips, p0.tpPips, p0.rr, p0.risk, p0.reward, p0.riskPct, p0.done, p0.beLevel, p0.beFired, p0.tpFired, p0.slFired, p0.trailK], ["GBPUSD", "GBPUSD", "BUY", 1.268, 1.266, 1.272, 0.2, NOW - 600, true, false, 1.2691, 11, 20, 40, 2, 40, 80, 0.0201, null, 1.2695, false, false, false, -1]);
  eq("GET view: checks (6 rows)", p0.checks.map((r) => [r.key, r.text, r.state]), [["risk", "Risk $40 · 0.02% of $199,125", "pass"], ["reward", "Reward $80 · R:R 1:2", "pass"], ["stop", "Stop 20 pips (max 40)", "pass"], ["be", "Break-even at +15 pips → SL to entry", "on"], ["trail", "Trailing from +20 pips · 10-pip steps", "on"], ["alerts", "Phone alerts ON · kill switch ON", "pass"]]);
  eq("GET view: next line = break-even, 4 pips away", [p0.next.kind, p0.next.level, p0.next.pipsAway, p0.next.name, p0.next.text, p0.next.title, p0.next.body], ["be", 1.2695, 4, "break-even alert", "Next: break-even alert at 1.26950 · 4 pips away", "Trade Manager · GBPUSD", "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800."]);
  eq("GET view: track", p0.track, { sl: 1.266, entry: 1.268, be: 1.2695, tp: 1.272, now: 1.2691 });

  // view with watcher state: be fired, trail 0 done, price 1.2705
  const envS = mkEnv(DOC1);
  envS.ALERTS.map.set("state", JSON.stringify(mkSt({ GBPUSD: 1.2705 }, { tmAlerts: { v: 1, plans: { GBPUSD: { at: PLAN.at, beFired: true, tpFired: false, slFired: false, trailK: 0 } } } })));
  const jS = await (await worker.fetch(new Request("http://phone.local/api/trade-manager"), envS, { waitUntil() {} })).json();
  eq("GET view with state: next trailing at 1.27100 · 5 pips away, trailK 0", [jS.plans[0].beFired, jS.plans[0].trailK, jS.plans[0].pips, jS.plans[0].next.kind, jS.plans[0].next.level, jS.plans[0].next.text], [true, 0, 25, "trail", 1.271, "Next: trailing alert at 1.27100 · 5 pips away"]);
  // view: done plan (tpFired) -> done "tp", next null
  const envD = mkEnv(DOC1);
  envD.ALERTS.map.set("state", JSON.stringify(mkSt({ GBPUSD: 1.272 }, { tmAlerts: { v: 1, plans: { GBPUSD: { at: PLAN.at, beFired: true, tpFired: true, slFired: false, trailK: 1 } } } })));
  const jD = await (await worker.fetch(new Request("http://phone.local/api/trade-manager"), envD, { waitUntil() {} })).json();
  eq("GET view done plan: done tp, next null", [jD.plans[0].done, jD.plans[0].next], ["tp", null]);
  // view: plan on a pair not in the watch list
  const envN = mkEnv({ v: 1, updatedAt: 1, plans: { GBPUSD: PLAN, USDJPY: Object.assign({}, PLAN, { pair: "USDJPY", entry: 150, sl: 149.8, tp: 150.4 }) } });
  envN.ALERTS.map.set("state", JSON.stringify(mkSt()));
  const jN = await (await worker.fetch(new Request("http://phone.local/api/trade-manager"), envN, { waitUntil() {} })).json();
  const nw = jN.plans.find((p) => p.pair === "USDJPY"), gw = jN.plans.find((p) => p.pair === "GBPUSD");
  eq("GET view: not-watched plan kept (watching false, price null, next null, no checks)", [nw && nw.watching, nw && nw.price, nw && nw.next, nw && nw.checks.length, gw && gw.next && gw.next.kind], [false, null, null, 0, "be"]);

  // POST auth + bad requests
  res = await post({ action: "clear", pair: "GBPUSD" }, null);
  eq("POST without key -> 403", [res.status, (await res.json()).ok], [403, false]);
  res = await post({ action: "clear", pair: "GBPUSD" }, "wrong");
  eq("POST wrong key -> 403", res.status, 403);
  res = await call("/api/trade-manager", { method: "PUT", headers: { "x-ui-key": "ui-key-test" }, body: "{}" });
  eq("PUT /api/trade-manager -> 405", res.status, 405);
  res = await post({ action: "nope" });
  eq("POST bad action -> 400", [res.status, (await res.json()).error], [400, "bad request: action must be save or clear"]);
  res = await post("not json");
  eq("POST bad JSON -> 400", [res.status, (await res.json()).error], [400, "bad request: action must be save or clear"]);
  res = await post({ action: "save", plan: Object.assign({}, PLAN, { pair: "USDJPY" }) });
  eq("POST save pair not in the watch list -> 400", [res.status, (await res.json()).error], [400, "pair is not in the watch list"]);
  res = await post({ action: "save", plan: Object.assign({}, PLAN, { sl: 1.2639 }) });
  eq("POST save stop 41 pips -> 400", [res.status, (await res.json()).error], [400, "stop over 40 pips"]);
  res = await post({ action: "save", plan: Object.assign({}, PLAN, { be: false, trail: false, tpsl: false }) });
  eq("POST save no switch -> 400", [res.status, (await res.json()).error], [400, "turn on at least one alert switch"]);
  // auth via the local header (phone app)
  res = await call("/api/trade-manager", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: JSON.stringify({ action: "clear", pair: "NOPE" }) });
  eq("POST clear missing pair via x-btmm-local -> 200 no-op", [res.status, (await res.json()).ok], [200, true]);

  // gates: kill switch OFF -> 409 KILL_MSG
  const envK = mkEnv(DOC1, tpState(), { kill_switch: { v: 1, off: true, at: NOW, onAt: 0, snapshot: null } });
  envK.ALERTS.map.set("state", JSON.stringify(mkSt()));
  res = await worker.fetch(new Request("http://phone.local/api/trade-manager", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ action: "save", plan: PLAN_EUR }) }), envK, { waitUntil() {} });
  const jK = await res.json();
  eq("kill switch OFF -> 409 KILL_MSG on save", [res.status, jK.ok, jK.error], [409, false, "Kill switch is OFF: turn it ON on the home screen widget."]);
  // clear still works with the kill switch OFF (a watch can always be removed)
  res = await worker.fetch(new Request("http://phone.local/api/trade-manager", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ action: "clear", pair: "NOPE" }) }), envK, { waitUntil() {} });
  eq("kill switch OFF: clear still 200 (no-op)", res.status, 200);

  // gates: alerts OFF -> 409
  const envOff = mkEnv(DOC1, tpState(), { alerts_off: { off: true, at: NOW } });
  envOff.ALERTS.map.set("state", JSON.stringify(mkSt()));
  res = await worker.fetch(new Request("http://phone.local/api/trade-manager", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ action: "save", plan: PLAN_EUR }) }), envOff, { waitUntil() {} });
  eq("alerts OFF -> 409 Phone alerts are OFF", [res.status, (await res.json()).error], [409, "Phone alerts are OFF: turn them on first."]);
  const envSw = mkEnv(DOC1, tpState(), { alerts_switches: { week: false, month: false, asia: false } });
  envSw.ALERTS.map.set("state", JSON.stringify(mkSt()));
  res = await worker.fetch(new Request("http://phone.local/api/trade-manager", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ action: "save", plan: PLAN_EUR }) }), envSw, { waitUntil() {} });
  eq("all three alert switches OFF -> alerts OFF, save 409", res.status, 409);
  const jOff = await (await worker.fetch(new Request("http://phone.local/api/trade-manager"), envOff, { waitUntil() {} })).json();
  eq("view: alertsOn false with alerts OFF", [jOff.alertsOn, jOff.plans[0].checks[5].text, jOff.plans[0].checks[5].state], [false, "Phone alerts OFF", "fail"]);

  // good save: EURUSD
  const logs = [];
  const origLog = console.log;
  console.log = (...a) => logs.push(a.join(" "));
  try {
    res = await post({ action: "save", plan: PLAN_EUR });
  } finally {
    console.log = origLog;
  }
  j = await res.json();
  ok("POST save EURUSD -> 200 with the fresh view (2 plans, newest first)", res.status === 200 && j.ok === true && j.plans.length === 2 && j.plans[0].pair === "EURUSD" && j.plans[0].at > 1700000000 && j.plans[1].pair === "GBPUSD");
  ok("POST save logs the line", logs.includes("trade manager: save EURUSD BUY 1.085/1.083/1.089 0.20 lots"));
  const saved = await env.ALERTS.get("trade_manager", "json");
  eq("KV trade_manager doc: EURUSD plan saved with numbers + switches", [Object.keys(saved.plans).sort(), saved.plans.EURUSD.side, saved.plans.EURUSD.entry, saved.plans.EURUSD.sl, saved.plans.EURUSD.tp, saved.plans.EURUSD.lots, saved.plans.EURUSD.be, saved.plans.EURUSD.trail, saved.plans.EURUSD.tpsl, saved.plans.EURUSD.bePips, saved.plans.EURUSD.trailFrom, saved.plans.EURUSD.trailStep], [["EURUSD", "GBPUSD"], "BUY", 1.085, 1.083, 1.089, 0.2, true, true, true, 15, 20, 10]);
  eq("GET view after save: EURUSD pips 0, next be at 1.08650 · 15 pips away", [j.plans[0].pips, j.plans[0].next.kind, j.plans[0].next.level, j.plans[0].next.text], [0, "be", 1.0865, "Next: break-even alert at 1.08650 · 15 pips away"]);

  // second save for the same pair replaces the plan
  res = await post({ action: "save", plan: Object.assign({}, PLAN, { tp: 1.276 }) });
  j = await res.json();
  eq("second save GBPUSD (tp 1.276) replaces the plan", [res.status, j.plans.length, j.plans.find((p) => p.pair === "GBPUSD").tp, j.plans.find((p) => p.pair === "GBPUSD").tpPips], [200, 2, 1.276, 80]);
  eq("KV doc: still 2 plans, GBPUSD updated", Object.keys((await env.ALERTS.get("trade_manager", "json")).plans).sort(), ["EURUSD", "GBPUSD"]);

  // clear
  res = await post({ action: "clear", pair: "EURUSD" });
  j = await res.json();
  eq("clear EURUSD -> 200, plan gone", [res.status, j.ok, j.plans.map((p) => p.pair)], [200, true, ["GBPUSD"]]);
  eq("KV doc: EURUSD removed", Object.keys((await env.ALERTS.get("trade_manager", "json")).plans), ["GBPUSD"]);

  // /api/status still ok (worker-shaped state)
  env.ALERTS.map.set("state", tmWorkerKv(NOW).state);
  res = await call("/api/status");
  j = await res.json();
  eq("GET /api/status still ok", [res.status, j.ok, Array.isArray(j.alerts), j.selected], [200, true, true, ["GBPUSD"]]);
}

// ------------------------------------------------------------------ 5. menu + theme + alert client + home page
{
  eq("menu: EXTRAS = box, desk, portfolio, trade-manager", EXTRAS.map((e) => e.id), ["box", "desk", "portfolio", "trade-manager"]);
  eq("menu: trade-manager entry (icon target)", EXTRAS[3], { id: "trade-manager", href: "/trade-manager", name: "Trade Manager", icon: "target" });
  eq("menu: PAGES = 6 steps + 4 extras = 10", [STEPS.length, PAGES.length, PAGES.filter((p) => p.id === "trade-manager").length], [6, 10, 1]);
  ok("theme: target icon in the shell SVG (circle + tick marks)", icon("target").includes("<svg") && icon("target").includes('<circle cx="12" cy="12" r="7"/>') && icon("target").includes("<path"));
  const env0 = mkEnv(null);
  const home = await (await worker.fetch(new Request("http://phone.local/"), env0, { waitUntil() {} })).text();
  ok("home page: menu has /trade-manager link with the target icon", home.includes('href="/trade-manager"') && home.includes(">Trade Manager<") && home.includes('<circle cx="12" cy="12" r="7"/>'));
  const pf = await (await worker.fetch(new Request("http://phone.local/portfolio"), env0, { waitUntil() {} })).text();
  ok("/portfolio: menu has /trade-manager link + trade-manager accent", pf.includes('href="/trade-manager"') && pf.includes('body[data-page="trade-manager"] { --a1:#22D3EE; --a2:#60A5FA; --as:rgba(96,165,250,.14); }'));

  const a = { id: "tm-GBPUSD-be-0-1", type: "tm", kind: "be", title: "Trade Manager · GBPUSD", body: "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.", sym: "GBPUSD", name: "GBPUSD", level: 1.2695, price: 1.2695, prec: 5 };
  eq("termux client: tm title and body pass through", [alertTitle(a), alertBody(a)], [a.title, a.body]);
  ok("high low page: tm alerts show the body text", HIGH_LOW_PAGE_HTML.includes('a.type === "rev" || a.type === "mp" || a.type === "tm"'));
}

// ------------------------------------------------------------------ 6. page markup (static)
const pg = TRADE_MANAGER_PAGE_HTML;
const blocks = pg.split("<script>").slice(1).map((s) => s.split("</script>")[0]);
{
  eq("page: 2 inline script blocks (shell + page)", blocks.length, 2);
  let jsErr = null;
  for (const b of blocks) {
    try {
      new Function(b);
    } catch (e) {
      jsErr = String((e && e.message) || e);
    }
  }
  ok("page: all inline scripts parse", jsErr === null);
  ok("page: no template leaks", !pg.includes("${") && !/>undefined</.test(pg) && !pg.includes("NaN"));
  ok("page: title + shell + accent + sub + help", pg.includes("<title>BTMMHACK - Trade Manager</title>") && pg.includes("<h1>Trade Manager</h1>") && pg.includes('data-page="trade-manager"') && pg.includes('class="sidenav"') && pg.includes('id="navBtn"') && pg.includes("--a1:#22D3EE") && pg.includes("--a2:#60A5FA") && pg.includes("--as:rgba(96,165,250,.14)") && pg.includes("Run the checks, then arm the plan. The server watches price; you move the stop in MT4.") && pg.includes("What this means") && pg.includes('<span class="stepchip extra">Extra tool</span>'));
  ok("page: ids present", ["acctChip", "syncTag", "banner", "checkCard", "checkRight", "checkRows", "ticketCard", "tkTitle", "tkPair", "tkBuy", "tkSell", "tkEntry", "tkEntryHint", "tkSl", "tkSlHint", "tkTp", "tkTpHint", "tkLots", "tkLotsHint", "tkStrip", "tkRR", "swBe", "swTrail", "swTpsl", "tkBePips", "tkTrailFrom", "tkTrailStep", "tkArm", "tkClear", "tkErr", "tkCancel", "plansCard", "plansRight", "plansList", "planErr", "addBtn", "alertCard", "alertTitle", "notifTitle", "notifBody"].every((id) => pg.includes('id="' + id + '"')));
  ok("page: ticket hidden, lower-case api path, read-only note, foot", pg.includes('id="ticketCard" style="display:none"') && pg.includes("/api/trade-manager") && pg.includes("Read-only: add ?key=YOUR_UI_KEY to the link to save plans.") && pg.includes("Alerts only. You move the stop in MT4. Not financial advice.") && pg.includes("Data: Pair Chart prices + E8 balance. Saved on the phone server."));
  ok("page: info panels (what, checks, ticket, plans, alert)", ["what", "checks", "ticket", "plans", "alert"].every((k) => pg.includes('id="info-' + k + '"')));
  const js = blocks[1];
  ok("page script: POST only to /api/trade-manager (one POST, one fetch target)", (js.match(/"POST"/g) || []).length === 1 && (js.match(/fetch\(/g) || []).length === 2 && js.includes('fetch("/api/trade-manager"') && !/https?:\/\//.test(js));
  ok("page script: no order / close words", !/\b(order|orders|close|closes|closed|closing)\b/i.test(js));
  ok("page: no app / other API dependency", !pg.includes("/api/status") && !pg.includes("/api/charts"));
}

// ------------------------------------------------------------------ 7. page script (fake DOM + fake fetch)
const V1 = await tradeManagerView(mkEnv(DOC1), mkSt(), NOW);
const V_EMPTY = await tradeManagerView(mkEnv(null), mkSt(), NOW);
const V2 = await tradeManagerView(mkEnv({ v: 1, updatedAt: NOW, plans: { GBPUSD: PLAN, EURUSD: PLAN_EUR } }), mkSt(), NOW);
function withPlan(v, patch) {
  const c = JSON.parse(JSON.stringify(v));
  Object.assign(c.plans[0], patch);
  return c;
}
const realSetInterval = globalThis.setInterval, hadDoc = "document" in globalThis, hadLoc = "location" in globalThis;
function mkEl() {
  return {
    innerHTML: "", textContent: "", className: "", value: "", disabled: false, style: {}, attrs: {}, handlers: {},
    addEventListener(t, fn) { this.handlers[t] = fn; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
  };
}
const IDS = ["acctChip", "syncTag", "roNote", "banner", "checkCard", "checkRight", "checkRows", "ticketCard", "tkTitle", "tkCancel", "tkPair", "tkBuy", "tkSell", "tkEntry", "tkEntryHint", "tkSl", "tkSlHint", "tkTp", "tkTpHint", "tkLots", "tkLotsHint", "tkStrip", "tkRR", "swBe", "swTrail", "swTpsl", "tkBePips", "tkTrailFrom", "tkTrailStep", "tkArm", "tkClear", "tkErr", "plansCard", "plansRight", "plansList", "planErr", "addBtn", "alertCard", "alertTitle", "notifTitle", "notifBody"];
function setup(viewFn, postFn, search = "?key=ui-key-test") {
  const els = {};
  for (const id of IDS) els[id] = mkEl();
  const timers = [], calls = [];
  globalThis.document = { getElementById: (id) => els[id] || null, addEventListener() {}, hidden: false };
  globalThis.location = { search };
  globalThis.setInterval = (fn) => { timers.push(fn); return timers.length; };
  globalThis.fetch = (url, opts = {}) => {
    const u = String(url);
    const rec = { url: u, method: opts.method || "GET", headers: opts.headers || {}, body: opts.body ? JSON.parse(opts.body) : null };
    calls.push(rec);
    if (u === "/api/trade-manager" && rec.method === "POST") return postFn ? postFn(rec) : Promise.reject(new Error("no post handler"));
    if (u === "/api/trade-manager") return viewFn(rec);
    return Promise.reject(new Error("unexpected url " + u));
  };
  new Function(blocks[1])();
  return { els, timers, calls };
}
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const okView = (v) => () => Promise.resolve({ status: 200, json: () => Promise.resolve(v) });
const okPost = (v) => () => Promise.resolve({ status: 200, json: () => Promise.resolve(Object.assign({ ok: true }, v)) });
const typeInto = (els, id, val) => { els[id].value = val; els[id].handlers.input(); };

try {
  // 7a. populated page: checklist + armed plan + alert card
  {
    const { els, timers, calls } = setup(okView(V1));
    ok("script: starts a 15 s timer + one GET", timers.length === 1 && calls.length === 1 && calls[0].url === "/api/trade-manager" && calls[0].method === "GET");
    await tick();
    ok("account: chip SIM-MXVC10Y1F1FC ACTIVE + Balance $199,125 · Synced 2 min ago", els.acctChip.innerHTML.includes("SIM-MXVC10Y1F1FC") && els.acctChip.innerHTML.includes('<span class="ast">ACTIVE</span>') && els.acctChip.innerHTML.includes("achip live") && els.syncTag.textContent === "Balance $199,125 · Synced 2 min ago" && els.syncTag.className === "live");
    ok("checklist: header GBPUSD BUY · 6 checks", els.checkRight.textContent === "GBPUSD BUY · 6 checks");
    const cr = els.checkRows.innerHTML;
    eq("checklist: 6 rows", (cr.match(/class="crow /g) || []).length, 6);
    ok("checklist: Risk row PASS", cr.includes('<div class="crow pass" data-k="risk"><span class="cico ok">✓</span><span class="ctxt">Risk $40 · 0.02% of $199,125</span><span class="pill pass">PASS</span></div>'));
    ok("checklist: Reward row PASS", cr.includes('<span class="ctxt">Reward $80 · R:R 1:2</span><span class="pill pass">PASS</span>'));
    ok("checklist: Stop row PASS", cr.includes('<span class="ctxt">Stop 20 pips (max 40)</span><span class="pill pass">PASS</span>'));
    ok("checklist: Break-even row ON", cr.includes('<div class="crow on" data-k="be">') && cr.includes('<span class="ctxt">Break-even at +15 pips → SL to entry</span><span class="pill on">ON</span>'));
    ok("checklist: Trailing row ON", cr.includes('<div class="crow on" data-k="trail">') && cr.includes('<span class="ctxt">Trailing from +20 pips · 10-pip steps</span><span class="pill on">ON</span>'));
    ok("checklist: alerts row PASS", cr.includes('<div class="crow pass" data-k="alerts">') && cr.includes('<span class="ctxt">Phone alerts ON · kill switch ON</span><span class="pill pass">PASS</span>'));
    eq("checklist: 4 PASS + 2 ON pills", [(cr.match(/pill pass">PASS</g) || []).length, (cr.match(/pill on">ON</g) || []).length], [4, 2]);

    ok("plans: caption 1 plan · 4 watch-list pairs", els.plansRight.textContent === "1 plan · 4 watch-list pairs");
    const pl = els.plansList.innerHTML;
    ok("plan block: pair, BUY badge, 0.20 lots, +11 pips, selected", pl.includes('class="pblk sel" data-pair="GBPUSD"') && pl.includes('<span class="pb-p">GBPUSD</span><span class="sb buy">BUY</span><span class="pb-l">0.20 lots</span><span class="pb-r sg-p">+11 pips</span>'));
    ok("plan block: labels SL / ENTRY / BE / TP", pl.includes('>SL 1.26600</span>') && pl.includes('>ENTRY 1.26800</span>') && pl.includes('>BE 1.26950</span>') && pl.includes('>TP 1.27200</span>'));
    ok("plan block: track ticks (SL left 0%, TP right 100%, entry 33.3%, be 58.3%)", pl.includes('<i class="trk-tick sl" style="left:0%"></i>') && pl.includes('<i class="trk-tick tp" style="left:100%"></i>') && pl.includes('<i class="trk-tick en" style="left:33.3%"></i>') && pl.includes('<i class="trk-tick be" style="left:58.3%"></i>'));
    ok("plan block: now dot at 51.7%, fill from entry to now, NOW tag", pl.includes('<i class="trk-dot" style="left:51.7%"></i>') && pl.includes('<i class="trk-fill" style="left:33.3%;width:18.3%"></i>') && pl.includes(">NOW 1.26910 (+11)</span>"));
    ok("plan block: next line + Clear", pl.includes("Next: break-even alert at 1.26950 · 4 pips away") && pl.includes('data-clear="GBPUSD">Clear</button>'));
    ok("alert card: PHONE ALERT · NEXT + next alert text", els.alertTitle.textContent === "PHONE ALERT · NEXT" && els.notifTitle.textContent === "Trade Manager · GBPUSD" && els.notifBody.textContent === "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.");
    ok("add button ready + read-only note hidden", els.addBtn.disabled === false && els.addBtn.textContent === "+ New plan for another pair" && !els.roNote.style.display);

    // 7b. + New plan: ticket prefilled to the first free watch-list pair, live checks
    els.addBtn.handlers.click();
    ok("ticket opens: New plan, pair EURUSD (first pair without a plan), switches on, defaults 15/20/10", els.ticketCard.style.display === "" && els.tkTitle.textContent === "New plan" && els.tkPair.value === "EURUSD" && els.tkPair.disabled === false && els.tkBuy.className === "on" && els.swBe.className === "sw on" && els.swTrail.className === "sw on" && els.swTpsl.className === "sw on" && els.tkBePips.value === "15" && els.tkTrailFrom.value === "20" && els.tkTrailStep.value === "10");
    ok("ticket opens: empty checklist (Risk — / Reward — / Stop —, switches ON, Arm disabled)", els.checkRight.textContent === "EURUSD BUY · 6 checks" && els.checkRows.innerHTML.includes('<div class="crow empty" data-k="risk">') && els.checkRows.innerHTML.includes('<span class="ctxt">Risk —</span>') && els.checkRows.innerHTML.includes('<span class="ctxt">Reward —</span>') && els.checkRows.innerHTML.includes('<span class="ctxt">Stop —</span>') && els.tkArm.disabled === true && els.tkArm.textContent === "Arm plan");
    ok("ticket opens: pair options mark the armed pair", els.tkPair.innerHTML.includes('value="GBPUSD">GBPUSD · armed</option>') && els.tkPair.innerHTML.includes('value="EURUSD">EURUSD</option>'));
    typeInto(els, "tkEntry", "1.268");
    typeInto(els, "tkSl", "1.266");
    typeInto(els, "tkTp", "1.272");
    typeInto(els, "tkLots", "0.2");
    const cr2 = els.checkRows.innerHTML;
    ok("typing: checklist live (Risk $40 · 0.02% of $199,125, Reward $80 · R:R 1:2, 4 PASS + 2 ON)", cr2.includes("Risk $40 · 0.02% of $199,125") && cr2.includes("Reward $80 · R:R 1:2") && cr2.includes("Phone alerts ON · kill switch ON") && (cr2.match(/pill pass">PASS/g) || []).length === 4 && (cr2.match(/pill on">ON/g) || []).length === 2);
    ok("typing: strip + R:R + hints (entry hint = now vs the typed entry)", els.tkStrip.textContent === "Risk $40 (0.02% of $199,125) · Reward $80" && els.tkRR.textContent === "R:R 1:2" && els.tkSlHint.textContent === "-20 pips" && els.tkTpHint.textContent === "+40 pips" && els.tkLotsHint.textContent === "0.20 lots" && els.tkEntryHint.textContent === "now 1.08500 (-1830 pips)");
    ok("typing: Arm plan enabled", els.tkArm.disabled === false);
    typeInto(els, "tkSl", "1.2639"); // 41 pips
    ok("stop 41 pips: Stop row red (FAIL) + Arm disabled", els.checkRows.innerHTML.includes('<div class="crow fail" data-k="stop">') && els.checkRows.innerHTML.includes('<span class="ctxt">Stop 41 pips (max 40)</span><span class="pill fail">FAIL</span>') && els.tkArm.disabled === true);
    typeInto(els, "tkSl", "1.266");
    els.tkSell.handlers.click();
    ok("SELL side with BUY levels: FAIL rows + Arm disabled", els.tkSell.className === "on" && els.tkBuy.className === "" && els.checkRows.innerHTML.includes('<div class="crow fail" data-k="stop">') && els.checkRows.innerHTML.includes('<div class="crow fail" data-k="reward">') && els.tkArm.disabled === true);
    els.tkBuy.handlers.click();
    els.swBe.handlers.click();
    els.swTrail.handlers.click();
    els.swTpsl.handlers.click();
    ok("all switches off: OFF rows + Arm disabled", els.checkRows.innerHTML.includes('<div class="crow off" data-k="be">') && els.checkRows.innerHTML.includes('<span class="pill off">OFF</span>') && els.tkArm.disabled === true);
    els.swTpsl.handlers.click();
    ok("one switch back on (Target and stop): Arm enabled again", els.tkArm.disabled === false);
    els.swBe.handlers.click();
    els.swTrail.handlers.click();
    ok("switches on again", els.checkRows.innerHTML.includes('<div class="crow on" data-k="be">') && els.checkRows.innerHTML.includes('<div class="crow on" data-k="trail">'));

    // 7c. Arm plan -> POST save -> plan shows
    let release = null;
    const { els: e3, calls: c3 } = setup(okView(V1), (rec) => new Promise((r) => { release = () => r({ status: 200, json: () => Promise.resolve(Object.assign({ ok: true }, V2)) }); }));
    await tick();
    e3.addBtn.handlers.click();
    typeInto(e3, "tkEntry", "1.268");
    typeInto(e3, "tkSl", "1.266");
    typeInto(e3, "tkTp", "1.272");
    typeInto(e3, "tkLots", "0.2");
    e3.tkArm.handlers.click();
    ok("save: button shows Saving... while the POST runs", e3.tkArm.textContent === "Saving..." && e3.tkArm.disabled === true);
    release();
    await tick();
    const post = c3.find((c) => c.method === "POST");
    eq("save POST: url, key header, body", [post.url, post.headers["x-ui-key"], post.headers["content-type"], post.body], ["/api/trade-manager", "ui-key-test", "application/json", { action: "save", plan: { pair: "EURUSD", side: "BUY", entry: 1.268, sl: 1.266, tp: 1.272, lots: 0.2, be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10 } }]);
    ok("save ok: ticket hidden, 2 plans shown newest first (EURUSD selected), checklist follows EURUSD", e3.ticketCard.style.display === "none" && e3.plansRight.textContent === "2 plans · 4 watch-list pairs" && e3.plansList.innerHTML.indexOf('data-pair="EURUSD"') >= 0 && e3.plansList.innerHTML.indexOf('data-pair="EURUSD"') < e3.plansList.innerHTML.indexOf('data-pair="GBPUSD"') && e3.plansList.innerHTML.includes('class="pblk sel" data-pair="EURUSD"') && e3.checkRight.textContent === "EURUSD BUY · 6 checks" && e3.checkRows.innerHTML.includes("Risk $40 · 0.02% of $199,125"));
    ok("save ok: alert card follows the selected plan (EURUSD)", e3.alertTitle.textContent === "PHONE ALERT · NEXT" && e3.notifTitle.textContent === "Trade Manager · EURUSD" && e3.notifBody.textContent === "Break-even hit: price +15 pips (1.08650). Move SL to entry 1.08500.");
    ok("save ok: add button + plans right", e3.addBtn.disabled === false && e3.addBtn.textContent === "+ New plan for another pair");

    // 7d. Clear (data-clear) -> POST clear -> block removed
    const afterClear = Object.assign({}, V1, { plans: [] });
    const { els: e4, calls: c4 } = setup(okView(V1), () => Promise.resolve({ status: 200, json: () => Promise.resolve(Object.assign({ ok: true }, afterClear)) }));
    await tick();
    e4.plansList.handlers.click({ target: { closest: (sel) => (sel === "[data-clear]" ? { getAttribute: () => "GBPUSD" } : null) } });
    await tick();
    const pc = c4.find((c) => c.method === "POST");
    eq("clear POST: body", [pc.url, pc.headers["x-ui-key"], pc.body], ["/api/trade-manager", "ui-key-test", { action: "clear", pair: "GBPUSD" }]);
    ok("clear ok: block removed, empty lines shown, checklist empty + alert example", !e4.plansList.innerHTML.includes('data-pair="GBPUSD"') && e4.plansList.innerHTML.includes("No armed plans. Tap + New plan and type the ticket.") && e4.plansRight.textContent === "0 plans · 4 watch-list pairs" && e4.checkRight.textContent === "No plan" && e4.checkRows.innerHTML.includes("No plan yet. Tap + New plan, type the ticket, and the checks run here.") && e4.alertTitle.textContent === "PHONE ALERT · EXAMPLE" && e4.notifTitle.textContent === "Trade Manager · GBPUSD" && e4.notifBody.textContent === "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.");
  }

  // 7e. tap a plan block -> Edit plan prefilled; 15 s refresh keeps ticket + selection
  {
    const { els, timers, calls } = setup(okView(V1));
    await tick();
    els.plansList.handlers.click({ target: { closest: (sel) => (sel === ".pblk" ? { getAttribute: () => "GBPUSD" } : null) } });
    ok("edit: ticket prefilled from the plan, pair locked, Clear shown, Update plan", els.ticketCard.style.display === "" && els.tkTitle.textContent === "Edit plan" && els.tkPair.value === "GBPUSD" && els.tkPair.disabled === true && els.tkEntry.value === "1.26800" && els.tkSl.value === "1.26600" && els.tkTp.value === "1.27200" && els.tkLots.value === "0.20" && els.tkClear.style.display === "" && els.tkArm.textContent === "Update plan" && els.tkArm.disabled === false && els.swBe.className === "sw on");
    ok("edit: selected plan outlined, checklist " + "GBPUSD BUY · 6 checks", els.plansList.innerHTML.includes('class="pblk sel" data-pair="GBPUSD"') && els.checkRight.textContent === "GBPUSD BUY · 6 checks");
    els.tkEntry.value = "1.26810";
    els.tkEntry.handlers.input();
    timers[0]();
    await tick();
    ok("refresh: second GET, ticket stays open with the typed value, selection kept", calls.filter((c) => c.method === "GET").length === 2 && els.ticketCard.style.display === "" && els.tkTitle.textContent === "Edit plan" && els.tkEntry.value === "1.26810" && els.checkRight.textContent === "GBPUSD BUY · 6 checks" && els.plansList.innerHTML.includes('class="pblk sel" data-pair="GBPUSD"'));
    els.tkCancel.handlers.click();
    ok("cancel: ticket hidden, checklist back to the selected plan", els.ticketCard.style.display === "none" && els.checkRight.textContent === "GBPUSD BUY · 6 checks" && els.checkRows.innerHTML.includes("Risk $40 · 0.02% of $199,125"));
  }

  // 7f. empty view, done plan, not-watched plan, no watch-list pairs
  {
    const { els } = setup(okView(V_EMPTY));
    await tick();
    ok("empty: no armed plans line + PHONE ALERT · EXAMPLE", els.plansList.innerHTML.includes("No armed plans. Tap + New plan and type the ticket.") && els.plansRight.textContent === "0 plans · 4 watch-list pairs" && els.alertTitle.textContent === "PHONE ALERT · EXAMPLE" && els.notifTitle.textContent === "Trade Manager · GBPUSD" && els.notifBody.textContent === "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.");
    ok("empty: checklist line + No plan", els.checkRight.textContent === "No plan" && els.checkRows.innerHTML.includes("No plan yet. Tap + New plan, type the ticket, and the checks run here.") && els.addBtn.disabled === false);
    const vDone = withPlan(V1, { done: "tp", tpFired: true, next: null });
    const { els: ed } = setup(okView(vDone));
    await tick();
    ok("done plan: TARGET HIT pill + Watch done line + No more alerts body", ed.plansList.innerHTML.includes('<span class="pill pass">TARGET HIT</span>') && ed.plansList.innerHTML.includes("Watch done · Clear or edit the plan to arm it again.") && ed.alertTitle.textContent === "PHONE ALERT · NEXT" && ed.notifTitle.textContent === "Trade Manager · GBPUSD" && ed.notifBody.textContent === "No more alerts for the armed plans.");
    const vStop = withPlan(V1, { done: "sl", slFired: true, next: null, pips: -20 });
    const { els: es } = setup(okView(vStop));
    await tick();
    ok("stop hit plan: STOP HIT pill", es.plansList.innerHTML.includes('<span class="pill fail">STOP HIT</span>') && es.notifBody.textContent === "No more alerts for the armed plans.");
    const vNw = withPlan(V1, { watching: false, price: null, pips: null, next: null, checks: [] });
    const { els: en } = setup(okView(vNw));
    await tick();
    ok("not watched plan: line Pair is not in the watch list · not watched. + dim pips", en.plansList.innerHTML.includes("Pair is not in the watch list · not watched.") && en.plansList.innerHTML.includes('<span class="pb-r sg-z">—</span>') && !en.plansList.innerHTML.includes("trk-dot") && en.notifBody.textContent === "Pair is not in the watch list · not watched.");
    const vNoWatch = Object.assign({}, V1, { watch: [], plans: [] });
    const { els: ew } = setup(okView(vNoWatch));
    await tick();
    ok("no watch-list pairs: empty lines + New plan disabled", ew.checkRows.innerHTML.includes("No watch-list pairs yet. Pick pairs on High Low.") && ew.plansList.innerHTML.includes("No watch-list pairs yet. Pick pairs on High Low.") && ew.addBtn.disabled === true && ew.plansRight.textContent === "0 plans · 0 watch-list pairs");
    const vNoBal = Object.assign({}, V1, { linked: false, balance: null, syncedAt: 0, accounts: [], killOff: true });
    vNoBal.plans = JSON.parse(JSON.stringify(V1.plans));
    vNoBal.plans[0].checks = V1.plans[0].checks.map((r) => (r.key === "alerts" ? { key: "alerts", text: "Kill switch OFF", state: "fail", blocking: true } : r.key === "risk" ? { key: "risk", text: "Risk $40 · balance not loaded", state: "pass", blocking: true } : r));
    const { els: eb } = setup(okView(vNoBal));
    await tick();
    ok("no balance / kill switch OFF: No balance yet + no account chip + kill row", eb.acctChip.innerHTML.includes("No account linked yet") && eb.syncTag.textContent === "No balance yet · Not synced yet" && eb.checkRows.innerHTML.includes("Kill switch OFF") && eb.checkRows.innerHTML.includes('<div class="crow fail" data-k="alerts">') && eb.checkRows.innerHTML.includes("Risk $40 · balance not loaded"));
    // SELL plan block: badge + track mirrored (SL left, TP right)
    const vSell = await tradeManagerView(mkEnv({ v: 1, updatedAt: NOW, plans: { GBPUSD: PLAN_SELL } }), mkSt({ GBPUSD: 1.2669 }), NOW);
    const { els: esl } = setup(okView(vSell));
    await tick();
    const psl = esl.plansList.innerHTML;
    ok("SELL plan: sell badge, track entry 33.3% / now 51.7% mirrored, NOW tag", psl.includes('<span class="sb sell">SELL</span>') && psl.includes(">NOW 1.26690 (+11)</span>") && psl.includes('<i class="trk-tick en" style="left:33.3%"></i>') && psl.includes('<i class="trk-tick be" style="left:58.3%"></i>') && psl.includes('<i class="trk-dot" style="left:51.7%"></i>') && psl.includes("Next: break-even alert at 1.26650 · 4 pips away") && esl.checkRows.innerHTML.includes('<div class="crow pass" data-k="risk">'));
  }

  // 7g. errors: load failure banner (last good data stays, clears on a good load), save and clear failures
  {
    let mode = "err";
    const { els, timers } = setup(() => (mode === "err" ? Promise.reject(new Error("boom")) : mode === "err2" ? Promise.reject(new Error("down")) : Promise.resolve({ json: () => Promise.resolve(V1) })));
    await tick();
    ok("load error: banner Cannot load the Trade Manager: boom", els.banner.style.display === "block" && els.banner.textContent === "Cannot load the Trade Manager: boom" && els.checkRows.innerHTML === "");
    mode = "ok";
    timers[0]();
    await tick();
    ok("load error: good load clears the banner", els.banner.style.display === "none" && els.banner.textContent === "" && els.plansList.innerHTML.includes("GBPUSD"));
    mode = "err2";
    timers[0]();
    await tick();
    ok("load error: later failure keeps the last good data", els.banner.style.display === "block" && els.banner.textContent === "Cannot load the Trade Manager: down" && els.plansList.innerHTML.includes("GBPUSD") && els.checkRows.innerHTML.includes("Risk $40"));
  }
  {
    // save fails (HTTP 409 error body)
    const { els } = setup(okView(V1), () => Promise.resolve({ status: 409, json: () => Promise.resolve({ ok: false, error: "Kill switch is OFF: turn it ON on the home screen widget." }) }));
    await tick();
    els.addBtn.handlers.click();
    typeInto(els, "tkEntry", "1.268");
    typeInto(els, "tkSl", "1.266");
    typeInto(els, "tkTp", "1.272");
    typeInto(els, "tkLots", "0.2");
    els.tkArm.handlers.click();
    await tick();
    ok("save error (409): Cannot save the plan: <error> under the buttons, ticket stays open", els.tkErr.style.display === "block" && els.tkErr.textContent === "Cannot save the plan: Kill switch is OFF: turn it ON on the home screen widget." && els.ticketCard.style.display === "" && els.tkArm.textContent === "Arm plan" && els.plansList.innerHTML.includes('data-pair="GBPUSD"') && !els.plansList.innerHTML.includes('data-pair="EURUSD"'));
    // save fails (network)
    const { els: e2, calls } = setup(okView(V1), () => Promise.reject(new Error("net down")));
    // reject on POST only: first call is the GET (okView)
    await tick();
    e2.addBtn.handlers.click();
    typeInto(e2, "tkEntry", "1.268");
    typeInto(e2, "tkSl", "1.266");
    typeInto(e2, "tkTp", "1.272");
    typeInto(e2, "tkLots", "0.2");
    e2.tkArm.handlers.click();
    await tick();
    ok("save error (network): Cannot save the plan: net down, data stays, POST only to /api/trade-manager", e2.tkErr.textContent === "Cannot save the plan: net down" && e2.plansList.innerHTML.includes("GBPUSD") && calls.filter((c) => c.method === "POST").every((c) => c.url === "/api/trade-manager"));
    // clear fails
    const { els: e3 } = setup(okView(V1), () => Promise.resolve({ status: 400, json: () => Promise.resolve({ ok: false, error: "nope" }) }));
    await tick();
    e3.plansList.handlers.click({ target: { closest: (sel) => (sel === "[data-clear]" ? { getAttribute: () => "GBPUSD" } : null) } });
    await tick();
    ok("clear error: Cannot clear the plan: nope at the bottom of the card, plan stays", e3.planErr.style.display === "block" && e3.planErr.textContent === "Cannot clear the plan: nope" && e3.plansList.innerHTML.includes("GBPUSD"));
  }

  // 7h. read-only without ?key=
  {
    const { els } = setup(okView(V1), null, "");
    await tick();
    ok("no key: read-only note shown", els.roNote.style.display === "block");
    els.addBtn.handlers.click();
    typeInto(els, "tkEntry", "1.268");
    typeInto(els, "tkSl", "1.266");
    typeInto(els, "tkTp", "1.272");
    typeInto(els, "tkLots", "0.2");
    ok("no key: checks pass but Arm plan stays disabled (read only)", els.tkArm.disabled === true && els.checkRows.innerHTML.includes("Risk $40 · 0.02% of $199,125"));
  }
} finally {
  globalThis.fetch = realFetch;
  globalThis.setInterval = realSetInterval;
  if (hadDoc) globalThis.document = undefined; else delete globalThis.document;
  if (hadLoc) globalThis.location = undefined; else delete globalThis.location;
}

// ------------------------------------------------------------------ 8. test alert route (phone app, POST /api/test-alert)
{
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-tm-"));
  const kvf = path.join(TMP, "kv.json");
  const st0 = { v: 2, weekStart: weekStartOf(NOW), selected: ["GBPUSD"], symbols: {}, alerts: [], lastRun: NOW, errors: [], fatal: null, pairAlerts: { v: 1, edges: {}, syms: {} } };
  fs.writeFileSync(kvf, JSON.stringify({ state: JSON.stringify(st0), alerts_off: JSON.stringify({ off: false, at: 0 }) }));
  const app = createApp({ env: { E8_API_KEY: "unused", UI_KEY: "ui-key-test" }, kvFile: kvf, tickenabled: false, log: () => {} });
  const addr = await app.start(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + addr.port;
  const H = { "content-type": "application/json", "x-ui-key": "ui-key-test" };
  try {
    globalThis.fetch = realFetch;
    let r = await fetch(base + "/api/test-alert", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tool: "tm" }) });
    eq("test-alert route: no key -> 403", r.status, 403);
    r = await fetch(base + "/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "bogus" }) });
    let jb = await r.json();
    eq("test-alert route: bad tool -> 400 listing tm", [r.status, jb.error], [400, "bad request: tool must be all, legA, legB, rev, mp or tm"]);
    r = await fetch(base + "/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "tm" }) });
    jb = await r.json();
    eq("test-alert route: tool tm -> 200 with one tm result", [r.status, jb.ok, jb.test, jb.results.map((x) => x.tool)], [200, true, true, ["tm"]]);
    let st = await (await fetch(base + "/api/status")).json();
    eq("test-alert route: tm alert stored newest first", [st.alerts.length, st.alerts[0].test, st.alerts[0].type, st.alerts[0].kind, st.alerts[0].sym, st.alerts[0].name, st.alerts[0].title, st.alerts[0].body, st.alerts[0].id === "test-TEST-TM-be-" + st.alerts[0].t], [1, true, "tm", "be", "TEST", "TEST", "Trade Manager · TEST", "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.", true]);
    r = await fetch(base + "/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "all" }) });
    jb = await r.json();
    st = await (await fetch(base + "/api/status")).json();
    eq("test-alert route: all includes tm (7 alerts, tm newest)", [jb.results.map((x) => x.tool), st.alerts.length, st.alerts[0].type, st.alerts[1].type], [["legA", "legB", "rev", "rev", "mp", "mp", "tm"], 8, "tm", "mp"]);
    const pg2 = await (await fetch(base + "/trade-manager")).text();
    ok("phone app: GET /trade-manager -> 200 with the page", pg2 === TRADE_MANAGER_PAGE_HTML);
  } finally {
    await app.close();
  }
}

if (failed) {
  console.log("FAILED: " + failed);
  process.exit(1);
}
console.log("all trade manager tests passed");
