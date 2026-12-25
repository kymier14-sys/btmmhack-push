ICT Judas swing backtests on 15m, 4 months (E8), 9 watchlist pairs, SL 27 pips, TP 50/100 pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
Models:
- J1_ict_judas_london: Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day
- J2_london_judas_mss: Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day
- J3_london_judas_reject: Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day
- J4_ny_judas_mss: New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day

OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):
- J1_ict_judas_london TP50: n=238 W/L/T=50/152/36 win%=21.0 avg=-5.55 expR=-0.206 PF=0.69 tot=-1321.0 DD=-1326.2 net2=-7.55
- J1_ict_judas_london TP100: n=238 W/L/T=22/170/46 win%=9.2 avg=-6.90 expR=-0.255 PF=0.65 tot=-1641.2 DD=-1646.4 net2=-8.90
- J2_london_judas_mss TP50: n=298 W/L/T=81/175/42 win%=27.2 avg=-1.43 expR=-0.053 PF=0.91 tot=-427.6 DD=-809.2 net2=-3.43
- J2_london_judas_mss TP100: n=298 W/L/T=41/201/56 win%=13.8 avg=-1.20 expR=-0.045 PF=0.94 tot=-358.4 DD=-872.5 net2=-3.20
- J3_london_judas_reject TP50: n=581 W/L/T=148/349/84 win%=25.5 avg=-2.66 expR=-0.098 PF=0.84 tot=-1543.5 DD=-2154.4 net2=-4.66
- J3_london_judas_reject TP100: n=581 W/L/T=81/388/112 win%=13.9 avg=-1.30 expR=-0.048 PF=0.93 tot=-755.0 DD=-1879.6 net2=-3.30
- J4_ny_judas_mss TP50: n=368 W/L/T=74/209/85 win%=20.1 avg=-3.89 expR=-0.144 PF=0.76 tot=-1431.3 DD=-1690.6 net2=-5.89
- J4_ny_judas_mss TP100: n=368 W/L/T=42/226/100 win%=11.4 avg=-2.19 expR=-0.081 PF=0.87 tot=-804.8 DD=-1146.3 net2=-4.19
J1 funnel: days=809 sweeps=746 close_back=538 triggers=238.

SIDE / ASSET split (n, win%, avg pips):
- J1_ict_judas_london TP50: HIGH n=107 win%=27.1 avg=-0.50 | LOW n=131 win%=16.0 avg=-9.68 | FX n=83 avg=-4.21 | Indices n=124 avg=-3.57 | Crypto n=31 avg=-17.06
- J1_ict_judas_london TP100: HIGH n=107 win%=11.2 avg=-3.42 | LOW n=131 win%=7.6 avg=-9.73 | FX n=83 avg=-5.03 | Indices n=124 avg=-7.22 | Crypto n=31 avg=-10.61
- J2_london_judas_mss TP50: HIGH n=153 win%=33.3 avg=+4.33 | LOW n=145 win%=20.7 avg=-7.52 | FX n=103 avg=-1.72 | Indices n=159 avg=-0.31 | Crypto n=36 avg=-5.61
- J2_london_judas_mss TP100: HIGH n=153 win%=18.3 avg=+4.55 | LOW n=145 win%=9.0 avg=-7.27 | FX n=103 avg=+1.31 | Indices n=159 avg=-3.38 | Crypto n=36 avg=+1.22
- J3_london_judas_reject TP50: HIGH n=305 win%=28.5 avg=+0.21 | LOW n=276 win%=22.1 avg=-5.83 | FX n=202 avg=-2.18 | Indices n=306 avg=-1.19 | Crypto n=73 avg=-10.12
- J3_london_judas_reject TP100: HIGH n=305 win%=17.0 avg=+3.09 | LOW n=276 win%=10.5 avg=-6.15 | FX n=202 avg=-1.77 | Indices n=306 avg=-1.08 | Crypto n=73 avg=-0.90
- J4_ny_judas_mss TP50: HIGH n=186 win%=22.6 avg=-1.22 | LOW n=182 win%=17.6 avg=-6.62 | FX n=120 avg=+2.77 | Indices n=201 avg=-5.91 | Crypto n=47 avg=-12.26
- J4_ny_judas_mss TP100: HIGH n=186 win%=14.5 avg=+1.24 | LOW n=182 win%=8.2 avg=-5.69 | FX n=120 avg=+1.95 | Indices n=201 avg=-3.91 | Crypto n=47 avg=-5.38

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- J1_ict_judas_london_TP50: Sep=-6.48 Oct=-4.83 Nov=-1.25 Dec=-6.18 | w/o best(NSDQ)=-7.01 | pos pairs=3/9
- J1_ict_judas_london_TP100: Sep=-3.08 Oct=-9.6 Nov=-5.18 Dec=-6.14 | w/o best(GBPCHF)=-8.30 | pos pairs=2/9
- J2_london_judas_mss_TP50: Sep=1.09 Oct=-3.74 Nov=-1.65 Dec=0.81 | w/o best(DOW)=-3.35 | pos pairs=2/9
- J2_london_judas_mss_TP100: Sep=2.1 Oct=-3.85 Nov=-2.47 Dec=6.25 | w/o best(GBPUSD)=-2.51 | pos pairs=4/9
- J3_london_judas_reject_TP50: Sep=-2.21 Oct=-6.85 Nov=-2.26 Dec=0.16 | w/o best(DOW)=-3.39 | pos pairs=3/9
- J3_london_judas_reject_TP100: Sep=0.06 Oct=-6.97 Nov=2.79 Dec=-2.58 | w/o best(NSDQ)=-1.75 | pos pairs=3/9
- J4_ny_judas_mss_TP50: Sep=-1.31 Oct=-5.2 Nov=-3.84 Dec=-1.3 | w/o best(DAX)=-6.21 | pos pairs=4/9
- J4_ny_judas_mss_TP100: Sep=3.58 Oct=-3.14 Nov=-1.71 Dec=-5.31 | w/o best(DAX)=-4.53 | pos pairs=4/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) Which ICT Judas variant, if any, shows a credible edge, and under which SL/TP set? (2) Is the edge in the Judas swing itself or in one side/asset group? (3) Weakest parts of how the ICT rules were coded, and what one check or change would you do next? (4) Math/logic errors. Use your role format, max 200 words.