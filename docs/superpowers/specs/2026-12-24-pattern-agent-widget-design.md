# Pattern Agent widget (design) — 2026-12-24

Status: for user approval. Not built yet. Mockups:
`shots/preview_pattern_agent_states.png` (Option A: scanning, LONG, SHORT
and the 2x2 mini cards), `shots/preview_pattern_agent_options.png`,
`shots/preview_pattern_agent_card_ready.png`, `_card_long.png`,
`_card_short.png`, `preview_pattern_agent_mini_ready.png`, `_mini_long.png`,
`_mini_short.png`.

User choices (chat, 2026-12-24):
- Layout: Option A (verdict strip).
- 2x2 mini card: the same card as the 4x4, at half size.
- Engine: AI model.
- Forecast: next 5 H1 candles + TP / SL.
- Addendum 11:40 UTC: the robot learns from the author's screenshots and
  from its own graded results (see "Self-taught loop"). Mockups now show the
  record label: `shots/preview_pattern_agent_card_long.png`,
  `_card_short.png`, `preview_pattern_agent_mini_long.png`, etc.

## Intent

A separate home-screen widget, **Pattern Agent**. One tap on ANALYZE and a
live agent reads the H1 chart, names the setup, rates the probability and
draws the next 5 H1 candles with a target (TP) and an invalidation level
(SL). Research UI only, not financial advice.

## What the user sees

Same white card family as the Pair Chart cards: logo, pair (e.g. GBP/USD),
blue `H1` chip (fixed), purple `✦ AGENT` chip, LIVE, pink `↻ SYNC`. Chart:
last 72 H1 candles and 5 empty slots on the right. Bottom left: blue
`✦ ANALYZE CHART` button. Bottom right: `not financial advice` in every
state. The 2x2 mini card is this card at half size (378 x 432 from 758 x
866): same parts, same states.

States:
1. **Ready** (no scan yet): verdict strip reads "No scan yet · tap ANALYZE:
   the live agent reads this chart".
2. **Scanning** (from the tap until the reply, usually 1-3 s): dim chart,
   purple scan line, strip "Agent is reading the chart… · candles → levels
   → patterns → odds"; button `ANALYZING…`, taps ignored.
3. **LONG / SHORT result**: strip shows the bias chip (`▲ LONG` green,
   `▼ SHORT` red), the setup name (e.g. `W · second leg`), a 10-segment
   probability bar and the `%`; the small label above the bar reads
   `probability · record 6/9` once the setup has 3 or more graded scans.
   Chart adds 5 dashed "ghost" forecast
   candles with the pill `AI forecast · next 5 H1`, a green TP zone
   (`TP 1.28130`, `+45.5 pips`), a red SL line (`SL 1.27420`, `−25.5
   pips`) and a purple W / M mark. Note line under the strip: setup, start
   level, TP and SL in pips, scan time. Button `ANALYZE AGAIN`.
4. **No clear setup** (the model finds no clean pattern, or the real
   record pulls the probability below 50%): grey `NO SETUP`
   chip, text `No clean pattern · wait`; no ghost candles, no TP / SL;
   button `ANALYZE AGAIN`.
5. **Error** (no key, no server, bad reply, timeout): amber strip `Agent
   not ready · <short reason>`; a saved result stays on the chart; button
   `ANALYZE AGAIN`.

## How a scan works (phone server)

- New module `alerts/pattern_agent.mjs`; new extra route in
  `alerts/phone_server.mjs`: `POST /api/pattern/analyze`, header
  `x-ui-key`, body `{"e8":"GBPUSD"}`. Phone only, no Worker change.
- Input: the pair's live H1 candles from `/api/charts` v8 (last 72), live
  bid / ask, pip, precision; added levels: week high / low (`boxH` /
  `boxL`), ADR(14) from the tracker, recent swing high / low and the pips
  to them.
- Engine: the pre-trained Gemini model that the Asia report already uses
  (`GEMINI_API_KEY` in the phone env; `GEMINI_MODEL` or default
  `gemini-3.5-flash-lite`). No custom training. The system prompt is a BTMM
  pattern guide: W / M second leg, pin / spike stop hunt, 33 trade,
  straightaway, 3x ADR exhaustion. Rules: use only the numbers in the
  brief, do not invent prices, say NONE when there is no clean pattern.
  The brief is JSON numbers only.
- Reply: one JSON object, no markdown:
  `{"bias":"LONG|SHORT|NONE","setup":"max 24 chars","prob":0-100,
  "tp":price,"sl":price,"from":price,"forecast":[[o,h,l,c], ... 5]}`
  (`from` = the level where the pattern started: swing low for W, swing
  high for M).
- Call: 45 s timeout, up to 3 tries for 429 / 5xx / network errors,
  temperature 0.2, JSON output (same shape as `askGemini` in
  `asia_report.mjs`).
- Server checks before anything reaches the card: bias in the list; prob a
  whole number, clamped to 50-95 (a lower number shows as `NO SETUP`);
  LONG needs `sl < live < tp`, SHORT needs `tp < live < sl`; `from` inside
  the 72-candle range; exactly 5 forecast candles with valid OHLC
  (`h >= max(o,c)`, `l <= min(o,c)`), not flat, each inside a sane range
  around live price, and the final forecast close nearer to TP than to SL.
  A reply that fails a check is rejected (error state), not repaired.
- The server writes the note line and the pip numbers from the checked
  values; raw model text is not shown.
- Limits: one scan per pair at a time; at least 8 s between scans of the
  same pair; 60 scans an hour in total (in-memory counter). Over a limit
  the route answers 429; the card shows `Agent busy · try again`.
- Log: one line per scan: time, pair, ms, ok / bias / prob / error. No key,
  no candle data.
- Every scan is saved on the phone server for the self-taught loop (see
  below).

## Self-taught loop (added 2026-12-24 11:40 UTC)

User: "if we can have the pattern I mean the robot be self-taught will be
nice. because the screenshots and past results on a YouTube channel are
very unique setups".

What this means here. The Gemini model is pre-trained and does not change
between calls; there is no fine-tuning for it in this setup. So the robot
learns the way a junior trader would: it studies the author's marked
screenshots, it logs every scan, it grades each scan with the real candles
and it uses that record in its next answers.

What the channel can and cannot teach. The archive has 219 marked images
(`btmm_desk/out/yt/labels.json`: 146 rows with setup tags — typ1 33, typ2
25, trap 40, style22 10, box_trade 10, stop_hunt 10, brinks 9,
peak_formation 9, ...) and the decoded markup (`yt_patterns_report.md`).
It has no reliable dates, entry or exit prices, so the posts are the
author's claims, not verified results (`yt_patterns_report.md` section 5).
The channel teaches pattern shapes; win rates come only from the desk's
own graded scans.

**1. Pattern library** — `btmm_desk/data/pattern_library.json` (new, built
once from `labels.json`, `yt_patterns_report.md` and the box studies). One
record per setup: name, what price does, the author's box markup (range
box, 50 % mid, trigger at the box edge, target = box low), direction,
screenshot count, back-test note (the box-sweep short rule held a thin
positive edge out of sample on 10 of 12 pairs,
`yt_box_walkforward_report.md`). Setups: TYP1, TYP2, TYP3, 22 style, box
trade, stop hunt / trap, peak formation (1 PFH), brinks, half bat,
W-V-V-M, ATS wave, iD50. A compact copy of the library is in every scan
brief. New screenshots can be added later the same way; no image reading
in this build.

**2. Scan log and grader** — every scan is saved on the phone in KV key
`pattern_scans` (last 300): pair, scan time, last 72 H1 candles at scan
time, live price, the model answer, the checked answer and the displayed
probability. The 2-minute tick and every new scan call `gradePatternScans`:
for each open scan it reads the closed H1 candles after the scan from the
same chart data that feeds `/api/charts` and gives the result:
- `TP` — a candle reached TP before any candle reached SL;
- `SL` — SL first (a candle that touches both counts as SL);
- `OPEN` — neither yet, up to 24 H1 candles (one day);
- `NONE` — after 24 H1 candles neither was hit;
- `NODATA` — the pair left the chart data (closed after 2 days).
It also scores the forecast: the real close 5 H1 candles after the scan
against the last ghost close (error in pips, direction right or wrong).

**3. Use in the next scan** — the brief gets a record block: overall and
per-setup record (scans, TP first, SL first, open, hit rate), the last 3
graded cases of the same setup, and the current lessons list. Rules for
the model: use these numbers to move the probability; return NONE when the
setup has 6 or more graded scans and its hit rate is 50 % or less.
The displayed probability is blended with the real record:
`shown = round((6 * p_ai + tp_first) / (6 + graded))`, where `graded` is
TP first + SL first for that setup (the overall record until the setup has
3 graded scans). Whole number, clamped 50-95; below 50 shows `NO SETUP`.
So early scans show almost the model's number; as results come in, the
real record takes over. The label above the bar reads `record 6/9` when
the setup has 3 or more graded scans.

**4. Weekly self-review ("coach")** — the first tick after Sunday 10:00
UTC, when at least 5 new scans were graded since the last review: one
Gemini call with the record, the last 20 graded cases and the current
lessons. It returns at most 6 short lessons (each <= 100 characters), for
example "GBP/JPY W second leg: 1 of 6 hit TP; demand ADR under 60 % used".
Saved in KV key `pattern_lessons` with its time (last 10 sets kept). The
lessons go into the next briefs after the pattern library. Rules: numbers
from the brief only, no invented prices. Lessons are text only: they
cannot change the card, the checks or TP / SL. One log line per review. A
failed call keeps the old lessons.

**5. Later, not in this build** — when there are 300 or more graded scans,
try a small trained model on our own features (logistic regression, run
in the phone server) with a walk-forward test. Switch it on only if it
beats the blended record on the last 50 graded scans. No training now.

## Android

- New widget **Pattern Agent** in the BTMM 3x ADR app
  (`com.btmmhack.adrwidget`), in the next build after the phone's v3.16
  (versionCode 42 or more).
- One widget = one pair, picked with the existing pair picker
  (`ChartConfigActivity`). The pair joins the monitored pairs
  (`POST /api/widget-pairs`), so `/api/charts` carries its H1. Time frame:
  H1 fixed.
- Chart data and live price: the existing 30 s live service
  (`AdrStatusService`) and `/api/charts`, like the chart cards.
- New classes: `PatternData.java` (pair data, saved result, pure checks;
  tested on a desktop JVM), `PatternChartDraw.java` (full card; mini =
  the same drawing at 0.5 scale), `PatternAgentWidgetProvider.java` (prefs
  per widget: pair and saved result; tap handling), plus layout
  `widget_pattern.xml` and manifest / strings.
- ANALYZE tap: show the scanning state at once; the live service sends the
  POST to `127.0.0.1:8787/api/pattern/analyze` (60 s read timeout), saves
  the reply in prefs and redraws every Pattern Agent widget of that pair.
  A failed reply keeps the old result on the chart and shows the error
  strip. Server not reachable: `Agent not ready · no server`.
- SYNC refreshes `/api/charts` only (chart and live price). A saved scan
  stays until ANALYZE AGAIN. Ghost candles, TP zone and SL line stay at
  the scan's anchor; the live price line keeps moving every 30 s.
- Size: default 4x4 (270 x 290 dp), resizable like Pair Chart, minimum
  1x1 cell. At 2x2 and above: the full card; below 162 x 174 dp: the same
  card at 0.5 scale.
- Every card and state shows `not financial advice` right of the ANALYZE
  button.

## Files

- `btmm_desk/data/pattern_library.json` (new): the setup library from the
  219 screenshots and the box studies.
- `alerts/pattern_agent.mjs` (new): guide prompt, brief with the pattern
  library, record block and lessons; validation, note line, Gemini call,
  `runPatternAgent`, `gradePatternScans`, record summary, probability
  blend, `patternReviewDue` / `runPatternReview`.
- `alerts/phone_server.mjs`: extra route `POST /api/pattern/analyze`
  (x-ui-key, pair check, limits, log line); the 2-minute tick calls
  `gradePatternScans` and `runPatternReview` when due.
- `alerts/pattern-test.mjs` (new): brief, library, validation (good and
  bad replies), grading (TP first, SL first, one candle touches both = SL,
  none, open, no data), blend, review, route 403 / 400 / 429 / ok with a
  fake Gemini fetch.
- App: the three classes, layout, manifest, strings, version bump.
- Docs: `alerts/README.md`, `btmm_desk/README.md`, `termux-link/README.md`,
  `termux-link/STATUS.txt`, `btmm_desk/desk_state.json`, root `README.md`.

## Not in this build

- Push alerts on new pattern results.
- Reading new screenshots automatically (the labels script is the path).
- A trained model (gate in part 5 of the self-taught loop above).
- Other time frames (M15, H4), more than one pair in a widget, order
  placement.
- Any change to the Worker (Cloudflare) code.


## Build notes (2026-12-24, as built)

Small points where the built code differs from the text above or fills a
gap:
- Route auth: `/api/pattern/analyze` accepts **loopback OR `x-ui-key`**
  (same `local || keyOk` check as `/api/widget-pairs` and
  `/api/trade-plan/*`). The widget app has no UI key, so the phone's
  loopback call must pass without one. Non-loopback calls still need the
  key (403 otherwise).
- Blend formula is in percent units: `shown = round((6 * p_ai + 100 * tp) /
  (6 + graded))` (e.g. 6/9 at 72 -> 68.8 -> 69). The record label uses the
  record that was blended: own setup record when it has 3+ graded scans,
  else the overall record (also labelled when it has 3+ graded).
- Only LONG / SHORT scans are saved in `pattern_scans`; NONE replies are
  not saved and return `setup: ""` with the note `no clean setup · HH:MM ET`.
- Forecast candle check: each candle needs at least 1 pip of range
  (`h - l >= pip`); smaller is "flat".
- Card: one bitmap holds the chart and the verdict strip. The 2x2 card is
  the same layout scaled (scale 0.6 at about 140 x 150 dp; no separate
  mini layout). Error strip: `Agent not ready · <short reason>`, or
  `Agent busy · try again in N s` for a 429. The bottom panel always shows
  `not financial advice`.
- Tests: `alerts/pattern-test.mjs` (server module + route),
  `test/PatternJvmTest.java` (app model).

Research UI only. Not financial advice.
