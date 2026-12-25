// End-to-end test of runCheck, catalog, selection API, alerts switch and the
// page APIs with a fake E8 feed and memory KV. The notification service is the
// Pair Chart alerts (leg A on touch, 25-pip sweep, leg B on return) across the
// three Pair Chart cards. No ntfy push: the phone alert client polls /api/status.
// Run: node alerts/test-e2e.mjs
import worker, { runCheck, buildStatus } from "./worker.mjs";

const W = Date.UTC(2026, 11, 20) / 1000; // Sunday 00:00 UTC
const MS = Date.UTC(2026, 11, 1) / 1000; // Tuesday 1 Dec 2026 00:00 UTC (month start)
const PM = Date.UTC(2026, 10, 1) / 1000; // Sunday 1 Nov 2026 00:00 UTC (last month start)
const DAY = 86400;
// Real UTC day of this test run: the flat 1m bar of the /api/selection run uses the real clock.
const REAL_DAY = Math.floor(Date.now() / 1000 / DAY) * DAY;
let now = W + 2 * DAY + 3600; // Tuesday 22 Dec 2026 01:00 UTC (before 07:00 UTC: no M15 alerts yet)
let dowMinutes = [];
let gbpMinutes = null;

const apiCalls = [];
let store = {};
let assetListCalls = 0;
const badFetches = [];

// E8 asset list fixture (same shape as the real e8_trade_asset_list items).
const ASSETS = [
  { symbol: "GBPUSD", name: "British Pound vs US Dollar", class: "forex", pricePrecision: 5 },
  { symbol: "BTCUSD", name: "Bitcoin vs US Dollar", class: "futures", pricePrecision: 2 },
  { symbol: "DOW", name: "Dow Jones Industrial Average", class: "cfd", pricePrecision: 2 },
  { symbol: "HL_PERP_BTC", name: "BTC perp", class: "futures", pricePrecision: 2 },
  { symbol: "HL_HIP3_XYZ_DXY", name: "DXY synthetic", class: "forex", pricePrecision: 3 },
];

globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith("https://trade.e8markets.com/")) {
    const req = JSON.parse(init.body);
    const { name, arguments: args } = req.params;
    apiCalls.push(name + ":" + JSON.stringify(args));
    let payload;
    if (name === "e8_trade_asset_list") {
      assetListCalls++;
      let items;
      if (args.assetClass === "forex") items = ASSETS.filter((a) => a.class === "forex");
      else if (args.search) items = ASSETS.filter((a) => a.symbol.includes(String(args.search).toUpperCase()));
      else items = [];
      payload = { assets: items, count: items.length };
    } else if (name === "e8_trade_history" && args.resolution === "15") {
      if (args.to - args.from === 208800) {
        // M15 Asia card fetch (58 h kept, v3.18): two aligned 15-minute candles near the end of the window.
        const b1 = Math.floor((args.to - 900) / 900) * 900;
        payload = {
          symbol: args.symbol,
          resolution: "15",
          candles: [
            { timestamp: b1 - 900, open: 95, high: 96, low: 94, close: 95.2, volume: 1 },
            { timestamp: b1, open: 95.2, high: 95.8, low: 94.8, close: 95.4, volume: 1 },
          ],
        };
      } else {
        payload = {
          symbol: args.symbol,
          resolution: "15",
          candles: [
            // Two weeks ago: must be ignored (high 200 low 50 would fail the test).
            { timestamp: W - 8 * DAY, open: 95, high: 200, low: 50, close: 95, volume: 1 },
            // Last week (Friday 00:00 UTC and Saturday 23:00 UTC).
            { timestamp: W - 2 * DAY, open: 95, high: 100, low: 90, close: 95, volume: 1 },
            { timestamp: W - 3600, open: 95, high: 99, low: 91, close: 95, volume: 1 },
            // This week (Sunday 00:30 UTC).
            { timestamp: W + 1800, open: 95, high: 96, low: 94, close: 95, volume: 1 },
          ],
        };
      }
    } else if (name === "e8_trade_history" && args.resolution === "60") {
      let raw;
      if (args.from === W - 604800) {
        // H1 card fetch: last week start to now.
        const ws = args.from + 604800; // week start of the requested window
        raw = [
          // Last week: high 100, low 90 (the box).
          { timestamp: ws - 2 * DAY, open: 95, high: 100, low: 90, close: 95, volume: 1 },
          { timestamp: ws - 3600, open: 95, high: 99, low: 91, close: 95, volume: 1 },
          // This week.
          { timestamp: ws + 22 * 3600, open: 95, high: 96, low: 94, close: 95, volume: 1 },
          { timestamp: ws + DAY, open: 95, high: 97, low: 93, close: 96, volume: 1 },
        ];
      } else {
        // H8 card fetch: last month [PM, MS] or this month [MS, now].
        raw = [
          // Last month: high 125, low 85 (the box).
          { timestamp: PM + 10 * DAY, open: 100, high: 125, low: 85, close: 105, volume: 1 },
          { timestamp: PM + 20 * DAY + 8 * 3600, open: 105, high: 110, low: 95, close: 100, volume: 1 },
          // This month.
          { timestamp: MS + 2 * DAY, open: 100, high: 108, low: 96, close: 103, volume: 1 },
          { timestamp: MS + 2 * DAY + 8 * 3600, open: 103, high: 106, low: 101, close: 104, volume: 1 },
          { timestamp: W + 22 * 3600, open: 104, high: 107, low: 102, close: 105, volume: 1 },
        ];
      }
      payload = { symbol: args.symbol, resolution: "60", candles: raw.filter((c) => c.timestamp >= args.from && c.timestamp <= args.to) };
    } else if (name === "e8_trade_history" && args.resolution === "5") {
      // 5-minute history fetch: one 5-minute candle near the end of the window.
      const b = Math.floor((args.to - 300) / 300) * 300;
      payload = { symbol: args.symbol, resolution: "5", candles: [{ timestamp: b, open: 95, high: 96, low: 94, close: 95.5, volume: 1 }] };
    } else if (name === "e8_trade_history" && args.resolution === "1") {
      // Flat 1-minute bar of the real day: first half of an hour (so it makes a box), at least 1 minute old (inside the 2.5 h window).
      const realNow = Math.floor(Date.now() / 1000);
      const flatHour = Math.floor(realNow / 3600) * 3600;
      const flatTs = realNow - flatHour >= 120 ? flatHour + 60 : flatHour - 3600 + 300;
      const flat = { timestamp: flatTs, open: 95, high: 95.5, low: 94.5, close: 95, volume: 1 };
      payload = { symbol: args.symbol, resolution: "1", candles: args.symbol === "DOW" ? dowMinutes.slice() : args.symbol === "GBPUSD" && gbpMinutes ? gbpMinutes.slice() : [flat] };
    } else {
      throw new Error("unexpected E8 call " + name + " " + JSON.stringify(args));
    }
    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(payload) }] } }),
      { status: 200 }
    );
  }
  if (url.startsWith("https://showmytrades.com/")) {
    // News calendar source: empty calendar (the news widget is tested elsewhere).
    return new Response(JSON.stringify({ events: [], from: "", to: "" }), { status: 200 });
  }
  // Anything else is a surprise: there is no ntfy push anymore.
  badFetches.push(url);
  throw new Error("unexpected fetch " + url);
};

const env = {
  E8_API_KEY: "test-key",
  UI_KEY: "test-ui-key",
  ALERTS: {
    get: async (k) => (store[k] ? JSON.parse(store[k]) : null),
    put: async (k, v) => {
      store[k] = v;
    },
  },
};

let failed = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
const candle = (ts, low, high, close) => ({ timestamp: ts, open: low, low, high, close, volume: 1 });
const dow = () => JSON.parse(store.state).symbols.DOW;
const callApi = async (path, opts = {}) => {
  const res = await worker.fetch(new Request("https://btmmhack-alerts.btmmhack.workers.dev" + path, opts), env);
  return { status: res.status, body: await res.json().catch(() => null) };
};

// Selection starts with DOW only, in the old state shape (v2, no pairAlerts yet).
store.state = JSON.stringify({ v: 2, weekStart: 0, selected: ["DOW"], symbols: {}, alerts: [{ id: "old-box-1", type: "box", t: W }], lastRun: 0, errors: [], fatal: null });

// 0) Catalog API builds the grouped E8 pair list once.
const cat = await callApi("/api/catalog");
eq("catalog: ok", cat.body.ok, true);
eq("catalog: groups", cat.body.groups.map((g) => [g.key, g.items.map((i) => i.symbol)]), [
  ["forex", ["GBPUSD"]],
  ["indices", ["DOW"]],
  ["commodities", []],
  ["crypto", ["BTCUSD"]],
]);
const dw = cat.body.groups[1].items[0];
eq("catalog: DOW short name, pip, precision", [dw.name, dw.pip, dw.prec], ["US30", 1, 2]);
eq("catalog: GBPUSD pip 0.0001", cat.body.groups[0].items[0].pip, 0.0001);
eq("catalog: BTCUSD pip 1", cat.body.groups[3].items[0].pip, 1);
eq("catalog: HL_ synthetic assets left out", Object.keys(JSON.parse(store.catalog).items).sort(), ["BTCUSD", "DOW", "GBPUSD"]);
eq("catalog: selection returned", cat.body.selected, ["DOW"]);
eq("catalog: max selected", cat.body.maxSelected, 12);
const callsAfterCatalog = assetListCalls;
{
  const again = await callApi("/api/catalog");
  eq("catalog: second call uses KV cache (no new E8 calls)", [again.body.ok, assetListCalls], [true, callsAfterCatalog]);
}

// Run 1: bootstrap. One completed flat candle at 94.5-95.5 (inside every box).
const A = candle(now - 120, 94.5, 95.5, 95);
dowMinutes = [A];
const callsBeforeRun1 = apiCalls.length;
let st = await runCheck(env, now);
const lvl15run1 = apiCalls.slice(callsBeforeRun1).filter((c) => c.includes('"resolution":"15"') && c.includes('"from":' + (W - 604800)));
eq("run1 levels: DOW levels come from the 15m feed", lvl15run1.length, 1);
eq("run1 levels: DOW 15m request covers last week up to now", lvl15run1[0], 'e8_trade_history:{"symbol":"DOW","resolution":"15","from":' + (W - 604800) + ',"to":' + now + '}');
eq("run1 m15: one 58-hour 15-minute chart fetch for DOW (M15 Asia card)", apiCalls.slice(callsBeforeRun1).filter((c) => c === 'e8_trade_history:{"symbol":"DOW","resolution":"15","from":' + (now - 208800) + ',"to":' + now + '}').length, 1);
const c60run1 = apiCalls.slice(callsBeforeRun1).filter((c) => c.includes('"resolution":"60"'));
eq("run1 h1+h8: three 60m fetches for DOW (H1, H8 last month, H8 this month)", c60run1.length, 3);
eq("run1 h1: 60m request args (last week start to now)", c60run1.find((c) => c.includes('"from":' + (W - 604800))), 'e8_trade_history:{"symbol":"DOW","resolution":"60","from":' + (W - 604800) + ',"to":' + now + '}');
eq("run1 h8: 60m last-month request args (Nov 1 to Dec 1)", c60run1.find((c) => c.includes('"from":' + PM)), 'e8_trade_history:{"symbol":"DOW","resolution":"60","from":' + PM + ',"to":' + MS + '}');
eq("run1 h8: 60m this-month request args (Dec 1 to now)", c60run1.find((c) => c.includes('"from":' + MS)), 'e8_trade_history:{"symbol":"DOW","resolution":"60","from":' + MS + ',"to":' + now + '}');
eq("run1 h1: state saved, last week box 100/90", [st.h1charts.v, st.h1charts.weekStart, st.h1charts.symbols.DOW.boxH, st.h1charts.symbols.DOW.boxL, st.h1charts.errors], [3, W, 100, 90, []]);
eq("run1 h8: state saved, last month box 125/85", [st.h8charts.v, st.h8charts.monthStart, st.h8charts.from, st.h8charts.day, st.h8charts.symbols.DOW.boxH, st.h8charts.symbols.DOW.boxL, st.h8charts.errors], [4, MS, PM, "2026-12-22", 125, 85, []]);
eq("run1 h8: 8-hour buckets (2 last month + Dec 3 00:00, Dec 3 08:00, Dec 20 16:00 + Dec 22 00:00 forming from the 1m bar)", st.h8charts.symbols.DOW.h8.map((r) => r[0]), [PM + 10 * DAY, PM + 20 * DAY + 8 * 3600, MS + 2 * DAY, MS + 2 * DAY + 8 * 3600, W + 16 * 3600, MS + 21 * DAY]);
eq("run1 levels: last week high 100, low 90 (old candles ignored)", [dow().levelHigh, dow().levelLow], [100, 90]);
eq("run1 levels: this week high 96, low 94", [dow().weekHigh, dow().weekLow], [96, 94]);
eq("run1 levels: method stored", dow().levelMethod, "15m-rollup");
eq("run1 bootstrap: high ARMED", dow().high.state, "ARMED");
eq("run1: old alert list dropped on the upgrade (clean list)", [Array.isArray(st.alerts), st.alerts.length], [true, 0]);
eq("run1 bootstrap: 1 selected symbol loaded", Object.keys(st.symbols), ["DOW"]);
eq("run1 bootstrap: saved name/pip/prec", [dow().name, dow().pip, dow().prec], ["US30", 1, 2]);
eq("run1 bootstrap: no alert, price 95, no errors, no non-E8 fetch", [st.alerts.length, dow().price, st.errors, badFetches.length], [0, 95, [], 0]);
// Pair Chart alert state: one edge per box edge, one cursor per symbol.
const pa1 = st.pairAlerts;
eq("run1 pairAlerts: version + four DOW edges (no M15 before 07:00 UTC)", [pa1.v, Object.keys(pa1.edges).sort()], [1, ["H1|DOW|HIGH", "H1|DOW|LOW", "H8|DOW|HIGH", "H8|DOW|LOW"]]);
eq("run1 pairAlerts: all edges ARMED, no alert on bootstrap", [pa1.edges["H1|DOW|HIGH"].state, pa1.edges["H1|DOW|LOW"].state, pa1.edges["H8|DOW|HIGH"].state, pa1.edges["H8|DOW|LOW"].state], ["ARMED", "ARMED", "ARMED", "ARMED"]);
eq("run1 pairAlerts: symbol cursor at completed candle A", pa1.syms.DOW.lastTs, A.timestamp);
eq("run1 short: st.shortcharts v2 saved for DOW (1m history fetch, forming 1m bar merged, M1 only)", [st.shortcharts.v, st.shortcharts.errors, Object.keys(st.shortcharts.symbols), "m5" in st.shortcharts.symbols.DOW, st.shortcharts.symbols.DOW.m1], [2, [], ["DOW"], false, [[A.timestamp, 94.5, 95.5, 94.5, 95]]]);
eq("run1 m15: st.m15charts v1 saved for DOW (15m history fetch, 1m bars merged into 15m buckets, M15 only)", [st.m15charts.v, st.m15charts.errors, Object.keys(st.m15charts.symbols), "m5" in st.m15charts.symbols.DOW, st.m15charts.symbols.DOW.m15.every((r) => r[0] % 900 === 0), st.m15charts.symbols.DOW.m15.length >= 1, st.m15charts.symbols.DOW.m15[st.m15charts.symbols.DOW.m15.length - 1][1] === 95 || st.m15charts.symbols.DOW.m15.some((r) => r[1] === 95)], [1, [], ["DOW"], false, true, true, true]);

// Run 2: completed candle B touches last week high 100 (H1 card top edge) -> leg A.
now += 120;
const B = candle(now - 90, 93, 101, 99.8);
dowMinutes = [A, B];
st = await runCheck(env, now);
eq("run2 leg A: one alert", st.alerts.length, 1);
eq("run2 leg A: type/leg/tf/side/sym/name", [st.alerts[0].type, st.alerts[0].leg, st.alerts[0].tf, st.alerts[0].side, st.alerts[0].sym, st.alerts[0].name], ["pair", "A", "H1", "HIGH", "DOW", "US30"]);
eq("run2 leg A: edge/level/price/prec/sweepPips", [st.alerts[0].edge, st.alerts[0].level, st.alerts[0].price, st.alerts[0].prec, st.alerts[0].sweepPips], ["last week high", 100, 99.8, 2, 0]);
eq("run2 leg A: title + body", [st.alerts[0].title, st.alerts[0].body], ["Pair Chart · US30 H1", "leg A: touched last week high 100.00. Price 99.80."]);
eq("run2 leg A: id + notifyId + candleTs", [st.alerts[0].id, st.alerts[0].notifyId, st.alerts[0].candleTs], ["DOW-H1-HIGH-A-" + B.timestamp, "DOW-H1-HIGH-A-" + B.timestamp, B.timestamp]);
eq("run2 leg A: not muted, no push fields", [st.alerts[0].muted, "pushed" in st.alerts[0], "pushError" in st.alerts[0]], [undefined, false, false]);
eq("run2 leg A: H1 HIGH edge TOUCHED, H1 LOW ARMED", [st.pairAlerts.edges["H1|DOW|HIGH"].state, st.pairAlerts.edges["H1|DOW|LOW"].state], ["TOUCHED", "ARMED"]);
eq("run2: weekly dashboard table still updates (high FIRED)", dow().high.state, "FIRED");
eq("run2: no non-E8 fetch (no ntfy)", badFetches.length, 0);

// Run 3: candle stays inside 25 pips -> no alert.
now += 120;
const C = candle(now - 90, 99, 104, 103);
dowMinutes = [B, C];
st = await runCheck(env, now);
eq("run3 no repeat alert inside 25 pips", [st.alerts.length, st.pairAlerts.edges["H1|DOW|HIGH"].state], [1, "TOUCHED"]);
eq("run3 weekly state stays FIRED", dow().high.state, "FIRED");

// Run 4: candle D goes 28 pips past last week high (sweep) and touches last month high 125 (H8 card).
now += 120;
const D = candle(now - 90, 120, 128, 127);
dowMinutes = [C, D];
st = await runCheck(env, now);
eq("run4 sweep: H1 HIGH SWEPT, 28 pips, no alert for it", [st.pairAlerts.edges["H1|DOW|HIGH"].state, Math.round(st.pairAlerts.edges["H1|DOW|HIGH"].sweepPips)], ["SWEPT", 28]);
eq("run4 H8 leg A: one new alert, last month high 125", st.alerts.length === 2 ? [st.alerts[0].type, st.alerts[0].leg, st.alerts[0].tf, st.alerts[0].edge, st.alerts[0].level, st.alerts[0].title, st.alerts[0].body] : st.alerts.length, ["pair", "A", "H8", "last month high", 125, "Pair Chart · US30 H8", "leg A: touched last month high 125.00. Price 127.00."]);
eq("run4: newest alert first (H8 leg A on D, then H1 leg A on B)", st.alerts.map((a) => a.tf + ":" + a.leg), ["H8:A", "H1:A"]);
eq("run4: H8 HIGH TOUCHED (3 pips past, no sweep)", st.pairAlerts.edges["H8|DOW|HIGH"].state, "TOUCHED");

// Run 5: candle E comes back and touches last week high 100 -> leg B (phase 2), same notification as leg A.
now += 120;
const E = candle(now - 90, 98, 103, 100.2);
dowMinutes = [D, E];
st = await runCheck(env, now);
eq("run5 leg B: one new alert", st.alerts.length, 3);
eq("run5 leg B: type/leg/tf/side/edge/sweepPips", [st.alerts[0].type, st.alerts[0].leg, st.alerts[0].tf, st.alerts[0].side, st.alerts[0].edge, st.alerts[0].sweepPips], ["pair", "B", "H1", "HIGH", "last week high", 28]);
eq("run5 leg B: title + body", [st.alerts[0].title, st.alerts[0].body], ["Pair Chart · US30 H1", "leg B: back at last week high 100.00 after a 28-pip sweep. Potential second leg. Price 100.20."]);
eq("run5 leg B: its own id, notifyId = the leg A alert id", [st.alerts[0].id, st.alerts[0].notifyId], ["DOW-H1-HIGH-B-" + E.timestamp, "DOW-H1-HIGH-A-" + B.timestamp]);
eq("run5 leg B: H1 HIGH back to TOUCHED", st.pairAlerts.edges["H1|DOW|HIGH"].state, "TOUCHED");
eq("run5 leg B: weekly state FIRED again", dow().high.state, "FIRED");
eq("run5: alert order newest first", st.alerts.map((a) => a.tf + ":" + a.leg), ["H1:B", "H8:A", "H1:A"]);

// Run 6: plain touch after leg B -> nothing.
now += 120;
const F = candle(now - 90, 99, 102, 101);
dowMinutes = [E, F];
st = await runCheck(env, now);
eq("run6 plain touch after leg B: no alert", [st.alerts.length, st.pairAlerts.edges["H1|DOW|HIGH"].state], [3, "TOUCHED"]);

// Run 7: new 27-pip sweep -> SWEPT, no alert.
now += 120;
const G = candle(now - 90, 100.5, 127, 126);
dowMinutes = [F, G];
st = await runCheck(env, now);
eq("run7 new sweep: no alert, SWEPT 27 pips", [st.alerts.length, st.pairAlerts.edges["H1|DOW|HIGH"].state, Math.round(st.pairAlerts.edges["H1|DOW|HIGH"].sweepPips)], [3, "SWEPT", 27]);

// Run 8: return to 100 again -> second leg B, same leg A notification id.
now += 120;
const H = candle(now - 90, 99, 102, 99.5);
dowMinutes = [G, H];
st = await runCheck(env, now);
eq("run8 second leg B: one new alert, sweep 27, notifyId still the first leg A id", st.alerts.length === 4 ? [st.alerts[0].leg, st.alerts[0].sweepPips, st.alerts[0].notifyId, st.alerts[0].id] : st.alerts.length, ["B", 27, "DOW-H1-HIGH-A-" + B.timestamp, "DOW-H1-HIGH-B-" + H.timestamp]);
eq("run8: no extra 60m fetch on runs 2-8 (same day)", apiCalls.filter((c) => c.includes('"resolution":"60"') && c.includes('"symbol":"DOW"')).length, 3);
const short1m = (sym) => apiCalls.filter((c) => c.startsWith('e8_trade_history:{"symbol":"' + sym + '","resolution":"1","from":')).map((c) => JSON.parse(c.slice("e8_trade_history:".length))).filter((a) => a.to - a.from === 9000);
const short5m = (sym) => apiCalls.filter((c) => c.startsWith('e8_trade_history:{"symbol":"' + sym + '","resolution":"5","from":')).map((c) => JSON.parse(c.slice("e8_trade_history:".length))).filter((a) => a.to - a.from === 9000);
eq("run8 short: one 2.5-hour 1m short fetch for DOW, no 5m short fetch, none on runs 2-8", [short1m("DOW").length, short1m("DOW")[0].to - short1m("DOW")[0].from, short5m("DOW").length], [1, 9000, 0]);
const hl5full = (sym) => apiCalls.filter((c) => c.startsWith('e8_trade_history:{"symbol":"' + sym + '","resolution":"5","from":')).map((c) => JSON.parse(c.slice("e8_trade_history:".length))).filter((a) => a.to - a.from === 43200);
eq("run8 hl5: one 12-hour 5m fetch for DOW (no extra on runs 2-8), 12 h = 43200 s", [hl5full("DOW").length, hl5full("DOW")[0].to - hl5full("DOW")[0].from], [1, 43200]);
eq("run8: still no non-E8 fetch", badFetches.length, 0);

// Status for the page, including the 50-pip warning flags (no state change).
const status = buildStatus(st, now);
const d = status.symbols.find((s) => s.e8 === "DOW");
eq("status: DOW high state FIRED, low ARMED", [d.highState, d.lowState], ["FIRED", "ARMED"]);
eq("status: DOW price 99.5 near LOW (9.5 pips) and 0.5 from HIGH", [d.nearHigh, d.nearLow, d.distHigh, d.distLow], [true, true, -0.5, 9.5]);
eq("status: 4 pair alerts listed, warnings created none", [status.alerts.length, status.alerts.every((a) => a.type === "pair")], [4, true]);
eq("status: no errors", status.errors, []);
eq("status: warnPips 50", status.warnPips, 50);

// Near flags with a price moved inside the same state object (no new run, no new alert).
const withPrice = (p) => buildStatus({ ...st, symbols: { DOW: { ...st.symbols.DOW, price: p } } }, now).symbols[0];
const nearHighOnly = withPrice(145);
eq("status: price 145 -> 45 above HIGH (near), 55 above LOW (not near)", [nearHighOnly.distHigh, nearHighOnly.distLow, nearHighOnly.nearHigh, nearHighOnly.nearLow], [45, 55, true, false]);
const far = withPrice(160);
eq("status: price 160 -> 60 pips above HIGH, not near either level", [far.distHigh, far.nearHigh, far.nearLow], [60, false, false]);
eq("status: near flags do not add alerts", st.alerts.length, 4);

// Selection API (uses the real clock: the fake feed returns a flat 1m bar of the real day).
const post = (body, key) =>
  callApi("/api/selection", {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-ui-key": key } : {}) },
    body: JSON.stringify(body),
  });
const noKey = await post({ symbols: ["DOW", "GBPUSD"] }, null);
eq("selection: no key -> 403", [noKey.status, noKey.body.ok], [403, false]);
const wrongKey = await post({ symbols: ["DOW", "GBPUSD"] }, "nope");
eq("selection: wrong key -> 403", [wrongKey.status, wrongKey.body.ok], [403, false]);
const unknown = await post({ symbols: ["DOW", "GBPJPY"] }, "test-ui-key");
eq("selection: unknown E8 pair -> 400", [unknown.status, /Not on E8: GBPJPY/.test(unknown.body.error)], [400, true]);
const tooMany = await post({ symbols: Array.from({ length: 13 }, (_, i) => "S" + i) }, "test-ui-key");
eq("selection: more than 12 -> 400", [tooMany.status, /maximum 12/.test(tooMany.body.error)], [400, true]);
const empty = await post({ symbols: [] }, "test-ui-key");
eq("selection: empty -> 400", [empty.status, empty.body.ok], [400, false]);

const added = await post({ symbols: ["DOW", "GBPUSD"] }, "test-ui-key");
eq("selection: add GBPUSD -> 200", [added.status, added.body.ok], [200, true]);
eq("selection: selected is DOW + GBPUSD", added.body.selected, ["DOW", "GBPUSD"]);
eq("selection: both symbols in status", added.body.symbols.map((s) => [s.name, s.highState, s.lowState]), [["US30", "FIRED", "ARMED"], ["GBPUSD", "ARMED", "ARMED"]]);
eq("selection: new pair bootstrapped without alert", added.body.alerts.length, 4);
eq("selection: stored in KV", JSON.parse(store.state).selected, ["DOW", "GBPUSD"]);
eq("selection: GBPUSD price loaded (95)", JSON.parse(store.state).symbols.GBPUSD.price, 95);
// The fake 15m feed returns two rows near the real clock: they fall inside the
// completed Asia window (00:00-07:00 UTC) only when the test runs 07:00-07:30 UTC,
// so the M15 edges (Asia range card) are expected only then.
const asiaEdgeKeys = (id) => {
  const t = Math.floor(Date.now() / 1000);
  const ds = Math.floor(t / 86400) * 86400;
  const s0 = t >= ds + 7 * 3600 ? ds : ds - 86400;
  const m15 = JSON.parse(store.state).m15charts;
  const m = m15 && m15.symbols ? m15.symbols[id] : null;
  const rows = m && Array.isArray(m.m15) ? m.m15.filter((r) => r[0] >= s0 && r[0] < s0 + 7 * 3600) : [];
  let hi = null;
  let lo = null;
  for (const r of rows) {
    hi = hi === null ? r[2] : Math.max(hi, r[2]);
    lo = lo === null ? r[3] : Math.min(lo, r[3]);
  }
  return hi !== null && lo !== null && hi > lo ? ["M15|" + id + "|HIGH", "M15|" + id + "|LOW"] : [];
};
const gbpEdges = ["H1|GBPUSD|HIGH", "H1|GBPUSD|LOW", "H8|GBPUSD|HIGH", "H8|GBPUSD|LOW"].concat(asiaEdgeKeys("GBPUSD"));
const gbpEdgeWant = gbpEdges.length;
eq("selection: GBPUSD pair edges bootstrapped (H1 + H8; M15 only when a fake 15m row is inside the Asia window)", Object.keys(JSON.parse(store.state).pairAlerts.edges).filter((k) => k.includes("|GBPUSD|")).sort(), gbpEdges);
eq("selection: DOW edges kept (H1 + H8, plus M15 only when a fake row is inside the Asia window)", Object.keys(JSON.parse(store.state).pairAlerts.edges).filter((k) => k.includes("|DOW|")).sort(), ["H1|DOW|HIGH", "H1|DOW|LOW", "H8|DOW|HIGH", "H8|DOW|LOW"].concat(asiaEdgeKeys("DOW")));

const removed = await post({ symbols: ["GBPUSD"] }, "test-ui-key");
eq("selection: remove DOW -> only GBPUSD kept", [removed.body.ok, removed.body.selected, removed.body.symbols.map((s) => s.e8)], [true, ["GBPUSD"], ["GBPUSD"]]);
eq("selection: DOW state dropped from KV", Object.keys(JSON.parse(store.state).symbols), ["GBPUSD"]);
eq("selection: DOW pair edges dropped, GBPUSD kept", [Object.keys(JSON.parse(store.state).pairAlerts.edges).filter((k) => k.includes("|DOW|")).length, Object.keys(JSON.parse(store.state).pairAlerts.edges).filter((k) => k.includes("|GBPUSD|")).length, Object.keys(JSON.parse(store.state).pairAlerts.syms)], [0, gbpEdgeWant, ["GBPUSD"]]);

// Pair Chart API: H1 last-week box card + H8 last-month box card + M1 card (wire v8).
{
  const ch = await callApi("/api/charts");
  const g0 = ch.body.symbols && ch.body.symbols[0];
  eq("charts API: v8, H1 + H8 + M1 + M15 Asia card + High/Low Break hl5, one selected pair; M5 card removed", [ch.status, ch.body.ok, ch.body.v, ch.body.h1, ch.body.m15, ch.body.h8, ch.body.m1, ch.body.m1Box, ch.body.ext, "m5" in ch.body, "m5" in ch.body.symbols[0], "day" in ch.body.symbols[0], "asiaH" in ch.body.symbols[0], ch.body.symbols.length], [200, true, 8, 3600, 900, 28800, 60, 1800, 5, false, false, false, false, 1]);
  eq("charts API: month window (Dec 1 + Nov 1)", [ch.body.monthStart, ch.body.monthFrom], [MS, PM]);
  eq("charts API: GBPUSD last week box 100/90 + hourly candles", [g0.e8, g0.boxH, g0.boxL, g0.h1.length >= 4, g0.weekStart, ch.body.from], ["GBPUSD", 100, 90, true, ch.body.weekStart, ch.body.weekStart - 604800]);
  eq("charts API: GBPUSD last month box 125/85 + 8-hour candles (last month + this month + forming)", [g0.monthStart, g0.h8BoxH, g0.h8BoxL, g0.h8.length, g0.h8.every((r) => r[0] % 28800 === 0), g0.h8[0][0], g0.h8[g0.h8.length - 1][0], g0.h8UpdatedAt > 0], [MS, 125, 85, 6, true, PM + 10 * DAY, REAL_DAY, true]);
  eq("charts API: GBPUSD fetched once per 60m job (H1 + 2 x H8), no extra 60m fetch on later runs", apiCalls.filter((c) => c.includes('"resolution":"60"') && c.includes('"symbol":"GBPUSD"')).length, 3);
  const last1 = g0.m1[g0.m1.length - 1][0];
  eq("charts API: GBPUSD M1 card (1-minute candles, box = the first half hour of the flat bar)", [g0.m1.length >= 1, g0.m1.every((r) => r[0] % 60 === 0), g0.m1From === last1 - 119 * 60, g0.m1Boxes, g0.shortUpdatedAt > 0], [true, true, true, [{ from: Math.floor(last1 / 3600) * 3600, high: 95.5, low: 94.5 }], true]);
  eq("charts API: one 2.5-hour 1m short history fetch for GBPUSD (selection bootstrap), no extra on later runs", short1m("GBPUSD").length, 1);
  const stKV = JSON.parse(store.state);
  const hlFromWant = Math.floor(ch.body.now / 14400) * 14400 - 14400;
  const hl5WantFrom = Math.floor(ch.body.now / 300) * 300 - 143 * 300; // 12 h = 144 five-minute buckets (v3.17)
  eq("charts API: GBPUSD High/Low Break 5m rows (last 12 h = at most 144 rows; hlFrom = previous 4h start)", [g0.hlFrom, g0.hl5.length >= 1, g0.hl5.length <= 144, g0.hl5.every((r) => r[0] % 300 === 0 && r[0] >= hl5WantFrom && r[0] <= ch.body.now), g0.hl5UpdatedAt > 0], [hlFromWant, true, true, true, true]);
  eq("charts API: st.hl5charts v1 saved for GBPUSD (12-hour 5m history fetch, 1m bars merged into 5m buckets)", [stKV.hl5charts.v, stKV.hl5charts.errors, Object.keys(stKV.hl5charts.symbols), stKV.hl5charts.symbols.GBPUSD.m5.every((r) => r[0] % 300 === 0), stKV.hl5charts.symbols.GBPUSD.m5.length >= 1], [1, [], ["GBPUSD"], true, true]);
  const last15 = g0.m15[g0.m15.length - 1][0];
  const m15FromWant = Math.floor(last15 / 900) * 900 - 191 * 900; // 48 h = 192 fifteen-minute buckets anchored at the newest row
  eq("charts API: GBPUSD M15 Asia card (15-minute rows aligned, window = 192 buckets at the newest row, m15From, m15UpdatedAt)", [g0.m15.length >= 1, g0.m15.length <= 192, g0.m15.every((r) => r[0] % 900 === 0 && r[0] >= m15FromWant), g0.m15From, g0.m15From === m15FromWant, g0.m15UpdatedAt > 0], [true, true, true, m15FromWant, true, true]);
  eq("charts API: st.m15charts v1 saved for GBPUSD (58-hour 15m history fetch, 1m bars merged into 15m buckets)", [stKV.m15charts.v, stKV.m15charts.errors, Object.keys(stKV.m15charts.symbols), stKV.m15charts.symbols.GBPUSD.m15.every((r) => r[0] % 900 === 0), stKV.m15charts.symbols.GBPUSD.m15.length >= 1], [1, [], ["GBPUSD"], true, true]);
}

// Pair Chart widgets on the home screen set the monitored pairs: POST /api/widget-pairs.
{
  const wp = (body, headers) =>
    callApi("/api/widget-pairs", {
      method: "POST",
      headers: { "content-type": "application/json", ...(headers || {}) },
      body: JSON.stringify(body),
    });
  const no = await wp({ pairs: ["DOW"] }, {});
  eq("widget pairs: no local header, no key -> 403", [no.status, no.body.ok], [403, false]);
  const spoof = await wp({ pairs: ["DOW"] }, { "x-btmm-local": "0", "x-ui-key": "nope" });
  eq("widget pairs: wrong key and not local -> 403", spoof.status, 403);
  const badBody = await wp({ pairs: "DOW" }, { "x-btmm-local": "1" });
  eq("widget pairs: bad body -> 400", [badBody.status, badBody.body.ok], [400, false]);
  const unknown = await wp({ pairs: ["DOW", "GBPJPY"] }, { "x-btmm-local": "1" });
  eq("widget pairs: unknown pair -> 400", [unknown.status, /Not on E8: GBPJPY/.test(unknown.body.error)], [400, true]);
  const tooMany = await wp({ pairs: Array.from({ length: 13 }, (_, i) => "S" + i) }, { "x-btmm-local": "1" });
  eq("widget pairs: 13 pairs -> 400", [tooMany.status, /maximum 12/.test(tooMany.body.error)], [400, true]);
  // Same pair list as selected: accepted, saved, nothing applied (no runCheck, no new alerts).
  const same = await wp({ pairs: ["GBPUSD"] }, { "x-btmm-local": "1" });
  eq("widget pairs: same as selected -> applied false, widgetPairs saved", [same.status, same.body.ok, same.body.applied, same.body.widgetPairs, same.body.selected, JSON.parse(store.state).widgetPairs], [200, true, false, ["GBPUSD"], ["GBPUSD"], ["GBPUSD"]]);
  // New pair from a widget: DOW joins at once (bootstrapped, no new alert); GBPUSD keeps its place first.
  const addedW = await wp({ pairs: ["DOW", "GBPUSD"] }, { "x-ui-key": "test-ui-key" });
  eq("widget pairs: add DOW (UI key) -> applied, selected keeps GBPUSD first then DOW", [addedW.status, addedW.body.ok, addedW.body.applied, addedW.body.selected, addedW.body.widgetPairs, addedW.body.maxSelected], [200, true, true, ["GBPUSD", "DOW"], ["DOW", "GBPUSD"], 12]);
  eq("widget pairs: DOW bootstrapped without a new alert", [JSON.parse(store.state).alerts.length, JSON.parse(store.state).symbols.DOW.high.state, JSON.parse(store.state).pairAlerts.edges["H1|DOW|HIGH"].state], [4, "ARMED", "ARMED"]);
  eq("widget pairs: /api/catalog shows widgetPairs", (await callApi("/api/catalog")).body.widgetPairs, ["DOW", "GBPUSD"]);
  // Remove GBPUSD from the home screen: it leaves the monitored list and loses its state.
  const removedW = await wp({ pairs: ["DOW"] }, { "x-btmm-local": "1" });
  eq("widget pairs: remove GBPUSD -> selected [DOW], GBPUSD state dropped", [removedW.body.ok, removedW.body.applied, removedW.body.selected, Object.keys(JSON.parse(store.state).symbols), JSON.parse(store.state).pairAlerts.edges["H1|GBPUSD|HIGH"] === undefined], [true, true, ["DOW"], ["DOW"], true]);
  // Empty list (no Pair Chart widgets): the monitored list stays, widgetPairs cleared.
  const emptyW = await wp({ pairs: [] }, { "x-btmm-local": "1" });
  eq("widget pairs: empty list -> list stays, widgetPairs cleared", [emptyW.body.ok, emptyW.body.applied, emptyW.body.selected, emptyW.body.widgetPairs, JSON.parse(store.state).widgetPairs, JSON.parse(store.state).selected], [true, false, ["DOW"], [], [], ["DOW"]]);
  // Back to GBPUSD for the tests that follow.
  const backW = await wp({ pairs: ["GBPUSD"] }, { "x-btmm-local": "1" });
  eq("widget pairs: back to GBPUSD", [backW.body.ok, backW.body.applied, backW.body.selected, Object.keys(JSON.parse(store.state).symbols).join()], [true, true, ["GBPUSD"], "GBPUSD"]);
}

// /api/status hides nothing and keeps the pair alerts; /api/run needs the UI key now.
const stApi = await callApi("/api/status");
eq("status API: selected GBPUSD, alerts kept", [stApi.body.selected, stApi.body.alerts.length, stApi.body.alerts.every((a) => a.type === "pair")], [["GBPUSD"], 4, true]);
const runNo = await callApi("/api/run", { method: "POST" });
eq("run API: no key -> 403", [runNo.status, runNo.body && runNo.body.ok], [403, false]);
const runOld = await callApi("/api/run", { method: "POST", headers: { "x-run-key": "test-ui-key" } });
eq("run API: old x-run-key header is not accepted -> 403", runOld.status, 403);
const runOk = await callApi("/api/run", { method: "POST", headers: { "x-ui-key": "test-ui-key" } });
eq("run API: x-ui-key -> 200 with status", [runOk.status, runOk.body.selected, runOk.body.alerts.length], [200, ["GBPUSD"], 4]);

// Removed routes: NSDQ demo bot is cancelled (no /bot, no /api/bot/*).
{
  const botPage = await callApi("/bot");
  eq("cancelled: GET /bot -> 404", botPage.status, 404);
  const botApi = await callApi("/api/bot");
  eq("cancelled: GET /api/bot -> 404", botApi.status, 404);
  const botPub = await callApi("/api/bot/publish", { method: "POST", body: "{}" });
  eq("cancelled: POST /api/bot/publish -> 404", botPub.status, 404);
  const botFlat = await callApi("/api/bot/flatten", { method: "POST" });
  eq("cancelled: POST /api/bot/flatten -> 404", botFlat.status, 404);
}

// Existing state from the old daily-candle method is rebuilt once (same week).
{
  const old = JSON.parse(store.state);
  old.symbols.GBPUSD.levelHigh = 123;
  old.symbols.GBPUSD.levelLow = 45;
  delete old.symbols.GBPUSD.levelMethod;
  store.state = JSON.stringify(old);
  const callsBefore = apiCalls.length;
  const realNow = Math.floor(Date.now() / 1000);
  const rebuilt = await runCheck(env, realNow);
  const gbp = JSON.parse(store.state).symbols.GBPUSD;
  eq("upgrade: old-method levels rebuilt from 15m feed", [gbp.levelHigh, gbp.levelLow, gbp.levelMethod], [100, 90, "15m-rollup"]);
  eq("upgrade: one 15m request for the rebuild", apiCalls.slice(callsBefore).filter((c) => c.includes('"resolution":"15"') && c.includes('"from":' + (W - 604800))).length, 1);
  eq("upgrade: rebuilt levels re-bootstrap without alert", [rebuilt.alerts.length, gbp.high.state], [4, "ARMED"]);
  eq("upgrade: selection and alert history kept", [rebuilt.selected, rebuilt.alerts.length], [["GBPUSD"], 4]);
}

// Alerts ON/OFF switch (dashboard button): mutes notifications while still logging.
{
  const offBad = (body, key) =>
    callApi("/api/alerts-off", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-ui-key": key } : {}) },
      body: JSON.stringify(body),
    });
  const stOff0 = await callApi("/api/status");
  eq("alerts switch: default ON in status", [stOff0.body.alertsOff, stOff0.body.alertsOffAt], [false, 0]);
  const offNoKey = await offBad({ off: true }, null);
  eq("alerts switch: no key -> 403", [offNoKey.status, offNoKey.body.ok], [403, false]);
  const offWrong = await offBad({ off: true }, "nope");
  eq("alerts switch: wrong key -> 403", [offWrong.status, offWrong.body.ok], [403, false]);
  const offBadBody = await offBad({ off: "yes" }, "test-ui-key");
  eq("alerts switch: bad body -> 400", [offBadBody.status, offBadBody.body.ok], [400, false]);
  const offOn = await offBad({ off: true }, "test-ui-key");
  eq("alerts switch: OFF -> 200, alertsOff true with time", [offOn.status, offOn.body.ok, offOn.body.alertsOff, offOn.body.alertsOffAt > 0], [200, true, true, true]);
  eq("alerts switch: stored in its own KV key, state untouched", [JSON.parse(store.alerts_off).off, JSON.parse(store.state).alertsOff === undefined], [true, true]);
  const stOff1 = await callApi("/api/status");
  eq("alerts switch: /api/status shows alertsOff true", [stOff1.body.alertsOff, stOff1.body.alertsOffAt > 0, stOff1.body.selected], [true, true, ["GBPUSD"]]);

  // Touch of last week high 100 while OFF: pair alert recorded as muted, no notification.
  const realNow = Math.floor(Date.now() / 1000);
  const now2 = realNow + 600;
  const T1 = candle(now2 - 120, 99, 100.001, 100);
  gbpMinutes = [T1];
  const stMuted = await runCheck(env, now2);
  eq("alerts switch: OFF -> leg A alert recorded (H1 last week high)", [stMuted.alerts.length, stMuted.alerts[0].type, stMuted.alerts[0].leg, stMuted.alerts[0].sym, stMuted.alerts[0].side], [5, "pair", "A", "GBPUSD", "HIGH"]);
  eq("alerts switch: OFF -> alert muted, no push fields, no errors", [stMuted.alerts[0].muted, "pushed" in stMuted.alerts[0], stMuted.errors], [true, false, []]);
  eq("alerts switch: OFF -> GBPUSD weekly high state FIRED", JSON.parse(store.state).symbols.GBPUSD.high.state, "FIRED");
  const stOff2 = await callApi("/api/status");
  eq("alerts switch: muted alert listed in status", [stOff2.body.alerts[0].muted, stOff2.body.alerts[0].leg, stOff2.body.alertsOff], [true, "A", true]);

  // Switch back ON: next touch is not muted; old muted alert stays muted.
  const offOff = await offBad({ off: false }, "test-ui-key");
  eq("alerts switch: ON -> 200, alertsOff false, time cleared", [offOff.status, offOff.body.ok, offOff.body.alertsOff, offOff.body.alertsOffAt], [200, true, false, 0]);
  const now3 = now2 + 600;
  const T2 = candle(now3 - 120, 89.999, 92, 90);
  gbpMinutes = [T1, T2];
  const stBack = await runCheck(env, now3);
  eq("alerts switch: ON -> LOW touch fires, not muted", [stBack.alerts.length, stBack.alerts[0].leg, stBack.alerts[0].side, stBack.alerts[0].muted === true], [6, "A", "LOW", false]);
  eq("alerts switch: ON -> LOW alert title + body", [stBack.alerts[0].title, stBack.alerts[0].body], ["Pair Chart · GBPUSD H1", "leg A: touched last week low 90.00000. Price 90.00000."]);
  eq("alerts switch: ON -> earlier muted alert still marked muted", stBack.alerts[1].muted === true && stBack.alerts[1].side === "HIGH", true);
  eq("alerts switch: still no non-E8 fetch", badFetches.length, 0);

  // Three group switches (week / month / asia): POST /api/alert-switches mutes
  // the phone alerts of one group; the states keep updating.
  const sw = (body, key) =>
    callApi("/api/alert-switches", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-ui-key": key } : {}) },
      body: JSON.stringify(body),
    });
  // Asia edges depend on the fake 15m rows that happen to fall inside a completed Asia window (real clock):
  // compare the asia group with the saved M15 edges instead of a fixed value.
  const lvFromEdges = (id, tf) => {
    const e = JSON.parse(store.state).pairAlerts.edges;
    const m = (s) => (s === "ARMED" ? "ARMED" : s === "TOUCHED" ? "FIRED" : s === "SWEPT" ? "BEYOND" : "");
    const hi = e[tf + "|" + id + "|HIGH"];
    const lo = e[tf + "|" + id + "|LOW"];
    return { high: hi ? hi.edge : null, low: lo ? lo.edge : null, hiState: hi ? m(hi.state) : "", loState: lo ? m(lo.state) : "" };
  };
  const st0 = await callApi("/api/status");
  eq("switches: default all on in status, alertsOff false", [st0.body.switches, st0.body.alertsOff], [{ week: true, month: true, asia: true }, false]);
  const noKey = await sw({ week: false }, null);
  eq("switches: no key -> 403", [noKey.status, noKey.body.ok], [403, false]);
  const wrong = await sw({ week: false }, "nope");
  eq("switches: wrong key -> 403", [wrong.status, wrong.body.ok], [403, false]);
  // The widget app on this phone posts from loopback: phone_server sets x-btmm-local: 1 (no key).
  const localSw = await callApi("/api/alert-switches", {
    method: "POST",
    headers: { "content-type": "application/json", "x-btmm-local": "1" },
    body: JSON.stringify({ asia: false }),
  });
  eq("switches: phone app on loopback (x-btmm-local) without key -> 200, asia off", [localSw.status, localSw.body.ok, localSw.body.switches], [200, true, { week: true, month: true, asia: false }]);
  const localBack = await sw({ asia: true }, "test-ui-key");
  eq("switches: keyed call asia on again", [localBack.status, localBack.body.switches], [200, { week: true, month: true, asia: true }]);
  const bad = await sw({ off: true }, "test-ui-key");
  eq("switches: bad body -> 400 with hint", [bad.status, bad.body.ok, /week, month or asia/.test(bad.body.error)], [400, false, true]);
  const offWeek = await sw({ week: false }, "test-ui-key");
  eq("switches: week off -> 200, week false, month + asia on", [offWeek.status, offWeek.body.ok, offWeek.body.switches], [200, true, { week: false, month: true, asia: true }]);
  const st1 = await callApi("/api/status");
  eq("switches: /api/status shows week off, alertsOff false", [st1.body.switches, st1.body.alertsOff], [{ week: false, month: true, asia: true }, false]);
  eq("switches: stored in KV alerts_switches", JSON.parse(store.alerts_switches), { week: false, month: true, asia: true });
  eq("switches: status levels before (week high FIRED, low FIRED; month high ARMED; asia = M15 edges)", [st1.body.symbols[0].levels.week, st1.body.symbols[0].levels.month, st1.body.symbols[0].levels.asia], [{ high: 100, low: 90, hiState: "FIRED", loState: "FIRED" }, { high: 125, low: 85, hiState: "ARMED", loState: "ARMED" }, lvFromEdges("GBPUSD", "M15")]);

  // T3: 27 pips above last week high 100 (0.0027): H1 HIGH TOUCHED -> SWEPT, no alert.
  const now4 = now3 + 600;
  const T3 = candle(now4 - 120, 99.99, 100.0027, 100.002);
  gbpMinutes = [T1, T2, T3];
  const stS1 = await runCheck(env, now4);
  eq("switches: T3 sweep of last week high -> no alert, H1 HIGH SWEPT 27 pips", [stS1.alerts.length, stS1.pairAlerts.edges["H1|GBPUSD|HIGH"].state, Math.round(stS1.pairAlerts.edges["H1|GBPUSD|HIGH"].sweepPips)], [6, "SWEPT", 27]);

  // T4: back at last week high 100 (high 100.002 stays under 25 pips) -> H1 leg B, muted because the week switch is OFF.
  const now5 = now4 + 600;
  const T4 = candle(now5 - 120, 99.995, 100.002, 100.001);
  gbpMinutes = [T2, T3, T4];
  const stS2 = await runCheck(env, now5);
  eq("switches: week OFF -> H1 leg B recorded muted, same leg A notification id", stS2.alerts.length === 7 ? [stS2.alerts[0].type, stS2.alerts[0].leg, stS2.alerts[0].tf, stS2.alerts[0].edge, stS2.alerts[0].sweepPips, stS2.alerts[0].muted, stS2.alerts[0].notifyId] : stS2.alerts.length, ["pair", "B", "H1", "last week high", 27, true, "GBPUSD-H1-HIGH-A-" + T1.timestamp]);
  const stLv1 = await callApi("/api/status");
  eq("switches: status levels after T4 (week high back to FIRED, month still ARMED, asia = M15 edges)", [stLv1.body.symbols[0].levels.week, stLv1.body.symbols[0].levels.month, stLv1.body.symbols[0].levels.asia], [{ high: 100, low: 90, hiState: "FIRED", loState: "FIRED" }, { high: 125, low: 85, hiState: "ARMED", loState: "ARMED" }, lvFromEdges("GBPUSD", "M15")]);

  // T5: far candle touches last month high 125 -> H8 leg A fires (month is ON, not muted); the H1 edge sweeps again, no alert.
  const now6 = now5 + 600;
  const T5 = candle(now6 - 120, 124.0, 125.2, 125.1);
  gbpMinutes = [T3, T4, T5];
  const stS3 = await runCheck(env, now6);
  eq("switches: T5 month ON -> H8 leg A not muted; week OFF -> H1 sweep no alert", stS3.alerts.length === 8 ? [stS3.alerts[0].type, stS3.alerts[0].tf, stS3.alerts[0].leg, stS3.alerts[0].side, stS3.alerts[0].level, stS3.alerts[0].muted === true] : stS3.alerts.length, ["pair", "H8", "A", "HIGH", 125, false]);
  eq("switches: T5 H1 HIGH SWEPT again, H8 HIGH SWEPT (far beyond 25 pips)", [stS3.pairAlerts.edges["H1|GBPUSD|HIGH"].state, stS3.pairAlerts.edges["H8|GBPUSD|HIGH"].state], ["SWEPT", "SWEPT"]);
  const stLv2 = await callApi("/api/status");
  eq("switches: status levels after T5 (week high BEYOND, month high BEYOND, asia = M15 edges)", [stLv2.body.symbols[0].levels.week, stLv2.body.symbols[0].levels.month, stLv2.body.symbols[0].levels.asia], [{ high: 100, low: 90, hiState: "BEYOND", loState: "FIRED" }, { high: 125, low: 85, hiState: "BEYOND", loState: "ARMED" }, lvFromEdges("GBPUSD", "M15")]);

  // asia off, then all three off -> legacy alertsOff true; then back on.
  const offAsia = await sw({ asia: false }, "test-ui-key");
  eq("switches: asia off keeps week + month", [offAsia.body.ok, offAsia.body.switches], [true, { week: false, month: true, asia: false }]);
  const offAll = await sw({ week: false, month: false, asia: false }, "test-ui-key");
  eq("switches: all three off -> 200, switches all false", [offAll.status, offAll.body.switches], [200, { week: false, month: false, asia: false }]);
  const stAll = await callApi("/api/status");
  eq("switches: all three off -> /api/status alertsOff true (legacy field)", [stAll.body.alertsOff, stAll.body.switches], [true, { week: false, month: false, asia: false }]);
  const onAll = await sw({ week: true, month: true, asia: true }, "test-ui-key");
  eq("switches: all on again", [onAll.body.ok, onAll.body.switches], [true, { week: true, month: true, asia: true }]);
  const stOn = await callApi("/api/status");
  eq("switches: all on -> alertsOff false", [stOn.body.alertsOff, stOn.body.alertsOffAt, stOn.body.switches], [false, 0, { week: true, month: true, asia: true }]);
  eq("switches: no non-E8 fetch", badFetches.length, 0);
}

// Page HTML: the High Low Alerts dashboard (alerts/high_low_page.mjs) served at /.
const page = await worker.fetch(new Request("https://btmmhack-alerts.btmmhack.workers.dev/"), env);
const html = await page.text();
eq("page: title High Low Alerts", /<title>[^<]*High Low Alerts[^<]*<\/title>/.test(html), true);
eq("page: reads /api/status, switch API /api/alert-switches, link to /tracker", [html.includes("/api/status"), html.includes("/api/alert-switches"), html.includes("/tracker")], [true, true, true]);
eq("page: no ntfy text, no bot link", [html.includes("ntfy"), html.indexOf("/api/bot") >= 0, html.indexOf("/bot\"") >= 0], [false, false, false]);
eq("page: exactly one script block", (html.match(/<script>/g) || []).length, 1);
{
  let jsErr = "";
  try { new Function(html.split("<script>")[1].split("</script>")[0]); } catch (e) { jsErr = String((e && e.message) || e); }
  eq("page: script syntax ok", jsErr, "");
}

console.log(failed ? "\n" + failed + " test(s) FAILED" : "\nall e2e tests passed");
process.exit(failed ? 1 : 0);
