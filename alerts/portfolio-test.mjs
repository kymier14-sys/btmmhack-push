// Local tests for the Trade Portfolio Dashboard page (/portfolio), its route
// and the web menu entry. No network, temp KV, fake DOM + fake fetch.
// Run: node alerts/portfolio-test.mjs
import worker from "./worker.mjs";
import { PORTFOLIO_PAGE_HTML } from "./portfolio_page.mjs";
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

// ---------- 0. page markup + menu (static) ----------
const pg = PORTFOLIO_PAGE_HTML;
const blocks = pg.split("<script>").slice(1).map((s) => s.split("</script>")[0]);
{
  eq("page: 2 inline script blocks (shell + page)", blocks.length, 2);
  let jsErr = null;
  for (const b of blocks) { try { new Function(b); } catch (e) { jsErr = String((e && e.message) || e); } }
  ok("page: all inline scripts parse", jsErr === null);
  ok("page: no template leaks", !pg.includes("${") && !/>undefined</.test(pg));
  ok("page: title + shell + accent", pg.includes("<title>BTMMHACK - Portfolio</title>") && pg.includes("<h1>Portfolio</h1>") && pg.includes('data-page="portfolio"') && pg.includes('class="sidenav"') && pg.includes('id="navBtn"') && pg.includes("--a1:#F59E0B") && pg.includes("--a2:#FB7185") && pg.includes("What this means"));
  ok("page: card + control ids present", ["tiles", "calGrid", "calNote", "dayList", "openGrid", "openRight", "expoRows", "journalLine", "acctChip", "syncTag", "banner", "calCard", "openCard", "expoCard", "journalCard"].every((id) => pg.includes('id="' + id + '"')));
  ok("page: reads the two existing APIs, no dead /pattern link", pg.includes("/api/trade-plan") && pg.includes("/api/pattern/trades") && !pg.includes('href="/pattern"') && pg.includes("Not financial advice."));
  ok("page: info panels (what, cal, open, expo, journal)", ["what", "cal", "open", "expo", "journal"].every((k) => pg.includes('id="info-' + k + '"')));
  ok("page: read-only (no POST/fetch writes, no close buttons)", !pg.includes('method:"POST"') && !pg.includes("method: 'POST'") && !/Close all/i.test(pg) && !pg.includes("/api/trade-plan/"));
  eq("menu: EXTRAS = box, desk, portfolio, trade-manager (Trade Manager last)", [EXTRAS.length, EXTRAS.filter((e) => e.id === "portfolio")[0], EXTRAS[EXTRAS.length - 1]], [4, { id: "portfolio", href: "/portfolio", name: "Portfolio", icon: "pie" }, { id: "trade-manager", href: "/trade-manager", name: "Trade Manager", icon: "target" }]);
  eq("menu: PAGES = 6 steps + 4 extras", [STEPS.length, PAGES.length, PAGES.filter((p) => p.id === "portfolio").length], [6, 10, 1]);
  ok("menu: pie icon exists", icon("pie").includes("<svg") && icon("pie").includes("<path"));
}

// ---------- 1. route + menu link (worker.fetch, temp KV) ----------
function fakeKV() {
  const m = new Map();
  return { async get(k, type) { const v = m.has(k) ? m.get(k) : null; return v === null ? null : type === "json" ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); }, async list() { return { keys: [...m.keys()].map((name) => ({ name })) }; } };
}
{
  const env = { ALERTS: fakeKV(), UI_KEY: "ui-key-test" };
  const call = (path) => worker.fetch(new Request("http://phone.local" + path), env, { waitUntil() {} });
  let res = await call("/portfolio");
  let text = await res.text();
  ok("route: GET /portfolio -> 200 html page", res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && (res.headers.get("cache-control") || "") === "no-store" && text === PORTFOLIO_PAGE_HTML);
  res = await call("/portfolio.html");
  ok("route: GET /portfolio.html -> 200 html page", res.status === 200 && (await res.text()) === PORTFOLIO_PAGE_HTML);
  res = await call("/");
  text = await res.text();
  ok("route: main page menu links to /portfolio", res.status === 200 && text.includes('href="/portfolio"') && text.includes(">Portfolio<"));
  res = await call("/trade-plan");
  text = await res.text();
  ok("route: /trade-plan menu links to /portfolio", res.status === 200 && text.includes('href="/portfolio"'));
}

// ---------- 2. page script with fixture data (fake DOM + fetch) ----------
const est = (y, m, d, hh, mm) => Math.floor(Date.UTC(y, m - 1, d, hh + 5, mm || 0) / 1000); // ET (winter, UTC-5) -> UTC sec
const edt = (y, m, d, hh, mm) => Math.floor(Date.UTC(y, m - 1, d, hh + 4, mm || 0) / 1000); // ET (summer, UTC-4)
const NOW = est(2026, 12, 27, 12, 0); // Sunday 27 Dec 2026, 12:00 ET

let seq = 0;
function tr(at, sym, side, lots, pnl) {
  seq++;
  return { id: "c" + seq, at, sym, side, lots, pnl, result: pnl > 0 ? "WIN" : pnl < 0 ? "LOSS" : "FLAT" };
}

// 34 closed trades over 4 ET weeks: 17 W / 17 L, net +$212.95; this week +$119.00 (12 trades, 7 W / 5 L).
const CLOSED = [
  // week 30 Nov (12 trades, -$10.40)
  tr(est(2026, 11, 30, 10, 0), "EURUSD", "BUY", 0.40, 14.50),
  tr(est(2026, 12, 1, 10, 0), "XAUUSD", "SELL", 0.20, -31.00),
  tr(est(2026, 12, 2, 10, 0), "GBPUSD", "BUY", 0.30, 3.80),
  tr(est(2026, 12, 2, 11, 0), "BTCUSD", "BUY", 0.05, 5.00),
  tr(est(2026, 12, 2, 12, 0), "GBPJPY", "SELL", 0.20, -1.00),
  tr(est(2026, 12, 2, 13, 0), "EURUSD", "BUY", 0.10, -1.00),
  tr(est(2026, 12, 2, 14, 0), "XAUUSD", "BUY", 0.10, -1.00),
  tr(est(2026, 12, 2, 15, 0), "NSDQ", "BUY", 0.10, -1.00),
  tr(est(2026, 12, 2, 16, 0), "DOW", "SELL", 0.10, -0.50),
  tr(est(2026, 12, 2, 17, 0), "SP", "BUY", 0.10, -0.50),
  tr(est(2026, 12, 3, 10, 0), "NSDQ", "SELL", 0.10, -8.70),
  tr(est(2026, 12, 4, 10, 0), "DOW", "BUY", 0.10, 11.00),
  // week 7 Dec (5 trades, +$49.80)
  tr(est(2026, 12, 7, 10, 0), "EURUSD", "BUY", 0.40, 12.50),
  tr(est(2026, 12, 8, 10, 0), "XAUUSD", "SELL", 0.20, -9.50),
  tr(est(2026, 12, 9, 10, 0), "GBPUSD", "BUY", 0.30, 41.20),
  tr(est(2026, 12, 10, 10, 0), "NSDQ", "SELL", 0.10, -28.00),
  tr(est(2026, 12, 11, 10, 0), "DOW", "BUY", 0.10, 33.60),
  // week 14 Dec (5 trades, +$54.55)
  tr(est(2026, 12, 14, 10, 0), "EURUSD", "SELL", 0.40, -18.00),
  tr(est(2026, 12, 15, 10, 0), "XAUUSD", "BUY", 0.20, 36.50),
  tr(est(2026, 12, 16, 10, 0), "GBPUSD", "SELL", 0.30, -42.25),
  tr(est(2026, 12, 17, 10, 0), "NSDQ", "BUY", 0.10, 15.00),
  tr(est(2026, 12, 18, 10, 0), "DOW", "SELL", 0.10, 63.30),
  // week 21 Dec (12 trades, +$119.00)
  tr(est(2026, 12, 21, 10, 0), "EURUSD", "BUY", 0.40, 26.50),
  tr(est(2026, 12, 21, 12, 0), "BTCUSD", "BUY", 0.05, 10.00),
  tr(est(2026, 12, 21, 14, 0), "XAUUSD", "SELL", 0.10, -10.00),
  tr(est(2026, 12, 22, 10, 0), "XAUUSD", "BUY", 0.20, 39.20),
  tr(est(2026, 12, 23, 9, 0), "GBPUSD", "BUY", 0.30, -45.50),
  tr(est(2026, 12, 23, 10, 0), "NSDQ", "BUY", 0.10, 5.00),
  tr(est(2026, 12, 23, 11, 0), "DOW", "SELL", 0.10, -3.00),
  tr(est(2026, 12, 23, 12, 0), "SP", "SELL", 0.10, -2.00),
  tr(est(2026, 12, 24, 9, 5), "XAUUSD", "SELL", 0.10, -7.00),
  tr(est(2026, 12, 24, 11, 10), "DOW", "BUY", 0.10, 7.00),
  tr(est(2026, 12, 24, 15, 30), "NSDQ", "SELL", 0.10, 51.00),
  tr(est(2026, 12, 25, 10, 0), "DOW", "BUY", 0.10, 47.80),
];
const OPEN = [
  { sym: "XAUUSD", side: "BUY", lots: 0.20, pnl: 36.40 },
  { sym: "GBPUSD", side: "SELL", lots: 0.30, pnl: -18.60 },
  { sym: "NSDQ", side: "SELL", lots: 0.10, pnl: 12.80 },
  { sym: "EURUSD", side: "BUY", lots: 0.40, pnl: -6.20 },
];
function tpView(over) {
  return Object.assign({
    ok: true, v: 1, now: NOW, linked: true, activeAccountId: "2c8a",
    accounts: [{ id: "2c8a", name: "SIM-MXVC10Y1F1FC", type: "", status: "ACTIVE", selected: true }],
    balance: 199124.78, equity: 199124.78, currency: "",
    open: OPEN.slice(), openCount: 4, openPnl: 24.40,
    closed: CLOSED.slice(),
    stats: { wins: 17, losses: 17, flats: 0, net: 212.95, count: 34 },
    auto: { everySec: 600, lastAt: NOW - 120, lastOk: true, lastErr: null, calls: 4 },
  }, over || {});
}
const JOURNAL = { ok: true, trades: [], stats: { total: 12, open: 0, win: 7, loss: 5, be: 0, cancelled: 0, closed: 12, winRate: 0.58, pips: 60, pipsCount: 12, avgR: 0.42, rCount: 12 }, scanChoices: [] };

const realFetch = globalThis.fetch, realSetInterval = globalThis.setInterval, hadDoc = "document" in globalThis;
function mkEl() { return { innerHTML: "", textContent: "", className: "", style: {}, handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } }; }
const IDS = ["banner", "acctChip", "syncTag", "tiles", "calGrid", "calNote", "dayList", "openRight", "openGrid", "expoRows", "journalLine"];
function setup(tpFn, jFn) {
  const els = {};
  for (const id of IDS) els[id] = mkEl();
  const timers = [];
  globalThis.document = { getElementById: (id) => els[id] || null, addEventListener() {}, hidden: false };
  globalThis.setInterval = (fn) => { timers.push(fn); return timers.length; };
  globalThis.fetch = (url) => {
    const u = String(url);
    if (u.indexOf("/api/trade-plan") === 0) return tpFn();
    if (u.indexOf("/api/pattern/trades") === 0) return jFn();
    return Promise.reject(new Error("unexpected url " + u));
  };
  new Function(blocks[1])();
  return { els, timers };
}
const tick = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
const jok = (obj) => () => Promise.resolve({ json: () => Promise.resolve(obj) });
const tok = (obj) => () => Promise.resolve({ json: () => Promise.resolve(obj) });

try {
  // 2a. populated page
  {
    const { els, timers } = setup(tok(tpView()), jok(JOURNAL));
    ok("script: starts a 15 s timer", timers.length === 1);
    await tick();
    const tiles = els.tiles.innerHTML;
    ok("tiles: Balance $199,125 + equity sub", tiles.includes('>Balance<') && tiles.includes(">$199,125<") && tiles.includes("Equity $199,125"));
    ok("tiles: Open P&L +$24, 4 open (green)", tiles.includes(">Open P&amp;L<") && tiles.includes('class="tval sg-p">+$24<') && tiles.includes(">4 open<"));
    ok("tiles: This week +$119, 12 trades (green)", tiles.includes(">This week<") && tiles.includes('class="tval sg-p">+$119<') && tiles.includes(">12 trades<"));
    ok("acct: chip name + ACTIVE + synced 2 min ago", els.acctChip.innerHTML.includes("SIM-MXVC10Y1F1FC") && els.acctChip.innerHTML.includes(">ACTIVE<") && els.acctChip.innerHTML.includes("achip live") && els.syncTag.textContent === "Synced 2 min ago" && els.syncTag.className === "live");

    const cal = els.calGrid.innerHTML;
    eq("calendar: 28 day buttons", (cal.match(/<button/g) || []).length, 28);
    ok("calendar: header weekdays + WEEK label", ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].every((d) => cal.includes('<div class="ch">' + d + "</div>")) && cal.includes('<div class="ch wk">WEEK</div>'));
    ok("calendar: 4 week labels (21 Dec is the current week)", cal.includes('<div class="cw">30 Nov</div>') && cal.includes('<div class="cw">7 Dec</div>') && cal.includes('<div class="cw">14 Dec</div>') && cal.includes('<div class="cw cur">21 Dec</div>'));
    ok("calendar: sample day cells + heat levels", cal.includes('class="cd ph1" data-day="2026-11-30"') && cal.includes(">+15</button>") && cal.includes('class="cd nh2" data-day="2026-12-01"') && cal.includes(">-31</button>") && cal.includes('class="cd ph2" data-day="2026-12-22"') && cal.includes(">+39</button>") && cal.includes('class="cd nh3" data-day="2026-12-23"') && cal.includes(">-46</button>") && cal.includes('class="cd ph3" data-day="2026-12-24"') && cal.includes(">+51</button>") && cal.includes('class="cd ph3" data-day="2026-12-25"') && cal.includes(">+48</button>"));
    ok("calendar: empty days disabled with middot", cal.includes('class="cd z" data-day="2026-12-26" disabled>·</button>') && cal.includes('class="cd z" data-day="2026-12-27" disabled>·</button>'));
    ok("calendar: week totals", cal.includes('<div class="ct sg-n">-$10</div>') && cal.includes('<div class="ct sg-p">+$50</div>') && cal.includes('<div class="ct sg-p">+$55</div>') && cal.includes('<div class="ct sg-p">+$119</div>'));
    ok("calendar: day title has count + exact P&L", cal.includes('title="Thu 24 Dec · 3 trades · +$51.00"') && cal.includes('title="Mon 30 Nov · 1 trade · +$14.50"'));
    ok("calendar: note text", els.calNote.textContent === "Green = plus · red = minus · tap a day for its trades");
    ok("day list: hidden before a tap", els.dayList.style.display === "none" && els.dayList.innerHTML === "");

    const og = els.openGrid.innerHTML;
    ok("open: 4 tiles (symbol, side, lots, P&L, heat class)", (og.match(/class="otile /g) || []).length === 4 && els.openRight.textContent === "4 open · +$24");
    ok("open: XAUUSD tile +$36.40 (green)", og.includes('<div class="otile pos"><div class="ot-top"><b>XAUUSD</b><span class="sb buy">BUY</span></div><div class="ot-bot"><span class="l">0.20 lots</span><span class="p sg-p">+$36.40</span></div></div>'));
    ok("open: GBPUSD tile -$18.60 (red)", og.includes('<div class="otile neg"><div class="ot-top"><b>GBPUSD</b><span class="sb sell">SELL</span></div><div class="ot-bot"><span class="l">0.30 lots</span><span class="p sg-n">-$18.60</span></div></div>'));
    ok("open: NSDQ +$12.80 and EURUSD -$6.20", og.includes("<b>NSDQ</b>") && og.includes("+$12.80") && og.includes("<b>EURUSD</b>") && og.includes("-$6.20"));

    const ex = els.expoRows.innerHTML;
    eq("expo: 4 rows sorted by |lots| then name", (ex.match(/class="er"/g) || []).length, 4);
    const exText = ex.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    eq("expo: USD -0.40 / EUR +0.40 / GBP -0.30 / XAU +0.20 (order EUR, USD, GBP, XAU)", exText, "EUR +0.40 USD -0.40 GBP -0.30 XAU +0.20");
    ok("expo: bars (long green right, short blue left) + widths", ex.includes('<i class="eb l" style="width:50.0%"></i>') && ex.includes('<i class="eb s" style="width:50.0%"></i>') && ex.includes('<i class="eb s" style="width:37.5%"></i>') && ex.includes('<i class="eb l" style="width:25.0%"></i>') && ex.includes('<span class="ev s">-0.40</span>') && ex.includes('<span class="ev l">+0.40</span>'));

    eq("journal: line text", els.journalLine.textContent, "12 trades · 7 W / 5 L · win 58% · avg R +0.42");
    ok("banner: hidden on a good load", els.banner.style.display === "none");

    // 2b. tap a day
    const click = (day, disabled) => els.calGrid.handlers.click({ target: { closest: () => ({ disabled: !!disabled, getAttribute: () => day }) } });
    click("2026-12-24", false);
    const dl = els.dayList.innerHTML;
    ok("tap: Thu 24 Dec list opens with 3 trades and day total +$51", els.dayList.style.display === "block" && dl.includes("<b>Thu 24 Dec</b>") && dl.includes("<span>3 trades · +$51</span>") && (dl.match(/class="dl-r"/g) || []).length === 3);
    ok("tap: rows newest first (NSDQ 15:30 +$51, DOW 11:10 +$7, XAUUSD 09:05 -$7)", dl.indexOf("NSDQ") < dl.indexOf("DOW") && dl.indexOf("DOW") < dl.indexOf("XAUUSD") && dl.includes('<span class="t">15:30</span><span class="s">NSDQ</span><span class="sb sell">SELL</span><span class="l">0.10</span><span class="p sg-p">+$51</span>') && dl.includes('<span class="t">09:05</span><span class="s">XAUUSD</span><span class="sb sell">SELL</span><span class="l">0.10</span><span class="p sg-n">-$7</span>') && dl.includes('<span class="t">11:10</span><span class="s">DOW</span><span class="sb buy">BUY</span><span class="l">0.10</span><span class="p sg-p">+$7</span>'));
    ok("tap: selected day outlined in the grid", els.calGrid.innerHTML.includes('class="cd ph3 on" data-day="2026-12-24"'));
    click("2026-12-24", false);
    ok("tap: same day again closes the list", els.dayList.style.display === "none" && els.dayList.innerHTML === "" && !els.calGrid.innerHTML.includes("cd ph3 on"));
    click("2026-12-26", true);
    ok("tap: disabled empty day does nothing", els.dayList.style.display === "none");
    click("2026-12-01", false);
    ok("tap: Tue 1 Dec -> 1 trade, -$31", els.dayList.innerHTML.includes("<b>Tue 1 Dec</b>") && els.dayList.innerHTML.includes("<span>1 trade · -$31</span>"));

    // refresh keeps the open day list
    timers[0]();
    await tick();
    ok("refresh: 15 s reload keeps the open day list", els.dayList.style.display === "block" && els.dayList.innerHTML.includes("<b>Tue 1 Dec</b>") && els.calGrid.innerHTML.includes('class="cd nh2 on" data-day="2026-12-01"'));
  }

  // 2c. ET week boundary + DST (summer trade times)
  {
    const summerNow = edt(2026, 7, 8, 12, 0); // Wed 8 Jul 2026, 12:00 ET
    const closed = [
      tr(Math.floor(Date.UTC(2026, 6, 6, 3, 30) / 1000), "EURUSD", "BUY", 0.10, 100.00), // Sun 5 Jul 23:30 EDT -> week 29 Jun
      tr(Math.floor(Date.UTC(2026, 6, 6, 4, 30) / 1000), "EURUSD", "BUY", 0.10, 40.00), // Mon 6 Jul 00:30 EDT -> week 6 Jul
    ];
    const { els } = setup(tok(tpView({ now: summerNow, closed, open: [], openCount: 0, openPnl: 0, balance: null, equity: null, linked: false, accounts: [] })), jok(JOURNAL));
    await tick();
    const cal = els.calGrid.innerHTML;
    ok("DST: Sun 5 Jul 23:30 ET lands on 2026-07-05 (+$100); Mon 6 Jul 00:30 ET on 2026-07-06 (+$40)", cal.includes('data-day="2026-07-05"') && cal.includes(">+100</button>") && cal.includes('data-day="2026-07-06"') && cal.includes(">+40</button>"));
    ok("DST: week rows 15 Jun, 22 Jun, 29 Jun, 6 Jul (current)", cal.includes('<div class="cw">15 Jun</div>') && cal.includes('<div class="cw">22 Jun</div>') && cal.includes('<div class="cw">29 Jun</div>') && cal.includes('<div class="cw cur">6 Jul</div>'));
    ok("DST: week totals: 29 Jun +$100, 6 Jul +$40", cal.includes('<div class="ct sg-p">+$100</div>') && cal.includes('<div class="ct sg-p">+$40</div>') && cal.includes('<div class="ct sg-z">$0</div>'));
    ok("summer tiles: This week +$40, 1 trades; Open P&L $0", els.tiles.innerHTML.includes('class="tval sg-p">+$40<') && els.tiles.innerHTML.includes(">1 trade<") && els.tiles.innerHTML.includes('class="tval sg-z">$0<'));
  }

  // 2d. exposure rule cases (BTC, index, 6-letter junk, cancelling EUR rows)
  {
    const open = [
      { sym: "BTCUSD", side: "BUY", lots: 0.05, pnl: 2.00 },
      { sym: "NSDQ", side: "SELL", lots: 0.10, pnl: 1.00 },
      { sym: "US500", side: "BUY", lots: 0.25, pnl: 3.00 },
      { sym: "EURUSD", side: "SELL", lots: 0.20, pnl: 0 },
      { sym: "EURUSD", side: "BUY", lots: 0.20, pnl: 0 },
    ];
    const { els } = setup(tok(tpView({ open, openCount: 5, openPnl: 6.00 })), jok(JOURNAL));
    await tick();
    const ex = els.expoRows.innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    eq("expo rules: BTC own row, NSDQ + US500 in USD, EUR cancels out", ex, "USD +0.10 BTC +0.05");
    ok("expo rules: zero P&L tile is neutral", els.openGrid.innerHTML.includes('<div class="otile zero">') && els.openRight.textContent === "5 open · +$6");
  }

  // 2e. empty states (no account linked, no trades, no journal)
  {
    const empty = tpView({ linked: false, activeAccountId: null, accounts: [], balance: null, equity: null, currency: "", open: [], openCount: 0, openPnl: 0, closed: [], stats: { wins: 0, losses: 0, flats: 0, net: 0, count: 0 }, auto: { everySec: 600, lastAt: 0, lastOk: null, lastErr: null, calls: 0 } });
    const { els } = setup(tok(empty), jok({ ok: true, trades: [], stats: { total: 0, open: 0, win: 0, loss: 0, be: 0, cancelled: 0, closed: 0, winRate: null, pips: 0, pipsCount: 0, avgR: null, rCount: 0 }, scanChoices: [] }));
    await tick();
    const tiles = els.tiles.innerHTML;
    ok("empty: tiles —, No account linked yet, $0, $0 open, $0 0 trades", tiles.includes(">—<") && tiles.includes("No account linked yet") && tiles.includes('class="tval sg-z">$0<') && tiles.includes(">0 open<") && tiles.includes("0 trades"));
    ok("empty: account chip + sync text", els.acctChip.innerHTML.includes("No account linked yet") && els.syncTag.textContent === "Not synced yet" && els.syncTag.className === "live off");
    const cal = els.calGrid.innerHTML;
    ok("empty: 28 disabled middot cells, week totals $0", (cal.match(/disabled>·<\/button>/g) || []).length === 28 && (cal.match(/<div class="ct sg-z">\$0<\/div>/g) || []).length === 4);
    eq("empty: calendar note", els.calNote.textContent, "No closed trades yet. Closed E8 orders show here on their own.");
    ok("empty: open card + exposure card lines", els.openGrid.innerHTML.includes("No open trades now.") && els.openGrid.className === "ogrid none" && els.expoRows.innerHTML.includes("No open trades now.") && els.openRight.textContent === "0 open · $0");
    eq("empty: journal line", els.journalLine.textContent, "No journal trades yet.");
  }

  // 2f. journal variants: open-only journal, null win rate / avg R, failed fetch
  {
    let jmode = "openonly";
    const jf = () => jmode === "fail" ? Promise.reject(new Error("no pattern route")) : Promise.resolve({ json: () => Promise.resolve(jmode === "openonly" ? { ok: true, stats: { total: 2, open: 2, win: 0, loss: 0, winRate: null, avgR: null } } : { ok: false, error: "nope" }) });
    const { els } = setup(tok(tpView()), jf);
    await tick();
    eq("journal: open-only stats -> 2 trades only", els.journalLine.textContent, "2 trades");
    jmode = "fail";
    const { els: els2 } = setup(tok(tpView()), jf);
    await tick();
    eq("journal: failed fetch -> Journal not loaded.", els2.journalLine.textContent, "Journal not loaded.");
    ok("journal: failed fetch does not block the rest", els2.tiles.innerHTML.includes("$199,125") && els2.calGrid.innerHTML.includes("+51") && els2.banner.style.display === "none");
    jmode = "notok";
    const { els: els3 } = setup(tok(tpView()), jf);
    await tick();
    eq("journal: ok:false reply -> Journal not loaded.", els3.journalLine.textContent, "Journal not loaded.");
  }

  // 2g. trade-plan load error: banner, keep last good data, clear on a good load
  {
    let mode = "err";
    const { els, timers } = setup(
      () => mode === "err" ? Promise.reject(new Error("boom")) : mode === "err2" ? Promise.reject(new Error("down")) : Promise.resolve({ json: () => Promise.resolve(tpView()) }),
      jok(JOURNAL)
    );
    await tick();
    ok("error: banner shows the load failure", els.banner.style.display === "block" && els.banner.textContent === "Cannot load the portfolio: boom");
    ok("error: tiles stay empty until a good load (static page shows Loading...)", els.tiles.innerHTML === "" && pg.includes('<div class="tval">—</div><div class="tsub">Loading...</div>'));
    mode = "ok";
    timers[0]();
    await tick();
    ok("error: next good load clears the banner and fills the page", els.banner.style.display === "none" && els.banner.textContent === "" && els.tiles.innerHTML.includes("$199,125"));
    mode = "err2";
    timers[0]();
    await tick();
    ok("error: a later failure keeps the last good data", els.banner.style.display === "block" && els.banner.textContent === "Cannot load the portfolio: down" && els.tiles.innerHTML.includes("$199,125") && els.calGrid.innerHTML.includes("+51"));
  }

  // 2h. account + sync edge cases: breached account gray, sync failed, old sync, zero-whole-week
  {
    const v = tpView({
      accounts: [{ id: "x", name: "SIM-OLD", status: "BREACHED", selected: true }],
      auto: { everySec: 600, lastAt: NOW - 600, lastOk: false, lastErr: "E8 down", calls: 4 },
    });
    const { els } = setup(tok(v), jok(JOURNAL));
    await tick();
    ok("sync: failed sync text + error class", els.syncTag.textContent === "Sync failed: E8 down" && els.syncTag.className === "live err");
    ok("account: non-ACTIVE status pill gray", els.acctChip.innerHTML.includes("SIM-OLD") && els.acctChip.innerHTML.includes('<span class="ast gray">BREACHED</span>') && !els.acctChip.innerHTML.includes("achip live"));
    const v2 = tpView({ auto: { everySec: 600, lastAt: NOW - 7200, lastOk: true, lastErr: null, calls: 4 } });
    const { els: e2 } = setup(tok(v2), jok(JOURNAL));
    await tick();
    eq("sync: old sync shows hours", e2.syncTag.textContent, "Synced 2 h ago");
    const v3 = tpView({ currency: "EUR", balance: 1000, equity: 1000 });
    const { els: e3 } = setup(tok(v3), jok(JOURNAL));
    await tick();
    ok("currency: EUR balance uses the euro sign", e3.tiles.innerHTML.includes(">€1,000<") && e3.tiles.innerHTML.includes("Equity €1,000"));
  }
} finally {
  globalThis.fetch = realFetch;
  globalThis.setInterval = realSetInterval;
  if (hadDoc) globalThis.document = undefined; else delete globalThis.document;
}

if (failed) {
  console.log("FAILED: " + failed);
  process.exit(1);
}
console.log("all portfolio tests passed");
