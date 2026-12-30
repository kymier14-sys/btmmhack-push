# Pages screen in the app: all web pages in one place (app v3.54, code 76)

Date: 2026-12-27 ~20:00 UTC. TODO item 12 (missing list 2026-12-25 11:42 UTC:
"Web pages inside one Android app"). Scope: Android app only
(`android/btmm-adr-widget/`). Server unchanged.

## Request and choice

Item 12 had one open pick: a Pages screen in the current app, or a small
separate app. The user said "let's do item 12" on 2026-12-27 ~19:50 UTC.
Choice: a **Pages screen in the current app** (no second app to install or
keep in sync). The app already opens every page in its own private tabs
folder (`PrivateTabsActivity`, v3.47); this screen is the one native list
of all pages.

## What the screen shows

New `PagesActivity` ("Pages"), opened from the new `Open Pages` button in
`MainActivity`.

- Top bar: `‹ Back`, title `Pages`, `Tabs · N` (opens the private tabs
  folder list; N is the saved tab count).
- Intro card: "All web pages in one place. Tap a page to open it in the
  private tabs folder, inside this app. The 10 pages stay as tabs until you
  tap Clear all."
- **Trade setup · 6 steps** (same order as `alerts/ui_theme.mjs`):
  1. News Releases (`/news`)
  2. Asia Report (`/asia`)
  3. High Low Alerts (`/`)
  4. Peak Formations (`/tracker`)
  5. Pattern Agent (`/pattern`)
  6. Trade Plan (`/trade-plan`)
- **Extra tools:** Box Sweeps (`/box`), AI Desk (`/desk`), Portfolio
  (`/portfolio`), Trade Manager (`/trade-manager`).
- Each row: coloured badge (step number or 2-letter code `BX` / `AI` /
  `PF` / `TM`), page name, one short line, the server path, and a chevron.
- Tap a row: short vibration, then `PrivateTabsActivity.open(this, url)`.
  The page opens in the app's private tabs folder, not Chrome. The folder
  list keeps pages as tabs and clears them with `Clear all`.
- Footer: "Pages open in the private tabs folder. Links stay in the app.
  Research pages only. Not financial advice."

## Files

- `Pages.java` (new, pure data and helpers, no Android imports): 6 step
  items + 4 extra items, `stepCount`, `extraCount`, `count`, `step(i)`,
  `extra(i)`, `item(i)`, `url(base, item)`; out-of-range returns null.
- `PagesActivity.java` (new, native screen built in code; dark app theme,
  no WebView of its own, no new permission).
- `test/PagesJvmTest.java` (new, 183 checks): counts, order, ids, names,
  paths, badges, colours, descriptions, URLs, out-of-range, PrivateTabs
  titles for `/portfolio` and `/trade-manager`.
- `PrivateTabs.java`: `defaultTitle` now names `/portfolio` ("Portfolio")
  and `/trade-manager` ("Trade Manager") instead of the raw path.
- `PrivateTabsActivity.java`: `tabCount(Context)` for the `Tabs · N`
  button.
- `MainActivity.java`: `Open Pages` button + help paragraph
  `PAGES SCREEN (v3.54)`.
- `AndroidManifest.xml`: `PagesActivity` (`exported=false`, label
  `Pages`).
- `build.sh`: versionCode 76 / versionName 3.54; `Api.USER_AGENT` 3.54.

## Tests and deploy (2026-12-27 ~20:00 UTC)

- Build OK: badging 76 / 3.54, v2 + v3 signature.
- All 12 JVM tests pass (new `PagesJvmTest` 183 checks;
  `PrivateTabsJvmTest` 114 checks); `widget-layout-test` 21 layouts 0 bad.
- APK 308,792 B, sha256
  `36529965e90918fc65a4d1dd877967830f4f6536e0588cea2516eb2d0f152996`.
- Phone: backups `BTMMAdrWidget.apk.bak-v353` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`; new APK copied to
  both (sha256 match); `termux-open` installer sent (rc 0). Installed app
  is still the old version until the user taps Update.
- Not seen: the Pages screen on the phone (Open Pages button, rows,
  scroll, `Tabs · N`, opening a page in the private folder, Back).
- No server change, no order placed. Not financial advice.
