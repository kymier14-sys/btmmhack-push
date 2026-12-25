# YouTube box pattern backtest on NASDAQ and Bitcoin (2026-12-23, TEMPORARY parameters)

Question: does the box pattern from the @BTMMHACK screenshots (see
`yt_patterns_report.md`) work on NSDQ and BTCUSD across timeframes, when the
trades are walked on 1-minute candles?

The parameters below are **temporary**: they are a first reading of the
screenshots and can change. They sit in one block (`TEMP_PARAMS`) at the top of
`btmm_desk/scripts/yt_box_backtest.py`.

Not financial advice. In-sample research; no forward test yet.

## 1. Data and speed

E8 Markets MCP, 1-minute candles, one call per symbol (2026-12-23 05:22 UTC),
saved by `fetch_1m_data.py`:

| Symbol | 1m bars | Window (UTC) | Fetch time | File |
| --- | ---: | --- | ---: | --- |
| NSDQ | 215,807 | 2026-05-17 22:00 .. 2026-12-23 05:22 | 5.5 s | `data/1m_6m_NSDQ.json` (15.0 MB) |
| BTCUSD | 316,260 | 2026-05-17 05:23 .. 2026-12-23 05:22 | 8.1 s | `data/1m_6m_BTCUSD.json` (22.9 MB) |

Every timeframe is built by resampling these 1m bars: 5m, 15m, 30m, 1h, 4h,
1D. Every open trade is then walked forward minute by minute on the 1m bars:
the first minute that touches stop or target gives the exit; if one minute
touches both, the stop wins. The whole run (240 grid settings + 180
sensitivity settings, 311,467 trades) takes about 17 s.

## 2. Rule tested (temporary parameters)

Box = high and low of the previous `box_bars` closed bars of the timeframe.
Mid line = 50 % of the box.

| Variant | Signal | Stop | Target |
| --- | --- | --- | --- |
| `trap_short` | bar high > box high and the bar closes back inside the box -> SELL at the close | sweep high + 5 % of box height | box low (opposite edge) |
| `trap_long` | mirror: low < box low, close back inside -> BUY | sweep low - 5 % of box | box high |
| `trap_both` | both of the above; a bar that sweeps both edges and closes inside is skipped | as above | as above |
| `break_both` | close above box high -> BUY / below box low -> SELL | edge -/+ 25 % of box height | edge + / - box height (measured move) |
| `mid_both` | close crosses the 50 % line: above -> BUY, below -> SELL | opposite box edge | the box edge on that side |

Temporary settings: `box_bars` 8, 16, 32, 64; cost 2 % of R (0.02 R); one
trade at a time per setting; if neither stop nor target hits, exit at market
after `timeout_bars` 2 x box length. Split: train before 2026-10-01 00:00 UTC,
test from 2026-10-01 00:00 UTC (137 days train, 83 days test).

R = price distance from entry to stop. `sumR` = total R after cost; `PF` =
gross win / gross loss.

## 3. Results

240 grid settings, 150,832 trades. 36 trades (2 per symbol / timeframe /
variant) were re-run with a separate bar-by-bar loop: 36/36 matched.

### All variants (both symbols, all timeframes, all box sizes)

| Variant | Trades | sumR | Positive configs | Robust (train > 0 and test > 0) |
| --- | ---: | ---: | ---: | ---: |
| `trap_short` | 24,492 | **+1,790.8** | 31 / 48 | **17 / 48** |
| `trap_both` | 40,822 | +38.2 | 15 / 48 | 9 / 48 |
| `trap_long` | 25,813 | -1,415.7 | 5 / 48 | 1 / 48 |
| `break_both` | 32,654 | -782.3 | 21 / 48 | 6 / 48 |
| `mid_both` | 27,051 | -794.7 | 15 / 48 | 5 / 48 |

### By symbol (short the sweep of the box high)

| Symbol | Trades | sumR | Positive configs |
| --- | ---: | ---: | ---: |
| NSDQ | 11,383 | +846.1 | 18 / 24 |
| BTCUSD | 13,109 | +944.7 | 13 / 24 |

### By timeframe (`trap_short`, box 8/16/32/64 together)

| TF | Trades | sumR | Positive configs |
| --- | ---: | ---: | ---: |
| 5m | 15,245 | +1,351.1 | 8 / 8 |
| 15m | 5,140 | +148.2 | 4 / 8 |
| 30m | 2,533 | +107.7 | 6 / 8 |
| 1h | 1,277 | +155.1 | 6 / 8 |
| 4h | 271 | +36.4 | 5 / 8 |
| 1D | 26 | -7.8 | 2 / 8 (sample too small: 3 trades on box 16) |

### By box size (`trap_short`)

| box_bars | Trades | sumR | Positive configs |
| --- | ---: | ---: | ---: |
| 8 | 10,697 | +788.6 | 9 / 12 |
| 16 | 6,861 | +423.7 | 7 / 12 |
| 32 | 4,329 | +338.4 | 7 / 12 |
| 64 | 2,605 | +240.1 | 8 / 12 |

Smaller boxes give more trades and more total R; every box size stays
positive overall.

### Primary table: `trap_short`, box 16 bars, one setting per symbol and TF

| Symbol | TF | n | Win % | avg R | sumR | PF | TP / SL / time | Train sumR | Test sumR |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| NSDQ | 5m | 1,956 | 23.5 | +0.095 | +185.40 | 1.12 | 351 / 1,471 / 134 | +92.06 | +93.35 |
| NSDQ | 15m | 676 | 23.4 | -0.034 | -22.76 | 0.96 | 118 / 506 / 52 | -40.19 | +17.43 |
| NSDQ | 30m | 333 | 24.3 | +0.013 | +4.20 | 1.02 | 65 / 246 / 22 | -39.37 | +43.57 |
| NSDQ | 1h | 172 | 25.0 | +0.282 | +48.58 | 1.38 | 36 / 124 / 12 | +20.67 | +27.90 |
| NSDQ | 4h | 40 | 27.5 | -0.044 | -1.76 | 0.94 | 7 / 29 / 4 | -4.41 | +2.65 |
| BTCUSD | 5m | 2,298 | 26.8 | +0.070 | +160.73 | 1.09 | 447 / 1,664 / 187 | +60.53 | +100.20 |
| BTCUSD | 15m | 780 | 28.1 | +0.081 | +63.28 | 1.11 | 162 / 550 / 68 | +14.05 | +49.23 |
| BTCUSD | 30m | 361 | 26.0 | +0.091 | +32.78 | 1.12 | 78 / 263 / 20 | +20.12 | +12.66 |
| BTCUSD | 1h | 197 | 21.3 | -0.218 | -43.01 | 0.73 | 33 / 154 / 10 | -40.53 | -2.48 |
| BTCUSD | 4h | 42 | 28.6 | -0.060 | -2.53 | 0.92 | 10 / 29 / 3 | -13.17 | +10.64 |

How to read it: the win rate is low (21-29 %) and the average win is large.
The stop sits just above the sweep high; the target is the far side of the
box. Because entry is inside the box, R is small against a target of almost
one full box. `trap_short` makes money when that small stop is hit less often
than the box-height target needs. Longest losing run in the table: 23 (NSDQ
5m, box 16).

### Robust settings (`trap_short`, positive in train and test, n >= 20 full, >= 8 each half)

17 of 48:

| Symbol | TF | box | n | Win % | avg R | sumR | PF | TP / SL / time | Train | Test |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| NSDQ | 5m | 8 | 2,991 | 29.7 | +0.110 | +330.32 | 1.16 | 680 / 2,051 / 260 | +181.95 | +148.37 |
| BTCUSD | 5m | 8 | 3,695 | 31.9 | +0.083 | +305.94 | 1.12 | 914 / 2,453 / 328 | +195.68 | +110.26 |
| BTCUSD | 5m | 32 | 1,406 | 23.9 | +0.168 | +235.69 | 1.22 | 244 / 1,060 / 102 | +122.92 | +112.77 |
| NSDQ | 5m | 16 | 1,956 | 23.5 | +0.095 | +185.40 | 1.12 | 351 / 1,471 / 134 | +92.06 | +93.35 |
| BTCUSD | 5m | 16 | 2,298 | 26.8 | +0.070 | +160.73 | 1.09 | 447 / 1,664 / 187 | +60.53 | +100.20 |
| BTCUSD | 15m | 8 | 1,228 | 32.8 | +0.101 | +124.10 | 1.15 | 308 / 799 / 121 | +52.09 | +72.01 |
| BTCUSD | 5m | 64 | 793 | 20.2 | +0.109 | +86.27 | 1.13 | 114 / 628 / 51 | +30.36 | +55.90 |
| NSDQ | 1h | 32 | 119 | 24.4 | +0.532 | +63.30 | 1.69 | 22 / 89 / 8 | +25.20 | +38.10 |
| BTCUSD | 15m | 16 | 780 | 28.1 | +0.081 | +63.28 | 1.11 | 162 / 550 / 68 | +14.05 | +49.23 |
| NSDQ | 30m | 64 | 140 | 20.7 | +0.387 | +54.20 | 1.48 | 21 / 111 / 8 | +25.20 | +29.10 |
| NSDQ | 1h | 64 | 72 | 25.0 | +0.680 | +49.00 | 1.89 | 11 / 54 / 7 | +20.40 | +28.60 |
| NSDQ | 1h | 16 | 172 | 25.0 | +0.282 | +48.58 | 1.38 | 36 / 124 / 12 | +20.67 | +27.90 |
| BTCUSD | 15m | 32 | 463 | 23.8 | +0.099 | +45.90 | 1.13 | 84 / 350 / 29 | +6.20 | +39.70 |
| NSDQ | 30m | 32 | 216 | 21.3 | +0.195 | +42.20 | 1.25 | 33 / 168 / 15 | +3.40 | +38.80 |
| BTCUSD | 30m | 16 | 361 | 26.0 | +0.091 | +32.78 | 1.12 | 78 / 263 / 20 | +20.12 | +12.66 |
| NSDQ | 30m | 8 | 502 | 30.7 | +0.063 | +31.60 | 1.09 | 120 / 330 / 52 | +16.40 | +15.20 |
| NSDQ | 4h | 8 | 62 | 27.4 | +0.144 | +8.90 | 1.20 | 14 / 44 / 4 | +2.50 | +6.40 |

### Sensitivity of the temporary knobs (`trap_short`, box 8 or 16)

Grid: stop buffer 0 / 0.05 / 0.10 of the box x timeout 1 / 2 / 4 bars x 5 TFs
x 2 box sizes x 2 symbols = 180 settings (160,635 trades).

- Positive on the full sample: 125 / 180. Positive in both halves with n >= 20: 75 / 180.
- By symbol and TF (18 settings each, robust both halves): NSDQ 5m 16,
  30m 5, 1h 9, 4h 3, **15m 0**; BTCUSD 5m 16, 15m 15, 30m 11, **1h 0, 4h 0**.
- Stop buffer 0.05 stays positive in 8-10 of 20 settings per timeout cell;
  0.10 is weaker (4-9), so a tiny buffer is better than a wide one.

## 4. Verdict

- **The short side of the box sweep is the one that works in this test.**
  `trap_short` (sweep of the box high, close back inside, stop above the
  sweep, target the box low) is the only variant with a clear positive total:
  +1,790.8 R over 24,492 trades, 17 of 48 settings positive in both halves,
  and positive on both NSDQ (+846.1 R) and BTCUSD (+944.7 R). It also matches
  the author's sell-side bias in the archive.
- **5m is the strongest timeframe**, then 15m-30m on BTCUSD and 1h on NSDQ.
  4h and 1D have too few trades to judge. The edge does not appear on every
  timeframe: NSDQ 15m and BTCUSD 1h are negative.
- **The mirror (long) loses** (-1,415.7 R), and so do the **breakout** of the
  box edge (`break_both`, -782.3 R) and the **50 % line break** (`mid_both`,
  -794.7 R). In this data the box edge acts as a trap, not a breakout signal,
  and the short side only.
- **The edge is thin per trade**: avg +0.06 to +0.17 R on the robust 5m-15m
  settings, with 20-32 % win rate and losing runs of 19-23 trades. Cost is
  2 % of R; slippage on the stop and spread widening around the sweep were
  not modelled.
- **Temporary parameters**: the result was produced with one reading of the
  screenshots (stop = sweep high + 5 % box, target = opposite edge, timeout
  2 x box). The sensitivity grid shows it is not a single lucky cell (75 of
  180 settings positive in both halves), but the knobs and the box definition
  still need a decision before anything goes to a forward test.

## 5. Limits

- In-sample only (220 days, 6.5 months, one market regime). Train/test split
  by date, not walk-forward.
- 1-minute walk = stop checked before target inside the same minute
  (conservative), but no spread, commission or slippage beyond the 2 % R cost.
- Entry at the signal bar close; no limit orders at the box edge.
- 1D sample is 3 trades on box 16 (220 daily bars only).
- Every bar with a sweep is a new signal (thousands of trades per setting);
  overlapping trades across settings are expected, one trade at a time
  inside a setting.
- Results are research, not a recommendation. Not financial advice.

## 6. Files

- `btmm_desk/scripts/fetch_1m_data.py` - 1m fetch (E8 MCP, 220 days).
- `btmm_desk/scripts/yt_box_backtest.py` - the backtest (TEMP_PARAMS at the top).
- `btmm_desk/out/yt_box_backtest_summary.json` - all 240 grid rows + 180 sensitivity rows.
- `btmm_desk/out/yt_box_backtest_trades.csv` - 150,832 trades (entry, stop, target, exit, reason, R, box).
- `btmm_desk/data/1m_6m_NSDQ.json`, `btmm_desk/data/1m_6m_BTCUSD.json` - 1m data.
