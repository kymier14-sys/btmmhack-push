# Peak Formation timeframe study (12 symbols, 6-month E8 5m data)

Generated 2026-12-22T21:35:39Z. Read-only study. No orders, no costs, no stops. Not financial advice.

**Question:** the live tracker detects Peak Formation High/Low (PFH = peak formation high, PFL = peak formation low) on closed **15m** bars. Does another bar size (30m, 1h, 2h, 4h, 1D) give cleaner and more accurate peak formations? And does a higher-timeframe filter improve the 15m signals?

**Method:** the same causal rule as the live tracker (`alerts/adr_tracker.mjs` `replayCycle`) is replayed on closed bars of each timeframe, built from 5m candles:
- 5 UTC day high/low (5-day extreme), the extreme must be made within the last 2 UTC days;
- PFH: a TF close >= 0.35x ADR (or 15 pips) below that high AND below EMA50(TF); PFL is the mirror;
- cycle levels: 0.5 / 1.0 / 1.5 x ADR from the peak; an opposite peak can confirm only after Level III; a new extreme in the cycle direction replaces the peak;
- daily context (UTC days, ADR(14), complete-day rule) is identical for every timeframe. Only the confirmation bars and the EMA50 are from the tested timeframe.
- forward outcomes use 5m bars after the confirmation close: entry = confirmation close, 1 ADR = ADR(14) at the confirmation day; **MFE / MAE** = best / worst move in cycle direction; **over** = ADR traded beyond the peak extreme against the cycle; **trade** = +1.0 ADR in cycle direction before -0.5 ADR against; **holds** = price never trades beyond the peak extreme in the horizon. Only peaks whose full horizon is inside the sample count.

Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF, GBPAUD, GBPCAD, GBPNZD. Complete days: 1680 symbol-days. GBPAUD/GBPCAD/GBPNZD have 180 days of 5m data; the others about 215.

## 1. Pooled results by timeframe (all 12 symbols)

| TF | Flips | Flips / symbol-month | Median cycle (days) | Median confirm delay (h) | Reached L1 | Reached L2 | Reached L3 |
|---|---|---|---|---|---|---|---|
| 15m | 317 | 5.66 | 6.19 | 5.3 | 88.6% | 50.5% | 36.9% |
| 30m | 307 | 5.48 | 6.35 | 8.5 | 96.1% | 60.3% | 45.0% |
| 1h | 288 | 5.14 | 6.60 | 12.5 | 99.0% | 75.3% | 54.9% |
| 2h | 262 | 4.68 | 6.96 | 18.0 | 99.2% | 87.0% | 65.6% |
| 4h | 220 | 3.93 | 7.17 | 24.0 | 100.0% | 88.2% | 70.5% |
| 1D | 73 | 1.30 | 18.00 | 24.0 | 100.0% | 93.2% | 72.6% |

Levels I/II/III are counted on the final peak extreme of each cycle (0.5 / 1.0 / 1.5 x ADR), touched at or after the confirmation bar. Level timing is not compared across timeframes because a 1D bar spans 24 h while a 15m bar spans 15 min. Median cycle = days between consecutive confirmation bars (pooled); confirm delay = peak bar to confirmation bar, in hours.

Forward outcomes, 3 days after the confirmation close (ADR units):

| TF | Peaks (3d) | MFE | MAE | Edge (MFE-MAE) | Right direction % | Peak holds 3d % | Over beyond peak | +1 ADR before -0.5 ADR % |
|---|---|---|---|---|---|---|---|---|
| 15m | 317 | 0.86 | 0.90 | -0.04 | 48.9% | 43.5% | 0.46 | 24.3% |
| 30m | 306 | 0.83 | 0.89 | -0.07 | 48.0% | 53.3% | 0.41 | 22.5% |
| 1h | 288 | 0.79 | 0.80 | -0.01 | 51.7% | 63.9% | 0.28 | 23.3% |
| 2h | 262 | 0.79 | 0.79 | -0.01 | 49.2% | 70.2% | 0.21 | 25.2% |
| 4h | 220 | 0.75 | 0.85 | -0.09 | 50.5% | 70.9% | 0.24 | 21.8% |
| 1D | 73 | 0.64 | 0.83 | -0.19 | 49.3% | 74.0% | 0.19 | 19.2% |

Forward outcomes, 5 days after the confirmation close (ADR units):

| TF | Peaks (5d) | MFE | MAE | Edge (MFE-MAE) | Right direction % | Peak holds 5d % | +1 ADR before -0.5 ADR % |
|---|---|---|---|---|---|---|---|
| 15m | 314 | 1.03 | 1.13 | -0.10 | 49.4% | 34.4% | 30.3% |
| 30m | 306 | 1.00 | 1.10 | -0.10 | 51.0% | 42.5% | 29.1% |
| 1h | 285 | 0.99 | 0.98 | 0.01 | 51.6% | 50.2% | 30.2% |
| 2h | 260 | 1.00 | 0.95 | 0.05 | 51.5% | 61.2% | 33.1% |
| 4h | 217 | 0.95 | 1.03 | -0.08 | 47.5% | 59.9% | 29.0% |
| 1D | 70 | 0.85 | 1.09 | -0.24 | 45.7% | 61.4% | 27.1% |

## 2. Flips per symbol and timeframe (number of direction flips / 3d right-direction %)

| Symbol | 15m | 30m | 1h | 2h | 4h | 1D |
|---|---|---|---|---|---|---|
| DOW | 27 / 52% | 27 / 56% | 23 / 48% | 23 / 35% | 17 / 29% | 6 / 50% |
| NSDQ | 37 / 51% | 35 / 50% | 30 / 57% | 30 / 53% | 22 / 50% | 9 / 56% |
| SP | 35 / 46% | 35 / 49% | 31 / 55% | 24 / 58% | 25 / 44% | 12 / 33% |
| NIKKEI | 25 / 40% | 24 / 42% | 24 / 42% | 24 / 50% | 20 / 60% | 9 / 78% |
| DAX | 29 / 62% | 29 / 62% | 25 / 68% | 25 / 60% | 21 / 57% | 7 / 57% |
| BTCUSD | 31 / 39% | 31 / 39% | 33 / 39% | 24 / 54% | 19 / 58% | 5 / 60% |
| GBPUSD | 22 / 59% | 22 / 50% | 22 / 50% | 21 / 57% | 16 / 50% | 8 / 50% |
| GBPJPY | 30 / 53% | 26 / 58% | 22 / 77% | 17 / 47% | 15 / 53% | 4 / 50% |
| GBPCHF | 24 / 50% | 24 / 46% | 24 / 58% | 22 / 50% | 17 / 53% | 5 / 20% |
| GBPAUD | 19 / 37% | 18 / 33% | 18 / 33% | 16 / 25% | 14 / 50% | 2 / 0% |
| GBPCAD | 17 / 35% | 17 / 29% | 17 / 35% | 17 / 47% | 16 / 56% | 3 / 33% |
| GBPNZD | 21 / 57% | 19 / 53% | 19 / 53% | 19 / 42% | 18 / 44% | 3 / 67% |

## 3. Agreement between timeframes (% of 15m bar closes where both are in a cycle with the same direction)

| TF | 15m | 30m | 1h | 2h | 4h | 1D |
|---|---|---|---|---|---|---|
| 15m | 100% | 93.4% | 81.0% | 66.2% | 54.4% | 51.2% |
| 30m | 93.4% | 100% | 87.3% | 71.4% | 58.8% | 51.7% |
| 1h | 81.0% | 87.3% | 100% | 81.5% | 64.8% | 50.5% |
| 2h | 66.2% | 71.4% | 81.5% | 100% | 74.8% | 55.5% |
| 4h | 54.4% | 58.8% | 64.8% | 74.8% | 100% | 58.1% |
| 1D | 51.2% | 51.7% | 50.5% | 55.5% | 58.1% | 100% |

## 4. 15m flips split by the higher-timeframe state at the 15m confirmation close

Cycle direction of the higher timeframe (agree = same direction as the 15m flip, conflict = opposite):

| Higher TF | Bucket | 15m flips | 3d MFE | 3d MAE | Edge | Right direction % | Peak holds 3d % | +1 ADR before -0.5 ADR % |
|---|---|---|---|---|---|---|---|---|
| 30m | agree | 33 | 1.52 | 0.98 | 0.54 | 51.5% | 45.5% | 45.5% |
| 30m | conflict | 272 | 0.78 | 0.87 | -0.09 | 49.3% | 43.0% | 21.3% |
| 30m | none | 12 | 0.96 | 1.33 | -0.37 | 33.3% | 50.0% | 33.3% |
| 1h | agree | 24 | 1.52 | 0.75 | 0.76 | 58.3% | 54.2% | 37.5% |
| 1h | conflict | 281 | 0.80 | 0.90 | -0.09 | 48.8% | 42.3% | 22.8% |
| 1h | none | 12 | 0.96 | 1.33 | -0.37 | 33.3% | 50.0% | 33.3% |
| 2h | agree | 42 | 1.13 | 0.96 | 0.16 | 50.0% | 45.2% | 28.6% |
| 2h | conflict | 261 | 0.81 | 0.87 | -0.06 | 49.0% | 42.5% | 23.0% |
| 2h | none | 14 | 1.01 | 1.23 | -0.23 | 42.9% | 57.1% | 35.7% |
| 4h | agree | 81 | 1.06 | 0.90 | 0.16 | 55.6% | 44.4% | 27.2% |
| 4h | conflict | 222 | 0.79 | 0.88 | -0.09 | 47.3% | 42.8% | 23.0% |
| 4h | none | 14 | 0.95 | 1.25 | -0.29 | 35.7% | 50.0% | 28.6% |
| 1D | agree | 109 | 0.69 | 1.05 | -0.36 | 43.1% | 33.9% | 16.5% |
| 1D | conflict | 131 | 0.99 | 0.80 | 0.19 | 51.9% | 45.8% | 28.2% |
| 1D | none | 77 | 0.89 | 0.86 | 0.03 | 51.9% | 53.2% | 28.6% |

Higher-timeframe EMA50 side at the 15m confirmation close (emaAgree = 15m cycle direction matches the EMA50 side of that timeframe):

| Higher TF | Bucket | 15m flips | 3d MFE | 3d MAE | Edge | Right direction % | Peak holds 3d % | +1 ADR before -0.5 ADR % |
|---|---|---|---|---|---|---|---|---|
| 30m | emaAgree | 66 | 1.16 | 0.97 | 0.19 | 43.9% | 48.5% | 33.3% |
| 30m | emaConflict | 251 | 0.79 | 0.88 | -0.10 | 50.2% | 42.2% | 21.9% |
| 1h | emaAgree | 36 | 1.43 | 0.94 | 0.48 | 50.0% | 66.7% | 41.7% |
| 1h | emaConflict | 281 | 0.79 | 0.90 | -0.10 | 48.8% | 40.6% | 22.1% |
| 2h | emaAgree | 41 | 1.41 | 0.83 | 0.58 | 56.1% | 63.4% | 39.0% |
| 2h | emaConflict | 276 | 0.78 | 0.91 | -0.13 | 47.8% | 40.6% | 22.1% |
| 4h | emaAgree | 63 | 1.11 | 0.85 | 0.25 | 57.1% | 55.6% | 27.0% |
| 4h | emaConflict | 254 | 0.80 | 0.91 | -0.11 | 46.9% | 40.6% | 23.6% |
| 1D | emaAgree | 119 | 0.87 | 0.90 | -0.03 | 49.6% | 42.0% | 23.5% |
| 1D | emaConflict | 124 | 0.86 | 0.91 | -0.05 | 47.6% | 40.3% | 23.4% |

## 5. GBP pairs: what each timeframe says now (last complete day 2026-12-21)

| Pair | 15m | 30m | 1h | 2h | 4h | 1D |
|---|---|---|---|---|---|---|
| GBPUSD | UP PFL 2026-12-17 12:00 1.27145 (LEVEL_2) | UP PFL 2026-12-17 12:00 1.27145 (LEVEL_2) | UP PFL 2026-12-17 12:00 1.27145 (LEVEL_2) | DOWN PFH 2026-12-09 14:00 1.30626 (L3) | UP PFL 2026-12-17 12:00 1.27145 (LEVEL_2) | DOWN PFH 2026-11-04 1.35031 (L3) |
| GBPJPY | UP PFL 2026-12-17 14:45 205.415 (LEVEL_2) | UP PFL 2026-12-17 14:30 205.415 (LEVEL_2) | UP PFL 2026-12-17 14:00 205.415 (LEVEL_2) | DOWN PFH 2026-12-09 14:00 210.580 (L3) | DOWN PFH 2026-12-09 12:00 210.580 (L3) | DOWN PFH 2026-12-09 210.580 (L3) |
| GBPCHF | UP PFL 2026-12-21 22:15 1.10377 (PEAK) | UP PFL 2026-12-21 22:00 1.10377 (PEAK) | UP PFL 2026-12-21 22:00 1.10377 (PEAK) | UP PFL 2026-12-21 22:00 1.10377 (PEAK) | UP PFL 2026-12-21 20:00 1.10377 (PEAK) | UP PFL 2026-12-21 1.10377 (LEVEL_1) |
| GBPAUD | UP PFL 2026-12-21 22:15 1.96485 (PEAK) | DOWN PFH 2026-12-16 00:00 1.99949 (L3) | DOWN PFH 2026-12-16 00:00 1.99949 (L3) | DOWN PFH 2026-12-16 00:00 1.99949 (L3) | DOWN PFH 2026-12-16 00:00 1.99949 (L3) | UP PFL 2026-10-29 1.88574 (L3) |
| GBPCAD | UP PFL 2026-12-21 22:15 1.83245 (PEAK) | UP PFL 2026-12-21 22:00 1.83245 (PEAK) | UP PFL 2026-12-21 22:00 1.83245 (PEAK) | UP PFL 2026-12-21 22:00 1.83245 (PEAK) | DOWN PFH 2026-12-10 08:00 1.86708 (L3) | DOWN PFH 2026-11-10 1.89969 (L3) |
| GBPNZD | UP PFL 2026-12-21 22:15 2.37488 (PEAK) | UP PFL 2026-12-21 22:00 2.37488 (PEAK) | UP PFL 2026-12-21 22:00 2.37488 (PEAK) | UP PFL 2026-12-21 22:00 2.37488 (PEAK) | UP PFL 2026-12-21 20:00 2.37488 (PEAK) | DOWN PFH 2026-12-17 2.40563 (L3) |

## 6. GBP pairs: the big high of 5-12 December (the "2 weeks ago" high)

| Pair | Big high 5-12 Dec | PFH confirmed at that high | DOWN now on | UP now on | Low after that high | Close 21 Dec |
|---|---|---|---|---|---|---|
| GBPUSD | 1.30626 at 2026-12-09 15:10 | 15m confirmed 2026-12-09 18:30; 30m confirmed 2026-12-09 19:00; 1h confirmed 2026-12-10 08:00; 2h confirmed 2026-12-10 12:00 | 2h, 1D | 15m, 30m, 1h, 4h | 1.27145 at 2026-12-17 12:00 | 1.27774 |
| GBPJPY | 210.580 at 2026-12-09 14:30 | 15m confirmed 2026-12-09 19:00; 30m confirmed 2026-12-10 01:00; 1h confirmed 2026-12-10 13:00; 2h confirmed 2026-12-10 14:00; 4h confirmed 2026-12-10 12:00 | 2h, 4h, 1D | 15m, 30m, 1h | 205.415 at 2026-12-17 14:45 | 206.608 |
| GBPCHF | 1.12001 at 2026-12-10 10:25 | none | - | 15m, 30m, 1h, 2h, 4h, 1D | 1.10377 at 2026-12-21 22:20 | 1.10617 |
| GBPAUD | 1.99093 at 2026-12-11 02:05 | 2h confirmed 2026-12-11 16:00 | 30m, 1h, 2h, 4h | 15m, 1D | 1.96485 at 2026-12-21 22:20 | 1.96772 |
| GBPCAD | 1.86708 at 2026-12-10 10:25 | 1h confirmed 2026-12-10 20:00; 2h confirmed 2026-12-11 14:00; 4h confirmed 2026-12-11 12:00 | 4h, 1D | 15m, 30m, 1h, 2h | 1.83245 at 2026-12-21 22:20 | 1.83529 |
| GBPNZD | 2.41689 at 2026-12-07 01:30 | none | 1D | 15m, 30m, 1h, 2h, 4h | 2.37488 at 2026-12-21 22:20 | 2.37851 |

## 7. GBP pairs: flips since 10 November (15m vs 1h vs 2h vs 4h vs 1D)

**GBPUSD**
- 15m: PFL 1.32475 (peak 2026-11-12 07:00, confirmed 2026-11-12 09:15) → PFH 1.30626 (peak 2026-12-09 15:00, confirmed 2026-12-09 18:30) → PFL 1.28967 (peak 2026-12-11 04:00, confirmed 2026-12-11 07:15)
- 30m: PFL 1.32177 (peak 2026-11-13 12:30, confirmed 2026-11-13 14:30) → PFH 1.30626 (peak 2026-12-09 15:00, confirmed 2026-12-09 19:00) → PFL 1.28967 (peak 2026-12-11 04:00, confirmed 2026-12-11 07:30)
- 1h: PFL 1.31682 (peak 2026-11-17 01:00, confirmed 2026-11-17 15:00) → PFH 1.30626 (peak 2026-12-09 15:00, confirmed 2026-12-10 08:00) → PFL 1.27145 (peak 2026-12-17 12:00, confirmed 2026-12-17 19:00)
- 2h: PFL 1.30106 (peak 2026-11-23 16:00, confirmed 2026-11-24 14:00) → PFH 1.30626 (peak 2026-12-09 14:00, confirmed 2026-12-10 12:00)
- 4h: PFL 1.29709 (peak 2026-12-09 16:00, confirmed 2026-12-09 16:00)
- 1D: -

**GBPJPY**
- 15m: PFH 209.485 (peak 2026-11-27 10:30, confirmed 2026-11-27 16:00) → PFL 208.099 (peak 2026-12-08 02:00, confirmed 2026-12-09 00:00) → PFH 210.580 (peak 2026-12-09 14:30, confirmed 2026-12-09 19:00) → PFL 207.468 (peak 2026-12-15 09:30, confirmed 2026-12-15 10:00)
- 30m: PFH 209.485 (peak 2026-11-27 10:30, confirmed 2026-11-27 16:00) → PFL 208.099 (peak 2026-12-08 02:00, confirmed 2026-12-09 00:00) → PFH 210.580 (peak 2026-12-09 14:30, confirmed 2026-12-10 01:00) → PFL 207.468 (peak 2026-12-15 09:30, confirmed 2026-12-15 15:00)
- 1h: PFH 209.485 (peak 2026-11-27 10:00, confirmed 2026-11-27 21:00) → PFL 208.099 (peak 2026-12-08 02:00, confirmed 2026-12-09 00:00) → PFH 210.580 (peak 2026-12-09 14:00, confirmed 2026-12-10 13:00) → PFL 205.415 (peak 2026-12-17 14:00, confirmed 2026-12-18 13:00)
- 2h: PFH 210.414 (peak 2026-12-02 10:00, confirmed 2026-12-03 02:00) → PFL 208.099 (peak 2026-12-08 02:00, confirmed 2026-12-09 00:00) → PFH 210.580 (peak 2026-12-09 14:00, confirmed 2026-12-10 14:00)
- 4h: PFH 209.485 (peak 2026-11-27 08:00, confirmed 2026-11-27 16:00) → PFL 208.099 (peak 2026-12-08 00:00, confirmed 2026-12-09 00:00) → PFH 210.580 (peak 2026-12-09 12:00, confirmed 2026-12-10 12:00)
- 1D: PFH 209.485 (peak 2026-11-27 00:00, confirmed 2026-11-27 00:00)

**GBPCHF**
- 15m: PFL 1.10052 (peak 2026-11-19 22:15, confirmed 2026-11-20 07:00) → PFH 1.09849 (peak 2026-11-30 09:15, confirmed 2026-11-30 11:00) → PFL 1.10988 (peak 2026-12-16 12:00, confirmed 2026-12-16 15:15)
- 30m: PFH 1.10301 (peak 2026-11-10 14:30, confirmed 2026-11-10 16:30) → PFL 1.09640 (peak 2026-11-22 22:30, confirmed 2026-11-22 23:00) → PFH 1.09849 (peak 2026-11-30 09:00, confirmed 2026-11-30 11:30) → PFL 1.10988 (peak 2026-12-16 12:00, confirmed 2026-12-16 15:00)
- 1h: PFH 1.10301 (peak 2026-11-10 14:00, confirmed 2026-11-10 22:00) → PFL 1.08237 (peak 2026-11-25 14:00, confirmed 2026-11-26 09:00) → PFH 1.10774 (peak 2026-12-02 14:00, confirmed 2026-12-03 08:00) → PFL 1.10988 (peak 2026-12-16 12:00, confirmed 2026-12-16 18:00)
- 2h: PFH 1.11148 (peak 2026-11-17 22:00, confirmed 2026-11-19 08:00) → PFL 1.08237 (peak 2026-11-25 14:00, confirmed 2026-11-27 06:00) → PFH 1.10774 (peak 2026-12-02 14:00, confirmed 2026-12-03 08:00) → PFL 1.10988 (peak 2026-12-16 12:00, confirmed 2026-12-16 18:00)
- 4h: PFH 1.11148 (peak 2026-11-17 20:00, confirmed 2026-11-19 12:00) → PFL 1.10988 (peak 2026-12-16 12:00, confirmed 2026-12-16 16:00)
- 1D: PFH 1.09791 (peak 2026-11-27 00:00, confirmed 2026-11-29 00:00) → PFL 1.10897 (peak 2026-12-11 00:00, confirmed 2026-12-13 00:00)

**GBPAUD**
- 15m: PFL 1.93336 (peak 2026-11-11 22:00, confirmed 2026-11-11 22:45) → PFH 1.95690 (peak 2026-11-16 06:15, confirmed 2026-11-16 11:30) → PFL 1.96338 (peak 2026-12-01 08:30, confirmed 2026-12-01 10:00) → PFH 1.97689 (peak 2026-12-07 01:00, confirmed 2026-12-07 07:15) → PFL 1.97483 (peak 2026-12-18 08:30, confirmed 2026-12-18 12:15)
- 30m: PFL 1.93336 (peak 2026-11-11 22:00, confirmed 2026-11-11 23:00) → PFH 1.96460 (peak 2026-11-18 02:00, confirmed 2026-11-18 07:30) → PFL 1.95933 (peak 2026-12-01 15:00, confirmed 2026-12-02 00:30) → PFH 1.97689 (peak 2026-12-07 01:00, confirmed 2026-12-07 09:00)
- 1h: PFL 1.93336 (peak 2026-11-11 22:00, confirmed 2026-11-12 00:00) → PFH 1.96460 (peak 2026-11-18 02:00, confirmed 2026-11-18 08:00) → PFL 1.95481 (peak 2026-12-03 10:00, confirmed 2026-12-03 11:00) → PFH 1.98236 (peak 2026-12-08 16:00, confirmed 2026-12-09 01:00)
- 2h: PFH 1.94979 (peak 2026-11-10 12:00, confirmed 2026-11-11 12:00) → PFL 1.95481 (peak 2026-12-03 10:00, confirmed 2026-12-04 04:00) → PFH 1.99093 (peak 2026-12-11 02:00, confirmed 2026-12-11 16:00)
- 4h: PFH 1.99312 (peak 2026-11-25 08:00, confirmed 2026-11-27 04:00) → PFL 1.95481 (peak 2026-12-03 08:00, confirmed 2026-12-04 04:00) → PFH 1.99949 (peak 2026-12-16 00:00, confirmed 2026-12-17 12:00)
- 1D: -

**GBPCAD**
- 15m: PFL 1.88329 (peak 2026-11-16 11:00, confirmed 2026-11-18 00:00) → PFH 1.85575 (peak 2026-12-08 15:45, confirmed 2026-12-08 22:45) → PFL 1.85362 (peak 2026-12-14 09:15, confirmed 2026-12-14 13:30)
- 30m: PFL 1.88329 (peak 2026-11-16 11:00, confirmed 2026-11-18 00:00) → PFH 1.85575 (peak 2026-12-08 15:30, confirmed 2026-12-08 22:30) → PFL 1.85362 (peak 2026-12-14 09:00, confirmed 2026-12-14 13:30)
- 1h: PFL 1.88329 (peak 2026-11-16 11:00, confirmed 2026-11-18 00:00) → PFH 1.86708 (peak 2026-12-10 10:00, confirmed 2026-12-10 20:00) → PFL 1.85362 (peak 2026-12-14 09:00, confirmed 2026-12-14 15:00)
- 2h: PFL 1.88329 (peak 2026-11-16 10:00, confirmed 2026-11-18 00:00) → PFH 1.86708 (peak 2026-12-10 10:00, confirmed 2026-12-11 14:00) → PFL 1.85362 (peak 2026-12-14 08:00, confirmed 2026-12-14 12:00)
- 4h: PFL 1.88329 (peak 2026-11-16 08:00, confirmed 2026-11-18 00:00) → PFH 1.86708 (peak 2026-12-10 08:00, confirmed 2026-12-11 12:00)
- 1D: -

**GBPNZD**
- 15m: PFL 2.38112 (peak 2026-11-10 08:45, confirmed 2026-11-10 14:15) → PFH 2.40414 (peak 2026-11-17 02:45, confirmed 2026-11-17 08:30) → PFL 2.37653 (peak 2026-11-19 13:30, confirmed 2026-11-19 17:00) → PFH 2.40048 (peak 2026-11-23 13:15, confirmed 2026-11-23 14:15) → PFL 2.38998 (peak 2026-12-09 02:00, confirmed 2026-12-09 06:30)
- 30m: PFL 2.37751 (peak 2026-11-10 22:30, confirmed 2026-11-11 09:30) → PFH 2.40494 (peak 2026-11-17 22:30, confirmed 2026-11-18 00:30) → PFL 2.37653 (peak 2026-11-19 13:30, confirmed 2026-11-19 20:30) → PFH 2.40048 (peak 2026-11-23 13:00, confirmed 2026-11-23 14:30) → PFL 2.38998 (peak 2026-12-09 02:00, confirmed 2026-12-09 07:30)
- 1h: PFL 2.37751 (peak 2026-11-10 22:00, confirmed 2026-11-11 09:00) → PFH 2.40494 (peak 2026-11-17 22:00, confirmed 2026-11-18 07:00) → PFL 2.37653 (peak 2026-11-19 13:00, confirmed 2026-11-20 16:00) → PFH 2.40048 (peak 2026-11-23 13:00, confirmed 2026-11-23 14:00) → PFL 2.38998 (peak 2026-12-09 02:00, confirmed 2026-12-10 02:00)
- 2h: PFH 2.40447 (peak 2026-11-09 00:00, confirmed 2026-11-11 00:00) → PFL 2.37504 (peak 2026-11-11 22:00, confirmed 2026-11-12 06:00) → PFH 2.40494 (peak 2026-11-17 22:00, confirmed 2026-11-18 10:00) → PFL 2.37653 (peak 2026-11-19 12:00, confirmed 2026-11-20 16:00) → PFH 2.40048 (peak 2026-11-23 12:00, confirmed 2026-11-23 20:00) → PFL 2.38998 (peak 2026-12-09 02:00, confirmed 2026-12-10 06:00)
- 4h: PFH 2.40447 (peak 2026-11-09 00:00, confirmed 2026-11-11 00:00) → PFL 2.37751 (peak 2026-11-10 20:00, confirmed 2026-11-11 12:00) → PFH 2.40494 (peak 2026-11-17 20:00, confirmed 2026-11-19 00:00) → PFL 2.37653 (peak 2026-11-19 12:00, confirmed 2026-11-20 16:00) → PFH 2.40048 (peak 2026-11-23 12:00, confirmed 2026-11-25 08:00) → PFL 2.38998 (peak 2026-12-09 00:00, confirmed 2026-12-09 08:00)
- 1D: PFH 2.40563 (peak 2026-12-17 00:00, confirmed 2026-12-18 00:00)

## 8. Reading of the results

### 8.1 Which timeframe is more accurate for the peak formation

- **15m (the current tracker timeframe) is the least accurate at marking the peak itself.** Only 43.5% of confirmed 15m peaks hold for 3 days (price never trades beyond the peak extreme), only 36.9% of cycles reach Level III, and it flips most often (5.7 per symbol-month). Its cycle direction disagrees with 2h 34% of the time and with 4h 46% of the time. This is the "mixing up" the Sole Trader saw on GBP.
- **Higher timeframes mark cleaner peaks:** peak holds 3 days 43.5% (15m) → 53.3% (30m) → 63.9% (1h) → 70.2% (2h) → 70.9% (4h) → 74.0% (1D); Level III reach 36.9% → 45.0% → 54.9% → 65.6% → 70.5% → 72.6%. 30m is almost the same as 15m (93.4% same direction).
- **1D is too rare to time a cycle:** 73 peaks in 6 months (1.3 per symbol-month, 2–12 per symbol), median cycle 18 days pooled (per-symbol medians 7–60 days). **4h is clean but slow:** median 24 h from peak bar to confirmation; the GBPUSD 4h PFL of 9 Dec was a whipsaw (hold3 for 4h GBPUSD = 50%).
- **2h is the best balance:** 70.2% holds 3 days, 65.6% reach Level III, 4.7 flips per symbol-month, median cycle 7.0 days, median confirm delay 18 h, and the highest "+1 ADR before -0.5 ADR" rate (25.2%). 1h is faster (12.5 h delay) but less clean (63.9% holds, 54.9% L3).
- **No timeframe has a positive directional edge from the confirmation close:** Edge3 = -0.04 (15m), -0.01 (1h), -0.01 (2h), -0.09 (4h), -0.19 (1D); right direction 48–52%; +1 ADR before -0.5 ADR 19–25%. A confirmed peak is a late entry on every timeframe. The gain from a higher timeframe is a more accurate peak label and cleaner levels, not a profitable entry by itself.
- **The 15m signal did better only when it agreed with the higher-timeframe trend.** 15m flips with price on the same side of the 2h EMA50 (for example PFL with price above the 2h EMA50) had Edge3 +0.58 and 39.0% "+1 ADR before -0.5 ADR" (n=41), against -0.13 and 22.1% when against the EMA50 (n=276). With the 1h EMA50: +0.48 and 41.7% (n=36) against -0.10 and 22.1% (n=281). When the higher-timeframe cycle direction already matched the new 15m direction: 1h Edge3 +0.76 (n=24), 4h +0.16 (n=81). Counts are small: use this as a filter, not as a proven system.

### 8.2 What the GBP charts show now

- The live tracker (15m) shows all 6 GBP pairs UP (PFL) on 22 Dec: GBPUSD 1.27145 (peak 17 Dec), GBPJPY 205.415 (17 Dec), GBPAUD/GBPCAD/GBPCHF/GBPNZD new lows on 22 Dec.
- **GBPUSD:** the 5–12 Dec high was 1.30626 on 9 Dec. The 2h PFH from that high is still DOWN (confirmed 10 Dec, Level III reached) and the 1D cycle is DOWN from the 1.35031 high of 4 Nov. The 15m, 30m, 1h and 4h rules have flipped UP. The 4h flip (9 Dec at 1.29709) was a whipsaw.
- **GBPJPY:** the high was 210.580 on 9 Dec. The 2h, 4h and 1D cycles are still DOWN from that high (confirmed 10 Dec, Level III reached). Only 15m, 30m and 1h have flipped UP (PFL 205.415, 17–18 Dec).
- **GBPAUD:** 2h PFH from the 1.99093 high of 11 Dec (peak moved to 1.99949 on 16 Dec); 30m, 1h, 2h and 4h still DOWN. 15m is UP.
- **GBPCAD:** 1h/2h/4h PFH from the 1.86708 high of 10 Dec; 4h and 1D still DOWN. 15m–2h are UP.
- **GBPNZD:** 1D PFH 2.40563 confirmed 18 Dec; 15m–4h are UP.
- **GBPCHF:** no PFH at the 1.12001 high of 10 Dec; all 6 timeframes are UP now.
- So the Sole Trader is right for GBPUSD and GBPJPY: the 15m/1h UP is a bounce after the 9 Dec high, inside 2h/4h/1D DOWN formations. The 1h coded rule is not enough here: it already flipped UP on GBPUSD (17 Dec) and GBPJPY (18 Dec) after the bounce passed the 0.35x ADR + EMA50 test.

### 8.3 Recommendation

- **Use 2h as the main Peak Formation timeframe** (cycle direction, peaks, levels), with **4h/1D as the bigger bias check**. Use **15m only for entry timing**, and only in the 2h direction (same side of the 2h EMA50). Mark 15m PFL/PFH flips that go against the 2h cycle as **counter-trend**. 30m adds nothing over 15m; 1D is too slow.
- **Tracker:** show the 2h cycle (direction + peak) next to each 15m row and flag a 15m flip when it is against the 2h cycle. This is not built yet: it needs a Worker change and a deploy. The tracker rule is unchanged for now.
- **Limits:** no timeframe shows an edge from the confirmation close by itself. Stops, targets, costs and session timing were not tested. This is not a trading system and not financial advice.

### 8.4 Gemini review (red-team)

Files: `out/gemini_brief_pf_timeframes.md`, `out/gemini_review_pf_timeframes.md`. Verdict: **CAUTION**, numbers check ok.
- Flags: small samples in the aligned buckets (n=24–41) risk overfitting; six timeframes mean multiple comparisons; a blind entry at the confirmation close ignores BTMM session windows (London/New York) and strike zones; 2h is too slow for a 27-pip stop, so 15m stays for execution.
- Agrees with the reading: 2h for cycle bias and strike zones, 15m strictly for execution inside London/New York windows; tracker: add a 2h cycle direction column and colour-code 15m counter-trend flips; GBP: respect the 2h/4h DOWN bias from 9 Dec, do not trust 15m UP calls unless they align with the higher timeframe at a strike zone.
- Next test Gemini proposes: execution only during London/New York windows with a 27-pip stop and 50-pip target, filtered by the 2h EMA50. Not run in this study.

## 9. Caveats
- 6 months, 12 symbols, one market regime. Peak counts per timeframe are small (tens), so differences of a few points are noise. GBPAUD/GBPCAD/GBPNZD have 180 days of 5m data (not 215). WTI has no 6-month 5m file and is not in this study.
- Only the confirmation bars and EMA50 change with the timeframe; the 5-day window, 2-day freshness, 0.35x ADR threshold and Level III gate stay the same. No threshold search was done.
- "Right direction" (MFE > MAE) and "+1 ADR before -0.5 ADR" are simple path measures in ADR(14) units, without stops, costs, slippage or session windows. Entry is the confirmation close.
- Levels I/II/III are counted from the final peak extreme and can be touched on the confirmation bar itself; level timing is not compared across timeframes.
- The replay is causal: a cycle is confirmed at the close of a bar, and forward outcomes use later 5m bars. Daily ADR context uses completed UTC days only. Gemini noted a generic look-ahead caution; no look-ahead was found in the code.
- This is our coding of the BTMM Peak Formation rule, not Steve Mauro's exact subjective chart reading. M/W and H&S stay human review. Not financial advice.

## Files
- `out/pf_timeframe_study.json`: all numbers, per-timeframe and per-symbol stats, agreement matrix, filter buckets, GBP detail, every peak.
- `scripts/pf_timeframe_study.mjs`: this script (read-only, no network).
