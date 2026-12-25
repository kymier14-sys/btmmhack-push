# ADR ladder study: 1x to 3x ADR(14) band touches and what follows

Generated 2026-12-22T12:16:48Z. Data: E8 5-minute candles, 6 months (2026-05-17 .. 2026-12-22), 9 symbols. Read-only study. No orders, no costs, no stops.

## Rules used
- Day = UTC day built from the same 5m series. Complete days only (bar count >= 60% of the median, first bar at 00:00 UTC, not the running last day). Partial Sunday FX days are dropped.
- ADR(14) = mean (high - low) of the previous 14 complete days. Bands = day open +/- m x ADR(14).
- First touch = first 5m bar that trades at the band. Entry for the outcome test = close of that bar, fade direction (upper band = sell, lower band = buy). MFE/MAE = best/worst move after the touch bar. "Back to open" = price returned to the day open after the touch, by day end. 1.0 R = one ADR(14).
- This is a measurement, not a strategy test. No trade, no stop, no target, no spread.

## 0. Data check: E8 daily candles vs 5m-rolled UTC days

E8 daily (D) candles in `data/e8_watchlist.json` cover only part of the day on many dates for 8 of 9 symbols. The same 5m series rolled into UTC days is used for this whole study, so day open, day range and ADR(14) all agree with the touch scan.

| Pair | Days compared | Exact high AND low match | D range median (pips) | 5m-rolled range median (pips) | D ADR(14) median | 5m ADR(14) median | Ratio D/5m | 3 x D-ADR as multiple of true ADR | Old 3x touch days UP / DOWN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| DOW | 156 | 44.87% | 320.95 | 583.27 | 294.56 | 602.61 | 0.489 | 1.466x | 7 / 11 |
| NSDQ | 156 | 42.95% | 309.27 | 564.4 | 258.02 | 631.37 | 0.409 | 1.226x | 3 / 11 |
| SP | 156 | 44.23% | 46.8 | 82.07 | 42.72 | 84.88 | 0.503 | 1.51x | 4 / 9 |
| NIKKEI | 156 | 42.95% | 990.0 | 1734.0 | 995.68 | 1985.73 | 0.501 | 1.504x | 4 / 4 |
| DAX | 156 | 82.05% | 293.24 | 336.94 | 248.23 | 357.61 | 0.694 | 2.082x | 2 / 3 |
| BTCUSD | 219 | 100.0% | 2005.4 | 2005.4 | 2243.48 | 2243.48 | 1.0 | 3.0x | 2 / 1 |
| GBPUSD | 156 | 42.95% | 35.7 | 64.32 | 34.17 | 70.73 | 0.483 | 1.449x | 6 / 8 |
| GBPJPY | 156 | 42.95% | 51.68 | 109.1 | 71.93 | 125.92 | 0.571 | 1.714x | 3 / 8 |
| GBPCHF | 156 | 43.59% | 30.2 | 47.93 | 32.18 | 51.36 | 0.627 | 1.88x | 4 / 6 |

Old definition on the same 5m days (3 x D-candle ADR(14) bands from day open): **35 UP-touch days and 61 DOWN-touch days** in 1341 symbol-days. True definition (3 x 5m-rolled ADR(14)): **13 touches** in 1341 symbol-days. So the earlier C2 "3x ADR fade" sample (n=29) was measuring roughly 1.3x-1.5x of the true ADR(14), not 3x.

Extra check on 2026-12-22 (read-only E8 call, resolution D, countBack 190): GBPUSD 55/135 exact high+low matches (D range median 31.8 vs 64.8 pips), DOW 58/135 (267.6 vs 575.4), NSDQ 55/135 (284.4 vs 572.1). BTCUSD matches 100% (trades 24/7). The 15m feed is fine: GBPUSD 9,609 of 9,689 M15 bars match the 5m-rolled 15m bars exactly.

## Sample

| Pair | Eval days | First ADR day | Last day | ADR(14) median (pips) | Bars/day median | Dropped partial days |
|---|---:|---|---|---:|---:|---:|
| DOW | 142 | 2026-06-05 | 2026-12-21 | 602.61 | 276 | 33 |
| NSDQ | 142 | 2026-06-05 | 2026-12-21 | 631.37 | 276 | 33 |
| SP | 142 | 2026-06-05 | 2026-12-21 | 84.88 | 276 | 33 |
| NIKKEI | 142 | 2026-06-05 | 2026-12-21 | 1985.73 | 276 | 33 |
| DAX | 142 | 2026-06-05 | 2026-12-21 | 357.61 | 276 | 33 |
| BTCUSD | 205 | 2026-05-31 | 2026-12-21 | 2243.48 | 288 | 2 |
| GBPUSD | 142 | 2026-06-05 | 2026-12-21 | 70.73 | 288 | 33 |
| GBPJPY | 142 | 2026-06-05 | 2026-12-21 | 125.92 | 288 | 33 |
| GBPCHF | 142 | 2026-06-05 | 2026-12-21 | 51.36 | 288 | 33 |
| **Total** | **1341** | | | | | |

## 1. How often is each band touched? (first touch, % of evaluated days)

| Band | Days touched UP | Days touched DOWN | Days touched either side | Touches UP | Touches DOWN | All touches | % of symbol-days |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0.5x ADR | 37.51% | 43.25% | 75.62% | 503 | 580 | 1083 | 80.76% |
| 1.0x ADR | 9.99% | 16.26% | 26.03% | 134 | 218 | 352 | 26.25% |
| 1.5x ADR | 2.54% | 4.92% | 7.46% | 34 | 66 | 100 | 7.46% |
| 2.0x ADR | 0.82% | 2.24% | 3.06% | 11 | 30 | 41 | 3.06% |
| 2.5x ADR | 0.45% | 1.04% | 1.49% | 6 | 14 | 20 | 1.49% |
| 3.0x ADR | 0.15% | 0.82% | 0.97% | 2 | 11 | 13 | 0.97% |

## 2. Per pair: band reach rate (% of evaluated days)

| Pair | Eval days | 3x UP days | 3x DOWN days | 3x either | 2x either | 1x UP | 1x DOWN |
|---|---:|---:|---:|---:|---:|---:|---:|
| DOW | 142 | 0 | 1 | 0.7% | 2.82% | 11.27% | 15.49% |
| NSDQ | 142 | 0 | 2 | 1.41% | 3.52% | 9.15% | 20.42% |
| SP | 142 | 0 | 2 | 1.41% | 2.82% | 10.56% | 17.61% |
| NIKKEI | 142 | 0 | 1 | 0.7% | 2.11% | 9.86% | 14.08% |
| DAX | 142 | 0 | 0 | 0.0% | 0.7% | 9.86% | 17.61% |
| BTCUSD | 205 | 2 | 1 | 1.46% | 4.88% | 8.78% | 14.63% |
| GBPUSD | 142 | 0 | 0 | 0.0% | 2.11% | 11.97% | 14.79% |
| GBPJPY | 142 | 0 | 3 | 2.11% | 5.63% | 8.45% | 17.61% |
| GBPCHF | 142 | 0 | 1 | 0.7% | 2.11% | 10.56% | 14.79% |

## 3. Cascade: if a band is reached, how often is the next one reached?

| Side | Step | Days at first level | Days reaching next | % |
|---|---|---:|---:|---:|
| UP | P(1.5x|1.0x) | 134 | 35 | 26.12% |
| UP | P(2.0x|1.0x) | 134 | 11 | 8.21% |
| UP | P(2.5x|2.0x) | 11 | 6 | 54.55% |
| UP | P(3.0x|2.0x) | 11 | 2 | 18.18% |
| UP | P(2.0x|1.5x) | 35 | 11 | 31.43% |
| DOWN | P(1.5x|1.0x) | 219 | 67 | 30.59% |
| DOWN | P(2.0x|1.0x) | 219 | 30 | 13.7% |
| DOWN | P(2.5x|2.0x) | 30 | 14 | 46.67% |
| DOWN | P(3.0x|2.0x) | 30 | 11 | 36.67% |
| DOWN | P(2.0x|1.5x) | 67 | 30 | 44.78% |

## 4. What happens after the first touch? Pooled, by band, in ADR units

Fade direction: upper touch = sell toward the day open, lower touch = buy toward the day open. Values are fractions of ADR(14): mean (median). 1.0 = full ADR move. Pips are not pooled here because symbols differ in scale.

| Band | Side | n | MFE 1h | MAE 1h | MFE 2h | MAE 2h | MFE EOD | MAE EOD | Back to open by EOD | EOD close back inside |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0.5x | UP | 503 | 0.109 (0.078) | 0.159 (0.11) | 0.154 (0.11) | 0.22 (0.154) | 0.361 (0.244) | 0.412 (0.29) | 28.2% | 48.6% |
| 0.5x | DOWN | 580 | 0.13 (0.102) | 0.201 (0.141) | 0.181 (0.138) | 0.265 (0.189) | 0.383 (0.279) | 0.535 (0.382) | 29.83% | 48.1% |
| 1.0x | UP | 134 | 0.114 (0.088) | 0.246 (0.143) | 0.161 (0.107) | 0.299 (0.195) | 0.255 (0.177) | 0.464 (0.288) | 3.01% | 47.37% |
| 1.0x | DOWN | 218 | 0.153 (0.126) | 0.269 (0.155) | 0.215 (0.19) | 0.328 (0.192) | 0.36 (0.262) | 0.55 (0.313) | 6.45% | 49.31% |
| 1.5x | UP | 34 | 0.124 (0.102) | 0.325 (0.193) | 0.166 (0.143) | 0.382 (0.271) | 0.225 (0.161) | 0.584 (0.313) | 0.0% | 44.12% |
| 1.5x | DOWN | 66 | 0.105 (0.116) | 0.456 (0.283) | 0.157 (0.159) | 0.507 (0.332) | 0.274 (0.211) | 0.809 (0.535) | 1.52% | 46.97% |
| 2.0x | UP | 11 | 0.102 (0.091) | 0.489 (0.226) | 0.132 (0.091) | 0.684 (0.285) | 0.159 (0.091) | 0.907 (0.687) | 0.0% | 0.0% |
| 2.0x | DOWN | 30 | 0.128 (0.132) | 0.574 (0.334) | 0.189 (0.137) | 0.652 (0.433) | 0.258 (0.142) | 0.899 (0.589) | 0.0% | 36.67% |
| 2.5x | UP | 6 | 0.232 (0.214) | 0.447 (0.167) | 0.232 (0.214) | 0.487 (0.272) | 0.306 (0.288) | 0.771 (0.466) | 0.0% | 16.67% |
| 2.5x | DOWN | 14 | 0.193 (0.283) | 0.658 (0.287) | 0.231 (0.293) | 0.745 (0.395) | 0.268 (0.293) | 1.082 (0.758) | 0.0% | 14.29% |
| 3.0x | UP | 2 | 0.468 (0.468) | 0.829 (0.829) | 0.468 (0.468) | 0.829 (0.829) | 0.779 (0.779) | 1.338 (1.338) | 0.0% | 0.0% |
| 3.0x | DOWN | 11 | 0.315 (0.176) | 0.524 (0.229) | 0.32 (0.176) | 0.54 (0.239) | 0.321 (0.176) | 0.802 (0.53) | 0.0% | 54.55% |

### 3x and 2x ADR touches: hit rates in ADR units

| Band | Side | n | n with outcome | Overshoot beyond band by EOD (ADR units) mean (median) | Overshoot >= 5 pips | MFE 2h >= 0.25 R | MFE 2h >= 0.5 R | MFE 30m mean R | MAE 30m mean R |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2.0x | UP | 11 | 11 | 0.864 (0.579) | 100.0% | 18.18% | 0.0% | 0.073 | 0.447 |
| 2.0x | DOWN | 30 | 30 | 0.823 (0.433) | 96.67% | 33.33% | 13.33% | 0.078 | 0.471 |
| 3.0x | UP | 2 | 2 | 1.577 (1.577) | 100.0% | 100.0% | 50.0% | 0.468 | 0.756 |
| 3.0x | DOWN | 11 | 11 | 0.739 (0.335) | 100.0% | 36.36% | 27.27% | 0.309 | 0.414 |

Touches on both sides in the same day: 3x = 0 days, 2x = 0 days.

## 5. All 3x ADR touches (every event)

| Date | Pair | Side | Touch UTC | Session | ADR(14) pips | MFE 1h R | MAE 1h R | MFE 2h R | MAE 2h R | MFE EOD R | MAE EOD R | Overshoot EOD R | Back to open |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 2026-06-05 | NSDQ | DOWN | 20:00 | New York | 441.75 | -0.206 | 0.53 | -0.206 | 0.53 | -0.206 | 0.53 | 0.335 | False |
| 2026-06-05 | SP | DOWN | 20:10 | New York | 67.69 | -0.056 | 0.229 | -0.056 | 0.229 | -0.056 | 0.229 | 0.15 | False |
| 2026-07-30 | GBPJPY | DOWN | 13:40 | New York | 97.87 | 0.239 | 3.479 | 0.239 | 3.479 | 0.239 | 3.479 | 3.055 | False |
| 2026-08-19 | BTCUSD | UP | 15:25 | New York | 1035.26 | 0.518 | 0.688 | 0.518 | 0.688 | 0.518 | 1.705 | 2.163 | False |
| 2026-08-19 | GBPCHF | DOWN | 20:30 | New York | 49.94 | 0.088 | 0.202 | 0.136 | 0.202 | 0.144 | 0.202 | 0.23 | False |
| 2026-08-21 | BTCUSD | UP | 08:45 | London | 1636.5 | 0.418 | 0.971 | 0.418 | 0.971 | 1.041 | 0.971 | 0.991 | False |
| 2026-09-02 | GBPJPY | DOWN | 13:25 | New York | 75.93 | 0.281 | 0.456 | 0.281 | 0.46 | 0.281 | 0.753 | 0.743 | False |
| 2026-09-03 | GBPJPY | DOWN | 07:05 | London | 94.11 | 1.19 | 0.088 | 1.19 | 0.088 | 1.19 | 1.402 | 1.639 | False |
| 2026-11-05 | DOW | DOWN | 21:55 | Asia/Other | 741.8 | 0.176 | 0.121 | 0.176 | 0.121 | 0.176 | 0.121 | 0.032 | False |
| 2026-11-05 | NIKKEI | DOWN | 20:30 | New York | 1787.07 | 0.002 | 0.328 | 0.002 | 0.328 | 0.002 | 0.622 | 0.492 | False |
| 2026-11-05 | NSDQ | DOWN | 23:10 | Asia/Other | 665.66 | 0.129 | 0.269 | 0.129 | 0.269 | 0.129 | 0.269 | 0.238 | False |
| 2026-11-05 | SP | DOWN | 15:50 | New York | 100.34 | 0.7 | 0.058 | 0.7 | 0.239 | 0.7 | 1.214 | 1.007 | False |
| 2026-12-04 | BTCUSD | DOWN | 23:05 | Asia/Other | 3458.74 | 0.927 | 0.0 | 0.927 | 0.0 | 0.927 | 0.0 | 0.208 | False |

## 6. 3x ADR touches by pair (pips)

| Pair | n | n UP | n DOWN | UP MFE 2h | UP MAE 2h | UP back to open | UP overshoot | DOWN MFE 2h | DOWN MAE 2h | DOWN back to open | DOWN overshoot |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| DOW | 1 | 0 | 1 | None | None | None% | None | 130.25 | 89.7 | 0.0% | 23.99 |
| NSDQ | 2 | 0 | 2 | None | None | None% | None | -2.45 | 206.45 | 0.0% | 153.16 |
| SP | 2 | 0 | 2 | None | None | None% | None | 33.2 | 19.75 | 0.0% | 55.55 |
| NIKKEI | 1 | 0 | 1 | None | None | None% | None | 3.0 | 587.0 | 0.0% | 878.79 |
| DAX | 0 | 0 | 0 | None | None | None% | None | None | None | None% | None |
| BTCUSD | 3 | 2 | 1 | 610.08 | 1150.08 | 0.0% | 1930.65 | 3207.57 | 0.0 | 0.0% | 719.54 |
| GBPUSD | 0 | 0 | 0 | None | None | None% | None | None | None | None% | None |
| GBPJPY | 3 | 0 | 3 | None | None | None% | None | 52.23 | 127.88 | 0.0% | 169.89 |
| GBPCHF | 1 | 0 | 1 | None | None | None% | None | 6.8 | 10.1 | 0.0% | 11.48 |

## 7. 3x ADR touches by session of touch (UTC) and weekday

Sessions: Asia/Other = 21:00-07:00 UTC, London = 07:00-13:00 UTC, New York = 13:00-21:00 UTC. Moves in ADR units (mean).

| Session | n | UP | DOWN | UP MFE 2h R | UP MAE 2h R | UP back to open | DOWN MFE 2h R | DOWN MAE 2h R | DOWN back to open |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Asia/Other | 3 | 0 | 3 | None | None | None% | 0.411 | 0.13 | 0.0% |
| London | 2 | 1 | 1 | 0.418 | 0.971 | 0.0% | 1.19 | 0.088 | 0.0% |
| New York | 8 | 1 | 7 | 0.518 | 0.688 | 0.0% | 0.157 | 0.781 | 0.0% |

| Weekday | n | UP | DOWN |
|---|---:|---:|---:|
| Mon | 0 | 0 | 0 |
| Tue | 0 | 0 | 0 |
| Wed | 3 | 1 | 2 |
| Thu | 6 | 0 | 6 |
| Fri | 4 | 1 | 3 |
| Sat | 0 | 0 | 0 |
| Sun | 0 | 0 | 0 |

Hour (UTC) of 3x touch: 07h=1, 08h=1, 13h=2, 15h=2, 20h=4, 21h=1, 23h=2

## 8. 2x ADR touches by pair (pips, for sample-size context)

| Pair | n | n UP | n DOWN | UP MFE 2h | UP MAE 2h | UP back to open | DOWN MFE 2h | DOWN MAE 2h | DOWN back to open |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| DOW | 4 | 1 | 3 | 169.25 | 215.25 | 0.0% | 71.27 | 248.73 | 0.0% |
| NSDQ | 5 | 1 | 4 | 48.05 | 60.4 | 0.0% | 198.09 | 305.93 | 0.0% |
| SP | 4 | 0 | 4 | None | None | None% | 32.39 | 65.46 | 0.0% |
| NIKKEI | 3 | 1 | 2 | 144.5 | 518.0 | 0.0% | 165.0 | 549.0 | 0.0% |
| DAX | 1 | 1 | 0 | 16.3 | 30.72 | 0.0% | None | None | None% |
| BTCUSD | 10 | 5 | 5 | 327.76 | 1642.96 | 0.0% | 604.53 | 1366.5 | 0.0% |
| GBPUSD | 3 | 1 | 2 | -3.4 | 31.8 | 0.0% | 11.92 | 15.6 | 0.0% |
| GBPJPY | 8 | 1 | 7 | -2.65 | 25.75 | 0.0% | -8.35 | 125.52 | 0.0% |
| GBPCHF | 3 | 0 | 3 | None | None | None% | 21.57 | 12.2 | 0.0% |

## 9. Caveats
- E8 daily (D) candles from e8_watchlist.json disagree with UTC-day OHLC built from the 5m feed on many days (see section 0). A countBack=190 D pull on 2026-12-22 for GBPUSD/DOW/NSDQ matched only 55-58 of 135 days and showed a median daily range about half of the 5m-rolled range. This study uses the 5m series only, so numbers differ from earlier 15m + D-candle tests (C2 n=29).
- Partial Sunday FX days are dropped from ADR(14) here; E8 daily lists include short Sunday candles, which lowers a D-candle ADR(14) further.
- Pooled pip averages mix symbols with very different pip values (ADR median ranges from 51 pips GBPCHF to 2,243 points BTCUSD). Pooled results are therefore shown in ADR units; pips are shown per pair.
- No costs, no stops, no trade simulation: this is touch frequency and excursion measurement only.
- Excursions use 5m bar highs/lows from the touch bar close onward; MFE and MAE can both be large (no path order).

Not financial advice. Past moves do not promise future moves.
