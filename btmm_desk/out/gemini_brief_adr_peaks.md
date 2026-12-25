# Brief: 3x ADR + Peak Formation tracking service (plan review + ideas)

Date: 2026-12-22. Desk: one-person BTMM desk (research, no live trading).

## 1. What the source PDF says (MMM Notes, Steve Mauro)

- **ADR High and Low:** ADR is the average daily range of the last 2 weeks. The
  ADR high/low targets help find areas where reversals are likely. "The real
  strengths of the ADR occurs when its values coincide with other indicators
  being used. These would particularly include the pivot point or with a 50 or
  200 moving average."
- **Desk fixed rule (already used all day):** ADR(14) = mean range (high-low)
  of the last 14 completed daily candles. 1x band = day open +/- 1x ADR(14).
  3x ADR upper/lower target = day open +/- 3x ADR(14). Day open is the only
  reference price. Note: the PDF text does not say "3x ADR"; it uses the ADR
  high/low (2-week average) and a 3-level cycle.
- **3-day cycle (counting the levels):**
  1. **Peak Formation High:** the highest formation on the chart; price pulls
     away quickly and forms out the M.
  2. **Level I + consolidation:** after falling from the M; stop hunts up and
     down, then drop again.
  3. **Level II + consolidation:** price drops to Level II, consolidates, then
     drops to Level III.
  4. **Level III:** choppy, wide range, often a head-and-shoulders (an M/W
     variant); "buy or sell on the 2nd shoulder". Reversal is imminent.
  5. **Peak Formation Low:** after Level III a new PFL is defined; the cycle
     starts again. This is a buy area even though everything looks bearish.
- **Intraday cycle:** "The pattern is identical to the 3 day cycle" (three
  levels with consolidations between them; 20-30 pip swings in consolidation).
- **Practical facts stated:** Level I and Level II average about 75 pips from
  peak formation high/low to consolidation at the end of the day; "all 3
  levels do not necessarily present every day"; add 10-15 pips for stops and
  targets; allow 5 pips spread/slippage.
- **Rules stated:** only take trades at peak formation highs/lows on the
  intraday cycle; stronger if it lines up with a 3-day cycle peak formation.
  Trade on closed candles only, with multiple confirmations. Best hours 1-5
  AM ET and 8-11 AM ET. No setup = no trade.
- **Confluence checklist:** small Asian range, correct level count, 3 swipes
  out of the box, significant pivot near price, 30-90 min sideways after the
  1st strike, "has the ADR been hit?", yesterday's high/low worked, M or W,
  half Batman, straightaway, TDI, EMA 50/200, reversal candles.
- **NYC reversal:** first 3 hours of NY session (from 8 AM ET); price at Level
  III; HOD/LOD already formed; price has met or exceeded ADR; price away from
  EMAs; candlestick reversal pattern; RSI/TDI confirm; target EMA50 or mid
  range; 40-50 pips or less.
- **33 Trade:** a 3-level rise over 3 days plus a Level III rise on the
  intraday chart = strong sell signal (mirror for buys).

## 2. What the desk already has

- Data on disk: E8 6-month 5m candles for NSDQ and 8 other watchlist symbols
  (nsdq_5m_6m.json, 5m6m_<SYM>.json); 4 months of 15m + daily for 9 pairs
  (e8_watchlist.json); NSDQ 5m for 20 weeks.
- Fixed desk rules: 15m charts; London/NY windows; SL 27 pips, TP 50/100; max
  3 trades/day; 3DC Day 1/2/3 classifier by body closes (causal).
- Live alert plumbing: a Cloudflare Worker checks E8 prices every 2 minutes
  (weekly high/low touches, 12 pairs) and a Termux service on the phone shows
  notifications.
- Backtest results already known (4 months, 9 pairs, 15m, SL-first, 2 pips
  cost, fixed UTC sessions):
  - C1 1x ADR first touch fade: n=500, TP50 avg -3.32, TP100 avg -1.72. Lost.
  - **C2 3x ADR first touch fade: n=29 only. TP100 avg +7.02 pips, PF 1.42,
    +203.6 pts; HIGH side (sells) n=12 avg +38.61, LOW side (buys) n=17 avg
    -15.28. TP50 avg +0.80. With SL40/TP100: avg -1.05; SL40/TP150: +3.56.**
  - C3 1x ADR poke-and-close-back rejection: n=469, TP100 avg +7.34, PF 1.48
    (the best plain model so far).
  - PDF entry patterns P1-P8 (pin/stop-hunt, M/W 2nd leg, 33 trade,
    straightaway, EMA200 M/W, 5/13 cross, shark fin, NYC reversal) tested by
    simple rules: all negative except straightaway ~flat.
  - ADR + 3DC + Quarters filters gave small positive subsets (best n=46,
    +0.86R net, PF 3.36) but small samples.
- Peak Formation High/Low and the full Level I-III count have NOT been
  measured yet. 3x ADR has only the 29-trade test above.

## 3. Proposed new service: "ADR & Peak Formation tracker" (measure first)

Idea: a new tracking service (same pattern as the alert Worker: cloud job +
state + web page + phone notification) that records, for each selected pair:

1. Daily ADR ladder at day open: day open, ADR(14), bands at 1x, 2x, 3x ADR
   up and down; running high/low; distance to each band; time each band is
   first touched (and if not touched by day end).
2. 3-day cycle state: current phase (Peak Formation High, Level I, II, III,
   Peak Formation Low), the peak/trough price and time, consolidation zones,
   run length (days), legs from the peak.
3. Intraday cycle count inside the day: Level I / II / III pushes with times
   and prices; M/W or head-and-shoulders candidate at Level III.
4. Event log: every band touch (1x/2x/3x), every peak formation mark, every
   Level III chop, with time, price, and what happened next (Mfe/Mae over 1h,
   2h, rest of day; next level reached; reversal).
5. Page + phone alerts: "3x ADR hit", "price at Level III + ADR hit", "new
   Peak Formation High/Low candidate", "Level I reached". Reuse the existing
   Worker + Termux alert client.
6. Weekly report: how often 3x ADR is hit (by pair, by weekday, by session);
   what price does after 3x ADR (reversal rate, average bounce, time of day);
   peak formation stats (days from peak to Level III, average pips, how often
   Level III is followed by a reversal); confluence hit rates.
7. Forward log: paper-mark every tracker event live, then score it after N
   days. No orders; research only.

## 4. Open questions for Gemini

1. How do we define Peak Formation High/Low and Levels I-III as objective,
   causal rules on 15m/1H/4H candles (no hindsight), so a tracker can mark
   them automatically? Give a concrete minimal rule set and what to leave for
   human review.
2. Is the proposed tracker the right scope? What would you cut or add so it
   answers the real question ("does 3x ADR + peak formation give a tradable
   edge?") fastest?
3. Which measurements/backtests on the 6-month data should run first, with
   what sample-size and out-of-sample bar?
4. Red-team: top 3-5 ways this plan fails or fools us (look-ahead, labels,
   small n, etc.).
5. Next-level ideas: 3 additions that add real value, and 3 that are fluff
   and should be skipped.
