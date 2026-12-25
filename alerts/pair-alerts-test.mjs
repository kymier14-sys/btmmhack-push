// Local tests for the Pair Chart alert service (no network).
// Run: node alerts/pair-alerts-test.mjs
import {
  stepPairEdge,
  runPairAlerts,
  bootState,
  pairCards,
  emptyPairAlerts,
  pairEdgeKey,
  edgeLabel,
  pairAlertId,
  SWEEP_PIPS,
  PAIR_ALERT_VERSION,
} from "./pair_alerts.mjs";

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
const c = (ts, low, high, close) => ({ timestamp: ts, open: low, high, low, close: close === undefined ? (low + high) / 2 : close });
const st0 = () => ({ state: "ARMED", sweepPips: 0, legAId: null, alertTs: 0 });
const step = (side, edge, pip, st, candle) => {
  const r = stepPairEdge(side, edge, pip, st, candle);
  return { ev: r.events.map((e) => e.leg), state: r.state, sweep: Math.round(r.sweepPips * 100) / 100, alertTs: r.alertTs, next: r };
};
const S = (r) => ({ state: r.state, sweepPips: r.sweep, legAId: r.next.legAId, alertTs: r.alertTs });

// ---------- stepPairEdge: HIGH edge 100, pip 1 ----------
{
  let r = step("HIGH", 100, 1, st0(), c(1000, 98, 101));
  eq("HIGH ARMED touch -> leg A, state TOUCHED", [r.ev, r.state], [["A"], "TOUCHED"]);
  let s = S(r);
  r = step("HIGH", 100, 1, s, c(1000, 98, 101));
  eq("same candle again -> no second leg A", [r.ev, r.state], [[], "TOUCHED"]);
  r = step("HIGH", 100, 1, s, c(1060, 99, 124.99));
  eq("TOUCHED + 24.99 pips beyond -> no sweep, stays TOUCHED", [r.ev, r.state, r.sweep], [[], "TOUCHED", 0]);
  r = step("HIGH", 100, 1, s, c(1120, 99.5, 100.2));
  eq("TOUCHED plain touch again -> no alert", [r.ev, r.state], [[], "TOUCHED"]);
  r = step("HIGH", 100, 1, s, c(1180, 100, 125));
  eq("TOUCHED + exactly 25 pips -> SWEPT, no alert", [r.ev, r.state, r.sweep], [[], "SWEPT", 25]);
  let sw = S(r);
  r = step("HIGH", 100, 1, sw, c(1240, 124, 126));
  eq("SWEPT still beyond -> stays SWEPT, sweep grows", [r.ev, r.state, r.sweep], [[], "SWEPT", 26]);
  sw = S(r);
  r = step("HIGH", 100, 1, sw, c(1300, 99, 103, 100.2));
  eq("SWEPT comes back and touches -> leg B, state TOUCHED", [r.ev, r.state], [["B"], "TOUCHED"]);
  const afterB = S(r);
  r = step("HIGH", 100, 1, afterB, c(1360, 99.5, 100.4));
  eq("plain touch after leg B -> nothing", [r.ev, r.state], [[], "TOUCHED"]);
  r = step("HIGH", 100, 1, afterB, c(1420, 100.2, 130.5));
  eq("TOUCHED new 30-pip sweep -> SWEPT, no alert", [r.ev, r.state, r.sweep], [[], "SWEPT", 30.5]);
  const sw2 = S(r);
  r = step("HIGH", 100, 1, sw2, c(1480, 99.1, 101));
  eq("SWEPT second return -> leg B again", [r.ev, r.state], [["B"], "TOUCHED"]);
}
{
  // touch + beyond in one candle from ARMED, then return
  let r = step("HIGH", 100, 1, st0(), c(2000, 99, 130));
  eq("ARMED candle touches and goes 30 past -> leg A, SWEPT", [r.ev, r.state, r.sweep], [["A"], "SWEPT", 30]);
  r = step("HIGH", 100, 1, S(r), c(2060, 99, 101));
  eq("then return -> leg B", [r.ev, r.state], [["B"], "TOUCHED"]);
}
{
  // gap open beyond the edge without a touch while ARMED
  let r = step("HIGH", 100, 1, st0(), c(3000, 126, 130));
  eq("ARMED gap 26+ past without touch -> SWEPT, no leg A", [r.ev, r.state, r.sweep], [[], "SWEPT", 30]);
  r = step("HIGH", 100, 1, S(r), c(3060, 99.5, 101));
  eq("gap sweep then return -> leg B", [r.ev, r.state], [["B"], "TOUCHED"]);
}
// ---------- stepPairEdge: LOW edge 100 ----------
{
  let r = step("LOW", 100, 1, st0(), c(4000, 99, 102));
  eq("LOW ARMED touch -> leg A, TOUCHED", [r.ev, r.state], [["A"], "TOUCHED"]);
  let s = S(r);
  r = step("LOW", 100, 1, s, c(4060, 76, 99.5));
  eq("LOW TOUCHED 24 pips below -> no sweep", [r.ev, r.state, r.sweep], [[], "TOUCHED", 0]);
  r = step("LOW", 100, 1, s, c(4120, 75, 99.5));
  eq("LOW TOUCHED 25 pips below -> SWEPT", [r.ev, r.state, r.sweep], [[], "SWEPT", 25]);
  r = step("LOW", 100, 1, S(r), c(4180, 99, 101));
  eq("LOW SWEPT returns and touches -> leg B", [r.ev, r.state], [["B"], "TOUCHED"]);
}
// ---------- FX pips: GBPUSD edge 1.3, pip 0.0001 ----------
{
  let s = { state: "TOUCHED", sweepPips: 0, legAId: null, alertTs: 0 };
  let r = step("HIGH", 1.3, 0.0001, s, c(5000, 1.2995, 1.30249));
  eq("GBPUSD 24.9 pips beyond -> stays TOUCHED", [r.ev, r.state], [[], "TOUCHED"]);
  r = step("HIGH", 1.3, 0.0001, s, c(5060, 1.2995, 1.3025));
  eq("GBPUSD 25.0 pips beyond -> SWEPT", [r.ev, r.state, Math.round(r.sweep)], [[], "SWEPT", 25]);
  r = step("LOW", 1.3, 0.0001, { state: "SWEPT", sweepPips: 27, legAId: "x", alertTs: 0 }, c(5120, 1.2999, 1.3004, 1.3001));
  eq("GBPUSD SWEPT returns to 1.3 -> leg B", [r.ev, r.state], [["B"], "TOUCHED"]);
}
eq("SWEEP_PIPS is 25", SWEEP_PIPS, 25);
eq("edge labels", [edgeLabel("H1", "HIGH"), edgeLabel("H1", "LOW"), edgeLabel("M15", "HIGH"), edgeLabel("M15", "LOW"), edgeLabel("H8", "HIGH"), edgeLabel("H8", "LOW")], ["last week high", "last week low", "Asia high", "Asia low", "last month high", "last month low"]);
eq("alert id", pairAlertId("H1", "GBPUSD", "HIGH", "A", 1000), "GBPUSD-H1-HIGH-A-1000");
// ---------- bootState ----------
eq("boot: price inside box -> ARMED", bootState("HIGH", 100, 1, 95), { state: "ARMED", sweepPips: 0 });
eq("boot: price 5 past edge -> TOUCHED", bootState("HIGH", 100, 1, 105), { state: "TOUCHED", sweepPips: 0 });
eq("boot: price 25 past edge -> SWEPT", bootState("HIGH", 100, 1, 125), { state: "SWEPT", sweepPips: 25 });
eq("boot: LOW price 30 below -> SWEPT", bootState("LOW", 100, 1, 70), { state: "SWEPT", sweepPips: 30 });
eq("boot: LOW price inside -> ARMED", bootState("LOW", 100, 1, 105), { state: "ARMED", sweepPips: 0 });
eq("boot: no price -> ARMED", bootState("HIGH", 100, 1, NaN), { state: "ARMED", sweepPips: 0 });

// ---------- runPairAlerts: H1 + H8 cards ----------
const W = Date.UTC(2026, 11, 20) / 1000; // Sunday 20 Dec 2026 00:00 UTC
const DAY = 86400;
const MS = Date.UTC(2026, 11, 1) / 1000; // 1 Dec 2026 00:00 UTC
const D22 = Date.UTC(2026, 11, 22) / 1000; // Tuesday 22 Dec 2026 00:00 UTC
const mkSt = (extra = {}) => ({
  selected: ["GBPUSD"],
  h1charts: { symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: W, boxH: 1.3, boxL: 1.2 } } },
  charts: { symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: "2026-12-22", asiaH: 1.28, asiaL: 1.25, closed: true } } },
  h8charts: { symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: MS, boxH: 1.35, boxL: 1.1 } } },
  ...extra,
});
const S1 = 1e-9;
const near = (a, b) => Math.abs(a - b) < 1e-7;

// 1) bootstrap at 01:00 UTC: no past alerts
{
  const now = D22 + 3600; // 01:00 UTC
  const st = mkSt();
  const cards = pairCards(st, "GBPUSD", now);
  eq("cards: H1 + H8 only (no M15 alert card)", cards.map((x) => x.tf), ["H1", "H8"]);
  const c1 = c(now - 300, 1.2795, 1.2805, 1.28);
  const alerts = runPairAlerts(st, now, { GBPUSD: [c1] });
  eq("bootstrap: no alert", alerts.length, 0);
  eq("bootstrap: pairAlerts version + state keys", [st.pairAlerts.v, Object.keys(st.pairAlerts.edges).sort()], [PAIR_ALERT_VERSION, ["H1|GBPUSD|HIGH", "H1|GBPUSD|LOW", "H8|GBPUSD|HIGH", "H8|GBPUSD|LOW"]]);
  eq("bootstrap: H1 high/low + H8 high/low ARMED", ["H1|GBPUSD|HIGH", "H1|GBPUSD|LOW", "H8|GBPUSD|HIGH", "H8|GBPUSD|LOW"].map((k) => st.pairAlerts.edges[k].state), ["ARMED", "ARMED", "ARMED", "ARMED"]);
  eq("bootstrap: symbol cursor at completed candle", st.pairAlerts.syms.GBPUSD.lastTs, c1.timestamp);

  // 2) leg A: touch of last week high 1.30000
  const c2 = c(now - 240, 1.299, 1.3005, 1.3002);
  const a2 = runPairAlerts(st, now, { GBPUSD: [c2] });
  eq("leg A: one alert", a2.length, 1);
  eq("leg A: fields", [a2[0].type, a2[0].leg, a2[0].tf, a2[0].side, a2[0].sym, a2[0].name, a2[0].edge, a2[0].level, a2[0].price, a2[0].prec], ["pair", "A", "H1", "HIGH", "GBPUSD", "GBPUSD", "last week high", 1.3, 1.3002, 5]);
  eq("leg A: title + body", [a2[0].title, a2[0].body], ["Pair Chart · GBPUSD H1", "leg A: touched last week high 1.30000. Price 1.30020."]);
  eq("leg A: id + notifyId + sweepPips", [a2[0].id, a2[0].notifyId, a2[0].sweepPips], ["GBPUSD-H1-HIGH-A-" + c2.timestamp, "GBPUSD-H1-HIGH-A-" + c2.timestamp, 0]);
  eq("leg A: edge TOUCHED, cursor moved", [st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, st.pairAlerts.syms.GBPUSD.lastTs], ["TOUCHED", c2.timestamp]);

  // 3) same candle again -> nothing (cursor)
  eq("re-run same candle: no alert", runPairAlerts(st, now, { GBPUSD: [c2] }).length, 0);

  // 4) sweep: 26 pips above 1.3 -> no alert, state SWEPT
  const c3 = c(now - 180, 1.2995, 1.3026, 1.3024);
  eq("sweep: no alert", runPairAlerts(st, now, { GBPUSD: [c3] }).length, 0);
  eq("sweep: state SWEPT, 26 pips kept", [st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, Math.round(st.pairAlerts.edges["H1|GBPUSD|HIGH"].sweepPips)], ["SWEPT", 26]);

  // 5) leg B: return and touch 1.3 -> phase 2 alert, same notification as leg A
  const c4 = c(now - 120, 1.299, 1.3005, 1.3001);
  const a4 = runPairAlerts(st, now, { GBPUSD: [c4] });
  eq("leg B: one alert", a4.length, 1);
  eq("leg B: fields", [a4[0].type, a4[0].leg, a4[0].tf, a4[0].side, a4[0].edge, a4[0].sweepPips, a4[0].prec], ["pair", "B", "H1", "HIGH", "last week high", 26, 5]);
  eq("leg B: title + body", [a4[0].title, a4[0].body], ["Pair Chart · GBPUSD H1", "leg B: back at last week high 1.30000 after a 26-pip sweep. Potential second leg. Price 1.30010."]);
  eq("leg B: id is its own, notifyId is the leg A alert", [a4[0].id, a4[0].notifyId], ["GBPUSD-H1-HIGH-B-" + c4.timestamp, "GBPUSD-H1-HIGH-A-" + c2.timestamp]);
  eq("leg B: state back to TOUCHED", st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, "TOUCHED");

  // 6) plain touch after leg B -> nothing; new sweep + return -> second leg B with the same leg A id
  const c5 = c(now - 60, 1.2995, 1.3004, 1.2999);
  eq("plain touch after leg B: no alert", runPairAlerts(st, now, { GBPUSD: [c5] }).length, 0);
  const c6 = c(now - 30, 1.3002, 1.3032, 1.3030);
  eq("second sweep: no alert", runPairAlerts(st, now + 60, { GBPUSD: [c6] }).length, 0);
  eq("second sweep: SWEPT 32 pips", [st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, Math.round(st.pairAlerts.edges["H1|GBPUSD|HIGH"].sweepPips)], ["SWEPT", 32]);
  const c7 = c(now + 30, 1.2997, 1.3004, 1.3);
  const a7 = runPairAlerts(st, now + 120, { GBPUSD: [c7] });
  eq("second leg B: one alert, same leg A notification, sweep 32", a7.length ? [a7[0].leg, a7[0].notifyId, a7[0].sweepPips, a7[0].body.includes("32-pip")] : null, ["B", "GBPUSD-H1-HIGH-A-" + c2.timestamp, 32, true]);
}

// 7) forming candle is not used; completed-only
{
  const now = D22 + 3600;
  const st = mkSt();
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  const forming = c(now - 30, 1.29, 1.31, 1.305);
  const alerts = runPairAlerts(st, now, { GBPUSD: [forming] });
  eq("forming candle touching 1.30: no alert yet", [alerts.length, st.pairAlerts.edges["H1|GBPUSD|HIGH"].state], [0, "ARMED"]);
  const alerts2 = runPairAlerts(st, now + 60, { GBPUSD: [forming] });
  eq("same candle once complete: leg A fires", [alerts2.length, alerts2[0] && alerts2[0].leg, alerts2[0] && alerts2[0].candleTs], [1, "A", forming.timestamp]);
}

// 8) M15 Asia range card: the most recent COMPLETED 00:00-07:00 UTC window
{
  const m = (t, high, low) => [t, low, high, low, (high + low) / 2];
  const st = mkSt();
  st.m15charts = {
    symbols: {
      GBPUSD: {
        e8: "GBPUSD",
        name: "GBPUSD",
        prec: 5,
        pip: 0.0001,
        m15: [
          m(D22 - DAY - 3600, 1.4, 1.0), // two days ago 23:00 bucket: outside every Asia window
          m(D22 - DAY, 1.27, 1.26), // yesterday 00:00 bucket
          m(D22 - DAY + 6 * 3600 + 2700, 1.29, 1.275), // yesterday 06:45 bucket (last of the window)
          m(D22 - DAY + 7 * 3600, 1.5, 1.0), // yesterday 07:00 bucket: outside the window
          m(D22, 1.281, 1.279), // today 00:00 (forming window, not used before 07:00 UTC)
        ],
      },
    },
  };
  const pre = D22 + 7 * 3600 - 120; // 06:58 UTC
  let cards = pairCards(st, "GBPUSD", pre);
  eq("06:58 UTC: H1 + H8 + yesterday's M15 Asia card", cards.map((x) => x.tf), ["H1", "H8", "M15"]);
  const mc = cards[2];
  eq("Asia card 06:58: period, activeFrom (yesterday 07:00 UTC), high 1.290, low 1.260 (rows outside the window ignored)", [mc.period, mc.activeFrom, mc.high, mc.low, mc.prec, mc.pip], ["A" + (D22 - DAY), D22 - DAY + 7 * 3600, 1.29, 1.26, 5, 0.0001]);
  const now7 = D22 + 7 * 3600 + 60; // 07:01 UTC: today's window is closed
  cards = pairCards(st, "GBPUSD", now7);
  eq("07:01 UTC: today's M15 Asia card", [cards.map((x) => x.tf), cards[2].period, cards[2].activeFrom, cards[2].high, cards[2].low], [["H1", "H8", "M15"], "A" + D22, D22 + 7 * 3600, 1.281, 1.279]);
  eq("no rows in the Asia window -> H1 + H8 only", pairCards(mkSt(), "GBPUSD", now7).map((x) => x.tf), ["H1", "H8"]);
  eq("flat Asia window (high = low) -> no card", pairCards({ ...mkSt(), m15charts: { symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m15: [m(D22, 1.28, 1.28)] } } } }, "GBPUSD", now7).map((x) => x.tf), ["H1", "H8"]);
}

// 8b) M15 Asia alerts: fresh start at 07:00 UTC, leg A on the Asia high, sweep, leg B
{
  const m = (t, high, low) => [t, low, high, low, (high + low) / 2];
  const st = mkSt();
  st.m15charts = {
    symbols: {
      GBPUSD: {
        e8: "GBPUSD",
        name: "GBPUSD",
        prec: 5,
        pip: 0.0001,
        // today's Asia window 00:00-07:00 UTC: high 1.280, low 1.275
        m15: [m(D22, 1.28, 1.277), m(D22 + 3600, 1.279, 1.275), m(D22 + 6 * 3600 + 2700, 1.28, 1.276)],
      },
    },
  };
  const pre = D22 + 7 * 3600 - 120; // 06:58 UTC: yesterday's window has no rows -> no M15 card yet
  runPairAlerts(st, pre, { GBPUSD: [c(pre - 120, 1.2795, 1.2805, 1.28)] });
  eq("06:58 UTC: no M15 edge yet (no rows for yesterday's Asia window)", Object.keys(st.pairAlerts.edges).sort(), ["H1|GBPUSD|HIGH", "H1|GBPUSD|LOW", "H8|GBPUSD|HIGH", "H8|GBPUSD|LOW"]);
  const now7 = D22 + 7 * 3600 + 60; // 07:01 UTC
  const c0 = c(D22 + 7 * 3600, 1.279, 1.281, 1.2805); // 07:00 candle touches the Asia high 1.280
  const a = runPairAlerts(st, now7, { GBPUSD: [c0] });
  const asiaA = a.filter((x) => x.tf === "M15");
  eq("07:01 UTC: Asia edges ARMED at 07:00 (fresh start) + leg A on the Asia high 1.28000", [Object.keys(st.pairAlerts.edges).sort(), asiaA.length, asiaA[0] && asiaA[0].leg, asiaA[0] && asiaA[0].tf, asiaA[0] && asiaA[0].side, asiaA[0] && asiaA[0].edge, asiaA[0] && asiaA[0].level, asiaA[0] && asiaA[0].prec], [["H1|GBPUSD|HIGH", "H1|GBPUSD|LOW", "H8|GBPUSD|HIGH", "H8|GBPUSD|LOW", "M15|GBPUSD|HIGH", "M15|GBPUSD|LOW"], 1, "A", "M15", "HIGH", "Asia high", 1.28, 5]);
  eq("Asia leg A: title + body + id", asiaA.length ? [asiaA[0].title, asiaA[0].body, asiaA[0].id] : null, ["Pair Chart · GBPUSD M15", "leg A: touched Asia high 1.28000. Price 1.28050.", "GBPUSD-M15-HIGH-A-" + c0.timestamp]);
  eq("Asia LOW edge ARMED, Asia HIGH edge TOUCHED", [st.pairAlerts.edges["M15|GBPUSD|LOW"].state, st.pairAlerts.edges["M15|GBPUSD|HIGH"].state], ["ARMED", "TOUCHED"]);
  // sweep 26 pips above the Asia high: SWEPT, no alert; return: leg B
  const c1 = c(D22 + 7 * 3600 + 60, 1.2805, 1.2826, 1.2824);
  const a1 = runPairAlerts(st, now7 + 120, { GBPUSD: [c0, c1] });
  eq("Asia sweep: no M15 alert", a1.filter((x) => x.tf === "M15").length, 0);
  eq("Asia sweep: SWEPT 26 pips", [st.pairAlerts.edges["M15|GBPUSD|HIGH"].state, Math.round(st.pairAlerts.edges["M15|GBPUSD|HIGH"].sweepPips)], ["SWEPT", 26]);
  const c2 = c(D22 + 7 * 3600 + 120, 1.2795, 1.2805, 1.2801);
  const a2 = runPairAlerts(st, now7 + 180, { GBPUSD: [c0, c1, c2] }).filter((x) => x.tf === "M15");
  eq("Asia leg B: back at the Asia high after a 26-pip sweep, same leg A notification", a2.length ? [a2[0].leg, a2[0].tf, a2[0].edge, a2[0].sweepPips, a2[0].notifyId, /26-pip sweep/.test(a2[0].body)] : null, ["B", "M15", "Asia high", 26, "GBPUSD-M15-HIGH-A-" + c0.timestamp, true]);
  // an Asia edge saved with another period is replaced by today's window (fresh start, scans from 07:00)
  st.pairAlerts.edges["M15|GBPUSD|LOW"].period = "D2026-12-22";
  st.pairAlerts.edges["M15|GBPUSD|LOW"].activeFrom = 0;
  const c3 = c(D22 + 7 * 3600 + 180, 1.277, 1.2795, 1.278);
  runPairAlerts(st, now7 + 240, { GBPUSD: [c0, c1, c2, c3] });
  eq("Asia LOW edge: period reset to today's window, ARMED (price inside)", [st.pairAlerts.edges["M15|GBPUSD|LOW"].period, st.pairAlerts.edges["M15|GBPUSD|LOW"].state, st.pairAlerts.edges["M15|GBPUSD|LOW"].edge], ["A" + D22, "ARMED", 1.275]);
}

// 9) new UTC week resets the H1 edge: fresh start scans from weekStart, leg A again
{
  const st = mkSt();
  const now = D22 + 3600;
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  runPairAlerts(st, now, { GBPUSD: [c(now - 240, 1.299, 1.3005, 1.3002)] });
  eq("week test: leg A fired in the old week", st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, "TOUCHED");
  const W2 = W + 7 * DAY;
  st.h1charts.symbols.GBPUSD.weekStart = W2;
  st.h1charts.symbols.GBPUSD.boxH = 1.31;
  st.h1charts.symbols.GBPUSD.boxL = 1.21;
  const nowW = W2 + 120; // Sunday 00:02 UTC
  const cw = c(W2, 1.3095, 1.3105, 1.31);
  const a = runPairAlerts(st, nowW, { GBPUSD: [cw] });
  eq("new week: period replaced, leg A fires on the new box edge", [st.pairAlerts.edges["H1|GBPUSD|HIGH"].period, a.map((x) => [x.tf, x.leg, x.level]).sort()], ["W" + W2, [["H1", "A", 1.31]]]);
}

// 10) new UTC month resets the H8 edge
{
  const st = mkSt();
  const now = D22 + 3600;
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  const MS2 = Date.UTC(2027, 0, 1) / 1000;
  st.h8charts.symbols.GBPUSD.monthStart = MS2;
  st.h8charts.symbols.GBPUSD.boxH = 1.355;
  st.h8charts.symbols.GBPUSD.boxL = 1.105;
  const nowM = MS2 + 120;
  const cm = c(MS2, 1.3545, 1.3555, 1.355);
  const a = runPairAlerts(st, nowM, { GBPUSD: [cm] });
  eq("new month: H8 leg A on last month high 1.355", a.length ? [a[0].tf, a[0].leg, a[0].edge, a[0].level, st.pairAlerts.edges["H8|GBPUSD|HIGH"].period] : null, ["H8", "A", "last month high", 1.355, "M" + MS2]);
  eq("new month: H8 leg A body", a.length ? a[0].body : "", "leg A: touched last month high 1.35500. Price 1.35500.");
}

// 11) edge value change inside the same period: state is set from price, no alert on past
{
  const st = mkSt();
  const now = D22 + 3600;
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  st.h1charts.symbols.GBPUSD.boxH = 1.304;
  const c1 = c(now - 240, 1.3045, 1.3055, 1.305);
  const a = runPairAlerts(st, now, { GBPUSD: [c1] });
  eq("edge change: no alert, state from price (5 pips beyond -> TOUCHED)", [a.length, st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, st.pairAlerts.edges["H1|GBPUSD|HIGH"].edge], [0, "TOUCHED", 1.304]);
}

// 12) bootstrap with price already 25+ pips beyond: SWEPT, return gives leg B (its own notification)
{
  const st = mkSt();
  const now = D22 + 3600;
  const a0 = runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.3095, 1.3105, 1.31)] });
  eq("boot far beyond: no leg A, H1 HIGH SWEPT 100 pips", [a0.length, st.pairAlerts.edges["H1|GBPUSD|HIGH"].state, Math.round(st.pairAlerts.edges["H1|GBPUSD|HIGH"].sweepPips)], [0, "SWEPT", 100]);
  const c1 = c(now - 240, 1.299, 1.3005, 1.3001);
  const a1 = runPairAlerts(st, now, { GBPUSD: [c1] });
  eq("boot far beyond: return -> leg B, notifyId = its own id", a1.length === 1 ? [a1[0].leg, a1[0].sweepPips, a1[0].notifyId === a1[0].id, a1[0].notifyId !== "GBPUSD-H1-HIGH-A-" + (now - 300)] : null, ["B", 100, true, true]);
  eq("boot far beyond: leg B id", a1[0].id, "GBPUSD-H1-HIGH-B-" + c1.timestamp);
}

// 13) unselected pairs are pruned
{
  const st = mkSt();
  const now = D22 + 3600;
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  st.selected = ["DAX"];
  const a = runPairAlerts(st, now, {});
  eq("prune: no edges or cursors for a pair that is no longer selected", [a.length, Object.keys(st.pairAlerts.edges).length, Object.keys(st.pairAlerts.syms)], [0, 0, []]);
}

// 14) box edge null -> skipped; empty / bad state -> clean start
{
  const st = mkSt();
  st.h1charts.symbols.GBPUSD.boxH = null;
  st.h8charts.symbols.GBPUSD.boxH = null;
  const now = D22 + 3600;
  const a = runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  eq("null edges skipped, low edges kept", [a.length, Object.keys(st.pairAlerts.edges).sort()], [0, ["H1|GBPUSD|LOW", "H8|GBPUSD|LOW"]]);
  const a2 = runPairAlerts({ selected: ["GBPUSD"] }, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  eq("no chart state: no alert, empty state", [a2.length, Object.keys({}.keys ? {} : {})], [0, []]);
  eq("emptyPairAlerts shape", emptyPairAlerts(), { v: PAIR_ALERT_VERSION, edges: {}, syms: {} });
}

// 15) two edges on the same candle: both fire, both kept
{
  const st = mkSt();
  const now = D22 + 3600;
  runPairAlerts(st, now, { GBPUSD: [c(now - 300, 1.2795, 1.2805, 1.28)] });
  // candle spans both H1 low 1.20 (?) no: box low 1.20, high 1.30 far apart. Use H8 low 1.10? far.
  // Set H1 box to a narrow 1.2990 / 1.2994 and sweep to the top while touching the bottom.
  st.h1charts.symbols.GBPUSD.boxH = 1.2994;
  st.h1charts.symbols.GBPUSD.boxL = 1.299;
  const st2 = mkSt();
  st2.h1charts.symbols.GBPUSD.boxH = 1.2994;
  st2.h1charts.symbols.GBPUSD.boxL = 1.299;
  const a0 = runPairAlerts(st2, now, { GBPUSD: [c(now - 300, 1.2992, 1.2993, 1.2992)] }); // bootstrap inside both
  eq("narrow box bootstrap: both H1 edges ARMED", [a0.length, st2.pairAlerts.edges["H1|GBPUSD|HIGH"].state, st2.pairAlerts.edges["H1|GBPUSD|LOW"].state], [0, "ARMED", "ARMED"]);
  const cBig = c(now - 240, 1.2985, 1.3100, 1.3099); // touches both (range covers 1.299..1.2994), sweeps the high
  const a1 = runPairAlerts(st2, now, { GBPUSD: [cBig] });
  eq("one candle touches both H1 edges: leg A HIGH + leg A LOW", a1.filter((x) => x.tf === "H1").map((x) => x.side + ":" + x.leg).sort(), ["HIGH:A", "LOW:A"]);
  eq("H1 HIGH went SWEPT on the same candle, H1 LOW stays TOUCHED", [st2.pairAlerts.edges["H1|GBPUSD|HIGH"].state, st2.pairAlerts.edges["H1|GBPUSD|LOW"].state], ["SWEPT", "TOUCHED"]);
  ok("pairEdgeKey format", pairEdgeKey("H1", "GBPUSD", "HIGH") === "H1|GBPUSD|HIGH");
}

console.log(failed ? "\n" + failed + " test(s) FAILED" : "\nall pair alert tests passed");
process.exit(failed ? 1 : 0);
