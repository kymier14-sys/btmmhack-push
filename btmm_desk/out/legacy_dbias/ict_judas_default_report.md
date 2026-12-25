# ICT Judas swing backtests on 15m candles: SL 27 pips, TP 50/100 pips

- Generated 2026-12-22T06:00:30Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (FX: GBPUSD, GBPJPY, GBPCHF; Indices: DOW, NSDQ, SP, NIKKEI, DAX; Crypto: BTCUSD). All entries and exits use 15-minute candles. J1 uses New York local time with daylight saving; J2-J4 use fixed UTC windows (no DST shift, same convention as earlier tests).
- Barriers: SL 27 pips and TP 50 and 100 pips fixed from entry. Worst-case fill: stop first if one candle holds both. Exit at the last 15m close of the UTC day (TIME) if no barrier is hit. Gross before costs; net = average pips minus 2 (round-trip cost). Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.

## Models

- **J1_ict_judas_london**: Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day
- **J2_london_judas_mss**: Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day
- **J3_london_judas_reject**: Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day
- **J4_ny_judas_mss**: New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day

## 1. Overall results

| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J1_ict_judas_london | 50 | 238 | 50/152/36 | 21.0% | -5.55 | -0.206 | 0.69 | -1321.0 | -1326.2 | -7.55 |
| J1_ict_judas_london | 100 | 238 | 22/170/46 | 9.2% | -6.90 | -0.255 | 0.65 | -1641.2 | -1646.4 | -8.90 |
| J2_london_judas_mss | 50 | 298 | 81/175/42 | 27.2% | -1.43 | -0.053 | 0.91 | -427.6 | -809.2 | -3.43 |
| J2_london_judas_mss | 100 | 298 | 41/201/56 | 13.8% | -1.20 | -0.045 | 0.94 | -358.4 | -872.5 | -3.20 |
| J3_london_judas_reject | 50 | 581 | 148/349/84 | 25.5% | -2.66 | -0.098 | 0.84 | -1543.5 | -2154.4 | -4.66 |
| J3_london_judas_reject | 100 | 581 | 81/388/112 | 13.9% | -1.30 | -0.048 | 0.93 | -755.0 | -1879.6 | -3.30 |
| J4_ny_judas_mss | 50 | 368 | 74/209/85 | 20.1% | -3.89 | -0.144 | 0.76 | -1431.3 | -1690.6 | -5.89 |
| J4_ny_judas_mss | 100 | 368 | 42/226/100 | 11.4% | -2.19 | -0.081 | 0.87 | -804.8 | -1146.3 | -4.19 |

- J1 setup funnel (symbol-days in the test window): days with Asian range and window = 809, days with a sweep = 746, days with a close back inside within 1 hour = 538, days with a full trigger = 238.

## 2. Side split (HIGH = sells, LOW = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| J1_ict_judas_london | 50 | 107 / 27.1% / -0.50 | 131 / 16.0% / -9.68 |
| J1_ict_judas_london | 100 | 107 / 11.2% / -3.42 | 131 / 7.6% / -9.73 |
| J2_london_judas_mss | 50 | 153 / 33.3% / +4.33 | 145 / 20.7% / -7.52 |
| J2_london_judas_mss | 100 | 153 / 18.3% / +4.55 | 145 / 9.0% / -7.27 |
| J3_london_judas_reject | 50 | 305 / 28.5% / +0.21 | 276 / 22.1% / -5.83 |
| J3_london_judas_reject | 100 | 305 / 17.0% / +3.09 | 276 / 10.5% / -6.15 |
| J4_ny_judas_mss | 50 | 186 / 22.6% / -1.22 | 182 / 17.6% / -6.62 |
| J4_ny_judas_mss | 100 | 186 / 14.5% / +1.24 | 182 / 8.2% / -5.69 |

## 3. Asset group split (avg pips / n)

| Model | TP | FX | Indices | Crypto |
| --- | --- | --- | --- | --- |
| J1_ict_judas_london | 50 | -4.21 / 83 | -3.57 / 124 | -17.06 / 31 |
| J1_ict_judas_london | 100 | -5.03 / 83 | -7.22 / 124 | -10.61 / 31 |
| J2_london_judas_mss | 50 | -1.72 / 103 | -0.31 / 159 | -5.61 / 36 |
| J2_london_judas_mss | 100 | +1.31 / 103 | -3.38 / 159 | +1.22 / 36 |
| J3_london_judas_reject | 50 | -2.18 / 202 | -1.19 / 306 | -10.12 / 73 |
| J3_london_judas_reject | 100 | -1.77 / 202 | -1.08 / 306 | -0.90 / 73 |
| J4_ny_judas_mss | 50 | +2.77 / 120 | -5.91 / 201 | -12.26 / 47 |
| J4_ny_judas_mss | 100 | +1.95 / 120 | -3.91 / 201 | -5.38 / 47 |

## 4. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J1_ict_judas_london | 50 | 238 | -6.48 | -4.83 | -1.25 | -6.18 | -5.55 | -7.01 | 3/9 |
| J1_ict_judas_london | 100 | 238 | -3.08 | -9.6 | -5.18 | -6.14 | -6.90 | -8.30 | 2/9 |
| J2_london_judas_mss | 50 | 298 | 1.09 | -3.74 | -1.65 | 0.81 | -1.43 | -3.35 | 2/9 |
| J2_london_judas_mss | 100 | 298 | 2.1 | -3.85 | -2.47 | 6.25 | -1.20 | -2.51 | 4/9 |
| J3_london_judas_reject | 50 | 581 | -2.21 | -6.85 | -2.26 | 0.16 | -2.66 | -3.39 | 3/9 |
| J3_london_judas_reject | 100 | 581 | 0.06 | -6.97 | 2.79 | -2.58 | -1.30 | -1.75 | 3/9 |
| J4_ny_judas_mss | 50 | 368 | -1.31 | -5.2 | -3.84 | -1.3 | -3.89 | -6.21 | 4/9 |
| J4_ny_judas_mss | 100 | 368 | 3.58 | -3.14 | -1.71 | -5.31 | -2.19 | -4.53 | 4/9 |

## 5. Per pair for the best rows (top 3 with n >= 20)

### J2_london_judas_mss TP100 (all pairs: n=298, win 13.8%, avg -1.20 pips, PF 0.94)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 41 | 22.0% | +0.88 | +36.0 |
| NSDQ | 29 | 20.7% | -0.72 | -21.0 |
| SP | 29 | 3.4% | -6.98 | -202.3 |
| NIKKEI | 18 | 11.1% | -12.89 | -232.0 |
| DAX | 42 | 19.0% | -2.81 | -118.0 |
| BTCUSD | 36 | 22.2% | +1.22 | +44.0 |
| GBPUSD | 29 | 6.9% | +10.91 | +316.5 |
| GBPJPY | 37 | 13.5% | +1.08 | +40.1 |
| GBPCHF | 37 | 0.0% | -5.99 | -221.7 |

### J3_london_judas_reject TP100 (all pairs: n=581, win 13.9%, avg -1.30 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 70 | 21.4% | +0.21 | +15.0 |
| NSDQ | 55 | 23.6% | +3.02 | +166.0 |
| SP | 58 | 10.3% | +0.24 | +14.2 |
| NIKKEI | 34 | 11.8% | -12.06 | -410.0 |
| DAX | 89 | 20.2% | -1.31 | -117.0 |
| BTCUSD | 73 | 20.5% | -0.90 | -66.0 |
| GBPUSD | 64 | 3.1% | -1.58 | -101.4 |
| GBPJPY | 63 | 12.7% | -2.61 | -164.5 |
| GBPCHF | 75 | 0.0% | -1.22 | -91.3 |

### J2_london_judas_mss TP50 (all pairs: n=298, win 27.2%, avg -1.43 pips, PF 0.91)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 41 | 48.8% | +10.56 | +433.0 |
| NSDQ | 29 | 31.0% | -3.10 | -90.0 |
| SP | 29 | 24.1% | -2.79 | -80.9 |
| NIKKEI | 18 | 16.7% | -14.17 | -255.0 |
| DAX | 42 | 33.3% | -1.33 | -56.0 |
| BTCUSD | 36 | 27.8% | -5.61 | -202.0 |
| GBPUSD | 29 | 20.7% | +7.15 | +207.3 |
| GBPJPY | 37 | 29.7% | -4.11 | -152.0 |
| GBPCHF | 37 | 2.7% | -6.27 | -232.0 |

## 6. Notes and limits

- ICT Judas swing rules are not identical across sources. J1 follows one strict written version (first sweep only, close back inside within 1 hour, close through the midnight open, cancel on a close beyond the swept side). J2-J4 are the common simplified forms: sweep + 15m structure shift (close beyond the sweep candle's opposite extreme) or sweep + rejection close, in fixed UTC killzones (London 07:00-10:00, New York 12:00-15:00, winter time).
- The PDF/ICT structural stop (beyond the swept extreme) and the ICT native target (opposite side of the Asian range, then previous day high/low) are not used here. Both parameter sets use the house fixed-pip grid so results compare with C3. A structural-stop + opposite-liquidity-target test is a separate follow-up.
- Entry is at the close of the confirmation candle, not on an FVG/order-block retrace as some ICT traders do. No spread/slippage beyond the 2-pip cost line, no news filter, no DST adjustment for J2-J4.
- Same 18 weeks, in-sample. Research only, not financial advice. The sole trader decides every trade.
