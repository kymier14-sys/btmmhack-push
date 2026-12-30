# Market Reversal Alerts (TODO item 15) — design — 2026-12-26

Status: built + deployed 2026-12-26 18:55 UTC (server code v2.2; app v3.49 holds the Master Pattern item). User picked A (SHIFT + RE-TEST), watch-list pairs H1 + M15 + H8, lookback 5 bars. Preview:
`shots/preview_market_reversal_options.png` (1,352 x 2,071, 289,432 B,
sha256
`ae6d9629f5dbcda248e4780d6355397099c08893250856bea15209dea4f0148d`;
generator `btmm_desk/tools/mock_market_reversal_options.py`, sha256
`8284fa2e4cfe7fb454f130b98c0afc5a2e5e9438ab9faf67c17690392d2a55a5`;
PIL drawing, not a phone screenshot).

User (~17:15 UTC 2026-12-26): "do the market reversal alerts" = item 15 on
the list (link added 2026-12-25 ~19:20 UTC: MQL5 product 46295, "Market
Reversal Alerts", MT4 indicator, 69 USD, v5.10, The Market Structure
Trader) = item 2 of the "what's next" list.

## The product (as described on its pages)

- As price makes a new high or low, the indicator draws a rectangle on
  the last opposite-colour candle: the short-term structure that holds
  the move (in an up move the last down candle = support; in a down move
  the last up candle = resistance).
- It trails the rectangle along with price as the move goes on ("the
  tightest structure level in play").
- When price closes back through the rectangle, market structure has
  shifted: the rectangle becomes a solid block and an alert fires.
- A second alert fires when price returns to re-test the reversal zone
  and pushes away again ("when price closes higher than the initial break
  in market structure for a second time").
- Product options not copied here: all / longs only / shorts only / by
  pair trend; pop-up, push, email; higher-timeframe rectangles on lower
  time frames; aggressive mode; "wicks to the left"; bars before re-test.

Our scope: phone alerts only. No orders, no e-mail, no trend filter, no
drawing on the cards in this build.

## Rule (one pair + one time frame, closed candles only) — as simulated

Constants: `LOOKBACK = 5`, `PAUSE = 1`, `MAX_BARS = 20`.

- New high = high above the highest high of the 5 closed bars before;
  new low = low below the lowest low of the 5 closed bars before.
- Up leg: each new high sets the support rectangle = high and low of the
  last DOWN candle (close < open) at or before that bar. Each new high
  replaces it (the rectangle trails price).
- **SHIFT SHORT**: a candle closes below the rectangle low. The rectangle
  becomes the reversal block (zone = rectangle high / low; break close =
  the close of the break candle; break bar = that bar). The leg is down.
- Down leg: each new low sets the resistance rectangle = high and low of
  the last UP candle (close > open). **SHIFT LONG**: a candle closes above
  the rectangle high.
- Direction at the start of the data: first candle colour (close > open =
  up leg, close < open = down leg).
- **RE-TEST**: watched from bar `break + 1 + PAUSE` (so bar `break + 2`
  with PAUSE = 1) up to `MAX_BARS` (20) bars after the break bar. Fires
  when price has traded back into the block (SHORT block: high >= block
  low; LONG block: low <= block high) and the candle closes beyond the
  break close (SHORT: close < break close; LONG: close > break close).
  Cancelled if a candle closes through the far side of the block first
  (SHORT: close > block high; LONG: close < block low = failed shift) or
  after 20 bars. One re-test per block.

Sample chart in the preview (GBP/USD H1, 61 bars, sample data):
SHIFT SHORT at bar 28 (zone 1.27014-1.27050, break close 1.26990, price
1.26990); RE-TEST SHORT at bar 35 (price 1.26985); SHIFT LONG at bar 47
(zone 1.26864-1.26900, break close 1.26904, price 1.26904); RE-TEST LONG
at bar 52 (price 1.26922).

## Options (pick one)

- **A — SHIFT + RE-TEST (recommended):** both alerts, two phone
  notifications per reversal.
- **B — SHIFT only:** one alert per structure break.
- **C — RE-TEST only:** one alert per reversal, sent later (the confirmed
  one; the break sends nothing).

Alert texts (all options):

- title: `Market Reversal · GBPUSD H1`
- SHIFT: `Shift SHORT: closed below the zone 1.27014-1.27050. Price
  1.26990.` / `Shift LONG: closed above the zone 1.26864-1.26900. Price
  1.26904.`
- RE-TEST: `Re-test SHORT: back in the zone 1.27014-1.27050 and closed
  below 1.26990. Price 1.26985.` / `Re-test LONG: back in the zone
  1.26864-1.26900 and closed above 1.26904. Price 1.26922.`

## Server plan (after the pick)

### New `alerts/reversal_alerts.mjs`

- `simulate(cands, opts)` (pure, same as the preview): rows `[t,o,h,l,c]`
  or `{t,o,h,l,c}`; returns `{alerts, blocks, trail}`. Alert: `{i, kind:
  "shift"|"retest", dir: "LONG"|"SHORT", zoneHi, zoneLo, breakClose,
  candle, blockIdx}`.
- `runReversalAlerts(st, now, opts)` (pure, no E8 call):
  - pairs = `st.selected` (watch list, same list as `/api/charts`, max
    12); time frames H1 (`st.h1charts.symbols[X].h1`, 3600 s), M15
    (`st.m15charts.symbols[X].m15`, 900 s), H8 (`st.h8charts.symbols[X].h8`,
    28800 s); rows `[t,o,h,l,c]`, sorted, one row per time.
  - closed candles only (`t + tfSec <= now`): the forming candle is
    ignored, so an alert never repaints.
  - state `st.revAlerts = { v: 1, syms: { "H1|GBPUSD": { lastBar } } }`.
    The walk is re-run over the saved window each tick (deterministic);
    only bars with `t > lastBar` alert. First look stores `lastBar` and
    sends nothing. Bars that closed more than `REV_MAX_AGE_SEC` (1800 s)
    before `now` do not alert (no burst after downtime). Pairs not
    selected are dropped from `st.revAlerts.syms`.
  - `opts.kinds` = `["shift","retest"]` (A), `["shift"]` (B),
    `["retest"]` (C) — one constant in the module (`REV_KINDS`).
- Alert record:
  `{ id: "rev-<SYM>-<TF>-S-<barTs>" | "rev-<SYM>-<TF>-R-<barTs>", type:
  "rev", kind: "shift"|"retest", dir: "LONG"|"SHORT", side: dir ===
  "SHORT" ? "HIGH" : "LOW", leg: kind, edge: dir + " zone", sym, name, tf,
  tfSec, t: now, candleTs: barTs, zoneHi, zoneLo, level: (zoneHi + zoneLo)
  / 2, breakClose, price: close, prec, pip, title, body }` (`muted` is
  added by the caller).

### `alerts/worker.mjs`

- Import `runReversalAlerts`; init `st.revAlerts` when missing (like
  `st.pairAlerts`; never clears `st.alerts`).
- In `runCheck`, right after the Pair Chart alerts block (6c) and in its
  own try/catch: `const rev = runReversalAlerts(st, now); for (const a of
  rev) { if (offSwitch.off) a.muted = true; newAlerts.push(a); }`. No
  extra E8 call (charts are refreshed above). The 3 group switches
  (week / month / asia) do not touch reversal alerts: only alerts OFF
  (all 3 off, the same flag the phone client reads as `alertsOff`) and
  the kill switch (it turns `alerts_off` off) mute them.
- `/api/status` already returns `st.alerts`.

### Phone routes and clients

- `alerts/termux-client.mjs`: add `"rev"` to the type list in
  `alertTitle` / `alertBody` (title and body pass through). Phone copy
  `~/btmmhack-alerts/termux-client.mjs` updated and `sv restart
  btmmhack-alertclient`.
- `alerts/high_low_page.mjs` `alertText(a)`: for `type === "rev"` return
  `(a.name || a.sym) + " " + (a.body || a.title || "")`. Row colour: the
  existing `a.side` rule gives red for HIGH (SHORT) and blue for LOW
  (LONG).
- `alerts/ai_desk.mjs` `alertRow`: already reads `sym`, `tf`, `leg`,
  `edge`, `level`, `price`, `prec` (leg = shift / retest, edge = "SHORT
  zone"); check the desk brief text, no change expected.
- `alerts/phone_server.mjs`: `TEST_ALERT_TOOLS` adds `"rev"`;
  `buildTestAlerts("rev", now)` returns one test SHIFT SHORT and one test
  RE-TEST SHORT alert (pair `TEST`, `test: true`, type `"rev"`, same
  shape); `runTestAlert` result tool name `"rev"`; bad-request text
  "tool must be all, legA, legB or rev" (tests updated).

### Tests

- New `alerts/reversal-alerts-test.mjs`: the 4 alerts of the sample
  series (kind, dir, zone, break close, price, bar); a plain trend gives
  no alert (the rectangle only trails); failed shift (close back through
  the far side) gives no re-test; no re-test after 20 bars; 1-bar pause;
  forming candle ignored; second run with the same data gives 0 alerts;
  first look sends nothing; bars older than 30 min do not alert; dropped
  pairs lose state; kinds filter B / C; H1 / M15 / H8 sources with rows
  `[t,o,h,l,c]`; alert text and shape; `termux-client` `alertTitle` /
  `alertBody` for `type: "rev"`; `high_low_page` `alertText`; test-alert
  `rev`; worker mutes rev alerts when alerts are OFF and keeps them when
  a group switch is off.
- Update `phone-server-test.mjs` (tool list, bad-request text), and any
  e2e fixture that now produces rev alerts (`test-e2e.mjs` alert counts
  — check; the fixtures must stay realistic, adjust the expected counts
  only if the new alert is correct). Run: `test`, `test-e2e`,
  `phone-server-test`, `chart-test`, `pair-alerts-test`, `desk-test`,
  `tracker-test`, `box-test`, `trade-plan-test`, `pattern-test`,
  `asia-report-test`, `news-test`, `local-ai-test`, `kill-switch-test`.

### Deploy (server only, no app change)

- Backups `~/btmmhack-server/scripts/*.bak-rev` (`worker.mjs`,
  `high_low_page.mjs`, `phone_server.mjs`, `termux-client.mjs`) and
  `~/btmmhack-alerts/termux-client.mjs.bak-rev`.
- Upload new `reversal_alerts.mjs` + changed `worker.mjs`,
  `high_low_page.mjs`, `phone_server.mjs`; `termux-client.mjs` to
  `~/btmmhack-alerts/`; `node --check`; sha256 match both sides;
  `SVDIR=$PREFIX/var/service sv restart btmmhack-server` and
  `btmmhack-alertclient`; live checks: `/health`, `/api/status`
  (`revAlerts`, `lastRun`), `POST /api/test-alert {"tool":"rev"}` →
  phone notification seen.
- Docs: `alerts/README.md`, root `README.md`, `btmm_desk/README.md`,
  `termux-link/README.md`, `termux-link/STATUS.txt`, this spec, TODO
  item 15.

## Not in this build

- Chart drawing on the Pair Chart cards (the rectangles): a card look
  needs its own 3-option preview first; say if you want it.
- Direction filter (longs only / shorts only / pair trend),
  higher-timeframe rectangles on lower time frames, e-mail / pop-up
  alerts, M1 candles, a trend arrow.
- No orders, no trade API. Research only. Not financial advice.

## Built (2026-12-26 18:55 UTC)

User picks (~18:15 UTC): **A** SHIFT + RE-TEST, H1 + M15 + H8, lookback 5
bars, no 4th switch on the `/` page.

- `alerts/reversal_alerts.mjs`: as planned above
  (`simulate`, `runReversalAlerts`, `emptyReversalAlerts`, `normCandles`,
  `reversalAlertText`; `REV_KINDS = ["shift", "retest"]`,
  `REV_LOOKBACK = 5`, `REV_PAUSE = 1`, `REV_MAX_BARS = 20`,
  `REV_MAX_AGE_SEC = 1800`).
- `alerts/worker.mjs`: imports, state init, block 6c2 after the pair
  alerts; muted by alerts OFF and the kill switch only.
- `alerts/phone_server.mjs`: `TEST_ALERT_TOOLS = ["legA", "legB", "rev", "mp"]`;
  test `rev` = SHIFT SHORT + RE-TEST SHORT (TEST H1, zone 1.27014-1.27050,
  break close 1.26990); bad request text updated.
- `alerts/termux-client.mjs`: `alertTitle` / `alertBody` accept `rev`.
- `alerts/high_low_page.mjs`: `alertText` shows the body for `rev`.
- `alerts/reversal-alerts-test.mjs` 51 PASS; `phone-server-test.mjs` 90
  PASS; other server tests pass except two existing `test-e2e.mjs` checks
  (real-clock H8 bucket; "exactly one script block" — not from this
  change).
- Phone 18:55 UTC: backups `worker.mjs.bak-v349`,
  `phone_server.mjs.bak-v349`, `high_low_page.mjs.bak-v349`
  (`~/btmmhack-server/scripts/`), `termux-client.mjs.bak-v349`
  (`~/btmmhack-alerts/`); 6 files uploaded (with the Master Pattern
  files), sha256 match, `node --check` ok; both services restarted;
  `/health` ok (v 2.2, tick ok 12.8 s, stateAlerts 53); state has
  `revAlerts`; test alert `rev` → `test-TEST-H1-S-1798311334` /
  `test-TEST-H1-R-1798311334`; alert client log shows both pushed
  (`Market Reversal · TEST H1`). The phone shade was not seen from
  Termux. Not financial advice.
