// Shared look + app shell for the BTMMHACK web pages (/, /tracker, /asia, /box,
// /news, /mm-guide, /trade-plan, /desk, /portfolio, /trade-manager). 2026-12-26 web redesign.
// 2026-12-26 later: 6-step trade setup flow + click-for-info icons.
// 2026-12-27 later: home top 6-step link block removed (page links live in
// the Menu / sidebar and the app Pages screen).
//
// Look: very dark violet background (#0D0B18), rounded violet cards, violet ->
// pink gradient buttons, ring (donut) charts. Each page has its own accent
// colour pair (body[data-page="..."]: --a1, --a2, --as).
// Shell: wide screens (>= 900 px) = left sidebar with the 6 numbered steps
// and 2 extra tools; phones = short top bar with logo and a Menu button.
// Info: every page has a "What this means" button and small info icons next to
// the parts. A tap opens the hidden info panel in a popup (SHELL_JS). The page
// stays short and simple; the help waits behind the icon.
// Steps: 1 News -> 2 Asia Report -> 3 High Low -> 4 Tracker -> 5 MM Cycle Guide
// -> 6 Trade Plan. Box Sweeps and AI Desk are extra tools.
//
// Page HTML/CSS/JS only. No data, no API, no server logic.
// Research UI only. Not financial advice.

export const STEPS = [
  { n: 1, id: "news", href: "/news", name: "News", icon: "calendar", doIt: "Check the news. Know when big events come." },
  { n: 2, id: "asia", href: "/asia", name: "Asia Report", icon: "globe", doIt: "Read the Asia bias. See what price did in Asia." },
  { n: 3, id: "home", href: "/", name: "High Low", icon: "home", doIt: "Check the key levels. See where price is against last week, last month and Asia high / low." },
  { n: 4, id: "tracker", href: "/tracker", name: "Tracker", icon: "trend", doIt: "Check the cycle. See the 3-day cycle and the ADR ladder." },
  { n: 5, id: "mm-guide", href: "/mm-guide", name: "MM Cycle Guide", icon: "target", doIt: "Read the cycle. See the Asia box, the cycle path and the next-session playbook." },
  { n: 6, id: "trade-plan", href: "/trade-plan", name: "Trade Plan", icon: "clip", doIt: "Check your plan. See your step, the lots and the target." },
];

export const EXTRAS = [
  { id: "box", href: "/box", name: "Box Sweeps", icon: "box" },
  { id: "desk", href: "/desk", name: "AI Desk", icon: "chat" },
  { id: "portfolio", href: "/portfolio", name: "Portfolio", icon: "pie" },
  { id: "trade-manager", href: "/trade-manager", name: "Trade Manager", icon: "target" },
];

export const PAGES = STEPS.concat(EXTRAS);

const ICON_PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M10 21v-6h4v6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  box: '<path d="M12 2.5 21 7v10l-9 4.5L3 17V7z"/><path d="M3 7l9 4.5L21 7"/><path d="M12 11.5v10"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  robot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="14" r="1.1"/><circle cx="15" cy="14" r="1.1"/><path d="M9.5 17.2h5"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.8h6V4"/><path d="M9 12l2 2 4-4"/>',
  chat: '<path d="M21 11.5c0 4-4 7-9 7-1 0-2-.1-3-.4L4 20l1.3-3.2C4 15.8 3 13.8 3 11.5c0-4 4-7 9-7s9 3 9 7z"/>',
  pie: '<path d="M21.2 13.2A9.2 9.2 0 1 1 10.8 2.8v10.4z"/><path d="M13.8 2.4a9.2 9.2 0 0 1 7.8 7.8h-7.8z"/>',
  target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.6"/>',
};

export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}

// Small round info icon (i in a circle) used by the help buttons.
const INFO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.3"/><circle cx="12" cy="7.5" r=".7" fill="currentColor" stroke="none"/></svg>';

// The BTMM brand mark (white badge + the coloured lines), 78 x 68 viewBox.
export const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 68"><rect width="78" height="68" rx="11" fill="#fff"/><g transform="translate(2,1)"><path d="M25.5,33.5L47.5,11L54,30L65,10.5" fill="none" stroke="#F15A24" stroke-width="6.2"/><path d="M68.5,4.2L68.7,12.6L61.3,8.4Z" fill="#F15A24"/><path d="M19.5,57.5L44.5,27.5L54,51L67,26.5" fill="none" stroke="#2BA9E0" stroke-width="5.4"/><path d="M70.5,20L70.5,28.4L63.5,24.6Z" fill="#2BA9E0"/><path d="M3.8,34H11.8L10.2,49.3H2.2Z" fill="#0E2C5E"/><path d="M12.4,21.9H16.8L16.6,29.2H12.1Z" fill="#F15A24"/><path d="M15.8,30.4H20.4L19.4,39.3H14.8Z" fill="#2BA9E0"/><path d="M23.5,23.5H32.5L31,38H22Z" fill="#F15A24"/><path d="M16,43.5H27L23.8,63H13.2Z" fill="#0E2C5E"/></g></svg>';

export const THEME_CSS = `
  :root { --bg:#0D0B18; --card:#18142B; --card2:#15112A; --line:#2C2547; --line2:#221C3A; --txt:#F1EEFF; --dim:#A79FC8; --dim2:#8E86AC; --good:#34D399; --warn:#FBBF24; --bad:#F43F5E; --a1:#8B5CF6; --a2:#EC4899; --as:rgba(236,72,153,.16); }
  body[data-page="home"] { --a1:#8B5CF6; --a2:#EC4899; --as:rgba(236,72,153,.16); }
  body[data-page="tracker"] { --a1:#3B82F6; --a2:#22D3EE; --as:rgba(34,211,238,.14); }
  body[data-page="asia"] { --a1:#14B8A6; --a2:#34D399; --as:rgba(52,211,153,.13); }
  body[data-page="box"] { --a1:#D946EF; --a2:#FB923C; --as:rgba(251,146,60,.14); }
  body[data-page="news"] { --a1:#0EA5E9; --a2:#6366F1; --as:rgba(99,102,241,.16); }
  body[data-page="mm-guide"] { --a1:#EC4899; --a2:#F59E0B; --as:rgba(245,158,11,.14); }
  body[data-page="trade-plan"] { --a1:#22C55E; --a2:#A3E635; --as:rgba(163,230,53,.12); }
  body[data-page="desk"] { --a1:#8B5CF6; --a2:#22D3EE; --as:rgba(34,211,238,.14); }
  body[data-page="portfolio"] { --a1:#F59E0B; --a2:#FB7185; --as:rgba(251,113,133,.14); }
  body[data-page="trade-manager"] { --a1:#22D3EE; --a2:#60A5FA; --as:rgba(96,165,250,.14); }
  * { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body { margin:0; background-color:var(--bg); color:var(--txt); font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    background-image:radial-gradient(900px 480px at 88% -12%, var(--as), rgba(0,0,0,0) 62%), radial-gradient(700px 420px at -10% 110%, rgba(139,92,246,.10), rgba(0,0,0,0) 60%);
    background-attachment:fixed; min-height:100vh; }
  a { color:var(--a2); }
  .shell { min-height:100vh; }

  /* top bar + menu (phones) */
  .topbar { position:sticky; top:0; z-index:30; display:flex; align-items:center; gap:10px; padding:9px 14px; background:rgba(13,11,24,.94); backdrop-filter:blur(8px); border-bottom:1px solid var(--line); }
  .tb-logo { width:30px; height:26px; border-radius:7px; overflow:hidden; display:inline-flex; background:#fff; flex:none; }
  .tb-logo svg, .side-logo svg { width:100%; height:100%; display:block; }
  .tb-name, .side-name { font-weight:800; letter-spacing:.4px; font-size:14px; }
  .tb-name b, .side-name b { color:var(--a2); }
  .menu-btn { margin-left:auto; }
  .sidenav { display:none; }
  body.nav-open .sidenav { display:block; position:fixed; left:0; right:0; top:53px; z-index:29; background:#141027; border-bottom:1px solid var(--line); box-shadow:0 18px 40px rgba(0,0,0,.55); padding:12px; max-height:calc(100vh - 53px); overflow-y:auto; }
  .navlinks { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .navlink { display:flex; align-items:center; gap:8px; padding:9px 10px; border-radius:999px; text-decoration:none; color:var(--txt); background:#1D1735; border:1px solid var(--line); font-size:12.5px; font-weight:700; white-space:nowrap; }
  .navlink .nic { display:inline-flex; width:18px; height:18px; flex:none; }
  .navlink .nic svg { width:18px; height:18px; display:block; }
  .navlink.active { background:linear-gradient(135deg,var(--a1),var(--a2)); border-color:transparent; color:#fff; box-shadow:0 6px 18px -6px var(--a2); }
  .nnum { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; flex:none; border-radius:50%; background:rgba(255,255,255,.09); font-size:11px; font-weight:800; }
  .navlink.active .nnum { background:rgba(255,255,255,.24); color:#fff; }
  .navsec { font-size:10px; font-weight:800; letter-spacing:.7px; text-transform:uppercase; color:var(--dim2); padding:10px 4px 5px; }
  .side-brand, .side-foot { display:none; }
  main { padding:14px 14px 56px; width:100%; max-width:980px; margin:0 auto; }

  /* sidebar (wide screens) */
  @media (min-width: 900px) {
    .topbar { display:none; }
    .shell { display:grid; grid-template-columns:232px minmax(0,1fr); align-items:start; }
    .sidenav, body.nav-open .sidenav { display:flex; flex-direction:column; gap:4px; position:sticky; top:0; left:auto; right:auto; height:100vh; max-height:none; overflow-y:auto; z-index:auto; padding:18px 12px 14px; background:#110E22; border-right:1px solid var(--line); border-bottom:0; box-shadow:none; }
    .side-brand { display:flex; align-items:center; gap:10px; padding:2px 6px 10px; }
    .side-logo { width:34px; height:30px; border-radius:8px; overflow:hidden; display:inline-flex; background:#fff; flex:none; }
    .side-name { font-size:16px; }
    .navlinks { display:flex; flex-direction:column; gap:3px; }
    .navlink { border-color:transparent; background:transparent; color:var(--dim); border-radius:999px; padding:9px 12px; font-size:13.5px; }
    .navlink:hover { background:rgba(255,255,255,.05); color:var(--txt); }
    .navlink.active { background:linear-gradient(135deg,var(--a1),var(--a2)); color:#fff; }
    .navsec { padding:12px 12px 4px; }
    .side-foot { display:block; margin-top:auto; padding:12px 8px 2px; color:var(--dim2); font-size:11px; line-height:1.5; }
    main { max-width:1120px; padding:22px 26px 60px; margin:0; }
  }

  /* page head */
  .pagehead { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:10px; margin-bottom:14px; }
  .pagehead h1 { margin:0; font-size:24px; line-height:1.15; letter-spacing:.2px; font-weight:800; }
  .pagehead .sub { color:var(--dim); font-size:13px; margin-top:4px; }
  .actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .live { display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--dim); background:var(--card); border:1px solid var(--line); border-radius:999px; padding:5px 11px; }
  .live::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--a2); box-shadow:0 0 8px var(--a2); flex:none; }

  h2 { font-size:15px; margin:18px 0 8px; font-weight:800; }
  h3 { font-size:13.5px; margin:12px 0 6px; font-weight:800; }
  .sechead { display:flex; align-items:center; justify-content:space-between; gap:8px; }
  .sechead h2 { margin-bottom:8px; }
  .cap { color:var(--dim); font-size:12px; }
  .card, .panel { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:12px 14px; margin-top:10px; }
  .note { color:var(--dim); font-size:12px; }
  .note.err { color:#FF8FA3; }
  .ok { color:var(--good); }
  .warn { color:var(--warn); }
  .row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .grid2 { display:grid; grid-template-columns:1fr; gap:10px; }
  .grid2 > .card, .grid2 > .panel { margin-top:0; }
  @media (min-width: 900px) { .grid2 { grid-template-columns:repeat(2,minmax(0,1fr)); } .pagehead h1 { font-size:30px; } }

  /* steps (numbered flow) */
  .stepchip { display:inline-block; font-size:10.5px; font-weight:800; letter-spacing:.5px; text-transform:uppercase; padding:2px 9px; border-radius:999px; background:var(--as); color:var(--a2); border:1px solid var(--line); margin-bottom:6px; }
  .stepchip.extra { color:var(--dim); background:#221C3A; }
  .helpbtn { display:inline-flex; align-items:center; gap:5px; padding:4px 10px 4px 7px; margin-top:8px; border-radius:999px; background:transparent; border:1px solid var(--line); color:var(--dim); font-size:11.5px; font-weight:700; cursor:pointer; }
  .helpbtn:hover { color:var(--a2); border-color:var(--a2); }
  .helpbtn svg, .ibtn svg { width:15px; height:15px; display:block; flex:none; }
  .ibtn { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; min-width:26px; padding:0; border-radius:50%; background:#221C3A; border:1px solid var(--line); color:var(--dim); cursor:pointer; vertical-align:middle; line-height:1; }
  .ibtn:hover { color:var(--a2); border-color:var(--a2); }
  h2 .ibtn, h3 .ibtn, .k .ibtn { margin-left:5px; vertical-align:middle; }
  .stepnext { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-top:18px; padding:12px 14px; border-radius:16px; background:var(--card); border:1px solid var(--line); }
  .stepnext .sn-t { font-size:13px; font-weight:800; }
  .stepnext .sn-d { color:var(--dim); font-size:12px; margin-top:2px; }
  .stepnext .row { margin-top:0; }

  /* info popup (tap an info icon) */
  body.info-open { overflow:hidden; }
  .imask { position:fixed; inset:0; z-index:80; background:rgba(6,4,14,.72); display:flex; align-items:flex-end; justify-content:center; }
  .ibox { width:100%; max-width:560px; max-height:78vh; overflow-y:auto; background:var(--card); border:1px solid var(--line); border-radius:20px 20px 0 0; padding:14px 16px 22px; box-shadow:0 -10px 40px rgba(0,0,0,.55); }
  .ihead { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:6px; }
  .ihead b { font-size:15px; font-weight:800; }
  .iclose { width:30px; height:30px; padding:0; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:15px; line-height:1; flex:none; }
  .ibody { color:var(--dim); font-size:13px; line-height:1.6; }
  .ibody b { color:var(--txt); }
  .ibody ul { margin:4px 0 0; padding-left:18px; }
  .ibody li { margin:4px 0; }
  .ibody p { margin:4px 0; }
  .ibody code { font-size:12px; color:var(--txt); }
  .ibody a { color:var(--a2); }
  @media (min-width:640px) { .imask { align-items:center; padding:20px; } .ibox { border-radius:20px; box-shadow:0 18px 50px rgba(0,0,0,.6); } }
  .infosrc { display:none; }

  /* buttons */
  a.btn, button { background:#221C3A; color:var(--txt); border:1px solid #3A3160; border-radius:999px; padding:8px 14px; font-size:13px; font-weight:700; cursor:pointer; text-decoration:none; font-family:inherit; line-height:1.2; }
  a.btn:hover, button:hover:not([disabled]) { filter:brightness(1.12); }
  a.btn.primary, button.primary { background:linear-gradient(135deg,var(--a1),var(--a2)); border-color:transparent; color:#fff; }
  button.small, a.btn.small { padding:5px 10px; font-size:12px; }
  button:disabled { opacity:.45; cursor:default; }
  button.ghost, a.btn.ghost { background:transparent; }
  button.on { background:linear-gradient(135deg,var(--a1),var(--a2)); border-color:transparent; color:#fff; }

  /* tiles + ring charts */
  .tiles { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-bottom:6px; }
  @media (min-width: 720px) { .tiles { grid-template-columns:repeat(4,minmax(0,1fr)); } }
  .tile { display:flex; align-items:center; justify-content:space-between; gap:8px; background:var(--card); border:1px solid var(--line); border-radius:16px; padding:11px 13px; min-height:82px; min-width:0; }
  .tile .tl { min-width:0; }
  .tile .tlab { color:var(--dim); font-size:10.5px; letter-spacing:.4px; text-transform:uppercase; font-weight:800; }
  .tile .tval { font-size:25px; font-weight:800; line-height:1.2; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
  .tile .tsub { color:var(--dim); font-size:11px; margin-top:1px; }
  .tile.big { grid-column:span 2; }
  .donut { flex:none; display:block; }
  .donut text { fill:var(--txt); font-weight:800; font-family:inherit; }
  .bars { display:block; }

  /* chips + tables */
  .chip { display:inline-block; padding:2px 8px; border-radius:999px; font-size:10.5px; font-weight:800; white-space:nowrap; background:#3B3358; color:var(--txt); }
  .chip.hi, .chip.red { background:var(--bad); color:#fff; }
  .chip.lo, .chip.blue { background:#3B82F6; color:#fff; }
  .chip.beyond, .chip.amber { background:var(--warn); color:#1A1305; }
  .chip.ok, .chip.green { background:var(--good); color:#052E1C; }
  .chip.none, .chip.gray { background:#2A2440; color:var(--dim); }
  table.tbl { width:100%; border-collapse:collapse; font-size:12.5px; }
  table.tbl th { text-align:left; color:var(--dim); font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:.4px; padding:6px 6px; border-bottom:1px solid var(--line); white-space:nowrap; }
  table.tbl td { padding:7px 6px; border-bottom:1px solid var(--line2); vertical-align:top; }
  table.tbl tr:last-child td { border-bottom:0; }
  .scroll { overflow-x:auto; -webkit-overflow-scrolling:touch; }

  .foot { color:var(--dim2); font-size:11.5px; text-align:center; margin-top:16px; line-height:1.6; }
`;

// Small round info button for a section (opens the hidden info panel `key`).
export function infoBtn(key, label) {
  return `<button type="button" class="ibtn" data-info="${key}" aria-label="More info: ${label || "help"}" aria-haspopup="dialog">${INFO_SVG}</button>`;
}

// Page-head "What this means" button (opens the hidden info panel `key`).
export function helpBtn(key) {
  return `<button type="button" class="helpbtn" data-info="${key}" aria-haspopup="dialog">${INFO_SVG}<span>What this means</span></button>`;
}

// Hidden info panel. SHELL_JS copies its HTML into a popup when the matching
// info button is tapped. Put these at the end of <main>.
export function infoPanel(key, title, html) {
  return `<div class="infosrc" id="info-${key}" data-title="${title}" hidden>${html}</div>`;
}

export function stepOf(id) {
  for (let i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) return STEPS[i];
  return null;
}

// Small label above the page title: "Step 3 of 6" or "Extra tool".
export function stepChip(active) {
  const s = stepOf(active);
  if (!s) return '<span class="stepchip extra">Extra tool</span>';
  return `<span class="stepchip">Step ${s.n} of ${STEPS.length}</span>`;
}

// "Next step" card at the bottom of a page: the next step, its one-line job,
// and a button to open it. Also gives a way back to the previous step.
export function stepNextCard(active) {
  const i = STEPS.findIndex((s) => s.id === active);
  if (i < 0) {
    return `<div class="stepnext"><div><div class="sn-t">Extra tool</div><div class="sn-d">This page is not one of the ${STEPS.length} steps. The trade setup flow starts at step 1.</div></div><div class="row"><a class="btn small primary" href="${STEPS[0].href}">Start at step 1: ${STEPS[0].name} &rarr;</a></div></div>`;
  }
  const prev = i > 0 ? STEPS[i - 1] : null;
  const next = i < STEPS.length - 1 ? STEPS[i + 1] : null;
  const prevBtn = prev ? `<a class="btn small ghost" href="${prev.href}">&larr; Step ${prev.n}: ${prev.name}</a>` : "";
  if (!next) {
    return `<div class="stepnext"><div><div class="sn-t">End of the ${STEPS.length} steps</div><div class="sn-d">You reached the last step. Research only. No orders.</div></div><div class="row">${prevBtn}<a class="btn small primary" href="${STEPS[0].href}">Start again at step 1 &rarr;</a></div></div>`;
  }
  return `<div class="stepnext"><div><div class="sn-t">Next step ${next.n} of ${STEPS.length} &middot; ${next.name}</div><div class="sn-d">${next.doIt}</div></div><div class="row">${prevBtn}<a class="btn small primary" href="${next.href}">Go to step ${next.n} &rarr;</a></div></div>`;
}

// Top bar (phones) + sidebar (wide screens). Put it as the first child of
// <div class="shell">: on wide screens the top bar is display:none, so the
// grid holds the sidebar and <main> only.
export function navHtml(active) {
  const steps = STEPS.map((p) => `<a class="navlink${p.id === active ? " active" : ""}" href="${p.href}"><span class="nnum">${p.n}</span><span>${p.name}</span></a>`).join("");
  const extras = EXTRAS.map((p) => `<a class="navlink${p.id === active ? " active" : ""}" href="${p.href}"><span class="nic">${icon(p.icon)}</span><span>${p.name}</span></a>`).join("");
  return `<nav class="sidenav" id="sidenav" aria-label="Pages"><div class="side-brand"><span class="side-logo" aria-hidden="true">${LOGO_SVG}</span><span class="side-name">BTMM<b>HACK</b></span></div><div class="navsec">Trade setup steps</div><div class="navlinks">${steps}</div><div class="navsec">Extra tools</div><div class="navlinks">${extras}</div><div class="side-foot">Research only. No orders.<br>Not financial advice.</div></nav>`;
}

export function topbarHtml() {
  return `<header class="topbar"><span class="tb-logo" aria-hidden="true">${LOGO_SVG}</span><span class="tb-name">BTMM<b>HACK</b></span><button type="button" class="menu-btn" id="navBtn" aria-expanded="false" aria-controls="sidenav">Menu &#9662;</button></header>`;
}

export function shellTop(active) {
  return topbarHtml() + navHtml(active);
}

// Plain browser JS, placed in its own <script> before the page script.
// It opens / closes the phone menu, marks the active link by location.pathname,
// opens the info popups (tap any [data-info] button), and adds three small
// HTML helpers used by the pages:
//   uiDonut(pct, label, {size, sw, fs, cls}) -> inline SVG ring (0..100)
//   uiTile({label, value, sub, pct, pctLabel, big}) -> stat tile HTML
//   uiBars(values, {w, h}) -> inline SVG bar chart
export const SHELL_JS = `(function () {
  var btn = document.getElementById("navBtn");
  var nav = document.getElementById("sidenav");
  function setOpen(open) {
    document.body.classList.toggle("nav-open", open);
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  var imask = null;
  function closeInfo() {
    if (imask && imask.parentNode) imask.parentNode.removeChild(imask);
    imask = null;
    document.body.classList.remove("info-open");
  }
  function openInfo(key) {
    var src = document.getElementById("info-" + key);
    if (!src) return;
    closeInfo();
    imask = document.createElement("div");
    imask.className = "imask";
    imask.setAttribute("role", "dialog");
    imask.setAttribute("aria-modal", "true");
    var box = document.createElement("div");
    box.className = "ibox";
    var head = document.createElement("div");
    head.className = "ihead";
    var tt = document.createElement("b");
    tt.textContent = src.getAttribute("data-title") || "More info";
    var cl = document.createElement("button");
    cl.type = "button";
    cl.className = "iclose";
    cl.setAttribute("aria-label", "Close");
    cl.innerHTML = "&#10005;";
    head.appendChild(tt);
    head.appendChild(cl);
    var body = document.createElement("div");
    body.className = "ibody";
    body.innerHTML = src.innerHTML;
    box.appendChild(head);
    box.appendChild(body);
    imask.appendChild(box);
    document.body.appendChild(imask);
    document.body.classList.add("info-open");
    cl.addEventListener("click", closeInfo);
    imask.addEventListener("click", function (e) { if (e.target === imask) closeInfo(); });
    cl.focus();
  }
  if (btn && nav) {
    btn.addEventListener("click", function () { setOpen(!document.body.classList.contains("nav-open")); });
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { setOpen(false); closeInfo(); } });
  document.addEventListener("click", function (e) {
    var t = e.target;
    var b = t && t.closest ? t.closest("[data-info]") : null;
    if (b) { e.preventDefault(); openInfo(b.getAttribute("data-info")); }
  });
  var p = (location.pathname || "/").replace(/\\.html$/, "").replace(/\\/+$/, "") || "/";
  var links = document.querySelectorAll(".navlink");
  for (var i = 0; i < links.length; i++) {
    var h = links[i].getAttribute("href");
    var on = (h === p);
    links[i].classList.toggle("active", on);
    if (on) links[i].setAttribute("aria-current", "page"); else links[i].removeAttribute("aria-current");
  }
  window.uiDonut = function (pct, label, opts) {
    opts = opts || {};
    var size = opts.size || 60, sw = opts.sw || 7;
    var v = Number(pct); if (!isFinite(v)) v = 0; v = Math.max(0, Math.min(100, v));
    var mid = size / 2, r = (size - sw) / 2, c = 2 * Math.PI * r;
    var id = "uid" + (window.__uid = (window.__uid || 0) + 1);
    var s = '<svg class="donut' + (opts.cls ? ' ' + opts.cls : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--a1)"/><stop offset="1" stop-color="var(--a2)"/></linearGradient></defs>' +
      '<circle cx="' + mid + '" cy="' + mid + '" r="' + r.toFixed(1) + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="' + sw + '"/>' +
      '<circle cx="' + mid + '" cy="' + mid + '" r="' + r.toFixed(1) + '" fill="none" stroke="url(#' + id + ')" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - v / 100)).toFixed(1) + '" transform="rotate(-90 ' + mid + ' ' + mid + ')"/>';
    if (label != null && label !== "") {
      var fs = opts.fs || Math.max(10, Math.round(size * 0.24));
      s += '<text x="' + mid + '" y="' + (mid + fs * 0.36).toFixed(1) + '" text-anchor="middle" font-size="' + fs + '">' + String(label) + '</text>';
    }
    return s + '</svg>';
  };
  window.uiTile = function (o) {
    o = o || {};
    var ring = (typeof o.pct === "number" && isFinite(o.pct)) ? window.uiDonut(o.pct, o.pctLabel != null ? o.pctLabel : (Math.round(o.pct) + "%"), { size: o.big ? 78 : 58, sw: o.big ? 9 : 7 }) : "";
    return '<div class="tile' + (o.big ? ' big' : '') + '"><div class="tl"><div class="tlab">' + (o.label || '') + '</div><div class="tval">' + (o.value == null || o.value === "" ? '-' : o.value) + '</div>' + (o.sub ? '<div class="tsub">' + o.sub + '</div>' : '') + '</div>' + ring + '</div>';
  };
  window.uiBars = function (values, opts) {
    opts = opts || {};
    var v = (values || []).map(function (x) { var n = Number(x); return isFinite(n) && n > 0 ? n : 0; });
    if (!v.length) return "";
    var w = opts.w || 260, h = opts.h || 64, max = Math.max.apply(null, v), n = v.length, gap = 3;
    var bw = Math.max(2, (w - gap * (n - 1)) / n);
    var id = "uib" + (window.__uib = (window.__uib || 0) + 1);
    var s = '<svg class="bars" width="100%" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" style="height:' + h + 'px" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--a1)"/><stop offset="1" stop-color="var(--a2)"/></linearGradient></defs>';
    for (var i = 0; i < n; i++) {
      var bh = max > 0 ? Math.max(2, v[i] / max * (h - 4)) : 2;
      s += '<rect x="' + (i * (bw + gap)).toFixed(1) + '" y="' + (h - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + Math.min(3, bw / 2).toFixed(1) + '" fill="url(#' + id + ')"/>';
    }
    return s + '</svg>';
  };
})();`;
