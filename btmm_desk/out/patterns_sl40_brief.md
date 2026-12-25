PDF entry-pattern backtests on 15m, 4 months (E8), 9 watchlist pairs, SL 40 pips, TP 100/150 pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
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
- P1_pin_stophunt TP100: n=697 W/L/T=116/374/207 win%=16.6 avg=-2.22 expR=-0.055 PF=0.9 tot=-1546.4 DD=-2767.1 net2=-4.22
- P1_pin_stophunt TP150: n=697 W/L/T=76/401/220 win%=10.9 avg=-2.88 expR=-0.072 PF=0.88 tot=-2005.1 DD=-3232.6 net2=-4.88
- P2_mw_2nd_leg TP100: n=8 W/L/T=0/4/4 win%=0.0 avg=-16.38 expR=-0.409 PF=0.3 tot=-131.0 DD=-147.1 net2=-18.38
- P2_mw_2nd_leg TP150: n=8 W/L/T=0/4/4 win%=0.0 avg=-16.38 expR=-0.409 PF=0.3 tot=-131.0 DD=-147.1 net2=-18.38
- P3_33_trade TP100: n=39 W/L/T=3/33/3 win%=7.7 avg=-27.77 expR=-0.694 PF=0.22 tot=-1083.1 DD=-1083.1 net2=-29.77
- P3_33_trade TP150: n=39 W/L/T=2/34/3 win%=5.1 avg=-28.80 expR=-0.720 PF=0.21 tot=-1123.1 DD=-1123.1 net2=-30.80
- P4_straightaway TP100: n=612 W/L/T=111/328/173 win%=18.1 avg=+0.35 expR=+0.009 PF=1.02 tot=+215.6 DD=-1921.1 net2=-1.65
- P4_straightaway TP150: n=612 W/L/T=73/354/185 win%=11.9 avg=+0.17 expR=+0.004 PF=1.01 tot=+106.5 DD=-2655.1 net2=-1.83
- P5_ema200_mw TP100: n=1048 W/L/T=227/724/97 win%=21.7 avg=-4.08 expR=-0.102 PF=0.85 tot=-4277.1 DD=-5552.1 net2=-6.08
- P5_ema200_mw TP150: n=1024 W/L/T=167/745/112 win%=16.3 avg=-1.53 expR=-0.038 PF=0.95 tot=-1571.2 DD=-3106.1 net2=-3.53
- P6_cross_5_13 TP100: n=1000 W/L/T=213/660/127 win%=21.3 avg=-3.17 expR=-0.079 PF=0.88 tot=-3170.2 DD=-5888.2 net2=-5.17
- P6_cross_5_13 TP150: n=994 W/L/T=161/692/141 win%=16.2 avg=-0.74 expR=-0.018 PF=0.97 tot=-734.1 DD=-5133.8 net2=-2.74
- P7_shark_fin TP100: n=1085 W/L/T=210/749/126 win%=19.4 avg=-6.34 expR=-0.159 PF=0.77 tot=-6881.7 DD=-7765.8 net2=-8.34
- P7_shark_fin TP150: n=1063 W/L/T=147/770/146 win%=13.8 avg=-4.51 expR=-0.113 PF=0.85 tot=-4795.4 DD=-5923.0 net2=-6.51
- P8_nyc_reversal TP100: n=158 W/L/T=21/87/50 win%=13.3 avg=-5.19 expR=-0.130 PF=0.77 tot=-819.6 DD=-983.8 net2=-7.19
- P8_nyc_reversal TP150: n=158 W/L/T=16/89/53 win%=10.1 avg=-2.87 expR=-0.072 PF=0.88 tot=-454.0 DD=-878.8 net2=-4.87

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- P1_pin_stophunt_TP100: Sep=-3.83 Oct=-2.79 Nov=-4.53 Dec=-4.59 | w/o best(DOW)=-3.54 | pos pairs=3/9
- P1_pin_stophunt_TP150: Sep=-3.95 Oct=-4.27 Nov=-6.78 Dec=-3.13 | w/o best(DOW)=-3.59 | pos pairs=2/9
- P3_33_trade_TP100: Sep=-40.0 Oct=-40.0 Nov=-8.85 Dec=-38.92 | w/o best(NSDQ)=-34.21 | pos pairs=1/9
- P3_33_trade_TP150: Sep=-40.0 Oct=-40.0 Nov=-11.52 Dec=-38.92 | w/o best(DOW)=-32.95 | pos pairs=1/9
- P4_straightaway_TP100: Sep=7.68 Oct=-5.66 Nov=-1.08 Dec=3.17 | w/o best(DOW)=-0.73 | pos pairs=5/9
- P4_straightaway_TP150: Sep=7.58 Oct=-5.56 Nov=-4.75 Dec=6.22 | w/o best(SP)=-0.60 | pos pairs=6/9
- P5_ema200_mw_TP100: Sep=-4.44 Oct=-1.77 Nov=-7.18 Dec=-8.24 | w/o best(SP)=-4.61 | pos pairs=4/9
- P5_ema200_mw_TP150: Sep=-4.11 Oct=1.34 Nov=-2.13 Dec=-5.66 | w/o best(DOW)=-3.38 | pos pairs=4/9
- P6_cross_5_13_TP100: Sep=-7.3 Oct=-6.81 Nov=0.57 Dec=7.73 | w/o best(DAX)=-4.99 | pos pairs=4/9
- P6_cross_5_13_TP150: Sep=-9.22 Oct=-2.66 Nov=5.32 Dec=11.03 | w/o best(DAX)=-2.88 | pos pairs=3/9
- P7_shark_fin_TP100: Sep=-5.51 Oct=-8.35 Nov=-7.62 Dec=-8.21 | w/o best(GBPUSD)=-7.03 | pos pairs=3/9
- P7_shark_fin_TP150: Sep=-3.82 Oct=-3.18 Nov=-10.53 Dec=-4.79 | w/o best(GBPJPY)=-5.16 | pos pairs=3/9
- P8_nyc_reversal_TP100: Sep=-2.47 Oct=-3.51 Nov=-11.97 Dec=-14.03 | w/o best(NIKKEI)=-6.39 | pos pairs=5/9
- P8_nyc_reversal_TP150: Sep=-0.23 Oct=-4.52 Nov=-7.68 Dec=-10.69 | w/o best(NIKKEI)=-5.27 | pos pairs=5/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): compare this parameter set (SL/TP given above) with the default set (SL 27, TP 50/100) where both appear; which PDF entry patterns, if any, show a credible edge with the wider stop and higher targets; which coding choices are weakest; and what to test forward. Use your role format, max 200 words.