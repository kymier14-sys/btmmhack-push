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
- A2_asia_zone_reject TP50: n=215 W/L/T=29/90/96 win%=13.5 avg=-1.58 expR=-0.059 PF=0.88 tot=-340.1 DD=-609.4 net2=-3.58
- A2_asia_zone_reject TP100: n=215 W/L/T=7/93/115 win%=3.3 avg=-1.46 expR=-0.054 PF=0.89 tot=-314.6 DD=-584.2 net2=-3.46
- B1_prev_day_touch_fade TP50: n=725 W/L/T=120/502/103 win%=16.6 avg=-8.99 expR=-0.333 PF=0.53 tot=-6521.2 DD=-6621.2 net2=-10.99
- B1_prev_day_touch_fade TP100: n=725 W/L/T=67/522/136 win%=9.2 avg=-6.90 expR=-0.255 PF=0.65 tot=-4999.2 DD=-5321.4 net2=-8.90
- B2_prev_day_reject TP50: n=596 W/L/T=126/365/105 win%=21.1 avg=-4.41 expR=-0.163 PF=0.74 tot=-2627.5 DD=-2801.8 net2=-6.41
- B2_prev_day_reject TP100: n=596 W/L/T=76/386/134 win%=12.8 avg=-0.99 expR=-0.037 PF=0.94 tot=-591.6 DD=-1581.3 net2=-2.99
- C1_adr_fade TP50: n=223 W/L/T=43/136/44 win%=19.3 avg=-5.15 expR=-0.191 PF=0.7 tot=-1148.0 DD=-1185.8 net2=-7.15
- C1_adr_fade TP100: n=223 W/L/T=25/144/54 win%=11.2 avg=-2.88 expR=-0.107 PF=0.84 tot=-641.3 DD=-885.3 net2=-4.88
- C2_3x_adr_fade TP50: n=7 W/L/T=2/5/0 win%=28.6 avg=-5.00 expR=-0.185 PF=0.74 tot=-35.0 DD=-54.0 net2=-7.00
- C2_3x_adr_fade TP100: n=7 W/L/T=1/6/0 win%=14.3 avg=-8.86 expR=-0.328 PF=0.62 tot=-62.0 DD=-108.0 net2=-10.86
- C3_adr_rejection TP50: n=195 W/L/T=28/123/44 win%=14.4 avg=-8.39 expR=-0.311 PF=0.52 tot=-1635.4 DD=-1801.3 net2=-10.39
- C3_adr_rejection TP100: n=195 W/L/T=16/128/51 win%=8.2 avg=-6.50 expR=-0.241 PF=0.64 tot=-1267.6 DD=-1677.5 net2=-8.50
- D_nyc_reversal TP50: n=158 W/L/T=24/92/42 win%=15.2 avg=-5.26 expR=-0.195 PF=0.67 tot=-830.5 DD=-1012.1 net2=-7.26
- D_nyc_reversal TP100: n=158 W/L/T=18/95/45 win%=11.4 avg=-1.21 expR=-0.045 PF=0.93 tot=-191.6 DD=-495.5 net2=-3.21
- E1_ema_cross_trend TP50: n=1054 W/L/T=287/700/67 win%=27.2 avg=-3.60 expR=-0.133 PF=0.8 tot=-3789.6 DD=-4265.3 net2=-5.60
- E1_ema_cross_trend TP100: n=1035 W/L/T=168/763/104 win%=16.2 avg=-1.34 expR=-0.050 PF=0.93 tot=-1391.0 DD=-4013.7 net2=-3.34
- E2_ema200_bounce TP50: n=1174 W/L/T=302/821/51 win%=25.7 avg=-5.43 expR=-0.201 PF=0.71 tot=-6376.1 DD=-6538.6 net2=-7.43
- E2_ema200_bounce TP100: n=1132 W/L/T=180/874/78 win%=15.9 avg=-3.24 expR=-0.120 PF=0.85 tot=-3666.2 DD=-4048.6 net2=-5.24
- F_rsi_sharkfin TP50: n=1178 W/L/T=302/811/65 win%=25.6 avg=-5.51 expR=-0.204 PF=0.71 tot=-6488.4 DD=-6626.1 net2=-7.51
- F_rsi_sharkfin TP100: n=1129 W/L/T=167/858/104 win%=14.8 avg=-3.63 expR=-0.134 PF=0.83 tot=-4095.1 DD=-4922.8 net2=-5.63

SIDE SPLIT (HIGH sells | LOW buys: n, win%, avg):
- A1_asia_zone_fade TP50: HIGH n=32 win%=18.8 avg=+2.79 | LOW n=40 win%=22.5 avg=+2.16
- A1_asia_zone_fade TP100: HIGH n=32 win%=0.0 avg=+2.05 | LOW n=40 win%=2.5 avg=+3.31
- A2_asia_zone_reject TP50: HIGH n=106 win%=17.9 avg=+4.29 | LOW n=109 win%=9.2 avg=-7.30
- A2_asia_zone_reject TP100: HIGH n=106 win%=5.7 avg=+5.04 | LOW n=109 win%=0.9 avg=-7.79
- B1_prev_day_touch_fade TP50: HIGH n=348 win%=17.0 avg=-7.71 | LOW n=377 win%=16.2 avg=-10.18
- B1_prev_day_touch_fade TP100: HIGH n=348 win%=11.8 avg=-3.90 | LOW n=377 win%=6.9 avg=-9.66
- B2_prev_day_reject TP50: HIGH n=285 win%=21.4 avg=-2.52 | LOW n=311 win%=20.9 avg=-6.14
- B2_prev_day_reject TP100: HIGH n=285 win%=12.6 avg=-1.03 | LOW n=311 win%=12.9 avg=-0.95
- C1_adr_fade TP50: HIGH n=75 win%=17.3 avg=-6.13 | LOW n=148 win%=20.3 avg=-4.65
- C1_adr_fade TP100: HIGH n=75 win%=8.0 avg=-5.95 | LOW n=148 win%=12.8 avg=-1.32
- C3_adr_rejection TP50: HIGH n=62 win%=21.0 avg=-1.13 | LOW n=133 win%=11.3 avg=-11.77
- C3_adr_rejection TP100: HIGH n=62 win%=12.9 avg=+0.30 | LOW n=133 win%=6.0 avg=-9.67
- D_nyc_reversal TP50: HIGH n=84 win%=17.9 avg=-1.37 | LOW n=74 win%=12.2 avg=-9.67
- D_nyc_reversal TP100: HIGH n=84 win%=14.3 avg=+3.89 | LOW n=74 win%=8.1 avg=-7.01
- E1_ema_cross_trend TP50: HIGH n=555 win%=29.7 avg=-1.83 | LOW n=499 win%=24.4 avg=-5.56
- E1_ema_cross_trend TP100: HIGH n=546 win%=17.9 avg=+0.37 | LOW n=489 win%=14.3 avg=-3.26
- E2_ema200_bounce TP50: HIGH n=586 win%=26.3 avg=-5.19 | LOW n=588 win%=25.2 avg=-5.67
- E2_ema200_bounce TP100: HIGH n=561 win%=15.7 avg=-3.86 | LOW n=571 win%=16.1 avg=-2.63
- F_rsi_sharkfin TP50: HIGH n=526 win%=30.4 avg=-1.48 | LOW n=652 win%=21.8 avg=-8.76
- F_rsi_sharkfin TP100: HIGH n=501 win%=18.0 avg=+1.24 | LOW n=628 win%=12.3 avg=-7.51

ROBUSTNESS (rows with n>=30; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- A1_asia_zone_fade_TP50: Sep=4.83 Oct=1.89 Nov=-2.35 Dec=2.95 | w/o best(GBPCHF)=-0.58 | pos pairs=2/3
- A1_asia_zone_fade_TP100: Sep=3.48 Oct=4.06 Nov=0.83 Dec=1.44 | w/o best(GBPJPY)=+1.33 | pos pairs=2/3
- A2_asia_zone_reject_TP50: Sep=-2.24 Oct=-1.7 Nov=-1.56 Dec=2.54 | w/o best(GBPCHF)=-2.38 | pos pairs=0/3
- A2_asia_zone_reject_TP100: Sep=-2.67 Oct=-1.36 Nov=2.1 Dec=-1.6 | w/o best(GBPJPY)=-2.04 | pos pairs=1/3
- B1_prev_day_touch_fade_TP50: Sep=-4.4 Oct=-7.49 Nov=-15.16 Dec=-11.75 | w/o best(GBPCHF)=-10.23 | pos pairs=1/9
- B1_prev_day_touch_fade_TP100: Sep=-2.68 Oct=-5.96 Nov=-13.39 Dec=-8.36 | w/o best(GBPCHF)=-7.84 | pos pairs=1/9
- B2_prev_day_reject_TP50: Sep=-3.43 Oct=-2.32 Nov=-10.33 Dec=-1.96 | w/o best(GBPJPY)=-5.30 | pos pairs=3/9
- B2_prev_day_reject_TP100: Sep=-0.01 Oct=0.71 Nov=-6.77 Dec=1.42 | w/o best(GBPUSD)=-1.48 | pos pairs=5/9
- C1_adr_fade_TP50: Sep=-3.54 Oct=-1.11 Nov=-7.38 Dec=-6.62 | w/o best(GBPCHF)=-6.46 | pos pairs=3/9
- C1_adr_fade_TP100: Sep=0.74 Oct=-0.04 Nov=-6.04 Dec=-4.96 | w/o best(GBPJPY)=-4.24 | pos pairs=4/9
- C3_adr_rejection_TP50: Sep=5.53 Oct=-11.91 Nov=-14.46 Dec=-13.5 | w/o best(GBPCHF)=-9.90 | pos pairs=2/9
- C3_adr_rejection_TP100: Sep=10.89 Oct=-10.91 Nov=-14.15 Dec=-10.06 | w/o best(DOW)=-8.90 | pos pairs=3/9
- D_nyc_reversal_TP50: Sep=-4.07 Oct=-5.55 Nov=-9.21 Dec=-6.03 | w/o best(GBPUSD)=-6.67 | pos pairs=4/9
- D_nyc_reversal_TP100: Sep=-1.21 Oct=-0.97 Nov=-4.92 Dec=-4.49 | w/o best(DOW)=-3.51 | pos pairs=5/9
- E1_ema_cross_trend_TP50: Sep=-5.34 Oct=-6.43 Nov=-0.42 Dec=1.65 | w/o best(GBPUSD)=-4.26 | pos pairs=4/9
- E1_ema_cross_trend_TP100: Sep=-3.93 Oct=-4.4 Nov=0.57 Dec=9.28 | w/o best(SP)=-2.17 | pos pairs=4/9
- E2_ema200_bounce_TP50: Sep=-5.48 Oct=-5.22 Nov=-7.2 Dec=-3.83 | w/o best(SP)=-6.07 | pos pairs=3/9
- E2_ema200_bounce_TP100: Sep=-3.39 Oct=-2.44 Nov=-5.18 Dec=-3.2 | w/o best(SP)=-3.67 | pos pairs=3/9
- F_rsi_sharkfin_TP50: Sep=-4.3 Oct=-5.55 Nov=-7.33 Dec=-6.39 | w/o best(GBPUSD)=-6.27 | pos pairs=3/9
- F_rsi_sharkfin_TP100: Sep=-3.25 Oct=-4.77 Nov=-4.01 Dec=-5.68 | w/o best(GBPUSD)=-4.13 | pos pairs=3/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) which of these MMM segments, if any, shows a credible edge rather than 4-month noise; (2) biggest weaknesses/data-mining risks in these 11 models; (3) which 2 models to combine or refine and how; (4) math/logic errors. Use your role format, max 200 words.