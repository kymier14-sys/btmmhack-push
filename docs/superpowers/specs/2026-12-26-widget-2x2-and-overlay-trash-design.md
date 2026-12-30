# 2x2 widgets for every widget + overlay tab drag-to-trash (app v3.46, code 68)

Date: 2026-12-26 10:09 UTC (request), 10:30 UTC (built + deployed).
Scope: Android app only (`android/btmm-adr-widget/`). Server unchanged.

## Request

User (10:09 UTC): "you should be able to shrink that widget by to a 2x2 square
including the peaks dashboard and the prop firm trading plan should be all
adjusted to be able to go down to those particular sizes including future
widgets.. then the card overlays tabs needs to have a trash box so like when
I drag a particular icon and I'll swipe it across the screen a little small
trash bin should pop up at the bottom of the screen to be able to quickly
remove it instead of going into the app".

## Part A: every widget resizes down to a 2x2 square

Before v3.46: Pair Chart, News Releases and Pattern Agent already went down
to 1x1 with a mini card (minResize 40 x 40 dp). The 3x ADR dashboard
(minResize 220 x 230 dp), the 2 Page Dashboard ("peaks dashboard", 240 x 230
dp), the Trade Plan ("prop firm trading plan", 200 x 160 dp) and the Kill
Switch (200 x 110 dp) stopped at larger minimums.

Rule from v3.46 (also for future widgets, checked by a test):

- Every `res/xml/*_widget_info.xml` has `minResizeWidth="40dp"` and
  `minResizeHeight="40dp"` with `resizeMode="horizontal|vertical"`, so every
  launcher can pick 2x2 and any larger cell count.
- Every widget has a mini layout `widget_X_mini.xml` beside its full layout
  `widget_X.xml` (the layout named in `initialLayout`); the provider switches
  to it below the full-card minimum.

New mini cards (all RemoteViews-safe views only, reference 2x2 = 110 x 110 dp,
scale clamp 0.75 - 1.4):

- 3x ADR dashboard: `widget_adr_mini.xml` + `widget_adr_mini_row.xml`; shown
  below 220 x 230 dp (`Tracker.widgetIsMini`). Pink sync cell, gold title,
  state cell, header SYMBOL | PF | DR, up to 3 pair rows
  (`Tracker.WIDGET_MINI_ROWS`), footer. Tap = /tracker; sync cell = refresh.
- 2 Page Dashboard: `widget_dash_mini.xml` + `widget_dash_mini_row.xml`; shown
  below 240 x 230 dp (`Dash.isMini`). Top bar prev arrow, gold title, next
  arrow, state cell. Page 1 HIGH LOW: SYMBOL | WK | MO | ASIA; each group cell
  is the strongest state of the HIGH and LOW cells (`Dash.groupCell`: FIRED >
  BEYOND > ARMED > off). Page 2 PEAKS: SYMBOL | PF | DR (tracker mini rows).
  Up to 3 rows (`Dash.MINI_ROWS`); footer + CLEAR chip on page 1; arrows
  switch the shared page; card tap opens the page.
- Trade Plan: `widget_trade_plan_mini.xml` + `widget_trade_plan_mini_row.xml`;
  shown below 200 x 160 dp (`TradePlan.isMini`). Title "PROP FUNDING" +
  account chip, DEPOSIT, TP row, the 2 ladder rows around the current step
  (`TradePlan.MINI_ROWS`, STEP | BALANCE | LOT TP1), SYNC / RESET buttons.
  Tap = /trade-plan; chip = next account; TP = next preset; RESET = two taps.
- Kill Switch: `widget_kill_switch_mini.xml`; shown below 200 x 110 dp
  (`KillSwitch.isMini`). Header (logo, KILL SWITCH, ON / OFF pill), round
  power badge + Everything ON / OFF, red OFF | green ON buttons (active one =
  white ring + check). Same taps: OFF = two taps, ON = one tap.

`AdrWidgetProvider` and `DashWidgetProvider` got a `sizeDp` helper (like
TradePlan / KillSwitch) so the size is read once per render.

Guard test `alerts/widget-layout-test.mjs`: now also checks every
`*_widget_info.xml`: minResizeWidth/minResizeHeight <= 110 dp, resizeMode has
horizontal and vertical, and `widget_X_mini.xml` exists for the initial
layout. 21 widget layouts, 0 bad tags; 7 widget infos, 0 bad.

## Part B: overlay tab trash bin

- While an edge tab is dragged, a small red round trash bin (58 dp, with a
  white trash-can glyph) shows at the bottom center of the screen, above the
  bottom inset (`WidgetOverlay.trashBox`). It is not touchable, so the drag
  keeps its touch stream.
- When the dragged tab's center is over the bin (hit circle: half the bin
  plus a quarter, `WidgetOverlay.trashHit`), the bin turns brighter red with
  a thicker white ring and gives one haptic tick.
- On release over the bin the tab is deleted at once: same as Delete in the
  overlay dashboard (`WidgetOverlayService.deleteSlot`: slot keys and every
  per-widget pref of the virtual id removed, providers forget the slot, watch
  lists synced, tab and its card closed, service stops when it was the last
  tab). Log line `ov.trash drop slot=N kind=...`; show logs `ov.trash show x=
  y= size=`.
- Release anywhere else docks the tab on the nearest edge as before; a drag
  cancel just hides the bin. Help text in `MainActivity` notes the bin.

## Version

- `build.sh` defaults: `VERSION_CODE=68`, `VERSION_NAME=3.46`.
- `Api.USER_AGENT = "btmm-adr-widget/3.46"`.

## Tests

- `KillSwitchJvmTest` 109 checks (adds isMini / miniScale), `TradePlanJvmTest`
  (isMini / miniScale / miniRows), `DashJvmTest` (Dash + Tracker mini
  helpers, `groupCell`), `WidgetOverlayJvmTest` (trashBox / trashHit); all 7
  JVM tests pass. `widget-layout-test.mjs` passes the new widget info checks.
- Server tests not re-run: no server file changed.

## Build and deploy log (10:30 UTC)

- APK `dist/BTMMAdrWidget.apk`: 263,658 bytes, sha256
  `d803a95b2a386f64705fee36aa0ab4dc3679d279808c38358368535c4b198771`,
  badging `versionCode='68' versionName='3.46'`.
- Phone: installed app was code 67 (v3.45, the user had updated).
  Backups `BTMMAdrWidget-v3.45-code67.bak` (sha256 `ac0a8874…e36627`) in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`.
- New APK uploaded to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and copied
  to `~/storage/downloads/BTMMAdrWidget.apk`; both sha256 match the build.
- `termux-open ~/btmmhack-adr-widget/BTMMAdrWidget.apk`: rc 0 (installer
  prompt sent). `cmd package list` still shows versionCode 67 until the user
  taps Update.
- Not seen yet: the install, the mini cards on the home screen at 2x2, the
  trash bin during a real drag, a drop on the bin.
