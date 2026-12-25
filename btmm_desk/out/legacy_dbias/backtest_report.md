# BTMM backtest: Last Week High / Low strike zones (watchlist, ~4 months)

- Generated: 2026-12-22T05:17:42Z (UTC)
- Data: E8 Markets MCP `e8_trade_history`; daily candles for levels/ADR(14)/3DC, 15-minute candles for signals.
- Test weeks (Sunday 00:00 UTC): 2026-08-23 to 2026-12-20 = 18 weekly cycles (the last week is partial, data ends 2026-12-22 05:15).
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
| M1_touch_fade | 50 | 154 | 32/119/3 | 20.8% | -10.24 | -0.379 | 0.51 | -1577.1 | -1578.8 |
| M1_touch_fade | 100 | 154 | 17/127/10 | 11.0% | -9.04 | -0.335 | 0.59 | -1392.8 | -1394.5 |
| M2_alert_rule | 50 | 1176 | 178/991/7 | 15.1% | -15.17 | -0.562 | 0.33 | -17843.1 | -17951.8 |
| M2_alert_rule | 100 | 1176 | 113/1039/24 | 9.6% | -13.56 | -0.502 | 0.43 | -15948.1 | -16149.8 |
| M3_wick_reject | 50 | 143 | 45/95/3 | 31.5% | -2.08 | -0.077 | 0.88 | -296.9 | -414.9 |
| M3_wick_reject | 100 | 143 | 28/105/10 | 19.6% | +1.90 | +0.070 | 1.1 | +271.8 | -405.0 |
| M4_reject_session_3dc | 50 | 70 | 22/47/1 | 31.4% | -2.13 | -0.079 | 0.88 | -149.1 | -251.1 |
| M4_reject_session_3dc | 100 | 70 | 15/51/4 | 21.4% | +4.14 | +0.153 | 1.21 | +289.5 | -385.1 |
| M5_touch_breakout | 50 | 154 | 32/117/5 | 20.8% | -9.90 | -0.366 | 0.52 | -1523.9 | -1523.9 |
| M5_touch_breakout | 100 | 154 | 16/126/12 | 10.4% | -9.72 | -0.360 | 0.56 | -1496.7 | -1600.1 |

Win rate = TP hit / all trades (TIME exits count as not won). W/L/TIME = TP / SL / week-end time exit. Expectancy R = average pips / 27.

## 2. Per pair (TP 50, TP 100 for the two main models)

### M1_touch_fade - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 2/15/0 | 11.8% | -17.94 | -0.664 | 0.25 | -305.0 |
| NSDQ | 18 | 4/14/0 | 22.2% | -9.89 | -0.366 | 0.53 | -178.0 |
| SP | 16 | 3/12/1 | 18.8% | -10.69 | -0.396 | 0.47 | -171.0 |
| NIKKEI | 18 | 1/17/0 | 5.6% | -22.72 | -0.842 | 0.11 | -409.0 |
| DAX | 20 | 4/16/0 | 20.0% | -11.60 | -0.430 | 0.46 | -232.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 18 | 5/12/1 | 27.8% | -2.38 | -0.088 | 0.87 | -42.8 |
| GBPJPY | 14 | 6/8/0 | 42.9% | +6.00 | +0.222 | 1.39 | +84.0 |
| GBPCHF | 17 | 7/9/1 | 41.2% | +6.39 | +0.237 | 1.45 | +108.7 |

### M1_touch_fade - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 1/16/0 | 5.9% | -19.53 | -0.723 | 0.23 | -332.0 |
| NSDQ | 18 | 3/15/0 | 16.7% | -5.83 | -0.216 | 0.74 | -105.0 |
| SP | 16 | 1/14/1 | 6.2% | -17.19 | -0.637 | 0.27 | -275.0 |
| NIKKEI | 18 | 1/17/0 | 5.6% | -19.94 | -0.739 | 0.22 | -359.0 |
| DAX | 20 | 3/17/0 | 15.0% | -7.95 | -0.294 | 0.65 | -159.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 18 | 2/13/3 | 11.1% | -1.81 | -0.067 | 0.91 | -32.6 |
| GBPJPY | 14 | 4/10/0 | 28.6% | +9.29 | +0.344 | 1.48 | +130.0 |
| GBPCHF | 17 | 2/9/6 | 11.8% | +10.11 | +0.374 | 1.71 | +171.8 |

### M3_wick_reject - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 15 | 3/12/0 | 20.0% | -11.60 | -0.430 | 0.46 | -174.0 |
| NSDQ | 18 | 10/8/0 | 55.6% | +15.78 | +0.584 | 2.31 | +284.0 |
| SP | 16 | 5/10/1 | 31.2% | -1.11 | -0.041 | 0.93 | -17.8 |
| NIKKEI | 17 | 2/15/0 | 11.8% | -17.94 | -0.664 | 0.25 | -305.0 |
| DAX | 17 | 5/12/0 | 29.4% | -4.35 | -0.161 | 0.77 | -74.0 |
| BTCUSD | 16 | 2/14/0 | 12.5% | -17.38 | -0.644 | 0.26 | -278.0 |
| GBPUSD | 17 | 5/11/1 | 29.4% | -1.59 | -0.059 | 0.91 | -27.1 |
| GBPJPY | 12 | 7/5/0 | 58.3% | +17.92 | +0.664 | 2.59 | +215.0 |
| GBPCHF | 15 | 6/8/1 | 40.0% | +5.33 | +0.198 | 1.36 | +80.0 |

### M3_wick_reject - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 15 | 2/13/0 | 13.3% | -10.07 | -0.373 | 0.57 | -151.0 |
| NSDQ | 18 | 7/11/0 | 38.9% | +22.39 | +0.829 | 2.36 | +403.0 |
| SP | 16 | 2/12/2 | 12.5% | -4.83 | -0.179 | 0.76 | -77.3 |
| NIKKEI | 17 | 2/15/0 | 11.8% | -12.06 | -0.447 | 0.49 | -205.0 |
| DAX | 17 | 4/13/0 | 23.5% | +2.88 | +0.107 | 1.14 | +49.0 |
| BTCUSD | 16 | 2/14/0 | 12.5% | -11.12 | -0.412 | 0.53 | -178.0 |
| GBPUSD | 17 | 2/12/3 | 11.8% | -1.49 | -0.055 | 0.92 | -25.3 |
| GBPJPY | 12 | 5/7/0 | 41.7% | +25.92 | +0.960 | 2.65 | +311.0 |
| GBPCHF | 15 | 2/8/5 | 13.3% | +9.69 | +0.359 | 1.66 | +145.4 |

### M4_reject_session_3dc - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 10 | 2/8/0 | 20.0% | -11.60 | -0.430 | 0.46 | -116.0 |
| NSDQ | 4 | 2/2/0 | 50.0% | +11.50 | +0.426 | 1.85 | +46.0 |
| SP | 6 | 2/4/0 | 33.3% | -1.33 | -0.049 | 0.93 | -8.0 |
| NIKKEI | 5 | 0/5/0 | 0.0% | -27.00 | -1.000 | 0.0 | -135.0 |
| DAX | 9 | 4/5/0 | 44.4% | +7.22 | +0.267 | 1.48 | +65.0 |
| BTCUSD | 8 | 1/7/0 | 12.5% | -17.38 | -0.644 | 0.26 | -139.0 |
| GBPUSD | 14 | 4/9/1 | 28.6% | -1.65 | -0.061 | 0.9 | -23.1 |
| GBPJPY | 8 | 4/4/0 | 50.0% | +11.50 | +0.426 | 1.85 | +92.0 |
| GBPCHF | 6 | 3/3/0 | 50.0% | +11.50 | +0.426 | 1.85 | +69.0 |

### M4_reject_session_3dc - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 10 | 1/9/0 | 10.0% | -14.30 | -0.530 | 0.41 | -143.0 |
| NSDQ | 4 | 2/2/0 | 50.0% | +36.50 | +1.352 | 3.7 | +146.0 |
| SP | 6 | 2/4/0 | 33.3% | +15.33 | +0.568 | 1.85 | +92.0 |
| NIKKEI | 5 | 0/5/0 | 0.0% | -27.00 | -1.000 | 0.0 | -135.0 |
| DAX | 9 | 3/6/0 | 33.3% | +15.33 | +0.568 | 1.85 | +138.0 |
| BTCUSD | 8 | 1/7/0 | 12.5% | -11.12 | -0.412 | 0.53 | -89.0 |
| GBPUSD | 14 | 2/10/2 | 14.3% | -0.30 | -0.011 | 0.98 | -4.2 |
| GBPJPY | 8 | 3/5/0 | 37.5% | +20.62 | +0.764 | 2.22 | +165.0 |
| GBPCHF | 6 | 1/3/2 | 16.7% | +19.95 | +0.739 | 2.48 | +119.7 |

### M5_touch_breakout - TP 50

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 1/16/0 | 5.9% | -22.47 | -0.832 | 0.12 | -382.0 |
| NSDQ | 18 | 1/17/0 | 5.6% | -22.72 | -0.842 | 0.11 | -409.0 |
| SP | 16 | 5/10/1 | 31.2% | -1.44 | -0.053 | 0.92 | -23.0 |
| NIKKEI | 18 | 1/17/0 | 5.6% | -22.72 | -0.842 | 0.11 | -409.0 |
| DAX | 20 | 7/13/0 | 35.0% | -0.05 | -0.002 | 1.0 | -1.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 18 | 7/10/1 | 38.9% | +4.12 | +0.152 | 1.27 | +74.1 |
| GBPJPY | 14 | 5/9/0 | 35.7% | +0.50 | +0.019 | 1.03 | +7.0 |
| GBPCHF | 17 | 5/9/3 | 29.4% | +3.00 | +0.111 | 1.21 | +51.0 |

### M5_touch_breakout - TP 100

| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOW | 17 | 1/16/0 | 5.9% | -19.53 | -0.723 | 0.23 | -332.0 |
| NSDQ | 18 | 1/17/0 | 5.6% | -19.94 | -0.739 | 0.22 | -359.0 |
| SP | 16 | 1/12/3 | 6.2% | -8.56 | -0.317 | 0.58 | -137.0 |
| NIKKEI | 18 | 1/17/0 | 5.6% | -19.94 | -0.739 | 0.22 | -359.0 |
| DAX | 20 | 4/16/0 | 20.0% | -1.60 | -0.059 | 0.93 | -32.0 |
| BTCUSD | 16 | 0/16/0 | 0.0% | -27.00 | -1.000 | 0.0 | -432.0 |
| GBPUSD | 18 | 3/11/4 | 16.7% | +5.77 | +0.214 | 1.34 | +103.9 |
| GBPJPY | 14 | 4/10/0 | 28.6% | +9.29 | +0.344 | 1.48 | +130.0 |
| GBPCHF | 17 | 1/11/5 | 5.9% | -4.68 | -0.173 | 0.73 | -79.6 |

## 3. Breakdowns for M1 (touch fade) and M3 (wick rejection), TP 50 and TP 100

**M1_touch_fade TP50 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 65 | 18/46/1 | 27.7% | -4.78 | -0.177 | 0.75 | -310.8 | -313.0 |
| LOW | 89 | 14/73/2 | 15.7% | -14.23 | -0.527 | 0.36 | -1266.3 | -1283.0 |

**M1_touch_fade TP50 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 42 | 11/29/2 | 26.2% | -4.73 | -0.175 | 0.75 | -198.8 | -309.0 |
| New York | 54 | 13/41/0 | 24.1% | -8.46 | -0.313 | 0.59 | -457.0 | -457.0 |
| Asia/Other | 58 | 8/49/1 | 13.8% | -15.88 | -0.588 | 0.3 | -921.3 | -923.0 |

**M1_touch_fade TP50 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 111 | 22/87/2 | 19.8% | -10.96 | -0.406 | 0.48 | -1216.1 | -1247.8 |
| Day 2 | 24 | 4/19/1 | 16.7% | -12.92 | -0.478 | 0.4 | -310.0 | -310.0 |
| Day 3 | 17 | 5/12/0 | 29.4% | -4.35 | -0.161 | 0.77 | -74.0 | -166.0 |
| Reset/Pause | 2 | 1/1/0 | 50.0% | +11.50 | +0.426 | 1.85 | +23.0 | -27.0 |

**M1_touch_fade TP50 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 81 | 19/61/1 | 23.5% | -8.58 | -0.318 | 0.58 | -695.3 | -697.0 |
| ADR(14) not reached | 73 | 13/58/2 | 17.8% | -12.08 | -0.447 | 0.44 | -881.8 | -881.8 |

**M1_touch_fade TP100 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 65 | 10/49/6 | 15.4% | -0.94 | -0.035 | 0.95 | -61.4 | -294.0 |
| LOW | 89 | 7/78/4 | 7.9% | -14.96 | -0.554 | 0.37 | -1331.4 | -1398.1 |

**M1_touch_fade TP100 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 42 | 6/31/5 | 14.3% | -0.84 | -0.031 | 0.96 | -35.1 | -378.0 |
| New York | 54 | 7/45/2 | 13.0% | -8.64 | -0.320 | 0.62 | -466.8 | -558.8 |
| Asia/Other | 58 | 4/51/3 | 6.9% | -15.36 | -0.569 | 0.35 | -890.9 | -896.5 |

**M1_touch_fade TP100 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 111 | 12/92/7 | 10.8% | -9.17 | -0.340 | 0.59 | -1018.3 | -1058.0 |
| Day 2 | 24 | 3/19/2 | 12.5% | -7.83 | -0.290 | 0.63 | -188.0 | -243.0 |
| Day 3 | 17 | 2/14/1 | 11.8% | -7.79 | -0.289 | 0.65 | -132.5 | -243.0 |
| Reset/Pause | 2 | 0/2/0 | 0.0% | -27.00 | -1.000 | 0.0 | -54.0 | -54.0 |

**M1_touch_fade TP100 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 81 | 10/66/5 | 12.3% | -7.90 | -0.293 | 0.64 | -640.1 | -641.8 |
| ADR(14) not reached | 73 | 7/61/5 | 9.6% | -10.31 | -0.382 | 0.54 | -752.7 | -771.7 |

**M3_wick_reject TP50 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 61 | 20/40/1 | 32.8% | -0.99 | -0.036 | 0.94 | -60.1 | -220.0 |
| LOW | 82 | 25/55/2 | 30.5% | -2.89 | -0.107 | 0.84 | -236.8 | -412.8 |

**M3_wick_reject TP50 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 34 | 11/22/1 | 32.4% | -0.71 | -0.026 | 0.96 | -24.1 | -154.1 |
| New York | 52 | 18/33/1 | 34.6% | +0.22 | +0.008 | 1.01 | +11.2 | -147.0 |
| Asia/Other | 57 | 16/40/1 | 28.1% | -4.98 | -0.185 | 0.74 | -284.0 | -403.0 |

**M3_wick_reject TP50 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 109 | 34/73/2 | 31.2% | -2.34 | -0.087 | 0.87 | -255.1 | -446.1 |
| Day 2 | 20 | 5/14/1 | 25.0% | -6.29 | -0.233 | 0.67 | -125.8 | -144.8 |
| Day 3 | 11 | 5/6/0 | 45.5% | +8.00 | +0.296 | 1.54 | +88.0 | -85.0 |
| Reset/Pause | 3 | 1/2/0 | 33.3% | -1.33 | -0.049 | 0.93 | -4.0 | -27.0 |

**M3_wick_reject TP50 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 83 | 25/55/3 | 30.1% | -2.61 | -0.097 | 0.85 | -216.9 | -296.9 |
| ADR(14) not reached | 60 | 20/40/0 | 33.3% | -1.33 | -0.049 | 0.93 | -80.0 | -249.0 |

**M3_wick_reject TP100 by side**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIGH | 61 | 12/43/6 | 19.7% | +4.55 | +0.169 | 1.24 | +277.6 | -204.1 |
| LOW | 82 | 16/62/4 | 19.5% | -0.07 | -0.003 | 1.0 | -5.8 | -417.0 |

**M3_wick_reject TP100 by session**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| London | 34 | 7/24/3 | 20.6% | +5.68 | +0.210 | 1.3 | +193.0 | -223.1 |
| New York | 52 | 12/37/3 | 23.1% | +4.80 | +0.178 | 1.25 | +249.7 | -190.5 |
| Asia/Other | 57 | 9/44/4 | 15.8% | -3.00 | -0.111 | 0.86 | -170.9 | -444.0 |

**M3_wick_reject TP100 by 3dc**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Day 1 | 109 | 23/79/7 | 21.1% | +3.73 | +0.138 | 1.19 | +406.9 | -347.1 |
| Day 2 | 20 | 3/15/2 | 15.0% | -4.09 | -0.151 | 0.8 | -81.8 | -135.0 |
| Day 3 | 11 | 2/8/1 | 18.2% | +2.52 | +0.093 | 1.13 | +27.7 | -162.0 |
| Reset/Pause | 3 | 0/3/0 | 0.0% | -27.00 | -1.000 | 0.0 | -81.0 | -81.0 |

**M3_wick_reject TP100 by adr**

| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADR(14) reached | 83 | 16/61/6 | 19.3% | +0.77 | +0.028 | 1.04 | +63.5 | -270.9 |
| ADR(14) not reached | 60 | 12/44/4 | 20.0% | +3.47 | +0.129 | 1.18 | +208.3 | -243.0 |

## 4. Portfolio view with the 3-trades-per-day cap (signals in time order, UTC day)

| Model | TP | Signals | Trades kept | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1_touch_fade | 50 | 154 | 138 | 26/110/2 | 18.8% | -11.85 | -0.439 | 0.45 | -1635.8 | -1635.8 |
| M1_touch_fade | 100 | 154 | 138 | 14/115/9 | 10.1% | -9.93 | -0.368 | 0.56 | -1370.5 | -1389.5 |
| M2_alert_rule | 50 | 1176 | 262 | 39/222/1 | 14.9% | -15.41 | -0.571 | 0.33 | -4038.1 | -4038.1 |
| M2_alert_rule | 100 | 1176 | 262 | 23/233/6 | 8.8% | -14.51 | -0.537 | 0.4 | -3800.5 | -3800.5 |
| M3_wick_reject | 50 | 143 | 130 | 40/88/2 | 30.8% | -2.72 | -0.101 | 0.85 | -353.9 | -521.9 |
| M3_wick_reject | 100 | 143 | 130 | 24/97/9 | 18.5% | +0.71 | +0.026 | 1.04 | +91.8 | -456.0 |
| M4_reject_session_3dc | 50 | 70 | 68 | 22/45/1 | 32.4% | -1.40 | -0.052 | 0.92 | -95.1 | -251.1 |
| M4_reject_session_3dc | 100 | 70 | 68 | 15/49/4 | 22.1% | +5.05 | +0.187 | 1.26 | +343.5 | -385.1 |
| M5_touch_breakout | 50 | 154 | 138 | 29/105/4 | 21.0% | -9.77 | -0.362 | 0.53 | -1348.2 | -1348.2 |
| M5_touch_breakout | 100 | 154 | 138 | 16/112/10 | 11.6% | -8.30 | -0.308 | 0.62 | -1146.0 | -1278.1 |

## 5. Predictability: did the week touch the level, and did it respect or break it?

| Pair | Level-weeks | Touched | Touch rate | Fade win rate M1 TP50 | Breakout win rate M5 TP50 | Fade avg pips M1 TP50 |
| --- | --- | --- | --- | --- | --- | --- |
| DOW | 36 | 17 | 47.2% | 11.8% | 5.9% | -17.94 |
| NSDQ | 36 | 18 | 50.0% | 22.2% | 5.6% | -9.89 |
| SP | 36 | 16 | 44.4% | 18.8% | 31.2% | -10.69 |
| NIKKEI | 36 | 18 | 50.0% | 5.6% | 5.6% | -22.72 |
| DAX | 36 | 20 | 55.6% | 20.0% | 35.0% | -11.60 |
| BTCUSD | 36 | 16 | 44.4% | 0.0% | 0.0% | -27.00 |
| GBPUSD | 36 | 18 | 50.0% | 27.8% | 38.9% | -2.38 |
| GBPJPY | 36 | 14 | 38.9% | 42.9% | 35.7% | +6.00 |
| GBPCHF | 36 | 17 | 47.2% | 41.2% | 29.4% | +6.39 |

Overall: 154 of 324 level-weeks touched (47.5%). At a first touch, the fade (fade side TP50 before 27 pips adverse) won 20.8% (avg -10.24 pips) and the breakout side won 20.8% (avg -9.90 pips).

## 6. Notes and limits

- Sample: 18 weekly cycles, 9 pairs -> up to ~324 level-weeks. That is a small sample per pair (~30-40 level events); treat per-pair differences as noise until more months are added.
- The CSV has every trade; the 3DC tag is a deterministic reading of the MMM 3-Day Cycle using body closes only (see `classify_3dc` in `scripts/backtest_lwhl.py`). It is not a discretionary count.
- M3/M4 entry is the close of the rejection candle; real fills can differ. No spread, slippage, swap or commission in gross numbers; subtract ~2 pips per trade for costs (see net in the summary JSON).
- M2 can hold two trades on the same level at the same time (first touch + retest); the CSV flags them by kind (touch/retest).
- Research only, not financial advice. The sole trader decides every trade.
