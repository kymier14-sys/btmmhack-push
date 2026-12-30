# Floating widget overlay Build 2: Mini size + swipe from the edge

Date: 2026-12-28
Status: approved scope (user pick 3A, 2026-12-28 ~07:00 UTC) — for build. App only; no server change.
Base design: `docs/superpowers/specs/2026-12-25-floating-widget-overlay-design.md` (build 1 v3.36–v3.39,
overlay widget dashboard v3.38, 2x2 mini cards v3.46, drag-to-trash v3.46).
Not financial advice.

## Request

User (2026-12-28) picked item 3A of the "what's next" list:

- A new 4th card size **Mini** in the overlay dashboard Edit view (uses the mini card that the
  home-screen widgets already draw at 1x1 / 2x2).
- **Swipe the edge tab toward the middle of the screen** to pull the floating card out.

Not in this build:

- "Two floating widgets (one per edge)": already there and more — the overlay has up to 24 tabs,
  each on the left or right edge (`WidgetOverlay.MAX_SLOTS`). Nothing to rebuild.
- The two table dashboards (3x ADR Dashboard, 2 Page Dashboard) as overlay kinds, and overlay
  taps in the AI Desk tap log: left out of 3A.

## What exists today (checked 2026-12-28)

- `WidgetOverlay`: 4 kinds (Pair Chart, Pattern Agent, News Releases, Trade Plan); per tab prefs
  `ov_kind`, `ov_side`, `ov_y`, `ov_cx`, `ov_cy`, `ov_scale` (1x / 2x / 3x, default 2);
  `cardSizePx/cardDp/cardSizeDp` with arrays indexed by scale 1..3.
  Sizes: 1x = 260 dp wide, 2x = 300 dp (max 320), 3x = 420 dp; heights 250/310/380 (chart, news),
  170/200/250 (pattern), 360/440/540 (trade plan). Minimum width floor 160 dp.
- Widget providers switch to a mini layout when the widget is small: Pair Chart, Pattern Agent and
  News Releases use `ChartWidgetProvider.isMini` / `NewsWidgetProvider.isMini`:
  `wDp < 162 || hDp < 174`. Trade Plan: `TradePlan.isMini`: `wDp < 200 || hDp < 160`.
  All four mini layouts exist (`widget_chart_mini`, `widget_pattern_mini`, `widget_news_mini`,
  `widget_trade_plan_mini`). No overlay size reaches those limits, so the overlay never shows a
  mini card today.
- `WidgetOverlayService.onTabTouch`: tap = `openCard(slot)`; any move past touch slop = drag the
  tab (moves it anywhere, trash bin shows, release docks to the nearest edge); no swipe.
- `OverlayDashboardActivity`: Edit has `Size: 1x small / 2x medium / 3x large` cycling through
  `WidgetOverlay.nextScale` / `scaleName`.

## Design: Mini size

- New scale value `SCALE_MINI = 0`; `SCALE_MIN = 0`, `SCALE_MAX = 3`, `SCALE_DEFAULT = 2`.
  - `normalizeScale(v)`: 0..3 valid; anything else (negative, 4+, missing) → `SCALE_DEFAULT` (2),
    so old saved values 1..3 behave the same and missing prefs stay 2x.
  - `nextScale`: Mini (0) → 1x → 2x → 3x → Mini. (A new tab still starts at 2x.)
  - `scaleName(0)` = `Mini`; 1 = `1x small`, 2 = `2x medium`, 3 = `3x large`.
- Size arrays index 0 (Mini): width 150 dp, max width 150 dp, side margin 48 dp; heights:
  chart 160, pattern 160, news 160, trade plan 160 dp.
  - `cardSizePx`: minimum width floor becomes 120 dp (was 160) so Mini stays 150 dp wide on a
    normal screen; height clamp stays (screen height minus the top / bottom limits, min 120 dp).
  - At 150 x 160 dp: chart / pattern / news are `< 162` wide (mini layout) and trade plan is
    `< 200` wide (mini layout). Mini scale factors come from the providers' own helpers
    (chart / pattern / news 1.9 clamp; trade plan 1.36).
- Docs and texts: `K_SCALE` comment, Edit button text (data-driven via `scaleName`), the Edit
  hint and the help text (main agent at release) list `Mini / 1x / 2x / 3x`.
- No other overlay behavior changes for Mini: it keeps its own card spot (`ov_cx` / `ov_cy`),
  drag, close by dim tap / Back / drag toward the edge, chip taps inside the mini card.

## Design: swipe the tab to open the card

- Gesture on the edge tab (`WidgetOverlayService.onTabTouch`):
  - **Tap** (no move) = open the card (unchanged).
  - **Swipe toward the middle of the screen** = open the card: a mostly horizontal move toward
    the screen center, at least 24 dp. The tab stays docked; the card opens like a tap.
  - **Drag up / down** (first move is mostly vertical) = move the tab along the edge, dock,
    trash bin delete, and all build-1 drag behavior (unchanged).
  - A mostly horizontal drag away from the tab no longer moves the tab across the screen; to put
    a tab on the other edge use Edit → `Edge: left / right edge` (unchanged).
- Pure helpers in `WidgetOverlay` (JVM-tested):
  - `static final float SWIPE_MIN_DP = 24f;`
  - `swipeAim(String side, float dx, float dy)`: `|dx| > |dy|` and inward (`"R"` → `dx < 0`,
    `"L"` → `dx > 0`). Used at the first move past touch slop to choose swipe mode (not drag).
  - `swipeOpen(String side, float dx, float dy, float minPx)`: `swipeAim` and `|dx| >= minPx`.
    Used on release (minPx = 24 dp × density).
- `onTabTouch` changes:
  - New fields `swipeMode` (reset on DOWN).
  - On MOVE: when the slop is first passed: if `WidgetOverlay.swipeAim(side, dx, dy)` (side =
    docked edge from `AiDesk.sideForX(t.lp.x, tabW, screenW)`) → `swipeMode = true`; do not
    move the tab, do not show the trash bin, do not haptic yet. Else start the existing drag
    (movedFar / dragging / trash).
  - While `swipeMode`: ignore movement (tab stays put).
  - On UP: if `swipeMode`: if `WidgetOverlay.swipeOpen(side, dx, dy, 24 dp)` → `Haptic.tick`,
    `Diag.log("ov.swipe", "slot=" + slot)` and `openCard(slot)`; else do nothing (swipe
    cancelled, tab stays). No trash handling in swipe mode.
  - DOWN / other paths unchanged. The existing `wasTap` path must not also fire when swipeMode.
- Swipe does not switch the tab side, does not move the tab, does not log to the server.

## Files

- `android/btmm-adr-widget/src/com/btmmhack/adrwidget/WidgetOverlay.java` — SCALE_MINI,
  normalizeScale / nextScale / scaleName, size arrays index 0, floor 120 dp, swipe helpers.
- `android/btmm-adr-widget/src/com/btmmhack/adrwidget/WidgetOverlayService.java` — swipeMode in
  `onTabTouch`, Diag `ov.swipe`.
- `android/btmm-adr-widget/src/com/btmmhack/adrwidget/OverlayDashboardActivity.java` — Edit hint
  text mentions Mini (4 sizes); size button already data-driven.
- `android/btmm-adr-widget/test/WidgetOverlayJvmTest.java` — new checks (below).
- Main agent at release: `build.sh` 79 / 3.57, `Api.USER_AGENT` 3.57, `MainActivity` help text,
  docs. No server change, no API change, no manifest change.

## Tests and checks

- `WidgetOverlayJvmTest` additions:
  - `normalizeScale`: 0 → 0, 1..3 unchanged, -1 → 2, 4 → 2.
  - `nextScale`: 0 → 1, 1 → 2, 2 → 3, 3 → 0; `scaleName(0)` = "Mini".
  - `cardDp(kind, 0)` = {150, 160} for all 4 kinds; `cardSizePx` / `cardSizeDp` at the test screen
    give 150 x 160 dp (within rounding) and the result is mini for each kind:
    width < 162 for chart / pattern / news, width < 200 for trade plan.
  - Old sizes unchanged at 1x / 2x / 3x (existing checks).
  - `swipeAim`: R with dx −30, dy −4 → true; R with dx +30 → false; L with dx +30, dy +4 →
    true; L with dx −30 → false; vertical dx −5, dy −30 → false; exactly |dx| = |dy| → false.
  - `swipeOpen`: R dx −30 dy −4, minPx 24 → true; dx −20 → false; R dx +30 → false;
    L dx +30 → true.
- Compile check of the 3 changed main files + test class with javac against the existing build
  classes (`build/classes`, android-34 `android.jar`, `/tmp/btmm-json/json.jar`); run
  `WidgetOverlayJvmTest`; all existing tests in it pass.
- Phone test (user): Update to the new APK, Overlay widgets → Edit a tab → Size: Mini (card turns
  into the mini card); swipe a tab toward the middle → card opens; tap still opens; drag up /
  down still moves the tab; drag → trash still works when the drag starts vertically; Edit → Edge
  moves to the other edge. Not seen from Termux.

## Limits and failure modes

- A swipe that starts horizontal but goes back under 24 dp opens nothing (treated as a cancelled
  swipe); a tap still opens.
- Horizontal drag of a tab no longer moves the tab across the screen (swipe opens the card
  instead); Edit → Edge is the way to change sides.
- Drag to the trash from a tab near the bottom works when the first move is vertical/down; a
  purely horizontal drag toward the bottom center opens the card instead. Delete in the
  dashboard Edit view always works.
- Mini card size is fixed at 150 x 160 dp (4x2 home cells are about 180 x 90 dp; the mini layouts
  scale from about 60 x 66 dp so 150 x 160 is inside their 0.8–1.9 clamp).

## Build and deploy log (2026-12-28 07:54 UTC; app v3.57, code 79)

- Built per this spec: `WidgetOverlay.java`, `WidgetOverlayService.java`,
  `OverlayDashboardActivity.java`, `test/WidgetOverlayJvmTest.java` (PASS, incl. Mini sizes,
  `normalizeScale` / `nextScale` / `scaleName`, `swipeAim` / `swipeOpen`). At the phone screen
  (1080x2400 @2.625) Mini = 394 x 420 px = 150 x 160 dp for every kind, inside the mini layout
  thresholds (chart / news / pattern 162 x 174, trade plan 200 x 160); scales 1.9 (chart, news,
  pattern) and 1.36 (trade plan).
- Swipe: no separate `Haptic.tick` before `openCard(slot)` (openCard already does the single
  tick); `Diag` line `ov.swipe` carries `slot`, `side`, `dx`. CANCEL does not open; a swipe
  under 24 dp opens nothing. Found (not changed): Pattern Agent at 1x was 260 x 170 dp, already
  under 174 dp high, so it drew the mini card before this change.
- Shipped in the same APK as TRADE panel Build 2 (`docs/superpowers/specs/2026-12-28-trade-panel-build2-design.md`):
  APK 357,944 B, sha256 `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`, badging
  79 / 3.57, v2 + v3 signed; backups `.bak-v356` in both phone folders; copies match;
  `termux-open` rc 0. `MainActivity` help adds `OVERLAY MINI SIZE AND EDGE SWIPE (v3.57)`.
- Not seen: the Update tap, Mini cards, swipe-to-open, tap and drag on the phone screen. Not
  financial advice.
