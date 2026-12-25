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
- P1_pin_stophunt TP50: n=691 W/L/T=148/413/130 win%=21.4 avg=-4.22 expR=-0.156 PF=0.75 tot=-2918.8 DD=-3261.6 net2=-6.22
- P1_pin_stophunt TP100: n=691 W/L/T=87/451/153 win%=12.6 avg=-2.35 expR=-0.087 PF=0.87 tot=-1625.3 DD=-2663.2 net2=-4.35
- P2_mw_2nd_leg TP50: n=8 W/L/T=0/6/2 win%=0.0 avg=-16.19 expR=-0.600 PF=0.2 tot=-129.5 DD=-144.4 net2=-18.19
- P2_mw_2nd_leg TP100: n=8 W/L/T=0/6/2 win%=0.0 avg=-16.19 expR=-0.600 PF=0.2 tot=-129.5 DD=-144.4 net2=-18.19
- P3_33_trade TP50: n=36 W/L/T=7/27/2 win%=19.4 avg=-10.62 expR=-0.394 PF=0.48 tot=-382.5 DD=-482.5 net2=-12.62
- P3_33_trade TP100: n=36 W/L/T=4/30/2 win%=11.1 avg=-11.49 expR=-0.425 PF=0.49 tot=-413.5 DD=-413.5 net2=-13.49
- P4_straightaway TP50: n=608 W/L/T=145/362/101 win%=23.8 avg=-2.46 expR=-0.091 PF=0.85 tot=-1492.7 DD=-1512.2 net2=-4.46
- P4_straightaway TP100: n=608 W/L/T=83/391/134 win%=13.7 avg=+0.20 expR=+0.007 PF=1.01 tot=+121.9 DD=-1282.2 net2=-1.80
- P5_ema200_mw TP50: n=1163 W/L/T=299/815/49 win%=25.7 avg=-5.47 expR=-0.203 PF=0.71 tot=-6365.5 DD=-6403.6 net2=-7.47
- P5_ema200_mw TP100: n=1123 W/L/T=178/868/77 win%=15.9 avg=-3.29 expR=-0.122 PF=0.84 tot=-3695.2 DD=-3913.6 net2=-5.29
- P6_cross_5_13 TP50: n=1051 W/L/T=285/698/68 win%=27.1 avg=-3.58 expR=-0.133 PF=0.8 tot=-3765.9 DD=-4265.3 net2=-5.58
- P6_cross_5_13 TP100: n=1032 W/L/T=167/760/105 win%=16.2 avg=-1.30 expR=-0.048 PF=0.94 tot=-1340.3 DD=-4013.7 net2=-3.30
- P7_shark_fin TP50: n=1165 W/L/T=300/802/63 win%=25.8 avg=-5.46 expR=-0.202 PF=0.71 tot=-6358.5 DD=-6580.3 net2=-7.46
- P7_shark_fin TP100: n=1117 W/L/T=166/849/102 win%=14.9 avg=-3.61 expR=-0.134 PF=0.83 tot=-4030.8 DD=-4716.1 net2=-5.61
- P8_nyc_reversal TP50: n=370 W/L/T=66/211/93 win%=17.8 avg=-4.58 expR=-0.170 PF=0.72 tot=-1693.6 DD=-1844.9 net2=-6.58
- P8_nyc_reversal TP100: n=370 W/L/T=34/227/109 win%=9.2 avg=-4.03 expR=-0.149 PF=0.77 tot=-1492.6 DD=-1614.2 net2=-6.03

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- P1_pin_stophunt_TP50: Sep=-3.77 Oct=-4.81 Nov=-4.82 Dec=-6.43 | w/o best(DOW)=-5.13 | pos pairs=1/9
- P1_pin_stophunt_TP100: Sep=-3.23 Oct=-4.51 Nov=-2.8 Dec=-3.09 | w/o best(DOW)=-2.78 | pos pairs=1/9
- P3_33_trade_TP50: Sep=-20.58 Oct=-1.44 Nov=-11.6 Dec=-11.6 | w/o best(DOW)=-17.29 | pos pairs=2/9
- P3_33_trade_TP100: Sep=-16.42 Oct=11.06 Nov=-14.3 Dec=-27.0 | w/o best(DOW)=-16.50 | pos pairs=2/9
- P4_straightaway_TP50: Sep=0.46 Oct=-2.89 Nov=-1.81 Dec=-2.86 | w/o best(DOW)=-3.27 | pos pairs=4/9
- P4_straightaway_TP100: Sep=6.36 Oct=-2.91 Nov=-0.74 Dec=0.58 | w/o best(DOW)=-0.67 | pos pairs=4/9
- P5_ema200_mw_TP50: Sep=-5.48 Oct=-5.22 Nov=-7.2 Dec=-3.99 | w/o best(SP)=-6.12 | pos pairs=3/9
- P5_ema200_mw_TP100: Sep=-3.39 Oct=-2.44 Nov=-5.18 Dec=-3.5 | w/o best(SP)=-3.73 | pos pairs=3/9
- P6_cross_5_13_TP50: Sep=-5.34 Oct=-6.43 Nov=-0.42 Dec=1.8 | w/o best(GBPUSD)=-4.28 | pos pairs=4/9
- P6_cross_5_13_TP100: Sep=-3.93 Oct=-4.4 Nov=0.57 Dec=9.72 | w/o best(SP)=-2.12 | pos pairs=4/9
- P7_shark_fin_TP50: Sep=-4.3 Oct=-5.55 Nov=-7.33 Dec=-6.16 | w/o best(GBPUSD)=-6.22 | pos pairs=3/9
- P7_shark_fin_TP100: Sep=-3.25 Oct=-4.77 Nov=-4.01 Dec=-5.7 | w/o best(GBPUSD)=-4.11 | pos pairs=3/9
- P8_nyc_reversal_TP50: Sep=-4.0 Oct=-2.84 Nov=-8.24 Dec=-1.43 | w/o best(GBPJPY)=-5.67 | pos pairs=4/9
- P8_nyc_reversal_TP100: Sep=-4.72 Oct=-1.68 Nov=-3.51 Dec=-7.87 | w/o best(GBPJPY)=-5.13 | pos pairs=3/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): compare this parameter set (SL/TP given above) with the default set (SL 27, TP 50/100) where both appear; which PDF entry patterns, if any, show a credible edge with the wider stop and higher targets; which coding choices are weakest; and what to test forward. Use your role format, max 200 words.