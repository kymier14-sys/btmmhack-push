# ICT Judas swing backtests on 15m candles: SL 40 pips, TP 100/150 pips

- Generated 2026-12-22T12:56:49Z UTC. Test period: weeks 2026-08-23 to 2026-12-20 (18 weeks, last partial).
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
| J1_ict_judas_london | 100 | 240 | 37/145/58 | 15.4% | -5.70 | -0.142 | 0.77 | -1367.9 | -1721.2 | -7.70 |
| J1_ict_judas_london | 150 | 240 | 24/155/61 | 10.0% | -6.96 | -0.174 | 0.74 | -1671.6 | -2244.2 | -8.96 |
| J2_london_judas_mss | 100 | 301 | 53/167/81 | 17.6% | -1.67 | -0.042 | 0.93 | -502.9 | -1213.6 | -3.67 |
| J2_london_judas_mss | 150 | 301 | 35/179/87 | 11.6% | -2.18 | -0.054 | 0.91 | -655.4 | -1734.2 | -4.18 |
| J3_london_judas_reject | 100 | 585 | 107/314/164 | 18.3% | -0.42 | -0.010 | 0.98 | -243.5 | -2128.4 | -2.42 |
| J3_london_judas_reject | 150 | 585 | 65/340/180 | 11.1% | -2.05 | -0.051 | 0.92 | -1199.3 | -2601.7 | -4.05 |
| J4_ny_judas_mss | 100 | 368 | 54/192/122 | 14.7% | -3.66 | -0.091 | 0.84 | -1345.8 | -1973.3 | -5.66 |
| J4_ny_judas_mss | 150 | 368 | 34/202/132 | 9.2% | -4.02 | -0.100 | 0.83 | -1478.7 | -1959.2 | -6.02 |

- J1 setup funnel (symbol-days in the test window): days with Asian range and window = 818, days with a sweep = 755, days with a close back inside within 1 hour = 546, days with a full trigger = 240.

## 2. Side split (HIGH = sells, LOW = buys)

| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |
| --- | --- | --- | --- |
| J1_ict_judas_london | 100 | 107 / 19.6% / +1.11 | 133 / 12.0% / -11.18 |
| J1_ict_judas_london | 150 | 107 / 11.2% / -3.38 | 133 / 9.0% / -9.85 |
| J2_london_judas_mss | 100 | 154 / 20.1% / +0.90 | 147 / 15.0% / -4.37 |
| J2_london_judas_mss | 150 | 154 / 11.7% / -1.06 | 147 / 11.6% / -3.35 |
| J3_london_judas_reject | 100 | 307 / 21.5% / +3.55 | 278 / 14.7% / -4.80 |
| J3_london_judas_reject | 150 | 307 / 11.7% / +0.02 | 278 / 10.4% / -4.33 |
| J4_ny_judas_mss | 100 | 186 / 17.7% / +0.19 | 182 / 11.5% / -7.59 |
| J4_ny_judas_mss | 150 | 186 / 10.2% / -1.88 | 182 / 8.2% / -6.20 |

## 3. Asset group split (avg pips / n)

| Model | TP | FX | Indices | Crypto |
| --- | --- | --- | --- | --- |
| J1_ict_judas_london | 100 | -3.70 / 84 | -4.14 / 125 | -17.42 / 31 |
| J1_ict_judas_london | 150 | -4.34 / 84 | -8.14 / 125 | -9.35 / 31 |
| J2_london_judas_mss | 100 | +0.50 / 105 | -2.35 / 160 | -5.00 / 36 |
| J2_london_judas_mss | 150 | -0.19 / 105 | -4.47 / 160 | +2.22 / 36 |
| J3_london_judas_reject | 100 | -0.27 / 205 | +0.24 / 307 | -3.56 / 73 |
| J3_london_judas_reject | 150 | +0.30 / 205 | -3.88 / 307 | -0.96 / 73 |
| J4_ny_judas_mss | 100 | +2.57 / 120 | -6.54 / 201 | -7.23 / 47 |
| J4_ny_judas_mss | 150 | +2.37 / 120 | -6.98 / 201 | -7.66 / 47 |

## 4. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)

| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| J1_ict_judas_london | 100 | 240 | -2.73 | -10.34 | -6.33 | 3.02 | -5.70 | -8.22 | 2/9 |
| J1_ict_judas_london | 150 | 240 | -6.95 | -12.76 | -4.99 | 8.27 | -6.96 | -10.19 | 2/9 |
| J2_london_judas_mss | 100 | 301 | 4.91 | -7.66 | -2.34 | 2.76 | -1.67 | -2.88 | 2/9 |
| J2_london_judas_mss | 150 | 301 | -2.04 | -4.86 | -1.67 | 8.98 | -2.18 | -3.35 | 5/9 |
| J3_london_judas_reject | 100 | 585 | -0.33 | -8.25 | 3.22 | 1.31 | -0.42 | -1.33 | 4/9 |
| J3_london_judas_reject | 150 | 585 | -5.43 | -5.96 | -0.11 | 3.34 | -2.05 | -3.08 | 3/9 |
| J4_ny_judas_mss | 100 | 368 | 6.07 | -7.06 | -7.04 | -3.64 | -3.66 | -5.38 | 4/9 |
| J4_ny_judas_mss | 150 | 368 | 4.11 | -4.05 | -8.88 | -3.43 | -4.02 | -5.72 | 4/9 |

## 5. Per pair for the best rows (top 3 with n >= 20)

### J3_london_judas_reject TP100 (all pairs: n=585, win 18.3%, avg -0.42 pips, PF 0.98)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 71 | 29.6% | +1.41 | +100.0 |
| NSDQ | 55 | 34.5% | +8.36 | +460.0 |
| SP | 58 | 10.3% | -1.65 | -95.8 |
| NIKKEI | 34 | 20.6% | -11.18 | -380.0 |
| DAX | 89 | 28.1% | -0.13 | -11.6 |
| BTCUSD | 73 | 26.0% | -3.56 | -260.0 |
| GBPUSD | 65 | 3.1% | -2.02 | -131.1 |
| GBPJPY | 64 | 12.5% | +0.25 | +16.3 |
| GBPCHF | 76 | 0.0% | +0.77 | +58.7 |

### J2_london_judas_mss TP100 (all pairs: n=301, win 17.6%, avg -1.67 pips, PF 0.93)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 42 | 23.8% | -6.67 | -280.0 |
| NSDQ | 29 | 27.6% | -1.38 | -40.0 |
| SP | 29 | 6.9% | -1.37 | -39.6 |
| NIKKEI | 18 | 27.8% | -1.11 | -20.0 |
| DAX | 42 | 28.6% | +0.10 | +4.3 |
| BTCUSD | 36 | 25.0% | -5.00 | -180.0 |
| GBPUSD | 29 | 6.9% | +9.71 | +281.5 |
| GBPJPY | 38 | 13.2% | -1.39 | -52.9 |
| GBPCHF | 38 | 0.0% | -4.64 | -176.2 |

### J3_london_judas_reject TP150 (all pairs: n=585, win 11.1%, avg -2.05 pips, PF 0.92)

| Pair | Trades | Win rate | Avg pips | Total pips |
| --- | --- | --- | --- | --- |
| DOW | 71 | 18.3% | -3.29 | -233.9 |
| NSDQ | 55 | 23.6% | +7.86 | +432.1 |
| SP | 58 | 3.4% | -1.84 | -107.0 |
| NIKKEI | 34 | 11.8% | -17.65 | -600.0 |
| DAX | 89 | 15.7% | -7.67 | -682.8 |
| BTCUSD | 73 | 20.5% | -0.96 | -70.0 |
| GBPUSD | 65 | 0.0% | -2.09 | -135.7 |
| GBPJPY | 64 | 6.2% | +2.18 | +139.3 |
| GBPCHF | 76 | 0.0% | +0.77 | +58.7 |

## 6. Notes and limits

- ICT Judas swing rules are not identical across sources. J1 follows one strict written version (first sweep only, close back inside within 1 hour, close through the midnight open, cancel on a close beyond the swept side). J2-J4 are the common simplified forms: sweep + 15m structure shift (close beyond the sweep candle's opposite extreme) or sweep + rejection close, in fixed UTC killzones (London 07:00-10:00, New York 12:00-15:00, winter time).
- The PDF/ICT structural stop (beyond the swept extreme) and the ICT native target (opposite side of the Asian range, then previous day high/low) are not used here. Both parameter sets use the house fixed-pip grid so results compare with C3. A structural-stop + opposite-liquidity-target test is a separate follow-up.
- Entry is at the close of the confirmation candle, not on an FVG/order-block retrace as some ICT traders do. No spread/slippage beyond the 2-pip cost line, no news filter, no DST adjustment for J2-J4.
- Same 18 weeks, in-sample. Research only, not financial advice. The sole trader decides every trade.
