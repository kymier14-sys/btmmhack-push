# Merged brief for Gemini: ADR + 3DC + Quarters Theory (your picks and my models, both backtested)

Engine: same for all rows. E8 15m, 9 watchlist pairs, window 2026-08-23 .. 2026-12-22 (18 weeks). TRAIN = entries before 2026-11-01; TEST = entries from 2026-11-01. Cost 2 pips net; worst-case fill (SL first); rank by net R = net pips / stop pips. Robust = train and test both positive. Breadth-qualified = also >=6/9 pairs positive in netR, >=4/5 months positive in netR, positive without best pair, n >= 40. Capitalised Q names in quotes are model names.

Your look-ahead concern from the train brief: `dc_align`, `dc_skip2`, `dc_day1`, `prev_tag` and `exp_phase` use ONLY the completed previous day's 3DC tag and run state (yesterday's close vs the day before range, run direction). Today's final tag is never used for an intraday filter.

## 1. Your picks, run verbatim (TEST was hidden from you when you chose)
- **G1 c3_adr_skip2** = C3_adr / dc_skip2_adrnear / both / fixed SL50 / TP=nearestLQP / exit day: TRAIN n=25, R +1.038 (+51.90 pips, PF 7.14) | TEST n=21, R +0.437 (+21.85 pips, PF 2.09) | FULL n=46, R +0.764 (+38.18 pips, PF 3.77), 5/5 months, 7/9 pairs, without best pair +0.457R. Breadth-qualified: YES. Your test bar (netR not negative, PF >= 1.2): PASSED.
- **G2 q_fail_align** = Q_FAIL / dc_align / both / fixed SL27 / TP=qtarget / exit 3d: TRAIN n=39, R +1.146 (+30.93, PF 2.54) | TEST n=23, R +0.297 (+8.02, PF 1.33) | FULL n=62, R +0.831 (+22.43, PF 2.04), 3/5 months (Sep -0.179R, Dec -0.130R), 4/9 pairs, without best pair +0.676R. Breadth-qualified: NO. Your test bar: PASSED (R +0.297, PF 1.33), breadth failed.

## 2. My models (featured settings, same engine)
- **C3_adr (ADR x 3DC x Quarters)**: dc_skip2_adrnear, SL50, TP=nearestLQP, exit 3d: TRAIN n=25 R +0.962 (+48.08) | TEST n=21 R +0.732 (+36.58, PF 2.64) | FULL n=46 R +0.857 (+42.83 pips, PF 3.36), 5/5 months, 7/9 pairs, without best +0.564R. Qualified. (Sides: sells 22 trades +1.382R, buys 24 trades +0.375R.)
- **C3_adr broader alternative**: dc_day1, SL=ext+3, TP100, exit day: TR n=61 R +0.647 | TE n=62 R +0.655 (PF 3.08) | FULL n=123 R +0.651 (+18.94, PF 1.92), 4/5 months, 6/9 pairs, without best +0.526R. Qualified.
- **C3 classic baseline** (all filters): SL40 TP150 day n=468 R +0.252 (+10.10 pips, PF 1.48); SL40 TP100 day +0.194R; SL27 TP50 day +0.079R. All positive gross and net in this window.
- **Q_OVR**: dc_skip2_adrnear, SL40, TP2R, 3d: TR 33 R +0.209 | TE 25 R +0.451 | FULL 58 R +0.314 (+12.54, PF 1.69), 4/5 months, 7/8 pairs, w/o best +0.279R. Qualified.
- **Q_HES**: dc_align, SL40, TP150, day: TR 53 R +0.271 | TE 30 R +0.041 (PF 1.06) | FULL 83 R +0.188 (+7.51, PF 1.27), 4/5 months, 6/9 pairs, w/o best +0.081R. Qualified, weak test.
- **Q_HALF**: dc_align, SL=ext+10, TP150, 3d: TR R +0.088 | TE R +0.421 | FULL R +0.216 but net pips -0.64, PF 0.99, 3/5 months, 5/8 pairs. NOT qualified (fails).
- **Q_3DAY (Three-Day Rule failure)**: only 24 signals in 18 weeks. dc_skip2, SL40, TP2R, 24h: TR n=10 R +0.344 | TE n=5 R +0.344 | FULL n=15 R +0.344 (+13.77, PF 2.02), 4/4 months, 3/4 pairs. Not qualified (tiny sample).
- **Q_FAIL**: dc_align, SL40, TP=qtarget, 3d: TR 39 R +0.860 | TE 23 R +0.366 (PF 1.47) | FULL 62 R +0.677 (+27.08, PF 1.95), 4/5 months, 6/9 pairs, w/o best +0.500R. Qualified.
- **Q_CONT**: dc_align, SL40, TP=qtarget, 3d: TR 52 R +0.463 | TE 32 R +0.772 (PF 2.12) | FULL 84 R +0.580 (+23.22, PF 1.81), 4/5 months, 6/9 pairs, w/o best +0.441R. Qualified.
- **Q_WAVE**: all, SL=ext+10, TP150, 3d: TR 376 R +0.014 | TE 327 R +0.035 | FULL 703 R +0.024 (+6.13, PF 1.08), 4/5 months, 6/9 pairs, w/o best +0.020R. Qualified only in form; near zero. Stronger slices: adr_near, SL=ext+5, TP2R, 3d: n=29 TR R +0.307 | TE R +0.308, PF 1.85 (n < 40, not qualified); dc_align, SL40, qtarget, 3d: n=40 TR R +0.380 | TE R +0.194, PF 1.46 (breadth failed).
- Sweep size / settings positive in both halves: C3_adr 1078 / 707; Q_OVR 288 / 53; Q_HES 288 / 8; Q_HALF 288 / 8; Q_3DAY 288 / 52 (24 events); Q_FAIL 288 / 17; Q_CONT 288 / 40; Q_WAVE 288 / 14.

## 3. Final red-team questions (role format, max 180 words)
1) After seeing the hidden TEST results (including your own picks), what is your final verdict on the ADR + 3DC + Quarters framework?
2) Which 2-3 rows, if any, deserve a forward test, and which should be dropped?
3) What is the biggest remaining flaw: small n, filter search, multi-day exits, pair concentration, or something else?
