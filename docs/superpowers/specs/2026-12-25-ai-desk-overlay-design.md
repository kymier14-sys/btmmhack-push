# AI Desk overlay button (design) — 2026-12-25

Status: spec for the user. Not built yet. Mockups:
`shots/preview_ai_desk_overlay_options.png` (Option B button + 3 menu
layouts, viewed), `shots/preview_ai_desk_widget_options.png` (the Option B
tile card), `shots/preview_ai_desk_widget_states.png`.

User choices:
- 19:51 UTC: Option B look; the AI Desk is an overlay screen button, not a
  widget; a tap opens sub-menus of the dashboard options.
- 20:30 UTC: "option two" = the category menu, then the list: two rows
  (AI DESK, DASHBOARDS) next to the button; each opens its own panel.

## Intent

A small floating AI Desk button over any screen on the phone. One tap opens
a two-row menu: **AI DESK** (ask the desk, chart read, and a live strip of
what the desk saw and said last) and **DASHBOARDS** (the 7 dashboard pages
of the phone server). The desk watches the button, menu and page taps, and
the 2-minute tick can add one short AI line on a big change (a new alert, a
new Pattern Agent signal, a new Asia report). Research UI only: no orders,
no push notifications from the desk, not financial advice.

## Defaults chosen (say if you want them different)

- The button floats over other apps, not only over the BTMMHACK app. This
  needs the Android "Display over other apps" permission.
- The DASHBOARDS list holds the 7 pages we have now (no new pages).
- The button starts docked on the right edge; long-press + drag moves it
  and it snaps to the left or right edge.
- The live strip stays at the bottom of both panels.
- Engine: the AI mode already set on the `/pattern` page (Auto / Gemini /
  Local), with the same 400-call Gemini day cap and the local backup model.
- **Build 1 (after your go):** the button, the Option 2 category menu, the
  AI Desk panel, the DASHBOARDS panel and 7 pages, the tap log, the tick
  line, ASK (text chat page `/desk`) and CHART (chart read).
- **Build 2 (after build 1):** SCREEN, CAMERA, GALLERY, FILE, VOICE, LIVE.
  In build 1 those tiles and chips are drawn dimmed with a small "soon"
  tag: a tap shows the toast "Next build" and adds a tap entry (`soon`).

## The button

- Look: the Option B gradient sparkle pill, 32 x 56 dp, corner 16 dp, a
  gradient blue (66,133,244) -> purple (155,93,229) -> pink (217,101,112),
  a white four-point sparkle and the small white letters "AI" under it.
- Place at first: docked at the right edge, about 45 % down the screen.
- Tap: opens the category menu; a tap again closes it. Short vibration on
  each tap (existing `Haptic.tick`).
- Long-press (350 ms) then drag: the button follows the finger; on release
  it snaps to the nearest edge (left or right) and stays clear of the
  status bar and the bottom gesture area. Side and height are saved in
  the app prefs.
- After 3 s with no touch the button turns see-through (alpha 0.55). A
  touch makes it solid again.
- Hide: while the menu is open, a small round X sits at the top corner of
  the menu card. Tap X: the button and the menu go away (tap `hide`). The
  button comes back when the BTMMHACK app is opened, or from the app's
  "Show AI Desk button" button. The foreground notification stays while
  the button service is on.
- While the menu or a panel is open, the rest of the screen is dimmed
  (black at 40 %). A tap on the dim area closes the menu (tap `close`).
- The Back key works one level at a time: panel -> category menu -> close.

## Category menu (Option 2)

One dark card (navy 17,30,52, corner 16 dp, about 200 dp wide, two rows of
56 dp) placed beside the button, on the side away from the screen edge.
Each row: rounded icon tile (48 x 44 dp), bold white title, small dim line
under it, chevron drawn with lines on the right.

1. **AI DESK** — gradient blue -> purple icon tile with a white sparkle;
   dim line "ask · tiles".
2. **DASHBOARDS** — purple icon tile with a white 2 x 2 grid; dim line
   "7 pages".

Tap AI DESK -> AI Desk panel (tap `cat`, `which:"ai"`). Tap DASHBOARDS ->
DASHBOARDS panel (tap `cat`, `which:"dash"`). One tap = one level.

## AI Desk panel (Option B light card)

- Card: lavender (247,245,255), stroke (219,213,246), corner 18 dp, width
  250 dp. Placed beside the button like the category menu, clamped to the
  screen with 8 dp margins.
- Top row: BACK pill (chevron + "BACK") to the category menu, purple
  sparkle, "AI DESK" bold navy.
- Body (the picked Option B card):
  - Left: tall ASK pill (gradient, 47 x 108 dp, corner 24 dp): white
    sparkle, "ASK" bold white, "type or talk" small white, white mic in a
    circle at the bottom.
  - Right: 2 x 2 tiles (about 88 x 37 dp, corner 10 dp):
    - **SCREEN** — blue tint (232,240,254), screen icon, "send this screen"
      (build 2: dimmed, "soon").
    - **CHART** — green tint (230,246,238), candle icon, "send pair chart"
      (active).
    - **VOICE** — purple tint (243,232,253), mic icon, "press to talk"
      (build 2: dimmed, "soon").
    - **LIVE** — gradient, white wave icon, "voice talk" (build 2: dimmed,
      "soon").
  - Chips row, 20 dp high: CAMERA (lavender), GALLERY (cream), FILE (pink)
    — build 2, dimmed, "soon".
  - Live strip: navy (17,30,52), corner 10 dp, green dot. Line 1: "Watching
    your taps · last: <label>" (white). Line 2: "Last answer: <line> ·
    <HH:MM ET>" (dim), or "Last answer: no line yet".
  - Small dim line under the strip: "not financial advice".
- Active taps:
  - ASK (and the mic circle): open `http://127.0.0.1:8787/desk` in the
    default browser; the page puts the cursor in the text box (keyboard
    ready). Log `ask`; close the panel.
  - CHART: open `http://127.0.0.1:8787/desk?mode=chart`; the page sends
    the chart question at once. Log `chart`; close the panel.
  - A dimmed tile or chip: toast "Next build", tap `soon` with the tile
    name.
- Live strip: from `GET /api/desk/state` when the panel opens, then every
  15 s while it stays open. Server not reachable: "Desk offline · server
  not reachable".

## DASHBOARDS panel

Dark card, same family as the category menu (about 250 dp wide, rows
46 dp). Header: BACK pill, "DASHBOARDS" bold white, "7 pages" small dim.
Rows: colour dot, name, path in small dim text on the right, chevron.

| # | Row | Dot | Path |
|---|-----|-----|------|
| 1 | High Low Alerts | blue | `/` |
| 2 | Peak Formations | green | `/tracker` |
| 3 | Pattern Agent | purple | `/pattern` |
| 4 | Trade Plan | amber | `/trade-plan` |
| 5 | News Releases | rose | `/news` |
| 6 | Asia Report | teal | `/asia` |
| 7 | Box Record | grey-blue | `/box` |

- Tap a row: log `page` with the page id, open the page in the browser
  (same as the widgets today: `Intent.ACTION_VIEW`), close the panel.
- Footer: the same live strip and the small "not financial advice" line.
- BACK: back to the category menu (tap `back`).

## Phone server

### Tap log

- KV key `ai_desk_taps`: `{ v:1, taps:[{ at, k, label }] }`, a ring buffer
  of the last 2,000 taps (the oldest drops off).
- `POST /api/desk/tap`: loopback or `x-ui-key` (same check as the
  `/api/pattern/*` routes). Body `{ k, which?, page?, tile? }`:
  - `k`: `button | cat | back | close | hide | ask | chart | page | soon`
  - `cat`: `which` = `ai | dash`; `page`: `hl | tracker | pattern |
    trade-plan | news | asia | box`; `soon`: `tile` = `screen | voice |
    live | camera | gallery | file`.
  - The server makes the label; a bad `k`, page, which or tile -> 400.
    Reply `{ ok:true, at, label }`. No log line for a tap.
  - Labels: "AI Desk button", "AI Desk menu · AI DESK", "AI Desk menu ·
    DASHBOARDS", "Back", "Close", "Hide button", "ASK", "CHART", "Soon:
    voice", and the page names ("High Low Alerts", "Peak Formations",
    "Pattern Agent", "Trade Plan", "News Releases", "Asia Report", "Box
    Record"). For `pattern` the label adds the latest Pattern Agent signal
    pair and time frame when one is saved: "Pattern Agent · GBP/USD M15".

### Desk state

- KV key `ai_desk`: `{ v:1, feed:[{ at, kind:"tick"|"ask", q?, text,
  engine:"gemini"|"local" }], seenAlerts:[ids, max 40], seenSignals:[keys,
  max 40], seenAsia:"YYYY-MM-DD", lastTickLineAt, tries, day, dayCalls,
  askTimes:[...] }`. Feed: last 30 lines.
- `GET /api/desk/state` -> `{ ok, now, lastTap, lastLine, feed (last 20),
  taps (count), ai:{ mode, callsToday, cap:400, capped, quotaOut,
  localModel } }`.

### Desk brain (`alerts/ai_desk.mjs`)

- **Brief** (one compact JSON, used by the tick line and by ASK): last 12
  taps; current alerts (pair, type, level, distance in pips, at) max 12;
  the latest Pattern Agent signal per pair + time frame (pair, tf, bias,
  setup, prob, at) max 12; tracker rows of the widget pairs (pair, ADR
  used %, status); today's Asia report front rows (pair, bias, score) when
  one is saved; the last 5 desk feed lines. CHART mode adds up to 4 widget
  pairs from `buildChartsStatus(st, now)` (the same data as `/api/charts`):
  live bid / ask, last-week box high / low, last-month box high / low,
  the last 24 H1 candles (o, h, l, c) and the pips from live to each box
  edge.
- **System prompt** (both): desk analyst for the BTMMHACK research
  dashboard. Rules: use only numbers in the brief; never invent a price or
  a level; no orders and no trade instructions; say "no data" when data is
  missing; plain text, no markdown, no bullets; research notes only.
- **Tick line** — `maybeDeskTick(env, now, opts)`, a new step in the
  2-minute ticker after `maybePattern` (own try/catch, like the others):
  - Big changes = an alert in `state.alerts` whose id is not in
    `seenAlerts`; a latest signal (pair|tf|at) not in `seenSignals`; an
    Asia report with a `dayUtc` that is not `seenAsia`.
  - No big change -> no AI call.
  - Wait (no seen update, check again next tick) when: a change is less
    than 10 minutes after the last tick line; or desk calls for the UTC
    day are 60 or more; or a desk call is in flight.
  - Engine = the Pattern Agent `aiMode`:
    - **Gemini** (auto / gemini only, key set, not quota out, not day
      capped): one call, reply JSON `{"line":"..."}`, temperature 0.3,
      30 s timeout, up to 2 tries on retryable errors. Gemini calls count
      on the shared 400-call day counter (`noteGeminiOk` /
      `noteGeminiFail` in `local_ai.mjs`), like the Pattern Agent.
    - **Local** (local only mode; or Auto while Gemini is out, capped or
      has no key): one background `runLocalJob` (never blocks the tick,
      like the slow local Pattern Agent pass), reply JSON
      `{"line":"..."}`. When it finishes: check, save, mark seen, log. A
      local job that cannot start (busy, low memory) waits for the next
      tick.
    - **Gemini only with Gemini capped / out**: skip, keep the changes
      pending.
  - Line check: trim, collapse whitespace, drop markdown marks, 8..240
    chars; a bad reply counts as a failed try. After 3 failed tries for the
    same pending set: mark it seen, log "desk tick dropped".
  - On a line: feed `{ kind:"tick", text, engine, at }`, `lastTickLineAt`,
    `dayCalls++`, mark the changes seen, log
    `desk tick: "<line>" (gemini|local) <ms>`.
  - Limits: one tick line per 10 minutes; desk calls (tick + ask) max 60
    per UTC day (soft, `ai_desk.dayCalls`); the shared 400/day Gemini cap
    and the quota-out state always apply.
- **ASK** — `POST /api/desk/ask` (loopback or `x-ui-key`):
  - Body `{ q, mode? }`: `q` 1..600 chars after trim; `mode` = `"chart"`
    or left out. In chart mode `q` can be left out: the server uses "Read
    my charts: what stands out and what would you watch next?".
  - Guards: one ASK at a time (429 "busy: answer in progress"); 15 ASK an
    hour (429 with `retryAfter`); desk day calls under 60 (429 "desk daily
    limit reached").
  - Engine: Gemini when usable (reply JSON `{"answer":"..."}`, 45 s
    timeout, 2 tries); in Auto mode a Gemini quota-out / cap / missing key
    falls back to the local model; Gemini only + capped -> 429 "Gemini
    daily cap reached"; Local only -> local. Local path awaits
    `runLocalJob` (240 s): low memory -> 503, local busy -> 429.
  - Answer check: 1..900 chars plain text, at most 12 lines; a bad reply
    -> 502. The raw model text is not shown.
  - Saves feed `{ kind:"ask", q, text, engine, at }`, `dayCalls++`,
    `askTimes`. Reply `{ ok:true, answer, engine, at }`. Log line:
    `desk ask: "<q, first 60>" -> "<answer, first 80>" (gemini|local) <ms>`.
- The desk never sends phone push alerts, never places orders and never
  changes a setting. The only settings it reads are the Pattern Agent
  `aiMode` and the shared AI state.

### `/desk` page (`alerts/desk_page.mjs`)

- `GET /desk` (and `/desk.html`): dark page in the `/pattern` style.
  Header "AI DESK", subtitle "research desk · watches your taps · not
  financial advice". Engine line: AI mode, Gemini calls today x / 400,
  local model name, quota state. Live strip line. The feed (time ET, TICK
  / ASK chip, the question in dim for asks, the text). Text box + Send
  button (Enter sends; disabled with "Thinking…" while waiting).
- On load: `?mode=chart` sends the chart question at once; otherwise the
  cursor sits in the text box (keyboard ready). `?q=text` fills the box.
  `?key=UI_KEY` adds `x-ui-key`, like `/pattern`.
- While a local answer runs the page shows "Thinking… local model, this
  can take a few minutes" and waits up to 240 s.
- Polls `/api/desk/state` every 15 s. Footer: "Research only. No orders.
  Not financial advice."

## Android

- App `com.btmmhack.adrwidget`, next build **v3.34** (versionCode 56).
- Manifest: `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE_SPECIAL_USE`;
  service `AiDeskService` with `foregroundServiceType="specialUse"` and
  the property `android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE`. BootReceiver
  restarts it when it is on. No new activity.
- `AiDesk.java` (pure helpers, tested on a desktop JVM): tap keys and
  labels, page URL by id, dock side / height snap and clamp math, strip
  text, state JSON read.
- `AiDeskService.java`: foreground service (channel `ai_desk`, low
  importance, "AI Desk button is on", tap -> MainActivity); one executor
  for network calls; the overlay windows:
  - pill window: `TYPE_APPLICATION_OVERLAY`, `FLAG_NOT_FOCUSABLE |
    FLAG_LAYOUT_IN_SCREEN`, WRAP_CONTENT; tap / long-press drag / snap;
    auto-dim after 3 s; position in prefs (`desk_side`, `desk_y`).
  - menu window (only while open): full screen, `TYPE_APPLICATION_OVERLAY`,
    `FLAG_LAYOUT_IN_SCREEN` (focusable so Back reaches it), 40 % black
    scrim + the card beside the pill (opposite side of the edge, clamped
    with 8 dp margins, below the status bar and above the bottom inset).
  - `AiDeskOverlay.java` builds the card views in code (gradient and round
    drawables, icons drawn with Canvas, text; no XML layout needed).
  - Network: `POST /api/desk/tap` (no wait for the reply), `GET
    /api/desk/state` when the menu opens and every 15 s while it is open.
    Server down: strip shows "Desk offline · server not reachable", taps
    are skipped quietly; the pages still open.
  - Page open: `Intent.ACTION_VIEW` with `FLAG_ACTIVITY_NEW_TASK`, close
    the panel first.
- `MainActivity.java`: new "AI Desk button" card: state line (button
  ON / OFF, overlay permission yes / no) and buttons "Show AI Desk button"
  (asks "Display over other apps" with `Settings.ACTION_MANAGE_OVERLAY_PERMISSION`
  when missing, then starts the service and clears hidden) and "Hide AI
  Desk button". On resume the button comes back if it was hidden. Short
  help paragraph. `Api.USER_AGENT` -> 3.34. New URLs `DESK_TAP_URL`,
  `DESK_STATE_URL`.

## Files

- `alerts/ai_desk.mjs` (new): tap log, state, brief, tick line, ask,
  checks, limits, log lines.
- `alerts/desk_page.mjs` (new): `/desk` page.
- `alerts/desk-test.mjs` (new): tap log (labels, 2,000 cap, 400 on bad
  input), state view, tick (no change = no call; new alert / signal / Asia
  = one call; no repeat; 10-min gap; 60/day; Auto cap -> background local
  start once, line saved when done; Gemini only cap -> skip; reply checks;
  dropped after 3 fails), ask (ok, 429 busy, 15/h, 60/day, chart brief,
  Auto fallback to local, Gemini only 429, answer checks), route auth
  (403 non-loopback without key, key ok, loopback ok) with a fake Gemini
  fetch and a fake local runner.
- `alerts/phone_server.mjs`: routes `GET /desk`, `GET /api/desk/state`,
  `POST /api/desk/tap`, `POST /api/desk/ask`; ticker step `maybeAiDesk`.
- App: `AiDesk.java`, `AiDeskOverlay.java`, `AiDeskService.java` (new),
  `MainActivity.java`, `BootReceiver.java`, `Api.java`,
  `AndroidManifest.xml`, `res/values/strings.xml`, `build.sh` defaults
  (3.34 / 56), `test/AiDeskJvmTest.java` (new).
- Docs: `alerts/README.md`, `btmm_desk/README.md`, `termux-link/README.md`,
  `termux-link/STATUS.txt`, root `README.md`, `TODO.md`.

## Checks after build 1

- Node: `node alerts/desk-test.mjs`, plus the phone server test.
- JVM: `AiDeskJvmTest` (new) and the other JVM tests.
- APK build v3.34; install on the phone; deploy the server and restart the
  service.
- On the phone (the user does the two permission taps): open the app >
  "Show AI Desk button" > allow "Display over other apps". Then: the pill
  shows; tap -> category menu; AI DESK -> panel; DASHBOARDS -> list; open
  a page; ASK -> `/desk` with the keyboard; CHART -> chart read; the taps
  show in the live strip; a new alert gives a tick line.

## Not in build 1 (build 2 and later)

- SCREEN (screenshot by MediaProjection to the desk, Gemini vision),
  CAMERA / GALLERY / FILE (image or file to the desk, Gemini vision),
  VOICE (voice input), LIVE (two-way voice talk: needs a voice API and a
  cost check first).
- Push notifications from the desk.
- Any training on the taps; the taps are only text in the brief.
- Any change to the Worker (Cloudflare) code.

## Build notes (2026-12-25, as built)

- Gemini calls reuse `askGemini` of `pattern_agent.mjs` (JSON reply, up to
  3 attempts on retryable HTTP errors) and up to 2 reply-check attempts;
  each call is counted with `noteGeminiOk` / `noteGeminiFail`.
- The first tick after deploy seeds the seen lists and writes no line
  (old alerts, signals and today's Asia report are not commented on).
  Seen lists keep up to 120 keys (state.alerts can hold 100 alerts).
- Alert pips use the chart `pip` of the pair in the state; fallback
  `10^-(prec-1)`.
- Tick brief: last 12 taps, alerts 12, signals 12, tracker 8, Asia 8,
  feed 5; the local brief is shorter (6 / 6 / 6 / 4 / 4 / 3; charts 2
  pairs x 12 candles). The ASK brief has no `changed` block.
- Local path timeout 180 s (the page waits up to 240 s). In Auto mode a
  failed or rejected Gemini reply for an ASK falls back to the local
  model; a failed Gemini tick call counts as a failed try, and the next
  tick goes local when Gemini is quota out / capped.
- App: the category menu and the DASHBOARDS panel are dark navy cards as
  in the Option 2 drawing; the AI Desk panel is the lavender Option B
  card. The menu window covers the pill with the dim scrim (a tap there
  closes the menu); the bottom inset uses a 24 dp margin.
- Tests: `alerts/desk-test.mjs` (125 PASS), `phone-server-test.mjs`,
  `pattern-test.mjs`; `AiDeskJvmTest`, `PatternJvmTest`, `DashJvmTest`,
  `TradePlanJvmTest`, `BoxJvmTest`.
- APK v3.34 (versionCode 56), 212,619 B, sha256
  `22732f4f46b17e1ea18125f24c17d16d5298f16f9530934eb616fe8e63814340`.
- Live: phone server restarted 2026-12-25 21:03 UTC (desk first look
  21:03:42 UTC: 30 alerts, 3 signals, asia 2026-12-25); APK on the phone,
  installer opened 21:04 UTC. Not seen on the phone yet: the overlay
  button, menu, panels, page opens and live strip (the user must allow
  "Display over other apps" and tap "Show AI Desk button").

## Addendum 2026-12-25 21:30 UTC — v3.35: edge panel drag (as built)

User ask after using v3.34 on the phone: the button should drag to the
side of the screen like an edge panel handle. App only:
- The 350 ms long-press gate is gone: press and drag at once (touch slop).
- Release docks flush on the nearest edge (x = 0 or screenW - pillW; the
  spec said 4 dp margin) and keeps the height.
- Docked look: square corners on the screen edge, round inner corners
  (`AiDesk.pillRadii`, `PillView.setDockSide`), alpha 0.55 after 3 s.
- System gesture exclusion rect (32 x 56 dp, Android 10+) on the pill.
- Tab save keys unchanged (K_SIDE, K_Y). APK v3.35 (57), 212,619 B,
  sha256 `c09fa7ca1c8a21af…`.

Research UI only. Not financial advice.

## Addendum 2026-12-28 04:15 UTC — Build 2 built (server v2.3, app v3.55)

Build 2 is built and live: SCREEN, CAMERA, GALLERY, FILE, VOICE and LIVE are
active tiles (no "soon" tag), and a Settings screen in the app selects every
option pair (A = default). Full as-built design:
`docs/superpowers/specs/2026-12-27-ai-desk-build2-design.md`. The "Build 2
(after build 1)" note at the top is superseded by that document.

### Review fixes 2026-12-28 04:40 UTC (app v3.56 code 78, server v2.3)

Fresh-eyes review fixes are listed in the Build 2 design and
`alerts/README.md` (2026-12-28 04:40 UTC): Live setup shape, capture state,
desk task affinity, LIVE TTS fallback, VOICE keeps CHANGE, worker-thread
file encoding, auth-gated 10 MB desk limit, temp cleanup, provider query and
open mode, cleanup. Not seen on the phone yet. Not financial advice.
