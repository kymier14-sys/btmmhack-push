# Profit comparison - NSDQ box rules and watchlist symbols (6 months, 22 Jun - 22 Dec 2026)

All numbers use the same 6-month window (2026-06-22 00:00 .. 2026-12-22 00:00 UTC), same split (train before 2026-10-01, test from 2026-10-01), same cost (2% of the round step R per trade, NSDQ 2 pts), stop-first fill, exit at box close, one trade per box.

Profit is shown in native units (pts / pips / USD), in **R** (risk units: 1R = one stop loss) and in **USD if every trade risks $100** (1R = $100). This makes symbols with different point sizes comparable.

Research only. Not financial advice. No orders are placed by the desk.

## 1. NSDQ: old rule vs whole-100 box rule (same 6 months, SL 80 / TP 20 / cost 2)

| Rule version | Trades | Win % | Avg pts | Total pts | Total R | Profit if $100 risked | PF | Train avg pts | Test avg pts | TP / SL / box |
|---|---|---|---|---|---|---|---|---|---|---|
| Old rule: actual box High/Low, edge within 10 pts of a whole 100 | 95 | 82.1 | +4.83 | +458.6 | +5.73 | +$573 | 1.49 | +5.48 | +4.19 | 77 / 8 / 10 |
| New rule: whole-100 box, low rounded down to 100, high rounded up to 100 | 245 | 73.5 | -4.51 | -1106.1 | -13.83 | -$1,383 | 0.74 | -1.39 | -7.37 | 179 / 46 / 20 |
| Whole-100 levels the range traded through: ceil(low) to floor(high) | 287 | 75.6 | -5.12 | -1469.3 | -18.37 | -$1,837 | 0.73 | -6.29 | -4.12 | 217 / 63 / 7 |
| Whole-100 box: nearest whole 100 to low / high | 403 | 74.2 | -3.80 | -1531.1 | -19.14 | -$1,914 | 0.78 | -1.57 | -6.35 | 297 / 71 / 35 |
| 100-bins touched: floor(low) to floor(high) | 459 | 73.4 | -4.74 | -2174.2 | -27.18 | -$2,718 | 0.74 | -5.59 | -3.67 | 335 / 84 / 40 |
| Old box, no round filter | 441 | 69.4 | -6.14 | -2707.4 | -33.84 | -$3,384 | 0.67 | -6.89 | -5.25 | 303 / 78 / 60 |

- Old rule: 95 trades, 82.1% win, +4.83 pts/trade, total +458.6 pts = +5.73R = +$573 if $100 risked per trade. Train +5.48 pts/trade, test +4.19 pts/trade, max losing streak 4.
- New whole-100 box rule: 245 trades, 73.5% win, -4.51 pts/trade, total -1106.1 pts = -13.83R = -$1,383. The swing from the old rule to the new rule is 1,564.7 pts over the same 6 months.

## 2. Featured old rule on all 9 watchlist symbols (same 6 months)

Rule: 90-min UTC boxes, prior clean box actual High/Low, edge within 10% of R of a whole R, breakout 13:30-20:00 UTC, SL 0.80R, TP 0.20R, cost 0.02R, exit at box close. Round step R: NSDQ/DOW 100 pts, SP 25 pts, NIKKEI 500 pts, DAX 50 pts, BTCUSD 500 USD, FX 50 pips.

| Symbol | Round step R | Trades | Win % | Avg per trade | Avg R | Total profit | Total R | Profit if $100 risked | PF | Train net R | Test net R | Positive months | Max loss streak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| NSDQ | NSDQ 100 pts | 95 | 82.1 | +4.83 pts | +0.060 | +458.6 pts | +5.73 | +$573 | 1.49 | +3.22 | +2.51 | 6/7 | 4 |
| DAX | DAX 50 pts | 86 | 72.1 | +1.34 pts | +0.034 | +115.5 pts | +2.89 | +$289 | 1.27 | -0.78 | +3.66 | 5/7 | 5 |
| NIKKEI | NIKKEI 500 pts | 91 | 67.0 | +7.19 pts | +0.018 | +654.0 pts | +1.64 | +$164 | 1.15 | -0.96 | +2.60 | 5/7 | 3 |
| GBPUSD | GBPUSD 50 pips | 80 | 48.8 | -0.69 pips | -0.017 | -55.1 pips | -1.38 | -$138 | 0.81 | +0.66 | -2.04 | 4/7 | 10 |
| GBPCHF | GBPCHF 50 pips | 72 | 36.1 | -1.68 pips | -0.042 | -121.0 pips | -3.03 | -$302 | 0.50 | -1.10 | -1.93 | 1/6 | 8 |
| SP | SP 25 pts | 94 | 66.0 | -1.17 pts | -0.058 | -109.5 pts | -5.48 | -$548 | 0.70 | -3.57 | -1.90 | 2/7 | 3 |
| GBPJPY | GBPJPY 50 pips | 90 | 51.1 | -2.98 pips | -0.074 | -268.1 pips | -6.70 | -$670 | 0.55 | -1.21 | -5.49 | 1/7 | 4 |
| BTCUSD | BTC 500 USD | 107 | 58.9 | -26.39 USD | -0.066 | -2823.5 USD | -7.06 | -$706 | 0.65 | -5.56 | -1.50 | 2/7 | 5 |
| DOW | DOW 100 pts | 104 | 69.2 | -8.79 pts | -0.110 | -914.5 pts | -11.43 | -$1,143 | 0.58 | -12.03 | +0.60 | 2/7 | 4 |

**Overall basket (all 9 symbols, every trade risks $100):** 819 trades, win rate 62.1%, total -24.82R = **-$2,482** (average -0.030R per trade).

**Without NSDQ (the 8 other symbols, every trade risks $100):** 724 trades, total -30.55R = **-$3,055**.

**NSDQ old rule alone:** 95 trades = +5.73R = **+$573**.

Positive symbols over the 6 months: NSDQ, NIKKEI, DAX. All other symbols lost money.

## 3. Month by month (net points / pips / USD, native units)

| Symbol | 2026-06 | 2026-07 | 2026-08 | 2026-09 | 2026-10 | 2026-11 | 2026-12 | Total |
|---|---|---|---|---|---|---|---|---|
| NSDQ (pts) | +54.0 | +152.0 | +60.8 | -9.3 | +61.1 | +134.0 | +6.0 | +458.6 pts |
| DAX (pts) | +36.0 | -82.5 | +81.5 | -66.0 | +7.6 | +135.0 | +4.0 | +115.5 pts |
| NIKKEI (pts) | +290.0 | -615.0 | +577.0 | -637.0 | +94.0 | +805.0 | +140.0 | +654.0 pts |
| GBPUSD (pips) | +16.7 | +11.3 | -32.8 | +31.3 | -76.2 | -15.7 | +10.3 | -55.1 pips |
| GBPCHF (pips) | - | +1.6 | -44.8 | -0.6 | -3.3 | -56.9 | -17.0 | -121.0 pips |
| SP (pts) | -11.5 | -4.8 | +10.3 | -65.5 | -43.5 | +23.0 | -17.6 | -109.5 pts |
| GBPJPY (pips) | -11.2 | -46.9 | -17.1 | +26.8 | -57.9 | -68.9 | -92.8 | -268.1 pips |
| BTCUSD (USD) | -345.1 | -1714.4 | +343.3 | -508.9 | -459.4 | +335.2 | -474.1 | -2823.5 USD |
| DOW (pts) | -110.0 | -302.5 | -414.0 | -136.0 | -48.0 | +70.0 | +26.0 | -914.5 pts |

## 4. What the comparison says

- In money terms (same $100 risk per trade, same 6 months): NSDQ old rule **+$573**; new whole-100 box rule **-$1,383**; all 9 symbols with the old rule **-$2,482**; the 8 non-NSDQ symbols **-$3,055**.
- Only 3 of 9 symbols made money with the old rule over this 6-month window. The rest lost. The whole-100 box variants all lost on NSDQ.
- Earlier cross-symbol numbers covered 4 Aug - 22 Dec (4.6 months); this report reruns every symbol on the same 6 months (22 Jun - 22 Dec), so the two reports can differ a little.
- Limits: in-sample rule choices on one 20+ week sample, small trade counts, one chosen round step per symbol, assumed costs (2% of R), stop-first worst-case fills, no slippage on stops. Past simulated results do not promise future profit. Forward-test only; not financial advice.

Files: `out/profit_comparison_report.md`, `out/profit_comparison_summary.json`, `out/profit_comparison_trades.csv`, `out/figs/profit_comparison.png`, `data/5m6m_<SYMBOL>.json`.

Generated by `btmm_desk/scripts/profit_comparison.py`.
