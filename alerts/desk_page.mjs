// AI Desk chat page (/desk) of the phone server (phone only).
// Page HTML/CSS/JS only: the feed, live strip and engine state come from
// GET /api/desk/state; the question box posts to POST /api/desk/ask.
// Loopback only (or the page edit key ?key=UI_KEY), like /mm-guide.
// Opened by the ASK tile (keyboard ready) and the CHART tile (?mode=chart).
// Layout (2026-12-26 web redesign): shared theme + app shell (ui_theme.mjs),
// stat tiles, live strip card, feed as chat cards, ask box.
// 2026-12-26 later: extra tool (not one of the 6 steps), "What this means"
// behind the info button. Research only, no orders. Not financial advice.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";
import { THEME_CSS, shellTop, SHELL_JS, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";

export const DESK_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - AI Desk</title>
<style>
  .pill { display: inline-block; font-size: 11px; font-weight: 800; letter-spacing: .4px; padding: 5px 12px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); color: var(--dim); }
  .pill.green { color: var(--good); border-color: var(--good); }
  .pill.gray { color: var(--dim); }
  .banner { border-radius: 14px; padding: 10px 13px; margin: 0 0 12px; font-size: 13px; border: 1px solid var(--line); background: var(--card); color: var(--txt); }
  .banner.err { background: #3B1020; border-color: #7F1D2D; color: #FFC9D2; }
  .banner.ok { background: var(--card); border-color: var(--line); color: var(--txt); }
  .banner.warn { background: #2A2108; border-color: #A97F12; color: #FFE9A3; }
  .watch { display: flex; gap: 10px; align-items: flex-start; }
  .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--a2); margin-top: 6px; box-shadow: 0 0 10px var(--a2); }
  .watch .l1 { font-weight: 700; }
  .watch .l2 { color: var(--dim); font-size: 12px; margin-top: 2px; white-space: pre-wrap; }
  .feed { display: flex; flex-direction: column; gap: 10px; }
  .item { display: flex; gap: 10px; align-items: flex-start; background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 10px 12px; }
  .item.ask { border-color: var(--a2); }
  .avatar { flex: none; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, var(--a1), var(--a2)); color: #fff; font-size: 11px; font-weight: 800; }
  .item .body { min-width: 0; flex: 1; }
  .item .meta { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; font-size: 11px; color: var(--dim); }
  .tag { font-size: 10px; font-weight: 800; letter-spacing: .5px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--line); color: var(--dim); }
  .tag.tick { color: var(--good); border-color: var(--good); }
  .tag.ask { color: #fff; border-color: transparent; background: linear-gradient(135deg, var(--a1), var(--a2)); }
  .tag.local { color: var(--warn); border-color: var(--warn); }
  .item .q { color: var(--dim); font-size: 12px; margin-top: 4px; }
  .item .text { white-space: pre-wrap; margin-top: 3px; }
  .empty { color: var(--dim); font-size: 12px; padding: 4px 2px; }
  .askbox { display: flex; gap: 8px; flex-wrap: wrap; }
  .askbox input { flex: 1 1 160px; background: var(--card2); color: var(--txt); border: 1px solid var(--line); border-radius: 999px; padding: 11px 15px; font: inherit; font-size: 14px; min-width: 0; }
  .askbox input::placeholder { color: var(--dim2); }
  .askbox button { padding: 10px 18px; font-size: 13.5px; font-weight: 800; background: linear-gradient(135deg, var(--a1), var(--a2)); border-color: transparent; color: #fff; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="desk">
<div class="shell">
${shellTop("desk")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("desk")}
      <h1>AI Desk</h1>
      <div class="sub">Ask the desk about your charts. The app can also send a screen, picture, file or voice question. Answers use phone server data only. All times are Eastern Time (ET).</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span id="state" class="pill gray">LOADING</span>
      <a class="btn small" href="/api/desk/state">JSON</a>
    </div>
  </div>
  <div class="note" id="info" style="margin-bottom:10px"></div>

  <div class="tiles" id="dtiles">
    <div class="tile"><div class="tl"><div class="tlab">Gemini calls today</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Taps saved</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Desk lines</div><div class="tval">-</div></div></div>
    <div class="tile"><div class="tl"><div class="tlab">Desk</div><div class="tval">-</div></div></div>
  </div>

  <div id="banner" class="banner ok">Loading the AI Desk...</div>

  <h2>Live strip</h2>
  <div class="card">
    <div class="watch"><span class="dot" aria-hidden="true"></span><div><div id="watch" class="l1">Watching your taps &middot; last: nothing yet</div><div id="last" class="l2">Last answer: no line yet</div></div></div>
  </div>

  <h2>Ask the desk</h2>
  <div class="card">
    <div class="askbox">
      <input id="q" type="text" maxlength="600" autocomplete="off" enterkeyhint="send" placeholder="Ask the AI Desk..." autofocus>
      <button id="send" type="button">Ask the desk</button>
    </div>
    <div class="chips">
      <button id="chipChart" type="button">Read my charts</button>
      <button id="chipChanged" type="button">What changed?</button>
    </div>
  </div>

  <h2>Desk feed</h2>
  <div id="feed" class="feed"><div class="empty">No desk lines yet. Ask below, or wait for a new alert, a new signal or a new Asia report.</div></div>

  ${stepNextCard("desk")}
  ${infoPanel("what", "What this means", "<ul><li>The desk gives research notes only. It does not place orders.</li><li>It reads: your AI Desk button taps, its menu taps, the Pair Chart alerts, the latest saved signals, your widget pairs with ADR(14), today's Asia report, and its own last lines.</li><li>On a chart question it also reads /api/charts for up to 4 widget pairs: live bid and ask, last week and last month box high and low, and the last 24 H1 candles.</li><li>Numbers come from the data only. It uses the Gemini model, with a local model as backup for text questions. Pictures and files go to Gemini only and are not saved on the server.</li><li>In the app, the Settings screen picks the answer card or this page, the default question + Change or the default only, and phone speech or Gemini Live voice for LIVE.</li><li><b>TICK</b> = an automatic line. <b>ASK</b> = your question. <b>LOCAL</b> = the local backup model answered.</li></ul>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>
${SHELL_JS}
</script>
<script>
(function () {
  var params = new URLSearchParams(location.search);
  var KEY = params.get("key") || "";
  var qEl = document.getElementById("q");
  var sendEl = document.getElementById("send");
  var stateEl = document.getElementById("state");
  var infoEl = document.getElementById("info");
  var bannerEl = document.getElementById("banner");
  var watchEl = document.getElementById("watch");
  var lastEl = document.getElementById("last");
  var feedEl = document.getElementById("feed");
  var tilesEl = document.getElementById("dtiles");
  var busy = false;
  var lastState = null;
  var autoSent = false;
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  function et(sec) {
    try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date((Number(sec) || 0) * 1000)); } catch (e) { return ""; }
  }
  function headers(post) {
    var h = { "Accept": "application/json" };
    if (post) h["Content-Type"] = "application/json";
    if (KEY) h["x-ui-key"] = KEY;
    return h;
  }
  function modeName(m) { return m === "gemini" ? "Gemini only" : m === "local" ? "Local only" : "Auto (Gemini, local backup)"; }
  function localLikely(ai) {
    if (!ai) return false;
    return ai.mode === "local" || (ai.mode === "auto" && (ai.capped || ai.quotaOut));
  }
  function setBanner(kind, text) {
    bannerEl.className = "banner " + kind;
    bannerEl.textContent = text;
  }
  function dots() { return '<span class="dot" aria-hidden="true"></span>'; }
  function render(s) {
    lastState = s;
    var killOff = !!(s.kill && s.kill.off);
    var ai = s.ai || {};
    stateEl.textContent = s.ok ? "LIVE" : "OFFLINE";
    stateEl.className = "pill " + (s.ok ? "green" : "gray");
    var feed = Array.isArray(s.feed) ? s.feed : [];
    infoEl.textContent = "AI mode: " + modeName(ai.mode) + " \\u00b7 Gemini calls today " + ai.callsToday + " / " + ai.cap + (ai.quotaOut ? " \\u00b7 quota out" : ai.capped ? " \\u00b7 daily cap reached" : "") + " \\u00b7 local backup " + String(ai.localModel || "").replace(/^local:/, "") + " \\u00b7 taps saved " + s.taps;
    var capPct = (ai.cap && isFinite(ai.callsToday)) ? Math.round(ai.callsToday / ai.cap * 100) : null;
    if (tilesEl) {
      tilesEl.innerHTML = window.uiTile({ label: "Gemini calls today", value: (ai.callsToday == null ? "-" : ai.callsToday) + " / " + (ai.cap == null ? "-" : ai.cap), pct: capPct, pctLabel: capPct == null ? "" : capPct + "%" }) +
        window.uiTile({ label: "Taps saved", value: s.taps == null ? "-" : s.taps }) +
        window.uiTile({ label: "Desk lines", value: feed.length }) +
        window.uiTile({ label: "AI mode", value: ai.mode === "gemini" ? "Gemini" : ai.mode === "local" ? "Local" : "Auto", sub: "live from /api/desk/state" });
    }
    var lt = s.lastTap;
    watchEl.textContent = "Watching your taps \\u00b7 last: " + (lt && lt.label ? lt.label : "nothing yet") + (lt && lt.at ? " (" + et(lt.at) + " ET)" : "");
    var ll = s.lastLine;
    lastEl.textContent = ll && ll.text ? "Last answer: " + ll.text + " \\u00b7 " + et(ll.at) + " ET" : "Last answer: no line yet";
    if (!feed.length) {
      feedEl.innerHTML = '<div class="empty">No desk lines yet. Ask below, or wait for a new alert, a new signal or a new Asia report.</div>';
    } else {
      feedEl.innerHTML = feed.map(function (f) {
        var eng = f.engine === "local" ? ' <span class="tag local">LOCAL</span>' : "";
        var head = '<div class="meta"><span>' + esc(et(f.at)) + ' ET</span><span class="tag ' + (f.kind === "ask" ? "ask" : "tick") + '">' + (f.kind === "ask" ? "ASK" : "TICK") + "</span>" + eng + "</div>";
        var q = f.kind === "ask" && f.q ? '<div class="q">You: ' + esc(f.q) + "</div>" : "";
        return '<div class="item ' + (f.kind === "ask" ? "ask" : "tick") + '"><span class="avatar" aria-hidden="true">AI</span><div class="body">' + head + q + '<div class="text">' + esc(f.text) + "</div></div></div>";
      }).join("");
    }
    if (!busy) {
      if (killOff) setBanner("warn", "Kill switch is OFF: the desk and all AI work are paused. Turn it ON on the home screen widget.");
      else if (ai.quotaOut && ai.mode === "auto") setBanner("warn", "Gemini quota is out. Auto mode uses the local model. It can take 1-4 minutes.");
      else if (ai.capped && ai.mode === "auto") setBanner("warn", "Daily Gemini cap reached (" + ai.cap + " calls). Auto mode uses the local model. It can take 1-4 minutes.");
      else if (ai.capped && ai.mode === "gemini") setBanner("warn", "Daily Gemini cap reached (" + ai.cap + " calls). Gemini only mode: no answers until 00:00 UTC. Switch AI mode to Auto.");
      else setBanner("ok", "Ready. Ask below. At most " + ai.cap + " Gemini calls a day. The desk makes at most 60 calls a day.");
    }
    qEl.disabled = killOff;
    sendEl.disabled = killOff || busy;
    var chipC = document.getElementById("chipChart"), chipD = document.getElementById("chipChanged");
    if (chipC) chipC.disabled = killOff;
    if (chipD) chipD.disabled = killOff;
  }
  function load() {
    return fetch("/api/desk/state", { headers: headers(false), cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (s) { if (s && s.ok) render(s); })
      .catch(function (e) { setBanner("err", "Could not reach the desk server: " + String(e && e.message || e)); stateEl.textContent = "OFFLINE"; stateEl.className = "pill gray"; });
  }
  function send(q, mode) {
    if (busy) return;
    if (lastState && lastState.kill && lastState.kill.off) { setBanner("warn", "Kill switch is OFF: the desk and all AI work are paused. Turn it ON on the home screen widget."); return; }
    q = String(q == null ? "" : q).trim();
    if (!q && mode !== "chart") { qEl.focus(); return; }
    busy = true;
    sendEl.disabled = true;
    sendEl.textContent = "Thinking\\u2026";
    var ai = lastState && lastState.ai ? lastState.ai : null;
    if (mode === "chart") setBanner("ok", "Thinking\\u2026 the desk is reading your charts.");
    else if (localLikely(ai)) setBanner("warn", "Thinking\\u2026 local model: this can take a few minutes.");
    else setBanner("ok", "Thinking\\u2026");
    var body = mode === "chart" ? { q: q, mode: "chart" } : { q: q };
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 240000) : null;
    fetch("/api/desk/ask", { method: "POST", headers: headers(true), body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j || {} }; }); })
      .then(function (res) {
        if (res.body && res.body.ok) {
          if (q && qEl.value.trim() === q) qEl.value = "";
          return load().then(function () { setBanner("ok", "Answer ready (" + (res.body.engine === "local" ? "local model" : "Gemini") + ")."); });
        }
        setBanner("err", "Desk: " + String((res.body && res.body.error) || ("HTTP " + res.status)));
        return load();
      })
      .catch(function (e) {
        var msg = String(e && e.name === "AbortError" ? "no answer in 4 minutes (the local model can be slow)" : (e && e.message) || e);
        setBanner("err", "Desk: " + msg);
      })
      .then(function () { if (timer) clearTimeout(timer); busy = false; sendEl.disabled = !!(lastState && lastState.kill && lastState.kill.off); sendEl.textContent = "Ask the desk"; });
  }
  sendEl.addEventListener("click", function () { send(qEl.value, ""); });
  qEl.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); send(qEl.value, ""); } });
  document.getElementById("chipChart").addEventListener("click", function () { send("", "chart"); });
  document.getElementById("chipChanged").addEventListener("click", function () { qEl.value = "What changed in the last hour, and what should I watch next?"; send(qEl.value, ""); });
  window.addEventListener("load", function () {
    load().then(function () {
      var mode = params.get("mode") || "";
      var q0 = params.get("q") || "";
      if (mode === "chart" && !autoSent) { autoSent = true; send("", "chart"); }
      else if (q0) { qEl.value = q0; qEl.focus(); }
      else { try { qEl.focus(); } catch (e) {} }
    });
  });
  setInterval(function () { if (!busy) load(); }, 15000);
})();
${UI_FX_JS}
</script>
</body>
</html>
`;
