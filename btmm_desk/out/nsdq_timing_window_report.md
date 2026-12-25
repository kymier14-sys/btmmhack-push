# NSDQ 5-minute: morning timing window backtest (New York time, 6 months)

Data: E8 NSDQ 5-minute candles (read-only feed), window 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (6 months, 36155 bars, fetched 2026-12-22 08:33 UTC). All clock times in this report are New York local time (DST aware: 7:10 NY = 11:10 UTC in summer, 12:10 UTC in winter).
Train: entries before 2026-10-01. Test: entries from 2026-10-01. Cost 2 pts per trade, stop-first fill, one trade per day.

Research only. Not financial advice. No orders are placed by the desk.

## 1. Rule tested

- **Box:** High and Low of the 15 five-minute candles from **07:10 to 08:25 NY** (7:10-8:25 a.m.). Clean day = all 15 candles present with no gap.
- **Gap:** no entries from 08:25 to 08:30 NY.
- **Breakout:** first 5m close above Box High = BUY; first 5m close below Box Low = SELL. Signal candle must open from **08:30 NY** (the 8:30-8:35 candle is the first possible signal, entered at its close).
- **Round filter (same as the old featured rule):** the box edge being traded must be within 10 pts of a whole 100 (27,500, 27,600, ...).
- **Trade window (assumption):** signals from 08:30 to 10:00 NY. The request does not state the end time. Primary uses 10:00 NY: 90 minutes after the 8:30 start, the same length as the old trading box, with exit at the window close. Section 4 shows other end times.
- **Exit:** stop 80 pts, target 20 pts, cost 2 pts, exit at 10:00 NY (window close) if neither level is hit; stop checked before target on the same candle. One trade per day.
- **Old rule control (same 6 months):** 90-minute UTC boxes, prior clean box actual High/Low, edge within 10 pts of a whole 100, signals 13:30-20:00 UTC, SL 80 / TP 20 / cost 2, exit at the current box close. This is the featured old rule from `profit_comparison.py` (+458.6 pts, 95 trades).

## 2. Box statistics

- Days with a 07:10-08:25 NY box: 131; clean: **131** (every weekday; no missing candles).
- Box range: median 100 pts, p25 80, p75 137.
- Days with at least one box edge within 10 pts of a whole 100: **57** of 131. Days with a breakout after 08:30 NY: **32** (days without a breakout do not trade).

## 3. Result: new timing rule (primary)

| Sample | Trades | Win % | TP / SL / window exit | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |
|---|---|---|---|---|---|---|---|---|
| Train (22 Jun - 30 Sep) | 19 | 84.2 | 16 / 2 / 1 | +4.78 | +90.9 | +1.14 | +$114 | 1.46 |
| Test (1 Oct - 22 Dec) | 13 | 84.6 | 11 / 2 / 0 | +2.62 | +34.0 | +0.42 | +$42 | 1.21 |
| Full 6 months | 32 | 84.4 | 27 / 4 / 1 | +3.90 | +124.9 | +1.56 | +$156 | 1.35 |

- Full sample: **32 trades, 84.4% win, +3.90 pts per trade, total +124.9 pts = +1.56R = +$156 if every trade risks $100, PF 1.35**. Max losing streak: 2. Positive months: 4/7.
- Long 11 trades (-2.0 pts), short 21 trades (+126.9 pts).
- Train: 19 trades, win 84.2%, avg +4.78 pts, net +90.9 pts (+1.14R), PF 1.46. Test: 13 trades, win 84.6%, avg +2.62 pts, net +34.0 pts (+0.42R), PF 1.21.

### Month by month (net points)

| Month | Trades | Net pts |
|---|---|---|
| 2026-06 | 5 | +90.0 |
| 2026-07 | 5 | +90.0 |
| 2026-08 | 5 | -10.0 |
| 2026-09 | 4 | -79.1 |
| 2026-10 | 3 | -46.0 |
| 2026-11 | 4 | +72.0 |
| 2026-12 | 6 | +8.0 |

### Comparison with the old featured rule (same 6 months, same costs)

| Rule | Trades | Win % | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF | Train avg | Test avg | Train PF | Test PF |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Old featured rule (UTC 90-min boxes, 13:30-20:00 UTC) | 95 | 82.1 | +4.83 | +458.6 | +5.73 | +$573 | 1.49 | +5.48 | +4.19 | 1.63 | 1.39 |
| **New timing, near-100 filter** | 32 | 84.4 | +3.90 | +124.9 | +1.56 | +$156 | 1.35 | +4.78 | +2.62 | 1.46 | 1.21 |
| New timing, no round filter | 123 | 81.3 | -0.15 | -18.5 | -0.23 | -$23 | 0.99 | +4.48 | -6.07 | 1.41 | 0.69 |

- Old rule control check: recomputed on this data = +458.6 pts, 95 trades; expected +458.6 pts, 95 trades: match = **True**.
- The new timing rule keeps the edge in both halves (+4.78 pts train, +2.62 pts test) but makes 3.0x fewer trades and 73% less total profit than the old rule over the same 6 months.

## 4. Sensitivity: when the trading window ends (entries from 8:30, exit at window end)

| Window end (NY) | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |
|---|---|---|---|---|---|---|---|---|---|---|
| 08:40 | 10 | 30.0 | -8.08 | -80.8 | 0.32 | -2.36 | -13.80 | 37 | -115.2 | 0.72 |
| 08:50 | 14 | 35.7 | -5.69 | -79.7 | 0.49 | -1.98 | -9.40 | 61 | -136.8 | 0.81 |
| 09:00 | 14 | 57.1 | -6.43 | -90.1 | 0.59 | -0.48 | -12.39 | 68 | -23.1 | 0.97 |
| 09:30 | 19 | 68.4 | -0.63 | -11.9 | 0.95 | +7.46 | -9.61 | 87 | +87.6 | 1.08 |
| 10:00 **(primary)** | 32 | 84.4 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 | 123 | -18.5 | 0.99 |
| 10:30 | 39 | 87.2 | +5.18 | +202.0 | 1.49 | +6.46 | +2.62 | 130 | -67.0 | 0.97 |
| 11:00 | 41 | 85.4 | +4.56 | +187.0 | 1.42 | +6.46 | +1.27 | 130 | +14.5 | 1.01 |
| 12:00 | 41 | 85.4 | +3.37 | +138.0 | 1.28 | +6.46 | -2.00 | 130 | +0.2 | 1.00 |
| 15:00 | 40 | 85.0 | +3.00 | +120.0 | 1.24 | +6.46 | -3.43 | 127 | -14.0 | 0.99 |

Reading: a very short window (end 8:40-9:30) loses money. Windows ending 10:00 or later are positive with the near-100 filter. The no-filter version is negative at the primary 10:00 end and positive only at 9:30 (+87.6 pts, PF 1.08, carried by train) and barely at 11:00 (+14.5 pts, PF 1.01).

## 5. Sensitivity: entry start, box window, exit time (near-100 filter)

### 5a. Entry start time (window end 10:00)

| Start (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|
| 08:30 **(primary)** | 32 | 84.4 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 |
| 08:35 | 32 | 78.1 | +1.94 | +62.1 | 1.16 | -2.35 | +8.21 |
| 08:40 | 32 | 84.4 | +6.17 | +197.6 | 1.68 | +4.78 | +8.21 |
| 08:50 | 32 | 75.0 | -1.61 | -51.4 | 0.89 | -3.06 | +0.52 |
| 09:00 | 32 | 68.8 | -7.34 | -235.0 | 0.63 | -12.72 | +0.52 |
| 09:30 | 28 | 57.1 | -19.52 | -546.6 | 0.35 | -24.55 | -11.75 |

### 5b. Box window (entries 8:30-10:00)

| Box (NY) | Clean days | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|---|
| 07:00-08:25 | 131 | 33 | 72.7 | -5.59 | -184.4 | 0.70 | -5.74 | -5.38 |
| 07:10-08:15 | 131 | 28 | 85.7 | +5.46 | +152.9 | 1.55 | +14.59 | -5.08 |
| 07:10-08:20 | 131 | 26 | 84.6 | +4.49 | +116.9 | 1.42 | +14.35 | -7.00 |
| 07:10-08:25 **(primary)** | 131 | 32 | 84.4 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 |
| 07:10-08:30 | 131 | 30 | 86.7 | +6.30 | +188.9 | 1.68 | +9.11 | +2.62 |
| 07:00-08:30 | 131 | 32 | 75.0 | -3.20 | -102.4 | 0.81 | -1.51 | -5.38 |
| 07:15-08:25 | 131 | 31 | 87.1 | +5.10 | +158.0 | 1.48 | +6.89 | +2.62 |

### 5c. Exit hold (primary events, window end 10:00)

| Exit | Trades | Win % | TP / SL / time | Avg net pts | Total net pts | PF | Train avg | Test avg |
|---|---|---|---|---|---|---|---|---|
| window close (10:00 NY) **(primary)** | 32 | 84.4 | 27 / 4 / 1 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 |
| 6 bars / 30 min | 32 | 75.0 | 23 / 2 / 7 | +1.20 | +38.5 | 1.10 | +5.32 | -4.81 |
| 12 bars / 60 min | 32 | 84.4 | 27 / 4 / 1 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 |
| 18 bars / 90 min | 32 | 84.4 | 27 / 4 / 1 | +3.90 | +124.9 | 1.35 | +4.78 | +2.62 |

- With the 80/20 stop and target, almost every trade finishes within 60 minutes: a 12-bar or 18-bar time exit gives the same result as the window-close exit (+124.9 pts). A 30-minute exit cuts the profit to +38.5 pts.

## 6. Verdict

- **The new timing window is profitable in this 6-month backtest with the near-100 filter: 32 trades, 84.4% win, +3.90 pts per trade, total +124.9 pts = +1.56R = +$156 at $100 risk per trade, PF 1.35.** It is positive in both halves (train +4.78 pts/trade, test +2.62 pts/trade).
- It is weaker than the old featured rule on the same 6 months: old rule +458.6 pts (95 trades, +$573 at $100 risk, PF 1.49) vs new timing +124.9 pts (32 trades, +$156, PF 1.35). The new timing gives 3.0x fewer trades.
- Window end matters: positive ends 10:00, 10:30, 11:00, 12:00, 15:00; negative or flat ends 08:40, 08:50, 09:00, 09:30. The 8:30 start itself matters: skipping the 8:30-8:35 candle (start 8:35 or 8:40) changes the result a lot, and starting at 9:00 or later loses.
- The round-number filter is the reason the new timing works: without it, 123 trades net -18.5 pts, PF 0.99.
- Bottom line: the 7:10-8:25 box with entries from 8:30 is a small, thin, positive edge (about 32 trades in 6 months, +$156 if each trade risks $100) and does not beat the old UTC 90-minute rule. Paper forward-test only.

## 7. Honest limits

- One symbol (NSDQ), one 6-month sample, in-sample rule choice. 32 trades is a small sample; a few trades move the result a lot.
- The end of the trade window (10:00 NY) is my assumption, not your instruction. Section 4 shows results for end times from 8:40 to 15:00 NY.
- New York local time with daylight saving: in summer the box is 11:10-12:25 UTC, in winter 12:10-13:25 UTC. The old rule used fixed UTC times (13:30-20:00 UTC), which in summer is 9:30-16:00 NY. So the two rules also differ in clock alignment, not only in box length.
- Entries are at the 5-minute close of the signal candle. Real fills can differ. Stop-first fill is the worst case. Costs assumed 2 pts per round trip; slippage on stops is not modelled.
- The old rule uses actual prior 90-minute box High/Low; this test uses the actual 7:10-8:25 High/Low. No whole-100 box snapping here.
- Past simulated results do not promise future profit. Forward-test only; not financial advice.

Files: `out/nsdq_timing_window_report.md`, `out/nsdq_timing_window_summary.json`, `out/nsdq_timing_window_trades.csv`, `out/figs/nsdq_timing_window.png`, `scripts/nsdq_timing_window.py`.

Generated by `btmm_desk/scripts/nsdq_timing_window.py`.
