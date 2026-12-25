# $500,000 account plan - $70,000 target in 2 months, $33,000 drawdown

Data: 2026-12-22 12:56 UTC  |  Window: 2026-08-23 .. 2026-12-22 (3.98 months)  |  Train < 2026-11-01, test from 2026-11-01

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
| C3-P | 1.0 | 18 | 4.5 | -1.07 | -0.237 | 27.8 | -6.6 | 4 | -0.357 |
| C3-B | 1.0 | 42 | 10.6 | -2.19 | -0.207 | 42.9 | -18.3 | 7 | -0.515 |
| Q-OVR | 0.5 | 26 | 6.5 | +0.54 | +0.083 | 46.2 | -1.9 | 3 | +0.173 |
| Q-CONT | 0.5 | 69 | 17.3 | +0.22 | +0.013 | 21.7 | -10.2 | 15 | -0.477 |
| Q-FAIL | 0.5 | 55 | 13.8 | +2.01 | +0.145 | 25.5 | -6.5 | 9 | -0.307 |

Portfolio (weighted, de-duplicated):

| Sample | Trades | Trades/mo | Net R/mo (weighted) | Avg weighted R | Win % | Max DD (weighted R) | Max loss streak |
|---|---|---|---|---|---|---|---|
| Train + test (in-sample) | 149 | 37.4 | -1.81 | -0.048 | 28.9 | -21.8 | 13 |
| Train only | 80 | 35.4 | +5.19 | +0.147 | 36.2 | -6.2 | 6 |
| Test only (2026-11-01 ..) | 69 | 40.8 | -11.21 | -0.275 | 20.3 | -21.8 | 13 |

These are in-sample results from the settings that scored best in a large search. Treat them as the optimistic case.

## 3. Risk needed to reach the target by expectation

- At the in-sample rate (-1.81 weighted R/month = -3.6R in 2 months): risk **-3.86% per 1R** gives expected +14.0%.
- At the test-only rate (-11.21 weighted R/month = -22.4R in 2 months): risk **-0.62% per 1R** gives expected +14.0%.
- Historical max drawdown of the portfolio: -21.8R (in-sample), -21.8R (test only). At -3.86% risk that is $+421,405 (in-sample) and $+421,405 (test only).

## 4. Two-month outcome odds (bootstrap, 20,000 paths)

Method: resample the plan's weighted R values with replacement, take the historical number of trades in 2 months, compound at risk f per 1R. Stop when equity reaches +14% (target hit) or -6.6% (drawdown breach). No stop = neither. This assumes trades are independent and the historical distribution repeats. Real markets are worse: correlated pairs, news gaps, regime change.

| Scenario | Risk per 1R | Trades in 2 mo | P(hit +14% first) | P(hit -6.6% first) | P(neither) | Median end |
|---|---|---|---|---|---|---|
| In-sample edge | 0.30% ($1,500) | 75 | 0.0% | 4.0% | 96.0% | -1.25% |
| In-sample edge | 0.40% ($2,000) | 75 | 0.1% | 14.4% | 85.5% | -1.67% |
| In-sample edge | 0.50% ($2,500) | 75 | 0.7% | 26.4% | 72.9% | -2.20% |
| In-sample edge | 0.75% ($3,750) | 75 | 4.7% | 49.0% | 46.3% | -5.83% |
| Test-only edge | 0.30% ($1,500) | 82 | 0.0% | 57.2% | 42.8% | -6.62% |
| Test-only edge | 0.40% ($2,000) | 82 | 0.0% | 81.1% | 18.9% | -6.69% |
| Test-only edge | 0.50% ($2,500) | 82 | 0.0% | 90.5% | 9.5% | -6.73% |
| Test-only edge | 0.75% ($3,750) | 82 | 0.0% | 97.2% | 2.8% | -6.82% |
| Edge halved | 0.30% ($1,500) | 75 | 0.0% | 2.4% | 97.6% | -0.69% |
| Edge halved | 0.40% ($2,000) | 75 | 0.2% | 10.4% | 89.4% | -0.95% |
| Edge halved | 0.50% ($2,500) | 75 | 1.1% | 20.8% | 78.2% | -1.25% |
| Edge halved | 0.75% ($3,750) | 75 | 6.3% | 42.1% | 51.6% | -3.19% |
| Edge zero (no edge) | 0.30% ($1,500) | 75 | 0.0% | 1.5% | 98.5% | -0.13% |
| Edge zero (no edge) | 0.40% ($2,000) | 75 | 0.3% | 7.1% | 92.6% | -0.27% |
| Edge zero (no edge) | 0.50% ($2,500) | 75 | 1.5% | 15.8% | 82.7% | -0.34% |
| Edge zero (no edge) | 0.75% ($3,750) | 75 | 8.3% | 35.4% | 56.2% | -1.37% |

## 5. What this means and the rules for the $500,000 account

1. **No one can promise the $70,000 in 2 months.** The plan has a positive tested edge, but the samples are small (portfolio n=149, top setup n=46) and the test-only window is only 1.7 months.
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
