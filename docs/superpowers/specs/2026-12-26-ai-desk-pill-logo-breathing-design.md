# AI Desk overlay button: BTMM logo in white + slow breathing radar dot (v3.44) — design

Date: 2026-12-26 01:35 UTC
Status: built and deployed 2026-12-26 01:30 UTC (v3.43, versionCode 65), together with the bulk add design

## Request

User 01:30 UTC: "also the AI desk overlay screen button should have the btmm
logo also saying btmm desk but keep it the same theme in white icon also if
you can also put a very very very small dot encompassing the AI widget as
well I mean not the widget the overlay button like a radar or breathing
formation very very slow but smooth animation".

## What the user gets

The AI Desk floating button (the pill on the screen edge, `PillView`,
32 x 56 dp) keeps its theme and behaviour and gets a new face:

1. **Icon**: the BTMM logo (the two rising zigzag arrows with the four
   source bars, the same paths as `ic_company_logo`) drawn in **white**
   (no white badge behind it) in place of the sparkle. New white-only
   vector drawable `res/drawable/ic_desk_logo_white.xml`: the logo paths
   without the rounded badge, every stroke and fill = #FFFFFF, 78 x 68
   viewport; pasted in the pill at the top: about 21 x 18 dp, centred
   (centre x = pill centre, top about 7 dp below the pill top).
2. **Text**: two lines as before — "BTMM" (bold, 8.4 sp, white) on the
   first line where "AI" was, "Desk" (regular, 6.2 sp, #EEF0FF) below
   where "desk" was.
3. **Breathing radar dot**: one very small white dot near the top-right
   corner of the pill (centre about 8.5 dp from the right edge, 9.5 dp
   from the top, radius about 1.6 dp) with a faint ring around it that
   grows and fades like a radar ping; the dot itself breathes (alpha
   0.62 <-> 1.0). One full cycle = 6 s (very slow), redrawn every 40 ms
   (25 frames a second, smooth). Ring: radius from 1.6 dp to about 6.5 dp,
   ring alpha 90 -> 0 (0-255), stroke about 0.8 dp.
   Implementation: in `PillView.onDraw` use `SystemClock.uptimeMillis()`,
   `phase = (t % 6000) / 6000.0`; ring/dot alpha with the phase; at the
   end of `onDraw`, when the view is attached and the animation flag is on,
   `postInvalidateDelayed(40)`; `onDetachedFromWindow` clears the flag so
   no redraws run when the pill is gone.

Unchanged: the pill gradient (blue -> purple -> pink, `GRAD`), 32 x 56 dp
size, 16 dp corner radii / square edge side (`pillRadii`, `setDockSide`),
dim to alpha 0.55 after 3 s, drag on the edge, tap (menu), dock side, the
gesture exclusion rect, `contentDescription` "AI Desk button", all menu and
card code.

Battery note: the pill is a tiny view (84 x 147 px); it redraws 25 times a
second only while it is attached to the screen.

## Files

- new `res/drawable/ic_desk_logo_white.xml`
- `src/.../AiDeskOverlay.java`: `PillView` (icon via the drawable, text
  "BTMM" / "Desk", dot + ring animation); keep `spark(...)` (used by the
  menu cards).
- version: one build with both pending designs = v3.43 (versionCode 65);
  if only this one is built first = v3.43 / 65, the other one after it.
- no server change, no manifest change.

## Checks

`bash build.sh` exit 0; `aapt2` versionCode / versionName as above; all 6
JVM tests pass. APK -> phone (backup of the previous copies, both copies,
sha, termux-open) -> docs. The look cannot be checked from Termux: the user
checks the pill on the phone.

## Build notes v3.43 (2026-12-26, as built)

- APK v3.43 (versionCode 65), 245,468 B, sha256
  `c53aec23aba4586efe0779f626d687d33966d1014d5d515065fed23b5a8f1f87`.
- New `res/drawable/ic_desk_logo_white.xml`: the 9 logo paths of
  `ic_company_logo.xml` without the white badge, all #FFFFFF, 22 x 19 dp,
  viewport 78 x 68.
- `AiDeskOverlay.PillView`: loads the drawable in the constructor (try/catch:
  without it the pill still draws the text and dot); onDraw draws the logo
  21 dp wide centred at top 7 dp (height = width * 68 / 78); dot at
  (8.5 dp, 9.5 dp) radius 1.6 dp (top-left corner, the logo area there is
  empty), ring radius 1.6 -> 5.5 dp, ring alpha 90 -> 0, stroke 0.8 dp,
  dot alpha 0.62 <-> 1.0, cycle 6 s (`SystemClock.uptimeMillis() % 6000`),
  `postInvalidateDelayed(40)` while attached (`onAttachedToWindow` /
  `onDetachedFromWindow`); text "BTMM" bold 8.4 sp white at 36.5 dp and
  "Desk" 6.2 sp #EEF0FF at 45.5 dp (old positions). Gradient, radii,
  `setDockSide`, buildPill 32 x 56 dp, contentDescription and `spark(...)`
  unchanged.
- Checks: `bash build.sh` exit 0 (65 / 3.43); all 6 JVM tests pass.
- Not seen on the phone yet: the new pill look and the animation.

Research UI only. Not financial advice.
