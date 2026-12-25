# BTMM / MMM segment backtests (4 months, watchlist, E8 15m data)

- Generated 2026-12-22T05:29:14Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (FX-only models: GBPUSD, GBPJPY, GBPCHF). E8 daily candles for levels/ADR(14); 15-minute candles for signals.
- Fixed rules: SL 27 pips, TP 50 and 100 pips, both simulated. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
- Fills: touch models enter at the level; confirmation models enter at the close of the signal candle. In any candle after entry holding both stop and target, the stop is taken first (worst case); in the entry candle of touch models only the stop counts. Day models close at the last 15m close of the day (TIME); EMA/RSI models close after 24h (TIME) if no barrier is hit. Gross numbers before costs; a 2-pip round-trip cost is shown as net.
- Sessions are fixed UTC windows (no DST shift): London 07:00-13:00, New York 13:00-20:00, NYC reversal 13:00-16:00.

## Models

- **A1_asia_zone_fade**: Asia stop hunt: FX only, Asian range <=50 pips, sell at range high +25 pips / buy at range low -25 pips in London window (07:00-13:00 UTC), limit-at-level entry
- **A2_asia_zone_reject**: Asia stop hunt with confirmation: FX only, London candle pokes past the Asian range (<=50 pips) and closes back inside, entry at close
- **B1_prev_day_touch_fade**: High/Low test: first touch of yesterday's high/low in 07:00-20:00 UTC, fade at the level
- **B2_prev_day_reject**: High/Low test with confirmation: candle pokes past yesterday's high/low and closes back, entry at close
- **C1_adr_fade**: ADR exhaustion: first touch of day open +/- 1x ADR(14), fade at the level
- **C2_3x_adr_fade**: 3x ADR target: first touch of day open +/- 3x ADR(14), fade at the level
- **C3_adr_rejection**: ADR exhaustion with confirmation: candle pokes past day open +/- ADR(14) and closes back inside, entry at close
- **D_nyc_reversal**: NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme
- **E1_ema_cross_trend**: EMA 5/13 cross with close above EMA50+EMA200 (long) or below both (short), 07:00-17:00 UTC, one trade at a time, max hold 24h
- **E2_ema200_bounce**: EMA200 bounce: pullback to EMA200 that closes back on the same side, 07:00-20:00 UTC, one trade at a time, max hold 24h
- **F_rsi_sharkfin**: RSI(14) cross back below 70 (short) / above 30 (long), 07:00-20:00 UTC, one trade at a time, max hold 24h

## 1. Overall results

| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1_asia_zone_fade | 50 | 72 | 15/30/27 | 20.8% | +2.44 | +0.090 | 1.2 | +175.8 | -142.9 | +0.44 |
| A1_asia_zone_fade | 100 | 72 | 1/30/41 | 1.4% | +2.75 | +0.102 | 1.23 | +197.9 | -182.8 | +0.75 |
| A2_asia_zone_reject | 50 | 212 | 29/89/94 | 13.7% | -1.52 | -0.056 | 0.88 | -322.6 | -609.4 | -3.52 |
| A2_asia_zone_reject | 100 | 212 | 7/92/113 | 3.3% | -1.40 | -0.052 | 0.89 | -297.1 | -584.2 | -3.40 |
| B1_prev_day_touch_fade | 50 | 971 | 152/691/128 | 15.7% | -10.11 | -0.374 | 0.48 | -9812.0 | -9818.4 | -12.11 |
| B1_prev_day_touch_fade | 100 | 971 | 80/716/175 | 8.2% | -8.23 | -0.305 | 0.59 | -7990.6 | -8053.4 | -10.23 |
| B2_prev_day_reject | 50 | 786 | 181/473/132 | 23.0% | -3.34 | -0.124 | 0.8 | -2623.0 | -2705.0 | -5.34 |
| B2_prev_day_reject | 100 | 786 | 93/516/177 | 11.8% | -1.90 | -0.070 | 0.9 | -1491.9 | -1545.1 | -3.90 |
| C1_adr_fade | 50 | 500 | 111/315/74 | 22.2% | -3.32 | -0.123 | 0.81 | -1658.3 | -2116.3 | -5.32 |
| C1_adr_fade | 100 | 500 | 47/331/122 | 9.4% | -1.72 | -0.064 | 0.91 | -859.1 | -1705.5 | -3.72 |
| C2_3x_adr_fade | 50 | 29 | 9/17/3 | 31.0% | +0.80 | +0.030 | 1.05 | +23.2 | -216.0 | -1.20 |
| C2_3x_adr_fade | 100 | 29 | 6/18/5 | 20.7% | +7.02 | +0.260 | 1.42 | +203.6 | -238.8 | +5.02 |
| C3_adr_rejection | 50 | 469 | 140/236/93 | 29.9% | +4.11 | +0.152 | 1.29 | +1928.1 | -636.3 | +2.11 |
| C3_adr_rejection | 100 | 469 | 67/257/145 | 14.3% | +7.34 | +0.272 | 1.48 | +3443.6 | -852.1 | +5.34 |
| D_nyc_reversal | 50 | 370 | 66/211/93 | 17.8% | -4.58 | -0.170 | 0.72 | -1693.6 | -1844.9 | -6.58 |
| D_nyc_reversal | 100 | 370 | 34/227/109 | 9.2% | -4.03 | -0.149 | 0.77 | -1492.6 | -1614.2 | -6.03 |
| E1_ema_cross_trend | 50 | 1051 | 285/698/68 | 27.1% | -3.58 | -0.133 | 0.8 | -3765.9 | -4265.3 | -5.58 |
| E1_ema_cross_trend | 100 | 1032 | 167/760/105 | 16.2% | -1.30 | -0.048 | 0.94 | -1340.3 | -4013.7 | -3.30 |
| E2_ema200_bounce | 50 | 1163 | 299/815/49 | 25.7% | -5.47 | -0.203 | 0.71 | -6365.5 | -6403.6 | -7.47 |
| E2_ema200_bounce | 100 | 1123 | 178/868/77 | 15.9% | -3.29 | -0.122 | 0.84 | -3695.2 | -3913.6 | -5.29 |
| F_rsi_sharkfin | 50 | 1165 | 300/802/63 | 25.8% | -5.46 | -0.202 | 0.71 | -6358.5 | -6580.3 | -7.46 |
| F_rsi_sharkfin | 100 | 1117 | 166/849/102 | 14.9% | -3.61 | -0.134 | 0.83 | -4030.8 | -4716.1 | -5.61 |

## 2. Side split (HIGH side = sells, LOW side = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| A1_asia_zone_fade | 50 | 32 / 18.8% / +2.79 | 40 / 22.5% / +2.16 |
| A1_asia_zone_fade | 100 | 32 / 0.0% / +2.05 | 40 / 2.5% / +3.31 |
| A2_asia_zone_reject | 50 | 104 / 18.3% / +4.62 | 108 / 9.3% / -7.43 |
| A2_asia_zone_reject | 100 | 104 / 5.8% / +5.38 | 108 / 0.9% / -7.93 |
| B1_prev_day_touch_fade | 50 | 484 / 15.1% / -9.80 | 487 / 16.2% / -10.41 |
| B1_prev_day_touch_fade | 100 | 484 / 8.7% / -7.44 | 487 / 7.8% / -9.02 |
| B2_prev_day_reject | 50 | 395 / 22.0% / -2.87 | 391 / 24.0% / -3.81 |
| B2_prev_day_reject | 100 | 395 / 11.1% / -2.26 | 391 / 12.5% / -1.53 |
| C1_adr_fade | 50 | 248 / 23.0% / -2.85 | 252 / 21.4% / -3.78 |
| C1_adr_fade | 100 | 248 / 9.7% / -2.37 | 252 / 9.1% / -1.08 |
| C2_3x_adr_fade | 50 | 12 / 50.0% / +13.61 | 17 / 17.6% / -8.24 |
| C2_3x_adr_fade | 100 | 12 / 50.0% / +38.61 | 17 / 0.0% / -15.28 |
| C3_adr_rejection | 50 | 235 / 31.1% / +5.91 | 234 / 28.6% / +2.31 |
| C3_adr_rejection | 100 | 235 / 14.9% / +8.36 | 234 / 13.7% / +6.32 |
| D_nyc_reversal | 50 | 180 / 20.0% / -1.65 | 190 / 15.8% / -7.35 |
| D_nyc_reversal | 100 | 180 / 11.1% / -0.66 | 190 / 7.4% / -7.23 |
| E1_ema_cross_trend | 50 | 555 / 29.5% / -1.80 | 496 / 24.4% / -5.58 |
| E1_ema_cross_trend | 100 | 546 / 17.9% / +0.55 | 486 / 14.2% / -3.38 |
| E2_ema200_bounce | 50 | 579 / 26.1% / -5.29 | 584 / 25.3% / -5.66 |
| E2_ema200_bounce | 100 | 555 / 15.5% / -4.01 | 568 / 16.2% / -2.59 |
| F_rsi_sharkfin | 50 | 523 / 30.4% / -1.59 | 642 / 22.0% / -8.61 |
| F_rsi_sharkfin | 100 | 499 / 17.8% / +1.04 | 618 / 12.5% / -7.36 |

## 3. Per pair for the best 4 model/TP rows (with at least 30 trades)

### C3_adr_rejection TP100 (all pairs: n=469, win 14.3%, avg +7.34 pips, PF 1.48)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 56 | 21.4% | +0.21 | +0.008 | +12.0 |
| NSDQ | 69 | 27.5% | +11.09 | +0.411 | +765.2 |
| SP | 61 | 8.2% | +12.25 | +0.454 | +747.3 |
| NIKKEI | 55 | 9.1% | -14.96 | -0.554 | -823.0 |
| DAX | 52 | 30.8% | +12.89 | +0.477 | +670.2 |
| BTCUSD | 23 | 13.0% | -10.43 | -0.386 | -240.0 |
| GBPUSD | 56 | 0.0% | +13.27 | +0.492 | +743.2 |
| GBPJPY | 46 | 15.2% | +18.18 | +0.674 | +836.5 |
| GBPCHF | 51 | 0.0% | +14.36 | +0.532 | +732.2 |

### C3_adr_rejection TP50 (all pairs: n=469, win 29.9%, avg +4.11 pips, PF 1.29)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 56 | 33.9% | -0.88 | -0.032 | -49.0 |
| NSDQ | 69 | 37.7% | +2.48 | +0.092 | +170.9 |
| SP | 61 | 26.2% | +9.68 | +0.359 | +590.5 |
| NIKKEI | 55 | 10.9% | -18.11 | -0.671 | -996.0 |
| DAX | 52 | 42.3% | +6.39 | +0.237 | +332.2 |
| BTCUSD | 23 | 13.0% | -16.96 | -0.628 | -390.0 |
| GBPUSD | 56 | 28.6% | +16.55 | +0.613 | +926.8 |
| GBPJPY | 46 | 43.5% | +10.27 | +0.380 | +472.5 |
| GBPCHF | 51 | 23.5% | +17.06 | +0.632 | +870.2 |

### A1_asia_zone_fade TP100 (all pairs: n=72, win 1.4%, avg +2.75 pips, PF 1.23)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 29 | 0.0% | -3.72 | -0.138 | -107.8 |
| GBPJPY | 17 | 5.9% | +7.32 | +0.271 | +124.5 |
| GBPCHF | 26 | 0.0% | +6.97 | +0.258 | +181.2 |

### A1_asia_zone_fade TP50 (all pairs: n=72, win 20.8%, avg +2.44 pips, PF 1.2)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 29 | 13.8% | -2.87 | -0.106 | -83.2 |
| GBPJPY | 17 | 35.3% | +3.32 | +0.123 | +56.4 |
| GBPCHF | 26 | 19.2% | +7.79 | +0.289 | +202.6 |

## 4. Robustness: monthly average pips and leave-one-pair-out average

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs with positive avg |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1_asia_zone_fade | 50 | 72 | 4.83 | 1.89 | -2.35 | 2.95 | +2.44 | -0.58 | 2/3 |
| A1_asia_zone_fade | 100 | 72 | 3.48 | 4.06 | 0.83 | 1.44 | +2.75 | +1.33 | 2/3 |
| A2_asia_zone_reject | 50 | 212 | -2.24 | -1.7 | -1.56 | 3.24 | -1.52 | -2.17 | 0/3 |
| A2_asia_zone_reject | 100 | 212 | -2.67 | -1.36 | 2.1 | -1.24 | -1.40 | -1.98 | 1/3 |
| B1_prev_day_touch_fade | 50 | 971 | -9.47 | -7.49 | -12.64 | -12.9 | -10.11 | -11.11 | 0/9 |
| B1_prev_day_touch_fade | 100 | 971 | -7.21 | -5.26 | -11.1 | -9.88 | -8.23 | -9.10 | 0/9 |
| B2_prev_day_reject | 50 | 786 | -2.31 | -1.28 | -5.33 | -3.4 | -3.34 | -3.87 | 3/9 |
| B2_prev_day_reject | 100 | 786 | 0.68 | 0.21 | -3.57 | -2.17 | -1.90 | -2.45 | 3/9 |
| C1_adr_fade | 50 | 500 | 1.85 | -4.94 | -7.69 | -6.47 | -3.32 | -5.56 | 3/9 |
| C1_adr_fade | 100 | 500 | 2.73 | -1.49 | -8.13 | -2.02 | -1.72 | -3.59 | 4/9 |
| C3_adr_rejection | 50 | 469 | 7.43 | -2.92 | 7.32 | 2.93 | +4.11 | +2.53 | 6/9 |
| C3_adr_rejection | 100 | 469 | 10.82 | -0.9 | 12.44 | 3.67 | +7.34 | +6.16 | 7/9 |
| D_nyc_reversal | 50 | 370 | -4.0 | -2.84 | -8.24 | -1.43 | -4.58 | -5.67 | 4/9 |
| D_nyc_reversal | 100 | 370 | -4.72 | -1.68 | -3.51 | -7.87 | -4.03 | -5.13 | 3/9 |
| E1_ema_cross_trend | 50 | 1051 | -5.34 | -6.43 | -0.42 | 1.8 | -3.58 | -4.28 | 4/9 |
| E1_ema_cross_trend | 100 | 1032 | -3.93 | -4.4 | 0.57 | 9.72 | -1.30 | -2.12 | 4/9 |
| E2_ema200_bounce | 50 | 1163 | -5.48 | -5.22 | -7.2 | -3.99 | -5.47 | -6.12 | 3/9 |
| E2_ema200_bounce | 100 | 1123 | -3.39 | -2.44 | -5.18 | -3.5 | -3.29 | -3.73 | 3/9 |
| F_rsi_sharkfin | 50 | 1165 | -4.3 | -5.55 | -7.33 | -6.16 | -5.46 | -6.22 | 3/9 |
| F_rsi_sharkfin | 100 | 1117 | -3.25 | -4.77 | -4.01 | -5.7 | -3.61 | -4.11 | 3/9 |

## 5. Notes and limits

- We test 11 models x 2 targets = 22 rows on ~18 weeks. Some rows will look good by chance; read section 4 (monthly consistency, leave-one-pair-out) and prefer rows that stay positive without their best pair.
- Asian range models are FX-only because the 50-pip range and 25-50 pip trading zone in the MMM notes are FX pip sizes; indices and BTCUSD ranges are far larger than 50 points.
- No news filter, no M/W pattern shape test, no pivot/TDI confluence, no scaling. Session times are fixed UTC, not DST-adjusted.
- Research only, not financial advice. The sole trader decides every trade.
