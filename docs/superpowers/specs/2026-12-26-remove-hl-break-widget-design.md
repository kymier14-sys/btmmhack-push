# Remove the High/Low Break widget (app v3.45, code 67)

Date: 2026-12-26 09:59 UTC (request), 10:08 UTC (built + deployed).
Scope: Android app only (`android/btmm-adr-widget/`). Server unchanged.

## Request

User (09:59 UTC): "get rid of the high and low brake widget as well as send
the update prompt to update the app".

## What was removed

- High/Low Break home-screen widget: deleted `HlWidgetProvider.java`,
  `HlData.java`, `HlChartDraw.java`, `res/xml/hl_widget_info.xml`; removed
  the `.HlWidgetProvider` receiver from `AndroidManifest.xml`; removed
  strings `hl_widget_label` and `hl_widget_desc`.
- High/Low Break floating overlay kind: `KIND_HL`, `CARD_H_HL_DP`,
  `CARD_H_HL_BY_SCALE` removed from `WidgetOverlay`; `KINDS` / `KIND_NAMES`
  now hold 4 kinds: Pair Chart, Pattern Agent, News Releases, Trade Plan.
  `nextKind`: chart -> pattern -> news -> tradeplan -> chart. `isPairKind`:
  chart, pattern only. An old saved `hl` kind reads as chart
  (`normalizeKind` returns chart for unknown kinds), so an old HL overlay
  tab shows the Pair Chart card with no migration.
- HL branches and hooks: `WidgetOverlayService` (`overlayPair`,
  `overlayTf`, `requestSlotRender`, `forgetSlot`), `OverlayDashboardActivity`
  (bulk add branch, hints), `ChartWidgetProvider` (widget pair list,
  `syncPairs` doc), `ChartConfigActivity` (picker opened only for Pair
  Chart / Pattern Agent), `AdrStatusService`, `BootReceiver`.
- `Api.currentHl` and HL comments; `ChartData` compact copy no longer keeps
  `hlFrom`, `hl5UpdatedAt`, `hl5` (the server `/api/charts` reply is
  unchanged; the High/Low Alerts page still uses it).
- `MainActivity`: HL status line in `refreshUi` and the High/Low Break help
  paragraph / mentions.
- `AltChartDraw` stays: the Pair Chart uses it for Renko / Range / P&F.

## Version

- `build.sh` defaults: `VERSION_CODE=67`, `VERSION_NAME=3.45`.
- `Api.USER_AGENT = "btmm-adr-widget/3.45"`.
- Includes the Kill Switch widget (v3.44, code 66), never installed before
  this build: installed app was code 65, the code 66 APK sat in the phone
  folders only.

## Tests

- `WidgetOverlayJvmTest` updated: 4 kinds, names list, `normalizeKind("hl")`
  -> chart, `nextKind("hl")` -> pattern, old `hl` not a pair kind, old `hl`
  state text reads as Pair Chart, `pairsOf("hl")` empty, `kindHint` / `cardDp`
  old `hl` fall to chart.
- All 7 JVM tests pass (`KillSwitchJvmTest` 98, `AiDeskJvmTest`, `BoxJvmTest`,
  `DashJvmTest`, `PatternJvmTest`, `TradePlanJvmTest`, `WidgetOverlayJvmTest`).
- `alerts/widget-layout-test.mjs`: 14 files, 0 bad tags.
- Server tests not re-run: no server file changed.

## Build and deploy log (10:08 UTC)

- APK `dist/BTMMAdrWidget.apk`: 250,802 bytes, sha256
  `ac0a8874b13e93603f0727722d791b362c05b2defa64292b03d7e2dd48e36627`,
  badging `versionCode='67' versionName='3.45'`.
- Phone backups: `BTMMAdrWidget-v3.44-code66.bak` (sha256 `a215659e…552d94a`)
  in `~/btmmhack-adr-widget/` and `~/storage/downloads/`.
- New APK uploaded to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and copied
  to `~/storage/downloads/BTMMAdrWidget.apk`; both sha256 match the build.
- `termux-open ~/btmmhack-adr-widget/BTMMAdrWidget.apk`: rc 0 (installer
  prompt sent).
- `cmd package list packages --show-versioncode`: `com.btmmhack.adrwidget`
  still versionCode 65 (user must tap Update).
- After the update Android removes the bound home-screen High/Low Break
  widget (id 311). The overlay slots on the phone are 5 tabs, all kind
  chart; no HL overlay tab.
- Not seen yet: the install, the home screen after the update, the overlay
  dashboard with 4 kind buttons.
