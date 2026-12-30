# AI Desk menu shows only the dim: rebuild + fallback card + diagnostics (v3.40) — design

Date: 2026-12-26 00:07 UTC
Status: built and deployed 00:12 UTC (v3.40, versionCode 62) — bug fix build

## Report

User 23:43 UTC: "the AI desk widget I mean screen overlay still shows a
black gray area again". Asked with options, the user picked: "Only a dark
see-through screen; no AI DESK / DASHBOARDS card" when tapping the AI Desk
button; and "No, not yet" to the v3.39 update (phone still on v3.38).

Evidence:
- Tap log (`kv.json` `ai_desk_taps`): since the v3.38 install (23:06:55 UTC,
  `boot` line) every AI Desk use is: `button` then `close` 1 s later, ten
  times (23:21:55, 23:22:03, 23:27:25, 23:27:28, 23:42:04, 23:42:37,
  23:42:49, 23:45:38, 23:49:30, 23:59:02). Before the install the menu
  worked: 22:53:54 `button` → 22:53:55 `cat DASHBOARDS`; 23:00:34 `button` →
  23:00:35 `hide` (the X in the category card). So the menu opens (dim is
  on screen, `menuAdded = true`, the dim tap closes it) but the category
  card is not visible.
- Bytecode diff v3.37 (`.bak-v337`) vs v3.38 (`.bak-v338`) APKs: in the AI
  Desk classes only `AiDeskService.onPage`, `AiDeskOverlay.buildDashPanel`
  and the new `AiDesk.isAppPage` differ; `openMenu`, `buildCard`,
  `positionCard`, `buildCategory`, `catRow` are identical. So the code path
  itself did not change: the menu view reuse across opens (`menuRoot` /
  `cardHolder` kept and re-added to WindowManager) is the top suspect.
- Diagnostics are blind: `Diag` MAX = 60 unique lines per app process; the
  v3.38 process reached 60 at 18:44:35 ET (23:44:35 UTC) — every Diag line
  after that is dropped (that is why `boot`, `ov.open`, `ov.apply` lines
  after 23:44:35 are missing from the log).

## Changes (v3.40, versionCode 62, app only, no server change)

1. **Diag cap**: `Diag.MAX` 60 → 300 lines per app process (same
   once-per-line dedupe).
2. **AI Desk menu, fresh window every open** (`AiDeskService`):
   - `openMenu(m)`: always create a NEW `MenuRoot` + `cardHolder` (do not
     reuse the previous menu view across opens). `closeMenu`: remove the
     window, then set `menuRoot = null; cardHolder = null; cardView = null;
     strip = null`.
   - `buildCard()` runs in try/catch(Throwable): on error show a built-in
     fallback card (TextView, white rounded, 200 dp wide, dark text:
     "AI Desk menu failed\n<message>\nTap to close"; tap = closeMenu(true))
     and Diag `desk.card FAIL <stack>`. If `cardHolder` has 0 children
     after build: fallback card "AI Desk menu is empty\nTap to close" +
     Diag `desk.card EMPTY`.
   - After `wm.addView(menuRoot, menuLp)`: `positionCard()`, and
     `cardHolder.post(() -> { positionCard(); checkLaid(); })` where
     `checkLaid()` logs `desk.laid BAD w=.. h=.. vis=.. att=.. kids=..`
     when the card is not attached / width or height 0 / not visible, and
     swaps in the fallback card when `kids == 0`.
   - Diag `desk.open <mode> kids=<n> <cw>x<ch>@<cx>,<cy> pill=<x>,<y>
     screen=<w>x<h>` once per open (mode cat/ai/dash).
   - `wm.addView` / `requestFocus` stay in try/catch with Diag
     `desk.menu FAIL <stack>`.
3. Version 62 / 3.40; `Api.USER_AGENT` `btmm-adr-widget/3.40`. No manifest
   change; no server change.

## Checks

`bash build.sh` exit 0; `aapt2` versionCode 62 / 3.40; all 6 JVM tests
pass (`AiDeskJvmTest` unchanged). APK → phone (backup `.bak-v339`, both
copies, sha, termux-open) → docs.

## Build notes v3.40 (2026-12-26, as built)

- Built as designed. APK v3.40 (versionCode 62), 237,195 B, sha256
  `ed3e052451f91be30e2000ebb9eeb5cae7fd2a72d8361706ad0b94edffeebdda`.
- `Diag.MAX` 300. `openMenu`: when a menu is already added (mode switch /
  Back) the old window is removed first; a fresh `MenuRoot` + `cardHolder`
  is created every open; `wm.addView` in own try/catch (Diag `desk.menu
  FAIL`), on failure `menuAdded=false`, `menuRoot=null`, `cardHolder=null`;
  `requestFocus` own try/catch; `positionCard()`, Diag `desk.open`, then
  `cardHolder.post` → `positionCard()` + `checkLaid()`.
- `buildCard` try/catch(Throwable): fallback card "AI Desk menu failed\n
  <msg>\nTap to close" (tap = `closeMenu(true)`), Diag `desk.card FAIL
  <stack>` / `desk.card EMPTY mode=`; `checkLaid`: Diag `desk.laid BAD w=
  h= vis= att= kids=` + `desk.laid card ...`; `positionCard` logs `desk.pos
  FAIL`; card geometry kept in `cardCx/cardCy/cardCw/cardCh` for
  `desk.open <cat|ai|dash> kids=N WxH@x,y pill=x,y screen=WxH`.
- Checks: `bash build.sh` exit 0; `aapt2` versionCode 62 / 3.40; all 6
  JVM tests pass. Phone: `.bak-v339` = old staged v3.39 APK in both
  folders; both new copies match local sha256; installer opened 00:12
  UTC. The installed app was still v3.38, so v3.40 also brings v3.39
  (free-floating card, auto-fit tabs, 1x/2x/3x size).
- Not seen on the phone yet: whether the fresh menu window brings the
  category card back; fallback + Diag lines cover the failure now.

Research UI only. Not financial advice.
