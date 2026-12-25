# NSDQ 5-minute: 90-minute box with whole-100 edges (re-adjusted rule), 6-month test

Data: E8 NSDQ 5-minute candles (read-only feed), window 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (6 months, 36155 bars, fetched 2026-12-22 08:33 UTC).
Train: entries before 2026-10-01. Test: entries from 2026-10-01. Cost 2 pts per trade, stop-first fill, one trade per box.

Research only. Not financial advice. No orders are placed by the desk.

## 1. Rule (what changed)

- Same 90-minute boxes on the UTC 00:00 grid. Clean box = 18 five-minute bars; the prior clean box is the reference box.
- **No lines on actual price.** After each 90 minutes, the range is turned into a whole-100 box:
  - Box Low = the whole 100 below the 90-minute low: floor(low / 100) x 100
  - Box High = the whole 100 above the 90-minute high: ceil(high / 100) x 100
  - The box High and Low are always whole 100 numbers (27,500, 27,600, ...).
- In the next box: first 5m close above the whole-100 Box High = BUY. First 5m close below the whole-100 Box Low = SELL. Signals only when the candle opens 13:30-20:00 UTC. One trade per box. No signal on the last bar of a box.
- Stop 80 pts, target 20 pts, cost 2 pts, exit at the current box close (whichever comes first, stop checked first). The near-100 filter is gone: the box edges are whole 100s by construction.

## 2. Box statistics (6 months)

- Clean 90-minute boxes: 1911. Actual box range: median 114 pts (p25 79, p75 173).
- Whole-100 box width after snapping: 100 pts: 223 boxes (11.7%), 200 pts: 1029 boxes (53.8%), 300 pts: 431 boxes (22.6%), 400 pts: 130 boxes (6.8%), 500 pts: 54 boxes (2.8%), 600 pts: 28 boxes (1.5%), 700 pts: 6 boxes (0.3%), 800 pts: 4 boxes (0.2%), 900 pts: 3 boxes (0.2%), 1000 pts: 2 boxes (0.1%), 1400 pts: 1 boxes (0.1%).

## 3. Result: whole-100 box rule (SL 80, TP 20, exit at box close, cost 2)

| Sample | Trades | Win % | TP / SL / box exit | Avg net pts | Total net pts | PF |
|---|---|---|---|---|---|---|
| Train (22 Jun - 30 Sep) | 117 | 76.1 | 89 / 17 / 11 | -1.39 | -162.8 | 0.91 |
| Test (1 Oct - 22 Dec) | 128 | 71.1 | 90 / 29 / 9 | -7.37 | -943.3 | 0.63 |
| Full 6 months | 245 | 73.5 | 179 / 46 / 20 | -4.51 | -1106.1 | 0.74 |

- Full sample: long 113 trades / short 132 trades; long net -548.9 pts, short net -557.2 pts. Max losing streak: 5.

### Month by month

| Month | Trades | Net pts |
|---|---|---|
| 2026-06 | 14 | +52.0 |
| 2026-07 | 43 | -148.8 |
| 2026-08 | 31 | -221.4 |
| 2026-09 | 29 | +155.5 |
| 2026-10 | 53 | -524.9 |
| 2026-11 | 43 | -126.0 |
| 2026-12 | 32 | -292.4 |

## 4. Other box definitions and the old rule on the same 6 months (same 80/20/box/cost)

| Box definition | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | Train PF | Test PF |
|---|---|---|---|---|---|---|---|---|---|
| Whole-100 box: low rounded down, high rounded up **(new rule)** | 245 | 73.5 | -4.51 | -1106.1 | 0.74 | -1.39 | -7.37 | 0.91 | 0.63 |
| Whole-100 box: nearest whole 100 to low / high | 403 | 74.2 | -3.80 | -1531.1 | 0.78 | -1.57 | -6.35 | 0.90 | 0.67 |
| Whole-100 levels the 90-min range traded through: ceil(low) to floor(high) | 287 | 75.6 | -5.12 | -1469.3 | 0.73 | -6.29 | -4.12 | 0.68 | 0.77 |
| 100-bins touched: floor(low) to floor(high) | 459 | 73.4 | -4.74 | -2174.2 | 0.74 | -5.59 | -3.67 | 0.70 | 0.79 |
| Old rule: actual box High/Low, within 10 pts of whole 100 | 95 | 82.1 | +4.83 | +458.6 | 1.49 | +5.48 | +4.19 | 1.63 | 1.39 |
| Old box, no round filter | 441 | 69.4 | -6.14 | -2707.4 | 0.67 | -6.89 | -5.25 | 0.63 | 0.71 |

Definitions: *whole* = whole 100 below the 90-minute low to whole 100 above the 90-minute high (skipped if High <= Low); *nearest* = whole 100 nearest to the 90-minute low and high (skipped if High <= Low); *touched* = lowest whole 100 at/above the low to highest whole 100 at/below the high (only boxes whose 90-minute range traded through two or more whole 100s, skipped if High <= Low); *bins* = 100-bin of the low to 100-bin of the high (skipped if High <= Low); *old_near10* = the earlier featured NSDQ rule (actual prior box High/Low, edge within 10 pts of a whole 100); *old_plain* = actual prior box High/Low with no round filter.

## 5. Sensitivity: stop x target x exit (whole-100 box rule)

Grid: stop 40, 60, 80, 100, 120 pts x target 10, 15, 20, 25, 30, 40 pts x exit {box close, 12 bars, 6 bars} = 90 settings. Sized = train n >= 20 and test n >= 15.

- Sized settings: 90. Positive in both halves: **0** (PF > 1 in both: 0).
- The featured setting (SL 80 / TP 20 / box exit) is not positive in both halves.


## 6. Verdict

- New whole-100 box rule over 6 months: 245 trades, win rate 73.5%, average -4.51 pts per trade after 2 pts cost, total -1106.1 pts, PF 0.74.
- Train half: 117 trades, win 76.1%, avg -1.39 pts, PF 0.91. Test half: 128 trades, win 71.1%, avg -7.37 pts, PF 0.63.
- Same window, old rule (actual box High/Low + within 10 pts of 100): 95 trades, win 82.1%, avg +4.83 pts, total +458.6 pts, PF 1.49.
- Honest limits: one symbol, one 6-month sample, in-sample rule choice, small trade count, 80/20 stop/target chosen earlier on NSDQ; costs assumed 2 pts round trip; stop-first worst-case fill. Not financial advice. Forward-test only.

Files: `out/nsdq_whole_box_report.md`, `out/nsdq_whole_box_summary.json`, `out/nsdq_whole_box_trades.csv`, `out/figs/nsdq_whole_box_6m.png`, `data/nsdq_5m_6m.json`, `scripts/nsdq_whole_box.py`.

Generated by `btmm_desk/scripts/nsdq_whole_box.py`.
