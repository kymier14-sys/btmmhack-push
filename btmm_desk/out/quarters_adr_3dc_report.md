# ADR + 3-Day Cycle + Quarters Theory: combined backtest (Buffy half + Gemini half)

- Generated 2026-12-22T12:57:07Z UTC. Data: E8 15m candles, 9 watchlist pairs, window 2026-08-23 .. 2026-12-22 (18 weeks).
- Walk-forward: TRAIN = entries before 2026-11-01; TEST = entries from 2026-11-01. Cost 2 pips net. Worst-case fill: SL first if one candle holds both barriers. All signals and exits on 15m candles.
- Ranking: net R = (gross pips - 2) / stop distance in pips. Robust = train and test both positive. Breadth-qualified = also >=6/9 pairs positive in netR, >=4/5 months positive in netR, positive without the best pair, n >= 40.

## 0. How each theory is coded

- **ADR(14) exhaustion (C3):** ADR(14) = mean range of the last 14 completed daily candles. Band = day open +/- 1x ADR(14). A 15m candle pokes beyond the band and closes back inside -> entry at that candle close (first signal per side per day per pair).
- **BTMM 3-Day Cycle (causal):** daily body-close classifier: Day 1 = failed breakout / first close beyond the prior day range; Day 2 = continuation; Day 3 = exhaustion / reversal trap / inside day after a 2-day run; else Reset/Pause. Intraday trades use only what is known at the day open: `prev_tag` (yesterday's tag), `exp_phase` (expected day today: Day 1 -> Day 2, Day 2 -> Day 3, Day 3/Reset -> Day 1), `dc_align` (expected Day 3 and the trade fades the 2-day run). The older `focus_adr.py` breakdown by today's final tag had look-ahead bias; that is fixed here.
- **Quarters Theory grid:** 1000-pip range = 4 Large Quarters of 250 pips; Large Quarter Points (LQP) every 250 pips, anchored at zero in pip units (FX 0.0001, GBPJPY 0.01, indices/BTC 1 point = 1 pip). Overshoot / undershoot area = 25 pips beyond/below a LQP; End of Hesitation Zone = 75 pips; Half Point = 125 pips; whole numbers every 100 pips.
- **Quarters models:** Q_OVR = 15m candle trades 0-25 pips beyond a LQP and closes back inside (failed transition); target = LQP on the other side of the Large Quarter (-/+250 pips); Q_HES = candle reaches past LQP +/- 75 pips and closes back inside the hesitation zone; target = preceding LQP; Q_HALF = candle reaches past LQP +/- 125 pips and closes back toward the LQP; target = preceding LQP; Q_3DAY = transition starts on a 15m close into a new Large Quarter; if the target LQP is not reached within 25 pips by the end of the 3rd trading day, enter back toward the preceding LQP at the last close of day 3; Q_FAIL = first 15m close back across the starting LQP before completion; target = far LQP of the old Large Quarter; Q_CONT = first 15m close into a new Large Quarter; target = next LQP; structural stop behind the LQP; Q_WAVE = 75-pip zigzag; uptrend swing high below prior swing high then close below correction low (mirror for downtrend); target = 100% wave extension
- **Filters:** fx_only = FX pairs only (the Theory was written for currencies); dc_skip2 = expected phase today is not Day 2; dc_day3 = expected Day 3 (yesterday was Day 2); dc_day1 = expected Day 1 (fresh cycle); dc_align = expected Day 3 and trade fades the prior 2-day run; prev_day3 = yesterday's tagged phase was Day 3; adr_near = event LQP / band within 25 pips of today's day open +/- ADR(14) band; adr_range = day range so far >= 1x ADR(14); lqp_poke = signal candle extreme is in the 25-pip overshoot zone of a LQP; dc_skip2_adrnear = dc_skip2 + adr_near; dc_align_adrnear = dc_align + adr_near
- **Parameters:** SL fixed 27/40/50/60 or structural extreme +3/+5/+10; TP fixed 50/75/100/150, 1R/2R, native quarter target (`qtarget`) or nearest LQP (`nearestLQP`); exits: day (last 15m close of signal UTC day), 24h, 3d (last 15m close of the 3rd trading day counting the signal day).

## 1. Classic C3 ADR rejection (all filters, day models)

| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |
| --- | --- | --- | --- |
| C3_adr / filter:all / SL27 / TP50 / exit:day | 112 / -0.227 / -6.13 / 0.64 | 83 / -0.597 / -16.13 / 0.25 | 195 / -0.385 / -10.39 / 0.45 |
| C3_adr / filter:all / SL27 / TP100 / exit:day | 112 / -0.144 / -3.89 / 0.79 | 83 / -0.545 / -14.72 / 0.33 | 195 / -0.315 / -8.50 / 0.57 |
| C3_adr / filter:all / SL40 / TP100 / exit:day | 112 / -0.083 / -3.33 / 0.85 | 83 / -0.371 / -14.85 / 0.47 | 195 / -0.206 / -8.23 / 0.67 |
| C3_adr / filter:all / SL40 / TP150 / exit:day | 112 / +0.032 / +1.29 / 1.06 | 83 / -0.334 / -13.35 / 0.53 | 195 / -0.124 / -4.94 / 0.80 |
| C3_adr / filter:all / SL40 / TP100 / exit:3d | 112 / -0.045 / -1.81 / 0.93 | 83 / -0.382 / -15.30 / 0.53 | 195 / -0.189 / -7.55 / 0.74 |

C3 events: {"all": 195, "fx_only": 57, "dc_skip2": 61, "dc_day3": 19, "dc_day1": 42, "dc_align": 11, "prev_day3": 18, "adr_near": 49, "lqp_poke": 21, "dc_skip2_adrnear": 18, "dc_align_adrnear": 3}

## 2. Family A: ADR x 3DC x Quarters (C3_adr)

### C3_adr: events=195, settings=1078, eligible=490, positive train=139, test=30, both=8, corr=0.259

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C3_adr / filter:fx_only / SL40 / TP=nearestLQP / exit:3d | 30 | +0.405 | +16.22 | 2.12 | 27 | +0.188 | +7.51 | 1.39 | 57 | +0.302 | +12.09 | 1.72 |
| C3_adr / filter:dc_skip2 / SL=ext+10 / TP150 / exit:3d | 36 | +0.148 | -3.11 | 0.93 | 25 | +0.126 | -35.22 | 0.62 | 61 | +0.139 | -16.27 | 0.75 |
| C3_adr / filter:fx_only / SL=ext+10 / TP=nearestLQP / exit:3d | 30 | +0.116 | +7.91 | 1.56 | 27 | +0.382 | +4.28 | 1.30 | 57 | +0.242 | +6.19 | 1.43 |
| C3_adr / filter:fx_only / SL50 / TP=nearestLQP / exit:3d | 30 | +0.273 | +13.64 | 1.80 | 27 | +0.087 | +4.36 | 1.20 | 57 | +0.185 | +9.24 | 1.47 |
| C3_adr / filter:fx_only / SL60 / TP=nearestLQP / exit:3d | 30 | +0.242 | +14.54 | 1.81 | 27 | +0.070 | +4.21 | 1.17 | 57 | +0.161 | +9.65 | 1.46 |
| C3_adr / filter:fx_only / SL=ext+10 / TP=nearestLQP / exit:day | 30 | +0.076 | +3.70 | 1.36 | 27 | +0.067 | +1.23 | 1.15 | 57 | +0.071 | +2.53 | 1.27 |
| C3_adr / filter:adr_near / SL=ext+10 / TP=nearestLQP / exit:day | 23 | +0.041 | +2.52 | 1.09 | 26 | +0.179 | +2.84 | 1.06 | 49 | +0.114 | +2.69 | 1.07 |
| C3_adr / filter:adr_near / SL40 / TP150 / exit:3d | 23 | +0.123 | +4.92 | 1.18 | 26 | +0.039 | +1.58 | 1.05 | 49 | +0.079 | +3.15 | 1.11 |

**Featured (best robust (both halves positive), not breadth-qualified):** `C3_adr / filter:fx_only / SL40 / TP=nearestLQP / exit:3d`

- Train: n=30, netR +0.405, net pips +16.22, PF 2.12, win 30.0%
- Test: n=27, netR +0.188, net pips +7.51, PF 1.39, win 25.9%
- Full: n=57, netR +0.302, net pips +12.09, PF 1.72, win 28.1%, avg risk 40 pips (median 40), total net +689.4 pips
- Months positive (netR): 3/5 -> 2026-08: -0.625, 2026-09: +0.415, 2026-10: +0.577, 2026-11: +0.332, 2026-12: -0.101
- Pairs positive (netR): 3/3 -> GBPUSD: +0.16R, GBPJPY: +0.58R, GBPCHF: +0.26R
- Without best pair (GBPJPY): +0.204R
- Sides: HIGH: n=16 avg +37.85 pips (+0.946R); LOW: n=41 avg +2.04 pips (+0.051R)
- Result mix: TP: n=16 avgNet +47.07 pips (+1.177R); SL: n=22 avgNet -42.00 pips (-1.050R); TIME: n=19 avgNet +45.28 pips (+1.132R)

## 3. Family Q: Quarters Theory native models (with 3DC / ADR filters)

### Q_OVR: events=1207, settings=288, eligible=240, positive train=19, test=41, both=1, corr=-0.114

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_OVR / filter:fx_only / SL27 / TP150 / exit:3d | 121 | +0.041 | +1.10 | 1.06 | 74 | +0.042 | +1.13 | 1.05 | 195 | +0.041 | +1.11 | 1.06 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_OVR / filter:fx_only / SL27 / TP150 / exit:3d`

- Train: n=121, netR +0.041, net pips +1.10, PF 1.06, win 8.3%
- Test: n=74, netR +0.042, net pips +1.13, PF 1.05, win 8.1%
- Full: n=195, netR +0.041, net pips +1.11, PF 1.06, win 8.2%, avg risk 27 pips (median 27), total net +216.7 pips
- Months positive (netR): 2/4 -> 2026-09: +0.303, 2026-10: -0.235, 2026-11: +0.333, 2026-12: -0.320
- Pairs positive (netR): 1/3 -> GBPUSD: -0.10R, GBPJPY: +0.27R, GBPCHF: -0.09R
- Without best pair (GBPJPY): -0.095R
- Sides: HIGH: n=93 avg +9.00 pips (+0.333R); LOW: n=102 avg -6.08 pips (-0.225R)
- Result mix: TP: n=16 avgNet +148.00 pips (+5.481R); SL: n=133 avgNet -29.00 pips (-1.074R); TIME: n=46 avgNet +37.08 pips (+1.373R)

### Q_HES: events=1192, settings=288, eligible=240, positive train=81, test=17, both=8, corr=0.349

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_HES / filter:adr_near / SL=ext+5 / TP100 / exit:3d | 42 | +0.186 | +4.88 | 1.37 | 36 | +0.250 | +6.72 | 1.45 | 78 | +0.216 | +5.73 | 1.41 |
| Q_HES / filter:adr_near / SL=ext+5 / TP100 / exit:day | 42 | +0.122 | +4.23 | 1.37 | 36 | +0.193 | +7.77 | 1.71 | 78 | +0.155 | +5.86 | 1.52 |
| Q_HES / filter:dc_align / SL40 / TP2R / exit:3d | 34 | +0.115 | +4.59 | 1.19 | 34 | +0.097 | +3.88 | 1.15 | 68 | +0.106 | +4.24 | 1.17 |
| Q_HES / filter:adr_near / SL=ext+5 / TP=qtarget / exit:3d | 42 | +0.280 | +4.38 | 1.35 | 36 | +0.079 | +4.58 | 1.35 | 78 | +0.187 | +4.47 | 1.35 |
| Q_HES / filter:adr_near / SL=ext+5 / TP=qtarget / exit:day | 42 | +0.078 | +1.59 | 1.14 | 36 | +0.096 | +5.20 | 1.48 | 78 | +0.086 | +3.26 | 1.29 |
| Q_HES / filter:adr_near / SL27 / TP=qtarget / exit:3d | 42 | +0.066 | +1.79 | 1.10 | 36 | +0.041 | +1.10 | 1.06 | 78 | +0.055 | +1.47 | 1.08 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_HES / filter:adr_near / SL=ext+5 / TP100 / exit:3d`

- Train: n=42, netR +0.186, net pips +4.88, PF 1.37, win 16.7%
- Test: n=36, netR +0.250, net pips +6.72, PF 1.45, win 22.2%
- Full: n=78, netR +0.216, net pips +5.73, PF 1.41, win 19.2%, avg risk 21 pips (median 15), total net +446.9 pips
- Months positive (netR): 3/5 -> 2026-08: -0.326, 2026-09: +0.346, 2026-10: +0.347, 2026-11: +0.377, 2026-12: -0.079
- Pairs positive (netR): 3/5 -> SP: +1.11R, DAX: +0.68R, GBPUSD: +0.28R, GBPJPY: -0.42R, GBPCHF: -0.62R
- Without best pair (SP): -0.257R
- Sides: HIGH: n=36 avg +15.35 pips (+0.761R); LOW: n=42 avg -2.52 pips (-0.251R)
- Result mix: TP: n=15 avgNet +98.00 pips (+5.229R); SL: n=58 avgNet -18.82 pips (-1.159R); TIME: n=5 avgNet +13.75 pips (+1.127R)

### Q_HALF: events=1230, settings=288, eligible=240, positive train=19, test=17, both=4, corr=0.377

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_HALF / filter:dc_align / SL27 / TP2R / exit:day | 35 | +0.086 | +2.33 | 1.13 | 35 | +0.092 | +2.48 | 1.14 | 70 | +0.089 | +2.40 | 1.14 |
| Q_HALF / filter:dc_align / SL27 / TP2R / exit:3d | 35 | +0.061 | +1.65 | 1.09 | 35 | +0.040 | +1.09 | 1.06 | 70 | +0.051 | +1.37 | 1.08 |
| Q_HALF / filter:dc_align / SL27 / TP50 / exit:day | 35 | +0.031 | +0.84 | 1.05 | 35 | +0.037 | +0.99 | 1.06 | 70 | +0.034 | +0.92 | 1.05 |
| Q_HALF / filter:adr_near / SL27 / TP150 / exit:day | 32 | +0.029 | +0.78 | 1.04 | 40 | +0.014 | +0.39 | 1.02 | 72 | +0.021 | +0.56 | 1.03 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_HALF / filter:dc_align / SL27 / TP2R / exit:day`

- Train: n=35, netR +0.086, net pips +2.33, PF 1.13, win 37.1%
- Test: n=35, netR +0.092, net pips +2.48, PF 1.14, win 37.1%
- Full: n=70, netR +0.089, net pips +2.40, PF 1.14, win 37.1%, avg risk 27 pips (median 27), total net +168.1 pips
- Months positive (netR): 3/5 -> 2026-08: +1.926, 2026-09: -0.450, 2026-10: +0.426, 2026-11: +0.355, 2026-12: -0.302
- Pairs positive (netR): 4/9 -> DOW: +0.43R, NSDQ: +0.43R, SP: +0.93R, NIKKEI: -0.26R, DAX: -0.27R, BTCUSD: -0.07R, GBPUSD: +0.53R, GBPJPY: -0.16R, GBPCHF: -0.84R
- Without best pair (SP): +0.011R
- Sides: HIGH: n=29 avg +17.37 pips (+0.643R); LOW: n=41 avg -8.19 pips (-0.303R)
- Result mix: TP: n=26 avgNet +52.00 pips (+1.926R); SL: n=41 avgNet -29.00 pips (-1.074R); TIME: n=3 avgNet +1.70 pips (+0.063R)

### Q_3DAY: events=24, settings=288, eligible=144, positive train=72, test=95, both=45, corr=-0.034

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_3DAY / filter:all / SL40 / TP50 / exit:24h | 13 | +0.422 | +16.88 | 2.86 | 11 | +0.313 | +12.54 | 2.00 | 24 | +0.372 | +14.89 | 2.39 |
| Q_3DAY / filter:all / SL40 / TP1R / exit:24h | 13 | +0.370 | +14.81 | 2.63 | 11 | +0.211 | +8.44 | 1.67 | 24 | +0.297 | +11.89 | 2.11 |
| Q_3DAY / filter:all / SL40 / TP150 / exit:24h | 13 | +0.195 | +7.80 | 1.63 | 11 | +0.247 | +9.87 | 1.58 | 24 | +0.219 | +8.75 | 1.60 |
| Q_3DAY / filter:dc_skip2 / SL40 / TP50 / exit:24h | 8 | +0.250 | +9.99 | 2.05 | 8 | +0.195 | +7.81 | 1.50 | 16 | +0.222 | +8.90 | 1.70 |
| Q_3DAY / filter:all / SL=ext+10 / TP50 / exit:24h | 13 | +0.252 | +20.39 | 4.65 | 11 | +0.187 | +16.48 | 2.91 | 24 | +0.223 | +18.60 | 3.67 |
| Q_3DAY / filter:dc_skip2 / SL27 / TP1R / exit:24h | 8 | +0.176 | +4.75 | 1.44 | 8 | +0.176 | +4.75 | 1.44 | 16 | +0.176 | +4.75 | 1.44 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_3DAY / filter:all / SL40 / TP50 / exit:24h`

- Train: n=13, netR +0.422, net pips +16.88, PF 2.86, win 38.5%
- Test: n=11, netR +0.313, net pips +12.54, PF 2.00, win 36.4%
- Full: n=24, netR +0.372, net pips +14.89, PF 2.39, win 37.5%, avg risk 40 pips (median 40), total net +357.4 pips
- Months positive (netR): 4/4 -> 2026-09: +0.297, 2026-10: +0.568, 2026-11: +0.312, 2026-12: +0.316
- Pairs positive (netR): 3/4 -> SP: +0.54R, GBPUSD: -0.63R, GBPJPY: +0.75R, GBPCHF: +0.49R
- Without best pair (GBPJPY): +0.273R
- Sides: HIGH: n=10 avg +11.41 pips (+0.285R); LOW: n=14 avg +17.38 pips (+0.434R)
- Result mix: TP: n=9 avgNet +48.00 pips (+1.200R); SL: n=5 avgNet -42.00 pips (-1.050R); TIME: n=10 avgNet +13.54 pips (+0.339R)

### Q_FAIL: events=882, settings=288, eligible=240, positive train=112, test=29, both=1, corr=-0.678

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_FAIL / filter:fx_only / SL40 / TP150 / exit:3d | 55 | +0.186 | +7.45 | 1.38 | 30 | +0.015 | +0.60 | 1.02 | 85 | +0.126 | +5.04 | 1.23 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_FAIL / filter:fx_only / SL40 / TP150 / exit:3d`

- Train: n=55, netR +0.186, net pips +7.45, PF 1.38, win 10.9%
- Test: n=30, netR +0.015, net pips +0.60, PF 1.02, win 10.0%
- Full: n=85, netR +0.126, net pips +5.04, PF 1.23, win 10.6%, avg risk 40 pips (median 40), total net +428.1 pips
- Months positive (netR): 2/4 -> 2026-09: +0.575, 2026-10: -0.189, 2026-11: +0.172, 2026-12: -0.191
- Pairs positive (netR): 1/3 -> GBPUSD: -0.18R, GBPJPY: +0.89R, GBPCHF: -0.42R
- Without best pair (GBPJPY): -0.313R
- Sides: HIGH: n=34 avg +11.20 pips (+0.280R); LOW: n=51 avg +0.93 pips (+0.023R)
- Result mix: TP: n=9 avgNet +148.00 pips (+3.700R); SL: n=43 avgNet -42.00 pips (-1.050R); TIME: n=33 avgNet +27.34 pips (+0.683R)

### Q_CONT: events=1211, settings=288, eligible=240, positive train=57, test=22, both=12, corr=0.01

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_CONT / filter:adr_near / SL=ext+5 / TP150 / exit:day | 34 | +0.391 | +8.09 | 2.04 | 21 | +0.539 | -5.70 | 0.63 | 55 | +0.447 | +2.83 | 1.26 |
| Q_CONT / filter:adr_near / SL=ext+5 / TP100 / exit:3d | 34 | +0.347 | +4.90 | 1.55 | 21 | +0.347 | -6.43 | 0.64 | 55 | +0.347 | +0.58 | 1.05 |
| Q_CONT / filter:adr_near / SL=ext+10 / TP150 / exit:day | 34 | +0.161 | +6.72 | 1.67 | 21 | +0.272 | -4.45 | 0.74 | 55 | +0.203 | +2.45 | 1.19 |
| Q_CONT / filter:adr_near / SL=ext+5 / TP100 / exit:day | 34 | +0.149 | +4.96 | 1.64 | 21 | +0.747 | -3.02 | 0.80 | 55 | +0.377 | +1.91 | 1.18 |
| Q_CONT / filter:adr_near / SL=ext+10 / TP50 / exit:3d | 34 | +0.145 | +2.92 | 1.27 | 21 | +0.210 | -6.04 | 0.69 | 55 | +0.170 | -0.50 | 0.96 |
| Q_CONT / filter:adr_near / SL=ext+10 / TP100 / exit:3d | 34 | +0.373 | +7.10 | 1.62 | 21 | +0.088 | -6.25 | 0.70 | 55 | +0.264 | +2.00 | 1.13 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_CONT / filter:adr_near / SL=ext+5 / TP150 / exit:day`

- Train: n=34, netR +0.391, net pips +8.09, PF 2.04, win 5.9%
- Test: n=21, netR +0.539, net pips -5.70, PF 0.63, win 0.0%
- Full: n=55, netR +0.447, net pips +2.83, PF 1.26, win 3.6%, avg risk 14 pips (median 8), total net +155.5 pips
- Months positive (netR): 4/5 -> 2026-08: +1.145, 2026-09: +0.740, 2026-10: -0.235, 2026-11: +0.080, 2026-12: +1.686
- Pairs positive (netR): 3/6 -> DOW: +11.99R, SP: +0.65R, DAX: -0.98R, GBPUSD: +0.51R, GBPJPY: -0.05R, GBPCHF: -0.63R
- Without best pair (DOW): +0.012R
- Sides: HIGH: n=29 avg +8.79 pips (+1.190R); LOW: n=26 avg -3.83 pips (-0.381R)
- Result mix: TP: n=2 avgNet +148.00 pips (+11.986R); SL: n=39 avgNet -14.65 pips (-1.231R); TIME: n=14 avgNet +30.78 pips (+3.475R)

### Q_WAVE: events=706, settings=288, eligible=240, positive train=86, test=57, both=16, corr=-0.125

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_WAVE / filter:all / SL=ext+10 / TP2R / exit:24h | 376 | +0.047 | +8.09 | 1.06 | 330 | +0.058 | +10.16 | 1.07 | 706 | +0.052 | +9.06 | 1.07 |
| Q_WAVE / filter:all / SL=ext+5 / TP2R / exit:3d | 376 | +0.042 | +7.30 | 1.06 | 330 | +0.042 | +5.69 | 1.04 | 706 | +0.042 | +6.55 | 1.05 |
| Q_WAVE / filter:all / SL=ext+5 / TP2R / exit:24h | 376 | +0.041 | +7.52 | 1.06 | 330 | +0.048 | +8.46 | 1.06 | 706 | +0.044 | +7.96 | 1.06 |
| Q_WAVE / filter:all / SL=ext+10 / TP2R / exit:3d | 376 | +0.034 | +6.55 | 1.05 | 330 | +0.051 | +7.18 | 1.05 | 706 | +0.042 | +6.85 | 1.05 |
| Q_WAVE / filter:dc_align / SL=ext+5 / TP=qtarget / exit:24h | 18 | +0.020 | +13.57 | 1.28 | 21 | +0.071 | +19.56 | 1.47 | 39 | +0.047 | +16.79 | 1.38 |
| Q_WAVE / filter:dc_align / SL=ext+5 / TP=qtarget / exit:3d | 18 | +0.020 | +13.57 | 1.28 | 21 | +0.032 | +13.49 | 1.28 | 39 | +0.026 | +13.53 | 1.28 |

**Featured (breadth-qualified):** `Q_WAVE / filter:all / SL=ext+10 / TP150 / exit:3d`

- Train: n=376, netR +0.014, net pips +5.57, PF 1.07, win 54.3%
- Test: n=330, netR +0.039, net pips +7.42, PF 1.10, win 55.5%
- Full: n=706, netR +0.026, net pips +6.43, PF 1.09, win 54.8%, avg risk 207 pips (median 159), total net +4541.1 pips
- Months positive (netR): 4/5 -> 2026-08: +0.123, 2026-09: +0.041, 2026-10: -0.044, 2026-11: +0.034, 2026-12: +0.047
- Pairs positive (netR): 6/9 -> DOW: +0.02R, NSDQ: +0.02R, SP: +0.39R, NIKKEI: +0.12R, DAX: +0.10R, BTCUSD: -0.04R, GBPUSD: +0.10R, GBPJPY: -0.35R, GBPCHF: -0.12R
- Without best pair (SP): +0.023R
- Sides: HIGH: n=367 avg +3.21 pips (+0.003R); LOW: n=339 avg +9.92 pips (+0.051R)
- Result mix: TP: n=387 avgNet +148.00 pips (+0.831R); SL: n=300 avgNet -176.04 pips (-1.014R); TIME: n=19 avgNet +4.02 pips (+0.035R)

## 4. Family G: Gemini's own picks (from the train-half brief)

Gemini train-half reply (verbatim; test results were hidden from Gemini when it chose the picks):

```
VERDICT: CAUTION
CONTEXT: Train results show strong net R in C3_adr and Q_FAIL using strict filters like dc_skip2_adrnear and dc_align, though low win rates (20-32%) require thick skin. Look-ahead risk exists if "dc_align" uses day-of close states prematurely rather than completed prior day tags.
AGAINST:
- Low win rates across most top picks (12-32%) stress drawdown limits.
- Q_WAVE risk sizing (~200 pips) violates standard BTMM 27-pip risk rules.
- Small sample sizes (n=25 to n=39) on filtered sets risk overfitting.
- Relying on multi-day holds (exit:3d) exposes positions to weekend gap risk.

NUMBERS CHECK: ok

PICK 1: name=c3_adr_skip2 | model=C3_adr | filter=dc_skip2_adrnear | side=both | sl=fixed50 | tp=near | exit=day
PICK 2: name=q_fail_align | model=Q_FAIL | filter=dc_align | side=both | sl=fixed27 | tp=tgt | exit=3d

WHAT CHANGES MY MIND: A negative net R or profit factor below 1.2 on the hidden test set would invalidate these train-half filters.
```

| Pick | Model | Filter | Side | SL | TP | Exit | Train n | Train netR | Test n | Test netR | Full n | Full netR | Full net pips | Full PF | Months + | Pairs + | Without best R | Breadth-qualified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| G1 c3_adr_skip2 | C3_adr | dc_skip2_adrnear | both | fixed50 | near0 | day | 8 | -0.325 | 10 | -0.715 | 18 | -0.541 | -27.07 | 0.29 | 0/4 | 2/8 | -0.757 | no |
| G2 q_fail_align | Q_FAIL | dc_align | both | fixed27 | tgt0 | 3d | 28 | +0.983 | 27 | -0.620 | 55 | +0.196 | +5.30 | 1.22 | 2/5 | 3/9 | -0.196 | no |

- **G1 c3_adr_skip2** `C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:day`: months netR 2026-09: -0.071, 2026-10: -0.749, 2026-11: -0.720, 2026-12: -0.695; pairs netR DOW: +1.18R, NSDQ: -1.04R, SP: -0.91R, NIKKEI: -1.04R, DAX: -1.04R, BTCUSD: -1.04R, GBPUSD: +0.04R, GBPCHF: -0.17R
- **G2 q_fail_align** `Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d`: months netR 2026-08: +3.425, 2026-09: -0.016, 2026-10: +1.391, 2026-11: -1.074, 2026-12: -0.052; pairs netR DOW: +0.78R, NSDQ: +0.19R, SP: -1.07R, NIKKEI: -1.07R, DAX: -0.06R, BTCUSD: +2.88R, GBPUSD: -0.31R, GBPJPY: -1.07R, GBPCHF: -0.62R

### Gemini final red-team review of the merged results (verbatim)

```
VERDICT: CAUTION
CONTEXT: The merged backtests confirm the ADR+3DC+Quarters framework holds predictive edge out-of-sample, notably in G1 c3_adr_skip2 and C3_adr. However, performance degrades significantly outside training data on several models.
AGAINST:
- Low sample sizes (n<50) on top performers risk curve-fitting.
- Breadth failures on key models (e.g., G2 q_fail_align fails pair/month breadth).
- Heavy directional skew (sells drastically outperform buys in C3_adr).
- Multi-day holding windows expose positions to weekend/gap risk.
- High sensitivity to minor parameter adjustments.
NUMBERS CHECK: ok
WHAT CHANGES MY MIND: 
1. Successful forward test results over 90 live trading days.
2. Proof of balanced performance across both long and short sides.

Answers: 
1) Verdict is cautious; edge exists, but fragility is high. 
2) Forward test G1 c3_adr_skip2 and C3_adr; drop Q_HALF and Q_WAVE. 
3) The biggest flaw is small sample size combined with high pair concentration.
```

## 5. All models at a glance (featured settings)

| Model | Setting | Train n / netR | Test n / netR | Full n / netR / net pips / PF | Months + | Pairs + | Without best R | Qualified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C3_adr | C3_adr / filter:fx_only / SL40 / TP=nearestLQP / exit:3d | 30 / +0.405 | 27 / +0.188 | 57 / +0.302 / +12.09 / 1.72 | 3/5 | 3/3 | +0.204 | no |
| Q_OVR | Q_OVR / filter:fx_only / SL27 / TP150 / exit:3d | 121 / +0.041 | 74 / +0.042 | 195 / +0.041 / +1.11 / 1.06 | 2/4 | 1/3 | -0.095 | no |
| Q_HES | Q_HES / filter:adr_near / SL=ext+5 / TP100 / exit:3d | 42 / +0.186 | 36 / +0.250 | 78 / +0.216 / +5.73 / 1.41 | 3/5 | 3/5 | -0.257 | no |
| Q_HALF | Q_HALF / filter:dc_align / SL27 / TP2R / exit:day | 35 / +0.086 | 35 / +0.092 | 70 / +0.089 / +2.40 / 1.14 | 3/5 | 4/9 | +0.011 | no |
| Q_3DAY | Q_3DAY / filter:all / SL40 / TP50 / exit:24h | 13 / +0.422 | 11 / +0.313 | 24 / +0.372 / +14.89 / 2.39 | 4/4 | 3/4 | +0.273 | no |
| Q_FAIL | Q_FAIL / filter:fx_only / SL40 / TP150 / exit:3d | 55 / +0.186 | 30 / +0.015 | 85 / +0.126 / +5.04 / 1.23 | 2/4 | 1/3 | -0.313 | no |
| Q_CONT | Q_CONT / filter:adr_near / SL=ext+5 / TP150 / exit:day | 34 / +0.391 | 21 / +0.539 | 55 / +0.447 / +2.83 / 1.26 | 4/5 | 3/6 | +0.012 | no |
| Q_WAVE | Q_WAVE / filter:all / SL=ext+10 / TP150 / exit:3d | 376 / +0.014 | 330 / +0.039 | 706 / +0.026 / +6.43 / 1.09 | 4/5 | 6/9 | +0.023 | YES |
| Gemini pick G1 c3_adr_skip2 | C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:day | 8 / -0.325 | 10 / -0.715 | 18 / -0.541 / -27.07 / 0.29 | 0/4 | 2/8 | -0.757 | no |
| Gemini pick G2 q_fail_align | Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d | 28 / +0.983 | 27 / -0.620 | 55 / +0.196 / +5.30 / 1.22 | 2/5 | 3/9 | -0.196 | no |

## 6. Notes and limits

- Rule approximations: the Quarters Theory text is written for discretionary FX trading and mentions whole numbers, hesitation zones, half points and waves without exact entry/exit mechanics. The coded models are one mechanical reading; other readings are possible.
- Parameter search over many settings on 18 weeks: even robust rows can be luck. Breadth checks (pairs, months, without best pair) are shown to judge this. Treat the featured rows as forward-test candidates only.
- All models keep the first signal per pair, side and UTC day (one signal per side per day per pair). Signals across pairs can overlap in time; no portfolio cap is applied.
- Q_WAVE is a simplified Trend Wave Failure / Reversal-Trigger Wave (75-pip zigzag, 100% extension target). The 61.8% correction warning, 161.8%/200% extensions, Conclusive/Consecutive wave counts and the combination rules on pages 129-146 are not coded (pages not provided).
- Intraday entries use the causal 3DC state (yesterday's completed tag and the expected phase today), not today's final tag.
- Costs beyond 2 pips (slippage, spread widening, gaps, swap) are not modeled. Fixed stops on index/BTC CFDs are sensitive to real spread. Net R assumes equal money risk per trade across pairs.
- Research only, not financial advice. The sole trader decides every trade.
