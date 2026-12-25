# Daily trade plan - 2026-12-22 (UTC)

Generated: 2026-12-22 12:58 UTC  |  Data fetched: 2026-12-22 12:56 UTC
Account model: $500,000  |  Risk per 1R: 0.30% = $1,500  |  Quarter plans (Q-*) use half risk ($750 per 1R)

**Research plan only. No orders are placed by the desk. You place every trade manually.**

## 1. Session map (state known at the open of this UTC day)

| Pair | Yesterday 3DC | Expected today | Prior run | Day open | ADR(14) pips | ADR band low | ADR band high | Gap band<->LQP (pips) | Confluence (<=25) | C3 allowed | Last price | Day range so far |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DOW | Day 3 | Day 1 - fresh cycle | - | 49865.3 | 856.7 | 49008.6 | 50722.1 | low 8.6 / high 27.9 | YES (8.6) | YES | 49840.8 | 206 pips (24% ADR) |
| NSDQ | Day 1 | Day 2 - skip C3 | - | 27944.9 | 756.7 | 27188.1 | 28701.6 | low 61.9 / high 48.4 | no (48.4) | NO (Day 2) | 27496.1 | 466 pips (62% ADR) |
| SP | Day 3 | Day 1 - fresh cycle | - | 7357.7 | 144.8 | 7212.9 | 7502.5 | low 37.1 / high 2.5 | YES (2.5) | YES | 7314.6 | 48 pips (33% ADR) |
| NIKKEI | Day 1 | Day 2 - skip C3 | - | 61491.0 | 1664.4 | 59826.6 | 63155.4 | low 76.6 / high 94.6 | no (76.6) | NO (Day 2) | 60312.0 | 1396 pips (84% ADR) |
| DAX | Day 3 | Day 1 - fresh cycle | - | 25885.0 | 381.6 | 25503.4 | 26266.5 | low 3.4 / high 16.5 | YES (3.4) | YES | 25927.7 | 225 pips (59% ADR) |
| BTCUSD | Day 1 | Day 2 - skip C3 | - | 44993.6 | 2362.7 | 42630.9 | 47356.4 | low 119.1 / high 106.4 | no (106.4) | NO (Day 2) | 45198.2 | 1265 pips (54% ADR) |
| GBPUSD | Day 1 | Day 2 - skip C3 | - | 1.27774 | 74.9 | 1.27025 | 1.28523 | low 47.5 / high 102.3 | no (47.5) | NO (Day 2) | 1.27862 | 61 pips (81% ADR) |
| GBPJPY | Reset/Pause | Day 1 - fresh cycle | - | 206.608 | 122.9 | 205.379 | 207.837 | low 37.9 / high 33.7 | no (33.7) | YES | 206.707 | 102 pips (83% ADR) |
| GBPCHF | Day 1 | Day 2 - skip C3 | - | 1.10617 | 66.9 | 1.09948 | 1.11286 | low 5.2 / high 121.4 | YES (5.2) | NO (Day 2) | 1.10591 | 24 pips (37% ADR) |

Reading the table:
- **3DC** = 3-Day Cycle tag of the last completed day. **Expected today** is the phase for today (causal: yesterday only).
- **Day 2 - skip C3**: no C3 trade today. **Day 3**: Q-CONT / Q-FAIL only, in the fade direction shown. **Day 1**: fresh cycle, C3-B allowed.
- **Gap band<->LQP**: distance in pips from the nearer ADR band to the nearest Large Quarter Point (level every 250 pips). <= 25 pips = confluence.

## 2. Actionable signals today (15m, since 00:00 UTC)

No signal from the tested plans yet for this UTC day.

Watch list: wait for a 15m candle that pokes the ADR band and closes back inside (C3), or the Quarter triggers (Q-OVR / Q-CONT / Q-FAIL) at a Large Quarter Point. Re-run this script after the next 15m close.

Plan key:
- **C3-P** (full risk): C3 ADR rejection, band near LQP, not Day 2 | SL 50, nearest LQP, exit 3d
- **C3-B** (full risk): C3 ADR rejection, expected Day 1 | stop extreme+3, TP 100, exit day
- **Q-OVR** (half risk): Quarter overshoot rejection, band near LQP, not Day 2 | SL 40, TP 2R, exit 3d
- **Q-CONT** (half risk): Quarter transition breakout, expected Day 3 fade | SL 40, quarter target, exit 3d
- **Q-FAIL** (half risk): Quarter early transition failure, expected Day 3 fade | SL 40, quarter target, exit 3d

## 3. Other Quarter signals today (not in the plan - paper only)

| Time (UTC) | Pair | Model | Side | Entry | Expected phase | Gap band<->LQP |
|---|---|---|---|---|---|---|
| 00:00 | DAX | Q_HALF | HIGH | 25863.2 | Day 1 | 246.6 |
| 00:15 | DAX | Q_HALF | LOW | 25891.8 | Day 1 | 266.5 |
| 00:15 | NIKKEI | Q_HES | HIGH | 61313.0 | Day 2 | 1423.4 |
| 00:15 | NSDQ | Q_HALF | HIGH | 27873.3 | Day 2 | 561.9 |
| 00:30 | BTCUSD | Q_HES | HIGH | 45037.0 | Day 2 | 2356.4 |
| 01:00 | BTCUSD | Q_HALF | HIGH | 44847.6 | Day 2 | 2119.1 |
| 01:00 | NSDQ | Q_HES | HIGH | 27806.6 | Day 2 | 561.9 |
| 01:15 | NIKKEI | Q_HALF | LOW | 61405.0 | Day 2 | 1655.4 |
| 01:15 | NIKKEI | Q_WAVE | LOW | 61405.0 | Day 2 | 42.0 |
| 01:15 | NSDQ | Q_HALF | LOW | 27885.1 | Day 2 | 701.6 |
| 01:30 | DOW | Q_HALF | LOW | 49877.8 | Day 1 | 722.1 |
| 01:45 | NIKKEI | Q_HALF | HIGH | 61618.0 | Day 2 | 1655.4 |
| 02:30 | BTCUSD | Q_HALF | LOW | 45499.8 | Day 2 | 1856.4 |
| 02:30 | BTCUSD | Q_HES | LOW | 45499.8 | Day 2 | 1856.4 |
| 03:00 | GBPJPY | Q_HALF | LOW | 206.276 | Day 1 | 33.7 |
| 03:15 | NIKKEI | Q_HES | LOW | 61430.0 | Day 2 | 1655.4 |
| 03:30 | DOW | Q_HES | LOW | 49935.4 | Day 1 | 722.1 |
| 04:15 | DOW | Q_HALF | HIGH | 49859.4 | Day 1 | 741.4 |
| 04:15 | GBPJPY | Q_HALF | HIGH | 206.237 | Day 1 | 37.9 |
| 06:30 | GBPJPY | Q_WAVE | HIGH | 206.054 | Day 1 | 50.4 |
| 07:30 | DAX | Q_HES | LOW | 25929.9 | Day 1 | 266.5 |
| 09:15 | DAX | Q_HES | HIGH | 26074.7 | Day 1 | 266.5 |
| 09:30 | SP | Q_HES | HIGH | 7324.6 | Day 1 | 37.1 |
| 10:00 | DOW | Q_HES | HIGH | 49819.4 | Day 1 | 741.4 |
| 11:15 | BTCUSD | Q_WAVE | HIGH | 45478.1 | Day 2 | 105.3 |
| ... | | | | | | (2 more in JSON) |

These models failed the breadth test or are too rare. Log them on paper only. Do not trade them.

## 4. Manual checklist

- [ ] Read the session map. Mark pairs with Day 2 (C3 off) and Day 3 (Q fade only).
- [ ] For each signal: open the chart, confirm the 15m candle closed as listed, confirm price/levels match.
- [ ] Set entry (market at next open), stop and target exactly as shown. Size to the 1R $ shown.
- [ ] Log the fill in your journal (time, pair, plan, entry, stop, target, lot, risk $).
- [ ] Run `forward_test.py` at the end of the day to update the paper forward test.

Generated by `btmm_desk/scripts/daily_routine.py`. Not financial advice.
