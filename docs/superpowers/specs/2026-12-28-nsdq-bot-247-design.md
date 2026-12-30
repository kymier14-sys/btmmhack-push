# NSDQ demo bot rebuild — strategy 247utc (24/7, no 100 filter)

Date: 2026-12-28. Status: built, selftest pass, live on the phone (E8 SIM
demo only). Script: `btmm_desk/scripts/nsdq_demo_bot.py` (rebuilt from
scratch; the old bot was cancelled and deleted on 2026-12-23).

## Request and decision

- User: "take away the timing window that's supposed to trade at 9:00 a.m.
  and take away the 100 level as well so I can trade 24/7 with less
  restrictions".
- The desk showed that the bot was gone and tested 4 rule versions on the
  same 6 months (2026-06-22..2026-12-22, E8 NSDQ 5m, SL 80 / TP 20 /
  cost 2):

| Rule | n | Win % | Avg pts | Net pts | PF | Train (n / avg / PF) | Test (n / avg / PF) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Old rule: near-100 + 13:30-20:00 UTC | 95 | 82.1 | +4.83 | +458.6 | 1.49 | +5.48 | +4.19 |
| Near-100, 24/7 | 294 | 76.9 | +2.09 | +613.1 | 1.18 | (n/a, +0.71) | (n/a, +3.73) |
| No 100 filter, 13:30-20:00 UTC | 441 | 69.4 | -6.14 | -2,707.4 | 0.67 | n/a | n/a |
| **No 100 filter, 24/7 (the ask)** | **1,352** | **70.7** | **-3.35** | **-4,532.3** | **0.79** | **758 / -3.72 / 0.77** | **594 / -2.89 / 0.82** |

- User pick: **"24/7, no 100 filter (as asked)"**. The bot runs on the E8
  SIM demo account for a forward test only; the loss warning is in the
  docs, the log and this spec.

## Rule 247utc

- Boxes: 90 minutes aligned to 00:00 UTC (16 per day: 00:00-01:30,
  01:30-03:00, ... 22:30-00:00), all days. No session window. No round-100
  filter.
- Clean box: 18 aligned 5-minute bars of the box, no gap. The PRIOR clean
  box gives Box High and Box Low for the next box (both known before it
  starts).
- Signal: in the next box, closed 5m bars only; first close above Box High
  = BUY, first close below Box Low = SELL. A missing 5m bar stops the scan
  (the box must be aligned from its start). The signal bar must close at
  least 5 minutes before the box ends (slots 0..16); the last bar never
  signals. One trade per box. If the first signal of the box was on an
  earlier bar that the bot did not take, the rest of the box is skipped.
- Trade: market order at the next moment after the signal bar close (the
  forming bar is dropped; a signal bar older than 30 s is skipped), with
  stop loss 80 pts and take profit 20 pts attached. Inside a bar the stop
  is checked before the target. If neither hits, time exit at box close
  via `e8_position_close`. Cost 2 pts in tests. Entry is 1 lot x
  `USD_PER_PT_LOT = 5.00` USD per point (E8 NSDQ, confirmed by the 2026-12-22
  canaries).

## Backtest warning

- Live rule (prior box clean, bars aligned from the box start so far; a gap
  later in the box does not cancel a signal already taken): **1,372 trades,
  70.2% wins, -3.65 pts/trade, -5,006.7 pts, PF 0.77, TP/SL/box
  933/198/241; train 761 / -3.81 / 0.76; test 611 / -3.44 / 0.79; all 7
  months negative** (Jun -180.9, Jul -964.5, Aug -1,569.9, Sep -186.2,
  Oct -456.0, Nov -704.0, Dec -944.5).
- Tested rule (current box must be clean too; look-ahead): **1,352 trades,
  70.7% wins, -3.35 pts/trade, -4,532.3 pts, PF 0.79, TP/SL/box
  926/192/234; train 758 / -3.72 / 0.77; test 594 / -2.89 / 0.82; all 7
  months negative** (Jun -178.1, Jul -964.5, Aug -1,487.9, Sep -186.2,
  Oct -456.0, Nov -412.6, Dec -846.3).
- The 20-pt target wins ~70% of trades, but the 80-pt stop makes the
  average negative. The bot trades the live rule (20 extra trades).

## Account and key

- E8 SIM demo `SIM-MXVC10Y1F1FC`, UUID `2c8a3632-0d75-4c71-a952-797a3054561d`,
  hard-coded in the script. No live, funded or other account.
- Key lookup: env `E8_API_KEY`, else `~/btmmhack-bot/e8_api_key`, else line
  `E8_API_KEY=` in `~/btmmhack-server/env`. Never printed, never written.

## Risk guards (same as the old bot)

- Size: 0.10% of balance per trade, hard caps 0.25% of balance / $500 /
  1.00 lot; risk per lot at 80 pts = $400; floor to 0.01 lots. At
  $199,408.41 -> 0.49 lots ($196 risk).
- Max 12 trades per UTC day (counted on the UTC date of the entry).
- No entry if: bot disabled; 12 trades today; account not ACTIVE; limits
  breached; daily room < 2.0 pp; total room < 3.0 pp; custom daily loss
  (equity vs dailyStartBalance) <= -1.0%; NSDQ market closed
  (`isMarketOpen` false); any NSDQ position open; any NSDQ PENDING or
  VALIDATED order open; any check call fails.
- Trip wire: 3 losing trades in a row -> disabled until `--reset-trip`.
  A win (P&L >= 0) resets the count.
- Orphan: a flat safety scan once per box (NSDQ positions + PENDING /
  VALIDATED NSDQ orders) while flat disables the bot. Leftover non-
  protective NSDQ working orders after a close also disable the bot.
- One instance (lock file `trades/nsdq_bot.lock`). Workspace copy is dry run
  only. `--arm` is required for demo orders.

## Order flow

- `clientOrderId` = `btmm-247utc-<box start epoch>` (passes the TRADE panel
  filter `^btmm-[a-z0-9-]{8,40}$`).
- Before placing: mark the box done, run the gates, look up the id in E8
  (recent orders + FILLED page 1). If E8 already has it -> skip, no place.
  Save the state (`open.status = "placing"`) BEFORE the place call.
- Place: one `e8_order_place` (market, amount, stopLoss, takeProfit,
  clientOrderId), never retried.
  - Clear E8 rejection (market closed, invalid, insufficient, ...): clear
    `open`, keep the box done, bot stays armed.
  - Timeout / unknown: one read-only lookup by clientOrderId. Found ->
    adopt (FILLED = open, REJECTED = clear). Not found (or lookup fails) ->
    disable the bot for manual review.
  - Reply with an order id: confirm once with `e8_order_get`; FILLED ->
    `open` with the E8 executed price.
- In trade (`open`): poll every 8 s (`e8_positions_list`). Position gone ->
  `closing`: `resolve_exit` reads the FILLED rows of the last 50 orders,
  finds the closing row (side opposite, amount == lots, time >= placedAt-5,
  `realizedPnl`), result = TIME if the bot sent the close, else TP / SL by
  the filled protective order id (`tp-...:<orderId>` / `sl-...:<orderId>`)
  or by exit price. Leftover `sl-` / `tp-` working orders are cancelled
  with `e8_order_cancel`. No close row after 60 s -> disable.
- Time exit: at box end + 2 s while the position is still open, set
  `closeSent`, save, one `e8_position_close`, verify once with
  `e8_positions_list`. Flat -> `closing` (book). Still open and no error ->
  `exiting` (poll; 30 s without flat -> disable). Still open with an error
  -> disable.
- Startup: an `open` trade in state is adopted (`placing` -> lookup, not
  found -> cleared, lookup fails -> disabled; `exiting` -> back to `open`);
  flat -> orphan scan. Disabled state: loop stays alive, reads state every
  5 s, no E8 calls. `--reset-trip` clears `disabled`, losses and lastSkip.

## Files

- State: `trades/nsdq_bot_247utc_state.json` (armed),
  `trades/nsdq_bot_247utc_dryrun_state.json` (dry).
- Trades: `trades/nsdq_bot_247utc_trades.csv` / `_dryrun_trades.csv`
  (header `closed_at_utc, mode, strategy, box_start_utc, side, lots,
  signal_close, fill_price, sl, tp, exit_price, result, pnl_usd, net_pts,
  client_order_id, order_id, opened_at_utc`).
- Log: `out/nsdq_bot.log` (`YYYY-MM-DDTHH:MM:SSZ message`).
- Lock: `trades/nsdq_bot.lock`. Phone data copy: `~/btmmhack-bot/data/
  nsdq_5m_6m.json` (for `--selftest`).

## CLI

```
python3 nsdq_demo_bot.py --selftest                 offline tests
python3 nsdq_demo_bot.py --check                    read-only E8 link + account check
python3 nsdq_demo_bot.py --strategy 247utc          dry run (no orders)
python3 nsdq_demo_bot.py --strategy 247utc --arm    SIM demo orders
python3 nsdq_demo_bot.py --status                   state files
python3 nsdq_demo_bot.py --reset-trip               clear disabled + losses
python3 nsdq_demo_bot.py --canary --arm             one 0.01-lot BUY with brackets, closed at once
```

## Selftest

1. Replay of both rule versions on `data/nsdq_5m_6m.json`, window
   2026-06-22 00:00 .. 2026-12-22 00:00 UTC (36,155 bars): tested rule must
   match 1,352 / 70.7 / -3.35 / -4,532.3 / PF 0.79 / 926-192-234 and
   train (758, -3.72, 0.77) / test (594, -2.89, 0.82); live rule 1,372 /
   70.2 / -3.65 / -5,006.7 / PF 0.77 / 933-198-241 and train (761, -3.81,
   0.76) / test (611, -3.44, 0.79); every month negative.
2. Unit checks: clean box / gap, reference levels, first signal, last bar
   skip, missing slot stops the scan, SL/TP, stop before target, TIME at box
   close, lots (0.49 / 0.12 / 1.00 cap / 0.00), client id + panel regex.
3. Fake E8 (`FakeE8`): clean BUY entry (one place call, brackets, state
   filled), same box skipped, existing clientOrderId skipped, place timeout
   not found -> disabled, timeout found -> adopted, rejection -> no retry,
   TP hit booked + CSV, time exit (one close call, protectives cancelled /
   auto-rejected, TIME, loss counted), 3 losses -> trip wire, every guard
   (12 trades, daily room, total room, breached, not ACTIVE, market closed,
   daily loss, position open, working order, limits error), orphan scans,
   startup reconcile (not found / lookup fails), dry run (no E8 writes,
   TIME -8.0 pts / -$19.60 on 0.49 lots, `_dryrun` CSV).

Result on 2026-12-28: 84 checks passed, 0 failed (`SELFTEST PASS`), in the
workspace (Python 3) and on the phone (Python 3.14.10).

## Phone deploy (2026-12-28 ~17:07 UTC)

- Uploaded `~/btmmhack-bot/scripts/nsdq_demo_bot.py` and
  `~/btmmhack-bot/data/nsdq_5m_6m.json`; sha256 match workspace.
- Loop fix (17:14:56 UTC): the first build slept to the next 5m boundary
  instead of processing the bar that had just closed. The flat wait now:
  if the last closed bar is already done, sleep to the next 5m close + 3 s;
  else wait for bar close + 3 s, then process. Fixed script sha256
  `12758d25b02b595e5b42abe6755a91ea69fa8eec7859c3094bd873ff85b9761c`,
  re-uploaded, phone compile ok, selftest 84 pass, `sv restart` pid 25151.
  Live 17:20:23 UTC: state `lastBarT` 17:05 -> 17:10 -> 17:15 at 17:15:03
  and 17:20:03 UTC, `lastScanBox` 333051 (16:30-18:00 box), `mode=armed`,
  flat, not disabled, no signal yet.
- Phone `--selftest` PASS (84 checks, both replays match).
- Phone `--check`: CHECK OK at 17:06:55 UTC — ACTIVE, balance $199,408.41,
  equity $199,115.84, daily room 4.00 pp, total room 5.56 pp, breached
  false, NSDQ market open (last 27816.77), 0 NSDQ positions, 0 working
  orders, size 0.49 lots.
- Phone `--canary --arm`: CANARY OK — BUY 0.01 NSDQ market (client
  `btmm-canary-20261228-170710`), order 62d9ebdb FILLED 27816.24, closed
  flat, P&L -$0.0485, 0 protectives left to cancel.
- Service `btmmhack-nsdqbot` (`$PREFIX/var/service/btmmhack-nsdqbot/run`:
  `exec python3 "$HOME/btmmhack-bot/scripts/nsdq_demo_bot.py" --strategy
  247utc --arm >> "$HOME/btmmhack-bot/out/bot_stdout.log" 2>&1`, log
  service with `svlogger`, runs at boot through runsvdir) started
  17:07:49 UTC. Log `~/btmmhack-bot/out/nsdq_bot.log`: `BOT START
  strategy=247utc mode=ARMED DEMO account=SIM-MXVC10Y1F1FC (2c8a3632)
  risk=0.10% sl=80 tp=20 boxes=90m UTC no window no 100 filter`.
- No app change, no phone server change, no new route.

## Limits / not checked

- No live 247utc signal and trade has been seen yet.
- No exchange holiday early-close calendar: on an early-close day a time
  exit can fail because the market is closed; the bot then disables itself
  for manual action (the attached SL / TP stays on the position).
- No slippage model beyond E8 fills; no news filter; the NSDQ daily break
  (23:55-01:05 UTC) makes the 22:30 and 00:00 boxes unclean, so those boxes
  mostly give no reference levels.
- Simulated past results do not promise future profit. The rule LOST in the
  6-month test. Not financial advice.
