# BTMM backtest: Last Week High / Low strike zones (watchlist, ~4 months)

- Generated: 2026-12-22T12:56:34Z (UTC)
- Data: E8 Markets MCP `e8_trade_history`; daily candles for levels/ADR(14)/3DC, 15-minute candles for signals.
- Test weeks (Sunday 00:00 UTC): 2026-08-23 to 2026-12-20 = 18 weekly cycles (the last week is partial, data ends 2026-12-22 12:56).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
- Fixed rules: SL 27 pips; TP tested at 50 and 100 pips; max 3 trades/day (portfolio cap variant).
- Entry/exit assumptions: 15-minute candles; entry at the level for touch models (M1, M2, M5) and at the close of the rejection candle for M3/M4. If a candle after entry contains both the stop and the target, the stop is taken first (worst case). In the entry candle of touch models only the stop can count. A trade still open at the end of the week closes at the last 15m close of the week (TIME). Costs: none in gross numbers; a 2-pip round-trip cost is shown as net.
- No M/W pattern recognition, no news filter, no EMA/TDI/pivot confluence, no scaling: this tests the core LWH/LWL strike-zone idea with the fixed 27/50/100 rules.

## Models

- **M1_touch_fade**: First touch of the level in the week, fade at the level (sell LWH, buy LWL), all hours
- **M2_alert_rule**: Same as M1 plus re-entry on a touch after price went more than 25 pips beyond the level (the alerts rule)
- **M3_wick_reject**: Stop-hunt confirmation: first 15m candle that pokes beyond the level and closes back inside, entry at that close, all hours
- **M4_reject_session_3dc**: M3 with London/NY window (07:00-20:00 UTC) and 3DC tag Day 1 or Day 3 (no Day 2 continuation)
- **M5_touch_breakout**: Opposite of M1: first touch traded as a breakout (buy LWH, sell LWL)

## 1. Overall results

| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1_touch_fade | 50 | 151 | 30/118/3 | 19.9% | -10.88 | -0.403 | 0.48 | -1643.2 | -1689.8 |
| M1_touch_fade | 100 | 151 | 16/124/11 | 10.6% | -9.52 | -0.353 | 0.57 | -1437.3 | -1610.9 |
| M2_alert_rule | 50 | 1166 | 180/978/8 | 15.4% | -14.89 | -0.552 | 0.34 | -17364.6 | -17452.6 |
| M2_alert_rule | 100 | 1166 | 112/1028/26 | 9.6% | -13.51 | -0.500 | 0.43 | -15747.4 | -15851.4 |
| M3_wick_reject | 50 | 142 | 40/98/4 | 28.2% | -4.34 | -0.161 | 0.77 | -616.3 | -718.2 |
| M3_wick_reject | 100 | 142 | 22/109/11 | 15.5% | -3.21 | -0.119 | 0.85 | -456.4 | -761.0 |
| M4_reject_session_3dc | 50 | 72 | 24/46/2 | 33.3% | -0.24 | -0.009 | 0.99 | -17.4 | -255.1 |
| M4_reject_session_3dc | 100 | 72 | 14/51/7 | 19.4% | +3.00 | +0.111 | 1.16 | +216.3 | -341.9 |
| M5_touch_breakout | 50 | 151 | 29/117/5 | 19.2% | -11.13 | -0.412 | 0.47 | -1680.6 | -1680.6 |
| M5_touch_breakout | 100 | 151 | 13/126/12 | 8.6% | -12.10 | -0.448 | 0.47 | -1827.6 | -1827.6 |

Win rate = TP hit / all trades (TIME exits count as not won). W/L/TIME = TP / SL / week-end time exit. Expectancy R = average pips / 27.

## 2. Per pair (TP 50, TP 100 for the two main models)

### M1_touch_fade - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 2/15/0 | 11.8% | -17.94 | -0.664 | 0.25 | -305.0 |
| NSDQ | 17 | 3/14/0 | 17.6% | -13.41 | -0.497 | 0.4 | -228.0 |
| SP | 15 | 2/12/1 | 13.3% | -14.73 | -0.546 | 0.32 | -221.0 |
| NIKKEI | 18 | 2/16/0 | 11.1% | -18.44 | -0.683 | 0.23 | -332.0 |
| DAX | 19 | 3/16/0 | 15.8% | -14.84 | -0.550 | 0.35 | -282.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 17 | 4/12/1 | 23.5% | -5.46 | -0.202 | 0.71 | -92.8 |
| GBPJPY | 15 | 7/8/0 | 46.7% | +8.93 | +0.331 | 1.62 | +134.0 |
| GBPCHF | 17 | 7/9/1 | 41.2% | +6.80 | +0.252 | 1.48 | +115.6 |

### M1_touch_fade - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 2/15/0 | 11.8% | -12.06 | -0.447 | 0.49 | -205.0 |
| NSDQ | 17 | 2/15/0 | 11.8% | -12.06 | -0.447 | 0.49 | -205.0 |
| SP | 15 | 0/14/1 | 0.0% | -25.00 | -0.926 | 0.01 | -375.0 |
| NIKKEI | 18 | 2/16/0 | 11.1% | -12.89 | -0.477 | 0.46 | -232.0 |
| DAX | 19 | 2/17/0 | 10.5% | -13.63 | -0.505 | 0.44 | -259.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 17 | 2/12/3 | 11.8% | -2.95 | -0.109 | 0.85 | -50.1 |
| GBPJPY | 15 | 4/10/1 | 26.7% | +7.39 | +0.274 | 1.38 | +110.8 |
| GBPCHF | 17 | 2/9/6 | 11.8% | +12.35 | +0.458 | 1.86 | +210.0 |

### M3_wick_reject - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 16 | 4/12/0 | 25.0% | -7.75 | -0.287 | 0.62 | -124.0 |
| NSDQ | 16 | 6/10/0 | 37.5% | +1.88 | +0.069 | 1.11 | +30.0 |
| SP | 15 | 4/10/1 | 26.7% | -4.52 | -0.167 | 0.75 | -67.8 |
| NIKKEI | 17 | 2/15/0 | 11.8% | -17.94 | -0.664 | 0.25 | -305.0 |
| DAX | 17 | 4/13/0 | 23.5% | -8.88 | -0.329 | 0.57 | -151.0 |
| BTCUSD | 16 | 2/14/0 | 12.5% | -17.38 | -0.644 | 0.26 | -278.0 |
| GBPUSD | 16 | 4/11/1 | 25.0% | -4.82 | -0.178 | 0.74 | -77.1 |
| GBPJPY | 14 | 8/6/0 | 57.1% | +17.00 | +0.630 | 2.47 | +238.0 |
| GBPCHF | 15 | 6/7/2 | 40.0% | +7.91 | +0.293 | 1.63 | +118.6 |

### M3_wick_reject - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 16 | 1/15/0 | 6.2% | -19.06 | -0.706 | 0.25 | -305.0 |
| NSDQ | 16 | 4/12/0 | 25.0% | +4.75 | +0.176 | 1.23 | +76.0 |
| SP | 15 | 1/12/2 | 6.7% | -11.82 | -0.438 | 0.45 | -177.3 |
| NIKKEI | 17 | 2/15/0 | 11.8% | -12.06 | -0.447 | 0.49 | -205.0 |
| DAX | 17 | 3/14/0 | 17.6% | -4.59 | -0.170 | 0.79 | -78.0 |
| BTCUSD | 16 | 2/14/0 | 12.5% | -11.12 | -0.412 | 0.53 | -178.0 |
| GBPUSD | 16 | 2/11/3 | 12.5% | -2.62 | -0.097 | 0.86 | -42.0 |
| GBPJPY | 14 | 5/9/0 | 35.7% | +18.36 | +0.680 | 2.06 | +257.0 |
| GBPCHF | 15 | 2/7/6 | 13.3% | +13.06 | +0.484 | 2.04 | +195.9 |

### M4_reject_session_3dc - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 11 | 3/8/0 | 27.3% | -6.00 | -0.222 | 0.69 | -66.0 |
| NSDQ | 4 | 1/3/0 | 25.0% | -7.75 | -0.287 | 0.62 | -31.0 |
| SP | 3 | 1/2/0 | 33.3% | -1.33 | -0.049 | 0.93 | -4.0 |
| NIKKEI | 4 | 1/3/0 | 25.0% | -7.75 | -0.287 | 0.62 | -31.0 |
| DAX | 10 | 4/6/0 | 40.0% | +3.80 | +0.141 | 1.23 | +38.0 |
| BTCUSD | 8 | 1/7/0 | 12.5% | -17.38 | -0.644 | 0.26 | -139.0 |
| GBPUSD | 14 | 4/9/1 | 28.6% | -1.65 | -0.061 | 0.9 | -23.1 |
| GBPJPY | 8 | 5/3/0 | 62.5% | +21.12 | +0.782 | 3.09 | +169.0 |
| GBPCHF | 10 | 4/5/1 | 40.0% | +6.97 | +0.258 | 1.52 | +69.7 |

### M4_reject_session_3dc - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 11 | 1/10/0 | 9.1% | -15.45 | -0.572 | 0.37 | -170.0 |
| NSDQ | 4 | 1/3/0 | 25.0% | +4.75 | +0.176 | 1.23 | +19.0 |
| SP | 3 | 1/2/0 | 33.3% | +15.33 | +0.568 | 1.85 | +46.0 |
| NIKKEI | 4 | 1/3/0 | 25.0% | +4.75 | +0.176 | 1.23 | +19.0 |
| DAX | 10 | 3/7/0 | 30.0% | +11.10 | +0.411 | 1.59 | +111.0 |
| BTCUSD | 8 | 1/7/0 | 12.5% | -11.12 | -0.412 | 0.53 | -89.0 |
| GBPUSD | 14 | 2/9/3 | 14.3% | +0.86 | +0.032 | 1.05 | +12.0 |
| GBPJPY | 8 | 3/5/0 | 37.5% | +20.62 | +0.764 | 2.22 | +165.0 |
| GBPCHF | 10 | 1/5/4 | 10.0% | +10.33 | +0.383 | 1.77 | +103.3 |

### M5_touch_breakout - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 1/16/0 | 5.9% | -22.47 | -0.832 | 0.12 | -382.0 |
| NSDQ | 17 | 1/16/0 | 5.9% | -22.47 | -0.832 | 0.12 | -382.0 |
| SP | 15 | 5/9/1 | 33.3% | +0.27 | +0.010 | 1.02 | +4.0 |
| NIKKEI | 18 | 0/18/0 | 0.0% | -27.00 | -1.000 | 0.0 | -486.0 |
| DAX | 19 | 6/13/0 | 31.6% | -2.68 | -0.099 | 0.85 | -51.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 17 | 7/9/1 | 41.2% | +5.95 | +0.220 | 1.41 | +101.1 |
| GBPJPY | 15 | 5/10/0 | 33.3% | -1.33 | -0.049 | 0.93 | -20.0 |
| GBPCHF | 17 | 4/10/3 | 23.5% | -1.92 | -0.071 | 0.88 | -32.7 |

### M5_touch_breakout - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 0/17/0 | 0.0% | -27.00 | -1.000 | 0.0 | -459.0 |
| NSDQ | 17 | 0/17/0 | 0.0% | -27.00 | -1.000 | 0.0 | -459.0 |
| SP | 15 | 1/11/3 | 6.7% | -7.33 | -0.272 | 0.63 | -110.0 |
| NIKKEI | 18 | 0/18/0 | 0.0% | -27.00 | -1.000 | 0.0 | -486.0 |
| DAX | 19 | 4/15/0 | 21.1% | -0.26 | -0.010 | 0.99 | -5.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 17 | 3/10/4 | 17.6% | +6.49 | +0.241 | 1.4 | +110.4 |
| GBPJPY | 15 | 4/11/0 | 26.7% | +6.87 | +0.254 | 1.35 | +103.0 |
| GBPCHF | 17 | 1/11/5 | 5.9% | -5.29 | -0.196 | 0.71 | -90.0 |

## 3. Breakdowns for M1 (touch fade) and M3 (wick rejection), TP 50 and TP 100

**M1_touch_fade TP50 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 62 | 14/47/1 | 22.6% | -8.67 | -0.321 | 0.58 | -537.8 | -537.8 |
| LOW | 89 | 16/71/2 | 18.0% | -12.42 | -0.460 | 0.42 | -1105.4 | -1310.0 |

**M1_touch_fade TP50 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 42 | 10/30/2 | 23.8% | -6.57 | -0.243 | 0.66 | -275.8 | -325.8 |
| New York | 54 | 12/42/0 | 22.2% | -9.89 | -0.366 | 0.53 | -534.0 | -580.0 |
| Asia/Other | 55 | 8/46/1 | 14.5% | -15.15 | -0.561 | 0.33 | -833.4 | -888.0 |

**M1_touch_fade TP50 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 94 | 22/70/2 | 23.4% | -7.98 | -0.296 | 0.6 | -750.2 | -861.8 |
| Day 2 | 25 | 2/22/1 | 8.0% | -19.64 | -0.727 | 0.17 | -491.0 | -491.0 |
| Day 3 | 16 | 3/13/0 | 18.8% | -12.56 | -0.465 | 0.43 | -201.0 | -201.0 |
| Reset/Pause | 0 | 0/0/0 | 0.0% | +0.00 | +0.000 | 0.0 | +0.0 | 0.0 |

**M1_touch_fade TP50 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 43 | 7/36/0 | 16.3% | -14.47 | -0.536 | 0.36 | -622.0 | -672.0 |
| ADR(14) not reached | 108 | 23/82/3 | 21.3% | -9.46 | -0.350 | 0.54 | -1021.2 | -1121.8 |

**M1_touch_fade TP100 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 62 | 9/49/4 | 14.5% | -3.51 | -0.130 | 0.84 | -217.6 | -394.0 |
| LOW | 89 | 7/75/7 | 7.9% | -13.70 | -0.508 | 0.41 | -1219.7 | -1534.7 |

**M1_touch_fade TP100 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 42 | 5/31/6 | 11.9% | -1.84 | -0.068 | 0.91 | -77.1 | -352.0 |
| New York | 54 | 6/45/3 | 11.1% | -11.45 | -0.424 | 0.5 | -618.3 | -764.3 |
| Asia/Other | 55 | 5/48/2 | 9.1% | -13.49 | -0.500 | 0.43 | -741.9 | -896.5 |

**M1_touch_fade TP100 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 94 | 12/73/9 | 12.8% | -5.41 | -0.200 | 0.75 | -508.8 | -708.3 |
| Day 2 | 25 | 2/22/1 | 8.0% | -15.64 | -0.579 | 0.34 | -391.0 | -437.0 |
| Day 3 | 16 | 1/15/0 | 6.2% | -19.06 | -0.706 | 0.25 | -305.0 | -305.0 |
| Reset/Pause | 0 | 0/0/0 | 0.0% | +0.00 | +0.000 | 0.0 | +0.0 | 0.0 |

**M1_touch_fade TP100 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 43 | 2/37/4 | 4.7% | -15.96 | -0.591 | 0.32 | -686.1 | -719.5 |
| ADR(14) not reached | 108 | 14/87/7 | 13.0% | -6.96 | -0.258 | 0.68 | -751.2 | -951.8 |

**M3_wick_reject TP50 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 58 | 15/42/1 | 25.9% | -6.28 | -0.233 | 0.68 | -364.1 | -425.1 |
| LOW | 84 | 25/56/3 | 29.8% | -3.00 | -0.111 | 0.83 | -252.2 | -419.8 |

**M3_wick_reject TP50 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 37 | 13/22/2 | 35.1% | +2.18 | +0.081 | 1.14 | +80.6 | -112.0 |
| New York | 50 | 15/34/1 | 30.0% | -3.32 | -0.123 | 0.82 | -165.8 | -261.8 |
| Asia/Other | 55 | 12/42/1 | 21.8% | -9.66 | -0.358 | 0.53 | -531.1 | -553.0 |

**M3_wick_reject TP50 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 97 | 29/65/3 | 29.9% | -2.86 | -0.106 | 0.84 | -277.5 | -406.4 |
| Day 2 | 21 | 2/18/1 | 9.5% | -18.28 | -0.677 | 0.21 | -383.8 | -406.8 |
| Day 3 | 12 | 5/7/0 | 41.7% | +5.08 | +0.188 | 1.32 | +61.0 | -135.0 |
| Reset/Pause | 0 | 0/0/0 | 0.0% | +0.00 | +0.000 | 0.0 | +0.0 | 0.0 |

**M3_wick_reject TP50 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 45 | 11/33/1 | 24.4% | -7.47 | -0.277 | 0.62 | -336.3 | -341.0 |
| ADR(14) not reached | 97 | 29/65/3 | 29.9% | -2.89 | -0.107 | 0.84 | -280.0 | -439.9 |

**M3_wick_reject TP100 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 58 | 10/44/4 | 17.2% | -0.01 | -0.000 | 1.0 | -0.3 | -270.0 |
| LOW | 84 | 12/65/7 | 14.3% | -5.43 | -0.201 | 0.74 | -456.1 | -637.6 |

**M3_wick_reject TP100 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 37 | 6/25/6 | 16.2% | +2.51 | +0.093 | 1.13 | +92.8 | -196.1 |
| New York | 50 | 10/38/2 | 20.0% | +0.03 | +0.001 | 1.0 | +1.7 | -244.5 |
| Asia/Other | 55 | 6/46/3 | 10.9% | -10.02 | -0.371 | 0.56 | -550.9 | -617.3 |

**M3_wick_reject TP100 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 97 | 16/72/9 | 16.5% | -1.06 | -0.039 | 0.95 | -103.3 | -534.2 |
| Day 2 | 21 | 1/19/1 | 4.8% | -19.56 | -0.725 | 0.2 | -410.8 | -483.8 |
| Day 3 | 12 | 3/9/0 | 25.0% | +4.75 | +0.176 | 1.23 | +57.0 | -162.0 |
| Reset/Pause | 0 | 0/0/0 | 0.0% | +0.00 | +0.000 | 0.0 | +0.0 | 0.0 |

**M3_wick_reject TP100 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 45 | 8/34/3 | 17.8% | -1.22 | -0.045 | 0.94 | -54.9 | -240.0 |
| ADR(14) not reached | 97 | 14/75/8 | 14.4% | -4.14 | -0.153 | 0.8 | -401.5 | -600.8 |

## 4. Portfolio view with the 3-trades-per-day cap (signals in time order, UTC day)

| Model | TP | Signals | Trades kept | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1_touch_fade | 50 | 151 | 139 | 29/108/2 | 20.9% | -10.30 | -0.382 | 0.51 | -1431.8 | -1496.8 |
| M1_touch_fade | 100 | 151 | 139 | 16/113/10 | 11.5% | -8.27 | -0.306 | 0.63 | -1148.9 | -1340.9 |
| M2_alert_rule | 50 | 1166 | 256 | 37/218/1 | 14.5% | -15.74 | -0.583 | 0.32 | -4030.1 | -4030.1 |
| M2_alert_rule | 100 | 1166 | 256 | 21/229/6 | 8.2% | -15.16 | -0.561 | 0.37 | -3880.6 | -3880.6 |
| M3_wick_reject | 50 | 142 | 132 | 37/92/3 | 28.0% | -4.60 | -0.170 | 0.76 | -607.2 | -698.2 |
| M3_wick_reject | 100 | 142 | 132 | 20/102/10 | 15.2% | -3.56 | -0.132 | 0.83 | -470.3 | -626.0 |
| M4_reject_session_3dc | 50 | 72 | 70 | 24/44/2 | 34.3% | +0.52 | +0.019 | 1.03 | +36.6 | -255.1 |
| M4_reject_session_3dc | 100 | 72 | 70 | 14/49/7 | 20.0% | +3.86 | +0.143 | 1.2 | +270.3 | -341.9 |
| M5_touch_breakout | 50 | 151 | 139 | 26/109/4 | 18.7% | -11.55 | -0.428 | 0.46 | -1606.0 | -1606.0 |
| M5_touch_breakout | 100 | 151 | 139 | 13/117/9 | 9.4% | -11.70 | -0.433 | 0.49 | -1626.7 | -1626.7 |

## 5. Predictability: did the week touch the level, and did it respect or break it?

| Pair | Level-weeks | Touched | Touch rate | Fade win rate M1 TP50 | Breakout win rate M5 TP50 | Fade avg pips M1 TP50 |
| --- | --- | --- | --- | --- | --- | --- |
| DOW | 36 | 17 | 47.2% | 11.8% | 5.9% | -17.94 |
| NSDQ | 36 | 17 | 47.2% | 17.6% | 5.9% | -13.41 |
| SP | 36 | 15 | 41.7% | 13.3% | 33.3% | -14.73 |
| NIKKEI | 36 | 18 | 50.0% | 11.1% | 0.0% | -18.44 |
| DAX | 36 | 19 | 52.8% | 15.8% | 31.6% | -14.84 |
| BTCUSD | 36 | 16 | 44.4% | 0.0% | 0.0% | -27.00 |
| GBPUSD | 36 | 17 | 47.2% | 23.5% | 41.2% | -5.46 |
| GBPJPY | 36 | 15 | 41.7% | 46.7% | 33.3% | +8.93 |
| GBPCHF | 36 | 17 | 47.2% | 41.2% | 23.5% | +6.80 |

Overall: 151 of 324 level-weeks touched (46.6%). At a first touch, the fade (fade side TP50 before 27 pips adverse) won 19.9% (avg -10.88 pips) and the breakout side won 19.2% (avg -11.13 pips).

## 6. Notes and limits

- Sample: 18 weekly cycles, 9 pairs -> up to ~324 level-weeks. That is a small sample per pair (~30-40 level events); treat per-pair differences as noise until more months are added.
- The CSV has every trade; the 3DC tag is a deterministic reading of the MMM 3-Day Cycle using body closes only (see `classify_3dc` in `scripts/backtest_lwhl.py`). It is not a discretionary count.
- M3/M4 entry is the close of the rejection candle; real fills can differ. No spread, slippage, swap or commission in gross numbers; subtract ~2 pips per trade for costs (see net in the summary JSON).
- M2 can hold two trades on the same level at the same time (first touch + retest); the CSV flags them by kind (touch/retest).
- Research only, not financial advice. The sole trader decides every trade.
