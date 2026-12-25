# Cross-symbol test: 90-minute box + round-number breakout

Date: 2026-12-22. Data: E8 Markets 5-minute candles (read-only price feed, 140 days requested).
Train: entries before 2026-11-01. Test: entries from 2026-11-01. Cost = 2% of the round step R per trade, stop-first fill, one trade per box.

Research only. Not financial advice. No orders are placed by the desk.

## 1. What was tested

The featured NSDQ rule, unchanged in shape, on the other 8 watchlist symbols:

- 90-minute boxes on the UTC 00:00 grid. Prior clean box (18 five-minute bars) gives the Box High and Low.
- Breakout: first 5m close above Box High = BUY, first close below Box Low = SELL. Signals only when the candle opens 13:30-20:00 UTC. One trade per box, no signal on the last bar of a box.
- Round-number filter: the box edge being traded must sit within 10% of the round step R from a multiple of R.
- Stop = 80% of R, target = 20% of R, cost = 2% of R, exit at the current box close (whichever comes first, stop checked first).
- NSDQ ratios: near 0.10R / stop 0.80R / target 0.20R / cost 0.02R (NSDQ R=100 gives 10 / 80 / 20 / 2 pts).
- NSDQ and DOW: R=100 pts. SP: R=25 pts. NIKKEI: R=500 pts. DAX: R=50 pts. BTCUSD: R=500 USD. GBPUSD, GBPJPY, GBPCHF: R=50 pips. R is the market-standard round grid closest to the median 90-minute box range.

| Symbol | Unit | Round step R | Near | Stop | Target | Cost | Box range median | Box / R | Clean boxes | Signals (= trades) |
|---|---|---|---|---|---|---|---|---|---|---|
| NSDQ | pts | 100 | 10 | 80 | 20 | 2 | 109.1 pts | 1.09 | 1451 | 77 |
| DOW | pts | 100 | 10 | 80 | 20 | 2 | 113.85 pts | 1.14 | 1451 | 76 |
| SP | pts | 25 | 2.5 | 20 | 5 | 0.5 | 16.8 pts | 0.67 | 1451 | 80 |
| NIKKEI | pts | 500 | 50 | 400 | 100 | 10 | 348 pts | 0.70 | 1449 | 73 |
| DAX | pts | 50 | 5 | 40 | 10 | 1 | 70.04 pts | 1.40 | 1449 | 65 |
| BTCUSD | USD | 500 | 50 | 400 | 100 | 10 | 443.67 USD | 0.89 | 2231 | 81 |
| GBPUSD | pips | 50 | 5 | 40 | 10 | 1 | 14.1 pips | 0.28 | 1596 | 60 |
| GBPJPY | pips | 50 | 5 | 40 | 10 | 1 | 26.5 pips | 0.53 | 1583 | 65 |
| GBPCHF | pips | 50 | 5 | 40 | 10 | 1 | 11.8 pips | 0.24 | 1589 | 59 |

## 2. Featured rule: result per symbol

| Symbol | Trades | Win % | Avg net | Total net | PF | TP / SL / box exit | Train n | Train win % | Train avg | Train PF | Test n | Test win % | Test avg | Test PF | Avg at 2x cost | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| NSDQ | 77 | 80.5 | +3.69 pts | +284.1 pts | 1.35 | 61 / 7 / 9 | 47 | 76.6 | +3.07 | 1.29 | 30 | 86.7 | +4.67 | 1.43 | +1.69 | positive in both halves |
| DOW | 76 | 71.1 | -6.00 pts | -456.0 pts | 0.68 | 53 / 15 / 8 | 52 | 65.4 | -10.62 | 0.52 | 24 | 83.3 | +4.00 | 1.36 | -8.00 | negative total (test half positive, train half negative) |
| SP | 80 | 65.0 | -1.17 pts | -93.3 pts | 0.70 | 47 / 7 / 26 | 53 | 58.5 | -1.86 | 0.56 | 27 | 77.8 | +0.20 | 1.06 | -1.67 | negative total (test half positive, train half negative) |
| NIKKEI | 73 | 65.8 | +13.41 pts | +979.0 pts | 1.33 | 42 / 1 / 30 | 52 | 55.8 | +0.65 | 1.01 | 21 | 90.5 | +45.00 | 2.41 | +3.41 | positive total, but train half flat (PF 1.01); test-driven |
| DAX | 65 | 73.8 | +2.35 pts | +153.0 pts | 1.57 | 46 / 4 / 15 | 44 | 63.6 | +0.32 | 1.06 | 21 | 95.2 | +6.62 | 4.39 | +1.35 | positive total, but train half flat (PF 1.06); test-driven |
| BTCUSD | 81 | 63.0 | -5.26 USD | -426.2 USD | 0.91 | 45 / 6 / 30 | 55 | 60.0 | -5.22 | 0.90 | 26 | 69.2 | -5.34 | 0.92 | -15.26 | negative in the full sample |
| GBPUSD | 60 | 41.7 | -1.39 pips | -83.1 pips | 0.66 | 14 / 1 / 45 | 41 | 36.6 | -1.90 | 0.54 | 19 | 52.6 | -0.28 | 0.93 | -2.39 | negative in the full sample |
| GBPJPY | 65 | 50.8 | -3.23 pips | -209.9 pips | 0.54 | 25 / 2 / 38 | 41 | 56.1 | -1.18 | 0.78 | 24 | 41.7 | -6.74 | 0.34 | -4.23 | negative in the full sample |
| GBPCHF | 59 | 33.9 | -2.08 pips | -122.6 pips | 0.42 | 6 / 0 / 53 | 32 | 37.5 | -1.52 | 0.46 | 27 | 29.6 | -2.74 | 0.38 | -3.08 | negative in the full sample |

Long / short split (full sample): NSDQ 34/43; DOW 32/44; SP 36/44; NIKKEI 30/43; DAX 31/34; BTCUSD 44/37; GBPUSD 30/30; GBPJPY 34/31; GBPCHF 34/25.

## 3. Month by month (net, symbol units)

| Symbol | Aug 2026 | Sep 2026 | Oct 2026 | Nov 2026 | Dec 2026 | Total |
|---|---|---|---|---|---|---|
| NSDQ | +92.3 (17) | -9.3 (12) | +61.1 (18) | +134.0 (13) | +6.0 (17) | +284.1 |
| DOW | -368.0 (19) | -136.0 (19) | -48.0 (14) | +70.0 (15) | +26.0 (9) | -456.0 |
| SP | +10.3 (17) | -65.5 (18) | -43.5 (18) | +23.0 (12) | -17.6 (15) | -93.3 |
| NIKKEI | +577.0 (18) | -637.0 (21) | +94.0 (13) | +805.0 (15) | +140.0 (6) | +979.0 |
| DAX | +72.5 (21) | -66.0 (15) | +7.6 (8) | +135.0 (15) | +4.0 (6) | +153.0 |
| BTCUSD | +681.1 (23) | -508.9 (17) | -459.4 (15) | +335.2 (17) | -474.1 (9) | -426.2 |
| GBPUSD | -32.8 (18) | +31.3 (13) | -76.2 (10) | -15.7 (9) | +10.3 (10) | -83.1 |
| GBPJPY | -17.1 (15) | +26.8 (15) | -57.9 (11) | -68.9 (15) | -92.8 (9) | -209.9 |
| GBPCHF | -44.8 (17) | -0.6 (6) | -3.3 (9) | -56.9 (17) | -17.0 (10) | -122.6 |

Numbers in brackets = trades in that month.

## 4. Neighbourhood check: 36 nearby settings per symbol

near {5, 10, 15, 25}% of R x stop {0.6, 0.8, 1.0}R x target {15, 20, 25}% of R; cost 2% of R. A setting is 'sized' with train n >= 15 and test n >= 8. Positive = average net > 0 in the half; robust = positive and PF > 1 in both halves.

| Symbol | Sized of 36 | Positive in both halves | Robust (PF>1 both) | Featured setting positive in both halves? | Best nearby setting (near / stop / target) | Train avg / Test avg |
|---|---|---|---|---|---|---|
| NSDQ | 36 | 12 | 12 | yes | near 10% / stop 0.8R / target 25% (n 47/30) | +5.22 / +9.00 |
| DOW | 36 | 0 | 0 | no | none positive in both halves | - |
| SP | 36 | 0 | 0 | no | none positive in both halves | - |
| NIKKEI | 36 | 10 | 10 | yes | near 5% / stop 0.8R / target 15% (n 26/15) | +15.88 / +30.47 |
| DAX | 36 | 17 | 17 | yes | near 15% / stop 0.8R / target 25% (n 61/40) | +1.10 / +7.04 |
| BTCUSD | 27 | 0 | 0 | no | none positive in both halves | - |
| GBPUSD | 36 | 0 | 0 | no | none positive in both halves | - |
| GBPJPY | 27 | 0 | 0 | no | none positive in both halves | - |
| GBPCHF | 27 | 0 | 0 | no | none positive in both halves | - |

## 5. Round-grid sensitivity (same featured fractions, other round steps R)

Each cell: n trades, win %, average net, PF (train avg | test avg).

| Symbol | Round step R variants |
|---|---|
| NSDQ | R=50: n 79, 70%, -4.44, PF 0.59 (-3.48 | -6.00)<br>R=100: n 77, 80%, +3.69, PF 1.35 (+3.07 | +4.67)<br>R=200: n 76, 63%, -10.68, PF 0.67 (-6.86 | -18.48) |
| DOW | R=50: n 84, 60%, -10.54, PF 0.34 (-13.47 | -5.52)<br>R=75: n 79, 70%, -8.13, PF 0.54 (-12.23 | -2.41)<br>R=100: n 76, 71%, -6.00, PF 0.68 (-10.62 | +4.00)<br>R=125: n 66, 74%, -0.55, PF 0.97 (+3.94 | -7.03)<br>R=200: n 70, 67%, -5.49, PF 0.81 (-11.20 | +5.44) |
| SP | R=10: n 89, 68%, -1.03, PF 0.55 (-0.91 | -1.23)<br>R=15: n 80, 71%, -1.19, PF 0.62 (-1.27 | -1.05)<br>R=20: n 78, 62%, -2.10, PF 0.51 (-1.53 | -2.93)<br>R=25: n 80, 65%, -1.17, PF 0.70 (-1.86 | +0.20)<br>R=30: n 86, 66%, -1.33, PF 0.72 (-0.35 | -2.62)<br>R=50: n 81, 60%, -0.53, PF 0.89 (-1.38 | +0.84)<br>R=100: n 87, 38%, -3.74, PF 0.52 (-4.62 | -2.38) |
| NIKKEI | R=100: n 77, 56%, -24.77, PF 0.29 (-23.33 | -28.13)<br>R=250: n 74, 70%, -12.96, PF 0.70 (-2.69 | -31.92)<br>R=300: n 85, 66%, -21.54, PF 0.62 (-14.98 | -36.42)<br>R=400: n 75, 68%, -16.73, PF 0.74 (-21.18 | -8.35)<br>R=500: n 73, 66%, +13.41, PF 1.33 (+0.65 | +45.00)<br>R=600: n 84, 57%, -10.36, PF 0.85 (-14.50 | +1.32)<br>R=1000: n 73, 55%, +21.71, PF 1.39 (-0.51 | +61.88) |
| DAX | R=25: n 66, 64%, -3.61, PF 0.44 (-2.46 | -5.50)<br>R=40: n 67, 66%, -4.20, PF 0.53 (-4.62 | -3.80)<br>R=50: n 65, 74%, +2.35, PF 1.57 (+0.32 | +6.62)<br>R=60: n 74, 65%, -1.79, PF 0.79 (-0.57 | -4.49)<br>R=100: n 66, 59%, -3.46, PF 0.74 (-3.48 | -3.44) |
| BTCUSD | R=100: n 93, 55%, -26.16, PF 0.27 (-23.64 | -32.00)<br>R=250: n 97, 61%, -38.43, PF 0.40 (-43.45 | -26.65)<br>R=300: n 105, 73%, -9.24, PF 0.81 (-31.70 | +28.77)<br>R=400: n 95, 75%, -9.13, PF 0.85 (-6.50 | -15.14)<br>R=500: n 81, 63%, -5.26, PF 0.91 (-5.22 | -5.34)<br>R=600: n 108, 61%, -13.39, PF 0.82 (-9.72 | -20.14)<br>R=1000: n 92, 50%, -31.34, PF 0.70 (-51.42 | +6.32) |
| GBPUSD | R=10: n 55, 67%, -1.23, PF 0.50 (-1.53 | -0.55)<br>R=15: n 76, 60%, -1.04, PF 0.60 (-0.83 | -1.36)<br>R=20: n 67, 66%, -0.87, PF 0.72 (-0.46 | -1.77)<br>R=25: n 55, 56%, -0.73, PF 0.75 (-1.18 | +0.28)<br>R=30: n 69, 54%, -0.23, PF 0.92 (-1.03 | +1.18)<br>R=50: n 60, 42%, -1.39, PF 0.66 (-1.90 | -0.28)<br>R=100: n 61, 33%, -2.99, PF 0.47 (-2.62 | -3.56) |
| GBPJPY | R=10: n 55, 69%, -1.21, PF 0.51 (-1.12 | -1.36)<br>R=15: n 71, 66%, -1.85, PF 0.49 (-2.51 | -0.90)<br>R=20: n 48, 79%, +0.20, PF 1.08 (-0.09 | +0.77)<br>R=25: n 54, 65%, -1.57, PF 0.64 (-0.65 | -2.43)<br>R=30: n 66, 64%, -1.43, PF 0.69 (-2.65 | +0.03)<br>R=50: n 65, 51%, -3.23, PF 0.54 (-1.18 | -6.74)<br>R=100: n 71, 37%, -4.55, PF 0.49 (-5.06 | -3.16) |
| GBPCHF | R=10: n 63, 67%, -0.79, PF 0.60 (-0.87 | -0.66)<br>R=15: n 65, 55%, -0.80, PF 0.63 (-0.37 | -1.58)<br>R=20: n 60, 48%, -1.78, PF 0.49 (-1.46 | -2.39)<br>R=25: n 56, 43%, -1.82, PF 0.47 (-1.96 | -1.65)<br>R=30: n 68, 43%, -0.97, PF 0.65 (+0.21 | -3.61)<br>R=50: n 59, 34%, -2.08, PF 0.42 (-1.52 | -2.74)<br>R=100: n 45, 29%, -3.59, PF 0.31 (-2.47 | -5.26) |

## 6. Verdict

- Control: NSDQ on R=100 reproduces the NSDQ experiment exactly: n=77, win 80.5%, avg +3.69 pts, PF 1.35, train +3.07 / test +4.67 pts.
- Positive total over the 20 weeks: only NIKKEI, DAX besides NSDQ. All three FX pairs, DOW, SP and BTCUSD lose money with the featured rule.
- NIKKEI (R=500, n=73): avg +13.41 pts/trade, PF 1.33, but train half is flat (+0.65 pts, PF 1.01) and test half carries the result (+45.00 pts, PF 2.41). November alone is +805.0 pts = 82% of the total; Sep is -637.0 pts. TP/SL/box exits: 42/1/30.
- DAX (R=50, n=65): avg +2.35 pts/trade, PF 1.57, but train half is flat (+0.32 pts, PF 1.06) and test half carries the result (+6.62 pts, PF 4.39). November alone is +135.0 pts = 88% of the total; Sep is -66.0 pts. TP/SL/box exits: 46/4/15.
- Round-grid check: even NSDQ loses on R=50 and R=200 (only the 100-pt grid is positive). NIKKEI is positive only at R=500 and R=1000 (not 100-400 or 600); DAX only at R=50 (not 25-40, 60, 100); DOW loses at 50, 75, 100, 125 and 200; SP loses at 10-100; BTCUSD loses at every grid from 100 to 1000; each FX pair loses at every grid from 10 to 100 pips.
- Neighbourhood check: 12 of 36 nearby settings are positive in both halves for NSDQ, 10 for NIKKEI, 17 for DAX, 0 for DOW, SP, BTCUSD and all FX pairs.
- Conclusion: the strategy does not transfer cleanly to the rest of the watchlist. NIKKEI (R=500) and DAX (R=50) are the only new symbols with a positive 20-week result, and both are thin, test-driven and grid-specific (flat first half, one strong month, very few stop-outs). Do not put real risk on them. If you want to follow them, use the paper forward test only. NSDQ stays the single tested candidate.
- Limits: one 20-week sample per symbol, in-sample fractions, small samples (59-81 trades), one grid choice per symbol, costs assumed at 2% of R per trade (FX: 1 pip on the 50-pip grid; real FX spread plus slippage can be higher). Not financial advice.

Files: `out/multi_symbol_box_report.md`, `out/multi_symbol_box_summary.json`, `out/multi_symbol_box_trades.csv` (featured-rule trades, all symbols), `data/5m_<SYMBOL>.json`, `scripts/fetch_multi_5m.py`, `scripts/multi_symbol_box.py`.

Generated by `btmm_desk/scripts/multi_symbol_box.py`.
