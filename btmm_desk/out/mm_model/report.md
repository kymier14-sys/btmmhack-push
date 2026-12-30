# Market maker model ("type 1") study on BTCUSD and NSDQ, 2026-12-28

Research only. No bot, no orders. Not financial advice.

## 1. Request and sources

User request: three YouTube links (search phrase "Market maker type 1 model"),
"apart from studying the highs and lows this is one of the inner structure
strategies we're trying to execute automatically". Study the videos, back test
the model on Bitcoin (BTCUSD) and NASDAQ (NSDQ) with the desk mindset, and
compare the notes with the PDF from the chat history (Steve Mauro, MMM PDF).

| Video | Title / channel | Transcript |
|---|---|---|
| `-H7kyB-X5HM` | "How Market Maker Models Actually Work (In Depth Look at MMXMs)" - Steel NQ | `out/mm_model/transcript_-H7kyB-X5HM.txt` (49k chars) |
| `323k5b7Ivas` | "A Citadel Market Maker Explains How Markets Really Work" - Traders Reality | `out/mm_model/transcript_323k5b7Ivas.txt` (23k chars) |
| `B5B8I5HXQnY` | "Beat The Smart Money Market Maker Model \| BTMM + SMC" - ETM FX | `out/mm_model/transcript_B5B8I5HXQnY.txt` (17k chars) |

YouTube blocks the VM IP ("confirm you're not a bot"). The transcripts were
pulled from the phone IP (`youtube-transcript-api` in `~/pytools`) and copied
here. Timestamps in brackets are seconds from the video start.

## 2. What the videos teach

### 2.1 Steel NQ - MMXM anatomy

- A market maker model is a full cycle, not a signal: original consolidation
  (accumulation) -> manipulation (raid of sell-side liquidity) -> displacement
  leg -> low-risk fulfillment / reaccumulation -> first stage reaccumulation
  -> second stage ("speed and distance") -> smart money reversal (SMR) through
  an AMD (accumulation, manipulation, distribution) that confirms the swing
  point [t 71-180, 409-486].
- The AMD starts a delivery toward buy-side or sell-side liquidity. Price
  stays on one side of the curve by trapping the opposite side: to deliver up,
  it traps shorts and raids sell-side pools [t 188-207, 314-331].
- The curve flips only with an opposing AMD ("flip sides of the curve",
  "opposing AMD") [t 95, 252-288]. After the flip, the old delivery is undone
  or overlapped [t 1379-1445].
- A leg that is not "speed and distance" is usually only manipulation
  [t 410-413]. Targets are the original consolidation / opposing liquidity
  (relative equal highs or lows) and the inefficiencies (FVGs) left behind
  [t 117-137, 277-288].
- There is no entry trigger, stop, target distance or timeframe in the video.
  It is a map of the cycle, read on the chart by eye.

### 2.2 Traders Reality - market maker inventory (Bitcoin example)

- Explains the business: a market maker quotes both sides, sells into a rising
  price while building short inventory, then needs to buy back lower; "stopping
  volume" candles and "vector candles" mark where size traded; the "block
  trade principle" is that price returns to the block where the move started
  [t 363-518].
- Bitcoin example: anticipated a stop run above 66,427, then a drop to 65,633 /
  65,360 [t 406-452]. Also "take out the liquidity of Asia" [t 581].
- No rule set. It gives the reason WHY the wick above/below an obvious level
  is the footprint: inventory and stops. It supports the sweep logic, not the
  entry timing.

### 2.3 ETM FX - BTMM traps + SMC entries

- Trap = wick, expansion = body. Traps form at week, day and session open or
  close lines. Weekly cycle: trap Sunday-Tuesday (MAAW bearish, WVVM bullish),
  then a weekly purge and a run to the weekly high or low [t 3-76, 766-783].
- Intraday cycle: Asian session accumulation (it must consolidate: "if your
  Asian session is not consolidating then this cycle is not existent")
  [t 783-842] -> London manipulation (breakout traders are trapped) -> break
  of structure = taking the liquidity on the other side, "external to external
  change of character" [t 982-993] -> price comes back inside the range (RTO)
  -> enter at an unmitigated order block, breaker or FVG -> hold to the start
  of New York [t 883-962].
- A setup in the last 30 minutes of London or in New York "does not work";
  best time is the London session [t 964-977]. Chart example: 5m, bearish
  trend, purge above Asian high, break of a low, price back inside the range,
  entries at OB / breaker, 5:45 chart time, still 2 hours to New York open
  [t 1012-1137].
- No stop, target distance or fixed rule. Exit is time-based (New York open).

### 2.4 What "type 1" means here

None of the three videos uses the label "type 1". In this material the first
and basic MMXM reversal is the SMR after an AMD flip: **liquidity purge ->
break of structure -> return to a PD array (FVG / OB)**. That is the core we
coded as Model 1 (all day, rolling structure). Model 2 is the full ETM London
cycle (Asia range -> purge -> break -> RTO / OB -> exit at New York open).

## 3. From idea to mechanical rule

| Video idea | Mechanical rule (Model 1, 5m, weekdays) | What the rule loses |
|---|---|---|
| Liquidity purge / raid | wick above the latest intact swing high (pivot k=2), close back below it (short mirror for lows) | which pool matters (equal highs, HTF level, session extreme, weekly trap) |
| Displacement + break of structure | within 12 bars, a close below the latest intact swing low (MSS); variants add leg >= 1.0 or 2.0 x ATR(14) | "speed and distance" quality, internal vs external structure is only approximated by pivots |
| Return / RTO, PD array entry | `bos`: market at the MSS close; `fvg`: limit at the nearest FVG edge of the leg; `ob`: limit at the last opposite candle's edge; limit valid 12 bars | "validated / high-quality" OB or FVG (discretion), breaker, premium-discount, HTF bias |
| Risk | stop = sweep extreme + 10% of the sweep-to-structure leg (long mirror) | the videos give no stop |
| Target / exit | 1R or 2R fixed, else time exit after 24 bars (2h) | original consolidation target, opposing liquidity |
| Context | Model 2 only: Asia box 00:00-07:00 UTC, purge in London 07:00-12:30, exit 13:00 or 20:00 UTC | weekly cycle, 3-day cycle, HTF draw on liquidity |

Model 2 details: Asia box = high/low of 5m bars 00:00-07:00 UTC (at least 68
of 84 bars). Purge = bar trades above the Asia high and closes back below it
(variant "loose": any touch). Break = later close below the Asia low
(07:00-12:30 UTC). Entry `bos` = at that close; `rto` = limit at the Asia low
(first return inside the range). SL = purge extreme + 10% of the Asia range.
Exit at 13:00 UTC (NY open) or 20:00 UTC, optional 2R target. One trade per
symbol per UTC day, long mirror.

## 4. Data and method

- Data: E8 1m bars (`btmm_desk/data/1m_6m_BTCUSD.json`, `1m_6m_NSDQ.json`,
  2026-05-17..2026-12-23 UTC), resampled to 5m. Main window 2026-06-22..
  2026-12-22 (6 months). Split: train < 2026-10-01, test >= 2026-10-01. The
  full data window (2026-05-17..2026-12-23) is shown for the main variants.
- Costs: spread once per trade from entry: BTCUSD 20 pts (sensitivity 66.9
  pts), NSDQ 1.3 pts. USD per point per 1.00 lot: BTCUSD 1, NSDQ 5 (not
  needed for R). R = points / stop distance. Stop before target if a bar
  touches both. One trade per symbol at a time (Model 1).
- Script: `btmm_desk/scripts/mm_model_study.py` (runtime 7 s). Outputs:
  `out/mm_model/results_tables.md` (all blocks, months, full data, cost
  sensitivity, filter table, gross check, 54-combo grid, Model 2 blocks, lead
  check) and `out/mm_model/summary.json`.

## 5. Results

### 5.1 Model 1, main window, net of spread (entry x target)

| Entry | TP | Symbol | n | win | avgR | PF | train avgR | test avgR | short avgR | long avgR |
|---|---|---|---|---|---|---|---|---|---|---|
| bos | 1R | BTCUSD | 976 | 48.1% | -0.082 | 0.82 | -0.109 | -0.049 | -0.108 | -0.053 |
| bos | 1R | NSDQ | 666 | 47.1% | -0.060 | 0.86 | -0.010 | -0.128 | -0.041 | -0.079 |
| bos | 2R | BTCUSD | 941 | 41.1% | -0.088 | 0.83 | -0.100 | -0.073 | -0.088 | -0.087 |
| bos | 2R | NSDQ | 641 | 41.5% | -0.065 | 0.87 | -0.017 | -0.132 | -0.037 | -0.094 |
| fvg | 1R | BTCUSD | 454 | 49.6% | -0.111 | 0.78 | -0.092 | -0.136 | -0.108 | -0.115 |
| fvg | 1R | NSDQ | 278 | 54.0% | +0.024 | 1.05 | +0.040 | +0.001 | +0.137 | -0.104 |
| fvg | 2R | BTCUSD | 442 | 37.1% | -0.173 | 0.73 | -0.226 | -0.103 | -0.119 | -0.246 |
| fvg | 2R | NSDQ | 273 | 38.5% | -0.063 | 0.89 | +0.007 | -0.164 | -0.096 | -0.025 |
| ob | 1R | BTCUSD | 599 | 51.3% | -0.090 | 0.81 | -0.141 | -0.026 | -0.087 | -0.095 |
| ob | 1R | NSDQ | 437 | 53.5% | +0.015 | 1.03 | +0.077 | -0.069 | +0.101 | -0.075 |
| ob | 2R | BTCUSD | 572 | 39.0% | -0.114 | 0.81 | -0.146 | -0.076 | -0.097 | -0.137 |
| ob | 2R | NSDQ | 422 | 39.3% | -0.057 | 0.90 | +0.059 | -0.211 | +0.043 | -0.163 |

Average stop distance: BTCUSD 221-326 pts, NSDQ 65-98 pts. Avg result in
points at 20 pts / 1.3 pts spread is negative in every block (e.g. bos 2R:
BTCUSD -20.6 pts, NSDQ -4.9 pts).

Full data window (2026-05-17..2026-12-23), tp 2R: bos BTCUSD -0.068 /
NSDQ -0.052; fvg -0.147 / -0.027; ob -0.095 / -0.056. BTCUSD at spread
66.9 pts, tp 2R: bos -0.311, fvg -0.491, ob -0.458.

### 5.2 Model 1 filters (tp 2R, main window, net), n / avgR / PF

| Filter | bos BTCUSD | bos NSDQ | fvg BTCUSD | fvg NSDQ | ob BTCUSD | ob NSDQ |
|---|---|---|---|---|---|---|
| base (all day) | 941 / -0.088 / 0.83 | 641 / -0.065 / 0.87 | 442 / -0.173 / 0.73 | 273 / -0.063 / 0.89 | 572 / -0.114 / 0.81 | 422 / -0.057 / 0.90 |
| signal in London 07:00-12:30 | 200 / -0.103 / 0.81 | 144 / -0.099 / 0.82 | 86 / -0.222 / 0.68 | 68 / -0.057 / 0.91 | 113 / -0.059 / 0.91 | 99 / -0.042 / 0.93 |
| signal in NY AM 13:00-17:00 | 162 / -0.069 / 0.86 | 120 / -0.114 / 0.76 | 71 / -0.272 / 0.59 | 36 / +0.009 / 1.02 | 101 / -0.173 / 0.71 | 77 / -0.191 / 0.65 |
| sweep takes PDH/PDL | 240 / -0.021 / 0.95 | 224 / -0.151 / 0.71 | 109 / -0.076 / 0.87 | 86 / -0.409 / 0.44 | 137 / -0.111 / 0.79 | 133 / -0.119 / 0.81 |
| leg >= 1.0 ATR(14) | 932 / -0.086 / 0.83 | 629 / -0.074 / 0.85 | 437 / -0.160 / 0.75 | 270 / -0.064 / 0.89 | 566 / -0.113 / 0.81 | 414 / -0.064 / 0.89 |
| leg >= 2.0 ATR(14) | 619 / -0.085 / 0.82 | 389 / -0.095 / 0.79 | 309 / -0.187 / 0.69 | 169 / -0.050 / 0.91 | 356 / -0.055 / 0.90 | 235 / -0.062 / 0.88 |
| London + sweep takes PDH/PDL | 39 / -0.318 / 0.45 | 60 / -0.298 / 0.52 | 23 / -0.038 / 0.93 | 27 / -0.692 / 0.22 | 28 / -0.476 / 0.38 | 38 / -0.283 / 0.62 |
| London + leg >= 1.0 ATR | 200 / -0.103 / 0.81 | 143 / -0.107 / 0.80 | 86 / -0.222 / 0.68 | 68 / -0.057 / 0.91 | 113 / -0.059 / 0.91 | 98 / -0.062 / 0.90 |

Positive filter rows: 0 of 24 for BTCUSD, 1 of 24 for NSDQ (fvg, NY AM,
n=36, +0.009).

### 5.3 Gross (zero spread) check, base filters, main window

| Entry | TP | BTCUSD n / avgR / PF | NSDQ n / avgR / PF |
|---|---|---|---|
| bos | 1R | 976 / +0.012 / 1.03 | 666 / -0.040 / 0.91 |
| bos | 2R | 941 / +0.007 / 1.02 | 641 / -0.046 / 0.90 |
| fvg | 1R | 454 / +0.025 / 1.06 | 278 / +0.053 / 1.12 |
| fvg | 2R | 442 / -0.037 / 0.93 | 273 / -0.034 / 0.94 |
| ob | 1R | 599 / +0.057 / 1.14 | 437 / +0.046 / 1.11 |
| ob | 2R | 572 / +0.032 / 1.06 | 422 / -0.026 / 0.95 |

Without cost the pattern is near flat at 1R (+0.01 to +0.06R) and negative at
2R. The desk spread takes it below zero. The loss is not caused by the stop
placement alone: the raw edge is about zero before cost.

### 5.4 Parameter grid (entry x pivot k {2,3} x MSS window {6,12,18} x hold {12,24,48}, tp 2R, 54 combos)

- BTCUSD: 0 of 54 positive; avgR from -0.269 to -0.039 (median -0.117).
- NSDQ: 5 of 54 positive; avgR from -0.153 to +0.049 (median -0.056).
- Positive on both symbols: 0 of 54.

### 5.5 Model 2 (ETM London cycle: Asia range -> purge -> break -> entry)

The setup is too rare on 5m BTCUSD and NSDQ in the 6-month window: 3 to 5
trades per symbol in all 32 variants (strict/loose purge x bos/rto x 13:00 /
20:00 UTC exit x no target / 2R). BTCUSD all 4-5 trades fall in the train
half (none in the test half).

Example, strict purge, RTO entry, exit 13:00 UTC, no target:

- BTCUSD (n=4): 2026-09-16 long -0.23R (time), 09-24 short +0.14R (time),
  09-25 long -0.38R (time), 09-30 long +1.78R (time) -> avg +0.327R.
- NSDQ (n=3): 2026-07-30 long +0.38R, 10-27 long +0.04R, 12-14 short -0.14R
  -> avg +0.097R.

No conclusion is possible from 3-5 trades. The condition "purge one side of
the Asia range and close beyond the other side inside London" almost never
occurs in the same 5.5 hours on these two symbols.

### 5.6 One surviving slice (post-hoc, weak lead only)

Only slice with positive results in both halves and in the full window: NSDQ
shorts only, FVG entry, 1R target (n=156, main window):

| Test | n | win | avgR | PF | train avgR | test avgR |
|---|---|---|---|---|---|---|
| base (spread 1.3) | 156 | 55.1% | +0.083 | 1.20 | +0.111 | +0.049 |
| full data window | 181 | 54.1% | +0.067 | 1.16 | +0.079 | +0.049 |
| cost x2 (spread 2.6) | 156 | 54.5% | +0.051 | 1.12 | +0.076 | +0.022 |
| hold 12 | 157 | 58.6% | +0.113 | 1.32 | +0.120 | +0.104 |
| hold 48 | 154 | 56.5% | +0.085 | 1.19 | +0.102 | +0.065 |
| pivot k=3 | 105 | 52.4% | +0.019 | 1.04 | -0.089 | +0.175 |
| tp 1.5R | 155 | 42.6% | -0.039 | 0.93 | +0.047 | -0.141 |
| tp 2R | 155 | 35.5% | -0.107 | 0.82 | +0.036 | -0.276 |

Months: Jun n=5 -0.63, Jul n=30 +0.03, Aug n=29 +0.14, Sep n=21 +0.37,
Oct n=28 +0.06, Nov n=21 -0.00, Dec n=22 +0.08. On the same rule BTCUSD
shorts are negative (-0.103R, n=277), NSDQ longs negative (-0.104R, n=130),
and pivot k=3 gives -0.089R in train while k=2 gives +0.175R in test. This is
one of dozens of tested slices (symbol x side x entry x target chosen after
the fact). Treat it as a weak lead for a paper log, not as an edge.

## 6. Comparison with the Steve Mauro MMM PDF notes

PDF notes in `btmm_desk/out/gemini_brief_adr_peaks.md` section 1 (from
"MMM -Steve mauro.pdf").

| Idea | PDF (Steve Mauro) | Videos (Steel NQ / ETM FX) | Match |
|---|---|---|---|
| Cycle | Intraday cycle = 3-day cycle on a smaller scale: accumulation -> manipulation -> distribution; peak formation high/low; NYC reversal | Asia accumulation -> London manipulation/purge -> NY distribution (ETM); AMD -> SMR -> flip of the curve (Steel) | Same skeleton |
| Liquidity raid | "3 swipes out of the box", stop hunt, half Batman, 33 Trade, M/W second leg; yesterday's high/low and ADR targets | Liquidity purge, stop run, trap wick vs expansion body, external-to-external change of character | Same idea |
| Levels | ADR High/Low (2-week), Peak Formation High/Low, Levels I-III (~75 pips each), day open, quarter levels | HTF PD arrays (OB, breaker, FVG), original consolidation, equal highs/lows, premium/discount | Different tools, same purpose (where price should react) |
| Time | best hours 1-5 AM ET and 8-11 AM ET, 30-90 min sideways consolidation, NYC reversal | London purge, hold to NY open; entries late in London or in NY fail | Overlap in the NY open window |
| Entry trigger | reversal candles, TDI, EMA 50/200, straightaway, pin/spike, M/W, box swipe | break of structure + return inside the range, unmitigated OB / breaker / FVG, displacement leg | Little overlap: PDF uses indicators + fixed levels, videos pure structure |
| Risk | small fixed stops (+10-15 pips, 5 pips slippage) | none given | Not comparable |
| Target | Levels I-III, ~75 pips to EOD consolidation, ADR | opposing liquidity / original consolidation, or time exit at NY open | Similar: opposing pool, then time |

What the desk already tested from the PDF: C1-C3 ADR tests and PDF entry
patterns P1-P8 on clean rolled-up days are mostly negative (clean rerun: C3
1x ADR rejection n=195, -6.50 pips, PF 0.64; P4 the only flat pattern at
+0.26 pips; see `out/clean_rerun/old_vs_clean.md` and `btmm_desk/README.md`
2026-12-22). The videos and the PDF tell the same accumulation-manipulation-
distribution story; the mechanical versions of both fail on the desk data.

Not tested (no rule exists in the material): the PDF's TDI / EMA 50/200
filters on the sweep, ADR levels as sweep targets, the weekly trap (ETM),
the 3-day cycle, and "quality" grading of OB/FVG.

## 7. Verdict

1. The MMXM "type 1" core (liquidity sweep -> break of structure -> FVG/OB
   entry) has **no edge** on BTCUSD and NSDQ in 6 months at desk costs. Without
   cost it is about flat at 1R (+0.01 to +0.06R) and negative at 2R; the
   spread turns it into -0.06 to -0.17R per trade. BTCUSD loses in all 54
   parameter combos; NSDQ in 49 of 54.
2. Filters from the videos (London / NY AM signal window, sweep of previous
   day high or low, leg >= 1 or 2 ATR, combinations) do not fix it: 1 of 48
   filter rows is positive (+0.009R, n=36).
3. ETM's full London cycle (Asia range -> purge -> break -> RTO/OB) is too
   rare here (3-5 trades per symbol in 6 months) to back test.
4. One post-hoc slice (NSDQ shorts, FVG, 1R) is positive (+0.083R, n=156;
   test +0.049) but fails with pivot k=3 or 1.5R / 2R targets. Weak lead only.
5. **No bot was built or changed. No order was placed. The asiatyp demo bot
   and the manual BTCUSD positions are untouched.**
6. What the study adds to the desk mindset: the trap/sweep concept we trade in
   the Asia report (step 2) is the same story as the MMXM material. The hard
   part is not the idea; it is that the mechanical trigger ("close below the
   last swing low, enter on the FVG") is common, has no displacement or
   context filter that we could define without hindsight, and dies on cost.
   If we want to pursue it: log sweep + MSS + FVG signals on paper (no
   orders) with the Asia/London boxes and the PDF time windows, and judge
   after 50+ signals; or combine the sweep with ADR levels (not tested).

## 8. Limits

- Pivot k=2, the 12-bar MSS window, the 10% leg buffer for the stop, the
  12-bar limit expiry, 24-bar hold, the Asia 68-bar minimum and the 10%
  Asia-range buffer are desk choices. The videos give none of them.
- "Validated / high quality" OB or FVG, HTF premium-discount, weekly and
  3-day cycles, opposing liquidity targets, breaker and 5m-vs-1m entry
  timing were not coded.
- 1m data rolled to 5m; spread fixed (no widening at news), no commission or
  swap, stop first if a bar touches both. NSDQ has a daily break gap. E8
  1m data ends 2026-12-23 05:22 UTC.
- Six months is short; post-hoc slices (shorts only, one symbol) are data
  mining. Simulated past results do not promise future profit.

## 9. Files

- `btmm_desk/scripts/mm_model_study.py` - the whole study (Models 1 and 2,
  filters, grid, lead check).
- `btmm_desk/out/mm_model/report.md` - this report.
- `btmm_desk/out/mm_model/results_tables.md` - full tables.
- `btmm_desk/out/mm_model/summary.json` - numbers.
- `btmm_desk/out/mm_model/transcript_-H7kyB-X5HM.txt`,
  `transcript_323k5b7Ivas.txt`, `transcript_B5B8I5HXQnY.txt` - transcripts.

Not financial advice.
