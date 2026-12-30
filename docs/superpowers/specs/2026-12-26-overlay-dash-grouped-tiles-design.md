# Overlay DASHBOARDS panel: grouped tiles, Option B (app v3.48, code 70)

Date: 2026-12-26 12:54 UTC (options drawn), 14:40 UTC (user picks B), 14:47 UTC
(built + deployed).
Scope: Android app only (`android/btmm-adr-widget/`). Server unchanged.

## Request

- 12:45 UTC: user asked to organize the overlay DASHBOARDS panel and to see
  examples.
- 12:54 UTC: preview `shots/preview_overlay_dashboard_layouts.png` showed
  NOW (v3.47) and options A, B, C (`btmm_desk/tools/mock_overlay_layout_options.py`).
- User: "Build Option B for the DASHBOARDS panel: the grouped tiles with
  TRADING / BRIEFING / RECORDS & TOOLS labels."

## What changed (app v3.48)

### AiDesk.java (pure helpers, JVM-tested)

- `DASH_IDS` = `hl, tracker, pattern, trade-plan, news, asia, box, overlay`
  (the 7 web pages, then the Overlay widgets app screen).
- `DASH_CODES` = `HL, PF, PA, TP, NR, AR, BR, ""` (`""` = 4-square app icon).
- `DASH_GROUP_NAMES` = `TRADING, BRIEFING, RECORDS & TOOLS`.
- `DASH_GROUPS` = `{0,1,2,3}`, `{4,5}`, `{6,7}` (tile indices per group).
- Helpers: `dashTileCount()`, `dashGroupCount()`, `dashId(i)`, `dashName(i)`,
  `dashCode(i)`, `dashCol(i)`, `dashTileIsApp(i)`, `dashGroupName(g)`,
  `dashGroupTiles(g)`. Out-of-range input gives `null` (`-1` for the colour).

### AiDeskOverlay.buildDashPanel (Option B look)

- Same dark navy 250 dp card, 16 dp radius, 1 dp line, 8 dp padding.
- Head: BACK pill + `DASHBOARDS` (13.5 sp bold) + right text `8 tools`
  (was `7 pages + app`).
- 3 groups, each with a small label (8.2 sp bold, colour `#748AAA`, letter
  spacing 0.06, 14 dp high):
  - `TRADING`: High Low Alerts, Peak Formations, Pattern Agent, Trade Plan
    (2 rows of 2 tiles).
  - `BRIEFING`: News Releases, Asia Report (1 row of 2 tiles).
  - `RECORDS & TOOLS`: Box Record, Overlay widgets (1 row of 2 tiles).
- Tiles (`dashTile`): 54 dp tall, 1/2 card width each, dark card `#1B2C4A`
  with a 10 dp radius and 1 dp line; 6 dp gap between the 2 columns and
  between rows; 4 dp after a label, 8 dp between groups.
  - Badge: 24 x 24 dp rounded square (7 dp radius) in the page colour, with
    the 2-letter code in white 8.2 sp bold; Overlay widgets has the white
    4-square grid icon (13 dp `IconView.K_GRID`) on teal `#0F766E`.
  - Name: 10 sp bold `#E6EDF6`, one line, ellipsized, centered under the
    badge.
- No paths (`/tracker` ...), no chevrons, no dots.
- Tap a tile calls `svc.onPage(id)` (same as before: web pages open in the
  private tabs folder; `overlay` opens the Overlay widgets app screen). BACK,
  outside tap and Back key do not change.
- Live strip (8 dp above) and `not financial advice` note stay the same.
- Card height about 250 x 393 dp (was 250 x 499 dp in v3.47): 8 + 28 + 2 +
  (14 + 4 + 114) + 8 + (14 + 4 + 54) + 8 + (14 + 4 + 54) + 8 + 33 + 4 + 10
  + 8 = 393 dp, about 44 % of an 891 dp screen (was 56 %).
- Category menu, AI Desk panel and the floating pill do not change.

### Other changes

- `MainActivity` help text: new `DASHBOARDS PANEL (v3.48)` paragraph.
- `build.sh` 70 / 3.48; `Api.USER_AGENT` `btmm-adr-widget/3.48`.
- `test/AiDeskJvmTest.java`: +35 checks (8 tiles, 3 groups, labels, group
  tile indices, every tile covered once, id order, badge codes, names /
  colours equal the page arrays, tile 7 is the app, out-of-range, and every
  tile opens a destination: web URL for 7 tiles, app screen for tile 7).

## Not changed

- Server, web pages, private tabs screen, widgets, overlay floating cards,
  data/prefs keys.

## Tests

- Build: aapt2 + javac + d8 + apksigner OK; badging `versionCode='70'
  versionName='3.48'`.
- All 8 JVM tests pass (AiDeskJvmTest PASS, Box, Dash, KillSwitch 109 check,
  Pattern, PrivateTabs 114 checks, TradePlan, WidgetOverlay).
- `node alerts/widget-layout-test.mjs`: 21 layouts 0 bad tags; 7 widget
  infos 0 bad.

## Build and deploy log (14:47 UTC)

- APK `dist/BTMMAdrWidget.apk`: 275,946 bytes, sha256
  `260b52824b4532e7f7db0624f55624fbb76e69f34fb0bb8a3953d5e5e3a06fe3`,
  badging 70 / 3.48.
- Phone was on code 69 (v3.47 installed). Backups
  `BTMMAdrWidget-v3.47-code69.bak` (sha256 `f8620b67…a2b3bf86`) in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`.
- New APK in `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (uploaded over stdin)
  and copied to `~/storage/downloads/BTMMAdrWidget.apk`; both sha256 match
  the build.
- `termux-open ~/btmmhack-adr-widget/BTMMAdrWidget.apk`: rc 0 (installer
  prompt sent). `cmd package list` still shows versionCode 69 until the user
  taps Update.
- Not seen yet: the install, the grouped tiles card on the phone (the layout
  was drawn in the preview only, not viewed on a phone screen).
