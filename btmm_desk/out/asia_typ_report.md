# Asia range TYP study (strategy asiatyp), 2026-12-28

Research only. Not financial advice. E8 SIM demo account SIM-MXVC10Y1F1FC only.

## Question

The step-2 Asia report (Asia range box 00:00-07:00 UTC, /asia page) flags type 1, type 2 and type 3
setups of the @BTMMHACK pattern archive. Can a bot trade those setups on the live watchlist
(DOW, NSDQ, SP, BTCUSD, XAUUSD) after the box closes? The 247utc NSDQ bot lost money on its 6-month test and
was stopped on 2026-12-28.

## Rule (final, in `btmm_desk/scripts/asia_typ_demo_bot.py` -> `day_scan`)

- Box: H / L of the UTC day 00:00-07:00 from closed 5m bars (>= 68 of 84 bars, 80 %). Mid = (H+L)/2, R = H-L.
- Watch: closed 5m bars 07:00-20:00 UTC, Monday-Friday. SHORT only, one trade per symbol per UTC day, first signal wins.
- TYP1 (single sweep): a bar high >= H, then within 8 bars a bar close <= H (and > L). Entry = that close.
  SL = highest high of the sweep + 10% of R. TP = L.
- TYP2 (cluster): >= 2 bars with high >= H within 12 bars of the first touch, then a close <= H (and > L).
  Entry = that close. SL = highest high of the cluster + 10% of R. TP = L.
- TYP3 (M bounce): a bar high in the top 10% of R below H, then a bar low in the bottom 10% of R above L,
  then a bar high >= mid (a later high >= H cancels it), then a close < L. Entry = that close.
  SL = highest high of the bounce + 10% of R. TP = L - 50% of R.
- A close <= L before the TYP1/TYP2 entry ends the H scan for the day. Time exit = min(entry + 48 bars, 20:00 UTC).
- Sizing (bot): risk 0.10% of balance, caps 0.25% / $500 / 1.00 lot, floor to 0.01 lots. Point values per 1.00 lot (USD): DOW 5, NSDQ 5, SP 20, BTCUSD 1, XAUUSD 100.

## Data

E8 1-minute history `btmm_desk/data/1m_6m_<SYM>.json`, resampled to 5m (closed bars).
- DOW: 215864 1m bars, 2026-05-17T22:00:00Z .. 2026-12-23T08:58:00Z UTC
- NSDQ: 215807 1m bars, 2026-05-17T22:00:00Z .. 2026-12-23T05:22:00Z UTC
- SP: 215860 1m bars, 2026-05-17T22:00:00Z .. 2026-12-23T08:58:00Z UTC
- BTCUSD: 316260 1m bars, 2026-05-17T05:23:00Z .. 2026-12-23T05:22:00Z UTC
- XAUUSD: 212688 1m bars, 2026-05-22T18:09:00Z .. 2026-12-28T18:08:00Z UTC

Spread cost in points, taken once from the entry price (half at entry, half at exit): DOW 3, NSDQ 1.3, SP 1, BTCUSD 20, XAUUSD 0.5.
Window: 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (train < 2026-10-01, test >= 2026-10-01).

## Result, main window, 1-minute walk (stop first inside a minute)

| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |
|---|---|---|---|---|---|---|---|
| **ALL** | 401 | 34.9% | +0.062 | +24.7 | 1.10 | 61/241/99 | 17 |
| train (< 2026-10-01) | 223 | 30.0% | -0.032 | -7.2 | 0.95 | 30/141/52 | 21 |
| test (>= 2026-10-01) | 178 | 41.0% | +0.179 | +31.9 | 1.31 | 31/100/47 | 9 |
| TYP1 | 235 | 28.9% | +0.091 | +21.3 | 1.13 | 31/161/43 | 14 |
| TYP2 | 153 | 42.5% | +0.034 | +5.1 | 1.06 | 23/77/53 | 10 |
| TYP3 | 13 | 53.8% | -0.134 | -1.7 | 0.57 | 7/3/3 | 3 |
| DOW | 99 | 35.4% | +0.034 | +3.4 | 1.06 | 22/61/16 | 16 |
| NSDQ | 76 | 38.2% | +0.195 | +14.8 | 1.34 | 10/42/24 | 13 |
| SP | 92 | 28.3% | -0.079 | -7.3 | 0.89 | 15/65/12 | 14 |
| BTCUSD | 71 | 36.6% | +0.188 | +13.3 | 1.34 | 11/38/22 | 9 |
| XAUUSD | 63 | 38.1% | +0.008 | +0.5 | 1.01 | 3/35/25 | 7 |

By month:

| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |
|---|---|---|---|---|---|---|---|
| 2026-06 | 25 | 24.0% | -0.124 | -3.1 | 0.83 | 2/18/5 | 14 |
| 2026-07 | 70 | 24.3% | -0.245 | -17.1 | 0.65 | 6/48/16 | 9 |
| 2026-08 | 67 | 29.9% | -0.079 | -5.3 | 0.88 | 8/41/18 | 9 |
| 2026-09 | 61 | 39.3% | +0.300 | +18.3 | 1.53 | 14/34/13 | 9 |
| 2026-10 | 69 | 40.6% | +0.327 | +22.5 | 1.56 | 14/40/15 | 6 |
| 2026-11 | 62 | 43.5% | +0.194 | +12.0 | 1.37 | 14/31/17 | 5 |
| 2026-12 | 47 | 38.3% | -0.057 | -2.7 | 0.91 | 3/29/15 | 10 |

3 of 7 months have a positive average R.

## Cost sensitivity (main window, 1-minute walk)

| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |
|---|---|---|---|---|---|---|---|
| spread x1 (base) | 401 | 34.9% | +0.062 | +24.7 | 1.10 | 61/241/99 | 17 |
| spread x2 | 401 | 34.7% | +0.025 | +9.9 | 1.04 | 61/241/99 | 17 |
| spread x3 | 401 | 34.4% | -0.008 | -3.4 | 0.99 | 61/241/99 | 17 |
| BTCUSD only, spread 66.9 | 71 | 36.6% | +0.096 | +6.8 | 1.17 | 11/38/22 | 9 |

## Full data window, 1-minute walk (2026-05-18T00:00:00Z .. 2026-12-29T00:00:00Z)

| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |
|---|---|---|---|---|---|---|---|
| **ALL** | 484 | 35.7% | +0.104 | +50.2 | 1.17 | 82/287/115 | 16 |
| TYP1 | 281 | 29.9% | +0.140 | +39.3 | 1.21 | 38/188/55 | 11 |
| TYP2 | 186 | 42.5% | +0.068 | +12.7 | 1.13 | 34/95/57 | 9 |
| TYP3 | 17 | 58.8% | -0.099 | -1.7 | 0.66 | 10/4/3 | 3 |
| DOW | 117 | 34.2% | +0.006 | +0.7 | 1.01 | 26/73/18 | 16 |
| NSDQ | 96 | 37.5% | +0.301 | +28.9 | 1.52 | 15/54/27 | 13 |
| SP | 113 | 31.9% | +0.011 | +1.2 | 1.02 | 22/75/16 | 14 |
| BTCUSD | 85 | 36.5% | +0.177 | +15.0 | 1.31 | 14/46/25 | 9 |
| XAUUSD | 73 | 41.1% | +0.060 | +4.4 | 1.11 | 5/39/29 | 9 |

## Conservative 5m replay of the main window (rule check for --selftest)

Entry at the signal close. If one 5m bar touches both stop and target, the stop is taken.
Time exit at the close of the 48th bar or at 20:00 UTC.

| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |
|---|---|---|---|---|---|---|---|
| **ALL** | 401 | 34.2% | +0.047 | +18.9 | 1.08 | 61/241/99 | 17 |
| TYP1 | 235 | 28.5% | +0.066 | +15.5 | 1.10 | 31/161/43 | 14 |
| TYP2 | 153 | 41.2% | +0.032 | +5.0 | 1.06 | 23/77/53 | 10 |
| TYP3 | 13 | 53.8% | -0.127 | -1.7 | 0.58 | 7/3/3 | 3 |
| DOW | 99 | 35.4% | +0.034 | +3.4 | 1.05 | 22/61/16 | 12 |
| NSDQ | 76 | 35.5% | +0.187 | +14.2 | 1.33 | 10/42/24 | 13 |
| SP | 92 | 28.3% | -0.078 | -7.2 | 0.89 | 15/65/12 | 14 |
| BTCUSD | 71 | 36.6% | +0.122 | +8.7 | 1.22 | 11/38/22 | 9 |
| XAUUSD | 63 | 36.5% | -0.003 | -0.2 | 0.99 | 3/35/25 | 7 |

## Stop distance (main window)

| symbol | n | stop dist median | mean | min | max | box range median |
|---|---|---|---|---|---|---|
| DOW | 99 | 53.90 | 64.74 | 17.07 | 248.98 | 183.10 |
| NSDQ | 76 | 57.36 | 67.75 | 17.65 | 285.34 | 221.70 |
| SP | 92 | 6.70 | 9.76 | 1.35 | 49.05 | 31.50 |
| BTCUSD | 71 | 293.74 | 343.66 | 73.55 | 1932.01 | 985.69 |
| XAUUSD | 63 | 9.88 | 11.28 | 3.31 | 36.10 | 48.99 |

## Verdict and warnings

1. **Thin edge, not a proven system.** All types together add +0.062 R per trade (PF 1.10) on 401 trades, but the first
   part of the window (train) is negative (-0.032 R per trade, PF 0.95) and the second part (test) carries the profit
   (+0.179 R per trade, PF 1.31). The positive result depends on the last 3 months.
2. **TYP3 lost money** in the test (13 trades, -0.134 R per trade, PF 0.57). It stays in the bot because the request
   asked for type 1, type 2 and type 3, but it is the weakest part.
3. TYP1 (+0.091 R, n=235) and TYP2 (+0.034 R, n=153) are close to break-even; at 2x spread cost the edge falls to +0.025 R.
4. Per symbol the main window is mixed: SP is negative (-0.079 R), DOW and XAUUSD are near zero, NSDQ and BTCUSD are positive.
5. The 5m replay (more conservative entry/exit timing, plus the stop-first rule inside a bar) gives +0.047 R per trade
   (PF 1.08), lower than the 1-minute walk (+0.062 R). Expect the live result to be closer to the 5m replay.
6. The rule is a simplified, mechanical version of the Asia report type 1/2/3 text (box levels, fixed windows, fixed
   buffers). The AI report grades many more details. Forward demo results are the only real check.
7. BTCUSD has two manual short positions on the SIM demo account now: the bot's entry gate skips any symbol that
   already has a position or working order, so BTCUSD is skipped until those positions are closed.

## Files

- `btmm_desk/scripts/asia_typ_demo_bot.py`: live bot (rule, gates, order flow, --selftest).
- `btmm_desk/scripts/asia_typ_study.py`: this study (imports the bot rule).
- `btmm_desk/data/asia_5m_6m.json`: 5m bars of the main window + spreads (bot --selftest).
- `btmm_desk/out/asia_typ_summary.json`: all numbers of this report.
