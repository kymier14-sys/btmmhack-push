// High Low Alerts dashboard page (GET / of the worker / phone server).
// Page HTML/CSS/JS only. Data: GET /api/status (switches + per symbol levels
// week / month / asia with ARMED / FIRED / BEYOND states). Buttons:
//   POST /api/alert-switches { week|month|asia: true|false } (x-ui-key: UI_KEY)
//   POST /api/selection      { symbols: [...] }                (x-ui-key: UI_KEY)
// Layout = web Option 3: compact 3-switch strip + a HIGH / LOW matrix per pair
// (last week, last month, Asia 15m 00:00-07:00 UTC). Research only, no orders.
// Not financial advice.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";

export const HIGH_LOW_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1220">
<title>BTMMHACK - High Low Alerts</title>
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
  a.btn, button { background: #17325a; color: #e6edf6; border: 1px solid #2b4e82; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-decoration: none; font-family: inherit; }
  button:disabled { opacity: .5; cursor: default; }
  button.small { padding: 4px 8px; font-size: 11px; }
  button.primary { background: #1f5aa8; border-color: #4da3ff; color: #fff; font-weight: 700; }
  main { padding: 10px 10px 40px; max-width: 440px; margin: 0 auto; }
  h2 { font-size: 14px; margin: 16px 0 6px; color: #b8d4f5; }
  .sechead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .sechead h2 { margin-bottom: 6px; }
  .cap { color: #8aa0bd; font-size: 11px; }
  .panel { background: #0f1827; border: 1px solid #1d2b44; border-radius: 12px; padding: 9px 11px; margin-top: 8px; }
  .note { color: #7f95b3; font-size: 11px; margin-top: 6px; line-height: 1.5; }
  .note.err { color: #ffb3bd; }
  .swrow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 6px; }
  .swcard { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 4px; border-radius: 10px; background: #101a2d; border: 1px solid #1d2b44; text-align: center; color: #e6edf6; cursor: pointer; }
  .swcard.on { background: #0f2a1c; border-color: #2e9e57; }
  .swcard .pill { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .4px; padding: 2px 8px; border-radius: 999px; }
  .swcard.on .pill { background: #2e9e44; color: #f4f8fc; }
  .swcard.off .pill { background: #55677c; color: #f4f8fc; }
  .swcard .nm { font-size: 11px; font-weight: 700; line-height: 1.25; }
  .swcard .sb { font-size: 9.5px; color: #8aa0bd; line-height: 1.25; }
  .card { background: #0f1827; border: 1px solid #1d2b44; border-radius: 12px; padding: 9px 10px; margin-top: 8px; }
  .cardhead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
  .cardhead b { font-size: 15px; }
  .cardhead .px { font-variant-numeric: tabular-nums; color: #e6edf6; font-size: 14px; font-weight: 600; }
  .matrix { display: flex; flex-direction: column; gap: 4px; }
  .mhead { display: grid; grid-template-columns: 74px 1fr 1fr; gap: 4px; }
  .mhead div { text-align: center; color: #8aa0bd; font-size: 10px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; }
  .mrow { display: grid; grid-template-columns: 74px 1fr 1fr; gap: 4px; align-items: center; }
  .mrow .ml { color: #8aa0bd; font-size: 10px; font-weight: 700; letter-spacing: .3px; }
  .mrow.dim { opacity: .45; }
  .cell { display: flex; align-items: center; justify-content: space-between; gap: 4px; background: #0b1220; border: 1px solid #1d2b44; border-radius: 7px; padding: 4px 6px; min-height: 26px; }
  .cell .lvl { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .chip { display: inline-block; font-size: 9.5px; font-weight: 800; letter-spacing: .3px; padding: 2px 5px; border-radius: 5px; white-space: nowrap; }
  .chip.armed { background: #3d4b5c; color: #e6edf5; }
  .chip.fired-hi { background: #c0392b; color: #ffffff; }
  .chip.fired-lo { background: #1e86e0; color: #ffffff; }
  .chip.beyond { background: #f2c94c; color: #12161d; }
  .chip.none { background: #18232f; color: #7c8b9e; }
  .mrow.dim .chip { background: #55677c; color: #c7d2df; }
  .more { display: block; width: 100%; margin-top: 8px; background: #101a2d; }
  .al { display: flex; gap: 8px; align-items: baseline; padding: 6px 8px; border-left: 3px solid #cfa93c; background: #0b1220; border-radius: 6px; margin-top: 5px; font-size: 12px; }
  .al.high { border-left-color: #c0392b; }
  .al.low { border-left-color: #1e86e0; }
  .al.muted { border-left-color: #55677c; color: #8aa0bd; }
  .al .t { color: #8aa0bd; font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .grp { margin-top: 6px; }
  .grp b { display: block; font-size: 12px; color: #b8d4f5; margin-bottom: 3px; }
  .pgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
  .chk { display: flex; align-items: center; gap: 6px; font-size: 12px; padding: 3px 0; }
  .chk input { accent-color: #2e9e44; }
  .legend { color: #7f95b3; font-size: 11px; margin-top: 12px; line-height: 1.6; }
  .legend b { color: #b8d4f5; }
  @media (max-width: 360px) { .mrow, .mhead { grid-template-columns: 64px 1fr 1fr; } }
${UI_FX_CSS}
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 68"><rect width="78" height="68" rx="11" fill="#fff"/><g transform="translate(2,1)"><path d="M25.5,33.5L47.5,11L54,30L65,10.5" fill="none" stroke="#F15A24" stroke-width="6.2"/><path d="M68.5,4.2L68.7,12.6L61.3,8.4Z" fill="#F15A24"/><path d="M19.5,57.5L44.5,27.5L54,51L67,26.5" fill="none" stroke="#2BA9E0" stroke-width="5.4"/><path d="M70.5,20L70.5,28.4L63.5,24.6Z" fill="#2BA9E0"/><path d="M3.8,34H11.8L10.2,49.3H2.2Z" fill="#0E2C5E"/><path d="M12.4,21.9H16.8L16.6,29.2H12.1Z" fill="#F15A24"/><path d="M15.8,30.4H20.4L19.4,39.3H14.8Z" fill="#2BA9E0"/><path d="M23.5,23.5H32.5L31,38H22Z" fill="#F15A24"/><path d="M16,43.5H27L23.8,63H13.2Z" fill="#0E2C5E"/></g></svg></span><h1><span>BTMMHACK</span> &middot; High Low Alerts</h1></div>
  <div class="sub" id="sub">E8 Markets candles &middot; checked every 2 min</div>
  <div class="sub">ARMED = waiting &middot; FIRED = touched &middot; BEYOND = 25+ pips past</div>
  <div class="row">
    <button type="button" id="soundBtn">Enable sound + browser alerts</button>
    <a class="btn" href="/tracker">Peak Formations &rarr;</a>
  </div>
  <div class="sub" id="lastCheck">last check -</div>
  <div class="note" id="msg"></div>
</header>
<main>
  <div class="sechead"><h2>Alerts to receive</h2><span class="cap">tap to switch</span></div>
  <div class="swrow" id="switches">
    <button type="button" class="swcard on" id="sw_week" data-sw="week" aria-pressed="true"><span class="pill" id="sw_week_pill">ON</span><span class="nm">Last week high &amp; low</span><span class="sb">H1 box &middot; high and low touches</span></button>
    <button type="button" class="swcard on" id="sw_month" data-sw="month" aria-pressed="true"><span class="pill" id="sw_month_pill">ON</span><span class="nm">Last month high &amp; low</span><span class="sb">H8 box &middot; high and low touches</span></button>
    <button type="button" class="swcard on" id="sw_asia" data-sw="asia" aria-pressed="true"><span class="pill" id="sw_asia_pill">ON</span><span class="nm">Asian range 15m high &amp; low</span><span class="sb">M15 &middot; 00:00&ndash;07:00 UTC</span></button>
  </div>

  <div class="sechead"><h2>Status</h2><button type="button" class="small" id="pairsBtn">Pairs (0) &rsaquo;</button></div>
  <div class="panel" id="pairsPanel" style="display:none">
    <div class="note" style="margin-top:0">Tap the pairs to follow. Only the selected pairs are checked; maximum 12 at the same time.</div>
    <div id="pairGroups"></div>
    <div class="row"><button type="button" class="primary" id="saveBtn">Save pairs</button><span class="note" id="saveMsg"></span></div>
    <div class="note" id="saveNote"></div>
  </div>

  <div id="cards"></div>

  <h2>Recent alerts</h2>
  <div class="panel" id="recent"><div class="note">No alerts yet.</div></div>

  <div class="legend">
    <b>How it works:</b> three alert levels: last week high and low (H1 box), last month high and low (H8 box) and the Asia range 15m high and low (00:00&ndash;07:00 UTC, M15). <b>ARMED</b> = price waits for the level. <b>FIRED</b> = price touched the level. <b>BEYOND</b> = price went 25 pips or more past the level. When price comes back to the level after a sweep, a second alert (leg B, potential second leg) is sent. The three switches only stop phone alerts for that level; the states keep updating. This page asks the phone server once every 30 s; the phone server checks the market every 2 minutes. Research only, no orders. Not financial advice.
  </div>
</main>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var V = null;
  var swBusy = false;
  var showAll = false;
  var cat = null;
  var catOpen = false;
  var soundOn = false;
  var audio = null;
  var seen = {};
  var booted = false;
  var TMF = null, TMS = null;
  try {
    TMF = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    TMS = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  } catch (e) {}

  function headers(post) {
    var h = { "Accept": "application/json" };
    if (post) h["Content-Type"] = "application/json";
    if (KEY) h["x-ui-key"] = KEY;
    return h;
  }
  function getJSON(path) {
    return fetch(path, { headers: headers(false), cache: "no-store" }).then(function (r) { return r.json(); });
  }
  function post(path, body) {
    return fetch(path, { method: "POST", headers: headers(true), body: JSON.stringify(body || {}) }).then(function (r) { return r.json(); });
  }
  function hm(sec) {
    if (!sec) return "-";
    try { return TMF ? TMF.format(new Date(sec * 1000)) : new Date(sec * 1000).toISOString().slice(11, 16); } catch (e) { return "-"; }
  }
  function hms(sec) {
    if (!sec) return "-";
    try { return (TMS ? TMS.format(new Date(sec * 1000)) : new Date(sec * 1000).toISOString().slice(11, 19)) + " ET"; } catch (e) { return "-"; }
  }
  function msg(t, err) {
    var el = $("msg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "note" + (err ? " err" : "");
  }
  function fmt(v, prec) {
    if (typeof v !== "number" || !isFinite(v)) return "-";
    var p = Math.max(0, Math.min(8, typeof prec === "number" ? prec : 2));
    return v.toFixed(p);
  }
  function chip(side, state) {
    var st = String(state === null || state === undefined ? "" : state).toUpperCase();
    var cls = "none", tx = "-";
    if (st === "ARMED" || st === "FIRED" || st === "BEYOND") {
      tx = st;
      cls = st === "FIRED" ? (side === "LOW" ? "fired-lo" : "fired-hi") : st.toLowerCase();
    }
    return '<span class="chip ' + cls + '">' + tx + '</span>';
  }
  function cell(lv, side, state, prec) {
    return '<div class="cell"><span class="lvl">' + fmt(lv, prec) + '</span>' + chip(side, state) + '</div>';
  }
  function mrow(label, g, on, prec) {
    var o = g || {};
    return '<div class="mrow' + (on ? "" : " dim") + '"><div class="ml">' + label + '</div>' +
      cell(o.high, "HIGH", o.hiState, prec) + cell(o.low, "LOW", o.loState, prec) + '</div>';
  }
  function card(s, sw) {
    var lv = s.levels || {};
    var prec = s.prec;
    return '<div class="card"><div class="cardhead"><b>' + esc(s.name || s.e8) + '</b><span class="px">' + fmt(s.price, prec) + '</span></div>' +
      '<div class="matrix"><div class="mhead"><div></div><div>HIGH</div><div>LOW</div></div>' +
      mrow("LAST WEEK", lv.week, sw.week !== false, prec) +
      mrow("LAST MONTH", lv.month, sw.month !== false, prec) +
      mrow("ASIA 15M", lv.asia, sw.asia !== false, prec) +
      '</div></div>';
  }
  function alertText(a) {
    var name = a.name || a.sym || "?";
    var lvl = fmt(a.level, a.prec);
    var edge = a.edge || ((a.tf || "") + " " + String(a.side || "").toLowerCase());
    if (a.leg === "B") return name + " back at " + edge + " " + lvl + " after a " + (a.sweepPips || 0) + "-pip sweep";
    return name + " touched " + edge + " " + lvl;
  }

  function swOf() {
    return (V && V.switches) || { week: true, month: true, asia: true };
  }

  function render() {
    if (!V) return;
    if (!V.ok) { msg("Status error: " + (V.error || "bad reply"), true); return; }
    var syms = V.symbols || [];
    var sw = swOf();
    $("sub").textContent = "E8 Markets candles \\u00b7 checked every 2 min \\u00b7 " + syms.length + " pair" + (syms.length === 1 ? "" : "s");
    $("lastCheck").textContent = "last check " + hms(V.lastRun || V.now);
    var keys = ["week", "month", "asia"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var on = sw[k] !== false;
      var el = $("sw_" + k);
      if (!el) continue;
      el.className = "swcard " + (on ? "on" : "off");
      el.setAttribute("aria-pressed", on ? "true" : "false");
      el.disabled = swBusy;
      var pl = $("sw_" + k + "_pill");
      if (pl) pl.textContent = on ? "ON" : "OFF";
    }
    $("pairsBtn").textContent = "Pairs (" + syms.length + ") \\u203a";
    var html = "";
    if (syms.length) {
      var lim = showAll ? syms.length : Math.min(2, syms.length);
      for (var j = 0; j < lim; j++) html += card(syms[j], sw);
      if (syms.length > 2) {
        html += '<button type="button" class="more" id="moreBtn">' + (showAll ? "Show fewer pairs" : "\\u2026 " + (syms.length - 2) + " more pairs") + '</button>';
      }
    } else {
      html = '<div class="panel"><div class="note">No pairs selected. Tap Pairs to pick the pairs.</div></div>';
    }
    $("cards").innerHTML = html;

    var al = (V.alerts || []).slice(0, 6);
    var ah = "";
    for (var m = 0; m < al.length; m++) {
      var a = al[m] || {};
      var cls = a.side === "HIGH" ? "high" : a.side === "LOW" ? "low" : "";
      if (a.muted) cls += " muted";
      ah += '<div class="al ' + cls + '"><span class="t">' + hm(a.t) + ' ET</span><span>' + esc(alertText(a)) + (a.muted ? " (alerts off)" : "") + '</span></div>';
    }
    $("recent").innerHTML = ah || '<div class="note">No alerts yet.</div>';
  }

  // ---- sound + browser notifications for new alerts ----
  function beep() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audio) audio = new AC();
      if (audio.state === "suspended" && audio.resume) audio.resume();
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
      o.connect(g);
      g.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.36);
    } catch (e) {}
  }
  function noteAlert(a) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      var n = new Notification(a.title || "High Low Alerts", { body: alertText(a), tag: "btmm-" + (a.id || "") });
      n.onclick = function () { try { window.focus(); n.close(); } catch (e) {} };
    } catch (e) {}
  }
  function soundBtnText() {
    var b = $("soundBtn");
    if (b) b.textContent = soundOn ? "Sound + browser alerts ON (tap to stop)" : "Enable sound + browser alerts";
  }
  function checkNew() {
    var al = (V && V.alerts) || [];
    for (var i = al.length - 1; i >= 0; i--) {
      var a = al[i] || {};
      var id = a.id || (String(a.sym || "") + "|" + a.t + "|" + a.side);
      if (seen[id]) continue;
      seen[id] = true;
      if (a.muted) continue;
      if (booted && soundOn) { beep(); noteAlert(a); }
    }
    booted = true;
  }

  // ---- data load + 30 s poll ----
  function load() {
    return getJSON("/api/status").then(function (d) {
      V = d;
      if (V && V.ok) {
        checkNew();
        render();
        if (V.fatal) msg("Feed error: " + V.fatal, true); else if (!swBusy) msg("");
      } else {
        msg("Status error: " + ((V && V.error) || "bad reply"), true);
      }
    }).catch(function (e) { msg("Status failed: " + e, true); });
  }

  // ---- three alert switches ----
  $("switches").addEventListener("click", function (ev) {
    var el = ev.target;
    while (el && el !== this && !(el.getAttribute && el.getAttribute("data-sw"))) el = el.parentNode;
    if (!el || el === this) return;
    var grp = el.getAttribute("data-sw");
    if (!grp || swBusy || !V) return;
    var cur = swOf();
    var body = {};
    body[grp] = !(cur[grp] !== false);
    swBusy = true;
    render();
    post("/api/alert-switches", body).then(function (r) {
      swBusy = false;
      if (r && r.ok && r.switches) {
        if (!V.switches) V.switches = {};
        V.switches.week = r.switches.week !== false;
        V.switches.month = r.switches.month !== false;
        V.switches.asia = r.switches.asia !== false;
        msg("");
        render();
      } else {
        msg((r && r.error) || "Could not save the switch.", true);
        render();
      }
    }).catch(function (e) {
      swBusy = false;
      msg("Save failed: " + e, true);
      render();
    });
  });

  // ---- pairs panel ----
  function renderPairs() {
    if (!cat || !cat.ok) {
      $("pairGroups").innerHTML = '<div class="note">' + esc((cat && cat.error) || "Could not load the pair list.") + '</div>';
      return;
    }
    var sel = {};
    var cur = cat.selected || [];
    for (var i = 0; i < cur.length; i++) sel[cur[i]] = true;
    var html = "";
    var groups = cat.groups || [];
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g] || {};
      var items = grp.items || [];
      if (!items.length) continue;
      html += '<div class="grp"><b>' + esc(grp.label || grp.key || "") + '</b><div class="pgrid">';
      for (var k = 0; k < items.length; k++) {
        var it = items[k] || {};
        var sym = it.symbol || it.e8 || "";
        html += '<label class="chk"><input type="checkbox" class="pchk" value="' + esc(sym) + '"' + (sel[sym] ? " checked" : "") + '>' + esc(it.name || sym) + '</label>';
      }
      html += '</div></div>';
    }
    $("pairGroups").innerHTML = html;
    $("saveNote").textContent = KEY ? "Tap Save pairs to apply." : "Read-only: add ?key=YOUR_UI_KEY to the link to save pairs.";
  }
  $("pairsBtn").addEventListener("click", function () {
    catOpen = !catOpen;
    $("pairsPanel").style.display = catOpen ? "" : "none";
    if (catOpen && !cat) {
      $("pairGroups").innerHTML = '<div class="note">Loading pairs...</div>';
      getJSON("/api/catalog").then(function (d) { cat = d; renderPairs(); }).catch(function (e) {
        $("pairGroups").innerHTML = '<div class="note">Load failed: ' + esc(String(e)) + '</div>';
      });
    }
  });
  $("pairGroups").addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t || !t.classList || !t.classList.contains("pchk")) return;
    var n = this.querySelectorAll("input.pchk:checked").length;
    var mx = (cat && cat.maxSelected) || 12;
    if (t.checked && n > mx) {
      t.checked = false;
      $("saveMsg").textContent = "Maximum " + mx + " pairs.";
    } else {
      $("saveMsg").textContent = "";
    }
  });
  $("saveBtn").addEventListener("click", function () {
    if (!catOpen) return;
    var want = [];
    var boxes = $("pairGroups").querySelectorAll("input.pchk:checked");
    for (var i = 0; i < boxes.length; i++) want.push(boxes[i].value);
    if (!want.length) { $("saveMsg").textContent = "Select at least one pair."; return; }
    $("saveBtn").disabled = true;
    $("saveMsg").textContent = "Saving...";
    post("/api/selection", { symbols: want }).then(function (r) {
      $("saveBtn").disabled = false;
      if (r && r.ok) {
        $("saveMsg").textContent = "Saved.";
        catOpen = false;
        $("pairsPanel").style.display = "none";
        cat = null;
        load();
      } else {
        $("saveMsg").textContent = (r && r.error) || "Save failed.";
      }
    }).catch(function (e) {
      $("saveBtn").disabled = false;
      $("saveMsg").textContent = "Save failed: " + e;
    });
  });

  // ---- show all pairs ----
  $("cards").addEventListener("click", function (ev) {
    var t = ev.target;
    if (t && t.id === "moreBtn") { showAll = !showAll; render(); }
  });

  // ---- sound button ----
  $("soundBtn").addEventListener("click", function () {
    soundOn = !soundOn;
    if (soundOn) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !audio) audio = new AC();
        if (audio && audio.state === "suspended" && audio.resume) audio.resume();
      } catch (e) {}
      try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {}
      beep();
    }
    soundBtnText();
    try { localStorage.setItem("hl_sound", soundOn ? "1" : "0"); } catch (e) {}
  });

  try { soundOn = localStorage.getItem("hl_sound") === "1"; } catch (e) {}
  soundBtnText();
  load();
  setInterval(load, 30000);
})();
${UI_FX_JS}
</script>
</body>
</html>
`;
