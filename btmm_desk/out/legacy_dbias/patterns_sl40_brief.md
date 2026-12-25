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
- P1_pin_stophunt TP100: n=691 W/L/T=116/372/203 win%=16.8 avg=-2.12 expR=-0.053 PF=0.91 tot=-1467.0 DD=-2767.1 net2=-4.12
- P1_pin_stophunt TP150: n=691 W/L/T=76/399/216 win%=11.0 avg=-2.79 expR=-0.070 PF=0.89 tot=-1925.7 DD=-3232.6 net2=-4.79
- P2_mw_2nd_leg TP100: n=8 W/L/T=0/4/4 win%=0.0 avg=-16.38 expR=-0.409 PF=0.3 tot=-131.0 DD=-147.1 net2=-18.38
- P2_mw_2nd_leg TP150: n=8 W/L/T=0/4/4 win%=0.0 avg=-16.38 expR=-0.409 PF=0.3 tot=-131.0 DD=-147.1 net2=-18.38
- P3_33_trade TP100: n=36 W/L/T=4/27/5 win%=11.1 avg=-19.93 expR=-0.498 PF=0.36 tot=-717.4 DD=-717.4 net2=-21.93
- P3_33_trade TP150: n=36 W/L/T=3/28/5 win%=8.3 avg=-19.65 expR=-0.491 PF=0.39 tot=-707.4 DD=-707.4 net2=-21.65
- P4_straightaway TP100: n=608 W/L/T=110/326/172 win%=18.1 avg=+0.33 expR=+0.008 PF=1.01 tot=+203.5 DD=-1921.1 net2=-1.67
- P4_straightaway TP150: n=608 W/L/T=72/352/184 win%=11.8 avg=+0.07 expR=+0.002 PF=1.0 tot=+44.4 DD=-2655.1 net2=-1.93
- P5_ema200_mw TP100: n=1040 W/L/T=224/720/96 win%=21.5 avg=-4.24 expR=-0.106 PF=0.85 tot=-4408.1 DD=-5392.1 net2=-6.24
- P5_ema200_mw TP150: n=1016 W/L/T=166/741/109 win%=16.3 avg=-1.72 expR=-0.043 PF=0.94 tot=-1752.1 DD=-2946.1 net2=-3.72
- P6_cross_5_13 TP100: n=997 W/L/T=212/658/127 win%=21.3 avg=-3.09 expR=-0.077 PF=0.89 tot=-3077.5 DD=-5888.2 net2=-5.09
- P6_cross_5_13 TP150: n=992 W/L/T=160/690/142 win%=16.1 avg=-0.57 expR=-0.014 PF=0.98 tot=-568.4 DD=-5133.8 net2=-2.57
- P7_shark_fin TP100: n=1073 W/L/T=209/740/124 win%=19.5 avg=-6.27 expR=-0.157 PF=0.78 tot=-6725.4 DD=-7462.7 net2=-8.27
- P7_shark_fin TP150: n=1051 W/L/T=147/760/144 win%=14.0 avg=-4.40 expR=-0.110 PF=0.85 tot=-4625.3 DD=-5592.6 net2=-6.40
- P8_nyc_reversal TP100: n=370 W/L/T=46/191/133 win%=12.4 avg=-4.92 expR=-0.123 PF=0.78 tot=-1820.9 DD=-2024.9 net2=-6.92
- P8_nyc_reversal TP150: n=370 W/L/T=36/195/139 win%=9.7 avg=-2.26 expR=-0.056 PF=0.9 tot=-834.4 DD=-1328.4 net2=-4.26

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- P1_pin_stophunt_TP100: Sep=-3.83 Oct=-2.79 Nov=-4.53 Dec=-4.14 | w/o best(DOW)=-3.42 | pos pairs=3/9
- P1_pin_stophunt_TP150: Sep=-3.95 Oct=-4.27 Nov=-6.78 Dec=-2.6 | w/o best(DOW)=-3.47 | pos pairs=2/9
- P3_33_trade_TP100: Sep=-25.68 Oct=4.56 Nov=-24.81 Dec=-31.52 | w/o best(DOW)=-24.74 | pos pairs=0/9
- P3_33_trade_TP150: Sep=-21.52 Oct=-6.69 Nov=-19.81 Dec=-31.52 | w/o best(NSDQ)=-23.04 | pos pairs=1/9
- P4_straightaway_TP100: Sep=7.68 Oct=-5.66 Nov=-1.08 Dec=3.18 | w/o best(DOW)=-0.83 | pos pairs=5/9
- P4_straightaway_TP150: Sep=7.58 Oct=-5.56 Nov=-4.75 Dec=5.87 | w/o best(SP)=-0.72 | pos pairs=6/9
- P5_ema200_mw_TP100: Sep=-4.44 Oct=-1.77 Nov=-7.18 Dec=-9.34 | w/o best(SP)=-4.78 | pos pairs=5/9
- P5_ema200_mw_TP150: Sep=-4.11 Oct=1.34 Nov=-2.13 Dec=-6.94 | w/o best(DOW)=-3.63 | pos pairs=4/9
- P6_cross_5_13_TP100: Sep=-7.3 Oct=-6.81 Nov=0.57 Dec=8.4 | w/o best(DAX)=-4.78 | pos pairs=4/9
- P6_cross_5_13_TP150: Sep=-9.22 Oct=-2.66 Nov=5.32 Dec=12.12 | w/o best(DAX)=-2.66 | pos pairs=3/9
- P7_shark_fin_TP100: Sep=-5.51 Oct=-8.35 Nov=-7.62 Dec=-7.89 | w/o best(GBPUSD)=-6.95 | pos pairs=3/9
- P7_shark_fin_TP150: Sep=-3.82 Oct=-3.18 Nov=-10.53 Dec=-4.17 | w/o best(GBPJPY)=-5.00 | pos pairs=3/9
- P8_nyc_reversal_TP100: Sep=-3.96 Oct=-2.99 Nov=-5.59 Dec=-12.23 | w/o best(GBPJPY)=-5.97 | pos pairs=2/9
- P8_nyc_reversal_TP150: Sep=-3.77 Oct=-1.44 Nov=-1.26 Dec=-8.53 | w/o best(NIKKEI)=-3.63 | pos pairs=4/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): compare this parameter set (SL/TP given above) with the default set (SL 27, TP 50/100) where both appear; which PDF entry patterns, if any, show a credible edge with the wider stop and higher targets; which coding choices are weakest; and what to test forward. Use your role format, max 200 words.