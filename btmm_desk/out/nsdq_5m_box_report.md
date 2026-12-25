# NSDQ 5-minute experiment: 90-minute box + psychological round numbers

Data: NSDQ 5m from E8, 2026-08-04 07:35 .. 2026-12-22 07:30 (27649 bars, fetched 2026-12-22 07:31 UTC)
Train: entries before 2026-11-01. Test: entries from 2026-11-01. Cost 2 points per trade, stop-first fill, one trade per box.

Research only. Not financial advice. No orders are placed by the desk.

## 1. Strategy definition

- **Vertical lines (90-minute breaks):** boxes aligned to UTC 00:00: 00:00-01:30, 01:30-03:00, 03:00-04:30, ... (16 boxes per day). A clean box has all 18 five-minute bars.
- **The box:** the prior clean box gives the box High and box Low. Both levels are fixed before the next box starts (no look-ahead).
- **Psychological numbers:** whole hundreds (27,500, 27,600, ...). The filter checks that the box edge being traded is within 15 or 25 points of a whole hundred.
- **Setups (in the box after the reference box, 5m chart, entry at the signal candle close):**
  - `reject`: wick pokes the prior box High/Low, close back inside the box (short at High, long at Low).
  - `falsebreak`: a 5m close beyond the box edge, then the next 5m close back inside (short at High, long at Low).
  - `breakout`: 5m close beyond the box edge (long above High, short below Low).
- **Stops:** fixed 20/30/40/50/60/80 points, signal bar extreme + 5 (`ext5`), or box edge + 5 (`lvl5`).
- **Targets:** fixed 10/15/20/25/30/40/50/75 points, 0.25R / 0.33R / 0.5R / 1R, prior box midpoint (`mid`), opposite box edge (`opp`).
- **Exit:** current box close (`box`), 12 bars / 60 min (`12`), 6 bars / 30 min (`6`), capped at box close. One trade per box; no overlap.

## 2. Box statistics

- Clean 90-minute boxes: 1451. Box range: p25 74, median 109, p75 166 points.
- Boxes with a High or Low within 15 pts of a whole hundred: 51.5%; within 25 pts: 75.1%.
- Grid size: 16128 settings. Sized settings (train n>=30, test n>=15): 14628.

## 3. Grid overview (answer to the 75% request)

- Settings with win rate >= 75% in BOTH train and test: **121** (of 14628 sized).
- Settings with positive average net points in BOTH train and test: **405**; with PF > 1 in both: **392**.
- Settings with win rate >= 75% in BOTH halves AND positive net in BOTH halves: **14**; with PF > 1 in both: **13**.
- Win rate here = share of closed trades with net points > 0 after the 2-point cost.

## 4. 75% win-rate settings with positive net in both halves

| Trigger | Psych filter | Session | Stop | Target | Exit | n train / test | Win % train / test | Avg net pts train / test | PF train / test | Avg net pts full |
|---|---|---|---|---|---|---|---|---|---|---|
| breakout | near 10 | ny | fix80 | fix20 | box | 47 / 30 | 76.6 / 86.7 | +3.07 / +4.67 | 1.29 / 1.43 | +3.69 |
| breakout | near 10 | ny | fix80 | R0.25 | box | 47 / 30 | 76.6 / 86.7 | +3.07 / +4.67 | 1.29 / 1.43 | +3.69 |
| breakout | near 10 | ny | fix80 | fix15 | 12 | 47 / 30 | 76.6 / 93.3 | +1.76 / +6.67 | 1.22 / 2.22 | +3.67 |
| breakout | near 10 | ny | fix80 | fix15 | box | 47 / 30 | 78.7 / 93.3 | +1.58 / +6.67 | 1.18 / 2.22 | +3.56 |
| breakout | near 15 | ny | fix80 | fix20 | box | 72 / 43 | 75.0 / 83.7 | +2.22 / +2.18 | 1.20 / 1.17 | +2.21 |
| breakout | near 15 | ny | fix80 | R0.25 | box | 72 / 43 | 75.0 / 83.7 | +2.22 / +2.18 | 1.20 / 1.17 | +2.21 |
| breakout | near 10 | ny | fix80 | fix10 | 12 | 47 / 30 | 80.9 / 93.3 | +0.33 / +2.00 | 1.05 / 1.37 | +0.98 |
| breakout | near 10 | ny | fix80 | fix10 | box | 47 / 30 | 83.0 / 93.3 | +0.04 / +2.00 | 1.01 / 1.37 | +0.80 |
| falsebreak | all | eu | fix80 | fix10 | 12 | 113 / 63 | 75.2 / 85.7 | +0.21 / +1.80 | 1.04 / 1.36 | +0.78 |
| breakout | near 10 | all | fix80 | fix15 | box | 132 / 88 | 75.0 / 84.1 | +0.01 / +1.81 | 1.00 / 1.20 | +0.73 |
| falsebreak | all | eu | fix80 | fix10 | box | 113 / 63 | 75.2 / 85.7 | +0.07 / +1.80 | 1.01 / 1.36 | +0.69 |
| falsebreak | all | eu | fix60 | fix10 | 12 | 113 / 63 | 75.2 / 85.7 | +0.23 / +1.08 | 1.04 / 1.19 | +0.53 |

## 5. Best positive-expectancy settings (train and test both positive)

| Trigger | Psych filter | Session | Stop | Target | Exit | n train / test | Win % train / test | Avg net pts train / test | PF train / test | Avg net pts full |
|---|---|---|---|---|---|---|---|---|---|---|
| breakout | near 10 | ny | fix80 | fix75 | 12 | 47 / 30 | 51.1 / 66.7 | +8.51 / +12.20 | 1.44 / 1.48 | +9.95 |
| breakout | near 10 | ny | fix80 | fix40 | 6 | 47 / 30 | 63.8 / 76.7 | +8.07 / +10.72 | 1.67 / 1.75 | +9.10 |
| breakout | near 10 | ny | fix80 | R0.5 | 6 | 47 / 30 | 63.8 / 76.7 | +8.07 / +10.72 | 1.67 / 1.75 | +9.10 |
| breakout | near 10 | ny | fix80 | fix40 | 12 | 47 / 30 | 61.7 / 83.3 | +7.96 / +16.07 | 1.56 / 2.18 | +11.12 |
| breakout | near 10 | ny | fix80 | R0.5 | 12 | 47 / 30 | 61.7 / 83.3 | +7.96 / +16.07 | 1.56 / 2.18 | +11.12 |
| breakout | near 10 | ny | fix80 | fix40 | box | 47 / 30 | 63.8 / 83.3 | +7.47 / +16.07 | 1.50 / 2.18 | +10.82 |
| breakout | near 10 | ny | fix80 | R0.5 | box | 47 / 30 | 63.8 / 83.3 | +7.47 / +16.07 | 1.50 / 2.18 | +10.82 |
| breakout | near 10 | ny | fix80 | fix75 | box | 47 / 30 | 53.2 / 66.7 | +7.33 / +11.32 | 1.35 / 1.41 | +8.89 |
| breakout | near 10 | ny | fix80 | R1.0 | 12 | 47 / 30 | 48.9 / 66.7 | +6.86 / +14.37 | 1.33 / 1.57 | +9.78 |
| breakout | near 10 | ln | fix80 | fix40 | 12 | 86 / 64 | 58.1 / 75.0 | +5.77 / +13.40 | 1.40 / 2.13 | +9.02 |
| breakout | near 10 | ln | fix80 | R0.5 | 12 | 86 / 64 | 58.1 / 75.0 | +5.77 / +13.40 | 1.40 / 2.13 | +9.02 |
| breakout | near 10 | ny | fix40 | fix40 | 6 | 47 / 30 | 57.4 / 63.3 | +5.76 / +6.21 | 1.46 / 1.40 | +5.93 |

## 6. Featured setting

**Breakout (5m close beyond box edge) | box edge within 10 pts of a whole 100 | signal 13:30-20:00 UTC | stop fixed 80 pts | target fixed 20 pts | exit current box close**

Pick rule: robust 75% winner (>=75% win rate and positive net in train and test).

| Sample | Trades | Win % | TP hit % | Avg net pts | Total net pts | PF | Avg risk pts |
|---|---|---|---|---|---|---|---|
| Train | 47 | 76.6 | 74.5 | +3.07 | +144.1 | 1.29 | 80.0 |
| Test | 30 | 86.7 | 86.7 | +4.67 | +140.0 | 1.43 | 80.0 |
| Train + test | 77 | 80.5 | 79.2 | +3.69 | +284.1 | 1.35 | 80.0 |

Trades file: `out/nsdq_5m_box_trades.csv` (77 rows).

## 7. Honest notes

- A high win rate alone is not profit. With a small target and a wide stop, many settings win 75-95% of trades and still lose money after costs. Check avg net points and PF.
- The grid tests thousands of settings on one symbol and one 20-week window. The best cell is likely optimistic (multiple-testing bias). Train/test split and the min-n filter reduce this, but do not remove it.
- Box High/Low comes from the prior completed box only. Entries are at the 5m close of the signal candle. Stop-first fill is the worst case; the real fill can differ.
- Costs: 2 points per trade assumed. NSDQ spread and slippage vary by session.
- If no robust 75% setting exists, the honest answer is that this data does not support a 75% win-rate strategy with positive expectancy from this recipe.

Generated by `btmm_desk/scripts/nsdq_5m_box.py`.
