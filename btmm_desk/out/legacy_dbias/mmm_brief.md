BTMM / MMM segment backtests, 4 months (E8 daily + 15m), 9 watchlist pairs, SL 27 pips, TP 50/100 pips. Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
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
- A1_asia_zone_fade TP50: n=72 W/L/T=15/30/27 win%=20.8 avg=+2.44 expR=+0.090 PF=1.2 tot=+175.8 DD=-142.9 net2=+0.44
- A1_asia_zone_fade TP100: n=72 W/L/T=1/30/41 win%=1.4 avg=+2.75 expR=+0.102 PF=1.23 tot=+197.9 DD=-182.8 net2=+0.75
- A2_asia_zone_reject TP50: n=212 W/L/T=29/89/94 win%=13.7 avg=-1.52 expR=-0.056 PF=0.88 tot=-322.6 DD=-609.4 net2=-3.52
- A2_asia_zone_reject TP100: n=212 W/L/T=7/92/113 win%=3.3 avg=-1.40 expR=-0.052 PF=0.89 tot=-297.1 DD=-584.2 net2=-3.40
- B1_prev_day_touch_fade TP50: n=971 W/L/T=152/691/128 win%=15.7 avg=-10.11 expR=-0.374 PF=0.48 tot=-9812.0 DD=-9818.4 net2=-12.11
- B1_prev_day_touch_fade TP100: n=971 W/L/T=80/716/175 win%=8.2 avg=-8.23 expR=-0.305 PF=0.59 tot=-7990.6 DD=-8053.4 net2=-10.23
- B2_prev_day_reject TP50: n=786 W/L/T=181/473/132 win%=23.0 avg=-3.34 expR=-0.124 PF=0.8 tot=-2623.0 DD=-2705.0 net2=-5.34
- B2_prev_day_reject TP100: n=786 W/L/T=93/516/177 win%=11.8 avg=-1.90 expR=-0.070 PF=0.9 tot=-1491.9 DD=-1545.1 net2=-3.90
- C1_adr_fade TP50: n=500 W/L/T=111/315/74 win%=22.2 avg=-3.32 expR=-0.123 PF=0.81 tot=-1658.3 DD=-2116.3 net2=-5.32
- C1_adr_fade TP100: n=500 W/L/T=47/331/122 win%=9.4 avg=-1.72 expR=-0.064 PF=0.91 tot=-859.1 DD=-1705.5 net2=-3.72
- C2_3x_adr_fade TP50: n=29 W/L/T=9/17/3 win%=31.0 avg=+0.80 expR=+0.030 PF=1.05 tot=+23.2 DD=-216.0 net2=-1.20
- C2_3x_adr_fade TP100: n=29 W/L/T=6/18/5 win%=20.7 avg=+7.02 expR=+0.260 PF=1.42 tot=+203.6 DD=-238.8 net2=+5.02
- C3_adr_rejection TP50: n=469 W/L/T=140/236/93 win%=29.9 avg=+4.11 expR=+0.152 PF=1.29 tot=+1928.1 DD=-636.3 net2=+2.11
- C3_adr_rejection TP100: n=469 W/L/T=67/257/145 win%=14.3 avg=+7.34 expR=+0.272 PF=1.48 tot=+3443.6 DD=-852.1 net2=+5.34
- D_nyc_reversal TP50: n=370 W/L/T=66/211/93 win%=17.8 avg=-4.58 expR=-0.170 PF=0.72 tot=-1693.6 DD=-1844.9 net2=-6.58
- D_nyc_reversal TP100: n=370 W/L/T=34/227/109 win%=9.2 avg=-4.03 expR=-0.149 PF=0.77 tot=-1492.6 DD=-1614.2 net2=-6.03
- E1_ema_cross_trend TP50: n=1051 W/L/T=285/698/68 win%=27.1 avg=-3.58 expR=-0.133 PF=0.8 tot=-3765.9 DD=-4265.3 net2=-5.58
- E1_ema_cross_trend TP100: n=1032 W/L/T=167/760/105 win%=16.2 avg=-1.30 expR=-0.048 PF=0.94 tot=-1340.3 DD=-4013.7 net2=-3.30
- E2_ema200_bounce TP50: n=1163 W/L/T=299/815/49 win%=25.7 avg=-5.47 expR=-0.203 PF=0.71 tot=-6365.5 DD=-6403.6 net2=-7.47
- E2_ema200_bounce TP100: n=1123 W/L/T=178/868/77 win%=15.9 avg=-3.29 expR=-0.122 PF=0.84 tot=-3695.2 DD=-3913.6 net2=-5.29
- F_rsi_sharkfin TP50: n=1165 W/L/T=300/802/63 win%=25.8 avg=-5.46 expR=-0.202 PF=0.71 tot=-6358.5 DD=-6580.3 net2=-7.46
- F_rsi_sharkfin TP100: n=1117 W/L/T=166/849/102 win%=14.9 avg=-3.61 expR=-0.134 PF=0.83 tot=-4030.8 DD=-4716.1 net2=-5.61

SIDE SPLIT (HIGH sells | LOW buys: n, win%, avg):
- A1_asia_zone_fade TP50: HIGH n=32 win%=18.8 avg=+2.79 | LOW n=40 win%=22.5 avg=+2.16
- A1_asia_zone_fade TP100: HIGH n=32 win%=0.0 avg=+2.05 | LOW n=40 win%=2.5 avg=+3.31
- A2_asia_zone_reject TP50: HIGH n=104 win%=18.3 avg=+4.62 | LOW n=108 win%=9.3 avg=-7.43
- A2_asia_zone_reject TP100: HIGH n=104 win%=5.8 avg=+5.38 | LOW n=108 win%=0.9 avg=-7.93
- B1_prev_day_touch_fade TP50: HIGH n=484 win%=15.1 avg=-9.80 | LOW n=487 win%=16.2 avg=-10.41
- B1_prev_day_touch_fade TP100: HIGH n=484 win%=8.7 avg=-7.44 | LOW n=487 win%=7.8 avg=-9.02
- B2_prev_day_reject TP50: HIGH n=395 win%=22.0 avg=-2.87 | LOW n=391 win%=24.0 avg=-3.81
- B2_prev_day_reject TP100: HIGH n=395 win%=11.1 avg=-2.26 | LOW n=391 win%=12.5 avg=-1.53
- C1_adr_fade TP50: HIGH n=248 win%=23.0 avg=-2.85 | LOW n=252 win%=21.4 avg=-3.78
- C1_adr_fade TP100: HIGH n=248 win%=9.7 avg=-2.37 | LOW n=252 win%=9.1 avg=-1.08
- C2_3x_adr_fade TP50: HIGH n=12 win%=50.0 avg=+13.61 | LOW n=17 win%=17.6 avg=-8.24
- C2_3x_adr_fade TP100: HIGH n=12 win%=50.0 avg=+38.61 | LOW n=17 win%=0.0 avg=-15.28
- C3_adr_rejection TP50: HIGH n=235 win%=31.1 avg=+5.91 | LOW n=234 win%=28.6 avg=+2.31
- C3_adr_rejection TP100: HIGH n=235 win%=14.9 avg=+8.36 | LOW n=234 win%=13.7 avg=+6.32
- D_nyc_reversal TP50: HIGH n=180 win%=20.0 avg=-1.65 | LOW n=190 win%=15.8 avg=-7.35
- D_nyc_reversal TP100: HIGH n=180 win%=11.1 avg=-0.66 | LOW n=190 win%=7.4 avg=-7.23
- E1_ema_cross_trend TP50: HIGH n=555 win%=29.5 avg=-1.80 | LOW n=496 win%=24.4 avg=-5.58
- E1_ema_cross_trend TP100: HIGH n=546 win%=17.9 avg=+0.55 | LOW n=486 win%=14.2 avg=-3.38
- E2_ema200_bounce TP50: HIGH n=579 win%=26.1 avg=-5.29 | LOW n=584 win%=25.3 avg=-5.66
- E2_ema200_bounce TP100: HIGH n=555 win%=15.5 avg=-4.01 | LOW n=568 win%=16.2 avg=-2.59
- F_rsi_sharkfin TP50: HIGH n=523 win%=30.4 avg=-1.59 | LOW n=642 win%=22.0 avg=-8.61
- F_rsi_sharkfin TP100: HIGH n=499 win%=17.8 avg=+1.04 | LOW n=618 win%=12.5 avg=-7.36

ROBUSTNESS (rows with n>=30; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- A1_asia_zone_fade_TP50: Sep=4.83 Oct=1.89 Nov=-2.35 Dec=2.95 | w/o best(GBPCHF)=-0.58 | pos pairs=2/3
- A1_asia_zone_fade_TP100: Sep=3.48 Oct=4.06 Nov=0.83 Dec=1.44 | w/o best(GBPJPY)=+1.33 | pos pairs=2/3
- A2_asia_zone_reject_TP50: Sep=-2.24 Oct=-1.7 Nov=-1.56 Dec=3.24 | w/o best(GBPCHF)=-2.17 | pos pairs=0/3
- A2_asia_zone_reject_TP100: Sep=-2.67 Oct=-1.36 Nov=2.1 Dec=-1.24 | w/o best(GBPJPY)=-1.98 | pos pairs=1/3
- B1_prev_day_touch_fade_TP50: Sep=-9.47 Oct=-7.49 Nov=-12.64 Dec=-12.9 | w/o best(GBPCHF)=-11.11 | pos pairs=0/9
- B1_prev_day_touch_fade_TP100: Sep=-7.21 Oct=-5.26 Nov=-11.1 Dec=-9.88 | w/o best(GBPUSD)=-9.10 | pos pairs=0/9
- B2_prev_day_reject_TP50: Sep=-2.31 Oct=-1.28 Nov=-5.33 Dec=-3.4 | w/o best(GBPUSD)=-3.87 | pos pairs=3/9
- B2_prev_day_reject_TP100: Sep=0.68 Oct=0.21 Nov=-3.57 Dec=-2.17 | w/o best(GBPUSD)=-2.45 | pos pairs=3/9
- C1_adr_fade_TP50: Sep=1.85 Oct=-4.94 Nov=-7.69 Dec=-6.47 | w/o best(GBPCHF)=-5.56 | pos pairs=3/9
- C1_adr_fade_TP100: Sep=2.73 Oct=-1.49 Nov=-8.13 Dec=-2.02 | w/o best(GBPCHF)=-3.59 | pos pairs=4/9
- C3_adr_rejection_TP50: Sep=7.43 Oct=-2.92 Nov=7.32 Dec=2.93 | w/o best(GBPCHF)=+2.53 | pos pairs=6/9
- C3_adr_rejection_TP100: Sep=10.82 Oct=-0.9 Nov=12.44 Dec=3.67 | w/o best(GBPJPY)=+6.16 | pos pairs=7/9
- D_nyc_reversal_TP50: Sep=-4.0 Oct=-2.84 Nov=-8.24 Dec=-1.43 | w/o best(GBPJPY)=-5.67 | pos pairs=4/9
- D_nyc_reversal_TP100: Sep=-4.72 Oct=-1.68 Nov=-3.51 Dec=-7.87 | w/o best(GBPJPY)=-5.13 | pos pairs=3/9
- E1_ema_cross_trend_TP50: Sep=-5.34 Oct=-6.43 Nov=-0.42 Dec=1.8 | w/o best(GBPUSD)=-4.28 | pos pairs=4/9
- E1_ema_cross_trend_TP100: Sep=-3.93 Oct=-4.4 Nov=0.57 Dec=9.72 | w/o best(SP)=-2.12 | pos pairs=4/9
- E2_ema200_bounce_TP50: Sep=-5.48 Oct=-5.22 Nov=-7.2 Dec=-3.99 | w/o best(SP)=-6.12 | pos pairs=3/9
- E2_ema200_bounce_TP100: Sep=-3.39 Oct=-2.44 Nov=-5.18 Dec=-3.5 | w/o best(SP)=-3.73 | pos pairs=3/9
- F_rsi_sharkfin_TP50: Sep=-4.3 Oct=-5.55 Nov=-7.33 Dec=-6.16 | w/o best(GBPUSD)=-6.22 | pos pairs=3/9
- F_rsi_sharkfin_TP100: Sep=-3.25 Oct=-4.77 Nov=-4.01 Dec=-5.7 | w/o best(GBPUSD)=-4.11 | pos pairs=3/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) which of these MMM segments, if any, shows a credible edge rather than 4-month noise; (2) biggest weaknesses/data-mining risks in these 11 models; (3) which 2 models to combine or refine and how; (4) math/logic errors. Use your role format, max 200 words.