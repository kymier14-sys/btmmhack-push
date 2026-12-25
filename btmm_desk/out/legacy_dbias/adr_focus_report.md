# C3 ADR exhaustion rejection: focused stress test (4 months, E8 15m data)

- Generated 2026-12-22T05:31:01Z UTC. Test period starts week of 2026-08-23; data ends 2026-12-22 05:15.
- Setup: ADR(14) = mean of the last 14 completed daily ranges (high-low). Band = day open +/- 1x ADR(14). Sell when a 15m candle trades above the upper band and closes back below it; buy when a candle trades below the lower band and closes back above it. Entry at that candle close, SL 27 pips, TP 50 or 100 pips, time exit at the last 15m close of the day. First signal per side per day per pair.
- Gross before costs; net = average pips minus 2 (round-trip cost). Worst case intrabar: stop counts first if one candle holds both barriers after entry.

## 1. Base model and filter variants

| Variant | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V0_all | 50 | 469 | 140/236/93 | 29.9% | +4.11 | +0.152 | 1.29 | +1928.1 | -636.3 | +2.11 |
| V0_all | 100 | 469 | 67/257/145 | 14.3% | +7.34 | +0.272 | 1.48 | +3443.6 | -852.1 | +5.34 |
| V1_london_ny | 50 | 327 | 89/166/72 | 27.2% | +2.94 | +0.109 | 1.21 | +961.0 | -528.3 | +0.94 |
| V1_london_ny | 100 | 327 | 46/181/100 | 14.1% | +5.97 | +0.221 | 1.38 | +1952.3 | -794.6 | +3.97 |
| V2_core_pairs | 50 | 391 | 131/168/92 | 33.5% | +8.48 | +0.314 | 1.7 | +3314.1 | -524.3 | +6.48 |
| V2_core_pairs | 100 | 391 | 59/188/144 | 15.1% | +11.53 | +0.427 | 1.85 | +4506.6 | -813.6 | +9.53 |
| V3_core_session | 50 | 288 | 86/130/72 | 29.9% | +6.19 | +0.229 | 1.48 | +1783.0 | -443.3 | +4.19 |
| V3_core_session | 100 | 288 | 43/145/100 | 14.9% | +9.11 | +0.337 | 1.64 | +2624.3 | -732.6 | +7.11 |
| V4_ema200_align | 50 | 160 | 57/70/33 | 35.6% | +10.86 | +0.402 | 1.92 | +1738.0 | -99.9 | +8.86 |
| V4_ema200_align | 100 | 160 | 28/75/57 | 17.5% | +15.95 | +0.591 | 2.25 | +2551.9 | -177.0 | +13.95 |
| V5_3dc_not_day2 | 50 | 367 | 113/178/76 | 30.8% | +5.36 | +0.199 | 1.4 | +1968.7 | -521.5 | +3.36 |
| V5_3dc_not_day2 | 100 | 367 | 52/192/123 | 14.2% | +9.11 | +0.338 | 1.63 | +3345.1 | -675.5 | +7.11 |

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
| V0_all | 50 | 469 | 249 | 31.7% | +4.69 | +0.174 | 1.34 | +1168.1 | -266.2 |
| V0_all | 100 | 469 | 249 | 13.3% | +5.89 | +0.218 | 1.38 | +1467.0 | -533.2 |
| V1_london_ny | 50 | 327 | 209 | 30.6% | +6.18 | +0.229 | 1.48 | +1291.6 | -236.2 |
| V1_london_ny | 100 | 327 | 209 | 15.3% | +8.09 | +0.300 | 1.55 | +1690.3 | -420.5 |
| V2_core_pairs | 50 | 391 | 234 | 36.8% | +11.25 | +0.417 | 2.02 | +2632.0 | -227.2 |
| V2_core_pairs | 100 | 391 | 234 | 14.1% | +12.12 | +0.449 | 1.93 | +2837.0 | -474.5 |
| V3_core_session | 50 | 288 | 197 | 32.0% | +8.89 | +0.329 | 1.76 | +1751.4 | -227.2 |
| V3_core_session | 100 | 288 | 197 | 15.7% | +10.66 | +0.395 | 1.79 | +2100.1 | -420.5 |

## 3. Base C3 breakdowns (TP 100)

**By pair**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| DOW | 56 | 21.4% | +0.21 | +0.008 | 1.01 | +12.0 |
| NSDQ | 69 | 27.5% | +11.09 | +0.411 | 1.6 | +765.2 |
| SP | 61 | 8.2% | +12.25 | +0.454 | 2.27 | +747.3 |
| NIKKEI | 55 | 9.1% | -14.96 | -0.554 | 0.38 | -823.0 |
| DAX | 52 | 30.8% | +12.89 | +0.477 | 1.71 | +670.2 |
| BTCUSD | 23 | 13.0% | -10.43 | -0.386 | 0.56 | -240.0 |
| GBPUSD | 56 | 0.0% | +13.27 | +0.492 | 2.84 | +743.2 |
| GBPJPY | 46 | 15.2% | +18.18 | +0.674 | 2.38 | +836.5 |
| GBPCHF | 51 | 0.0% | +14.36 | +0.532 | 3.71 | +732.2 |

**By side**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| HIGH (sell at upper band) | 235 | 14.9% | +8.36 | +0.310 | 1.57 | +1965.6 |
| LOW (buy at lower band) | 234 | 13.7% | +6.32 | +0.234 | 1.4 | +1478.0 |

**By session (UTC)**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| London | 152 | 17.1% | +11.73 | +0.434 | 1.84 | +1782.3 |
| New York | 175 | 11.4% | +0.97 | +0.036 | 1.06 | +170.0 |
| Asia/Other | 142 | 14.8% | +10.50 | +0.389 | 1.72 | +1491.3 |

**By 3DC tag**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 319 | 14.7% | +10.45 | +0.387 | 1.73 | +3334.3 |
| Day 2 | 90 | 14.4% | -0.36 | -0.013 | 0.98 | -32.1 |
| Day 3 | 48 | 10.4% | +0.22 | +0.008 | 1.01 | +10.8 |
| Reset/Pause | 12 | 16.7% | +10.88 | +0.403 | 1.92 | +130.6 |

**By month**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-08 | 33 | 15.2% | +6.52 | +0.242 | 1.42 | +215.3 |
| 2026-09 | 142 | 14.1% | +10.82 | +0.401 | 1.8 | +1536.2 |
| 2026-10 | 98 | 11.2% | -0.90 | -0.033 | 0.95 | -88.4 |
| 2026-11 | 121 | 18.2% | +12.44 | +0.461 | 1.84 | +1504.9 |
| 2026-12 | 75 | 12.0% | +3.67 | +0.136 | 1.23 | +275.6 |

**By EMA200 alignment**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| with EMA200 | 160 | 17.5% | +15.95 | +0.591 | 2.25 | +2551.9 |
| against EMA200 | 309 | 12.6% | +2.89 | +0.107 | 1.18 | +891.7 |

**By poke depth beyond band**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| <5 pips beyond band | 154 | 9.1% | +11.94 | +0.442 | 2.14 | +1839.4 |
| 5-15 pips beyond band | 104 | 10.6% | +12.16 | +0.450 | 2.0 | +1264.2 |
| 15-30 pips beyond band | 78 | 24.4% | +10.86 | +0.402 | 1.63 | +847.2 |
| >=30 pips beyond band | 133 | 17.3% | -3.81 | -0.141 | 0.83 | -507.2 |

## 4. Notes

- Filters V1-V5 are in-sample refinements on the same 18 weeks. They can be overfit. Use V0 (all pairs, all hours) as the baseline finding; the filters show where the edge is concentrated, not a guarantee.
- NIKKEI and BTCUSD were negative for C3 in this period; DOW was flat at TP100. FX pairs, NSDQ, SP and DAX were positive at both targets.
- Session hours are fixed UTC (no DST). The 3DC tag is the deterministic body-close classifier from backtest_lwhl.py.
- Research only, not financial advice. The sole trader decides every trade.
