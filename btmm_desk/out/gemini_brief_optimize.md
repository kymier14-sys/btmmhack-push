# Brief: notes strategy + ICT Judas own-parameter optimization (2026-12-22)

Data: E8 15m candles, 9 watchlist pairs, window 2026-08-23 .. 2026-12-22 (18 weeks). TRAIN = entries before 2026-11-01; TEST = entries from 2026-11-01. Cost 2 pips deducted; worst-case fill (SL first if a candle holds both). Notes sessions in New York local time (DST aware); ICT J2-J4 fixed UTC windows.

## Strategy A: handwritten "Easy Street" notes coded as rules
- A1 N1_notes_london: Asia box 20:00-23:00 NY -> vector out -> leg 1 extreme -> W/M leg 2 less extreme (30-120 min after leg 1) -> entry at 15m close through the trough/crest between legs; entries 03:00-06:00 NY.
- A2 N2_notes_ny: London morning range 03:00-06:00 NY -> vector out -> same second-leg entry; entries 09:00-12:00 NY ("Type 22 LON/NY").
- Detection variants: std, tight, retest (leg 2 reaches box edge), poke5 (leg 2 pokes 5 pips beyond box). Not coded: 45-degree D1 trend line, Sweet Spots zones, pivots/TDI, sketch patterns (no numeric rules); EMA200/cross already tested negative earlier.

Own grid (NOT the sole trader's SL27/40 and TP50/100/150 pairs): SL fixed 10/15/20/27/40/60 pips or beyond leg/sweep extreme +3/+5/+10; TP 1R/1.5R/2R/3R, fixed 30/50/75/100/150, or opposite side of box/range; side both/HIGH/LOW; exits London end (06:00 NY), NY noon, NY close (17:00 NY) for notes; UTC day close for ICT.
Ranking: net R = (gross pips - 2) / stop pips (fair across pairs because index/BTC structural stops are wide). Robust = train and test both positive. Breadth-qualified = also >=7/9 pairs positive in netR, >=4/5 months positive in netR, positive without best pair, n>=60.

## Baselines (std detection, both sides)
A1 N1: SL ext+5 TP2R exit London end n=248, -0.018R, +20.77 pips, PF1.65; exit NY noon +0.097R, +29.27 pips, PF1.36; SL27 TP50 -0.202R, -5.46 pips; SL40 TP100 +0.025R, +0.98 pips.
A2 N2: SL ext+5 TP2R exit NY noon n=269, -0.010R, -8.77 pips, PF0.86; SL27 TP50 -0.225R, -6.07 pips; SL40 TP100 -0.231R, -9.25 pips.

## Sweep results
A1 N1: 3240 settings, 663 positive in both halves, train/test correlation 0.42.
- Featured (breadth-qualified): det poke5, fixed SL15, fixed TP150, exit NY close, sells only. TRAIN n=62 R+0.444 (+6.66 pips, PF1.52) | TEST n=43 R+0.380 (+5.69 pips, PF1.41) | FULL n=105 R+0.418, +6.27 net pips/trade, PF1.47, win 8.6% (9 TP, 82 SL, 14 time exit avg +51 net pips), months 4/5 positive netR (Aug -1.13R; Sep +0.73, Oct +0.25, Nov +0.39, Dec +0.37), pairs 7/9 positive netR (NSDQ -0.31R, GBPJPY -1.00R), without best pair GBPUSD +0.316R.
- Neighbours: tight SL15 TP150 NY close n=91 +0.454R (6/9 pairs); retest SL15 TP150 n=75 +0.510R (5/9 pairs).

A2 N2: 2160 settings, 169 positive in both halves, train/test correlation 0.17.
- Featured (breadth-qualified): det retest, structural SL = leg-1 extreme +10 pips, TP 1R, exit NY close, buys only. TRAIN n=43 R+0.160 (+16.34 pips, PF1.35) | TEST n=33 R+0.210 (+51.97 pips, PF1.81) | FULL n=76 R+0.182, +31.81 net pips/trade, PF1.59, win 27.6% (21 TP, 9 SL, 46 time exit avg +8.24 net pips), months 5/5 positive netR (Aug +0.13, Sep +0.28, Oct +0.09, Nov +0.20, Dec +0.24) BUT October net pips -29.85, pairs 9/9 positive netR, without best pair NIKKEI +0.144R. Average risk 264 pips, median 140.
- Neighbours: SL ext+3/+5 TP1R NY close +0.171R; SL ext+10 TP=range exit NY noon n=70 +0.142R, PF2.12, 5/5 months, 8/9 pairs; SL60 TP=range NY close n=70 +0.303R but 3/5 months, 6/9 pairs.

## Strategy B: ICT Judas swing (4 models, 270 own settings each)
- J1 strict ICT rule: 0/270 positive in both halves; baseline SL27 TP50 -0.280R (-7.55 pips).
- J2 London sweep + MSS: 6/270 positive in both; featured sells only SL27 TP100 UTC-day: TRAIN +0.069R | TEST +0.135R | FULL n=153 +0.095R, +2.55 net pips, PF1.14, months 3/5, pairs 5/9, without best pair +0.029R.
- J3 London sweep rejection: 8/270 positive in both; featured sells only SL40 TP3R UTC-day: TRAIN +0.068R | TEST +0.045R | FULL n=305 +0.058R, +2.33 net pips, PF1.10, months 3/5, pairs 7/9, without best pair +0.026R.
- J4 NY sweep + MSS: 0/270 positive in both; baseline SL40 TP100 -0.141R.
- J2/J3 do not pass the breadth test.

## Red-team questions
1) Do the notes settings (A1 sells SL15/TP150; A2 buys structural SL ext+10, TP1R) look like credible small edges or likely overfit from large sweeps?
2) Is A2's pattern (5/5 months positive in netR but October negative in net pips) a serious warning?
3) Is any ICT Judas variant worth keeping, or should the desk drop ICT Judas?
