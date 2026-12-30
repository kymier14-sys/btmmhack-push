# Floating widget overlay that hides to the screen edge — design (2026-12-25)

Status: spec written 21:55 UTC, **waiting for the user's go** (nothing
built). Version when built: app v3.36 (versionCode 58). Server: no change.
Preview drawing: `shots/preview_widget_overlay_options.png` (generator
`btmm_desk/tools/mock_widget_overlay_options.py`). Research UI only: no
orders, not financial advice.

## What you asked for (2026-12-25 ~21:45 UTC)

> "also you should be able to do this for widgets as well be able to slide
> them over to the side of the edge panel but from my understanding you
> can't do that to widgets so maybe we can create a custom overlay for the
> widget as well that way you don't have to use it which you can use an
> overlay that way you can quickly hide the widget from your screen cuz a
> lot of people don't want to customize their home screen to be like that"

You are right: a home-screen widget cannot slide to the edge. The launcher
owns the home screen grid. The answer is a floating copy of the widget card
in an overlay window (same permission as the AI Desk button), with a handle
on the screen edge.

**Pick 21:50 UTC: "option one"** — edge tab, slide-out card (edge panel
style).

## Why this way

- The app already builds every widget as a `RemoteViews` view set from a
  per-widget id (pair, time frame, chart type ... saved in prefs as
  `chart_pair_<id>` etc.) and renders it in `renderAll` every 30 s
  (`AdrStatusService`). The same `RemoteViews` can be applied to a real View
  (`RemoteViews.apply`) inside an overlay window: same look, same chip
  taps, same data, no second drawing code.
- "Display over other apps" is already granted for the AI Desk button.
  A second small foreground service (like `AiDeskService`) can hold the
  floating widget.
- The phone server needs no new route: the overlay's pair joins the same
  `POST /api/widget-pairs` / `POST /api/pattern/pairs` lists that the
  home-screen widgets send (`ChartWidgetProvider.syncPairs`).

## Options shown (preview drawing)

1. **Edge tab, slide-out card (edge panel style)** — picked. Closed: only a
   slim tab sits on the screen edge, beside the AI Desk button. Tap the
   tab → the widget card slides out from that edge over the current app.
   Tap outside, Back, or drag the card back → it goes into the edge again.
2. Floating card that docks to the edge (card is open and floats; drag it
   to the edge → only a tall handle shows).
3. Mini bubble on the edge (pair + live price) that opens the card.

Option 1 is closest to the edge panel: nothing on the screen except the
tab, one tap to see the widget, one tap outside to hide it.

## Calls I make (say if you want them different)

1. **Widgets:** all 5 card widgets: Pair Chart, High/Low Break, Pattern
   Agent, News Releases, Trade Plan. The two table dashboards (3x ADR
   Dashboard, 2 Page Dashboard) stay home-screen only in build 1.
2. **One floating widget at a time** in build 1 (a second slot can come
   later).
3. **Tab:** docked flush on the left or right edge, default right edge, a
   little below the default AI Desk button height. Same handling as the AI
   Desk button v3.35: press and drag at once; drag up/down along the edge
   or across to the other edge; release docks on the nearest edge; square
   corners at the edge, round inner corners; alpha 0.55 after 3 s; system
   gesture exclusion rect; haptic at pick-up and dock. Tap = open the card.
4. **Tab look:** white tab 28 x 56 dp (the widget card colour), thin
   border, green live dot, short pair name (for example `BTC`) and a
   second line: time frame (`H1`) or `NEWS` / `PLAN`.
5. **Card size:** width = min(320 dp, screen width − 48 dp); height: Pair
   Chart 310 dp, High/Low Break 310 dp, Pattern Agent 200 dp, News
   Releases 310 dp, Trade Plan 440 dp; clamped to the screen height. This
   is the full card (not the mini card).
6. **Open card:** full-screen light dim (25 %) behind, focusable window
   (Back closes, like the AI Desk menu); the card sits next to the tab's
   edge, 8 dp in, vertically aligned to the tab and clamped on screen. On
   open: one refresh request and the newest `RemoteViews` is applied.
   Close: tap on the dim area, Back, or drag the card toward its edge
   (top 24 dp title strip or the chart area) and let go; chip taps still
   go to the widget (buttons consume their own touches).
7. **On / off in the app:** a new "Floating widget" card in MainActivity:
   - state line: `Floating widget: OFF` or `ON · Pair Chart · BTC/USD ·
     H1 · right edge (tap the tab to open)`;
   - `Widget: Pair Chart ▸ tap to change` (cycles the 5 kinds);
   - `Pair: BTC/USD ▸ tap to change` (pair kinds only; opens
     `ChartConfigActivity` with `EXTRA_APPWIDGET_ID = WidgetOverlay.ID`);
   - `Show floating widget` (asks "Display over other apps" first when
     missing, like the AI Desk button; for a pair kind with no pair it
     opens the pair picker first);
   - `Hide floating widget`.
8. **Chips on the card** work as on the home-screen widget (same
   `RemoteViews`): time frame, LIVE/SYNC, chart type, stepper, MP, BOX,
   pattern M15/H1/H8 + ANALYZE, news toggles, trade plan account / TP /
   RESET / SYNC. Pages open in the browser as today.
9. **No tap log** for overlay open/close in build 1 (the phone server
   keeps its desk taps only from the AI Desk).

## Design

### Virtual widget id
- `WidgetOverlay.ID = 990001` (positive, far above launcher widget ids,
  which are small and can be recycled). The overlay uses the same
  per-widget prefs keys as a home-screen widget with that id
  (`chart_pair_990001`, `chart_tf_990001`, `pattern_pair_990001`,
  `news_imp_990001`, ...): `ChartConfigActivity` and every chip handler
  already work per id.
- Overlay prefs: `ov_on` (bool), `ov_kind` (`chart` | `hl` | `pattern` |
  `news` | `tradeplan`), `ov_side` (`L` / `R`, default `R`), `ov_y`
  (px, −1 = default: the AI Desk default height + 72 dp).

### Provider hooks (5 providers: Chart, HL, PatternAgent, News, TradePlan)
- `renderAll`: ids = launcher ids + `WidgetOverlay.ID` when
  `WidgetOverlay.onFor(context, KIND)`.
- In the `renderIds` loop: call `WidgetOverlay.applyRemoteViews(context,
  mgr, id, rv)` instead of `mgr.updateAppWidget(id, rv)`; for
  `id != ID` it calls `mgr.updateAppWidget`, for `id == ID` it sends the
  `RemoteViews` (Parcelable) to the overlay service with `startService`.
- `sizeDp` (Chart/HL/Pattern/News/TradePlan static helpers): `id == ID`
  returns `WidgetOverlay.cardSizePx(context, kind, screenH)`.
- Pattern `startScan`: add the overlay id to `targets` when the overlay
  is on with kind `pattern` and the same pair + time frame (else ANALYZE on
  the floating Pattern card would find no target).
- Chart/HL/Pattern/News actions (`id >= 0` from the intent URI or extra):
  work unchanged for 990001 through `renderOne` → `renderIds` → apply hook.
- `ChartWidgetProvider.addWidgetPairs`: add the overlay pair (kinds chart,
  hl, pattern) to the chart widget pairs, and (kind pattern) to the
  pattern pairs. `syncPairs` runs when the overlay turns on/off or its
  kind/pair changes, so the phone server watches (and stops watching) the
  overlay pair like a widget pair. The 12-pair limit counts the overlay
  pair once (the picker uses `widgetPairs`).
- `AdrStatusService`: stays running while `WidgetOverlay.isOn(context)`
  (today it depends on widgets / live updates); its 30 s refresh renders
  the overlay card through the same `renderAll` calls.

### WidgetOverlay.java (new, pure helpers, JVM-tested)
No Android view or Context use: `ID`, the kind constants and names,
`onFor(on, overlayKind, kind)`, `shortName(e8)`, `tabLine1(kind, pair)`,
`tabLine2(kind, tf)`, `cardDp(kind)`, `cardSizePx(kind, screenW, screenH,
density)`, `pairsOf(kind, e8)` (list contribution), `defaultY(...)`, the
prefs key names. Dock / clamp / corner radii reuse `AiDesk` helpers
(`sideForX`, `dockX(..., 0)`, `clampX`, `clampY`, `pillRadii`).

### WidgetOverlayService.java (new foreground service)
- `specialUse` foreground service like `AiDeskService`; channel
  `widget_overlay`, notification id 44: "Floating widget is on · tap to
  open the app". Haptic feedback uses the `Haptic` helper.
- Static entry points: `ensureRunning(ctx)`, `show(ctx)`, `hide(ctx)`,
  `deliver(ctx, RemoteViews)` (all `startService` intents; dropped when
  the service is not on).
- **Tab window:** 28 x 56 dp view drawn on canvas (white card colour, thin
  border, green dot, two text lines; square corners at the screen edge,
  round inside via `AiDesk.pillRadii`); `TYPE_APPLICATION_OVERLAY`,
  `FLAG_NOT_FOCUSABLE | FLAG_LAYOUT_IN_SCREEN`; x docked flush
  (`dockX(side, w, screenW, 0)`), y clamped; touch handling copied from the
  AI Desk pill v3.35 (press + drag at once past touch slop, haptic at
  start and dock, release docks to nearest edge, save side + y, alpha 0.55
  after 3 s, `setSystemGestureExclusionRects` on Android 10+); tap =
  open card.
- **Card window:** full-screen focusable `CardRoot` FrameLayout (scrim
  `0x40000000`; Back closes; scrim tap closes) holding a `cardHolder`
  FrameLayout with the applied widget view. Position: right edge → card
  right at `screenW − 8 dp`; left edge → card left at 8 dp; y aligned to
  the tab and clamped (top = status bar + 8 dp, bottom = screen bottom −
  24 dp − 8 dp). On open: `AdrStatusService.requestRefresh(this)` and
  apply the newest `RemoteViews` with `rv.apply(this, cardHolder)` on the
  main thread.
- **Drag the card back:** an `OnTouchListener` on the applied card root:
  a touch that starts in the top 24 dp strip or on a non-clickable child
  (the chart image) and moves past slop moves the card with the finger
  (clamped on screen); on release, if it moved 25 % of the card width (or
  120 dp) toward its edge → close; else snap back to its place. Clickable
  children (chips, buttons) consume their own touches and keep working.
- **Close:** remove the card window, keep the tab, cancel the dim timer
  and schedule the 3 s see-through again. No server call.
- **Hide:** `ov_on` false → remove both windows, stop the service
  (`stopSelf`), `ChartWidgetProvider.syncPairs(this)` so the overlay pair
  leaves the watch list.
- Screen off / lock screen: overlay windows are hidden by Android; nothing
  extra. If the system stops the service, opening the app or a reboot
  starts it again while `ov_on` is true.

### MainActivity "Floating widget" card (v3.36)
- State line, `Widget: <kind> ▸ tap to change`, `Pair: <pair> ▸ tap to
  change`, `Show floating widget`, `Hide floating widget` (see call 7).
- `onResume`: `WidgetOverlayService.ensureRunning(this)`; `BootReceiver`
  too.
- Help paragraph "FLOATING WIDGET (v3.36)": what it does, the tab, the
  drag, how to show/hide, the pair watch note, research only.

### ChartConfigActivity overlay mode
- When `appWidgetId == WidgetOverlay.ID`: take the kind from `ov_kind`
  instead of `AppWidgetManager.getAppWidgetInfo` (which returns null for
  the overlay id), so High/Low Break and Pattern Agent pairs are saved on
  the right provider; `choose()` then calls the right `setPair` +
  `renderOne` + `syncPairs` as today. No `setResult` is needed for a
  `startActivity` launch. The "on the home screen" count text counts the
  overlay pair too (`widgetPairs`).

### Files
- New: `android/btmm-adr-widget/src/com/btmmhack/adrwidget/WidgetOverlay.java`,
  `WidgetOverlayService.java`, `test/WidgetOverlayJvmTest.java`.
- Edited: `ChartWidgetProvider.java` (hooks + pairs), `HlWidgetProvider.java`,
  `PatternAgentWidgetProvider.java` (hooks + startScan),
  `NewsWidgetProvider.java`, `TradePlanWidgetProvider.java`,
  `AdrStatusService.java` (keep running), `MainActivity.java`,
  `BootReceiver.java`, `ChartConfigActivity.java`, `AndroidManifest.xml`
  (service, `FOREGROUND_SERVICE_SPECIAL_USE` already there),
  `build.sh` (58 / 3.36), `Api.java` (UA 3.36).
- Server: none. Phone server stays pid 7848 unless it changes.

## Limits and failure modes
- One floating widget at a time. The card is a copy in an overlay window:
  not on the home screen, not on the lock screen. Android hides overlays
  over some system screens (permission dialogs, camera).
- 12 different pairs max: the overlay pair counts like a widget pair.
- If the overlay card's widget has no data yet, the card shows the
  widget's own empty/error card (same as on the home screen).
- Trade Plan overlay card is tall (440 dp); on a short screen it shrinks
  to the clamped height and the widget lays out for that size.
- The foreground notification (id 44) stays while the floating widget is
  on, like the AI Desk button (id 43).

## Tests and checks when built
- New `WidgetOverlayJvmTest` (pure helpers: kinds, `onFor`, tab lines,
  card sizes, pairs list, default y) + the 5 existing JVM tests
  (`AiDeskJvmTest`, `PatternJvmTest`, `DashJvmTest`, `TradePlanJvmTest`,
  `BoxJvmTest`); APK build.
- No server test needed (no server code change).
- Phone: upload the APK, tap Update; in the app open "Floating widget",
  pick kind/pair, "Show floating widget"; check the tab, tap → card, chip
  taps, tap outside / Back, drag the tab along the edge and to the other
  edge, "Hide floating widget". Not seen from Termux (no screen view).

## Build 2 (later, not asked yet)
- Two floating widgets (one per edge); the 2 table dashboards; swipe from
  the edge to pull the card out; mini-card size choice; overlay taps in
  the desk tap log.

## Build notes (2026-12-25, as built)

- The drag-back touch listener sits on the card body (`R.id.widget_root`
  inside the applied RemoteViews, fallback the applied root), not on the
  RemoteViews root: the body is clickable and consumes non-chip touches.
  A tap on the top 24 dp strip no longer opens the page (it is the drag
  strip); chips and the rest of the card keep their taps.
- `sizeDp` returns dp (the widget builders lay out in dp): Chart / HL /
  Pattern through `ChartWidgetProvider.sizeDp` (310 / 310 / 200 dp),
  News 310 dp, Trade Plan 440 dp; widths use `cardSizeDp`.
- `AdrStatusService.ensureRunning` and `MainActivity.stopLive` keep the
  30 s data service on while the overlay is on.
- Build / tests: `bash build.sh` ok; `WidgetOverlayJvmTest` (64 checks) +
  `AiDeskJvmTest`, `PatternJvmTest`, `DashJvmTest`, `TradePlanJvmTest`,
  `BoxJvmTest` pass. APK v3.36 (versionCode 58), 224,907 B, sha256
  `1d81a787770d749c5f474b372e257695ef45de887b768d0b0aba7feb450d0f8c`.
- Phone: old APK backed up as `BTMMAdrWidget.apk.bak-v335` in both
  folders, new APK copied to both (sha256 matches), installer opened
  22:11 UTC. Runtime not seen on the phone yet: `RemoteViews.apply` in
  the overlay window, chip `PendingIntent` sends from the overlay,
  focus / Back, drag feel.

## Addendum 2026-12-25 22:30 UTC — v3.37: multiple floating tabs + card fixes (from user feedback)

User feedback after testing v3.36 on the phone (~22:16 UTC): "when I tap
the widgets nothing is showing just like before with the other widgets
where just a gray box show up and then I want to be able to put multiple
chart tabs so my reason just giving me one selection".

### Multiple tabs (up to 6)
- `WidgetOverlay.MAX_SLOTS = 6`; slot i (0..5) has virtual id
  `990001 + i`. Slot 0 keeps the v3.36 keys (`ov_on`, `ov_kind`,
  `ov_side`, `ov_y`); slots 1..5 use `ov_on1`..`ov_on5` (same for kind /
  side / y). Per-slot widget settings stay keyed by slot id
  (`chart_pair_990002`, ...), so every tab has its own pair / time frame /
  chart type / toggles.
- Active slot = on + ready (pair kinds need a pair). Providers add every
  active slot of their kind (`withOverlay`), `sizeDp` maps any slot id to
  its slot's kind size, Pattern startScan adds all matching pattern
  slots, `ChartWidgetProvider.addWidgetPairs` adds the pair of every
  active chart/hl slot (+ pattern slots to the Pattern bot list).
- Service: one tab window per active slot (each docked flush left/right
  with its own saved side + y; default y = AI Desk default + 72 dp x
  (slot + 1), clamped). Tap a tab = open the card of that slot; tapping
  another tab switches the card to that slot. `deliver` carries the slot
  id; the service keeps one RemoteViews per slot. Hide a tab = its slot
  off; the service stops when no tab is left.
- MainActivity "Floating widget" card: `Tab N of 6 > tap to switch`
  (selected slot `ov_sel`), `Widget: ...`, `Pair: ...`, `Add another
  tab` (the next free slot copies the selected slot's kind and pair /
  time frame, turns it on), `Show this tab`, `Hide this tab`. A kind
  switch copies the pair to the new kind when it has none (chart -> hl
  -> pattern).
- Overlay pair watch list: all active slots' pairs (same 12-pair limit).

### Card fixes + diagnostics
- The service keeps the RemoteViews of each slot (no reset when the app
  resumes). On open, if no RemoteViews has arrived yet, the card shows a
  built-in white card "Loading <widget name> ..." (tap = refresh) instead
  of an empty dim screen.
- If `RemoteViews.apply` throws or returns a view with no children, the
  card shows a built-in card "Widget card failed to draw / <message> /
  Tap to retry" (tap = refresh) instead of nothing.
- A slot that is not ready (no pair) has no tab; if its card is asked
  for, the built-in card says "Pick a pair in the app".
- New Diag lines to the phone server (`POST /api/client-log`):
  `ov.show n=<tabs>`, `ov.rv slot=<i>`, `ov.open slot=<i> rv=<yes|no>`,
  `ov.apply slot=<i> ok kids=<n> <w>x<h>` / `ov.apply slot=<i> FAIL
  <err>`.
- Version v3.37 (versionCode 59). No server change.

### Build notes v3.37 (2026-12-25, as built)

- All addendum points built as written. APK v3.37 (versionCode 59),
  229,003 B, sha256
  `02ce926c66da997e1b8cb4012a92a7bf0ee68efcf37864c857fa3906fe816ccd`.
- Card layers: `openCard` logs `ov.open slot= rv=yes|no`; `applyCard`
  shows the built-in TextView card (white rounded, `cardW x cardH`) when
  the slot is not ready, when no RemoteViews has arrived, or when
  `RemoteViews.apply` throws / returns null / 0 children; `positionCard`
  uses the open slot's tab y. On success `ov.apply slot=<i> ok
  kids=<n> <w>x<h>`.
- `hideAll` exists as a static helper; the app hides one tab at a time
  ("Hide this tab").
- Phone: `.bak-v336` backups in both folders, copies match, installer
  opened 22:38 UTC. Runtime not seen on the phone yet: multi-tab flow,
  built-in cards, whether `RemoteViews.apply` draws the widget card.

Research UI only. Not financial advice.
