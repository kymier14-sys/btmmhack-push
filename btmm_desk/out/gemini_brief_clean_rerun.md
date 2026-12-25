# Brief: re-run of old daily-candle tests with clean rolled-up daily candles (2026-12-22)

## What changed
- E8 `resolution D` daily candles are incomplete on many dates (daily open/high/low cover only part of the UTC day; median D range ~0.4-0.7 of the true UTC-day range for 8 of 9 symbols).
- `fetch_e8_data.py` now downloads 180 days of 15-minute candles and rolls them up into UTC daily candles (open = first 15m open, high/low = max/min, close = last 15m close). Stub days (partial Sundays, first half day) are dropped; the current running day is the last row. 128 daily rows per pair (180 for BTCUSD). All rows match the 15m roll-up exactly.
- Every old D-based test was re-run on the same window (2026-08-23 .. 2026-12-22), same rules and costs (2 pips, stop first). Old reports are archived in `out/legacy_dbias/`.
- ADR ladder study (5m-rolled days, already clean) is not affected: 1x ADR 352 touches, 2x 41, 3x 13 (2 UP, 11 DOWN).

## Old D-candle result -> clean rolled-up result (same window)

### MMM segments, SL27, TP50/100, cost 2 pips
| Model | Old | Clean |
|---|---|---|
| C1 1x ADR first-touch fade TP100 | n=500, -1.72 pips, PF 0.91 | n=223, -2.88 pips, PF 0.84 |
| C2 3x ADR first-touch fade TP50 | n=29, +0.80 pips, PF 1.05 | n=7, -5.00 pips, PF 0.74 |
| C2 3x ADR first-touch fade TP100 | n=29, +7.02 pips, PF 1.42 | n=7, -8.86 pips, PF 0.62 |
| C3 1x ADR poke-and-close-back rejection TP50 | n=469, +4.11 pips, PF 1.29 | n=195, -8.39 pips, PF 0.52 |
| C3 1x ADR poke-and-close-back rejection TP100 | n=469, +7.34 pips, PF 1.48 | n=195, -6.50 pips, PF 0.64 |
| B1 prev-day touch fade TP50 | n=971, -10.11, PF 0.48 | n=725, -8.99, PF 0.53 |
| D NYC reversal TP100 | n=370, -4.03, PF 0.77 | n=158, -1.21, PF 0.93 |

A1 Asia zone, A2 Asia reject, E1 EMA cross, E2 EMA200 bounce, F RSI shark fin: unchanged (they do not use daily candles).

### C3 ADR rejection focus (SL40, TP100/150)
- All variants negative except V2_core_pairs TP150: n=152, +1.29 pips, PF 1.06 (was +32.97 pips, PF 3.61).
- V4 EMA200 alignment: old n=160 +23.86 pips PF 2.69; clean n=3 (+82 pips, PF 999).

### PDF entry patterns P1-P8 (both SL27/TP50-100 and SL40/TP100-150)
- Still negative everywhere except P4 straightaway ~flat: TP100 n=612 +0.26 pips PF 1.01; SL40 TP100 n=612 +0.35 pips PF 1.02.
- P1 pin stop-hunt TP100: -2.41 pips PF 0.87. P3 33 trade: n=39, -16.66 pips PF 0.32. P8 NYC reversal TP100: n=158, -1.21, PF 0.93.

### ADR + 3DC + Quarters (train < 2026-11-01, test from 2026-11-01)
- Event counts: C3_adr 469 -> 195; Q models almost unchanged (Q_OVR 1207, Q_CONT 1211, Q_FAIL 882, Q_WAVE 706, Q_3DAY 24).
- Sweep: C3_adr 8 settings positive in both halves (was 707); Q_OVR 1; Q_HES 8; Q_CONT 12; Q_FAIL 1; Q_HALF 4; Q_3DAY 45 (only 24 events); Q_WAVE 16.
- No family has a breadth-qualified featured setting except Q_WAVE (near zero: n=706, +0.026R net, PF 1.09).
- Best C3 featured: fx_only, SL40, TP nearest LQP, exit 3d: train n=30 +0.405R, test n=27 +0.188R, full n=57 +0.302R, PF 1.72, 3/3 FX pairs, 3/5 months, not qualified.
- Gemini picks re-run: G1 c3_adr_skip2 (old +0.764R, PF 3.77, n=46) -> n=18, -0.541R, PF 0.29. G2 q_fail_align (old +0.831R) -> n=55, +0.196R, PF 1.22, test -0.62R, not qualified.

### Weekly high/low (LWH/LWL) 4-month test
- M1 touch fade TP50: n=151, -10.88 pips, PF 0.48. M3 wick reject TP100: old +1.9 pips PF 1.10 -> clean -3.21 pips PF 0.85. M4 reject+session+3DC TP100: old +4.14 PF 1.21 -> clean +3.00 pips PF 1.16 (n=72), not qualified.

### Notes (Easy Street) + ICT Judas optimization (mostly no daily candles)
- N1 sells: unchanged, n=105, +0.418R net, PF 1.47, 8.6% win. N2 buys: unchanged, n=76, +0.182R net, PF 1.59.
- ICT Judas: J1 n=107 -0.088R; J2 sells n=154 +0.097R PF 1.17; J3 sells n=307 +0.066R PF 1.11; J4 -0.001R. Still thin.

### Account plan ($500k) rebuilt on clean data
- Portfolio in-sample n=149, -1.81 weighted R/month, max DD -21.8R, win 28.9%.
- Bootstrap 2-month odds at 0.30% risk/1R: P(hit +14% first) 0.0%, P(hit -6.6% first) 4.0%. At 0.50%: 0.7% target, 26.4% breach.

### Forward test
- Paper forward test started 2026-12-22. Old data gave 1 open Q-CONT NSDQ signal (mark +0.88R weighted). With clean data: 0 signals today, file reset to 0 rows.

## Questions for Gemini
1. Your verdict on the corrected numbers (AGREE / CAUTION / DISAGREE): does the clean rerun kill the ADR/3DC/Quarters edge claims?
2. The paper forward test plans (C3-P, C3-B, Q-OVR, Q-CONT, Q-FAIL) all had qualified settings only on the wrong daily candles. Should the forward test be paused / reset, or kept running as a paper control?
3. With clean daily candles, what should be tested first before building more (e.g. re-check the 5m-rolled 1x/2x/3x ADR ladder with the fixed day 3DC/Quarters filters, or go straight to the 3x ADR + Peak Formation tracker)?
