# Overlay widgets: bulk add (v3.43) — design

Date: 2026-12-26 01:20 UTC
Status: built and deployed 2026-12-26 01:30 UTC (v3.43, versionCode 65)

## Request

User 01:15 UTC: "adding one tab 1x1 is troublesome so there should be like a
bulk order selection when you tap a pair select a pair type of pair and
click done it will add those tabs to the side of the phone".

Phone log on v3.42 (installed ~01:04 UTC): tabs added one at a time
(`ov.dash: add slot=1 kind=chart` 01:10:41 UTC, `add slot=2 kind=chart`
01:12:45 UTC), cards open with data (`ov.open: slot=1 rv=yes`, `ov.apply:
slot=1 ok kids=1 840x814`), drags logged (`ov.drop: slot=0/1/2 ...`), and
the user deleted all 3 tabs at 01:15:51–52 UTC (`del slot=0/2/1`).
So v3.42 runs; the open request is to add many tabs in one go.

## What the user gets (v3.43, app only, versionCode 65)

Dashboard (Overlay widgets) > **＋ Add widget** > tap a pair type
(Pair Chart / High/Low Break / Pattern Agent) opens the new **Bulk add**
view with that type selected. News Releases and Trade Plan stay one tap =
one tab (they have no pair).

Bulk add view, top to bottom:
1. Title "Bulk add tabs" · sub "Pick the type, tap the pairs, tap Done".
2. **Type**: 3 buttons — Pair Chart, High/Low Break, Pattern Agent; the
   selected one is marked "✓" and highlighted (same style as Edit). A tap
   changes the type of all tabs that will be added.
3. **Pair list**: the same groups and rows as the pair picker
   (`ChartData.watchlistGroups()` first, then the saved catalog after
   `Api.fetchCatalog`, as in ChartConfigActivity). Row = short name +
   display name; a tap selects / deselects it ("✓" + highlighted row).
   A pair that would exceed the 12-pair watch-list limit cannot be
   selected ("12 pairs max" line, as in the picker).
4. **Status line**: "N selected · M tabs free · K of 12 pairs in the watch
   list".
5. **Done — add N tabs** (primary; with N = 0 it says "Select at least one
   pair" and does nothing) and **‹ Back** (drops the selection).

On Done:
- The selected pairs are taken in list order. Each one gets the next free
  slot (`nextFreeSlot`, max 24 slots): kind = the selected type; pair set
  for that slot id (`ChartWidgetProvider.setPair` / `HlWidgetProvider.setPair`
  / `PatternAgentWidgetProvider.setPair`); default time frame when the
  slot has none (Pair Chart H1, High/Low Break H1, Pattern Agent M15);
  edge = `lastTabSide` (right edge when no tab is on, else the edge of the
  last active tab, same as a single add); no saved tab y (auto-fit along
  the edge); no saved card spot; size default 2x; on = true; `forgetSlot`.
- A pair already in the watch list (another tab uses it) does not use a
  new watch-list place; a new pair is only added while fewer than 12
  different pairs are in the watch list.
- Pairs that do not fit (no free slot, or the 12-pair limit) are skipped;
  the rest are added and the toast says how many were added / skipped.
- Once after the loop: `ChartWidgetProvider.syncPairs`, overlay permission
  check (missing: toast + open the permission screen; the tabs are saved
  and appear after granting), `askNotifications`,
  `AdrStatusService.ensureRunning`, `WidgetOverlayService.show(this, slot)`
  for each new slot, `AdrStatusService.requestRefresh`.
- Back to the list view; toast "N tabs added on the right edge" (or the
  edge name). The new tabs appear on the edge through the existing
  `syncTabs` / `fitY` auto-fit; existing tabs, cards, spots and sizes do
  not change.
- Diag: `ov.dash: bulk kind=<kind> added=<n> skipped=<m> slots=<a,b,c>`
  plus the existing per-slot `ov.show` / `ov.apply` / `ov.rv` lines.

Edit tab > Pair keeps the single pair picker (ChartConfigActivity).
No change to the single pair picker, the tab/card code, the server or the
manifest.

## Planner helper (JVM-testable)

`WidgetOverlay.bulkPlan(List<String> selected, int freeSlots, List<String>
watchList, int maxPairs)` → returns a small result: the e8 list to add (in
order), and how many were skipped for no free slot / for the pair limit.
Pure Java (no Android types), covered in `WidgetOverlayJvmTest`:
- skips pairs beyond `freeSlots`;
- a pair already in `watchList` does not count against `maxPairs`;
- a new pair is skipped once the watch list reaches `maxPairs`;
- order is kept.

## Checks

`bash build.sh` exit 0; `aapt2` versionCode 65 / 3.43; all 6 JVM tests
pass (WidgetOverlayJvmTest with the new bulkPlan cases). APK → phone
(backup `.bak-v342`, both copies, sha, termux-open) → docs.

## Build notes v3.43 (2026-12-26, as built)

- APK v3.43 (versionCode 65), 245,468 B, sha256
  `c53aec23aba4586efe0779f626d687d33966d1014d5d515065fed23b5a8f1f87`;
  built together with the AI Desk button look design (same build).
- `WidgetOverlay.BulkPlan` + `bulkPlan(...)` as designed (slot limit first,
  then the 12-pair watch-list limit; a pair already in the watch list uses
  no new place; duplicates added once; null / empty ignored).
- `OverlayDashboardActivity`: `MODE_BULK`; pair-kind taps in Add open the
  Bulk add view with that kind selected; 3 type buttons with ✓ on the
  selected type; status line "N selected · M tabs free · K of 12 pairs in
  the watch list"; pair rows from `watchlistGroups()` then the fetched
  catalog (`chart_config_row`, selected row = ✓ prefix + highlighted name);
  `bulkTap` selects / deselects and blocks a new pair over the 12-pair
  limit; `bulkDone` runs `bulkPlan`, per pair: next free slot, old slot
  keys cleared, pair + default time frame (Chart H1, HL H1, Pattern M15 via
  `PatternAgentWidgetProvider.setTf(id, PatternData.TF_DEFAULT)`), kind /
  side (`lastTabSide`) / on, `forgetSlot`, Diag `ov.dash: add slot=<s>
  kind=<k>`; then Diag `ov.dash: bulk kind=<k> added=<n> skipped=<m>
  slots=a,b,c`, `syncPairs`, permission check (tabs saved + permission
  screen), `askNotifications`, `ensureRunning`, `show` per new slot,
  `requestRefresh`, back to the list with the toast "N tabs added on the
  <edge> edge · M skipped"; news / trade plan unchanged (one tap).
- `test/WidgetOverlayJvmTest.java`: bulkPlan cases added (order, slot limit,
  zero / negative slots, existing pair at the limit, pair limit, full watch
  list, duplicate, null / empty, null watch list / selection, mixed limits).
- Checks: `bash build.sh` exit 0 (65 / 3.43); all 6 JVM tests pass.
- Not seen on the phone yet: the Bulk add screen and the added tabs.

Research UI only. Not financial advice.
