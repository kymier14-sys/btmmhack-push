// Local tests for the BTMMHACK alert state machine (no network).
// Run: node alerts/test.mjs
import { stepLevel, weekStartOf, buildStatus, weeklyLevelsFromIntraday, readAlertSwitches } from "./worker.mjs";

let failed = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
const c = (timestamp, low, high) => ({ timestamp, open: low, low, high, close: (low + high) / 2 });
const run = (side, level, st, cut, candle) => {
  const r = stepLevel(side, level, st, cut, candle);
  return [r.fired ? r.kind : "-", r.state, { state: r.state, alertTs: r.alertTs }];
};

// week boundaries
eq("weekStart Tue 2026-12-22 -> Sun 2026-12-20 00:00 UTC", weekStartOf(Date.UTC(2026, 11, 22, 3, 55) / 1000), Date.UTC(2026, 11, 20) / 1000);
eq("weekStart Sun 00:00 stays same", weekStartOf(Date.UTC(2026, 11, 20) / 1000), Date.UTC(2026, 11, 20) / 1000);
eq("weekStart Sat 23:59 -> previous Sunday", weekStartOf(Date.UTC(2026, 11, 19, 23, 59) / 1000), Date.UTC(2026, 11, 13) / 1000);

// weekly levels rolled up from 15m candles (week = Sunday 00:00 UTC)
{
  const W = Date.UTC(2026, 11, 20) / 1000;
  const m = (ts, high, low) => ({ timestamp: ts, open: low, high, low, close: low });
  const cs = [
    m(W - 604800 - 900, 500, 1),   // one bar before last week -> ignored
    m(W - 604800, 101, 90),        // first bar of last week
    m(W - 900, 99, 95),            // last bar of last week
    m(W, 96, 94),                  // first bar of this week -> current week
    m(W + 900, 98, 93),
  ];
  eq("levels: last week high/low and this week high/low", weeklyLevelsFromIntraday(cs, W), { levelHigh: 101, levelLow: 90, weekHigh: 98, weekLow: 93 });
  eq("levels: empty candles -> nulls", weeklyLevelsFromIntraday([], W), { levelHigh: null, levelLow: null, weekHigh: null, weekLow: null });
  eq("levels: no last-week candles -> null high/low, week still built", weeklyLevelsFromIntraday([m(W + 60, 10, 5)], W), { levelHigh: null, levelLow: null, weekHigh: 10, weekLow: 5 });
}

// HIGH level 100, cut 25 pips (pip = 1)
let s = { state: "ARMED", alertTs: 0 };
let r = run("HIGH", 100, s, 25, c(1000, 98, 101));
eq("HIGH ARMED touch -> alert touch, FIRED", r, ["touch", "FIRED", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(1060, 99, 104));
eq("HIGH FIRED second touch inside 25 pips -> no alert", r, ["-", "FIRED", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(1120, 120, 131));
eq("HIGH FIRED beyond +25 -> BEYOND, no alert", r, ["-", "BEYOND", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(1180, 120, 126));
eq("HIGH BEYOND still far -> BEYOND, no alert", r, ["-", "BEYOND", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(1240, 99, 103));
eq("HIGH BEYOND returns and touches -> alert retest, FIRED", r, ["retest", "FIRED", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(1300, 100.2, 100.5));
eq("HIGH just above level after retest (no touch) -> stays FIRED", r, ["-", "FIRED", r[2]]);

// gap open beyond the level while ARMED
s = { state: "ARMED", alertTs: 0 };
r = run("HIGH", 100, s, 25, c(2000, 126, 130));
eq("HIGH ARMED gap beyond without touch -> BEYOND, no alert", r, ["-", "BEYOND", r[2]]);

// exact boundary: 25.0 pips past is not more than 25
s = { state: "FIRED", alertTs: 0 };
r = run("HIGH", 100, s, 25, c(3000, 110, 125));
eq("HIGH FIRED high = level+25 exactly -> stays FIRED", r, ["-", "FIRED", r[2]]);
r = run("HIGH", 100, s, 25, c(3060, 110, 125.01));
eq("HIGH FIRED high > level+25 -> BEYOND", r, ["-", "BEYOND", r[2]]);

// touch + beyond in the same candle, from BEYOND, must not fire twice on reprocess
s = { state: "BEYOND", alertTs: 5000 };
r = run("HIGH", 100, s, 25, c(6000, 99, 130));
eq("HIGH BEYOND candle spans level and beyond -> alert retest, stays BEYOND", r, ["retest", "BEYOND", r[2]]);
s = r[2];
r = run("HIGH", 100, s, 25, c(6000, 99, 130));
eq("same candle reprocessed -> no second alert", r, ["-", "BEYOND", r[2]]);

// LOW level 100, cut 25
s = { state: "ARMED", alertTs: 0 };
r = run("LOW", 100, s, 25, c(7000, 99, 102));
eq("LOW ARMED touch -> alert touch, FIRED", r, ["touch", "FIRED", r[2]]);
s = r[2];
r = run("LOW", 100, s, 25, c(7060, 97, 101));
eq("LOW FIRED touch again -> no alert", r, ["-", "FIRED", r[2]]);
s = r[2];
r = run("LOW", 100, s, 25, c(7120, 70, 75));
eq("LOW FIRED below level-25 -> BEYOND", r, ["-", "BEYOND", r[2]]);
s = r[2];
r = run("LOW", 100, s, 25, c(7180, 99, 101));
eq("LOW BEYOND returns and touches -> alert retest, FIRED", r, ["retest", "FIRED", r[2]]);

// FX pip sizes: GBPUSD level 1.27145, cut 25 pips = 0.0025
s = { state: "FIRED", alertTs: 0 };
r = run("LOW", 1.27145, s, 0.0001 * 25, c(8000, 1.2690, 1.2720));
eq("GBPUSD LOW 24.5 pips below -> stays FIRED", r, ["-", "FIRED", r[2]]);
r = run("LOW", 1.27145, s, 0.0001 * 25, c(8060, 1.26845, 1.2720));
eq("GBPUSD LOW 25.5 pips below -> BEYOND", r, ["-", "BEYOND", r[2]]);

// status shape + 50-pip warning flags
const mkSt = (price) => ({ weekStart: 100, lastRun: 200, selected: ["GBPUSD"], alerts: [{ sym: "GBPUSD", side: "HIGH", t: 150 }], symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", pip: 0.0001, prec: 5, levelHigh: 1.29, levelLow: 1.27, high: { state: "FIRED" }, low: { state: "ARMED" }, price, priceTs: 120, weekHigh: 1.285, weekLow: 1.275, error: null } } });
const out = buildStatus(mkSt(1.28), 300);
const g = out.symbols.find((x) => x.e8 === "GBPUSD");
eq("status selected list", out.selected, ["GBPUSD"]);
eq("status warn pips", out.warnPips, 50);
eq("status distance to high in pips", g.distHigh, -100);
eq("status distance to low in pips", g.distLow, 100);
eq("status last alert high time", g.lastAlertHigh, 150);
eq("status near flags when 100 pips away", [g.nearHigh, g.nearLow], [false, false]);
const near = buildStatus(mkSt(1.2745), 300).symbols[0];
eq("status 45 pips above low -> nearLow only", [near.nearHigh, near.nearLow, near.distLow], [false, true, 45]);
const beyondNear = buildStatus(mkSt(1.2930), 300).symbols[0];
eq("status 30 pips beyond high (within 50) -> nearHigh, no push effect", [beyondNear.nearHigh, beyondNear.nearLow, beyondNear.distHigh], [true, false, 30]);
const edge = buildStatus(mkSt(1.2950), 300).symbols[0];
eq("status at 50 pips -> nearHigh true", [edge.nearHigh, edge.distHigh], [true, 50]);
const edgeOut = buildStatus(mkSt(1.2951), 300).symbols[0];
eq("status at 51 pips -> nearHigh false", [edgeOut.nearHigh, edgeOut.distHigh], [false, 51]);
eq("status no symbols for non-selected", buildStatus(mkSt(1.28), 300).symbols.length, 1);

// alerts ON/OFF switch flag in status
eq("status alerts switch: default on", [out.alertsOff, out.alertsOffAt], [false, 0]);
const offStatus = buildStatus(mkSt(1.28), 300, { off: true, at: 250 });
eq("status alerts switch: off with time", [offStatus.alertsOff, offStatus.alertsOffAt], [true, 250]);
eq("status alerts switch: off keeps symbols and alerts", [offStatus.symbols.length, offStatus.alerts.length], [1, 1]);
eq("status alerts switch: false object -> on", buildStatus(mkSt(1.28), 300, { off: false, at: 250 }).alertsOffAt, 0);

// High Low group switches (week / month / asia) in status
eq("status switches: default all three on", out.switches, { week: true, month: true, asia: true });
eq("status switches: legacy off object -> all three off", offStatus.switches, { week: false, month: false, asia: false });
const swOne = buildStatus(mkSt(1.28), 300, { off: false, at: 0 }, { week: false, month: true, asia: true });
eq("status switches: one switch off -> alertsOff stays false", [swOne.alertsOff, swOne.switches], [false, { week: false, month: true, asia: true }]);
const swAll = buildStatus(mkSt(1.28), 300, { off: false, at: 0 }, { week: false, month: false, asia: false });
eq("status switches: all three off -> alertsOff true, no legacy time", [swAll.alertsOff, swAll.alertsOffAt], [true, 0]);
eq("status switches: missing fields default true", buildStatus(mkSt(1.28), 300, null, { week: false }).switches, { week: false, month: true, asia: true });

// readAlertSwitches: KV alerts_switches wins; no key falls back to the legacy alerts_off key
{
  const mkEnv = (kv) => ({ ALERTS: { get: async (k) => (k in kv ? kv[k] : null) } });
  eq("switches: no KV keys -> all on", await readAlertSwitches(mkEnv({})), { week: true, month: true, asia: true });
  eq("switches: legacy alerts_off off -> all off", await readAlertSwitches(mkEnv({ alerts_off: { off: true, at: 9 } })), { week: false, month: false, asia: false });
  eq("switches: legacy alerts_off off:false -> all on", await readAlertSwitches(mkEnv({ alerts_off: { off: false, at: 9 } })), { week: true, month: true, asia: true });
  eq("switches: stored object wins over legacy off, missing field defaults true", await readAlertSwitches(mkEnv({ alerts_off: { off: true }, alerts_switches: { month: false } })), { week: true, month: false, asia: true });
  eq("switches: bad stored value -> defaults", await readAlertSwitches(mkEnv({ alerts_switches: "bad" })), { week: true, month: true, asia: true });
}

// levels: week = H1 edges, month = H8 edges, asia = M15 edges; ARMED / TOUCHED->FIRED / SWEPT->BEYOND
{
  const mkLv = (edges) => ({ ...mkSt(1.28), pairAlerts: { v: 1, syms: {}, edges } });
  eq("status levels: no edges -> nulls and empty states", buildStatus(mkLv({}), 300).symbols[0].levels, {
    week: { high: null, low: null, hiState: "", loState: "" },
    month: { high: null, low: null, hiState: "", loState: "" },
    asia: { high: null, low: null, hiState: "", loState: "" },
  });
  const lv = buildStatus(
    mkLv({
      "H1|GBPUSD|HIGH": { edge: 1.29, state: "TOUCHED" },
      "H1|GBPUSD|LOW": { edge: 1.27, state: "ARMED" },
      "H8|GBPUSD|HIGH": { edge: 1.3, state: "SWEPT" },
      "M15|GBPUSD|LOW": { edge: 1.275, state: "SWEPT" },
    }),
    300
  ).symbols[0].levels;
  eq("status levels: week FIRED/ARMED, month high BEYOND (low missing), asia low BEYOND (high missing)", lv, {
    week: { high: 1.29, low: 1.27, hiState: "FIRED", loState: "ARMED" },
    month: { high: 1.3, low: null, hiState: "BEYOND", loState: "" },
    asia: { high: null, low: 1.275, hiState: "", loState: "BEYOND" },
  });
  eq("status levels: edges of other symbols are ignored", buildStatus(mkLv({ "H1|DOW|HIGH": { edge: 5, state: "SWEPT" } }), 300).symbols[0].levels.week, { high: null, low: null, hiState: "", loState: "" });
}

console.log(failed ? "\n" + failed + " test(s) FAILED" : "\nall tests passed");
process.exit(failed ? 1 : 0);
