# Master Pattern on more cards + Master Pattern alerts (design) — 2026-12-26

Status: built + deployed 2026-12-26 18:55–18:56 UTC (app v3.49, code 71; server code v2.2). Follow-ups: v3.50 (mini candles, 19:19 UTC) and v3.51 (MP box-count chip MP 1..MP 6, 6 boxes kept, 19:40 UTC — see the end of this file). User picks: M3, P1, both alert kinds, one global MP switch for all Pair Chart cards (`chart_mp_on`). Preview:
`shots/preview_master_pattern_everywhere_options.png` (1,352 x 2,259,
293,437 B, sha256
`627391d1082a74c5326bbd66cd8d0630122fecd39963ebe011ce436231d070be`;
generator `btmm_desk/tools/mock_master_everywhere.py`, sha256
`9c95533cd749b544e408d2cc923589ba77fba440d36a704271623720be9ab954`;
PIL drawing, not a phone screenshot).

User: item 3 of the "what's next" list (2026-12-26 ~16:40 UTC): Master
Pattern on more cards (missing-list item 6, "Master Pattern everywhere
you asked"): draw it on the mini Pair Chart cards and the Pattern Agent
cards, and add Master Pattern alerts.

## What is true today

- Master Pattern (look B) is drawn on the Pair Chart **full** cards
  (Candles: H1, M15, H8, M1) when that widget's MP chip is on (prefs
  `chart_mp_<id>`, default off). Mini cards do not draw it.
- The Pattern Agent card is the Market Maker table card since v3.24
  (`res/layout/widget_pattern.xml`, `PatternAgentWidgetProvider`): it has
  no chart, so there is nothing to draw a chart indicator on.
  `PatternChartDraw` (the v3.22 chart card) is not called by the
  provider; only `pickCandles` is used by tests.
- No Master Pattern alerts. The High/Low Break widget was removed in
  v3.45; Renko / Range / P&F drawing stays out (user skipped it).

## Preview options (pick one of each)

### 1. Mini Pair Chart card (MP on; follows that widget's MP chip)

Same look B colours as the full card: grey `#788394` box (solid =
confirmed, dashed = waiting), orange `#F57C00` sensitive level, grey
`#55677C` legs, last 5 boxes. Last 72-240 bars of the card time frame
(same candle list as the mini line). No text, no numbers.

- **M1 — box + sensitive line (recommended):** grey box, orange centre
  line from the box left edge to the right edge of the plot, small
  orange dot on the right edge at the level.
- **M2 — M1 + leg dots:** M1 plus two small grey dots at the leg 1 low
  and the leg 2 high.
- **M3 — box + right-edge marker:** only the grey box and an orange dot
  on the right edge at the level (no line across the chart).

A mini card follows the MP chip of its own widget: chip on = the mini
card draws it too; chip off = no MP. No new chip on mini cards (no room).

### 2. Pattern Agent card (343 x 360 dp, table card)

The value comes from the same Master Pattern rules on the card's pair
and time frame (M15 / H1 / H8, the last 72 closed candles of the card -
the same candles the AI reads):

- **P1 — new MP cell (recommended):** a sixth column `MP` after RECORD:
  orange value = the sensitive level of the newest confirmed box
  (e.g. 1.27025), grey `—` when there is none.
- **P2 — MP strip under the table:** one thin strip between the data
  row and NOTE: orange `MP` tag + `level 1.27025 · box 1.27005-1.27044
  · confirmed` (or `no confirmed box yet`).
- **P3 — header MP pill:** orange pill `MP 1.27025` in the header strip
  next to LIVE; grey `MP —` when no box. No table row changes.

## Plan (after the pick)

### App (v3.49, code 71)

- `ChartDraw`: new `renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes,
  mp)` overload; `renderMiniH1 / M15 / H8 / M1` take `mp` and build
  `xL / xR / xC` arrays per slot (NaN for the 2-slot week / month gap and
  for slots without a candle), call `MasterPattern.detect(seq)` and a new
  `drawMasterPatternMini(...)` (look picked from M1 / M2 / M3; no text,
  no price tag). Draw order: band, close line, Master Pattern, live dot.
- `ChartWidgetProvider.buildMini` passes `mp = mpOf(context, id)` (the
  render signature already carries `mp`).
- Pattern Agent: new pure helper (in `MasterPattern` or `PatternData`),
  `mpLevel(cands)` -> newest confirmed box level (or NaN) + state, on
  the last 72 candles; `PatternAgentWidgetProvider` puts it into the
  picked place (P1 / P2 / P3). `widget_pattern.xml` changes only for P1
  (new header + value cell) or P2 (strip row). The Pattern mini card
  stays unchanged (no room).
- `MainActivity` help, `ChartData.RULES` and `strings.xml`
  pattern widget description note, `build.sh` 71 / 3.49,
  `Api.USER_AGENT` `btmm-adr-widget/3.49`.
- Checks: JVM checks for `mpLevel` (confirmed level, waiting box skipped,
  no box -> none, last 72 candles) and any new pure helper; all 8 JVM
  tests; `widget-layout-test` (new ids); build; deploy pattern
  (backup `BTMMAdrWidget-v3.48-code70.bak` in both phone folders, sha256
  match, `termux-open`).

### Server alerts (new `alerts/master_pattern.mjs`)

- JS port of `MasterPattern.java`: `detect(cs)` -> list of
  `{start, end, hi, lo, centre, confirmed, leg1, leg2, leg1Low,
  leg2High}` (3-bar swings both sides, simple zigzag, contraction = 2
  lower swing highs + 2 higher swing lows, overlap merge, 20-bar legs,
  last 5 boxes). `cs` rows are `[t, o, h, l, c]` (server chart format).
- `runMasterPatternAlerts(st, now)` (pure, no E8 calls): pairs = the
  monitored list `st.selected` (same list as `/api/charts`, max 12);
  time frames H1 (`st.h1charts.symbols[X].h1`), M15
  (`st.m15charts.symbols[X].m15`), H8 (`st.h8charts.symbols[X].h8`);
  **closed candles only** (`t + tfSec <= now`, tfSec 3600 / 900 / 28800),
  so the forming candle never fires and a box never repaints. No M1
  alerts.
- State `st.mpAlerts = { v: 1, seen: { "<TF>|<SYM>|<boxStartTs>|<boxEndTs>|<kind>": ts } }`
  (pruned to the 400 newest). Initialised in `runCheck` like
  `st.pairAlerts` (only when missing; never clears `st.alerts`).
- **Alert 1 `kind: "confirmed"`:** once per box, on the first run whose
  closed candles confirm it (leg 1 low below the box low, then leg 2
  high above the box high). id `mp-<SYM>-<TF>-C-<boxStartTs>-<leg2Ts>`,
  `candleTs` = the leg 2 candle time. Body: `Box confirmed. Sensitive
  level 1.27025 (box 1.27005-1.27044). Leg 1 low 1.26980, leg 2 high
  1.27090. Price 1.27060.`
- **Alert 2 `kind: "level"`:** once per box, the first later closed
  candle (bar index > leg 2) that trades across the centre level
  (`low <= centre <= high`). id `mp-<SYM>-<TF>-L-<boxStartTs>-<barTs>`.
  Body: `Back at the sensitive level 1.27025 (box 1.27005-1.27044).
  Box confirmed 10:00 ET. Price 1.27030.`
- Shape: `{id, type: "mp", kind, sym, name, tf, t, candleTs, level:
  centre, boxHi, boxLo, prec, price: close, leg1Low, leg2High, leg1Ts,
  leg2Ts, title: "Master Pattern · <SYM> <TF>", body}`.
- `worker.mjs` `runCheck`: call `runMasterPatternAlerts(st, now)` after
  the Pair Chart alert block; `if (offSwitch.off) a.muted = true`; add
  to `newAlerts` (newest first, same 100 cap). Alerts ON/OFF master
  switch and the kill switch (it turns `alerts_off` off) mute them; the
  three Pair Chart group switches do not touch MP alerts.
- Terms / pages: `alerts/termux-client.mjs` accepts `type === "mp"` in
  `alertTitle` / `alertBody` (phone copy updated + `sv restart
  btmmhack-alertclient`); `/` page alert list (`high_low_page.mjs`)
  shows `a.body` for `type === "mp"`; `ai_desk.mjs` alertRow already
  reads sym / tf / level / price; `GET /api/status` shows them with the
  other alerts.
- Test route: `POST /api/test-alert {"tool":"mp"}` (UI key) adds a test
  MP alert (`test: true`, type `mp`, title + body) so the phone
  notification can be checked at once.
- Tests: new `alerts/master-pattern-test.mjs` (detect on the same
  synthetic contraction as the Java test: box high / low / centre, leg
  bars, waiting box, trend, empty; confirmed alert once; waiting box no
  alert; level alert once after confirm; forming candle ignored;
  dedupe across runs; muted when alerts OFF; last 5 boxes). Re-run
  `test`, `test-e2e`, `phone-server-test`, `chart-test`,
  `pair-alerts-test`, `desk-test`, `pattern-test`, `tracker-test`,
  `box-test`, `asia-report-test`, `news-test`, `local-ai-test`,
  `kill-switch-test`, `trade-plan-test`.
- Deploy: backups `*.bak-mp` in `~/btmmhack-server/scripts`, upload
  `master_pattern.mjs` (new) + `worker.mjs` + `high_low_page.mjs` +
  `termux-client.mjs` (to `~/btmmhack-alerts/`), `node --check`, sha256
  match, `sv restart btmmhack-server` + `btmmhack-alertclient`; live:
  `/health`, `/api/status`, test-alert `mp`, phone notification seen.

## Not in this build

- Buy / sell arrows, M1 alerts, MP drawing on Renko / Range / P&F.
- The High/Low Break widget is gone (v3.45), so it is left out.
- No orders, no trade API. Research UI only. Not financial advice.

## Built (2026-12-26 18:55–18:56 UTC)

User picks (~18:15 UTC): **M3** mini card, **P1** Pattern Agent MP cell,
**both** alert kinds, **one global** MP switch for all Pair Chart cards
(`chart_mp_on`).

- App v3.49 (code 71), 280,120 B, sha256
  `1f5218c58393945d0ece53430086c6c382459c4a10068b065d455ab34e3121b5`:
  - `MasterPattern.mpLevel(cs)` (centre of the newest confirmed box in the
    last 5, `NaN` when none); `PatternData.tfSec(tf)` + `closed72(cs, sec,
    nowSec)`.
  - `ChartDraw.renderMini(..., boxes, mp)` + `drawMiniMasterPattern` /
    `drawMiniMasterPatternSlots` / `drawMasterPatternMini`: grey box (solid
    confirmed, dashed waiting) + orange dot on the right edge at the
    sensitive level; no line, no text; H1 / H8 last + this period, M15 / M1
    window slots.
  - `ChartWidgetProvider`: `chart_mp_on` for all Pair Chart cards; the MP
    chip on any full card toggles it and calls `renderAll`; full cards keep
    look B; old `chart_mp_<id>` keys are not read.
  - `PatternAgentWidgetProvider` + `res/layout/widget_pattern.xml`: `MP`
    column after RECORD (`p_h_mp`, `p_mp`; weights 1.16 / 0.60 / 1.22 /
    0.72 / 0.76 / 1.10), orange `#FFB256` on `pattern_cell_mp` (`#4A361E`),
    grey `—` on the grey cell when none; value from `MasterPattern.mpLevel`
    on the last 72 closed candles of the card pair + TF; part of the render
    signature. Help texts (`ChartData.RULES`, `MainActivity`, `strings.xml`);
    `build.sh` 71 / 3.49; `Api.USER_AGENT` `btmm-adr-widget/3.49`.
  - New `test/MasterPatternJvmTest.java`; `./build.sh` OK (badging 71 /
    3.49); all 9 JVM tests pass; `node alerts/widget-layout-test.mjs` exit
    0 (21 layouts, 7 infos, 0 bad).
  - Phone 18:56 UTC: was code 70 (v3.48); backups
    `BTMMAdrWidget-v3.48-code70.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK both folders sha256 match;
    `termux-open` rc 0. Installed app still code 70 until the user taps
    Update. Not seen yet: the install, the M3 mini-card drawing, the MP
    cell (check the price at the smallest card size), the global MP chip.
- Server (code v2.2): new `alerts/master_pattern.mjs` (JS port of
  `detect`, `etHHMM`, `runMasterPatternAlerts`, `emptyMasterPatternAlerts`,
  `MP_KINDS = ["confirmed", "level"]`, `MP_MAX_AGE_SEC = 1800`,
  `MP_SEEN_KEEP = 400`); `worker.mjs` block 6c3 (muted by alerts OFF /
  kill switch only); `phone_server.mjs` test tool `mp`;
  `termux-client.mjs` + `high_low_page.mjs` accept `mp`. New
  `alerts/master-pattern-test.mjs` 51 PASS; `phone-server-test.mjs` 90
  PASS; other server tests pass except two existing `test-e2e.mjs` checks
  (real-clock H8 bucket; "exactly one script block" — not from this
  change). Phone 18:55 UTC: 6 files uploaded sha256 match, both services
  restarted, `/health` ok (v 2.2, tick ok 12.8 s, stateAlerts 53), state
  has `mpAlerts` (6 seen keys); test alert `mp` →
  `test-TEST-H1-C-1798311334` / `test-TEST-H1-L-1798311334`; alert client
  log shows both pushed (`Master Pattern · TEST H1`). The phone shade was
  not seen from Termux. Not financial advice.

### Follow-up (app v3.50, code 72, 2026-12-26 19:19 UTC)

User: "the mini chart cards must show candles and it must be optimized".
The four mini renderers now draw candlesticks (wick + body, blue up / red
down) instead of the close-price line: newest `miniCandleSlots(plot)` slots
only (2.6 dp per slot, 12 to 48 candles: 1x1 -> 25, 2x2 -> 48), visible
range only, gold band and MP box (M3) clipped to the visible window, two
reused paints, float rects only. New `MiniCandlesJvmTest`, all 10 JVM tests
pass. APK 280,120 B, sha256
`47345e5313d5108eac4239e6d5bff9dcdf7005fc8f8852709a5ca4a9eba6aaa1`;
backups `BTMMAdrWidget-v3.49-code71.bak`; installer opened 19:19 UTC;
installed app still code 71 until Update. Not seen on the phone yet.

### Follow-up 2 (app v3.51, code 73; server master_pattern.mjs 6 boxes, 2026-12-26 19:40 UTC)

User: chip on the Pair Chart cards that cycles how many Master Pattern boxes
are shown: 1 tap = 1 box (the first / oldest), 2 taps = 2 boxes (the two
oldest), ... 6 taps = 6 boxes (oldest to newest), the 7th tap back to 1;
"in the order of the oldest Master pattern building up to the most recent".

- `MasterPattern.java`: `MAX_BOXES = 6` (was 5). New `nextBoxCount(cur)`
  (1 -> ... -> 6 -> 1), `boxCount(v)` (clamp 1..6), `firstBoxes(boxes,
  count)` (first count boxes, oldest first; clamped; fewer -> all; never
  null). `mpLevel` reads the newest confirmed box of the last 6.
- `ChartDraw.java`: `render(...)` / `renderMini(...)` take `int mpBoxes`
  (old overloads = `MAX_BOXES`). Full cards: `mpb = firstBoxes(detect, n)`
  -> only those boxes draw (box, orange line, legs); price tag + "sensitive
  level" on the newest shown confirmed box. Mini cards: `drawMasterPattern
  Mini(..., maxBoxes)` draws the first `maxBoxes` boxes (oldest first) that
  touch the visible window.
- `ChartWidgetProvider.java`: chip `w_mpn` right of MP, text `MP n`, blue
  with MP on / grey with MP off; tap = `ACTION_MPN`
  (`btmmchart://mpn/<id>`, req `appWidgetId * 10 + 10`) -> next count ->
  `renderAll`. Global pref `chart_mp_count` (default 1, clamped 1..6),
  cleared signatures, included in `signature(...)`; `buildViews` /
  `buildMini` pass `mpBoxes`.
- `alerts/master_pattern.mjs`: `MP_MAX_BOXES = 6`; JS test updated (6 boxes
  kept, 6 confirmed keys). Texts: help paragraph `MASTER PATTERN BOX COUNT
  CHIP (v3.51)`, `ChartData.RULES`, `strings.xml`; build 73 / 3.51.
- Checks: build OK (73 / 3.51); all 10 JVM tests pass (`MasterPatternJvmTest`
  `sixBoxes()` + `firstBoxes` / `nextBoxCount` / `boxCount` checks);
  `master-pattern-test` all checks passed; widget-layout 21 files 0 bad.
  APK 280,120 B, sha256
  `b27324c595de653c0f1152f5e6b27cee89d7ad43e366daabce1603a3347e48a5`.
- Server 19:38 UTC: `master_pattern.mjs` sha256 `e202593d…7503c4b` (backup
  `.bak-v351`), restarted (pid 5758), `/health` ok (v2.2, tick ok).
- Phone 19:39 UTC: was code 72; backups `BTMMAdrWidget-v3.50-code72.bak`;
  installer opened; installed app still code 72 until Update. Not seen on
  the phone yet. Not financial advice.
