# Remove the widget glow outline — design

Date: 2026-12-23
Status: approved — built 2026-12-23 22:05 UTC (app v3.5, versionCode 26)

## Intent

The user first asked to replace the glow outline animation around the widgets
with three small bouncing dotted lines in the bottom-right corner. When asked
how the lines should look, the user answered: "just remove it all together".
So the glow animation is removed completely and nothing replaces it. The
widgets have no animation.

## Change (Android only; server and web page unchanged)

- `Glow.java` deleted.
- The `w_glow` ImageView layer (comment + ImageView) is removed from the six
  widget layouts: `widget_adr.xml`, `widget_dash.xml`, `widget_chart.xml`,
  `widget_chart_mini.xml`, `widget_news.xml`, `widget_news_mini.xml`. The
  FrameLayout wrappers stay (they are the widget root).
- `AdrWidgetProvider`, `DashWidgetProvider`, `ChartWidgetProvider`,
  `NewsWidgetProvider`: the `Glow.attach(...)` call is removed.
- `AdrStatusService`: `Glow.start(this)` and `Glow.stop()` are removed; the
  service only polls the server again (no glow timer thread).
- `MainActivity`: the "Glow outline: ..." line under Live updates and the glow
  sentence in the help text are removed.
- App v3.5, versionCode 26; `Api.USER_AGENT = btmm-adr-widget/3.5`; `build.sh`
  defaults 26 / 3.5.

## Checks

- `grep` for `Glow` / `w_glow` in `src`, `res`, `AndroidManifest.xml`: no
  matches.
- APK build (`build.sh`), apksigner v2+v3 verify, badging versionCode 26 /
  versionName 3.5, copy to both phone paths, `termux-open`.
- Not seen: the widgets on the phone screen after the update (the user taps
  Update).

## Non-goals

- No replacement animation.
- No change to the widget data, widget pairs, charts or the server.
