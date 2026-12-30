# Asia range TYP demo bot — strategy asiatyp (step-2 Asia report setups)

Date: 2026-12-28. Status: built, selftest pass (85 checks, workspace and
phone), live on the phone (E8 SIM demo only). Script:
`btmm_desk/scripts/asia_typ_demo_bot.py`. Study:
`btmm_desk/scripts/asia_typ_study.py`.

## Request and decision

- User: "so didn't Liz just scrap this but if it's unprofitable and let's
  focus on building a bot on the Asia's report section that we have on step
  two because that's literally what I'm trying to focus on is capturing a
  type 1 type 2 type 3 setup".
- Old NSDQ demo bot (strategy `247utc`): stopped on the phone on 2026-12-28
  ~18:35 UTC with `sv down $PREFIX/var/service/btmmhack-nsdqbot`. It was
  flat, 0 trades today, no order open. Files, logs and state stay on the
  phone for history.
- New bot: trades the step-2 Asia report box (Asia range 00:00-07:00 UTC,
  the `/asia` page and `alerts/asia_report.mjs` box) and the three archive
  shapes: TYP1 (single sweep of the Asia high), TYP2 (cluster at the Asia
  high), TYP3 (M bounce off the mid after a fall to the Asia low, then a
  break of the Asia low). Pattern cards: `btmm_desk/out/yt/images/`
  (TYP3 DAX40, TYP2 ETHBTC, TYP1 USDMXN).
- Watchlist = the live watchlist in the phone KV (`state.selected`):
  **DOW, NSDQ, SP, BTCUSD, XAUUSD**. SHORT only, weekdays only (UTC
  Monday-Friday), one trade per symbol per UTC day, first signal wins.
- Decision: build and run on the SIM demo account as a forward test. The
  6-month test shows a **thin edge only**, and TYP3 lost money; TYP3 stays
  in the bot because the user asked for type 1, type 2 and type 3.

## Rule asiatyp (in `day_scan`)

- **Asia box**: High / Low of closed 5m bars 00:00-07:00 UTC of the day,
  same box as the step-2 Asia report. Needs >= 68 of the 84 bars (80 %).
  Mid = (H + L) / 2, R = H - L. `thr = max(0.25, round(0.25 * R, 1))` is
  kept for reference only.
- **Watch window**: closed 5m bars of the same UTC day, 07:00-20:00 UTC,
  Monday-Friday. Entry = close of the trigger bar (market order). Stop and
  target are attached to the entry order.
- **TYP1 (single sweep)**: a 5m bar high >= H; the first later bar that
  closes <= H (and > L) within 8 bars (40 min) and with only one touch so
  far. Entry = that close. SL = highest high of the sweep + 10 % of R.
  TP = L.
- **TYP2 (cluster)**: >= 2 bars with high >= H within 12 bars of the first
  touch; the first bar that closes <= H (and > L) triggers. Entry = that
  close. SL = highest high of the cluster + 10 % of R. TP = L.
- **TYP3 (M bounce)**: a bar high in the top 10 % of R below H, then a bar
  low in the bottom 10 % of R above L, then a bar high >= mid (M bounce; a
  later bar high >= H cancels TYP3 for the day), then a bar close < L.
  Entry = that close. SL = highest high of the bounce (including the break
  bar) + 10 % of R. TP = L - 50 % of R. If the break bar already closes at
  or below TP, the signal is skipped and the day is done.
- A close <= L before the TYP1/TYP2 entry ends their scan for the day
  (H-fail dead). The TYP1/TYP2 scan and the TYP3 scan run side by side; the
  first signal of the day wins.
- A signal whose bar is not the last closed bar (earlier bar missed) is
  skipped and the symbol is marked done for the day. A signal bar older
  than 30 s (stale) is skipped.
- **Time exit** = min(entry time + 48 bars (4 h), 20:00 UTC). Skipped when
  it is not after the entry time.

## Backtest (E8 1m data, 1m walk, spread cost once from entry)

Cost in points: DOW 3, NSDQ 1.3, SP 1, BTCUSD 20, XAUUSD 0.5.

Window 2026-06-22..2026-12-22 (183 days, 5 symbols): **401 trades, 34.9 %
wins, +0.062 R/trade, +24.7 R, PF 1.10, TP/SL/time 61/241/99, max losing
run 17.**

| group | n | win | avgR | sumR | PF |
|---|---|---|---|---|---|
| ALL | 401 | 34.9 % | +0.062 | +24.7 | 1.10 |
| train (< 2026-10-01) | 223 | 30.0 % | -0.032 | -7.2 | 0.95 |
| test (>= 2026-10-01) | 178 | 41.0 % | +0.179 | +31.9 | 1.31 |
| TYP1 | 235 | 28.9 % | +0.091 | +21.3 | 1.13 |
| TYP2 | 153 | 42.5 % | +0.034 | +5.1 | 1.06 |
| TYP3 | 13 | 53.8 % | -0.134 | -1.7 | 0.57 |
| DOW | 99 | 35.4 % | +0.034 | +3.4 | 1.06 |
| NSDQ | 76 | 38.2 % | +0.195 | +14.8 | 1.34 |
| SP | 92 | 28.3 % | -0.079 | -7.3 | 0.89 |
| BTCUSD | 71 | 36.6 % | +0.188 | +13.3 | 1.34 |
| XAUUSD | 63 | 38.1 % | +0.008 | +0.5 | 1.01 |

- Months: Jun -0.124, Jul -0.245, Aug -0.079, Sep +0.300, Oct +0.327,
  Nov +0.194, Dec -0.057 (4 of 7 positive).
- Cost x2: +0.025 R/trade, PF 1.04. Cost x3: -0.008 R/trade, PF 0.99.
  BTCUSD at spread 66.9: +0.096 R/trade, PF 1.17 (n=71).
- Full data window 2026-05-18..2026-12-28: 484 trades, 35.7 % wins,
  +0.104 R/trade, +50.2 R, PF 1.17; TYP1 +0.140 (n=281), TYP2 +0.068
  (n=186), TYP3 -0.099 (n=17).
- Conservative 5m replay of the main window (stop first inside a bar):
  401 trades, 34.2 % wins, +0.047 R/trade, PF 1.08; TYP1 +0.066, TYP2
  +0.032, TYP3 -0.127. These are the `--selftest` expected numbers.
- **Verdict:** thin edge, not a proven system. The first part of the
  window is negative and the test part carries the profit. TYP3 lost
  money. Simulated past results do not promise future profit.

## Account, sizing, guards

- Account: E8 SIM demo `SIM-MXVC10Y1F1FC`, UUID
  `2c8a3632-0d75-4c71-a952-797a3054561d`, hard-coded. No other account.
  Key: env `E8_API_KEY`, else `~/btmmhack-bot/e8_api_key`, else
  `~/btmmhack-server/env`.
- Sizing: risk 0.10 % of balance per trade, hard caps 0.25 % / $500 /
  1.00 lot, floor to 0.01 lots: `lots = floor(min(...) / (stopDist *
  usdPerPtLot) / 0.01) * 0.01`. USD per 1 price unit per 1.00 lot: DOW 5,
  NSDQ 5, SP 20, BTCUSD 1, XAUUSD 100.
- Guards: max 5 trades per UTC day (one per symbol), daily room >= 2.0 pp,
  total room >= 3.0 pp, custom daily loss <= -1.0 % (equity vs
  dailyStartBalance), account ACTIVE and not breached, market open, no
  position and no working order on the symbol, lot >= 0.01. Trip wire:
  3 losing trades in a row disables the bot until `--reset-trip`.
- The account's two manual BTCUSD short positions (1 lot each) are never
  touched. The entry gate skips any symbol that already has a position or
  working order, so BTCUSD is skipped while those positions are open.
  Other symbols' positions do not disable the bot.
- One instance at a time (lock file `trades/asia_bot.lock`). `--arm` is
  required for demo orders; without it the bot is a dry run (`_dryrun`
  files, simulated fills and exits from candles, no E8 writes).

## Orders and trade lifecycle

- `clientOrderId` `btmm-asia-<sym lowercase>-<day start epoch>` (passes
  the TRADE panel id filter). One trade per symbol per day.
- Before placing: all gates, then a read-only lookup by `clientOrderId`
  (recent orders + FILLED page 1); an existing order with that id skips
  the trade. State is saved before the place call.
- Place: one `e8_order_place` (side `sell`, type `market`, `amount`,
  `stopLoss`, `takeProfit`), never retried. Confirmed once with
  `e8_order_get`. On a timeout: one read-only lookup by clientOrderId;
  found -> adopted; not found -> bot disables itself. A clear rejection
  (e.g. market closed) clears the trade, keeps the symbol done.
- In trade: poll every 15 s (all symbols; one `e8_positions_list` call).
  When the position is gone, read the FILLED rows for the closing
  `realizedPnl` (result TP / SL from the filled `tp-` / `sl-` protective
  order), cancel leftover `sl-` / `tp-` orders only when no position is
  left on the symbol, book the trade (CSV + state), trip wire on a loss
  streak.
- Time exit: at `timeExitT + 2 s` while the position is still open, the
  close call `e8_position_close {accountId, symbol}` runs ONLY when the
  symbol has exactly one position and it is the bot's short (side and size
  match); otherwise the bot disables itself and asks for a manual close.
  Then verify once flat: flat -> book TIME; still open after the call or
  after 30 s -> disable for manual action.
- Startup reconcile handles only the open trades of the state file
  (placing without order id -> lookup, found adopted, not found cleared;
  exiting -> open again). E8 positions that are not in the state file are
  never touched.

## Files and commands

- State: `btmm_desk/trades/asia_bot_state.json` (armed),
  `asia_bot_dryrun_state.json` (dry); trades
  `btmm_desk/trades/asia_bot_trades.csv` / `_dryrun_trades.csv`; log
  `btmm_desk/out/asia_bot.log`; lock `btmm_desk/trades/asia_bot.lock`.
- Study: `btmm_desk/scripts/asia_typ_study.py` ->
  `btmm_desk/out/asia_typ_report.md`, `btmm_desk/out/asia_typ_summary.json`,
  `btmm_desk/data/asia_5m_6m.json` (5m bars of the main window + spreads,
  used by `--selftest`).
- Commands: `--selftest` (85 checks, offline), `--check` (read-only E8 link
  and account), no flag (dry run), `--arm` (SIM demo orders), `--status`,
  `--reset-trip`, `--canary --arm` (one 0.01-lot BUY with brackets on a
  free symbol, closed at once).

## Phone deploy (2026-12-28)

- Uploaded `~/btmmhack-bot/scripts/asia_typ_demo_bot.py` and
  `~/btmmhack-bot/data/asia_5m_6m.json` (md5 matches the workspace).
- Service `btmmhack-asiabot` (`$PREFIX/var/service/btmmhack-asiabot/run`:
  `exec python3 "$HOME/btmmhack-bot/scripts/asia_typ_demo_bot.py" --arm >>
  "$HOME/btmmhack-bot/out/asia_bot_stdout.log" 2>&1`, log service with
  `svlogger`, runs at boot through runsvdir; no `finish` file: the bot
  sleeps while disabled). Started 18:42:53 UTC (pid 27172).
- Phone `--selftest`: PASS 85 checks. Phone `--check` 18:42:24 UTC: CHECK
  OK; ACTIVE; balance $199,408.36; equity $199,239.05; daily room 4.00 pp;
  total room 5.62 pp; breached false; 2 positions and 2 working orders on
  BTCUSD only (manual); all 5 markets open; Asia boxes of 84 bars each
  (DOW had a TYP1 signal at 16:50 UTC, before the bot started).
- Phone `--canary --arm` 18:43:41 UTC: BUY 0.01 DOW market SL 50429.23
  TP 50580.82 (client `btmm-canary-20261228-184341`), order 0164b18f
  FILLED 50532.13, closed, flat, P&L -$0.0925, 0 protectives left to
  cancel. After: positions = the two BTCUSD shorts only, 0 working orders
  on DOW/NSDQ/SP/XAUUSD.
- Live state 18:45:05 UTC: mode armed, `lastBarT` 18:40:00 (the 18:45:03
  wake processed the bar), `done` DOW (first setup of the day was the
  16:50 bar: missed, skipped), tradesToday 0, open none, disabled none.
- No app change, no phone server change, no new route, no bot status
  widget or FLATTEN (not rebuilt).

## Limits / not checked

- No live asiatyp signal and order fill on the phone yet.
- No exchange holiday early-close calendar; an early-close day can make
  the time exit fail, the bot then disables itself (the attached SL / TP
  stays on the position).
- No slippage model beyond E8 fills; no news filter; the fixed windows and
  buffers are a simplified mechanical version of the Asia report text.
- The edge is thin; TYP3 tested negative; cost x3 removes the edge.
- Not financial advice.
