# Box sweep alert: walk-forward and robustness study (2026-12-23)

Question: does the rule behind the live box sweep alert keep an edge out of
sample, with real costs, across the 12 watchlist pairs, sessions and with the
25-pip filter?

Rule under test (`alerts/box_alert.mjs`, alert only):

- box = high / low of the previous `box_bars` closed 5-minute bars;
- alert = a closed 5m bar with high > box high and box low < close < box high;
- cooldown = 2 x `box_bars` + 1 bars from the last signal (17 bars for box 8).

The alert sends no orders. To measure the rule, each alert is treated as a
hypothetical short trade with the temporary exit of `yt_box_backtest.py`:
entry = signal bar close, stop = sweep high + 5 % of box height, target = box
low, timeout = 2 x `box_bars` bars, stop wins if one minute touches both. R =
entry - stop; cost is subtracted in R units.

Research only. Not financial advice.

## 1. Data

E8 Markets 1-minute candles, 220 days, one call per pair, fetched 2026-12-23
08:58 UTC by `fetch_1m_data.py` (files `data/1m_6m_<SYM>.json`; existing
NSDQ and BTCUSD files from 05:22 UTC the same day were reused). Every 5-minute
bar is built from the 1-minute bars (grid 300 s: first 1m open, max high, min
low, last 1m close) and every trade is walked minute by minute.

| Pair | 1m bars | 5m bars | Window (UTC) |
| --- | ---: | ---: | --- |
| GBPAUD | 226,619 | 45,373 | 2026-05-17 21:03 .. 2026-12-23 08:58 |
| GBPCAD | 226,752 | 45,398 | 2026-05-17 21:02 .. 2026-12-23 08:58 |
| GBPCHF | 226,813 | 45,405 | 2026-05-17 21:00 .. 2026-12-23 08:58 |
| GBPJPY | 226,937 | 45,436 | 2026-05-17 21:00 .. 2026-12-23 08:58 |
| GBPNZD | 227,320 | 45,512 | 2026-05-17 21:01 .. 2026-12-23 08:58 |
| GBPUSD | 228,001 | 45,646 | 2026-05-17 21:00 .. 2026-12-23 08:58 |
| DAX | 215,465 | 43,218 | 2026-05-17 22:05 .. 2026-12-23 08:58 |
| DOW | 215,864 | 43,205 | 2026-05-17 22:00 .. 2026-12-23 08:58 |
| NSDQ | 215,807 | 43,180 | 2026-05-17 22:00 .. 2026-12-23 05:22 |
| SP | 215,860 | 43,205 | 2026-05-17 22:00 .. 2026-12-23 08:58 |
| WTI | 215,627 | 43,236 | 2026-05-17 22:00 .. 2026-12-23 08:58 |
| BTCUSD | 316,260 | 63,326 | 2026-05-17 05:23 .. 2026-12-23 05:22 |

Pip: FX 0.0001, GBPJPY 0.01; DAX, DOW, NSDQ, SP, WTI and BTCUSD 1 (the same
pips as the live server catalog). NIKKEI 1m data was also fetched (12.3 MB)
but is not part of this study (not in the live 12-pair watchlist).

### Data check: the old native 5m files are not usable for May-August

`data/5m6m_<SYM>.json` (native E8 5m candles pulled 2026-12-22) were compared
with the 5m bars built from the 1m candles. The close differs for 21-30 % of
all bars, with the errors concentrated in May-August and none in Sep-October:

| Pair | Mismatch | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GBPAUD | 21.5 % | - | 99.0 | 99.0 | 8.0 | 0.0 | 0.0 | 0.4 | 0.3 |
| GBPCAD | 21.4 % | - | 98.5 | 98.9 | 8.0 | 0.0 | 0.0 | 0.3 | 0.3 |
| GBPCHF | 29.2 % | 23.9 | 87.1 | 97.8 | 8.0 | 0.0 | 0.0 | 0.3 | 0.3 |
| GBPJPY | 29.5 % | 24.2 | 87.6 | 99.1 | 8.0 | 0.0 | 0.0 | 0.4 | 0.4 |
| GBPNZD | 21.5 % | - | 99.2 | 99.5 | 7.9 | 0.0 | 0.0 | 0.3 | 0.3 |
| GBPUSD | 28.9 % | 23.8 | 86.7 | 97.2 | 7.9 | 0.0 | 0.0 | 0.3 | 0.3 |
| DAX | 29.2 % | 23.9 | 87.0 | 98.6 | 8.1 | 0.0 | 0.0 | 0.2 | 0.4 |
| DOW | 29.4 % | 24.5 | 87.3 | 98.9 | 7.9 | 0.0 | 0.0 | 0.3 | 0.3 |
| SP | 29.0 % | 24.1 | 86.3 | 97.5 | 7.7 | 0.0 | 0.0 | 0.3 | 0.3 |
| BTCUSD | 30.4 % | 30.3 | 91.5 | 99.9 | 11.6 | 0.0 | 0.0 | 0.1 | 0.3 |

(percent of bars per month where high, low or close differ; NSDQ has no
`5m6m` file and WTI was not in that pull). The cause is not known (a later
E8 5m revision is likely). The study therefore uses only the 1m candles. Two
independent native 5m pulls (`5m_*.json` and `5m6m_*.json`, 23 min apart)
agreed on all but 1 common bar, so the 1m-based bars are the safer base.

## 2. Sanity check against the original backtest

With the original rule (busy until the previous trade exits), box 8, 5m, 2 %
cost, the numbers match `yt_box_backtest_report.md` exactly: NSDQ 2,991
trades, 29.7 % wins, +0.110 avg R, +330.32 sum R; BTCUSD 3,695 trades, 31.9 %,
+0.083 avg R, +305.94 sum R. The live rule waits a fixed 17 bars after a
signal instead of waiting for the exit, so it takes fewer trades; all numbers
below use that live rule.

## 3. Fixed box size: in-sample vs out-of-sample

Cut at 2026-09-26 07:26 UTC (first 60 % = in-sample, 05-17 .. 09-26; last 40 %
= out-of-sample, 09-26 .. 12-23). 12 pairs pooled, cost 2 % of R.

| Box | IS n | IS win % | IS avg R | IS sum R | OOS n | OOS win % | OOS avg R | OOS sum R | OOS max losing run | Full n | Full avg R | Full sum R |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6 | 14,547 | 30.4 | +0.000 | +1.27 | 9,535 | 33.0 | +0.060 | +569.07 | 21 | 24,082 | +0.024 | +570.34 |
| **8** | **11,361** | **28.3** | **+0.008** | **+91.40** | **7,465** | **30.4** | **+0.077** | **+572.87** | **19** | **18,826** | **+0.035** | **+664.27** |
| 10 | 9,295 | 25.5 | -0.043 | -401.46 | 6,103 | 28.7 | +0.095 | +580.59 | 34 | 15,398 | +0.012 | +179.14 |

Box 8 full sample: 29.1 % wins, 4,380 target hits, 13,047 stops, 1,399 time
exits, longest losing run 28.

How to read it: out of sample the rule is positive on all three box sizes.
In sample it is flat (box 6 and 8) or negative (box 10). Almost all of the
profit comes from the 09-26 .. 12-23 window.

## 4. Rolling walk-forward

Eight windows. Each train window is 45 days; the box size (6, 8 or 10) with
the best sum R in that train window is used for the next 20 days; step 20
days. Box 8 is the fallback when a train window has fewer than 10 trades.

| # | Train window | Box used | Test to | Test n | Test sum R | Test avg R |
| ---: | --- | ---: | --- | ---: | ---: | ---: |
| 1 | 05-17 .. 07-01 | 8 | 07-21 | 1,677 | -65.28 | -0.039 |
| 2 | 06-06 .. 07-21 | 6 | 08-10 | 2,160 | -126.18 | -0.058 |
| 3 | 06-26 .. 08-10 | 6 | 08-30 | 2,205 | +43.40 | +0.020 |
| 4 | 07-16 .. 08-30 | 8 | 09-19 | 1,779 | +128.78 | +0.072 |
| 5 | 08-05 .. 09-19 | 8 | 10-09 | 1,739 | +91.57 | +0.053 |
| 6 | 08-25 .. 10-09 | 8 | 10-29 | 1,681 | +98.76 | +0.059 |
| 7 | 09-14 .. 10-29 | 8 | 11-18 | 1,664 | -25.37 | -0.015 |
| 8 | 10-04 .. 11-18 | 6 | 12-08 | 2,107 | +254.90 | +0.121 |
| **Pooled** | | 8 in 5, 6 in 3, 10 in 0 | | **15,012** | **+400.59** | **+0.027** |

Pooled walk-forward OOS: 30.3 % wins, longest losing run 25, break-even cost
about 4.7 % of R (from the 2 % run). Five of eight windows are positive; the
first two windows (July, early August) lose.

## 5. Costs and break-even

Box 8, cost subtracted from each trade in R units:

| Cost per trade | OOS avg R | OOS sum R | Walk-forward avg R | Walk-forward sum R | Full avg R | Full sum R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 % of R | +0.077 | +572.87 | +0.027 | +400.59 | +0.035 | +664.27 |
| 4 % of R | +0.057 | +423.57 | +0.007 | +100.35 | +0.015 | +287.75 |
| 8 % of R | +0.017 | +124.97 | -0.033 | -500.13 | -0.025 | -465.29 |

Break-even cost (average gross profit per trade): 5.5 % of R full sample,
9.7 % of R out of sample, about 4.7 % of R walk-forward.

A percent of R hides the real size, because R (entry to stop) is small on
many pairs. Average R in price and the break-even cost in pips (the spread +
commission per trade that would erase the average profit, full sample, box 8):

| Pair | Avg R (pips) | Avg gross R | Break-even cost (pips) |
| --- | ---: | ---: | ---: |
| BTCUSD | 92.10 | +0.113 | 10.41 |
| NSDQ | 23.29 | +0.179 | 4.18 |
| DAX | 14.35 | +0.069 | 0.99 |
| DOW | 24.30 | -0.026 | -0.63 (loses before cost) |
| SP | 3.87 | +0.043 | 0.17 |
| WTI | 0.16 | +0.046 | 0.01 |
| GBPUSD | 2.94 | +0.183 | 0.54 |
| GBPCAD | 3.34 | +0.078 | 0.26 |
| GBPJPY | 4.76 | +0.056 | 0.27 |
| GBPAUD | 4.34 | -0.018 | -0.08 (loses before cost) |
| GBPCHF | 2.08 | -0.057 | -0.12 (loses before cost) |
| GBPNZD | 5.63 | -0.015 | -0.08 (loses before cost) |
| **Pooled** | 17.17 | +0.055 | **0.95** (OOS 1.87) |

This is the most important cost result: on FX the average stop is only 2-6
pips, so the break-even cost is a fraction of a pip (0.26-0.54 pips for the
three FX pairs that make money). A normal spread plus commission is close to
or above that line. NSDQ (about 4 points), BTCUSD (about 10 points) and DAX
(about 1 point) are the pairs with the most room before costs. WTI's edge is
1 cent: not tradable.

## 6. Per-pair breakdown (box 8, 2 % cost)

| Pair | IS n | IS win % | IS avg R | IS sum R | OOS n | OOS win % | OOS avg R | OOS sum R | Full avg R | Full sum R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NSDQ | 912 | 28.7 | +0.123 | +112.48 | 581 | 31.7 | +0.216 | +125.53 | +0.159 | +238.01 |
| GBPUSD | 900 | 31.1 | +0.176 | +158.23 | 604 | 33.6 | +0.145 | +87.58 | +0.163 | +245.81 |
| BTCUSD | 1,246 | 31.1 | +0.086 | +107.68 | 813 | 32.2 | +0.103 | +83.82 | +0.093 | +191.51 |
| GBPCAD | 935 | 27.2 | -0.028 | -25.82 | 619 | 31.0 | +0.186 | +115.35 | +0.058 | +89.54 |
| DAX | 895 | 28.4 | +0.004 | +3.25 | 588 | 31.0 | +0.119 | +69.87 | +0.049 | +73.13 |
| GBPJPY | 985 | 27.7 | +0.010 | +10.19 | 636 | 30.5 | +0.076 | +48.40 | +0.036 | +58.60 |
| WTI | 874 | 29.6 | -0.006 | -5.19 | 587 | 30.7 | +0.074 | +43.64 | +0.026 | +38.44 |
| SP | 861 | 28.8 | +0.034 | +29.27 | 581 | 30.1 | +0.007 | +3.99 | +0.023 | +33.26 |
| GBPNZD | 950 | 25.8 | -0.060 | -57.31 | 635 | 28.7 | +0.003 | +2.13 | -0.035 | -55.18 |
| GBPAUD | 961 | 28.8 | -0.019 | -18.61 | 633 | 26.2 | -0.066 | -41.44 | -0.038 | -60.05 |
| DOW | 879 | 26.8 | -0.121 | -106.73 | 575 | 30.4 | +0.069 | +39.76 | -0.046 | -66.97 |
| GBPCHF | 963 | 25.1 | -0.120 | -116.05 | 613 | 28.4 | -0.009 | -5.77 | -0.077 | -121.82 |

- Positive in both halves (6 of 12): BTCUSD, DAX, GBPJPY, GBPUSD, NSDQ, SP.
- Out of sample positive (10 of 12): all except GBPAUD and GBPCHF.
- Negative in both halves (3 of 12): GBPAUD, GBPCHF, GBPNZD.
- GBPCAD and DOW are positive only out of sample; WTI is flat.
- Trade counts are large for every pair (1,442-2,059 full, 575-813 OOS), so
  no pair is "too few trades" in the full sample. A per-pair walk-forward was
  not run (windows of 20 days have too few trades per pair alone).

## 7. Session filter (box 8)

UTC session of the signal bar. Asia 00:00-07:00, London 07:00-12:00, New York
12:00-21:00, late 21:00-24:00.

| Session | Full n | Full win % | Full avg R | Full sum R | OOS n | OOS win % | OOS avg R | OOS sum R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Asia | 5,598 | 28.5 | +0.034 | +192.52 | 2,223 | 31.4 | +0.119 | +263.49 |
| London | 4,027 | 27.6 | +0.002 | +9.08 | 1,640 | 27.7 | -0.004 | -5.97 |
| New York | 7,096 | 30.2 | +0.060 | +424.54 | 2,792 | 30.8 | +0.087 | +243.97 |
| Late | 2,105 | 30.4 | +0.018 | +38.13 | 810 | 31.5 | +0.088 | +71.38 |

New York is the only session positive in both halves (+180.57 IS, +243.97
OOS). Asia lost in sample (-70.97) and carried the out-of-sample window
(+263.49). London is flat in both. A session filter is not clearly supported:
Asia and New York both contribute, London contributes nothing.

## 8. 25-pip filter on the sweep depth

Filter = sweep depth (bar high - box high) >= 25 pips for FX, or >= 25 % of
the box range (at least 25 pips) for DAX, DOW, NSDQ, SP, WTI and BTCUSD. Box
8, 2 % cost.

| Set | n | Win % | Avg R | Sum R |
| --- | ---: | ---: | ---: | ---: |
| Full sample, all trades | 18,826 | 29.1 | +0.035 | +664.27 |
| Full sample, pass filter | 243 | 40.3 | -0.177 | -43.00 |
| Full sample, fail filter | 18,583 | 29.0 | +0.038 | +707.27 |
| OOS, all trades | 7,465 | 30.4 | +0.077 | +572.87 |
| OOS, pass filter | 100 | 45.0 | -0.020 | -1.96 |
| OOS, fail filter | 7,365 | 30.2 | +0.078 | +574.84 |

- The filter passes only 1.3 % of the signals and the passing set loses
  money: the win rate is higher (40 %), but the losing trades are larger.
- Pass counts by pair (full sample): BTCUSD 170, DOW 38, NSDQ 21, DAX 13,
  GBPAUD 1, all other FX pairs 0. For WTI the filter can never pass: WTI has
  pip = 1 (US dollar), so "25 pips" is 25 dollars and the 25 % floor is also
  25 dollars.
- Verdict: do not add the 25-pip filter to the box alert. Deep sweeps are not
  better traps in this data.

## 9. Bias check: 5m-bar walk vs 1-minute walk

Box 8, full sample: exit walked on 5m bars (stop first) gives +500.72 R over
18,829 trades (avg +0.027 R) against +664.27 R over 18,826 trades with the
1-minute walk. The 5m-bar walk is about 25 % lower (conservative), so the
1-minute numbers are used.

## 10. Verdict

1. **The edge is positive out of sample, but thin and tied to the recent
   window.** Box 8: OOS +572.9 R over 7,465 trades (avg +0.077 R, 30.4 % wins,
   longest losing run 19) against only +91.4 R in sample (avg +0.008 R). The
   rolling walk-forward gives +400.6 R pooled (avg +0.027 R); 5 of 8 windows
   win, 2 lose clearly (-65 R, -126 R). Box 8 is the best default (picked in 5
   of 8 windows, box 10 never).
2. **Real costs are the weak point.** The "% of R" model breaks even at 5.5 %
   (full) to 9.7 % (OOS) of R, but the average stop is only 2-6 pips on FX.
   That makes the break-even cost 0.26-0.54 pips on the three FX pairs that
   make money (GBPCAD, GBPJPY, GBPUSD) and below zero on GBPAUD, GBPCHF and
   GBPNZD. Spread + commission on a normal account can use up the FX edge.
   NSDQ (about 4 points), BTCUSD (about 10 points) and DAX (about 1 point)
   have more room; WTI (1 cent) has none.
3. **Pairs:** positive in both halves: BTCUSD, DAX, GBPJPY, GBPUSD, NSDQ, SP.
   Out-of-sample positive on 10 of 12 (not GBPAUD, GBPCHF). The biggest
   totals come from NSDQ, GBPUSD, BTCUSD and GBPCAD.
4. **Sessions:** New York is positive in both halves; Asia is positive overall
   (OOS only); London is flat. No session filter is justified.
5. **25-pip filter: do not use it on the box alert.** It removes 98.7 % of the
   trades and the remaining ones lose money. (The same idea already lives in
   the Asia report; there it is a separate check, not a box filter.)
6. **What this means for the live alert:** keep the box 8 alert as an
   alert-only "look here" signal. The study does not prove a tradable edge
   after real FX costs. The live forward record (follow-up 1, `/box`) is the
   right next check: compare its results with this OOS window.

## 11. Limits

- 220 days only (2026-05-17 .. 2026-12-23), one market regime. In-sample is
  flat and out-of-sample is strong; this can be a regime effect or luck. Only
  a longer sample or the forward record can separate them.
- Cost is a flat percent of R. Spread, commission, slippage on the stop and
  gap risk are not modelled per pair; the break-even table (section 5) gives
  the cost limit in pips.
- Entry is the close of the signal bar, the same price the live alert sees at
  the bar close. A later manual entry is worse (price has already come back
  inside the box).
- The exit is the temporary one from `yt_box_backtest.py` (stop = sweep high
  + 5 % of box, target = box low, timeout = 2 x box). The live alert has no
  stop or target; R is only a measuring device.
- The live cooldown rule (17 bars after a signal) is not the original
  busy-until-exit rule; it takes fewer trades. Results match the original
  report only under the original rule (section 2).
- 1m walk: stop wins when one minute touches stop and target (conservative).
- Walk-forward pools the 12 pairs to choose the box size; per-pair
  walk-forward was not run. Three box sizes x 12 pairs = many looks at the
  same data; treat the per-pair numbers as descriptive.
- The old `5m6m_*` files disagree with the 1m candles in May-August (section
  1); the cause is unknown. This study does not use them.
- Research only, alert only, no orders. Not financial advice.

## 12. Files

- `btmm_desk/scripts/yt_box_walkforward.py` - this study (new; reads the 1m
  files and `yt_box_backtest.py` helpers, writes the summary JSON).
- `btmm_desk/out/yt_box_walkforward_summary.json` - all numbers (new).
- `btmm_desk/out/yt_box_walkforward_report.md` - this report (new).
- `btmm_desk/data/1m_6m_<SYM>.json` - 1m candles for GBPAUD, GBPCAD, GBPCHF,
  GBPJPY, GBPNZD, GBPUSD, DAX, DOW, SP, WTI, NIKKEI (new, fetched 2026-12-23
  08:58 UTC); NSDQ and BTCUSD files already existed. Data files are not
  committed (`.gitignore`).
