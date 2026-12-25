VERDICT: CAUTION

CONTEXT: The proposed ADR & Peak Formation tracker measures critical structural elements, but building an automated tracker before defining rigorous, non-hindsight causal rules for levels and peaks risks automating noise and curve-fitting subjective chart patterns.

Causal Rule Set (Peak Formation + Levels):
- Peak Formation High (PFH): Highest 1H/4H high of the last 3-5 days preceded and followed by a break of the 15m/1H EMA50. 
- Level I, II, III: Measured from PFH/PFL. Level I = initial impulse and consolidation (approx 50-75 pips); Level II = second push and consolidation; Level III = final exhaustion push into 3x ADR band or session extreme.
- Human Review: Leave the M/W formation recognition and TDI hook confirmation to human desk review; automate only the price/distance math and swing counts.

First 3 Measurements to Run:
1. 3x ADR Touch Distribution: Frequency of 3x ADR touches by symbol, session, and day of week across the 6-month E8 5m/15m data.
2. Level III Confluence: Measure how often Level III price action coincides with 3x ADR touches vs. 1x/2x bands.
3. MFE/MAE Post-Touch: Maximum Favorable / Adverse Excursion at 1h, 2h, and end-of-day following any 3x ADR touch (using existing C2/C3 backtest engine).

Top Risks (Red Team):
1. Look-ahead bias in swing high/low identification (using future candles to label past peaks).
2. Small sample size on extreme events (e.g., 3x ADR touches with n=29 previously).
3. Over-parameterizing subjective BTMM visual definitions into rigid code, capturing false breakouts.

3 Next-Level Additions (Worth It):
1. Automated session range (Asian box) sizing to filter low-volatility days.
2. Time-of-day heatmaps for 3x ADR touches to isolate London/NY windows.
3. Forward-logging execution states without code modification to test human reaction time.

3 Fluff Additions (Skip):
1. Automated M/W pattern image recognition (too subjective for initial scripts).
2. Complex multi-indicator TDI slope scoring.
3. Multi-symbol correlation matrices for minor pairs.

NUMBERS CHECK: ok
