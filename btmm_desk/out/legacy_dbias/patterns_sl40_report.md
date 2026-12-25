# PDF entry-pattern backtests on 15m candles: SL 40 pips, TP 100/150 pips

- Generated 2026-12-22T05:47:51Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (M/W 2nd-leg model is FX-only: GBPUSD, GBPJPY, GBPCHF). All signals and exits use 15-minute candles; daily candles supply only the day open, previous day high/low, ADR(14) and the 3DC tag.
- Barriers: SL 40 pips and TP 100 and 150 pips, fixed from entry. The PDF structural stops (7-10 pips beyond the 1st-leg extreme) are not used, so both house parameter sets compare the same way. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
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
| P1_pin_stophunt | 100 | 691 | 116/372/203 | 16.8% | -2.12 | -0.053 | 0.91 | -1467.0 | -2767.1 | -4.12 |
| P1_pin_stophunt | 150 | 691 | 76/399/216 | 11.0% | -2.79 | -0.070 | 0.89 | -1925.7 | -3232.6 | -4.79 |
| P2_mw_2nd_leg | 100 | 8 | 0/4/4 | 0.0% | -16.38 | -0.409 | 0.3 | -131.0 | -147.1 | -18.38 |
| P2_mw_2nd_leg | 150 | 8 | 0/4/4 | 0.0% | -16.38 | -0.409 | 0.3 | -131.0 | -147.1 | -18.38 |
| P3_33_trade | 100 | 36 | 4/27/5 | 11.1% | -19.93 | -0.498 | 0.36 | -717.4 | -717.4 | -21.93 |
| P3_33_trade | 150 | 36 | 3/28/5 | 8.3% | -19.65 | -0.491 | 0.39 | -707.4 | -707.4 | -21.65 |
| P4_straightaway | 100 | 608 | 110/326/172 | 18.1% | +0.33 | +0.008 | 1.01 | +203.5 | -1921.1 | -1.67 |
| P4_straightaway | 150 | 608 | 72/352/184 | 11.8% | +0.07 | +0.002 | 1.0 | +44.4 | -2655.1 | -1.93 |
| P5_ema200_mw | 100 | 1040 | 224/720/96 | 21.5% | -4.24 | -0.106 | 0.85 | -4408.1 | -5392.1 | -6.24 |
| P5_ema200_mw | 150 | 1016 | 166/741/109 | 16.3% | -1.72 | -0.043 | 0.94 | -1752.1 | -2946.1 | -3.72 |
| P6_cross_5_13 | 100 | 997 | 212/658/127 | 21.3% | -3.09 | -0.077 | 0.89 | -3077.5 | -5888.2 | -5.09 |
| P6_cross_5_13 | 150 | 992 | 160/690/142 | 16.1% | -0.57 | -0.014 | 0.98 | -568.4 | -5133.8 | -2.57 |
| P7_shark_fin | 100 | 1073 | 209/740/124 | 19.5% | -6.27 | -0.157 | 0.78 | -6725.4 | -7462.7 | -8.27 |
| P7_shark_fin | 150 | 1051 | 147/760/144 | 14.0% | -4.40 | -0.110 | 0.85 | -4625.3 | -5592.6 | -6.40 |
| P8_nyc_reversal | 100 | 370 | 46/191/133 | 12.4% | -4.92 | -0.123 | 0.78 | -1820.9 | -2024.9 | -6.92 |
| P8_nyc_reversal | 150 | 370 | 36/195/139 | 9.7% | -2.26 | -0.056 | 0.9 | -834.4 | -1328.4 | -4.26 |

## 2. Side split (HIGH = sells, LOW = buys)

| Pattern | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| P1_pin_stophunt | 100 | 351 / 19.7% / +2.87 | 340 / 13.8% / -7.28 |
| P1_pin_stophunt | 150 | 351 / 12.3% / +1.36 | 340 / 9.7% / -7.07 |
| P2_mw_2nd_leg | 100 | 1 / 0.0% / +23.60 | 7 / 0.0% / -22.09 |
| P2_mw_2nd_leg | 150 | 1 / 0.0% / +23.60 | 7 / 0.0% / -22.09 |
| P3_33_trade | 100 | 18 / 16.7% / -10.06 | 18 / 5.6% / -29.79 |
| P3_33_trade | 150 | 18 / 11.1% / -12.28 | 18 / 5.6% / -27.02 |
| P4_straightaway | 100 | 324 / 20.1% / +2.43 | 284 / 15.8% / -2.05 |
| P4_straightaway | 150 | 324 / 12.3% / +1.43 | 284 / 11.3% / -1.48 |
| P5_ema200_mw | 100 | 515 / 20.0% / -6.49 | 525 / 23.0% / -2.03 |
| P5_ema200_mw | 150 | 502 / 15.1% / -3.77 | 514 / 17.5% / +0.27 |
| P6_cross_5_13 | 100 | 527 / 23.3% / -0.41 | 470 / 18.9% / -6.09 |
| P6_cross_5_13 | 150 | 524 / 17.2% / +1.51 | 468 / 15.0% / -2.91 |
| P7_shark_fin | 100 | 482 / 21.8% / -1.87 | 591 / 17.6% / -9.86 |
| P7_shark_fin | 150 | 477 / 15.9% / +0.93 | 574 / 12.4% / -8.83 |
| P8_nyc_reversal | 100 | 180 / 14.4% / -1.35 | 190 / 10.5% / -8.31 |
| P8_nyc_reversal | 150 | 180 / 12.2% / +1.83 | 190 / 7.4% / -6.12 |

## 3. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Pattern | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1_pin_stophunt | 100 | 691 | -3.83 | -2.79 | -4.53 | -4.14 | -2.12 | -3.42 | 3/9 |
| P1_pin_stophunt | 150 | 691 | -3.95 | -4.27 | -6.78 | -2.6 | -2.79 | -3.47 | 2/9 |
| P3_33_trade | 100 | 36 | -25.68 | 4.56 | -24.81 | -31.52 | -19.93 | -24.74 | 0/9 |
| P3_33_trade | 150 | 36 | -21.52 | -6.69 | -19.81 | -31.52 | -19.65 | -23.04 | 1/9 |
| P4_straightaway | 100 | 608 | 7.68 | -5.66 | -1.08 | 3.18 | +0.33 | -0.83 | 5/9 |
| P4_straightaway | 150 | 608 | 7.58 | -5.56 | -4.75 | 5.87 | +0.07 | -0.72 | 6/9 |
| P5_ema200_mw | 100 | 1040 | -4.44 | -1.77 | -7.18 | -9.34 | -4.24 | -4.78 | 5/9 |
| P5_ema200_mw | 150 | 1016 | -4.11 | 1.34 | -2.13 | -6.94 | -1.72 | -3.63 | 4/9 |
| P6_cross_5_13 | 100 | 997 | -7.3 | -6.81 | 0.57 | 8.4 | -3.09 | -4.78 | 4/9 |
| P6_cross_5_13 | 150 | 992 | -9.22 | -2.66 | 5.32 | 12.12 | -0.57 | -2.66 | 3/9 |
| P7_shark_fin | 100 | 1073 | -5.51 | -8.35 | -7.62 | -7.89 | -6.27 | -6.95 | 3/9 |
| P7_shark_fin | 150 | 1051 | -3.82 | -3.18 | -10.53 | -4.17 | -4.40 | -5.00 | 3/9 |
| P8_nyc_reversal | 100 | 370 | -3.96 | -2.99 | -5.59 | -12.23 | -4.92 | -5.97 | 2/9 |
| P8_nyc_reversal | 150 | 370 | -3.77 | -1.44 | -1.26 | -8.53 | -2.26 | -3.63 | 4/9 |

## 4. Per pair for the best rows (top 3 with n >= 20)

### P4_straightaway TP100 (all pairs: n=608, win 18.1%, avg +0.33 pips, PF 1.01)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 57 | 36.8% | +11.58 | +660.0 |
| NSDQ | 64 | 26.6% | -2.81 | -180.0 |
| SP | 69 | 11.6% | +5.78 | +398.9 |
| NIKKEI | 62 | 21.0% | -10.65 | -660.0 |
| DAX | 68 | 29.4% | +1.18 | +80.0 |
| BTCUSD | 83 | 25.3% | -4.58 | -380.0 |
| GBPUSD | 69 | 1.4% | -0.67 | -46.0 |
| GBPJPY | 70 | 12.9% | +2.70 | +189.0 |
| GBPCHF | 66 | 0.0% | +2.15 | +141.6 |

### P4_straightaway TP150 (all pairs: n=608, win 11.8%, avg +0.07 pips, PF 1.0)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 57 | 22.8% | +3.33 | +190.0 |
| NSDQ | 64 | 15.6% | -10.31 | -660.0 |
| SP | 69 | 2.9% | +6.30 | +434.8 |
| NIKKEI | 62 | 14.5% | -12.42 | -770.0 |
| DAX | 68 | 22.1% | +1.91 | +130.0 |
| BTCUSD | 83 | 22.9% | +3.49 | +290.0 |
| GBPUSD | 69 | 0.0% | -0.72 | -49.7 |
| GBPJPY | 70 | 5.7% | +4.82 | +337.7 |
| GBPCHF | 66 | 0.0% | +2.15 | +141.6 |

### P6_cross_5_13 TP150 (all pairs: n=992, win 16.1%, avg -0.57 pips, PF 0.98)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 156 | 19.2% | -3.46 | -540.0 |
| NSDQ | 133 | 15.8% | -10.00 | -1330.0 |
| SP | 62 | 11.3% | +9.45 | +586.1 |
| NIKKEI | 141 | 18.4% | -4.96 | -700.0 |
| DAX | 132 | 27.3% | +13.05 | +1723.0 |
| BTCUSD | 175 | 20.0% | -2.00 | -350.0 |
| GBPUSD | 61 | 0.0% | +3.82 | +233.2 |
| GBPJPY | 74 | 6.8% | -0.81 | -60.2 |
| GBPCHF | 58 | 0.0% | -2.25 | -130.5 |

## 5. Notes and limits

- These are rule approximations of discretionary PDF patterns. Every rule needs a numeric cutoff (wick >= 50%, 2-6 bar gap, 25-50 pip zone, 3 pushes); different cutoffs change the trades.
- PDF entries not coded: Divergence, TDI signal line, Pivot level holds/projects (previous-day high/low rejection was tested as B1/B2 in backtest_mmm.py), Hourly close. Half-Batman (single leg, no 2nd leg) is represented by the P1 pin/spike candle. Swing trade needs multi-day stop management and is not in this test.
- The parameter grid is the same for every pattern (SL/TP from the house set), not the PDF structural stop. Both SL/TP sets are in-sample on the same 18 weeks; compare them as a sensitivity check, not as validation.
- Research only, not financial advice. The sole trader decides every trade.
