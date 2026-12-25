### 1. Objective, Causal Definitions for Peak Formations & Levels (15m/1H)

*   **Peak Formation High (PFH):** The highest high of a 3-to-5-day rolling window where price subsequently breaks a local 15m swing low (breaks market structure / BOS) by at least 15 pips or 0.5x ADR, establishing a confirmed trend shift.
*   **Peak Formation Low (PFL):** Mirror of PFH—the lowest low followed by an upward break of a local 15m swing high.
*   **Level I:** The initial impulse move away from the PF (first 30-50% of total directional swing) followed by a 30-90 minute sideways consolidation or shallow retracement (holding above/below the 50 EMA).
*   **Level II:** The second extension leg (typically another 50-75 pips), mirroring Level I's distance, ending in a tighter consolidation or "half-Batman" base.
*   **Level III:** The final exhaustion push into the 3x ADR band (or session extreme). Identified by: (a) wide-range or choppy candles, (b) second shoulder / M-W variant on 15m, (c) RSI/TDI divergence or "shark fin" (RSI > 80 or < 20 crossing back).
*   **Leave for human review:** Subjective "sweep count out of the box" nuance and exact aesthetic quality of M/W formations; code can flag the *zones* and *prices*, human validates the visual pattern on the web UI.

### 2. Tracker Scope: Cuts and Additions

*   **Cut:** Complex H&S pattern recognition algorithms and full multi-indicator confluence checklists in V1. They add code bloat and overfit.
*   **Add:** **Path-to-Extreme logging.** For every day, log the exact sequence of events (e.g., *1x ADR touched at 04:00 -> Level II reached at 07:30 -> 3x ADR hit at 10:15*). This reveals the temporal anatomy of the daily cycle.
*   **Verdict:** Scope is correct. Build *only* the tracker/logger + Telegram/Termux alerts. No live execution logic yet.

### 3. Immediate 6-Month Backtests & Sample-Size Bars

*   **Run 1 (Baseline Filter):** Measure 3x ADR touch frequency across the 9 pairs over 6 months ($n \ge 150$ total touches). Measure MFE/MAE at 30m, 1h, 4h, and End-of-Day post-touch.
*   **Run 2 (Level Confluence):** Filter 3x ADR touches that *also* coincide with Level III (as defined above). Target minimum $n = 50$ trades.
*   **Sample-Size / OOS Bar:** Do not trade live until $n \ge 30$ per pair with a Profit Factor $\ge 1.4$ and Max Drawdown $\le 10R$ on walk-forward testing (train on months 1–4, test strictly on months 5–6).

### 5. Next-Level Ideas: Value vs. Fluff

**Add (High Value):**
1.  **Time-of-Day Heatmaps:** Matrix showing exact UTC hours when 3x ADR and Level III coincide with highest reversal success rates (filters out dead-zone noise).
2.  **Adverse Excursion (MAE) Stop Optimizer:** Automated scan of the 6-month data to find the optimal dynamic stop loss (e.g., just above the 3x ADR high + 5 pip buffer) instead of a fixed 27 pip stop.
3.  **Session Extremes Delta:** Track the distance (in pips) between the 3x ADR theoretical band and the actual Daily High/Low. Measures how often price overshoots or falls short of the mathematical 3x ADR.

**Skip / Fluff (Reject):**
1.  Machine learning / random forest models to predict Peak Formations (overfits noise).
2.  Multi-timeframe correlation matrices with crypto/forex (spurious correlation for a single desk).
3.  Automated sentiment/news integration (irrelevant to pure BTMM mechanical price action).
