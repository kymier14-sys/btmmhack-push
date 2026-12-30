// Focused checks for the MM Cycle Guide BACKTEST marks API and page module.
// Run: node alerts/mm-backtest-test.mjs
import {
  MM_BACKTEST_KEY,
  MM_BACKTEST_MAX,
  isRuleAgreed,
  normalizeTrade,
  mmBacktestPost,
  mmBacktestView,
} from "./mm_backtest.mjs";
import { MM_GUIDE_PAGE_HTML } from "./mm_guide_page.mjs";
import worker from "./worker.mjs";

let checks = 0, fails = 0;
function ok(name, cond) {
  checks++;
  if (cond) console.log("  PASS " + name);
  else {
    fails++;
    console.log("  FAIL " + name);
  }
}
function eq(name, got, want) {
  ok(name + " (got " + JSON.stringify(got) + ")", JSON.stringify(got) === JSON.stringify(want));
}

function memoryEnv(extra) {
  const store = new Map();
  return {
    store,
    env: Object.assign(
      {
        ALERTS: {
          async get(k, type) {
            const v = store.get(k);
            if (v == null) return null;
            return type === "json" ? JSON.parse(v) : v;
          },
          async put(k, v) {
            store.set(k, String(v));
          },
        },
      },
      extra || {}
    ),
  };
}

const NOW = 1798500000;
function rawTrade(over, ruleOver, side) {
  const s = side || "short";
  const base = {
    id: "bt_test_0001",
    v: 1,
    sym: "NSDQ",
    symName: "NSDQ",
    day: "2026-12-14",
    dayLabel: "Mon 14 Dec",
    side: s,
    entry: { t: 37800, ts: 1797248400, clock: "10:30", px: 26313.9, bar: 75 },
    exit: s === "long"
      ? { t: 41400, ts: 1797252300, clock: "11:40", px: 26150.4, bar: 85 }
      : { t: 41400, ts: 1797252300, clock: "11:40", px: 26200.1, bar: 85 },
    rule: Object.assign(
      {
        key: "expired", state: "expired", title: "No confirmed cycle", badge: "NO CONFIRMED CYCLE",
        tone: "grey", plan: "short", bias: "none", mode: "none", step: 2, failed: true,
        status: "Raid 08:05 UTC · no shift by 12:30 UTC", agreed: true, missed: false,
      },
      ruleOver || {}
    ),
    ctx: { boxH: 26350, boxL: 26280, boxM: 26315, boxR: 70, adr: 400, adrPct: 0.17, smallBox: true, pdh: 26400, pdl: 26100, dayOpen: 26300 },
    outcome: { dayResult: "raid_only", dayResultLabel: "Raid only · no shift by 12:30", shiftT: null, rtoT: null },
  };
  return Object.assign(base, over || {});
}

console.log("mm_backtest selftest");

// ---- agreement rule ----
ok("agreed: cycle plan matches side", isRuleAgreed({ mode: "cycle", plan: "short", failed: false, key: "rto" }, "short") === true);
ok("missed: cycle plan is the other side", isRuleAgreed({ mode: "cycle", plan: "short", failed: false, key: "rto" }, "long") === false);
ok("missed: no cycle mode", isRuleAgreed({ mode: "none", plan: "short", failed: true, key: "expired" }, "short") === false);
ok("missed: failed cycle", isRuleAgreed({ mode: "cycle", plan: "short", failed: true, key: "invalidated" }, "short") === false);
ok("missed: no setup", isRuleAgreed({ mode: "breakout", plan: null, failed: true, key: "breakout" }, "short") === false);

// ---- normalizeTrade ----
{
  const r = normalizeTrade(rawTrade({}, { agreed: true, missed: false }), NOW, null);
  ok("normalize short trade ok", !r.error);
  eq("short points = entry - exit", r.trade.points, 113.8);
  eq("short pct", r.trade.pct, 0.43);
  eq("short result win", r.trade.result, "win");
  eq("rule missed recomputed from guide state (client said agreed)", r.trade.rule.missed, true);
  eq("rule agreed false", r.trade.rule.agreed, false);
  eq("createdAt ISO now", r.trade.createdAt, new Date(NOW * 1000).toISOString());
}
{
  const r = normalizeTrade(rawTrade({ id: "bt_test_0002", side: "long" }, { key: "rto", mode: "cycle", plan: "short", failed: false, agreed: false, missed: true }, "long"), NOW, null);
  ok("normalize long trade ok", !r.error);
  eq("long points = exit - entry (loss)", r.trade.points, -163.5);
  eq("long result loss", r.trade.result, "loss");
  eq("long pct negative", r.trade.pct, -0.62);
  eq("rule missed recomputed (guide plan short, mark long)", r.trade.rule.missed, true);
}
{
  const r = normalizeTrade(rawTrade({ id: "bt_test_0003" }, { key: "rto", mode: "cycle", plan: "short", failed: false, agreed: false, missed: true }), NOW, null);
  eq("rule agreed recomputed (client said missed)", r.trade.rule.missed, false);
  eq("rule agreed true", r.trade.rule.agreed, true);
  eq("ctx kept", r.trade.ctx.boxH, 26350);
  eq("outcome kept", r.trade.outcome.dayResult, "raid_only");
}
{
  const prev = { id: "bt_test_0001", createdAt: "2026-12-29T00:00:00.000Z" };
  const r = normalizeTrade(rawTrade({}, { key: "rto", mode: "cycle", plan: "short", failed: false }), NOW, prev);
  eq("replace keeps createdAt", r.trade.createdAt, "2026-12-29T00:00:00.000Z");
  eq("replace updates updatedAt", r.trade.updatedAt, new Date(NOW * 1000).toISOString());
}
ok("bad id rejected", !!normalizeTrade(rawTrade({ id: "x" }), NOW, null).error);
ok("bad side rejected", !!normalizeTrade(rawTrade({ side: "buy" }), NOW, null).error);
ok("exit before entry rejected", !!normalizeTrade(rawTrade({ exit: { t: 37000, ts: 1797248400, clock: "10:16", px: 26200.1, bar: 74 } }), NOW, null).error);
ok("bad price rejected", !!normalizeTrade(rawTrade({ entry: { t: 37800, ts: 1797248400, clock: "10:30", px: 0, bar: 75 } }), NOW, null).error);
ok("missing rule rejected", !!normalizeTrade(rawTrade({ rule: null }), NOW, null).error);
ok("missing day rejected", !!normalizeTrade(rawTrade({ day: "14-12-2026" }), NOW, null).error);

// ---- module API ----
{
  const { env } = memoryEnv();
  const v0 = await mmBacktestView(env);
  eq("empty view ok", v0.ok, true);
  eq("empty view count", v0.count, 0);
  const r1 = await mmBacktestPost(env, { action: "save", trade: rawTrade() }, NOW);
  eq("save status", r1.status, 200);
  eq("save count 1", r1.body.count, 1);
  eq("saved rule missed", r1.body.trade.rule.missed, true);
  ok("log line has rule missed", /rule missed/.test(r1.log || ""));
  const r2 = await mmBacktestPost(env, { action: "save", trade: rawTrade({ points: 999 }) }, NOW + 10);
  eq("replace same id keeps count 1", r2.body.count, 1);
  eq("server recomputes points on replace", r2.body.trades[0].points, 113.8);
  eq("replace keeps createdAt", r2.body.trades[0].createdAt, r1.body.trade.createdAt);
  const r3 = await mmBacktestPost(env, { action: "save", trade: rawTrade({ id: "bt_test_0009" }, { key: "rto", mode: "cycle", plan: "short", failed: false }) }, NOW + 20);
  eq("second trade count 2", r3.body.count, 2);
  const r4 = await mmBacktestPost(env, { action: "delete", id: "bt_test_0001" }, NOW + 30);
  eq("delete status", r4.status, 200);
  eq("delete count 1", r4.body.count, 1);
  eq("deleted id gone", r4.body.trades.some((t) => t.id === "bt_test_0001"), false);
  const r5 = await mmBacktestPost(env, { action: "delete", id: "bt_test_0001" }, NOW + 40);
  eq("delete missing id is idempotent 200", r5.status, 200);
  eq("bad action 400", (await mmBacktestPost(env, { action: "nope" }, NOW)).status, 400);
  eq("null body 400", (await mmBacktestPost(env, null, NOW)).status, 400);
  eq("save bad id 400", (await mmBacktestPost(env, { action: "save", trade: rawTrade({ id: "bad" }) }, NOW)).status, 400);
  eq("delete bad id 400", (await mmBacktestPost(env, { action: "delete", id: "bad" }, NOW)).status, 400);
  ok("max cap is 1000", MM_BACKTEST_MAX === 1000);
}

// ---- worker routes ----
{
  const { env, store } = memoryEnv();
  const req = (path, opt) => new Request("http://127.0.0.1:8787" + path, opt);
  const localPost = (body) => req("/api/mm-backtest", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: JSON.stringify(body) });

  const pg = await worker.fetch(req("/mm-guide"), env);
  eq("GET /mm-guide 200", pg.status, 200);
  eq("GET /mm-guide content type", pg.headers.get("content-type"), "text/html; charset=utf-8");
  const html = await pg.text();
  eq("page length = module length", html.length, MM_GUIDE_PAGE_HTML.length);
  eq("GET /mm-guide.html 200", (await worker.fetch(req("/mm-guide.html"), env)).status, 200);

  const forbidden = await worker.fetch(req("/api/mm-backtest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete", id: "bt_test_0001" }) }), env);
  eq("POST without loopback header 403", forbidden.status, 403);

  const g0 = await (await worker.fetch(req("/api/mm-backtest"), env)).json();
  eq("GET api empty ok", g0.ok, true);
  eq("GET api empty count", g0.count, 0);

  const s1 = await worker.fetch(localPost({ action: "save", trade: rawTrade() }), env);
  eq("loopback save 200", s1.status, 200);
  const j1 = await s1.json();
  eq("loopback save count 1", j1.count, 1);
  eq("loopback save missed", j1.trade.rule.missed, true);
  ok("KV doc stored under mm_backtest", !!store.get(MM_BACKTEST_KEY));
  const doc = JSON.parse(store.get(MM_BACKTEST_KEY));
  eq("KV doc version", doc.v, 1);
  eq("KV doc trades 1", doc.trades.length, 1);

  const g1 = await (await worker.fetch(req("/api/mm-backtest"), env)).json();
  eq("GET api sees saved trade", g1.trades[0].id, "bt_test_0001");
  eq("GET api trade guide badge", g1.trades[0].rule.badge, "NO CONFIRMED CYCLE");

  const badJson = await worker.fetch(req("/api/mm-backtest", { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: "{oops" }), env);
  eq("bad JSON body 400", badJson.status, 400);

  const putMethod = await worker.fetch(req("/api/mm-backtest", { method: "PUT" }), env);
  eq("PUT api 405", putMethod.status, 405);

  const del = await worker.fetch(localPost({ action: "delete", id: "bt_test_0001" }), env);
  eq("loopback delete 200", del.status, 200);
  eq("loopback delete count 0", (await del.json()).count, 0);

  // x-ui-key path (used from a desktop over the tailnet or a test page).
  const keyEnv = memoryEnv({ UI_KEY: "unit-test-key" }).env;
  const keyPost = await worker.fetch(req("/api/mm-backtest", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "unit-test-key" }, body: JSON.stringify({ action: "save", trade: rawTrade({ id: "bt_test_0004" }) }) }), keyEnv);
  eq("x-ui-key save 200", keyPost.status, 200);
  eq("x-ui-key save count 1", (await keyPost.json()).count, 1);
  const wrongKey = await worker.fetch(req("/api/mm-backtest", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "wrong" }, body: JSON.stringify({ action: "delete", id: "bt_test_0004" }) }), keyEnv);
  eq("wrong key 403", wrongKey.status, 403);

  // MM Playbook widget data (GET /api/mm-playbook): both symbols, 15m only.
  const pbRes = await worker.fetch(req("/api/mm-playbook"), env);
  eq("GET /api/mm-playbook 200", pbRes.status, 200);
  ok("GET /api/mm-playbook no-store", (pbRes.headers.get("cache-control") || "").includes("no-store"));
  const pb = await pbRes.json();
  eq("playbook ok", pb.ok, true);
  eq("playbook timeframe 15m", pb.timeframe, "15m");
  eq("playbook barSec 900", pb.barSec, 900);
  ok("playbook has BTCUSD and NSDQ", !!(pb.symbols && pb.symbols.BTCUSD && pb.symbols.NSDQ));
  for (const sym of ["BTCUSD", "NSDQ"]) {
    const sx = pb.symbols && pb.symbols[sym];
    const nx = sx && sx.next;
    const okNums = nx && ["lastClose", "adr", "boxH", "boxL", "boxM", "adrUp", "adrDn", "pdh", "pdl"].every((k) => Number.isFinite(nx[k]));
    const okPaths = nx && nx.bear && nx.bull && ["raid", "stop", "shift", "rto", "t1", "t2"].every((k) => Number.isFinite(nx.bear[k]) && Number.isFinite(nx.bull[k]));
    ok("playbook " + sym + " next levels + paths", !!(okNums && okPaths && nx.date && nx.label));
  }
  // All E8 catalog pairs (v3.61): every valid symbol has full next-session levels + paths.
  const pbOrder = Array.isArray(pb.order) ? pb.order : [];
  ok("playbook covers full catalog", pbOrder.length >= 70 && Object.keys(pb.symbols || {}).length === pbOrder.length);
  ok("playbook has FX, index, commodity and crypto pairs", !!(pb.symbols && pb.symbols.EURUSD && pb.symbols.USDJPY && pb.symbols.DAX && pb.symbols.XAUUSD && pb.symbols.DOGEUSD && pb.symbols.TRUMPUSD));
  eq("playbook EURUSD 5 decimals", pb.symbols.EURUSD.decimals, 5);
  eq("playbook USDJPY 3 decimals", pb.symbols.USDJPY.decimals, 3);
  eq("playbook DAX 2 decimals", pb.symbols.DAX.decimals, 2);
  eq("playbook DOGEUSD 6 decimals", pb.symbols.DOGEUSD.decimals, 6);
  eq("playbook NSDQ 1 decimal", pb.symbols.NSDQ.decimals, 1);
  const badSyms = pbOrder.filter((k) => {
    const sx = pb.symbols[k];
    const nx = sx && sx.next;
    const okNums = nx && ["lastClose", "adr", "boxH", "boxL", "boxM", "adrUp", "adrDn", "pdh", "pdl"].every((f) => Number.isFinite(nx[f]));
    const okPaths = nx && nx.bear && nx.bull && ["raid", "stop", "shift", "rto", "t1", "t2"].every((f) => Number.isFinite(nx.bear[f]) && Number.isFinite(nx.bull[f]));
    const okShape = nx && nx.boxH > nx.boxL && nx.bull.t1 > nx.boxH && nx.bear.t1 < nx.boxL;
    const okDec = sx && Number.isInteger(sx.decimals) && sx.decimals >= 0 && sx.decimals <= 6;
    return !(okNums && okPaths && okShape && okDec && nx.date && nx.label && nx.date >= String(pb.generatedAtIso || "").slice(0, 10));
  });
  eq("playbook every symbol valid and not stale", badSyms.join(","), "");
  ok("playbook EURUSD boxH > boxL", pb.symbols.EURUSD.next.boxH > pb.symbols.EURUSD.next.boxL);
  ok("playbook DOGEUSD next closed finite", Number.isFinite(pb.symbols.DOGEUSD.next.lastClose));
}

// ---- page module checks ----
{
  const h = MM_GUIDE_PAGE_HTML;
  ok("page is HTML", h.startsWith("<!DOCTYPE html>"));
  ok("page has data placeholder replaced", !h.includes("__MM_GUIDE_DATA__"));
  ok("page has GUIDE/BACKTEST view tabs", h.includes('data-view="guide"') && h.includes('data-view="backtest"'));
  ok("page has backtest panel", h.includes('id="btPanel"'));
  for (const id of ["btEnterLong", "btEnterShort", "btExit", "btCancel", "btOpen", "btList", "btCount", "btServer", "btExport", "btExportText", "btCopyJson"]) {
    ok("page has #" + id, h.includes('id="' + id + '"'));
  }
  ok("page has ENTER LONG button", /id="btEnterLong"[^>]*>▲ ENTER LONG</.test(h));
  ok("page has ENTER SHORT button", /id="btEnterShort"[^>]*>▼ ENTER SHORT</.test(h));
  ok("page has EXIT & SAVE button", /id="btExit"[^>]*>■ EXIT &amp; SAVE</.test(h));
  ok("page calls /api/mm-backtest", h.includes('"/api/mm-backtest"'));
  ok("page has RULE MISSED tag", h.includes("RULE MISSED") && h.includes("RULE AGREED"));
  ok("page has local fallback key", h.includes("mmBacktestLocalV1"));
  ok("page has two-tap delete (no native confirm dialog)", h.includes("btDelArmed") && h.includes("DELETE?") && !h.includes("confirm("));
  ok("page has export format marker", h.includes("btmm-mm-backtest"));
  ok("page has no external http(s) URL", !/https?:\/\//.test(h));
  ok("page hides backtest panel outside Backtest view", h.includes("body.view-bt .bt-panel{display:flex}") && h.includes(".bt-panel{display:none}"));
  ok("page uses 15m bars only", h.includes('"timeframe":"15m"') && h.includes('"barSec":900') && h.includes("15m close") && !/(?<![0-9])5-minute|five-minute|\b5m\b/.test(h));
}

console.log(fails === 0 ? `mm_backtest selftest PASS (${checks} checks)` : `mm_backtest selftest FAIL ${fails} of ${checks}`);
if (fails > 0) process.exit(1);
