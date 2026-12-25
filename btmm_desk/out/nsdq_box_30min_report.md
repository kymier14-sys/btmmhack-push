# NSDQ 5-minute: 30-minute intervals + one dedicated 8:00-9:00 box (New York time, 6 months)

Data: E8 NSDQ 5-minute candles (read-only feed), window 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (6 months, 36155 bars, fetched 2026-12-22 08:33 UTC). All clock times are New York local time (DST aware: 8:00 NY = 12:00 UTC in summer, 13:00 UTC in winter).
Train: entries before 2026-10-01. Test: entries from 2026-10-01. Cost 2 pts per trade, stop-first fill, one trade per interval (primary) or per day (variant).

Research only. Not financial advice. No orders are placed by the desk.

## 1. Rule tested

- **Dedicated box:** High and Low of the 12 five-minute candles from **08:00 to 09:00 NY** (8:00-9:00 a.m.). Clean day = all 12 candles present with no gap. These two levels are the **horizontal lines**, fixed at 9:00 NY for the rest of the day.
- **Intervals:** 30 minutes, starting 9:00 NY: 09:00-09:30, 09:30-10:00, ..., 14:30-15:00 (primary end 15:00 NY; Section 4 shows other ends).
- **Primary rule (one trade per interval, old-rule shape):** in each 30-minute interval, the first 5m close above Box High = BUY, the first 5m close below Box Low = SELL. The signal candle must not be the last candle of the interval (same as the old rule). One trade per interval.
- **Round filter (same as old featured rule):** the box edge traded must be within 10 pts of a whole 100 (27,500, 27,600, ...). The no-filter version is shown next to it.
- **Exit:** stop 80 pts, target 20 pts, cost 2 pts. Exit at the interval close (max 30 minutes) or at SL/TP first; stop checked before target on the same candle.
- **Variant (one trade per day):** only the first breakout after 9:00 NY is taken; hold to SL/TP or 15:00 NY.
- **Controls, same 6 months:** old featured rule (UTC 90-min boxes, 13:30-20:00 UTC, near-100, one trade per box, exit at box close) and the previous 7:10-8:25 NY timing rule (entries 8:30-10:00 NY, one trade per day).

## 2. Box statistics

- Days with an 08:00-09:00 NY box: 131; clean: **131** (every weekday; no missing candles).
- Box range: median 107 pts, p25 81, p75 157.
- Days with at least one box edge within 10 pts of a whole 100: **50** of 131.

## 3. Results

### 3a. Primary: one trade per 30-minute interval, exit at interval close (near-100 filter)

| Sample | Trades | Win % | TP / SL / interval close | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |
|---|---|---|---|---|---|---|---|---|
| Train (22 Jun - 30 Sep) | 172 | 61.0 | 95 / 24 / 53 | -9.08 | -1561.0 | -19.51 | -$1,951 | 0.53 |
| Test (1 Oct - 22 Dec) | 151 | 66.2 | 93 / 20 / 38 | -5.91 | -892.8 | -11.16 | -$1,116 | 0.66 |
| Full 6 months | 323 | 63.5 | 188 / 44 / 91 | -7.60 | -2453.7 | -30.67 | -$3,067 | 0.59 |

- **Full sample: 323 trades, 63.5% win, -7.60 pts per trade, total -2453.7 pts = -30.67R = -$3,067 if every trade risks $100, PF 0.59.** Max losing streak: 5. Positive months: 0/7.
- Long 160 trades (-1417.5 pts), short 163 trades (-1036.2 pts).
- Train: 172 trades, win 61.0%, avg -9.08 pts, PF 0.53. Test: 151 trades, win 66.2%, avg -5.91 pts, PF 0.66.
- Reason: with target 20 pts and stop 80 pts (plus 2 pts cost), a trade needs about 82% wins to break even. This rule wins 63.5% of trades and 91 trades leave at the interval close.

| Month | Trades | Net pts |
|---|---|---|
| 2026-06 | 6 | -38.7 |
| 2026-07 | 81 | -930.9 |
| 2026-08 | 57 | -467.9 |
| 2026-09 | 28 | -123.5 |
| 2026-10 | 67 | -197.5 |
| 2026-11 | 47 | -578.4 |
| 2026-12 | 37 | -116.8 |

### 3b. Variant: one trade per day, hold to SL/TP or 15:00 NY (near-100 filter)

| Sample | Trades | Win % | TP / SL / time exit | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |
|---|---|---|---|---|---|---|---|---|
| Train (22 Jun - 30 Sep) | 20 | 90.0 | 18 / 2 / 0 | +8.00 | +160.0 | +2.00 | +$200 | 1.98 |
| Test (1 Oct - 22 Dec) | 20 | 80.0 | 16 / 4 / 0 | -2.00 | -40.0 | -0.50 | -$50 | 0.88 |
| Full 6 months | 40 | 85.0 | 34 / 6 / 0 | +3.00 | +120.0 | +1.50 | +$150 | 1.24 |

- Full sample: 40 trades, 85.0% win, +3.00 pts per trade, total +120.0 pts = +1.50R = +$150 at $100 risk, PF 1.24. Max losing streak: 1. Positive months: 5/7.
- Long 21 trades (+78.0 pts), short 19 trades (+42.0 pts).
- Train: 20 trades, win 90.0%, avg +8.00 pts, PF 1.98. Test: 20 trades, win 80.0%, avg -2.00 pts, PF 0.88. **The test half is negative.**

| Month | Trades | Net pts |
|---|---|---|
| 2026-06 | 2 | +36.0 |
| 2026-07 | 8 | +144.0 |
| 2026-08 | 7 | -74.0 |
| 2026-09 | 3 | +54.0 |
| 2026-10 | 8 | -156.0 |
| 2026-11 | 7 | +26.0 |
| 2026-12 | 5 | +90.0 |

### 3c. Comparison: same 6 months, same costs

| Rule | Trades | Win % | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|---|---|
| Old featured rule (UTC 90-min, near-100) | 95 | 82.1 | +4.83 | +458.6 | +5.73 | +$573 | 1.49 | +5.48 | +4.19 |
| 7:10-8:25 NY timing rule (near-100, one/day) | 32 | 84.4 | +3.90 | +124.9 | +1.56 | +$156 | 1.35 | +4.78 | +2.62 |
| 8:00-9:00 box, one trade/day, near-100 | 40 | 85.0 | +3.00 | +120.0 | +1.50 | +$150 | 1.24 | +8.00 | -2.00 |
| 8:00-9:00 box, one trade/day, no filter | 125 | 74.4 | -7.22 | -902.3 | -11.28 | -$1,128 | 0.65 | -7.40 | -7.00 |
| **8:00-9:00 box, 30-min intervals (primary), near-100** | 323 | 63.5 | -7.60 | -2453.7 | -30.67 | -$3,067 | 0.59 | -9.08 | -5.91 |
| 8:00-9:00 box, 30-min intervals, no filter | 1244 | 67.7 | -4.96 | -6174.3 | -77.18 | -$7,718 | 0.70 | -5.12 | -4.79 |

- Controls: old rule recomputed = +458.6 pts (95 trades), expected +458.6 / 95: match = **True**. 7:10 timing recomputed = +124.9 pts (32 trades), expected +124.9 / 32: match = **True**.

## 4. Sensitivity (primary 30-minute interval rule, near-100 filter unless noted)

### 4a. Trading-window end time

| Window end (NY) | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |
|---|---|---|---|---|---|---|---|---|---|---|
| 10:00 | 39 | 66.7 | -8.35 | -325.7 | 0.58 | -1.45 | -16.41 | 146 | -1258.6 | 0.58 |
| 11:00 | 102 | 69.6 | -7.67 | -782.0 | 0.62 | -6.83 | -8.68 | 378 | -3043.7 | 0.61 |
| 12:00 | 159 | 67.3 | -8.21 | -1305.8 | 0.59 | -9.75 | -6.40 | 595 | -4304.4 | 0.63 |
| 13:00 | 215 | 65.1 | -7.66 | -1647.9 | 0.60 | -10.93 | -4.05 | 815 | -4874.5 | 0.67 |
| 14:00 | 268 | 64.9 | -7.00 | -1875.3 | 0.61 | -11.20 | -2.34 | 1028 | -5547.0 | 0.69 |
| 15:00 **(primary)** | 323 | 63.5 | -7.60 | -2453.7 | 0.59 | -9.08 | -5.91 | 1244 | -6174.3 | 0.70 |
| 16:00 | 380 | 61.8 | -8.02 | -3048.1 | 0.57 | -9.01 | -6.89 | 1464 | -6416.9 | 0.73 |

### 4b. Interval length (9:00-15:00 NY)

| Interval | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |
|---|---|---|---|---|---|---|---|---|---|---|
| 15 min | 580 | 55.0 | -6.35 | -3683.5 | 0.59 | -7.26 | -5.38 | 2295 | -9830.8 | 0.70 |
| 30 min **(primary)** | 323 | 63.5 | -7.60 | -2453.7 | 0.59 | -9.08 | -5.91 | 1244 | -6174.3 | 0.70 |
| 45 min | 233 | 71.2 | -3.34 | -779.0 | 0.79 | -6.54 | +0.23 | 889 | -4200.8 | 0.73 |
| 60 min | 182 | 73.6 | -3.50 | -637.7 | 0.79 | -6.95 | +0.26 | 688 | -3930.0 | 0.69 |
| 90 min | 129 | 76.7 | -2.39 | -308.0 | 0.85 | -5.40 | +1.18 | 478 | -2876.7 | 0.69 |

### 4c. Box window

| Box (NY) | Clean days | 30-min intervals: trades | Win % | Avg net pts | Total net pts | PF | One trade/day: trades | Win % | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 07:00-08:00 | 131 | 334 | 64.7 | -8.45 | -2823.2 | 0.57 | 41 | 70.7 | -462.0 | 0.53 | -12.43 | -9.78 |
| 07:30-08:30 | 131 | 309 | 63.4 | -8.02 | -2477.3 | 0.57 | 38 | 78.9 | -116.0 | 0.82 | +1.33 | -10.57 |
| 08:00-08:30 | 131 | 304 | 63.2 | -7.92 | -2408.0 | 0.57 | 38 | 73.7 | -316.0 | 0.61 | -7.00 | -9.78 |
| 08:00-09:00 **(primary)** | 131 | 323 | 63.5 | -7.60 | -2453.7 | 0.59 | 40 | 85.0 | +120.0 | 1.24 | +8.00 | -2.00 |
| 08:30-09:00 | 131 | 349 | 65.0 | -8.38 | -2924.7 | 0.57 | 44 | 84.1 | +92.0 | 1.16 | +5.50 | -2.00 |
| 08:00-09:30 | 131 | 269 | 64.3 | -5.92 | -1592.1 | 0.65 | 34 | 88.2 | +212.0 | 1.65 | +10.31 | +3.71 |
| 08:00-10:00 | 131 | 153 | 66.0 | -4.07 | -622.4 | 0.74 | 24 | 79.2 | -68.0 | 0.83 | -7.00 | +1.33 |

## 5. Sensitivity (one-trade-per-day variant, near-100 filter)

| Entry start (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|
| 09:00 **(primary)** | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |
| 09:30 | 40 | 80.0 | -2.00 | -80.0 | 0.88 | -2.00 | -2.00 |
| 10:00 | 37 | 70.3 | -11.73 | -434.0 | 0.52 | -18.84 | -4.22 |
| 10:30 | 34 | 85.3 | +3.29 | +112.0 | 1.27 | +1.33 | +5.50 |
| 11:00 | 33 | 84.8 | +2.85 | +94.0 | 1.23 | -9.78 | +18.00 |

| Window end (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|
| 10:00 | 30 | 76.7 | +0.54 | +16.1 | 1.04 | +11.33 | -10.26 |
| 11:00 | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |
| 12:00 | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |
| 13:00 | 41 | 85.4 | +3.37 | +138.0 | 1.28 | +8.00 | -1.05 |
| 14:00 | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |
| 15:00 **(primary)** | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |
| 16:00 | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +8.00 | -2.00 |

- With SL 80 / TP 20 the one-trade-per-day variant closes every trade before 11:00 NY, so end times from 11:00 to 16:00 give the same 40 trades and +120.0 pts. A 10:00 NY end leaves 30 trades and +16.1 pts.

## 6. Verdict

- **The 30-minute interval version fails: 323 trades, 63.5% win, -7.60 pts per trade, total -2453.7 pts = -30.67R = -$3,067 at $100 risk per trade, PF 0.59, losing in every month, in train and test, at every window end, every interval length (15-90 min) and every box window tested.**
- Without the round-100 filter it is worse: 1244 trades, -6174.3 pts, PF 0.70.
- The only positive version is taking **one trade per day** (first breakout after 9:00 NY) with the near-100 filter: 40 trades, 85.0% win, +3.00 pts per trade, total +120.0 pts = +$150 at $100 risk, PF 1.24. But train is +8.00 pts/trade (PF 1.98) and test is -2.00 pts/trade (PF 0.88): the edge does not hold in the last 3 months. Without the filter it is -902.3 pts (PF 0.65).
- Box time matters for the one-trade-per-day version: 8:00-9:00 +120.0 pts, but 7:00-8:00 -462.0, 8:00-8:30 -316.0, 8:00-10:00 -68.0. The 8:00-9:00 result sits inside a wide, unstable range.
- Bottom line: drawing horizontal lines from one 8:00-9:00 box and trading every 30-minute interval loses money (PF 0.59). Taking only the first breakout per day with the round-100 filter is slightly positive over 6 months (+$150 at $100 risk) but negative in train/test split's test half. Neither version beats the old UTC 90-minute rule (+458.6 pts, +$573). Paper forward-test only.

## 7. Honest limits

- One symbol (NSDQ), one 6-month sample, in-sample rule design. The 40-trade one-per-day variant is a small sample.
- 30-minute intervals are NY local clock intervals with DST (summer 9:00 NY = 13:00 UTC, winter 9:00 NY = 14:00 UTC); the old rule used fixed UTC boxes and session, so the comparison also includes the clock alignment change.
- Entries are at the 5-minute close of the signal candle; real fills can differ. Stop-first fill is the worst case. Cost 2 pts round trip; slippage on stops is not modelled.
- In the primary rule the horizontal lines are fixed from the 8:00-9:00 box for the whole day; a trade that stops out can re-enter in the next 30-minute interval if price closes beyond a line again. No daily loss limit or trade cap is applied.
- Past simulated results do not promise future profit. Forward-test only; not financial advice.

Files: `out/nsdq_box_30min_report.md`, `out/nsdq_box_30min_summary.json`, `out/nsdq_box_30min_trades.csv` (primary, 323 rows), `out/nsdq_box_30min_oneperday_trades.csv` (variant, 40 rows), `out/figs/nsdq_box_30min.png`, `scripts/nsdq_box_30min.py`.

Generated by `btmm_desk/scripts/nsdq_box_30min.py`.
