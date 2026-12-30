# OFF / ON kill-switch home screen widget — design (TODO item 14)

Status: spec written 2026-12-26 09:40 UTC; user said go; **built and deployed
on the phone 2026-12-26 09:56 UTC** (see section 9 for the build and deploy
log).

Preview drawing: `shots/preview_kill_switch_widget_options.png` (generator
`btmm_desk/tools/mock_kill_switch_options.py`). Research UI only: this app
places no orders and cannot close or open trades. Not financial advice.

## 1. Request and picks

Request (2026-12-25 ~19:00 UTC): "a off button widget to kill everything and
then another button next to the off button to push everything back on".
Reference product: "Close All Positions Pro" (MT5 utility; dark trade control
panel with HALT EAs / RESUME EAs buttons), copy of its screenshot in
`shots/ref_close_all_positions_pro.png`.

Picks (2026-12-26 ~09:15 UTC):

| Point | Pick |
| --- | --- |
| Look | **B — white status card** (4×2, 250×132 dp): badge + "Everything ON / OFF", 3 status rows (ALERTS, PATTERN AUTOS, LOCAL AI), two buttons OFF (red) / ON (green). |
| ON behaviour | **Put back what was on before OFF** (alert switch mix and legacy alerts_off from a snapshot). Pattern settings are never changed, so nothing to restore there. |
| OFF confirm | **Two taps on the widget**: first OFF tap shows "Tap OFF again to stop" for 5 s; a second OFF tap inside 5 s turns OFF. ON is one tap. |
| OFF list | Draft list **plus** pause the AI Desk 2-minute line and the weekly coach review. |
| Manual taps while OFF | **Blocked too** (ANALYZE, ASK, "Scan enabled now", Replay, manual Asia report): no AI call at all until ON. |
| Where | **Home screen widget only** (no app button, no web page button; only the widget can change the state). |

## 2. What OFF does and does not do

OFF (one shared state on the phone server):

1. **Phone alerts OFF:** KV `alerts_switches` = `{week:false, month:false, asia:false}`
   and legacy KV `alerts_off` = `{off:true, at:now}`. The 2-minute check keeps
   running (prices, levels, states update); new alerts are still saved with
   `muted:true`; the phone alert client (`termux-client.mjs`) stays silent.
2. **Pattern Agent:** automatic scans pause, slow local auto does not start,
   the weekly coach review does not run (and the tick does not grade scans while
   OFF), "Scan enabled now", ANALYZE and Replay are blocked.
3. **AI Desk:** the 2-minute line does not run; ASK (text or chart) is blocked.
   Tap logging (`/api/desk/tap`) keeps working: it is not AI work.
4. **Asia report AI job** (03:30 ET, writes the AI rows / rule fallback):
   paused while OFF. If it is still due when ON comes back (same local day), it
   runs on the next tick. The end-of-day Asia grade is rule math only and keeps
   running.
5. **Local model job:** a local job that is running now stops (llama-server is
   stopped with SIGTERM; the in-flight model call fails and the job ends). No
   local job starts while OFF (`runLocalJob` refuses).
6. **Nothing is deleted:** widgets, pairs, scans, trades, journal, Pattern
   settings (side, time frames, local filter, AI mode, slow local auto),
   alerts list and state stay as they are.

ON: restore the alert switches and `alerts_off` from the snapshot taken at OFF;
clear the kill state. Pattern settings were not changed, so the bot, the desk
and the weekly review run again on the next tick (or your tap). If the snapshot
is missing or bad, ON sets all three alert switches ON and `alerts_off`
`{off:false, at:0}`.

Limits:

- BTMMHACK has no trade API (E8 API is read-only here), so OFF cannot close or
  open trades. It stops this app's alerts and AI work only.
- Only loopback widgets can change the state: the home screen widget posts to
  the phone server from the same phone (`x-btmm-local: 1`). The pages do not
  get an OFF / ON button (home screen widget only).

## 3. Phone server design

Shared code runs on the phone (`alerts/phone_server.mjs` runs `worker.mjs` and
the other modules). All KV keys are JSON strings in `kv.json`.

### 3.1 New module `alerts/kill_switch.mjs` (no imports of other project modules)

```
KILL_KEY = "kill_switch"
KILL_MSG = "Kill switch is OFF: turn it ON on the home screen widget."
```

KV doc:
```
{ v: 1, off: true|false, at: <ts turned OFF, 0 when ON>,
  onAt: <ts last turned ON, 0 never>,
  snapshot: { switches: { week, month, asia }, alertsOff: { off, at } } | null }
```

- `readKillSwitch(env)` → normalized doc (`off:false, at:0, onAt:0, snapshot:null`
  when the key is missing or bad; never throws, also safe when `env.ALERTS` is
  missing).
- `setKillSwitch(env, now, off, opts)` → `{ ok:true, changed:bool, doc }`.
  - OFF when already OFF, or ON when already ON: `changed:false`, no writes
    (the first snapshot is kept).
  - OFF: read the effective current alert switches (`alerts_switches` KV:
    missing field = true; no key = legacy `alerts_off.off` ? all false : all
    true) and the current `alerts_off` doc; write the kill doc FIRST (off:true,
    at:now, snapshot), then `alerts_switches` all false, then `alerts_off`
    `{off:true, at:now}`. Then call `opts.stopLocalServer()` (optional; worker
    passes `stopLocalServer` from `local_ai.mjs`) to stop a running local job;
    an error there never fails OFF.
  - ON: read the snapshot (`switches`, `alertsOff`; fallback all on /
    `{off:false, at:0}`), write `alerts_switches` and `alerts_off` back FIRST,
    then the kill doc `{off:false, at:0, onAt:now, snapshot:null}`.
  - `opts.log(text)` for one log line (see 3.5).
- `killStateView(env, now, opts)` → the read-only view used by the API and the
  widget:
  ```
  { ok:true, v:1, now,
    off, at, onAt,
    alerts: { week, month, asia, on: 0..3 },
    pattern: { pairs, aiMode, localAuto,
               auto: pairs > 0 && (aiMode !== "local" || localAuto === true),
               paused: off },
    local: { busy: opts.localBusy === true } }
  ```
  (`localBusy` comes from `localJobBusy()` in `local_ai.mjs`; the view never
  imports other modules.)

### 3.2 `alerts/worker.mjs`

- Imports `readKillSwitch`, `setKillSwitch`, `killStateView` from
  `./kill_switch.mjs` and `stopLocalServer` from `./local_ai.mjs`.
- `GET /api/kill-switch` → 200 `killStateView(env, now, { localBusy: localJobBusy() })`.
  Read-only, public like `/api/status`.
- `POST /api/kill-switch` body `{ off: true | false }`:
  - auth: `x-btmm-local: 1` only (phone server sets it for loopback and strips
    any incoming value). Otherwise 403 `{ok:false, error:"Forbidden: only the
    home screen widget on this phone can change the kill switch."}`.
  - bad body → 400 `{ok:false, error:"Bad request: send { off: true } or { off: false }."}`.
  - ok → `setKillSwitch(env, now, off, { stopLocalServer, log })` then 200
    `{ ok:true, changed, ...killStateView(...) }`.
- `GET /api/status`: add `killOff` and `killAt` (from `readKillSwitch`).
  `alertsOff` / `alertsOffAt` stay as they are (they show OFF through the
  existing switch logic).
- `POST /api/alert-switches` and `POST /api/alerts-off`: when kill is OFF →
  409 `{ok:false, error: KILL_MSG}` (no write). The snapshot stays valid.
- `POST /api/asia-report/run` (manual report): goes through the `runAsiaReport`
  gate (3.3) → 422 with the error text.

### 3.3 Gates (no AI call at all while OFF)

| Module | Function / route | While OFF |
| --- | --- | --- |
| `pattern_agent.mjs` | `patternBotPass` (covers auto scans, slow local auto, "Scan enabled now", quota probe) | `{ ok:true, skipped:true, reason:"kill switch OFF", scans:0, skippedScans:0, failed:0, filtered:0, due:0 }` |
| | `maybePatternReview` | `{ ok:true, skipped:true, reason:"kill switch OFF", changed:0, graded:0, newGraded:0 }` (no grading, no weekly review) |
| | `runPatternReview` | `{ ok:false, error:"kill switch is OFF: AI work is paused" }` |
| | `runPatternAgent` (covers every scan path) | `{ ok:false, status:409, error: KILL_MSG }` |
| | `runPatternScan` | same 409 guard |
| | `runPatternReplay` | same 409 guard |
| | `patternBotState` | adds `kill: { off, at, onAt }` to `/api/pattern/bot` |
| `phone_server.mjs` | route `/api/pattern/analyze` | 409 `{ok:false, error: KILL_MSG}` before the lock / budget logic (no hourly budget used) |
| | route `/api/pattern/run` | 409 `{ok:false, error: KILL_MSG}` |
| | `maybeAsiaReport` | `{ ok:true, skipped:true, reason:"kill switch OFF" }` (no retry counter change, not marked done) |
| `asia_report.mjs` | `runAsiaReport` | `{ ok:false, err:"kill switch is OFF: AI work is paused" }` |
| `ai_desk.mjs` | `maybeDeskTick` | `{ ok:true, skipped:true, reason:"kill switch OFF" }` |
| | `deskAsk` | `{ ok:false, status:409, error: KILL_MSG }` (after the body / q checks, before the busy and day limits) |
| | `deskState` | adds `kill: { off, at }` to `/api/desk/state` |
| `local_ai.mjs` | `runLocalJob` | `{ ok:false, error:"kill switch is OFF: AI work is paused" }` at the start and again right before the model call (finally still stops llama-server); new export `localJobBusy()` |

The gates read `readKillSwitch(env)` at call time, so ON takes effect on the
next tick or tap without a server restart. Existing tests (no `kill_switch`
key) keep the old behaviour.

### 3.4 Web pages (small changes)

- `/pattern`: when `V.kill.off` → warn banner "Kill switch is OFF: scans,
  ANALYZE, replay and the weekly review are paused. Turn it ON on the home
  screen widget." (first banner priority); `runBtn` and `replayBtn` disabled.
  Settings and the trade journal stay editable. Server returns 409 anyway.
- `/desk`: when state `kill.off` → warn banner "Kill switch is OFF: the desk
  and all AI work are paused. Turn it ON on the home screen widget."; `sendEl`,
  `chipChart`, `chipChanged`, `qEl` disabled. Server returns 409 anyway.
- `/` (High Low): when `V.killOff` → the 3 switch cards are disabled and the
  caption switches to "Kill switch is OFF (home screen widget)". The existing
  error text still shows the server 409 message if a switch is tapped.
- No OFF / ON button on any page (home screen widget only). No other page
  changes. Other widgets: High Low switch cards show OFF (existing payload), a
  Pattern widget ANALYZE tap shows the 409 error in the existing amber error
  line, an AI Desk ASK shows the 409 error text; no layout change.

### 3.5 Log lines

- `kill switch: OFF (alerts 3/3 -> 0/3, snapshot saved, local job stopped)` or
  `... local job none` / `... stop error: <msg>`
- `kill switch: ON (alerts restored 2/3)`
- `kill switch: already OFF` / `already ON` are not logged (no change).

## 4. Android widget — Option B (app v3.44, versionCode 66)

Base card 4×2, 250×132 dp, white card like the mockup; resizable, text scales
with `sc = clamp(min(wDp / 250, hDp / 132), 0.78, 1.6)` (like the Dash widget).
No configuration activity, no pair picker; home screen widget only.

### 4.1 Files

New:

- `src/com/btmmhack/adrwidget/KillSwitch.java` — pure helpers (no android
  imports; `org.json` only), used by the provider and `KillSwitchJvmTest`:
  - `ARM_MS = 5000`.
  - `compact(JSONObject reply)` → compact payload `{v, off, at, onAt,
    alertsOn, patternAuto, patternPaused, localBusy, now}`; keeps the fields
    the card needs.
  - `Model fromPayload(String raw)` (null on bad JSON); fields: `off, at,
    alertsOn, patternAuto, localBusy, hasData`.
  - `Texts texts(Model m, long armedUntilMs, long nowMs, String tapErr)`:
    - pill: `ON` / `OFF` (or `…` when no data);
    - title: `Everything ON` / `Everything OFF` (`Loading…` when no data);
    - sub: armed (`nowMs < armedUntilMs`) → `Tap OFF again to stop`; else tapErr
      fresh (stored time < 15 s) → `Could not switch: tap again`; else OFF →
      `OFF since HH:mm ET · tap ON`; else ON → `Alerts + Pattern scans running`;
      no data → `Connecting to the phone server…`;
    - rows: ALERTS (`OFF` red when off or 0 on; `3/3 ON` green; `n/3 ON` green
      when 1-2), PATTERN AUTOS (`PAUSED` red when off; `ON` green when
      `patternAuto`; else `OFF` grey), LOCAL AI (`stopped` red when off;
      `running` green when busy; else `idle` grey);
    - `offActive` (OFF button ring + check when off), `onActive`;
    - colors: green `#1C9C56` / text `#127A43`, red `#D3323C` / text `#BA2632`,
      ink `#0F1B2D`, grey `#5B6B80`.
  - `String tapOff(long nowMs, long armedUntilMs)` → `"fire"` when `armedUntilMs
    > nowMs && armedUntilMs - nowMs <= ARM_MS`, else `"arm"`.
  - `String etHm(long epochSec)` → `HH:mm` in America/New_York (same as
    `AiDesk.etHm`).
  - `float scale(int wDp, int hDp)`, `float sp(float base, float sc)`.
- `src/com/btmmhack/adrwidget/KillSwitchWidgetProvider.java` — the widget.
- `res/layout/widget_kill_switch.xml` — RemoteViews layout (only allowed
  classes: LinearLayout, FrameLayout, TextView, ImageView):
  - root `kill_root` (FrameLayout, `@drawable/kill_card_bg`, padding 8dp);
  - header row: `k_logo` (ImageView, `kill_logo_bg`, `ic_power_white`),
    `k_head` "KILL SWITCH" (bold 8.2sp ink), `k_state` pill ("ON"/"OFF", bold
    7.4sp, bg `kill_pill_on` / `kill_pill_off`);
  - status block: `k_badge` (ImageView 29dp round, bg `kill_badge_on` /
    `kill_badge_off`, icon `ic_power_green` / `ic_power_red`), `k_big` ("Everything
    ON/OFF", 11sp bold, color green/red), `k_sub` (6.7sp grey);
  - panel (`@drawable/kill_panel_bg`, 3 equal columns, 2 thin LinearLayout
    separators): labels `k_l_alerts` "ALERTS", `k_l_pattern` "PATTERN AUTOS",
    `k_l_local` "LOCAL AI" (5.7sp bold grey) + values `k_v_alerts`,
    `k_v_pattern`, `k_v_local` (7.4sp bold);
  - buttons row: `k_off` (LinearLayout, `kill_btn_red` / `kill_btn_red_ring`)
    with `k_off_chk` (ImageView `ic_check_white`, visible only when active),
    `k_off_ic` (`ic_power_white`) and `k_off_tx` "OFF" (bold 11.6sp white);
    `k_on` (same with `kill_btn_green` / `kill_btn_green_ring`, `k_on_chk`,
    `k_on_ic`, `k_on_tx` "ON").
- Drawables: `kill_card_bg.xml` (white, 1dp `#D8E1ED` stroke, 16dp radius),
  `kill_panel_bg.xml` (`#F5F8FC`, 0.8dp `#DDE6F1`, 8dp), `kill_pill_on.xml`
  (`#E2F5EB` pill), `kill_pill_off.xml` (`#FCE6E9` pill), `kill_badge_on.xml` /
  `kill_badge_off.xml` (oval soft fill + 1.5dp stroke), `kill_logo_bg.xml`
  (`#2E7BD6`, 4.4dp), `kill_btn_red.xml` / `kill_btn_green.xml` (layer-list:
  1.2dp darker bottom edge + 9dp rounded fill), `kill_btn_red_ring.xml` /
  `kill_btn_green_ring.xml` (same + 1.4dp white inset stroke), vectors
  `ic_power_white.xml`, `ic_power_green.xml`, `ic_power_red.xml`,
  `ic_check_white.xml`.
- `res/xml/kill_switch_widget_info.xml`: description `@string/kill_widget_desc`,
  initialLayout + previewLayout `@layout/widget_kill_switch`, minWidth 250dp,
  minHeight 132dp, minResizeWidth 200dp, minResizeHeight 110dp,
  targetCellWidth 4, targetCellHeight 2, resizeMode horizontal|vertical,
  updatePeriodMillis 1800000, widgetCategory home_screen. No `configure`.
- `test/KillSwitchJvmTest.java` — JVM test (see 5.2).
- Manifest receiver `.KillSwitchWidgetProvider` (exported, label
  `@string/kill_widget_label`, APPWIDGET_UPDATE, meta-data
  `@xml/kill_switch_widget_info`).
- Strings: `kill_widget_label` = "Kill Switch"; `kill_widget_desc` = "Two
  buttons: OFF stops phone alerts and AI work (Pattern Agent scans, AI Desk
  lines, local model jobs); ON puts back what was on before OFF. One shared
  state on the phone server. Research only, no orders."

### 4.2 Provider flows (`KillSwitchWidgetProvider`)

Actions: `KILL_ON` (`com.btmmhack.adrwidget.KILL_ON`), `KILL_OFF`
(`...KILL_OFF`), `KILL_ARM_EXPIRED` (`...KILL_ARM_EXPIRED`), `KILL_REFRESH`
(`...KILL_REFRESH`). Button intents carry `btmmkill://on/<id>` and
`btmmkill://off/<id>`; request codes `id * 10 + 1` (on), `+2` (off), `+3`
(alarm); `PendingIntent.FLAG_UPDATE_CURRENT | FLAG_IMMUTABLE`.

- **ON tap** (`ACTION_ON`): `Haptic.tick`; clear armed; start a background
  thread `"kill-on"`: `Api.postKillSwitch(app, false)` → on 200 save
  `KillSwitch.compact(reply)` to `Api.K_KS_PAYLOAD` (+ `K_KS_OK`), clear the
  tap error, `renderAll(app)`; on error store tap error text + time and
  `renderAll(app)`.
- **OFF tap** (`ACTION_OFF`): `Haptic.tick`; read `kill_armed_until` pref and
  last compact payload. `KillSwitch.tapOff(now, armedUntil)`:
  - `"arm"`: write `kill_armed_until = now + 5000`, `renderAll`, and schedule
    an `AlarmManager.set(RTC, armedUntil + 100, PendingIntent.getBroadcast(...,
    ACTION_ARM_EXPIRED, btmmkill://arm/<id>))` so the card clears the prompt
    when 5 s pass. No server call.
  - `"fire"`: clear `kill_armed_until`; background thread `"kill-off"`:
    `Api.postKillSwitch(app, true)` → save compact reply on 200, `renderAll`;
    on error tap error + `renderAll`.
  - If the card is already OFF, an OFF tap does nothing (no server call).
- **Alarm expired** (`ACTION_ARM_EXPIRED`): if `now >= kill_armed_until` clear
  it and `renderAll`.
- **`onUpdate` / `onEnabled` / `onAppWidgetOptionsChanged`**: render from the
  saved payload (`Api.savedKillSwitch`), `AdrStatusService.ensureRunning`, and
  a background `Api.fetchKillSwitch` → `renderAll` (one-shot refresh when the
  widget is added, so it is fresh even if live updates are off).
- **Render** (`renderOne`, `renderAll`): keep `LAST_SIG` per widget id (skip
  unchanged unless forced); compute `sc = KillSwitch.scale(wDp, hDp)` from the
  widget size (bundle or `getAppWidgetOptions`); set texts, colors, background
  drawables (`setInt(id, "setBackgroundResource", ...)`), check visibility
  (`setViewVisibility`), PendingIntents on `k_off` and `k_on` (and on
  `kill_root` → open the app? no; taps only on the two buttons), text sizes via
  `setTextViewTextSize(..., COMPLEX_UNIT_SP, KillSwitch.sp(base, sc))`, and
  `Diag.log("kill.rv", "off=… armed=…")`.
- Error text: pref `kill_tap_err` (text) + `kill_tap_err_at` (ms); ignored
  after 15 s (`KillSwitch.texts`).
- No crash from a tap or refresh: every path in try/catch like the other
  providers.

### 4.3 `Api.java`, `AdrStatusService`, `BootReceiver`

- `Api`: `KILL_SWITCH_URL = BASE + "/api/kill-switch"`; prefs keys
  `K_KS_PAYLOAD="kill_payload"`, `K_KS_OK="kill_ok_ms"`, `K_KS_TRY="kill_try_ms"`,
  `K_KS_ERR="kill_err"`; `fetchKillSwitch(ctx)` (kind 8 → compact =
  `KillSwitch.compact(o)`); `postKillSwitch(ctx, boolean off)` → `PostResult`
  (same pattern as `postPatternAnalyze`; 8 s connect / 30 s read; 200 → body,
  else error text from the JSON `error` field); `savedKillSwitch(ctx)`.
  `USER_AGENT` → `btmm-adr-widget/3.44`.
- `AdrStatusService.tick()`: add `Api.fetchKillSwitch(this);` and
  `KillSwitchWidgetProvider.renderAll(this);` after the other fetches/renders.
- `BootReceiver` (app replaced branch): add
  `KillSwitchWidgetProvider.renderAll(context);`.
- `build.sh` defaults: `VERSION_CODE=66`, `VERSION_NAME=3.44`.
- No MainActivity card, no overlay kind, no other widget layout change.

## 5. Tests

### 5.1 Server — new `alerts/kill-switch-test.mjs` (run in `alerts/`) plus existing suites

- `readKillSwitch`: missing / bad value → off false; normalized doc.
- `setKillSwitch` OFF: switches written all false, legacy `alerts_off`
  `{off:true, at}`, snapshot = prior mix (e.g. week true, month false, asia
  true and `alerts_off` `{off:false, at:0}`); `changed:true`; stopLocalServer
  called once; second OFF → `changed:false`, same snapshot, no second stop.
- `setKillSwitch` ON: switch mix + `alerts_off` restored exactly; kill doc
  cleared (`off:false, at:0, onAt:now, snapshot:null`); second ON →
  `changed:false`. Missing snapshot → all on / `{off:false, at:0}`. Legacy
  fallback case (no `alerts_switches`, `alerts_off.off:true` → snapshot all
  false → restored as such).
- `killStateView`: off/at/onAt, `alerts.on` count, `pattern.auto` rule (pairs,
  aiMode local/gemini/auto, localAuto), `paused`, `local.busy`.
- Gates while OFF (fake envs, zero fetch calls): `patternBotPass` skipped
  "kill switch OFF" (auto, force, local mode); `maybePatternReview` skipped;
  `runPatternReview` error; `runPatternScan` / `runPatternAgent` /
  `runPatternReplay` 409 with `KILL_MSG`; `maybeDeskTick` skipped; `deskAsk`
  409 `KILL_MSG`; `runLocalJob` error and no `startServer`; `runAsiaReport`
  error. After ON the same calls work again.
- `patternBotState` carries `kill.off`; `deskState` carries `kill.off`.
- Worker routes: `GET /api/kill-switch` 200 shape; `POST /api/kill-switch`
  without `x-btmm-local` 403, bad body 400, `{off:true}` 200 then
  `/api/alert-switches` 409 and `/api/alerts-off` 409, `{off:false}` restores;
  `/api/status` shows `killOff:true, killAt` and `alertsOff:true` while OFF.
- Pages: `/pattern` HTML contains the kill banner text / `kill.off`; `/desk`
  same; home page `/api/status` killOff handling present.
- Phone server (real loopback, in `phone-server-test.mjs` or the new test via
  `startPhoneServer`): loopback `POST /api/kill-switch {off:true}` → 200,
  `POST /api/pattern/run` → 409 `KILL_MSG`, `POST /api/pattern/analyze` → 409
  (no budget used), `POST /api/desk/ask` → 409, then ON → 200 and normal
  400 / error paths again.
- Existing suites must still pass: `test.mjs`, `pattern-test.mjs` (repo root),
  `desk-test.mjs`, `asia-report-test.mjs`, `local-ai-test.mjs`,
  `phone-server-test.mjs`, `news-test.mjs`, `tracker-test.mjs`, `box-test.mjs`,
  `trade-plan-test.mjs`, `widget-layout-test.mjs`; `node --check` on every
  changed module.

### 5.2 Android

- `KillSwitchJvmTest.java` (pure helper): `compact`/`fromPayload` (full reply,
  minimal, garbage → null); `texts` for ON, OFF, armed, tap error, loading;
  rows for 3/3, 2/3, 0/3 alerts, pattern auto on/off/paused (pairs 0, local
  mode with localAuto on/off, auto, gemini), local busy/idle/stopped; active
  flags; `tapOff` arm → fire inside 5 s → arm again after 5 s (and with a bad
  future value); `etHm` (UTC epoch → ET, winter EST); `scale` / `sp` clamps.
  Run:
  ```
  cd android/btmm-adr-widget
  TC=/tmp/btmm-toolchain; AJ=$TC/android-sdk/platforms/android-34/android.jar; JJ=$TC/json.jar
  javac -cp build/classes:$AJ:$JJ -d outtest test/KillSwitchJvmTest.java
  java -cp outtest:build/classes:$JJ:$AJ com.btmmhack.adrwidget.KillSwitchJvmTest
  ```
- Build with `VERSION_CODE=66 VERSION_NAME=3.44 ./build.sh`; `apksigner`
  verify; badging shows versionCode 66 / 3.44. Run the 6 existing JVM tests too
  (`WidgetOverlayJvmTest`, `AiDeskJvmTest`, `DashJvmTest`, `PatternJvmTest`,
  `BoxJvmTest`, `TradePlanJvmTest`).
- `node alerts/widget-layout-test.mjs`: all `widget_*.xml` layouts use allowed
  tags only (new `widget_kill_switch.xml` included).

## 6. Deploy and checks (when built)

1. Phone server: upload changed files (`kill_switch.mjs` new; `worker.mjs`,
   `pattern_agent.mjs`, `ai_desk.mjs`, `local_ai.mjs`, `asia_report.mjs`,
   `phone_server.mjs`, `pattern_page.mjs`, `desk_page.mjs`,
   `high_low_page.mjs`) to `~/btmmhack-server/scripts` with backups
   `*.bak-kill`; sha256 match; `node --check`; restart
   `SVDIR=$PREFIX/var/service sv restart btmmhack-server`.
2. Live checks on the phone (market closed on Saturday 2026-12-26, safe):
   `GET /api/kill-switch` → off false, alerts on 3, pattern pairs NSDQ +
   BTCUSD; `POST /api/kill-switch {off:true}` (loopback) → off true, switches
   all false, snapshot saved; `GET /api/status` killOff true, alertsOff true;
   `/pattern` and `/desk` show the banner; `POST /api/pattern/analyze` → 409;
   `POST /api/kill-switch {off:false}` → switches restored 3/3, kill off false;
   check the server log lines; tick ok. No live AI call is made while OFF.
3. App: build v3.44 (code 66), backup `.bak-v343` in both phone APK folders,
   copies match, installer opened. **User then:** tap Update, add the Kill
   Switch widget (4×2) to the home screen, tap OFF once (prompt), tap OFF
   again (OFF), check alerts / Pattern page, tap ON (restored mix).
4. Docs: build notes here, `TODO.md` item 14, `README.md`, `alerts/README.md`,
   `btmm_desk/README.md`, `termux-link/README.md`, `termux-link/STATUS.txt`.

## 7. Out of scope

- No live orders; OFF cannot close trades (no trade API).
- No button in the app or on the web pages; no overlay tab kind.
- No changes to other widgets' layouts; no change to the cloud/Worker deploy
  (the server is the phone).
- Not paired with the High Low alert switches UI redesign; the page just shows
  the error text while OFF.

## 8. After the build — what the user checks on the phone

1. Add the white "Kill Switch" card (4×2) to the home screen.
2. Tap OFF once: the sub line shows "Tap OFF again to stop"; wait 5 s → it
   clears and nothing changes.
3. Tap OFF twice: title "Everything OFF", pill OFF, OFF red row values, rows
   ALERTS OFF, PATTERN AUTOS PAUSED, LOCAL AI stopped. Phone stays quiet.
4. Open `/pattern`: banner; "Scan enabled now" and "Replay" are off. Pattern
   widget ANALYZE shows the OFF error.
5. Tap ON once: back to the alert mix you had before OFF; Pattern and AI Desk
   work again on the next tick / tap.

Not financial advice.

## 9. Build and deploy log (2026-12-26 09:56 UTC)

- **Server on the phone** (pid 23637; backups `*.bak-kill` in
  `~/btmmhack-server/scripts`; sha256 match; `node --check` ok on all 10):
  new `alerts/kill_switch.mjs`; changed `worker.mjs`, `pattern_agent.mjs`,
  `ai_desk.mjs`, `local_ai.mjs` (new `localJobBusy()`), `asia_report.mjs`,
  `phone_server.mjs`, `pattern_page.mjs`, `desk_page.mjs`,
  `high_low_page.mjs`. Phone KV before deploy: `alerts_switches` all true,
  `alerts_off {off:false, at:0}`, no `kill_switch` key.
- **Live check on the phone** (Saturday, market closed):
  - `GET /api/kill-switch` -> ON: off false, alerts 3/3, pattern pairs 2,
    aiMode auto, auto true, paused false, local busy false.
  - `POST /api/kill-switch {off:true}` (loopback) -> 200 changed true, off
    true, alerts 0/3, paused true. `/api/status` -> killOff true, killAt
    set, alertsOff true, switches all false. `/api/pattern/bot` `kill`
    `{off:true, at, onAt:0}`; `/api/desk/state` `kill.off` true.
  - 409 `Kill switch is OFF: turn it ON on the home screen widget.` from
    `/api/alert-switches`, `/api/pattern/analyze`, `/api/pattern/run`,
    `/api/desk/ask`. No AI call was made.
  - Pages: `/pattern` and `/desk` HTML carry the OFF banner text; `/` has
    `id="swCap"` and the killOff switch disable.
  - KV while OFF: `alerts_off {off:true, at}`, `alerts_switches` all
    false, `kill_switch {v:1, off:true, at, onAt:0, snapshot:{switches
    all true, alertsOff {off:false, at:0}}}`. Log: `kill switch: OFF
    (alerts 3/3 -> 0/3, snapshot saved, local job stopped)`.
  - `POST /api/kill-switch {off:false}` -> 200 changed true, alerts 3/3,
    off false, onAt set. `/api/status` -> killOff false, alertsOff false,
    switches all true. KV: `alerts_off {off:false, at:0}`, switches all
    true, `kill_switch {off:false, at:0, onAt, snapshot:null}`. Log:
    `kill switch: ON (alerts restored 3/3)`.
- **Tests**: new `alerts/kill-switch-test.mjs` 103/103; existing suites
  `test.mjs`, `phone-server-test.mjs`, `desk-test.mjs`,
  `asia-report-test.mjs`, `local-ai-test.mjs`, `news-test.mjs`,
  `tracker-test.mjs`, `box-test.mjs`, `trade-plan-test.mjs`,
  `pattern-test.mjs` all pass; `widget-layout-test.mjs` 14 files, 0 bad
  tags. Android: `build.sh` 66 / 3.44 ok; `KillSwitchJvmTest` 98/98 and the
  6 existing JVM tests pass.
- **App**: `dist/BTMMAdrWidget.apk` 263,162 bytes, sha256
  `a215659e1a3f335eb1e2e43c82a39d8aa010725bd52b0f90defd8995a552d94a`;
  backups `BTMMAdrWidget-v3.43-code65.bak` in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`; new APK in both folders (hash match);
  `termux-open` installer opened (rc 0). Installed app is versionCode 65
  until the user taps Update.
- **Not seen yet**: the new card on the home screen, a real widget OFF / ON
  tap, the 5 s prompt and alarm, the 409 error lines on the Pattern / AI
  Desk widgets, the page banners in a browser.

Not financial advice.
