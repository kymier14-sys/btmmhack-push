# Private tabs folder instead of Chrome tabs (app v3.47, code 69)

Date: 2026-12-26 10:55 UTC (request), 11:02 UTC (built + deployed).
Scope: Android app only (`android/btmm-adr-widget/`). Server unchanged.

## Request

User (~10:55 UTC): "every time I click on a particular widget when it opens up
the web page it automatically opens a new tab within my Chrome browser so I
want those tabs to be open in the incognito mode and it's own tabs folder
within my Chrome browser that way they can collectively collect in its own
page and if I delete that group in the app notices again it will create that
same folder just so I can allow it to store up and delete in bulk".

## Why not Chrome (checked 2026-12-26)

Chrome for Android does not let another app open an Incognito tab or create a
tab group:

- `EXTRA_OPEN_NEW_INCOGNITO_TAB` (`com.google.android.apps.chrome.EXTRA_
  OPEN_NEW_INCOGNITO_TAB`) is ignored unless the intent comes from Chrome or
  an allowed first party (Chromium `IntentHandler.isAllowedIncognitoIntent`).
- Tab group intents (`EXTRA_TAB_GROUP_METADATA`, `EXTRA_TAB_GROUP_TITLE`) are
  internal Chrome / tab-group-sync interfaces; Chromium tracks their use from
  other apps as a vulnerability (issue 511826446), not as an API.
- Custom Tabs have no incognito or tab group option.

So the app keeps its own private browser folder that does the same job:
pages open in the app (not Chrome), collect in one folder list, delete in
bulk, and the folder starts again on the next tap after it is deleted.

## What changed (app v3.47)

### PrivateTabs.java (pure model, JVM-tested)

- One tab per URL: `addOrFocus(url)` focuses the tab with the same URL or
  adds a new tab at the end of the folder (http / https only; -1 otherwise).
- Cap `MAX_TABS = 50`: the oldest tab goes when the folder is full.
- `retarget(index, url)`: a tab that navigated (link inside the page or a
  redirect) takes the new URL and default title; if another tab already has
  that URL, that other tab merges into the navigated one.
- `remove(index)`, `clear()`, `setTitle(index, raw)` (cleaned to one line, max
  48 characters), `toJson()` / `fromJson()` (bad and duplicate entries are
  dropped, missing titles fall back to the default).
- `defaultTitle(url)`: High Low Alerts (/), Peak Formations (/tracker),
  Pattern Agent (/pattern), Trade Plan (/trade-plan), News Releases (/news),
  Asia Report (/asia), Box Record (/box), AI Desk (/desk), Server reply
  (/api/...), site host for other URLs.
- `pathLabel(url)`: row label (`/tracker`, `/desk?mode=chart` on the phone
  server; full URL cut to 64 chars for other sites).

### PrivateTabsActivity.java (new screen, singleTask, no recents entry)

- Top bar: left button `Tabs · N` (opens the folder list) / `‹ Back` / `Done`
  in the folder view; title (page title or `Private folder`); right button
  `Clear all` (red, one tap deletes the whole folder).
- Folder view (the "own folder page"): header card with tab count and the
  private note; one row per tab (title, path, `· open` marker on the selected
  tab, `✕` to close one tab; tap the row to open the tab; empty state card
  "Folder is empty ... the next page starts a new private folder").
- Page view: a WebView; JavaScript and DOM storage on (pages need them),
  file / content access, geolocation, form saving off; cookies refused; mixed
  content never; new windows and `javascript:` links blocked (http/https only
  load in the WebView). `WebChromeClient` keeps JS `confirm` dialogs (Pattern
  Agent delete trade) and reads the page title; JS `Notification` requests are
  not granted in the WebView.
- Private data: WebView data folder suffix `private_tabs` (API 28+); on
  `Clear all`, when the last tab closes and in `onDestroy` the app clears
  cookies, session cookies, WebStorage (localStorage), form data, HTTP auth,
  cache, history and SSL preferences. The folder list (URL + title per tab)
  stays in prefs key `ptabs_json` until Clear all; an empty folder removes the
  key, so the next widget tap creates the folder again ("notices" the folder
  is gone and starts it again).
- Back: WebView history back when it can go back, else close the screen; in
  the folder view Back closes the screen.
- Logs to the phone server: `ptabs open path=... tabs=N`,
  `ptabs nav path=... tabs=N`, `ptabs close path=... left=N`,
  `ptabs clear removed=N`.
- Opened from `OpenActivity` (all widget / overlay card taps, including the
  alert notification tap), `AiDeskService.openUrl` (AI Desk pages and ASK /
  CHART tiles) and MainActivity (`Open 3x ADR dashboard`, new button `Open
  private tabs (folder)`). Fallback to `Intent.ACTION_VIEW` stays if the
  screen fails to start.

### Other changes

- `OpenActivity.pending`: removed `FLAG_ACTIVITY_CLEAR_TASK` so a tap reuses
  the running private tabs screen (singleTask `onNewIntent` adds the page)
  instead of clearing the task; still vibrates and still closes itself.
- `AndroidManifest.xml`: `PrivateTabsActivity` (`exported=false`,
  `launchMode=singleTask`, `excludeFromRecents=true`, `configChanges` for
  rotation, `adjustResize` for the AI Desk keyboard).
- `MainActivity` help text: new `PRIVATE TABS FOLDER (v3.47)` paragraph that
  states the Chrome limit and the folder rules.
- `build.sh` 69 / 3.47; `Api.USER_AGENT` 3.47.

## Tests

- New `test/PrivateTabsJvmTest.java`: 114 checks (accept, path, pathLabel,
  defaultTitle, cleanTitle, addOrFocus, setTitle, retarget / merge both
  directions, remove, clear, JSON round trip / bad input, MAX_TABS cap).
- All 8 JVM tests pass; `alerts/widget-layout-test.mjs` still passes
  (21 layouts, 0 bad; 7 widget infos, 0 bad). Server tests not re-run: no
  server file changed.

## Build and deploy log (11:02 UTC)

- APK `dist/BTMMAdrWidget.apk`: 271,850 bytes, sha256
  `f8620b67d5367ae3ed6f3045ff8e75e86ce0bff6b35576ca9f266662a2b3bf86`,
  badging `versionCode='69' versionName='3.47'`.
- Phone was on code 68 (installed). Backups `BTMMAdrWidget-v3.46-code68.bak`
  (sha256 `d803a95b…c4b198771`) in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`.
- New APK uploaded to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and copied
  to `~/storage/downloads/BTMMAdrWidget.apk`; both sha256 match the build.
- `termux-open ~/btmmhack-adr-widget/BTMMAdrWidget.apk`: rc 0 (installer
  prompt sent). `cmd package list` still shows versionCode 68 until the user
  taps Update.
- Not seen yet: the install, the private tabs screen, the folder list, a
  Clear all and the folder starting again, the WebView drawing the pages.
