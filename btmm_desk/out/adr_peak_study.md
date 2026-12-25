# ADR ladder + Peak Formation study (6-month E8 5m data)

Generated 2026-12-22T14:13:42Z. Data: E8 5m candles, 6 months, 9 symbols. Read-only study. No orders, no costs, no stops. Runs the same causal rules as the live tracker (`alerts/adr_tracker.mjs`).

## Rules used
- Day = UTC day rolled up from 15m bars (built from 5m). Only complete days count: first bar 00:00 UTC, bar count >= 60% of the median, day ended. Last complete day in the sample: **2026-12-21**.
- ADR(14) = mean (high - low) of the previous 14 complete UTC days. Bands = day open +/- 0.5, 1, 1.5, 2, 2.5, 3 x ADR(14). First touch = first 5m bar at the band (high >= upper, low <= lower).
- **PFH:** price made a 5-day (5 UTC day) high within the last 2 days, then a closed 15m candle closes at least 0.35 x ADR below that high AND below EMA50(15m). **PFL** is the mirror (fresh 5-day low, close 0.35 x ADR above and above EMA50).
- **3-day cycle levels:** after a confirmed peak, Level I / II / III = price travels 0.5 / 1.0 / 1.5 x ADR from the peak in the cycle direction. **An opposite peak can confirm only after Level III is reached** (per the PDF: PFL is defined after Level III). A new 5-day extreme in the cycle direction replaces the current peak and resets its levels.
- **Level III + ADR:** the first 1.5x ADR band touch of the day happens while the cycle state (last closed 15m bar before the touch's 15m bucket) already has Level III reached. This is a causal check, no hindsight.
- **Aligned:** the 1.5x touch is on the cycle side (UP cycle + UP band, or DOWN cycle + DOWN band).

**Important:** this is our coding of Gemini's draft rule set, not Steve Mauro's exact subjective chart rules. M/W, H&S, TDI and sweep count stay for human review. The PDF's "about 75 pips" per level is replaced here by ADR-scaled levels so the rule works across FX, indices and crypto.

## 0. Cross-check: 3x ADR touches vs the 5m ladder study
- Evaluated symbol-days: **1341**. 3x ADR first touches: **13** (UP 2 / DOWN 11). The earlier ladder study (same 5m data, 5m-rolled days) had 1,341 symbol-days and 13 3x touches (2 UP / 11 DOWN). Small differences can come from the 15m-based daily bar count (>= 60% of median) and evaluated days; the 15m high/low still keeps the same day range.

| Pair | Eval days | ADR(14) median pips | 1x touches | 2x touches | 3x touches | Peaks (PFH+PFL) | Cycles L1 | Cycles L2 | Cycles L3 | L3 reversed | Median days peak->L3 | Days touched >=1.5x | >=1.5x days with L3 at first touch |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DOW | 142 | 602.6 | 38 | 4 | 1 | 27 | 27 | 27 | 27 | 26 | 3.78 | 11 | 4 |
| NSDQ | 142 | 631.4 | 42 | 5 | 2 | 37 | 36 | 36 | 36 | 36 | 3.54 | 8 | 3 |
| SP | 142 | 84.9 | 40 | 4 | 2 | 35 | 35 | 35 | 35 | 34 | 2.19 | 16 | 8 |
| NIKKEI | 142 | 1985.7 | 34 | 3 | 1 | 25 | 25 | 24 | 24 | 24 | 6.56 | 7 | 4 |
| DAX | 142 | 357.6 | 39 | 1 | 0 | 29 | 29 | 29 | 29 | 28 | 2.99 | 7 | 5 |
| BTCUSD | 205 | 2243.5 | 48 | 10 | 3 | 31 | 31 | 31 | 30 | 30 | 4.39 | 21 | 6 |
| GBPUSD | 142 | 70.7 | 38 | 3 | 0 | 22 | 22 | 22 | 21 | 21 | 6.83 | 10 | 6 |
| GBPJPY | 142 | 125.9 | 37 | 8 | 3 | 30 | 30 | 30 | 29 | 29 | 1.41 | 11 | 7 |
| GBPCHF | 142 | 51.4 | 36 | 3 | 1 | 24 | 24 | 24 | 23 | 23 | 4.7 | 9 | 5 |
| **All** | 1341 |  | 352 | 41 | 13 | 260 | 259 | 258 | 254 | 251 |  | 100 | 48 |

## 1. 3-day cycle / Peak Formation
| Peak | Peaks | L1 reached | L2 reached | L3 reached | L3 % of peaks | Median days peak->L3 | Median days L3->opposite peak | Median cycle length days |
|---|---|---|---|---|---|---|---|---|
| PFH | 129 | 128 | 127 | 127 | 98.4 | 3.01 | 0.72 | 5.96 |
| PFL | 131 | 131 | 131 | 127 | 96.9 | 3.84 | 0.78 | 5.58 |

- Because an opposite peak needs Level III first, L3->opposite peak is the remaining time in the cycle. The last cycle of each symbol has no next peak and is left out of the L3->next and cycle-length medians.
- Cycle length = days between consecutive confirmed peaks (PFH or PFL), all peaks in the sample.

### By month
| Month | PFH | PFL | L3 events | Symbol-days | Days >=1.5x | % days >=1.5x | 3x days | >=1.5x days with L3 at first touch |
|---|---|---|---|---|---|---|---|---|
| 2026-05 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| 2026-06 | 22 | 21 | 44 | 174 | 21 | 12.1 | 2 | 10 |
| 2026-07 | 23 | 23 | 50 | 215 | 12 | 5.6 | 1 | 6 |
| 2026-08 | 13 | 12 | 26 | 199 | 12 | 6 | 3 | 5 |
| 2026-09 | 20 | 21 | 45 | 206 | 14 | 6.8 | 2 | 6 |
| 2026-10 | 25 | 23 | 50 | 207 | 10 | 4.8 | 0 | 4 |
| 2026-11 | 19 | 19 | 40 | 198 | 22 | 11.1 | 4 | 13 |
| 2026-12 | 7 | 11 | 20 | 141 | 9 | 6.4 | 1 | 4 |

## 2. ADR ladder touches and Level III confluence
### First touches by band (5m, pooled)
| Band | Touches | UP | DOWN | Touches with L3 reached | % with L3 | Aligned with cycle | % aligned |
|---|---|---|---|---|---|---|---|
| 3x | 13 | 2 | 11 | 6 | 46.2 | 7 | 53.8 |
| 2.5x | 20 | 6 | 14 | 9 | 45 | 10 | 50 |
| 2x | 41 | 11 | 30 | 21 | 51.2 | 22 | 53.7 |
| 1.5x | 100 | 34 | 66 | 48 | 48 | 54 | 54 |
| 1x | 352 | 134 | 218 | 111 | 31.5 | 203 | 57.7 |
| 0.5x | 1083 | 503 | 580 | 199 | 18.4 | 591 | 54.6 |

### Cycle phase at first >=1.5x ADR touch of the day
| Cycle phase before touch | Days | % of >=1.5x days | Aligned | Touch UP | Touch DOWN |
|---|---|---|---|---|---|
| none | 0 | 0 | 0 | 0 | 0 |
| PEAK | 35 | 35 | 0 | 9 | 26 |
| LEVEL_1 | 7 | 7 | 0 | 2 | 5 |
| LEVEL_2 | 10 | 10 | 8 | 3 | 7 |
| LEVEL_3 | 48 | 48 | 46 | 20 | 28 |

- Days with any >=1.5x ADR touch: **100** of 1341 (7.5%).
- Level III + ADR days (L3 reached before first >=1.5x touch): **48** (3.6% of all days, 48% of >=1.5x days). Aligned with cycle direction: **46**.
- 3x ADR touches with L3 at first touch: **6** of 13.

### Time and day of >=1.5x touches
| Session | >=1.5x touches | with L3 reached | Peak confirmations |
|---|---|---|---|
| Asia/Other | 23 | 12 | 111 |
| London | 22 | 8 | 74 |
| New York | 129 | 64 | 75 |

| Weekday | >=1.5x touches | with L3 reached | Peak confirmations |
|---|---|---|---|
| Mon | 15 | 5 | 24 |
| Tue | 14 | 6 | 51 |
| Wed | 48 | 27 | 71 |
| Thu | 60 | 34 | 44 |
| Fri | 35 | 12 | 61 |
| Sat | 2 | 0 | 5 |
| Sun | 0 | 0 | 4 |

| UTC hour | >=1.5x touches | with L3 reached | 3x touches | Peak confirmations |
|---|---|---|---|---|
| 00:00 | 1 | 1 | 0 | 41 |
| 01:00 | 1 | 0 | 0 | 10 |
| 02:00 | 0 | 0 | 0 | 10 |
| 03:00 | 2 | 2 | 0 | 4 |
| 04:00 | 0 | 0 | 0 | 2 |
| 05:00 | 2 | 1 | 0 | 10 |
| 06:00 | 1 | 1 | 0 | 20 |
| 07:00 | 3 | 2 | 1 | 17 |
| 08:00 | 7 | 3 | 1 | 9 |
| 09:00 | 5 | 1 | 0 | 9 |
| 10:00 | 2 | 0 | 0 | 12 |
| 11:00 | 1 | 1 | 0 | 11 |
| 12:00 | 4 | 1 | 0 | 16 |
| 13:00 | 14 | 8 | 2 | 18 |
| 14:00 | 15 | 8 | 0 | 16 |
| 15:00 | 26 | 14 | 2 | 12 |
| 16:00 | 15 | 5 | 0 | 5 |
| 17:00 | 12 | 6 | 0 | 12 |
| 18:00 | 14 | 6 | 0 | 4 |
| 19:00 | 19 | 12 | 0 | 2 |
| 20:00 | 14 | 5 | 4 | 6 |
| 21:00 | 2 | 2 | 1 | 2 |
| 22:00 | 7 | 3 | 0 | 6 |
| 23:00 | 7 | 2 | 2 | 6 |

## 3. Asian range filter (00:00-07:00 UTC range / ADR)
- Mean Asia range / ADR on days with >=1.5x touch: **0.687** (median 0.573). On other days: **0.419** (median 0.375).
- Days split by Asia range / ADR quartile:
| Quartile | Days | Median Asia/ADR | Days >=1.5x | % >=1.5x | 3x days | >=1.5x days with L3 | % of >=1.5x with L3 |
|---|---|---|---|---|---|---|---|
| Q1 low Asia | 335 | 0.229 | 8 | 2.4 | 1 | 2 | 25 |
| Q2 | 335 | 0.33 | 16 | 4.8 | 2 | 9 | 56.3 |
| Q3 | 335 | 0.441 | 22 | 6.6 | 3 | 8 | 36.4 |
| Q4 high Asia | 336 | 0.667 | 54 | 16.1 | 7 | 29 | 53.7 |

## 4. Caveats
- Sample: 6 months, 9 symbols, one market regime. 3x ADR is about 1% of symbol-days (13 touches in the 5m study). Small samples: do not claim an edge.
- The peak formation rule confirms a fresh (last 2 days) 5-day extreme only after a 0.35x ADR close beyond it and beyond EMA50(15m), and only flips the cycle after Level III. Without the freshness and Level III limits the same draft rule produced 8,594 peaks (about 6 per symbol-day, cycle length about 2 hours), so those two limits are required to make a cycle last days, not minutes. Different thresholds would change cycle counts; no threshold search was done.
- Cycle state at a touch uses the last CLOSED 15m bar before the touch's 15m bucket. A touch and a peak confirmation inside the same 15m bucket are treated as not yet confirmed for that touch.
- The 15m cycle replay uses 5m-rolled days; touches are scanned on 5m bars. No costs, stops or PnL. Not financial advice.

## Files
- `out/adr_peak_study.json`: full numbers, including cycle-by-cycle rows and per-symbol stats.
- `out/adr_peak_events.csv`: all PFH/PFL confirmation and cycle-level events.
- `out/adr_peak_days.csv`: one row per evaluated symbol-day (bands touched, cycle phase at first 1.5x touch, Asia range).
