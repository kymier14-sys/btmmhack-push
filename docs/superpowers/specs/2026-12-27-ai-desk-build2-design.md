# AI Desk Build 2 (design, as built) — 2026-12-27 (deployed 2026-12-28 04:15 UTC; review fixes 04:40 UTC)

Status: built and live (server v2.3; app v3.55 code 77, then review fixes v3.56 code 78). Mockup:
`shots/preview_ai_desk_build2.png` (generator `btmm_desk/tools/mock_ai_desk_build2.py`).
Build 1 design: `docs/superpowers/specs/2026-12-25-ai-desk-overlay-design.md`.
Research UI only: no orders, no push alerts, not financial advice.

## User request

> "you should build them all because these should be options you can choose
> within the settings in the app ... so all the first elections a through b or
> whatever should be default and then the user can go within the settings and
> change how the app work"

All six Build 2 inputs are live (no dimmed tiles, no "soon" tag): SCREEN,
CAMERA, GALLERY, FILE, VOICE, LIVE. Every option pair has the first choice (A)
as the default. One Settings screen changes the options.

## Settings screen (new, app only)

`SettingsActivity` opens from `Open Settings` in MainActivity and from the
`SETTINGS` pill in the top row of the AI Desk panel. One list of choice rows:
A/B badge, title, short note, selected ring and ON pill. A tap saves at once
to app prefs (`Api.prefs`); the next tile tap uses the new choice.

| Key | A = default | B | Used by |
| --- | --- | --- | --- |
| `desk_set_answers` | `card` — answer card over the app | `page` — answer opens on `/desk` | `DeskPreviewActivity` after SEND |
| `desk_set_question` | `change` — default question + CHANGE button | `fixed` — default question only for SCREEN, CAMERA, GALLERY, FILE; VOICE always keeps CHANGE | `DeskPreviewActivity` preview |
| `desk_set_live` | `phone` — phone speech + Google TTS (free) | `gemini` — Gemini Live API voice (paid key) | `DeskLiveActivity` |
| `app_set_haptic` | `on` | `off` | `Haptic.tick` (all app taps) |

`DeskSettings.java` holds the keys, option names, normalizers, default
questions, MIME and size helpers (no Android imports; JVM-tested).
The question setting covers SCREEN, CAMERA, GALLERY and FILE. VOICE always
shows CHANGE so a misheard word can be fixed (review fix).

## Input flows (app)

- **SCREEN**: `AiDeskService.onInput("screen")` logs tap `{"k":"screen"}`,
  closes the menu, opens invisible `DeskCaptureActivity`, which asks Android
  for screen capture **every time** (`createScreenCaptureIntent`). The result
  goes to `AiDeskService.captureScreen` (foreground type
  `specialUse|mediaProjection` for the capture, then back to `specialUse`).
  `DeskMedia.captureScreen` grabs one frame, downscales to max 1280 px and
  saves JPEG quality 85 in `cache/desk/`, stops the projection, opens
  `DeskPreviewActivity`.
- **CAMERA**: camera app (`ACTION_IMAGE_CAPTURE`) writes one photo through
  `DeskFileProvider` (`content://com.btmmhack.adrwidget.deskfiles/desk/...`,
  not exported, one-file URI grant) into `cache/desk/`; app downscales it to
  max 1280 px JPEG and opens the preview card.
- **GALLERY**: `ACTION_GET_CONTENT` `image/*`; copied to cache (32 MB copy
  cap), downscaled to max 1280 px JPEG, preview card.
- **FILE**: `ACTION_OPEN_DOCUMENT` for image/jpeg, png, webp, PDF, text/plain,
  text/csv; max 6 MB. Images are downscaled to JPEG; PDF and text/CSV stay as
  selected. Other types show "Choose an image, PDF, text or CSV file."
- **VOICE**: Google phone speech screen (`ACTION_RECOGNIZE_SPEECH`, en-US,
  1 result) -> words go to the preview card (`YOU SAID`), where the user can
  send or cancel. No audio is recorded by the app in this mode.
- **LIVE**: opens `DeskLiveActivity` (dark navy voice card, modes from
  settings). Mode A (`phone`): Google speech screen hears the question, the
  app posts `{q, src:"live"}` to `/api/desk/ask`, then Google TTS reads the
  answer aloud. Mode B (`gemini`): microphone permission asked once, app
  records PCM16 16 kHz mono up to 20 s in memory (no file), posts base64 audio
  to `/api/desk/live`, plays returned PCM 24 kHz audio with AudioTrack, and
  shows the heard words and answer. Both modes: `TAP TO TALK`, `END`, words,
  answer, error text, "Research only. No orders. Not financial advice."

## Preview and answer card (app)

`DeskPreviewActivity` is a translucent Activity over the app (keyboard works
for CHANGE). **Preview**: header `AI DESK · <SRC>` and `PRIVATE INPUT`,
picture thumbnail or file info row (PDF / CSV / TXT badge, name, MIME, size;
first 700 characters for text/CSV), question box with default question,
CHANGE button when setting is `change`, and always for VOICE, `CANCEL` /
`SEND`, note that pictures/files go to Gemini and are not saved on the
server (VOICE note says the words go as text and no audio is recorded).
**SEND** posts to
`/api/desk/ask` (240 s read timeout) with `{q, src, name, mime, data}` (data
only when an attachment exists). Success: if answer setting is `card`, the
same Activity shows the **Answer** card (`ANSWER` pill, question, answer,
engine line, `DONE`, `OPEN DESK`); if `page`, it opens `/desk` in the private
tabs folder. Errors show an `ERROR` card with the server text. Temp files in
`cache/desk/` are deleted when the preview Activity closes (and on
cancelled/failed picks); files older than 24 h left by a crash are removed at
the next capture/preview start (review fix). File read and base64 encoding
run on the worker thread, not the UI thread (review fix).

Default questions (same words on app and server, `DeskSettings.defaultQuestion`
and `deskDefaultQuestion`):

- screen: `Read this screen. What stands out and what would you watch next?`
- camera/gallery: `Read this picture. What stands out and what would you watch next?`
- file with name: `Read this file: <name>. What stands out and what would you watch next?`
- file without name: `Read this file. What stands out and what would you watch next?`

## Server (v2.3)

Files: `alerts/ai_desk.mjs`, `alerts/pattern_agent.mjs` (`askGemini` accepts
optional 8th arg `extraParts`), `alerts/phone_server.mjs`,
`alerts/desk_page.mjs`.

- Tap keys: `screen`, `voice`, `live`, `camera`, `gallery`, `file` accepted by
  `checkDeskTap`; label is the uppercase key. Old `soon` + `tile` still
  accepted for older app builds.
- `GET /desk` copy explains pictures, files, voice, Live and settings.
- `POST /api/desk/ask`: new optional fields `src`, `name`, `mime`, `data`
  (base64, data URI prefix allowed). `checkDeskAttachment`: MIME must be
  image/jpeg, image/png, image/webp, application/pdf, text/plain or text/csv;
  decoded max 6 MB (413 above); text/CSV cut to 100,000 characters for the
  prompt. `deskAttachmentParts`: images/PDF as Gemini `inline_data`, text/CSV
  as a text part. Name cleaned (base name, no control chars, max 80 chars,
  fallback `file`). If `q` is empty and an attachment exists, the default
  question is used. Pictures/files go to **Gemini only** (no local fallback):
  no key -> 503, AI mode local -> 503, quota out -> 429, Gemini day cap
  (shared 400/day) -> 429, Gemini failure -> 502. Feed entry stays
  `{at, kind:"ask", q, text, engine}`; log line ends `[<src> <size> B]`; no
  attachment bytes or name in the feed, no base64 in logs.
- `POST /api/desk/live`: body `{audio (base64 PCM16 16 kHz mono), q?, src?}`;
  audio min 320 bytes, max 6 MB raw (413 above). `geminiLiveCall`: WebSocket
  `BidiGenerateContent` to `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=...`,
  model default `gemini-3.8-live` (override `GEMINI_LIVE_MODEL`), setup with
  `generationConfig.responseModalities:["AUDIO"]` (review fix: schema
  `BidiGenerateContentSetup`), system prompt `DESK_LIVE_SYSTEM_PROMPT` +
  desk brief JSON, input/output transcription on; sends 32 KB audio chunks
  and `audioStreamEnd`, waits for `turnComplete` (60 s timeout), returns PCM
  24 kHz. `deskLive` guards: same kill switch, one-at-a-time lock (shared
  with ASK), 15 asks/hour, 60 desk calls/day; Gemini only (no key 503, local
  mode 503, quota out 429, day cap 429); failure/no audio 502. Reply:
  `{ok:true, answer, heard, audio (base64 PCM 24 kHz), audioMime:"audio/pcm;rate=24000", engine:"gemini-live", at}`.
  Feed entry saved as `{kind:"ask", q: heard || q || "Voice question", text: answer, engine:"gemini"}`;
  log line `desk live: "..." -> "..." (gemini-live) <ms> ms [audio <size> B]`.
- `phone_server.mjs`: `SERVER_VERSION = "2.3"`; body limit 10 MB for
  `/api/desk/ask` and `/api/desk/live` only for loopback or a valid
  `x-ui-key` (review fix; other callers keep 200 KB, small unauthorised
  requests still 403; 413 JSON above, connection kept usable);
  `/api/desk/live` added to the loopback / `x-ui-key` POST branch.

## App files (Build 2 v3.55, code 77; review fixes v3.56, code 78)

New: `DeskSettings.java`, `SettingsActivity.java`, `DeskCaptureActivity.java`,
`DeskPreviewActivity.java`, `DeskLiveActivity.java`, `DeskMedia.java`,
`DeskFileProvider.java`; tests `DeskSettingsJvmTest.java` and Build 2 checks
in `AiDeskJvmTest.java`.

Changed: `AiDesk.java` (input tile keys/list, `isInputTile`, `inputTapJson`,
`parseAskReply`, `parseLiveReply`), `AiDeskOverlay.java` (SETTINGS pill, all
six tiles live calling `svc.onInput`, no "soon" badges), `AiDeskService.java`
(`onInput`, `onSettings`, `captureScreen`, `ACTION_SCREEN_CAPTURE`, foreground
type `specialUse|mediaProjection` during capture then back to
`specialUse`), `MainActivity.java` (Open Settings button, settings summary in
the AI Desk card, help paragraphs), `Haptic.java` (reads the vibration
setting), `Api.java` (UA `btmm-adr-widget/3.55`, then 3.56; `postDeskAsk`,
`postDeskLive`, reply read caps), `AndroidManifest.xml` (permissions
`RECORD_AUDIO`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`; service type
`specialUse|mediaProjection`; activities Settings, Capture (translucent),
Preview (translucent, adjustResize), Live (translucent); Capture, Preview
and Live use task affinity `com.btmmhack.adrwidget.desk`; Capture has
configChanges; DeskFileProvider; queries for IMAGE_CAPTURE and
RecognitionService), `build.sh` (77 / 3.55, then 78 / 3.56).

## Fresh-eyes review fixes (2026-12-28 04:40 UTC, app v3.56 code 78)

- `geminiLiveCall`: `responseModalities` moved from top-level `setup` to
  `setup.generationConfig.responseModalities`; `desk-test` assertion updated.
- `DeskCaptureActivity`: saves `started`, `src`, camera path and does not
  relaunch the picker when re-created; manifest `configChanges` added.
- `DeskCaptureActivity`, `DeskPreviewActivity`, `DeskLiveActivity`: task
  affinity `com.btmmhack.adrwidget.desk` and not in recents, so translucent
  cards sit over the app in use instead of bringing the BTMMHACK task to the
  front; SCREEN does not capture BTMMHACK.
- `DeskLiveActivity`: `ttsInitDone` tracking; if Google TTS is missing or
  failed to start, mode A goes to `ANSWER` with TAP TO TALK enabled.
- Question setting applies to SCREEN, CAMERA, GALLERY, FILE; VOICE always
  has CHANGE. Settings note, help and VOICE footer updated.
- `DeskPreviewActivity.send`: file read, base64 and JSON build run on the
  worker thread; errors show the `ERROR` card.
- `phone_server.mjs`: 10 MB limit for desk ask/live only with loopback or a
  valid `x-ui-key`; other callers and routes keep 200 KB.
- `DeskMedia`: `cleanOld` deletes `cache/desk/` files older than 24 h;
  `saveJpeg` deletes a partial file on failure. `DeskFileProvider`:
  `query` returns display name/size; `openFile` uses the requested mode.
- Cleanup: removed unused `weightLp`, unused imports (`Toast`, `Locale`,
  `TextUtils`), write-only `recorder` and `lastQuestion`, dead
  `pendingSpeak` branch in `speakNow`, dead `soon` tile parameter and
  `SOON_BG`; `SettingsActivity` uses one `addPair` helper.
- Version: `build.sh` 78 / 3.56, UA `btmm-adr-widget/3.56`.

### Review checks and phone deploy (2026-12-28 04:40 UTC)

- `node --check` on changed modules; `desk-test.mjs` (incl. non-loopback
  live over 200 KB without key -> 413, with key -> 200), `phone-server-test`,
  `pattern-test`, `widget-layout-test` and all 13 JVM tests pass. Build OK,
  badging 78 / 3.56, v2 + v3 signed, APK 341,560 B sha256
  `e6b370ae32c9c8f53a49dd29e8a855e6ae0d7115e4b6eecffcb33ca7bde6f18b`.
- Server: backups `ai_desk.mjs.bak-desk2fix`, `phone_server.mjs.bak-desk2fix`;
  uploaded both (sha256 match, `node --check` ok); `sv restart
  btmmhack-server` pid 11330; `/health` ok v2.3; `/desk` 200; GET
  `/api/desk/live` 405; empty live POST 400 JSON.
- App: phone had code 77 (v3.55) installed; backup `.bak-v355`; new APK
  copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match); `termux-open`
  rc 0.
- Not seen on the phone: code 78 install, Settings, six tools, LIVE A/B,
  real Gemini Live call, screen capture and task placement. Not financial
  advice.

## Checks (2026-12-28 UTC)

- `node alerts/desk-test.mjs` all pass (new: input tap keys/labels, attachment
  checks and parts, limits 6 MB / 413, text cut, default questions, Gemini
  only errors, images/PDF/text parts in the Gemini body, feed/log privacy,
  live body checks, fake WebSocket setup/audio/transcripts/turnComplete/error/
  close/timeout, `deskLive` with fake call, limits, busy lock, route checks
  incl. live, x-ui-key, 413 over 10 MB body).
- `node alerts/phone-server-test.mjs`, `pattern-test.mjs`,
  `widget-layout-test.mjs` pass; `node --check` on changed modules.
- Android build OK, signing v2 + v3 verified, badging 77 / 3.55; APK
  341,560 B, sha256 `065ebbd9f9bd71d02fbbcf225a0cdb0b95b0291183a17d1dd81f8a4d82d4ac84`.
- All 13 JVM tests pass (new DeskSettingsJvmTest; AiDeskJvmTest extended for
  Build 2 keys and parsers).

## Phone deploy (2026-12-28 04:15 UTC)

- Server: backups `*.bak-desk2` in `~/btmmhack-server/scripts/`; uploaded
  `ai_desk.mjs`, `pattern_agent.mjs`, `phone_server.mjs`, `desk_page.mjs`
  (sha256 match, `node --check` ok); `sv restart btmmhack-server` pid 29127;
  `/health` ok v2.3; `/api/desk/state` ok; `/desk` 200 (new copy present);
  `GET /api/desk/live` 405; empty `/api/desk/live` and `/api/desk/ask` return
  400 JSON without any model call.
- App: backup `BTMMAdrWidget.apk.bak-v354`; new APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match); `termux-open`
  installer sent.
- Not seen on the phone: the Update tap, Settings screen, all six input
  flows, the preview/answer cards, `/desk` page mode, LIVE mode A and B
  (including any real Gemini Live call), screen consent/capture on the phone
  screen. No order placed. Not financial advice.
