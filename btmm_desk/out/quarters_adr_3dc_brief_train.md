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
- C3_adr: events=195 train=112 side={'HIGH': 62, 'LOW': 133} phase={'Day 1': 42, 'Day 2': 134, 'Day 3': 19, None: 0} dcAlign=11 adrNear=49 lqpPoke=21 filters={'all': 195, 'fx_only': 57, 'dc_skip2': 61, 'dc_day3': 19, 'dc_day1': 42, 'dc_align': 11, 'prev_day3': 18, 'adr_near': 49, 'lqp_poke': 21, 'dc_skip2_adrnear': 18, 'dc_align_adrnear': 3}
- Q_OVR: events=1207 train=690 side={'HIGH': 594, 'LOW': 613} phase={'Day 1': 247, 'Day 2': 765, 'Day 3': 148, None: 47} dcAlign=74 adrNear=64 lqpPoke=1207 filters={'all': 1207, 'fx_only': 195, 'dc_skip2': 442, 'dc_align': 74, 'adr_near': 64, 'dc_skip2_adrnear': 26}
- Q_HES: events=1192 train=659 side={'HIGH': 591, 'LOW': 601} phase={'Day 1': 253, 'Day 2': 739, 'Day 3': 136, None: 64} dcAlign=68 adrNear=78 lqpPoke=0 filters={'all': 1192, 'fx_only': 152, 'dc_skip2': 453, 'dc_align': 68, 'adr_near': 78, 'dc_skip2_adrnear': 31}
- Q_HALF: events=1230 train=680 side={'HIGH': 608, 'LOW': 622} phase={'Day 1': 273, 'Day 2': 738, 'Day 3': 141, None: 78} dcAlign=70 adrNear=72 lqpPoke=0 filters={'all': 1230, 'fx_only': 173, 'dc_skip2': 492, 'dc_align': 70, 'adr_near': 72, 'dc_skip2_adrnear': 26}
- Q_3DAY: events=24 train=13 side={'HIGH': 10, 'LOW': 14} phase={'Day 1': 4, 'Day 2': 8, 'Day 3': 4, None: 8} dcAlign=4 adrNear=8 lqpPoke=0 filters={'all': 24, 'fx_only': 17, 'dc_skip2': 16, 'dc_align': 4, 'adr_near': 8, 'dc_skip2_adrnear': 4}
- Q_FAIL: events=882 train=499 side={'HIGH': 444, 'LOW': 438} phase={'Day 1': 187, 'Day 2': 569, 'Day 3': 99, None: 27} dcAlign=58 adrNear=29 lqpPoke=301 filters={'all': 882, 'fx_only': 85, 'dc_skip2': 313, 'dc_align': 58, 'adr_near': 29, 'dc_skip2_adrnear': 11}
- Q_CONT: events=1211 train=699 side={'HIGH': 602, 'LOW': 609} phase={'Day 1': 245, 'Day 2': 755, 'Day 3': 142, None: 69} dcAlign=69 adrNear=55 lqpPoke=504 filters={'all': 1211, 'fx_only': 175, 'dc_skip2': 456, 'dc_align': 69, 'adr_near': 55, 'dc_skip2_adrnear': 23}
- Q_WAVE: events=706 train=376 side={'HIGH': 367, 'LOW': 339} phase={'Day 1': 154, 'Day 2': 463, 'Day 3': 79, None: 10} dcAlign=41 adrNear=148 lqpPoke=56 filters={'all': 706, 'fx_only': 23, 'dc_skip2': 243, 'dc_align': 41, 'adr_near': 148, 'dc_skip2_adrnear': 43}

## My TRAIN-HALF findings (Buffy's half, ranked by TRAIN net R, n_train >= 15)
### C3_adr (events train~112)
- C3_adr / filter:fx_only / SL27 / TP150 / exit:3d: TRAIN n=30 avgNetR=+0.704 avgNet=+19.00 PF=2.29 win=13.3% risk=27
- C3_adr / filter:fx_only / SL27 / TP=nearestLQP / exit:3d: TRAIN n=30 avgNetR=+0.615 avgNet=+16.60 PF=2.30 win=30.0% risk=27
- C3_adr / filter:fx_only / SL27 / TP100 / exit:3d: TRAIN n=30 avgNetR=+0.506 avgNet=+13.65 PF=1.93 win=20.0% risk=27
- C3_adr / filter:fx_only / SL27 / TP75 / exit:3d: TRAIN n=30 avgNetR=+0.447 avgNet=+12.05 PF=1.88 win=23.3% risk=27
- C3_adr / filter:fx_only / SL40 / TP150 / exit:3d: TRAIN n=30 avgNetR=+0.444 avgNet=+17.75 PF=2.03 win=13.3% risk=40
- C3_adr / filter:fx_only / SL40 / TP=nearestLQP / exit:3d: TRAIN n=30 avgNetR=+0.405 avgNet=+16.22 PF=2.12 win=30.0% risk=40
### Q_OVR (events train~690)
- Q_OVR / filter:dc_align / SL=ext+5 / TP2R / exit:day: TRAIN n=37 avgNetR=+0.112 avgNet=-2.46 PF=0.94 win=37.8% risk=58
- Q_OVR / filter:dc_align / SL=ext+10 / TP2R / exit:day: TRAIN n=37 avgNetR=+0.100 avgNet=-3.13 PF=0.93 win=32.4% risk=63
- Q_OVR / filter:dc_align / SL=ext+5 / TP1R / exit:day: TRAIN n=37 avgNetR=+0.096 avgNet=+1.59 PF=1.06 win=59.5% risk=58
- Q_OVR / filter:dc_align / SL=ext+5 / TP1R / exit:3d: TRAIN n=37 avgNetR=+0.096 avgNet=+1.59 PF=1.06 win=59.5% risk=58
- Q_OVR / filter:adr_near / SL40 / TP1R / exit:3d: TRAIN n=38 avgNetR=+0.095 avgNet=+3.80 PF=1.25 win=44.7% risk=40
- Q_OVR / filter:dc_align / SL=ext+10 / TP1R / exit:day: TRAIN n=37 avgNetR=+0.067 avgNet=-2.49 PF=0.92 win=56.8% risk=63
### Q_HES (events train~659)
- Q_HES / filter:adr_near / SL=ext+10 / TP150 / exit:day: TRAIN n=42 avgNetR=+0.425 avgNet=+9.74 PF=1.78 win=4.8% risk=26
- Q_HES / filter:adr_near / SL=ext+10 / TP=qtarget / exit:3d: TRAIN n=42 avgNetR=+0.417 avgNet=+7.24 PF=1.49 win=31.0% risk=26
- Q_HES / filter:adr_near / SL=ext+10 / TP100 / exit:day: TRAIN n=42 avgNetR=+0.387 avgNet=+8.23 PF=1.66 win=14.3% risk=26
- Q_HES / filter:dc_align / SL=ext+5 / TP150 / exit:3d: TRAIN n=34 avgNetR=+0.364 avgNet=+6.70 PF=1.17 win=29.4% risk=68
- Q_HES / filter:dc_align / SL=ext+10 / TP150 / exit:3d: TRAIN n=34 avgNetR=+0.343 avgNet=+8.80 PF=1.21 win=32.4% risk=74
- Q_HES / filter:adr_near / SL=ext+10 / TP=qtarget / exit:day: TRAIN n=42 avgNetR=+0.307 avgNet=+5.17 PF=1.41 win=21.4% risk=26
### Q_HALF (events train~680)
- Q_HALF / filter:adr_near / SL=ext+10 / TP150 / exit:day: TRAIN n=32 avgNetR=+0.208 avgNet=+13.71 PF=1.73 win=18.8% risk=37
- Q_HALF / filter:dc_align / SL27 / TP150 / exit:day: TRAIN n=35 avgNetR=+0.162 avgNet=+4.38 PF=1.20 win=14.3% risk=27
- Q_HALF / filter:dc_align / SL27 / TP100 / exit:3d: TRAIN n=35 avgNetR=+0.156 avgNet=+4.22 PF=1.20 win=25.7% risk=27
- Q_HALF / filter:dc_align / SL27 / TP150 / exit:3d: TRAIN n=35 avgNetR=+0.116 avgNet=+3.12 PF=1.14 win=14.3% risk=27
- Q_HALF / filter:dc_align / SL27 / TP2R / exit:day: TRAIN n=35 avgNetR=+0.086 avgNet=+2.33 PF=1.13 win=37.1% risk=27
- Q_HALF / filter:dc_align / SL27 / TP100 / exit:day: TRAIN n=35 avgNetR=+0.073 avgNet=+1.97 PF=1.10 win=20.0% risk=27
### Q_3DAY (events train~13)
- no eligible settings
### Q_FAIL (events train~499)
- Q_FAIL / filter:dc_align / SL27 / TP=qtarget / exit:3d: TRAIN n=28 avgNetR=+0.983 avgNet=+26.55 PF=2.28 win=21.4% risk=27
- Q_FAIL / filter:adr_near / SL27 / TP100 / exit:3d: TRAIN n=19 avgNetR=+0.914 avgNet=+24.68 PF=3.31 win=21.1% risk=27
- Q_FAIL / filter:dc_align / SL40 / TP=qtarget / exit:3d: TRAIN n=28 avgNetR=+0.866 avgNet=+34.65 PF=2.28 win=25.0% risk=40
- Q_FAIL / filter:adr_near / SL27 / TP150 / exit:3d: TRAIN n=19 avgNetR=+0.798 avgNet=+21.56 PF=2.77 win=10.5% risk=27
- Q_FAIL / filter:dc_align / SL=ext+5 / TP=qtarget / exit:3d: TRAIN n=28 avgNetR=+0.693 avgNet=+32.59 PF=1.75 win=35.7% risk=86
- Q_FAIL / filter:adr_near / SL=ext+5 / TP100 / exit:3d: TRAIN n=19 avgNetR=+0.675 avgNet=+22.90 PF=3.03 win=21.1% risk=46
### Q_CONT (events train~699)
- Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:3d: TRAIN n=34 avgNetR=+0.542 avgNet=+21.70 PF=1.76 win=20.6% risk=40
- Q_CONT / filter:dc_align / SL40 / TP=qtarget / exit:day: TRAIN n=34 avgNetR=+0.460 avgNet=+18.40 PF=1.67 win=17.6% risk=40
- Q_CONT / filter:adr_near / SL=ext+10 / TP150 / exit:3d: TRAIN n=34 avgNetR=+0.454 avgNet=+10.56 PF=1.92 win=8.8% risk=16
- Q_CONT / filter:adr_near / SL=ext+5 / TP150 / exit:3d: TRAIN n=34 avgNetR=+0.423 avgNet=+8.36 PF=1.93 win=8.8% risk=11
- Q_CONT / filter:adr_near / SL=ext+5 / TP150 / exit:day: TRAIN n=34 avgNetR=+0.391 avgNet=+8.09 PF=2.04 win=5.9% risk=11
- Q_CONT / filter:adr_near / SL=ext+10 / TP100 / exit:3d: TRAIN n=34 avgNetR=+0.373 avgNet=+7.10 PF=1.62 win=11.8% risk=16
### Q_WAVE (events train~376)
- Q_WAVE / filter:dc_skip2_adrnear / SL27 / TP150 / exit:24h: TRAIN n=21 avgNetR=+0.487 avgNet=+13.14 PF=1.59 win=23.8% risk=27
- Q_WAVE / filter:dc_skip2_adrnear / SL27 / TP150 / exit:3d: TRAIN n=21 avgNetR=+0.487 avgNet=+13.14 PF=1.59 win=23.8% risk=27
- Q_WAVE / filter:dc_align / SL=ext+10 / TP2R / exit:24h: TRAIN n=19 avgNetR=+0.408 avgNet=+106.23 PF=2.34 win=47.4% risk=171
- Q_WAVE / filter:dc_align / SL=ext+10 / TP2R / exit:3d: TRAIN n=19 avgNetR=+0.408 avgNet=+106.23 PF=2.34 win=47.4% risk=171
- Q_WAVE / filter:dc_align / SL=ext+5 / TP2R / exit:24h: TRAIN n=19 avgNetR=+0.407 avgNet=+104.12 PF=2.36 win=47.4% risk=166
- Q_WAVE / filter:dc_align / SL=ext+5 / TP2R / exit:3d: TRAIN n=19 avgNetR=+0.407 avgNet=+104.12 PF=2.36 win=47.4% risk=166

## What I need from you (your half of the work)
1) Your own findings from the TRAIN numbers: which model(s), filters, sides and settings you trust, and why. Name any logic or look-ahead risk you see in my coding.
2) Choose 2 to 4 of your own picks (you may pick any model from the list, any filter, side, SL, TP and exit from the menu above). Give each as one exact line:
PICK 1: name=<short name> | model=<C3_adr|Q_OVR|Q_HES|Q_HALF|Q_3DAY|Q_FAIL|Q_CONT|Q_WAVE> | filter=<filter id> | side=<both|HIGH|LOW> | sl=<fixed27|fixed40|fixed50|fixed60|struct3|struct5|struct10> | tp=<fixed50|fixed75|fixed100|fixed150|R1|R2|tgt|near> | exit=<day|24h|3d>
3) One sentence: what result on TEST would change your mind.
Keep the answer under 350 words. Your picks will be run verbatim by the same engine as Family G and shown next to my models.