// Local tests for the Trade Plan module + routes (no network, temp KV, fake E8).
// Run: node alerts/trade-plan-test.mjs
import worker from "./worker.mjs";
import * as tp from "./trade_plan.mjs";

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

const T0 = 1790000000;

function fakeKV(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    map: m,
    async get(k, type) {
      const v = m.has(k) ? m.get(k) : null;
      if (v === null || v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) {
      m.set(k, String(v));
    },
    async delete(k) {
      m.delete(k);
    },
    async list() {
      return { keys: [...m.keys()].map((name) => ({ name })) };
    },
  };
}

// ---------- 1. ladder maths (sheet PROP FUNDING $500,000 block) ----------
{
  const L = tp.ladderFor(500000, [50, 375, 250]);
  eq("ladder: 17 steps", [L.length, L[0].n, L[16].n], [17, 1, 17]);
  // Sheet precision: balance 4 decimals, profit 6, lots 10 (trailing zeros dropped).
  eq("ladder step 1 (sheet: 502500 / 2500 / 5 / 0.6666666667 / 1)", [L[0].target, L[0].profit, L[0].lots, L[0].month, L[0].mark], [502500, 2500, [5, 0.6666666667, 1], null, null]);
  eq("ladder step 2 (sheet: 505012.5 / 2512.5 / 5.025 / 0.67 / 1.005)", [L[1].target, L[1].profit, L[1].lots], [505012.5, 2512.5, [5.025, 0.67, 1.005]]);
  eq("ladder step 3 (sheet: 507537.5625 / 2525.0625 / 5.050125 / 0.67335 / 1.010025)", [L[2].target, L[2].profit, L[2].lots], [507537.5625, 2525.0625, [5.050125, 0.67335, 1.010025]]);
  eq("ladder step 4 (sheet: 510075.2503 / 2537.687812 / 5.075375625 / 0.67671675 / 1.015075125)", [L[3].target, L[3].profit, L[3].lots], [510075.2503, 2537.687812, [5.075375625, 0.67671675, 1.015075125]]);
  eq("ladder step 8 (sheet: 520353.522 / 2588.823492 / 5.177646985 / 0.6903529313 / 1.035529397, 1MONTH)", [L[7].target, L[7].profit, L[7].lots, L[7].month, L[7].mark], [520353.522, 2588.823492, [5.1776469847, 0.6903529313, 1.0355293969], "1 MONTH", "1MONTH"]);
  eq("ladder step 17 (sheet: 544243.2535 / 2707.677878 / 5.415355756 / 0.7220474342 / 1.083071151, 2MONTH)", [L[16].target, L[16].profit, L[16].lots, L[16].month, L[16].mark], [544243.2535, 2707.677878, [5.4153557564, 0.7220474342, 1.0830711513], "2 MONTH", "2MONTH"]);
  ok("ladder: every lot value matches the sheet within 1e-6 (steps 1, 2, 3, 4, 8, 17)", [[0, [5, 0.6666666667, 1]], [1, [5.025, 0.67, 1.005]], [2, [5.050125, 0.67335, 1.010025]], [3, [5.075375625, 0.67671675, 1.015075125]], [7, [5.177646985, 0.6903529313, 1.035529397]], [16, [5.415355756, 0.7220474342, 1.083071151]]].every(([i, want]) => want.every((w, j) => Math.abs(L[i].lots[j] - w) < 1e-6)));
  eq("ladder: only step 8 and 17 carry a month mark", L.filter((r) => r.mark).map((r) => [r.n, r.mark]), [[8, "1MONTH"], [17, "2MONTH"]]);
  ok("ladder: targets strictly increase and profit = target - previous target", L.every((r, i) => i === 0 || (r.target > L[i - 1].target && Math.abs(r.profit - (r.target - L[i - 1].target)) < 0.0002)));
  // Scaling: base 200,000 -> step 1 target 201,000, profit 1,000, lots 2 / 0.2666666667 / 0.4
  const S = tp.ladderFor(200000, [50, 375, 250]);
  eq("ladder: scaled to base 200000", [S[0].target, S[0].profit, S[0].lots, S[16].target], [201000, 1000, [2, 0.2666666667, 0.4], Math.round(200000 * Math.pow(1.005, 17) * 1e4) / 1e4]);
  // Account-size ladder (demo base 199,124.78): row 1 about 200,120.40
  const A = tp.ladderFor(199124.7799, [50, 375, 250]);
  eq("ladder: scaled to the demo balance (row 1)", [A[0].target, A[0].profit, A[0].lots], [200120.4038, 995.623899, [1.991247799, 0.2654997065, 0.3982495598]]);
  // Other TP presets: step 1 at 50/100/500 pips -> 5 / 2.5 / 0.5 lots
  eq("ladder: TP preset [50,100,500] step 1 lots", tp.ladderFor(500000, [50, 100, 500])[0].lots, [5, 2.5, 0.5]);
  // Risk % per step (stepPct fraction): 1% -> step 1 target 505000, profit 5000, lots 10 / 1.3333333333 / 2.
  const R1 = tp.ladderFor(500000, [50, 375, 250], 0.01);
  eq("ladder: risk 1% per step", [R1[0].target, R1[0].profit, R1[0].lots, R1[16].target], [505000, 5000, [10, 1.3333333333, 2], Math.round(500000 * Math.pow(1.01, 17) * 1e4) / 1e4]);
  const R20 = tp.ladderFor(500000, [50, 375, 250], 0.2);
  eq("ladder: risk 20% per step (sheet $40k block value)", [R20[0].target, R20[0].profit, R20[0].lots], [600000, 100000, [200, 26.6666666667, 40]]);
  // stepOf: first target above the balance
  eq("stepOf: at base -> step 1", tp.stepOf(L, 500000), 1);
  eq("stepOf: just below target 1 -> step 1", tp.stepOf(L, 502499.99), 1);
  eq("stepOf: exactly target 1 -> step 2", tp.stepOf(L, 502500), 2);
  eq("stepOf: between target 2 and 3 -> step 3", tp.stepOf(L, 505100), 3);
  eq("stepOf: exactly target 8 -> step 9", tp.stepOf(L, 520353.522), 9);
  eq("stepOf: below base (drawdown) -> step 1", tp.stepOf(L, 480000), 1);
  eq("stepOf: at last target -> complete (null)", tp.stepOf(L, 544243.2535), null);
  eq("stepOf: above last target -> complete (null)", tp.stepOf(L, 600000), null);
  eq("resultOf", [tp.resultOf(12.5), tp.resultOf(-0.01), tp.resultOf(0)], ["WIN", "LOSS", "FLAT"]);
  eq("statsOf", tp.statsOf([{ pnl: 250 }, { pnl: -100 }, { pnl: 0 }, { pnl: 50.25 }]), { wins: 2, losses: 1, flats: 1, net: 200.25, count: 4 });
  eq("statsOf: empty", tp.statsOf([]), { wins: 0, losses: 0, flats: 0, net: 0, count: 0 });
  eq("monthNoteFor", [tp.monthNoteFor(1, false), tp.monthNoteFor(7, false), tp.monthNoteFor(8, false), tp.monthNoteFor(16, false), tp.monthNoteFor(17, false), tp.monthNoteFor(17, true)], ["Month 1 \u00b7 1 MONTH in 7 steps", "Month 1 \u00b7 1 MONTH in 1 step", "Month 1 \u00b7 1 MONTH now", "Month 2 \u00b7 2 MONTH in 1 step", "Month 2 \u00b7 2 MONTH now", "PLAN COMPLETE \u00b7 2 MONTH"]);
}

// ---------- 2. helpers + normalisers ----------
{
  eq("tpLabelsFor: labels follow the active TP preset", [tp.tpLabelsFor([50, 375, 250]), tp.tpLabelsFor([50, 100, 500]), tp.tpLabelsFor([50, 100, 1500]), tp.tpLabelsFor([500, 1000, 1500]), tp.tpLabelsFor([25, 40, 60])], [["Forex", "Index", "N/A"], ["15M-TP", "4H-TP", "D1-TP"], ["", "", ""], ["", "", ""], ["Forex", "Index", "N/A"]]);
  eq("normRiskPct: 0.01..100, 4 dp, junk -> null", [tp.normRiskPct(0.5), tp.normRiskPct("0.1555"), tp.normRiskPct("1"), tp.normRiskPct(0.004), tp.normRiskPct(100), tp.normRiskPct(100.01), tp.normRiskPct("abc"), tp.normRiskPct(null), tp.normRiskPct(0)], [0.5, 0.1555, 1, null, 100, null, null, null, null]);
  eq("subFor: plan title shows the account balance (not the sheet $500K)", [tp.subFor(503000, "USD"), tp.subFor(199124.78, ""), tp.subFor(1000, "EUR"), tp.subFor(0, "USD"), tp.subFor(null, "USD")], ["$503,000", "$199,125", "\u20ac1,000", "", ""]);
  eq("num: strings and junk", [tp.num("500,000.50"), tp.num("$1,200"), tp.num(""), tp.num(null), tp.num("abc"), tp.num(7)], [500000.5, 1200, null, null, null, 7]);
  eq("toSec: seconds, ms, ISO, junk", [tp.toSec(1790000000), tp.toSec(1790000000000), tp.toSec("2026-12-23T12:00:00Z"), tp.toSec("nope"), tp.toSec(0)], [1790000000, 1790000000, Math.floor(Date.UTC(2026, 11, 23, 12) / 1000), 0, 0]);
  eq("listFrom: nested shapes", [tp.listFrom({ accounts: [{ id: "a" }] }).length, tp.listFrom({ data: { orders: [{ id: "o" }] } }).length, tp.listFrom({ result: { items: [{ id: "i" }] } }).length, tp.listFrom([1, 2]).length, tp.listFrom(null).length], [1, 1, 1, 2, 0]);
  const accts = tp.normAccounts({ accounts: [{ id: "SIM-1", name: "Sim 1", type: "demo", status: "active", currency: "usd", balance: "500,000.00" }, { accountId: "LIVE-2", accountType: "prop", state: "disabled" }, { id: "SIM-1", name: "dup" }, null] });
  eq("normAccounts", accts, [{ id: "SIM-1", name: "Sim 1", type: "demo", status: "ACTIVE", currency: "USD", balance: 500000, equity: null }, { id: "LIVE-2", name: "LIVE-2", type: "prop", status: "DISABLED", currency: "", balance: null, equity: null }]);
  // Live E8 shape (2026-12-23): e8_accounts_list rows use accountId + accountNumber, string balance.
  eq("normAccounts: live shape (accountId / accountNumber / string balance)", tp.normAccounts({ accounts: [{ accountId: "2c8a", accountNumber: "SIM-MXVC10Y1F1FC", status: "ACTIVE", balance: "199124.779899999999613", equity: "200000", evaluationPhase: 1 }], total: 7, activeCount: 1 }), [{ id: "2c8a", name: "SIM-MXVC10Y1F1FC", type: "", status: "ACTIVE", currency: "", balance: 199124.7799, equity: 200000 }]);
  eq("pickDefaultAccount: live SIM account picked by accountNumber", tp.pickDefaultAccount(tp.normAccounts({ accounts: [{ accountId: "aaa", accountNumber: "LIVE-1", status: "DISABLED" }, { accountId: "2c8a", accountNumber: "SIM-MXVC10Y1F1FC", status: "ACTIVE" }] })), "2c8a");
  eq("normClosedOrder: live FILLED order (realizedPnl, amount, matchedAt)", tp.normClosedOrder({ id: "864b", accountId: "2c8a", symbol: "NSDQ", market: "index", side: "SELL", orderType: "MARKET", amount: "0.01", executedPrice: "27554.07", realizedPnl: "-0.0435", status: "FILLED", createdAt: "2026-12-22T10:10:02.428Z", matchedAt: "2026-12-22T10:10:02.782Z" }), { id: "864b", at: Math.floor(Date.UTC(2026, 11, 22, 10, 10, 2) / 1000), sym: "NSDQ", side: "SELL", lots: 0.01, pnl: -0.04, result: "LOSS" });
  eq("normAccountInfo: { account: {...} }", tp.normAccountInfo({ account: { balance: 503000, equity: 503200.5, currency: "usd", marginUsed: 1200, freeMargin: 500000 } }), { balance: 503000, equity: 503200.5, currency: "USD", marginUsed: 1200, freeMargin: 500000 });
  eq("normAccountInfo: flat, equity falls back to balance", tp.normAccountInfo({ currentBalance: 1000 }), { balance: 1000, equity: 1000, currency: "", marginUsed: null, freeMargin: null });
  eq("normAccountInfo: junk", tp.normAccountInfo(null), { balance: null, equity: null, currency: "", marginUsed: null, freeMargin: null });
  eq("normPositions: side aliases + pnl aliases", tp.normPositions({ positions: [{ symbol: "EURUSD", direction: "long", volume: 0.5, unrealizedPnl: 12.5 }, { instrument: "XAUUSD", side: "SELL", lots: 0.1, upnl: -3 }, { nope: 1 }] }), [{ sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 12.5 }, { sym: "XAUUSD", side: "SELL", lots: 0.1, pnl: -3 }]);
  eq("normClosedOrder: closed trade (closedAt)", tp.normClosedOrder({ id: "o1", symbol: "EURUSD", side: "buy", volume: 0.5, pnl: 250.126, closedAt: "2026-12-23T10:00:00Z" }), { id: "o1", at: Math.floor(Date.UTC(2026, 11, 23, 10) / 1000), sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 250.13, result: "WIN" });
  eq("normClosedOrder: entry fill (pnl 0, no close time) is skipped", tp.normClosedOrder({ id: "o2", symbol: "EURUSD", side: "BUY", volume: 0.5, pnl: 0, filledAt: T0 }), null);
  eq("normClosedOrder: breakeven with a close time -> FLAT", tp.normClosedOrder({ id: "o3", symbol: "EURUSD", side: "SELL", volume: 0.2, realizedPnl: 0, closeTime: T0 + 60 }), { id: "o3", at: T0 + 60, sym: "EURUSD", side: "SELL", lots: 0.2, pnl: 0, result: "FLAT" });
  eq("normClosedOrder: no pnl -> null; loss -> LOSS", [tp.normClosedOrder({ id: "x", symbol: "EURUSD", closedAt: T0 }), tp.normClosedOrder({ orderId: "o4", ticker: "GBPUSD", direction: "short", quantity: 1, netPnl: -100.5, settledAt: T0 + 5 }).result], [null, "LOSS"]);
  // Dedupe + since + order. Entry fill and its settled twin share id o9 -> the settled one wins.
  const closed = tp.closedFromOrders(
    [
      { id: "o9", symbol: "EURUSD", side: "BUY", lots: 0.5, pnl: 0, filledAt: T0 + 100 },
      { id: "o9", symbol: "EURUSD", side: "BUY", lots: 0.5, pnl: 75, closedAt: T0 + 400 },
      { id: "o8", symbol: "XAUUSD", side: "SELL", lots: 0.1, pnl: -20, closedAt: T0 + 300 },
      { id: "old", symbol: "XAUUSD", side: "SELL", lots: 0.1, pnl: 500, closedAt: T0 - 10 },
      { id: "future", symbol: "XAUUSD", side: "SELL", lots: 0.1, pnl: 500, closedAt: T0 + 200000 }
    ],
    T0,
    T0 + 1000
  );
  eq("closedFromOrders: dedupe, since filter, future filter, newest first", closed.map((c) => [c.id, c.pnl, c.result]), [["o9", 75, "WIN"], ["o8", -20, "LOSS"]]);
  eq("pickDefaultAccount: ACTIVE + SIM demo first", tp.pickDefaultAccount([{ id: "LIVE-1", status: "ACTIVE", type: "prop", name: "Live" }, { id: "LIVE-2", status: "DISABLED", type: "demo" }, { id: "SIM-9", status: "ACTIVE", type: "demo", name: "Sim" }]), "SIM-9");
  eq("pickDefaultAccount: no ACTIVE -> first; empty -> null", [tp.pickDefaultAccount([{ id: "A", status: "DISABLED" }, { id: "B", status: "PAUSED" }]), tp.pickDefaultAccount([])], ["A", null]);
}

// ---------- 3. state: settings + reset ----------
{
  const st = tp.emptyTradePlanState();
  eq("empty state", [st.v, st.activeAccountId, st.tps, st.accounts, st.perAccount, st.auto.lastAt], [1, null, [50, 375, 250], [], {}, 0]);
  eq("empty state: risk % per step default 0.5", st.riskPct, 0.5);
  st.accounts = [{ id: "SIM-1", name: "Sim 1", status: "ACTIVE" }, { id: "LIVE-2", name: "Live 2", status: "ACTIVE" }];
  eq("settings: bad tps", [tp.applyTradePlanSettings(st, { tps: [50, 100] }).ok, tp.applyTradePlanSettings(st, { tps: [0, 100, 100] }).ok, tp.applyTradePlanSettings(st, { tps: ["a", 1, 1] }).ok, tp.applyTradePlanSettings(st, null).ok], [false, false, false, false]);
  const r1 = tp.applyTradePlanSettings(st, { tps: [50, 100, 500] });
  eq("settings: tps saved, no sync needed", [r1.ok, r1.changed, r1.needSync, st.tps], [true, true, false, [50, 100, 500]]);
  eq("settings: same tps again -> unchanged", [tp.applyTradePlanSettings(st, { tps: [50, 100, 500] }).changed], [false]);
  eq("settings: bad riskPct", [tp.applyTradePlanSettings(st, { riskPct: 0 }).ok, tp.applyTradePlanSettings(st, { riskPct: 101 }).ok, tp.applyTradePlanSettings(st, { riskPct: "a" }).ok, tp.applyTradePlanSettings(st, { riskPct: null }).ok], [false, false, false, false]);
  const rk = tp.applyTradePlanSettings(st, { riskPct: 1 });
  eq("settings: riskPct saved, no sync needed, tps kept", [rk.ok, rk.changed, rk.needSync, st.riskPct, st.tps], [true, true, false, 1, [50, 100, 500]]);
  eq("settings: same riskPct again -> unchanged", [tp.applyTradePlanSettings(st, { riskPct: 1 }).changed], [false]);
  eq("settings: unknown account", tp.applyTradePlanSettings(st, { accountId: "nope" }).ok, false);
  const r2 = tp.applyTradePlanSettings(st, { accountId: "SIM-1" });
  eq("settings: first account -> needSync", [r2.ok, r2.changed, r2.needSync, st.activeAccountId], [true, true, true, "SIM-1"]);
  eq("settings: same account -> no sync", [tp.applyTradePlanSettings(st, { accountId: "SIM-1" }).needSync], [false]);
  eq("reset: no snapshot -> error", tp.resetTradePlanState(st, T0).ok, false);
  st.perAccount["SIM-1"] = { id: "SIM-1", base: 500000, since: T0 - 500, closed: [{ id: "a", pnl: 10 }], snap: { balance: 507000, equity: 507000, open: [] } };
  const rr = tp.resetTradePlanState(st, T0 + 100);
  eq("reset: base = current balance, since = now, closed = []", [rr.ok, st.perAccount["SIM-1"].base, st.perAccount["SIM-1"].since, st.perAccount["SIM-1"].closed], [true, 507000, T0 + 100, []]);
  eq("normalizeState: wrong version -> empty; junk -> empty", [tp.normalizeState({ v: 99, tps: [1, 2, 3] }).tps, tp.normalizeState("x").activeAccountId], [[50, 375, 250], null]);
  eq("normalizeState: riskPct default / kept / bad -> default", [tp.normalizeState({ v: 1 }).riskPct, tp.normalizeState({ v: 1, riskPct: 20 }).riskPct, tp.normalizeState({ v: 1, riskPct: 0.004 }).riskPct], [0.5, 20, 0.5]);
}

// ---------- 4. syncTradePlan with a fake e8Call ----------
{
  const E8 = { E8_API_KEY: "test-key" };
  const simInfo = { account: { balance: 503000, equity: 503200, currency: "USD", marginUsed: 1200, freeMargin: 502000 } };
  const make = (log) => async (env, tool, args) => {
    log.push(tool + (args && args.accountId ? ":" + args.accountId : "") + (args && args.status ? ":" + args.status + ":" + args.page : ""));
    if (log.fail) throw new Error("E8 down");
    if (tool === "e8_accounts_list") return { accounts: [{ id: "LIVE-B", name: "Live Prop B", type: "prop", status: "active", currency: "USD", balance: 100000 }, { id: "SIM-A", name: "Sim Demo A", type: "demo", status: "ACTIVE", currency: "USD", balance: 500000 }] };
    if (tool === "e8_account_info") return args.accountId === "SIM-A" ? (log.sim2 || simInfo) : { balance: 100000, equity: 99900, currency: "USD" };
    if (tool === "e8_positions_list") return args.accountId === "SIM-A" ? { positions: [{ symbol: "EURUSD", side: "buy", volume: 0.5, unrealizedPnl: 120.5 }] } : { positions: [] };
    if (tool === "e8_orders_list" && args.accountId === "SIM-A" && log.orders) return args.status === "FILLED" ? { orders: log.orders.filled || [] } : { orders: log.orders.settled || [] };
    return { orders: [] };
  };
  // 4a. no E8 key -> failed sync recorded, no calls
  {
    const kv = fakeKV();
    const r = await tp.syncTradePlan({ ALERTS: kv }, T0, make([]), {});
    eq("sync: no E8 key fails cleanly", [r.ok, r.err, r.calls, r.view.linked, r.view.balance, r.view.step, r.view.nextTarget], [false, "no E8 key", 0, false, null, 1, 502500]);
    ok("sync: failure saved in KV (lastOk false, lastErr set)", JSON.parse(kv.map.get("tradePlan")).auto.lastOk === false && JSON.parse(kv.map.get("tradePlan")).auto.lastErr === "no E8 key");
  }
  // 4b. first sync: links the SIM account automatically
  const kv = fakeKV();
  const log = [];
  const e8 = make(log);
  const r1 = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0, e8, {});
  eq("sync 1: auto-links the ACTIVE SIM account, 5 E8 calls", [r1.ok, r1.calls, r1.view.activeAccountId, r1.view.linked, r1.view.accounts.length], [true, 5, "SIM-A", true, 2]);
  eq("sync 1: call order + accountId always passed", log, ["e8_accounts_list", "e8_account_info:SIM-A", "e8_positions_list:SIM-A", "e8_orders_list:SIM-A:FILLED:1", "e8_orders_list:SIM-A:SETTLED:1"]);
  eq("sync 1: sheet title + deposit cell = linked balance (no $500K)", [r1.view.plan.title, r1.view.plan.sub], ["PROP FUNDING TRADE PLAN", "$503,000"]);
  eq("sync 1: base = balance at link, step 1, numbers", [r1.view.base, r1.view.since, r1.view.balance, r1.view.equity, r1.view.currency, r1.view.step, r1.view.nextTarget, r1.view.remaining, r1.view.monthNote], [503000, T0, 503000, 503200, "USD", 1, 505515, 2515, "Month 1 \u00b7 1 MONTH in 7 steps"]);
  eq("sync 1: open position", [r1.view.openCount, r1.view.openPnl, r1.view.open[0]], [1, 120.5, { sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 120.5 }]);
  eq("sync 1: closed log empty (since = link time), ladder scaled to 503000", [r1.view.closed.length, r1.view.ladder[0].target, r1.view.ladder[0].lots, r1.view.ladder.length, r1.view.ladder[7].mark, r1.view.ladder[16].mark], [0, 505515, [5.03, 0.6706666667, 1.006], 17, "1MONTH", "2MONTH"]);
  ok("sync 1: state in KV key tradePlan", kv.map.has("tradePlan") && JSON.parse(kv.map.get("tradePlan")).activeAccountId === "SIM-A");
  // 4c. cadence gates
  const rSkip = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0 + 599, e8, {});
  eq("sync: within 10 min -> skipped (not due), no calls", [rSkip.ok, rSkip.skipped, rSkip.reason, log.length, rSkip.calls === undefined], [true, true, "not due", 5, true]);
  const rSoon = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0 + 10, e8, { force: true });
  eq("sync: manual within 20 s -> skipped (too soon)", [rSoon.skipped, rSoon.reason, log.length], [true, "too soon", 5]);
  // 4d. forced sync: accounts cached (4 calls), new closed trades, new balance, base kept
  log.length = 0;
  log.orders = { filled: [{ id: "o2", symbol: "GBPUSD", side: "SELL", volume: 1, pnl: 250, closedAt: T0 + 25 }, { id: "o4", symbol: "EURUSD", side: "BUY", volume: 0.5, pnl: 0, filledAt: T0 + 10 }, { id: "old", symbol: "XAUUSD", side: "BUY", volume: 0.1, pnl: 999, closedAt: T0 - 50 }], settled: [{ id: "o3", symbol: "XAUUSD", side: "BUY", volume: 0.1, pnl: -100, closeTime: T0 + 28 }, { id: "o5", symbol: "EURUSD", side: "BUY", volume: 0.1, pnl: 0, closedAt: T0 + 29 }] };
  log.sim2 = { balance: 504000, equity: 504300, currency: "USD" };
  const r2 = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0 + 30, e8, { force: true });
  eq("sync 2: 4 calls (accounts cached), base kept, new balance", [r2.ok, r2.calls, log.length, r2.view.base, r2.view.balance, r2.view.equity], [true, 4, 4, 503000, 504000, 504300]);
  eq("sync 2: closed log (newest first, old + entry fill dropped)", r2.view.closed.map((c) => [c.id, c.pnl, c.result]), [["o5", 0, "FLAT"], ["o3", -100, "LOSS"], ["o2", 250, "WIN"]]);
  eq("sync 2: stats + remaining", [r2.view.stats, r2.view.remaining, r2.view.step], [{ wins: 1, losses: 1, flats: 1, net: 150, count: 3 }, 1515, 1]);
  // 4e. failure keeps the last good snapshot
  log.fail = true;
  const r3 = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0 + 1200, e8, { force: true });
  eq("sync 3: E8 error -> ok false, error saved, snapshot kept", [r3.ok, r3.err, r3.view.balance, r3.view.closed.length, r3.view.auto.lastOk], [false, "E8 down", 504000, 3, false]);
  delete log.fail;
  // 4f. switch account -> new base (its balance), own log; 10-min gate ignored
  const st = await tp.readTradePlan({ ALERTS: kv });
  const sw = tp.applyTradePlanSettings(st, { accountId: "LIVE-B" });
  await kv.put("tradePlan", JSON.stringify(st));
  log.length = 0;
  const r4 = await tp.syncTradePlan({ ...E8, ALERTS: kv }, T0 + 1210, e8, { force: true, ignoreGap: true });
  eq("sync 4: account switch -> LIVE-B linked, base 100000, own empty log, title shows its balance", [sw.needSync, r4.ok, r4.calls, r4.view.activeAccountId, r4.view.base, r4.view.balance, r4.view.closed.length, r4.view.ladder[0].target, r4.view.plan.sub], [true, true, 4, "LIVE-B", 100000, 100000, 0, 100500, "$100,000"]);
  eq("sync 4: ladder base kept for SIM-A", (await tp.readTradePlan({ ALERTS: kv })).perAccount["SIM-A"].base, 503000);
  // 4g. complete plan: balance above step 17 target
  const st2 = tp.emptyTradePlanState();
  st2.activeAccountId = "A";
  st2.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  st2.accountsAt = T0;
  st2.perAccount.A = { id: "A", base: 500000, since: T0, closed: [], snap: { balance: 550000, equity: 550000, open: [] } };
  const v = tp.tradePlanView(st2, T0);
  eq("view: balance above the last target -> complete", [v.complete, v.step, v.remaining, v.monthNote], [true, 17, 0, "PLAN COMPLETE \u00b7 2 MONTH"]);
  eq("view: compact view keeps the 17-row ladder and the plan, newest 6 closed", [tp.tradePlanCompactView({ ...v, closed: [1, 2, 3, 4, 5, 6, 7, 8] }).ladder.length, tp.tradePlanCompactView(v).plan.title, tp.tradePlanCompactView({ ...v, closed: [1, 2, 3, 4, 5, 6, 7, 8] }).closed.length], [17, "PROP FUNDING TRADE PLAN", 6]);
  ok("view: compact view fits the widget payload limit (< 8 KB)", JSON.stringify(tp.tradePlanCompactView({ ...v, closed: [{ id: "x", at: 1790000000, sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 25.5, result: "WIN" }] })).length < 8000);
  {
    const stT = JSON.parse(JSON.stringify(st2));
    stT.tps = [50, 100, 500];
    const vt = tp.tradePlanView(stT, T0);
    eq("view: tp labels follow the active preset", [vt.plan.tpLabels, vt.tps], [["15M-TP", "4H-TP", "D1-TP"], [50, 100, 500]]);
    stT.tps = [50, 100, 1500];
    eq("view: no labels for the 50/100/1500 preset", tp.tradePlanView(stT, T0).plan.tpLabels, ["", "", ""]);
  }
  st2.perAccount.A.closed = [{ id: "a", pnl: 5 }, { id: "b", pnl: -2 }];
  eq("tradePlanSummary", tp.tradePlanSummary(st2), { account: "A", step: 17, complete: true, closed: 2, balance: 550000, lastAt: 0, lastOk: null, lastErr: null });
  eq("tradePlanSummary: not linked -> null", tp.tradePlanSummary(tp.emptyTradePlanState()), null);
}

// ---------- 4b. progressOf + live view fields (v3.82) ----------
{
  const L = tp.ladderFor(500000, [50, 375, 250]);
  eq("progressOf: null value -> null", tp.progressOf(L, 500000, null), null);
  eq("progressOf: empty ladder -> null", tp.progressOf([], 500000, 510000), null);
  eq("progressOf: at base -> step 1, 0%", tp.progressOf(L, 500000, 500000), { step: 1, complete: false, frac: 0, pct: 0, steps: 0, remaining: 2500 });
  eq("progressOf: exactly target 1 -> step 2, 0%", tp.progressOf(L, 500000, 502500), { step: 2, complete: false, frac: 0, pct: 0, steps: 1, remaining: 2512.5 });
  const p4 = tp.progressOf(L, 500000, 507900);
  eq("progressOf: balance 507900 -> step 4, 14%", [p4.step, p4.pct, p4.frac, p4.steps, p4.remaining], [4, 14, 0.1428, 3.1428, 2175.25]);
  const p6 = tp.progressOf(L, 500000, 513650);
  eq("progressOf: equity 513650 -> step 6, 40%", [p6.step, p6.pct, p6.frac, p6.steps, p6.remaining], [6, 40, 0.3997, 5.3997, 1538.75]);
  eq("progressOf: above last target -> complete", tp.progressOf(L, 500000, 550000), { step: 17, complete: true, frac: 1, pct: 100, steps: 17, remaining: 0 });
  eq("progressOf: below base clamps to 0%", tp.progressOf(L, 500000, 480000).pct, 0);
  eq("progressOf: null base uses the step % (1% ladder)", tp.progressOf(tp.ladderFor(500000, [50, 375, 250], 0.01), null, 507900, 0.01).step, 2);
  // View with base 500000, balance 507900, equity 513650: steps 1-3 done, 4-5 floating, 6 current.
  const st = tp.emptyTradePlanState();
  st.activeAccountId = "A";
  st.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  st.accountsAt = T0;
  st.perAccount.A = { id: "A", base: 500000, since: T0, closed: [], snap: { balance: 507900, equity: 513650, open: [], openPnl: 5750 } };
  const v = tp.tradePlanView(st, T0);
  eq("view: live fields", [v.step, v.liveStep, v.liveComplete, v.livePct, v.liveFrac, v.livePnl, v.liveRemaining, v.liveSteps, v.closedFrac, v.closedSteps], [4, 6, false, 40, 0.3997, 5750, 1538.75, 5.3997, 0.1428, 3.1428]);
  eq("view: auto live fields", [v.auto.liveEverySec, v.auto.eqAt, v.auto.eqErr], [30, 0, null]);
  const st2 = tp.emptyTradePlanState();
  st2.activeAccountId = "A";
  st2.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  st2.accountsAt = T0;
  st2.perAccount.A = { id: "A", base: 500000, since: T0, closed: [], snap: { balance: 507900, equity: 550000, open: [], openPnl: 42100 } };
  const v2 = tp.tradePlanView(st2, T0);
  eq("view: live complete (equity above the last target)", [v2.step, v2.complete, v2.liveStep, v2.liveComplete, v2.livePct, v2.liveFrac, v2.liveRemaining, v2.closedFrac], [4, false, 17, true, 100, 1, 0, 0.1428]);
  const v0 = tp.tradePlanView(tp.emptyTradePlanState(), T0);
  eq("view: no account -> liveStep falls back to step", [v0.liveStep, v0.livePct, v0.livePnl, v0.liveRemaining], [1, 0, null, null]);
  // Risk % per step 1: the ladder, the closed step and the live step all follow it.
  const stR = tp.emptyTradePlanState();
  stR.activeAccountId = "A";
  stR.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  stR.accountsAt = T0;
  stR.riskPct = 1;
  stR.perAccount.A = { id: "A", base: 500000, since: T0, closed: [], snap: { balance: 507900, equity: 513650, open: [], openPnl: 5750 } };
  const vr = tp.tradePlanView(stR, T0);
  eq("view: riskPct 1 -> plan.stepPct 0.01, ladder step 1 target 505000, lots", [vr.riskPct, vr.plan.stepPct, vr.ladder[0].target, vr.ladder[0].lots], [1, 0.01, 505000, [10, 1.3333333333, 2]]);
  eq("view: riskPct 1 -> closed step 2, live step 3, fills on the 1% ladder", [vr.step, vr.complete, vr.liveStep, vr.livePct, vr.liveFrac, vr.liveRemaining, vr.liveSteps, vr.closedFrac, vr.closedSteps], [2, false, 3, 71, 0.7058, 1500.5, 2.7058, 0.5743, 1.5743]);
  stR.riskPct = 20;
  const vr20 = tp.tradePlanView(stR, T0);
  eq("view: riskPct 20 -> step 1 target 600000, balance is step 1, equity step 1 at 14%", [vr20.riskPct, vr20.plan.stepPct, vr20.ladder[0].target, vr20.step, vr20.liveStep, vr20.livePct], [20, 0.2, 600000, 1, 1, 14]);
}

// ---------- 4c. refreshLiveEquity (v3.82: one e8_account_info call at most every 30 s) ----------
{
  const kv = fakeKV();
  const st = tp.emptyTradePlanState();
  st.activeAccountId = "A";
  st.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  st.accountsAt = T0 - 100;
  st.auto.lastAt = T0 - 60;
  st.auto.lastOk = true;
  st.auto.calls = 5;
  st.perAccount.A = { id: "A", base: 500000, since: T0 - 3600, closed: [], snap: { at: T0 - 60, balance: 507900, equity: 507900, open: [{ sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 0 }], openPnl: 0, openCount: 1, currency: "USD" }, syncAt: T0 - 60, syncOk: true, syncErr: null, eqAt: T0 - 60, eqTryAt: T0 - 60, eqErr: null };
  await kv.put("tradePlan", JSON.stringify(st));
  const env = { ALERTS: kv, E8_API_KEY: "test-key" };
  const calls = [];
  let logFail = false;
  const e8 = async (e, tool, args, opts) => {
    calls.push(tool + (args && args.accountId ? ":" + args.accountId : "") + (opts && opts.timeoutMs ? ":t" + opts.timeoutMs : ""));
    if (logFail) throw new Error("E8 timeout");
    return { account: { balance: 507900, equity: 513650, currency: "USD", marginUsed: 1200, freeMargin: 500000 } };
  };
  // 20 s after the full sync (which also set eqTryAt): not due, no call.
  let r = await tp.refreshLiveEquity(env, T0 - 40, e8, {});
  eq("live: within 30 s -> skipped 'not due', 0 calls", [r.ok, r.skipped, r.reason, r.calls, calls.length], [true, true, "not due", 0, 0]);
  // Due: exactly one e8_account_info call with the 8 s timeout; equity, live P&L, live step update.
  r = await tp.refreshLiveEquity(env, T0, e8, {});
  eq("live: due -> 1 account info call with 8 s timeout", [r.ok, r.calls, calls], [true, 1, ["e8_account_info:A:t8000"]]);
  eq("live: view after refresh (equity 513650, livePnl 5750, liveStep 6)", [r.view.balance, r.view.equity, r.view.livePnl, r.view.step, r.view.liveStep, r.view.livePct, r.view.liveRemaining, r.view.auto.eqAt, r.view.auto.eqErr], [507900, 513650, 5750, 4, 6, 40, 1538.75, T0, null]);
  const stAfter = await tp.readTradePlan(env);
  eq("live: snapshot updated (equity, openPnl = equity - balance, eqAt)", [stAfter.perAccount.A.snap.equity, stAfter.perAccount.A.snap.openPnl, stAfter.perAccount.A.snap.eqAt, stAfter.perAccount.A.eqAt, stAfter.perAccount.A.eqTryAt], [513650, 5750, T0, T0, T0]);
  eq("live: ladder base and since unchanged", [stAfter.perAccount.A.base, stAfter.perAccount.A.since], [500000, T0 - 3600]);
  eq("live: full sync clock (syncAt) unchanged", stAfter.perAccount.A.syncAt, T0 - 60);
  // Throttle: 10 s later 0 calls; force bypasses the gate.
  r = await tp.refreshLiveEquity(env, T0 + 10, e8, {});
  eq("live: 10 s later -> skipped, still 1 call", [r.skipped, r.reason, r.calls, calls.length], [true, "not due", 0, 1]);
  r = await tp.refreshLiveEquity(env, T0 + 10, e8, { force: true });
  eq("live: force -> 1 call", [r.ok, r.calls, calls.length, r.view.auto.eqAt], [true, 1, 2, T0 + 10]);
  // Failure: error saved, last good snapshot kept, eqErr shown, retry waits 30 s.
  logFail = true;
  r = await tp.refreshLiveEquity(env, T0 + 60, e8, {});
  eq("live: E8 error -> ok false, err saved, view kept", [r.ok, r.err, r.view.equity, r.view.liveStep, r.view.auto.eqErr, r.view.auto.eqAt], [false, "E8 timeout", 513650, 6, "E8 timeout", T0 + 10]);
  const stErr = await tp.readTradePlan(env);
  eq("live: failed try recorded in eqTryAt (eqAt kept)", [stErr.perAccount.A.eqTryAt, stErr.perAccount.A.eqAt], [T0 + 60, T0 + 10]);
  logFail = false;
  r = await tp.refreshLiveEquity(env, T0 + 80, e8, {});
  eq("live: 20 s after a failed try -> skipped 'not due'", [r.skipped, r.reason, calls.length], [true, "not due", 3]);
  r = await tp.refreshLiveEquity(env, T0 + 90, e8, {});
  eq("live: 30 s after a failed try -> retry ok, error cleared", [r.ok, r.calls, r.view.auto.eqErr, calls.length], [true, 1, null, 4]);
  // No E8 key: skipped, no call.
  r = await tp.refreshLiveEquity({ ALERTS: kv }, T0 + 500, e8, {});
  eq("live: no E8 key -> skipped, no call", [r.ok, r.reason, r.calls, calls.length], [false, "no E8 key", 0, 4]);
  // No account: skipped, no call.
  r = await tp.refreshLiveEquity({ ALERTS: fakeKV(), E8_API_KEY: "test-key" }, T0, e8, {});
  eq("live: no account -> skipped, no call", [r.ok, r.reason, r.calls, r.view.liveStep, calls.length], [true, "no account", 0, 1, 4]);
}

// ---------- 5. worker routes (fake KV + fake E8 HTTP) ----------
const realFetch = globalThis.fetch;
let mcpHandler = null;
let mcpCalls = [];
globalThis.fetch = async (url, init) => {
  const u = String(url && url.url ? url.url : url);
  if (u.indexOf("e8markets.com") >= 0) {
    const body = JSON.parse(init.body);
    const tool = body.params.name;
    const args = body.params.arguments || {};
    mcpCalls.push(tool + (args.accountId ? ":" + args.accountId : "") + (args.status ? ":" + args.status : ""));
    if (!mcpHandler) throw new Error("no mcp handler");
    const out = await mcpHandler(tool, args);
    if (out && out.__http) return new Response("err", { status: out.__http });
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(out) }] } }), { status: 200, headers: { "content-type": "application/json" } });
  }
  return realFetch(url, init);
};

{
  const nowS = Math.floor(Date.now() / 1000);
  mcpHandler = async (tool, args) => {
    if (tool === "e8_accounts_list") return { accounts: [{ id: "LIVE-B", name: "Live Prop B", type: "prop", status: "active", currency: "USD" }, { id: "SIM-A", name: "Sim Demo A", type: "demo", status: "ACTIVE", currency: "USD" }] };
    if (tool === "e8_account_info") return args.accountId === "SIM-A" ? { balance: 503000, equity: 503000, currency: "USD" } : { balance: 100000, equity: 100000, currency: "USD" };
    if (tool === "e8_positions_list") return { positions: [] };
    if (tool === "e8_orders_list" && args.accountId === "LIVE-B" && args.status === "FILLED") return { orders: [{ id: "b1", symbol: "EURUSD", side: "BUY", volume: 0.5, pnl: 42.5, closedAt: nowS + 5 }] };
    return { orders: [] };
  };
  const kv = fakeKV();
  const env = { ALERTS: kv, E8_API_KEY: "test-key", UI_KEY: "ui-key-test" };
  const call = (path, opts = {}) => worker.fetch(new Request("http://phone.local" + path, opts), env, { waitUntil() {} });

  // page + main-page link
  let res = await call("/trade-plan");
  let text = await res.text();
  ok("route: GET /trade-plan -> html page", res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && text.includes("BTMMHACK") && text.includes("Trade Plan") && text.includes("/api/trade-plan") && text.includes("Not financial advice."));
  ok("route: page has the controls (Sync, TP pips, Risk %, Reset) + tables", ["syncBtn", "tp0", "tp1", "tp2", "saveTp", "riskPct", "saveRisk", "resetBtn", "openRows", "closedRows", "ladderRows", "accts", "tptiles"].every((id) => text.includes('id="' + id + '"')) && text.includes("Risk % per step") && text.includes("Save risk") && text.includes("Risk % is the percent each ladder step adds"));
  ok("route: all page scripts parse (no template-literal escape bug)", (() => { const ms = [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)]; if (ms.length < 2) return false; for (const m of ms) { try { new Function(m[1]); } catch (e) { console.log("page script error: " + e.message); return false; } } return true; })());
  ok("route: page uses the shared theme shell + per-page accent (trade-plan green -> lime)", text.includes('data-page="trade-plan"') && text.includes('class="sidenav"') && text.includes('id="navBtn"') && text.includes("--a1:#22C55E") && text.includes("--a2:#A3E635") && text.includes("What this means") && !text.includes("#0b1220"));
  ok("route: page cells have vertical lines and whole-dollar money text", text.includes("border-right: 1px solid #22314d") && text.includes("toLocaleString(\"en-US\")") && !text.includes("minimumFractionDigits: 2"));
  res = await call("/");
  text = await res.text();
  ok("route: main page links to /trade-plan", res.status === 200 && text.includes('href="/trade-plan"'));

  // GET view before any sync
  res = await call("/api/trade-plan");
  let j = await res.json();
  eq("route: GET /api/trade-plan (empty; sheet title, no deposit yet, risk 0.5%)", [res.status, j.ok, j.v, j.linked, j.balance, j.step, j.steps, j.activeAccountId, j.tps, j.riskPct, j.plan.stepPct, j.ladder.length, j.nextTarget, j.plan.title, j.plan.sub, j.plan.tpLabels, j.ladder[7].mark], [200, true, 1, false, null, 1, 17, null, [50, 375, 250], 0.5, 0.005, 17, 502500, "PROP FUNDING TRADE PLAN", "", ["Forex", "Index", "N/A"], "1MONTH"]);

  // POST auth: no key, no loopback header -> 403
  for (const p of ["/api/trade-plan/sync", "/api/trade-plan/settings", "/api/trade-plan/reset"]) {
    res = await call(p, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    eq("route: POST " + p + " without key -> 403", [res.status, (await res.json()).ok], [403, false]);
  }
  res = await call("/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "wrong" }, body: "{}" });
  eq("route: POST sync wrong key -> 403", res.status, 403);
  res = await call("/api/trade-plan/sync");
  eq("route: GET /api/trade-plan/sync -> 405", res.status, 405);

  // reset before any snapshot -> 409
  res = await call("/api/trade-plan/reset", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{}" });
  eq("route: reset without snapshot -> 409", [res.status, (await res.json()).error.includes("no account snapshot")], [409, true]);

  // sync via local header (phone widget / ticker path)
  mcpCalls = [];
  res = await call("/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{}" });
  j = await res.json();
  eq("route: POST sync (local) -> linked SIM-A, 5 E8 calls, title = $503,000", [res.status, j.ok, j.sync.ok, j.sync.skipped, j.activeAccountId, j.linked, j.balance, j.base, j.step, j.auto.lastOk, j.auto.calls, mcpCalls.length, j.plan.sub], [200, true, true, false, "SIM-A", true, 503000, 503000, 1, true, 5, 5, "$503,000"]);

  // settings: bad bodies -> 400
  for (const [body, name] of [["{bad json", "bad json"], ["[]", "array"], [JSON.stringify({ tps: [1, 2] }), "2 tps"], [JSON.stringify({ accountId: "NOPE" }), "unknown account"], [JSON.stringify({ riskPct: 0 }), "risk 0"], [JSON.stringify({ riskPct: 100.5 }), "risk over 100"]]) {
    res = await call("/api/trade-plan/settings", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body });
    eq("route: settings " + name + " -> 400", [res.status, (await res.json()).ok], [400, false]);
  }
  // settings: TP change via x-ui-key, no sync
  mcpCalls = [];
  res = await call("/api/trade-plan/settings", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ tps: [50, 100, 500] }) });
  j = await res.json();
  eq("route: settings tps -> saved, ladder rebuilt, no E8 call", [res.status, j.ok, j.tps, j.ladder[0].lots, mcpCalls.length], [200, true, [50, 100, 500], [5.03, 2.515, 0.503], 0]);
  // settings: Risk % change via x-ui-key -> ladder rebuilt, no sync; back to 0.5 after.
  mcpCalls = [];
  res = await call("/api/trade-plan/settings", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ riskPct: 1 }) });
  j = await res.json();
  eq("route: settings riskPct 1 -> saved, ladder rebuilt, no E8 call", [res.status, j.ok, j.riskPct, j.plan.stepPct, j.ladder[0].target, j.tps, mcpCalls.length], [200, true, 1, 0.01, 508030, [50, 100, 500], 0]);
  res = await call("/api/trade-plan/settings", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: JSON.stringify({ riskPct: 0.5 }) });
  j = await res.json();
  eq("route: settings riskPct back to 0.5 -> ladder restored", [res.status, j.ok, j.riskPct, j.plan.stepPct, j.ladder[0].target], [200, true, 0.5, 0.005, 505515]);
  // settings: switch account -> syncs LIVE-B (ignores the 20 s gap)
  mcpCalls = [];
  res = await call("/api/trade-plan/settings", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: JSON.stringify({ accountId: "LIVE-B" }) });
  j = await res.json();
  eq("route: settings accountId -> LIVE-B linked with its balance + closed trade", [res.status, j.ok, j.activeAccountId, j.base, j.balance, j.closed.length, j.closed[0].pnl, j.closed[0].result, mcpCalls.length], [200, true, "LIVE-B", 100000, 100000, 1, 42.5, "WIN", 4]);
  // sync now via x-ui-key right away -> skipped (too soon, 20 s gap)
  res = await call("/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: "{}" });
  j = await res.json();
  eq("route: sync right after a sync -> skipped 'too soon', HTTP 200", [res.status, j.ok, j.sync.ok, j.sync.skipped, j.sync.reason], [200, true, true, true, "too soon"]);
  // reset via key: base = current balance, closed cleared
  res = await call("/api/trade-plan/reset", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: "{}" });
  j = await res.json();
  eq("route: reset -> base = balance, log cleared, since = now", [res.status, j.ok, j.base, j.balance, j.closed.length, j.since >= nowS, j.step], [200, true, 100000, 100000, 0, true, 1]);
  ok("route: state saved in KV key tradePlan", kv.map.has("tradePlan") && JSON.parse(kv.map.get("tradePlan")).perAccount["LIVE-B"].closed.length === 0);
  // sync error from E8 -> HTTP 200 with ok, sync.ok false, last snapshot kept
  mcpHandler = async () => {
    throw new Error("E8 down");
  };
  const kvErr = fakeKV();
  const envErr = { ALERTS: kvErr, E8_API_KEY: "test-key", UI_KEY: "ui-key-test" };
  const sres = await worker.fetch(new Request("http://phone.local/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{}" }), envErr, { waitUntil() {} });
  const sj = await sres.json();
  eq("route: sync with E8 error -> HTTP 200, ok, sync.ok false, error text, no snapshot", [sres.status, sj.ok, sj.sync.ok, sj.sync.err, sj.linked, sj.balance, sj.auto.lastOk], [200, true, false, "E8 down", false, null, false]);
  // an existing snapshot stays when a later sync fails
  const prevState = JSON.parse(kv.map.get("tradePlan"));
  prevState.auto.lastAt = 1;
  const kvKeep = fakeKV({ tradePlan: JSON.stringify(prevState) });
  const envKeep = { ALERTS: kvKeep, E8_API_KEY: "test-key", UI_KEY: "ui-key-test" };
  const kres = await worker.fetch(new Request("http://phone.local/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{}" }), envKeep, { waitUntil() {} });
  const kj = await kres.json();
  eq("route: failed sync keeps the last good snapshot", [kres.status, kj.ok, kj.sync.ok, kj.auto.lastOk, kj.auto.lastErr, kj.linked, kj.balance], [200, true, false, false, "E8 down", true, 100000]);
  // rate-limited (429) -> sync fails, no throw
  mcpHandler = async () => ({ __http: 429 });
  const kv429 = fakeKV();
  const env429 = { ALERTS: kv429, E8_API_KEY: "test-key", UI_KEY: "ui-key-test" };
  const sres2 = await worker.fetch(new Request("http://phone.local/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{}" }), env429, { waitUntil() {} });
  const sj2 = await sres2.json();
  eq("route: sync 429 -> HTTP 200, sync.ok false, rate limit text", [sres2.status, sj2.ok, sj2.sync.ok, String(sj2.sync.err || "").includes("429")], [200, true, false, true]);
  eq("route: 404 for unknown trade-plan action", (await worker.fetch(new Request("http://phone.local/api/trade-plan/nope", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "ui-key-test" }, body: "{}" }), envErr, { waitUntil() {} })).status, 404);
}

// ---------- 6. worker GET /api/trade-plan triggers live equity (at most every 30 s) ----------
{
  const nowS = Math.floor(Date.now() / 1000);
  mcpCalls = [];
  mcpHandler = async (tool, args) => {
    if (tool === "e8_account_info") return { balance: 507900, equity: 513650, currency: "USD" };
    return { orders: [], positions: [] };
  };
  const st = tp.emptyTradePlanState();
  st.activeAccountId = "A";
  st.accounts = [{ id: "A", name: "A", status: "ACTIVE" }];
  st.accountsAt = nowS - 1000;
  st.auto.lastAt = nowS - 120;
  st.auto.lastOk = true;
  st.auto.calls = 5;
  st.perAccount.A = { id: "A", base: 500000, since: nowS - 86400, closed: [], snap: { at: nowS - 120, balance: 507537.56, equity: 507537.56, open: [], openPnl: 0, openCount: 0, currency: "USD" }, syncAt: nowS - 120, syncOk: true, syncErr: null, eqAt: nowS - 120, eqTryAt: nowS - 120, eqErr: null };
  const kv = fakeKV({ tradePlan: JSON.stringify(st) });
  const env = { ALERTS: kv, E8_API_KEY: "test-key", UI_KEY: "ui-key-test" };
  const call = (path) => worker.fetch(new Request("http://phone.local" + path), env, { waitUntil() {} });
  let res = await call("/api/trade-plan");
  let j = await res.json();
  eq("route: GET trade plan with old equity -> 1 account info call, live fields", [res.status, mcpCalls, j.balance, j.equity, j.livePnl, j.step, j.liveStep, j.livePct, j.auto.eqAt >= nowS, j.auto.liveEverySec], [200, ["e8_account_info:A"], 507900, 513650, 5750, 4, 6, 40, true, 30]);
  const savedEqAt = JSON.parse(kv.map.get("tradePlan")).perAccount.A.eqAt;
  mcpCalls = [];
  res = await call("/api/trade-plan");
  j = await res.json();
  eq("route: second GET within 30 s -> no E8 call, live values still served", [res.status, mcpCalls.length, j.equity, j.liveStep, j.auto.eqAt], [200, 0, 513650, 6, savedEqAt]);
  // E8 failure on the live call: the page still loads, the view is kept and eqErr is set.
  const st2 = JSON.parse(kv.map.get("tradePlan"));
  st2.perAccount.A.eqAt = nowS - 100;
  st2.perAccount.A.eqTryAt = nowS - 100;
  await kv.put("tradePlan", JSON.stringify(st2));
  mcpHandler = async () => {
    throw new Error("E8 down");
  };
  mcpCalls = [];
  res = await call("/api/trade-plan");
  j = await res.json();
  eq("route: live refresh fails -> HTTP 200, view kept, eqErr set", [res.status, mcpCalls.length, j.balance, j.equity, j.liveStep, String(j.auto.eqErr || "").includes("E8 down")], [200, 1, 507900, 513650, 6, true]);
}

globalThis.fetch = realFetch;

if (failed) {
  console.log("FAILED: " + failed);
  process.exit(1);
}
console.log("all trade plan tests passed");
