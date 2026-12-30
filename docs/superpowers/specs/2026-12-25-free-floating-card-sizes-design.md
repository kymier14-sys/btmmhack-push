# Free-floating card, edge tabs that fit the screen, 1x / 2x / 3x size (v3.39) — design

Date: 2026-12-25 23:26 UTC
Status: approved — user said "go" (v3.39 build started 23:29 UTC)

## Request

User 23:20 UTC (voice text): "so when we open the overlay it's like at a
fixed position I can't it's not floating it's that a fixed position so
that when I adjusted it goes back to the default view and it pops up also
when we add other pairs the pairs to automatically adjust themselves to
the screen size and then there should be like a 3X 2x1x scaling measure
to filter out the adjustment size as well so that will be like a floating
on con as well".

Phone log since v3.38 (18:06:55 ET = 23:06:55 UTC): `boot`; 18:14:52
`ov.dash: del slot=0 kind=hl`; 18:14:59 `ov.dash: add slot=0
kind=tradeplan`; 18:15:29 `ov.open: slot=0 rv=yes`, `ov.apply: slot=0 ok
kids=1 840x1155`; 18:16:45 `ov.dash: kind slot=0 tradeplan->chart`,
`ov.show: n=0`. The tab is now Pair Chart with no pair, so it has no tab
on the screen (dashboard row shows it; Edit > Pair brings it back).

What the code does now (v3.38) and why the card feels fixed:
- `onCardTouch` release: moved >= max(25 % card width, 120 dp) toward the
  card's edge -> closes; anything less -> **snaps back** to where the
  drag started. The card never stays where it is dropped.
- Every open places the card next to its tab (`cardSide`, `cardTabY` from
  the tab's side and y). No position is saved.
- Tabs with no saved y stack at AI Desk default + 72 dp + 72 dp x tab
  count, clamped at the bottom: many tabs pile up at the bottom.

Reading of the request:
1. The card must truly float: drag it anywhere, it stays there, and it
   remembers its spot per tab ("floating window").
2. More tabs (pairs) must arrange themselves to fit the screen edge.
3. A size scale **1x / 2x / 3x** (small / medium / large) for the card.

## Design

### 1. Free-floating card (per tab)

- Drag on the card body (after the touch slop, as now) or at once on the
  top 24 dp strip. On release the card **stays where it is dropped**,
  clamped to 8 dp side margins, `topLimit()` and the bottom inset.
  No snap-back.
- Saved per tab: `ov_cx{i}`, `ov_cy{i}` (card left / top in dp, via
  `slotKey`). Saved on release. On open: a saved spot is used (clamped
  to the current screen); with no saved spot the card opens as today
  (next to its tab, at the tab's y).
- Each tab has its own spot. Reopening a tab returns to its spot.
  Switching to another tab in the open card moves the card to that
  tab's spot (or its default).
- Close: tap the dim area, Back, or **drag the card onto its tab** and
  release (finger inside the tab rect + 20 dp). The saved spot stays, so
  reopening returns to the same place.
- A tab drag no longer moves the card (the card keeps its own spot).
- Dashboard Edit view: **Reset card position** (clears `ov_cx{i}` /
  `ov_cy{i}`; next open is next to the tab).
- `deleteSlot` also removes `ov_cx{i}`, `ov_cy{i}`, `ov_scale{i}`.

### 2. Edge tabs that fit the screen

- Tabs without a saved `ov_y{i}` ("auto" tabs) are laid out together per
  edge, in slot order. A dragged tab (saved y) keeps its y and is not
  moved by the auto layout.
- Pure helper `fitYs(n, tabH, screenH, top, bottom, density)` -> y for
  k = 0..n-1 (`fitY(k, n, ...)`):
  - first = `AiDesk.defaultY(screenH, tabH)` + 72 dp; step = 72 dp;
    hi = bottom - tabH.
  - if first + (n - 1) x step <= hi: y = first + k x step (today's stack
    while they fit).
  - else if first + (n - 1) x tabH <= hi: y = first + k x tabH (touching,
    no overlap).
  - else: y = top + (hi - top) x k / (n - 1) (even spread over the whole
    edge; n = 1 -> first clamped). More than about 12 tabs on one edge
    overlap evenly (24 tabs on one edge = 32 dp apart).
- The layout runs on every tab add / remove / edge switch (a pass in
  `syncTabs`), skipping the tab being dragged.
- Dashboard note: "Up to 24 tabs. Max 12 different pairs (server watch
  list). About 12 tabs fit on one edge."

### 3. Size 1x / 2x / 3x (per tab)

- Pref `ov_scale{i}` in {1, 2, 3}, default **2 = medium = today's size**
  (existing tabs do not change).
- Pure helpers in `WidgetOverlay.java`: `normalizeScale`, `nextScale`
  (1 -> 2 -> 3 -> 1), `scaleName` ("1x small", "2x medium", "3x large").
- Card size by scale (dp):
  - width: 1x = 260 dp, 2x = 300 dp (max 320 dp, screen - 48 dp),
    3x = 420 dp (max screen - 16 dp); minimum 160 dp.
  - height: 1x = 250 / 250 / 170 / 250 / 360 (chart / hl / pattern /
    news / trade plan); 2x = 310 / 310 / 200 / 310 / 440 (today);
    3x = 380 / 380 / 250 / 380 / 540; all clamped to the usable screen
    height as today.
  - On the phone (411 dp wide): 1x = 260 dp (63 %), 2x = 320 dp (78 %),
    3x = 395 dp (96 %).
- `WidgetOverlay.cardSizePx(kind, screenW, screenH, density, scale)` /
  `cardSizeDp(kind, screenW, screenH, density, scale)`; the 3-argument
  versions stay = scale 2. Providers' `sizeDp` uses the slot's scale
  (`WidgetOverlayService.slotScale(c, slot)`); `cardSizeDp(c, kind)`
  gains the scale; `applyCard` and the built-in cards use the scaled
  size.
- Dashboard Edit view: button **Size: 2x medium > tap to switch**
  (cycles 1x -> 2x -> 3x). After a change: `forgetSlot`, `show(slot)`,
  refresh; the card takes the new size at the same saved spot (clamped).
- MainActivity state line / help text: mention "Size: 1x small / 2x
  medium / 3x large in Edit".

### 4. Version / checks

- v3.39, versionCode 61, UA `btmm-adr-widget/3.39`. App only; no server
  change; no manifest change; no new permission.
- `WidgetOverlayJvmTest`: card sizes per scale (1x < 2x < 3x, 3x fits the
  screen), `fitY` (2 tabs, 8 tabs = today's stack, 14 tabs = even spread,
  24 tabs, n = 1), `scaleName` / `nextScale`, new keys via `slotKey`.
  Other 5 JVM tests pass. Build APK -> phone (backup `.bak-v338`, both
  copies, sha, termux-open) -> docs.

## Out of scope

- Size of the edge tab (stays 28 x 56 dp); per-kind sizes; rotating the
  card; more than 3 scale steps.

## Build notes v3.39 (2026-12-25, as built)

- All design points built ("go" 23:29 UTC). APK v3.39 (versionCode 61),
  237,195 B, sha256
  `134c4f5e6ca5d1f4487929e843bff1d79faa68149e293c62d93821f606de3ca1`.
- Card: `onCardTouch` keeps the card where it is dropped (clamped) and
  saves `ov_cx{i}` / `ov_cy{i}` (dp) on release; `cardOnTab` (tab rect +
  20 dp) closes it when let go on its tab; `positionCard` uses the saved
  spot or the tab spot; `resetCardSpot` clears it; `ACTION_SHOW`
  repositions an open card after a reset / size edit; the pair
  placeholder text now points to "Overlay widgets > Edit > Pair".
- Tabs: `fitY(k, n, screenH, unitH, top, bottom, density)` in
  `WidgetOverlay.java`; `layoutTabs()` lays out the auto tabs per edge
  in `syncTabs` and after a tab drag; dragged tabs (saved y) keep their
  y; `sameSideBefore` removed. Dragging a tab pins it (saved y), as in
  v3.38.
- Size: `normalizeScale`, `nextScale`, `scaleName`, `cardDp(kind,
  scale)`, `cardSizePx/Dp(..., scale)`; the old 3-arg versions stay =
  scale 2; `slotScale(c, slot)`, `slotCardSizeDp(c, slot)`; providers'
  `sizeDp` for a slot id uses `slotCardSizeDp`; dashboard Edit has
  "Size: 2x medium ▸ tap to switch to 3x large" and "Reset card
  position" (Diag `ov.dash scale slot= a->b`, `ov.dash reset-pos
  slot=`); list note adds "About 12 tabs fit on one edge."
- `MainActivity` help: new "FLOATING CARD POSITION, TAB FIT AND SIZE
  (v3.39)" paragraph; state line mentions "card size 1x / 2x / 3x in
  Edit".
- Checks: `bash build.sh` exit 0; `aapt2` versionCode 61 / 3.39;
  `WidgetOverlayJvmTest` (+60 checks) and the 5 other JVM tests pass.
- Phone: `.bak-v338` backups in both folders, copies match, installer
  opened 23:34 UTC. Runtime not seen on the phone yet.

Research UI only. Not financial advice.
