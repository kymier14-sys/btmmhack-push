# Daily trade plan - 2026-12-22 (UTC)

Generated: 2026-12-22 07:21 UTC  |  Data fetched: 2026-12-22 07:12 UTC
Account model: $500,000  |  Risk per 1R: 0.30% = $1,500  |  Quarter plans (Q-*) use half risk ($750 per 1R)

**Research plan only. No orders are placed by the desk. You place every trade manually.**

## 1. Session map (state known at the open of this UTC day)

| Pair | Yesterday 3DC | Expected today | Prior run | Day open | ADR(14) pips | ADR band low | ADR band high | Gap band<->LQP (pips) | Confluence (<=25) | C3 allowed | Last price | Day range so far |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DOW | Day 1 | Day 2 - skip C3 | - | 49865.3 | 534.5 | 49330.9 | 50399.8 | low 80.9 / high 100.2 | no (80.9) | NO (Day 2) | 49849.3 | 120 pips (23% ADR) |
| NSDQ | Day 2 | Day 3 - fade up run (sells only for Q-CONT/Q-FAIL) | up | 27944.9 | 510.4 | 27434.4 | 28455.3 | low 65.6 / high 44.7 | no (44.7) | YES | 27657.6 | 307 pips (60% ADR) |
| SP | Day 1 | Day 2 - skip C3 | - | 7357.7 | 96.5 | 7261.2 | 7454.2 | low 11.2 / high 45.8 | YES (11.2) | NO (Day 2) | 7330.6 | 31 pips (32% ADR) |
| NIKKEI | Day 1 | Day 2 - skip C3 | - | 61491.0 | 1128.9 | 60362.1 | 62619.9 | low 112.1 / high 119.9 | no (112.1) | NO (Day 2) | 60788.0 | 908 pips (80% ADR) |
| DAX | Day 1 | Day 2 - skip C3 | - | 25885.0 | 234.2 | 25650.8 | 26119.2 | low 99.2 / high 119.2 | no (99.2) | NO (Day 2) | 25870.9 | 70 pips (30% ADR) |
| BTCUSD | Day 1 | Day 2 - skip C3 | - | 44993.6 | 2362.7 | 42630.9 | 47356.4 | low 119.1 / high 106.4 | no (106.4) | NO (Day 2) | 44775.5 | 1265 pips (54% ADR) |
| GBPUSD | Day 1 | Day 2 - skip C3 | - | 1.27774 | 48.1 | 1.27293 | 1.28255 | low 20.7 / high 75.5 | YES (20.7) | NO (Day 2) | 1.27520 | 36 pips (75% ADR) |
| GBPJPY | Day 1 | Day 2 - skip C3 | - | 206.608 | 83.0 | 205.779 | 207.438 | low 77.9 / high 6.2 | YES (6.2) | NO (Day 2) | 205.979 | 74 pips (89% ADR) |
| GBPCHF | Day 1 | Day 2 - skip C3 | - | 1.10617 | 50.3 | 1.10114 | 1.11120 | low 11.4 / high 112.0 | YES (11.4) | NO (Day 2) | 1.10530 | 19 pips (37% ADR) |

Reading the table:
- **3DC** = 3-Day Cycle tag of the last completed day. **Expected today** is the phase for today (causal: yesterday only).
- **Day 2 - skip C3**: no C3 trade today. **Day 3**: Q-CONT / Q-FAIL only, in the fade direction shown. **Day 1**: fresh cycle, C3-B allowed.
- **Gap band<->LQP**: distance in pips from the nearer ADR band to the nearest Large Quarter Point (level every 250 pips). <= 25 pips = confluence.

## 2. Actionable signals today (15m, since 00:00 UTC)

| Time (UTC) | Pair | Plan | Side | Entry | Stop | Target | Risk pips | Reward pips | R:R | 1R $ (weighted) | Phase / gap | Also passes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 05:30 | NSDQ | Q-CONT | short | 27730.1 | 27770.1 | 27500.0 | 40.0 | 230.1 | 5.75 | $750 | Day 3 / 315.6 pips | - |

Plan key:
- **C3-P** (full risk): C3 ADR rejection, band near LQP, not Day 2 | SL 50, nearest LQP, exit 3d
- **C3-B** (full risk): C3 ADR rejection, expected Day 1 | stop extreme+3, TP 100, exit day
- **Q-OVR** (half risk): Quarter overshoot rejection, band near LQP, not Day 2 | SL 40, TP 2R, exit 3d
- **Q-CONT** (half risk): Quarter transition breakout, expected Day 3 fade | SL 40, quarter target, exit 3d
- **Q-FAIL** (half risk): Quarter early transition failure, expected Day 3 fade | SL 40, quarter target, exit 3d

Rules for these signals:
- Same pair, same side, same day = one trade. If a signal passes both C3-P and C3-B, take it once (prefer C3-P if both fit).
- Maximum 3 new trades per day. Priority: C3-P, C3-B, Q-OVR, Q-CONT, Q-FAIL.
- Size each trade so that a stop hit loses the 1R $ shown. Set lot size from the stop distance.
- Exit at target, at the exit rule (day close or 3 trading days), or at stop. Do not open a new 3-day hold right before the weekend.
- Before you click: check the signal candle on your chart, check the spread, and check that no major news is due in the next 15 minutes.

## 3. Other Quarter signals today (not in the plan - paper only)

| Time (UTC) | Pair | Model | Side | Entry | Expected phase | Gap band<->LQP |
|---|---|---|---|---|---|---|
| 00:00 | DAX | Q_HALF | HIGH | 25863.2 | Day 2 | 99.2 |
| 00:15 | DAX | Q_HALF | LOW | 25891.8 | Day 2 | 119.2 |
| 00:15 | NIKKEI | Q_HES | HIGH | 61313.0 | Day 2 | 887.9 |
| 00:15 | NSDQ | Q_HALF | HIGH | 27873.3 | Day 3 | 315.6 |
| 00:30 | BTCUSD | Q_HES | HIGH | 45037.0 | Day 2 | 2356.4 |
| 01:00 | BTCUSD | Q_HALF | HIGH | 44847.6 | Day 2 | 2119.1 |
| 01:00 | NSDQ | Q_HES | HIGH | 27806.6 | Day 3 | 315.6 |
| 01:15 | NIKKEI | Q_HALF | LOW | 61405.0 | Day 2 | 1119.9 |
| 01:15 | NIKKEI | Q_WAVE | LOW | 61405.0 | Day 2 | 42.0 |
| 01:15 | NSDQ | Q_HALF | LOW | 27885.1 | Day 3 | 455.3 |
| 01:30 | DOW | Q_HALF | LOW | 49877.8 | Day 2 | 399.8 |
| 01:45 | NIKKEI | Q_HALF | HIGH | 61618.0 | Day 2 | 1119.9 |
| 02:30 | BTCUSD | Q_HALF | LOW | 45499.8 | Day 2 | 1856.4 |
| 02:30 | BTCUSD | Q_HES | LOW | 45499.8 | Day 2 | 1856.4 |
| 03:00 | GBPJPY | Q_HALF | LOW | 206.276 | Day 2 | 6.2 |
| 03:15 | NIKKEI | Q_HES | LOW | 61430.0 | Day 2 | 1119.9 |
| 03:30 | DOW | Q_HES | LOW | 49935.4 | Day 2 | 399.8 |
| 04:15 | DOW | Q_HALF | HIGH | 49859.4 | Day 2 | 419.1 |
| 04:15 | GBPJPY | Q_HALF | HIGH | 206.237 | Day 2 | 77.9 |
| 06:30 | GBPJPY | Q_WAVE | HIGH | 206.054 | Day 2 | 50.4 |

These models failed the breadth test or are too rare. Log them on paper only. Do not trade them.

## 4. Manual checklist

- [ ] Read the session map. Mark pairs with Day 2 (C3 off) and Day 3 (Q fade only).
- [ ] For each signal: open the chart, confirm the 15m candle closed as listed, confirm price/levels match.
- [ ] Set entry (market at next open), stop and target exactly as shown. Size to the 1R $ shown.
- [ ] Log the fill in your journal (time, pair, plan, entry, stop, target, lot, risk $).
- [ ] Run `forward_test.py` at the end of the day to update the paper forward test.

Generated by `btmm_desk/scripts/daily_routine.py`. Not financial advice.
