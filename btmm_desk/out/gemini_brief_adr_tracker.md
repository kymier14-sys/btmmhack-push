# Gemini brief: ADR + Peak Formation tracker (built 2026-12-22) and 6-month study

Role: red-team review of the built tracker and its historical study. Advisory only. No orders.

## What was built
- Module `alerts/adr_tracker.mjs` inside the existing Cloudflare Worker `btmmhack-alerts` (cron every 2 min). Reuses the weekly 1m pull; adds one 40-day 15m pull + today's 1m pull once per day per selected pair (~24 extra E8 calls/day for 12 pairs). Same KV state key, no extra KV writes.
- Page: https://btmmhack-alerts.btmmhack.workers.dev/tracker (JSON: /api/tracker). Phone: Termux client polls /api/status and now renders tracker alerts from a.title/a.body; ntfy push still fails often with HTTP 429 (rate limit), alerts are saved with pushed:false.
- Live now: 12 pairs (GBPAUD, GBPCAD, GBPCHF, GBPJPY, GBPNZD, GBPUSD, DAX, DOW, NSDQ, SP, WTI, BTCUSD), tracker version 3, 0 pair errors. Boot baseline at 14:23 UTC: 5 boot touches (today's existing touches, boot:true, no push). Live cycle events start after boot.
- Paper outcomes: MFE/MAE in ADR units after entry, in fade/cycle direction, at 1h, 2h, EOD, 1d, 3d; plus back-to-open and EOD-close-inside-band for ADR touches. No stops, no costs, no orders. A horizon average uses only events where that horizon has ended (`done1h/done2h/doneEod/doneD1/doneD3`); before that the values are running partials and are hidden from stats.

## Rules (all causal, closed candles only)
- Day = UTC day rolled up from E8 15m; complete = first bar 00:00 UTC, bars >= 60% of median, ended. ADR(14) = mean high-low of previous 14 complete days. E8 D candles are not used (they are incomplete).
- Ladder: day open +/- 0.5, 1, 1.5, 2, 2.5, 3.0 x ADR(14). First 1m touch per band side; touch price = close of touch 1m bar; entryTs = touch bar close. Push alerts only for 1x, 2x, 3x hits.
- Peak Formation High (PFH): a 5-day high made within the last 2 UTC days, then a closed 15m candle closes >= 0.35 x ADR(14) below that high AND below EMA50(15m). PFL is the mirror.
- Levels I / II / III: from confirmed peak, price travels 0.5 / 1.0 / 1.5 x ADR(at peak) in cycle direction. A new 5-day extreme in the cycle direction replaces the peak and resets levels.
- Opposite cycle flip: requires the current cycle to have reached Level III first, plus the fresh opposite 5-day extreme, 0.35 x ADR close beyond it, and EMA50(15m) side.
- Level III + ADR event: 3-day cycle has reached Level III AND the day first touches a 1.5x ADR band while at Level III (one per day/pair). Paper direction = fade at the touch side.
- M/W and H&S remain human review; page only marks `chopCandidate` if after a >=1.5x touch the last four 15m bars stay within 0.35 x ADR.

## Why the rules changed during build (key finding)
The first draft (5-day extreme + 0.35x ADR close + EMA50, any flip) gave 8,594 PFH/PFL peaks over 1,341 symbol-days (about 6.4 peaks per symbol-day; median cycle length ~0.08 day ≈ 2 hours). Not a 3-day cycle. Adding the freshness limit (5-day extreme within last 2 days) alone cut it to 1,575 peaks (still median cycle ~0.09 day / ~2 hours). Adding "opposite flip only after Level III" cut it to 260 peaks (about 29 per symbol over 6 months), median cycle length 5.76 calendar days, median peak -> Level III 3.68 calendar days, median Level III -> opposite peak 0.75 day.

## 6-month study (`btmm_desk/out/adr_peak_study.md`, `scripts/adr_peak_study.mjs`)
- Data: E8 5m candles, 9 symbols, 1,341 evaluated symbol-days (2026-06..2026-12-21). 15m bars built from 5m; band touches scanned on 5m; cycle state at a touch uses the last CLOSED 15m bar before the touch's 15m bucket. Same rules as live v3.
- Cross-check: 1,341 evaluated days and 13 3x ADR touches (2 UP / 11 DOWN) match the earlier 5m ladder study exactly.
- Ladder touches: 0.5x 1,083; 1x 352; 1.5x 100; 2x 41; 2.5x 20; 3x 13 (0.97% of symbol-days).
- Cycles: 260 peaks (129 PFH, 131 PFL); 254 reached Level III (closed cycles: median 3.68 days peak->L3; median 5.76 days peak-to-peak). By construction an opposite flip needs L3 first, so "L3 reversed" is not an independent measurement.
- Day-level confluence: 100 of 1,341 days (7.5%) had any >=1.5x touch. 48 of those 100 days (48%) had Level III already reached before the first >=1.5x touch; 46 aligned with cycle direction. 3x touches with L3 reached: 6 of 13.
- Cycle phase at first >=1.5x touch: PEAK 35, LEVEL_1 7, LEVEL_2 10, LEVEL_3 48 days.
- Asian range filter (00:00-07:00 UTC range / ADR): mean 0.687 on >=1.5x touch days vs 0.419 on other days; top quartile had >=1.5x touch on 16.1% of days vs 2.4% in bottom quartile. 3x days: 7 of 13 in top quartile.
- Time: 129 of 174 >=1.5x touches and 4 of 13 3x touches in New York session (sessionOf: Asia/Other, London, New York); peak confirmations spread across hours.
- Median peak->L3 by pair ranges 0.86d (GBPJPY) to 3.34d (GBPCHF); cycle length 3.58d (GBPJPY) to 8.58d (GBPCHF).

## Questions for Gemini
1. Are the two added limits (freshness 2 days + opposite flip only after Level III) a reasonable causal fix, or do they bake in hindsight/overfit the rule so that statistics become tautological? Any better causal alternative that keeps a "3-day cycle" meaningful without constant flipping?
2. Is the Level III + ADR event useful as defined (48 of 1,341 days; 48% of >=1.5x days)? What should the forward log measure to tell whether confluence adds value over plain 1.5x/3x touches?
3. Do you see any look-ahead or scoring bug in the described study or outcome horizon design (running partials vs done flags)?
4. What are the top 2-3 things to watch in the first 4-6 weeks of the live forward log (no execution, no orders)? Any hard stop rule for dropping the tracker/rule if the log is noise?
5. Do not propose live trading, execution logic, or new risk. Short, direct answers with numbers where possible.
