ICT Judas swing backtests on 15m, 4 months (E8), 9 watchlist pairs, SL 40 pips, TP 100/150 pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial).
Models:
- J1_ict_judas_london: Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day
- J2_london_judas_mss: Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day
- J3_london_judas_reject: Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day
- J4_ny_judas_mss: New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day

OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):
- J1_ict_judas_london TP100: n=238 W/L/T=36/145/57 win%=15.1 avg=-6.36 expR=-0.159 PF=0.75 tot=-1513.0 DD=-1721.2 net2=-8.36
- J1_ict_judas_london TP150: n=238 W/L/T=23/155/60 win%=9.7 avg=-7.84 expR=-0.196 PF=0.71 tot=-1866.7 DD=-2244.2 net2=-9.84
- J2_london_judas_mss TP100: n=298 W/L/T=53/166/79 win%=17.8 avg=-1.72 expR=-0.043 PF=0.93 tot=-511.1 DD=-1213.6 net2=-3.72
- J2_london_judas_mss TP150: n=298 W/L/T=35/178/85 win%=11.7 avg=-2.23 expR=-0.056 PF=0.91 tot=-663.6 DD=-1734.2 net2=-4.23
- J3_london_judas_reject TP100: n=581 W/L/T=106/314/161 win%=18.2 avg=-0.70 expR=-0.018 PF=0.97 tot=-409.6 DD=-2128.4 net2=-2.70
- J3_london_judas_reject TP150: n=581 W/L/T=65/340/176 win%=11.2 avg=-2.34 expR=-0.059 PF=0.91 tot=-1361.5 DD=-2601.7 net2=-4.34
- J4_ny_judas_mss TP100: n=368 W/L/T=54/192/122 win%=14.7 avg=-3.66 expR=-0.091 PF=0.84 tot=-1345.8 DD=-1973.3 net2=-5.66
- J4_ny_judas_mss TP150: n=368 W/L/T=34/202/132 win%=9.2 avg=-4.02 expR=-0.100 PF=0.83 tot=-1478.7 DD=-1959.2 net2=-6.02
J1 funnel: days=809 sweeps=746 close_back=538 triggers=238.

SIDE / ASSET split (n, win%, avg pips):
- J1_ict_judas_london TP100: HIGH n=107 win%=19.6 avg=+1.11 | LOW n=131 win%=11.5 avg=-12.45 | FX n=83 avg=-4.28 | Indices n=124 avg=-4.98 | Crypto n=31 avg=-17.42
- J1_ict_judas_london TP150: HIGH n=107 win%=11.2 avg=-3.38 | LOW n=131 win%=8.4 avg=-11.49 | FX n=83 avg=-4.93 | Indices n=124 avg=-9.41 | Crypto n=31 avg=-9.35
- J2_london_judas_mss TP100: HIGH n=153 win%=20.3 avg=+1.17 | LOW n=145 win%=15.2 avg=-4.76 | FX n=103 avg=+0.04 | Indices n=159 avg=-2.11 | Crypto n=36 avg=-5.00
- J2_london_judas_mss TP150: HIGH n=153 win%=11.8 avg=-0.81 | LOW n=145 win%=11.7 avg=-3.73 | FX n=103 avg=-0.67 | Indices n=159 avg=-4.25 | Crypto n=36 avg=+2.22
- J3_london_judas_reject TP100: HIGH n=305 win%=21.3 avg=+3.28 | LOW n=276 win%=14.9 avg=-5.11 | FX n=202 avg=-0.60 | Indices n=306 avg=-0.09 | Crypto n=73 avg=-3.56
- J3_london_judas_reject TP150: HIGH n=305 win%=11.8 avg=-0.26 | LOW n=276 win%=10.5 avg=-4.64 | FX n=202 avg=-0.02 | Indices n=306 avg=-4.21 | Crypto n=73 avg=-0.96
- J4_ny_judas_mss TP100: HIGH n=186 win%=17.7 avg=+0.19 | LOW n=182 win%=11.5 avg=-7.59 | FX n=120 avg=+2.57 | Indices n=201 avg=-6.54 | Crypto n=47 avg=-7.23
- J4_ny_judas_mss TP150: HIGH n=186 win%=10.2 avg=-1.88 | LOW n=182 win%=8.2 avg=-6.20 | FX n=120 avg=+2.37 | Indices n=201 avg=-6.98 | Crypto n=47 avg=-7.66

ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):
- J1_ict_judas_london_TP100: Sep=-2.73 Oct=-10.34 Nov=-6.33 Dec=-0.64 | w/o best(NSDQ)=-8.98 | pos pairs=2/9
- J1_ict_judas_london_TP150: Sep=-6.95 Oct=-12.76 Nov=-4.99 Dec=3.57 | w/o best(NSDQ)=-11.21 | pos pairs=2/9
- J2_london_judas_mss_TP100: Sep=4.91 Oct=-7.66 Nov=-2.34 Dec=2.77 | w/o best(GBPUSD)=-2.95 | pos pairs=2/9
- J2_london_judas_mss_TP150: Sep=-2.04 Oct=-4.86 Nov=-1.67 Dec=9.53 | w/o best(GBPUSD)=-3.42 | pos pairs=5/9
- J3_london_judas_reject_TP100: Sep=-0.33 Oct=-8.25 Nov=3.22 Dec=-0.59 | w/o best(NSDQ)=-1.65 | pos pairs=2/9
- J3_london_judas_reject_TP150: Sep=-5.43 Oct=-5.96 Nov=-0.11 Dec=1.58 | w/o best(NSDQ)=-3.41 | pos pairs=3/9
- J4_ny_judas_mss_TP100: Sep=6.07 Oct=-7.06 Nov=-7.04 Dec=-3.64 | w/o best(DAX)=-5.38 | pos pairs=4/9
- J4_ny_judas_mss_TP150: Sep=4.11 Oct=-4.05 Nov=-8.88 Dec=-3.43 | w/o best(DAX)=-5.72 | pos pairs=4/9

TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) Which ICT Judas variant, if any, shows a credible edge, and under which SL/TP set? (2) Is the edge in the Judas swing itself or in one side/asset group? (3) Weakest parts of how the ICT rules were coded, and what one check or change would you do next? (4) Math/logic errors. Use your role format, max 200 words.