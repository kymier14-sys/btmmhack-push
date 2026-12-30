// BTMMHACK: economic release calendar for the "News Releases" Android widget
// and the /news page.
//
// Read only research data. No orders, no signals, no costs. Not financial advice.
//
// Source: the ShowMyTrades public economic calendar (free, no key, no signup):
//   GET https://showmytrades.com/api/public/calendar/v1?days=7&impact=high,medium&format=json
// It lists 9 currencies (USD, EUR, GBP, JPY, AUD, NZD, CAD, CHF, CNY) with the
// impact level, the UTC release time, forecast, previous, actual and a status
// (scheduled / moved / tentative).
//
// The 2-minute Worker cron calls refreshNews(): it fetches the calendar when
// there is no saved copy, when the saved copy is older than NEWS_REFRESH_SEC
// (10 min, 144 calls a day) or when the last try failed more than
// NEWS_RETRY_SEC ago. The trimmed list is kept in the same KV state value
// (st.news), so it adds no KV writes. A failed fetch keeps the saved list and
// records lastErr; the widget then shows STALE.
//
// Wire: GET /api/news -> { ok, v:1, now, builtAt, fetchedAt, ageSec, stale,
//   staleAfter, refreshSec, days, source:{name,page,attribution}, events:
//   [{ t, ccy, imp, title, f, p, a, s }], errors }.
// Page: GET /news -> NEWS_PAGE_HTML (polls /api/news every 60 s).

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";
import { THEME_CSS, shellTop, SHELL_JS, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";

export const NEWS_VERSION = 1;
export const NEWS_REFRESH_SEC = 600; // fetch the calendar at most every 10 minutes
export const NEWS_RETRY_SEC = 120; // after a failed fetch, try again on the next cron run
export const NEWS_STALE_AFTER_SEC = 1800; // 3 missed refreshes -> STALE
export const NEWS_DAYS = 7; // days ahead asked from the source
export const NEWS_KEEP_PAST_SEC = 3600; // keep releases up to 1 h old
export const NEWS_MAX_EVENTS = 250;
export const NEWS_SOURCE_URL =
  "https://showmytrades.com/api/public/calendar/v1?days=" + NEWS_DAYS + "&impact=high,medium&format=json";
export const NEWS_SOURCE = {
  name: "ShowMyTrades",
  page: "https://showmytrades.com/tools/economic-calendar",
  attribution: "Economic calendar by ShowMyTrades",
};

function cleanText(v, max) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim().slice(0, max || 160);
}

function defaultFetch(url) {
  let signal;
  try {
    if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) signal = AbortSignal.timeout(15000);
  } catch (_) {}
  return fetch(url, {
    headers: { accept: "application/json", "user-agent": "btmmhack-alerts/1.0 (news widget)" },
    signal,
  });
}

// Trim, check and sort the raw source events for the current time.
// Keeps only high and medium impact rows inside [now - 1 h, now + 7 days + 1 h].
export function normalizeEvents(raw, now) {
  const minT = now - NEWS_KEEP_PAST_SEC;
  const maxT = now + NEWS_DAYS * 86400 + 3600;
  const seen = new Set();
  const out = [];
  for (const e of Array.isArray(raw) ? raw : []) {
    if (!e || typeof e !== "object") continue;
    const t = typeof e.ts === "number" ? e.ts : Number(e.ts);
    if (!Number.isFinite(t) || t <= 0) continue;
    if (t < minT || t > maxT) continue;
    const imp = cleanText(e.impact, 10).toLowerCase();
    if (imp !== "high" && imp !== "medium") continue;
    const ccy = cleanText(e.currency, 6).toUpperCase();
    if (!/^[A-Z]{3,4}$/.test(ccy)) continue;
    const title = cleanText(e.title, 160);
    if (!title) continue;
    const id = cleanText(e.id, 120) || Math.floor(t) + "|" + ccy + "|" + title;
    if (seen.has(id)) continue;
    seen.add(id);
    const sRaw = cleanText(e.status, 16).toLowerCase();
    const s = sRaw === "moved" || sRaw === "tentative" ? sRaw : "scheduled";
    out.push({
      t: Math.floor(t),
      ccy,
      imp,
      title,
      f: cleanText(e.forecast, 24),
      p: cleanText(e.previous, 24),
      a: cleanText(e.actual, 24),
      s,
    });
  }
  out.sort((a, b) => a.t - b.t || (a.ccy < b.ccy ? -1 : a.ccy > b.ccy ? 1 : 0) || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  return out.slice(0, NEWS_MAX_EVENTS);
}

export function emptyNews() {
  return { v: NEWS_VERSION, fetchedAt: 0, triedAt: 0, from: "", to: "", events: [], lastErr: null };
}

// Update st.news from the source when it is time to fetch. fetchFn(url) is
// injectable for tests (default: global fetch with a 15 s timeout). Never
// throws: a failed fetch keeps the saved list and records lastErr.
export async function refreshNews(env, st, now, fetchFn) {
  const cur = st.news && st.news.v === NEWS_VERSION && Array.isArray(st.news.events) ? st.news : emptyNews();
  const fresh = cur.fetchedAt > 0 && !cur.lastErr && now - cur.fetchedAt < NEWS_REFRESH_SEC;
  const waitRetry = !!cur.lastErr && now - (cur.triedAt || 0) < NEWS_RETRY_SEC;
  if (fresh || waitRetry) {
    st.news = cur;
    return cur;
  }
  const next = Object.assign({}, cur, { v: NEWS_VERSION, triedAt: now });
  try {
    const f = fetchFn || defaultFetch;
    const res = await f(NEWS_SOURCE_URL);
    if (!res || !res.ok) throw new Error("ShowMyTrades HTTP " + (res ? res.status : "?"));
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw new Error("ShowMyTrades returned non-JSON");
    }
    if (!data || !Array.isArray(data.events)) throw new Error("ShowMyTrades reply has no events list");
    next.fetchedAt = now;
    next.from = cleanText(data.from, 40);
    next.to = cleanText(data.to, 40);
    next.events = normalizeEvents(data.events, now);
    next.lastErr = null;
  } catch (e) {
    next.lastErr = String((e && e.message) || e).slice(0, 200);
  }
  st.news = next;
  return next;
}

// JSON for GET /api/news (public, read only). Releases older than 1 hour are
// left out at serve time, so the widget list is always current.
export function buildNewsStatus(st, now) {
  const c = st && st.news && st.news.v === NEWS_VERSION && Array.isArray(st.news.events) ? st.news : null;
  const fetchedAt = c ? c.fetchedAt || 0 : 0;
  const ageSec = fetchedAt > 0 ? Math.max(0, now - fetchedAt) : null;
  const stale = fetchedAt <= 0 || ageSec > NEWS_STALE_AFTER_SEC;
  const events = [];
  if (c) {
    for (const e of c.events) {
      if (!e || typeof e.t !== "number" || e.t < now - NEWS_KEEP_PAST_SEC) continue;
      events.push({ t: e.t, ccy: e.ccy, imp: e.imp, title: e.title, f: e.f, p: e.p, a: e.a, s: e.s });
    }
  }
  return {
    ok: true,
    v: NEWS_VERSION,
    now,
    builtAt: fetchedAt,
    fetchedAt,
    ageSec,
    stale,
    staleAfter: NEWS_STALE_AFTER_SEC,
    refreshSec: NEWS_REFRESH_SEC,
    days: NEWS_DAYS,
    source: { name: NEWS_SOURCE.name, page: NEWS_SOURCE.page, attribution: NEWS_SOURCE.attribution },
    events,
    errors: c && c.lastErr ? [c.lastErr] : [],
  };
}

// ---------- /news page ----------

export const NEWS_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 78 68'%3E%3Crect width='78' height='68' rx='11' fill='%23fff'/%3E%3Cpath d='M27.5 34.5L49.5 12 56 31 67 11.5' fill='none' stroke='%23f15a24' stroke-width='6.2'/%3E%3Cpath d='M70.5 5.2 70.7 13.6 63.3 9.4z' fill='%23f15a24'/%3E%3Cpath d='M21.5 58.5 46.5 28.5 56 52 69 27.5' fill='none' stroke='%232ba9e0' stroke-width='5.4'/%3E%3Cpath d='M72.5 21 72.5 29.4 65.5 25.6z' fill='%232ba9e0'/%3E%3Cpath d='M5.8 35h8l-1.6 15.3h-8z' fill='%230e2c5e'/%3E%3Cpath d='M14.4 22.9h4.4l-.2 7.3h-4.5z' fill='%23f15a24'/%3E%3Cpath d='M17.8 31.4h4.6l-1 8.9h-4.6z' fill='%232ba9e0'/%3E%3Cpath d='M25.5 24.5h9L33 39h-9z' fill='%23f15a24'/%3E%3Cpath d='M18 44.5h11l-3.2 19.5h-10.6z' fill='%230e2c5e'/%3E%3C/svg%3E">
<title>BTMMHACK - Economic Calendar</title>
<style>
  .pill { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 800; letter-spacing: .4px; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--line); background: #0C0A18; color: var(--dim); }
  .pill.green { color: var(--good); border-color: rgba(52,211,153,.45); }
  .pill.amber { color: var(--warn); border-color: rgba(251,191,36,.45); }
  .pill.red { color: #FF8FA3; border-color: rgba(244,63,94,.5); }
  .pill.gray { color: var(--dim); }
  .banner { border-radius: 12px; padding: 9px 12px; margin-top: 10px; font-size: 12.5px; }
  .banner.err { background: rgba(244,63,94,.14); border: 1px solid rgba(244,63,94,.5); color: #FFB3C0; }
  .banner.ok { background: rgba(52,211,153,.10); border: 1px solid rgba(52,211,153,.35); color: #B9F3DC; }
  .banner.warn { background: rgba(251,191,36,.12); border: 1px solid rgba(251,191,36,.4); color: #FFE9A3; }
  .filters { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .filters .cap { margin-right: 2px; }
  .wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid var(--line); border-radius: 16px; background: var(--card); margin-top: 10px; }
  table { width: 100%; border-collapse: collapse; min-width: 660px; }
  th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; color: var(--dim); font-weight: 800; padding: 9px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
  td { padding: 8px 8px; border-bottom: 1px solid var(--line2); font-size: 13px; vertical-align: top; }
  tr:last-child td { border-bottom: 0; }
  tr.dayrow td { background: var(--card2); color: var(--dim); font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .5px; padding: 6px 8px; }
  tr.next td { background: rgba(99,102,241,.18); }
  tr.past td { color: var(--dim2); }
  td.t { white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 700; }
  td.c { white-space: nowrap; font-weight: 800; color: var(--a2); }
  td.v { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .imp { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .3px; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
  .imp.high { background: rgba(244,63,94,.22); color: #FFB3C0; }
  .imp.medium { background: rgba(251,191,36,.16); color: #FFE9A3; }
  .muted { color: var(--dim); font-size: 12px; }
  .tag { font-size: 10px; font-weight: 800; color: var(--warn); margin-left: 5px; white-space: nowrap; }
  .tile .tsub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #next { margin-top: 10px; }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="news">
<div class="shell">${shellTop("news")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("news")}
      <h1>Economic Calendar</h1>
      <div class="sub">Economic events that can move price. Times are Eastern Time (ET).</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <span id="state" class="pill gray">LOADING</span>
      <a class="btn small" href="/api/news">JSON</a>
    </div>
  </div>
  <div class="tiles" id="ntiles"><div class="tile"><div class="tl"><div class="tlab">High impact today</div><div class="tval">-</div></div></div><div class="tile"><div class="tl"><div class="tlab">Next event in</div><div class="tval">-</div></div></div><div class="tile"><div class="tl"><div class="tlab">Shown now</div><div class="tval">-</div></div></div><div class="tile"><div class="tl"><div class="tlab">Events stored</div><div class="tval">-</div></div></div></div>
  <div class="card">
    <div class="filters">
      <span class="cap">Impact</span>
      <button type="button" id="imp0">HIGH</button>
      <button type="button" id="imp1">HIGH+MED</button>
    </div>
    <div class="filters" style="margin-top:8px">
      <span class="cap">Time</span>
      <button type="button" id="win0">TODAY</button>
      <button type="button" id="win1">24H</button>
      <button type="button" id="win2">WEEK</button>
    </div>
  </div>
  <div id="banner" class="banner ok">Loading calendar...</div>
  <div id="age" class="muted" style="margin-top:6px"></div>
  <div id="next" class="note"></div>
  <div class="wrap">
    <table class="tbl">
      <thead><tr><th>ET</th><th>CCY</th><th>Impact</th><th>Event</th><th>Forecast</th><th>Previous</th><th>Actual</th><th>Status</th></tr></thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
  ${stepNextCard("news")}
  ${infoPanel("what", "What this means", "<ul><li><b>ET</b> = Eastern Time (New York). It is EST in winter and EDT in summer.</li><li><b>CCY</b> = the currency of the event. Example: USD = US dollar.</li><li><b>Impact</b> = how much the event can move price. HIGH = big. MED = medium.</li><li><b>Forecast</b> = the number people expect. <b>Previous</b> = the last number. <b>Actual</b> = the number that came out.</li><li><b>Status</b>: On time = as planned. Time changed = the time moved. Time not fixed = the time is not sure yet.</li></ul><p>The phone server keeps a copy of the calendar and checks it every 10 minutes. This page checks again every 60 seconds. It shows the last hour and the next 7 days. The News Releases Android widget reads the same data (<a href=\"/api/news\">/api/news</a>).</p>")}
  <div class="foot">Source: <a href="https://showmytrades.com/tools/economic-calendar" rel="noopener">Economic calendar by ShowMyTrades</a>.<br>Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  var ET = "America/New_York";
  function etParts(sec) {
    var p = new Intl.DateTimeFormat("en-US", { timeZone: ET, year: "numeric", month: "short", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(sec * 1000));
    var o = {};
    for (var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    return o;
  }
  function dayStart(sec) { var p = etParts(sec); return sec - (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second)); }
  function hhmm(sec) { var p = etParts(sec); return p.hour + ":" + p.minute; }
  function dayLabel(sec) { var p = etParts(sec); return p.weekday + " " + p.day + " " + p.month; }
  function stWord(s) { s = String(s || "scheduled"); if (s === "moved") return "Time changed"; if (s === "tentative") return "Time not fixed"; return "On time"; }
  function countdown(sec) {
    if (sec < 0) sec = 0;
    if (sec < 60) return sec + "s";
    if (sec < 3600) return Math.floor(sec / 60) + "m " + pad2(sec % 60) + "s";
    if (sec < 86400) return Math.floor(sec / 3600) + "h " + pad2(Math.floor((sec % 3600) / 60)) + "m";
    return Math.floor(sec / 86400) + "d " + Math.floor((sec % 86400) / 3600) + "h";
  }
  function visible(events, imp, win, now) {
    var end = win === 0 ? dayStart(dayStart(now) + 86400 + 3600) : (win === 1 ? now + 86400 : now + 7 * 86400);
    var out = [];
    for (var i = 0; i < (events || []).length; i++) {
      var e = events[i];
      if (!e || typeof e.t !== "number") continue;
      if (imp === 0 && e.imp !== "high") continue;
      if (win === 0) { if (e.t < dayStart(now) || e.t > end) continue; }
      else if (e.t < now - 3600 || e.t > end) continue;
      out.push(e);
    }
    return out;
  }
  var st = { imp: 0, win: 1, data: null };
  function setBanner(cls, text) { var b = $("banner"); b.className = "banner " + cls; b.textContent = text; }
  function paintButtons() {
    $("imp0").className = st.imp === 0 ? "on" : "";
    $("imp1").className = st.imp === 1 ? "on" : "";
    $("win0").className = st.win === 0 ? "on" : "";
    $("win1").className = st.win === 1 ? "on" : "";
    $("win2").className = st.win === 2 ? "on" : "";
  }
  function paintTiles(d, now, list) {
    var all = (d && d.events) || [];
    var todayHigh = 0, nextAll = null;
    var ds = dayStart(now), de = dayStart(ds + 86400 + 3600);
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (!e || typeof e.t !== "number") continue;
      if (e.imp === "high" && e.t >= ds && e.t <= de) todayHigh++;
      if (e.t >= now && (!nextAll || e.t < nextAll.t)) nextAll = e;
    }
    $("ntiles").innerHTML = uiTile({ label: "High impact today", value: todayHigh }) +
      uiTile({ label: "Next event in", value: nextAll ? countdown(nextAll.t - now) : "-", sub: nextAll ? esc(nextAll.ccy) + " " + hhmm(nextAll.t) + " ET" : "" }) +
      uiTile({ label: "Shown now", value: list ? list.length : "-" }) +
      uiTile({ label: "Events stored", value: all.length });
  }
  function paint() {
    paintButtons();
    var d = st.data;
    var body = $("rows");
    body.innerHTML = "";
    var now = Math.floor(Date.now() / 1000);
    if (!d || !d.ok || !d.fetchedAt) { $("next").textContent = ""; paintTiles(d && d.ok ? d : null, now, null); return; }
    var list = visible(d.events, st.imp, st.win, now);
    paintTiles(d, now, list);
    var nextEv = null;
    for (var i = 0; i < list.length; i++) { if (list[i].t >= now) { nextEv = list[i]; break; } }
    $("next").textContent = nextEv
      ? "Next: " + dayLabel(nextEv.t) + " " + hhmm(nextEv.t) + " ET - " + nextEv.ccy + " " + nextEv.title + " - in " + countdown(nextEv.t - now)
      : "No events match these filters.";
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="8" class="muted">No events match these filters.</td></tr>';
      return;
    }
    var lastDay = "";
    for (var k = 0; k < list.length; k++) {
      var e = list[k];
      var day = dayLabel(e.t);
      if (day !== lastDay) {
        lastDay = day;
        body.innerHTML += '<tr class="dayrow"><td colspan="8">' + esc(day) + " " + etParts(e.t).year + "</td></tr>";
      }
      var cls = e === nextEv ? "next" : (e.t < now ? "past" : "");
      var tag = (e.s === "moved" || e.s === "tentative") ? '<span class="tag">' + esc(stWord(e.s)) + "</span>" : "";
      body.innerHTML += '<tr class="' + cls + '"><td class="t">' + hhmm(e.t) + '</td><td class="c">' + esc(e.ccy) + "</td>" +
        '<td><span class="imp ' + (e.imp === "high" ? "high" : "medium") + '">' + (e.imp === "high" ? "HIGH" : "MED") + "</span></td>" +
        "<td>" + esc(e.title) + tag + '</td><td class="v">' + esc(e.f || "-") + '</td><td class="v">' + esc(e.p || "-") + '</td><td class="v">' + esc(e.a || "-") + "</td><td>" + esc(stWord(e.s)) + "</td></tr>";
    }
  }
  function render(d) {
    if (!d || typeof d !== "object") d = { ok: false, error: "empty reply" };
    st.data = d;
    var p = $("state");
    var age = $("age");
    if (!d.ok) { p.textContent = "ERROR"; p.className = "pill red"; setBanner("err", "Calendar error: " + (d.error || "unknown")); age.textContent = ""; paint(); return; }
    if (!d.fetchedAt) {
      p.textContent = "NO DATA"; p.className = "pill gray";
      setBanner("ok", "No calendar yet. It updates every 10 minutes. Check again soon.");
      age.textContent = d.errors && d.errors.length ? "Last error: " + d.errors[0] : "";
      paint(); return;
    }
    age.textContent = (d.events ? d.events.length : 0) + " events stored" + (d.errors && d.errors.length ? " - last error: " + d.errors[0] : "");
    if (d.stale) {
      p.textContent = "STALE"; p.className = "pill amber";
      setBanner("warn", "No new calendar for " + d.ageSec + " s (limit " + d.staleAfter + " s). The source may be down. This is the last copy, fetched " + dayLabel(d.fetchedAt) + " " + hhmm(d.fetchedAt) + " ET.");
    } else {
      p.textContent = "LIVE"; p.className = "pill green";
      setBanner("ok", "Live. Calendar fetched " + dayLabel(d.fetchedAt) + " " + hhmm(d.fetchedAt) + " ET (" + d.ageSec + " s ago). This page checks again every 60 seconds.");
    }
    paint();
  }
  function load() {
    fetch("/api/news", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function (e) {
        var p = $("state"); p.textContent = "OFFLINE"; p.className = "pill red";
        setBanner("err", "Cannot reach the news server: " + (e && e.message ? e.message : e));
      });
  }
  $("imp0").onclick = function () { st.imp = 0; paint(); };
  $("imp1").onclick = function () { st.imp = 1; paint(); };
  $("win0").onclick = function () { st.win = 0; paint(); };
  $("win1").onclick = function () { st.win = 1; paint(); };
  $("win2").onclick = function () { st.win = 2; paint(); };
  load();
  setInterval(load, 60000);
})();
</script>
<script>
${UI_FX_JS}
</script>
</body>
</html>
`;
