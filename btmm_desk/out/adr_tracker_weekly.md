# ADR tracker - weekly report (UTC)

Generated 2026-12-22T14:33:21Z from `GET /api/tracker`. Service: https://btmmhack-alerts.btmmhack.workers.dev/tracker

**Research logger only. Paper outcomes, no orders, no stops, no costs. Not financial advice.**

## Snapshot
- Worker last check: **2026-12-22 14:33 UTC** (day 2026-12-22); tracker booted 2026-12-22 14:23 UTC; version 3.
- Pairs selected: **12**; tracker pair errors: 0; fatal feed error: none.
- Events stored: **5** total: 0 live, 5 boot baseline. Boot touches are today's touches logged at first start (no push; not counted in live/week stats).
- UTC week start: **2026-12-20 00:00 UTC**. This week: 0 live events, 0 3x ADR touches, 0 2x, 0 1x.

## 1. Current ladders and 3-day cycles
| Pair | Price | Day open | ADR(14) pips | Range H/L x ADR | Cycle | Peak | Next level | Note |
|---|---|---|---|---|---|---|---|---|
| GBPAUD | 1.96768 | 1.96772 | 122.6 | +0.20 / -0.31 | UP cycle, PFL, Level I | 1.96386 (0.3d old, now +0.52x ADR from peak) | Level II at 1.97612 (84 pips) |  |
| GBPCAD | 1.83431 | 1.83529 | 85.0 | +0.32 / -0.48 | UP cycle, PFL, Level I | 1.83125 (0.3d old, now +0.79x ADR from peak) | Level II at 1.83975 (54 pips) |  |
| GBPCHF | 1.10428 | 1.10617 | 66.9 | +0.10 / -0.31 | UP cycle, PFL, Peak | 1.10377 (0.7d old, now +0.45x ADR from peak) | Level I at 1.10717 (29 pips) |  |
| GBPJPY | 206.819 | 206.608 | 122.9 | +0.33 / -0.58 | UP cycle, PFL, Level II | 205.415 (5.0d old, now +1.32x ADR from peak) | Level III at 207.235 (42 pips) |  |
| GBPNZD | 2.37396 | 2.37851 | 131.4 | +0.27 / -0.37 | UP cycle, PFL, Level I | 2.37488 (0.7d old, now +0.55x ADR from peak) | Level II at 2.38805 (141 pips) |  |
| GBPUSD | 1.27949 | 1.27774 | 74.9 | +0.48 / -0.48 | UP cycle, PFL, Level II | 1.27145 (5.1d old, now +1.31x ADR from peak) | Level III at 1.28279 (33 pips) |  |
| DAX | 25967.24 | 25884.98 | 381.6 | +0.51 / -0.11 | DOWN cycle, PFH, Level I | 26079.24 (0.2d old, now +0.62x ADR from peak) | Level II at 25697.69 (270 pips) |  |
| DOW | 49809.21 | 49865.34 | 856.7 | +0.15 / -0.19 | UP cycle, PFL, Level III | 47473.39 (6.5d old, now +3.42x ADR from peak) | all levels reached |  |
| NSDQ | 27506.87 | 27944.87 | 756.7 | +0.00 / -0.69 | DOWN cycle, PFH, Level I | 28052.27 (1.2d old, now +0.82x ADR from peak) | Level II at 27281.08 (226 pips) |  |
| SP | 7308.00 | 7357.70 | 144.8 | +0.00 / -0.41 | DOWN cycle, PFH, Peak | 7366.30 (1.0d old, now +0.47x ADR from peak) | Level I at 7293.91 (14 pips) |  |
| WTI | 84.27 | 82.10 | 2.6 | +1.24 / -0.23 | waiting for peak | - | - |  |
| BTCUSD | 45359.79 | 44993.61 | 2362.7 | +0.36 / -0.17 | UP cycle, PFL, Level II | 42457.43 (5.8d old, now +0.87x ADR from peak) | Level III at 48328.57 (2969 pips) |  |

## 2. ADR band touches this week (since 2026-12-20 00:00 UTC)
| Band | UP this week | DOWN this week | Total this week | All live |
|---|---|---|---|---|
| 3x ADR | 0 | 0 | 0 | 0 |
| 2.5x ADR | 0 | 0 | 0 | 0 |
| 2x ADR | 0 | 0 | 0 | 0 |
| 1.5x ADR | 0 | 0 | 0 | 0 |
| 1x ADR | 0 | 0 | 0 | 0 |
| 0.5x ADR | 0 | 0 | 0 | 0 |

- 3x ADR by pair (week / all live): GBPAUD 0/0 | GBPCAD 0/0 | GBPCHF 0/0 | GBPJPY 0/0 | GBPNZD 0/0 | GBPUSD 0/0 | DAX 0/0 | DOW 0/0 | NSDQ 0/0 | SP 0/0 | WTI 0/0 | BTCUSD 0/0
- Cycle events this week: peaks 0 | level reaches 0 | Level III + ADR 0.

## 3. Forward paper log (live events only, all time)
MFE/MAE are average excursions in ADR units after the event entry, in the fade/cycle direction. 1.0 = one ADR(14). No stops, no costs. Each average uses only events where that horizon has ended; n is all live events in the group.

### By ADR band
| Band | n | 2h MFE/MAE | EOD MFE/MAE | 1d MFE/MAE | 3d MFE/MAE | Back to open |
|---|---|---|---|---|---|---|
| 3x ADR | 0 | - / - | - / - | - / - | - / - | - |
| 2.5x ADR | 0 | - / - | - / - | - / - | - / - | - |
| 2x ADR | 0 | - / - | - / - | - / - | - / - | - |
| 1.5x ADR | 0 | - / - | - / - | - / - | - / - | - |
| 1x ADR | 0 | - / - | - / - | - / - | - / - | - |
| 0.5x ADR | 0 | - / - | - / - | - / - | - / - | - |

### By event type
| Type | n | 2h MFE/MAE | EOD MFE/MAE | 1d MFE/MAE | 3d MFE/MAE |
|---|---|---|---|---|---|
| ADR touch | 0 | - / - | - / - | - / - | - / - |
| Peak formation | 0 | - / - | - / - | - / - | - / - |
| Cycle level | 0 | - / - | - / - | - / - | - / - |
| Level III + ADR | 0 | - / - | - / - | - / - | - / - |

- Live events past horizon: 1h 0, 2h 0, EOD 0, 1d 0, 3d 0. The forward sample is tiny at start; do not read an edge from it.

## 4. Events this week (live)
- No live events yet this UTC week. (Boot baseline touches and backfill touches are not counted.)

## 5. Latest live events (up to 25)
- No live events stored yet. Events are logged live from tracker boot.

## 6. Boot baseline events (today's touches at first start, no push)
| UTC | Pair | Event | Paper outcome |
|---|---|---|---|
| 2026-12-22 13:05 | WTI | 1x ADR UP touch @ 84.76 (fade sell) | 1h MFE +0.09 / MAE +0.23 R |
| 2026-12-22 12:46 | WTI | 0.5x ADR UP touch @ 83.47 (fade sell) | 1h MFE +0.01 / MAE +0.72 R; next 1x hit 13:05 UTC |
| 2026-12-22 09:49 | NSDQ | 0.5x ADR DOWN touch @ 27563.97 (fade buy) | 1h MFE +0.05 / MAE +0.04 R; 2h MFE +0.05 / MAE +0.05 R |
| 2026-12-22 09:28 | DAX | 0.5x ADR UP touch @ 26076.24 (fade sell) | 1h MFE +0.28 / MAE +0.01 R; 2h MFE +0.28 / MAE +0.01 R |
| 2026-12-22 06:47 | GBPJPY | 0.5x ADR DOWN touch @ 205.995 (fade buy) | 1h MFE +0.03 / MAE +0.08 R; 2h MFE +0.34 / MAE +0.08 R |

## 7. Historical baseline (6-month study)
- Source: `out/adr_peak_study.md` (generated 2026-12-22T14:13:42Z); E8 5m data, 6 months, 9 symbols, same causal rules as the live tracker (version 2).
- Evaluated symbol-days: **1341**; 3x ADR first touches: **13**; days with any >=1.5x ADR touch: **100** (7.5%).
- Level III + ADR days (Level III reached before the day's first >=1.5x touch): **48** (3.6% of days, 48.0% of >=1.5x days). Aligned with the cycle direction: **46**.
- 3x ADR touches while at Level III: **6** of 13.
- 3-day cycles: **260** confirmed peaks (PFH+PFL) across 9 symbols and about 6 months; median cycle length **5.76 calendar days**; median peak to Level III **3.68 days**; median Level III to opposite peak **0.75 days**.
- Asian range filter (00:00-07:00 UTC range / ADR): days in the top quartile had a >=1.5x ADR touch on **16.1%** of days vs **2.4%** in the bottom quartile. This is a description of the sample, not a validated edge.
- The draft rule without the freshness limit (5-day extreme made within the last 2 days) and the Level III flip limit gave 8,594 peaks (about 6 per symbol-day). The live rule includes both limits. Small sample; no costs, stops or PnL; not financial advice.

## 8. Rules used
- **ADR ladder:** ADR(14) = mean high-low of the previous 14 complete UTC days, rolled up from E8 15m candles. E8 daily D candles are not used. Bands = day open +/- 0.5, 1, 1.5, 2, 2.5, 3 x ADR(14). First 1m touch of each band side is logged.
- **Peak formation:** PFH = a 5-day high made within the last 2 UTC days, then a closed 15m candle closes >= 0.35x ADR below it and below EMA50(15m). PFL is the mirror (fresh 5-day low, close >= 0.35x ADR above it and above EMA50).
- **3-day cycle:** Levels I/II/III = 0.5/1.0/1.5 x ADR from the confirmed peak in the cycle direction. A new 5-day extreme in the cycle direction replaces the peak and resets its levels. An opposite peak can confirm only after Level III is reached. Level III + ADR = 3-day cycle at Level III and the day touched a 1.5x ADR band.
- **Paper log:** MFE/MAE are paper excursions in ADR units (1.0 = one ADR(14)) after the event entry, in the fade/cycle direction. M/W and H&S shapes stay for human review; the page only flags a chop candidate near Level III.

## Files and how to refresh
- This file: `btmm_desk/out/adr_tracker_weekly.md`.
- Event CSV: `btmm_desk/trades/adr_tracker_events.csv`.
- Refresh any time: `python3 btmm_desk/scripts/adr_tracker_weekly.py` (read-only GET; no keys). There is no automatic weekly scheduler yet; the `/tracker` page shows the live week panel between runs.
- Live page: https://btmmhack-alerts.btmmhack.workers.dev/tracker. Not financial advice.
