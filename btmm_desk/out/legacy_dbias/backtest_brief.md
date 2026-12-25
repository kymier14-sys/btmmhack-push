BTMM LWH/LWL backtest, 4 months (E8 15m + daily data), 9 watchlist pairs, SL 27 pips, TP 50/100 pips.
Window: 2026-08-23 .. 2026-12-20, 18 weeks, level-weeks=324, touched=154 (47.5%).
Models: M1 first-touch fade at level (all hours); M2 M1 + re-entry on touch after >25 pips beyond; M3 stop-hunt confirmation (15m candle pokes beyond level and closes back inside, entry at close); M4 M3 + 07:00-20:00 UTC + 3DC Day 1 or Day 3; M5 breakout at first touch (opposite of M1).
Conservative intrabar rule: both barriers in one candle -> SL first; no costs (net = gross - 2 pips/trade); TIME exit at week end.

OVERALL RESULTS (model, TP, n, W/L/TIME, win%, avg pips, expectancy R, PF, total pips, maxDD):
- M1_touch_fade TP50: n=154 W/L/T=32/119/3 win%=20.8 avg=-10.24 expR=-0.379 PF=0.51 tot=-1577.1 DD=-1578.8
- M1_touch_fade TP100: n=154 W/L/T=17/127/10 win%=11.0 avg=-9.04 expR=-0.335 PF=0.59 tot=-1392.8 DD=-1394.5
- M2_alert_rule TP50: n=1176 W/L/T=178/991/7 win%=15.1 avg=-15.17 expR=-0.562 PF=0.33 tot=-17843.1 DD=-17951.8
- M2_alert_rule TP100: n=1176 W/L/T=113/1039/24 win%=9.6 avg=-13.56 expR=-0.502 PF=0.43 tot=-15948.1 DD=-16149.8
- M3_wick_reject TP50: n=143 W/L/T=45/95/3 win%=31.5 avg=-2.08 expR=-0.077 PF=0.88 tot=-296.9 DD=-414.9
- M3_wick_reject TP100: n=143 W/L/T=28/105/10 win%=19.6 avg=+1.90 expR=+0.070 PF=1.1 tot=+271.8 DD=-405.0
- M4_reject_session_3dc TP50: n=70 W/L/T=22/47/1 win%=31.4 avg=-2.13 expR=-0.079 PF=0.88 tot=-149.1 DD=-251.1
- M4_reject_session_3dc TP100: n=70 W/L/T=15/51/4 win%=21.4 avg=+4.14 expR=+0.153 PF=1.21 tot=+289.5 DD=-385.1
- M5_touch_breakout TP50: n=154 W/L/T=32/117/5 win%=20.8 avg=-9.90 expR=-0.366 PF=0.52 tot=-1523.9 DD=-1523.9
- M5_touch_breakout TP100: n=154 W/L/T=16/126/12 win%=10.4 avg=-9.72 expR=-0.360 PF=0.56 tot=-1496.7 DD=-1600.1

PORTFOLIO CAP 3/DAY (signals -> kept, win%, avg pips, expR, PF):
- M1_touch_fade TP50: signals=154 kept=138 win%=18.8 avg=-11.85 expR=-0.439 PF=0.45
- M1_touch_fade TP100: signals=154 kept=138 win%=10.1 avg=-9.93 expR=-0.368 PF=0.56
- M3_wick_reject TP50: signals=143 kept=130 win%=30.8 avg=-2.72 expR=-0.101 PF=0.85
- M3_wick_reject TP100: signals=143 kept=130 win%=18.5 avg=+0.71 expR=+0.026 PF=1.04
- M4_reject_session_3dc TP50: signals=70 kept=68 win%=32.4 avg=-1.40 expR=-0.052 PF=0.92
- M4_reject_session_3dc TP100: signals=70 kept=68 win%=22.1 avg=+5.05 expR=+0.187 PF=1.26

PER PAIR (M1 TP50 | M3 TP50): n, win%, avg pips
- DOW: M1 n=17 win%=11.8 avg=-17.94 | M3 n=15 win%=20.0 avg=-11.60
- NSDQ: M1 n=18 win%=22.2 avg=-9.89 | M3 n=18 win%=55.6 avg=+15.78
- SP: M1 n=16 win%=18.8 avg=-10.69 | M3 n=16 win%=31.2 avg=-1.11
- NIKKEI: M1 n=18 win%=5.6 avg=-22.72 | M3 n=17 win%=11.8 avg=-17.94
- DAX: M1 n=20 win%=20.0 avg=-11.60 | M3 n=17 win%=29.4 avg=-4.35
- BTCUSD: M1 n=16 win%=0.0 avg=-27.00 | M3 n=16 win%=12.5 avg=-17.38
- GBPUSD: M1 n=18 win%=27.8 avg=-2.38 | M3 n=17 win%=29.4 avg=-1.59
- GBPJPY: M1 n=14 win%=42.9 avg=+6.00 | M3 n=12 win%=58.3 avg=+17.92
- GBPCHF: M1 n=17 win%=41.2 avg=+6.39 | M3 n=15 win%=40.0 avg=+5.33

M1_touch_fade TP50 by side: HIGH: n=65 win%=27.7 avg=-4.78 expR=-0.177 | LOW: n=89 win%=15.7 avg=-14.23 expR=-0.527
M1_touch_fade TP50 by session: London: n=42 win%=26.2 avg=-4.73 expR=-0.175 | New York: n=54 win%=24.1 avg=-8.46 expR=-0.313 | Asia/Other: n=58 win%=13.8 avg=-15.88 expR=-0.588
M1_touch_fade TP50 by 3dc: Day 1: n=111 win%=19.8 avg=-10.96 expR=-0.406 | Day 2: n=24 win%=16.7 avg=-12.92 expR=-0.478 | Day 3: n=17 win%=29.4 avg=-4.35 expR=-0.161 | Reset/Pause: n=2 win%=50.0 avg=+11.50 expR=+0.426
M1_touch_fade TP50 by adr: ADR(14) reached: n=81 win%=23.5 avg=-8.58 expR=-0.318 | ADR(14) not reached: n=73 win%=17.8 avg=-12.08 expR=-0.447
M3_wick_reject TP50 by side: HIGH: n=61 win%=32.8 avg=-0.99 expR=-0.036 | LOW: n=82 win%=30.5 avg=-2.89 expR=-0.107
M3_wick_reject TP50 by session: London: n=34 win%=32.4 avg=-0.71 expR=-0.026 | New York: n=52 win%=34.6 avg=+0.22 expR=+0.008 | Asia/Other: n=57 win%=28.1 avg=-4.98 expR=-0.185
M3_wick_reject TP50 by 3dc: Day 1: n=109 win%=31.2 avg=-2.34 expR=-0.087 | Day 2: n=20 win%=25.0 avg=-6.29 expR=-0.233 | Day 3: n=11 win%=45.5 avg=+8.00 expR=+0.296 | Reset/Pause: n=3 win%=33.3 avg=-1.33 expR=-0.049
M3_wick_reject TP50 by adr: ADR(14) reached: n=83 win%=30.1 avg=-2.61 expR=-0.097 | ADR(14) not reached: n=60 win%=33.3 avg=-1.33 expR=-0.049

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) verdict on whether this 4-month test shows a real edge or noise; (2) the 3-5 biggest weaknesses of the models or their assumptions; (3) which model/filter combination deserves to go forward and what to test next; (4) any math or logic error you see. Keep it in your role format.