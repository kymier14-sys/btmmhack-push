BTMM / MMM segment backtests, 4 months (E8 daily + 15m), 9 watchlist pairs, SL 40 pips, TP 100/150 pips. Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
Worst-case intrabar fill (SL first if both hit in one candle); gross before costs; net = avg pips - 2.
Previous test: raw first-touch fade at last week high/low (M1) and breakout (M5) lost; wick-reject at LWH/LWL was near break-even at TP50 and slightly positive at TP100.

NEW MODELS TESTED (all standalone; see report for definitions):
- A1_asia_zone_fade: Asia stop hunt: FX only, Asian range <=50 pips, sell at range high +25 pips / buy at range low -25 pips in London window (07:00-13:00 UTC), limit-at-level entry
- A2_asia_zone_reject: Asia stop hunt with confirmation: FX only, London candle pokes past the Asian range (<=50 pips) and closes back inside, entry at close
- B1_prev_day_touch_fade: High/Low test: first touch of yesterday's high/low in 07:00-20:00 UTC, fade at the level
- B2_prev_day_reject: High/Low test with confirmation: candle pokes past yesterday's high/low and closes back, entry at close
- C1_adr_fade: ADR exhaustion: first touch of day open +/- 1x ADR(14), fade at the level
- C2_3x_adr_fade: 3x ADR target: first touch of day open +/- 3x ADR(14), fade at the level
- C3_adr_rejection: ADR exhaustion with confirmation: candle pokes past day open +/- ADR(14) and closes back inside, entry at close
- D_nyc_reversal: NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme
- E1_ema_cross_trend: EMA 5/13 cross with close above EMA50+EMA200 (long) or below both (short), 07:00-17:00 UTC, one trade at a time, max hold 24h
- E2_ema200_bounce: EMA200 bounce: pullback to EMA200 that closes back on the same side, 07:00-20:00 UTC, one trade at a time, max hold 24h
- F_rsi_sharkfin: RSI(14) cross back below 70 (short) / above 30 (long), 07:00-20:00 UTC, one trade at a time, max hold 24h

OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):
- A1_asia_zone_fade TP100: n=72 W/L/T=1/19/52 win%=1.4 avg=+2.47 expR=+0.062 PF=1.18 tot=+177.9 DD=-191.4 net2=+0.47
- A1_asia_zone_fade TP150: n=72 W/L/T=0/19/53 win%=0.0 avg=+2.43 expR=+0.061 PF=1.18 tot=+175.0 DD=-191.4 net2=+0.43
- A2_asia_zone_reject TP100: n=215 W/L/T=7/46/162 win%=3.3 avg=+0.80 expR=+0.020 PF=1.06 tot=+171.2 DD=-515.8 net2=-1.20
- A2_asia_zone_reject TP150: n=215 W/L/T=2/46/167 win%=0.9 avg=+0.96 expR=+0.024 PF=1.07 tot=+205.6 DD=-549.8 net2=-1.04
- B1_prev_day_touch_fade TP100: n=725 W/L/T=87/456/182 win%=12.0 avg=-10.07 expR=-0.252 PF=0.62 tot=-7304.2 DD=-7426.8 net2=-12.07
- B1_prev_day_touch_fade TP150: n=725 W/L/T=53/476/196 win%=7.3 avg=-10.69 expR=-0.267 PF=0.61 tot=-7751.4 DD=-8067.5 net2=-12.69
- B2_prev_day_reject TP100: n=596 W/L/T=100/322/174 win%=16.8 avg=-1.63 expR=-0.041 PF=0.93 tot=-970.6 DD=-2086.3 net2=-3.63
- B2_prev_day_reject TP150: n=596 W/L/T=62/346/188 win%=10.4 avg=-2.81 expR=-0.070 PF=0.89 tot=-1675.2 DD=-2634.6 net2=-4.81
- C1_adr_fade TP100: n=223 W/L/T=33/130/60 win%=14.8 avg=-5.29 expR=-0.132 PF=0.78 tot=-1178.8 DD=-1506.9 net2=-7.29
- C1_adr_fade TP150: n=223 W/L/T=22/136/65 win%=9.9 avg=-4.39 expR=-0.110 PF=0.82 tot=-979.5 DD=-1445.8 net2=-6.39
- C2_3x_adr_fade TP100: n=7 W/L/T=1/6/0 win%=14.3 avg=-20.00 expR=-0.500 PF=0.42 tot=-140.0 DD=-160.0 net2=-22.00
- C2_3x_adr_fade TP150: n=7 W/L/T=1/6/0 win%=14.3 avg=-12.86 expR=-0.321 PF=0.62 tot=-90.0 DD=-160.0 net2=-14.86
- C3_adr_rejection TP100: n=195 W/L/T=25/110/60 win%=12.8 avg=-6.23 expR=-0.156 PF=0.73 tot=-1215.7 DD=-1821.0 net2=-8.23
- C3_adr_rejection TP150: n=195 W/L/T=19/112/64 win%=9.7 avg=-2.94 expR=-0.074 PF=0.88 tot=-573.9 DD=-1579.1 net2=-4.94
- D_nyc_reversal TP100: n=158 W/L/T=21/87/50 win%=13.3 avg=-5.19 expR=-0.130 PF=0.77 tot=-819.6 DD=-983.8 net2=-7.19
- D_nyc_reversal TP150: n=158 W/L/T=16/89/53 win%=10.1 avg=-2.87 expR=-0.072 PF=0.88 tot=-454.0 DD=-878.8 net2=-4.87
- E1_ema_cross_trend TP100: n=1000 W/L/T=213/660/127 win%=21.3 avg=-3.17 expR=-0.079 PF=0.88 tot=-3170.2 DD=-5888.2 net2=-5.17
- E1_ema_cross_trend TP150: n=994 W/L/T=161/692/141 win%=16.2 avg=-0.74 expR=-0.018 PF=0.97 tot=-734.1 DD=-5133.8 net2=-2.74
- E2_ema200_bounce TP100: n=1048 W/L/T=227/724/97 win%=21.7 avg=-4.08 expR=-0.102 PF=0.85 tot=-4277.1 DD=-5552.1 net2=-6.08
- E2_ema200_bounce TP150: n=1024 W/L/T=167/745/112 win%=16.3 avg=-1.53 expR=-0.038 PF=0.95 tot=-1571.2 DD=-3106.1 net2=-3.53
- F_rsi_sharkfin TP100: n=1085 W/L/T=210/749/126 win%=19.4 avg=-6.34 expR=-0.159 PF=0.77 tot=-6881.7 DD=-7765.8 net2=-8.34
- F_rsi_sharkfin TP150: n=1063 W/L/T=147/770/146 win%=13.8 avg=-4.51 expR=-0.113 PF=0.85 tot=-4795.4 DD=-5923.0 net2=-6.51

SIDE SPLIT (HIGH sells | LOW buys: n, win%, avg):
- A1_asia_zone_fade TP100: HIGH n=32 win%=0.0 avg=+4.80 | LOW n=40 win%=2.5 avg=+0.61
- A1_asia_zone_fade TP150: HIGH n=32 win%=0.0 avg=+4.80 | LOW n=40 win%=0.0 avg=+0.54
- A2_asia_zone_reject TP100: HIGH n=106 win%=5.7 avg=+6.70 | LOW n=109 win%=0.9 avg=-4.95
- A2_asia_zone_reject TP150: HIGH n=106 win%=1.9 avg=+6.96 | LOW n=109 win%=0.0 avg=-4.88
- B1_prev_day_touch_fade TP100: HIGH n=348 win%=14.4 avg=-7.09 | LOW n=377 win%=9.8 avg=-12.83
- B1_prev_day_touch_fade TP150: HIGH n=348 win%=8.0 avg=-8.47 | LOW n=377 win%=6.6 avg=-12.74
- B2_prev_day_reject TP100: HIGH n=285 win%=18.2 avg=+0.37 | LOW n=311 win%=15.4 avg=-3.46
- B2_prev_day_reject TP150: HIGH n=285 win%=9.1 avg=-3.36 | LOW n=311 win%=11.6 avg=-2.30
- C1_adr_fade TP100: HIGH n=75 win%=13.3 avg=-5.07 | LOW n=148 win%=15.5 avg=-5.39
- C1_adr_fade TP150: HIGH n=75 win%=9.3 avg=-4.48 | LOW n=148 win%=10.1 avg=-4.35
- C3_adr_rejection TP100: HIGH n=62 win%=16.1 avg=+1.24 | LOW n=133 win%=11.3 avg=-9.72
- C3_adr_rejection TP150: HIGH n=62 win%=12.9 avg=+5.14 | LOW n=133 win%=8.3 avg=-6.71
- D_nyc_reversal TP100: HIGH n=84 win%=16.7 avg=+0.53 | LOW n=74 win%=9.5 avg=-11.67
- D_nyc_reversal TP150: HIGH n=84 win%=13.1 avg=+2.45 | LOW n=74 win%=6.8 avg=-8.91
- E1_ema_cross_trend TP100: HIGH n=527 win%=23.3 avg=-0.57 | LOW n=473 win%=19.0 avg=-6.07
- E1_ema_cross_trend TP150: HIGH n=524 win%=17.2 avg=+1.35 | LOW n=470 win%=15.1 avg=-3.07
- E2_ema200_bounce TP100: HIGH n=520 win%=20.4 avg=-6.06 | LOW n=528 win%=22.9 avg=-2.14
- E2_ema200_bounce TP150: HIGH n=507 win%=15.2 avg=-3.25 | LOW n=517 win%=17.4 avg=+0.15
- F_rsi_sharkfin TP100: HIGH n=484 win%=21.9 avg=-1.59 | LOW n=601 win%=17.3 avg=-10.17
- F_rsi_sharkfin TP150: HIGH n=479 win%=15.9 avg=+1.22 | LOW n=584 win%=12.2 avg=-9.21

ROBUSTNESS (rows with n>=30; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- A1_asia_zone_fade_TP100: Sep=3.72 Oct=6.56 Nov=-4.77 Dec=3.7 | w/o best(GBPCHF)=-0.41 | pos pairs=2/3
- A1_asia_zone_fade_TP150: Sep=3.72 Oct=6.35 Nov=-4.77 Dec=3.7 | w/o best(GBPCHF)=-0.47 | pos pairs=2/3
- A2_asia_zone_reject_TP100: Sep=-3.03 Oct=0.05 Nov=5.62 Dec=2.79 | w/o best(GBPJPY)=-1.24 | pos pairs=1/3
- A2_asia_zone_reject_TP150: Sep=-3.71 Oct=1.12 Nov=4.89 Dec=4.07 | w/o best(GBPJPY)=-1.27 | pos pairs=1/3
- B1_prev_day_touch_fade_TP100: Sep=-7.87 Oct=-6.77 Nov=-17.35 Dec=-10.99 | w/o best(GBPCHF)=-11.50 | pos pairs=1/9
- B1_prev_day_touch_fade_TP150: Sep=-7.88 Oct=-8.58 Nov=-16.33 Dec=-14.39 | w/o best(GBPCHF)=-12.25 | pos pairs=1/9
- B2_prev_day_reject_TP100: Sep=-0.8 Oct=-1.97 Nov=-4.59 Dec=-1.2 | w/o best(DOW)=-2.70 | pos pairs=3/9
- B2_prev_day_reject_TP150: Sep=-3.97 Oct=-5.14 Nov=-2.17 Dec=0.04 | w/o best(GBPCHF)=-3.63 | pos pairs=2/9
- C1_adr_fade_TP100: Sep=-3.42 Oct=-1.1 Nov=-8.24 Dec=-4.75 | w/o best(GBPCHF)=-6.58 | pos pairs=3/9
- C1_adr_fade_TP150: Sep=0.08 Oct=-2.08 Nov=-7.24 Dec=-4.87 | w/o best(GBPJPY)=-5.85 | pos pairs=3/9
- C3_adr_rejection_TP100: Sep=7.75 Oct=-8.86 Nov=-12.12 Dec=-14.19 | w/o best(DOW)=-8.81 | pos pairs=3/9
- C3_adr_rejection_TP150: Sep=12.9 Oct=-4.78 Nov=-10.09 Dec=-13.71 | w/o best(DOW)=-6.61 | pos pairs=4/9
- D_nyc_reversal_TP100: Sep=-2.47 Oct=-3.51 Nov=-11.97 Dec=-14.03 | w/o best(NIKKEI)=-6.39 | pos pairs=5/9
- D_nyc_reversal_TP150: Sep=-0.23 Oct=-4.52 Nov=-7.68 Dec=-10.69 | w/o best(NIKKEI)=-5.27 | pos pairs=5/9
- E1_ema_cross_trend_TP100: Sep=-7.3 Oct=-6.81 Nov=0.57 Dec=7.73 | w/o best(DAX)=-4.99 | pos pairs=4/9
- E1_ema_cross_trend_TP150: Sep=-9.22 Oct=-2.66 Nov=5.32 Dec=11.03 | w/o best(DAX)=-2.88 | pos pairs=3/9
- E2_ema200_bounce_TP100: Sep=-4.44 Oct=-1.77 Nov=-7.18 Dec=-8.24 | w/o best(SP)=-4.61 | pos pairs=4/9
- E2_ema200_bounce_TP150: Sep=-4.11 Oct=1.34 Nov=-2.13 Dec=-5.66 | w/o best(DOW)=-3.38 | pos pairs=4/9
- F_rsi_sharkfin_TP100: Sep=-5.51 Oct=-8.35 Nov=-7.62 Dec=-8.21 | w/o best(GBPUSD)=-7.03 | pos pairs=3/9
- F_rsi_sharkfin_TP150: Sep=-3.82 Oct=-3.18 Nov=-10.53 Dec=-4.79 | w/o best(GBPJPY)=-5.16 | pos pairs=3/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) which of these MMM segments, if any, shows a credible edge rather than 4-month noise; (2) biggest weaknesses/data-mining risks in these 11 models; (3) which 2 models to combine or refine and how; (4) math/logic errors. Use your role format, max 200 words.