# BTMM / MMM segment backtests (4 months, watchlist, E8 15m data)

- Generated 2026-12-22T12:56:45Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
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
| A2_asia_zone_reject | 50 | 215 | 29/90/96 | 13.5% | -1.58 | -0.059 | 0.88 | -340.1 | -609.4 | -3.58 |
| A2_asia_zone_reject | 100 | 215 | 7/93/115 | 3.3% | -1.46 | -0.054 | 0.89 | -314.6 | -584.2 | -3.46 |
| B1_prev_day_touch_fade | 50 | 725 | 120/502/103 | 16.6% | -8.99 | -0.333 | 0.53 | -6521.2 | -6621.2 | -10.99 |
| B1_prev_day_touch_fade | 100 | 725 | 67/522/136 | 9.2% | -6.90 | -0.255 | 0.65 | -4999.2 | -5321.4 | -8.90 |
| B2_prev_day_reject | 50 | 596 | 126/365/105 | 21.1% | -4.41 | -0.163 | 0.74 | -2627.5 | -2801.8 | -6.41 |
| B2_prev_day_reject | 100 | 596 | 76/386/134 | 12.8% | -0.99 | -0.037 | 0.94 | -591.6 | -1581.3 | -2.99 |
| C1_adr_fade | 50 | 223 | 43/136/44 | 19.3% | -5.15 | -0.191 | 0.7 | -1148.0 | -1185.8 | -7.15 |
| C1_adr_fade | 100 | 223 | 25/144/54 | 11.2% | -2.88 | -0.107 | 0.84 | -641.3 | -885.3 | -4.88 |
| C2_3x_adr_fade | 50 | 7 | 2/5/0 | 28.6% | -5.00 | -0.185 | 0.74 | -35.0 | -54.0 | -7.00 |
| C2_3x_adr_fade | 100 | 7 | 1/6/0 | 14.3% | -8.86 | -0.328 | 0.62 | -62.0 | -108.0 | -10.86 |
| C3_adr_rejection | 50 | 195 | 28/123/44 | 14.4% | -8.39 | -0.311 | 0.52 | -1635.4 | -1801.3 | -10.39 |
| C3_adr_rejection | 100 | 195 | 16/128/51 | 8.2% | -6.50 | -0.241 | 0.64 | -1267.6 | -1677.5 | -8.50 |
| D_nyc_reversal | 50 | 158 | 24/92/42 | 15.2% | -5.26 | -0.195 | 0.67 | -830.5 | -1012.1 | -7.26 |
| D_nyc_reversal | 100 | 158 | 18/95/45 | 11.4% | -1.21 | -0.045 | 0.93 | -191.6 | -495.5 | -3.21 |
| E1_ema_cross_trend | 50 | 1054 | 287/700/67 | 27.2% | -3.60 | -0.133 | 0.8 | -3789.6 | -4265.3 | -5.60 |
| E1_ema_cross_trend | 100 | 1035 | 168/763/104 | 16.2% | -1.34 | -0.050 | 0.93 | -1391.0 | -4013.7 | -3.34 |
| E2_ema200_bounce | 50 | 1174 | 302/821/51 | 25.7% | -5.43 | -0.201 | 0.71 | -6376.1 | -6538.6 | -7.43 |
| E2_ema200_bounce | 100 | 1132 | 180/874/78 | 15.9% | -3.24 | -0.120 | 0.85 | -3666.2 | -4048.6 | -5.24 |
| F_rsi_sharkfin | 50 | 1178 | 302/811/65 | 25.6% | -5.51 | -0.204 | 0.71 | -6488.4 | -6626.1 | -7.51 |
| F_rsi_sharkfin | 100 | 1129 | 167/858/104 | 14.8% | -3.63 | -0.134 | 0.83 | -4095.1 | -4922.8 | -5.63 |

## 2. Side split (HIGH side = sells, LOW side = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| A1_asia_zone_fade | 50 | 32 / 18.8% / +2.79 | 40 / 22.5% / +2.16 |
| A1_asia_zone_fade | 100 | 32 / 0.0% / +2.05 | 40 / 2.5% / +3.31 |
| A2_asia_zone_reject | 50 | 106 / 17.9% / +4.29 | 109 / 9.2% / -7.30 |
| A2_asia_zone_reject | 100 | 106 / 5.7% / +5.04 | 109 / 0.9% / -7.79 |
| B1_prev_day_touch_fade | 50 | 348 / 17.0% / -7.71 | 377 / 16.2% / -10.18 |
| B1_prev_day_touch_fade | 100 | 348 / 11.8% / -3.90 | 377 / 6.9% / -9.66 |
| B2_prev_day_reject | 50 | 285 / 21.4% / -2.52 | 311 / 20.9% / -6.14 |
| B2_prev_day_reject | 100 | 285 / 12.6% / -1.03 | 311 / 12.9% / -0.95 |
| C1_adr_fade | 50 | 75 / 17.3% / -6.13 | 148 / 20.3% / -4.65 |
| C1_adr_fade | 100 | 75 / 8.0% / -5.95 | 148 / 12.8% / -1.32 |
| C2_3x_adr_fade | 50 | 0 / 0.0% / +0.00 | 7 / 28.6% / -5.00 |
| C2_3x_adr_fade | 100 | 0 / 0.0% / +0.00 | 7 / 14.3% / -8.86 |
| C3_adr_rejection | 50 | 62 / 21.0% / -1.13 | 133 / 11.3% / -11.77 |
| C3_adr_rejection | 100 | 62 / 12.9% / +0.30 | 133 / 6.0% / -9.67 |
| D_nyc_reversal | 50 | 84 / 17.9% / -1.37 | 74 / 12.2% / -9.67 |
| D_nyc_reversal | 100 | 84 / 14.3% / +3.89 | 74 / 8.1% / -7.01 |
| E1_ema_cross_trend | 50 | 555 / 29.7% / -1.83 | 499 / 24.4% / -5.56 |
| E1_ema_cross_trend | 100 | 546 / 17.9% / +0.37 | 489 / 14.3% / -3.26 |
| E2_ema200_bounce | 50 | 586 / 26.3% / -5.19 | 588 / 25.2% / -5.67 |
| E2_ema200_bounce | 100 | 561 / 15.7% / -3.86 | 571 / 16.1% / -2.63 |
| F_rsi_sharkfin | 50 | 526 / 30.4% / -1.48 | 652 / 21.8% / -8.76 |
| F_rsi_sharkfin | 100 | 501 / 18.0% / +1.24 | 628 / 12.3% / -7.51 |

## 3. Per pair for the best 4 model/TP rows (with at least 30 trades)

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

### B2_prev_day_reject TP100 (all pairs: n=596, win 12.8%, avg -0.99 pips, PF 0.94)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 73 | 20.5% | -0.90 | -0.033 | -66.0 |
| NSDQ | 69 | 21.7% | +0.61 | +0.023 | +42.0 |
| SP | 68 | 4.4% | -4.82 | -0.179 | -327.8 |
| NIKKEI | 54 | 18.5% | -3.48 | -0.129 | -188.0 |
| DAX | 67 | 20.9% | +2.23 | +0.082 | +149.2 |
| BTCUSD | 77 | 15.6% | -7.21 | -0.267 | -555.0 |
| GBPUSD | 63 | 4.8% | +3.13 | +0.116 | +196.9 |
| GBPJPY | 58 | 5.2% | +0.67 | +0.025 | +38.7 |
| GBPCHF | 67 | 1.5% | +1.77 | +0.065 | +118.4 |

### D_nyc_reversal TP100 (all pairs: n=158, win 11.4%, avg -1.21 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 17 | 35.3% | +17.82 | +0.660 | +303.0 |
| NSDQ | 12 | 8.3% | -16.42 | -0.608 | -197.0 |
| SP | 19 | 0.0% | -6.20 | -0.230 | -117.8 |
| NIKKEI | 11 | 27.3% | +7.64 | +0.283 | +84.0 |
| DAX | 24 | 16.7% | -5.83 | -0.216 | -140.0 |
| BTCUSD | 25 | 8.0% | -16.84 | -0.624 | -421.0 |
| GBPUSD | 19 | 0.0% | +4.91 | +0.182 | +93.2 |
| GBPJPY | 11 | 18.2% | +10.64 | +0.394 | +117.0 |
| GBPCHF | 20 | 0.0% | +4.35 | +0.161 | +87.0 |

## 4. Robustness: monthly average pips and leave-one-pair-out average

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs with positive avg |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1_asia_zone_fade | 50 | 72 | 4.83 | 1.89 | -2.35 | 2.95 | +2.44 | -0.58 | 2/3 |
| A1_asia_zone_fade | 100 | 72 | 3.48 | 4.06 | 0.83 | 1.44 | +2.75 | +1.33 | 2/3 |
| A2_asia_zone_reject | 50 | 215 | -2.24 | -1.7 | -1.56 | 2.54 | -1.58 | -2.38 | 0/3 |
| A2_asia_zone_reject | 100 | 215 | -2.67 | -1.36 | 2.1 | -1.6 | -1.46 | -2.04 | 1/3 |
| B1_prev_day_touch_fade | 50 | 725 | -4.4 | -7.49 | -15.16 | -11.75 | -8.99 | -10.23 | 1/9 |
| B1_prev_day_touch_fade | 100 | 725 | -2.68 | -5.96 | -13.39 | -8.36 | -6.90 | -7.84 | 1/9 |
| B2_prev_day_reject | 50 | 596 | -3.43 | -2.32 | -10.33 | -1.96 | -4.41 | -5.30 | 3/9 |
| B2_prev_day_reject | 100 | 596 | -0.01 | 0.71 | -6.77 | 1.42 | -0.99 | -1.48 | 5/9 |
| C1_adr_fade | 50 | 223 | -3.54 | -1.11 | -7.38 | -6.62 | -5.15 | -6.46 | 3/9 |
| C1_adr_fade | 100 | 223 | 0.74 | -0.04 | -6.04 | -4.96 | -2.88 | -4.24 | 4/9 |
| C3_adr_rejection | 50 | 195 | 5.53 | -11.91 | -14.46 | -13.5 | -8.39 | -9.90 | 2/9 |
| C3_adr_rejection | 100 | 195 | 10.89 | -10.91 | -14.15 | -10.06 | -6.50 | -8.90 | 3/9 |
| D_nyc_reversal | 50 | 158 | -4.07 | -5.55 | -9.21 | -6.03 | -5.26 | -6.67 | 4/9 |
| D_nyc_reversal | 100 | 158 | -1.21 | -0.97 | -4.92 | -4.49 | -1.21 | -3.51 | 5/9 |
| E1_ema_cross_trend | 50 | 1054 | -5.34 | -6.43 | -0.42 | 1.65 | -3.60 | -4.26 | 4/9 |
| E1_ema_cross_trend | 100 | 1035 | -3.93 | -4.4 | 0.57 | 9.28 | -1.34 | -2.17 | 4/9 |
| E2_ema200_bounce | 50 | 1174 | -5.48 | -5.22 | -7.2 | -3.83 | -5.43 | -6.07 | 3/9 |
| E2_ema200_bounce | 100 | 1132 | -3.39 | -2.44 | -5.18 | -3.2 | -3.24 | -3.67 | 3/9 |
| F_rsi_sharkfin | 50 | 1178 | -4.3 | -5.55 | -7.33 | -6.39 | -5.51 | -6.27 | 3/9 |
| F_rsi_sharkfin | 100 | 1129 | -3.25 | -4.77 | -4.01 | -5.68 | -3.63 | -4.13 | 3/9 |

## 5. Notes and limits

- We test 11 models x 2 targets = 22 rows on ~18 weeks. Some rows will look good by chance; read section 4 (monthly consistency, leave-one-pair-out) and prefer rows that stay positive without their best pair.
- Asian range models are FX-only because the 50-pip range and 25-50 pip trading zone in the MMM notes are FX pip sizes; indices and BTCUSD ranges are far larger than 50 points.
- No news filter, no M/W pattern shape test, no pivot/TDI confluence, no scaling. Session times are fixed UTC, not DST-adjusted.
- Research only, not financial advice. The sole trader decides every trade.
