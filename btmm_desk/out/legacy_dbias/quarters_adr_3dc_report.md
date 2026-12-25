# ADR + 3-Day Cycle + Quarters Theory: combined backtest (Buffy half + Gemini half)

- Generated 2026-12-22T06:56:31Z UTC. Data: E8 15m candles, 9 watchlist pairs, window 2026-08-23 .. 2026-12-22 (18 weeks).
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
| C3_adr / filter:all / SL27 / TP50 / exit:day | 272 / +0.038 / +1.02 / 1.07 | 196 / +0.135 / +3.64 / 1.25 | 468 / +0.079 / +2.12 / 1.14 |
| C3_adr / filter:all / SL27 / TP100 / exit:day | 272 / +0.152 / +4.11 / 1.25 | 196 / +0.262 / +7.08 / 1.43 | 468 / +0.199 / +5.36 / 1.33 |
| C3_adr / filter:all / SL40 / TP100 / exit:day | 272 / +0.144 / +5.77 / 1.29 | 196 / +0.263 / +10.52 / 1.53 | 468 / +0.194 / +7.76 / 1.39 |
| C3_adr / filter:all / SL40 / TP150 / exit:day | 272 / +0.225 / +9.01 / 1.44 | 196 / +0.290 / +11.60 / 1.54 | 468 / +0.252 / +10.10 / 1.48 |
| C3_adr / filter:all / SL40 / TP100 / exit:3d | 273 / +0.142 / +5.66 / 1.24 | 196 / +0.169 / +6.78 / 1.26 | 469 / +0.153 / +6.13 / 1.25 |

C3 events: {"all": 469, "fx_only": 153, "dc_skip2": 192, "dc_day3": 69, "dc_day1": 123, "dc_align": 25, "prev_day3": 58, "adr_near": 110, "lqp_poke": 52, "dc_skip2_adrnear": 46, "dc_align_adrnear": 6}

## 2. Family A: ADR x 3DC x Quarters (C3_adr)

### C3_adr: events=469, settings=1078, eligible=882, positive train=763, test=800, both=707, corr=0.112

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C3_adr / filter:dc_skip2_adrnear / SL27 / TP=nearestLQP / exit:day | 25 | +0.800 | +21.59 | 2.60 | 21 | +0.937 | +25.29 | 2.79 | 46 | +0.862 | +23.28 | 2.69 |
| C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:3d | 25 | +0.962 | +48.08 | 4.27 | 21 | +0.732 | +36.58 | 2.64 | 46 | +0.857 | +42.83 | 3.36 |
| C3_adr / filter:dc_skip2_adrnear / SL40 / TP=nearestLQP / exit:3d | 25 | +0.789 | +31.56 | 2.91 | 21 | +0.696 | +27.83 | 2.39 | 46 | +0.747 | +29.86 | 2.65 |
| C3_adr / filter:dc_skip2_adrnear / SL27 / TP=nearestLQP / exit:3d | 25 | +0.663 | +17.91 | 2.02 | 21 | +1.260 | +34.02 | 3.46 | 46 | +0.936 | +25.27 | 2.59 |
| C3_adr / filter:dc_day1 / SL=ext+3 / TP100 / exit:day | 61 | +0.647 | +4.37 | 1.17 | 62 | +0.655 | +33.27 | 3.08 | 123 | +0.651 | +18.94 | 1.92 |
| C3_adr / filter:dc_day1 / SL=ext+3 / TP75 / exit:day | 61 | +0.636 | +14.16 | 1.96 | 62 | +0.650 | +27.84 | 2.96 | 123 | +0.643 | +21.05 | 2.45 |
| C3_adr / filter:dc_skip2_adrnear / SL27 / TP75 / exit:3d | 25 | +0.612 | +16.52 | 2.11 | 21 | +0.633 | +17.08 | 2.12 | 46 | +0.621 | +16.77 | 2.12 |
| C3_adr / filter:dc_day1 / SL50 / TP=nearestLQP / exit:3d | 61 | +0.597 | +29.86 | 2.37 | 62 | +0.804 | +40.19 | 3.00 | 123 | +0.701 | +35.07 | 2.67 |
| C3_adr / filter:prev_day3 / SL50 / TP=nearestLQP / exit:3d | 31 | +0.591 | +29.53 | 2.42 | 27 | +0.723 | +36.15 | 3.09 | 58 | +0.652 | +32.61 | 2.70 |
| C3_adr / filter:dc_day1 / SL27 / TP=nearestLQP / exit:3d | 61 | +0.581 | +15.68 | 1.91 | 62 | +1.083 | +29.23 | 2.95 | 123 | +0.834 | +22.51 | 2.40 |
| C3_adr / filter:dc_skip2_adrnear / SL40 / TP=nearestLQP / exit:day | 25 | +0.876 | +35.06 | 4.30 | 21 | +0.576 | +23.05 | 2.26 | 46 | +0.739 | +29.58 | 3.09 |
| C3_adr / filter:dc_day1 / SL=ext+3 / TP150 / exit:day | 61 | +0.555 | +7.41 | 1.26 | 62 | +0.699 | +39.97 | 2.98 | 123 | +0.627 | +23.82 | 1.99 |

**Featured (breadth-qualified):** `C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:3d`

- Train: n=25, netR +0.962, net pips +48.08, PF 4.27, win 40.0%
- Test: n=21, netR +0.732, net pips +36.58, PF 2.64, win 33.3%
- Full: n=46, netR +0.857, net pips +42.83, PF 3.36, win 37.0%, avg risk 50 pips (median 50), total net +1970.2 pips
- Months positive (netR): 5/5 -> 2026-08: +0.982, 2026-09: +1.159, 2026-10: +0.630, 2026-11: +0.425, 2026-12: +1.230
- Pairs positive (netR): 7/9 -> DOW: +2.81R, NSDQ: +1.64R, SP: +0.95R, NIKKEI: +1.27R, DAX: -1.04R, BTCUSD: -1.04R, GBPUSD: +0.05R, GBPJPY: +0.59R, GBPCHF: +0.85R
- Without best pair (DOW): +0.564R
- Sides: HIGH: n=22 avg +69.11 pips (+1.382R); LOW: n=24 avg +18.74 pips (+0.375R)
- Result mix: TP: n=17 avgNet +126.90 pips (+2.538R); SL: n=15 avgNet -52.00 pips (-1.040R); TIME: n=14 avgNet +42.35 pips (+0.847R)

## 3. Family Q: Quarters Theory native models (with 3DC / ADR filters)

### Q_OVR: events=1200, settings=288, eligible=288, positive train=75, test=133, both=53, corr=0.181

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_OVR / filter:dc_align / SL=ext+5 / TP=qtarget / exit:3d | 50 | +0.543 | +6.44 | 1.20 | 33 | +0.241 | +18.65 | 1.70 | 83 | +0.423 | +11.30 | 1.38 |
| Q_OVR / filter:dc_skip2_adrnear / SL40 / TP2R / exit:3d | 33 | +0.209 | +8.37 | 1.47 | 25 | +0.451 | +18.04 | 1.98 | 58 | +0.314 | +12.54 | 1.69 |
| Q_OVR / filter:dc_align / SL=ext+10 / TP=qtarget / exit:3d | 50 | +0.385 | +8.73 | 1.26 | 33 | +0.201 | +23.56 | 1.85 | 83 | +0.312 | +14.63 | 1.46 |
| Q_OVR / filter:adr_near / SL40 / TP100 / exit:3d | 87 | +0.175 | +7.00 | 1.35 | 46 | +0.217 | +8.66 | 1.37 | 133 | +0.189 | +7.57 | 1.36 |
| Q_OVR / filter:dc_skip2_adrnear / SL40 / TP100 / exit:3d | 33 | +0.136 | +5.42 | 1.28 | 25 | +0.631 | +25.24 | 2.37 | 58 | +0.349 | +13.96 | 1.74 |
| Q_OVR / filter:dc_skip2_adrnear / SL27 / TP=qtarget / exit:day | 33 | +0.133 | +3.60 | 1.27 | 25 | +0.131 | +3.54 | 1.24 | 58 | +0.132 | +3.57 | 1.26 |

**Featured (breadth-qualified):** `Q_OVR / filter:dc_skip2_adrnear / SL40 / TP2R / exit:3d`

- Train: n=33, netR +0.209, net pips +8.37, PF 1.47, win 24.2%
- Test: n=25, netR +0.451, net pips +18.04, PF 1.98, win 36.0%
- Full: n=58, netR +0.314, net pips +12.54, PF 1.69, win 29.3%, avg risk 40 pips (median 40), total net +727.4 pips
- Months positive (netR): 4/5 -> 2026-08: +0.450, 2026-09: +0.264, 2026-10: +0.022, 2026-11: +0.705, 2026-12: -0.201
- Pairs positive (netR): 7/8 -> DOW: +0.45R, NSDQ: +0.75R, SP: +0.52R, NIKKEI: +0.95R, DAX: +0.45R, GBPUSD: -0.07R, GBPJPY: +0.95R, GBPCHF: +0.14R
- Without best pair (NIKKEI): +0.279R
- Sides: HIGH: n=29 avg +15.70 pips (+0.393R); LOW: n=29 avg +9.38 pips (+0.234R)
- Result mix: TP: n=17 avgNet +78.00 pips (+1.950R); SL: n=23 avgNet -42.00 pips (-1.050R); TIME: n=18 avgNet +20.41 pips (+0.510R)

### Q_HES: events=1187, settings=288, eligible=288, positive train=50, test=55, both=8, corr=-0.116

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_HES / filter:dc_align / SL40 / TP150 / exit:3d | 53 | +0.390 | +15.62 | 1.56 | 30 | +0.201 | +8.02 | 1.27 | 83 | +0.322 | +12.87 | 1.45 |
| Q_HES / filter:dc_align / SL40 / TP100 / exit:3d | 53 | +0.131 | +5.22 | 1.19 | 30 | +0.142 | +5.69 | 1.21 | 83 | +0.135 | +5.39 | 1.20 |
| Q_HES / filter:dc_skip2_adrnear / SL=ext+5 / TP150 / exit:day | 22 | +0.049 | +4.88 | 1.25 | 25 | +0.050 | -15.88 | 0.38 | 47 | +0.049 | -6.16 | 0.73 |
| Q_HES / filter:dc_align / SL40 / TP150 / exit:day | 53 | +0.271 | +10.84 | 1.40 | 30 | +0.041 | +1.62 | 1.06 | 83 | +0.188 | +7.51 | 1.27 |
| Q_HES / filter:dc_align / SL40 / TP100 / exit:day | 53 | +0.030 | +1.21 | 1.05 | 30 | +0.024 | +0.95 | 1.04 | 83 | +0.028 | +1.12 | 1.04 |
| Q_HES / filter:dc_align / SL=ext+5 / TP2R / exit:3d | 53 | +0.007 | +9.67 | 1.23 | 30 | +0.148 | +5.86 | 1.13 | 83 | +0.058 | +8.30 | 1.19 |

**Featured (breadth-qualified):** `Q_HES / filter:dc_align / SL40 / TP150 / exit:day`

- Train: n=53, netR +0.271, net pips +10.84, PF 1.40, win 24.5%
- Test: n=30, netR +0.041, net pips +1.62, PF 1.06, win 20.0%
- Full: n=83, netR +0.188, net pips +7.51, PF 1.27, win 22.9%, avg risk 40 pips (median 40), total net +622.9 pips
- Months positive (netR): 4/5 -> 2026-08: -0.191, 2026-09: +0.054, 2026-10: +0.629, 2026-11: +0.066, 2026-12: +0.015
- Pairs positive (netR): 6/9 -> DOW: -0.26R, NSDQ: +0.53R, SP: -0.20R, NIKKEI: +0.01R, DAX: +0.08R, BTCUSD: +1.06R, GBPUSD: -0.38R, GBPJPY: +0.25R, GBPCHF: +0.13R
- Without best pair (BTCUSD): +0.081R
- Sides: HIGH: n=46 avg +14.00 pips (+0.350R); LOW: n=37 avg -0.57 pips (-0.014R)
- Result mix: TP: n=19 avgNet +148.00 pips (+3.700R); SL: n=53 avgNet -42.00 pips (-1.050R); TIME: n=11 avgNet +3.36 pips (+0.084R)

### Q_HALF: events=1230, settings=288, eligible=288, positive train=10, test=78, both=8, corr=-0.503

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_HALF / filter:dc_align / SL=ext+10 / TP150 / exit:3d | 51 | +0.088 | -6.15 | 0.87 | 32 | +0.421 | +8.13 | 1.18 | 83 | +0.216 | -0.64 | 0.99 |
| Q_HALF / filter:dc_align / SL40 / TP150 / exit:3d | 51 | +0.151 | +6.05 | 1.20 | 32 | +0.059 | +2.37 | 1.08 | 83 | +0.116 | +4.63 | 1.15 |
| Q_HALF / filter:dc_align / SL=ext+10 / TP=qtarget / exit:3d | 51 | +0.044 | -5.30 | 0.85 | 32 | +0.274 | -3.33 | 0.92 | 83 | +0.132 | -4.54 | 0.88 |
| Q_HALF / filter:dc_align / SL=ext+10 / TP2R / exit:day | 50 | +0.040 | -1.19 | 0.98 | 31 | +0.114 | +14.69 | 1.33 | 81 | +0.068 | +4.89 | 1.10 |
| Q_HALF / filter:dc_align / SL27 / TP150 / exit:3d | 51 | +0.059 | +1.60 | 1.07 | 32 | +0.039 | +1.06 | 1.04 | 83 | +0.051 | +1.39 | 1.06 |
| Q_HALF / filter:dc_align / SL=ext+10 / TP150 / exit:day | 50 | +0.023 | -6.87 | 0.86 | 31 | +0.103 | -1.61 | 0.96 | 81 | +0.053 | -4.86 | 0.90 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_HALF / filter:dc_align / SL=ext+10 / TP150 / exit:3d`

- Train: n=51, netR +0.088, net pips -6.15, PF 0.87, win 27.5%
- Test: n=32, netR +0.421, net pips +8.13, PF 1.18, win 34.4%
- Full: n=83, netR +0.216, net pips -0.64, PF 0.99, win 30.1%, avg risk 74 pips (median 56), total net -53.4 pips
- Months positive (netR): 3/5 -> 2026-08: -1.049, 2026-09: -0.055, 2026-10: +0.577, 2026-11: +0.715, 2026-12: +0.127
- Pairs positive (netR): 5/8 -> DOW: +0.04R, NSDQ: +0.22R, SP: +2.24R, NIKKEI: -0.18R, DAX: -0.32R, BTCUSD: +0.02R, GBPUSD: -1.10R, GBPJPY: +1.87R
- Without best pair (SP): +0.087R
- Sides: HIGH: n=41 avg +26.14 pips (+0.517R); LOW: n=42 avg -26.79 pips (-0.076R)
- Result mix: TP: n=25 avgNet +148.00 pips (+2.718R); SL: n=56 avgNet -69.59 pips (-1.051R); TIME: n=2 avgNet +71.85 pips (+4.420R)

### Q_3DAY: events=24, settings=288, eligible=192, positive train=91, test=92, both=52, corr=0.216

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_3DAY / filter:dc_skip2 / SL40 / TP2R / exit:24h | 10 | +0.344 | +13.78 | 2.16 | 5 | +0.344 | +13.76 | 1.82 | 15 | +0.344 | +13.77 | 2.02 |
| Q_3DAY / filter:dc_skip2 / SL=ext+10 / TP150 / exit:24h | 10 | +0.417 | +17.04 | 3.34 | 5 | +0.339 | +24.00 | 2.17 | 15 | +0.391 | +19.36 | 2.65 |
| Q_3DAY / filter:dc_skip2 / SL40 / TP150 / exit:24h | 10 | +0.312 | +12.48 | 2.06 | 5 | +0.694 | +27.76 | 2.65 | 15 | +0.439 | +17.58 | 2.30 |
| Q_3DAY / filter:dc_skip2 / SL40 / TP=qtarget / exit:24h | 10 | +0.304 | +12.15 | 2.03 | 5 | +0.517 | +20.67 | 2.23 | 15 | +0.375 | +14.99 | 2.11 |
| Q_3DAY / filter:dc_skip2 / SL40 / TP50 / exit:24h | 10 | +0.259 | +10.36 | 1.88 | 5 | +0.569 | +22.76 | 3.71 | 15 | +0.362 | +14.49 | 2.36 |
| Q_3DAY / filter:dc_skip2 / SL40 / TP100 / exit:24h | 10 | +0.255 | +10.21 | 1.86 | 5 | +0.444 | +17.76 | 2.06 | 15 | +0.318 | +12.72 | 1.94 |

**Featured (best robust (both halves positive), not breadth-qualified):** `Q_3DAY / filter:dc_skip2 / SL40 / TP2R / exit:24h`

- Train: n=10, netR +0.344, net pips +13.78, PF 2.16, win 20.0%
- Test: n=5, netR +0.344, net pips +13.76, PF 1.82, win 20.0%
- Full: n=15, netR +0.344, net pips +13.77, PF 2.02, win 20.0%, avg risk 40 pips (median 40), total net +206.6 pips
- Months positive (netR): 4/4 -> 2026-09: +0.396, 2026-10: +0.267, 2026-11: +0.356, 2026-12: +0.295
- Pairs positive (netR): 3/4 -> SP: +0.12R, GBPUSD: -0.21R, GBPJPY: +0.45R, GBPCHF: +0.96R
- Without best pair (GBPCHF): +0.121R
- Sides: HIGH: n=8 avg +15.96 pips (+0.399R); LOW: n=7 avg +11.27 pips (+0.282R)
- Result mix: TP: n=3 avgNet +78.00 pips (+1.950R); SL: n=4 avgNet -42.00 pips (-1.050R); TIME: n=8 avgNet +17.57 pips (+0.439R)

### Q_FAIL: events=879, settings=288, eligible=288, positive train=119, test=43, both=17, corr=0.032

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:3d | 39 | +0.860 | +34.42 | 2.28 | 23 | +0.366 | +14.63 | 1.47 | 62 | +0.677 | +27.08 | 1.95 |
| Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d | 39 | +1.146 | +30.93 | 2.54 | 23 | +0.297 | +8.02 | 1.33 | 62 | +0.831 | +22.43 | 2.04 |
| Q_FAIL / filter:dc_skip2_adrnear / SL27 / TP2R / exit:day | 17 | +0.232 | +6.27 | 1.56 | 8 | +0.364 | +9.82 | 1.88 | 25 | +0.274 | +7.41 | 1.67 |
| Q_FAIL / filter:dc_skip2_adrnear / SL27 / TP50 / exit:day | 17 | +0.197 | +5.33 | 1.48 | 8 | +0.308 | +8.32 | 1.75 | 25 | +0.233 | +6.29 | 1.57 |
| Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:day | 39 | +0.501 | +20.03 | 1.76 | 23 | +0.116 | +4.65 | 1.17 | 62 | +0.358 | +14.33 | 1.53 |
| Q_FAIL / filter:dc_skip2_adrnear / SL40 / TP2R / exit:day | 17 | +0.096 | +3.86 | 1.30 | 8 | +0.367 | +14.70 | 1.92 | 25 | +0.183 | +7.33 | 1.52 |

**Featured (breadth-qualified):** `Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:3d`

- Train: n=39, netR +0.860, net pips +34.42, PF 2.28, win 25.6%
- Test: n=23, netR +0.366, net pips +14.63, PF 1.47, win 21.7%
- Full: n=62, netR +0.677, net pips +27.08, PF 1.95, win 24.2%, avg risk 40 pips (median 40), total net +1678.8 pips
- Months positive (netR): 4/5 -> 2026-08: +0.549, 2026-09: -0.396, 2026-10: +1.659, 2026-11: +0.316, 2026-12: +0.404
- Pairs positive (netR): 6/9 -> DOW: +1.50R, NSDQ: +0.24R, SP: +4.16R, NIKKEI: -0.49R, DAX: +0.88R, BTCUSD: +1.81R, GBPUSD: -0.37R, GBPJPY: +0.35R, GBPCHF: -0.66R
- Without best pair (SP): +0.500R
- Sides: HIGH: n=34 avg +17.77 pips (+0.444R); LOW: n=28 avg +38.38 pips (+0.959R)
- Result mix: TP: n=15 avgNet +201.10 pips (+5.027R); SL: n=42 avgNet -42.00 pips (-1.050R); TIME: n=5 avgNet +85.26 pips (+2.132R)

### Q_CONT: events=1206, settings=288, eligible=288, positive train=56, test=88, both=40, corr=0.467

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:3d | 52 | +0.463 | +18.51 | 1.64 | 32 | +0.772 | +30.86 | 2.12 | 84 | +0.580 | +23.22 | 1.81 |
| Q_CONT / filter:dc_align / SL40 / TP150 / exit:3d | 52 | +0.431 | +17.25 | 1.65 | 32 | +0.583 | +23.31 | 1.85 | 84 | +0.489 | +19.56 | 1.72 |
| Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:day | 52 | +0.326 | +13.02 | 1.46 | 32 | +0.421 | +16.83 | 1.67 | 84 | +0.362 | +14.47 | 1.54 |
| Q_CONT / filter:dc_align / SL40 / TP150 / exit:day | 52 | +0.295 | +11.79 | 1.45 | 32 | +0.415 | +16.62 | 1.66 | 84 | +0.341 | +13.63 | 1.53 |
| Q_CONT / filter:dc_skip2_adrnear / SL40 / TP=qtarget / exit:3d | 30 | +0.252 | +10.07 | 1.51 | 17 | +0.710 | +28.40 | 2.28 | 47 | +0.418 | +16.70 | 1.81 |
| Q_CONT / filter:dc_skip2_adrnear / SL40 / TP2R / exit:3d | 30 | +0.217 | +8.69 | 1.48 | 17 | +0.367 | +14.69 | 1.74 | 47 | +0.272 | +10.86 | 1.58 |

**Featured (breadth-qualified):** `Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:3d`

- Train: n=52, netR +0.463, net pips +18.51, PF 1.64, win 19.2%
- Test: n=32, netR +0.772, net pips +30.86, PF 2.12, win 31.2%
- Full: n=84, netR +0.580, net pips +23.22, PF 1.81, win 23.8%, avg risk 40 pips (median 40), total net +1950.3 pips
- Months positive (netR): 4/5 -> 2026-08: -1.050, 2026-09: +0.049, 2026-10: +1.130, 2026-11: +0.932, 2026-12: +0.589
- Pairs positive (netR): 6/9 -> DOW: +0.52R, NSDQ: +1.25R, SP: +3.36R, NIKKEI: -0.09R, DAX: +0.71R, BTCUSD: +0.50R, GBPUSD: -0.37R, GBPJPY: +0.00R, GBPCHF: -0.39R
- Without best pair (SP): +0.441R
- Sides: HIGH: n=44 avg +20.06 pips (+0.501R); LOW: n=40 avg +26.69 pips (+0.667R)
- Result mix: TP: n=20 avgNet +192.60 pips (+4.815R); SL: n=57 avgNet -42.00 pips (-1.050R); TIME: n=7 avgNet +70.34 pips (+1.759R)

### Q_WAVE: events=703, settings=288, eligible=240, positive train=112, test=36, both=14, corr=0.19

| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q_WAVE / filter:dc_align / SL40 / TP=qtarget / exit:24h | 26 | +0.380 | +15.22 | 1.63 | 14 | +0.194 | +7.74 | 1.23 | 40 | +0.315 | +12.60 | 1.46 |
| Q_WAVE / filter:dc_align / SL40 / TP=qtarget / exit:3d | 26 | +0.380 | +15.22 | 1.63 | 14 | +0.194 | +7.74 | 1.23 | 40 | +0.315 | +12.60 | 1.46 |
| Q_WAVE / filter:all / SL=ext+10 / TP2R / exit:24h | 376 | +0.047 | +8.09 | 1.06 | 327 | +0.052 | +9.27 | 1.07 | 703 | +0.049 | +8.64 | 1.07 |
| Q_WAVE / filter:all / SL=ext+5 / TP2R / exit:24h | 376 | +0.041 | +7.52 | 1.06 | 327 | +0.041 | +7.58 | 1.06 | 703 | +0.041 | +7.55 | 1.06 |
| Q_WAVE / filter:all / SL=ext+5 / TP2R / exit:3d | 376 | +0.042 | +7.30 | 1.06 | 327 | +0.035 | +4.79 | 1.03 | 703 | +0.039 | +6.13 | 1.05 |
| Q_WAVE / filter:all / SL=ext+10 / TP2R / exit:3d | 376 | +0.034 | +6.55 | 1.05 | 327 | +0.044 | +6.26 | 1.04 | 703 | +0.039 | +6.42 | 1.05 |

**Featured (breadth-qualified):** `Q_WAVE / filter:all / SL=ext+10 / TP150 / exit:3d`

- Train: n=376, netR +0.014, net pips +5.57, PF 1.07, win 54.3%
- Test: n=327, netR +0.035, net pips +6.79, PF 1.09, win 55.4%
- Full: n=703, netR +0.024, net pips +6.13, PF 1.08, win 54.8%, avg risk 208 pips (median 160), total net +4312.4 pips
- Months positive (netR): 4/5 -> 2026-08: +0.123, 2026-09: +0.041, 2026-10: -0.044, 2026-11: +0.034, 2026-12: +0.035
- Pairs positive (netR): 6/9 -> DOW: +0.02R, NSDQ: +0.02R, SP: +0.39R, NIKKEI: +0.12R, DAX: +0.10R, BTCUSD: -0.05R, GBPUSD: +0.10R, GBPJPY: -0.33R, GBPCHF: -0.12R
- Without best pair (SP): +0.020R
- Sides: HIGH: n=364 avg +2.61 pips (-0.002R); LOW: n=339 avg +9.92 pips (+0.051R)
- Result mix: TP: n=385 avgNet +148.00 pips (+0.830R); SL: n=300 avgNet -176.04 pips (-1.014R); TIME: n=18 avgNet +7.98 pips (+0.073R)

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
| G1 c3_adr_skip2 | C3_adr | dc_skip2_adrnear | both | fixed50 | near0 | day | 25 | +1.038 | 21 | +0.437 | 46 | +0.764 | +38.18 | 3.77 | 5/5 | 7/9 | +0.457 | YES |
| G2 q_fail_align | Q_FAIL | dc_align | both | fixed27 | tgt0 | 3d | 39 | +1.146 | 23 | +0.297 | 62 | +0.831 | +22.43 | 2.04 | 3/5 | 4/9 | +0.676 | no |

- **G1 c3_adr_skip2** `C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:day`: months netR 2026-08: +0.580, 2026-09: +1.343, 2026-10: +0.580, 2026-11: +0.328, 2026-12: +0.614; pairs netR DOW: +2.81R, NSDQ: +1.28R, SP: +0.59R, NIKKEI: +1.27R, DAX: -0.11R, BTCUSD: -1.04R, GBPUSD: +0.19R, GBPJPY: +0.89R, GBPCHF: +0.31R
- **G2 q_fail_align** `Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d`: months netR 2026-08: +1.175, 2026-09: -0.179, 2026-10: +1.923, 2026-11: +0.853, 2026-12: -0.130; pairs netR DOW: +2.49R, NSDQ: -0.06R, SP: +3.88R, NIKKEI: -0.29R, DAX: +0.72R, BTCUSD: +2.88R, GBPUSD: -0.31R, GBPJPY: -1.07R, GBPCHF: -0.62R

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
| C3_adr | C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:3d | 25 / +0.962 | 21 / +0.732 | 46 / +0.857 / +42.83 / 3.36 | 5/5 | 7/9 | +0.564 | YES |
| Q_OVR | Q_OVR / filter:dc_skip2_adrnear / SL40 / TP2R / exit:3d | 33 / +0.209 | 25 / +0.451 | 58 / +0.314 / +12.54 / 1.69 | 4/5 | 7/8 | +0.279 | YES |
| Q_HES | Q_HES / filter:dc_align / SL40 / TP150 / exit:day | 53 / +0.271 | 30 / +0.041 | 83 / +0.188 / +7.51 / 1.27 | 4/5 | 6/9 | +0.081 | YES |
| Q_HALF | Q_HALF / filter:dc_align / SL=ext+10 / TP150 / exit:3d | 51 / +0.088 | 32 / +0.421 | 83 / +0.216 / -0.64 / 0.99 | 3/5 | 5/8 | +0.087 | no |
| Q_3DAY | Q_3DAY / filter:dc_skip2 / SL40 / TP2R / exit:24h | 10 / +0.344 | 5 / +0.344 | 15 / +0.344 / +13.77 / 2.02 | 4/4 | 3/4 | +0.121 | no |
| Q_FAIL | Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:3d | 39 / +0.860 | 23 / +0.366 | 62 / +0.677 / +27.08 / 1.95 | 4/5 | 6/9 | +0.500 | YES |
| Q_CONT | Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:3d | 52 / +0.463 | 32 / +0.772 | 84 / +0.580 / +23.22 / 1.81 | 4/5 | 6/9 | +0.441 | YES |
| Q_WAVE | Q_WAVE / filter:all / SL=ext+10 / TP150 / exit:3d | 376 / +0.014 | 327 / +0.035 | 703 / +0.024 / +6.13 / 1.08 | 4/5 | 6/9 | +0.020 | YES |
| Gemini pick G1 c3_adr_skip2 | C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:day | 25 / +1.038 | 21 / +0.437 | 46 / +0.764 / +38.18 / 3.77 | 5/5 | 7/9 | +0.457 | YES |
| Gemini pick G2 q_fail_align | Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d | 39 / +1.146 | 23 / +0.297 | 62 / +0.831 / +22.43 / 2.04 | 3/5 | 4/9 | +0.676 | no |

## 6. Notes and limits

- Rule approximations: the Quarters Theory text is written for discretionary FX trading and mentions whole numbers, hesitation zones, half points and waves without exact entry/exit mechanics. The coded models are one mechanical reading; other readings are possible.
- Parameter search over many settings on 18 weeks: even robust rows can be luck. Breadth checks (pairs, months, without best pair) are shown to judge this. Treat the featured rows as forward-test candidates only.
- All models keep the first signal per pair, side and UTC day (one signal per side per day per pair). Signals across pairs can overlap in time; no portfolio cap is applied.
- Q_WAVE is a simplified Trend Wave Failure / Reversal-Trigger Wave (75-pip zigzag, 100% extension target). The 61.8% correction warning, 161.8%/200% extensions, Conclusive/Consecutive wave counts and the combination rules on pages 129-146 are not coded (pages not provided).
- Intraday entries use the causal 3DC state (yesterday's completed tag and the expected phase today), not today's final tag.
- Costs beyond 2 pips (slippage, spread widening, gaps, swap) are not modeled. Fixed stops on index/BTC CFDs are sensitive to real spread. Net R assumes equal money risk per trade across pairs.
- Research only, not financial advice. The sole trader decides every trade.
