# Overlay card: RV handed straight to the service + tap a tab to switch cards (v3.42) — design

Date: 2026-12-26 01:04 UTC
Status: built and deployed 2026-12-26 01:04 UTC (v3.42, versionCode 64)

## Report

User after v3.41 ("that was perfect for some odd reason"): "when I go to
touch another tab it cancels out that tab or like it closes that pair so it
doesn't keep the pair up to add the other pair overlay because I can't tell
if it will automatically resize the widgets or minimize them it's a fit
perfectly".

Phone log, v3.41 process (boot 19:52:50 ET = 00:52:50 UTC):
- 19:53:39 `ov.open: slot=0 rv=no` → `ov.rv: req slot=0` → drops at
  19:53:40–44 (`ov.drop: slot=0 ...` five times) — the placeholder card
  (v3.41) drags and stays. Never `ov.rv: slot=0` / `ov.apply: slot=0` in
  this process: the requested render never reached the service (no error
  Diag line: every failure path in `deliver` / `onStartCommand ACTION_RV` /
  `renderOne` is silent, e.g. a null or unparcelled RV extra).
- 19:53:45–52 `desk.open` cat / dash / ai — AI Desk cards fine.
- 19:54:08 `ov.dash: add slot=1 kind=chart` → `chart.ok990002 ... m15=-1`
  → `ov.rv: slot=1` → `ov.show: n=2`; 19:54:11 `ov.open: slot=1 rv=yes`,
  `ov.apply: slot=1 ok kids=1 840x814`, drop left edge; 19:54:13 chart data.
- 19:54:14 `ov.drop: slot=0 219,1322` = `openCard(0)` again ("ov.open:
  slot=0 rv=no" and "ov.rv: req slot=0" deduped) → placeholder card
  again.
- 19:54:20 `ov.dash: del slot=1 kind=chart`, `del slot=0 kind=chart` — the
  user deleted both tabs. No overlay tab is on now.

Findings:
1. A tab's chart card can stay on the placeholder: RV delivery from a
   provider back to the running overlay service goes provider → Intent
   (`startService ACTION_RV`, RemoteViews as an extra) → onStartCommand;
   the failure paths are silent. Hand the RV straight to the running
   service instance in the same process (main-thread post), keep the
   Intent only as fallback, and log the paths that were silent.
2. While a card is open its full-screen dim window sits above the older
   tab windows: a tap on another tab hits the dim and closes the card
   instead of opening that tab's card. Make a tap on the dim that lands on
   a tab rectangle open (switch to) that tab's card.

## Changes (v3.42, versionCode 64, app only; no manifest or server change)

1. `WidgetOverlayService`:
   - `private static volatile WidgetOverlayService inst;` set at the end of
     `onCreate` (`inst = this`), cleared in `onDestroy` (`inst = null`).
   - `static void deliver(Context c, int slot, RemoteViews rv)`: after the
     null guard, if `!running || !isSlotOn(c, slot)` → Diag `ov.rv skip
     slot=<s> run=<0|1> on=<0|1>` and return. Then `final WidgetOverlayService
     s = inst; if (s != null && s.main != null) { s.main.post(new Runnable()
     { run() { s.onRv(slot, rv); } }); return; }`; else keep the Intent path
     as now.
   - new `private void onRv(int slot, RemoteViews rv)`: the body of the
     current ACTION_RV handler: if `rv == null || slot < 0 || slot >=
     MAX_SLOTS` → Diag `ov.rv null slot=<s>` + return; `rvs.put(slot, rv)`;
     Diag `ov.rv slot=<s>`; `if (cardAdded && cardSlot == slot) { if
     (cardDragging) { rvPending = true; Diag `ov.rv pending slot=<s>`; }
     else applyCard(); }`; `syncTabs();`.
   - `onStartCommand ACTION_RV`: parse slot / rv in try/catch(Throwable t):
     Diag `ov.rv FAIL slot=<s> <stack>`; then `onRv(slot, rv)`.
2. Tap on a tab while a card is open = switch the card to that tab:
   - `CardRoot` (`private final class CardRoot extends FrameLayout`):
     remove the dim `OnClickListener` use; add fields `float rootDownX,
     rootDownY` and override `onTouchEvent(MotionEvent e)`:
     ACTION_DOWN → store raw coords, return true; ACTION_UP → `int hit =
     tabAt(e.getRawX(), e.getRawY()); if (hit >= 0) { Haptic.tick(...);
     openCard(hit); } else { Haptic.tick(...); closeCard(); } return true;`
     other actions → return true.
   - new `private int tabAt(float rawX, float rawY)`: for every entry of
     `tabs` with `t.lp != null`: if rawX in [lp.x - ex, lp.x + tabW + ex]
     and rawY in [lp.y - ex, lp.y + tabH + ex] (ex = dp(8)) return its slot
     key; else -1. (Touch on the dim outside every tab still closes the
     card, as before.)
   - `openCard`: the `cardRoot` creation block no longer sets the
     OnClickListener (cardHolder stays clickable, so touches on the card
     still go to the card / its widgets).
3. `build.sh` defaults 64 / 3.42; `Api` UA `btmm-adr-widget/3.42`.

## Checks

`bash build.sh` exit 0; `aapt2` versionCode 64 / 3.42; all 6 JVM tests
pass. APK → phone (backup `.bak-v341`, both copies, sha, termux-open) →
docs.

## Build notes v3.42 (2026-12-26, as built)

- Built as designed. APK v3.42 (versionCode 64), 241,291 B, sha256
  `593e19ef92fcf3088c64f95a70a60b9332f93fe8c41279504b86d3039725411e`.
- `WidgetOverlayService`: `inst` static (set at end of `onCreate`, cleared
  in `onDestroy`); `deliver` logs `ov.rv skip slot=<s> run=<0|1> on=<0|1>`
  when dropped, posts `s.onRv(slot, rv)` on the main thread via `inst.main`
  when available (Intent path only as fallback); `onRv` = former ACTION_RV
  body (Diag `ov.rv null slot=`, `ov.rv slot=`, `ov.rv pending slot=`);
  ACTION_RV parses in try/catch(Throwable) → Diag `ov.rv FAIL slot=` and
  calls `onRv`; `CardRoot.onTouchEvent` (DOWN stores raw coords; UP →
  `tabAt` → `openCard(hit)` or `closeCard()`) with `tabAt` (tab rect + 8
  dp); `openCard` no longer sets a dim OnClickListener on `cardRoot`
  (`cardHolder` stays clickable).
- `build.sh` 64 / 3.42; `Api` UA `btmm-adr-widget/3.42`. No manifest or
  server change.
- Checks: `bash build.sh` exit 0; `aapt2` versionCode 64 / 3.42; all 6 JVM
  tests pass. Phone: `.bak-v341` in both folders; both new copies match
  local sha256; `termux-open` installer opened 01:04 UTC. No overlay tab
  is on at deploy time (user deleted slot 1 and slot 0 at 19:54:20 ET).
- Not seen on the phone yet: `ov.rv slot=0` → `ov.apply slot=0 ok ...`
  right after opening a tab whose card had no RV, and a tab tap on the
  dim switching the card.

Research UI only. Not financial advice.
