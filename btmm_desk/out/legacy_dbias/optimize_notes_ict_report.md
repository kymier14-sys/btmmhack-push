# Profitability check and own-parameter optimization: handwritten notes strategy and ICT Judas swing

- Generated 2026-12-22T06:24:50Z UTC. Data: E8 15m candles, 9 watchlist pairs, window 2026-08-23 .. 2026-12-22 (18 weeks).
- Walk-forward split: TRAIN = entries before 2026-11-01 (Aug 23 - Oct 31); TEST = entries from 2026-11-01 (Nov 1 - Dec 20). Cost: 2 pips per trade deducted (net). Worst-case fill: stop first if a candle holds both barriers. All signals/exits on 15m candles; notes sessions in New York local time (DST aware); ICT J2-J4 use fixed UTC windows.
- **Own settings, not the user grid.** SL: fixed 10/15/20/27/40/60 pips, or structural beyond the leg/sweep extreme +3/+5/+10 pips. TP: 1R/1.5R/2R/3R, fixed 30/50/75/100/150 pips, or the opposite side of the box/range. Side: both / sells only / buys only. Exit time: notes: London end (06:00 NY), NY noon (12:00 NY), NY close (17:00 NY); ICT: UTC day close.
- **Ranking measure: net R** = (gross pips - 2) / stop distance in pips. It is fair across pairs because structural stops differ a lot in pips (indices and BTC give wide stops). Net pips per trade is also shown. A setting is called robust when train and test are both positive; it is called breadth-qualified when also 7+ of 9 pairs, 4+ of 5 months, positive without the best pair, and n >= 60.

## 1. Strategy A: handwritten notes (Easy Street / BTMM)

- **N1_notes_london (Second Leg sell/buy, London):** Asia box = 20:00-23:00 NY; price vectors out of the box; first leg makes the extreme; second leg (30-120 min after leg 1, less extreme) fails; entry at the 15m close through the trough/crest between the two legs; entries 03:00-06:00 NY. Mirrors 'Second Leg Sell' / 'Type 2 LON Sell' and the 'Market Maker spread' page.
- **N2_notes_ny (Type 22 LON/NY):** London morning range = 03:00-06:00 NY; vector out; same second-leg W/M entry in the NY morning, 09:00-12:00 NY. Mirrors 'Type 22 LON/NY' and the 9:15-9:45am second-leg window.
- **Detection variants:** std (leg gap 2-8 bars = 30-120 min), tight (2-6 bars = 30-90 min), retest (second leg must reach back to the box boundary), poke5 (must trade 5 pips beyond the box).
- **Not coded from the notes:** 45-degree trend line break on D1 (needs a chart-scale angle; discretionary), Sweet Spots zone 00-100 under 3 days (zone size not numeric), pivots/T.D.I. (indicator not defined numerically), Type 1/2/3 sketch patterns and 'fake outs' (no numeric rules), 200 EMA safety trade and EMA crosses (already tested as P5/P6: negative).

### A1. N1_notes_london

Notes 'Second Leg sell/buy' in London: Asia box 20:00-23:00 NY -> price vectors out -> first leg extreme -> W/M second leg (less extreme, 30-120 min after leg 1) -> entry at 15m close through the trough/crest; entries 03:00-06:00 NY.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| N1_notes_london / det:std / SL=ext+5 / TP2R / exit:london_end / side:both | 150 / -0.031 / +17.84 / 1.66 | 98 / +0.001 / +25.26 / 1.63 | 248 / -0.018 / +20.77 / 1.65 |
| N1_notes_london / det:std / SL=ext+5 / TP2R / exit:ny_noon / side:both | 150 / +0.073 / +33.44 / 1.46 | 98 / +0.135 / +22.89 / 1.24 | 248 / +0.097 / +29.27 / 1.36 |
| N1_notes_london / det:std / SL27 / TP50 / exit:ny_noon / side:both | 150 / -0.221 / -5.97 / 0.66 | 98 / -0.173 / -4.67 / 0.75 | 248 / -0.202 / -5.46 / 0.70 |
| N1_notes_london / det:std / SL40 / TP100 / exit:ny_noon / side:both | 150 / -0.037 / -1.49 / 0.94 | 98 / +0.119 / +4.76 / 1.20 | 248 / +0.025 / +0.98 / 1.04 |

**Sweep:** 3240 settings tested; 3240 with >=20 train and >=10 test trades; positive netR in train: 881; in test: 1659; in both: 663; train/test correlation: 0.422.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N1_notes_london / det:tight / SL20 / TP=range / exit:london_end / side:LOW | 55 | +0.554 | +11.09 | 2.06 | 38 | +0.698 | +13.96 | 2.18 | 93 | +0.613 | +12.26 | 2.11 |
| N1_notes_london / det:retest / SL15 / TP=range / exit:ny_close / side:LOW | 44 | +0.534 | +8.02 | 1.57 | 38 | +1.861 | +27.91 | 3.50 | 82 | +1.149 | +17.24 | 2.36 |
| N1_notes_london / det:retest / SL15 / TP=range / exit:ny_noon / side:LOW | 44 | +0.501 | +7.51 | 1.54 | 38 | +1.861 | +27.91 | 3.50 | 82 | +1.131 | +16.97 | 2.34 |
| N1_notes_london / det:retest / SL15 / TP=range / exit:ny_close / side:both | 86 | +0.486 | +7.29 | 1.56 | 68 | +0.689 | +10.33 | 1.83 | 154 | +0.575 | +8.63 | 1.68 |
| N1_notes_london / det:retest / SL15 / TP=range / exit:ny_noon / side:both | 86 | +0.484 | +7.26 | 1.57 | 68 | +0.689 | +10.33 | 1.83 | 154 | +0.574 | +8.62 | 1.68 |
| N1_notes_london / det:retest / SL15 / TP150 / exit:ny_noon / side:HIGH | 45 | +0.468 | +7.02 | 1.58 | 30 | +0.517 | +7.76 | 1.57 | 75 | +0.487 | +7.31 | 1.57 |
| N1_notes_london / det:poke5 / SL20 / TP=range / exit:london_end / side:LOW | 56 | +0.461 | +9.23 | 1.81 | 44 | +0.479 | +9.57 | 1.75 | 100 | +0.469 | +9.38 | 1.78 |
| N1_notes_london / det:retest / SL15 / TP150 / exit:ny_close / side:HIGH | 45 | +0.553 | +8.29 | 1.66 | 30 | +0.446 | +6.69 | 1.49 | 75 | +0.510 | +7.65 | 1.59 |
| N1_notes_london / det:std / SL20 / TP=range / exit:london_end / side:LOW | 60 | +0.433 | +8.66 | 1.78 | 45 | +0.463 | +9.27 | 1.74 | 105 | +0.446 | +8.92 | 1.76 |
| N1_notes_london / det:tight / SL15 / TP150 / exit:ny_close / side:HIGH | 51 | +0.424 | +6.36 | 1.50 | 40 | +0.493 | +7.39 | 1.54 | 91 | +0.454 | +6.82 | 1.52 |

**Featured setting (breadth-qualified):** `N1_notes_london / det:poke5 / SL15 / TP150 / exit:ny_close / side:HIGH`

- Train: n=62, netR +0.444, net pips +6.66, PF 1.52, win rate 8.1%
- Test: n=43, netR +0.380, net pips +5.69, PF 1.41, win rate 9.3%
- Full: n=105, netR +0.418, net pips +6.27, PF 1.47, win rate 8.6%, average risk 15 pips (median 15), total net +658.0 pips
- Months positive (netR): 4/5 -> 2026-08: -1.133, 2026-09: +0.726, 2026-10: +0.249, 2026-11: +0.393, 2026-12: +0.367
- Monthly net pips: 2026-08: -17.00, 2026-09: +10.89, 2026-10: +3.73, 2026-11: +5.90, 2026-12: +5.50
- Pairs positive (netR): 7/9 -> DOW: +1.07R, NSDQ: -0.45R, SP: +1.02R, NIKKEI: +0.44R, DAX: +0.33R, BTCUSD: +0.09R, GBPUSD: +1.51R, GBPJPY: -1.13R, GBPCHF: +1.14R
- Without best pair (GBPUSD): +0.316R / +4.73 pips per trade
- Result mix: TP: n=9 avgNet +148.00 pips (+9.867R); SL: n=82 avgNet -17.00 pips (-1.133R); TIME: n=14 avgNet +51.43 pips (+3.429R)

### A2. N2_notes_ny

Notes 'Type 22 LON/NY': London morning range 03:00-06:00 NY -> vector out -> W/M second leg -> entry at 15m close through the trough/crest; entries 09:00-12:00 NY.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| N2_notes_ny / det:std / SL=ext+5 / TP2R / exit:ny_noon / side:both | 167 / -0.023 / -6.57 / 0.86 | 102 / +0.012 / -12.37 / 0.86 | 269 / -0.010 / -8.77 / 0.86 |
| N2_notes_ny / det:std / SL=ext+5 / TP2R / exit:ny_close / side:both | 167 / -0.078 / -36.39 / 0.60 | 102 / +0.070 / -5.59 / 0.96 | 269 / -0.022 / -24.71 / 0.76 |
| N2_notes_ny / det:std / SL27 / TP50 / exit:ny_noon / side:both | 167 / -0.168 / -4.53 / 0.67 | 102 / -0.318 / -8.59 / 0.49 | 269 / -0.225 / -6.07 / 0.59 |
| N2_notes_ny / det:std / SL40 / TP100 / exit:ny_noon / side:both | 167 / -0.138 / -5.54 / 0.70 | 102 / -0.383 / -15.32 / 0.37 | 269 / -0.231 / -9.25 / 0.55 |

**Sweep:** 2160 settings tested; 2160 with >=20 train and >=10 test trades; positive netR in train: 503; in test: 611; in both: 169; train/test correlation: 0.172.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N2_notes_ny / det:retest / SL60 / TP=range / exit:ny_noon / side:LOW | 41 | +0.255 | +15.31 | 2.00 | 29 | +0.168 | +10.09 | 1.35 | 70 | +0.219 | +13.14 | 1.63 |
| N2_notes_ny / det:retest / SL=ext+10 / TP1R / exit:ny_close / side:LOW | 43 | +0.160 | +16.34 | 1.35 | 33 | +0.210 | +51.97 | 1.81 | 76 | +0.182 | +31.81 | 1.59 |
| N2_notes_ny / det:retest / SL=ext+3 / TP1R / exit:ny_close / side:LOW | 43 | +0.182 | +15.90 | 1.35 | 33 | +0.156 | +48.54 | 1.75 | 76 | +0.171 | +30.07 | 1.56 |
| N2_notes_ny / det:retest / SL=ext+5 / TP1R / exit:ny_close / side:LOW | 43 | +0.183 | +16.17 | 1.35 | 33 | +0.156 | +48.84 | 1.75 | 76 | +0.171 | +30.36 | 1.56 |
| N2_notes_ny / det:retest / SL60 / TP=range / exit:ny_close / side:LOW | 41 | +0.142 | +8.52 | 1.38 | 29 | +0.530 | +31.78 | 2.02 | 70 | +0.303 | +18.15 | 1.69 |
| N2_notes_ny / det:retest / SL=ext+3 / TP=range / exit:ny_noon / side:LOW | 41 | +0.152 | +10.01 | 1.39 | 29 | +0.128 | +55.86 | 3.12 | 70 | +0.142 | +29.01 | 2.12 |
| N2_notes_ny / det:retest / SL=ext+10 / TP=range / exit:ny_noon / side:LOW | 41 | +0.128 | +9.84 | 1.38 | 29 | +0.157 | +56.70 | 3.22 | 70 | +0.140 | +29.25 | 2.14 |
| N2_notes_ny / det:retest / SL=ext+10 / TP1R / exit:ny_noon / side:LOW | 43 | +0.152 | +19.33 | 1.78 | 33 | +0.127 | +26.94 | 1.50 | 76 | +0.141 | +22.63 | 1.60 |
| N2_notes_ny / det:retest / SL=ext+5 / TP=range / exit:ny_noon / side:LOW | 41 | +0.144 | +9.96 | 1.39 | 29 | +0.124 | +55.59 | 3.08 | 70 | +0.136 | +28.86 | 2.10 |
| N2_notes_ny / det:tight / SL=ext+10 / TP1R / exit:ny_noon / side:LOW | 62 | +0.111 | +10.24 | 1.23 | 40 | +0.113 | -37.33 | 0.68 | 102 | +0.112 | -8.41 | 0.88 |

**Featured setting (breadth-qualified):** `N2_notes_ny / det:retest / SL=ext+10 / TP1R / exit:ny_close / side:LOW`

- Train: n=43, netR +0.160, net pips +16.34, PF 1.35, win rate 20.9%
- Test: n=33, netR +0.210, net pips +51.97, PF 1.81, win rate 36.4%
- Full: n=76, netR +0.182, net pips +31.81, PF 1.59, win rate 27.6%, average risk 264 pips (median 140), total net +2417.6 pips
- Months positive (netR): 5/5 -> 2026-08: +0.131, 2026-09: +0.280, 2026-10: +0.094, 2026-11: +0.195, 2026-12: +0.242
- Monthly net pips: 2026-08: +52.97, 2026-09: +52.85, 2026-10: -29.85, 2026-11: +40.44, 2026-12: +75.04
- Pairs positive (netR): 9/9 -> DOW: +0.09R, NSDQ: +0.05R, SP: +0.29R, NIKKEI: +0.56R, DAX: +0.34R, BTCUSD: +0.19R, GBPUSD: +0.04R, GBPJPY: +0.10R, GBPCHF: +0.06R
- Without best pair (NIKKEI): +0.144R / +15.89 pips per trade
- Result mix: TP: n=21 avgNet +223.86 pips (+0.979R); SL: n=9 avgNet -295.83 pips (-1.017R); TIME: n=46 avgNet +8.24 pips (+0.053R)

### B1. J1_ict_judas_london

ICT Judas strict rule (New York time, DST aware): Asian range 20:00-00:00 NY; first sweep in 00:00-05:00 NY; close back inside within 1 hour; close through midnight open -> entry; one setup per day.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| J1_ict_judas_london / SL27 / TP50 / exit:utc_day / side:both | 148 / -0.330 / -8.90 / 0.55 | 90 / -0.197 / -5.33 / 0.71 | 238 / -0.280 / -7.55 / 0.61 |
| J1_ict_judas_london / SL40 / TP100 / exit:utc_day / side:both | 148 / -0.246 / -9.84 / 0.64 | 90 / -0.148 / -5.93 / 0.77 | 238 / -0.209 / -8.36 / 0.69 |
| J1_ict_judas_london / SL=ext+5 / TP2R / exit:utc_day / side:both | 148 / -0.157 / +26.30 / 1.47 | 90 / -0.289 / -3.16 / 0.96 | 238 / -0.207 / +15.16 / 1.24 |
| J1_ict_judas_london / SL=ext+5 / TP=range / exit:utc_day / side:both | 136 / -0.283 / -12.16 / 0.79 | 86 / -0.233 / -10.49 / 0.86 | 222 / -0.263 / -11.51 / 0.82 |

**Sweep:** 270 settings tested; 270 with >=20 train and >=10 test trades; positive netR in train: 4; in test: 49; in both: 0; train/test correlation: 0.237.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| (none: no setting was positive in both train and test) | | | | | | | | | | | | |

**Featured setting (NO robust setting exists (no row is positive in both train and test); best row by weaker half shown for information only):** `J1_ict_judas_london / SL=ext+10 / TP1R / exit:utc_day / side:HIGH`

- Train: n=68, netR -0.086, net pips +7.25, PF 1.15, win rate 48.5%
- Test: n=39, netR -0.092, net pips -6.95, PF 0.87, win rate 48.7%
- Full: n=107, netR -0.088, net pips +2.07, PF 1.04, win rate 48.6%, average risk 104 pips (median 34), total net +221.6 pips
- Months positive (netR): 1/5 -> 2026-08: -0.274, 2026-09: -0.012, 2026-10: -0.122, 2026-11: +0.145, 2026-12: -0.433
- Monthly net pips: 2026-08: -18.56, 2026-09: +37.25, 2026-10: -14.55, 2026-11: +3.80, 2026-12: -22.41
- Pairs positive (netR): 5/9 -> DOW: -0.12R, NSDQ: +0.17R, SP: +0.01R, NIKKEI: +0.24R, DAX: +0.01R, BTCUSD: -0.24R, GBPUSD: -0.26R, GBPJPY: -0.83R, GBPCHF: +0.21R
- Without best pair (NIKKEI): -0.115R / -3.09 pips per trade
- Result mix: TP: n=52 avgNet +108.70 pips (+0.935R); SL: n=54 avgNet -100.43 pips (-1.069R); TIME: n=1 avgNet -8.00 pips (-0.312R)

### B2. J2_london_judas_mss

ICT Judas London: Asian range 00:00-07:00 UTC; sweep of high/low in 07:00-10:00 UTC; later close beyond the sweep candle's opposite extreme -> entry; one per side per day.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| J2_london_judas_mss / SL27 / TP50 / exit:utc_day / side:both | 186 / -0.139 / -3.76 / 0.79 | 112 / -0.108 / -2.90 / 0.83 | 298 / -0.127 / -3.43 / 0.81 |
| J2_london_judas_mss / SL40 / TP100 / exit:utc_day / side:both | 186 / -0.107 / -4.27 / 0.83 | 112 / -0.070 / -2.79 / 0.89 | 298 / -0.093 / -3.72 / 0.85 |
| J2_london_judas_mss / SL=ext+5 / TP2R / exit:utc_day / side:both | 186 / -0.195 / -12.09 / 0.82 | 112 / -0.020 / +0.05 / 1.00 | 298 / -0.129 / -7.52 / 0.89 |
| J2_london_judas_mss / SL=ext+5 / TP=range / exit:utc_day / side:both | 177 / -0.175 / -15.00 / 0.74 | 106 / -0.178 / -22.62 / 0.71 | 283 / -0.176 / -17.85 / 0.73 |

**Sweep:** 270 settings tested; 270 with >=20 train and >=10 test trades; positive netR in train: 10; in test: 52; in both: 6; train/test correlation: 0.384.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J2_london_judas_mss / SL27 / TP100 / exit:utc_day / side:HIGH | 94 | +0.069 | +1.87 | 1.10 | 59 | +0.135 | +3.64 | 1.20 | 153 | +0.095 | +2.55 | 1.14 |
| J2_london_judas_mss / SL27 / TP50 / exit:utc_day / side:HIGH | 94 | +0.104 | +2.81 | 1.19 | 59 | +0.058 | +1.57 | 1.10 | 153 | +0.086 | +2.33 | 1.15 |
| J2_london_judas_mss / SL27 / TP2R / exit:utc_day / side:HIGH | 94 | +0.083 | +2.24 | 1.14 | 59 | +0.052 | +1.41 | 1.09 | 153 | +0.071 | +1.92 | 1.12 |
| J2_london_judas_mss / SL27 / TP3R / exit:utc_day / side:HIGH | 94 | +0.127 | +3.43 | 1.20 | 59 | +0.030 | +0.81 | 1.05 | 153 | +0.090 | +2.42 | 1.14 |
| J2_london_judas_mss / SL27 / TP1.5R / exit:utc_day / side:HIGH | 94 | +0.020 | +0.53 | 1.04 | 59 | +0.059 | +1.59 | 1.11 | 153 | +0.035 | +0.94 | 1.06 |
| J2_london_judas_mss / SL27 / TP150 / exit:utc_day / side:HIGH | 94 | +0.002 | +0.06 | 1.00 | 59 | +0.237 | +6.39 | 1.36 | 153 | +0.093 | +2.50 | 1.13 |

**Featured setting (best robust by net R, NOT breadth-qualified):** `J2_london_judas_mss / SL27 / TP100 / exit:utc_day / side:HIGH`

- Train: n=94, netR +0.069, net pips +1.87, PF 1.10, win rate 19.1%
- Test: n=59, netR +0.135, net pips +3.64, PF 1.20, win rate 16.9%
- Full: n=153, netR +0.095, net pips +2.55, PF 1.14, win rate 18.3%, average risk 27 pips (median 27), total net +390.4 pips
- Months positive (netR): 3/5 -> 2026-08: -0.203, 2026-09: +0.403, 2026-10: -0.371, 2026-11: +0.039, 2026-12: +0.296
- Monthly net pips: 2026-08: -5.48, 2026-09: +10.89, 2026-10: -10.03, 2026-11: +1.04, 2026-12: +8.00
- Pairs positive (netR): 5/9 -> DOW: +0.15R, NSDQ: +0.37R, SP: -0.27R, NIKKEI: -0.60R, DAX: -0.13R, BTCUSD: +0.10R, GBPUSD: +0.74R, GBPJPY: +0.40R, GBPCHF: -0.14R
- Without best pair (GBPUSD): +0.029R / +0.78 pips per trade
- Result mix: TP: n=28 avgNet +98.00 pips (+3.630R); SL: n=94 avgNet -29.00 pips (-1.074R); TIME: n=31 avgNet +12.01 pips (+0.445R)

### B3. J3_london_judas_reject

ICT Judas London simple: sweep of Asian high/low and close back inside in 07:00-10:00 UTC -> entry at that close; one per side per day.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| J3_london_judas_reject / SL27 / TP50 / exit:utc_day / side:both | 348 / -0.204 / -5.51 / 0.69 | 233 / -0.125 / -3.38 / 0.81 | 581 / -0.172 / -4.66 / 0.74 |
| J3_london_judas_reject / SL40 / TP100 / exit:utc_day / side:both | 348 / -0.110 / -4.40 / 0.82 | 233 / -0.004 / -0.17 / 0.99 | 581 / -0.068 / -2.70 / 0.89 |
| J3_london_judas_reject / SL=ext+5 / TP2R / exit:utc_day / side:both | 348 / -0.189 / -2.58 / 0.92 | 233 / -0.250 / -24.68 / 0.52 | 581 / -0.214 / -11.44 / 0.72 |
| J3_london_judas_reject / SL=ext+5 / TP=range / exit:utc_day / side:both | 345 / -0.219 / -10.13 / 0.73 | 233 / -0.242 / -25.27 / 0.55 | 578 / -0.228 / -16.23 / 0.64 |

**Sweep:** 270 settings tested; 270 with >=20 train and >=10 test trades; positive netR in train: 10; in test: 35; in both: 8; train/test correlation: 0.729.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J3_london_judas_reject / SL40 / TP3R / exit:utc_day / side:HIGH | 175 | +0.068 | +2.72 | 1.12 | 130 | +0.045 | +1.79 | 1.07 | 305 | +0.058 | +2.33 | 1.10 |
| J3_london_judas_reject / SL=ext+5 / TP75 / exit:utc_day / side:HIGH | 175 | +0.050 | -4.03 | 0.85 | 130 | +0.035 | -7.23 | 0.76 | 305 | +0.044 | -5.39 | 0.80 |
| J3_london_judas_reject / SL27 / TP100 / exit:utc_day / side:HIGH | 175 | +0.027 | +0.74 | 1.04 | 130 | +0.058 | +1.56 | 1.08 | 305 | +0.040 | +1.09 | 1.06 |
| J3_london_judas_reject / SL=ext+10 / TP100 / exit:utc_day / side:HIGH | 175 | +0.027 | -3.26 | 0.89 | 130 | +0.044 | -9.90 | 0.73 | 305 | +0.034 | -6.09 | 0.82 |
| J3_london_judas_reject / SL15 / TP100 / exit:utc_day / side:HIGH | 175 | +0.023 | +0.35 | 1.03 | 130 | +0.064 | +0.97 | 1.07 | 305 | +0.041 | +0.61 | 1.05 |
| J3_london_judas_reject / SL=ext+10 / TP75 / exit:utc_day / side:HIGH | 175 | +0.021 | -4.15 | 0.85 | 130 | +0.055 | -6.06 | 0.81 | 305 | +0.035 | -4.96 | 0.83 |
| J3_london_judas_reject / SL40 / TP100 / exit:utc_day / side:HIGH | 175 | +0.008 | +0.32 | 1.01 | 130 | +0.064 | +2.58 | 1.11 | 305 | +0.032 | +1.28 | 1.06 |
| J3_london_judas_reject / SL27 / TP75 / exit:utc_day / side:HIGH | 175 | +0.006 | +0.17 | 1.01 | 130 | +0.008 | +0.21 | 1.01 | 305 | +0.007 | +0.19 | 1.01 |

**Featured setting (best robust by net R, NOT breadth-qualified):** `J3_london_judas_reject / SL40 / TP3R / exit:utc_day / side:HIGH`

- Train: n=175, netR +0.068, net pips +2.72, PF 1.12, win rate 20.0%
- Test: n=130, netR +0.045, net pips +1.79, PF 1.07, win rate 16.9%
- Full: n=305, netR +0.058, net pips +2.33, PF 1.10, win rate 18.7%, average risk 40 pips (median 40), total net +709.2 pips
- Months positive (netR): 3/5 -> 2026-08: +0.645, 2026-09: +0.201, 2026-10: -0.264, 2026-11: +0.126, 2026-12: -0.074
- Monthly net pips: 2026-08: +25.80, 2026-09: +8.02, 2026-10: -10.55, 2026-11: +5.06, 2026-12: -2.95
- Pairs positive (netR): 7/9 -> DOW: +0.08R, NSDQ: +0.38R, SP: +0.04R, NIKKEI: -0.25R, DAX: -0.25R, BTCUSD: +0.12R, GBPUSD: +0.12R, GBPJPY: +0.18R, GBPCHF: +0.11R
- Without best pair (NSDQ): +0.026R / +1.03 pips per trade
- Result mix: TP: n=57 avgNet +118.00 pips (+2.950R); SL: n=163 avgNet -42.00 pips (-1.050R); TIME: n=85 avgNet +9.76 pips (+0.244R)

### B4. J4_ny_judas_mss

ICT Judas NY: London morning range 07:00-12:00 UTC; sweep in 12:00-15:00 UTC; later close beyond the sweep candle's opposite extreme -> entry; one per side per day.

**Baselines (before optimization)**

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| J4_ny_judas_mss / SL27 / TP50 / exit:utc_day / side:both | 225 / -0.246 / -6.65 / 0.61 | 143 / -0.174 / -4.69 / 0.74 | 368 / -0.218 / -5.89 / 0.66 |
| J4_ny_judas_mss / SL40 / TP100 / exit:utc_day / side:both | 225 / -0.112 / -4.49 / 0.80 | 143 / -0.187 / -7.49 / 0.71 | 368 / -0.141 / -5.66 / 0.76 |
| J4_ny_judas_mss / SL=ext+5 / TP2R / exit:utc_day / side:both | 225 / -0.122 / -17.80 / 0.74 | 143 / -0.141 / -49.37 / 0.60 | 368 / -0.129 / -30.07 / 0.67 |
| J4_ny_judas_mss / SL=ext+5 / TP=range / exit:utc_day / side:both | 198 / -0.138 / -22.44 / 0.64 | 121 / -0.192 / -49.51 / 0.50 | 319 / -0.158 / -32.71 / 0.57 |

**Sweep:** 270 settings tested; 270 with >=20 train and >=10 test trades; positive netR in train: 1; in test: 36; in both: 0; train/test correlation: 0.6.

**Top robust settings (both train and test positive, sorted by the weaker half)**

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| (none: no setting was positive in both train and test) | | | | | | | | | | | | |

**Featured setting (NO robust setting exists (no row is positive in both train and test); best row by weaker half shown for information only):** `J4_ny_judas_mss / SL=ext+5 / TP30 / exit:utc_day / side:HIGH`

- Train: n=113, netR -0.023, net pips +0.32, PF 1.02, win rate 54.9%
- Test: n=73, netR +0.033, net pips +3.04, PF 1.19, win rate 64.4%
- Full: n=186, netR -0.001, net pips +1.39, PF 1.09, win rate 58.6%, average risk 156 pips (median 63), total net +257.9 pips
- Months positive (netR): 2/5 -> 2026-08: -0.022, 2026-09: +0.049, 2026-10: -0.088, 2026-11: +0.172, 2026-12: -0.145
- Monthly net pips: 2026-08: +10.94, 2026-09: -5.17, 2026-10: +2.59, 2026-11: +5.16, 2026-12: +0.32
- Pairs positive (netR): 6/9 -> DOW: +0.06R, NSDQ: -0.00R, SP: -0.60R, NIKKEI: +0.00R, DAX: +0.02R, BTCUSD: +0.01R, GBPUSD: +0.41R, GBPJPY: -0.00R, GBPCHF: +0.04R
- Without best pair (GBPUSD): -0.062R / -0.26 pips per trade
- Result mix: TP: n=109 avgNet +28.00 pips (+0.402R); SL: n=45 avgNet -63.16 pips (-1.078R); TIME: n=32 avgNet +1.51 pips (+0.139R)

## 2. Notes and limits

- These are rule approximations of discretionary notes. Small changes in the coded cutoffs (box time, leg gap, poke, retest condition) change the trades.
- The parameter sweep tests thousands of settings on the same 18 weeks. Even with a train/test split, the best rows can be luck; train/test correlation and breadth (pairs, months, without best pair) are shown to judge this. Treat featured settings as candidates for forward testing only.
- Net R assumes position size is set so that the stop distance equals the same risk per trade. Pips are the desk convention: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
- Costs beyond the 2-pip line (slippage, spread widening, gaps, swap) are not modeled. Entries are at the 15m close of the confirmation candle. A fixed 15-pip stop (N1 featured) is tight on index and BTC CFDs where the spread and slippage can be several points, so the real cost there is likely higher than 2 pips.
- Net R and net pips per trade assume the risk per trade is equalized across pairs (stop distance = same money risk). With fixed lot sizes, large-stop pairs (indices, BTC) dominate the pip result; for N2 the monthly pip result can differ from the monthly net R sign.
- Research only, not financial advice. The sole trader decides every trade.
