// Trade Portfolio Dashboard page (/portfolio) — item 16, Option B (calendar
// heatmap). Page HTML/CSS/JS only: the data comes from two existing read-only
// GET APIs, /api/trade-plan (E8 sync: balance, open positions, closed orders)
// and /api/pattern/trades (manual journal stats). No new server data, no new
// KV key, no new E8 calls, no orders, no close buttons.
//
// Layout: 3 tiles (Balance, Open P&L, This week), Closed P&L calendar
// (last 4 ET weeks, Mon-Sun columns, week total right, tap a day for its
// trades), Open trades heatmap tiles, Currency exposure bars (lots per
// currency from the open trades), Trade journal line + link to /pattern.
// Design: docs/superpowers/specs/2026-12-27-trade-portfolio-dashboard-design.md
// Not financial advice.

import { THEME_CSS, shellTop, SHELL_JS, stepChip, helpBtn, infoBtn, infoPanel } from "./ui_theme.mjs";

export const PORTFOLIO_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Portfolio</title>
<style>
${THEME_CSS}
  /* Portfolio page: 3 compact tiles, calendar heatmap, open heat tiles,
     exposure bars, journal line. Accent comes from THEME_CSS (portfolio). */
  .acctrow { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:10px; }
  .acctrow .live { font-size:11px; padding:5px 9px; }
  .achip { display:inline-flex; align-items:center; gap:6px; background:#221C3A; border:1px solid var(--line); border-radius:999px; padding:4px 9px 4px 8px; font-size:11px; font-weight:700; }
  .achip .dot { width:7px; height:7px; border-radius:50%; background:var(--dim2); flex:none; }
  .achip.live .dot { background:var(--good); }
  .achip .ast { font-size:9px; font-weight:800; padding:2px 6px; border-radius:999px; background:#103C30; color:#6EE7B7; }
  .achip .ast.gray { background:#2A2440; color:var(--dim); }
  .live.off::before { display:none; }
  .live.err { color:#FF8FA3; }
  .live.err::before { background:var(--bad); box-shadow:0 0 8px var(--bad); }
  .banner { border-radius:14px; padding:9px 12px; margin:0 0 10px; font-size:12.5px; border:1px solid var(--line); background:var(--card); }
  .banner.err { background:#3B1226; border-color:#7F1D3D; color:#FFC9D6; }
  .muted { color:var(--dim); font-size:12px; }
  .sg-p { color:#6EE7B7; }
  .sg-n { color:#FF8FA3; }
  .sg-z { color:var(--dim2); }
  .tile .tval.sg-p, .tile .tval.sg-n { font-weight:800; }

  /* 3 tiles in one row (compact) */
  .tiles.pt3 { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin:0 0 10px; }
  .tiles.pt3 .tile { min-height:66px; padding:9px 10px; display:block; border-radius:14px; align-items:stretch; }
  .tiles.pt3 .tval { font-size:17px; line-height:1.25; margin-top:2px; }
  .tiles.pt3 .tlab { font-size:8.8px; letter-spacing:.4px; }
  .tiles.pt3 .tsub { font-size:9.5px; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

  /* cards */
  .pcard { padding:12px 14px; margin-top:10px; }
  .phead { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
  .phead b { font-size:13.5px; font-weight:800; display:inline-flex; align-items:center; }
  .phead .ibtn { margin-left:5px; }
  .pright { color:var(--dim); font-size:11px; white-space:nowrap; display:inline-flex; align-items:center; gap:8px; }
  .psub { color:var(--dim); font-size:11.5px; margin-top:2px; }
  .pnote { color:var(--dim2); font-size:11px; margin-top:8px; }

  /* closed P&L calendar */
  .cal { display:grid; grid-template-columns:38px repeat(7,minmax(0,1fr)) 46px; gap:4px 3px; align-items:center; margin-top:10px; }
  .ch { font-size:8px; font-weight:800; letter-spacing:.3px; color:var(--dim); text-align:center; }
  .ch.wk { text-align:right; }
  .cw { font-size:10.5px; font-weight:700; color:var(--txt); white-space:nowrap; font-variant-numeric:tabular-nums; }
  .cw.cur { color:var(--a2); }
  .cd { appearance:none; -webkit-appearance:none; padding:0; margin:0; border:1px solid transparent; border-radius:7px; height:30px; min-width:0; width:100%; font-family:inherit; font-size:10.5px; font-weight:800; font-variant-numeric:tabular-nums; cursor:pointer; line-height:1; }
  .cd:disabled { cursor:default; opacity:1; }
  .cd.z { background:var(--card2); color:var(--dim2); border:1px solid var(--line2); font-weight:400; }
  .cd.ph1 { background:#0F2A24; color:#6ED2B4; }
  .cd.ph2 { background:#0F342A; color:#78E1BE; }
  .cd.ph3 { background:#104836; color:#96F0CD; }
  .cd.ph4 { background:#105C42; color:#BEFFE2; }
  .cd.nh1 { background:#2E111E; color:#F096A8; }
  .cd.nh2 { background:#3C1324; color:#FAA0B2; }
  .cd.nh3 { background:#52162A; color:#FFB4C3; }
  .cd.nh4 { background:#681A30; color:#FFC8D4; }
  .cd.on { outline:2px solid var(--a2); outline-offset:1px; }
  .ct { font-size:11px; font-weight:800; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
  @media (max-width: 370px) {
    .cal { grid-template-columns:34px repeat(7,minmax(0,1fr)) 42px; gap:4px 2px; }
    .cd { font-size:9.6px; height:28px; }
    .cw { font-size:9.8px; }
    .ct { font-size:10px; }
  }
  .dlist { margin-top:10px; border-top:1px solid var(--line2); padding-top:8px; }
  .dl-h { display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:2px; }
  .dl-h b { font-size:12px; font-weight:800; }
  .dl-h span { font-size:11px; color:var(--dim); white-space:nowrap; }
  .dl-r { display:grid; grid-template-columns:36px minmax(0,1fr) 42px 34px 52px; gap:6px; align-items:center; padding:5px 0; border-top:1px solid var(--line2); font-size:12px; font-variant-numeric:tabular-nums; }
  .dl-r .t { color:var(--dim); font-size:11px; }
  .dl-r .s { font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .dl-r .l { color:var(--dim); font-size:11px; text-align:right; }
  .dl-r .p { font-weight:800; text-align:right; white-space:nowrap; }
  .sb { display:inline-block; font-size:8.6px; font-weight:800; text-align:center; padding:1px 0; border-radius:999px; line-height:1.35; }
  .sb.buy { background:#0F343E; color:#A5F3FC; border:1px solid #228CAA; }
  .sb.sell { background:#3E1524; color:#FECDD3; border:1px solid #AA3C5A; }

  /* open trades heatmap */
  .ogrid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:10px; }
  @media (min-width: 720px) { .ogrid { grid-template-columns:repeat(4,minmax(0,1fr)); } }
  .ogrid.none { grid-template-columns:1fr; }
  .otile { border-radius:12px; padding:9px 10px; background:var(--card2); border:1px solid var(--line2); min-width:0; }
  .otile.pos { background:#10342C; border-color:#1E6450; }
  .otile.neg { background:#381425; border-color:#6E203A; }
  .ot-top { display:flex; align-items:center; justify-content:space-between; gap:6px; }
  .ot-top b { font-size:12.5px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .ot-bot { display:flex; align-items:baseline; justify-content:space-between; gap:6px; margin-top:10px; }
  .otile .l { color:var(--dim); font-size:10.5px; white-space:nowrap; }
  .otile .p { font-size:13px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; }

  /* currency exposure */
  .erows { margin-top:8px; }
  .er { display:grid; grid-template-columns:44px minmax(0,1fr) 54px; gap:8px; align-items:center; padding:4px 0; }
  .en { font-size:12px; font-weight:800; }
  .et { position:relative; height:8px; border-radius:999px; background:var(--card2); border:1px solid var(--line2); }
  .ec { position:absolute; left:50%; top:-3px; bottom:-3px; width:1px; background:var(--line); }
  .eb { position:absolute; top:0; bottom:0; border-radius:999px; min-width:3px; }
  .eb.l { left:50%; background:#34D399; }
  .eb.s { right:50%; background:#60A5FA; }
  .ev { font-size:11.5px; font-weight:800; text-align:right; font-variant-numeric:tabular-nums; }
  .ev.l { color:#6EE7B7; }
  .ev.s { color:#93C5FD; }
  .leg { display:inline-flex; align-items:center; gap:4px; font-size:10px; color:var(--dim); }
  .leg i { display:inline-block; width:8px; height:6px; border-radius:2px; }
  .leg .lg { background:#34D399; }
  .leg .ls { background:#60A5FA; }

  /* journal */
  .plink { display:inline-flex; align-items:center; gap:2px; color:var(--a2); font-size:11.5px; font-weight:800; text-decoration:none; white-space:nowrap; }
  .plink svg { width:14px; height:14px; display:block; }
  .jline { font-size:12.5px; margin-top:6px; font-variant-numeric:tabular-nums; }
</style>
</head>
<body data-page="portfolio">
<div class="shell">${shellTop("portfolio")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("portfolio")}
      <h1>Portfolio</h1>
      <div class="sub">Closed P&amp;L, open trades and currency exposure. Read only from your E8 account.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <a class="btn small ghost" href="/api/trade-plan">JSON</a>
    </div>
  </div>

  <div class="acctrow"><span id="acctChip"></span><span id="syncTag" class="live">Loading...</span></div>
  <div id="banner" class="banner err" style="display:none"></div>

  <div class="tiles pt3" id="tiles">
    <div class="tile"><div class="tl"><div class="tlab">Balance</div><div class="tval">—</div><div class="tsub">Loading...</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Open P&amp;L</div><div class="tval">—</div><div class="tsub">Loading...</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">This week</div><div class="tval">—</div><div class="tsub">Loading...</div></div></div>
  </div>

  <div class="card pcard" id="calCard">
    <div class="phead"><b>Closed P&amp;L calendar ${infoBtn("cal", "Closed P&L calendar")}</b><span class="pright">in $ · E8 closed orders</span></div>
    <div class="psub">Last 4 weeks · Mon-Sun ET · whole dollars</div>
    <div class="cal" id="calGrid"></div>
    <div class="pnote" id="calNote">Green = plus · red = minus · tap a day for its trades</div>
    <div class="dlist" id="dayList" style="display:none"></div>
  </div>

  <div class="card pcard" id="openCard">
    <div class="phead"><b>Open trades heatmap ${infoBtn("open", "Open trades heatmap")}</b><span class="pright" id="openRight">Loading...</span></div>
    <div class="ogrid" id="openGrid"><div class="muted">Loading...</div></div>
  </div>

  <div class="card pcard" id="expoCard">
    <div class="phead"><b>Currency exposure ${infoBtn("expo", "Currency exposure")}</b><span class="pright"><span class="leg"><i class="lg"></i>long</span><span class="leg"><i class="ls"></i>short</span></span></div>
    <div class="erows" id="expoRows"><div class="muted">Loading...</div></div>
    <div class="pnote">Open trades only. Lots, from the pair name.</div>
  </div>

  <div class="card pcard" id="journalCard">
    <div class="phead"><b>Trade journal ${infoBtn("journal", "Trade journal")}</b></div>
    <div class="jline muted" id="journalLine">Loading journal...</div>
    <div class="pnote">Manual log (saved trade journal).</div>
  </div>

  <div class="foot">Read only. No orders. Not financial advice.<br>Data: E8 sync + trade journal API.</div>

  ${infoPanel("what", "What this means", "<ul><li><b>Calendar:</b> closed trades from your E8 account, grouped by the day they closed in New York time (ET). Each row is one week, Monday to Sunday. Green = profit, red = loss, deeper = bigger. Tap a day to see its trades.</li><li><b>Open trades heatmap:</b> trades open now. The tile colour and the number show the open profit or loss. E8 gives no entry price, so there is no drawdown mark.</li><li><b>Currency exposure:</b> open lots per currency, from the symbol name (EURUSD BUY 0.40 = EUR +0.40 and USD -0.40). Gold, silver and crypto get own rows; indices count in USD. Open trades only.</li><li><b>Trade journal:</b> the manual log on /pattern.</li><li>The page reads the same E8 sync as Trade Plan. It sends no orders. Data is read only.</li></ul>")}
  ${infoPanel("cal", "Closed P&L calendar", "<ul><li>One cell per day, in New York time (ET).</li><li>Row = week, Monday to Sunday ET. The last row is this week.</li><li>Number = net closed profit or loss in whole dollars. Green = plus, red = minus. Deeper colour = bigger amount.</li><li>Tap a day with a number to list its closed trades. Tap it again to close the list.</li></ul>")}
  ${infoPanel("open", "Open trades heatmap", "<ul><li>One tile for each open trade: symbol, side (BUY or SELL), lots and the open profit or loss in dollars.</li><li>Green tile = profit now, red tile = loss now.</li><li>The E8 feed has no entry price, so the page shows open P&amp;L only.</li></ul>")}
  ${infoPanel("expo", "Currency exposure", "<ul><li>Lots per currency from the open trades only.</li><li>BUY EURUSD 0.40 adds EUR +0.40 and USD -0.40. SELL does the opposite.</li><li>XAU, XAG, BTC and ETH get own rows; indices (NSDQ, SP, DOW, DAX) count in USD.</li><li>Green bar right = long, blue bar left = short.</li></ul>")}
  ${infoPanel("journal", "Trade journal", "<ul><li>Your manual trade log on /pattern: total trades, wins and losses, win rate and average R.</li><li>Tap <b>Open /pattern</b> to see or edit the journal.</li></ul>")}
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var ET = "America/New_York";
  var CUR = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNH", "MXN", "ZAR", "TRY", "SEK", "NOK", "PLN", "HUF", "CZK", "SGD", "HKD"];
  var SPECIAL = ["XAU", "XAG", "XPT", "XPD", "BTC", "ETH"];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WDS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  var V = null, J = null, jTried = false, selDay = "", loading = false;
  var fmtDay = null, fmtHM = null;
  try { fmtDay = new Intl.DateTimeFormat("en-US", { timeZone: ET, year: "numeric", month: "2-digit", day: "2-digit" }); } catch (e) { fmtDay = null; }
  try { fmtHM = new Intl.DateTimeFormat("en-US", { timeZone: ET, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); } catch (e) { fmtHM = null; }

  // ---------- ET day keys (key arithmetic in UTC on the key date) ----------
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function etParts(sec) {
    var o = { y: 1970, m: 1, d: 1 };
    if (!sec) return o;
    if (!fmtDay) { var dt = new Date(sec * 1000); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; }
    try {
      var ps = fmtDay.formatToParts(new Date(sec * 1000));
      for (var i = 0; i < ps.length; i++) {
        if (ps[i].type === "year") o.y = Number(ps[i].value);
        else if (ps[i].type === "month") o.m = Number(ps[i].value);
        else if (ps[i].type === "day") o.d = Number(ps[i].value);
      }
    } catch (e) {}
    return o;
  }
  function dayKey(sec) { var p = etParts(sec); return p.y + "-" + pad2(p.m) + "-" + pad2(p.d); }
  function keyMs(k) { var a = String(k).split("-"); return Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2])); }
  function msKey(ms) { var dt = new Date(ms); return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate()); }
  function addDays(k, n) { return msKey(keyMs(k) + n * 86400000); }
  function weekStartKey(k) { var wd = new Date(keyMs(k)).getUTCDay(); return addDays(k, -((wd + 6) % 7)); }
  function dayLabel(k) { var dt = new Date(keyMs(k)); return dt.getUTCDate() + " " + MON[dt.getUTCMonth()]; }
  function dayTitle(k) { var dt = new Date(keyMs(k)); return WDS[dt.getUTCDay()] + " " + dt.getUTCDate() + " " + MON[dt.getUTCMonth()]; }
  function hm(sec) {
    if (!sec) return "--:--";
    if (!fmtHM) { var d = new Date(sec * 1000); return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes()); }
    try {
      var ps = fmtHM.formatToParts(new Date(sec * 1000)), h = "00", m = "00";
      for (var i = 0; i < ps.length; i++) { if (ps[i].type === "hour") h = ps[i].value; else if (ps[i].type === "minute") m = ps[i].value; }
      return h + ":" + m;
    } catch (e) { return "--:--"; }
  }

  // ---------- number text ----------
  function whole(v) { var n = Number(v); if (!isFinite(n)) return 0; return n < 0 ? -Math.round(-n) : Math.round(n); }
  function curSym(c) { return c === "USD" || !c ? "$" : c === "EUR" ? "€" : c === "GBP" ? "£" : String(c) + " "; }
  function money(v, c) { if (v === null || v === undefined || !isFinite(Number(v))) return "—"; var n = whole(v); return (n < 0 ? "-" : "") + curSym(c) + Math.abs(n).toLocaleString("en-US"); }
  function signedMoney(v, c) { if (v === null || v === undefined || !isFinite(Number(v))) return "—"; var n = whole(v); return (n > 0 ? "+" : n < 0 ? "-" : "") + curSym(c) + Math.abs(n).toLocaleString("en-US"); }
  function signedCents(v) { if (v === null || v === undefined || !isFinite(Number(v))) return "—"; var n = Number(v); return (n > 0 ? "+" : n < 0 ? "-" : "") + "$" + Math.abs(n).toFixed(2); }
  function lotsTxt(v) { if (v === null || v === undefined || !isFinite(Number(v))) return "—"; return Number(v).toFixed(2); }
  function sgCls(v) { var n = whole(v); return n > 0 ? "sg-p" : n < 0 ? "sg-n" : "sg-z"; }

  // ---------- closed P&L calendar (4 ET weeks, Mon..Sun) ----------
  function calRows() {
    var closed = (V && V.closed) || [];
    var byDay = {};
    for (var i = 0; i < closed.length; i++) {
      var c = closed[i];
      if (!c || !c.at) continue;
      var k = dayKey(c.at);
      if (!byDay[k]) byDay[k] = [];
      byDay[k].push(c);
    }
    var now = V && V.now ? V.now : Math.floor(Date.now() / 1000);
    var curKey = weekStartKey(dayKey(now));
    var rows = [];
    for (var r = 3; r >= 0; r--) {
      var wk = addDays(curKey, -7 * r);
      var days = [], tot = 0, cnt = 0;
      for (var d = 0; d < 7; d++) {
        var dk = addDays(wk, d);
        var list = byDay[dk] || [];
        var net = 0;
        for (var j = 0; j < list.length; j++) net += Number(list[j].pnl) || 0;
        net = Math.round(net * 100) / 100;
        tot += net; cnt += list.length;
        days.push({ key: dk, n: list.length, net: net, list: list });
      }
      rows.push({ key: wk, label: dayLabel(wk), days: days, total: Math.round(tot * 100) / 100, count: cnt, cur: wk === curKey });
    }
    return rows;
  }
  function heatCls(v) {
    var n = whole(v);
    if (n === 0) return "z";
    var a = Math.abs(Number(v));
    var lv = a >= 100 ? 4 : a >= 40 ? 3 : a >= 20 ? 2 : 1;
    return (n > 0 ? "ph" : "nh") + lv;
  }
  function cellTxt(v, has) {
    if (!has) return "·";
    var n = whole(v);
    if (n === 0) return "0";
    var a = Math.abs(n);
    var body = a >= 1000 ? (a / 1000).toFixed(1) + "k" : String(a);
    return (n > 0 ? "+" : "-") + body;
  }

  function ptile(label, value, sub, cls) {
    return '<div class="tile"><div class="tl"><div class="tlab">' + esc(label) + '</div><div class="tval ' + (cls || "") + '">' + esc(value) + '</div><div class="tsub">' + esc(sub) + '</div></div></div>';
  }
  function renderTiles() {
    var cur = (V && V.currency) || "USD";
    var bal = V ? V.balance : null;
    var hasBal = bal !== null && bal !== undefined && isFinite(Number(bal));
    var balTxt = hasBal ? money(bal, cur) : "—";
    var balSub = hasBal ? "Equity " + money(V.equity, cur) : "No account linked yet";
    var op = V ? Number(V.openPnl) || 0 : 0;
    var oc = V ? Number(V.openCount) || 0 : 0;
    var rows = calRows();
    var last = rows[rows.length - 1];
    var wt = last ? last.total : 0, wc = last ? last.count : 0;
    $("tiles").innerHTML =
      ptile("Balance", balTxt, balSub, "") +
      ptile("Open P&L", signedMoney(op, cur), oc + " open", sgCls(op)) +
      ptile("This week", signedMoney(wt, cur), wc + (wc === 1 ? " trade" : " trades"), sgCls(wt));
  }

  function renderDayList(rows) {
    var box = $("dayList");
    if (!selDay) { box.style.display = "none"; box.innerHTML = ""; return; }
    var day = null;
    for (var r = 0; r < (rows || []).length && !day; r++) {
      for (var d = 0; d < 7; d++) if (rows[r].days[d].key === selDay) { day = rows[r].days[d]; break; }
    }
    if (!day || !day.n) { selDay = ""; box.style.display = "none"; box.innerHTML = ""; return; }
    var cur = (V && V.currency) || "USD";
    var list = day.list.slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    var h = '<div class="dl-h"><b>' + esc(dayTitle(day.key)) + '</b><span>' + day.n + (day.n === 1 ? " trade" : " trades") + ' · ' + esc(signedMoney(day.net, cur)) + '</span></div>';
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var side = String(t.side || "").toUpperCase();
      var sb = side === "BUY" || side === "SELL" ? '<span class="sb ' + side.toLowerCase() + '">' + side + '</span>' : '<span></span>';
      var pnl = Number(t.pnl) || 0;
      h += '<div class="dl-r"><span class="t">' + esc(hm(t.at)) + '</span><span class="s">' + esc(t.sym || "?") + '</span>' + sb + '<span class="l">' + lotsTxt(t.lots) + '</span><span class="p ' + sgCls(pnl) + '">' + esc(signedMoney(pnl, cur)) + '</span></div>';
    }
    box.innerHTML = h;
    box.style.display = "block";
  }

  function renderCalendar() {
    var rows = calRows();
    var cur = (V && V.currency) || "USD";
    var found = null;
    for (var r = 0; r < rows.length && !found; r++) {
      for (var d = 0; d < 7; d++) if (rows[r].days[d].key === selDay) { found = rows[r].days[d]; break; }
    }
    if (!found || !found.n) selDay = "";
    var h = '<div class="ch"></div>';
    for (var i = 0; i < 7; i++) h += '<div class="ch">' + DOW[(i + 1) % 7] + '</div>';
    h += '<div class="ch wk">WEEK</div>';
    var totalCount = 0;
    for (var w = 0; w < rows.length; w++) {
      var row = rows[w];
      totalCount += row.count;
      h += '<div class="cw' + (row.cur ? " cur" : "") + '">' + esc(row.label) + '</div>';
      for (var k = 0; k < 7; k++) {
        var day = row.days[k];
        var cls = "cd " + (day.n ? heatCls(day.net) : "z") + (selDay === day.key ? " on" : "");
        var title = day.n ? (dayTitle(day.key) + " · " + day.n + (day.n === 1 ? " trade" : " trades") + " · " + signedCents(day.net)) : "";
        h += '<button type="button" class="' + cls + '" data-day="' + day.key + '"' + (day.n ? ' title="' + esc(title) + '"' : " disabled") + '>' + esc(cellTxt(day.net, day.n > 0)) + '</button>';
      }
      h += '<div class="ct ' + sgCls(row.total) + '">' + esc(signedMoney(row.total, cur)) + '</div>';
    }
    $("calGrid").innerHTML = h;
    $("calNote").textContent = totalCount ? "Green = plus · red = minus · tap a day for its trades" : "No closed trades yet. Closed E8 orders show here on their own.";
    renderDayList(rows);
  }

  // ---------- open trades heatmap ----------
  function renderOpen() {
    var cur = (V && V.currency) || "USD";
    var list = (V && V.open) || [];
    var oc = V && V.openCount !== undefined ? Number(V.openCount) || 0 : list.length;
    var op = V ? Number(V.openPnl) || 0 : 0;
    $("openRight").textContent = oc + " open · " + signedMoney(op, cur);
    var grid = $("openGrid");
    if (!list.length) { grid.className = "ogrid none"; grid.innerHTML = '<div class="muted">No open trades now.</div>'; return; }
    var h = "";
    for (var i = 0; i < list.length; i++) {
      var p = list[i] || {};
      var pnl = Number(p.pnl) || 0;
      var side = String(p.side || "").toUpperCase();
      var cls = pnl > 0 ? "pos" : pnl < 0 ? "neg" : "zero";
      var sb = side === "BUY" || side === "SELL" ? '<span class="sb ' + side.toLowerCase() + '">' + side + '</span>' : "";
      h += '<div class="otile ' + cls + '"><div class="ot-top"><b>' + esc(p.sym || "?") + '</b>' + sb + '</div><div class="ot-bot"><span class="l">' + lotsTxt(p.lots) + ' lots</span><span class="p ' + sgCls(pnl) + '">' + esc(signedCents(pnl)) + '</span></div></div>';
    }
    grid.className = "ogrid";
    grid.innerHTML = h;
  }

  // ---------- currency exposure (lots from the open trades only) ----------
  function exposure(open) {
    var map = {};
    function add(code, v) { if (!code) return; map[code] = (map[code] || 0) + v; }
    for (var i = 0; i < (open || []).length; i++) {
      var p = open[i];
      if (!p) continue;
      var sym = String(p.sym || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      var lv = Number(p.lots);
      if (!isFinite(lv) || lv === 0) continue;
      var side = String(p.side || "").toUpperCase();
      var v = (side === "SELL" ? -1 : 1) * lv;
      var s3 = sym.slice(0, 3), r3 = sym.slice(3);
      if (SPECIAL.indexOf(s3) >= 0) {
        add(s3, v);
        if (CUR.indexOf(r3) >= 0) add(r3, -v);
      } else if (sym.length === 6 && CUR.indexOf(s3) >= 0 && CUR.indexOf(r3) >= 0) {
        add(s3, v);
        add(r3, -v);
      } else {
        add("USD", v);
      }
    }
    var out = [];
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
      var x = Math.round(map[k] * 100) / 100;
      if (Math.abs(x) >= 0.005) out.push({ cur: k, lots: x });
    }
    out.sort(function (a, b) {
      var d = Math.abs(b.lots) - Math.abs(a.lots);
      if (d !== 0) return d;
      return a.cur < b.cur ? -1 : a.cur > b.cur ? 1 : 0;
    });
    return out;
  }
  function renderExpo() {
    var rows = exposure((V && V.open) || []);
    var box = $("expoRows");
    if (!rows.length) { box.innerHTML = '<div class="muted">No open trades now.</div>'; return; }
    var mx = 0;
    for (var i = 0; i < rows.length; i++) mx = Math.max(mx, Math.abs(rows[i].lots));
    var h = "";
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j], v = r.lots, pct = mx > 0 ? Math.abs(v) / mx * 50 : 0;
      var isL = v > 0;
      h += '<div class="er"><span class="en">' + esc(r.cur) + '</span><span class="et"><i class="ec"></i><i class="eb ' + (isL ? "l" : "s") + '" style="width:' + pct.toFixed(1) + '%"></i></span><span class="ev ' + (isL ? "l" : "s") + '">' + (isL ? "+" : "-") + Math.abs(v).toFixed(2) + '</span></div>';
    }
    box.innerHTML = h;
  }

  // ---------- journal line (/api/pattern/trades) ----------
  function renderJournal() {
    var el = $("journalLine");
    if (!jTried) { el.textContent = "Loading journal..."; el.className = "jline muted"; return; }
    if (!J || !J.ok) { el.textContent = "Journal not loaded."; el.className = "jline muted"; return; }
    var st = J.stats || {};
    var total = Number(st.total) || 0;
    if (!total) { el.textContent = "No journal trades yet."; el.className = "jline muted"; return; }
    var parts = [total + (total === 1 ? " trade" : " trades")];
    var w = Number(st.win) || 0, l = Number(st.loss) || 0;
    if (w + l > 0) parts.push(w + " W / " + l + " L");
    if (st.winRate !== null && st.winRate !== undefined && isFinite(Number(st.winRate))) parts.push("win " + Math.round(Number(st.winRate) * 100) + "%");
    if (st.avgR !== null && st.avgR !== undefined && isFinite(Number(st.avgR))) {
      var ar = Number(st.avgR);
      parts.push("avg R " + (ar > 0 ? "+" : "") + ar.toFixed(2));
    }
    el.textContent = parts.join(" · ");
    el.className = "jline";
  }

  // ---------- account chip + sync text ----------
  function syncText() {
    var a = (V && V.auto) || {};
    if (a.lastErr) return { text: "Sync failed: " + String(a.lastErr).slice(0, 80), cls: "live err" };
    if (!a.lastAt) return { text: "Not synced yet", cls: "live off" };
    var now = V.now || Math.floor(Date.now() / 1000);
    var d = Math.max(0, now - a.lastAt);
    var t = d < 60 ? "Synced just now" : d < 3600 ? "Synced " + Math.round(d / 60) + " min ago" : d < 86400 ? "Synced " + Math.round(d / 3600) + " h ago" : "Synced " + dayLabel(dayKey(a.lastAt));
    return { text: t, cls: "live" };
  }
  function renderAcct() {
    var acc = null, list = (V && V.accounts) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].selected) acc = list[i];
    var chip = $("acctChip");
    if (!acc) {
      chip.innerHTML = '<span class="achip"><span class="dot"></span>No account linked yet</span>';
    } else {
      var stt = String(acc.status || "").toUpperCase();
      var live = stt === "ACTIVE";
      chip.innerHTML = '<span class="achip' + (live ? " live" : "") + '"><span class="dot"></span>' + esc(acc.name || acc.id || "Account") + (stt ? '<span class="ast' + (live ? "" : " gray") + '">' + esc(stt) + '</span>' : "") + '</span>';
    }
    var sy = syncText();
    $("syncTag").textContent = sy.text;
    $("syncTag").className = sy.cls;
  }

  function render() {
    if (!V) return;
    renderAcct();
    renderTiles();
    renderCalendar();
    renderOpen();
    renderExpo();
  }

  function banner(msg) {
    var b = $("banner");
    if (!msg) { b.style.display = "none"; b.textContent = ""; return; }
    b.textContent = msg;
    b.style.display = "block";
  }

  function load() {
    if (loading) return;
    loading = true;
    var p1 = fetch("/api/trade-plan", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (v) {
      if (!v || !v.ok) throw new Error((v && v.error) || "bad reply");
      V = v; banner(""); render();
    }).catch(function (e) { banner("Cannot load the portfolio: " + (e && e.message ? e.message : String(e))); });
    var p2 = fetch("/api/pattern/trades", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      jTried = true; J = (j && j.ok) ? j : null; renderJournal();
    }).catch(function () { jTried = true; J = null; renderJournal(); });
    Promise.all([p1, p2]).then(function () { loading = false; }, function () { loading = false; });
  }

  var cg = $("calGrid");
  if (cg) cg.addEventListener("click", function (ev) {
    var t = ev.target;
    var b = t && t.closest ? t.closest("button.cd") : null;
    if (!b || b.disabled) return;
    var k = b.getAttribute("data-day") || "";
    selDay = selDay === k ? "" : k;
    renderCalendar();
  });

  renderJournal();
  load();
  setInterval(load, 15000);
  if (document.addEventListener) document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
})();
</script>
</body>
</html>`;
