# PDF entry-pattern backtests on 15m candles: SL 27 pips, TP 50/100 pips

- Generated 2026-12-22T12:56:47Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (M/W 2nd-leg model is FX-only: GBPUSD, GBPJPY, GBPCHF). All signals and exits use 15-minute candles; daily candles supply only the day open, previous day high/low, ADR(14) and the 3DC tag.
- Barriers: SL 27 pips and TP 50 and 100 pips, fixed from entry. The PDF structural stops (7-10 pips beyond the 1st-leg extreme) are not used, so both house parameter sets compare the same way. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
- Fills: entry at the close of the signal candle. In any candle after entry that holds both stop and target, the stop is taken first (worst case). Day models close at the last 15m close of the day (TIME); EMA/RSI models close after 24h (96 x 15 min) if no barrier is hit. Gross numbers before costs; net = average pips minus 2 (round-trip cost). Sessions are fixed UTC (no DST).
- 3DC tag: deterministic body-close classifier (Day 1/2/3 of a run, body close beyond the previous day high/low).

## Patterns (coded from the PDF)

- **P1_pin_stophunt**: Pin / spike stop-hunt candle at a new day extreme (Single-leg stop hunt, Half-Batman family): new day high, upper wick >= 50% of range, close below old day high -> sell at close (mirror at new day low -> buy), 07:00-17:00 UTC, one per side per day
- **P2_mw_2nd_leg**: M/W 2nd leg in the Asian-range trading zone (FX only): Asian range <= 50 pips; 1st leg 25-50 pips beyond the range; 2nd leg less extreme 2-6 bars (30-90 min) later; close back through the trough/crest between the legs -> entry at close; 06:00-12:00 UTC; one per side per day
- **P3_33_trade**: 33 trade: 3DC Day 3 of a 3-day rise/fall + 3 intraday pushes to new day extremes + first opposite-colour candle -> entry at close; 07:00-17:00 UTC; one per day
- **P4_straightaway**: Straightaway: with the trend (EMA50 above/below EMA200, EMA5 vs EMA13), pullback to EMA13 that closes back with the trend -> entry at close; 07:00-12:00 UTC; one per side per day
- **P5_ema200_mw**: Reversal on EMA200 (Hold the Mayo): pullback candle touches EMA200 and closes back on the same side -> entry at close; 07:00-20:00 UTC; one trade at a time; max hold 24h
- **P6_cross_5_13**: 5/13 EMA cross with close above EMA50+EMA200 (long) or below both (short); 07:00-17:00 UTC; one trade at a time; max hold 24h
- **P7_shark_fin**: RSI(14) crosses back below 70 (short) / above 30 (long); 07:00-20:00 UTC; one trade at a time; max hold 24h
- **P8_nyc_reversal**: NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme -> entry at close; one per side per day

## 1. Overall results

| Pattern | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1_pin_stophunt | 50 | 697 | 149/415/133 | 21.4% | -4.21 | -0.156 | 0.75 | -2933.1 | -3274.9 | -6.21 |
| P1_pin_stophunt | 100 | 697 | 87/453/157 | 12.5% | -2.41 | -0.089 | 0.87 | -1678.7 | -2663.2 | -4.41 |
| P2_mw_2nd_leg | 50 | 8 | 0/6/2 | 0.0% | -16.19 | -0.600 | 0.2 | -129.5 | -144.4 | -18.19 |
| P2_mw_2nd_leg | 100 | 8 | 0/6/2 | 0.0% | -16.19 | -0.600 | 0.2 | -129.5 | -144.4 | -18.19 |
| P3_33_trade | 50 | 39 | 6/33/0 | 15.4% | -15.15 | -0.561 | 0.34 | -591.0 | -591.0 | -17.15 |
| P3_33_trade | 100 | 39 | 3/35/1 | 7.7% | -16.66 | -0.617 | 0.32 | -649.7 | -649.7 | -18.66 |
| P4_straightaway | 50 | 612 | 146/364/102 | 23.9% | -2.46 | -0.091 | 0.85 | -1504.6 | -1512.2 | -4.46 |
| P4_straightaway | 100 | 612 | 84/393/135 | 13.7% | +0.26 | +0.010 | 1.01 | +160.0 | -1282.2 | -1.74 |
| P5_ema200_mw | 50 | 1174 | 302/821/51 | 25.7% | -5.43 | -0.201 | 0.71 | -6376.1 | -6538.6 | -7.43 |
| P5_ema200_mw | 100 | 1132 | 180/874/78 | 15.9% | -3.24 | -0.120 | 0.85 | -3666.2 | -4048.6 | -5.24 |
| P6_cross_5_13 | 50 | 1054 | 287/700/67 | 27.2% | -3.60 | -0.133 | 0.8 | -3789.6 | -4265.3 | -5.60 |
| P6_cross_5_13 | 100 | 1035 | 168/763/104 | 16.2% | -1.34 | -0.050 | 0.93 | -1391.0 | -4013.7 | -3.34 |
| P7_shark_fin | 50 | 1178 | 302/811/65 | 25.6% | -5.51 | -0.204 | 0.71 | -6488.4 | -6626.1 | -7.51 |
| P7_shark_fin | 100 | 1129 | 167/858/104 | 14.8% | -3.63 | -0.134 | 0.83 | -4095.1 | -4922.8 | -5.63 |
| P8_nyc_reversal | 50 | 158 | 24/92/42 | 15.2% | -5.26 | -0.195 | 0.67 | -830.5 | -1012.1 | -7.26 |
| P8_nyc_reversal | 100 | 158 | 18/95/45 | 11.4% | -1.21 | -0.045 | 0.93 | -191.6 | -495.5 | -3.21 |

## 2. Side split (HIGH = sells, LOW = buys)

| Pattern | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| P1_pin_stophunt | 50 | 352 / 24.1% / -1.42 | 345 / 18.6% / -7.06 |
| P1_pin_stophunt | 100 | 352 / 14.2% / +0.36 | 345 / 10.7% / -5.23 |
| P2_mw_2nd_leg | 50 | 1 / 0.0% / -27.00 | 7 / 0.0% / -14.64 |
| P2_mw_2nd_leg | 100 | 1 / 0.0% / -27.00 | 7 / 0.0% / -14.64 |
| P3_33_trade | 50 | 18 / 22.2% / -9.89 | 21 / 9.5% / -19.67 |
| P3_33_trade | 100 | 18 / 5.6% / -18.71 | 21 / 9.5% / -14.90 |
| P4_straightaway | 50 | 326 / 25.8% / -1.29 | 286 / 21.7% / -3.78 |
| P4_straightaway | 100 | 326 / 14.7% / +1.05 | 286 / 12.6% / -0.63 |
| P5_ema200_mw | 50 | 586 / 26.3% / -5.19 | 588 / 25.2% / -5.67 |
| P5_ema200_mw | 100 | 561 / 15.7% / -3.86 | 571 / 16.1% / -2.63 |
| P6_cross_5_13 | 50 | 555 / 29.7% / -1.83 | 499 / 24.4% / -5.56 |
| P6_cross_5_13 | 100 | 546 / 17.9% / +0.37 | 489 / 14.3% / -3.26 |
| P7_shark_fin | 50 | 526 / 30.4% / -1.48 | 652 / 21.8% / -8.76 |
| P7_shark_fin | 100 | 501 / 18.0% / +1.24 | 628 / 12.3% / -7.51 |
| P8_nyc_reversal | 50 | 84 / 17.9% / -1.37 | 74 / 12.2% / -9.67 |
| P8_nyc_reversal | 100 | 84 / 14.3% / +3.89 | 74 / 8.1% / -7.01 |

## 3. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Pattern | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1_pin_stophunt | 50 | 697 | -3.77 | -4.81 | -4.82 | -6.23 | -4.21 | -5.20 | 1/9 |
| P1_pin_stophunt | 100 | 697 | -3.23 | -4.51 | -2.8 | -3.38 | -2.41 | -2.86 | 1/9 |
| P3_33_trade | 50 | 39 | -27.0 | -27.0 | -1.33 | -18.44 | -15.15 | -18.20 | 2/9 |
| P3_33_trade | 100 | 39 | -27.0 | -27.0 | -0.11 | -27.0 | -16.66 | -22.61 | 2/9 |
| P4_straightaway | 50 | 612 | 0.46 | -2.89 | -1.81 | -2.86 | -2.46 | -3.22 | 4/9 |
| P4_straightaway | 100 | 612 | 6.36 | -2.91 | -0.74 | 0.9 | +0.26 | -0.55 | 5/9 |
| P5_ema200_mw | 50 | 1174 | -5.48 | -5.22 | -7.2 | -3.83 | -5.43 | -6.07 | 3/9 |
| P5_ema200_mw | 100 | 1132 | -3.39 | -2.44 | -5.18 | -3.2 | -3.24 | -3.67 | 3/9 |
| P6_cross_5_13 | 50 | 1054 | -5.34 | -6.43 | -0.42 | 1.65 | -3.60 | -4.26 | 4/9 |
| P6_cross_5_13 | 100 | 1035 | -3.93 | -4.4 | 0.57 | 9.28 | -1.34 | -2.17 | 4/9 |
| P7_shark_fin | 50 | 1178 | -4.3 | -5.55 | -7.33 | -6.39 | -5.51 | -6.27 | 3/9 |
| P7_shark_fin | 100 | 1129 | -3.25 | -4.77 | -4.01 | -5.68 | -3.63 | -4.13 | 3/9 |
| P8_nyc_reversal | 50 | 158 | -4.07 | -5.55 | -9.21 | -6.03 | -5.26 | -6.67 | 4/9 |
| P8_nyc_reversal | 100 | 158 | -1.21 | -0.97 | -4.92 | -4.49 | -1.21 | -3.51 | 5/9 |

## 4. Per pair for the best rows (top 3 with n >= 20)

### P4_straightaway TP100 (all pairs: n=612, win 13.7%, avg +0.26 pips, PF 1.01)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 58 | 27.6% | +8.03 | +466.0 |
| NSDQ | 64 | 17.2% | -5.17 | -331.0 |
| SP | 69 | 7.2% | +2.87 | +198.3 |
| NIKKEI | 62 | 17.7% | -4.47 | -277.0 |
| DAX | 69 | 21.7% | +0.61 | +42.0 |
| BTCUSD | 83 | 20.5% | -0.99 | -82.0 |
| GBPUSD | 70 | 1.4% | -0.46 | -32.5 |
| GBPJPY | 70 | 11.4% | +1.44 | +101.0 |
| GBPCHF | 67 | 0.0% | +1.12 | +75.2 |

### P8_nyc_reversal TP100 (all pairs: n=158, win 11.4%, avg -1.21 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 17 | 35.3% | +17.82 | +303.0 |
| NSDQ | 12 | 8.3% | -16.42 | -197.0 |
| SP | 19 | 0.0% | -6.20 | -117.8 |
| NIKKEI | 11 | 27.3% | +7.64 | +84.0 |
| DAX | 24 | 16.7% | -5.83 | -140.0 |
| BTCUSD | 25 | 8.0% | -16.84 | -421.0 |
| GBPUSD | 19 | 0.0% | +4.91 | +93.2 |
| GBPJPY | 11 | 18.2% | +10.64 | +117.0 |
| GBPCHF | 20 | 0.0% | +4.35 | +87.0 |

### P6_cross_5_13 TP100 (all pairs: n=1035, win 16.2%, avg -1.34 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 159 | 17.0% | -5.43 | -864.0 |
| NSDQ | 135 | 15.6% | -7.24 | -978.0 |
| SP | 70 | 18.6% | +10.03 | +701.8 |
| NIKKEI | 141 | 18.4% | -3.58 | -505.0 |
| DAX | 144 | 23.6% | +2.99 | +430.0 |
| BTCUSD | 175 | 18.3% | -3.78 | -661.0 |
| GBPUSD | 65 | 3.1% | +4.61 | +299.8 |
| GBPJPY | 82 | 14.6% | +3.02 | +247.4 |
| GBPCHF | 64 | 1.6% | -0.97 | -62.0 |

## 5. Notes and limits

- These are rule approximations of discretionary PDF patterns. Every rule needs a numeric cutoff (wick >= 50%, 2-6 bar gap, 25-50 pip zone, 3 pushes); different cutoffs change the trades.
- PDF entries not coded: Divergence, TDI signal line, Pivot level holds/projects (previous-day high/low rejection was tested as B1/B2 in backtest_mmm.py), Hourly close. Half-Batman (single leg, no 2nd leg) is represented by the P1 pin/spike candle. Swing trade needs multi-day stop management and is not in this test.
- The parameter grid is the same for every pattern (SL/TP from the house set), not the PDF structural stop. Both SL/TP sets are in-sample on the same 18 weeks; compare them as a sensitivity check, not as validation.
- Research only, not financial advice. The sole trader decides every trade.
