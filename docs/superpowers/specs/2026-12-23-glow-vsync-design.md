# Widget glow at the screen frame rate (60-120 Hz) — design

Date: 2026-12-23
Status: approved — built 2026-12-23 22:00 UTC (app v3.4, versionCode 25), APK copied to the phone

## Intent

The user wants the glow outline animation around the home screen widgets to
be super smooth: 60 to 120 frames per second.

## Limit (read this first)

A home screen widget has no views of its own. The app can only change a
widget with an `updateAppWidget` call: the launcher gets the new frame and
draws it on its own main thread. No widget can force 60 or 120 fps; the
launcher draws the frames it can apply in time.

Today the app sends a frame 8 times a second (every 125 ms), and each frame
re-sends the whole widget (layout actions, chart bitmaps, text).

What this change does: drive the frames from the screen refresh rate (60 Hz
on a 60 Hz screen, 120 Hz when the screen runs at 120 Hz) and make each frame
very cheap, so the launcher can apply as many frames as possible. The comet
position stays a function of time, so the speed never changes, even when the
launcher drops a frame.

## Glow engine (`Glow.java`, `AdrStatusService.java`)

1. Frame timer at the screen period: read the display refresh rate (clamp
   30-120 Hz, default 60). Frame period = 1000 / Hz ms (16.67 ms at 60 Hz,
   8.33 ms at 120 Hz). Re-read the rate every 2 s and reschedule the timer
   when it changes. Uses `ScheduledExecutorService.scheduleAtFixedRate` on
   the glow thread (the worker thread, not the main thread). No frames while
   the screen is off.
2. Continuous phase: the comet position comes from `elapsedRealtimeNanos()`
   (`u = (t % lap) / lap`; blue lap 8750 ms, orange lap 11250 ms, unchanged).
   No more frame-index steps (70 / 90 steps per lap are removed).
3. Cheap frames:
   - the static layer (soft halo band + thin edge line) is drawn once per
     bitmap size and cached; each frame copies it and draws only the two
     comets;
   - comet dots: pre-rendered soft sprites (one per logo color, one white
     core), drawn with ADD xfermode; no `BlurMaskFilter` per dot;
   - two bitmaps per size, used alternately.
4. Light update per frame: a small RemoteViews with only
   `setImageViewBitmap(R.id.w_glow, bmp)` for the same layout id. The
   launcher re-applies only the glow ImageView (no chart bitmaps, text or
   other actions are re-sent). The full widget RemoteViews is re-sent every
   1 s, on `attach` (provider update) and when the screen turns on, so the
   copy the launcher keeps stays complete.
5. Stats for the app screen: `Glow.statusText()` gives the target rate and
   the measured frames sent per second ("target 120 Hz · sent 119 fps",
   "off" when the service is not running).

## What stays the same

- Look: the two logo-color comets (blue clockwise, orange counterclockwise),
  sizes, lap times, halo and edge; full cards and mini cards.
- Frames only while the screen is on and a widget is on the home screen.
- Widget providers keep calling `Glow.attach(...)` with the same signature.
- No server change, no web page change.

## App

- v3.4, versionCode 25; `Api.USER_AGENT = btmm-adr-widget/3.4`;
  `build.sh` defaults 25 / 3.4.
- `MainActivity`: the service line adds the glow status ("Glow: target
  120 Hz · sent 119 fps"); the help text notes the glow runs at the screen
  frame rate and may use more battery.
- `ChartWidgetProvider` and the other providers: no change.

## Risks

- Drawn frame rate is the launcher's choice; the app offers 60-120 frames
  per second. On a launcher that applies fewer updates, the motion stays
  time-true but steps are visible.
- 60-120 updates per second for each widget costs CPU and battery; the
  phone may get warm on the home screen.

## Checks

- `node --check` not needed (Android only). APK build (`build.sh`), badging
  (versionCode 25 / 3.4), apksigner verify, copy to the phone, live check of
  the app screen text by the user.
- Not possible here: the glow on the phone screen (the APK build VM has no
  launcher), the drawn frame rate. The user checks on the phone and reads
  the "Glow: target ... Hz · sent ... fps" line in the app.

## Non-goals

- No overlay window, no "display over other apps" permission, no
  accessibility or usage-access tricks.
- No change to the glow look or lap times.
