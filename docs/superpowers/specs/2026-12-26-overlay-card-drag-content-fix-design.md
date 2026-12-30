# Floating card: drag stays where dropped, card content after an update (v3.41) — design

Date: 2026-12-26 00:52 UTC
Status: built and deployed 2026-12-26 00:49 UTC (v3.41, versionCode 63)

## Report

User: "here's a video of what I'm talking about when I drag it and it doesn't
stay anywhere" + YouTube short (title "December 25, 2026", channel BTMM).
The thumbnail shows the chat with the v3.39 message, the right-edge tabs
(NSDQ H1, XAU H1, AI desk, WTI M1) and the WTI Crude Oil chart card docked
at the right edge. So the video itself is from v3.38 (docked card, no
floating card; v3.39 was not installed then — no `boot` line between
18:06:55 ET and 19:23:50 ET).

Phone state, v3.40 (boot 19:23:50 ET = 00:23:50 UTC), server log:
- `19:37:51 ET client desk.open: cat kids=1 525x416@450,849 pill=996,849
  screen=1080x2340` — the AI Desk menu card is back (v3.40 fix works).
- `19:37:53 ET client ov.open: slot=0 rv=no` — then nothing: no `ov.apply`,
  no new `chart.ok990001` (by 00:45 UTC).

Findings:
1. At boot the slot widget RemoteViews was built before the overlay service
   was running (`chart.ok990001` logged just before `ov.show: n=1`), so
   `deliver` dropped it (`running` false). The service has no RV for slot 0.
   Opening the card shows the built placeholder ("Loading Pair Chart ... /
   Tap to refresh"). Its tap runs `AdrStatusService.requestRefresh` →
   `ChartWidgetProvider.renderAll` → the slot's signature `LAST_SIG` is
   unchanged (boot render set it) → skipped → no RV is ever delivered.
   The placeholder also has no drag touch listener, so it cannot be dragged.
2. A RemoteViews update that arrives during a drag calls `applyCard` →
   `cardHolder.removeAllViews()`; removing the touch-target view cancels
   the drag (ACTION_CANCEL, no save) and `positionCard()` puts the card back
   at its old spot/default.
3. ACTION_CANCEL during a drag kept the dragged margins but did not save
   them; the next `positionCard()` snapped the card back.
4. No Diag line for a drop, so the log cannot show where the card went.

## Changes (v3.41, versionCode 63, app only; no manifest or server change)

1. `WidgetOverlayService.requestSlotRender(Context c, int slot)` (static):
   force one slot's widget card to rebuild now and reach the overlay:
   chart / hl / pattern → `XxxWidgetProvider.renderOne(c, slotId(slot))`
   (force = true); news → `NewsWidgetProvider.renderAll(c)`; tradeplan →
   `TradePlanWidgetProvider.renderAll(c)`; catch → Diag `ov.rv req FAIL
   slot=<s> <stack>`.
2. `openCard(slot)`: when the open slot has no RV (`rvs.get(slot) == null`),
   in both branches (card newly added, and card already open / switched to
   this slot): Diag `ov.rv req slot=<s>` + `requestSlotRender(this, slot)`.
3. `showBuiltCard(text, tapRefresh)`: the built TextView gets the drag
   listener too (`tv.setOnTouchListener(... onCardTouch(bv, e))`), keeping
   the tapRefresh OnClickListener; the tapRefresh action also calls
   `requestSlotRender` for the open slot when the service has no RV for it.
4. Drag deferral: new field `boolean rvPending`. ACTION_RV: store the RV as
   now; `if (cardAdded && cardSlot == slot) { if (cardDragging) { rvPending =
   true; Diag.log(this, "ov.rv", "pending slot=" + slot); } else
   applyCard(); }`. In `onCardTouch`, when a drag ends (UP not on the tab,
   or CANCEL): `if (rvPending) { rvPending = false; if (cardAdded)
   applyCard(); }` (after the spot is saved). `closeCard()` sets rvPending =
   false.
5. `onCardTouch` ACTION_CANCEL with cardDragging: save the spot like a drop
   (no `cardOnTab` close, no haptic); Diag `ov.drop cancel slot=<s>
   <x>,<y>`. ACTION_UP drop (not on tab): after saveCardSpot Diag `ov.drop
   slot=<s> <x>,<y> dp=<dx>,<dy>` (px and dp of the saved spot).
6. `build.sh` defaults 63 / 3.41; `Api` UA `btmm-adr-widget/3.41`.

## Checks

`bash build.sh` exit 0; `aapt2` versionCode 63 / 3.41; all 6 JVM tests
pass. APK → phone (backup `.bak-v340`, both copies, sha, termux-open) →
docs.

## Build notes v3.41 (2026-12-26, as built)

- Built as designed. APK v3.41 (versionCode 63), 237,195 B, sha256
  `80274da44d467fd20dc29f1ebcc4c4bb04a2fe544b81acfd8519f80de12448cc`.
- `WidgetOverlayService`: `rvPending` field; `requestSlotRender(Context,
  int)` (chart/hl/pattern `renderOne`, news/tradeplan `renderAll`, Diag
  `ov.rv req FAIL`); `openCard` both branches: `rvs.get(slot) == null` →
  Diag `ov.rv req slot=<s>` + `requestSlotRender`; `showBuiltCard`: `tv`
  gets `onCardTouch`, tapRefresh also forces `requestSlotRender` when no
  RV; ACTION_RV during a drag → `rvPending = true` + Diag `ov.rv pending
  slot=<s>`; `closeCard` clears `rvPending`; `onCardTouch`: CANCEL during
  drag → `saveCardSpot` + Diag `ov.drop cancel slot=<s> <x>,<y>`; UP drop →
  Diag `ov.drop slot=<s> <x>,<y> dp=<dx>,<dy>`; pending RV applied after
  the drag ends.
- `build.sh` 63 / 3.41; `Api` UA `btmm-adr-widget/3.41`. No manifest or
  server change.
- Checks: `bash build.sh` exit 0; `aapt2` versionCode 63 / 3.41; all 6 JVM
  tests pass. Phone: `.bak-v340` in both folders (old copies); both new
  copies match local sha256; `termux-open` installer opened 00:49 UTC.
- Not seen on the phone yet: the drag stays where dropped, the card fills
  with its widget after opening (`ov.rv req` → `ov.rv` → `ov.apply`), and
  a drop logs `ov.drop slot=0 ...`.

Research UI only. Not financial advice.
