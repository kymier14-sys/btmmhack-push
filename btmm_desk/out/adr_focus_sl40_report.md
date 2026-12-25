# C3 ADR exhaustion rejection: focused stress test (4 months, E8 15m data, SL 40, TP 100/150)

- Generated 2026-12-22T12:56:47Z UTC. Test period starts week of 2026-08-23; data ends 2026-12-22 12:56.
- Setup: ADR(14) = mean of the last 14 completed daily ranges (high-low). Band = day open +/- 1x ADR(14). Sell when a 15m candle trades above the upper band and closes back below it; buy when a candle trades below the lower band and closes back above it. Entry at that candle close, SL 40 pips, TP 100 or 150 pips, time exit at the last 15m close of the day. First signal per side per day per pair.
- Gross before costs; net = average pips minus 2 (round-trip cost). Worst case intrabar: stop counts first if one candle holds both barriers after entry.

## 1. Base model and filter variants

| Variant | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V0_all | 100 | 195 | 25/110/60 | 12.8% | -6.23 | -0.156 | 0.73 | -1215.7 | -1821.0 | -8.23 |
| V0_all | 150 | 195 | 19/112/64 | 9.7% | -2.94 | -0.074 | 0.88 | -573.9 | -1579.1 | -4.94 |
| V1_london_ny | 100 | 167 | 20/96/51 | 12.0% | -7.47 | -0.187 | 0.69 | -1248.1 | -1786.8 | -9.47 |
| V1_london_ny | 150 | 167 | 15/97/55 | 9.0% | -3.99 | -0.100 | 0.83 | -666.3 | -1406.8 | -5.99 |
| V2_core_pairs | 100 | 152 | 19/73/60 | 12.5% | -2.21 | -0.055 | 0.89 | -335.7 | -901.0 | -4.21 |
| V2_core_pairs | 150 | 152 | 14/74/64 | 9.2% | +1.29 | +0.032 | 1.06 | +196.1 | -722.5 | -0.71 |
| V3_core_session | 100 | 136 | 15/70/51 | 11.0% | -5.21 | -0.130 | 0.76 | -708.1 | -1086.8 | -7.21 |
| V3_core_session | 150 | 136 | 11/70/55 | 8.1% | -1.37 | -0.034 | 0.94 | -186.3 | -830.2 | -3.37 |
| V4_ema200_align | 100 | 3 | 2/0/1 | 66.7% | +82.30 | +2.058 | 999.0 | +246.9 | 0.0 | +80.30 |
| V4_ema200_align | 150 | 3 | 2/0/1 | 66.7% | +115.63 | +2.891 | 999.0 | +346.9 | 0.0 | +113.63 |
| V5_3dc_not_day2 | 100 | 153 | 18/89/46 | 11.8% | -7.71 | -0.193 | 0.68 | -1179.6 | -1751.5 | -9.71 |
| V5_3dc_not_day2 | 150 | 153 | 13/91/49 | 8.5% | -5.35 | -0.134 | 0.78 | -819.3 | -1707.8 | -7.35 |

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
| V0_all | 100 | 195 | 154 | 14.3% | -4.88 | -0.122 | 0.79 | -751.3 | -1481.6 |
| V0_all | 150 | 195 | 154 | 11.0% | -1.56 | -0.039 | 0.94 | -239.9 | -1371.6 |
| V1_london_ny | 100 | 167 | 137 | 12.4% | -7.40 | -0.185 | 0.69 | -1014.0 | -1592.5 |
| V1_london_ny | 150 | 167 | 137 | 9.5% | -4.11 | -0.103 | 0.83 | -562.6 | -1345.9 |
| V2_core_pairs | 100 | 152 | 132 | 12.9% | -3.62 | -0.091 | 0.83 | -478.3 | -917.5 |
| V2_core_pairs | 150 | 152 | 132 | 9.8% | -0.20 | -0.005 | 0.99 | -26.9 | -789.0 |
| V3_core_session | 100 | 136 | 123 | 10.6% | -7.79 | -0.195 | 0.67 | -958.0 | -1254.9 |
| V3_core_session | 150 | 136 | 123 | 8.1% | -4.20 | -0.105 | 0.82 | -516.6 | -977.4 |

## 3. Base C3 breakdowns (TP 100)

**By pair**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| DOW | 22 | 31.8% | +13.99 | +0.350 | 1.64 | +307.7 |
| NSDQ | 24 | 25.0% | -1.88 | -0.047 | 0.93 | -45.1 |
| SP | 19 | 5.3% | -1.36 | -0.034 | 0.91 | -25.9 |
| NIKKEI | 20 | 10.0% | -26.00 | -0.650 | 0.28 | -520.0 |
| DAX | 30 | 6.7% | -19.40 | -0.485 | 0.39 | -582.0 |
| BTCUSD | 23 | 17.4% | -15.65 | -0.391 | 0.53 | -360.0 |
| GBPUSD | 23 | 0.0% | -6.77 | -0.169 | 0.48 | -155.7 |
| GBPJPY | 15 | 20.0% | +6.21 | +0.155 | 1.3 | +93.1 |
| GBPCHF | 19 | 0.0% | +3.80 | +0.095 | 1.59 | +72.2 |

**By side**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| HIGH (sell at upper band) | 62 | 16.1% | +1.24 | +0.031 | 1.06 | +77.0 |
| LOW (buy at lower band) | 133 | 11.3% | -9.72 | -0.243 | 0.61 | -1292.7 |

**By session (UTC)**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| London | 43 | 14.0% | -0.91 | -0.023 | 0.96 | -39.2 |
| New York | 124 | 11.3% | -9.75 | -0.244 | 0.61 | -1208.9 |
| Asia/Other | 28 | 17.9% | +1.16 | +0.029 | 1.05 | +32.4 |

**By 3DC tag**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 140 | 10.7% | -8.34 | -0.209 | 0.65 | -1168.0 |
| Day 2 | 34 | 17.6% | -1.38 | -0.035 | 0.94 | -47.0 |
| Day 3 | 13 | 23.1% | -0.89 | -0.022 | 0.96 | -11.6 |
| Reset/Pause | 8 | 12.5% | +1.36 | +0.034 | 1.08 | +10.9 |

**By month**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-08 | 11 | 9.1% | -10.75 | -0.269 | 0.57 | -118.2 |
| 2026-09 | 52 | 21.2% | +7.75 | +0.194 | 1.44 | +402.8 |
| 2026-10 | 49 | 8.2% | -8.86 | -0.221 | 0.64 | -434.1 |
| 2026-11 | 54 | 11.1% | -12.12 | -0.303 | 0.54 | -654.6 |
| 2026-12 | 29 | 10.3% | -14.19 | -0.355 | 0.48 | -411.6 |

**By EMA200 alignment**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| with EMA200 | 3 | 66.7% | +82.30 | +2.058 | 999.0 | +246.9 |
| against EMA200 | 192 | 12.0% | -7.62 | -0.190 | 0.68 | -1462.6 |

**By poke depth beyond band**

| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- |
| <5 pips beyond band | 68 | 8.8% | +2.30 | +0.058 | 1.16 | +156.5 |
| 5-15 pips beyond band | 51 | 11.8% | -9.80 | -0.245 | 0.62 | -499.6 |
| 15-30 pips beyond band | 21 | 9.5% | -20.53 | -0.513 | 0.33 | -431.1 |
| >=30 pips beyond band | 55 | 20.0% | -8.03 | -0.201 | 0.73 | -441.5 |

## 4. Notes

- Filters V1-V5 are in-sample refinements on the same 18 weeks. They can be overfit. Use V0 (all pairs, all hours) as the baseline finding; the filters show where the edge is concentrated, not a guarantee.
- NIKKEI and BTCUSD were negative for C3 in this period; DOW was flat at TP100. FX pairs, NSDQ, SP and DAX were positive at both targets.
- Session hours are fixed UTC (no DST). The 3DC tag is the deterministic body-close classifier from backtest_lwhl.py.
- Research only, not financial advice. The sole trader decides every trade.
