# PDF entry-pattern backtests on 15m candles: SL 40 pips, TP 100/150 pips

- Generated 2026-12-22T12:56:48Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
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
| P1_pin_stophunt | 100 | 697 | 116/374/207 | 16.6% | -2.22 | -0.055 | 0.9 | -1546.4 | -2767.1 | -4.22 |
| P1_pin_stophunt | 150 | 697 | 76/401/220 | 10.9% | -2.88 | -0.072 | 0.88 | -2005.1 | -3232.6 | -4.88 |
| P2_mw_2nd_leg | 100 | 8 | 0/4/4 | 0.0% | -16.38 | -0.409 | 0.3 | -131.0 | -147.1 | -18.38 |
| P2_mw_2nd_leg | 150 | 8 | 0/4/4 | 0.0% | -16.38 | -0.409 | 0.3 | -131.0 | -147.1 | -18.38 |
| P3_33_trade | 100 | 39 | 3/33/3 | 7.7% | -27.77 | -0.694 | 0.22 | -1083.1 | -1083.1 | -29.77 |
| P3_33_trade | 150 | 39 | 2/34/3 | 5.1% | -28.80 | -0.720 | 0.21 | -1123.1 | -1123.1 | -30.80 |
| P4_straightaway | 100 | 612 | 111/328/173 | 18.1% | +0.35 | +0.009 | 1.02 | +215.6 | -1921.1 | -1.65 |
| P4_straightaway | 150 | 612 | 73/354/185 | 11.9% | +0.17 | +0.004 | 1.01 | +106.5 | -2655.1 | -1.83 |
| P5_ema200_mw | 100 | 1048 | 227/724/97 | 21.7% | -4.08 | -0.102 | 0.85 | -4277.1 | -5552.1 | -6.08 |
| P5_ema200_mw | 150 | 1024 | 167/745/112 | 16.3% | -1.53 | -0.038 | 0.95 | -1571.2 | -3106.1 | -3.53 |
| P6_cross_5_13 | 100 | 1000 | 213/660/127 | 21.3% | -3.17 | -0.079 | 0.88 | -3170.2 | -5888.2 | -5.17 |
| P6_cross_5_13 | 150 | 994 | 161/692/141 | 16.2% | -0.74 | -0.018 | 0.97 | -734.1 | -5133.8 | -2.74 |
| P7_shark_fin | 100 | 1085 | 210/749/126 | 19.4% | -6.34 | -0.159 | 0.77 | -6881.7 | -7765.8 | -8.34 |
| P7_shark_fin | 150 | 1063 | 147/770/146 | 13.8% | -4.51 | -0.113 | 0.85 | -4795.4 | -5923.0 | -6.51 |
| P8_nyc_reversal | 100 | 158 | 21/87/50 | 13.3% | -5.19 | -0.130 | 0.77 | -819.6 | -983.8 | -7.19 |
| P8_nyc_reversal | 150 | 158 | 16/89/53 | 10.1% | -2.87 | -0.072 | 0.88 | -454.0 | -878.8 | -4.87 |

## 2. Side split (HIGH = sells, LOW = buys)

| Pattern | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| P1_pin_stophunt | 100 | 352 / 19.6% / +2.87 | 345 / 13.6% / -7.41 |
| P1_pin_stophunt | 150 | 352 / 12.2% / +1.36 | 345 / 9.6% / -7.20 |
| P2_mw_2nd_leg | 100 | 1 / 0.0% / +23.60 | 7 / 0.0% / -22.09 |
| P2_mw_2nd_leg | 150 | 1 / 0.0% / +23.60 | 7 / 0.0% / -22.09 |
| P3_33_trade | 100 | 18 / 5.6% / -29.72 | 21 / 9.5% / -26.10 |
| P3_33_trade | 150 | 18 / 5.6% / -26.94 | 21 / 4.8% / -30.39 |
| P4_straightaway | 100 | 326 / 19.9% / +2.27 | 286 / 16.1% / -1.83 |
| P4_straightaway | 150 | 326 / 12.3% / +1.27 | 286 / 11.5% / -1.08 |
| P5_ema200_mw | 100 | 520 / 20.4% / -6.06 | 528 / 22.9% / -2.14 |
| P5_ema200_mw | 150 | 507 / 15.2% / -3.25 | 517 / 17.4% / +0.15 |
| P6_cross_5_13 | 100 | 527 / 23.3% / -0.57 | 473 / 19.0% / -6.07 |
| P6_cross_5_13 | 150 | 524 / 17.2% / +1.35 | 470 / 15.1% / -3.07 |
| P7_shark_fin | 100 | 484 / 21.9% / -1.59 | 601 / 17.3% / -10.17 |
| P7_shark_fin | 150 | 479 / 15.9% / +1.22 | 584 / 12.2% / -9.21 |
| P8_nyc_reversal | 100 | 84 / 16.7% / +0.53 | 74 / 9.5% / -11.67 |
| P8_nyc_reversal | 150 | 84 / 13.1% / +2.45 | 74 / 6.8% / -8.91 |

## 3. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Pattern | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1_pin_stophunt | 100 | 697 | -3.83 | -2.79 | -4.53 | -4.59 | -2.22 | -3.54 | 3/9 |
| P1_pin_stophunt | 150 | 697 | -3.95 | -4.27 | -6.78 | -3.13 | -2.88 | -3.59 | 2/9 |
| P3_33_trade | 100 | 39 | -40.0 | -40.0 | -8.85 | -38.92 | -27.77 | -34.21 | 1/9 |
| P3_33_trade | 150 | 39 | -40.0 | -40.0 | -11.52 | -38.92 | -28.80 | -32.95 | 1/9 |
| P4_straightaway | 100 | 612 | 7.68 | -5.66 | -1.08 | 3.17 | +0.35 | -0.73 | 5/9 |
| P4_straightaway | 150 | 612 | 7.58 | -5.56 | -4.75 | 6.22 | +0.17 | -0.60 | 6/9 |
| P5_ema200_mw | 100 | 1048 | -4.44 | -1.77 | -7.18 | -8.24 | -4.08 | -4.61 | 4/9 |
| P5_ema200_mw | 150 | 1024 | -4.11 | 1.34 | -2.13 | -5.66 | -1.53 | -3.38 | 4/9 |
| P6_cross_5_13 | 100 | 1000 | -7.3 | -6.81 | 0.57 | 7.73 | -3.17 | -4.99 | 4/9 |
| P6_cross_5_13 | 150 | 994 | -9.22 | -2.66 | 5.32 | 11.03 | -0.74 | -2.88 | 3/9 |
| P7_shark_fin | 100 | 1085 | -5.51 | -8.35 | -7.62 | -8.21 | -6.34 | -7.03 | 3/9 |
| P7_shark_fin | 150 | 1063 | -3.82 | -3.18 | -10.53 | -4.79 | -4.51 | -5.16 | 3/9 |
| P8_nyc_reversal | 100 | 158 | -2.47 | -3.51 | -11.97 | -14.03 | -5.19 | -6.39 | 5/9 |
| P8_nyc_reversal | 150 | 158 | -0.23 | -4.52 | -7.68 | -10.69 | -2.87 | -5.27 | 5/9 |

## 4. Per pair for the best rows (top 3 with n >= 20)

### P4_straightaway TP100 (all pairs: n=612, win 18.1%, avg +0.35 pips, PF 1.02)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 58 | 36.2% | +10.69 | +620.0 |
| NSDQ | 64 | 26.6% | -2.81 | -180.0 |
| SP | 69 | 11.6% | +5.78 | +398.9 |
| NIKKEI | 62 | 21.0% | -10.65 | -660.0 |
| DAX | 69 | 30.4% | +2.61 | +180.0 |
| BTCUSD | 83 | 25.3% | -4.58 | -380.0 |
| GBPUSD | 70 | 1.4% | -1.23 | -86.0 |
| GBPJPY | 70 | 12.9% | +2.70 | +189.0 |
| GBPCHF | 67 | 0.0% | +2.00 | +133.7 |

### P4_straightaway TP150 (all pairs: n=612, win 11.9%, avg +0.17 pips, PF 1.01)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 58 | 22.4% | +2.59 | +150.0 |
| NSDQ | 64 | 15.6% | -10.31 | -660.0 |
| SP | 69 | 2.9% | +6.30 | +434.8 |
| NIKKEI | 62 | 14.5% | -12.42 | -770.0 |
| DAX | 69 | 23.2% | +4.06 | +280.0 |
| BTCUSD | 83 | 22.9% | +3.49 | +290.0 |
| GBPUSD | 70 | 0.0% | -1.28 | -89.7 |
| GBPJPY | 70 | 5.7% | +4.82 | +337.7 |
| GBPCHF | 67 | 0.0% | +2.00 | +133.7 |

### P6_cross_5_13 TP150 (all pairs: n=994, win 16.2%, avg -0.74 pips, PF 0.97)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 158 | 19.0% | -3.92 | -620.0 |
| NSDQ | 133 | 15.8% | -10.00 | -1330.0 |
| SP | 62 | 11.3% | +8.97 | +556.3 |
| NIKKEI | 141 | 18.4% | -4.96 | -700.0 |
| DAX | 132 | 28.0% | +13.26 | +1750.0 |
| BTCUSD | 175 | 20.0% | -2.00 | -350.0 |
| GBPUSD | 61 | 0.0% | +3.36 | +204.9 |
| GBPJPY | 74 | 6.8% | -1.48 | -109.8 |
| GBPCHF | 58 | 0.0% | -2.34 | -135.5 |

## 5. Notes and limits

- These are rule approximations of discretionary PDF patterns. Every rule needs a numeric cutoff (wick >= 50%, 2-6 bar gap, 25-50 pip zone, 3 pushes); different cutoffs change the trades.
- PDF entries not coded: Divergence, TDI signal line, Pivot level holds/projects (previous-day high/low rejection was tested as B1/B2 in backtest_mmm.py), Hourly close. Half-Batman (single leg, no 2nd leg) is represented by the P1 pin/spike candle. Swing trade needs multi-day stop management and is not in this test.
- The parameter grid is the same for every pattern (SL/TP from the house set), not the PDF structural stop. Both SL/TP sets are in-sample on the same 18 weeks; compare them as a sensitivity check, not as validation.
- Research only, not financial advice. The sole trader decides every trade.
