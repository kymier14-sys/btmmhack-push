// BTMMHACK box sweep alert (alert only; no trades, no stops, no costs).
//
// Rule from the @BTMMHACK screenshot study (btmm_desk/out/yt/yt_patterns_report.md)
// and the box backtest (btmm_desk/scripts/yt_box_backtest.py, trap_short,
// 5m bars, box 8 bars):
//   Box   = high / low of the previous BOX_BARS (8) closed 5-minute bars.
//   Alert = a closed 5-minute bar that sweeps above the box high
//           (high > box high) and closes back inside the box
//           (box low < close < box high) -> SELL-bias sweep (trap).
// No target, no stop, no paper trade: the push text is the symbol and the
// timeframe only ("NSDQ 5m").
//
// The detector reuses the 5-minute bars of the internal day chart in st.charts
// (no extra E8 call; /api/charts serves the H1 last-week chart since v3). One alert per pair per
// bar. After an alert the pair waits BOX_COOLDOWN_BARS bars (2 x box length + 1
// = 17 bars = 85 min), the same "one trade at a time" rule as the backtest.
// Bars older than BOX_MAX_AGE_SEC (30 min) do not alert (no burst after
// downtime). The first look at a pair marks the newest closed bar: bars that
// are already saved never alert.
//
// Live record: every alert is saved in st.box.recs and followed on paper for
// BOX_EVAL_BARS (17) 5m bars: entry = signal bar close, target = box low,
// stop = sweep bar high (same paper rule as btmm_desk/out/yt_box_walkforward_report.md).
// The /box page shows today's sweeps and the record. No order, no cost.
//
// Research only. Not financial advice.

import { UI_FX_CSS, UI_FX_JS } from "./ui_fx.mjs";
import { THEME_CSS, shellTop, SHELL_JS, infoBtn, helpBtn, infoPanel, stepChip, stepNextCard } from "./ui_theme.mjs";

export const BOX_VERSION = 1;
export const BOX_TF_MIN = 5;
export const BOX_TF_LABEL = "5m";
export const BOX_BUCKET_SEC = BOX_TF_MIN * 60; // 300 s
export const BOX_BARS = 8;
export const BOX_COOLDOWN_BARS = 2 * BOX_BARS + 1; // 17 bars = 85 min
export const BOX_MAX_AGE_SEC = 1800; // 30 min
export const BOX_EVAL_BARS = BOX_COOLDOWN_BARS; // 17 bars = 85 min per record
export const BOX_MAX_RECS = 200;
export const BOX_RECS_SHOWN = 40;

export function emptyBoxState() {
  return { v: BOX_VERSION, syms: {}, recs: [] };
}

function normBar(row) {
  if (!Array.isArray(row) || row.length < 5) return null;
  const t = row[0];
  const o = row[1];
  const h = row[2];
  const l = row[3];
  const c = row[4];
  if (![t, o, h, l, c].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  if (!(h >= l)) return null;
  return { t, o, h, l, c };
}

// Closed 5-minute bars from an m5 list [[t,o,h,l,c], ...]: the bucket must be
// complete (t + 300 <= now). Sorted by t, one row per bucket.
export function closedBoxBars(m5, now) {
  const map = new Map();
  for (const row of m5 || []) {
    const b = normBar(row);
    if (!b || b.t + BOX_BUCKET_SEC > now) continue;
    map.set(b.t, b);
  }
  return Array.from(map.values()).sort((a, b) => a.t - b.t);
}

// All short-side box sweeps in a list of closed bars (ascending t). Rows may be
// [t,o,h,l,c] arrays or { t, o, h, l, c } objects.
// Returns [{ t, close, high, boxHigh, boxLow, fromT, toT }].
export function boxSweeps(input, boxBars = BOX_BARS) {
  const out = [];
  const rows = (Array.isArray(input) ? input : [])
    .map((r) => (Array.isArray(r) ? normBar(r) : r && typeof r === "object" && Number.isFinite(r.t) && Number.isFinite(r.h) && Number.isFinite(r.l) && Number.isFinite(r.c) ? r : null))
    .filter(Boolean);
  if (rows.length <= boxBars) return out;
  for (let i = boxBars; i < rows.length; i++) {
    let bh = -Infinity;
    let bl = Infinity;
    for (let j = i - boxBars; j < i; j++) {
      if (rows[j].h > bh) bh = rows[j].h;
      if (rows[j].l < bl) bl = rows[j].l;
    }
    if (!(bh > bl)) continue;
    const b = rows[i];
    if (b.h > bh && b.c < bh && b.c > bl) {
      out.push({
        t: b.t,
        close: b.c,
        high: b.h,
        boxHigh: bh,
        boxLow: bl,
        fromT: rows[i - boxBars].t,
        toT: rows[i - 1].t,
      });
    }
  }
  return out;
}

// One pair: previous state { lastBar, lastSignal } (or null on first look).
// Returns { state, alerts: [signal, ...] }. Pure: no clock, no I/O.
export function stepBoxSym(prev, m5, now, opts = {}) {
  const boxBars = opts.boxBars == null ? BOX_BARS : opts.boxBars;
  const cooldown = opts.cooldownBars == null ? 2 * boxBars + 1 : opts.cooldownBars;
  const maxAge = opts.maxAgeSec == null ? BOX_MAX_AGE_SEC : opts.maxAgeSec;
  const rows = closedBoxBars(m5, now);
  const prevState =
    prev && typeof prev === "object"
      ? { lastBar: Number(prev.lastBar) || 0, lastSignal: Number(prev.lastSignal) || 0 }
      : null;
  if (!rows.length) return { state: prevState, alerts: [] };
  const latest = rows[rows.length - 1].t;
  if (!prevState) {
    // First look at this pair: mark the newest closed bar, never alert on saved bars.
    return { state: { lastBar: latest, lastSignal: 0 }, alerts: [] };
  }
  const st = { lastBar: prevState.lastBar, lastSignal: prevState.lastSignal };
  const alerts = [];
  for (const sig of boxSweeps(rows, boxBars)) {
    if (sig.t <= st.lastBar) continue; // already seen
    if (st.lastSignal && sig.t < st.lastSignal + cooldown * BOX_BUCKET_SEC) continue; // cooldown
    if (now - (sig.t + BOX_BUCKET_SEC) > maxAge) continue; // too old (missed while down): skip
    st.lastSignal = sig.t;
    alerts.push(sig);
  }
  if (latest > st.lastBar) st.lastBar = latest;
  return { state: st, alerts };
}

// Push alert record. The push text is symbol + timeframe only.
// prec is the price precision of the pair (used by the alert list on the home page).
export function buildBoxAlert(e8, sig, now, tfLabel = BOX_TF_LABEL, prec = 2) {
  const text = String(e8) + " " + tfLabel;
  return {
    id: "box-" + e8 + "-" + tfLabel + "-" + sig.t,
    type: "box",
    t: now,
    candleTs: sig.t,
    sym: String(e8),
    name: String(e8),
    tf: tfLabel,
    title: text,
    body: text,
    boxHigh: sig.boxHigh,
    boxLow: sig.boxLow,
    sweepHigh: sig.high,
    entry: sig.close,
    prec: Number.isInteger(prec) ? prec : 2,
  };
}

// ---------- live record: what price did after each alert? ----------

function round1(v) {
  return Math.round(v * 10) / 10;
}

function utcDay(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

export function newBoxRec(a, ch, now) {
  const pip = ch && Number(ch.pip) > 0 ? Number(ch.pip) : 0.0001;
  const prec = ch && Number.isInteger(ch.prec) ? ch.prec : 2;
  return {
    id: a.id,
    sym: a.sym,
    tf: a.tf || BOX_TF_LABEL,
    t: a.candleTs,
    at: now,
    entry: a.entry,
    boxHigh: a.boxHigh,
    boxLow: a.boxLow,
    sweepHigh: a.sweepHigh,
    pip,
    prec,
    n: 0,
    favPips: 0,
    advPips: 0,
    targetHit: false,
    stopHit: false,
    first: "",
    bothSameBar: false,
    status: "open",
    doneAt: 0,
    note: "",
    retPips: null,
  };
}

// Update every open record with the closed 5m bars that came after its signal
// bar. Reads st.charts, writes st.box.recs. Bars of a past day cannot be
// replayed from the charts, so those records close with what they have.
export function updateBoxRecs(st, now) {
  if (!st || !st.box || !Array.isArray(st.box.recs)) return;
  const charts = (st.charts && st.charts.symbols) || {};
  const today = utcDay(now);
  for (const rec of st.box.recs) {
    if (!rec || rec.status !== "open") continue;
    const ch = charts[rec.sym];
    const recDay = utcDay(rec.t);
    if (!ch || !Array.isArray(ch.m5) || (ch.day && ch.day !== recDay)) {
      rec.status = "done";
      rec.doneAt = now;
      rec.note = ch ? "day end" : "no chart";
      continue;
    }
    if (recDay !== today) {
      rec.status = "done";
      rec.doneAt = now;
      rec.note = "day end";
      continue;
    }
    const rows = closedBoxBars(ch.m5, now).filter((b) => b.t > rec.t);
    if (!rows.length) continue;
    const eps = 1e-12;
    const pip = Number(rec.pip) > 0 ? Number(rec.pip) : 0.0001;
    let n = Number(rec.n) || 0;
    for (const b of rows) {
      if (n >= BOX_EVAL_BARS) break;
      n++;
      const fav = (rec.entry - b.l) / pip; // short from the signal close: lower = good
      const adv = (b.h - rec.entry) / pip; // higher = bad
      if (fav > rec.favPips) rec.favPips = round1(fav);
      if (adv > rec.advPips) rec.advPips = round1(adv);
      const tHit = b.l <= rec.boxLow + eps;
      const sHit = b.h >= rec.sweepHigh - eps;
      if (!rec.first) {
        if (tHit && sHit) {
          rec.targetHit = true;
          rec.stopHit = true;
          rec.bothSameBar = true;
          rec.first = "both";
        } else if (tHit) {
          rec.targetHit = true;
          rec.first = "target";
        } else if (sHit) {
          rec.stopHit = true;
          rec.first = "stop";
        }
      } else {
        if (tHit) rec.targetHit = true;
        if (sHit) rec.stopHit = true;
      }
      rec.n = n;
      rec.retPips = round1((rec.entry - b.c) / pip);
      if (rec.first) {
        rec.status = "done";
        rec.doneAt = now;
        rec.barsToFirst = n;
        rec.note = rec.first === "target" ? "target first" : rec.first === "stop" ? "stop first" : "target + stop in one bar";
        break;
      }
      if (n >= BOX_EVAL_BARS) {
        rec.status = "done";
        rec.doneAt = now;
        rec.note = "timeout";
        break;
      }
    }
  }
}

// Paper record summary over all saved alerts (or a subset).
export function boxStats(recs) {
  const list = (Array.isArray(recs) ? recs : []).filter(Boolean);
  const done = list.filter((r) => r.status === "done");
  const target = done.filter((r) => r.first === "target").length;
  const stop = done.filter((r) => r.first === "stop").length;
  const both = done.filter((r) => r.first === "both").length;
  const neither = done.filter((r) => !r.first).length;
  const decided = target + stop;
  const avg = (arr, k) => {
    const vals = arr.map((r) => Number(r[k])).filter((v) => Number.isFinite(v));
    return vals.length ? round1(vals.reduce((s, v) => s + v, 0) / vals.length) : null;
  };
  const withRet = done.filter((r) => r.retPips != null);
  return {
    total: list.length,
    open: list.filter((r) => r.status === "open").length,
    done: done.length,
    target,
    stop,
    both,
    neither,
    decided,
    targetPct: decided ? round1((target / decided) * 100) : null,
    avgFavPips: avg(done, "favPips"),
    avgAdvPips: avg(done, "advPips"),
    avgRetPips: avg(withRet, "retPips"),
  };
}

// Eastern Time (America/New_York) calendar day "YYYY-MM-DD" and clock "HH:MM".
function etDay(ts) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts * 1000));
}

export function buildBoxStatus(st, now) {
  const box = st && st.box ? st.box : { syms: {}, recs: [] };
  const recs = Array.isArray(box.recs) ? box.recs : [];
  const today = etDay(now);
  const todayRecs = recs.filter((r) => r && etDay(r.t) === today);
  return {
    ok: true,
    now,
    v: BOX_VERSION,
    tf: BOX_TF_LABEL,
    bars: BOX_BARS,
    cooldownBars: BOX_COOLDOWN_BARS,
    evalBars: BOX_EVAL_BARS,
    seen: Object.keys(box.syms || {}).length,
    stats: boxStats(recs),
    todayStats: boxStats(todayRecs),
    today: todayRecs.slice(0, 40),
    recs: recs.slice(0, BOX_RECS_SHOWN),
    disclaimer: "Alert only, paper record only. No orders, no costs, no stops. Not financial advice.",
  };
}

// Run the detector for every selected pair from the saved 5-minute charts.
// Updates st.box (same KV state value, no extra write) and returns new alerts.
export function runBoxAlerts(st, now, opts = {}) {
  if (!st.box || st.box.v !== BOX_VERSION || !st.box.syms) st.box = emptyBoxState();
  if (!Array.isArray(st.box.recs)) st.box.recs = [];
  const charts = st.charts && st.charts.symbols ? st.charts.symbols : {};
  const selected = Array.isArray(st.selected) ? st.selected : [];
  const out = [];
  for (const id of selected) {
    const ch = charts[id];
    if (!ch || !Array.isArray(ch.m5) || !ch.m5.length) continue;
    const r = stepBoxSym(st.box.syms[id], ch.m5, now, opts);
    if (r.state) st.box.syms[id] = r.state;
    for (const sig of r.alerts) {
      const a = buildBoxAlert(id, sig, now, BOX_TF_LABEL, ch && Number.isInteger(ch.prec) ? ch.prec : 2);
      out.push(a);
      st.box.recs.unshift(newBoxRec(a, ch, now));
    }
  }
  for (const k of Object.keys(st.box.syms)) {
    if (selected.indexOf(k) < 0) delete st.box.syms[k];
  }
  if (st.box.recs.length > BOX_MAX_RECS) st.box.recs = st.box.recs.slice(0, BOX_MAX_RECS);
  updateBoxRecs(st, now);
  return out;
}

// ---------- /box page: today's sweeps + the live paper record ----------

export const BOX_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Box sweeps 5m</title>
<style>
  table.tbl td.none { white-space: normal; color: var(--dim); padding: 8px 4px; }
${THEME_CSS}
${UI_FX_CSS}
</style>
</head>
<body data-page="box">
<div class="shell">${shellTop("box")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("box")}
      <h1>Box Sweeps 5m</h1>
      <div class="sub">Paper test of the 5-minute box sweep. Alerts only, no orders.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions"><span class="live" id="state">Loading...</span></div>
  </div>
  <div class="tiles" id="btiles"></div>
  <h2>Today's sweeps</h2>
  <div class="card scroll"><table class="tbl"><thead><tr><th>Time ET</th><th>Pair</th><th>TF</th><th>Box high</th><th>Box low</th><th>Sweep high</th><th>Entry</th><th>Fav / Adv pips</th><th>Bars</th><th>Result</th></tr></thead><tbody id="today"></tbody></table></div>
  <h2>Earlier alerts</h2>
  <div class="card scroll"><table class="tbl"><thead><tr><th>Time ET</th><th>Pair</th><th>Box high</th><th>Box low</th><th>Entry</th><th>Fav / Adv pips</th><th>Ret pips</th><th>Result</th></tr></thead><tbody id="recs"></tbody></table></div>

  <h2>Live paper record ${infoBtn("paper", "Live paper record")}</h2>
  <div class="card">
    <div class="tiles" id="rtiles"></div>
  </div>

  ${stepNextCard("box")}
  ${infoPanel("what", "What this means", "<ul><li><b>Box</b>: the high and low of the last " + BOX_BARS + " closed 5-minute bars.</li><li><b>Sweep</b>: a 5-minute bar goes above the box high, then closes back inside the box.</li><li><b>Target first</b>: price touched the box low before the sweep high.</li><li><b>Stop first</b>: price touched the sweep high before the box low.</li><li><b>No level</b>: price touched neither level in " + BOX_EVAL_BARS + " bars.</li><li><b>Fav / Adv pips</b>: best move for a short / worst move against it.</li><li><b>Ret pips</b>: entry minus the last close. A plus number means price fell.</li><li>One alert per pair per bar. The pair then waits " + BOX_COOLDOWN_BARS + " bars. This is not financial advice.</li></ul>")}
  ${infoPanel("paper", "Live paper record", "<p>Paper only. Entry = the close of the swept bar. Target = the box low. Stop = the sweep bar high. Time out = " + BOX_EVAL_BARS + " bars (85 min). No order, no cost.</p>")}
  <div class="foot">Research only. No orders. Not financial advice.</div>
</main>
</div>
<script>
${SHELL_JS}
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(v, prec) {
    if (v === null || v === undefined) return '-';
    return Number(v).toFixed(Number.isInteger(prec) ? prec : 2);
  }
  var ET = 'America/New_York';
  function hhmm(ts) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: ET, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts * 1000));
  }
  function etDay(ts) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: ET, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts * 1000));
  }
  function result(r) {
    if (r.status === 'open') return '<span class="chip blue">OPEN ' + esc(r.n) + '/' + ${BOX_EVAL_BARS} + '</span>';
    if (r.first === 'target') return '<span class="chip green">TARGET FIRST</span>';
    if (r.first === 'stop') return '<span class="chip red">STOP FIRST</span>';
    if (r.first === 'both') return '<span class="chip amber">BOTH 1 BAR</span>';
    return '<span class="chip gray">NO LEVEL</span>';
  }
  function render(d) {
    if (!d || !d.ok) { $('state').textContent = 'No box record yet'; return; }
    var s = d.stats || {};
    $('state').textContent = 'Box ' + d.bars + ' bars ' + d.tf + ' \u00b7 wait ' + d.cooldownBars + ' bars \u00b7 watching ' + d.seen + ' pairs';
    var pct = (typeof s.targetPct === 'number' && isFinite(s.targetPct)) ? s.targetPct : null;
    $('btiles').innerHTML =
      uiTile({ label: 'Alerts', value: s.total, sub: (s.open == null ? 0 : s.open) + ' open' }) +
      uiTile({ label: 'Target %', value: pct === null ? '-' : pct + '%', pct: pct, sub: 'Target first ' + (s.target == null ? '-' : s.target) }) +
      uiTile({ label: 'Stop first', value: s.stop }) +
      uiTile({ label: 'No level', value: s.neither });
    $('rtiles').innerHTML =
      uiTile({ label: 'Avg fav pips', value: s.avgFavPips }) +
      uiTile({ label: 'Avg adv pips', value: s.avgAdvPips }) +
      uiTile({ label: 'Avg ret pips', value: s.avgRetPips }) +
      uiTile({ label: 'Open now', value: s.open });
    var t = d.today || [];
    var th = '';
    for (var i = 0; i < t.length; i++) {
      var r = t[i];
      var p = Number.isInteger(r.prec) ? r.prec : 2;
      th += '<tr><td>' + esc(hhmm(r.t)) + '</td><td>' + esc(r.sym) + '</td><td>' + esc(r.tf) + '</td><td>' + fmt(r.boxHigh, p) + '</td><td>' + fmt(r.boxLow, p) + '</td><td>' + fmt(r.sweepHigh, p) + '</td><td>' + fmt(r.entry, p) + '</td><td>' + esc(r.favPips) + ' / ' + esc(r.advPips) + '</td><td>' + esc(r.n) + '</td><td>' + result(r) + '</td></tr>';
    }
    $('today').innerHTML = th || '<tr><td colspan="10" class="none">No sweep alert today yet. The page is live. It waits for a 5-minute bar that sweeps the box high and closes back inside.</td></tr>';
    var list = d.recs || [];
    var rh = '';
    for (var j = 0; j < list.length; j++) {
      var x = list[j];
      var p2 = Number.isInteger(x.prec) ? x.prec : 2;
      rh += '<tr><td>' + esc(etDay(x.t)) + ' ' + esc(hhmm(x.t)) + '</td><td>' + esc(x.sym) + '</td><td>' + fmt(x.boxHigh, p2) + '</td><td>' + fmt(x.boxLow, p2) + '</td><td>' + fmt(x.entry, p2) + '</td><td>' + esc(x.favPips) + ' / ' + esc(x.advPips) + '</td><td>' + (x.retPips === null || x.retPips === undefined ? '-' : esc(x.retPips)) + '</td><td>' + result(x) + '</td></tr>';
    }
    $('recs').innerHTML = rh || '<tr><td colspan="8" class="none">No alerts recorded yet.</td></tr>';
  }
  function load() {
    fetch('/api/box', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function (e) { $('state').textContent = 'Cannot reach the server: ' + e; });
  }
  load();
  setInterval(load, 60000);
})();
</script>
<script>
${UI_FX_JS}
</script>
</body>
</html>`;
