VERDICT: CAUTION
CONTEXT: The 4-month backtest reveals that raw level fading (M1/M5) is unprofitable, while stop-hunt confirmation (M3) and session/3DC filtering (M4) approach break-even or slight profitability at TP100. However, most configurations remain negative expectancy after costs and constraints.
AGAINST:
- Low win rates (9%-32%) require 100+ pips TP to overcome 27-pip fixed stops, making results highly sensitive to target selection.
- Heavy losses on crypto/indices (BTCUSD, Nikkei) drag down overall portfolio performance.
- M2 alert rule creates massive overtrading (n=1176) with catastrophic drawdowns.
- Intrabar assumption (SL hit first if both barriers touched) biases results toward maximum pain.
- Small sample sizes in filtered subsets (e.g., M4 n=70) risk curve-fitting over 18 weeks.
NUMBERS CHECK: ok
WHAT CHANGES MY MIND: 
1. Out-of-sample forward testing proving the M4 TP100 PF (1.26 with cap) holds across a different 6-month regime.
2. Removal of toxic assets (BTC/Nikkei) turning M3/M4 into robust positive expectancy.
