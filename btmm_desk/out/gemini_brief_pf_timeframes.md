# Brief: which timeframe is more accurate for Peak Formation? (15m tracker vs 30m/1h/2h/4h/1D)

Date: 2026-12-22. Desk: one-person BTMM desk (research only, no live trading).

## 1. The Sole Trader's observation

The live tracker shows Peak Formation High/Low (PFH/PFL) on 15-minute bars.
On 22 Dec the tracker showed all 6 GBP pairs in an UP cycle (PFL): GBPUSD and
GBPJPY peak 17 Dec, GBPAUD/GBPCAD/GBPCHF/GBPNZD peak 21-22 Dec. The trader
says: "the 15 minute chart is mixing up the signals... when I go in the one
hour time frame 2 weeks ago we have a bigger peak formation going down, so
please consider that."

## 2. What was tested

Same causal rule as the live tracker (`alerts/adr_tracker.mjs` `replayCycle`),
replayed on closed bars of 15m, 30m, 1h, 2h, 4h and 1D, built from E8 5m
candles (6 months, 12 symbols: 6 indices/DAX/BTC + 6 GBP pairs; the 3 extra
GBP pairs have 180 days). 1680 complete symbol-days, 1467 confirmed peaks.

Rule per timeframe (only the confirmation bars and the EMA50 change with TF):
- 5 UTC day high/low; the extreme must be made within the last 2 UTC days;
- PFH: a TF close >= 0.35x ADR(14) (or 15 pips) below that high AND below
  EMA50(TF); PFL is the mirror;
- levels 0.5 / 1.0 / 1.5 x ADR from the peak; an opposite peak can confirm
  only after Level III; a new extreme in the cycle direction replaces the peak;
- daily context (UTC days, ADR14, last complete day) is identical for all TFs.

Forward outcomes from the confirmation close (entry = confirm close, 1 ADR =
ADR14), using 5m bars, 3 days and 5 days:
- MFE / MAE = best / worst move in the cycle direction (ADR units);
- "holds 3d" = price never trades beyond the peak extreme against the cycle
  in the next 3 days;
- "trade" = +1.0 ADR in the cycle direction happens before -0.5 ADR against
  in the next 3 days;
- L3% = cycles that reach Level III (1.5x ADR from the final peak extreme).

## 3. Pooled results (12 symbols, 6 months)

| TF | Flips | Flips / symbol-month | Median cycle (days) | Median confirm delay (h) | Reached L1 | L2 | L3 |
|---|---|---|---|---|---|---|---|
| 15m | 317 | 5.66 | 6.19 | 5.3 | 88.6% | 50.5% | 36.9% |
| 30m | 307 | 5.48 | 6.35 | 8.5 | 96.1% | 60.3% | 45.0% |
| 1h | 288 | 5.14 | 6.60 | 12.5 | 99.0% | 75.3% | 54.9% |
| 2h | 262 | 4.68 | 6.96 | 18.0 | 99.2% | 87.0% | 65.6% |
| 4h | 220 | 3.93 | 7.17 | 24.0 | 100.0% | 88.2% | 70.5% |
| 1D | 73 | 1.30 | 18.00 | 24.0 | 100.0% | 93.2% | 72.6% |

Forward, 3 days after the confirmation close (ADR units):

| TF | Peaks | MFE | MAE | Edge (MFE-MAE) | Right direction % | Peak holds 3d % | Mean over beyond peak | +1 ADR before -0.5 ADR % |
|---|---|---|---|---|---|---|---|---|
| 15m | 317 | 0.86 | 0.90 | -0.04 | 48.9% | 43.5% | 0.27 | 24.3% |
| 30m | 306 | 0.83 | 0.89 | -0.07 | 48.0% | 53.3% | 0.23 | 22.5% |
| 1h | 288 | 0.79 | 0.80 | -0.01 | 51.7% | 63.9% | 0.18 | 23.3% |
| 2h | 262 | 0.79 | 0.79 | -0.01 | 49.2% | 70.2% | 0.17 | 25.2% |
| 4h | 220 | 0.75 | 0.85 | -0.09 | 50.5% | 70.9% | 0.19 | 21.8% |
| 1D | 73 | 0.64 | 0.83 | -0.19 | 49.3% | 74.0% | 0.21 | 19.2% |

Forward, 5 days: win 49.4 / 51.0 / 51.6 / 51.5 / 47.5 / 45.7 %, holds 34.4 /
42.5 / 50.2 / 61.2 / 59.9 / 61.4 %, trade 30.3 / 29.1 / 30.2 / 33.1 / 29.0 /
27.1 %.

## 4. Agreement between timeframes (% of 15m bar closes where both are in a cycle with the same direction)

| | 15m | 30m | 1h | 2h | 4h | 1D |
|---|---|---|---|---|---|---|
| 15m | 100% | 93.4% | 81.0% | 66.2% | 54.4% | 51.2% |
| 30m | 93.4% | 100% | 87.3% | 71.4% | 58.8% | 51.7% |
| 1h | 81.0% | 87.3% | 100% | 81.5% | 64.8% | 50.5% |
| 2h | 66.2% | 71.4% | 81.5% | 100% | 74.8% | 55.5% |
| 4h | 54.4% | 58.8% | 64.8% | 74.8% | 100% | 58.1% |
| 1D | 51.2% | 51.7% | 50.5% | 55.5% | 58.1% | 100% |

## 5. 15m flips split by the higher-timeframe state at the 15m confirmation close

Cycle direction of the higher TF (agree = same as the new 15m direction;
conflict = opposite; note 15m usually confirms first, so "conflict" mostly
means the higher TF has not confirmed the move yet). "none" = no cycle yet.

| Higher TF | Bucket | 15m flips | 3d MFE | 3d MAE | Edge | Right dir % | Holds 3d % | Trade % |
|---|---|---|---|---|---|---|---|---|
| 30m | agree | 33 | 1.52 | 0.98 | +0.54 | 51.5% | 45.5% | 45.5% |
| 30m | conflict | 272 | 0.78 | 0.87 | -0.09 | 49.3% | 43.0% | 21.3% |
| 1h | agree | 24 | 1.52 | 0.75 | +0.76 | 58.3% | 54.2% | 37.5% |
| 1h | conflict | 281 | 0.80 | 0.90 | -0.09 | 48.8% | 42.3% | 22.8% |
| 2h | agree | 42 | 1.13 | 0.96 | +0.16 | 50.0% | 45.2% | 28.6% |
| 2h | conflict | 261 | 0.81 | 0.87 | -0.06 | 49.0% | 42.5% | 23.0% |
| 4h | agree | 81 | 1.06 | 0.90 | +0.16 | 55.6% | 44.4% | 27.2% |
| 4h | conflict | 222 | 0.79 | 0.88 | -0.09 | 47.3% | 42.8% | 23.0% |
| 1D | agree | 109 | 0.69 | 1.05 | -0.36 | 43.1% | 33.9% | 16.5% |
| 1D | conflict | 131 | 0.99 | 0.80 | +0.19 | 51.9% | 45.8% | 28.2% |

15m flips split by the EMA50 side of the higher TF (emaAgree = 15m cycle
direction matches the EMA50 side of that TF, e.g. 15m PFL with price above the
2h EMA50):

| Higher TF | Bucket | 15m flips | 3d MFE | 3d MAE | Edge | Right dir % | Holds 3d % | Trade % |
|---|---|---|---|---|---|---|---|---|
| 30m | emaAgree | 66 | 1.16 | 0.97 | +0.19 | 43.9% | 48.5% | 33.3% |
| 30m | emaConflict | 251 | 0.79 | 0.88 | -0.10 | 50.2% | 42.2% | 21.9% |
| 1h | emaAgree | 36 | 1.43 | 0.94 | +0.48 | 50.0% | 66.7% | 41.7% |
| 1h | emaConflict | 281 | 0.79 | 0.90 | -0.10 | 48.8% | 40.6% | 22.1% |
| 2h | emaAgree | 41 | 1.41 | 0.83 | +0.58 | 56.1% | 63.4% | 39.0% |
| 2h | emaConflict | 276 | 0.78 | 0.91 | -0.13 | 47.8% | 40.6% | 22.1% |
| 4h | emaAgree | 63 | 1.11 | 0.85 | +0.25 | 57.1% | 55.6% | 27.0% |
| 4h | emaConflict | 254 | 0.80 | 0.91 | -0.11 | 46.9% | 40.6% | 23.6% |
| 1D | emaAgree | 119 | 0.87 | 0.90 | -0.03 | 49.6% | 42.0% | 23.5% |
| 1D | emaConflict | 124 | 0.86 | 0.91 | -0.05 | 47.6% | 40.3% | 23.4% |

## 6. GBP facts (as of the last complete day, 21 Dec; 5m data to 22 Dec 21:20 UTC)

- 15m and 1h, all 6 GBP pairs are UP (PFL): GBPUSD 1.27145 (17 Dec),
  GBPJPY 205.415 (17 Dec), GBPAUD 1.96485 / GBPCAD 1.83245 / GBPCHF 1.10377 /
  GBPNZD 2.37488 (21 Dec). The live tracker on 22 Dec shows the same six UP,
  with new 22 Dec lows on GBPAUD/GBPCAD/GBPCHF/GBPNZD.
- Big high of 5-12 Dec and which timeframes still carry a DOWN (PFH) cycle
  from it:
  - GBPUSD: high 1.30626 on 9 Dec 15:10. 15m/30m/1h/2h PFH confirmed 9-10 Dec.
    Still DOWN on 2h (PFH 1.30626, confirmed 10 Dec, L3) and 1D (PFH 1.35031
    of 4 Nov, confirmed 6 Nov). UP on 15m, 30m, 1h (PFL 17 Dec) and 4h (PFL
    confirmed 9 Dec at 1.29709; peak later replaced by the lower low 1.27145
    on 17 Dec; hold3 for 4h GBPUSD = 50%).
  - GBPJPY: high 210.580 on 9 Dec 14:30. PFH confirmed on 15m/30m/1h/2h/4h on
    9-10 Dec. Still DOWN on 2h, 4h and 1D (peak 210.580). UP on 15m, 30m, 1h
    (PFL 205.415, 17-18 Dec).
  - GBPAUD: high 1.99093 on 11 Dec. 2h PFH confirmed 11 Dec (peak later moved
    to 1.99949 on 16 Dec); still DOWN on 30m, 1h, 2h, 4h. 15m UP (21 Dec),
    1D UP (old cycle from 29 Oct).
  - GBPCAD: high 1.86708 on 10 Dec. PFH confirmed on 1h/2h/4h on 10-11 Dec;
    still DOWN on 4h and 1D. 15m/30m/1h/2h UP (21 Dec).
  - GBPNZD: high 2.41689 on 7 Dec. No PFH confirmed at that high on any TF;
    1D PFH 2.40563 confirmed 18 Dec. 15m-4h UP (21 Dec).
  - GBPCHF: high 1.12001 on 10 Dec. No PFH at that high; all 6 TFs UP now
    (PFL 21 Dec, peak 1.10377).
- GBP long-cycle context: 1D cycles last weeks (median cycle 18 days pooled;
  GBPUSD 1D cycle DOWN since 6 Nov from 1.35031).

## 7. Draft reading (to red-team)

R1. 15m is the least clean timeframe for the formation itself: only 43.5% of
15m peaks hold for 3 days, only 36.9% of cycles reach Level III, most flips
(5.66 per symbol-month), and its cycle direction disagrees with 2h 34% and
4h 46% of the time. That is the "mixing up" the trader sees.

R2. Higher timeframes mark cleaner formations: holds 3d rises 43.5% → 53.3%
(30m) → 63.9% (1h) → 70.2% (2h) → 70.9% (4h) → 74.0% (1D); L3 reach rises
36.9% → 65.6% (2h) → 70.5% (4h) → 72.6% (1D). Flips fall per symbol-month.

R3. But no timeframe has a directional edge from the confirmation close:
edge3 is -0.04 (15m), -0.01 (1h), -0.01 (2h), -0.09 (4h), -0.19 (1D); win
48-52%; trade 19-25%. So a confirmation close is late on every timeframe.
The gain from a higher timeframe is a more accurate peak label and cleaner
levels, not a profitable entry by itself.

R4. 2h is the best balance: holds 70%, L3 66%, trade3 25% (highest), 4.7
flips/symbol-month, median confirm delay 18 h. 1h is faster (12.5 h) but less
clean (holds 64%, L3 55%). 4h is as clean (holds 71%, L3 71%) but slower
(24 h) and lower trade3 21.8%; also the 4h GBPUSD whipsaw shows 4h is not
always clean. 1D is too rare (73 peaks, 1.3/symbol-month, cycles 18-40 days)
to time a cycle. 30m is almost the same as 15m (93% agreement).

R5. 15m flips aligned with the higher-TF trend did better: with the 2h EMA50
side n=41, edge +0.58, trade 39% vs 22% (conflict n=276, edge -0.13); with
the 1h EMA50 side n=36, edge +0.48, trade 41.7% vs 22.1%. Same pattern when
the higher-TF cycle already points the same way (1h: n=24 edge +0.76; 4h:
n=81 edge +0.16). So a 15m flip against the 1h/2h trend (like now on GBPUSD
and GBPJPY, where 15m/1h say UP but 2h/4h are still DOWN from the 9 Dec high)
has no measured edge.

R6. Recommendation: use 2h as the main cycle timeframe (formation + levels),
with 4h/1D as the bigger bias, and 15m only for entry timing inside the 2h
cycle direction. In the tracker, show the 2h cycle direction next to the 15m
row and mark 15m flips that go against 2h as counter-trend. No tracker code
change has been made yet (a worker deploy is needed).

## 8. Questions

Q1. Is the reasoning sound? Name the flaws, biases and over-reads in the
method or the numbers above (selection, small n, multiple comparisons, entry
definition, ADR units, the agreement/filter definitions).
Q2. Is 2h the right main timeframe for the Peak Formation cycle, or would you
pick 1h or 4h? Give the trade-offs in BTMM terms (3-day cycle, strike zones,
London/New York windows).
Q3. For the tracker: what is the cleanest way to show the higher-timeframe
bias without adding noise? (e.g. 2h cycle direction per row; 15m flip flagged
when it conflicts with 2h; EMA50(2h) side; something simpler.)
Q4. What would you tell the Sole Trader about the GBP 15m UP calls vs the
2h/4h DOWN from the 9 Dec high? Any concrete rule or caution?
Q5. What should we test next before trusting this?
