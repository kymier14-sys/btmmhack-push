// Pattern Agent dashboard page (/pattern) of the phone server (phone only).
// Page HTML/CSS/JS only: the data comes from GET /api/pattern/bot and the
// buttons post to /api/pattern/settings and /api/pattern/run. Loopback only
// (or the page edit key ?key=UI_KEY). Look follows the ADR tracker Market
// Maker table: gold header cells, blue symbol cells, green LONG / red SHORT
// cells, cells scroll sideways inside their panel. No orders, research only.
// Not financial advice.

export const PATTERN_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1220">
<title>BTMMHACK - Pattern Agent</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b1220; color: #e6edf6; font: 14px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  header { padding: 13px 14px 10px; border-bottom: 1px solid #1d2b44; position: sticky; top: 0; background: #0b1220ee; backdrop-filter: blur(6px); z-index: 5; }
  h1 { margin: 0; font-size: 18px; letter-spacing: .3px; }
  h1 span { color: #4da3ff; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand .logo { flex: none; width: 40px; height: 35px; border-radius: 8px; overflow: hidden; display: inline-flex; background: #fff; }
  .brand .logo svg { width: 100%; height: 100%; display: block; }
  .sub { color: #8aa0bd; font-size: 12px; margin-top: 3px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
  a.btn, button { background: #17325a; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-decoration: none; }
  button.on { background: #1f5aa8; border-color: #4da3ff; color: #fff; font-weight: 700; }
  button.off { background: #0c1627; color: #7f95b3; }
  button:disabled { opacity: .5; cursor: default; }
  .pill { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: .4px; padding: 3px 9px; border-radius: 999px; border: 1px solid #2b4e82; background: #0c1627; color: #8aa0bd; }
  .pill.green { color: #7ee2a8; border-color: #2e9e57; }
  .pill.gray { color: #8aa0bd; border-color: #2b4e82; }
  main { padding: 10px 10px 40px; max-width: 1080px; margin: 0 auto; }
  .banner { border-radius: 10px; padding: 9px 11px; margin: 8px 0; font-size: 13px; }
  .banner.err { background: #3b1219; border: 1px solid #7f1d2d; color: #ffc9d2; }
  .banner.ok { background: #10233d; border: 1px solid #1e3a61; color: #b8d4f5; }
  .banner.warn { background: #2a2108; border: 1px solid #a97f12; color: #ffe9a3; }
  h2 { font-size: 14px; margin: 18px 0 6px; color: #b8d4f5; }
  .panel { background: #101a2d; border: 1px solid #1d2b44; border-radius: 12px; padding: 9px 11px; margin-top: 8px; overflow-x: auto; }
  .panel.flat { padding: 5px; }
  .legend { color: #7f95b3; font-size: 11px; margin-top: 8px; line-height: 1.6; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 8px; margin: 8px 0 0; }
  .tile { background: #101a2d; border: 1px solid #1d2b44; border-radius: 10px; padding: 8px 10px; }
  .tile b { display: block; font-size: 19px; font-variant-numeric: tabular-nums; }
  .tile b.win { color: #5fe39a; }
  .tile b.loss { color: #ff8fa3; }
  .tile span { color: #8aa0bd; font-size: 11px; }
  .mmwrap { overflow-x: auto; border-radius: 6px; }
  table.mm { border-collapse: separate; border-spacing: 2px; background: #16202c; width: 100%; min-width: 660px; font-size: 12px; font-variant-numeric: tabular-nums; }
  table.mm th { background: #cfa93c; color: #12161d; font-weight: 800; font-size: 11px; padding: 4px 5px; text-align: center; white-space: nowrap; }
  table.mm td { background: #3d4b5c; color: #f2f6fb; font-weight: 700; padding: 4px 5px; text-align: center; white-space: nowrap; }
  table.mm td.sym { background: #2e7bd6; font-weight: 800; text-align: left; }
  table.mm td.pfl { background: #2e9e44; }
  table.mm td.pfh { background: #c0392b; }
  table.mm td.off { background: #3d4b5c; color: #9fb0c4; }
  table.mm td.rt { background: #3f6f9f; }
  table.mm td.rt.hot { background: #1e86e0; }
  table.mm td.name { text-align: left; }
  table.mm td.note { text-align: left; white-space: normal; font-weight: 500; min-width: 230px; max-width: 360px; }
  .ctl + .ctl { border-top: 1px solid #1d2b44; margin-top: 10px; padding-top: 10px; }
  .ctl .k { color: #8aa0bd; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
  .ctl .note { color: #7f95b3; font-size: 11px; margin-top: 6px; line-height: 1.5; }
  ul { margin: 6px 0 0; padding-left: 18px; }
  li { margin: 3px 0; }
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 68"><rect width="78" height="68" rx="11" fill="#fff"/><g transform="translate(2,1)"><path d="M25.5,33.5L47.5,11L54,30L65,10.5" fill="none" stroke="#F15A24" stroke-width="6.2"/><path d="M68.5,4.2L68.7,12.6L61.3,8.4Z" fill="#F15A24"/><path d="M19.5,57.5L44.5,27.5L54,51L67,26.5" fill="none" stroke="#2BA9E0" stroke-width="5.4"/><path d="M70.5,20L70.5,28.4L63.5,24.6Z" fill="#2BA9E0"/><path d="M3.8,34H11.8L10.2,49.3H2.2Z" fill="#0E2C5E"/><path d="M12.4,21.9H16.8L16.6,29.2H12.1Z" fill="#F15A24"/><path d="M15.8,30.4H20.4L19.4,39.3H14.8Z" fill="#2BA9E0"/><path d="M23.5,23.5H32.5L31,38H22Z" fill="#F15A24"/><path d="M16,43.5H27L23.8,63H13.2Z" fill="#0E2C5E"/></g></svg></span><h1><span>BTMMHACK</span> &middot; Pattern Agent</h1></div>
  <div class="sub">E8 Markets candles &middot; checked every 2 minutes &middot; the bot scans the pairs of the Pattern Agent widgets on the time frames you switch on, once per closed candle &middot; all times Eastern (ET) &middot; research only, no orders</div>
  <div class="row">
    <span id="state" class="pill gray">LOADING</span>
    <span id="info" class="sub" style="margin-top:0"></span>
  </div>
  <div class="row">
    <a class="btn" href="/">Weekly alerts</a>
    <a class="btn" href="/tracker">ADR &amp; Peak tracker</a>
    <a class="btn" href="/asia">Asia bias report</a>
    <a class="btn" href="/box">Box sweeps</a>
    <a class="btn" href="/trade-plan">Trade plan</a>
    <a class="btn" href="/api/pattern/bot">JSON</a>
  </div>
</header>
<main>
  <div id="banner" class="banner ok">Loading the Pattern Agent bot...</div>
  <div id="editNote" class="legend" style="margin-top:4px"></div>

  <h2>Pattern Agent dashboard: pairs and time frames</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 880px">
      <thead><tr><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP</th><th>PROB</th><th>RECORD</th><th>SCAN ET</th><th>NOTE</th></tr></thead>
      <tbody id="sigRows"></tbody>
    </table></div>
  </div>
  <div class="legend">Gold header cells and cell colours follow the ADR tracker Market Maker table. One row for each pair and time frame. SYMBOL (blue) = a pair from a Pattern Agent home screen widget. TF (blue) = the bot scans this time frame; grey = switched off below. BIAS: green LONG = buy setup, red SHORT = sell setup, grey NO SETUP. PROB = chance blended with the real record (bright blue = 70 % or more). RECORD = TP first / graded scans (shown from 3 graded scans). SCAN ET = time of the last scan (Eastern). NOTE = the agent's reason, or the entry and the TP and SL levels. Scroll the table sideways for NOTE. Research only, no orders. Not financial advice.</div>
  <div id="pairsNote" class="legend"></div>

  <h2>Open scans</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 980px">
      <thead><tr><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP</th><th>ENTRY</th><th>TP</th><th>SL</th><th>LIVE</th><th>PIPS</th><th>TO TP</th><th>BARS LEFT</th></tr></thead>
      <tbody id="openRows"></tbody>
    </table></div>
  </div>
  <div class="legend">Each open LONG / SHORT scan that is still running. ENTRY = live price at the scan. LIVE = price now from the chart data. PIPS = move from entry to live (green = with the trade, red = against it). TO TP = progress from entry to the target in percent (bright blue = 70 % or more). BARS LEFT = candles left before the horizon ends; a scan with no target or stop hit by then counts as NONE. Not financial advice.</div>

  <h2>Settings</h2>
  <div class="panel">
    <div class="ctl">
      <div class="k">Time frames the bot scans</div>
      <div class="row" style="margin-top:4px" id="tfBtns">
        <button data-tf="M15">M15 &middot; 15 min</button>
        <button data-tf="H1">H1 &middot; 1 hour</button>
        <button data-tf="H8">H8 &middot; 8 hours</button>
      </div>
      <div class="note">A time frame that is on gets one scan per closed candle: M15 every 15 minutes, H1 every hour, H8 every 8 hours. The Pattern Agent widget has three time frame buttons (M15 is the default). Its blue ANALYZE button scans that pair on the selected time frame at once. M15 is the time frame of the Asia range TYP1, TYP2 and TYP3 setups.</div>
    </div>
    <div class="ctl">
      <div class="k">Signals</div>
      <div class="row" style="margin-top:4px" id="sideBtns">
        <button data-side="BOTH">Buy + sell</button>
        <button data-side="LONG">Buy only (LONG)</button>
        <button data-side="SHORT">Sell only (SHORT)</button>
      </div>
      <div class="note">Buy only: a SELL setup shows NO SETUP. Sell only: a BUY setup shows NO SETUP. The filter applies to the bot scans and to a tap on a widget.</div>
    </div>
    <div class="ctl">
      <div class="k">Local filter (saves AI calls)</div>
      <div class="row" style="margin-top:4px" id="filterBtns">
        <button data-filter="1">Local filter &middot; ON</button>
      </div>
      <div class="note" id="filterStat">No automatic scan has used the filter yet.</div>
      <div class="note">After each automatic AI scan of a pair and time frame the phone server keeps the price and the bar of that scan. On the next closed candles it checks the chart on its own, with no AI call: the AI runs again only when price moved 10 % of ADR since that scan, when the last scan found a signal (LONG / SHORT), or when 4 candles passed since that scan. Otherwise the candle is skipped. A widget ANALYZE tap and Scan enabled now always call the AI.</div>
    </div>
    <div class="ctl">
      <div class="k">Run now</div>
      <div class="row" style="margin-top:4px">
        <button id="runBtn">Scan enabled now</button>
        <span id="msg" class="note" style="margin-top:0"></span>
      </div>
      <div class="note">One AI scan for each pair of your widgets and each time frame that is on, on the last closed candle (it does not wait for a new candle). It uses 1 AI call per pair and time frame and shares the hourly limit (120 scans) with the bot. The local filter is not used here.</div>
    </div>
  </div>

  <h2>Replay test: what would the agent have said?</h2>
  <div class="panel">
    <div class="row" style="margin-top:0">
      <button id="replayBtn">Replay 6 older cuts</button>
      <span id="replayMsg" class="note" style="margin-top:0"></span>
    </div>
    <div class="note">Runs the agent on 6 older cuts of the current chart (8, 20, 32, 44, 56 and 68 candles back): the first pair of your widgets on the first time frame that is on. It makes 6 real AI calls and shares the hourly limit. Nothing is saved in the record.</div>
    <div class="mmwrap" style="margin-top:8px"><table class="mm" style="min-width: 700px">
      <thead><tr><th>TIME ET</th><th>BIAS</th><th>SETUP</th><th>PROB</th><th>NOTE</th></tr></thead>
      <tbody id="replayRows"></tbody>
    </table></div>
  </div>

  <h2>Record</h2>
  <div class="tiles" id="tiles"></div>

  <h2>By time frame</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 540px">
      <thead><tr><th>TF</th><th>SCANS</th><th>TP FIRST</th><th>SL FIRST</th><th>OPEN</th><th>NONE</th><th>GRADED</th><th>HIT RATE</th></tr></thead>
      <tbody id="tfRows"></tbody>
    </table></div>
  </div>

  <h2>By setup</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 640px">
      <thead><tr><th>SETUP</th><th>SCANS</th><th>TP FIRST</th><th>SL FIRST</th><th>OPEN</th><th>NONE</th><th>GRADED</th><th>HIT RATE</th></tr></thead>
      <tbody id="setupRows"></tbody>
    </table></div>
  </div>

  <h2>Recent graded scans</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 740px">
      <thead><tr><th>SCAN (UTC)</th><th>SYMBOL</th><th>TF</th><th>SETUP</th><th>SIDE</th><th>PROB</th><th>RESULT</th><th>BARS</th></tr></thead>
      <tbody id="recentRows"></tbody>
    </table></div>
  </div>

  <h2>Scan history (last 20)</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 720px">
      <thead><tr><th>TIME ET</th><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP / NOTE</th><th>PROB</th><th>MS</th></tr></thead>
      <tbody id="histRows"></tbody>
    </table></div>
  </div>
  <div class="legend">Every scan the bot ran (auto and Run now), newest first: time in ET, pair, time frame, bias, setup name (or the error / note), chance and run time in ms. ERROR = the AI call failed for that bar; the bot tries again on the next closed candle.</div>

  <h2>Coach lessons</h2>
  <div class="panel" id="lessonsCard"></div>

  <div class="legend">
    <b>Where the bot scans:</b> the pairs of the Pattern Agent widgets on the home screen. Add a widget for a pair and the bot scans that pair; remove the last widget and the bot stops. For each pair and each time frame that is on, the bot takes the last 72 closed candles of that time frame from the E8 Markets data (the same data as the tracker and the Pair Chart widgets) and asks the Pattern Agent for one call once per closed candle. The latest result of each pair and time frame stays on its widget.
    <br><b>Local filter:</b> after each automatic AI scan of a pair and time frame the phone server keeps the price and the bar of that scan. For each next closed candle it checks the chart itself, with no AI call: the AI is called again only when price moved 10 % of ADR(14) since the last AI scan (without ADR: 10 % of the 72-bar range, at least 1 pip), when the last scan found a signal (LONG / SHORT), or when 4 candles passed since the last scan (heartbeat: 1 h on M15, 4 h on H1, 32 h on H8). Otherwise that candle is skipped and no AI call is made. On the saved phone charts this blocks about 70 % of the M15 calls, 60 % of the H1 calls and 25 % of the H8 calls (about 2 of 3 AI calls in all). Switch it off in the settings; ANALYZE on a widget and Scan enabled now always call the AI.
    <br><b>The box:</b> the gold box on the Pair Chart M15 card is the Asia range (00:00-07:00 UTC = 19:00-02:00 ET): the high and low of that session, today's forming box and the day before. M15 setups TYP1, TYP2 and TYP3 use the Asia range. The Pair Chart H1 card has the last-week box and the H8 card the last-month box.
    <br><b>Grading:</b> every directional scan is saved in pattern_scans and graded with the real candles of its time frame: TP = target hit first, SL = stop hit first (a candle that touches both counts as SL), OPEN = still running, NONE = neither within the horizon (96 M15 candles = 24 h, 24 H1 = 1 day, 24 H8 = 8 days). The model probability is blended with the real graded record. Settings and the latest result of each pair and time frame stay in the phone server (KV key pattern_bot). Research only: no orders. Not financial advice.
  </div>
</main>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var V = null;
  var running = false;
  var replaying = false;
  function headers(post) {
    var h = { "Accept": "application/json" };
    if (post) h["Content-Type"] = "application/json";
    if (KEY) h["x-ui-key"] = KEY;
    return h;
  }
  function post(path, body) {
    return fetch(path, { method: "POST", headers: headers(true), body: JSON.stringify(body || {}) }).then(function (r) { return r.json(); });
  }
  function etParts(sec) {
    var o = {};
    try {
      var p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(sec * 1000));
      for (var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    } catch (e) { o.hour = "?"; o.minute = "??"; o.month = "?"; o.day = "?"; }
    return o;
  }
  function hm(sec) { if (!sec) return "-"; var p = etParts(sec); return p.hour + ":" + p.minute; }
  function etFull(sec) { if (!sec) return ""; var p = etParts(sec); return p.month + " " + p.day + " " + p.hour + ":" + p.minute + " ET"; }
  function td(cls, html, title) {
    return "<td" + (cls ? ' class="' + cls + '"' : "") + (title ? ' title="' + esc(title) + '"' : "") + ">" + html + "</td>";
  }
  function pct(h) { return h === null || h === undefined ? "-" : Math.round(h * 100) + "%"; }
  var TF_LABEL = { M15: "M15 · 15 min", H1: "H1 · 1 hour", H8: "H8 · 8 hours" };

  function render() {
    if (!V || !V.ok) return;
    var tfs = (V.tfs && V.tfs.length) ? V.tfs : ["M15", "H1", "H8"];
    var s = V.settings || { tfs: {}, side: "BOTH" };
    var onTfs = tfs.filter(function (t) { return s.tfs[t]; });
    var pairs = V.pairs || [];
    $("state").textContent = !pairs.length ? "NO PAIRS" : !onTfs.length ? "BOT OFF" : "BOT ON";
    $("state").className = "pill " + (!pairs.length || !onTfs.length ? "gray" : "green");
    $("info").textContent = pairs.length + " pair" + (pairs.length === 1 ? "" : "s") + " · " + (onTfs.length ? onTfs.join(" + ") : "no time frame on") + " · " + (s.side === "BOTH" ? "buy + sell" : s.side === "LONG" ? "buy only" : "sell only") + " · local filter " + (s.localFilter !== false ? "ON" : "OFF") + (V.lastAutoAt ? " · last bot run " + etFull(V.lastAutoAt) : "") + (V.ai && V.ai.quotaOut ? " · Gemini quota out: auto scans paused, ANALYZE uses local " + String(V.ai.localModel || "model").replace("local:", "") : "");
    $("editNote").textContent = KEY ? "" : "Read-only here. Open this page on the phone (127.0.0.1:8787/pattern) or add ?key=YOUR_UI_KEY to the link to use the buttons.";

    var tb = $("tfBtns").querySelectorAll("button[data-tf]");
    for (var i = 0; i < tb.length; i++) {
      var on = !!s.tfs[tb[i].getAttribute("data-tf")];
      tb[i].className = on ? "on" : "off";
      tb[i].textContent = TF_LABEL[tb[i].getAttribute("data-tf")] + (on ? " · ON" : " · OFF");
    }
    var sb = $("sideBtns").querySelectorAll("button[data-side]");
    for (var j = 0; j < sb.length; j++) sb[j].className = sb[j].getAttribute("data-side") === s.side ? "on" : "off";
    var fb = $("filterBtns").querySelector("button[data-filter]");
    if (fb) {
      var lfOn = s.localFilter !== false;
      fb.className = lfOn ? "on" : "off";
      fb.textContent = "Local filter · " + (lfOn ? "ON" : "OFF");
    }
    var fst = V.filter;
    if (fst && fst.checked) {
      var fSaved = Math.round((fst.blocked / fst.checked) * 100);
      var fTxt = "Since " + (fst.since ? new Date(fst.since * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "-") + ": " + fst.checked + " bars checked, " + fst.passed + " passed to the AI, " + fst.blocked + " blocked (" + fSaved + " % fewer AI calls).";
      var fLb = fst.lastBlocked || [];
      if (fLb.length) {
        var fLast = fLb[fLb.length - 1];
        fTxt += " Last blocked " + hm(fLast.at) + " ET: " + fLast.e8 + " " + fLast.tf + " - " + fLast.why + ".";
      }
      $("filterStat").textContent = fTxt;
    } else {
      $("filterStat").textContent = s.localFilter === false ? "Local filter is off: every closed candle gets an AI scan." : "No automatic scan has used the filter yet.";
    }

    if (!pairs.length) { $("banner").className = "banner warn"; $("banner").textContent = "No Pattern Agent widgets on the home screen yet. Add a Pattern Agent widget for each pair the bot should scan: the pair list follows the widgets by itself."; }
    else if (!onTfs.length) { $("banner").className = "banner warn"; $("banner").textContent = "All time frames are switched off. Switch one on to let the bot scan."; }
    else { $("banner").className = "banner ok"; $("banner").textContent = "Bot on: " + pairs.join(", ") + " on " + onTfs.join(" + ") + ". " + (V.nextRunAt ? "Next scan about " + hm(V.nextRunAt) + " ET (" + V.nextRunTf + ")." : "The next scan starts after the next closed candle."); }
    $("replayBtn").disabled = !pairs.length || !onTfs.length || replaying;

    // Signals: one row for each pair and time frame.
    var sh = "";
    for (var p = 0; p < pairs.length; p++) {
      for (var t = 0; t < tfs.length; t++) {
        var tf = tfs[t];
        var onTf = !!s.tfs[tf];
        var r = V.last ? V.last[pairs[p] + "|" + tf] : null;
        var symCell = td("sym", esc(pairs[p]), "Pair from a Pattern Agent home screen widget");
        if (!onTf) {
          sh += "<tr>" + symCell + td("off", esc(tf) + " off", "This time frame is switched off") + td("off", "-") + td("off", "-") + td("off", "-") + td("off", "-") + td("off", "-") + td("off note", "switched off in the settings") + "</tr>";
          continue;
        }
        if (!r) {
          sh += "<tr>" + symCell + td("rt", esc(tf), "Scanned by the bot") + td("off", "-") + td("off", "-") + td("off", "-") + td("off", "-") + td("off", "-") + td("off note", "no scan yet: waiting for the next closed candle") + "</tr>";
          continue;
        }
        var bcls = r.bias === "LONG" ? "pfl" : r.bias === "SHORT" ? "pfh" : "off";
        var btxt = r.bias === "LONG" ? "LONG" : r.bias === "SHORT" ? "SHORT" : "NO SETUP";
        var hasProb = r.prob !== null && r.prob !== undefined && isFinite(r.prob);
        sh += "<tr>" + symCell + td("rt", esc(r.tf || tf), "Scanned by the bot") +
          td(bcls, btxt) +
          td("name", esc(r.setup || "-")) +
          td(hasProb ? ("rt" + (r.prob >= 70 ? " hot" : "")) : "off", hasProb ? r.prob + "%" : "-", hasProb ? "Chance blended with the real record" : "No chance: NO SETUP") +
          td(r.record ? "name" : "off", r.record ? esc(r.record) : "-", "TP first / graded scans") +
          td("rt", esc(hm(r.at)) + " ET", etFull(r.at)) +
          td("note", esc(r.note || "-")) + "</tr>";
      }
    }
    $("sigRows").innerHTML = sh || '<tr><td class="sym">-</td><td class="off note" colspan="7">No Pattern Agent widgets on the home screen yet. Add a Pattern Agent widget for each pair the bot should scan.</td></tr>';
    $("pairsNote").textContent = pairs.length ? "Pairs from the Pattern Agent widgets on the home screen: " + pairs.join(", ") + ". Each widget shows the latest result of its pair on the time frame of its selected button (M15, H1 or H8)." : "";

    // Open scans.
    var oh = "";
    var op = V.open || [];
    for (var oi = 0; oi < op.length; oi++) {
      var w = op[oi];
      var ocls = w.bias === "LONG" ? "pfl" : w.bias === "SHORT" ? "pfh" : "off";
      var pcls = w.pips === null || w.pips === undefined ? "off" : (w.pips > 0 ? "pfl" : w.pips < 0 ? "pfh" : "");
      var ptxt = w.pips === null || w.pips === undefined ? "-" : (w.pips > 0 ? "+" : "") + w.pips;
      var pr = w.prog === null || w.prog === undefined ? null : Math.round(w.prog * 100);
      var pv = w.prec || 2;
      oh += "<tr>" + td("sym", esc(w.e8)) + td("rt", esc(w.tf)) + td(ocls, esc(w.bias)) + td("name", esc(w.setup || "-")) +
        td("", w.entry === null || w.entry === undefined ? "-" : esc(Number(w.entry).toFixed(pv)), "Live price at the scan") +
        td("rt", w.tp === null || w.tp === undefined ? "-" : esc(Number(w.tp).toFixed(pv)), "Take profit") +
        td("pfh", w.sl === null || w.sl === undefined ? "-" : esc(Number(w.sl).toFixed(pv)), "Stop loss") +
        td("", w.live === null || w.live === undefined ? "-" : esc(Number(w.live).toFixed(pv)), "Price now") +
        td(pcls, esc(ptxt), "Move from entry, in pips") +
        td(pr === null ? "off" : (pr >= 70 ? "rt hot" : "rt"), pr === null ? "-" : pr + "%", "Progress from entry to TP") +
        td(w.left <= 4 ? "off" : "", esc(w.left) + " of " + esc(w.left + w.bars), "Candles left before the horizon ends") + "</tr>";
    }
    $("openRows").innerHTML = oh || '<tr><td class="sym">-</td><td class="off note" colspan="10">No open scans. A LONG or SHORT scan stays here until its target or stop is hit, or until the horizon ends.</td></tr>';

    // Record tiles.
    var ov = (V.record && V.record.overall) || { scans: 0, tp: 0, sl: 0, open: 0, none: 0, graded: 0, hit: null };
    var tiles = [
      [ov.scans, "Scans", ""],
      [ov.graded, "Graded", ""],
      [ov.tp, "TP first", "win"],
      [ov.sl, "SL first", "loss"],
      [pct(ov.hit), "Hit rate", ""],
      [ov.open, "Open", ""],
      [ov.none, "None", ""]
    ];
    var tht = "";
    for (var k = 0; k < tiles.length; k++) tht += '<div class="tile"><b' + (tiles[k][2] ? ' class="' + tiles[k][2] + '"' : "") + ">" + tiles[k][0] + "</b><span>" + tiles[k][1] + "</span></div>";
    $("tiles").innerHTML = tht;

    // By time frame.
    var th = "";
    var bt = V.byTf || [];
    for (var a = 0; a < bt.length; a++) {
      var e = bt[a];
      th += "<tr>" + td("sym", esc(e.tf)) + td(e.scans ? "" : "off", e.scans) + td(e.tp ? "pfl" : "off", e.tp) + td(e.sl ? "pfh" : "off", e.sl) + td(e.open ? "" : "off", e.open) + td(e.none ? "" : "off", e.none) + td(e.graded ? "" : "off", e.graded) + td(e.hit === null || e.hit === undefined ? "off" : (e.hit >= 0.5 ? "rt hot" : "rt"), pct(e.hit)) + "</tr>";
    }
    $("tfRows").innerHTML = th || '<tr><td class="sym">-</td><td class="off note" colspan="7">No scans yet.</td></tr>';

    // By setup.
    var uh = "";
    var su = (V.record && V.record.setups) || [];
    for (var u = 0; u < su.length && u < 12; u++) {
      var q = su[u];
      uh += "<tr>" + td("sym", esc(q.setup || "(no setup)")) + td(q.scans ? "" : "off", q.scans) + td(q.tp ? "pfl" : "off", q.tp) + td(q.sl ? "pfh" : "off", q.sl) + td(q.open ? "" : "off", q.open) + td(q.none ? "" : "off", q.none) + td(q.graded ? "" : "off", q.graded) + td(q.hit === null || q.hit === undefined ? "off" : (q.hit >= 0.5 ? "rt hot" : "rt"), pct(q.hit)) + "</tr>";
    }
    $("setupRows").innerHTML = uh || '<tr><td class="sym">-</td><td class="off note" colspan="7">No graded setups yet.</td></tr>';

    // Recent graded scans.
    var rh = "";
    var rc = V.recent || [];
    for (var z = 0; z < rc.length; z++) {
      var x = rc[z];
      var rcls = x.res === "TP" ? "pfl" : x.res === "SL" ? "pfh" : "off";
      var scls = x.bias === "LONG" ? "pfl" : x.bias === "SHORT" ? "pfh" : "off";
      var hasP = x.prob !== null && x.prob !== undefined;
      rh += "<tr>" + td("", esc(x.at)) + td("sym", esc(x.e8)) + td("rt", esc(x.tf || "H1")) + td("name", esc(x.setup || "-")) + td(scls, esc(x.bias || "-")) + td(hasP ? "rt" : "off", hasP ? x.prob + "%" : "-") + td(rcls, esc(x.res)) + td(x.bars === null || x.bars === undefined ? "off" : "", x.bars === null || x.bars === undefined ? "-" : x.bars) + "</tr>";
    }
    $("recentRows").innerHTML = rh || '<tr><td class="sym">-</td><td class="off note" colspan="7">No graded scans yet.</td></tr>';

    // Scan history (newest first).
    var hh = "";
    var hi = V.history || [];
    for (var hj = 0; hj < hi.length; hj++) {
      var g = hi[hj];
      var hcls = g.bias === "LONG" ? "pfl" : (g.bias === "SHORT" || g.bias === "ERROR") ? "pfh" : "off";
      var htxt = g.bias === "LONG" || g.bias === "SHORT" || g.bias === "ERROR" ? g.bias : "NO SETUP";
      var hp = g.prob !== null && g.prob !== undefined && isFinite(g.prob);
      hh += "<tr>" + td("rt", esc(hm(g.at)) + " ET", etFull(g.at)) + td("sym", esc(g.e8)) + td("rt", esc(g.tf)) + td(hcls, htxt) +
        td("name", esc(g.setup || g.note || "-")) +
        td(hp ? ("rt" + (g.prob >= 70 ? " hot" : "")) : "off", hp ? g.prob + "%" : "-") +
        td(g.ms ? "" : "off", g.ms ? esc(g.ms) : "-") + "</tr>";
    }
    $("histRows").innerHTML = hh || '<tr><td class="sym">-</td><td class="off note" colspan="6">No scans logged yet.</td></tr>';

    // Coach lessons.
    var L = V.lessons;
    if (L && L.lessons && L.lessons.length) {
      var lh = '<div class="sub" style="margin-top:0">Last review: ' + esc(L.at ? new Date(L.at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "-") + " · based on " + esc(L.basedOn || 0) + " graded scans</div><ul>";
      for (var m = 0; m < L.lessons.length; m++) lh += "<li>" + esc(L.lessons[m]) + "</li>";
      $("lessonsCard").innerHTML = lh + "</ul>";
    } else {
      $("lessonsCard").innerHTML = '<span class="sub" style="margin-top:0">No lessons yet. The coach review runs on Sunday after 10:00 UTC when at least 5 new scans are graded.</span>';
    }
  }

  function msg(t, err) { $("msg").textContent = t || ""; $("msg").style.color = err ? "#ff9fb0" : "#7f95b3"; }
  function after(r, okText) {
    if (r && r.ok) { V = r; render(); msg(okText || ""); }
    else msg((r && r.error) || "failed", true);
  }
  $("tfBtns").addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("button[data-tf]") : null;
    if (!b || !V || !V.settings) return;
    var tf = b.getAttribute("data-tf");
    var tfs = {};
    tfs[tf] = !V.settings.tfs[tf];
    msg((tfs[tf] ? "Switching on " : "Switching off ") + tf + "...");
    post("/api/pattern/settings", { tfs: tfs }).then(function (r) { after(r, tf + (tfs[tf] ? " on." : " off.")); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("sideBtns").addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("button[data-side]") : null;
    if (!b || !V || !V.settings) return;
    var side = b.getAttribute("data-side");
    if (V.settings.side === side) return;
    msg("Saving the side filter...");
    post("/api/pattern/settings", { side: side }).then(function (r) { after(r, side === "BOTH" ? "Buy and sell signals on." : side === "LONG" ? "Buy only (LONG) on." : "Sell only (SHORT) on."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("filterBtns").addEventListener("click", function () {
    if (!V || !V.settings) return;
    var next = V.settings.localFilter === false;
    msg("Saving the local filter...");
    post("/api/pattern/settings", { localFilter: next }).then(function (r) { after(r, next ? "Local filter on: the bot skips a candle until price moved 10 % of ADR since the last AI scan (new scan after 4 candles at the latest)." : "Local filter off: every closed candle gets an AI scan."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("runBtn").addEventListener("click", function () {
    if (running) return;
    running = true;
    $("runBtn").disabled = true;
    msg("Running the AI scans... this can take a few seconds per pair and time frame.");
    post("/api/pattern/run", {}).then(function (r) {
      running = false;
      $("runBtn").disabled = false;
      if (r && r.ok) {
        V = r; render();
        var sc = r.scan || {};
        msg("Scans: " + (sc.scans || 0) + " ok, " + (sc.failed || 0) + " failed" + (sc.skippedScans ? ", " + sc.skippedScans + " skipped (hour limit)" : "") + ".");
        if (sc.failed) $("msg").style.color = "#ff9fb0";
      } else msg((r && r.error) || "Scan failed", true);
    }).catch(function (e) { running = false; $("runBtn").disabled = false; msg("Scan failed: " + e, true); });
  });

  function replayTf() {
    if (!V) return "M15";
    var tfs = V.tfs || ["M15", "H1", "H8"];
    for (var i = 0; i < tfs.length; i++) if (V.settings && V.settings.tfs && V.settings.tfs[tfs[i]]) return tfs[i];
    return "M15";
  }
  $("replayBtn").addEventListener("click", function () {
    if (replaying || !V || !V.pairs || !V.pairs.length) return;
    replaying = true;
    $("replayBtn").disabled = true;
    var e8 = V.pairs[0], tf = replayTf();
    $("replayMsg").textContent = "Replaying " + e8 + " " + tf + "... 6 AI calls, this can take up to a minute.";
    $("replayMsg").style.color = "#7f95b3";
    post("/api/pattern/replay", { e8: e8, tf: tf }).then(function (r) {
      replaying = false;
      $("replayBtn").disabled = false;
      if (!r || !r.ok) { $("replayMsg").textContent = (r && r.error) || "Replay failed"; $("replayMsg").style.color = "#ff9fb0"; return; }
      var rp = r.replay || {};
      var rows = "", sl = rp.slices || [], longs = 0, shorts = 0;
      for (var i = 0; i < sl.length; i++) {
        var s = sl[i];
        var cls = s.bias === "LONG" ? "pfl" : (s.bias === "SHORT" || s.bias === "ERROR") ? "pfh" : "off";
        var txt = s.bias === "LONG" || s.bias === "SHORT" || s.bias === "ERROR" ? s.bias : "NO SETUP";
        if (s.bias === "LONG") longs++; else if (s.bias === "SHORT") shorts++;
        var hp = s.prob !== null && s.prob !== undefined;
        rows += "<tr>" + td("rt", esc(s.et) + " ET", etFull(s.at)) + td(cls, txt) + td("name", esc(s.setup || "-")) + td(hp ? ("rt" + (s.prob >= 70 ? " hot" : "")) : "off", hp ? s.prob + "%" : "-") + td("note", esc(s.note || "-")) + "</tr>";
      }
      $("replayRows").innerHTML = rows || '<tr><td class="sym">-</td><td class="off note" colspan="4">No replay cuts.</td></tr>';
      $("replayMsg").textContent = "Replay " + rp.e8 + " " + rp.tf + ": " + (rp.signals || 0) + " signal(s) (LONG " + longs + ", SHORT " + shorts + "), " + (rp.none || 0) + " NO SETUP, " + (rp.failed || 0) + " failed. Nothing saved.";
      $("replayMsg").style.color = "#7f95b3";
    }).catch(function (e) { replaying = false; $("replayBtn").disabled = false; $("replayMsg").textContent = "Replay failed: " + e; $("replayMsg").style.color = "#ff9fb0"; });
  });

  function load() {
    return fetch("/api/pattern/bot", { headers: headers(false), cache: "no-store" }).then(function (r) { return r.json(); }).then(function (v) {
      V = v; render();
    }).catch(function (e) {
      $("banner").className = "banner err";
      $("banner").textContent = "Cannot load the Pattern Agent bot: " + e;
    });
  }
  load();
  setInterval(function () { if (!running) load(); }, 15000);
})();
</script>
</body>
</html>`;
