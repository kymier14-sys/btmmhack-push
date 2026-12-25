# $500,000 account plan - $70,000 target in 2 months, $33,000 drawdown

Data: 2026-12-22 07:12 UTC  |  Window: 2026-08-23 .. 2026-12-22 (3.98 months)  |  Train < 2026-11-01, test from 2026-11-01

Research only. Not financial advice. No orders are placed by the desk.

## 1. Goal math

- Profit target: $70,000 = **+14.0%** of $500,000 in 2 months (~42 trading days) = ~7.0% per month.
- Drawdown limit: $33,000 = **-6.6%** of $500,000.
- One R (risk unit) = your money risk per trade. Example: 0.30% risk per 1R = $1,500; 0.40% = $2,000.
- At 0.30% risk per 1R: target = 46.7R in 2 months; drawdown limit = 22.0R.

## 2. Tested plan

Full risk: C3-P and C3-B. Half risk: Q-OVR, Q-CONT, Q-FAIL. If one signal passes two plans, it is counted once (first plan in order).

| Plan | Weight | Trades (full) | Trades/mo | Net R/mo | Avg R (weighted) | Win % | Max DD (R) | Max loss streak | Test avg R |
|---|---|---|---|---|---|---|---|---|---|
| C3-P | 1.0 | 46 | 11.6 | +9.90 | +0.857 | 60.9 | -3.1 | 3 | +0.732 |
| C3-B | 1.0 | 123 | 30.9 | +20.12 | +0.651 | 54.5 | -8.7 | 5 | +0.655 |
| Q-OVR | 0.5 | 58 | 14.6 | +2.28 | +0.157 | 51.7 | -2.2 | 3 | +0.451 |
| Q-CONT | 0.5 | 85 | 21.4 | +6.35 | +0.297 | 32.9 | -5.8 | 11 | +0.802 |
| Q-FAIL | 0.5 | 62 | 15.6 | +5.27 | +0.338 | 32.3 | -5.8 | 11 | +0.366 |

Portfolio (weighted, de-duplicated):

| Sample | Trades | Trades/mo | Net R/mo (weighted) | Avg weighted R | Win % | Max DD (weighted R) | Max loss streak |
|---|---|---|---|---|---|---|---|
| Train + test (in-sample) | 286 | 71.9 | +31.83 | +0.443 | 45.1 | -5.7 | 10 |
| Train only | 159 | 70.4 | +30.51 | +0.434 | 40.3 | -5.7 | 10 |
| Test only (2026-11-01 ..) | 127 | 75.1 | +34.16 | +0.455 | 51.2 | -4.5 | 4 |

These are in-sample results from the settings that scored best in a large search. Treat them as the optimistic case.

## 3. Risk needed to reach the target by expectation

- At the in-sample rate (+31.83 weighted R/month = 63.7R in 2 months): risk **0.22% per 1R** gives expected +14.0%.
- At the test-only rate (+34.16 weighted R/month = 68.3R in 2 months): risk **0.20% per 1R** gives expected +14.0%.
- Historical max drawdown of the portfolio: -5.7R (in-sample), -4.5R (test only). At 0.22% risk that is $-6,318 (in-sample) and $-4,981 (test only).

## 4. Two-month outcome odds (bootstrap, 20,000 paths)

Method: resample the plan's weighted R values with replacement, take the historical number of trades in 2 months, compound at risk f per 1R. Stop when equity reaches +14% (target hit) or -6.6% (drawdown breach). No stop = neither. This assumes trades are independent and the historical distribution repeats. Real markets are worse: correlated pairs, news gaps, regime change.

| Scenario | Risk per 1R | Trades in 2 mo | P(hit +14% first) | P(hit -6.6% first) | P(neither) | Median end |
|---|---|---|---|---|---|---|
| In-sample edge | 0.30% ($1,500) | 144 | 83.1% | 0.0% | 16.9% | +14.32% |
| In-sample edge | 0.40% ($2,000) | 144 | 93.6% | 0.1% | 6.4% | +14.54% |
| In-sample edge | 0.50% ($2,500) | 144 | 96.7% | 0.3% | 2.9% | +14.70% |
| In-sample edge | 0.75% ($3,750) | 144 | 97.0% | 2.4% | 0.7% | +15.05% |
| Test-only edge | 0.30% ($1,500) | 150 | 91.2% | 0.0% | 8.8% | +14.30% |
| Test-only edge | 0.40% ($2,000) | 150 | 97.5% | 0.0% | 2.4% | +14.43% |
| Test-only edge | 0.50% ($2,500) | 150 | 99.1% | 0.1% | 0.9% | +14.56% |
| Test-only edge | 0.75% ($3,750) | 150 | 99.0% | 0.9% | 0.1% | +14.84% |
| Edge halved | 0.30% ($1,500) | 144 | 33.3% | 1.9% | 64.8% | +9.39% |
| Edge halved | 0.40% ($2,000) | 144 | 53.0% | 5.5% | 41.5% | +14.05% |
| Edge halved | 0.50% ($2,500) | 144 | 64.1% | 10.3% | 25.7% | +14.27% |
| Edge halved | 0.75% ($3,750) | 144 | 71.6% | 21.6% | 6.8% | +14.58% |
| Edge zero (no edge) | 0.30% ($1,500) | 144 | 5.0% | 29.2% | 65.8% | -1.06% |
| Edge zero (no edge) | 0.40% ($2,000) | 144 | 12.4% | 44.0% | 43.6% | -3.19% |
| Edge zero (no edge) | 0.50% ($2,500) | 144 | 19.0% | 54.3% | 26.7% | -6.63% |
| Edge zero (no edge) | 0.75% ($3,750) | 144 | 27.4% | 66.6% | 6.0% | -6.76% |

## 5. What this means and the rules for the $500,000 account

1. **No one can promise the $70,000 in 2 months.** The plan has a positive tested edge, but the samples are small (portfolio n=286, top setup n=46) and the test-only window is only 1.7 months.
2. **Start at 0.30% risk per 1R ($1,500; Quarter plans $750).** This is the tested forward-test size in `daily_routine.py`. If the forward test confirms the edge (30+ trades, positive), you can move to 0.35-0.40%. Never above 0.50% ($2,500).
3. **If the real edge is half of the backtest, the target becomes close to a coin flip at 0.40%** and the drawdown breach risk rises to about 5.6%. At 0.50% with no edge, the chance of breaching -6.6% first is about 54%. Small risk keeps you alive long enough for the edge to show.
4. **Daily limits:** maximum 3 new trades per day; one trade per pair, side and day; stop trading for the day after 2 losses; no new 3-day hold before the weekend.
5. **Pause rule:** stop and review if the forward test shows 30+ closed trades with weighted net R <= 0, or the account is -4.0% ($20,000) from the start.
6. **Do not chase the target.** If you are behind pace, do not raise risk. If you hit $70,000 early, reduce size to 0.20% or stop.
7. **Forward test first.** Run `forward_test.py` daily and mirror it on the demo. 0.30% risk on the demo is the same exercise as the live plan.

## Limits

- Settings were picked as the best of a large search (overfitting risk).
- Portfolio includes 3-day holds: weekend and news gaps can exceed the stop.
- Cost model is 2 pips per trade; slippage on indices/BTC can be larger.
- Quarter plans (Q-OVR, Q-CONT, Q-FAIL) had weak breadth in earlier checks (3/5 to 4/5 months, 4/9 to 7/8 pairs) and are set at half risk.
- Monte Carlo assumes independent trades and a stable edge.

Generated by `btmm_desk/scripts/account_plan.py`.
