// Trade Manager page (/trade-manager) — TODO item 17, Option C (order
// checklist + armed plans). Page HTML/CSS/JS only; data and saves come from
// GET / POST /api/trade-manager (alerts/trade_manager.mjs). Alerts only: the
// page sends no orders and has no close buttons. The user moves the stop in
// MT4. Design: docs/superpowers/specs/2026-12-27-trade-manager-design.md
// Not financial advice.

import { THEME_CSS, shellTop, SHELL_JS, stepChip, helpBtn, infoBtn, infoPanel } from "./ui_theme.mjs";

export const TRADE_MANAGER_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D0B18">
<title>BTMMHACK - Trade Manager</title>
<style>
${THEME_CSS}
  /* Trade Manager page (Option C): order checklist, ticket form, armed plans
     with an SL -> TP price track, phone alert card. Accent from THEME_CSS. */
  .acctrow { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:10px; }
  .acctrow .live { font-size:11px; padding:5px 9px; }
  .achip { display:inline-flex; align-items:center; gap:6px; background:#221C3A; border:1px solid var(--line); border-radius:999px; padding:4px 9px 4px 8px; font-size:11px; font-weight:700; }
  .achip .dot { width:7px; height:7px; border-radius:50%; background:var(--dim2); flex:none; }
  .achip.live .dot { background:var(--good); }
  .achip .ast { font-size:9px; font-weight:800; padding:2px 6px; border-radius:999px; background:#103C30; color:#6EE7B7; }
  .achip .ast.gray { background:#2A2440; color:var(--dim); }
  .live.off::before { display:none; }
  .banner { border-radius:14px; padding:9px 12px; margin:0 0 10px; font-size:12.5px; border:1px solid var(--line); background:var(--card); }
  .banner.err { background:#3B1226; border-color:#7F1D3D; color:#FFC9D6; }
  .ronote { margin:-4px 0 10px; }
  .muted { color:var(--dim); font-size:12px; }
  .sg-p { color:#6EE7B7; }
  .sg-n { color:#FF8FA3; }
  .sg-z { color:var(--dim2); }

  /* cards */
  .pcard { padding:12px 14px; margin-top:10px; }
  .phead { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
  .phead b { font-size:13.5px; font-weight:800; display:inline-flex; align-items:center; }
  .phead .ibtn { margin-left:5px; }
  .pright { color:var(--dim); font-size:11px; white-space:nowrap; display:inline-flex; align-items:center; gap:8px; }
  .perr { color:#FF8FA3; font-size:12px; margin-top:8px; }

  /* order checklist */
  #checkRows { margin-top:8px; }
  .crow { display:grid; grid-template-columns:20px minmax(0,1fr) auto; align-items:center; gap:8px; padding:7px 0; border-top:1px solid var(--line2); font-size:11.8px; }
  .crow:first-child { border-top:0; }
  .crow .ctxt { min-width:0; overflow-wrap:anywhere; }
  .crow.empty .ctxt, .crow.off .ctxt { color:var(--dim); }
  .cico { display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; border-radius:50%; font-size:10.5px; font-weight:800; line-height:1; flex:none; }
  .cico.ok { background:#103C30; color:#6EE7B7; border:1px solid #1E6450; }
  .cico.bad { background:#3B1226; color:#FF8FA3; border:1px solid #7F1D3D; }
  .cico.nil { background:var(--card2); color:var(--dim2); border:1px solid var(--line2); }
  .pill { display:inline-block; padding:2px 7px; border-radius:999px; font-size:8.6px; font-weight:800; letter-spacing:.3px; white-space:nowrap; line-height:1.35; }
  .pill.pass { background:#103C30; color:#6EE7B7; border:1px solid #1E6450; }
  .pill.fail { background:#3B1226; color:#FF8FA3; border:1px solid #7F1D3D; }
  .pill.on { background:#3A2A0C; color:#FBBF24; border:1px solid #966E22; }
  .pill.off { background:var(--card2); color:var(--dim2); border:1px solid var(--line2); }

  /* ticket form */
  .tkrow { display:flex; align-items:center; gap:10px; margin-top:10px; }
  .tklab { color:var(--dim); font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:.4px; width:44px; flex:none; }
  select#tkPair { flex:1; min-width:0; background:var(--card2); color:var(--txt); border:1px solid var(--line); border-radius:10px; padding:9px 10px; font-family:inherit; font-size:13px; font-weight:700; }
  .sides { display:inline-flex; gap:6px; }
  .sides button { min-width:64px; padding:8px 12px; }
  .tkgrid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:10px; }
  .tf { display:flex; flex-direction:column; gap:3px; min-width:0; }
  .tf > span { color:var(--dim); font-size:10.5px; font-weight:800; letter-spacing:.3px; text-transform:uppercase; }
  .tf input { width:100%; min-width:0; background:var(--card2); color:var(--txt); border:1px solid var(--line); border-radius:10px; padding:9px 10px; font-family:inherit; font-size:14px; font-weight:700; font-variant-numeric:tabular-nums; }
  .tf small { color:var(--dim2); font-size:10.5px; min-height:14px; font-variant-numeric:tabular-nums; }
  .tkstrip { display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin-top:10px; font-size:11.5px; color:var(--dim); }
  .tkstrip b { color:var(--a2); font-size:12px; white-space:nowrap; }
  .swrow { display:flex; align-items:center; gap:8px; margin-top:10px; font-size:12px; flex-wrap:wrap; }
  .swlab { color:var(--dim); font-size:11px; font-weight:800; letter-spacing:.3px; text-transform:uppercase; min-width:96px; }
  .sw { position:relative; width:34px; height:19px; min-width:34px; padding:0; border-radius:999px; border:1px solid var(--line); background:#2A2440; flex:none; }
  .sw::after { content:""; position:absolute; top:2px; left:2px; width:13px; height:13px; border-radius:50%; background:#fff; transition:left .12s; }
  .sw.on { background:var(--good); border-color:transparent; }
  .sw.on::after { left:17px; }
  .swtxt { color:var(--dim); font-size:11.5px; display:inline-flex; align-items:center; gap:4px; flex-wrap:wrap; }
  .num3 { width:48px; background:var(--card2); color:var(--txt); border:1px solid var(--line); border-radius:8px; padding:5px 6px; font-family:inherit; font-size:12.5px; font-weight:700; text-align:center; font-variant-numeric:tabular-nums; }
  .tkacts { display:flex; gap:8px; margin-top:12px; flex-wrap:wrap; }
  .tkacts .primary, .tkacts .ghost { flex:1; min-width:110px; padding:10px 12px; }
  button.bad { color:#FF8FA3; border-color:#7F1D3D; }

  /* armed plans */
  #plansList { margin-top:8px; }
  .pblk { background:var(--card2); border:1px solid var(--line2); border-radius:12px; padding:10px 12px 8px; margin-top:8px; cursor:pointer; }
  .pblk:first-child { margin-top:0; }
  .pblk.sel { border-color:var(--a2); box-shadow:0 0 0 1px var(--a2) inset; }
  .pb-h { display:flex; align-items:center; gap:7px; min-width:0; }
  .pb-p { font-size:13px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .pb-l { color:var(--dim); font-size:10.5px; white-space:nowrap; }
  .pb-r { margin-left:auto; font-size:11px; font-weight:800; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .sb { display:inline-block; font-size:8.6px; font-weight:800; text-align:center; padding:1px 7px; border-radius:999px; line-height:1.35; }
  .sb.buy { background:#0F343E; color:#A5F3FC; border:1px solid #228CAA; }
  .sb.sell { background:#3E1524; color:#FECDD3; border:1px solid #AA3C5A; }
  .trk { margin-top:4px; }
  .trk-nowrow { position:relative; height:15px; }
  .trk-now { position:absolute; top:1px; transform:translateX(-50%); font-size:8.6px; font-weight:800; color:#93C5FD; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .trk-bar { position:relative; height:12px; }
  .trk-base { position:absolute; left:0; right:0; top:4px; height:4px; border-radius:99px; background:#241F3F; }
  .trk-fill { position:absolute; top:4px; height:4px; border-radius:99px; background:#60A5FA; min-width:2px; }
  .trk-tick { position:absolute; top:0; width:2px; height:12px; margin-left:-1px; border-radius:1px; }
  .trk-tick.sl { background:#F43F5E; }
  .trk-tick.tp { background:#34D399; }
  .trk-tick.en { background:#E2E8F0; }
  .trk-tick.be { background:#FBBF24; }
  .trk-dot { position:absolute; top:6px; width:10px; height:10px; margin:-5px 0 0 -5px; border-radius:50%; background:#60A5FA; border:2px solid #fff; box-sizing:border-box; }
  .trk-lbls { position:relative; height:15px; }
  .trk-l { position:absolute; top:1px; transform:translateX(-50%); font-size:8.8px; font-weight:800; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .trk-l.sl { color:#FF8FA3; }
  .trk-l.tp { color:#6EE7B7; }
  .trk-l.en { color:#E2E8F0; }
  .trk-l.be { color:#FBBF24; }
  .nextline { display:flex; align-items:flex-start; gap:6px; margin-top:6px; font-size:10.8px; color:var(--dim); }
  .ndot { width:7px; height:7px; border-radius:50%; background:var(--warn); flex:none; margin-top:3px; }
  .pb-f { display:flex; justify-content:flex-end; margin-top:4px; }
  .pb-f button { padding:3px 9px; font-size:10.5px; }
  .addbtn { display:block; width:100%; margin-top:10px; padding:10px 12px; border-radius:11px; background:var(--card2); border:1px dashed #3A3160; color:#93C5FD; font-size:12.5px; font-weight:800; }

  /* phone alert */
  .notif { position:relative; margin-top:8px; padding:10px 12px 10px 16px; border-radius:14px; background:#141823; border:1px solid #34445A; }
  .nbar { position:absolute; left:2px; top:12px; bottom:12px; width:3px; border-radius:2px; background:var(--warn); }
  .nh { display:flex; align-items:center; gap:5px; font-size:9.6px; font-weight:700; color:var(--dim2); }
  .ndotp { width:7px; height:7px; border-radius:50%; background:#EC4899; flex:none; }
  .nt { font-size:12.4px; font-weight:800; margin-top:4px; }
  .nb { font-size:11.6px; color:#D8E1EE; margin-top:2px; line-height:1.45; }
</style>
</head>
<body data-page="trade-manager">
<div class="shell">${shellTop("trade-manager")}
<main>
  <div class="pagehead">
    <div>
      ${stepChip("trade-manager")}
      <h1>Trade Manager</h1>
      <div class="sub">Run the checks, then arm the plan. The server watches price; you move the stop in MT4.</div>
      ${helpBtn("what")}
    </div>
    <div class="actions">
      <a class="btn small ghost" href="/api/trade-manager">JSON</a>
    </div>
  </div>

  <div class="acctrow"><span id="acctChip"></span><span id="syncTag" class="live off">Loading...</span></div>
  <div id="roNote" class="muted ronote" style="display:none">Read-only: add ?key=YOUR_UI_KEY to the link to save plans.</div>
  <div id="banner" class="banner err" style="display:none"></div>

  <div class="card pcard" id="checkCard">
    <div class="phead"><b>Order checklist ${infoBtn("checks", "Order checklist")}</b><span class="pright" id="checkRight">&nbsp;</span></div>
    <div id="checkRows"><div class="muted">Loading...</div></div>
  </div>

  <div class="card pcard" id="ticketCard" style="display:none">
    <div class="phead"><b><span id="tkTitle">New plan</span> ${infoBtn("ticket", "Plan ticket")}</b><button type="button" class="small ghost" id="tkCancel">Cancel</button></div>
    <div class="tkrow"><label class="tklab" for="tkPair">Pair</label><select id="tkPair"></select></div>
    <div class="tkrow"><span class="tklab">Side</span><span class="sides"><button type="button" id="tkBuy" class="on">BUY</button><button type="button" id="tkSell">SELL</button></span></div>
    <div class="tkgrid">
      <label class="tf"><span>Entry</span><input id="tkEntry" type="text" inputmode="decimal" autocomplete="off" placeholder="1.26800"><small id="tkEntryHint">—</small></label>
      <label class="tf"><span>Stop loss</span><input id="tkSl" type="text" inputmode="decimal" autocomplete="off" placeholder="1.26600"><small id="tkSlHint">—</small></label>
      <label class="tf"><span>Take profit</span><input id="tkTp" type="text" inputmode="decimal" autocomplete="off" placeholder="1.27200"><small id="tkTpHint">—</small></label>
      <label class="tf"><span>Lots</span><input id="tkLots" type="text" inputmode="decimal" autocomplete="off" placeholder="0.20"><small id="tkLotsHint">—</small></label>
    </div>
    <div class="tkstrip"><span id="tkStrip">Type the ticket...</span><b id="tkRR"></b></div>
    <div class="swrow"><span class="swlab">Break-even</span><button type="button" class="sw on" id="swBe" role="switch" aria-checked="true" aria-label="Break-even switch"></button><span class="swtxt">at <input id="tkBePips" class="num3" type="text" inputmode="numeric" value="15" aria-label="Break-even pips"> pips → SL to entry</span></div>
    <div class="swrow"><span class="swlab">Trailing</span><button type="button" class="sw on" id="swTrail" role="switch" aria-checked="true" aria-label="Trailing switch"></button><span class="swtxt">from <input id="tkTrailFrom" class="num3" type="text" inputmode="numeric" value="20" aria-label="Trail from pips"> pips · <input id="tkTrailStep" class="num3" type="text" inputmode="numeric" value="10" aria-label="Trail step pips">-pip steps</span></div>
    <div class="swrow"><span class="swlab">Target and stop</span><button type="button" class="sw on" id="swTpsl" role="switch" aria-checked="true" aria-label="Target and stop switch"></button><span class="swtxt">alerts at the target and the stop</span></div>
    <div class="tkacts"><button type="button" class="primary" id="tkArm" disabled>Arm plan</button><button type="button" class="ghost bad" id="tkClear" style="display:none">Clear</button></div>
    <div id="tkErr" class="perr" style="display:none"></div>
  </div>

  <div class="card pcard" id="plansCard">
    <div class="phead"><b>Armed plans ${infoBtn("plans", "Armed plans")}</b><span class="pright" id="plansRight">Loading...</span></div>
    <div id="plansList"><div class="muted">Loading...</div></div>
    <div id="planErr" class="perr" style="display:none"></div>
    <button type="button" class="addbtn" id="addBtn">+ New plan for another pair</button>
  </div>

  <div class="card pcard" id="alertCard">
    <div class="phead"><b><span id="alertTitle">PHONE ALERT · EXAMPLE</span> ${infoBtn("alert", "Phone alert")}</b></div>
    <div class="notif"><i class="nbar"></i><div class="nh"><i class="ndotp"></i>BTMMHACK · now</div><div class="nt" id="notifTitle">Trade Manager · GBPUSD</div><div class="nb" id="notifBody">Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.</div></div>
  </div>

  <div class="foot">Alerts only. You move the stop in MT4. Not financial advice.<br>Data: Pair Chart prices + E8 balance. Saved on the phone server.</div>

  ${infoPanel("what", "What this means", "<ul><li><b>Order checklist:</b> six checks on the ticket before you place the trade in MT4. PASS = the rule is met (risk under 1% of the balance, R:R 1:1 or better, stop 1 to 40 pips, phone alerts + kill switch ON). ON = an alert switch is armed.</li><li><b>Risk $:</b> $10 per pip for 1.00 lot, for FX pairs quoted in USD (EURUSD, GBPUSD, AUDUSD, NZDUSD). Other pairs show pips only.</li><li><b>Armed plans:</b> a plan is typed by hand: pair, side, entry, stop, target, lots. One plan per pair on the watch list. The server checks the live price every 2 minutes.</li><li><b>Alerts:</b> the phone tells you when price reaches a plan level. You move the stop in MT4. The server sends no orders.</li></ul>")}
  ${infoPanel("checks", "Order checklist", "<ul><li><b>Risk:</b> the money at risk (stop pips x lots x $ per pip) must be 1% of the balance or less. When the balance or the $ value is not known, the check only needs a stop of 1 to 40 pips.</li><li><b>Reward:</b> the target on the right side of the entry, with R:R 1:1 or better.</li><li><b>Stop:</b> 1 to 40 pips from the entry (same hard max as Pattern Agent).</li><li><b>Break-even / Trailing:</b> the alert switches. ON = armed; both rule values must be below the target.</li><li><b>Phone alerts:</b> the alerts master switch and the kill switch must be ON to arm a plan.</li><li>Arm plan stays off until all four PASS/FAIL checks show PASS.</li></ul>")}
  ${infoPanel("ticket", "Plan ticket", "<ul><li><b>Pair:</b> one of your watch-list pairs (max 12). One plan per pair; saving the same pair again updates the plan.</li><li><b>Entry, Stop loss, Take profit:</b> prices. The pips show under each field. BUY needs stop &lt; entry &lt; target; SELL the other way.</li><li><b>Lots:</b> 0.01 to 100 (2 decimals).</li><li><b>Switches:</b> Break-even (at +15 pips: SL to entry), Trailing (from +20 pips, 10-pip steps: SL 10 pips behind price) and Target and stop. The three numbers can be changed.</li><li><b>Arm plan</b> saves the plan and starts the watch. No order is sent.</li></ul>")}
  ${infoPanel("plans", "Armed plans", "<ul><li>Each block shows the plan on a price track from the stop (left) to the target (right), with the entry, the break-even trigger (when ON) and the live price.</li><li><b>Next:</b> the next alert level and how many pips away it is.</li><li>Each alert fires once per level. After the break-even alert the trailing alert fires at each next step (+10 pips).</li><li>After a target or stop alert the watch is done. Edit the plan or Clear it to arm it again.</li><li>Tap a block to edit the plan. Clear removes the plan.</li></ul>")}
  ${infoPanel("alert", "Phone alert", "<ul><li>The phone tells you when price reaches a plan level: break-even, trailing step, target or stop.</li><li>Example: <b>Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.</b> You move the stop in MT4.</li><li>Alerts need the alerts master switch ON and the kill switch ON. The three Pair Chart switches do not stop them.</li><li>The example plan: GBPUSD H1, BUY 1.26800, stop 1.26600, target 1.27200, 0.20 lots.</li></ul>")}
</main>
</div>
<script>${SHELL_JS}</script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  var KEY = "";
  try { KEY = new URLSearchParams(location.search).get("key") || ""; } catch (e) { KEY = ""; }
  var V = null, ticket = null, selPair = "", loading = false, saving = false;

  // ---------- number text ----------
  function whole(v) { var n = Number(v); if (!isFinite(n)) return 0; return n < 0 ? -Math.round(-n) : Math.round(n); }
  function curSym(c) { var u = String(c || "").toUpperCase(); return !u || u === "USD" || u === "$" ? "$" : u === "EUR" ? "€" : u === "GBP" ? "£" : u + " "; }
  function commas(n) { return String(Math.abs(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); }
  function money(v, c) { if (v === null || v === undefined || !isFinite(Number(v))) return "—"; var n = whole(v); return (n < 0 ? "-" : "") + curSym(c) + commas(n); }
  function fmtPrice(v, prec) { var n = Number(v); if (!isFinite(n)) return "—"; return n.toFixed(Number.isInteger(prec) ? prec : 2); }
  function signed(n) { var r = Math.round(Number(n)); return (r > 0 ? "+" : "") + String(r); }
  function fmtRR(rr) { var v = Math.abs(Number(rr)); if (!isFinite(v)) return "1:0"; var near = Math.round(v); return "1:" + (Math.abs(v - near) < 0.05 ? String(near) : v.toFixed(1)); }
  function parseNum(s) { var t = String(s === null || s === undefined ? "" : s).trim().replace(/,/g, ""); if (t === "" || !/^-?\\d*\\.?\\d+$/.test(t)) return null; var n = Number(t); return isFinite(n) ? n : null; }
  function parseIntStrict(s) { var t = String(s === null || s === undefined ? "" : s).trim(); if (!/^\\d+$/.test(t)) return null; var n = Number(t); return Number.isInteger(n) ? n : null; }
  function intOk(v) { return Number.isInteger(v) && v >= 1 && v <= 500; }
  function pctTxt(p) { return p < 0.01 ? "<0.01%" : p.toFixed(2) + "%"; }

  // ---------- view helpers ----------
  function watchOf(pair) {
    var list = (V && V.watch) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].e8 === pair) return list[i];
    return null;
  }
  function planOf(pair) {
    var list = (V && V.plans) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].pair === pair) return list[i];
    return null;
  }
  function freePair() {
    var list = (V && V.watch) || [];
    for (var i = 0; i < list.length; i++) if (!planOf(list[i].e8)) return list[i].e8;
    return "";
  }
  function selectedPlan() {
    var list = (V && V.plans) || [];
    if (selPair) { var p = planOf(selPair); if (p) return p; }
    return list.length ? list[0] : null;
  }
  function nearestPlan() {
    var list = (V && V.plans) || [], best = null;
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (q && q.next && (!best || Number(q.next.pipsAway) < Number(best.next.pipsAway))) best = q;
    }
    return best || (list.length ? list[0] : null);
  }
  function balOf() {
    if (!V) return null;
    var b = V.balance;
    return V.linked && b !== null && b !== undefined && isFinite(Number(b)) && Number(b) > 0 ? Number(b) : null;
  }

  // ---------- checklist (same rules as checkPlan on the server) ----------
  function localChecks(p, w) {
    var pip = w && w.pip ? Number(w.pip) : null;
    var cur = (V && V.currency) || "";
    var bal = balOf();
    var entry = p.entry, sl = p.sl, tp = p.tp, lots = p.lots;
    var haveE = entry !== null && entry > 0, haveS = sl !== null && sl > 0, haveT = tp !== null && tp > 0, haveL = lots !== null && lots > 0;
    var haveES = !!(haveE && haveS && pip), haveET = !!(haveE && haveT && pip);
    var stopPips = haveES ? Math.abs(entry - sl) / pip : null;
    var tpPips = haveET ? Math.abs(tp - entry) / pip : null;
    var rr = stopPips && tpPips !== null ? tpPips / stopPips : null;
    var sideOk = haveES ? (p.side === "SELL" ? sl > entry : sl < entry) : null;
    var tpSideOk = haveET ? (p.side === "SELL" ? tp < entry : tp > entry) : null;
    var isFxUsd = !!(pip && p.pair && String(p.pair).length === 6 && String(p.pair).slice(3) === "USD" && Math.abs(pip - 0.0001) < 1e-9);
    var upp = isFxUsd ? 10 : null;
    var risk = upp !== null && stopPips !== null && haveL ? stopPips * lots * upp : null;
    var reward = upp !== null && tpPips !== null && haveL ? tpPips * lots * upp : null;
    var riskPct = risk !== null && bal !== null ? risk / bal * 100 : null;
    var stopOk = stopPips !== null && stopPips >= 1 - 1e-6 && stopPips <= 40 + 1e-6 && sideOk === true;
    var rows = [];
    if (!haveES || !haveL) rows.push({ key: "risk", text: "Risk —", state: "empty", blocking: true });
    else if (risk !== null && riskPct !== null) rows.push({ key: "risk", text: "Risk " + money(risk, cur) + " · " + pctTxt(riskPct) + " of " + money(bal, cur), state: riskPct <= 1 + 1e-9 && sideOk !== false ? "pass" : "fail", blocking: true });
    else if (risk !== null) rows.push({ key: "risk", text: "Risk " + money(risk, cur) + " · balance not loaded", state: stopOk ? "pass" : "fail", blocking: true });
    else rows.push({ key: "risk", text: "Risk " + Math.round(stopPips) + " pips · no $ value for this pair", state: stopOk ? "pass" : "fail", blocking: true });
    if (!haveET || !haveS || rr === null) rows.push({ key: "reward", text: "Reward —", state: "empty", blocking: true });
    else rows.push({ key: "reward", text: (reward !== null ? "Reward " + money(reward, cur) : "Reward " + Math.round(tpPips) + " pips") + " · R:R " + fmtRR(rr), state: rr >= 1 - 1e-6 && tpSideOk === true && sideOk !== false ? "pass" : "fail", blocking: true });
    if (!haveES) rows.push({ key: "stop", text: "Stop —", state: "empty", blocking: true });
    else rows.push({ key: "stop", text: "Stop " + Math.round(stopPips) + " pips (max 40)", state: stopOk ? "pass" : "fail", blocking: true });
    var bep = p.bePips === null || p.bePips === undefined ? "—" : String(p.bePips);
    var beState = "off";
    if (p.be) beState = p.bePips === null || p.bePips === undefined || (tpPips !== null && p.bePips >= tpPips - 1e-9) ? "fail" : "on";
    rows.push({ key: "be", text: "Break-even at +" + bep + " pips → SL to entry", state: beState, blocking: false });
    var trf = p.trailFrom === null || p.trailFrom === undefined ? "—" : String(p.trailFrom);
    var trs = p.trailStep === null || p.trailStep === undefined ? "—" : String(p.trailStep);
    var trState = "off";
    if (p.trail) trState = p.trailFrom === null || p.trailFrom === undefined || p.trailStep === null || p.trailStep === undefined || (tpPips !== null && p.trailFrom >= tpPips - 1e-9) ? "fail" : "on";
    rows.push({ key: "trail", text: "Trailing from +" + trf + " pips · " + trs + "-pip steps", state: trState, blocking: false });
    var aText = "Phone alerts ON · kill switch ON", aState = "pass";
    if (V && V.killOff) { aText = "Kill switch OFF"; aState = "fail"; }
    else if (V && V.alertsOn === false) { aText = "Phone alerts OFF"; aState = "fail"; }
    else if (!V) { aText = "Phone alerts —"; aState = "empty"; }
    rows.push({ key: "alerts", text: aText, state: aState, blocking: true });
    return rows;
  }

  function icFor(state) {
    if (state === "pass" || state === "on") return '<span class="cico ok">✓</span>';
    if (state === "fail") return '<span class="cico bad">✕</span>';
    return '<span class="cico nil">·</span>';
  }
  function pillFor(state) {
    if (state === "pass") return '<span class="pill pass">PASS</span>';
    if (state === "fail") return '<span class="pill fail">FAIL</span>';
    if (state === "on") return '<span class="pill on">ON</span>';
    if (state === "off") return '<span class="pill off">OFF</span>';
    return '<span class="pill off">—</span>';
  }
  function rowHtml(r) {
    return '<div class="crow ' + r.state + '" data-k="' + r.key + '">' + icFor(r.state) + '<span class="ctxt">' + esc(r.text) + '</span>' + pillFor(r.state) + '</div>';
  }

  // ---------- ticket form ----------
  function readTicket() {
    var w = watchOf(ticket.pair) || {};
    var plan = {
      pair: ticket.pair, side: ticket.side,
      entry: parseNum($("tkEntry").value), sl: parseNum($("tkSl").value), tp: parseNum($("tkTp").value), lots: parseNum($("tkLots").value),
      be: ticket.be, trail: ticket.trail, tpsl: ticket.tpsl,
      bePips: parseIntStrict($("tkBePips").value), trailFrom: parseIntStrict($("tkTrailFrom").value), trailStep: parseIntStrict($("tkTrailStep").value)
    };
    return { plan: plan, w: w };
  }
  function ticketNumbersOk(p) {
    return p.entry !== null && p.sl !== null && p.tp !== null && p.lots !== null && p.lots >= 0.01 && p.lots <= 100 && Math.abs(p.lots * 100 - Math.round(p.lots * 100)) < 1e-6 && intOk(p.bePips) && intOk(p.trailFrom) && intOk(p.trailStep) && (p.be || p.trail || p.tpsl);
  }
  function updateTicketHints(t) {
    var p = t.plan, w = t.w || {}, pip = w.pip, prec = w.prec, now = w.price;
    var e = p.entry, s = p.sl, tp = p.tp, l = p.lots;
    var entryHint = "—";
    if (pip && now !== null && now !== undefined && isFinite(Number(now))) {
      entryHint = "now " + fmtPrice(now, prec);
      if (e !== null) entryHint += " (" + signed((p.side === "SELL" ? e - now : now - e) / pip) + " pips)";
    }
    if ($("tkEntryHint")) $("tkEntryHint").textContent = entryHint;
    if ($("tkSlHint")) $("tkSlHint").textContent = pip && e !== null && s !== null ? signed((s - e) / pip) + " pips" : "—";
    if ($("tkTpHint")) $("tkTpHint").textContent = pip && e !== null && tp !== null ? signed((tp - e) / pip) + " pips" : "—";
    if ($("tkLotsHint")) $("tkLotsHint").textContent = l !== null && l > 0 ? Number(l).toFixed(2) + " lots" : "—";
    var st = $("tkStrip"), rrEl = $("tkRR");
    if (!st) return;
    if (!pip || e === null || s === null || tp === null || l === null || l <= 0) { st.textContent = "Type the ticket..."; if (rrEl) rrEl.textContent = ""; return; }
    var stopP = Math.abs(e - s) / pip, tpP = Math.abs(tp - e) / pip;
    var bal = balOf(), cur = (V && V.currency) || "";
    var isFxUsd = p.pair && String(p.pair).length === 6 && String(p.pair).slice(3) === "USD" && Math.abs(pip - 0.0001) < 1e-9;
    var txt;
    if (isFxUsd) {
      var risk = stopP * l * 10, rew = tpP * l * 10;
      txt = "Risk " + money(risk, cur) + (bal !== null ? " (" + pctTxt(risk / bal * 100) + " of " + money(bal, cur) + ")" : "") + " · Reward " + money(rew, cur);
    } else {
      txt = "Risk " + Math.round(stopP) + " pips · Reward " + Math.round(tpP) + " pips";
    }
    st.textContent = txt;
    if (rrEl) rrEl.textContent = stopP > 0 ? "R:R " + fmtRR(tpP / stopP) : "";
  }
  function setSw(id, on) {
    var b = $(id);
    if (!b) return;
    b.className = "sw" + (on ? " on" : "");
    if (b.setAttribute) b.setAttribute("aria-checked", on ? "true" : "false");
  }
  function fmtIn(v, prec) { return Number(v).toFixed(Number.isInteger(prec) ? prec : 2); }
  function openTicket(mode, plan) {
    if (saving || !V) return;
    var pair = plan ? plan.pair : freePair();
    if (!pair) return;
    var w = watchOf(pair) || {};
    var prec = w.prec || 2;
    ticket = { mode: mode, origPair: plan ? plan.pair : "", pair: pair, side: plan ? plan.side : "BUY", be: plan ? !!plan.be : true, trail: plan ? !!plan.trail : true, tpsl: plan ? !!plan.tpsl : true };
    if (plan) selPair = plan.pair;
    if ($("tkTitle")) $("tkTitle").textContent = mode === "edit" ? "Edit plan" : "New plan";
    var list = (V && V.watch) || [], opts = "";
    var reserved = {};
    if (plan) reserved[plan.pair] = true;
    else for (var x in reserved) delete reserved[x];
    for (var j = 0; j < list.length; j++) {
      var id = list[j].e8;
      var used = !!planOf(id) || !!reserved[id];
      opts += '<option value="' + esc(id) + '">' + esc(list[j].name || id) + (used ? " · armed" : "") + '</option>';
    }
    var sel = $("tkPair");
    if (sel) { sel.innerHTML = opts; sel.value = pair; sel.disabled = mode === "edit"; }
    if ($("tkBuy")) $("tkBuy").className = ticket.side === "BUY" ? "on" : "";
    if ($("tkSell")) $("tkSell").className = ticket.side === "SELL" ? "on" : "";
    if ($("tkEntry")) $("tkEntry").value = plan ? fmtIn(plan.entry, prec) : "";
    if ($("tkSl")) $("tkSl").value = plan ? fmtIn(plan.sl, prec) : "";
    if ($("tkTp")) $("tkTp").value = plan ? fmtIn(plan.tp, prec) : "";
    if ($("tkLots")) $("tkLots").value = plan ? Number(plan.lots).toFixed(2) : "";
    if ($("tkBePips")) $("tkBePips").value = String(plan && plan.bePips !== null && plan.bePips !== undefined ? plan.bePips : 15);
    if ($("tkTrailFrom")) $("tkTrailFrom").value = String(plan && plan.trailFrom !== null && plan.trailFrom !== undefined ? plan.trailFrom : 20);
    if ($("tkTrailStep")) $("tkTrailStep").value = String(plan && plan.trailStep !== null && plan.trailStep !== undefined ? plan.trailStep : 10);
    setSw("swBe", ticket.be); setSw("swTrail", ticket.trail); setSw("swTpsl", ticket.tpsl);
    if ($("tkClear")) $("tkClear").style.display = mode === "edit" ? "" : "none";
    if ($("tkErr")) { $("tkErr").style.display = "none"; $("tkErr").textContent = ""; }
    if ($("ticketCard")) $("ticketCard").style.display = "";
    renderChecks();
  }
  function hideTicket() {
    ticket = null;
    if ($("ticketCard")) $("ticketCard").style.display = "none";
    if ($("tkErr")) { $("tkErr").style.display = "none"; $("tkErr").textContent = ""; }
    renderChecks();
  }

  function renderChecks() {
    var right = $("checkRight"), box = $("checkRows");
    if (!right || !box) return;
    var rows = null, heading = "";
    if (ticket) {
      var t = readTicket();
      rows = localChecks(t.plan, t.w);
      heading = (t.plan.pair || "—") + " " + t.plan.side + " · 6 checks";
      updateTicketHints(t);
      var arm = $("tkArm");
      if (arm) {
        var okAll = !!KEY && !saving && ticketNumbersOk(t.plan) && rows.every(function (r) { return !r.blocking || r.state === "pass"; });
        arm.disabled = !okAll;
        if (!saving) arm.textContent = ticket.mode === "edit" || planOf(ticket.pair) ? "Update plan" : "Arm plan";
      }
    } else if (V && V.plans && V.plans.length) {
      var p = selectedPlan();
      if (p) {
        heading = p.pair + " " + p.side + " · 6 checks";
        rows = p.checks || [];
      }
    }
    right.textContent = heading;
    if (!rows) {
      right.textContent = "No plan";
      var msg = !V ? "Loading..." : ((V.watch && V.watch.length) ? "No plan yet. Tap + New plan, type the ticket, and the checks run here." : "No watch-list pairs yet. Pick pairs on High Low.");
      box.innerHTML = '<div class="muted">' + esc(msg) + '</div>';
      return;
    }
    if (!rows.length) { box.innerHTML = '<div class="muted">No checks yet.</div>'; return; }
    var h = "";
    for (var i = 0; i < rows.length; i++) h += rowHtml(rows[i]);
    box.innerHTML = h;
  }

  // ---------- armed plans ----------
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function trackHtml(p) {
    if (!p.watching || p.price === null || p.price === undefined || p.stopPips === null || p.stopPips === undefined) return "";
    var sl = p.sl, tp = p.tp, entry = p.entry, be = p.beLevel, now = p.price, prec = p.prec;
    function frac(v) {
      var r = p.side === "SELL" ? (sl - v) / (sl - tp) : (v - sl) / (tp - sl);
      return clamp01(r);
    }
    var fe = frac(entry), fn = frac(now);
    var fillL = Math.min(fe, fn) * 100, fillW = Math.abs(fe - fn) * 100;
    var tagPct = Math.max(16, Math.min(84, fn * 100));
    var q = p.pips === null || p.pips === undefined ? Math.round(p.side === "SELL" ? (entry - now) / p.pip : (now - entry) / p.pip) : p.pips;
    var h = '<div class="trk">';
    h += '<div class="trk-nowrow"><span class="trk-now" style="left:' + tagPct.toFixed(1) + '%">NOW ' + fmtPrice(now, prec) + ' (' + signed(q) + ')</span></div>';
    h += '<div class="trk-bar"><i class="trk-base"></i><i class="trk-fill" style="left:' + fillL.toFixed(1) + '%;width:' + Math.max(fillW, 0).toFixed(1) + '%"></i>';
    h += '<i class="trk-tick sl" style="left:0%"></i><i class="trk-tick tp" style="left:100%"></i>';
    h += '<i class="trk-tick en" style="left:' + (fe * 100).toFixed(1) + '%"></i>';
    if (p.be && be !== null && be !== undefined) h += '<i class="trk-tick be" style="left:' + (frac(be) * 100).toFixed(1) + '%"></i>';
    h += '<i class="trk-dot" style="left:' + (fn * 100).toFixed(1) + '%"></i></div>';
    var cands = [
      { cls: "sl", txt: "SL " + fmtPrice(sl, prec), v: sl },
      { cls: "tp", txt: "TP " + fmtPrice(tp, prec), v: tp },
      { cls: "en", txt: "ENTRY " + fmtPrice(entry, prec), v: entry }
    ];
    if (p.be && be !== null && be !== undefined) cands.push({ cls: "be", txt: "BE " + fmtPrice(be, prec), v: be });
    var placed = [], lbl = '<div class="trk-lbls">';
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      var half = c.txt.length * 0.85;
      var pos = Math.max(half, Math.min(100 - half, frac(c.v) * 100));
      var hit = false;
      for (var j = 0; j < placed.length; j++) if (Math.abs(placed[j].pos - pos) < placed[j].half + half + 0.5) hit = true;
      if (hit) continue;
      placed.push({ pos: pos, half: half });
      lbl += '<span class="trk-l ' + c.cls + '" style="left:' + pos.toFixed(1) + '%">' + esc(c.txt) + '</span>';
    }
    lbl += '</div></div>';
    return h + lbl;
  }
  function planBlock(p) {
    var sp = selectedPlan();
    var sel = !!sp && sp.pair === p.pair;
    var sideCls = p.side === "SELL" ? "sell" : "buy";
    var right;
    if (p.done === "tp") right = '<span class="pill pass">TARGET HIT</span>';
    else if (p.done === "sl") right = '<span class="pill fail">STOP HIT</span>';
    else if (p.pips === null || p.pips === undefined) right = '<span class="pb-r sg-z">—</span>';
    else right = '<span class="pb-r ' + (p.pips > 0 ? "sg-p" : p.pips < 0 ? "sg-n" : "sg-z") + '">' + (p.pips > 0 ? "+" : "") + p.pips + ' pips</span>';
    var nextTxt;
    if (!p.watching) nextTxt = "Pair is not in the watch list · not watched.";
    else if (p.price === null || p.price === undefined) nextTxt = "Waiting for price data.";
    else if (p.done) nextTxt = "Watch done · Clear or edit the plan to arm it again.";
    else if (p.next) nextTxt = p.next.text;
    else nextTxt = "No next alert for this price.";
    var h = '<div class="pblk' + (sel ? ' sel' : '') + '" data-pair="' + esc(p.pair) + '">';
    h += '<div class="pb-h"><span class="pb-p">' + esc(p.name || p.pair) + '</span><span class="sb ' + sideCls + '">' + p.side + '</span><span class="pb-l">' + Number(p.lots).toFixed(2) + ' lots</span>' + right + '</div>';
    h += trackHtml(p);
    h += '<div class="nextline"><i class="ndot"></i><span>' + esc(nextTxt) + '</span></div>';
    h += '<div class="pb-f"><button type="button" class="small ghost bad" data-clear="' + esc(p.pair) + '">Clear</button></div>';
    h += '</div>';
    return h;
  }
  function renderPlans() {
    var box = $("plansList"), right = $("plansRight"), add = $("addBtn");
    if (!box) return;
    if (!V) return;
    var list = V.plans || [];
    var watchN = (V.watch && V.watch.length) || 0;
    if (right) right.textContent = list.length + (list.length === 1 ? " plan" : " plans") + " · " + watchN + " watch-list pairs";
    if (!watchN) {
      box.innerHTML = '<div class="muted">No watch-list pairs yet. Pick pairs on High Low.</div>';
      if (add) { add.disabled = true; add.textContent = "+ New plan for another pair"; }
      return;
    }
    if (!list.length) box.innerHTML = '<div class="muted">No armed plans. Tap + New plan and type the ticket.</div>';
    else {
      var h = "";
      for (var i = 0; i < list.length; i++) h += planBlock(list[i]);
      box.innerHTML = h;
    }
    var fp = freePair();
    if (add) { add.disabled = !fp; add.textContent = fp ? "+ New plan for another pair" : "All " + watchN + " watch-list pairs have a plan"; }
  }
  function renderAlert() {
    var capEl = $("alertTitle"), tEl = $("notifTitle"), bEl = $("notifBody");
    if (!capEl || !tEl || !bEl) return;
    var list = (V && V.plans) || [];
    if (!list.length) {
      capEl.textContent = "PHONE ALERT · EXAMPLE";
      tEl.textContent = "Trade Manager · GBPUSD";
      bEl.textContent = "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.";
      return;
    }
    var p = selPair && planOf(selPair) ? planOf(selPair) : nearestPlan();
    capEl.textContent = "PHONE ALERT · NEXT";
    if (p && p.next) { tEl.textContent = p.next.title || ("Trade Manager · " + p.pair); bEl.textContent = p.next.body || p.next.text || ""; return; }
    tEl.textContent = "Trade Manager · " + (p ? p.pair : "");
    var anyNext = false;
    for (var i = 0; i < list.length; i++) if (list[i].next) anyNext = true;
    if (!anyNext && list.every(function (q) { return !!q.done; })) bEl.textContent = "No more alerts for the armed plans.";
    else if (p && !p.watching) bEl.textContent = "Pair is not in the watch list · not watched.";
    else bEl.textContent = "Waiting for price data.";
  }

  // ---------- account chip + balance line ----------
  function dateLabel(sec) {
    var dt = new Date(sec * 1000), MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return dt.getUTCDate() + " " + MON[dt.getUTCMonth()];
  }
  function syncText() {
    if (!V) return "Loading...";
    var hasBal = V.linked && V.balance !== null && V.balance !== undefined && isFinite(Number(V.balance));
    var bal = hasBal ? "Balance " + money(V.balance, V.currency || "USD") : "No balance yet";
    var at = V.syncedAt;
    if (!at) return bal + " · Not synced yet";
    var now = V.now || Math.floor(Date.now() / 1000);
    var d = Math.max(0, now - at);
    var t = d < 60 ? "Synced just now" : d < 3600 ? "Synced " + Math.round(d / 60) + " min ago" : d < 86400 ? "Synced " + Math.round(d / 3600) + " h ago" : "Synced " + dateLabel(at);
    return bal + " · " + t;
  }
  function renderAcct() {
    var acc = null, list = (V && V.accounts) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].selected) acc = list[i];
    var chip = $("acctChip");
    if (chip) {
      if (!acc) chip.innerHTML = '<span class="achip"><span class="dot"></span>No account linked yet</span>';
      else {
        var stt = String(acc.status || "").toUpperCase();
        var live = stt === "ACTIVE";
        chip.innerHTML = '<span class="achip' + (live ? " live" : "") + '"><span class="dot"></span>' + esc(acc.name || acc.id || "Account") + (stt ? '<span class="ast' + (live ? "" : " gray") + '">' + esc(stt) + '</span>' : "") + '</span>';
      }
    }
    var sy = $("syncTag");
    if (sy) { sy.textContent = syncText(); sy.className = V && V.syncedAt ? "live" : "live off"; }
  }
  function render() {
    if (!V) return;
    renderAcct();
    renderChecks();
    renderPlans();
    renderAlert();
  }

  // ---------- load + save ----------
  function banner(msg) {
    var b = $("banner");
    if (!b) return;
    if (!msg) { b.style.display = "none"; b.textContent = ""; return; }
    b.textContent = msg;
    b.style.display = "block";
  }
  function load() {
    if (loading) return;
    loading = true;
    fetch("/api/trade-manager", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (v) {
      if (!v || !v.ok) throw new Error((v && v.error) || "bad reply");
      V = v; banner(""); render();
    }).catch(function (e) { banner("Cannot load the Trade Manager: " + (e && e.message ? e.message : String(e))); }).then(function () { loading = false; });
  }
  function postJSON(body) {
    var h = { "content-type": "application/json" };
    if (KEY) h["x-ui-key"] = KEY;
    return fetch("/api/trade-manager", { method: "POST", headers: h, body: JSON.stringify(body), cache: "no-store" }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, j: j }; }, function () { return { status: r.status, j: { ok: false, error: "bad reply" } }; });
    });
  }
  function savePlan() {
    if (saving || !ticket) return;
    var arm = $("tkArm");
    if (arm && arm.disabled) return;
    var t = readTicket();
    var errEl = $("tkErr");
    saving = true;
    if (errEl) { errEl.style.display = "none"; errEl.textContent = ""; }
    if (arm) { arm.disabled = true; arm.textContent = "Saving..."; }
    var body = { action: "save", plan: { pair: t.plan.pair, side: t.plan.side, entry: t.plan.entry, sl: t.plan.sl, tp: t.plan.tp, lots: t.plan.lots, be: t.plan.be, trail: t.plan.trail, tpsl: t.plan.tpsl, bePips: t.plan.bePips, trailFrom: t.plan.trailFrom, trailStep: t.plan.trailStep } };
    var savedPair = t.plan.pair;
    postJSON(body).then(function (res) {
      saving = false;
      if (res.j && res.j.ok && res.j.plans) { V = res.j; selPair = savedPair; hideTicket(); render(); return; }
      var msg = "Cannot save the plan: " + ((res.j && res.j.error) || "error");
      if (errEl) { errEl.textContent = msg; errEl.style.display = "block"; }
      renderChecks();
    }, function (e) {
      saving = false;
      var msg = "Cannot save the plan: " + (e && e.message ? e.message : String(e));
      if (errEl) { errEl.textContent = msg; errEl.style.display = "block"; }
      renderChecks();
    });
  }
  function clearPlan(pair) {
    if (saving || !pair) return;
    saving = true;
    var pe = $("planErr"), te = $("tkErr");
    if (pe) { pe.style.display = "none"; pe.textContent = ""; }
    if (te) { te.style.display = "none"; te.textContent = ""; }
    postJSON({ action: "clear", pair: pair }).then(function (res) {
      saving = false;
      if (res.j && res.j.ok && res.j.plans) {
        V = res.j;
        if (selPair === pair) selPair = "";
        if (ticket && ticket.origPair === pair) hideTicket();
        render();
        return;
      }
      var msg = "Cannot clear the plan: " + ((res.j && res.j.error) || "error");
      if (pe) { pe.textContent = msg; pe.style.display = "block"; }
      if (ticket && ticket.origPair === pair && te) { te.textContent = msg; te.style.display = "block"; }
      renderChecks();
    }, function (e) {
      saving = false;
      var msg = "Cannot clear the plan: " + (e && e.message ? e.message : String(e));
      if (pe) { pe.textContent = msg; pe.style.display = "block"; }
      if (ticket && ticket.origPair === pair && te) { te.textContent = msg; te.style.display = "block"; }
      renderChecks();
    });
  }

  // ---------- events ----------
  function on(id, ev, fn) { var el = $(id); if (el && el.addEventListener) el.addEventListener(ev, fn); }
  on("addBtn", "click", function () { if (ticket) return; openTicket("new", null); });
  on("tkCancel", "click", function () { if (!saving) hideTicket(); });
  on("tkBuy", "click", function () { if (ticket && ticket.mode === "new") { ticket.side = "BUY"; if ($("tkBuy")) $("tkBuy").className = "on"; if ($("tkSell")) $("tkSell").className = ""; renderChecks(); } });
  on("tkSell", "click", function () { if (ticket && ticket.mode === "new") { ticket.side = "SELL"; if ($("tkSell")) $("tkSell").className = "on"; if ($("tkBuy")) $("tkBuy").className = ""; renderChecks(); } });
  on("tkPair", "change", function () { if (ticket && ticket.mode === "new") { ticket.pair = $("tkPair").value; renderChecks(); } });
  (function () {
    var ids = ["tkEntry", "tkSl", "tkTp", "tkLots", "tkBePips", "tkTrailFrom", "tkTrailStep"];
    for (var i = 0; i < ids.length; i++) on(ids[i], "input", function () { if (ticket) renderChecks(); });
  })();
  on("swBe", "click", function () { if (ticket && ticket.mode === "new") { ticket.be = !ticket.be; setSw("swBe", ticket.be); renderChecks(); } });
  on("swTrail", "click", function () { if (ticket && ticket.mode === "new") { ticket.trail = !ticket.trail; setSw("swTrail", ticket.trail); renderChecks(); } });
  on("swTpsl", "click", function () { if (ticket && ticket.mode === "new") { ticket.tpsl = !ticket.tpsl; setSw("swTpsl", ticket.tpsl); renderChecks(); } });
  on("tkArm", "click", function () { savePlan(); });
  on("tkClear", "click", function () { if (ticket && ticket.origPair) clearPlan(ticket.origPair); });
  var pl = $("plansList");
  if (pl && pl.addEventListener) pl.addEventListener("click", function (ev) {
    var t = ev.target;
    var clr = t && t.closest ? t.closest("[data-clear]") : null;
    if (clr) { clearPlan(clr.getAttribute("data-clear") || ""); return; }
    if (saving) return;
    var blk = t && t.closest ? t.closest(".pblk") : null;
    if (!blk) return;
    var pair = blk.getAttribute("data-pair") || "";
    var p = planOf(pair);
    if (!p) return;
    selPair = pair;
    openTicket("edit", p);
    renderPlans();
    renderAlert();
  });

  if (!KEY) { var ro = $("roNote"); if (ro) ro.style.display = "block"; }
  renderPlans();
  load();
  setInterval(load, 15000);
  if (document.addEventListener) document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
})();
</script>
</body>
</html>`;
