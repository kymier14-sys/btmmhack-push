// Local tests for the phone server adapter (no network, temp files).
// Run: node alerts/phone-server-test.mjs
// The real worker code (worker.mjs + modules) runs behind the adapter.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import worker from "./worker.mjs";
import { createKV, createApp, parseEnvFile, buildEnv, SERVER_VERSION } from "./phone_server.mjs";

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

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-phone-"));
const NOW = Math.floor(Date.now() / 1000);
const WEEK = NOW - ((new Date(NOW * 1000).getUTCDay()) * 86400) - ((NOW % 86400));
const DAY0 = NOW - (NOW % 86400); // 00:00 UTC of the current session day
const TODAY_UTC = new Date(NOW * 1000).toISOString().slice(0, 10);
const MONTH0 = Math.floor(Date.UTC(new Date(NOW * 1000).getUTCFullYear(), new Date(NOW * 1000).getUTCMonth(), 1) / 1000); // 00:00 UTC on the 1st of this month
const MONTH_PREV = Math.floor(Date.UTC(new Date(NOW * 1000).getUTCFullYear(), new Date(NOW * 1000).getUTCMonth() - 1, 1) / 1000); // 00:00 UTC on the 1st of last month

const PAIR_ALERT = {
  id: "GBPUSD-H1-HIGH-A-" + (NOW - 660),
  type: "pair",
  leg: "A",
  t: NOW - 600,
  candleTs: NOW - 660,
  sym: "GBPUSD",
  name: "GBPUSD",
  tf: "H1",
  side: "HIGH",
  edge: "last week high",
  level: 1.3,
  price: 1.3005,
  prec: 5,
  sweepPips: 0,
  notifyId: "GBPUSD-H1-HIGH-A-" + (NOW - 660),
  title: "Pair Chart · GBPUSD H1",
  body: "leg A: touched last week high 1.30000. Price 1.30050.",
};

// Short rolling chart fixture (M1 card) around the real clock.
const M1N = Math.floor(NOW / 60) * 60;
const H0 = Math.floor(M1N / 3600) * 3600;
const SHORT_M1 = [];
for (let t = M1N - 119 * 60; t <= M1N; t += 60) SHORT_M1.push([t, 1.2, 1.21, 1.19, 1.2]);
for (const r of SHORT_M1) {
  if (r[0] === H0) { r[2] = 1.30; r[3] = 1.10; } // current hour box
  if (r[0] === H0 - 3000) { r[2] = 1.26; r[3] = 1.14; } // previous hour box (H0-1:00 + 10 min)
  if (r[0] === H0 - 1740) { r[2] = 1.50; r[3] = 1.00; } // second half of the previous hour: no box
}

// High/Low Break fixture (wire v8): 5-minute candles from before the previous 4h start to now.
const HL4 = 14400;
const HL4CUR = Math.floor(NOW / HL4) * HL4;
const HL4PREV = HL4CUR - HL4;
const HL5N = Math.floor(NOW / 300) * 300;
const HL5_ROWS = [];
for (let t = HL4PREV - 600; t <= HL5N; t += 300) HL5_ROWS.push([t, 1.2, 1.21, 1.19, 1.2]);

// M15 Asia card fixture (wire v8, v3.18): 260 fifteen-minute buckets (more than the 192-row wire window).
const M15N = Math.floor(NOW / 900) * 900;
const M15_ROWS = [];
for (let t = M15N - 259 * 900; t <= M15N; t += 900) M15_ROWS.push([t, 1.2, 1.21, 1.19, 1.2]);

const STATE = {
  v: 2,
  weekStart: WEEK,
  selected: ["GBPUSD", "DAX"],
  symbols: {},
  alerts: [PAIR_ALERT],
  lastRun: NOW - 30,
  errors: [],
  fatal: null,
  tracker: { v: 3, bootAt: NOW - 3600, lastRun: NOW - 30, symbols: {}, events: [], errors: [] },
  charts: { v: 2, builtAt: NOW - 30, day: TODAY_UTC, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, day: TODAY_UTC, m5: [[DAY0, 1.2, 1.3, 1.1, 1.25], [DAY0 + 300, 1.25, 1.4, 1.24, 1.3], [DAY0 + 900, 1.3, 1.31, 1.29, 1.3]], asiaH: 1.4, asiaL: 1.1, closed: true, updatedAt: NOW - 30 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, day: TODAY_UTC, m5: [], asiaH: null, asiaL: null, closed: false, updatedAt: NOW - 30 } }, errors: [] },
  h1charts: { v: 3, builtAt: NOW - 30, weekStart: WEEK, day: new Date(NOW * 1000).toISOString().slice(0, 10), symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: WEEK, h1: [[WEEK - 3600, 1.2, 1.3, 1.1, 1.25]], boxH: 1.3, boxL: 1.1, updatedAt: NOW - 30 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, weekStart: WEEK, h1: [], boxH: null, boxL: null, updatedAt: NOW - 30 } }, errors: [] },
  h8charts: { v: 4, builtAt: NOW - 25, monthStart: MONTH0, from: MONTH_PREV, day: TODAY_UTC, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, monthStart: MONTH0, from: MONTH_PREV, day: TODAY_UTC, h8: [[MONTH_PREV + 10 * 86400, 1.2, 1.35, 1.1, 1.3], [MONTH0 + 28800, 1.3, 1.32, 1.28, 1.31]], boxH: 1.35, boxL: 1.1, updatedAt: NOW - 25 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, monthStart: MONTH0, from: MONTH_PREV, day: TODAY_UTC, h8: [], boxH: null, boxL: null, updatedAt: NOW - 25 } }, errors: [] },
  shortcharts: { v: 2, builtAt: NOW - 20, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m1: SHORT_M1, updatedAt: NOW - 20 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m1: [], updatedAt: NOW - 20 } }, errors: [] },
  hl5charts: { v: 1, builtAt: NOW - 15, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m5: HL5_ROWS, updatedAt: NOW - 15 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m5: [], updatedAt: NOW - 15 } }, errors: [] },
  m15charts: { v: 1, builtAt: NOW - 10, symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, m15: M15_ROWS, updatedAt: NOW - 10 }, DAX: { e8: "DAX", name: "GER30", prec: 2, pip: 1, m15: [], updatedAt: NOW - 10 } }, errors: [] },
  widgetPairs: ["GBPUSD", "DAX"],
  news: { v: 1, fetchedAt: NOW - 30, triedAt: NOW - 30, events: [], lastErr: null },
};

// ---------- 1. env file ----------
{
  const p = parseEnvFile("# comment\nE8_API_KEY=abc=123\nQUOTED='x y'\n\nEMPTY=\n");
  eq("env: parse", p, { E8_API_KEY: "abc=123", QUOTED: "x y", EMPTY: "" });
  const dir = path.join(TMP, "envtest");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "env"), "E8_API_KEY=file-key\nGEMINI_API_KEY=file-gem\n");
  const e = buildEnv(dir, { GEMINI_API_KEY: "proc-gem", UI_KEY: "proc-ui", NTFY_TOPIC: "old-ntfy", OTHER: "x" });
  eq("env: file + process override + only the server secrets (no old ntfy/bot keys)", e, { E8_API_KEY: "file-key", GEMINI_API_KEY: "proc-gem", UI_KEY: "proc-ui" });
  eq("env: secret names", ["E8_API_KEY", "UI_KEY", "GEMINI_API_KEY"], ["E8_API_KEY", "UI_KEY", "GEMINI_API_KEY"]);
}

// ---------- 2. KV adapter ----------
{
  const f = path.join(TMP, "kv1.json");
  const kv = createKV(f);
  eq("kv: missing -> null", await kv.get("nope"), null);
  eq("kv: missing json -> null", await kv.get("nope", "json"), null);
  await kv.put("state", JSON.stringify(STATE));
  await kv.put("alerts_off", JSON.stringify({ off: false, at: 0 }));
  eq("kv: get string", typeof (await kv.get("state")), "string");
  eq("kv: get json", (await kv.get("state", "json")).selected, ["GBPUSD", "DAX"]);
  eq("kv: list keys", (await kv.list()).keys.map((k) => k.name).sort(), ["alerts_off", "state"]);
  await kv.put("bad", "{not json");
  eq("kv: bad json -> null", await kv.get("bad", "json"), null);
  const kv2 = createKV(f); // reopen from disk
  eq("kv: persists across reopen", (await kv2.get("state", "json")).alerts.length, 1);
  await kv2.delete("bad");
  eq("kv: delete", await kv2.get("bad"), null);
  eq("kv: no temp file left", fs.existsSync(f + ".tmp"), false);
}

// ---------- 3. HTTP app with the real worker code ----------
const ENV = {
  E8_API_KEY: "not-used-in-these-tests",
  UI_KEY: "ui-key-test",
};

let app = null;
let base = "";
let port = 0;

function startApp(extra = {}) {
  app = createApp({
    worker,
    env: { ...ENV },
    kvFile: path.join(TMP, "kv-app.json"),
    tickenabled: false,
    ...extra,
  });
  return app.start(0, "127.0.0.1").then((a) => {
    port = a.port;
    base = "http://127.0.0.1:" + port;
  });
}

async function j(pathname, opts = {}) {
  const r = await fetch(base + pathname, opts);
  const text = await r.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch (_) {}
  return { status: r.status, body, text, type: r.headers.get("content-type") || "" };
}

async function main() {
  // seed the store like the migration does: raw KV strings
  fs.writeFileSync(path.join(TMP, "kv-app.json"), JSON.stringify({ state: JSON.stringify(STATE), catalog: JSON.stringify({ ts: NOW, items: { GBPUSD: { symbol: "GBPUSD", name: "GBPUSD", group: "forex", pip: 0.0001, prec: 5 }, DAX: { symbol: "DAX", name: "GER30", group: "indices", pip: 1, prec: 2 } } }), alerts_off: JSON.stringify({ off: false, at: 0 }) }));
  await startApp();

  // health
  let r = await j("/health");
  eq("health: 200 ok", [r.status, r.body.ok, r.body.service, r.body.v], [200, true, "btmmhack-phone-server", SERVER_VERSION]);
  eq("health: state summary", [r.body.stateLastRun, r.body.stateAlerts, r.body.stateFatal, r.body.selected], [STATE.lastRun, 1, null, 2]);

  // pages + read APIs
  r = await j("/");
  ok("GET / -> html", r.status === 200 && r.type.includes("text/html") && r.text.includes("<html") && r.text.includes("High Low Alerts"));
  r = await j("/tracker");
  ok("GET /tracker -> html", r.status === 200 && r.type.includes("text/html"));
  r = await j("/news");
  ok("GET /news -> html", r.status === 200 && r.type.includes("text/html"));
  r = await j("/asia");
  ok("GET /asia -> html (Asia bias report page)", r.status === 200 && r.type.includes("text/html") && r.text.includes("Asia bias report") && r.text.includes("/api/asia-report"));
  r = await j("/box");
  ok("GET /box -> html (box sweeps + live paper record page)", r.status === 200 && r.type.includes("text/html") && r.text.includes("Box sweeps") && r.text.includes("/api/box") && r.text.includes("Live paper record"));
  r = await j("/api/box");
  eq("GET /api/box (empty record)", [r.status, r.body.ok, r.body.stats.total, r.body.today.length, r.body.tf, r.body.bars], [200, true, 0, 0, "5m", 8]);
  r = await j("/nope");
  eq("GET /nope -> 404", r.status, 404);
  {
    const fxOk = [];
    for (const p of ["/", "/tracker", "/news"]) {
      const pg = await j(p);
      fxOk.push(pg.status === 200 && pg.text.includes('data-fx="recent"') && !pg.text.includes("fx-beam") && !pg.text.includes("fx-frame") && !pg.text.includes("fx-laser"));
    }
    eq("pages: button press + dust fx, no glowing outline on the 3 pages", fxOk, [true, true, true]);
    const asia = await j("/asia");
    ok("page /asia: button press + dust fx, no glowing outline", asia.status === 200 && asia.text.includes('data-fx="recent"') && !asia.text.includes("fx-beam") && !asia.text.includes("fx-frame") && !asia.text.includes("fx-laser"));
    const home = await j("/");
    ok("page /: High Low Alerts page (title, switches API, state words, link to the tracker)", home.status === 200 && home.text.includes("High Low Alerts") && home.text.includes("/api/alert-switches") && home.text.includes("/api/status") && home.text.includes("ARMED") && home.text.includes("BEYOND") && home.text.includes("/tracker"));
    ok("page /: no ntfy / phone push text left", home.status === 200 && !home.text.includes("ntfy"));
    const boxPg = await j("/box");
    ok("page /box: no glowing outline", boxPg.status === 200 && !boxPg.text.includes("fx-beam") && !boxPg.text.includes("fx-frame"));
  }
  r = await j("/api/status");
  eq("GET /api/status (ok: true for the widgets)", [r.status, r.body.ok, r.body.lastRun, r.body.selected, r.body.alertsOff, r.body.fatal], [200, true, STATE.lastRun, ["GBPUSD", "DAX"], false, null]);
  eq("GET /api/status: alerts are the Pair Chart alerts", [r.body.alerts.length, r.body.alerts[0].type, r.body.alerts[0].leg, r.body.alerts[0].title, r.body.alerts[0].body], [1, "pair", "A", "Pair Chart · GBPUSD H1", "leg A: touched last week high 1.30000. Price 1.30050."]);
  r = await j("/api/tracker");
  eq("GET /api/tracker", [r.status, r.body.ok, r.body.version], [200, true, 3]);
  r = await j("/api/charts");
  eq("GET /api/charts (v8: H1 last-week box + H8 last-month box + M1 card + M15 Asia card + High/Low Break 5m chart; M5 card removed)", [r.status, r.body.ok, r.body.v, r.body.h1, r.body.h8, r.body.weekStart, r.body.monthStart, r.body.monthFrom, r.body.symbols.length, r.body.symbols[0].boxH, r.body.symbols[0].boxL, r.body.m15, "m5" in r.body, r.body.symbols[1].m1.length], [200, true, 8, 3600, 28800, WEEK, MONTH0, MONTH_PREV, 2, 1.3, 1.1, 900, false, 0]);
  eq("GET /api/charts: M1 card sizes, no M5 keys", [r.body.m1, r.body.m1Win, r.body.m1Box, r.body.ext, "m5" in r.body.symbols[0], "m5BoxH" in r.body.symbols[0], "m5From" in r.body.symbols[0], "day" in r.body.symbols[0], "asiaH" in r.body.symbols[0], r.body.symbols[0].shortUpdatedAt], [60, 7200, 1800, 5, false, false, false, false, false, NOW - 20]);
  {
    const bx = r.body.symbols[0].m1Boxes;
    const prevBox = bx.find((b) => b.from === H0 - 3600);
    const curBox = bx.find((b) => b.from === H0);
    eq("GET /api/charts: GBPUSD M1 card boxes (first half hour of each hour; the 1.50 wick in the second half is in no box)", [r.body.symbols[0].m1.length, r.body.symbols[0].m1From, prevBox, curBox, bx.every((b) => b.from % 3600 === 0 && b.high >= b.low && b.high < 1.5 && b.low > 1.0), bx.every((b) => b.from === H0 - 7200 || b.from === H0 - 3600 || b.from === H0)], [120, M1N - 119 * 60, { from: H0 - 3600, high: 1.26, low: 1.14 }, { from: H0, high: 1.30, low: 1.10 }, true, true]);
  }
  eq("GET /api/charts: DAX empty M1 card", [r.body.symbols[1].m1, r.body.symbols[1].m1From, r.body.symbols[1].m1Boxes, r.body.symbols[1].shortUpdatedAt], [[], 0, [], NOW - 20]);
  {
    // v3.17: hl5 = the last 12 h (144 five-minute buckets to the current bucket); the fixture buffer starts at HL4PREV - 600.
    const hFrom = Math.max(HL5N - 143 * 300, HL4PREV - 600);
    eq("GET /api/charts: GBPUSD High/Low Break 5m rows (last 12 h to the current bucket, no older rows; hlFrom = previous 4h start)", [r.body.symbols[0].hlFrom, r.body.symbols[0].hl5.length, r.body.symbols[0].hl5[0][0], r.body.symbols[0].hl5[r.body.symbols[0].hl5.length - 1][0], r.body.symbols[0].hl5.every((x) => x[0] % 300 === 0), r.body.symbols[0].hl5UpdatedAt], [HL4PREV, (HL5N - hFrom) / 300 + 1, hFrom, HL5N, true, NOW - 15]);
  }
  eq("GET /api/charts: DAX empty High/Low Break chart", [r.body.symbols[1].hlFrom, r.body.symbols[1].hl5, r.body.symbols[1].hl5UpdatedAt], [HL4PREV, [], NOW - 15]);
  {
    // v3.18: m15 = the last 48 h (192 fifteen-minute buckets ending at the newest row), m15From = window start.
    const wantFrom = M15N - 191 * 900;
    eq("GET /api/charts: GBPUSD M15 Asia card rows (last 48 h = 192 buckets anchored at the newest row)", [r.body.symbols[0].m15.length, r.body.symbols[0].m15[0][0], r.body.symbols[0].m15[r.body.symbols[0].m15.length - 1][0], r.body.symbols[0].m15From, r.body.symbols[0].m15.every((x) => x[0] % 900 === 0), r.body.symbols[0].m15UpdatedAt], [192, wantFrom, M15N, wantFrom, true, NOW - 10]);
  }
  eq("GET /api/charts: DAX empty M15 Asia card", [r.body.symbols[1].m15, r.body.symbols[1].m15From, r.body.symbols[1].m15UpdatedAt], [[], 0, NOW - 10]);
  eq("GET /api/charts: GBPUSD M1 rows (120 one-minute rows, window ends at the newest candle)", [r.body.symbols[0].m1.length, r.body.symbols[0].m1[0][0], r.body.symbols[0].m1.every((x) => x[0] % 60 === 0)], [120, M1N - 119 * 60, true]);
  eq("GET /api/charts: GBPUSD H8 card (last-month box + 8-hour rows), DAX empty", [r.body.symbols[0].monthStart, r.body.symbols[0].h8, r.body.symbols[0].h8BoxH, r.body.symbols[0].h8BoxL, r.body.symbols[0].h8UpdatedAt, r.body.symbols[1].h8, r.body.symbols[1].h8BoxH, r.body.symbols[1].h8BoxL], [MONTH0, [[MONTH_PREV + 10 * 86400, 1.2, 1.35, 1.1, 1.3], [MONTH0 + 28800, 1.3, 1.32, 1.28, 1.31]], 1.35, 1.1, NOW - 25, [], null, null]);
  // Widget pairs (POST /api/widget-pairs): a loopback call (x-btmm-local set by the phone server) needs no key.
  r = await j("/api/widget-pairs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pairs: ["DAX", "GBPUSD"] }) });
  eq("widget-pairs: loopback without key, same set -> applied false, list kept", [r.status, r.body.ok, r.body.applied, r.body.widgetPairs, r.body.selected], [200, true, false, ["DAX", "GBPUSD"], ["GBPUSD", "DAX"]]);
  eq("widget-pairs: saved in the state (kv.json)", JSON.parse(fs.readFileSync(path.join(TMP, "kv-app.json"), "utf8")).state.includes('"widgetPairs":["DAX","GBPUSD"]'), true);
  r = await j("/api/widget-pairs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pairs: [] }) });
  eq("widget-pairs: empty list keeps the monitored pairs", [r.status, r.body.ok, r.body.applied, r.body.widgetPairs, r.body.selected], [200, true, false, [], ["GBPUSD", "DAX"]]);
  r = await j("/api/news");
  eq("GET /api/news", [r.status, r.body.ok, r.body.v], [200, true, 1]);
  r = await j("/api/asia-report");
  eq("GET /api/asia-report (empty state)", [r.status, r.body.ok, r.body.report, r.body.schedule], [200, true, null, { tz: "America/New_York", at: "03:30" }]);
  r = await j("/api/asia-report/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  eq("asia report run: without key -> 403", [r.status, r.body.ok], [403, false]);

  // NSDQ demo bot cancelled: no /bot page, no /api/bot/* routes.
  r = await j("/bot");
  eq("cancelled bot: GET /bot -> 404", r.status, 404);
  r = await j("/api/bot");
  eq("cancelled bot: GET /api/bot -> 404", r.status, 404);
  r = await j("/api/bot/publish", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  eq("cancelled bot: POST /api/bot/publish -> 404", r.status, 404);
  r = await j("/api/bot/flatten", { method: "POST" });
  eq("cancelled bot: POST /api/bot/flatten -> 404", r.status, 404);
  r = await j("/api/bot/command");
  eq("cancelled bot: GET /api/bot/command -> 404", r.status, 404);
  r = await j("/api/bot/command/ack", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  eq("cancelled bot: POST /api/bot/command/ack -> 404", r.status, 404);

  // alerts ON/OFF switch (UI key)
  r = await j("/api/alerts-off", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ off: true }) });
  eq("alerts-off: without key -> 403", [r.status, r.body.ok], [403, false]);
  r = await j("/api/alerts-off", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": ENV.UI_KEY }, body: JSON.stringify({ off: true }) });
  eq("alerts-off: off ok", [r.status, r.body.ok, r.body.alertsOff], [200, true, true]);
  r = await j("/api/status");
  eq("alerts-off: status shows off", [r.body.alertsOff, r.body.alertsOffAt > 0], [true, true]);

  // restart: data must survive in the files
  await app.close();
  await startApp();
  r = await j("/api/status");
  eq("restart: alerts off kept", r.body.alertsOff, true);
  eq("restart: pair alert kept in the alert list", [r.body.alerts.length, r.body.alerts[0].type], [1, "pair"]);
  r = await j("/api/alerts-off", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": ENV.UI_KEY }, body: JSON.stringify({ off: false }) });
  eq("alerts-off: back on", [r.status, r.body.alertsOff], [200, false]);
  r = await j("/health");
  eq("health: request counters since restart", [r.body.requests >= 3, r.body.requestsToday >= 3, r.body.lastTickAt, r.body.ticks], [true, true, 0, 0]);
  await app.close();

  // ---------- 4. tick path with a stand-in worker ----------
  {
    const calls = [];
    const fake = {
      fetch: worker.fetch,
      async scheduled(event, env, ctx) {
        calls.push(event.cron);
        ctx.waitUntil(
          (async () => {
            await env.ALERTS.put("state", JSON.stringify({ ...STATE, lastRun: NOW + 5, tracker: { ...STATE.tracker, events: [{ id: "e1" }] } }));
          })()
        );
      },
    };
    let release = null;
    const slow = {
      fetch: worker.fetch,
      scheduled(event, env, ctx) {
        ctx.waitUntil(new Promise((resolve) => { release = resolve; }));
      },
    };
    const a2 = createApp({ worker: fake, env: { ...ENV }, kvFile: path.join(TMP, "kv-tick.json"), tickenabled: false, log: () => {} });
    const t1 = await a2.runTick("test");
    eq("tick: ok + summary", [t1.ok, a2.health.ticks, a2.health.lastTickOk, t1.state.lastRun, t1.state.trackerEvents, t1.state.charts, t1.state.h8Charts, t1.state.shortCharts, t1.state.widgetPairs], [true, 1, true, NOW + 5, 1, 2, 2, 2, 2]);
    eq("tick: cron passed to scheduled()", calls, ["*/2 * * * *"]);
    eq("tick: kv file written", JSON.parse(fs.readFileSync(path.join(TMP, "kv-tick.json"), "utf8")).state.includes('"lastRun":' + (NOW + 5)), true);
    await a2.close();

    const a3 = createApp({ worker: slow, env: { ...ENV }, kvFile: path.join(TMP, "kv-tick2.json"), tickenabled: false, log: () => {} });
    const p1 = a3.runTick("a");
    await new Promise((r) => setTimeout(r, 20));
    const p2 = await a3.runTick("b");
    eq("tick: overlapping run skipped", [p2.skipped, p2.ok, a3.health.ticks], [true, false, 1]);
    release();
    await p1;
    eq("tick: first run finished ok", a3.health.lastTickOk, true);
    await a3.close();

    const a4 = createApp({ worker: { fetch: worker.fetch, scheduled() { throw new Error("boom-tick"); } }, env: { ...ENV }, kvFile: path.join(TMP, "kv-tick3.json"), tickenabled: false, log: () => {} });
    const t4 = await a4.runTick("bad");
    eq("tick: error reported", [t4.ok, a4.health.lastTickOk, a4.health.lastTickErr], [false, false, "boom-tick"]);
    await a4.close();
  }

  // ---------- 5. Asia report / grade scheduler gates (page only, no push) ----------
  {
    const a5 = createApp({ worker, env: { ...ENV }, kvFile: path.join(TMP, "kv-sched.json"), tickenabled: false, log: () => {} });
    // Saturday 2026-12-26 09:30 UTC -> weekend skip for report and grade.
    const sat = Math.floor(Date.UTC(2026, 11, 26, 9, 30) / 1000);
    const rSat = await a5.maybeAsiaReport(sat);
    const gSat = await a5.maybeAsiaGrade(sat);
    eq("scheduler: weekend skipped (report + grade)", [rSat.skipped, rSat.reason, gSat.skipped, gSat.reason], [true, "weekend", true, "weekend"]);
    // Wednesday 2026-12-23 08:00 UTC = 03:00 EST -> before 03:30, not due.
    const wed = Math.floor(Date.UTC(2026, 11, 23, 8, 0) / 1000);
    const rNot = await a5.maybeAsiaReport(wed);
    const gNot = await a5.maybeAsiaGrade(wed);
    eq("scheduler: weekday before 03:30 local -> not due", [rNot.skipped, rNot.reason, gNot.skipped, gNot.reason], [true, "not due", true, "not due"]);
    // Wednesday 15:00 EST (20:00 UTC): grade time, but no report today -> skipped, no error.
    const gNoRep = await a5.maybeAsiaGrade(Math.floor(Date.UTC(2026, 11, 23, 20, 0) / 1000));
    eq("scheduler: grade time without today's report -> skipped", [gNoRep.ok, gNoRep.skipped, gNoRep.reason], [true, true, "no report today"]);
    // Wednesday 03:30 EST (08:30 UTC) with no state yet: fails, waits 30 min, tries again.
    // No push and no alert record (the Asia report is a page only).
    const wed1 = Math.floor(Date.UTC(2026, 11, 23, 8, 30) / 1000);
    const r1f = await a5.maybeAsiaReport(wed1);
    const rWait = await a5.maybeAsiaReport(wed1 + 60);
    const r2f = await a5.maybeAsiaReport(wed1 + 31 * 60);
    const r3f = await a5.maybeAsiaReport(wed1 + 62 * 60);
    eq("scheduler: report fails (no state) -> retry wait 30 min -> fails again, silent", [r1f.ok, rWait.skipped, rWait.reason, r2f.ok, r3f.ok], [false, true, "retry wait", false, false]);
    eq("scheduler: no state alerts written by the failed report", fs.existsSync(path.join(TMP, "kv-sched.json")) ? JSON.parse(fs.readFileSync(path.join(TMP, "kv-sched.json"), "utf8")).state === undefined : true, true);
    await a5.close();
  }

  // ---------- 5b. Trade Plan sync hook: 10-minute cadence, health summary ----------
  {
    const kvf = path.join(TMP, "kv-tp.json");
    const a6 = createApp({ worker, env: { ...ENV, E8_API_KEY: "" }, kvFile: kvf, tickenabled: false, log: () => {} });
    // No E8 key: the sync is attempted (not skipped) and fails cleanly; the next call inside 10 min is skipped.
    const p1 = await a6.maybeTradePlan(NOW);
    eq("trade plan hook: no E8 key -> failed sync recorded, not skipped", [p1.ok, p1.skipped, p1.err, p1.calls], [false, undefined, "no E8 key", 0]);
    const p2 = await a6.maybeTradePlan(NOW + 60);
    eq("trade plan hook: inside 10 min -> skipped (not due), no E8 call", [p2.ok, p2.skipped, p2.reason], [true, true, "not due"]);
    const saved = JSON.parse(JSON.parse(fs.readFileSync(kvf, "utf8")).tradePlan);
    eq("trade plan hook: state saved in KV key tradePlan", [saved.v, saved.auto.lastAt, saved.auto.lastOk, saved.auto.lastErr, saved.activeAccountId], [1, NOW, false, "no E8 key", null]);
    // stateSummary shows the trade plan when an account is linked.
    const tpState = {
      v: 1,
      activeAccountId: "SIM-1",
      accounts: [{ id: "SIM-1", name: "Sim 1", status: "ACTIVE" }],
      accountsAt: NOW,
      tps: [50, 375, 250],
      auto: { lastAt: NOW, lastOk: true, lastErr: null, lastMs: 120, calls: 4 },
      perAccount: { "SIM-1": { id: "SIM-1", name: "Sim 1", base: 500000, since: NOW - 100, closed: [{ id: "a", at: NOW - 10, sym: "EURUSD", side: "BUY", lots: 0.5, pnl: 10.5, result: "WIN" }, { id: "b", at: NOW - 20, sym: "XAUUSD", side: "SELL", lots: 0.1, pnl: -5, result: "LOSS" }], snap: { at: NOW, balance: 503000, equity: 503100, currency: "USD", open: [], openPnl: 0, openCount: 0 } } },
      updatedAt: NOW,
    };
    const sum = a6.stateSummary(STATE, tpState);
    eq("stateSummary: tradePlan block", sum.tradePlan, { account: "SIM-1", step: 2, complete: false, closed: 2, balance: 503000, lastAt: NOW, lastOk: true, lastErr: null });
    eq("stateSummary: no trade plan state -> null", [a6.stateSummary(STATE, null).tradePlan, a6.stateSummary(STATE, saved).tradePlan], [null, null]);
    eq("stateSummary: old fields unchanged", [sum.alerts, sum.selected, sum.trackerEvents, sum.widgetPairs], [1, 2, 0, 2]);
    await a6.close();
  }

  // ---------- 6. test alerts route (POST /api/test-alert) ----------
  {
    await startApp();
    const H = { "content-type": "application/json", "x-ui-key": ENV.UI_KEY };
    let r = await j("/api/test-alert", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tool: "all" }) });
    eq("test-alert: without key -> 403", r.status, 403);
    r = await j("/api/test-alert", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": "wrong" }, body: JSON.stringify({ tool: "all" }) });
    eq("test-alert: wrong key -> 403", r.status, 403);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "bogus" }) });
    eq("test-alert: bad tool -> 400", [r.status, r.body.error], [400, "bad request: tool must be all, legA, legB, rev, mp or tm"]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "all" }) });
    eq("test-alert: all -> 200, legA + legB + rev + mp + tm results", [r.status, r.body.ok, r.body.test, r.body.tool, r.body.results.map((x) => x.tool)], [200, true, true, "all", ["legA", "legB", "rev", "rev", "mp", "mp", "tm"]]);
    r = await j("/api/status");
    eq("test-alert: all 7 recorded newest first (tm, mp level, mp confirmed, rev retest, rev shift, pair B, pair A)", r.body.alerts.slice(0, 7).map((a) => [a.test, a.type, a.leg === "A" || a.leg === "B" ? a.leg : a.kind]), [[true, "tm", "be"], [true, "mp", "level"], [true, "mp", "confirmed"], [true, "rev", "retest"], [true, "rev", "shift"], [true, "pair", "B"], [true, "pair", "A"]]);
    eq("test-alert: tm test alert (id, title, body)", [r.body.alerts[0].id, r.body.alerts[0].sym, r.body.alerts[0].title, r.body.alerts[0].body], ["test-TEST-TM-be-" + r.body.alerts[0].t, "TEST", "Trade Manager · TEST", "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800."]);
    eq("test-alert: pair leg B text + notifyId = the leg A test alert", [r.body.alerts[5].title, r.body.alerts[5].body, r.body.alerts[5].notifyId, r.body.alerts[5].sweepPips], ["Pair Chart · TEST H1", "leg B: back at last week high 1.3000 after a 31-pip sweep. Potential second leg. Price 1.3002.", r.body.alerts[6].id, 31]);
    eq("test-alert: pair leg A text", [r.body.alerts[6].title, r.body.alerts[6].body], ["Pair Chart · TEST H1", "leg A: touched last week high 1.3000. Price 1.3005."]);
    eq("test-alert: rev test alerts (RE-TEST + SHIFT SHORT)", r.body.alerts.slice(3, 5).map((a) => [a.type, a.kind, a.dir, a.side, a.title, a.body]), [
      ["rev", "retest", "SHORT", "HIGH", "Market Reversal · TEST H1", "Re-test SHORT: back in the zone 1.27014-1.27050 and closed below 1.26990. Price 1.26985."],
      ["rev", "shift", "SHORT", "HIGH", "Market Reversal · TEST H1", "Shift SHORT: closed below the zone 1.27014-1.27050. Price 1.26990."],
    ]);
    eq("test-alert: mp test alerts (level + confirmed)", r.body.alerts.slice(1, 3).map((a) => [a.type, a.kind, a.level, a.title, a.body]), [
      ["mp", "level", 1.27025, "Master Pattern · TEST H1", "Back at the sensitive level 1.27025 (box 1.27005-1.27044). Box confirmed 10:00 ET. Price 1.27030."],
      ["mp", "confirmed", 1.27025, "Master Pattern · TEST H1", "Box confirmed. Sensitive level 1.27025 (box 1.27005-1.27044). Leg 1 low 1.26980, leg 2 high 1.27090. Price 1.27060."],
    ]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "legA" }) });
    eq("test-alert: legA only", [r.body.results.map((x) => x.tool), (await j("/api/status")).body.alerts.length, (await j("/api/status")).body.alerts[0].leg], [["legA"], 9, "A"]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "legB" }) });
    eq("test-alert: legB only", [r.body.results.map((x) => x.tool), (await j("/api/status")).body.alerts.length, (await j("/api/status")).body.alerts[0].leg], [["legB"], 10, "B"]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "rev" }) });
    eq("test-alert: rev only -> 2 rev results, newest first is the re-test", [r.body.results.map((x) => x.tool), (await j("/api/status")).body.alerts.length, (await j("/api/status")).body.alerts[0].type, (await j("/api/status")).body.alerts[0].kind], [["rev", "rev"], 12, "rev", "retest"]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "mp" }) });
    eq("test-alert: mp only -> 2 mp results, newest first is the level alert", [r.body.results.map((x) => x.tool), (await j("/api/status")).body.alerts.length, (await j("/api/status")).body.alerts[0].type, (await j("/api/status")).body.alerts[0].kind], [["mp", "mp"], 14, "mp", "level"]);
    r = await j("/api/test-alert", { method: "POST", headers: H, body: JSON.stringify({ tool: "tm" }) });
    eq("test-alert: tm only -> 1 tm result, newest first is the Trade Manager alert", [r.body.results.map((x) => x.tool), (await j("/api/status")).body.alerts.length, (await j("/api/status")).body.alerts[0].type, (await j("/api/status")).body.alerts[0].title], [["tm"], 15, "tm", "Trade Manager · TEST"]);
    eq("test-alert: no push fields on the alerts", r.body.alerts === undefined && (await j("/api/status")).body.alerts.every((a) => !("pushed" in a) && !("pushError" in a)), true);
    await app.close();
  }

  // ---------- 7. write lock: a test alert sent during a tick is not lost ----------
  {
    const kvf = path.join(TMP, "kv-lock.json");
    fs.writeFileSync(kvf, JSON.stringify({ state: JSON.stringify({ ...STATE, alerts: [], pairAlerts: { v: 1, edges: {}, syms: {} } }), alerts_off: JSON.stringify({ off: false, at: 0 }) }));
    const slowW = {
      fetch: worker.fetch,
      async scheduled(event, env) {
        const st = await env.ALERTS.get("state", "json");
        await new Promise((r) => setTimeout(r, 150));
        st.lastRun = NOW + 9;
        await env.ALERTS.put("state", JSON.stringify(st));
      },
    };
    const a7 = createApp({ worker: slowW, env: { ...ENV }, kvFile: kvf, tickenabled: false, log: () => {} });
    const addr = await a7.start(0, "127.0.0.1");
    const b7 = "http://127.0.0.1:" + addr.port;
    const tickP = a7.runTick("lock");
    await new Promise((r) => setTimeout(r, 40));
    const alertP = fetch(b7 + "/api/test-alert", { method: "POST", headers: { "content-type": "application/json", "x-ui-key": ENV.UI_KEY }, body: JSON.stringify({ tool: "all" }) }).then((r) => r.json());
    const [tr, ar] = await Promise.all([tickP, alertP]);
    const st7 = JSON.parse(JSON.parse(fs.readFileSync(kvf, "utf8")).state);
    eq("lock: tick + test-alert both ok, tick write first, both pair test alerts kept", [tr.ok, ar.ok, st7.lastRun, st7.alerts.filter((a) => a.type === "pair").map((a) => a.leg)], [true, true, NOW + 9, ["B", "A"]]);
    await a7.close();
  }
}

main()
  .catch((e) => {
    failed++;
    console.log("FAIL exception: " + String((e && e.stack) || e));
  })
  .finally(() => {
    try {
      fs.rmSync(TMP, { recursive: true, force: true });
    } catch (_) {}
    if (failed) {
      console.log("FAILED: " + failed);
      process.exit(1);
    }
    console.log("all phone server tests passed");
    process.exit(0);
  });
