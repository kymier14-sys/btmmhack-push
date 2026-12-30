// High Low Alerts dashboard page (GET / of the worker / phone server).
// Page HTML/CSS/JS only. Data: GET /api/status (switches + per symbol levels
// week / month / asia with ARMED / FIRED / BEYOND states). Buttons:
//   POST /api/alert-switches { week|month|asia: true|false } (x-ui-key: UI_KEY)
//   POST /api/selection      { symbols: [...] }                (x-ui-key: UI_KEY)
// Layout (2026-12-26 web redesign): shared theme + app shell (ui_theme.mjs),
// stat tiles, 3-switch strip, a HIGH / LOW matrix per pair (last week, last
// month, Asia 15m 00:00-07:00 UTC), recent alerts.
// 2026-12-26 later: step 3 of 6 (step chip, next-step card), "What this
// means" and section notes behind info icons.
// 2026-12-27 later: top "Find a trade setup in 6 steps" link block removed
// (no links to other pages here; the Menu / sidebar and the app Pages
// screen select pages).
// Research only, no orders. Not financial advice.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";
import { THEME_CSS, shellTop, SHELL_JS, infoBtn, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";

export const HIGH_LOW_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - High Low Alerts</title>
<style>
  .swrow { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .swcard { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 6px; border-radius: 16px; background: var(--card); border: 1px solid var(--line); text-align: center; color: var(--txt); cursor: pointer; }
  .swcard.on { border-color: var(--a2); background: linear-gradient(160deg, rgba(139,92,246,.22), rgba(236,72,153,.10)); }
  .swcard .pill { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .4px; padding: 2px 9px; border-radius: 999px; }
  .swcard.on .pill { background: var(--good); color: #052E1C; }
  .swcard.off .pill { background: #3B3358; color: var(--dim); }
  .swcard .nm { font-size: 11.5px; font-weight: 800; line-height: 1.25; }
  .swcard .sb { font-size: 10px; color: var(--dim); line-height: 1.25; }
  .cardhead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
  .cardhead b { font-size: 16px; }
  .cardhead .px { font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 800; color: var(--a2); }
  .matrix { display: flex; flex-direction: column; gap: 5px; }
  .mhead, .mrow { display: grid; grid-template-columns: 78px 1fr 1fr; gap: 6px; align-items: center; }
  .mhead div { text-align: center; color: var(--dim); font-size: 10px; font-weight: 800; letter-spacing: .5px; text-transform: uppercase; }
  .mrow .ml { color: var(--dim); font-size: 10px; font-weight: 800; letter-spacing: .3px; }
  .mrow.dim { opacity: .45; }
  .cell { display: flex; align-items: center; justify-content: space-between; gap: 4px; background: var(--card2); border: 1px solid var(--line2); border-radius: 10px; padding: 5px 8px; min-height: 30px; }
  .cell .lvl { font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .chip.armed { background: #3B3358; color: var(--txt); }
  .chip.fired-hi { background: var(--bad); color: #fff; }
  .chip.fired-lo { background: #3B82F6; color: #fff; }
  .chip.beyond { background: var(--warn); color: #1A1305; }
  .chip.none { background: #221C3A; color: var(--dim); }
  .mrow.dim .chip { background: #3A3357; color: var(--dim); }
  .more { display: block; width: 100%; margin-top: 10px; }
  .al { display: flex; gap: 8px; align-items: baseline; padding: 7px 10px; border-left: 3px solid var(--a2); background: var(--card2); border-radius: 8px; margin-top: 6px; font-size: 12.5px; }
  .al.high { border-left-color: var(--bad); }
  .al.low { border-left-color: #3B82F6; }
  .al.muted { border-left-color: #5A537A; color: var(--dim); }
  .al .t { color: var(--dim); font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .grp { margin-top: 8px; }
  .grp b { display: block; font-size: 12px; color: var(--txt); margin-bottom: 4px; }
  .pgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 10px; }
  .chk { display: flex; align-items: center; gap: 6px; font-size: 12.5px; padding: 4px 0; }
  .chk input { accent-color: var(--a2); width: 16px; height: 16px; }
  .cards-grid { margin-top: 10px; }
  .cards-grid .card, .cards-grid .panel { margin-top: 0; }
  .cards-grid .more { margin-top: 0; }
  @media (min-width: 640px) {
    .pgrid { grid-template-columns: repeat(3, 1fr); }
    .cards-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .cards-grid .more { grid-column: 1 / -1; }
  }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="home">
<div class="shell">
${shellTop("home")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("home")}
      <h1>High Low Alerts</h1>
      <div class="sub" id="sub">Live prices. Checked every 2 minutes.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span class="live" id="lastCheck">last check -</span>
      <button type="button" id="soundBtn">Turn on sound + alerts</button>
    </div>
  </div>
  <div class="note" id="msg"></div>

  <div class="tiles" id="htiles"></div>

  <div class="sechead"><h2>Alerts you get ${infoBtn("alerts", "Alerts you get")}</h2><span class="cap" id="swCap">tap to switch on or off</span></div>
  <div class="swrow" id="switches">
    <button type="button" class="swcard on" id="sw_week" data-sw="week" aria-pressed="true"><span class="pill" id="sw_week_pill">ON</span><span class="nm">Last week high &amp; low</span><span class="sb">H1 box</span></button>
    <button type="button" class="swcard on" id="sw_month" data-sw="month" aria-pressed="true"><span class="pill" id="sw_month_pill">ON</span><span class="nm">Last month high &amp; low</span><span class="sb">H8 box</span></button>
    <button type="button" class="swcard on" id="sw_asia" data-sw="asia" aria-pressed="true"><span class="pill" id="sw_asia_pill">ON</span><span class="nm">Asia range high &amp; low</span><span class="sb">M15 &middot; 00:00&ndash;07:00 UTC</span></button>
  </div>

  <div class="sechead"><h2>Pairs and levels ${infoBtn("levels", "Pairs and levels")}</h2><button type="button" class="small" id="pairsBtn">Pairs (0) &rsaquo;</button></div>
  <div class="panel" id="pairsPanel" style="display:none">
    <div class="note" style="margin-top:0">Tap the pairs to follow. Only the selected pairs are checked. You can pick up to 12 pairs.</div>
    <div id="pairGroups"></div>
    <div class="row" style="margin-top:8px"><button type="button" class="primary" id="saveBtn">Save pairs</button><span class="note" id="saveMsg"></span></div>
    <div class="note" id="saveNote"></div>
  </div>
  <div id="cards" class="cards-grid"></div>

  <h2>Recent alerts ${infoBtn("recent", "Recent alerts")}</h2>
  <div class="panel" id="recent"><div class="note">No alerts yet.</div></div>

  ${stepNextCard("home")}
  ${infoPanel("what", "What this means", "<ul><li><b>ARMED</b> (Waiting): price is near the level and has not touched it yet.</li><li><b>FIRED</b> (Touched): price touched the level.</li><li><b>BEYOND</b>: price went 25 pips or more past the level.</li><li><b>Three levels:</b> last week high and low (H1), last month high and low (H8), and the Asia range high and low (M15, 00:00&ndash;07:00 UTC).</li><li><b>Leg A</b> is the first touch. <b>Leg B</b> is a second alert when price comes back to the same level after a sweep.</li></ul>")}
  ${infoPanel("alerts", "Alerts you get", "<p>The 3 switches only stop phone alerts. The page still updates. It asks the phone server every 30 seconds. The server checks the market every 2 minutes.</p>")}
  ${infoPanel("levels", "Pairs and levels", "<p>Each card shows the High and the Low for last week, last month and Asia 15m. The word next to a level is its state: ARMED = waiting, FIRED = touched, BEYOND = 25 or more pips past.</p><p>Tap <b>Pairs</b> to pick the pairs to follow. Up to 12 pairs.</p>")}
  ${infoPanel("recent", "Recent alerts", "<p><b>Leg A</b> is the first touch. <b>Leg B</b> is a second alert when price comes back to the same level after a sweep (a quick move past it). Grey text means phone alerts were off.</p>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>
${SHELL_JS}
</script>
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
    var cls = "", tx = "-";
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
      '<div class="matrix"><div class="mhead"><div></div><div>High</div><div>Low</div></div>' +
      mrow("Last week", lv.week, sw.week !== false, prec) +
      mrow("Last month", lv.month, sw.month !== false, prec) +
      mrow("Asia 15m", lv.asia, sw.asia !== false, prec) +
      '</div></div>';
  }
  function alertText(a) {
    if (a.type === "rev" || a.type === "mp" || a.type === "tm") return (a.name || a.sym || "?") + " " + (a.body || a.title || "");
    var name = a.name || a.sym || "?";
    var lvl = fmt(a.level, a.prec);
    var edge = a.edge || ((a.tf || "") + " " + String(a.side || "").toLowerCase());
    if (a.leg === "B") return name + " came back to " + edge + " " + lvl + " after a sweep of " + (a.sweepPips || 0) + " pips";
    return name + " touched " + edge + " " + lvl;
  }

  function swOf() {
    return (V && V.switches) || { week: true, month: true, asia: true };
  }

  function countStates(syms) {
    var n = { armed: 0, fired: 0, beyond: 0 };
    for (var i = 0; i < syms.length; i++) {
      var lv = (syms[i] && syms[i].levels) || {};
      var rows = [lv.week, lv.month, lv.asia];
      for (var r = 0; r < rows.length; r++) {
        var g = rows[r] || {};
        var sts = [g.hiState, g.loState];
        for (var k = 0; k < 2; k++) {
          var u = String(sts[k] || "").toUpperCase();
          if (u === "ARMED") n.armed++;
          else if (u === "FIRED") n.fired++;
          else if (u === "BEYOND") n.beyond++;
        }
      }
    }
    return n;
  }

  function render() {
    if (!V) return;
    if (!V.ok) { msg("Price feed error: " + (V.error || "bad reply"), true); return; }
    var syms = V.symbols || [];
    var sw = swOf();
    var killOff = V.killOff === true;
    $("sub").textContent = "Live prices. Checked every 2 minutes. " + syms.length + " pair" + (syms.length === 1 ? "" : "s") + ".";
    $("lastCheck").textContent = "last check " + hms(V.lastRun || V.now);
    var n = countStates(syms);
    $("htiles").innerHTML = window.uiTile({ label: "Pairs watched", value: syms.length, sub: "of 12 max" }) +
      window.uiTile({ label: "Waiting", value: n.armed, sub: "ARMED" }) +
      window.uiTile({ label: "Touched", value: n.fired, sub: "FIRED" }) +
      window.uiTile({ label: "25+ pips past", value: n.beyond, sub: "BEYOND" });
    var keys = ["week", "month", "asia"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var on = sw[k] !== false;
      var el = $("sw_" + k);
      if (!el) continue;
      el.className = "swcard " + (on ? "on" : "off");
      el.setAttribute("aria-pressed", on ? "true" : "false");
      el.disabled = swBusy || killOff;
      var pl = $("sw_" + k + "_pill");
      if (pl) pl.textContent = on ? "ON" : "OFF";
    }
    var swCapEl = $("swCap");
    if (swCapEl) swCapEl.textContent = killOff ? "Kill switch is OFF (home screen widget)" : "tap to switch on or off";
    $("pairsBtn").textContent = "Pairs (" + syms.length + ") \\u203a";
    var html = "";
    if (syms.length) {
      var lim = showAll ? syms.length : Math.min(2, syms.length);
      for (var j = 0; j < lim; j++) html += card(syms[j], sw);
      if (syms.length > 2) {
        html += '<button type="button" class="more" id="moreBtn">' + (showAll ? "Show fewer pairs" : "Show " + (syms.length - 2) + " more pairs") + '</button>';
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
      ah += '<div class="al ' + cls + '"><span class="t">' + hm(a.t) + ' ET</span><span>' + esc(alertText(a)) + (a.muted ? " (phone alerts off)" : "") + '</span></div>';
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
    if (b) b.textContent = soundOn ? "Sound + alerts ON (tap to stop)" : "Turn on sound + alerts";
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
        msg("Price feed error: " + ((V && V.error) || "bad reply"), true);
      }
    }).catch(function (e) { msg("Could not load the status: " + e, true); });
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
      $("saveMsg").textContent = "You can pick up to " + mx + " pairs.";
    } else {
      $("saveMsg").textContent = "";
    }
  });
  $("saveBtn").addEventListener("click", function () {
    if (!catOpen) return;
    var want = [];
    var boxes = $("pairGroups").querySelectorAll("input.pchk:checked");
    for (var i = 0; i < boxes.length; i++) want.push(boxes[i].value);
    if (!want.length) { $("saveMsg").textContent = "Pick at least one pair."; return; }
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
