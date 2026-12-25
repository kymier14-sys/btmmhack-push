# BTMM / MMM segment backtests (4 months, watchlist, E8 15m data)

- Generated 2026-12-22T12:56:46Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (FX-only models: GBPUSD, GBPJPY, GBPCHF). E8 daily candles for levels/ADR(14); 15-minute candles for signals.
- Fixed rules: SL 40 pips, TP 100 and 150 pips, both simulated. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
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
| A1_asia_zone_fade | 100 | 72 | 1/19/52 | 1.4% | +2.47 | +0.062 | 1.18 | +177.9 | -191.4 | +0.47 |
| A1_asia_zone_fade | 150 | 72 | 0/19/53 | 0.0% | +2.43 | +0.061 | 1.18 | +175.0 | -191.4 | +0.43 |
| A2_asia_zone_reject | 100 | 215 | 7/46/162 | 3.3% | +0.80 | +0.020 | 1.06 | +171.2 | -515.8 | -1.20 |
| A2_asia_zone_reject | 150 | 215 | 2/46/167 | 0.9% | +0.96 | +0.024 | 1.07 | +205.6 | -549.8 | -1.04 |
| B1_prev_day_touch_fade | 100 | 725 | 87/456/182 | 12.0% | -10.07 | -0.252 | 0.62 | -7304.2 | -7426.8 | -12.07 |
| B1_prev_day_touch_fade | 150 | 725 | 53/476/196 | 7.3% | -10.69 | -0.267 | 0.61 | -7751.4 | -8067.5 | -12.69 |
| B2_prev_day_reject | 100 | 596 | 100/322/174 | 16.8% | -1.63 | -0.041 | 0.93 | -970.6 | -2086.3 | -3.63 |
| B2_prev_day_reject | 150 | 596 | 62/346/188 | 10.4% | -2.81 | -0.070 | 0.89 | -1675.2 | -2634.6 | -4.81 |
| C1_adr_fade | 100 | 223 | 33/130/60 | 14.8% | -5.29 | -0.132 | 0.78 | -1178.8 | -1506.9 | -7.29 |
| C1_adr_fade | 150 | 223 | 22/136/65 | 9.9% | -4.39 | -0.110 | 0.82 | -979.5 | -1445.8 | -6.39 |
| C2_3x_adr_fade | 100 | 7 | 1/6/0 | 14.3% | -20.00 | -0.500 | 0.42 | -140.0 | -160.0 | -22.00 |
| C2_3x_adr_fade | 150 | 7 | 1/6/0 | 14.3% | -12.86 | -0.321 | 0.62 | -90.0 | -160.0 | -14.86 |
| C3_adr_rejection | 100 | 195 | 25/110/60 | 12.8% | -6.23 | -0.156 | 0.73 | -1215.7 | -1821.0 | -8.23 |
| C3_adr_rejection | 150 | 195 | 19/112/64 | 9.7% | -2.94 | -0.074 | 0.88 | -573.9 | -1579.1 | -4.94 |
| D_nyc_reversal | 100 | 158 | 21/87/50 | 13.3% | -5.19 | -0.130 | 0.77 | -819.6 | -983.8 | -7.19 |
| D_nyc_reversal | 150 | 158 | 16/89/53 | 10.1% | -2.87 | -0.072 | 0.88 | -454.0 | -878.8 | -4.87 |
| E1_ema_cross_trend | 100 | 1000 | 213/660/127 | 21.3% | -3.17 | -0.079 | 0.88 | -3170.2 | -5888.2 | -5.17 |
| E1_ema_cross_trend | 150 | 994 | 161/692/141 | 16.2% | -0.74 | -0.018 | 0.97 | -734.1 | -5133.8 | -2.74 |
| E2_ema200_bounce | 100 | 1048 | 227/724/97 | 21.7% | -4.08 | -0.102 | 0.85 | -4277.1 | -5552.1 | -6.08 |
| E2_ema200_bounce | 150 | 1024 | 167/745/112 | 16.3% | -1.53 | -0.038 | 0.95 | -1571.2 | -3106.1 | -3.53 |
| F_rsi_sharkfin | 100 | 1085 | 210/749/126 | 19.4% | -6.34 | -0.159 | 0.77 | -6881.7 | -7765.8 | -8.34 |
| F_rsi_sharkfin | 150 | 1063 | 147/770/146 | 13.8% | -4.51 | -0.113 | 0.85 | -4795.4 | -5923.0 | -6.51 |

## 2. Side split (HIGH side = sells, LOW side = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| A1_asia_zone_fade | 100 | 32 / 0.0% / +4.80 | 40 / 2.5% / +0.61 |
| A1_asia_zone_fade | 150 | 32 / 0.0% / +4.80 | 40 / 0.0% / +0.54 |
| A2_asia_zone_reject | 100 | 106 / 5.7% / +6.70 | 109 / 0.9% / -4.95 |
| A2_asia_zone_reject | 150 | 106 / 1.9% / +6.96 | 109 / 0.0% / -4.88 |
| B1_prev_day_touch_fade | 100 | 348 / 14.4% / -7.09 | 377 / 9.8% / -12.83 |
| B1_prev_day_touch_fade | 150 | 348 / 8.0% / -8.47 | 377 / 6.6% / -12.74 |
| B2_prev_day_reject | 100 | 285 / 18.2% / +0.37 | 311 / 15.4% / -3.46 |
| B2_prev_day_reject | 150 | 285 / 9.1% / -3.36 | 311 / 11.6% / -2.30 |
| C1_adr_fade | 100 | 75 / 13.3% / -5.07 | 148 / 15.5% / -5.39 |
| C1_adr_fade | 150 | 75 / 9.3% / -4.48 | 148 / 10.1% / -4.35 |
| C2_3x_adr_fade | 100 | 0 / 0.0% / +0.00 | 7 / 14.3% / -20.00 |
| C2_3x_adr_fade | 150 | 0 / 0.0% / +0.00 | 7 / 14.3% / -12.86 |
| C3_adr_rejection | 100 | 62 / 16.1% / +1.24 | 133 / 11.3% / -9.72 |
| C3_adr_rejection | 150 | 62 / 12.9% / +5.14 | 133 / 8.3% / -6.71 |
| D_nyc_reversal | 100 | 84 / 16.7% / +0.53 | 74 / 9.5% / -11.67 |
| D_nyc_reversal | 150 | 84 / 13.1% / +2.45 | 74 / 6.8% / -8.91 |
| E1_ema_cross_trend | 100 | 527 / 23.3% / -0.57 | 473 / 19.0% / -6.07 |
| E1_ema_cross_trend | 150 | 524 / 17.2% / +1.35 | 470 / 15.1% / -3.07 |
| E2_ema200_bounce | 100 | 520 / 20.4% / -6.06 | 528 / 22.9% / -2.14 |
| E2_ema200_bounce | 150 | 507 / 15.2% / -3.25 | 517 / 17.4% / +0.15 |
| F_rsi_sharkfin | 100 | 484 / 21.9% / -1.59 | 601 / 17.3% / -10.17 |
| F_rsi_sharkfin | 150 | 479 / 15.9% / +1.22 | 584 / 12.2% / -9.21 |

## 3. Per pair for the best 4 model/TP rows (with at least 30 trades)

### A1_asia_zone_fade TP100 (all pairs: n=72, win 1.4%, avg +2.47 pips, PF 1.18)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 29 | 0.0% | -1.78 | -0.044 | -51.5 |
| GBPJPY | 17 | 5.9% | +1.92 | +0.048 | +32.6 |
| GBPCHF | 26 | 0.0% | +7.57 | +0.189 | +196.8 |

### A1_asia_zone_fade TP150 (all pairs: n=72, win 0.0%, avg +2.43 pips, PF 1.18)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 29 | 0.0% | -1.78 | -0.044 | -51.5 |
| GBPJPY | 17 | 0.0% | +1.75 | +0.044 | +29.7 |
| GBPCHF | 26 | 0.0% | +7.57 | +0.189 | +196.8 |

### A2_asia_zone_reject TP150 (all pairs: n=215, win 0.9%, avg +0.96 pips, PF 1.07)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 85 | 0.0% | -2.06 | -0.051 | -174.7 |
| GBPJPY | 35 | 5.7% | +12.39 | +0.310 | +433.8 |
| GBPCHF | 95 | 0.0% | -0.56 | -0.014 | -53.5 |

### A2_asia_zone_reject TP100 (all pairs: n=215, win 3.3%, avg +0.80 pips, PF 1.06)

| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |
| --- | --- | --- | --- | --- | --- |
| DOW | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NSDQ | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| SP | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| NIKKEI | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| DAX | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| BTCUSD | 0 | 0.0% | +0.00 | +0.000 | +0.0 |
| GBPUSD | 85 | 2.4% | -2.00 | -0.050 | -170.1 |
| GBPJPY | 35 | 14.3% | +11.28 | +0.282 | +394.8 |
| GBPCHF | 95 | 0.0% | -0.56 | -0.014 | -53.5 |

## 4. Robustness: monthly average pips and leave-one-pair-out average

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs with positive avg |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1_asia_zone_fade | 100 | 72 | 3.72 | 6.56 | -4.77 | 3.7 | +2.47 | -0.41 | 2/3 |
| A1_asia_zone_fade | 150 | 72 | 3.72 | 6.35 | -4.77 | 3.7 | +2.43 | -0.47 | 2/3 |
| A2_asia_zone_reject | 100 | 215 | -3.03 | 0.05 | 5.62 | 2.79 | +0.80 | -1.24 | 1/3 |
| A2_asia_zone_reject | 150 | 215 | -3.71 | 1.12 | 4.89 | 4.07 | +0.96 | -1.27 | 1/3 |
| B1_prev_day_touch_fade | 100 | 725 | -7.87 | -6.77 | -17.35 | -10.99 | -10.07 | -11.50 | 1/9 |
| B1_prev_day_touch_fade | 150 | 725 | -7.88 | -8.58 | -16.33 | -14.39 | -10.69 | -12.25 | 1/9 |
| B2_prev_day_reject | 100 | 596 | -0.8 | -1.97 | -4.59 | -1.2 | -1.63 | -2.70 | 3/9 |
| B2_prev_day_reject | 150 | 596 | -3.97 | -5.14 | -2.17 | 0.04 | -2.81 | -3.63 | 2/9 |
| C1_adr_fade | 100 | 223 | -3.42 | -1.1 | -8.24 | -4.75 | -5.29 | -6.58 | 3/9 |
| C1_adr_fade | 150 | 223 | 0.08 | -2.08 | -7.24 | -4.87 | -4.39 | -5.85 | 3/9 |
| C3_adr_rejection | 100 | 195 | 7.75 | -8.86 | -12.12 | -14.19 | -6.23 | -8.81 | 3/9 |
| C3_adr_rejection | 150 | 195 | 12.9 | -4.78 | -10.09 | -13.71 | -2.94 | -6.61 | 4/9 |
| D_nyc_reversal | 100 | 158 | -2.47 | -3.51 | -11.97 | -14.03 | -5.19 | -6.39 | 5/9 |
| D_nyc_reversal | 150 | 158 | -0.23 | -4.52 | -7.68 | -10.69 | -2.87 | -5.27 | 5/9 |
| E1_ema_cross_trend | 100 | 1000 | -7.3 | -6.81 | 0.57 | 7.73 | -3.17 | -4.99 | 4/9 |
| E1_ema_cross_trend | 150 | 994 | -9.22 | -2.66 | 5.32 | 11.03 | -0.74 | -2.88 | 3/9 |
| E2_ema200_bounce | 100 | 1048 | -4.44 | -1.77 | -7.18 | -8.24 | -4.08 | -4.61 | 4/9 |
| E2_ema200_bounce | 150 | 1024 | -4.11 | 1.34 | -2.13 | -5.66 | -1.53 | -3.38 | 4/9 |
| F_rsi_sharkfin | 100 | 1085 | -5.51 | -8.35 | -7.62 | -8.21 | -6.34 | -7.03 | 3/9 |
| F_rsi_sharkfin | 150 | 1063 | -3.82 | -3.18 | -10.53 | -4.79 | -4.51 | -5.16 | 3/9 |

## 5. Notes and limits

- We test 11 models x 2 targets = 22 rows on ~18 weeks. Some rows will look good by chance; read section 4 (monthly consistency, leave-one-pair-out) and prefer rows that stay positive without their best pair.
- Asian range models are FX-only because the 50-pip range and 25-50 pip trading zone in the MMM notes are FX pip sizes; indices and BTCUSD ranges are far larger than 50 points.
- No news filter, no M/W pattern shape test, no pivot/TDI confluence, no scaling. Session times are fixed UTC, not DST-adjusted.
- Research only, not financial advice. The sole trader decides every trade.
