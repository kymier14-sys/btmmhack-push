# ICT Judas swing backtests on 15m candles: SL 40 pips, TP 100/150 pips

- Generated 2026-12-22T06:00:30Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
- Symbols: DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF (FX: GBPUSD, GBPJPY, GBPCHF; Indices: DOW, NSDQ, SP, NIKKEI, DAX; Crypto: BTCUSD). All entries and exits use 15-minute candles. J1 uses New York local time with daylight saving; J2-J4 use fixed UTC windows (no DST shift, same convention as earlier tests).
- Barriers: SL 40 pips and TP 100 and 150 pips fixed from entry. Worst-case fill: stop first if one candle holds both. Exit at the last 15m close of the UTC day (TIME) if no barrier is hit. Gross before costs; net = average pips minus 2 (round-trip cost). Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.

## Models

- **J1_ict_judas_london**: Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day
- **J2_london_judas_mss**: Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day
- **J3_london_judas_reject**: Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day
- **J4_ny_judas_mss**: New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day

## 1. Overall results

| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J1_ict_judas_london | 100 | 238 | 36/145/57 | 15.1% | -6.36 | -0.159 | 0.75 | -1513.0 | -1721.2 | -8.36 |
| J1_ict_judas_london | 150 | 238 | 23/155/60 | 9.7% | -7.84 | -0.196 | 0.71 | -1866.7 | -2244.2 | -9.84 |
| J2_london_judas_mss | 100 | 298 | 53/166/79 | 17.8% | -1.72 | -0.043 | 0.93 | -511.1 | -1213.6 | -3.72 |
| J2_london_judas_mss | 150 | 298 | 35/178/85 | 11.7% | -2.23 | -0.056 | 0.91 | -663.6 | -1734.2 | -4.23 |
| J3_london_judas_reject | 100 | 581 | 106/314/161 | 18.2% | -0.70 | -0.018 | 0.97 | -409.6 | -2128.4 | -2.70 |
| J3_london_judas_reject | 150 | 581 | 65/340/176 | 11.2% | -2.34 | -0.059 | 0.91 | -1361.5 | -2601.7 | -4.34 |
| J4_ny_judas_mss | 100 | 368 | 54/192/122 | 14.7% | -3.66 | -0.091 | 0.84 | -1345.8 | -1973.3 | -5.66 |
| J4_ny_judas_mss | 150 | 368 | 34/202/132 | 9.2% | -4.02 | -0.100 | 0.83 | -1478.7 | -1959.2 | -6.02 |

- J1 setup funnel (symbol-days in the test window): days with Asian range and window = 809, days with a sweep = 746, days with a close back inside within 1 hour = 538, days with a full trigger = 238.

## 2. Side split (HIGH = sells, LOW = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| J1_ict_judas_london | 100 | 107 / 19.6% / +1.11 | 131 / 11.5% / -12.45 |
| J1_ict_judas_london | 150 | 107 / 11.2% / -3.38 | 131 / 8.4% / -11.49 |
| J2_london_judas_mss | 100 | 153 / 20.3% / +1.17 | 145 / 15.2% / -4.76 |
| J2_london_judas_mss | 150 | 153 / 11.8% / -0.81 | 145 / 11.7% / -3.73 |
| J3_london_judas_reject | 100 | 305 / 21.3% / +3.28 | 276 / 14.9% / -5.11 |
| J3_london_judas_reject | 150 | 305 / 11.8% / -0.26 | 276 / 10.5% / -4.64 |
| J4_ny_judas_mss | 100 | 186 / 17.7% / +0.19 | 182 / 11.5% / -7.59 |
| J4_ny_judas_mss | 150 | 186 / 10.2% / -1.88 | 182 / 8.2% / -6.20 |

## 3. Asset group split (avg pips / n)

| Model | TP | FX | Indices | Crypto |
| --- | --- | --- | --- | --- |
| J1_ict_judas_london | 100 | -4.28 / 83 | -4.98 / 124 | -17.42 / 31 |
| J1_ict_judas_london | 150 | -4.93 / 83 | -9.41 / 124 | -9.35 / 31 |
| J2_london_judas_mss | 100 | +0.04 / 103 | -2.11 / 159 | -5.00 / 36 |
| J2_london_judas_mss | 150 | -0.67 / 103 | -4.25 / 159 | +2.22 / 36 |
| J3_london_judas_reject | 100 | -0.60 / 202 | -0.09 / 306 | -3.56 / 73 |
| J3_london_judas_reject | 150 | -0.02 / 202 | -4.21 / 306 | -0.96 / 73 |
| J4_ny_judas_mss | 100 | +2.57 / 120 | -6.54 / 201 | -7.23 / 47 |
| J4_ny_judas_mss | 150 | +2.37 / 120 | -6.98 / 201 | -7.66 / 47 |

## 4. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J1_ict_judas_london | 100 | 238 | -2.73 | -10.34 | -6.33 | -0.64 | -6.36 | -8.98 | 2/9 |
| J1_ict_judas_london | 150 | 238 | -6.95 | -12.76 | -4.99 | 3.57 | -7.84 | -11.21 | 2/9 |
| J2_london_judas_mss | 100 | 298 | 4.91 | -7.66 | -2.34 | 2.77 | -1.72 | -2.95 | 2/9 |
| J2_london_judas_mss | 150 | 298 | -2.04 | -4.86 | -1.67 | 9.53 | -2.23 | -3.42 | 5/9 |
| J3_london_judas_reject | 100 | 581 | -0.33 | -8.25 | 3.22 | -0.59 | -0.70 | -1.65 | 2/9 |
| J3_london_judas_reject | 150 | 581 | -5.43 | -5.96 | -0.11 | 1.58 | -2.34 | -3.41 | 3/9 |
| J4_ny_judas_mss | 100 | 368 | 6.07 | -7.06 | -7.04 | -3.64 | -3.66 | -5.38 | 4/9 |
| J4_ny_judas_mss | 150 | 368 | 4.11 | -4.05 | -8.88 | -3.43 | -4.02 | -5.72 | 4/9 |

## 5. Per pair for the best rows (top 3 with n >= 20)

### J3_london_judas_reject TP100 (all pairs: n=581, win 18.2%, avg -0.70 pips, PF 0.97)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 70 | 28.6% | +0.00 | +0.0 |
| NSDQ | 55 | 34.5% | +8.36 | +460.0 |
| SP | 58 | 10.3% | -1.65 | -95.8 |
| NIKKEI | 34 | 20.6% | -11.18 | -380.0 |
| DAX | 89 | 28.1% | -0.13 | -11.6 |
| BTCUSD | 73 | 26.0% | -3.56 | -260.0 |
| GBPUSD | 64 | 3.1% | -1.88 | -120.2 |
| GBPJPY | 63 | 12.7% | -0.84 | -53.2 |
| GBPCHF | 75 | 0.0% | +0.68 | +51.2 |

### J2_london_judas_mss TP100 (all pairs: n=298, win 17.8%, avg -1.72 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 41 | 24.4% | -5.85 | -240.0 |
| NSDQ | 29 | 27.6% | -1.38 | -40.0 |
| SP | 29 | 6.9% | -1.37 | -39.6 |
| NIKKEI | 18 | 27.8% | -1.11 | -20.0 |
| DAX | 42 | 28.6% | +0.10 | +4.3 |
| BTCUSD | 36 | 25.0% | -5.00 | -180.0 |
| GBPUSD | 29 | 6.9% | +9.71 | +281.5 |
| GBPJPY | 37 | 13.5% | -2.65 | -98.1 |
| GBPCHF | 37 | 0.0% | -4.84 | -179.2 |

### J2_london_judas_mss TP150 (all pairs: n=298, win 11.7%, avg -2.23 pips, PF 0.91)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 41 | 14.6% | -12.20 | -500.0 |
| NSDQ | 29 | 20.7% | +2.42 | +70.3 |
| SP | 29 | 6.9% | +2.08 | +60.4 |
| NIKKEI | 18 | 22.2% | +2.22 | +40.0 |
| DAX | 42 | 16.7% | -8.23 | -345.7 |
| BTCUSD | 36 | 22.2% | +2.22 | +80.0 |
| GBPUSD | 29 | 0.0% | +8.82 | +255.7 |
| GBPJPY | 37 | 5.4% | -3.92 | -145.1 |
| GBPCHF | 37 | 0.0% | -4.84 | -179.2 |

## 6. Notes and limits

- ICT Judas swing rules are not identical across sources. J1 follows one strict written version (first sweep only, close back inside within 1 hour, close through the midnight open, cancel on a close beyond the swept side). J2-J4 are the common simplified forms: sweep + 15m structure shift (close beyond the sweep candle's opposite extreme) or sweep + rejection close, in fixed UTC killzones (London 07:00-10:00, New York 12:00-15:00, winter time).
- The PDF/ICT structural stop (beyond the swept extreme) and the ICT native target (opposite side of the Asian range, then previous day high/low) are not used here. Both parameter sets use the house fixed-pip grid so results compare with C3. A structural-stop + opposite-liquidity-target test is a separate follow-up.
- Entry is at the close of the confirmation candle, not on an FVG/order-block retrace as some ICT traders do. No spread/slippage beyond the 2-pip cost line, no news filter, no DST adjustment for J2-J4.
- Same 18 weeks, in-sample. Research only, not financial advice. The sole trader decides every trade.
