BTMM LWH/LWL backtest, 4 months (E8 15m + daily data), 9 watchlist pairs, SL 27 pips, TP 50/100 pips.
Window: 2026-08-23 .. 2026-12-20, 18 weeks, level-weeks=324, touched=151 (46.6%).
Models: M1 first-touch fade at level (all hours); M2 M1 + re-entry on touch after >25 pips beyond; M3 stop-hunt confirmation (15m candle pokes beyond level and closes back inside, entry at close); M4 M3 + 07:00-20:00 UTC + 3DC Day 1 or Day 3; M5 breakout at first touch (opposite of M1).
Conservative intrabar rule: both barriers in one candle -> SL first; no costs (net = gross - 2 pips/trade); TIME exit at week end.

OVERALL RESULTS (model, TP, n, W/L/TIME, win%, avg pips, expectancy R, PF, total pips, maxDD):
- M1_touch_fade TP50: n=151 W/L/T=30/118/3 win%=19.9 avg=-10.88 expR=-0.403 PF=0.48 tot=-1643.2 DD=-1689.8
- M1_touch_fade TP100: n=151 W/L/T=16/124/11 win%=10.6 avg=-9.52 expR=-0.353 PF=0.57 tot=-1437.3 DD=-1610.9
- M2_alert_rule TP50: n=1166 W/L/T=180/978/8 win%=15.4 avg=-14.89 expR=-0.552 PF=0.34 tot=-17364.6 DD=-17452.6
- M2_alert_rule TP100: n=1166 W/L/T=112/1028/26 win%=9.6 avg=-13.51 expR=-0.500 PF=0.43 tot=-15747.4 DD=-15851.4
- M3_wick_reject TP50: n=142 W/L/T=40/98/4 win%=28.2 avg=-4.34 expR=-0.161 PF=0.77 tot=-616.3 DD=-718.2
- M3_wick_reject TP100: n=142 W/L/T=22/109/11 win%=15.5 avg=-3.21 expR=-0.119 PF=0.85 tot=-456.4 DD=-761.0
- M4_reject_session_3dc TP50: n=72 W/L/T=24/46/2 win%=33.3 avg=-0.24 expR=-0.009 PF=0.99 tot=-17.4 DD=-255.1
- M4_reject_session_3dc TP100: n=72 W/L/T=14/51/7 win%=19.4 avg=+3.00 expR=+0.111 PF=1.16 tot=+216.3 DD=-341.9
- M5_touch_breakout TP50: n=151 W/L/T=29/117/5 win%=19.2 avg=-11.13 expR=-0.412 PF=0.47 tot=-1680.6 DD=-1680.6
- M5_touch_breakout TP100: n=151 W/L/T=13/126/12 win%=8.6 avg=-12.10 expR=-0.448 PF=0.47 tot=-1827.6 DD=-1827.6

PORTFOLIO CAP 3/DAY (signals -> kept, win%, avg pips, expR, PF):
- M1_touch_fade TP50: signals=151 kept=139 win%=20.9 avg=-10.30 expR=-0.382 PF=0.51
- M1_touch_fade TP100: signals=151 kept=139 win%=11.5 avg=-8.27 expR=-0.306 PF=0.63
- M3_wick_reject TP50: signals=142 kept=132 win%=28.0 avg=-4.60 expR=-0.170 PF=0.76
- M3_wick_reject TP100: signals=142 kept=132 win%=15.2 avg=-3.56 expR=-0.132 PF=0.83
- M4_reject_session_3dc TP50: signals=72 kept=70 win%=34.3 avg=+0.52 expR=+0.019 PF=1.03
- M4_reject_session_3dc TP100: signals=72 kept=70 win%=20.0 avg=+3.86 expR=+0.143 PF=1.2

PER PAIR (M1 TP50 | M3 TP50): n, win%, avg pips
- DOW: M1 n=17 win%=11.8 avg=-17.94 | M3 n=16 win%=25.0 avg=-7.75
- NSDQ: M1 n=17 win%=17.6 avg=-13.41 | M3 n=16 win%=37.5 avg=+1.88
- SP: M1 n=15 win%=13.3 avg=-14.73 | M3 n=15 win%=26.7 avg=-4.52
- NIKKEI: M1 n=18 win%=11.1 avg=-18.44 | M3 n=17 win%=11.8 avg=-17.94
- DAX: M1 n=19 win%=15.8 avg=-14.84 | M3 n=17 win%=23.5 avg=-8.88
- BTCUSD: M1 n=16 win%=0.0 avg=-27.00 | M3 n=16 win%=12.5 avg=-17.38
- GBPUSD: M1 n=17 win%=23.5 avg=-5.46 | M3 n=16 win%=25.0 avg=-4.82
- GBPJPY: M1 n=15 win%=46.7 avg=+8.93 | M3 n=14 win%=57.1 avg=+17.00
- GBPCHF: M1 n=17 win%=41.2 avg=+6.80 | M3 n=15 win%=40.0 avg=+7.91

M1_touch_fade TP50 by side: HIGH: n=62 win%=22.6 avg=-8.67 expR=-0.321 | LOW: n=89 win%=18.0 avg=-12.42 expR=-0.460
M1_touch_fade TP50 by session: London: n=42 win%=23.8 avg=-6.57 expR=-0.243 | New York: n=54 win%=22.2 avg=-9.89 expR=-0.366 | Asia/Other: n=55 win%=14.5 avg=-15.15 expR=-0.561
M1_touch_fade TP50 by 3dc: Day 1: n=94 win%=23.4 avg=-7.98 expR=-0.296 | Day 2: n=25 win%=8.0 avg=-19.64 expR=-0.727 | Day 3: n=16 win%=18.8 avg=-12.56 expR=-0.465
M1_touch_fade TP50 by adr: ADR(14) reached: n=43 win%=16.3 avg=-14.47 expR=-0.536 | ADR(14) not reached: n=108 win%=21.3 avg=-9.46 expR=-0.350
M3_wick_reject TP50 by side: HIGH: n=58 win%=25.9 avg=-6.28 expR=-0.233 | LOW: n=84 win%=29.8 avg=-3.00 expR=-0.111
M3_wick_reject TP50 by session: London: n=37 win%=35.1 avg=+2.18 expR=+0.081 | New York: n=50 win%=30.0 avg=-3.32 expR=-0.123 | Asia/Other: n=55 win%=21.8 avg=-9.66 expR=-0.358
M3_wick_reject TP50 by 3dc: Day 1: n=97 win%=29.9 avg=-2.86 expR=-0.106 | Day 2: n=21 win%=9.5 avg=-18.28 expR=-0.677 | Day 3: n=12 win%=41.7 avg=+5.08 expR=+0.188
M3_wick_reject TP50 by adr: ADR(14) reached: n=45 win%=24.4 avg=-7.47 expR=-0.277 | ADR(14) not reached: n=97 win%=29.9 avg=-2.89 expR=-0.107

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) verdict on whether this 4-month test shows a real edge or noise; (2) the 3-5 biggest weaknesses of the models or their assumptions; (3) which model/filter combination deserves to go forward and what to test next; (4) any math or logic error you see. Keep it in your role format.