# Overlay widget dashboard (v3.38) — design

Date: 2026-12-25 22:52 UTC
Status: approved — user said "go" (v3.38 build started 22:56 UTC)

## Request

User 22:45 UTC: "let's build a dedicated widget dashboard for the overlay
because it's hard to add and delete widgets since we're only allowed up to
six".

Phone log shows v3.37 works now: 17:41:37 ET `boot` + `ov.show: n=1`;
17:42:07 `ov.rv: slot=0`; 17:43:58 `ov.open: slot=0 rv=yes`,
`ov.apply: slot=0 ok kids=1 840x814`; 17:44:07 / 08 chip taps on the
overlay card (`hl.ok990001` type=3 pips=10, tf=4h).

## Why an app screen (not a web page)

- The overlay tabs live in the app's own settings (SharedPreferences) and
  windows. An app screen applies a change at once, works without the phone
  server, and needs no new server API.
- A web page could look like the 7 dashboard pages, but the app would have
  to poll it: changes would land up to 30 s later, and the server would
  need new state. Not chosen.

## Design

### 1. Tabs: up to 24

- `WidgetOverlay.MAX_SLOTS` 6 → 24. Slot i = virtual id 990001 + i
  (990001..990024). Prefs as today: slot 0 = `ov_on` / `ov_kind` /
  `ov_side` / `ov_y`; slot i > 0 = `ov_on{i}`, `ov_kind{i}`, `ov_side{i}`,
  `ov_y{i}` (`slotKey`).
- New tab = lowest slot with `ov_on` false (`nextFreeSlot`).
- Delete = `WidgetOverlayService.deleteSlot(ctx, slot)`: removes the slot
  keys (on, kind, side, y) and every per-slot key of id `slotId(slot)`
  (chart pair / tf / mp / boxes card, chart type / size, high/low pair /
  tf / type / pips, pattern pair / tf / result / busy / busy_at / err,
  news importance / window — subagent: check the real key names in the
  providers), calls `forgetSlot` of all 5 providers, `rvs.remove(slot)`,
  `syncPairs`, hides the tab. The service stops when no tab is on.
- New `static void forgetSlot(int id)` in ChartWidgetProvider,
  HlWidgetProvider, PatternAgentWidgetProvider, NewsWidgetProvider,
  TradePlanWidgetProvider → `LAST_SIG.remove(id)`. This also fixes a
  latent v3.37 bug: hide → show with unchanged data skipped the render,
  and the card stayed on "Loading ...". `show(c, slot)` and the dashboard
  edits call `forgetSlot` first.
- New tab position: a tab with no saved `ov_y{i}` stacks at base y
  (AI Desk default + 72 dp) + 72 dp × the number of active tabs on the
  same side with a lower slot index, clamped to the screen. A dragged y
  (saved) always wins. Pure helper + JVM test.

### 2. New screen: `OverlayDashboardActivity` ("Overlay widgets")

Dark screen in the app's style. Manifest: `<activity
android:name=".OverlayDashboardActivity" android:exported="false"
android:label="Overlay widgets">`.

- **List (default view):** title "Overlay widgets"; line "N tabs on ·
  overlay permission: yes/no"; note "Up to 24 tabs. Max 12 different pairs
  (server watch list)."; button **＋ Add widget**; then one row per ON
  tab in tab order:
  - line 1: "Tab <n> · <kind name>"; line 2: "<PAIR> · <tf> · right edge"
    (pair kinds; News Releases / Trade Plan: "right edge").
  - buttons: **Edit**, **Delete**.
  - empty: "No overlay widgets yet. Tap Add widget."
- **Add view:** title "Add widget"; 5 kind buttons (Pair Chart, High/Low
  Break, Pattern Agent, News Releases, Trade Plan); pair kinds → opens
  `ChartConfigActivity` with `EXTRA_APPWIDGET_ID = slotId(newSlot)` (the
  same pair picker as today); News Releases / Trade Plan → tab added at
  once. On add: clear the slot's old keys, set kind, ON, side = side of
  the last tab on the screen (or right edge), no saved y (auto stack),
  `forgetSlot`, `syncPairs`, `WidgetOverlayService.show(slot)`, back to
  the list. No overlay permission → open the same "Display over other
  apps" settings intent; on return `onResume` starts the overlay.
- **Edit view:** title "Edit tab N": kind buttons (a switch copies the
  pair + tf to the new kind when it has none), "Pair: <pair> ▸ tap to
  change" (pair kinds; `ChartConfigActivity` for the slot id), "Edge:
  right/left ▸ tap to switch" (saves side, clears the saved y so the tab
  stacks on the other side), "Done". After a change: `forgetSlot`,
  `show(slot)`, refresh.
- **Delete:** one tap removes the tab at once (haptic). The list
  refreshes; when it was the last tab the service stops and the tab/card
  go away.
- **Back:** edit/add → list; list → finish.

### 3. Entry points

- `MainActivity` "Floating widget" card becomes simple: state line ("N
  tabs on · overlay permission: yes/no") + button **"Open overlay widget
  dashboard"**. Remove the v3.37 controls (Tab cycle, Widget cycle, Pair,
  Add another tab, Show this tab, Hide this tab) and their handlers; keep
  `onResume` → ensureRunning. Help: replace the v3.37 paragraph with
  "OVERLAY WIDGET DASHBOARD (v3.38)": … .
- AI Desk menu → DASHBOARDS panel: one more row **"Overlay widgets"**
  (sub "app screen · tabs on the screen edge", colour 0xFF0F766E) after
  the 7 web pages. `AiDeskService.onPage("overlay")` closes the menu,
  ticks, starts `OverlayDashboardActivity` (new task); no tap log (the
  server page whitelist stays). `AiDesk.PAGE_IDS` / `PAGE_NAMES` /
  `PAGE_PATHS` stay the 7 web pages; new constants `APP_PAGE_ID =
  "overlay"`, `APP_PAGE_NAME`, `APP_PAGE_SUB`, helper `isAppPage(id)`.
- `ChartConfigActivity` unchanged (any slot id already takes the kind
  from the slot).

### 4. Version / checks

- v3.38, versionCode 60, `Api` UA `btmm-adr-widget/3.38`. No server
  change. Manifest: new activity. No new permission.
- Tests: `WidgetOverlayJvmTest` (MAX_SLOTS 24, slot ids 990001..990024,
  stack y helper, isSlotId bounds), `AiDeskJvmTest` (+2 checks: app page
  id/name; `pagePath("overlay")` null), other 4 JVM tests pass. Build APK
  → phone (backup `.bak-v337`, both copies, sha, termux-open) → docs.

## Out of scope

- Web-page version of the dashboard; more than 24 tabs; changing the
  12-pair server limit.

## Build notes v3.38 (2026-12-25, as built)

- All design points built ("go" 22:56 UTC). APK v3.38 (versionCode 60),
  233,099 B, sha256
  `cf00c4fe3daf0cc0a6375a31d84085b98e55984b5a7e100341f0a67c02dbc964`.
- `stackY(screenH, tabH, d, side, slot, ...)` pure helper replaces
  `defaultSlotY`; `defaultY` = `stackY` with no tab before. Row helpers
  `rowTitle`, `rowSub`, `dashboardState`, `sideName`, `kindHint` in
  `WidgetOverlay.java`.
- `OverlayDashboardActivity`: add → pair picker (`startActivityForResult`
  with the slot id); cancelling the picker rolls the half-made tab back
  (slot off + keys cleared); an edit that leaves a pair kind without a
  pair shows the row in amber "no pair yet (not on screen)" and
  `syncTabs` removes its tab. Diag `ov.dash add/del/kind`.
- AI Desk row: right label reads "app" (contentDescription "app screen ·
  tabs on the screen edge"); dashboard header "7 pages + app".
- `NewsWidgetProvider` / `TradePlanWidgetProvider` have no signature
  cache, so their `forgetSlot(id)` is a no-op; the other 3 providers
  remove the id from `LAST_SIG`.
- `selectedSlot` / `setSelectedSlot` remain in the service with no
  caller. Tab numbers stay tied to slot ids: a delete can leave gaps.
- Phone: `.bak-v337` in both folders, copies match, installer opened
  23:06 UTC. Runtime not seen on the phone yet.

Research UI only. Not financial advice.
