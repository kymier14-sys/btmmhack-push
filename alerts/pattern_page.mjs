// Pattern Agent dashboard page (/pattern) of the phone server (phone only).
// Page HTML/CSS/JS only: the data comes from GET /api/pattern/bot and the
// buttons post to /api/pattern/settings, /api/pattern/run and the trade
// journal routes /api/pattern/trades (+ /delete). Loopback only
// (or the page edit key ?key=UI_KEY). Look follows the ADR tracker Market
// Maker table: gold header cells, blue symbol cells, green LONG / red SHORT
// cells, cells scroll sideways inside their panel. No orders, research only.
// Not financial advice.
// 2026-12-26 web redesign: shared violet theme + app shell (ui_theme.mjs),
// pink -> amber accent, plain words (8th grade), stat tiles at the top.

import { THEME_CSS, shellTop, SHELL_JS, infoBtn, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";
import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";

export const PATTERN_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Pattern Agent</title>
<style>
${THEME_CSS}
  /* Pattern Agent page: tables, banners, small tiles, inputs */
  .pill { display: inline-block; font-size: 11px; font-weight: 800; letter-spacing: .4px; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--line); background: #221C3A; color: var(--dim); }
  .pill.green { color: var(--good); border-color: rgba(52,211,153,.55); }
  .pill.gray { color: var(--dim); }
  button.off { background: #1D1735; color: var(--dim); border-color: var(--line); }
  .banner { border-radius: 16px; padding: 10px 14px; margin: 10px 0 0; font-size: 13px; border: 1px solid var(--line); background: var(--card); color: var(--txt); }
  .banner.err { background: #3A1424; border-color: #7F1D3A; color: #FFC9D6; }
  .banner.ok { background: #12253A; border-color: #1E4A6B; color: #CFE8FF; }
  .banner.warn { background: #2A2108; border-color: #8A6A12; color: #FFE9A3; }
  .panel { overflow-x: auto; }
  .panel.flat { padding: 6px; }
  .legend { color: var(--dim); font-size: 12px; margin-top: 8px; line-height: 1.6; }
  .legend b { color: var(--txt); }
  .tiles.mini { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; margin: 10px 0 0; }
  .mtile { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 9px 11px; min-width: 0; }
  .mtile b { display: block; font-size: 19px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .mtile b.win { color: var(--good); }
  .mtile b.loss { color: #FF8FA3; }
  .mtile span { color: var(--dim); font-size: 11px; }
  .mmwrap { overflow-x: auto; border-radius: 10px; }
  table.mm { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 12px; font-variant-numeric: tabular-nums; }
  table.mm th { background: transparent; color: var(--dim); font-weight: 800; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; padding: 7px 7px; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--line); }
  table.mm td { background: transparent; color: var(--txt); font-weight: 600; padding: 7px 7px; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--line2); vertical-align: top; }
  table.mm td.sym { font-weight: 800; color: var(--txt); }
  table.mm td.pfl { color: var(--good); font-weight: 800; }
  table.mm td.pfh { color: #FF8FA3; font-weight: 800; }
  table.mm td.off { color: var(--dim2); font-weight: 600; }
  table.mm td.rt { color: var(--txt); }
  table.mm td.rt.hot { color: var(--a2); font-weight: 800; }
  table.mm td.name { text-align: left; white-space: normal; min-width: 120px; }
  table.mm td.note { text-align: left; white-space: normal; font-weight: 500; min-width: 230px; max-width: 360px; color: var(--dim); }
  table.mm td.up { color: var(--good); }
  table.mm td.dn { color: #FF8FA3; }
  table.mm td.act { white-space: nowrap; }
  table.mm td.act button { padding: 3px 8px; font-size: 11px; }
  input, select { background: #120F24; color: var(--txt); border: 1px solid #3A3160; border-radius: 10px; padding: 7px 9px; font: inherit; font-size: 12px; min-width: 0; max-width: 100%; }
  input::placeholder { color: var(--dim2); }
  input[type=number] { width: 88px; }
  input:disabled { opacity: .45; }
  option { background: #18142B; color: var(--txt); }
  #trPair { width: 104px; text-transform: uppercase; }
  #trSetup { width: 132px; }
  #trNotes { flex: 1 1 170px; }
  #trScan { max-width: 240px; }
  .ctl + .ctl { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 12px; }
  .ctl .k { color: var(--dim); font-size: 11px; text-transform: uppercase; letter-spacing: .5px; font-weight: 800; }
  .ctl .note { color: var(--dim); font-size: 12px; margin-top: 6px; line-height: 1.6; }
  .row { margin-top: 8px; }
  ul { margin: 6px 0 0; padding-left: 18px; }
  li { margin: 3px 0; }
${UI_FX_CSS}
</style>
</head>
<body data-page="pattern">
<div class="shell">${shellTop("pattern")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("pattern")}
      <h1>Pattern Agent</h1>
      <div class="sub">What the agent sees on each pair, and how its calls did. Stop loss: 27&ndash;30 pips. Max 40.</div>
      <div class="row" style="margin-top:8px">
        <span id="state" class="pill gray">LOADING</span>
        <span id="info" class="sub" style="margin:0"></span>
      </div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <a class="btn" href="/api/pattern/bot">JSON</a>
    </div>
  </div>

  <div class="tiles" id="ptiles"></div>

  <div id="banner" class="banner ok">Loading the Pattern Agent bot...</div>
  <div id="editNote" class="legend" style="margin-top:4px"></div>

  <h2>Pairs and time frames ${infoBtn("sig", "Pairs and time frames")}</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 880px">
      <thead><tr><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP</th><th>PROB</th><th>RECORD</th><th>SCAN ET</th><th>NOTE</th></tr></thead>
      <tbody id="sigRows"></tbody>
    </table></div>
  </div>
  <div id="pairsNote" class="legend"></div>

  <h2>Open scans ${infoBtn("open", "Open scans")}</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 980px">
      <thead><tr><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP</th><th>ENTRY</th><th>TP</th><th>SL</th><th>LIVE</th><th>PIPS</th><th>TO TP</th><th>BARS LEFT</th></tr></thead>
      <tbody id="openRows"></tbody>
    </table></div>
  </div>

  <h2>Record ${infoBtn("record", "Record")}</h2>
  <div class="tiles mini" id="tiles"></div>

  <h3>By time frame ${infoBtn("tf", "By time frame")}</h3>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 540px">
      <thead><tr><th>TF</th><th>SCANS</th><th>TP FIRST</th><th>SL FIRST</th><th>OPEN</th><th>NONE</th><th>GRADED</th><th>HIT RATE</th></tr></thead>
      <tbody id="tfRows"></tbody>
    </table></div>
  </div>

  <h3>By setup ${infoBtn("setup", "By setup")}</h3>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 640px">
      <thead><tr><th>SETUP</th><th>SCANS</th><th>TP FIRST</th><th>SL FIRST</th><th>OPEN</th><th>NONE</th><th>GRADED</th><th>HIT RATE</th></tr></thead>
      <tbody id="setupRows"></tbody>
    </table></div>
  </div>

  <h3>Recent graded scans ${infoBtn("recent", "Recent graded scans")}</h3>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 740px">
      <thead><tr><th>SCAN (UTC)</th><th>SYMBOL</th><th>TF</th><th>SETUP</th><th>SIDE</th><th>PROB</th><th>RESULT</th><th>BARS</th></tr></thead>
      <tbody id="recentRows"></tbody>
    </table></div>
  </div>

  <h2>Trade journal: real trades ${infoBtn("journal", "Trade journal")}</h2>
  <div class="panel">
    <div class="row" style="margin-top:0" id="trForm">
      <input id="trPair" list="trPairList" placeholder="Pair" size="9" autocomplete="off">
      <datalist id="trPairList"></datalist>
      <select id="trTf"><option value="M15">M15</option><option value="H1">H1</option><option value="H8">H8</option></select>
      <select id="trSide"><option value="LONG">LONG</option><option value="SHORT">SHORT</option></select>
      <select id="trResult"><option value="OPEN">OPEN</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="BE">BE</option><option value="CANCELLED">CANCELLED</option></select>
      <input id="trEntry" type="number" step="any" placeholder="Entry" inputmode="decimal">
      <input id="trStop" type="number" step="any" placeholder="Stop" inputmode="decimal">
      <input id="trTarget" type="number" step="any" placeholder="Target" inputmode="decimal">
      <input id="trSize" type="number" step="any" placeholder="Size" inputmode="decimal">
      <input id="trExit" type="number" step="any" placeholder="Exit" inputmode="decimal">
      <input id="trSetup" list="trSetupList" placeholder="Setup" size="14" autocomplete="off">
      <datalist id="trSetupList"></datalist>
      <select id="trScan"><option value="">No scan</option></select>
      <input id="trNotes" placeholder="Notes" size="24">
      <button id="trSave">Log trade</button>
      <button id="trCancel" style="display:none">Cancel edit</button>
    </div>
    <div class="note" id="trMsg"></div>
  </div>
  <div class="tiles mini" id="trTiles"></div>
  <div class="panel flat" style="margin-top:10px">
    <div class="mmwrap"><table class="mm" style="min-width: 1120px">
      <thead><tr><th>TIME ET</th><th>PAIR</th><th>TF</th><th>SIDE</th><th>SETUP</th><th>ENTRY</th><th>STOP</th><th>TARGET</th><th>SIZE</th><th>EXIT</th><th>RESULT</th><th>PIPS</th><th>R</th><th>SCAN</th><th>NOTES</th><th>EDIT</th></tr></thead>
      <tbody id="trRows"></tbody>
    </table></div>
  </div>

  <h2>Replay test: what would the agent have said? ${infoBtn("replay", "Replay test")}</h2>
  <div class="panel">
    <div class="row" style="margin-top:0">
      <button id="replayBtn">Replay 6 older cuts</button>
      <span id="replayMsg" class="note" style="margin-top:0"></span>
    </div>
    <div class="mmwrap" style="margin-top:8px"><table class="mm" style="min-width: 700px">
      <thead><tr><th>TIME ET</th><th>BIAS</th><th>SETUP</th><th>PROB</th><th>NOTE</th></tr></thead>
      <tbody id="replayRows"></tbody>
    </table></div>
  </div>

  <h2>Scan history (last 20) ${infoBtn("hist", "Scan history")}</h2>
  <div class="panel flat">
    <div class="mmwrap"><table class="mm" style="min-width: 720px">
      <thead><tr><th>TIME ET</th><th>SYMBOL</th><th>TF</th><th>BIAS</th><th>SETUP / NOTE</th><th>PROB</th><th>MS</th></tr></thead>
      <tbody id="histRows"></tbody>
    </table></div>
  </div>

  <h2>Settings</h2>
  <div class="panel">
    <div class="ctl">
      <div class="k">AI engine ${infoBtn("ai", "AI engine")}</div>
      <div class="row" style="margin-top:6px" id="aiBtns">
        <button data-ai="auto">Auto &middot; Gemini first, local backup</button>
        <button data-ai="gemini">Gemini only</button>
        <button data-ai="local">Local only</button>
      </div>
    </div>
    <div class="ctl">
      <div class="k">Slow local auto (backup model) ${infoBtn("slow", "Slow local auto")}</div>
      <div class="row" style="margin-top:6px" id="slowBtns">
        <button data-slow="1">Slow local auto &middot; OFF</button>
      </div>
    </div>
    <div class="ctl">
      <div class="k">Time frames the bot scans ${infoBtn("tfs", "Time frames")}</div>
      <div class="row" style="margin-top:6px" id="tfBtns">
        <button data-tf="M15">M15 &middot; 15 min</button>
        <button data-tf="H1">H1 &middot; 1 hour</button>
        <button data-tf="H8">H8 &middot; 8 hours</button>
      </div>
    </div>
    <div class="ctl">
      <div class="k">Signals ${infoBtn("side", "Signals")}</div>
      <div class="row" style="margin-top:6px" id="sideBtns">
        <button data-side="BOTH">Buy + sell</button>
        <button data-side="LONG">Buy only (LONG)</button>
        <button data-side="SHORT">Sell only (SHORT)</button>
      </div>
    </div>
    <div class="ctl">
      <div class="k">Local filter (saves AI calls) ${infoBtn("filter", "Local filter")}</div>
      <div class="row" style="margin-top:6px" id="filterBtns">
        <button data-filter="1">Local filter &middot; ON</button>
      </div>
      <div class="note" id="filterStat">No automatic scan has used the filter yet.</div>
    </div>
    <div class="ctl">
      <div class="k">Run now ${infoBtn("run", "Run now")}</div>
      <div class="row" style="margin-top:6px">
        <button id="runBtn" class="primary">Scan enabled now</button>
        <span id="msg" class="note" style="margin-top:0"></span>
      </div>
      <div class="note" id="runNote"></div>
    </div>
  </div>

  <h2>Coach lessons</h2>
  <div class="panel" id="lessonsCard"></div>

  ${stepNextCard("pattern")}
  ${infoPanel("what", "What this means", "<ul><li><b>Where the bot scans:</b> the pairs of your Pattern Agent widgets on the home screen. Add a widget for a pair and the bot scans that pair. Remove the last widget and the bot stops. For each pair and each time frame that is on, the bot reads the last 72 closed candles from E8 and asks the Pattern Agent once per closed candle.</li><li><b>Stop loss rule:</b> the bot sets the stop 27 to 30 pips from the entry. The most is 40 pips. If a setup needs a wider stop, the answer is NO SETUP.</li><li><b>Graded scan:</b> an old scan with a result from real candles. TP = target hit first. SL = stop hit first (a candle that touches both counts as SL). OPEN = still running. NONE = neither hit before the horizon ends.</li><li><b>Horizon:</b> 96 M15 candles = 24 hours, 24 H1 candles = 1 day, 24 H8 candles = 8 days.</li><li><b>Chance (PROB):</b> the model chance, blended with the real graded record.</li><li><b>Local filter:</b> the phone checks each new candle itself, with no AI call. The AI runs again only when price moved 10 % of ADR since the last scan, when the last scan found a signal, or after 4 candles. Turn it off in Settings.</li><li><b>AI engine:</b> Auto uses Gemini first and the local backup model when the Gemini quota is out. Gemini only waits for Gemini. Local only uses the local model.</li><li><b>The box:</b> the gold box on the Pair Chart M15 card is the Asia range (00:00-07:00 UTC = 19:00-02:00 ET): the high and low of that session. M15 setups TYP1, TYP2 and TYP3 use the Asia range. The Pair Chart H1 card has the last-week box and the H8 card the last-month box.</li><li><b>Settings:</b> settings and the latest result of each pair and time frame stay in the phone server (KV key pattern_bot).</li></ul>")}
  ${infoPanel("sig", "Pairs and time frames", "<p><b>How to read the table.</b> One row for each pair and time frame. <b>SYMBOL</b> = a pair from your Pattern Agent widgets. <b>TF</b> = the time frame. The bot scans a time frame only when it is on in Settings. <b>BIAS</b>: green LONG = buy setup, red SHORT = sell setup, grey NO SETUP. <b>PROB</b> = chance, blended with the real record (bright = 70 % or more). <b>RECORD</b> = target hit first / graded scans (shown from 3 graded scans). <b>SCAN ET</b> = time of the last scan (Eastern Time). <b>NOTE</b> = the reason, or the entry, target and stop. Scroll the table sideways to see NOTE. Research only. No orders.</p>")}
  ${infoPanel("open", "Open scans", "<p>Each LONG or SHORT scan that is still open. <b>ENTRY</b> = price at the scan. <b>LIVE</b> = price now. <b>PIPS</b> = move from entry to live (green = with the trade, red = against it). <b>TO TP</b> = progress from entry to the target, in percent (bright = 70 % or more). <b>BARS LEFT</b> = candles left before the horizon ends. If no target or stop is hit by then, the scan counts as NONE.</p><p><b>Stop loss rule:</b> the stop is 27 to 30 pips from the entry. The most is 40 pips. If a setup needs a wider stop, the answer is NO SETUP.</p>")}
  ${infoPanel("record", "Record", "<p>Results of all graded scans. The rings and numbers show how often the target was hit first.</p>")}
  ${infoPanel("tf", "By time frame", "<p><b>TP FIRST</b> = target hit first. <b>SL FIRST</b> = stop hit first. <b>OPEN</b> = still running. <b>NONE</b> = neither hit before the horizon ends. <b>HIT RATE</b> = TP first / graded scans.</p>")}
  ${infoPanel("setup", "By setup", "<p>The same result table, one row for each setup name.</p>")}
  ${infoPanel("recent", "Recent graded scans", "<p>A graded scan is an old scan with a result from real candles. <b>TP</b> = target hit first. <b>SL</b> = stop hit first (a candle that touches both counts as SL). <b>OPEN</b> = still running. <b>NONE</b> = neither hit before the horizon ends: 96 M15 candles = 24 h, 24 H1 candles = 1 day, 24 H8 candles = 8 days. <b>BARS</b> = candles the scan needed.</p>")}
  ${infoPanel("journal", "Trade journal", "<p>Log each real trade and link it to its scan. Open time = the time you log the trade. Exit time = the time you record a closed result. WIN and LOSS need an exit on the correct side of entry. OPEN and CANCELLED clear the exit. PIPS and R use the pip size and stop distance of the linked scan (or the phone chart). Trades are saved in pattern_trades. Pick a scan to fill pair, time frame, side and setup.</p><p>Real trades only. <b>TIME ET</b> = open time (tap the tooltip for the exit time when closed). <b>SCAN</b> = the linked Pattern Agent scan (time, side, chance); no scan if none. <b>PIPS</b> = move from entry to exit in pips (green = plus, red = minus). <b>R</b> = pips divided by the stop distance (risk). Each trade keeps the AI brief and answer of its scan next to the real result. Closed trades become learning examples. The bot places no orders. This is a research journal only.</p>")}
  ${infoPanel("replay", "Replay test", "<p>Runs the agent on 6 older cuts of the current chart (8, 20, 32, 44, 56 and 68 candles back): the first pair of your widgets on the first time frame that is on. It makes 6 real AI calls and shares the hourly limit. Nothing is saved in the record. Replay uses Gemini; it is off in Local only mode and while the daily Gemini cap is reached.</p>")}
  ${infoPanel("hist", "Scan history", "<p>Every scan the bot ran (auto and Run now), newest first: time in ET, pair, time frame, bias, setup name (or the error / note), chance and run time in ms (MS). <b>ERROR</b> = the AI call failed for that bar. The bot tries again on the next closed candle.</p>")}
  ${infoPanel("ai", "AI engine", "<p>Auto: Gemini runs at full speed while its quota is good. When the Gemini quota runs out, automatic Gemini scans pause. ANALYZE and the weekly review use the local backup model (Qwen3.5-0.8B on this phone). One tiny Gemini test runs every 30 minutes until Gemini answers again. Gemini only: no local backup, so automatic scans wait for Gemini. Local only: no Gemini calls for Pattern Agent scans; ANALYZE and the weekly review use the local model. In every mode there is a daily soft cap of 400 Gemini calls per UTC day. After the cap, Gemini calls pause for the rest of that day. In Auto mode the local backup then takes over (if Slow local auto is on).</p>")}
  ${infoPanel("slow", "Slow local auto", "<p>When the local model is the active engine (Local only, or Auto with the Gemini quota out), this lets the bot scan slowly on the local model. M15 only. The first 2 pairs of your widgets. One scan at a time in the background. At most one scan every 20 minutes. Only while the phone charges. Only 22:00-07:00 ET. At most 18 scans a day. Each local scan takes 2-4 minutes. The 2-minute tick and the level alerts keep running. Off by default.</p>")}
  ${infoPanel("tfs", "Time frames", "<p>A time frame that is on gets one scan per closed candle: M15 every 15 minutes, H1 every hour, H8 every 8 hours. Your Pattern Agent widget has three time frame buttons (M15 is the default). Its blue ANALYZE button scans that pair on the selected time frame at once. M15 is the time frame of the Asia range TYP1, TYP2 and TYP3 setups.</p>")}
  ${infoPanel("side", "Signals", "<p>Buy only: a SELL setup shows NO SETUP. Sell only: a BUY setup shows NO SETUP. The filter applies to bot scans and to a tap on a widget.</p>")}
  ${infoPanel("filter", "Local filter", "<p>After each automatic AI scan, the phone keeps the price and the bar of that scan. On the next closed candles it checks the chart itself, with no AI call. The AI runs again only when price moved 10 % of ADR since that scan, when the last scan found a signal (LONG / SHORT), or when 4 candles passed since that scan. Other candles are skipped. A widget ANALYZE tap and Scan enabled now always call the AI.</p>")}
  ${infoPanel("run", "Run now", "<p>One AI scan for each pair of your widgets and each time frame that is on, on the last closed candle (it does not wait for a new candle). It uses 1 AI call per pair and time frame and shares the hourly limit (120 scans) with the bot. The local filter is not used here.</p>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var V = null;
  var running = false;
  var replaying = false;
  var trEditing = null;
  var trBusy = false;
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
    var aim = s.aiMode === "gemini" ? "gemini" : s.aiMode === "local" ? "local" : "auto";
    var quotaOut = !!(V.ai && V.ai.quotaOut);
    var callsToday = V.ai && V.ai.geminiCallsToday != null ? V.ai.geminiCallsToday : 0;
    var dayCap = V.ai && V.ai.geminiCap ? V.ai.geminiCap : 0;
    var capped = !!(V.ai && V.ai.geminiCapped);
    var gemPaused = quotaOut || capped;
    var slowOn = s.localAuto === true;
    var autoBlocked = (aim === "local" && !slowOn) || (gemPaused && (aim === "gemini" || (aim === "auto" && !slowOn)));
    var botOff = !pairs.length || !onTfs.length || autoBlocked;
    var killOff = !!(V.kill && V.kill.off);
    $("state").textContent = killOff ? "PAUSED" : !pairs.length ? "NO PAIRS" : !onTfs.length ? "BOT OFF" : autoBlocked ? "PAUSED" : "BOT ON";
    $("state").className = "pill " + (botOff || killOff ? "gray" : "green");
    $("info").textContent = pairs.length + " pair" + (pairs.length === 1 ? "" : "s") + " · " + (onTfs.length ? onTfs.join(" + ") : "no time frame on") + " · " + (s.side === "BOTH" ? "buy + sell" : s.side === "LONG" ? "buy only" : "sell only") + " · local filter " + (s.localFilter !== false ? "ON" : "OFF") + " · AI " + (aim === "auto" ? "auto" : aim === "gemini" ? "Gemini only" : "local only") + (slowOn ? " + slow local" : "") + (V.lastAutoAt ? " · last bot run " + etFull(V.lastAutoAt) : "") + (quotaOut ? " · Gemini quota out" + (aim === "gemini" ? " (Gemini only: scans paused)" : aim === "local" ? "" : slowOn ? " (slow local auto on)" : " (slow local auto off)") : "") + (dayCap ? " · Gemini calls today " + callsToday + "/" + dayCap : "") + (capped ? " · daily cap reached" : "");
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
    var ab = $("aiBtns").querySelectorAll("button[data-ai]");
    for (var ai = 0; ai < ab.length; ai++) ab[ai].className = ab[ai].getAttribute("data-ai") === aim ? "on" : "off";
    var slb = $("slowBtns").querySelector("button[data-slow]");
    if (slb) {
      slb.className = slowOn ? "on" : "off";
      slb.textContent = "Slow local auto · " + (slowOn ? "ON" : "OFF");
    }
    var rn = $("runNote");
    if (rn) rn.textContent = (aim === "local" || (aim === "auto" && capped)) ? (aim === "local" ? "Local only mode: " : "Daily Gemini cap reached: ") + "Scan enabled now starts one slow local M15 scan (first pair of your widgets) in the background. The local model takes 2-4 minutes; the result appears in the signal table and the scan history. No Gemini call is made." : "";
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

    if (killOff) { $("banner").className = "banner warn"; $("banner").textContent = "Kill switch is OFF: scans, ANALYZE, replay and the weekly review are paused. Turn it ON on the home screen widget."; }
    else if (!pairs.length) { $("banner").className = "banner warn"; $("banner").textContent = "No Pattern Agent widgets on the home screen yet. Add a Pattern Agent widget for each pair the bot should scan: the pair list follows the widgets by itself."; }
    else if (!onTfs.length) { $("banner").className = "banner warn"; $("banner").textContent = "All time frames are switched off. Switch one on to let the bot scan."; }
    else if (aim === "local" && !slowOn) { $("banner").className = "banner warn"; $("banner").textContent = "Local only mode: automatic scans are off (Slow local auto is OFF). ANALYZE on a widget and the weekly review use the local model. In local mode, Scan enabled now starts one slow local M15 scan in the background."; }
    else if (aim === "local") { $("banner").className = "banner ok"; $("banner").textContent = "Local only mode: slow local auto is on. The bot scans M15 on " + pairs.slice(0, 2).join(", ") + " with the local model, one scan at a time in the background, at most one every 20 minutes, 22:00-07:00 ET, while the phone charges. No Gemini calls. ANALYZE and the weekly review use the local model."; }
    else if (quotaOut && aim === "auto" && slowOn) { $("banner").className = "banner warn"; $("banner").textContent = "Gemini quota out: slow local auto is on. The bot scans M15 on " + pairs.slice(0, 2).join(", ") + " with the local model, one scan at a time in the background, at most one every 20 minutes, 22:00-07:00 ET, while the phone charges. ANALYZE and the weekly review use the local model. One tiny Gemini test runs every 30 minutes."; }
    else if (quotaOut && aim === "auto") { $("banner").className = "banner warn"; $("banner").textContent = "Gemini quota out: automatic scans are paused. ANALYZE on a widget and the weekly review use the local model. One tiny Gemini test runs every 30 minutes. Turn on Slow local auto to scan slowly on M15 at night while the phone charges."; }
    else if (quotaOut && aim === "gemini") { $("banner").className = "banner warn"; $("banner").textContent = "Gemini quota out: automatic scans are paused (Gemini only mode, no local backup). One tiny Gemini test runs every 30 minutes until Gemini answers."; }
    else if (capped && aim === "auto" && slowOn) { $("banner").className = "banner warn"; $("banner").textContent = "Daily Gemini cap reached (" + callsToday + "/" + dayCap + " calls today): slow local auto is on. The bot scans M15 on " + pairs.slice(0, 2).join(", ") + " with the local model, one scan at a time in the background, at most one every 20 minutes, 22:00-07:00 ET, while the phone charges. ANALYZE and the weekly review use the local model. Gemini calls start again after 00:00 UTC."; }
    else if (capped && aim === "auto") { $("banner").className = "banner warn"; $("banner").textContent = "Daily Gemini cap reached (" + callsToday + "/" + dayCap + " calls today): automatic Gemini scans are paused until 00:00 UTC. ANALYZE on a widget and the weekly review use the local model. Turn on Slow local auto to scan slowly on M15 at night while the phone charges."; }
    else if (capped && aim === "gemini") { $("banner").className = "banner warn"; $("banner").textContent = "Daily Gemini cap reached (" + callsToday + "/" + dayCap + " calls today): automatic scans are paused until 00:00 UTC (Gemini only mode, no local backup)."; }
    else { $("banner").className = "banner ok"; $("banner").textContent = "Bot on: " + pairs.join(", ") + " on " + onTfs.join(" + ") + ". " + (V.nextRunAt ? "Next scan about " + hm(V.nextRunAt) + " ET (" + V.nextRunTf + ")." : "The next scan starts after the next closed candle."); }
    $("runBtn").disabled = running || killOff;
    $("replayBtn").disabled = !pairs.length || !onTfs.length || replaying || aim === "local" || capped || killOff;

    // Trade journal: tiles, scan choices, datalists and the trade table.
    var ts = V.tradeStats;
    if (ts) {
      var tl = "";
      tl += '<div class="mtile"><b>' + esc(ts.total) + '</b><span>trades · ' + esc(ts.open) + ' open</span></div>';
      tl += '<div class="mtile"><b>' + (ts.winRate === null || ts.winRate === undefined ? "-" : esc(Math.round(ts.winRate * 100) + "%")) + '</b><span>win rate · ' + esc(ts.win) + " W / " + esc(ts.loss) + " L" + (ts.be ? " / " + esc(ts.be) + " BE" : "") + '</span></div>';
      tl += '<div class="mtile"><b' + (ts.pips > 0 ? ' class="win"' : ts.pips < 0 ? ' class="loss"' : "") + '>' + esc(signed(ts.pips, 1)) + '</b><span>pips closed' + (ts.pipsCount ? " (" + esc(ts.pipsCount) + ")" : "") + '</span></div>';
      tl += '<div class="mtile"><b' + (ts.avgR > 0 ? ' class="win"' : ts.avgR < 0 ? ' class="loss"' : "") + '>' + (ts.avgR === null || ts.avgR === undefined ? "-" : esc(signed(ts.avgR, 2) + "R")) + '</b><span>avg R' + (ts.rCount ? " (" + esc(ts.rCount) + ")" : "") + '</span></div>';
      if (ts.cancelled) tl += '<div class="mtile"><b>' + esc(ts.cancelled) + '</b><span>cancelled</span></div>';
      $("trTiles").innerHTML = tl;
    } else $("trTiles").innerHTML = "";
    var sc = V.scanChoices || [];
    var trsAll = V.trades || [];
    var sig = sc.map(function (x) { return x.id; }).join(",") + "|" + pairs.join(",") + "|" + trsAll.length;
    if ($("trScan").getAttribute("data-sig") !== sig) {
      var curScan = $("trScan").value;
      var oh = '<option value="">No scan</option>';
      for (var si = 0; si < sc.length; si++) {
        var sx = sc[si];
        oh += '<option value="' + esc(sx.id) + '">' + esc(sx.e8 + " " + sx.tf + " " + sx.bias + (sx.prob != null ? " " + sx.prob + "%" : "") + " · " + hm(sx.at) + " ET") + "</option>";
      }
      $("trScan").innerHTML = oh;
      $("trScan").setAttribute("data-sig", sig);
      trSetScan(curScan);
      var pl = pairs.slice();
      for (var ti = 0; ti < trsAll.length; ti++) if (pl.indexOf(trsAll[ti].e8) < 0) pl.push(trsAll[ti].e8);
      var ph = "";
      for (var pi = 0; pi < pl.length; pi++) ph += '<option value="' + esc(pl[pi]) + '"></option>';
      $("trPairList").innerHTML = ph;
      var seenS = {}, sh = "";
      for (var qi = 0; qi < sc.length; qi++) if (sc[qi].setup && !seenS[sc[qi].setup]) { seenS[sc[qi].setup] = 1; sh += '<option value="' + esc(sc[qi].setup) + '"></option>'; }
      for (var qj = 0; qj < trsAll.length; qj++) { var su = trsAll[qj].setup; if (su && !seenS[su]) { seenS[su] = 1; sh += '<option value="' + esc(su) + '"></option>'; } }
      $("trSetupList").innerHTML = sh;
    }
    var rj = "";
    for (var ri = 0; ri < trsAll.length; ri++) {
      var tj = trsAll[ri];
      var sideCls = tj.side === "LONG" ? "pfl" : "pfh";
      var resCls = tj.result === "WIN" ? "pfl" : tj.result === "LOSS" ? "pfh" : tj.result === "OPEN" ? "rt" : "off";
      var pipsCls = tj.pips === null || tj.pips === undefined ? "off" : tj.pips > 0 ? "up" : tj.pips < 0 ? "dn" : "off";
      var rCls = tj.r === null || tj.r === undefined ? "off" : tj.r > 0 ? "up" : tj.r < 0 ? "dn" : "off";
      var scanTxt = tj.scan ? hm(tj.scan.at) + " ET " + tj.scan.bias + (tj.scan.prob != null ? " " + tj.scan.prob + "%" : "") : tj.scanId ? tj.scanId : "no scan";
      rj += "<tr>" +
        td("rt", esc(hm(tj.at)) + " ET", tj.exitAt ? "Closed " + etFull(tj.exitAt) : "Open trade") +
        td("sym", esc(tj.e8)) +
        td("rt", esc(tj.tf)) +
        td(sideCls, esc(tj.side)) +
        td("name", esc(tj.setup || "-")) +
        td("rt", esc(px(tj.entry))) +
        td("rt", esc(px(tj.stop))) +
        td("rt", esc(px(tj.target))) +
        td(tj.size != null ? "rt" : "off", tj.size != null ? esc(String(tj.size)) : "-") +
        td(tj.exit != null ? "rt" : "off", tj.exit != null ? esc(px(tj.exit)) : "-") +
        td(resCls, esc(tj.result)) +
        td(pipsCls, tj.pips === null || tj.pips === undefined ? "-" : esc(signed(tj.pips, 1))) +
        td(rCls, tj.r === null || tj.r === undefined ? "-" : esc(signed(tj.r, 2))) +
        td(tj.scan ? "rt" : "off", esc(scanTxt)) +
        td("note", esc(tj.notes || "-")) +
        td("act", '<button data-tredit="' + esc(tj.id) + '">Edit</button> <button data-trdel="' + esc(tj.id) + '">X</button>', tj.id) +
        "</tr>";
    }
    $("trRows").innerHTML = rj || '<tr><td class="sym">-</td><td class="off note" colspan="15">No trades logged yet. Fill the form above and press Log trade.</td></tr>';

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
    for (var k = 0; k < tiles.length; k++) tht += '<div class="mtile"><b' + (tiles[k][2] ? ' class="' + tiles[k][2] + '"' : "") + ">" + tiles[k][0] + "</b><span>" + tiles[k][1] + "</span></div>";
    $("tiles").innerHTML = tht;

    // Top tiles (shared theme): pairs, open scans, graded scans with hit-rate ring, journal trades.
    var tsTop = V.tradeStats;
    var ovHit = (ov.hit === null || ov.hit === undefined || !isFinite(ov.hit)) ? null : Math.round(ov.hit * 100);
    $("ptiles").innerHTML =
      uiTile({ label: "Pairs scanned", value: pairs.length, sub: onTfs.length ? onTfs.join(" + ") : "no time frame on" }) +
      uiTile({ label: "Open scans", value: (V.open || []).length, sub: "running now" }) +
      uiTile({ label: "Graded scans", value: ov.graded, sub: ovHit === null ? "no result yet" : "hit rate " + ovHit + "%", pct: ovHit, pctLabel: ovHit === null ? "" : ovHit + "%" }) +
      uiTile({ label: "Journal trades", value: tsTop ? tsTop.total : 0, sub: tsTop && tsTop.open ? tsTop.open + " open" : "real trades" });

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
      var lh = '<div class="note">Last review: ' + esc(L.at ? new Date(L.at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "-") + " · based on " + esc(L.basedOn || 0) + " graded scans" + (L.model ? " · " + esc(L.model) : "") + "</div><ul>";
      for (var m = 0; m < L.lessons.length; m++) lh += "<li>" + esc(L.lessons[m]) + "</li>";
      $("lessonsCard").innerHTML = lh + "</ul>";
    } else {
      $("lessonsCard").innerHTML = '<span class="note">No lessons yet. The coach review runs on Sunday after 10:00 UTC when at least 5 new scans are graded.</span>';
    }
  }

  function px(v) {
    if (v === null || v === undefined || !isFinite(v)) return "-";
    var s = Number(v).toFixed(5).replace(/0+$/, "").replace(/\.$/, "");
    return s === "" || s === "-" ? "0" : s;
  }
  function signed(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return "-";
    return (v > 0 ? "+" : "") + Number(v).toFixed(d);
  }
  function trMsg(t, err) { $("trMsg").textContent = t || ""; $("trMsg").style.color = err ? "#FF8FA3" : "#A79FC8"; }
  function trSetScan(id) {
    var sel = $("trScan");
    sel.value = id || "";
    if (id && sel.value !== id) {
      var o = document.createElement("option");
      o.value = id;
      o.textContent = id + " (older scan)";
      sel.appendChild(o);
      sel.value = id;
    }
  }
  function trNumIn(id) {
    var v = String($(id).value == null ? "" : $(id).value).trim();
    if (v === "") return null;
    var n = Number(v);
    return isFinite(n) ? n : v;
  }
  function trSyncResult() {
    var closed = ["WIN", "LOSS", "BE"].indexOf($("trResult").value) >= 0;
    $("trExit").disabled = !closed;
    if (!closed) $("trExit").value = "";
  }
  function trResetForm(keepMarket) {
    trEditing = null;
    $("trSave").textContent = "Log trade";
    $("trSave").disabled = false;
    $("trCancel").style.display = "none";
    $("trEntry").value = "";
    $("trStop").value = "";
    $("trTarget").value = "";
    $("trSize").value = "";
    $("trExit").value = "";
    $("trSetup").value = "";
    $("trNotes").value = "";
    $("trScan").value = "";
    $("trResult").value = "OPEN";
    if (!keepMarket) $("trPair").value = "";
    trSyncResult();
  }
  function trRowFind(id) {
    var list = (V && V.trades) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function msg(t, err) { $("msg").textContent = t || ""; $("msg").style.color = err ? "#FF8FA3" : "#A79FC8"; }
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
  $("trResult").addEventListener("change", trSyncResult);
  $("trScan").addEventListener("change", function () {
    var id = $("trScan").value;
    if (!id || !V) return;
    var sc = V.scanChoices || [];
    for (var i = 0; i < sc.length; i++) {
      if (sc[i].id !== id) continue;
      $("trPair").value = sc[i].e8;
      $("trTf").value = sc[i].tf;
      if (sc[i].bias === "LONG" || sc[i].bias === "SHORT") $("trSide").value = sc[i].bias;
      if (sc[i].setup) $("trSetup").value = sc[i].setup;
      break;
    }
  });
  $("trSave").addEventListener("click", function () {
    if (trBusy || !V) return;
    var body = {
      e8: String($("trPair").value || "").trim().toUpperCase(),
      tf: $("trTf").value,
      side: $("trSide").value,
      entry: trNumIn("trEntry"),
      stop: trNumIn("trStop"),
      target: trNumIn("trTarget"),
      size: trNumIn("trSize"),
      exit: trNumIn("trExit"),
      result: $("trResult").value,
      setup: $("trSetup").value,
      notes: $("trNotes").value,
      scanId: $("trScan").value
    };
    if (trEditing) body.id = trEditing;
    trBusy = true;
    $("trSave").disabled = true;
    trMsg("Saving the trade...");
    post("/api/pattern/trades", body).then(function (r) {
      trBusy = false;
      $("trSave").disabled = false;
      if (!r || !r.ok) { trMsg((r && r.error) || "Save failed", true); return; }
      var saved = r.trade || {};
      V = r;
      render();
      trResetForm(true);
      trMsg("Trade saved: " + saved.e8 + " " + saved.tf + " " + saved.side + " " + saved.result + (saved.pips != null ? " · " + signed(saved.pips, 1) + " pips" : "") + ".");
    }).catch(function (e) { trBusy = false; $("trSave").disabled = false; trMsg("Save failed: " + e, true); });
  });
  $("trCancel").addEventListener("click", function () {
    trResetForm(true);
    trMsg("Edit cancelled.");
  });
  $("trRows").addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var ed = t.getAttribute("data-tredit");
    var dl = t.getAttribute("data-trdel");
    if (ed) {
      var tr = trRowFind(ed);
      if (!tr) return;
      trEditing = tr.id;
      $("trPair").value = tr.e8;
      $("trTf").value = tr.tf;
      $("trSide").value = tr.side;
      $("trResult").value = tr.result;
      $("trEntry").value = tr.entry;
      $("trStop").value = tr.stop;
      $("trTarget").value = tr.target;
      $("trSize").value = tr.size != null ? tr.size : "";
      $("trExit").value = tr.exit != null ? tr.exit : "";
      $("trSetup").value = tr.setup || "";
      $("trNotes").value = tr.notes || "";
      trSetScan(tr.scanId || "");
      $("trSave").textContent = "Save changes";
      $("trCancel").style.display = "";
      trSyncResult();
      trMsg("Editing trade " + tr.id + ". Save changes to close or fix it.");
      if ($("trForm").scrollIntoView) $("trForm").scrollIntoView({ block: "start" });
    } else if (dl) {
      if (!window.confirm("Delete this trade? This cannot be undone.")) return;
      trMsg("Deleting the trade...");
      post("/api/pattern/trades/delete", { id: dl }).then(function (r) {
        if (!r || !r.ok) { trMsg((r && r.error) || "Delete failed", true); return; }
        V = r;
        render();
        if (trEditing === dl) trResetForm(true);
        trMsg("Trade deleted.");
      }).catch(function (e) { trMsg("Delete failed: " + e, true); });
    }
  });
  $("aiBtns").addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("button[data-ai]") : null;
    if (!b || !V || !V.settings) return;
    var mode = b.getAttribute("data-ai");
    if ((V.settings.aiMode || "auto") === mode) return;
    msg("Saving the AI engine...");
    post("/api/pattern/settings", { aiMode: mode }).then(function (r) { after(r, mode === "auto" ? "AI engine: Auto (Gemini first, local backup)." : mode === "gemini" ? "AI engine: Gemini only (no local backup)." : "AI engine: Local only (no Gemini calls for Pattern Agent scans)."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("slowBtns").addEventListener("click", function () {
    if (!V || !V.settings) return;
    var next = V.settings.localAuto !== true;
    msg("Saving Slow local auto...");
    post("/api/pattern/settings", { localAuto: next }).then(function (r) { after(r, next ? "Slow local auto on: M15, first 2 pairs, one scan at a time in the background, at most one every 20 minutes, 22:00-07:00 ET, only while the phone charges, at most 18 scans a day." : "Slow local auto off: no automatic local scans."); }).catch(function (e) { msg("Save failed: " + e, true); });
  });
  $("runBtn").addEventListener("click", function () {
    if (running) return;
    if (V && V.kill && V.kill.off) { msg("Kill switch is OFF: turn it ON on the home screen widget.", true); return; }
    running = true;
    $("runBtn").disabled = true;
    msg("Running the AI scans... this can take a few seconds per pair and time frame.");
    post("/api/pattern/run", {}).then(function (r) {
      running = false;
      $("runBtn").disabled = !!(V && V.kill && V.kill.off);
      if (r && r.ok) {
        V = r; render();
        var sc = r.scan || {};
        if (sc.localAuto && sc.localAuto.started) {
          msg("Local scan started in the background: " + sc.localAuto.pair + " " + sc.localAuto.tf + ". The local model takes 2-4 minutes; the result appears in the signal table and the scan history.");
        } else if (sc.reason === "local auto busy") {
          msg("A local scan is already running. Try again when it finishes.", true);
        } else if (sc.reason === "gemini daily cap reached") {
          msg("Daily Gemini cap reached: no more Gemini calls until 00:00 UTC (Gemini only mode, no local backup).", true);
        } else {
          msg("Scans: " + (sc.scans || 0) + " ok, " + (sc.failed || 0) + " failed" + (sc.skippedScans ? ", " + sc.skippedScans + " skipped (hour limit)" : "") + ".");
          if (sc.failed) $("msg").style.color = "#FF8FA3";
        }
      } else msg((r && r.error) || "Scan failed", true);
    }).catch(function (e) { running = false; $("runBtn").disabled = !!(V && V.kill && V.kill.off); msg("Scan failed: " + e, true); });
  });

  function replayTf() {
    if (!V) return "M15";
    var tfs = V.tfs || ["M15", "H1", "H8"];
    for (var i = 0; i < tfs.length; i++) if (V.settings && V.settings.tfs && V.settings.tfs[tfs[i]]) return tfs[i];
    return "M15";
  }
  $("replayBtn").addEventListener("click", function () {
    if (replaying || !V || !V.pairs || !V.pairs.length) return;
    if (V.settings && V.settings.aiMode === "local") { $("replayMsg").textContent = "Replay uses Gemini. It is off in Local only mode; switch the AI engine to Auto or Gemini only to use it."; $("replayMsg").style.color = "#FF8FA3"; return; }
    replaying = true;
    $("replayBtn").disabled = true;
    var e8 = V.pairs[0], tf = replayTf();
    $("replayMsg").textContent = "Replaying " + e8 + " " + tf + "... 6 AI calls, this can take up to a minute.";
    $("replayMsg").style.color = "#A79FC8";
    post("/api/pattern/replay", { e8: e8, tf: tf }).then(function (r) {
      replaying = false;
      $("replayBtn").disabled = false;
      if (!r || !r.ok) { $("replayMsg").textContent = (r && r.error) || "Replay failed"; $("replayMsg").style.color = "#FF8FA3"; return; }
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
      $("replayMsg").style.color = "#A79FC8";
    }).catch(function (e) { replaying = false; $("replayBtn").disabled = false; $("replayMsg").textContent = "Replay failed: " + e; $("replayMsg").style.color = "#FF8FA3"; });
  });

  function load() {
    return fetch("/api/pattern/bot", { headers: headers(false), cache: "no-store" }).then(function (r) { return r.json(); }).then(function (v) {
      V = v; render();
    }).catch(function (e) {
      $("banner").className = "banner err";
      $("banner").textContent = "Cannot load the Pattern Agent bot: " + e;
    });
  }
  trResetForm(true);
  load();
  setInterval(function () { if (!running) load(); }, 15000);
})();
${UI_FX_JS}
</script>
</body>
</html>`;
