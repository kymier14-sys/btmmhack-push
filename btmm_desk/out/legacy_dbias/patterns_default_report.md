# PDF entry-pattern backtests on 15m candles: SL 27 pips, TP 50/100 pips

- Generated 2026-12-22T05:47:50Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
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
| P1_pin_stophunt | 50 | 691 | 148/413/130 | 21.4% | -4.22 | -0.156 | 0.75 | -2918.8 | -3261.6 | -6.22 |
| P1_pin_stophunt | 100 | 691 | 87/451/153 | 12.6% | -2.35 | -0.087 | 0.87 | -1625.3 | -2663.2 | -4.35 |
| P2_mw_2nd_leg | 50 | 8 | 0/6/2 | 0.0% | -16.19 | -0.600 | 0.2 | -129.5 | -144.4 | -18.19 |
| P2_mw_2nd_leg | 100 | 8 | 0/6/2 | 0.0% | -16.19 | -0.600 | 0.2 | -129.5 | -144.4 | -18.19 |
| P3_33_trade | 50 | 36 | 7/27/2 | 19.4% | -10.62 | -0.394 | 0.48 | -382.5 | -482.5 | -12.62 |
| P3_33_trade | 100 | 36 | 4/30/2 | 11.1% | -11.49 | -0.425 | 0.49 | -413.5 | -413.5 | -13.49 |
| P4_straightaway | 50 | 608 | 145/362/101 | 23.8% | -2.46 | -0.091 | 0.85 | -1492.7 | -1512.2 | -4.46 |
| P4_straightaway | 100 | 608 | 83/391/134 | 13.7% | +0.20 | +0.007 | 1.01 | +121.9 | -1282.2 | -1.80 |
| P5_ema200_mw | 50 | 1163 | 299/815/49 | 25.7% | -5.47 | -0.203 | 0.71 | -6365.5 | -6403.6 | -7.47 |
| P5_ema200_mw | 100 | 1123 | 178/868/77 | 15.9% | -3.29 | -0.122 | 0.84 | -3695.2 | -3913.6 | -5.29 |
| P6_cross_5_13 | 50 | 1051 | 285/698/68 | 27.1% | -3.58 | -0.133 | 0.8 | -3765.9 | -4265.3 | -5.58 |
| P6_cross_5_13 | 100 | 1032 | 167/760/105 | 16.2% | -1.30 | -0.048 | 0.94 | -1340.3 | -4013.7 | -3.30 |
| P7_shark_fin | 50 | 1165 | 300/802/63 | 25.8% | -5.46 | -0.202 | 0.71 | -6358.5 | -6580.3 | -7.46 |
| P7_shark_fin | 100 | 1117 | 166/849/102 | 14.9% | -3.61 | -0.134 | 0.83 | -4030.8 | -4716.1 | -5.61 |
| P8_nyc_reversal | 50 | 370 | 66/211/93 | 17.8% | -4.58 | -0.170 | 0.72 | -1693.6 | -1844.9 | -6.58 |
| P8_nyc_reversal | 100 | 370 | 34/227/109 | 9.2% | -4.03 | -0.149 | 0.77 | -1492.6 | -1614.2 | -6.03 |

## 2. Side split (HIGH = sells, LOW = buys)

| Pattern | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| P1_pin_stophunt | 50 | 351 / 24.2% / -1.43 | 340 / 18.5% / -7.11 |
| P1_pin_stophunt | 100 | 351 / 14.2% / +0.35 | 340 / 10.9% / -5.14 |
| P2_mw_2nd_leg | 50 | 1 / 0.0% / -27.00 | 7 / 0.0% / -14.64 |
| P2_mw_2nd_leg | 100 | 1 / 0.0% / -27.00 | 7 / 0.0% / -14.64 |
| P3_33_trade | 50 | 18 / 33.3% / +1.47 | 18 / 5.6% / -22.72 |
| P3_33_trade | 100 | 18 / 16.7% / -3.03 | 18 / 5.6% / -19.94 |
| P4_straightaway | 50 | 324 / 25.9% / -1.20 | 284 / 21.5% / -3.89 |
| P4_straightaway | 100 | 324 / 14.8% / +1.16 | 284 / 12.3% / -0.89 |
| P5_ema200_mw | 50 | 579 / 26.1% / -5.29 | 584 / 25.3% / -5.66 |
| P5_ema200_mw | 100 | 555 / 15.5% / -4.01 | 568 / 16.2% / -2.59 |
| P6_cross_5_13 | 50 | 555 / 29.5% / -1.80 | 496 / 24.4% / -5.58 |
| P6_cross_5_13 | 100 | 546 / 17.9% / +0.55 | 486 / 14.2% / -3.38 |
| P7_shark_fin | 50 | 523 / 30.4% / -1.59 | 642 / 22.0% / -8.61 |
| P7_shark_fin | 100 | 499 / 17.8% / +1.04 | 618 / 12.5% / -7.36 |
| P8_nyc_reversal | 50 | 180 / 20.0% / -1.65 | 190 / 15.8% / -7.35 |
| P8_nyc_reversal | 100 | 180 / 11.1% / -0.66 | 190 / 7.4% / -7.23 |

## 3. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Pattern | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1_pin_stophunt | 50 | 691 | -3.77 | -4.81 | -4.82 | -6.43 | -4.22 | -5.13 | 1/9 |
| P1_pin_stophunt | 100 | 691 | -3.23 | -4.51 | -2.8 | -3.09 | -2.35 | -2.78 | 1/9 |
| P3_33_trade | 50 | 36 | -20.58 | -1.44 | -11.6 | -11.6 | -10.62 | -17.29 | 2/9 |
| P3_33_trade | 100 | 36 | -16.42 | 11.06 | -14.3 | -27.0 | -11.49 | -16.50 | 2/9 |
| P4_straightaway | 50 | 608 | 0.46 | -2.89 | -1.81 | -2.86 | -2.46 | -3.27 | 4/9 |
| P4_straightaway | 100 | 608 | 6.36 | -2.91 | -0.74 | 0.58 | +0.20 | -0.67 | 4/9 |
| P5_ema200_mw | 50 | 1163 | -5.48 | -5.22 | -7.2 | -3.99 | -5.47 | -6.12 | 3/9 |
| P5_ema200_mw | 100 | 1123 | -3.39 | -2.44 | -5.18 | -3.5 | -3.29 | -3.73 | 3/9 |
| P6_cross_5_13 | 50 | 1051 | -5.34 | -6.43 | -0.42 | 1.8 | -3.58 | -4.28 | 4/9 |
| P6_cross_5_13 | 100 | 1032 | -3.93 | -4.4 | 0.57 | 9.72 | -1.30 | -2.12 | 4/9 |
| P7_shark_fin | 50 | 1165 | -4.3 | -5.55 | -7.33 | -6.16 | -5.46 | -6.22 | 3/9 |
| P7_shark_fin | 100 | 1117 | -3.25 | -4.77 | -4.01 | -5.7 | -3.61 | -4.11 | 3/9 |
| P8_nyc_reversal | 50 | 370 | -4.0 | -2.84 | -8.24 | -1.43 | -4.58 | -5.67 | 4/9 |
| P8_nyc_reversal | 100 | 370 | -4.72 | -1.68 | -3.51 | -7.87 | -4.03 | -5.13 | 3/9 |

## 4. Per pair for the best rows (top 3 with n >= 20)

### P4_straightaway TP100 (all pairs: n=608, win 13.7%, avg +0.20 pips, PF 1.01)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 57 | 28.1% | +8.65 | +493.0 |
| NSDQ | 64 | 17.2% | -5.17 | -331.0 |
| SP | 69 | 7.2% | +2.87 | +198.3 |
| NIKKEI | 62 | 17.7% | -4.47 | -277.0 |
| DAX | 68 | 20.6% | -0.85 | -58.0 |
| BTCUSD | 83 | 20.5% | -0.99 | -82.0 |
| GBPUSD | 69 | 1.4% | -0.08 | -5.5 |
| GBPJPY | 70 | 11.4% | +1.44 | +101.0 |
| GBPCHF | 66 | 0.0% | +1.26 | +83.1 |

### P6_cross_5_13 TP100 (all pairs: n=1032, win 16.2%, avg -1.30 pips, PF 0.94)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 157 | 17.2% | -5.16 | -810.0 |
| NSDQ | 135 | 15.6% | -7.24 | -978.0 |
| SP | 70 | 18.6% | +10.03 | +701.8 |
| NIKKEI | 141 | 18.4% | -3.58 | -505.0 |
| DAX | 143 | 23.1% | +2.31 | +330.0 |
| BTCUSD | 175 | 18.3% | -3.78 | -661.0 |
| GBPUSD | 65 | 3.1% | +5.05 | +328.1 |
| GBPJPY | 82 | 14.6% | +3.79 | +310.8 |
| GBPCHF | 64 | 1.6% | -0.89 | -57.0 |

### P1_pin_stophunt TP100 (all pairs: n=691, win 12.6%, avg -2.35 pips, PF 0.87)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 98 | 21.4% | +0.21 | +21.0 |
| NSDQ | 61 | 19.7% | -2.02 | -123.0 |
| SP | 75 | 4.0% | -7.60 | -569.8 |
| NIKKEI | 48 | 20.8% | -0.54 | -26.0 |
| DAX | 76 | 18.4% | -2.25 | -171.3 |
| BTCUSD | 104 | 17.3% | -5.02 | -522.0 |
| GBPUSD | 78 | 2.6% | -0.36 | -27.8 |
| GBPJPY | 66 | 10.6% | -1.48 | -97.8 |
| GBPCHF | 85 | 0.0% | -1.28 | -108.6 |

## 5. Notes and limits

- These are rule approximations of discretionary PDF patterns. Every rule needs a numeric cutoff (wick >= 50%, 2-6 bar gap, 25-50 pip zone, 3 pushes); different cutoffs change the trades.
- PDF entries not coded: Divergence, TDI signal line, Pivot level holds/projects (previous-day high/low rejection was tested as B1/B2 in backtest_mmm.py), Hourly close. Half-Batman (single leg, no 2nd leg) is represented by the P1 pin/spike candle. Swing trade needs multi-day stop management and is not in this test.
- The parameter grid is the same for every pattern (SL/TP from the house set), not the PDF structural stop. Both SL/TP sets are in-sample on the same 18 weeks; compare them as a sensitivity check, not as validation.
- Research only, not financial advice. The sole trader decides every trade.
