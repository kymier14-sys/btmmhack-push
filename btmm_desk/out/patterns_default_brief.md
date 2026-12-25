PDF entry-pattern backtests on 15m, 4 months (E8), 9 watchlist pairs, SL 27 pips, TP 50/100 pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
Pattern definitions:
- P1_pin_stophunt: Pin / spike stop-hunt candle at a new day extreme (Single-leg stop hunt, Half-Batman family): new day high, upper wick >= 50% of range, close below old day high -> sell at close (mirror at new day low -> buy), 07:00-17:00 UTC, one per side per day
- P2_mw_2nd_leg: M/W 2nd leg in the Asian-range trading zone (FX only): Asian range <= 50 pips; 1st leg 25-50 pips beyond the range; 2nd leg less extreme 2-6 bars (30-90 min) later; close back through the trough/crest between the legs -> entry at close; 06:00-12:00 UTC; one per side per day
- P3_33_trade: 33 trade: 3DC Day 3 of a 3-day rise/fall + 3 intraday pushes to new day extremes + first opposite-colour candle -> entry at close; 07:00-17:00 UTC; one per day
- P4_straightaway: Straightaway: with the trend (EMA50 above/below EMA200, EMA5 vs EMA13), pullback to EMA13 that closes back with the trend -> entry at close; 07:00-12:00 UTC; one per side per day
- P5_ema200_mw: Reversal on EMA200 (Hold the Mayo): pullback candle touches EMA200 and closes back on the same side -> entry at close; 07:00-20:00 UTC; one trade at a time; max hold 24h
- P6_cross_5_13: 5/13 EMA cross with close above EMA50+EMA200 (long) or below both (short); 07:00-17:00 UTC; one trade at a time; max hold 24h
- P7_shark_fin: RSI(14) crosses back below 70 (short) / above 30 (long); 07:00-20:00 UTC; one trade at a time; max hold 24h
- P8_nyc_reversal: NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme -> entry at close; one per side per day

OVERALL (pattern TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):
- P1_pin_stophunt TP50: n=697 W/L/T=149/415/133 win%=21.4 avg=-4.21 expR=-0.156 PF=0.75 tot=-2933.1 DD=-3274.9 net2=-6.21
- P1_pin_stophunt TP100: n=697 W/L/T=87/453/157 win%=12.5 avg=-2.41 expR=-0.089 PF=0.87 tot=-1678.7 DD=-2663.2 net2=-4.41
- P2_mw_2nd_leg TP50: n=8 W/L/T=0/6/2 win%=0.0 avg=-16.19 expR=-0.600 PF=0.2 tot=-129.5 DD=-144.4 net2=-18.19
- P2_mw_2nd_leg TP100: n=8 W/L/T=0/6/2 win%=0.0 avg=-16.19 expR=-0.600 PF=0.2 tot=-129.5 DD=-144.4 net2=-18.19
- P3_33_trade TP50: n=39 W/L/T=6/33/0 win%=15.4 avg=-15.15 expR=-0.561 PF=0.34 tot=-591.0 DD=-591.0 net2=-17.15
- P3_33_trade TP100: n=39 W/L/T=3/35/1 win%=7.7 avg=-16.66 expR=-0.617 PF=0.32 tot=-649.7 DD=-649.7 net2=-18.66
- P4_straightaway TP50: n=612 W/L/T=146/364/102 win%=23.9 avg=-2.46 expR=-0.091 PF=0.85 tot=-1504.6 DD=-1512.2 net2=-4.46
- P4_straightaway TP100: n=612 W/L/T=84/393/135 win%=13.7 avg=+0.26 expR=+0.010 PF=1.01 tot=+160.0 DD=-1282.2 net2=-1.74
- P5_ema200_mw TP50: n=1174 W/L/T=302/821/51 win%=25.7 avg=-5.43 expR=-0.201 PF=0.71 tot=-6376.1 DD=-6538.6 net2=-7.43
- P5_ema200_mw TP100: n=1132 W/L/T=180/874/78 win%=15.9 avg=-3.24 expR=-0.120 PF=0.85 tot=-3666.2 DD=-4048.6 net2=-5.24
- P6_cross_5_13 TP50: n=1054 W/L/T=287/700/67 win%=27.2 avg=-3.60 expR=-0.133 PF=0.8 tot=-3789.6 DD=-4265.3 net2=-5.60
- P6_cross_5_13 TP100: n=1035 W/L/T=168/763/104 win%=16.2 avg=-1.34 expR=-0.050 PF=0.93 tot=-1391.0 DD=-4013.7 net2=-3.34
- P7_shark_fin TP50: n=1178 W/L/T=302/811/65 win%=25.6 avg=-5.51 expR=-0.204 PF=0.71 tot=-6488.4 DD=-6626.1 net2=-7.51
- P7_shark_fin TP100: n=1129 W/L/T=167/858/104 win%=14.8 avg=-3.63 expR=-0.134 PF=0.83 tot=-4095.1 DD=-4922.8 net2=-5.63
- P8_nyc_reversal TP50: n=158 W/L/T=24/92/42 win%=15.2 avg=-5.26 expR=-0.195 PF=0.67 tot=-830.5 DD=-1012.1 net2=-7.26
- P8_nyc_reversal TP100: n=158 W/L/T=18/95/45 win%=11.4 avg=-1.21 expR=-0.045 PF=0.93 tot=-191.6 DD=-495.5 net2=-3.21

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- P1_pin_stophunt_TP50: Sep=-3.77 Oct=-4.81 Nov=-4.82 Dec=-6.23 | w/o best(DOW)=-5.20 | pos pairs=1/9
- P1_pin_stophunt_TP100: Sep=-3.23 Oct=-4.51 Nov=-2.8 Dec=-3.38 | w/o best(DOW)=-2.86 | pos pairs=1/9
- P3_33_trade_TP50: Sep=-27.0 Oct=-27.0 Nov=-1.33 Dec=-18.44 | w/o best(DOW)=-18.20 | pos pairs=2/9
- P3_33_trade_TP100: Sep=-27.0 Oct=-27.0 Nov=-0.11 Dec=-27.0 | w/o best(NSDQ)=-22.61 | pos pairs=2/9
- P4_straightaway_TP50: Sep=0.46 Oct=-2.89 Nov=-1.81 Dec=-2.86 | w/o best(DOW)=-3.22 | pos pairs=4/9
- P4_straightaway_TP100: Sep=6.36 Oct=-2.91 Nov=-0.74 Dec=0.9 | w/o best(DOW)=-0.55 | pos pairs=5/9
- P5_ema200_mw_TP50: Sep=-5.48 Oct=-5.22 Nov=-7.2 Dec=-3.83 | w/o best(SP)=-6.07 | pos pairs=3/9
- P5_ema200_mw_TP100: Sep=-3.39 Oct=-2.44 Nov=-5.18 Dec=-3.2 | w/o best(SP)=-3.67 | pos pairs=3/9
- P6_cross_5_13_TP50: Sep=-5.34 Oct=-6.43 Nov=-0.42 Dec=1.65 | w/o best(GBPUSD)=-4.26 | pos pairs=4/9
- P6_cross_5_13_TP100: Sep=-3.93 Oct=-4.4 Nov=0.57 Dec=9.28 | w/o best(SP)=-2.17 | pos pairs=4/9
- P7_shark_fin_TP50: Sep=-4.3 Oct=-5.55 Nov=-7.33 Dec=-6.39 | w/o best(GBPUSD)=-6.27 | pos pairs=3/9
- P7_shark_fin_TP100: Sep=-3.25 Oct=-4.77 Nov=-4.01 Dec=-5.68 | w/o best(GBPUSD)=-4.13 | pos pairs=3/9
- P8_nyc_reversal_TP50: Sep=-4.07 Oct=-5.55 Nov=-9.21 Dec=-6.03 | w/o best(GBPUSD)=-6.67 | pos pairs=4/9
- P8_nyc_reversal_TP100: Sep=-1.21 Oct=-0.97 Nov=-4.92 Dec=-4.49 | w/o best(DOW)=-3.51 | pos pairs=5/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): compare this parameter set (SL/TP given above) with the default set (SL 27, TP 50/100) where both appear; which PDF entry patterns, if any, show a credible edge with the wider stop and higher targets; which coding choices are weakest; and what to test forward. Use your role format, max 200 words.