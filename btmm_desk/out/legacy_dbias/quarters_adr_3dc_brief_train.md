# Brief for Gemini: ADR + 3-Day Cycle + Quarters Theory (TRAIN HALF ONLY)

Window 2026-08-23 .. 2026-12-22 (18 weeks, E8 15m, 9 pairs). TRAIN = entries before 2026-11-01; TEST = entries from 2026-11-01 (test results are NOT shown to you; you design from train numbers only). Cost 2 pips, worst-case fill (SL first). Rank by net R = net pips / stop pips.

## Mechanical definitions (my coding of the three sources)
- ADR exhaustion C3: day open +/- 1x ADR(14) band; 15m candle pokes beyond band and closes back inside -> entry at close (first per side per day per pair).
- BTMM 3DC (causal): prev_tag = yesterday's completed tag (Day 1 failed breakout/initiation, Day 2 continuation, Day 3 exhaustion/trap, Reset/Pause); exp_phase = expected phase today (Day 1 -> Day 2, Day 2 -> Day 3, Day 3/Reset -> Day 1); dc_align = expected Day 3 and signal fades the prior 2-day run; dc_skip2 = skip expected Day 2 days.
- Quarters grid (pips): 250-pip Large Quarter Points (LQP), overshoot/undershoot 25 pips, End of Hesitation 75 pips, Half Point 125 pips, whole numbers every 100 pips.
- Models: C3_adr = ADR rejection (above); Q_OVR = 15m candle trades 0-25 pips beyond a LQP and closes back inside; target LQP on other side of the Large Quarter (-/+250 pips); Q_HES = candle reaches past LQP+/-75 pips and closes back inside hesitation zone; target preceding LQP; Q_HALF = candle reaches past LQP+/-125 pips and closes back toward LQP; target preceding LQP; Q_3DAY = transition starts on 15m close into new Large Quarter; if target LQP not reached within 25 pips by end of 3rd trading day -> enter back toward preceding LQP at last close of day 3; Q_FAIL = first 15m close back across starting LQP before completion; target far LQP of old Large Quarter; Q_CONT = first 15m close into new Large Quarter; target next LQP; stop behind LQP; Q_WAVE = 75-pip zigzag; trend wave failure (new swing high below prior high with higher low) then close below correction low; target 100% wave extension
- Filters: all, fx_only, dc_skip2, dc_day3, dc_day1, dc_align, prev_day3, adr_near (event LQP/band within 25 pips of ADR band), adr_range (day range so far >= ADR), lqp_poke (signal candle extreme in 25-pip overshoot zone of a LQP), dc_skip2_adrnear, dc_align_adrnear.
- Parameter menu: SL = fixed27 | fixed40 | fixed50 | fixed60 | struct3 | struct5 | struct10 (struct = beyond the event extreme + 3/5/10 pips); TP = fixed50 | fixed75 | fixed100 | fixed150 | R1 | R2 | tgt (native quarter target) | near (nearest LQP in trade direction); exit = day | 24h | 3d; side = both | HIGH (sells) | LOW (buys).

## Event counts by model (all / train) and filter counts
- C3_adr: events=469 train=273 side={'HIGH': 235, 'LOW': 234} phase={'Day 1': 123, 'Day 2': 277, 'Day 3': 69, None: 0} dcAlign=25 adrNear=110 lqpPoke=52 filters={'all': 469, 'fx_only': 153, 'dc_skip2': 192, 'dc_day3': 69, 'dc_day1': 123, 'dc_align': 25, 'prev_day3': 58, 'adr_near': 110, 'lqp_poke': 52, 'dc_skip2_adrnear': 46, 'dc_align_adrnear': 6}
- Q_OVR: events=1200 train=690 side={'HIGH': 591, 'LOW': 609} phase={'Day 1': 313, 'Day 2': 715, 'Day 3': 172, None: 0} dcAlign=87 adrNear=133 lqpPoke=1200 filters={'all': 1200, 'fx_only': 193, 'dc_skip2': 485, 'dc_align': 87, 'adr_near': 133, 'dc_skip2_adrnear': 58}
- Q_HES: events=1187 train=659 side={'HIGH': 588, 'LOW': 599} phase={'Day 1': 310, 'Day 2': 714, 'Day 3': 163, None: 0} dcAlign=83 adrNear=113 lqpPoke=0 filters={'all': 1187, 'fx_only': 151, 'dc_skip2': 473, 'dc_align': 83, 'adr_near': 113, 'dc_skip2_adrnear': 47}
- Q_HALF: events=1230 train=680 side={'HIGH': 608, 'LOW': 622} phase={'Day 1': 339, 'Day 2': 726, 'Day 3': 165, None: 0} dcAlign=83 adrNear=78 lqpPoke=0 filters={'all': 1230, 'fx_only': 173, 'dc_skip2': 504, 'dc_align': 83, 'adr_near': 78, 'dc_skip2_adrnear': 33}
- Q_3DAY: events=24 train=13 side={'HIGH': 10, 'LOW': 14} phase={'Day 1': 8, 'Day 2': 9, 'Day 3': 7, None: 0} dcAlign=7 adrNear=13 lqpPoke=0 filters={'all': 24, 'fx_only': 17, 'dc_skip2': 15, 'dc_align': 7, 'adr_near': 13, 'dc_skip2_adrnear': 7}
- Q_FAIL: events=879 train=499 side={'HIGH': 443, 'LOW': 436} phase={'Day 1': 226, 'Day 2': 537, 'Day 3': 116, None: 0} dcAlign=66 adrNear=60 lqpPoke=300 filters={'all': 879, 'fx_only': 84, 'dc_skip2': 342, 'dc_align': 66, 'adr_near': 60, 'dc_skip2_adrnear': 25}
- Q_CONT: events=1206 train=699 side={'HIGH': 599, 'LOW': 607} phase={'Day 1': 322, 'Day 2': 716, 'Day 3': 168, None: 0} dcAlign=84 adrNear=117 lqpPoke=501 filters={'all': 1206, 'fx_only': 173, 'dc_skip2': 490, 'dc_align': 84, 'adr_near': 117, 'dc_skip2_adrnear': 47}
- Q_WAVE: events=703 train=376 side={'HIGH': 364, 'LOW': 339} phase={'Day 1': 185, 'Day 2': 425, 'Day 3': 93, None: 0} dcAlign=44 adrNear=150 lqpPoke=55 filters={'all': 703, 'fx_only': 22, 'dc_skip2': 278, 'dc_align': 44, 'adr_near': 150, 'dc_skip2_adrnear': 51}

## My TRAIN-HALF findings (Buffy's half, ranked by TRAIN net R, n_train >= 15)
### C3_adr (events train~273)
- C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:day: TRAIN n=25 avgNetR=+1.038 avgNet=+51.90 PF=7.14 win=32.0% risk=50
- C3_adr / filter:dc_skip2_adrnear / SL50 / TP=nearestLQP / exit:3d: TRAIN n=25 avgNetR=+0.962 avgNet=+48.08 PF=4.27 win=40.0% risk=50
- C3_adr / filter:dc_skip2_adrnear / SL=ext+3 / TP=nearestLQP / exit:day: TRAIN n=25 avgNetR=+0.905 avgNet=+47.32 PF=5.87 win=28.0% risk=46
- C3_adr / filter:dc_skip2_adrnear / SL=ext+5 / TP=nearestLQP / exit:day: TRAIN n=25 avgNetR=+0.901 avgNet=+47.88 PF=5.75 win=28.0% risk=48
- C3_adr / filter:dc_skip2_adrnear / SL40 / TP=nearestLQP / exit:day: TRAIN n=25 avgNetR=+0.876 avgNet=+35.06 PF=4.30 win=24.0% risk=40
- C3_adr / filter:dc_skip2_adrnear / SL60 / TP=nearestLQP / exit:day: TRAIN n=25 avgNetR=+0.845 avgNet=+50.70 PF=6.25 win=32.0% risk=60
### Q_OVR (events train~690)
- Q_OVR / filter:dc_align / SL=ext+5 / TP=qtarget / exit:day: TRAIN n=50 avgNetR=+0.640 avgNet=+10.47 PF=1.35 win=20.0% risk=46
- Q_OVR / filter:dc_align / SL=ext+5 / TP=qtarget / exit:3d: TRAIN n=50 avgNetR=+0.543 avgNet=+6.44 PF=1.20 win=20.0% risk=46
- Q_OVR / filter:dc_align / SL=ext+10 / TP=qtarget / exit:day: TRAIN n=50 avgNetR=+0.430 avgNet=+11.18 PF=1.34 win=20.0% risk=51
- Q_OVR / filter:dc_align / SL27 / TP=qtarget / exit:3d: TRAIN n=50 avgNetR=+0.403 avgNet=+10.87 PF=1.49 win=12.0% risk=27
- Q_OVR / filter:dc_align / SL=ext+10 / TP=qtarget / exit:3d: TRAIN n=50 avgNetR=+0.385 avgNet=+8.73 PF=1.26 win=22.0% risk=51
- Q_OVR / filter:dc_align / SL40 / TP150 / exit:3d: TRAIN n=53 avgNetR=+0.334 avgNet=+13.35 PF=1.50 win=24.5% risk=40
### Q_HES (events train~659)
- Q_HES / filter:dc_align / SL=ext+5 / TP150 / exit:3d: TRAIN n=53 avgNetR=+0.433 avgNet=+11.18 PF=1.28 win=32.1% risk=68
- Q_HES / filter:dc_align / SL40 / TP150 / exit:3d: TRAIN n=53 avgNetR=+0.390 avgNet=+15.62 PF=1.56 win=26.4% risk=40
- Q_HES / filter:dc_align / SL=ext+10 / TP150 / exit:3d: TRAIN n=53 avgNetR=+0.368 avgNet=+11.45 PF=1.27 win=34.0% risk=72
- Q_HES / filter:dc_align / SL27 / TP150 / exit:3d: TRAIN n=53 avgNetR=+0.358 avgNet=+9.67 PF=1.44 win=18.9% risk=27
- Q_HES / filter:dc_align / SL27 / TP150 / exit:day: TRAIN n=53 avgNetR=+0.330 avgNet=+8.91 PF=1.44 win=18.9% risk=27
- Q_HES / filter:dc_align / SL=ext+5 / TP150 / exit:day: TRAIN n=53 avgNetR=+0.293 avgNet=+8.71 PF=1.22 win=32.1% risk=68
### Q_HALF (events train~680)
- Q_HALF / filter:dc_align / SL40 / TP150 / exit:day: TRAIN n=50 avgNetR=+0.168 avgNet=+6.74 PF=1.23 win=24.0% risk=40
- Q_HALF / filter:dc_align / SL40 / TP150 / exit:3d: TRAIN n=51 avgNetR=+0.151 avgNet=+6.05 PF=1.20 win=23.5% risk=40
- Q_HALF / filter:dc_align / SL=ext+10 / TP150 / exit:3d: TRAIN n=51 avgNetR=+0.088 avgNet=-6.15 PF=0.87 win=27.5% risk=72
- Q_HALF / filter:dc_align / SL27 / TP150 / exit:3d: TRAIN n=51 avgNetR=+0.059 avgNet=+1.60 PF=1.07 win=15.7% risk=27
- Q_HALF / filter:dc_align / SL=ext+10 / TP=qtarget / exit:3d: TRAIN n=51 avgNetR=+0.044 avgNet=-5.30 PF=0.85 win=37.3% risk=72
- Q_HALF / filter:dc_align / SL=ext+10 / TP2R / exit:day: TRAIN n=50 avgNetR=+0.040 avgNet=-1.19 PF=0.98 win=32.0% risk=73
### Q_3DAY (events train~13)
- no eligible settings
### Q_FAIL (events train~499)
- Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d: TRAIN n=39 avgNetR=+1.146 avgNet=+30.93 PF=2.54 win=23.1% risk=27
- Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:3d: TRAIN n=39 avgNetR=+0.860 avgNet=+34.42 PF=2.28 win=25.6% risk=40
- Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:day: TRAIN n=39 avgNetR=+0.719 avgNet=+19.40 PF=1.95 win=17.9% risk=27
- Q_FAIL / filter:dc_align / SL27 / TP150 / exit:3d: TRAIN n=41 avgNetR=+0.574 avgNet=+15.51 PF=1.76 win=22.0% risk=27
- Q_FAIL / filter:dc_align / SL40 / TP150 / exit:3d: TRAIN n=41 avgNetR=+0.505 avgNet=+20.21 PF=1.76 win=29.3% risk=40
- Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:day: TRAIN n=39 avgNetR=+0.501 avgNet=+20.03 PF=1.76 win=20.5% risk=40
### Q_CONT (events train~699)
- Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:3d: TRAIN n=52 avgNetR=+0.463 avgNet=+18.51 PF=1.64 win=19.2% risk=40
- Q_CONT / filter:dc_align / SL40 / TP150 / exit:3d: TRAIN n=52 avgNetR=+0.431 avgNet=+17.25 PF=1.65 win=26.9% risk=40
- Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:day: TRAIN n=52 avgNetR=+0.326 avgNet=+13.02 PF=1.46 win=15.4% risk=40
- Q_CONT / filter:dc_align / SL40 / TP150 / exit:day: TRAIN n=52 avgNetR=+0.295 avgNet=+11.79 PF=1.45 win=23.1% risk=40
- Q_CONT / filter:dc_skip2_adrnear / SL40 / TP=qtarget / exit:3d: TRAIN n=30 avgNetR=+0.252 avgNet=+10.07 PF=1.51 win=6.7% risk=40
- Q_CONT / filter:dc_skip2_adrnear / SL40 / TP2R / exit:3d: TRAIN n=30 avgNetR=+0.217 avgNet=+8.69 PF=1.48 win=26.7% risk=40
### Q_WAVE (events train~376)
- Q_WAVE / filter:dc_align / SL=ext+5 / TP2R / exit:24h: TRAIN n=29 avgNetR=+0.707 avgNet=+157.70 PF=3.25 win=48.3% risk=198
- Q_WAVE / filter:dc_align / SL=ext+10 / TP2R / exit:24h: TRAIN n=29 avgNetR=+0.704 avgNet=+160.63 PF=3.23 win=48.3% risk=203
- Q_WAVE / filter:dc_align / SL=ext+5 / TP2R / exit:3d: TRAIN n=29 avgNetR=+0.606 avgNet=+151.39 PF=2.93 win=51.7% risk=198
- Q_WAVE / filter:dc_align / SL=ext+10 / TP2R / exit:3d: TRAIN n=29 avgNetR=+0.606 avgNet=+154.33 PF=2.92 win=51.7% risk=203
- Q_WAVE / filter:dc_align / SL40 / TP=qtarget / exit:24h: TRAIN n=26 avgNetR=+0.380 avgNet=+15.22 PF=1.63 win=42.3% risk=40
- Q_WAVE / filter:dc_align / SL40 / TP=qtarget / exit:3d: TRAIN n=26 avgNetR=+0.380 avgNet=+15.22 PF=1.63 win=42.3% risk=40

## What I need from you (your half of the work)
1) Your own findings from the TRAIN numbers: which model(s), filters, sides and settings you trust, and why. Name any logic or look-ahead risk you see in my coding.
2) Choose 2 to 4 of your own picks (you may pick any model from the list, any filter, side, SL, TP and exit from the menu above). Give each as one exact line:
PICK 1: name=<short name> | model=<C3_adr|Q_OVR|Q_HES|Q_HALF|Q_3DAY|Q_FAIL|Q_CONT|Q_WAVE> | filter=<filter id> | side=<both|HIGH|LOW> | sl=<fixed27|fixed40|fixed50|fixed60|struct3|struct5|struct10> | tp=<fixed50|fixed75|fixed100|fixed150|R1|R2|tgt|near> | exit=<day|24h|3d>
3) One sentence: what result on TEST would change your mind.
Keep the answer under 350 words. Your picks will be run verbatim by the same engine as Family G and shown next to my models.