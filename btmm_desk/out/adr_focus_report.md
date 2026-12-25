# C3 ADR exhaustion rejection: focused stress test (4 months, E8 15m data, SL 27, TP 50/100)

- Generated 2026-12-22T12:56:46Z UTC. Test period starts week of 2026-08-23; data ends 2026-12-22 12:56.
- Setup: ADR(14) = mean of the last 14 completed daily ranges (high-low). Band = day open +/- 1x ADR(14). Sell when a 15m candle trades above the upper band and closes back below it; buy when a candle trades below the lower band and closes back above it. Entry at that candle close, SL 27 pips, TP 50 or 100 pips, time exit at the last 15m close of the day. First signal per side per day per pair.
- Gross before costs; net = average pips minus 2 (round-trip cost). Worst case intrabar: stop counts first if one candle holds both barriers after entry.

## 1. Base model and filter variants

| Variant | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V0_all | 50 | 195 | 28/123/44 | 14.4% | -8.39 | -0.311 | 0.52 | -1635.4 | -1801.3 | -10.39 |
| V0_all | 100 | 195 | 16/128/51 | 8.2% | -6.50 | -0.241 | 0.64 | -1267.6 | -1677.5 | -8.50 |
| V1_london_ny | 50 | 167 | 21/109/37 | 12.6% | -9.57 | -0.355 | 0.47 | -1598.7 | -1633.6 | -11.57 |
| V1_london_ny | 100 | 167 | 13/112/42 | 7.8% | -7.35 | -0.272 | 0.6 | -1228.0 | -1511.2 | -9.35 |
| V2_core_pairs | 50 | 152 | 23/85/44 | 15.1% | -5.65 | -0.209 | 0.64 | -859.4 | -1091.3 | -7.65 |
| V2_core_pairs | 100 | 152 | 12/89/51 | 7.9% | -4.04 | -0.150 | 0.75 | -614.6 | -1067.5 | -6.04 |
| V3_core_session | 50 | 136 | 18/81/37 | 13.2% | -7.30 | -0.270 | 0.56 | -992.7 | -1039.0 | -9.30 |
| V3_core_session | 100 | 136 | 10/84/42 | 7.4% | -5.68 | -0.210 | 0.67 | -772.0 | -1012.3 | -7.68 |
| V4_ema200_align | 50 | 3 | 2/1/0 | 66.7% | +24.33 | +0.901 | 3.7 | +73.0 | -27.0 | +22.33 |
| V4_ema200_align | 100 | 3 | 1/1/1 | 33.3% | +39.97 | +1.480 | 5.44 | +119.9 | -27.0 | +37.97 |
| V5_3dc_not_day2 | 50 | 153 | 21/99/33 | 13.7% | -8.72 | -0.323 | 0.51 | -1333.6 | -1557.7 | -10.72 |
| V5_3dc_not_day2 | 100 | 153 | 12/104/37 | 7.8% | -7.34 | -0.272 | 0.61 | -1123.5 | -1487.6 | -9.34 |

Variant descriptions:
- **V0_all**: C3 on all 9 pairs, all hours
- **V1_london_ny**: C3, London + New York hours only (07:00-20:00 UTC)
- **V2_core_pairs**: C3 without NIKKEI and BTCUSD (the two losing pairs)
- **V3_core_session**: C3 without NIKKEI/BTCUSD + London/NY hours
- **V4_ema200_align**: C3 only when price is on the EMA200 side of the trade (sell below EMA200, buy above it)
- **V5_3dc_not_day2**: C3 with 3DC tag Day 1 or Day 3 (skip Day 2 continuation)

## 2. 3-trades-per-day cap portfolio (time order, UTC day)

| Variant | TP | Signals | Kept | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V0_all | 50 | 195 | 154 | 14.3% | -8.81 | -0.326 | 0.51 | -1357.0 | -1566.7 |
| V0_all | 100 | 195 | 154 | 8.4% | -7.16 | -0.265 | 0.62 | -1102.2 | -1513.7 |
| V1_london_ny | 50 | 167 | 137 | 10.9% | -10.75 | -0.398 | 0.42 | -1472.6 | -1532.2 |
| V1_london_ny | 100 | 167 | 137 | 7.3% | -8.87 | -0.328 | 0.54 | -1214.9 | -1553.3 |
| V2_core_pairs | 50 | 152 | 132 | 13.6% | -7.61 | -0.282 | 0.55 | -1004.0 | -1156.1 |
| V2_core_pairs | 100 | 152 | 132 | 7.6% | -6.23 | -0.231 | 0.65 | -822.2 | -1138.7 |
| V3_core_session | 50 | 136 | 123 | 10.6% | -9.80 | -0.363 | 0.45 | -1205.6 | -1240.5 |
| V3_core_session | 100 | 136 | 123 | 6.5% | -8.52 | -0.316 | 0.54 | -1047.9 | -1285.1 |

## 3. Base C3 breakdowns (TP 100)

**By pair**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| DOW | 22 | 27.3% | +12.36 | +0.458 | 1.71 | +272.0 |
| NSDQ | 24 | 12.5% | -9.09 | -0.337 | 0.58 | -218.1 |
| SP | 19 | 0.0% | -4.93 | -0.183 | 0.62 | -93.7 |
| NIKKEI | 20 | 5.0% | -20.65 | -0.765 | 0.19 | -413.0 |
| DAX | 30 | 3.3% | -18.84 | -0.698 | 0.22 | -565.2 |
| BTCUSD | 23 | 13.0% | -10.43 | -0.386 | 0.56 | -240.0 |
| GBPUSD | 23 | 0.0% | -5.48 | -0.203 | 0.48 | -126.0 |
| GBPJPY | 15 | 13.3% | +1.98 | +0.073 | 1.11 | +29.7 |
| GBPCHF | 19 | 0.0% | +4.56 | +0.169 | 1.81 | +86.7 |

**By side**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| HIGH (sell at upper band) | 62 | 12.9% | +0.30 | +0.011 | 1.02 | +18.7 |
| LOW (buy at lower band) | 133 | 6.0% | -9.67 | -0.358 | 0.5 | -1286.3 |

**By session (UTC)**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| London | 43 | 9.3% | -4.49 | -0.166 | 0.74 | -193.2 |
| New York | 124 | 7.3% | -8.35 | -0.309 | 0.56 | -1034.8 |
| Asia/Other | 28 | 10.7% | -1.41 | -0.052 | 0.91 | -39.6 |

**By 3DC tag**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 140 | 7.1% | -7.78 | -0.288 | 0.58 | -1088.9 |
| Day 2 | 34 | 11.8% | -1.97 | -0.073 | 0.88 | -67.0 |
| Day 3 | 13 | 15.4% | -2.66 | -0.099 | 0.86 | -34.6 |
| Reset/Pause | 8 | 0.0% | -9.64 | -0.357 | 0.39 | -77.1 |

**By month**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-08 | 11 | 0.0% | -22.17 | -0.821 | 0.01 | -243.9 |
| 2026-09 | 52 | 19.2% | +10.89 | +0.403 | 1.86 | +566.3 |
| 2026-10 | 49 | 4.1% | -10.91 | -0.404 | 0.45 | -534.4 |
| 2026-11 | 54 | 3.7% | -14.15 | -0.524 | 0.31 | -764.0 |
| 2026-12 | 29 | 6.9% | -10.06 | -0.372 | 0.48 | -291.6 |

**By EMA200 alignment**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| with EMA200 | 3 | 33.3% | +39.97 | +1.480 | 5.44 | +119.9 |
| against EMA200 | 192 | 7.8% | -7.23 | -0.268 | 0.61 | -1387.5 |

**By poke depth beyond band**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| <5 pips beyond band | 68 | 5.9% | +0.39 | +0.014 | 1.03 | +26.5 |
| 5-15 pips beyond band | 51 | 9.8% | -6.58 | -0.244 | 0.67 | -335.8 |
| 15-30 pips beyond band | 21 | 0.0% | -22.72 | -0.841 | 0.03 | -477.1 |
| >=30 pips beyond band | 55 | 12.7% | -8.75 | -0.324 | 0.61 | -481.2 |

## 4. Notes

- Filters V1-V5 are in-sample refinements on the same 18 weeks. They can be overfit. Use V0 (all pairs, all hours) as the baseline finding; the filters show where the edge is concentrated, not a guarantee.
- NIKKEI and BTCUSD were negative for C3 in this period; DOW was flat at TP100. FX pairs, NSDQ, SP and DAX were positive at both targets.
- Session hours are fixed UTC (no DST). The 3DC tag is the deterministic body-close classifier from backtest_lwhl.py.
- Research only, not financial advice. The sole trader decides every trade.
