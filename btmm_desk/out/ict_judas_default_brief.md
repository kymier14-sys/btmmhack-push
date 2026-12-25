ICT Judas swing backtests on 15m, 4 months (E8), 9 watchlist pairs, SL 27 pips, TP 50/100 pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
Models:
- J1_ict_judas_london: Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day
- J2_london_judas_mss: Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day
- J3_london_judas_reject: Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day
- J4_ny_judas_mss: New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day

OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):
- J1_ict_judas_london TP50: n=240 W/L/T=51/153/36 win%=21.2 avg=-5.41 expR=-0.200 PF=0.69 tot=-1298.0 DD=-1348.0 net2=-7.41
- J1_ict_judas_london TP100: n=240 W/L/T=23/171/46 win%=9.6 avg=-6.53 expR=-0.242 PF=0.67 tot=-1568.2 DD=-1668.2 net2=-8.53
- J2_london_judas_mss TP50: n=301 W/L/T=83/175/43 win%=27.6 avg=-1.08 expR=-0.040 PF=0.93 tot=-324.6 DD=-809.2 net2=-3.08
- J2_london_judas_mss TP100: n=301 W/L/T=41/202/58 win%=13.6 avg=-1.12 expR=-0.041 PF=0.94 tot=-337.2 DD=-872.5 net2=-3.12
- J3_london_judas_reject TP50: n=585 W/L/T=149/351/85 win%=25.5 avg=-2.63 expR=-0.097 PF=0.84 tot=-1540.0 DD=-2154.4 net2=-4.63
- J3_london_judas_reject TP100: n=585 W/L/T=81/390/114 win%=13.8 avg=-1.25 expR=-0.046 PF=0.93 tot=-732.0 DD=-1879.6 net2=-3.25
- J4_ny_judas_mss TP50: n=368 W/L/T=74/209/85 win%=20.1 avg=-3.89 expR=-0.144 PF=0.76 tot=-1431.3 DD=-1690.6 net2=-5.89
- J4_ny_judas_mss TP100: n=368 W/L/T=42/226/100 win%=11.4 avg=-2.19 expR=-0.081 PF=0.87 tot=-804.8 DD=-1146.3 net2=-4.19
J1 funnel: days=818 sweeps=755 close_back=546 triggers=240.

SIDE / ASSET split (n, win%, avg pips):
- J1_ict_judas_london TP50: HIGH n=107 win%=27.1 avg=-0.50 | LOW n=133 win%=16.5 avg=-9.36 | FX n=84 avg=-4.48 | Indices n=125 avg=-3.14 | Crypto n=31 avg=-17.06
- J1_ict_judas_london TP100: HIGH n=107 win%=11.2 avg=-3.42 | LOW n=133 win%=8.3 avg=-9.04 | FX n=84 avg=-5.29 | Indices n=125 avg=-6.36 | Crypto n=31 avg=-10.61
- J2_london_judas_mss TP50: HIGH n=154 win%=33.8 avg=+4.62 | LOW n=147 win%=21.1 avg=-7.05 | FX n=105 avg=-1.18 | Indices n=160 avg=+0.01 | Crypto n=36 avg=-5.61
- J2_london_judas_mss TP100: HIGH n=154 win%=18.2 avg=+4.35 | LOW n=147 win%=8.8 avg=-6.85 | FX n=105 avg=+1.74 | Indices n=160 avg=-3.53 | Crypto n=36 avg=+1.22
- J3_london_judas_reject TP50: HIGH n=307 win%=28.3 avg=+0.04 | LOW n=278 win%=22.3 avg=-5.58 | FX n=205 avg=-2.00 | Indices n=307 avg=-1.27 | Crypto n=73 avg=-10.12
- J3_london_judas_reject TP100: HIGH n=307 win%=16.9 avg=+2.90 | LOW n=278 win%=10.4 avg=-5.83 | FX n=205 avg=-1.50 | Indices n=307 avg=-1.17 | Crypto n=73 avg=-0.90
- J4_ny_judas_mss TP50: HIGH n=186 win%=22.6 avg=-1.22 | LOW n=182 win%=17.6 avg=-6.62 | FX n=120 avg=+2.77 | Indices n=201 avg=-5.91 | Crypto n=47 avg=-12.26
- J4_ny_judas_mss TP100: HIGH n=186 win%=14.5 avg=+1.24 | LOW n=182 win%=8.2 avg=-5.69 | FX n=120 avg=+1.95 | Indices n=201 avg=-3.91 | Crypto n=47 avg=-5.38

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- J1_ict_judas_london_TP50: Sep=-6.48 Oct=-4.83 Nov=-1.25 Dec=-5.3 | w/o best(NSDQ)=-6.84 | pos pairs=3/9
- J1_ict_judas_london_TP100: Sep=-3.08 Oct=-9.6 Nov=-5.18 Dec=-4.01 | w/o best(GBPCHF)=-7.88 | pos pairs=2/9
- J2_london_judas_mss_TP50: Sep=1.09 Oct=-3.74 Nov=-1.65 Dec=3.52 | w/o best(DOW)=-3.12 | pos pairs=2/9
- J2_london_judas_mss_TP100: Sep=2.1 Oct=-3.85 Nov=-2.47 Dec=6.31 | w/o best(GBPUSD)=-2.40 | pos pairs=4/9
- J3_london_judas_reject_TP50: Sep=-2.21 Oct=-6.85 Nov=-2.26 Dec=0.19 | w/o best(DOW)=-3.31 | pos pairs=3/9
- J3_london_judas_reject_TP100: Sep=0.06 Oct=-6.97 Nov=2.79 Dec=-2.2 | w/o best(NSDQ)=-1.69 | pos pairs=2/9
- J4_ny_judas_mss_TP50: Sep=-1.31 Oct=-5.2 Nov=-3.84 Dec=-1.3 | w/o best(DAX)=-6.21 | pos pairs=4/9
- J4_ny_judas_mss_TP100: Sep=3.58 Oct=-3.14 Nov=-1.71 Dec=-5.31 | w/o best(DAX)=-4.53 | pos pairs=4/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) Which ICT Judas variant, if any, shows a credible edge, and under which SL/TP set? (2) Is the edge in the Judas swing itself or in one side/asset group? (3) Weakest parts of how the ICT rules were coded, and what one check or change would you do next? (4) Math/logic errors. Use your role format, max 200 words.