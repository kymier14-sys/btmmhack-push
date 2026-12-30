# Web pages redesign: one app shell, violet/cyan theme, plain words (design)

Date: 2026-12-26 01:45 UTC (updated 02:15 UTC)
Status: BUILT and DEPLOYED 2026-12-26 02:25 UTC (phone server pid 26708). User chose: sidebar on wide screens + top bar on phones, and each page keeps its own accent colour.

## Request

User (with 6 design photos: dark purple AI dashboards with a left sidebar,
stat tiles, ring/donut charts, bar and line charts, gradient pill buttons,
profile cards): "analyze these photos and we can redesign all of the web
pages organizing correctly to house or to be in one app or one web page
basically ... I just want everything to be organized on the 8th grade
reading level".

## The 8 web pages today (routes stay the same)

| Route | Page | Module | Main parts today |
|---|---|---|---|
| `/` | High Low Alerts | `high_low_page.mjs` | 3 alert switches, pairs panel, pair matrix (week / month / asia), recent alerts |
| `/tracker` | Peak Formations | `adr_tracker.mjs` | Market Maker dashboard, ADR ladder + 3-day cycle, event log + paper forward log, this week, rules |
| `/asia` | Asia bias report | `asia_report.mjs` | report cards (score, bias, structure, note), past reports |
| `/box` | Box Sweeps 5m | `box_alert.mjs` | live paper record tiles, today's sweeps table, earlier alerts table |
| `/news` | Economic Calendar | `news_calendar.mjs` | impact / window filter buttons, table |
| `/pattern` | Pattern Agent | `pattern_page.mjs` | pairs + time frames, open scans, recent graded scans, record, replay test, scan history, settings, trade journal, coach lessons, by setup, by time frame |
| `/trade-plan` | Trade Plan | `trade_plan.mjs` | plan, ladder, open trades, closed trades, account, controls |
| `/desk` | AI Desk | `desk_page.mjs` | live strip, desk feed, ask the desk |

Every page is its own HTML with its own dark navy header (`#0b1220`), its
own link list and its own long legend text. No API, no data logic and no
route changes.

## Look (from the photos)

- Background `#0D0B18` (dark violet-black); cards `#18142B`; border
  `#2C2547`; corner radius 16 px; soft shadow.
- Text `#F1EEFF`; dim text `#A79FC8`.
- Accents: violet -> pink gradient `#8B5CF6 -> #EC4899` (primary buttons,
  active menu item, donut arcs); cyan -> blue `#22D3EE -> #3B82F6`
  (second accent, bar/line charts); good `#34D399`; warn `#FBBF24`; bad
  `#F43F5E`.
- Buttons: pill shape (radius 999 px); primary = violet -> pink gradient
  with dark text; normal = card colour with border. The existing button
  press effect (`ui_fx.mjs`) stays.
- Stat tiles: small dim label, big number, optional donut ring with the
  % in the middle (inline SVG, no library, works offline).
- Charts: small inline SVG bar chart / sparkline where a number over time
  already exists (e.g. sweeps per day, ADR used); no new data, only what
  the page already receives.
- Font: system-ui (as today). Tables: rounded card, header row dim.

## One app shell (same on every page)

- New shared module `alerts/ui_theme.mjs` with: `THEME_CSS` (the look
  above + shell styles), `pageShell(title, sub, activePath)` returning the
  top bar + navigation markup, `SHELL_JS` (marks the active link, opens /
  closes the phone menu), plus small helpers (`uiTile`, `uiDonut(pct)`,
  `uiBars(values)` as JS functions).
- **Wide screens (>= 900 px):** left sidebar 220 px: the BTMM logo +
  "BTMMHACK" on top; menu items with a small icon (inline SVG) and a short
  name; the current page = violet -> pink pill. Bottom of the sidebar: two
  small lines "Research only. No orders." / "Not financial advice."
- **Phones (< 900 px):** the sidebar becomes a compact top bar (logo +
  page title + "Menu" button); a tap opens the same 8 links as a grid of
  pill buttons; the current page pill is highlighted.
- The menu, in order:
  Home (High Low) · Tracker · Asia Report · Box Sweeps · News · Pattern
  Agent · Trade Plan · AI Desk.
- Top of the content: big page title, one short sentence what the page
  is, and a small "live" state line (last check time) on the right.

## Page layouts (keep every button, table, switch and data field)

Each page: header box -> **stat tiles row** (2 across on a phone, 4 on
wide) -> the existing main parts in cards -> "What this means" card at the
bottom (plain words).

1. **Home — High Low Alerts** — sub: "Where price is now against the main
   highs and lows."
   Tiles: Pairs watched (x of 12) · Waiting (ARMED) · Touched (FIRED) ·
   25+ pips past (BEYOND). Then the 3 switch cards ("Alerts you get"),
   Pairs, the pair matrix cards, Recent alerts.
2. **Tracker — Peak Formations** — sub: "ADR ladder and the 3-day cycle
   for each pair." Tiles: Pairs · Avg ADR used (donut, %) · Events today ·
   Open paper trades. Then Market Maker dashboard, ADR ladder + 3-day
   cycle, event log + paper log, this week, "What this means".
3. **Asia Report** — sub: "How each pair behaved in the Asia session
   (00:00–07:00 UTC)." Tiles: Pairs rated (donut of non-partial), Sell
   setups (score 6+), Average score (donut), Reports saved. Then the
   report cards and Past reports.
4. **Box Sweeps** — sub: "Paper test of the 5-minute box sweep (no
   orders)." Tiles: Alerts · Target first % (donut) · Stop first · No
   level · Avg fav / adv / ret pips. Then Today's sweeps and Earlier
   alerts tables.
5. **News — Economic Calendar** — sub: "Economic events that can move
   price." Tiles: Today's high-impact events · Next event in · Shown now.
   Then the filter pills (High, High+Med / Today, 24h, Week) and the table.
6. **Pattern Agent** — sub: "What the agent sees on each pair, and how its
   calls did." Tiles: Pairs scanned · Open scans · Graded scans (donut of
   marked right) · Journal trades. Then simple section cards in this
   order: Dashboard (pairs and time frames + settings), Open scans,
   Recent graded scans, Record, Replay test, Scan history, Trade journal,
   Coach lessons, By setup / By time frame.
7. **Trade Plan** — sub: "The plan, the ladder and the paper trades."
   Tiles: Plan state · Open trades · Closed trades · Win rate (donut).
   Then Plan, Ladder, Open trades, Closed trades, Controls.
8. **AI Desk** — sub: "Ask the desk about your charts." Live strip cards
   at the top; the feed as chat cards with a round avatar; the ask box
   with a gradient "Ask the desk" pill.

## 8th grade reading level (all page text)

- Short sentences: at most 15 words, one idea each.
- Common words first. Keep the names the user knows (ARMED, FIRED,
  BEYOND, leg A, leg B, ADR, H1 / H8 / M15, sweep, box) and explain each
  in a few simple words the first time it shows and in "What this means".
- Buttons start with a verb: "Save pairs", "Turn on sound", "Ask the
  desk", "Run the report".
- No unexplained jargon; units stay (pips, %, ET).
- Examples: "E8 Markets candles · checked every 2 min" -> "Live prices.
  Checked every 2 minutes." · "ARMED = waiting · FIRED = touched ·
  BEYOND = 25+ pips past" -> "Waiting · Touched · 25+ pips past" ·
  "three alert levels: last week high and low (H1 box), ..." -> "Three
  levels: last week high and low (H1). Last month high and low (H8).
  Today's Asia high and low, 00:00–07:00 UTC (M15)."
- Every page ends with two short lines: "Research only. No orders." and
  "Not financial advice."
- "What this means" card per page: 3–6 short lines that explain that
  page's words.

## Files (alerts/)

- new `ui_theme.mjs`: theme CSS, page shell (nav + title), small SVG
  helpers (tile, donut, bars), shell JS.
- edited: `high_low_page.mjs`, `adr_tracker.mjs`, `asia_report.mjs`,
  `box_alert.mjs`, `news_calendar.mjs`, `pattern_page.mjs`,
  `trade_plan.mjs`, `desk_page.mjs` — HTML/CSS/text only; every API call,
  timer, id and button keeps working. `ui_fx.mjs` stays.
- unchanged: all `/api/*` routes, all server logic, `worker.mjs` routes.
- tests to update for the new markup and words (keep the checks that
  matter: routes 200, API calls in the page JS, buttons/ids, "not
  financial advice", no `${` leaks, script syntax): `phone-server-test.mjs`,
  `box-test.mjs`, `asia-report-test.mjs`, `news-test.mjs`,
  `tracker-test.mjs`, `pattern-test.mjs`, `trade-plan-test.mjs`,
  `desk-test.mjs`, `test.mjs`, `test-e2e.mjs`.

## Checks and deploy

- Local: the 10 node test files above all pass.
- Phone: upload the changed modules with the existing upload script, restart
  the phone server (new pid noted in docs), then fetch `/`, `/tracker`,
  `/asia`, `/box`, `/news`, `/pattern`, `/trade-plan`, `/desk` from the
  phone and check: HTTP 200, new theme present, no old navy header, each
  page's API still answers.
- Not verifiable from Termux: how the pages look on the phone screen — the
  user checks. No Android app change in this build.

## Build notes (2026-12-26 02:25 UTC, as built)

- New `alerts/ui_theme.mjs`: `PAGES`, `icon(name)`, `LOGO_SVG`,
  `THEME_CSS`, `navHtml(active)`, `topbarHtml()`, `shellTop(active)` and
  `SHELL_JS` (phone Menu toggle, active link by location.pathname, and the
  browser helpers `uiDonut(pct, label, {size, sw, fs})`,
  `uiTile({label, value, sub, pct, pctLabel, big})`, `uiBars(values, {w, h})`).
- Accents: home violet->pink #8B5CF6->#EC4899; tracker blue->cyan
  #3B82F6->#22D3EE; asia teal->green #14B8A6->#34D399; box fuchsia->orange
  #D946EF->#FB923C; news sky->indigo #0EA5E9->#6366F1; pattern pink->amber
  #EC4899->#F59E0B; trade-plan green->lime #22C55E->#A3E635; desk
  violet->cyan #8B5CF6->#22D3EE.
- Each page: `<body data-page="...">`, `shellTop` (top bar + sidebar inside
  `<div class="shell">`), `.pagehead` (h1 + one short line + `.live` + action
  buttons), `.tiles` filled from the page's own data, page content cards,
  "What this means" card, footer "Research only. No orders. Not financial
  advice." All ids, API calls, timers and buttons stay. `ui_fx.mjs` press look
  kept; desk and trade-plan use it too now. No external resources.
- Tiles: home Pairs watched / Waiting (ARMED) / Touched (FIRED) / 25+ pips
  past (BEYOND); tracker Pairs at 1x+ ADR (ring) / Avg ADR used / 3x ADR
  today / Events today; asia Pairs rated (ring) / Sell setups / Average score
  (ring) / Reports saved; box Alerts / Target % (ring) / Stop first / No
  level + record tiles; news High impact today / Next event in / Shown now /
  Events stored; pattern Pairs scanned / Open scans / Graded scans (ring) /
  Journal trades; trade-plan Plan step (ring) / Balance / Open trades / Win
  rate (ring); desk Gemini calls today (ring) / Taps saved / Desk lines / AI
  mode.
- Tests updated for the new words/markup: `desk-test.mjs`, `news-test.mjs`
  (the /bot link check is gone; /bot page no longer exists),
  `asia-report-test.mjs`, `trade-plan-test.mjs`. Not changed:
  `phone-server-test.mjs`, `box-test.mjs`, `tracker-test.mjs`,
  `pattern-test.mjs`.
- Checks: `node phone-server-test.mjs`, `desk-test.mjs`, `news-test.mjs`,
  `box-test.mjs`, `asia-report-test.mjs`, `tracker-test.mjs`,
  `trade-plan-test.mjs`, `test.mjs` (in alerts/), `node alerts/pattern-test.mjs`
  (from repo root) -> all pass. Pre-existing, not from this change:
  `widget-chips-test.mjs` fails 4 checks (it looks for an old "Widget chip
  text sizes" panel on / that was removed before this work).
- Phone: 9 files uploaded to `~/btmmhack-server/scripts` (backups
  `*.bak-webred`), sha256 matched; `SHELL_JS`... `SVDIR=$PREFIX/var/service sv
  restart btmmhack-server` at 02:24:50 UTC -> pid 26708. All 8 pages HTTP
  200, right `data-page`, right active menu link, no old `#0b1220`; APIs
  `/api/status`, `/api/tracker`, `/api/box`, `/api/news`, `/api/asia-report`,
  `/api/trade-plan`, `/api/desk/state` HTTP 200.
- Not seen: how the pages look on the phone screen (user checks).

Research UI only. Not financial advice.
