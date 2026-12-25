# BTMM Trading Desk Operations (Sole-Trader Compliant)

Isolated module. Nothing here touches the alerts project (`alerts/`, `termux-link/`).

Role: BTMM quantitative analyst, developer, risk gatekeeper and post-trade
auditor. The sole trader (the user) makes every decision and places every trade
manually. The former NSDQ demo bot (`scripts/nsdq_demo_bot.py`) was cancelled
on 2026-12-23 and removed: no bot runs and nothing here places orders. No live
or funded account orders. Not financial advice.

> **Data correction (2026-12-22).** Earlier backtests, the daily plan and the
> forward test used E8 `resolution D` daily candles. Those candles are
> incomplete on many dates (they cover only part of the UTC day). All old
> daily-candle results were re-run on UTC days rolled up from 15-minute
> candles. The old edges (C2 3x ADR, C3 ADR rejection, the Quarters picks) did
> not hold. Read "Clean daily candles rerun (2026-12-22)" below before using
> any older number in this file.

## Fixed rules (anchor for every script, alert and checklist)

- Strike zones: Last Month High/Low (LMH/LML), Last Week High/Low (LWH/LWL).
- Exhaustion filter: 14-day Average Daily Range (ADR) and 3x ADR targets (upper and lower).
- 3-Day Cycle (3DC), classified by body closes (not wicks) against the prior day high/low:
  - Day 1: failed breakout / body close back inside the prior day range.
  - Day 2: continuation / mid-cycle push.
  - Day 3: exhaustion, reversal trap, or inside-day pause.
- Execution: 15-minute charts, London / New York windows. Setups: Type 1, Type 2,
  Type 3, double taps, stop-hunts at strike zones.
- Risk: Stop loss 27 pips. Take profit 50 or 100 pips. Maximum 3 trades per day.

## Modes

| Mode | What it does | Inputs needed |
| --- | --- | --- |
| LEVELS | LMH, LML, LWH, LWL, 14-day ADR, 3x ADR upper and lower | OHLC daily (and monthly/weekly) data, or a symbol + E8 candles |
| CYCLE | 3DC phase per pair (Day 1 / Day 2 / Day 3 / Reset-Pause) and "inside strike zone" flag | Daily candles per pair |
| CODE | Pine Script indicators, webhook alerts, Python scripts in `scripts/` | What to trigger and where |
| RISK | Lot/contract size for a 27-pip SL + GO / NO-GO checklist (3 trades/day cap) | Balance, daily drawdown used, instrument |
| AUDIT | Win rate and expectancy by strike zone (LWH/LWL, LMH/LML, 3x ADR) and by 3DC day; rule violations | Trade log / CSV |

## Team and Gemini

- Sole Trader / CEO = you. Final call and manual execution only.
- Head of Desk Operations & Developer = Buffy: levels, 3DC, risk math, code,
  audit, `desk_state.json`.
- Independent Market Analyst & Red-Team Reviewer = Gemini (API, model
  `gemini-3.5-flash-lite`). Advisory only: second opinion, strongest case
  against a setup, check of Buffy's numbers. Never decides, never places
  trades, never touches accounts or the state file.

Full charter: `GEMINI_ROLE.md`. Tool: `scripts/gemini.py` (needs project
secret `GEMINI_API_KEY`; never stored in files).

- `python3 btmm_desk/scripts/gemini.py --check` tests the link.
- `python3 btmm_desk/scripts/gemini.py --state "question"` asks Gemini with
  the current desk_state.json numbers in the brief.
- Only Buffy writes `desk_state.json`; a consult just stamps `team.gemini.lastConsult`.

## Folder layout

```
btmm_desk/
  README.md          this file: rules, modes, layout
  GEMINI_ROLE.md     company roles and Gemini's charter (advisory only)
  desk_state.json    single state file: levels, 3DC tags, today's trade count (0/3)
  data/              pasted/uploaded OHLC data; e8_watchlist.json (E8 daily + 15m),
                     nsdq_5m.json (E8 NSDQ 5-minute candles), 5m_<SYMBOL>.json (E8
                     5-minute candles: DOW, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF),
                     nsdq_5m_6m.json (E8 NSDQ 5-minute, 220 days, for the 6-month retest),
                     5m6m_<SYMBOL>.json (E8 5-minute, 220 days, 8 other watchlist symbols,
                     for the same-window 6-month profit comparison)
  trades/            trade logs / CSVs for AUDIT; demo bot state/CSV/lock/pid files
                     nsdq_bot_<strategy>[_dryrun]_state.json, nsdq_bot_<strategy>[_dryrun]_trades.csv
  scripts/           Python scripts and Pine Script:
                       fetch_e8_data.py     E8 daily + 15m candles -> data/e8_watchlist.json
                       backtest_lwhl.py     LWH/LWL backtest (5 models) -> out/
                       backtest_mmm.py      MMM segment tests (11 models, A-F) -> out/mmm_*
                                            args: [sl] [tp1,tp2] [prefix]
                       focus_adr.py         C3 ADR rejection stress test + filters -> out/adr_focus_*
                                            args: [sl] [tp1,tp2] [prefix]
                       backtest_patterns.py PDF entry patterns P1-P8 on 15m -> out/patterns_*
                                            args: [sl] [tp1,tp2] [prefix]
                       backtest_ict_judas.py ICT Judas swing (4 variants) on 15m -> out/ict_judas_*
                                            args: [sl] [tp1,tp2] [prefix]
                       optimize_notes_ict.py notes strategy (N1/N2) + ICT Judas own-parameter
                                            optimizer (baselines, grid sweep, featured) -> out/optimize_*
                       quarters_adr_3dc.py  ADR + causal 3DC + Quarters Theory engine (Family A/Q/G,
                                            train/test sweep, Gemini picks from JSON) -> out/quarters_*
                       daily_routine.py     automated daily plan: 3DC phase, ADR bands, LQP gaps,
                                            today's signals for the 5 forward-test plans -> out/daily_plan_*
                                            args: [--refresh] [--date D] [--account N] [--risk-pct 0.30]
                                                  [--loop MIN] (watch mode, re-scan every N minutes)
                       forward_test.py      paper forward test: logs plan signals, simulates exits,
                                            tracks $500k goal -> trades/forward_test.csv,
                                            out/forward_test_report.md
                       account_plan.py      $500k account math: $70k target / $33k drawdown, bootstrap
                                            odds -> out/account_plan_500k.md
                       nsdq_5m_box.py       NSDQ 5m experiment: 90-minute box + whole-100 psychological
                                            levels, 16,128-setting grid, train/test -> out/nsdq_5m_box_*
                                            args: [--refresh] (re-fetch NSDQ 5m price history)
                       nsdq_box_breakout.pine  TradingView indicator (Pine v5) for the featured NSDQ box
                                            + round-100 strategy: boxes, reference levels, signals, alerts
                       make_nsdq_box_pdf.py  builds the 3-page illustration PDF (needs matplotlib + reportlab)
                       fetch_multi_5m.py    read-only E8 5m fetch for the watchlist -> data/5m_<SYMBOL>.json
                       multi_symbol_box.py  cross-symbol test of the box + round-number rule -> out/multi_symbol_box_*
                       nsdq_whole_box.py    NSDQ 6-month retest: whole-100 box edges (low rounded to 100
                                            below, high to 100 above) -> out/nsdq_whole_box_*
                       profit_comparison.py same-window 6-month profit comparison: NSDQ rule versions
                                            + old featured rule on all 9 symbols -> out/profit_comparison_*
                       nsdq_timing_window.py NSDQ 7:10-8:25 NY box + 8:30 NY entry timing test (6m)
                                            -> out/nsdq_timing_window_*
                       nsdq_box_30min.py    NSDQ dedicated 8:00-9:00 NY box + horizontal lines,
                                            30-minute intervals test (6m) -> out/nsdq_box_30min_*
                       nsdq_demo_bot.py     NSDQ 5m demo bot (E8 SIM demo only): 8:00-9:00 NY box
                                            + 30-min intervals (default) and 3 other tested rules;
                                            dry run, guards, trip wire, live demo orders -> trades/
                                            nsdq_bot_* + out/nsdq_bot.log
                       gemini.py            ask Gemini for a second opinion
                       adr_peak_study.mjs   6-month ADR ladder + Peak Formation study, same rules as the
                                            live tracker -> out/adr_peak_study.{md,json}, adr_peak_events.csv,
                                            adr_peak_days.csv
                       adr_tracker_weekly.py  read-only GET /api/tracker -> out/adr_tracker_weekly.md,
                                            trades/adr_tracker_events.csv (paper forward log)
                       pf_timeframe_study.mjs  6-month Peak Formation timeframe study: same tracker rule on
                                            15m/30m/1h/2h/4h/1D bars, 12 symbols -> out/pf_timeframe_study.{md,json}
  out/               generated reports and checklists:
                       backtest_* + gemini_review.md (LWH/LWL test)
                       mmm_report.md, mmm_trades.csv, mmm_summary.json, mmm_brief.md
                       adr_focus_report.md, adr_focus_trades.csv, adr_focus_summary.json
                       gemini_review_mmm.md
                       mmm_sl40_*, adr_focus_sl40_* (SL 40, TP 100/150)
                       patterns_default_*, patterns_sl40_* (PDF entry patterns)
                       gemini_review_sl40_patterns.md
                       ict_judas_default_*, ict_judas_sl40_* (ICT Judas swing)
                       gemini_review_ict_judas.md
                       optimize_notes_ict_report.md, optimize_notes_ict_summary.json,
                       optimize_featured_trades.csv (notes + ICT Judas optimizer)
                       gemini_review_optimize.md
                       quarters_adr_3dc_report.md, quarters_adr_3dc_summary.json,
                       quarters_adr_3dc_trades.csv, quarters_adr_3dc_features.json
                       gemini_brief_quarters_train.md, gemini_brief_quarters_merged.md,
                       gemini_picks_quarters_reply.md, gemini_review_quarters.md
                       daily_plan_latest.md/.json (+ daily_plan_<date>.md/.json),
                       forward_test_report.md, account_plan_500k.md, account_plan_500k.json
                       nsdq_5m_box_report.md, nsdq_5m_box_summary.json, nsdq_5m_box_trades.csv
                       nsdq_box_strategy_illustration.pdf (3-page illustration for sharing),
                       figs/nsdq_box_example.png, nsdq_box_equity.png, nsdq_box_monthly.png
                       multi_symbol_box_report.md, multi_symbol_box_summary.json,
                       multi_symbol_box_trades.csv (cross-symbol box rule test)
                       nsdq_whole_box_report.md, nsdq_whole_box_summary.json,
                       nsdq_whole_box_trades.csv, figs/nsdq_whole_box_6m.png (whole-100 box 6m test)
                       profit_comparison_report.md, profit_comparison_summary.json,
                       profit_comparison_trades.csv, figs/profit_comparison.png
                       nsdq_timing_window_report.md, nsdq_timing_window_summary.json,
                       nsdq_timing_window_trades.csv, figs/nsdq_timing_window.png
                       nsdq_box_30min_report.md, nsdq_box_30min_summary.json,
                       nsdq_box_30min_trades.csv, nsdq_box_30min_oneperday_trades.csv,
                       figs/nsdq_box_30min.png
                       pf_timeframe_study.md/.json (15m/30m/1h/2h/4h/1D Peak Formation timeframe study),
                       gemini_brief_pf_timeframes.md, gemini_review_pf_timeframes.md
  trades/            forward_test.csv, forward_test_state.json (paper forward test)
```

## Backtest (2026-12-22, 4 months)

- `python3 btmm_desk/scripts/fetch_e8_data.py` then `python3 btmm_desk/scripts/backtest_lwhl.py`.
- Window: weeks 2026-08-23 .. 2026-12-20 (18 weeks, last partial), 9 watchlist pairs,
  E8 daily + 15m candles, SL 27 pips, TP 50 and 100, max 3 trades/day cap variant.
- Models: M1 first-touch fade at LWH/LWL; M2 alert-rule re-entry (retest after
  >25 pips beyond); M3 stop-hunt confirmation (15m wick rejection close);
  M4 M3 + London/NY window + 3DC not Day 2; M5 breakout at first touch.
- Result headline: M1 and M5 lose; M3 near break-even at TP50 and slightly
  positive at TP100; M4 TP100 best (+0.15R/trade, PF 1.21, small sample).
  Gemini verdict: CAUTION. Details in `out/backtest_report.md`.

## MMM segment tests (2026-12-22, same 4 months)

- `python3 btmm_desk/scripts/backtest_mmm.py` tests 11 MMM segments (Asian range
  stop hunt, previous day high/low, ADR(14) and 3x ADR exhaustion, NYC reversal,
  EMA 5/13 cross, EMA200 bounce, RSI shark fin).
- 8 of 11 lost. The winner is **C3 ADR exhaustion rejection**: day open +/-
  1x ADR(14); a 15m candle pokes beyond the band and closes back inside -> trade
  back at the candle close, SL 27, TP 50/100, day-end time exit.
- `python3 btmm_desk/scripts/focus_adr.py` stress-tests C3. Base C3 (all 9
  pairs): +4.11 pips/trade TP50, +7.34 TP100. Core pairs (no NIKKEI/BTCUSD) +
  EMA200(15m) alignment: TP50 40.4% win, +15.96 pips (+0.59R), n=141; TP100
  19.9% win, +21.74 pips (+0.80R), 7/7 pairs positive, all 4 months positive.
- Still in-sample filters: forward test before real risk. Gemini verdict:
  CAUTION. Details in `out/mmm_report.md` and `out/adr_focus_report.md`.

## SL 40 / TP 100-150 and PDF entry-pattern tests (2026-12-22)

- New parameter set: SL 40 pips, TP 100 and 150 pips, all signals/exits on 15m candles.
- `backtest_mmm.py 40 100,150 mmm_sl40`: of the 11 MMM segments only C3 stays
  positive at both targets. `focus_adr.py 40 100,150 adr_focus_sl40`: C3 all pairs
  +9.74/+12.07 pips (PF 1.52/1.61); core pairs +14.54/+16.53; EMA200-aligned
  +23.86/+27.87 (PF 2.69/2.84); core pairs + EMA200 combo TP100 n=141, 26.2% win,
  +29.49 pips/trade (+0.74R), PF 3.57, max DD -121 pips; TP150 +32.97 (+0.82R),
  PF 3.61; 7/7 pairs positive, 4/4 months positive.
- `backtest_patterns.py 27 50,100 patterns_default` and `... 40 100,150 patterns_sl40`:
  8 PDF entry patterns (pin/spike stop hunt, M/W 2nd leg, 33 trade, straightaway,
  EMA200 M/W, 5/13 cross, shark fin, NYC reversal). All lose at both parameter sets
  except straightaway (about flat, PF 1.01, not robust) and pin sells at SL40 TP100
  (+2.87 pips vs -7.28 for buys). M/W 2nd-leg had only 8 trades (FX Asian range
  <= 50 pips is rare). Gemini verdict: CAUTION. Details in `out/patterns_*_report.md`.

## ICT Judas swing tests (2026-12-22)

- `backtest_ict_judas.py 27 50,100 ict_judas_default` and `... 40 100,150 ict_judas_sl40`:
  4 Judas variants: J1 strict ICT rule (New York time, DST aware: Asian range 20:00-00:00,
  first sweep in 00:00-05:00 NY, close back inside within 1 hour, close through the
  midnight open, cancel on close beyond swept side); J2 London killzone sweep + close
  beyond sweep candle extreme; J3 London killzone sweep rejection close; J4 New York
  killzone sweep of the London morning range + structure shift.
- Result: all 4 lose at both SL/TP sets (best row J3 SL40 TP100: n=581, -0.70 pips,
  PF 0.97). J1 funnel: 809 symbol-days, 746 sweeps, 538 close-backs, 238 triggers;
  J1 TP100 -6.90 (SL27) / -6.36 (SL40) pips.
- Sell side (HIGH) is better than buys in every model: J2 HIGH default TP100 +4.55
  pips (PF 1.27, n=153, net +2.55), J3 HIGH default TP100 +3.09 (PF 1.18, n=305,
  net +1.09); both negative in October. Buy side is negative everywhere.
  Gemini verdict: DISAGREE, no credible edge. Details in `out/ict_judas_default_report.md`
  and `out/ict_judas_sl40_report.md`.

## Notes strategy and ICT Judas optimization (2026-12-22)

- `python3 btmm_desk/scripts/optimize_notes_ict.py` (about 5 s) codes the two
  mechanical parts of the handwritten "Easy Street" notes and optimizes them
  together with the 4 ICT Judas models on its own parameter grid (not the desk
  SL 27/40 and TP 50/100/150 grid).
- Notes models (New York local time, DST aware): **N1_notes_london** = Asia box
  20:00-23:00 NY, vector out, first leg extreme, W/M second leg (30-120 min
  later, less extreme), entry at 15m close through the trough/crest between the
  legs, entries 03:00-06:00 NY. **N2_notes_ny** = London morning range
  03:00-06:00 NY, vector out, same second-leg entry, entries 09:00-12:00 NY
  ("Type 22 LON/NY"). Detection variants: std, tight, retest (leg 2 reaches
  box edge), poke5 (leg 2 pokes 5 pips beyond box). Not coded: 45-degree D1
  trend line, Sweet Spots zones, pivots/T.D.I., sketch patterns (no numeric
  rules).
- Own grid: SL fixed 10/15/20/27/40/60 pips or beyond leg/sweep extreme
  +3/+5/+10; TP 1R/1.5R/2R/3R, fixed 30/50/75/100/150, or opposite side of
  the box/range; side both/sells/buys; exits London end / NY noon / NY close
  (notes) or UTC day close (ICT). Cost 2 pips, worst-case fill (SL first).
  Ranking measure: net R = (gross pips - 2) / stop pips. Train = entries before
  2026-11-01, test = from 2026-11-01 (window 2026-08-23 .. 2026-12-22).
- Results (18 weeks, 9 pairs):
  - N1 (3240 settings, 663 positive in both halves, train/test corr 0.42):
    featured sells only, poke5, fixed SL 15, fixed TP 150, exit NY close:
    n=105, train +0.44R, test +0.38R, full +0.42R (+6.27 net pips/trade), PF
    1.47, win 8.6% (long-shot target; 14 time exits avg +51 net pips), 4/5
    months positive, 7/9 pairs positive, without best pair +0.32R.
  - N2 (2160 settings, 169 positive in both halves, corr 0.17): featured buys
    only, retest, structural SL = leg-1 extreme +10 pips, TP 1R, exit NY close:
    n=76, train +0.16R, test +0.21R, full +0.18R (+31.8 net pips/trade, avg
    risk 264 pips, median 140), PF 1.59, win 27.6%, 5/5 months positive in
    netR (October net pips negative, -29.85), 9/9 pairs positive, without best
    pair +0.14R. Neighbour TP=range, exit NY noon: n=70, +0.14R, PF 2.12, 5/5
    months, 8/9 pairs.
  - Baselines (std detection, both sides): N1 SL ext+5 TP2R exit London end
    -0.018R; exit NY noon +0.097R; SL27/TP50 -0.202R. N2 ext+5 TP2R NY noon
    -0.010R; SL27/TP50 -0.225R; SL40/TP100 -0.231R.
  - ICT Judas: no robust setting in J1 and J4 (0/270 positive in both halves).
    J2 sells only SL27/TP100: n=153, +0.095R (+2.55 net pips), PF 1.14, 3/5
    months, 5/9 pairs. J3 sells only SL40/TP3R: n=305, +0.058R (+2.33 net
    pips), PF 1.10, 3/5 months, 7/9 pairs. Thin; fail the breadth test.
- In-sample optimization over thousands of settings: treat N1/N2 as candidates
  for forward testing only. Fixed 15-pip stops on index/BTC CFDs are sensitive
  to spread above the 2-pip cost line. Net R assumes equal money risk per trade
  across pairs; with fixed lots, large-stop pairs dominate the pip result.
- Gemini verdict: CAUTION, numbers check ok. N1 leans on an 8.6% win rate
  (variance risk); N2 wide stops break the 27-pip desk rule and October netR
  vs net-pip divergence shows scaling risk; ICT Judas fails breadth. Forward
  test only.
- Files: `out/optimize_notes_ict_report.md`, `out/optimize_notes_ict_summary.json`,
  `out/optimize_featured_trades.csv`, `out/gemini_review_optimize.md`.

## ADR + 3-Day Cycle + Quarters Theory (2026-12-22)

- `python3 btmm_desk/scripts/quarters_adr_3dc.py` (about 11 s) combines the
  three sources the CEO asked for: ADR(14) exhaustion (C3 ADR rejection),
  the BTMM 3-Day Cycle, and Quarters Theory (chapters 1-3: Large Quarters of
  250 pips, Large Quarter Points (LQP), overshoot 25 pips, End of Hesitation
  75 pips, Half Point 125 pips, whole numbers 100 pips, Three-Day Rule, trend
  waves).
- **Causal 3DC:** intraday filters use only yesterday's completed 3DC tag and
  run state: `prev_tag`, `exp_phase` (expected phase today), `dc_align`
  (expected Day 3 and trade fades the 2-day run). Today's final tag is never
  used; this removes the look-ahead bias in the earlier `focus_adr.py`
  breakdown by today's tag.
- **Quarters models:** Q_OVR (overshoot rejection at a LQP, target the LQP on
  the other side of the Large Quarter), Q_HES (hesitation-zone failure),
  Q_HALF (half-point failure), Q_3DAY (Three-Day Rule failure), Q_FAIL (early
  transition failure), Q_CONT (Large Quarter transition breakout), Q_WAVE
  (Trend Wave Failure + reversal trigger on a 75-pip zigzag, 100% extension).
  One signal per pair, side and UTC day. Grid: SL fixed 27/40/50/60 or
  extreme +3/+5/+10; TP 50/100/150, 1R/2R, native quarter target, nearest
  LQP; exits day / 24h / 3d. Train before 2026-11-01, test from 2026-11-01,
  cost 2 pips, worst-case fill, rank by net R.
- **Work split with Gemini:** Gemini read the chapters plus a train-only brief
  (test hidden), gave its findings and two picks; the engine ran them verbatim
  as Family G. Then Gemini reviewed the merged train+test results.
- **Results (18 weeks, 9 pairs):**
  - C3 ADR x 3DC x Quarters, best: filter `dc_skip2_adrnear` (not expected
    Day 2, ADR band within 25 pips of a LQP), SL 50, target nearest LQP,
    exit 3d: n=46, train +0.96R, test +0.73R, full +0.86R net (+42.8 pips,
    PF 3.36, win 37%), 5/5 months positive, 7/9 pairs, without best pair
    +0.56R. Broader alt `dc_day1`, SL=ext+3, TP100, day exit: n=123,
    train +0.65R, test +0.66R, full +0.65R (+18.9 pips, PF 1.92), 4/5 months,
    6/9 pairs.
  - Classic C3 baseline (all filters): SL40 TP150 day n=468, +0.25R net
    (+10.1 pips, PF 1.48); SL40 TP100 day +0.19R; SL27 TP50 day +0.08R.
  - Q_OVR `dc_skip2_adrnear` SL40 TP2R 3d: n=58, train +0.21R, test +0.45R,
    full +0.31R (+12.5 pips, PF 1.69), 4/5 months, 7/8 pairs.
  - Q_CONT `dc_align` SL40 qtarget 3d: n=84, train +0.46R, test +0.77R,
    full +0.58R (+23.2 pips, PF 1.81), 4/5 months, 6/9 pairs.
  - Q_FAIL `dc_align` SL40 qtarget 3d: n=62, train +0.86R, test +0.37R,
    full +0.68R (+27.1 pips, PF 1.95), 4/5 months, 6/9 pairs.
  - Q_HES `dc_align` SL40 TP150 day: +0.19R full (test only +0.04R, PF 1.06).
  - Q_HALF fails (PF 0.99, net pips negative). Q_3DAY has only 24 signals in
    18 weeks (15 trades featured, 4/4 months positive, 3/4 pairs; too small).
    Q_WAVE featured is near zero (+0.02R, PF 1.08, n=703); its stronger slices
    (adr_near n=29 +0.31R; dc_align n=40 +0.32R) are small samples.
  - Gemini picks: G1 = same C3 filter, SL50, nearest LQP, day exit: n=46,
    train +1.04R, test +0.44R (PF 2.09), full +0.76R (+38.2 pips, PF 3.77),
    5/5 months, 7/9 pairs (qualified). G2 = Q_FAIL `dc_align`, SL27, qtarget,
    3d: n=62, train +1.15R, test +0.30R (PF 1.33), full +0.83R (+22.4 pips,
    PF 2.04), 3/5 months, 4/9 pairs (not breadth-qualified).
  - Gemini final verdict: CAUTION, numbers check ok. Forward test G1/C3;
    drop Q_HALF and Q_WAVE. Biggest flaw: small n and pair concentration.
- Small samples and many settings tested: candidates for forward testing only.
- Files: `out/quarters_adr_3dc_report.md`, `out/quarters_adr_3dc_summary.json`,
  `out/quarters_adr_3dc_trades.csv`, `out/quarters_adr_3dc_features.json`,
  `out/gemini_brief_quarters_train.md`, `out/gemini_brief_quarters_merged.md`,
  `out/gemini_picks_quarters_reply.md`, `out/gemini_review_quarters.md`.

## Daily routine automation and $500K account plan (2026-12-22)

- Role limit: the daily plan and paper forward test place no orders and use
  the E8 key read-only. Since 2026-12-22 a separate NSDQ demo bot may place
  orders on the named E8 SIM demo account only (see the demo bot section).
- `daily_routine.py`: refreshes E8 data (read-only) when stale, builds the
  session map (yesterday's 3DC tag, expected phase today, ADR(14), ADR bands,
  gap band<->Large Quarter Point), scans today's 15m signals for the 5 tested
  plans, writes `out/daily_plan_<date>.md` + `.json` and `daily_plan_latest.*`.
  Watch mode: `python3 btmm_desk/scripts/daily_routine.py --loop 5` re-scans
  every 5 minutes (Ctrl+C stops).
- Plans (same settings as the tested featured rows):
  - C3-P (full risk): C3 ADR rejection, `dc_skip2_adrnear`, SL 50, nearest LQP, exit 3d.
  - C3-B (full risk): C3 ADR rejection, `dc_day1`, stop extreme+3, TP 100, day exit.
  - Q-OVR (half risk): `dc_skip2_adrnear`, SL 40, TP 2R, exit 3d.
  - Q-CONT (half risk): `dc_align`, SL 40, quarter target, exit 3d.
  - Q-FAIL (half risk): `dc_align`, SL 40, quarter target, exit 3d.
  - One trade per signal (if a signal passes two plans, first plan in order).
    Maximum 3 new trades/day. Q_HES/Q_HALF/Q_3DAY/Q_WAVE are paper only.
- `forward_test.py` (paper forward test, no orders): start 2026-12-22. Takes
  every plan signal from the start date, simulates exits on 15m candles
  (stop first, 2 pips cost), keeps unfinished trades OPEN (mark-to-market).
  Writes `trades/forward_test.csv`, `trades/forward_test_state.json`,
  `out/forward_test_report.md`. Default model: $500,000, 0.30% per 1R
  ($1,500; Quarter plans $750).
- $500K account plan (`account_plan.py`, `out/account_plan_500k.md`):
  target +$70,000 (+14.0%) in 2 months, drawdown limit $33,000 (-6.6%).
  - Tested plan portfolio (C3-P + C3-B full, Q-* half, de-duplicated):
    n=286, 71.9 trades/month, +31.83 weighted R/month, avg +0.443R,
    max DD -5.7R, max losing streak 10. Test-only: n=127, +34.16 R/month,
    avg +0.455R, max DD -4.5R.
  - Expectation: 0.22% risk per 1R (in-sample) or 0.20% (test-only) gives
    +14% in 2 months. At 0.30% risk per 1R: target 46.7R, drawdown limit 22.0R.
  - Bootstrap (20,000 paths, 2 months, 144 trades): in-sample edge 0.30% ->
    83.1% hit +14% before -6.6%, 0.0% breach; 0.40% -> 93.6% / 0.1%; edge
    halved 0.30% -> 33.3% hit / 1.9% breach, 0.40% -> 53.0% / 5.5%; edge
    zero: 0.40% -> 44.0% breach first, 0.50% -> 54.3% breach first.
  - Rules: start 0.30% per 1R; move to 0.35-0.40% only after 30+ forward
    trades confirm the edge; never above 0.50%. Max 3 trades/day. Stop the
    day after 2 losses. No new 3-day hold before the weekend. Pause and
    review if 30+ forward trades show weighted net R <= 0 or the account is
    -4.0% ($20,000). Do not raise risk to chase the target.
  - The $70k in 2 months is not predictable; the odds above are the optimistic
    in-sample case.
- Files: `out/daily_plan_latest.md`, `out/forward_test_report.md`,
  `trades/forward_test.csv`, `trades/forward_test_state.json`,
  `out/account_plan_500k.md`.

## NSDQ 5-minute 90-minute box experiment (2026-12-22)

- Data: E8 NSDQ 5m candles, 2026-08-04 07:35 .. 2026-12-22 07:30 (27,649 bars),
  in `data/nsdq_5m.json` (read-only price feed).
- Setup: 90-minute boxes aligned to UTC 00:00 (00:00-01:30, 01:30-03:00, ...).
  The prior clean box (18 bars) gives the box High and Low. Psychological
  numbers = whole hundreds (27,500, 27,600, ...). Tested: `reject`, `falsebreak`,
  `breakout`; filter box edge within 10/15/25 pts of a whole 100; sessions
  any / 07:00-21:00 / NY 13:30-20:00 / EU 07:00-11:30 UTC; stops fixed 20-80,
  signal bar extreme + 5, box edge + 5; targets fixed 10-75, 0.25R-1R, box
  midpoint, opposite box edge; exits box close / 12 bars / 6 bars. Entry at the
  signal 5m close, stop-first fill, 2 pts cost, one trade per box. Train <
  2026-11-01, test from 2026-11-01. Grid: 16,128 settings.
- Grid answer: 121 sized settings had win rate >= 75% in both halves; 405
  had positive average net points in both halves; **14** had win rate >= 75%
  in both halves AND positive net in both halves (13 also PF > 1 in both).
- Featured (robust 75% winner): **breakout of the prior box edge that is within
  10 pts of a whole 100, signal bar 13:30-20:00 UTC, stop 80 pts, target 20 pts
  (0.25R), exit at the current box close.** Train n=47, win 76.6%, avg +3.07
  pts, PF 1.29; test n=30, win 86.7%, avg +4.67 pts, PF 1.43; full n=77, win
  80.5%, TP hit 79.2%, avg +3.69 pts (+284 pts total), PF 1.35; 34 long / 43
  short; max 4 losses in a row; months: Aug +92.4, Sep -9.4, Oct +61.1,
  Nov +134.0, Dec +6.0 pts.
- Neighbour (more trades): edge within 15 pts of a whole 100: train n=72,
  win 75.0%, avg +2.22 pts, PF 1.20; test n=43, win 83.7%, avg +2.18 pts,
  PF 1.17.
- Break-even win rate at 80/20 after 2 pts cost = 82.0%; full sample 80.5%.
  Thin edge (~0.05R/trade), small samples, 16k settings searched: forward-test
  candidate only. `reject` was not robust; 75%-win settings without the NY
  breakout filter were negative.
- Verification: fast simulator vs naive bar-by-bar loop on the 77 featured
  trades: 0 mismatches. Look-ahead: box High/Low come from the prior completed
  box only.
- Files: `out/nsdq_5m_box_report.md`, `out/nsdq_5m_box_summary.json`,
  `out/nsdq_5m_box_trades.csv`.

## NSDQ box TradingView indicator + illustration PDF (2026-12-22)

- Indicator: `scripts/nsdq_box_breakout.pine` (Pine Script v5, `indicator`,
  overlay). Shows the featured NSDQ 5m box strategy: 90-minute boxes on the UTC
  00:00 grid, prior clean-box High/Low lines through the next box (teal when
  within 10 pts of a whole 100, gray when not), orange dotted whole-100 levels,
  BUY/SELL arrows at the signal close, entry/stop/target lines, simulated
  TP/SL/box-exit labels (2 pts cost, stop checked first) and an info table.
  Alerts: `NSDQ Box Breakout LONG` and `NSDQ Box Breakout SHORT`.
- It is an indicator, not a strategy: it marks signals and simulates results on
  the chart; it places no orders. Inputs: box 90 min, step 100 pts, near 10 pts,
  SL 80 pts, TP 20 pts, cost 2 pts, session 1330-2000 UTC (all changeable).
  Box grid and session are computed in UTC, so the chart timezone does not
  matter. Signals only on 5m closes up to bar 17 of the box (no last-bar
  signal, same as `nsdq_5m_box.py`), one trade per box, stop first.
- NOT compiled in TradingView yet (no TradingView in this sandbox): brackets,
  indentation and logic were checked by hand and against the Python engine.
  Paste it into Pine Editor on a 5-minute NSDQ chart and report any error line.
- PDF illustration for friends: `out/nsdq_box_strategy_illustration.pdf`
  (3 pages, A4 landscape): p1 rules in 6 steps + real 16 Dec 2026 chart
  (3 TP trades, +18 pts each) + KPI cards; p2 KPIs, equity curve, train/test
  table, points by month, how the test was done, limits; p3 TradingView setup
  steps, color legend, trade checklist, limits of the indicator.
- Charts: `out/figs/nsdq_box_example.png`, `out/figs/nsdq_box_equity.png`,
  `out/figs/nsdq_box_monthly.png`. Built by `scripts/make_nsdq_box_pdf.py`
  (needs matplotlib + reportlab, not in system Python: use a venv).
- Numbers on the PDF come from `out/nsdq_5m_box_trades.csv` and
  `out/nsdq_5m_box_summary.json`: 77 trades, 80.5% win, +3.69 pts/trade,
  PF 1.35, TP 61 / SL 7 / box exit 9, max 4 losses in a row, break-even win
  rate 82.0%. In-sample, illustrative, not financial advice.
- Files: `scripts/nsdq_box_breakout.pine`, `scripts/make_nsdq_box_pdf.py`,
  `out/nsdq_box_strategy_illustration.pdf`, `out/figs/nsdq_box_*.png`.

## Cross-symbol test of the NSDQ box rule (2026-12-22)

- Question: does the featured NSDQ box + round-number rule work on the other
  watchlist symbols? Data: E8 5m candles, 140 days requested (2026-08-04 08:20
  .. 2026-12-22 08:15 UTC): DOW, SP, NIKKEI, DAX, BTCUSD, GBPUSD, GBPJPY, GBPCHF
  in `data/5m_<SYMBOL>.json`; NSDQ control from `data/nsdq_5m.json`.
- Method: same rule shape (90-min UTC boxes, prior clean-box High/Low breakout,
  signal opens 13:30-20:00 UTC, one trade per box, no last-bar signal, stop
  first, exit box close). NSDQ fractions kept: near 0.10R, stop 0.80R, target
  0.20R, cost 0.02R. Round step R per symbol: NSDQ 100, DOW 100, SP 25,
  NIKKEI 500, DAX 50, BTCUSD 500, FX 50 pips. Control: NSDQ reproduced exactly
  (n=77, 80.5%, +3.69 pts, PF 1.35).
- Featured results (full 20 weeks): NSDQ +3.69 pts/trade (PF 1.35); NIKKEI
  +13.41 pts (n=73, win 65.8%, PF 1.33; train +0.65 PF 1.01, test +45.00
  PF 2.41; Nov +805 = 82% of total, Sep -637; TP/SL/box 42/1/30); DAX
  +2.35 pts (n=65, win 73.8%, PF 1.57; train +0.32 PF 1.06, test +6.62
  PF 4.39; Nov +135 = 88% of total); DOW -6.00 pts (n=76, PF 0.68); SP -1.17
  pts (n=80, PF 0.70); BTCUSD -5.26 USD (n=81, PF 0.91); GBPUSD -1.39 pips
  (n=60, PF 0.66); GBPJPY -3.23 pips (n=65, PF 0.54); GBPCHF -2.08 pips
  (n=59, PF 0.42).
- Neighbourhood check (36 combos: near 5-25% R x stop 0.6-1.0R x target
  15-25% R): positive in both halves = NSDQ 12, NIKKEI 10, DAX 17; 0 for
  DOW, SP, BTCUSD and all FX pairs. Round-grid check: NSDQ loses on R=50 and
  R=200 (only 100 works); NIKKEI positive only at R=500 and R=1000; DAX only
  at R=50; DOW loses at 50-200; SP loses at 10-100; BTCUSD loses at 100-1000;
  FX negative at 10-100 pips.
- Verdict: the strategy does not transfer cleanly. Only NIKKEI (R=500) and
  DAX (R=50) are positive besides NSDQ, and both are thin, test-driven (flat
  train half, one strong month, very few stop-outs) and grid-specific. Keep
  NSDQ as the only tested candidate. Paper forward test only for NIKKEI/DAX,
  no real risk.
- Verification: engine reproduces NSDQ exactly; 4 sample trades (NIKKEI, DAX,
  DOW, GBPUSD) checked bar-by-bar against raw candles: result, exit time and
  net points match.
- Files: `out/multi_symbol_box_report.md`, `out/multi_symbol_box_summary.json`,
  `out/multi_symbol_box_trades.csv`, `scripts/multi_symbol_box.py`,
  `scripts/fetch_multi_5m.py`, `data/5m_*.json`.

## NSDQ whole-100 box rule, 6-month retest (2026-12-22)

- Request: the whole-100 numbers always act as the box High and Low; no lines
  at actual price highs/lows. After each 90 minutes, snap the range it created
  to whole 100s and draw the box on those levels.
- Rule tested: 90-min UTC boxes (clean = 18 bars). Reference box snapped:
  Box Low = floor(low/100)*100, Box High = ceil(high/100)*100 (median range
  114 pts -> 54% of boxes 200 pts wide). Next box: first 5m close above Box High
  = BUY, below Box Low = SELL; signals 13:30-20:00 UTC; one trade per box; no
  last-bar signal; SL 80 / TP 20 / cost 2 / exit at box close; stop first.
- Data: E8 NSDQ 5m, 220 days fetched (2026-05-17 .. 2026-12-22) in
  `data/nsdq_5m_6m.json`; test window 2026-06-22 00:00 .. 2026-12-22 00:00 UTC
  (36,155 bars, 1,911 clean boxes). Train before 2026-10-01, test from 2026-10-01.
- Result (whole-100 box rule, 6 months): n=245, win 73.5%, avg -4.51 pts/trade,
  total -1,106.1 pts, PF 0.74, TP/SL/box 179/46/20, max 5 losses in a row.
  Train n=117, 76.1% win, -1.39 pts, PF 0.91; test n=128, 71.1% win, -7.37 pts,
  PF 0.63. Months: Jun +52.0, Jul -148.8, Aug -221.4, Sep +155.5, Oct -524.9,
  Nov -126.0, Dec -292.4 pts. Long 113 / short 132 (both negative).
- Other whole-100 definitions on the same 6 months: nearest whole 100 (n=403,
  -3.80 pts, PF 0.78); whole numbers the range traded through, ceil(low) to
  floor(high) (n=287, -5.12 pts, PF 0.73); 100-bins floor(low) to floor(high)
  (n=459, -4.74 pts, PF 0.74). All negative.
- Old rule on the same 6 months (actual box High/Low, edge within 10 pts of
  whole 100): n=95, win 82.1%, +4.83 pts/trade, +458.6 pts, PF 1.49; train 47
  trades +5.48 pts PF 1.63, test 48 trades +4.19 pts PF 1.39; months positive
  except Sep (-9.3). Old box without the near-100 filter: n=441, -6.14 pts,
  PF 0.67. Control: old rule on the old Aug-Dec window still reproduces the
  featured result (n=77, 80.5%, +3.69 pts, PF 1.35).
- Sensitivity (whole-100 box rule): 90 settings (SL 40-120 x TP 10-40 x exit
  box/12/6 bars), all sized, 0 positive in both halves.
- Verdict: the whole-100-edged box version does NOT work over 6 months on NSDQ.
  The old near-100 filter on actual box High/Low stays the only positive
  version (+458.6 pts, PF 1.49 over 6 months).
- Verification: 3 trades re-checked bar-by-bar against raw candles (box
  enclosing, first breakout bar, result, exit time, net all match); all 245
  trade boxes are whole-100 levels with High > Low.
- Files: `out/nsdq_whole_box_report.md`, `out/nsdq_whole_box_summary.json`,
  `out/nsdq_whole_box_trades.csv`, `out/figs/nsdq_whole_box_6m.png`,
  `scripts/nsdq_whole_box.py`, `data/nsdq_5m_6m.json`.

## Profit comparison - 6 months, all rules and symbols (2026-12-22)

- One like-for-like comparison on the same 6-month window (2026-06-22 00:00 ..
  2026-12-22 00:00 UTC), same split (train before 2026-10-01), cost 2% of R,
  stop-first, exit at box close. Profit in native units, in R (1R = one stop
  loss) and in USD if every trade risks $100 (1R = $100). Data: `data/nsdq_5m_6m.json`
  + `data/5m6m_<SYMBOL>.json` (8 symbols, 220-day E8 5m fetch).
- NSDQ rule versions (SL 80 / TP 20 / cost 2): old rule (actual box High/Low,
  edge within 10 pts of whole 100): 95 trades, 82.1% win, +4.83 pts/trade, total
  +458.6 pts = +5.73R = +$573 at $100 risk, PF 1.49, 6/7 months positive
  (train +3.22R, test +2.51R, TP/SL/box 77/8/10). New whole-100 box rule: 245
  trades, 73.5% win, -4.51 pts/trade, total -1,106.1 pts = -13.83R = -$1,383,
  PF 0.74. Other snap versions: traded-through -1,469.3 pts (-$1,837), nearest
  -1,531.1 (-$1,914), 100-bins -2,174.2 (-$2,718), old box no filter -2,707.4
  (-$3,384). Swing old -> new: 1,564.7 pts.
- Featured old rule on all 9 symbols, same 6 months ($100 risk per trade): NSDQ
  +$573 (+5.73R), DAX +$289 (+2.89R), NIKKEI +$164 (+1.64R), GBPUSD -$138,
  GBPCHF -$303, SP -$548, GBPJPY -$670, BTCUSD -$706, DOW -$1,143. DAX/NIKKEI
  are test-driven (train -0.78R / -0.96R, test +3.66R / +2.60R); NSDQ is positive
  in both halves.
- Overall basket, all 9 symbols with the old rule, every trade risking $100:
  819 trades, 62.1% win, -24.82R = -$2,482 (average -0.030R per trade). Without
  NSDQ: 724 trades, -30.55R = -$3,055.
- Verdict: in money terms the old NSDQ rule is the only version positive in both
  halves (+$573 at $100 risk); the whole-100 box change costs 1,564.7 pts over
  the same 6 months; the wider watchlist basket loses $2,482. Keep the NSDQ old
  rule; paper forward test only.
- Files: `out/profit_comparison_report.md`, `out/profit_comparison_summary.json`,
  `out/profit_comparison_trades.csv`, `out/figs/profit_comparison.png`,
  `scripts/profit_comparison.py`, `data/5m6m_*.json`.

## NSDQ morning timing window - 7:10-8:25 box, entries from 8:30 NY (2026-12-22)

- Question: is the 7:10-8:25 a.m. New York box (High/Low) + a few minutes gap +
  entries from 8:30 a.m. profitable on NSDQ? Same 6 months (2026-06-22 00:00 ..
  2026-12-22 00:00 UTC), same split (train before 2026-10-01), New York local time
  with daylight saving (7:10 NY = 11:10 UTC in summer, 12:10 UTC in winter).
- Rule: box = High/Low of 7:10-8:25 NY (15 five-minute bars; 131 clean weekdays,
  no missing bars); no entries 8:25-8:30; first 5m close above box High = BUY /
  below box Low = SELL from 8:30 NY; old near-100 filter (box edge within 10 pts
  of a whole 100); SL 80 / TP 20 / cost 2; exit at 10:00 NY or SL/TP first (stop
  first); one trade per day. The 10:00 end is an assumption: a 90-minute trade
  window, same length as the old trading box.
- Result (primary, near-100): 32 trades, 84.4% win, +3.90 pts/trade, +124.9 pts
  = +1.56R = +$156 at $100 risk per trade, PF 1.35, TP/SL/window exit 27/4/1, max
  loss streak 2, 4/7 months positive (Jun +90, Jul +90, Aug -10, Sep -79.1,
  Oct -46, Nov +72, Dec +8). Train n=19, +4.78 pts/trade, PF 1.46; test n=13,
  +2.62 pts/trade, PF 1.21. Long 11 trades -2.0 pts; short 21 trades +126.9 pts.
  Days with a box edge near 100: 57 of 131; days with a breakout: 32.
- Comparison (same 6 months): old UTC 90-min rule +458.6 pts (95 trades, +5.73R,
  +$573 at $100 risk, PF 1.49); new timing near-100 +124.9 pts (32 trades, +$156,
  PF 1.35); new timing with no round filter -18.5 pts (123 trades, PF 0.99). The
  recomputed old rule control matches (+458.6 pts, 95 trades).
- Sensitivity (near-100): window end 8:40 -80.8, 8:50 -79.7, 9:00 -90.1, 9:30
  -11.9, 10:00 +124.9, 10:30 +202.0, 11:00 +187.0, 12:00 +138.0, 15:00 +120.0.
  Start 8:35 +62.1, 8:40 +197.6, 8:50 -51.4, 9:00 -235.0. Box 7:00-8:25 -184.4;
  7:10-8:30 +188.9; 7:15-8:25 +158.0. 30-min exit +38.5; 60-min exit = window close
  +124.9 (80/20 stop/target resolves fast).
- Verdict: the new timing window is positive in both halves but small and thin
  (32 trades, +$156 at $100 risk) and weaker than the old UTC 90-minute rule
  (+$573). Keep the old rule; paper forward test only.
- Files: `out/nsdq_timing_window_report.md`, `out/nsdq_timing_window_summary.json`,
  `out/nsdq_timing_window_trades.csv`, `out/figs/nsdq_timing_window.png`,
  `scripts/nsdq_timing_window.py`, `data/nsdq_5m_6m.json`.

## NSDQ 8:00-9:00 box + horizontal lines, 30-minute intervals (2026-12-22)

- Question: test 30-minute intervals with one dedicated box 8:00-9:00 a.m. NY
  and horizontal lines (box High/Low) from that box. Same 6 months (2026-06-22
  .. 2026-12-22 UTC), same split (train before 2026-10-01), New York local time,
  DST aware (8:00 NY = 12:00 UTC in summer, 13:00 UTC in winter).
- Box: High/Low of the 12 five-minute bars 8:00-9:00 NY; 131 clean weekdays, no
  missing bars; median range 107 pts (p25 81, p75 157); 50 days with a box edge
  within 10 pts of a whole 100.
- Primary (one trade per 30-minute interval, old-rule shape): lines fixed at 9:00
  NY; 30-min intervals 9:00-15:00 NY; in each interval first 5m close above Box
  High = BUY / below Box Low = SELL; no signal on last bar of interval; one
  trade per interval; near-100 filter; SL 80 / TP 20 / cost 2; exit at interval
  close or SL/TP first; stop first.
- Primary result: FAILS - 323 trades, 63.5% win, -7.60 pts/trade, -2,453.7 pts
  = -30.67R = -$3,067 at $100 risk per trade, PF 0.59, TP/SL/interval close
  188/44/91, max loss streak 5, 0/7 months positive; train 172 trades -9.08
  pts/trade PF 0.53, test 151 trades -5.91 PF 0.66. No filter: 1,244 trades,
  -6,174.3 pts = -$7,718, PF 0.70. Negative at every window end (10:00-16:00),
  every interval length (15-90 min) and every box window tested.
- Variant (one trade per day: first breakout after 9:00 NY, hold to SL/TP or
  15:00 NY, near-100): 40 trades, 85.0% win, +3.00 pts/trade, +120.0 pts =
  +1.50R = +$150 at $100 risk, PF 1.24, 5/7 months positive; train 20 trades
  +8.00 pts/trade PF 1.98, test 20 trades -2.00 pts/trade PF 0.88 (test half
  negative). No filter: 125 trades, -902.3 pts, PF 0.65. Box-window sensitive
  (7:00-8:00 -462.0; 8:00-8:30 -316.0; 8:00-9:00 +120.0; 8:00-9:30 +212.0;
  8:00-10:00 -68.0).
- Controls recomputed on the same data and match: old UTC 90-min rule +458.6 pts
  (95 trades), 7:10-8:25 NY timing rule +124.9 pts (32 trades). All 323 primary
  and 40 one-per-day trades re-checked bar-by-bar from raw candles (match
  323/323 and 40/40; no overlapping trades).
- Verdict: trading every 30-minute interval off one 8:00-9:00 box loses money
  (PF 0.59). Only the one-trade-per-day + near-100 version is slightly positive
  (+$150 at $100 risk) but the test half is negative. Neither beats the old UTC
  90-minute rule (+$573). Paper forward test only.
- Files: `out/nsdq_box_30min_report.md`, `out/nsdq_box_30min_summary.json`,
  `out/nsdq_box_30min_trades.csv`, `out/nsdq_box_30min_oneperday_trades.csv`,
  `out/figs/nsdq_box_30min.png`, `scripts/nsdq_box_30min.py`, `data/nsdq_5m_6m.json`.

## NSDQ demo bot - CEO override (2026-12-22)

- **CEO override:** the manual-only Golden rule is overridden for one bot only:
  `scripts/nsdq_demo_bot.py` may place orders on the named E8 Markets SIM demo
  account (`SIM-MXVC10Y1F1FC`; account UUID hard-coded in the script). No live,
  funded or other account orders. All other desk work stays research only.
- **Account at start:** ACTIVE demo, balance $199,124.78, equity $200,000.00,
  daily room 4.00 pp, total room 5.56 pp, 0 open positions, 0 working NSDQ
  orders. E8 contract size for NSDQ is 5 USD per point per lot (confirmed by
  the position payload and canary P&L).
- **Default strategy (`0800_30m`, the last tested rule):** box High/Low of
  08:00-09:00 New York (DST aware, 12 five-minute bars, clean day). Horizontal
  lines fixed at 09:00 NY. 30-minute intervals 09:00-15:00 NY. In each
  interval, first 5m close above Box High = BUY, first 5m close below Box Low
  = SELL; the signal bar must close at least 5 minutes before interval end.
  Round filter: the traded edge is within 10 pts of a whole 100. One trade per
  interval. SL 80 pts, TP 20 pts. Exit at interval close if still open. Entry
  only after a closed 5m bar (the forming bar is dropped).
- **Backtest warning:** this exact rule LOST over 6 months: 323 trades, 63.5%
  wins, -2,453.7 pts (-30.67R, -$3,067 at $100 risk), PF 0.59. The bot is on
  demo for forward testing. Selectable tested rules: `0800_daily` (+120.0 pts,
  40 trades, PF 1.24, test half negative), `0710_daily` (+124.9 pts, 32 trades,
  PF 1.35), `90m_utc` old rule (+458.6 pts, 95 trades, PF 1.49, positive in
  both halves; best tested).
- **Orders:** market order with attached stop loss 80 pts and take profit 20
  pts (mandatory brackets). Deterministic `clientOrderId`
  (`btmm-<strategy>-<date/time>`), checked for duplicates before placement; no
  blind retry after a timeout. Time exits use `e8_position_close`. One bot
  instance at a time (lock file). `--arm` is required; without it the bot is a
  dry run and places no orders.
- **Risk and guards:** default 0.10% of balance per trade (~0.49 lots, ~$196
  risk at $199k). Hard caps in code: 0.25% of balance, $500, 1.00 lot (1R at
  80 pts = $400 per lot). Maximum 12 trades/day. No entry if an NSDQ
  position/order is open, daily room < 2.0 pp, total room < 3.0 pp, custom
  daily loss <= -1.0%, or market closed. Trip wire: 3 consecutive losing
  trades disables the bot; manual `--reset-trip` required. A limit breach or
  an orphan NSDQ position/order also disables the bot.
- **Reconcile:** state is `trades/nsdq_bot_<strategy>[_dryrun]_state.json`;
  trades append to `trades/nsdq_bot_<strategy>[_dryrun]_trades.csv`; log is
  `out/nsdq_bot.log`. On startup the bot checks the server (accounts, limits,
  positions, orders) and imports today's `clientOrderId`s so a restart does
  not duplicate a trade. If an NSDQ position/order exists without state, it
  disables itself for manual review.
- **Running on the phone (moved 2026-12-22 11:33 UTC):** the live armed bot runs
  on the Android phone in Termux as the termux-services service
  `btmmhack-nsdqbot` (folder `~/btmmhack-bot`, same script, key in
  `~/btmmhack-bot/e8_api_key` mode 600, `tzdata` pip package for the NY clock).
  The workspace copy was stopped (PID 32577) before the phone start, and the day
  state was copied over so today's trades are not repeated. Only one copy may
  run at a time. The service starts at phone boot through the btmmhack boot
  script. On a clean exit (trip wire / disabled) it stays down until a person
  runs `sv up`. Logs: `~/btmmhack-bot/out/nsdq_bot.log` and
  `$PREFIX/var/log/sv/btmmhack-nsdqbot/current`. Phone commands from here:
  - `sh termux-link/vm/connect.sh u0_a349 'sv status $PREFIX/var/service/btmmhack-nsdqbot'`
  - `sh termux-link/vm/connect.sh u0_a349 'cd ~/btmmhack-bot && E8_API_KEY="$(cat e8_api_key)" python3 scripts/nsdq_demo_bot.py --status'`
  - `sh termux-link/vm/connect.sh u0_a349 'cd ~/btmmhack-bot && E8_API_KEY="$(cat e8_api_key)" python3 scripts/nsdq_demo_bot.py --check'`
  - stop: `sh termux-link/vm/connect.sh u0_a349 'sv down $PREFIX/var/service/btmmhack-nsdqbot'`
  - start after a stop or trip reset: `sh termux-link/vm/connect.sh u0_a349 'sv up $PREFIX/var/service/btmmhack-nsdqbot'`
  - The workspace `python3 btmm_desk/scripts/nsdq_demo_bot.py ...` commands are
    for dry run, checks and local tests only (do not run a second `--arm` copy).
- **Live status page + Android widget (2026-12-22):**
  https://btmmhack-alerts.btmmhack.workers.dev/bot (JSON `/api/bot`), read
  only, demo only, no orders. The phone service `btmmhack-botstatus` runs
  `~/btmmhack-bot/scripts/bot_status_publisher.py` (source
  `alerts/bot_status_publisher.py`) and posts the bot state, log events,
  today's closed P&L and session info every 10 s to the alert Worker
  (`x-bot-key`; key in `~/btmmhack-bot/bot_publish_key` mode 600). The Worker
  module `alerts/bot_status.mjs` stores it in the D1 database `btmmhack_bot`
  (no extra KV writes); a status older than 45 s is STALE. The Android widget
  app (`android/btmm-bot-widget/`, plain Java, APK copied to the phone as
  `~/storage/downloads/BTMMBotWidget.apk`) polls `/api/bot` every 15 s through
  a foreground service. The widget is a resizable 4x3 table (v1.3, Market
  Maker look): rows use weights so the table fills any size, and text plus
  padding scale with the widget size on resize (minimum 180x110 dp). Opening
  the app, tapping Start live updates, adding and resizing the widget need
  the user's taps; full steps and limits are in `alerts/README.md`.
- **Flatten button on the widget (2026-12-22 22:35 UTC):** the widget table
  header `OPEN` is now `FLATTEN`. Tapping the cell (or its header) opens a
  confirm dialog (`FlattenActivity`). With a LIVE status and an open NSDQ
  trade, `Flatten now` posts `POST /api/bot/flatten` (flatten key in the APK)
  and the Worker queues a close-only command (D1 table `bot_command`, 60 s
  TTL, refused when the status is stale or the bot is off / dry run). The
  armed phone bot polls `GET /api/bot/command` (every 3 s in a trade, 10 s
  flat), closes the NSDQ position with `e8_position_close`, cancels working
  NSDQ orders with `e8_order_cancel`, records its own trade as `FLATTEN`,
  and acks with `POST /api/bot/command/ack`; the dialog polls `/api/bot` and
  shows `Flat` when the trade is gone. Close-only on the E8 SIM demo account:
  the bot never calls `e8_order_place` on a command; the Worker has no E8
  trading call for it. Old bot file kept as
  `~/btmmhack-bot/scripts/nsdq_demo_bot.py.bak-2026-12-22-v1`; service
  restarted 22:35:49 UTC (pid 5983). Widget APK v1.3 (versionCode 4) sha256
  `109fefd28077c540754ec169c7ce3e16bba69fcb38d511753ad3d0a845f97344`
  copied to the phone, installer opened. Checks: `bot-test.mjs` 52/52,
  other alert tests pass, local fake-E8 Python tests pass, live flatten
  while flat (`FLATTEN OK ... already flat`, ack cleared, bot live, state
  `lastCmdId`). Not checked: widget update tap, dialog display, a real close
  of an open position (bot was flat), installed version on the phone.
- **Commands:**
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --check`
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --selftest`
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --strategy 0800_30m` (dry run)
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --strategy 0800_30m --arm` (demo orders)
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --status`
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --reset-trip`
  - `python3 btmm_desk/scripts/nsdq_demo_bot.py --canary` (one 0.01-lot test order, closes immediately)
  - Workspace stop (only for a bot started here): `kill $(cat btmm_desk/trades/nsdq_bot.pid)`.
    The live bot is stopped on the phone with `sv down` (see the phone bullet above).
- **Checks done:** selftest matched all 4 backtests exactly (323 / -2,453.7;
  40 / +120.0; 32 / +124.9; 95 / +458.6). Live step replay scheduled 325, 42,
  32, 95 signals in dry run; the 2 extra 8:00-box signals are early-close days
  and are blocked live by the `isMarketOpen` guard. Two 0.01-lot canary orders
  on the demo: both filled, both protective orders attached (TP/SL VALIDATED),
  both closed flat, P&L -$0.0835 and -$0.0435. The second canary was routed
  through the bot's own time-exit and CSV bookkeeping and matched. `--check`
  passed; trip-wire logic tested with 3 synthetic losses. On the phone
  (2026-12-22 11:32 UTC): `--selftest` matched all 4 rules exactly, `--check`
  passed (0 positions, 0 orders), and the armed service started with
  `BOT START ... lots=0.49`.
- **Limits / not checked:** no live trading. The live bot now runs on the phone
  under termux-services; if the service stops, check
  `$PREFIX/var/log/sv/btmmhack-nsdqbot/current` and start it with `sv up`.
  No live market signal has fired since the move yet. It does not know
  exchange holiday early closes; on an early-close day a time exit can fail
  because the market is closed. The attached SL/TP stays on the position and
  the bot disables itself after failed close attempts for manual action. No
  news filter, no slippage model beyond E8 fills, no cross-strategy
  coordination. Simulated past results do not promise future profit. Not
  financial advice.

## 3x ADR + Peak Formation tracker (2026-12-22, built and live)

- **Status:** built and deployed (tracker version 3). Research logger only:
  no orders, no stops, no costs. Page:
  https://btmmhack-alerts.btmmhack.workers.dev/tracker (JSON `/api/tracker`).
  Runs as module `alerts/adr_tracker.mjs` inside the existing alert Worker
  `btmmhack-alerts` (cron every 2 min). Reuses the weekly 1m pull and adds one
  40-day 15m pull + today's 1m pull once per UTC day per pair (about 24 extra
  E8 calls/day for 12 pairs); same KV key, no extra KV writes.
- **Live check 2026-12-22 14:18-14:30 UTC:** deploy.sh exit 0 (uploaded
  `worker.mjs` + `adr_tracker.mjs`; fixed deploy.sh URL double-slash bug and
  empty-reply retry). `/api/tracker` ok, version 3, 12/12 pairs, ADR(14) pips
  match rolled-up local data, 5 boot events, 0 live events, pair errors `[]`,
  fatal `null`; cron `lastRun` advanced every 2 minutes. `/tracker` renders
  12 cards, week panel, event log and rules in the browser preview; tabs and
  console clean. WTI has no confirmed cycle yet.
- **Selected pairs:** GBPAUD, GBPCAD, GBPCHF, GBPJPY, GBPNZD, GBPUSD, DAX, DOW,
  NSDQ, SP, WTI, BTCUSD (same selection as the weekly alerts).
- **Rules (causal, closed candles only):**
  - Day = UTC day rolled up from E8 15m candles; complete day = first bar at
    00:00 UTC, bars >= 60% of median, ended. ADR(14) = mean high-low of the
    previous 14 complete days. E8 D candles are never used.
  - Ladder = day open +/- 0.5, 1, 1.5, 2, 2.5, 3.0 x ADR(14). First 1m touch
    per band side; touch price = close of the touch 1m bar; entryTs = touch
    bar close. Push alerts only for 1x, 2x, 3x hits.
  - **PFH:** a 5-day high made within the last 2 UTC days, then a closed 15m
    candle closes >= 0.35 x ADR below that high AND below EMA50(15m). **PFL**
    is the mirror (fresh 5-day low, close >= 0.35 x ADR above and above EMA50).
  - **3-day cycle levels I / II / III:** price travels 0.5 / 1.0 / 1.5 x
    ADR(at peak) from the confirmed peak in the cycle direction. A new 5-day
    extreme in the cycle direction replaces the peak and resets its levels.
    **An opposite peak can confirm only after Level III is reached.**
  - **Level III + ADR event:** the day first touches a 1.5x ADR band while the
    cycle already has Level III reached (one per day/pair). Paper direction =
    fade at the touch side.
  - **Paper outcomes:** MFE/MAE in ADR units (1.0 = one ADR(14)) after entry,
    in fade/cycle direction, at 1h, 2h, EOD, 1d, 3d; plus back-to-open and
    EOD-close-inside-band for ADR touches. Each horizon average uses only
    events where that horizon has ended (`done1h/done2h/doneEod/doneD1/doneD3`);
    running partials stay out of averages. The 1d result stops at entry + 1d.
  - M/W and H&S stay human review. The page only sets `chopCandidate` when,
    after a >=1.5x touch, the last four closed 15m bars stay inside 0.35 x ADR.
- **Alerts and phone:** tracker alerts have `type: "tracker"`, event types
  `adr_touch`, `new_peak`, `cycle_level`, `level3_confluence`, id
  `al-<eventId>`. Boot touches (today's existing touches at first start) get
  `boot: true`, no push, and are excluded from live/week stats. The Termux
  client on the phone was updated 2026-12-22 14:29 UTC to show tracker alerts
  from `a.title` / `a.body`; tested on the phone (title/body printed, one
  process, pid 10779). ntfy push is still rate-limited often (HTTP 429); the
  phone client polls `/api/status` every 15 s.
- **Key finding - rule fix from the 6-month study:** the first draft (5-day
  extreme + 0.35 ADR close + EMA50, any flip) gave 8,594 PFH/PFL peaks over
  1,341 symbol-days (about 6.4 per symbol-day, median cycle ~2 hours), not a
  3-day cycle. Freshness alone gave 1,575 peaks. Adding the Level III flip gate
  gave 260 peaks (~29 per symbol over 6 months), median cycle length 5.76
  calendar days, median peak -> Level III 3.68 days. Because a flip requires
  Level III, "L3 reversed" is tautological and is not reported as a finding.
- **6-month study** (`scripts/adr_peak_study.mjs`; outputs
  `out/adr_peak_study.{md,json}`, `out/adr_peak_events.csv`,
  `out/adr_peak_days.csv`): E8 5m data, 9 symbols, 1,341 symbol-days through
  2026-12-21. Evaluated days and 13 3x ADR touches (2 UP / 11 DOWN) match the
  5m ladder study exactly. 100 days (7.5%) had any >=1.5x ADR touch; 48 of
  those 100 (48%) were at Level III before the first >=1.5x touch (46 aligned
  with cycle direction); 6 of 13 3x touches were at Level III. Cycle phase at
  first >=1.5x touch: PEAK 35, Level I 7, Level II 10, Level III 48 days.
  Asian range (00:00-07:00 UTC range / ADR): mean 0.687 on >=1.5x days vs
  0.419 other days; top quartile had a >=1.5x touch on 16.1% of days vs 2.4%
  in the bottom quartile (7 of 13 3x days in Q4). 129 of 174 >=1.5x touches
  were in the New York session. Descriptive only: small sample, one regime.
- **Gemini review** (`out/gemini_brief_adr_tracker.md`,
  `out/gemini_review_adr_tracker.md`; first call HTTP 503, retry passed):
  CAUTION, numbers check ok. Flags: Level III flip gate is tautological for
  "L3 reversed"; 3x sample is thin (13); 74% of >=1.5x touches in New York
  (session bias); wants forward log evidence on aligned Level III + 1.5x/3x
  events and the Asia Q4 filter. No look-ahead reported.
- **Weekly report / forward log:** `python3 btmm_desk/scripts/adr_tracker_weekly.py`
  fetches `/api/tracker` (read-only, no keys) and writes
  `out/adr_tracker_weekly.md` and `trades/adr_tracker_events.csv`. No automatic
  weekly scheduler; run it by hand or read the live week panel on `/tracker`.
- **Checks:** `node alerts/tracker-test.mjs` 69/69 pass; `node alerts/test.mjs`
  34/34; `node alerts/test-e2e.mjs` 78/78; `bash alerts/deploy.sh` exit 0;
  live `/api/tracker` ok and browser page checked; phone client import test
  passed. **Not checked:** no live tracker event has fired since the version 3
  boot yet (only 5 boot events), so a real live tracker notification on the
  phone was not observed; ntfy push failures continue. Not financial advice.

## Peak Formation timeframe study (2026-12-22, research only, no rule change)

- **Question:** the live tracker confirms Peak Formation High/Low (PFH/PFL)
  on 15m bars. The Sole Trader reported that 15m "mixes up" the signals: on
  22 Dec the tracker showed all 6 GBP pairs UP, while the bigger high of
  about 2 weeks ago (9 Dec for GBPUSD/GBPJPY) still has a DOWN formation on
  the higher timeframes. Which timeframe is more accurate?
- **Script / outputs:** `scripts/pf_timeframe_study.mjs` ->
  `out/pf_timeframe_study.md`, `out/pf_timeframe_study.json` (read-only, no
  network). Same causal `replayCycle` rule (5 UTC day extreme, fresh within
  2 days, close >= 0.35x ADR or 15 pips back AND beyond EMA50(TF), opposite
  flip only after Level III) replayed on closed 15m/30m/1h/2h/4h/1D bars from
  E8 5m candles; 12 symbols (DOW, NSDQ, SP, NIKKEI, DAX, BTCUSD + 6 GBP
  pairs), 1,680 complete symbol-days, 1,467 confirmed peaks. GBPAUD/GBPCAD/
  GBPNZD 5m data (180 d) was fetched from E8 with `fetch_multi_5m.py` for
  this study; WTI has no 6m 5m file and is not included. Daily ADR context
  is the same for all timeframes.
- **Peak quality (pooled):** flips 317 (15m) / 307 (30m) / 288 (1h) / 262
  (2h) / 220 (4h) / 73 (1D) = 5.66 / 5.48 / 5.14 / 4.68 / 3.93 / 1.30 per
  symbol-month; median cycle 6.2 / 6.4 / 6.6 / 7.0 / 7.2 / 18.0 days; median
  confirm delay 5.3 / 8.5 / 12.5 / 18.0 / 24.0 / 24.0 h. Peak holds 3 days
  43.5% / 53.3% / 63.9% / 70.2% / 70.9% / 74.0%; Level III reach 36.9% /
  45.0% / 54.9% / 65.6% / 70.5% / 72.6%. Forward 3 days from the confirmation
  close (ADR units): edge (MFE-MAE) -0.04 / -0.07 / -0.01 / -0.01 / -0.09 /
  -0.19; right direction 48.0-51.7%; "+1 ADR before -0.5 ADR" 22.5-25.2%
  (2h best 25.2%, 15m 24.3%, 1D 19.2%). No timeframe has an edge from the
  confirmation close.
- **Agreement (15m bar closes, both in a cycle):** 15m vs 30m 93.4%, vs 1h
  81.0%, vs 2h 66.2%, vs 4h 54.4%, vs 1D 51.2%; 1h vs 2h 81.5%; 2h vs 4h
  74.8%.
- **15m filter test:** 15m flips with price on the same side of the 2h EMA50
  n=41, edge3 +0.58, holds 63.4%, trade 39.0% vs conflict n=276, edge3 -0.13,
  trade 22.1%; 1h EMA50 agree n=36, edge3 +0.48, trade 41.7% vs -0.10 /
  22.1%. When the higher-TF cycle already matched: 1h n=24 edge3 +0.76, 4h
  n=81 +0.16, 1D n=109 -0.36. Small counts: filter only, not a system.
- **GBP now (21 Dec complete day; live tracker 22 Dec all six UP on 15m):**
  the 9 Dec high (GBPUSD 1.30626, GBPJPY 210.580) still has 2h PFH cycles
  DOWN (both confirmed 10 Dec, L3) and GBPJPY 4h/1D DOWN; GBPUSD 1D DOWN
  from 1.35031 (4 Nov). GBPUSD 15m-1h UP (PFL 1.27145, 17 Dec); GBPJPY
  15m-1h UP (PFL 205.415, 17-18 Dec). GBPAUD 30m-4h DOWN (PFH 11 Dec, peak
  1.99949 on 16 Dec); GBPCAD 4h/1D DOWN (1.86708, 10 Dec); GBPNZD 1D DOWN
  (2.40563, confirmed 18 Dec); GBPCHF all 6 TFs UP. So 1h already flipped UP
  with 15m on GBPUSD/GBPJPY; the bigger DOWN formation is on 2h/4h/1D.
- **Recommendation:** 2h as the main Peak Formation timeframe (cycle, peaks,
  levels), 4h/1D as the bigger bias check, 15m only for entry timing in the
  2h direction (same side of 2h EMA50); mark 15m flips against 2h as
  counter-trend. 30m adds nothing over 15m; 1D is too rare (73 peaks, 1.3 per
  symbol-month). Tracker code/rule unchanged; adding a 2h column would need
  a Worker change and deploy (not done, not requested).
- **Gemini review** (`out/gemini_brief_pf_timeframes.md`,
  `out/gemini_review_pf_timeframes.md`): verdict CAUTION, numbers check ok.
  Flags: small aligned-bucket samples (n=24-41), multiple comparisons over 6
  timeframes, confirmation-close entry ignores session windows and strike
  zones, 2h too slow for a 27-pip stop. Agrees: 2h for bias, 15m strictly for
  execution; tracker 2h direction column + colour counter-trend 15m flips;
  GBP: respect 2h/4h DOWN bias from 9 Dec. Next test it proposes: London/NY
  windows, 27-pip stop, 50-pip target, 2h EMA50 filter (not run).
- **Not checked:** live forward test of a 2h tracker, session windows, stops/
  targets/costs, WTI, news days, subjective M/W reading. The replay is
  causal (closed bars, completed-day ADR); no look-ahead found. Not financial
  advice.

## Background: 3x ADR + Peak Formation proposal (2026-12-22)

- **Status:** historical proposal record. Built and live later the same day
  (see the section above and `history.lastAdrPeakTracker` in `desk_state.json`).
- **Source read:** `MMM -Steve mauro.pdf` (ADR High/Low; 3-day cycle with
  Peak Formation High/Low and Levels I-III; intraday cycle; 33 Trade; NYC
  reversal). The PDF does not say "3x ADR". That is the desk fixed rule:
  day open +/- 3 x ADR(14). The PDF uses ADR High/Low (2-week average) with
  pivot and EMA50/200 confluence.
- **Evidence on file:** C2 3x ADR fade: n=29, TP100 avg +7.02 pips, PF 1.42
  (sells n=12 avg +38.61; buys n=17 avg -15.28); with SL40/TP100 avg -1.05.
  C3 1x ADR rejection: n=469, TP100 avg +7.34 pips, PF 1.48. PDF patterns
  P1-P8 mostly negative. Peak Formation High/Low and Levels I-III have not
  been measured yet. **Update 2026-12-22:** those C2/C3 numbers came from bad
  E8 daily candles. On clean rolled-up days: C2 n=7, TP100 avg -8.86 pips,
  PF 0.62; C3 n=195, TP100 avg -6.50 pips, PF 0.64. The 5m-rolled ADR ladder
  study (13 touches at 3x, 41 at 2x, 352 at 1x) is not affected.
- **Gemini:** consulted twice (role red-team review + raw brainstorm).
  Files: `out/gemini_brief_adr_peaks.md`, `out/gemini_review_adr_peaks.md`,
  `out/gemini_ideas_adr_peaks.md`. Verdict: CAUTION. Build a tracker/logger
  plus phone alerts first; define causal (no-hindsight) rules first; no
  execution logic. Gemini's draft rules: PFH/PFL = 3-5 day extreme followed
  by a break of a local 15m swing by >= 15 pips or 0.5x ADR; Level I/II =
  impulse legs with 30-90 min consolidation; Level III = exhaustion push
  into 3x ADR band or session extreme. M/W and TDI stay human-reviewed.
- **Proposed tracker pieces:** daily ADR ladder (1x, 2x, 3x bands, hit times);
  3-day cycle and peak formation state per pair; intraday level count;
  event log with outcome (MFE/MAE 1h, 2h, EOD; next level; reversal) and
  path-to-extreme sequence; page + phone alerts through the existing alert
  Worker and Termux client; weekly stats report; forward paper log.
- **Gemini's first measurements:** (1) 3x ADR touch distribution + MFE/MAE;
  (2) Level III confluence with 3x ADR vs 1x/2x; (3) 3x ADR band vs actual
  daily high/low delta. Skip: automated M/W image recognition, TDI slope
  scoring, correlation matrices, ML predictors, news sentiment.
- **Sample-size caveat:** 3x ADR touches are rare (about 7 per month over 9
  pairs in the 4-month test). Gemini's n>=150 bar is above that rate, so the
  tracker should log 1x-3x bands and widen daily history for band stats.
- **At proposal time (since superseded):** no build, no new backtest for this
  proposal. Not financial advice.

## ADR ladder study (2026-12-22)

- **Script:** `scripts/adr_ladder_study.py` (read-only). Outputs:
  `out/adr_ladder_study.md`, `out/adr_ladder_study.json`,
  `out/adr_ladder_events.csv` (3x and 2x events).
- **Data:** 5m E8 candles, 9 symbols, 2026-05-17..2026-12-22, 1,341 symbol-days
  with ADR(14). Day = UTC day rolled from 5m; partial Sundays dropped.
- **Touch counts (first touch of day open +/- m x ADR(14)):** 0.5x 1,083;
  1x 352 (134 UP, 218 DOWN); 1.5x 100; 2x 41 (11 UP, 30 DOWN); 2.5x 20;
  3x 13 (2 UP, 11 DOWN = 0.97% of symbol-days).
- **3x ADR (n=13), after the touch bar close, in ADR units (1.0 R = ADR(14)):**
  UP (n=2) MFE 2h mean +0.47 R, MAE 2h 0.83 R, MFE EOD +0.78 R,
  MAE EOD 1.34 R. DOWN (n=11) MFE 2h +0.32 R, MAE 2h 0.54 R, MFE EOD
  +0.32 R, MAE EOD 0.80 R. Back to day open by EOD: 0% both sides.
  Overshoot beyond band: DOWN 0.74 R mean, UP 1.58 R. Sample too small for an
  edge claim. 3x hits by pair: BTCUSD 3, GBPJPY 3, NSDQ 2, SP 2, DOW 1,
  NIKKEI 1, GBPCHF 1, DAX 0, GBPUSD 0.
- **2x ADR (n=41):** UP MFE 2h +0.13 R / MAE 0.68 R; DOWN MFE 2h +0.19 R /
  MAE 0.65 R. Still small.
- **1x ADR (n=352):** UP MFE 2h +0.16 R / MAE 0.30 R; DOWN MFE 2h +0.22 R /
  MAE 0.33 R. EOD close back inside the band: about 47-49%.
- **Data warning (E8 daily candles):** E8 `resolution D` candles are incomplete
  on many dates for 8 of 9 symbols (exact high+low match 43-45% for most pairs,
  median D range 0.41-0.69 of the 5m-rolled range, BTCUSD 100%). A fresh
  `countBack=190` D pull gave the same incomplete candles. Old
  `e8_watchlist.json` D-based ADR(14) is about half the true value. So the old
  "3x ADR" C2 test (n=29) was measuring about 1.2-2.1x true ADR, not 3x (old
  3x bands touched on 96 of 1,341 symbol-days vs 13 true 3x touches). The 15m
  feed is fine (GBPUSD 9,609/9,689 bars match the 5m-rolled 15m bars). Prior
  D-based results (ADR models C1/C2/C3, ADR focus, 3DC tags, quarters,
  PDF patterns P1-P8, weekly high/low backtests) should be re-run with
  rolled-up daily candles.
- **Alert Worker check:** `/api/status` weekly levels for 2026-12-13..19
  matched 5m-rolled levels for 6 of 8 checked pairs. GBPUSD high off by
  0.9 pip, GBPJPY high off by 23 pips (worker 208.61 vs 5m-rolled 208.842).
  The Worker read E8 D candles (`countBack: 16`), so weekly levels could be
  slightly wrong. **Fixed later on 2026-12-22:** the Worker now rolls up 15m
  candles (see "Clean daily candles rerun" below).
- **Limits / not checked:** no trade simulation, costs or stops; MFE/MAE are
  excursions only (MFE can be negative when price never traded back in favour
  after the touch bar close). Old D-based tests were re-run on 2026-12-22 (see
  "Clean daily candles rerun" below).

## YouTube archive: @BTMMHACK posts (2026-12-22)

- Public posts tab of https://www.youtube.com/@BTMMHACK/posts collected with
  `scripts/yt_posts.py`: 200 posts, 219 images (about 20 MB), 195 posts with
  images. Stored in `out/yt/` (`posts.json`, `posts.csv`, `images/`,
  `README.md`).
- Content: chart screenshots (Oil 15m with Asia box and pending orders, XAU
  with Prev Mon / Prev Week Low lines), account dashboards, promo posts.
  Captions mention "brinks trade", "3 day cycle reverse", "peak formation
  template", "week sell template".
- Status: archive only. Not used for training yet. Pattern recognition labels
  (symbol, date/time, timeframe, side, entry, stop, target, outcome, cycle
  level) are not extracted yet. `published` is a relative YouTube label.
- The user wants this past trading used as training data once we build
  pattern recognition.

## Clean daily candles rerun (2026-12-22)

- **Fix 1, alert Worker:** `alerts/worker.mjs` now rolls up E8 15-minute candles
  into last week's high/low and this week's running high/low (week = Sunday
  00:00 UTC; one call per pair per week; `weeklyLevelsFromIntraday`). E8 D
  candles are no longer used. State field `levelMethod: "15m-rollup"` rebuilds
  old levels once; the 12-pair selection and 8 alerts were kept. Tests: 23/23
  unit + 97/97 e2e pass. After deploy (2026-12-22 ~12:52 UTC) all 12 selected
  pairs matched a fresh 15m roll-up exactly. Changed: GBPJPY high 208.61 ->
  208.842, GBPUSD high 1.29219 -> 1.29228, GBPCAD high 1.85792 -> 1.85924.
  `alerts/README.md` updated.
- **Fix 2, daily candles:** `scripts/fetch_e8_data.py` now downloads 180 days of
  15m candles (no D call) and builds `D` by rolling them into UTC days (open =
  first 15m open, high/low = max/min, close = last 15m close). Stub days
  (partial Sundays, first half day) are dropped; the current running day is the
  last row. 128 daily rows per pair (180 for BTCUSD), 2026-06-26..2026-12-22.
  Every D row of GBPUSD and DOW equals the 15m roll-up. Old data saved in
  `data/legacy/e8_watchlist_oldD.json`.
- **Re-run:** all old D-based tests ran again on the same window (2026-08-23..
  2026-12-22), same rules, 2-pip cost, stop first. Old reports are archived in
  `out/legacy_dbias/`; old vs clean tables are in
  `out/clean_rerun/old_vs_clean.md`.

| Test | Old D-candle | Clean rolled-up days |
|---|---|---|
| C1 1x ADR fade TP100 | n=500, -1.72 pips, PF 0.91 | n=223, -2.88 pips, PF 0.84 |
| C2 3x ADR fade TP50 / TP100 | n=29, +0.80 / +7.02, PF 1.05 / 1.42 | n=7, -5.00 / -8.86, PF 0.74 / 0.62 |
| C3 ADR rejection TP50 / TP100 | n=469, +4.11 / +7.34, PF 1.29 / 1.48 | n=195, -8.39 / -6.50, PF 0.52 / 0.64 |
| C3 focus best combo (V2+V4, SL40 TP150) | +32.97 pips, PF 3.61 | V2 TP150 +1.29 pips PF 1.06; V4 n=3 |
| Weekly high/low M3 TP100 | +1.90 pips, PF 1.10 | -3.21 pips, PF 0.85 |
| Weekly high/low M4 TP100 | n=70, +4.14, PF 1.21 | n=72, +3.00, PF 1.16 |
| PDF patterns P1-P8 | negative, P4 ~flat | still negative, P4 +0.26 (TP100) |
| Quarters/ADR/3DC qualified families | 5 + Q_WAVE | only Q_WAVE (near zero +0.026R, n=706) |
| Gemini pick G1 c3_adr_skip2 | n=46, +0.764R, PF 3.77 | n=18, -0.541R, PF 0.29 |
| Gemini pick G2 q_fail_align | n=62, +0.831R, PF 2.04 | n=55, +0.196R, PF 1.22 (test -0.62R) |

- **Unchanged (no daily candles):** A1/A2 Asia models, E1/E2/F indicator
  models, Notes (Easy Street) optimization N1 +0.418R (n=105) / N2 +0.182R
  (n=76), ICT Judas optimization (thin sells only), NSDQ 5m box work, and the
  5m-rolled ADR ladder study.
- **Account plan** (`out/account_plan_500k.md`): in-sample portfolio n=149,
  -1.81 weighted R/month, max DD -21.8R, win 28.9%; 2-month bootstrap at 0.30%
  risk: 0.0% target first / 4.0% breach first; at 0.50%: 0.7% / 26.4%. The old
  positive account plan no longer applies.
- **Forward test:** the old data gave 1 open Q-CONT NSDQ signal (weighted
  +0.88R). With clean data: 0 signals today, `forward_test.csv` has 0 rows.
  The five plans lost qualified status; the paper forward test is a control
  only, not evidence of an edge.
- **Gemini:** CAUTION, numbers check ok. Treat the forward test as a paper
  control; no scaling. Wants a clean-data family with walk-forward PF > 1.3 on
  at least 5/9 pairs and 30+ clean paper samples first. Files:
  `out/gemini_brief_clean_rerun.md`, `out/gemini_review_clean_rerun.md`.
- **Limits / not checked:** no new strategy or filter was built or tested on
  the clean data yet; no forward-test plan was removed; the NSDQ demo bot and
  5m box scripts do not use D candles and were not touched. Research only, not
  financial advice.

## MQL5 58535: Market Maker Dashboard by G Labs (notes + layout reuse, 2026-12-22)

- User owns MQL5 product 58535 (Market Maker Dashboard by G Labs, MT4 BTMM
  multi-pair scanner) and likes its layout. Notes:
  `out/mql5_58535_notes.md` (product facts, screenshot layout, column guide,
  colour key, BTMM mapping, limits). Screenshots kept locally in
  `data/mql5_58535/` (`s1.jpg`, `s2..s6.png`, `s7.png`, `s8.png`; all 8 viewed;
  G-Labs images, local reference only, do not republish).
- `/tracker` (the 3x ADR dashboard) now starts with a Market Maker style table
  for all selected pairs: SYMBOL | PF H/L | STATUS | REAL TIME | ADR PIPS | DR |
  3x ADR LADDER, built in the page script from `/api/tracker` (no API change).
  STATUS = furthest extreme from the cycle peak in ADR units; REAL TIME = price
  vs peak in ADR units; PF H/L number = days since the peak (0 = today, grey);
  DR red when above ADR(14); 3x ADR LADDER is our own column. StopHunt and RSI
  are left out (not tracked). Checked live in the browser: 12 rows, colours
  applied (pfl 3, pfh 2, over 1, lad on 4), horizontal scroll inside the panel
  only, console clean; screenshot `shots/tracker_market_maker_dashboard.png`.
- Android widget v1.2 (versionCode 3, 4x3 default) uses the same look: pink
  `↻ SYNC` cell, gold title and column headers, blue NSDQ symbol cell, deep
  blue mode, green LIVE, red for off/disabled/loss, amber for stale/streak,
  grey-blue plain cells. It is scalable: weighted rows and `match_parent`
  cells fill any widget size, and on resize the text sizes and padding are
  re-scaled to the widget size (minResize 180x110 dp). User reported v1.1
  "image stays the same" when resized; v1.2 is the fix. APK sha256
  `e97ed5f8fe68a2ae0e28876907c4355d3da47788336deb63bfd1ea4dece795ad` (33,703
  bytes) copied to the phone (hash matches); `termux-open` exit 0 (installer
  opened over the installed v1.1). The update tap, resize and widget display
  were not seen. Full widget details are in `alerts/README.md`.
- 3x ADR dashboard widget (`android/btmm-adr-widget/`, separate app `BTMM 3x
  ADR`, package `com.btmmhack.adrwidget`, version 1.2): the resizable
  home-screen widget is the Market Maker all-pairs table from the top of
  /tracker (SYMBOL | PF H/L | STATUS | REAL TIME | ADR PIPS | DR | 3x ADR
  LADDER; 12 rows, same rules and colours as the page); pink SYNC cell
  refreshes, gold title `BTMM · 3x ADR DASHBOARD`, state cell LIVE / STALE,
  tap opens /tracker. Default 4x5 (270x320 dp), resizable from 220x230 dp;
  rows are added with RemoteViews.addView, weighted rows fill the widget,
  text and padding scale on resize like the bot widget. Polls `/api/tracker`
  every 30 s through a foreground service. Table logic checked on a desktop
  JVM against the real `/tracker` `mmRowHtml`: 12/12 live rows + 8 synthetic
  rows match (text and colours). APK v1.2 sha256
  `5d8908b8ab1baf7e8dfeaf415d64dba36db949bac9b08d6212c33b6f867c9416`
  (33,708 bytes) copied to the phone `~/storage/downloads/BTMMAdrWidget.apk`
  (hash matches); `termux-open` exit 0. Installed on the phone: `base.apk`
  sha256 matches v1.2 and `pm list packages --show-versioncode` shows
  versionCode 3 (01:04 UTC); an `APPWIDGET_UPDATE` broadcast was sent from
  Termux to re-render the widget and start the live service; widget display,
  SYNC tap and resize not seen yet. Details in `alerts/README.md`.
- **/tracker pair cards redesigned (2026-12-22 22:57 UTC):** the user sent two
  GBPCAD card mockups and chose the first one. `cardHtml` in
  `alerts/adr_tracker.mjs` now builds: header (symbol, price, % and pips vs
  day open, Day Open, ADR(14), EMA50), cycle pill bar (UP/PFL + BULLISH BIAS,
  DOWN/PFH + BEARISH BIAS, or NO CYCLE YET + NEUTRAL), DAY'S ADR PROGRESS
  (low/current/high, gradient bar 0-1.25x ADR with knob and dashed 1.0x mark,
  "0.79x ADR Used (67 pips / 85 pips)", peak line), TARGET TABLE (0.5x/1x/3x
  rows with pips to each band, 3x gold) and NEXT TARGET box (next level price
  and pips away, Intraday Levels [Active] → [Next]). `/api/tracker` is
  unchanged. Deployed (`deploy.sh` exit 0), checked live in the browser at
  390 px and 1280 px (12 cards, no overflow, 3 columns on desktop, console
  clean). Screenshots in `shots/tracker_card_*_2026-12-22.png` and
  `shots/tracker_cards_desktop_2026-12-22.png`. The Android 3x ADR widget
  still shows the all-pairs table. Details in `alerts/README.md`.
- **Weekly alerts ON/OFF switch (2026-12-22 23:10 UTC):** the user asked for
  an OFF button on the weekly alerts dashboard. `alerts/worker.mjs` now has
  `POST /api/alerts-off` (header `x-ui-key`, body `{"off":true|false}`) and
  KV key `alerts_off` (separate from `state`); `/api/status` reports
  `alertsOff` / `alertsOffAt`. While OFF: no ntfy push (weekly, tracker or
  feed error); new alerts are stored with `muted: true` and shown as "alerts
  were off (no push)"; the Termux client skips notifications and marks those
  alerts seen; the page sends no sound or browser alert. The 2-minute check,
  tracker and dashboard keep updating. The `/` page header has the green/red
  toggle with a confirm dialog for OFF and an orange OFF banner. Phone client
  `alerts/termux-client.mjs` updated (sha256 `7ea34c73...`, backup
  `.bak-2026-12-22-v2`, service restarted pid 27409). Deployed (`deploy.sh`
  exit 0); live API and browser OFF -> ON check passed; phone log showed the
  OFF line and no notifications. Tests: test 38/38, e2e 95/95, tracker 69/69,
  bot 52/52. Screenshots `shots/weekly_alerts_{on,off}_mobile_2026-12-22.png`.
  Details in `alerts/README.md`.
- **3x ADR widget uses the /tracker card style (2026-12-23 00:50 UTC):** the
  user chose the new /tracker card style for the Android `BTMM 3x ADR` widget
  ("yes I like that card style that we just updated so choose that"). Widget
  v1.1 (versionCode 2) replaces the all-pairs table with one /tracker pair
  card at a time, with the same texts, numbers and colours as `cardHtml`
  (the real page function, run in Node, matched the Java card logic for
  12/12 live pairs and 10 synthetic cards). Top bar: pink SYNC, `‹` / `›`
  arrows to change pair (index saved in prefs, `n/N` in the title), LIVE /
  STALE state; tap opens /tracker. Compact payload v2 carries the card
  fields (15,643 bytes); an old v1 payload shows "Tap SYNC to refresh".
  Default 4x5, min resize 240x300 dp, estimated height 315/320 dp at 4x5 and
  293/300 dp at the minimum. APK sha256 `3174b730...` (55,548 bytes) copied
  to the phone, hash matches, installer opened; the user updated, and the
  installed `base.apk` hash matches v1.1 (versionCode 2, 00:54 UTC). An
  `APPWIDGET_UPDATE` broadcast was sent to re-render the widget; card
  display, arrows, progress bar and resize not seen on the phone. Details
  in `alerts/README.md`.
- **3x ADR widget back to the all-pairs table (v1.2, 2026-12-23 01:04 UTC):**
  the user rejected the v1.1 card widget ("no meant that I want this
  dashboard we made to be the widget" with the /tracker table screenshot).
  The widget sources are back to the v1.0 table (7 columns, 12 rows, pink
  SYNC, gold title `BTMM · 3x ADR DASHBOARD`, state cell) and ship as v1.2 /
  versionCode 3 so the update installs over v1.1 (versionCode 2). New: a v2
  card payload left in the cache shows "Table needs fresh data / Tap SYNC to
  refresh" instead of wrong rows. Table logic matched the real page
  `mmRowHtml` for 12/12 live pairs and 8 synthetic rows (text, background
  and text colours). APK sha256 `5d8908b8...` (33,708 bytes) copied to the
  phone, hash matches, installer opened; the user updated, and the installed
  `base.apk` hash matches v1.2 (versionCode 3, 01:04 UTC). An
  `APPWIDGET_UPDATE` broadcast was sent; widget display, SYNC and resize not
  seen on the phone. Details in `alerts/README.md`.
- **Company logo + 3x ADR widget v1.3 / bot widget v1.4 (2026-12-23 01:45 UTC):**
  the user sent the company logo image and reported that the 3x ADR widget
  showed the pairs two times and that repeated resizing squeezed the rows
  until no text was left. Cause of both: the launcher re-applies the same
  widget layout on each update, and `AdrWidgetProvider` added 12 rows with
  `RemoteViews.addView` every time without clearing the old rows. Fix:
  `rv.removeAllViews(R.id.w_rows)` before the rows are added; the resize
  callback now uses its `newOptions` bundle at once; title text 9.5sp. The
  logo (two rising zigzag arrows, orange over blue, four bars) is recreated as
  vector art (`ic_company_logo.xml` white badge, `ic_launcher_fg.xml` on white
  `icon_bg`, white `ic_stat.xml`) and placed in both widgets' title cells
  (`w_logo` ImageView), both app screens, both launcher icons, and the headers
  plus favicons of `/`, `/tracker` and `/bot` (`.brand` / `.logo` CSS).
  APKs: 3x ADR v1.3 (versionCode 4) sha256 `bfb245ae...` (37,882 bytes); bot
  v1.4 (versionCode 5) sha256 `a8bf06f3...` (41,973 bytes). Web: tests pass,
  `deploy.sh` exit 0, live pages at 390 px show the logo with no overflow and
  no console errors (`shots/logo_{alerts,tracker,bot}_mobile_2026-12-23.png`).
  Phone: both APKs copied (hashes match), installer opened, user updated both;
  `pm` shows versionCode 4 and 5 and the installed `base.apk` hashes match
  (01:46 UTC). Not seen: the widget display and resizing on the phone, SYNC
  tap, and the logo inside the Android apps/widgets/launcher. Details in
  `alerts/README.md`.
- **Widget button vibration v1.5 (2026-12-23 02:21 UTC):** the user asked for
  tactile feedback when a button on the dashboard widget is tapped. Added one
  short vibration (25 ms, strength 180) in `Haptic.java`, called from
  `DashWidgetProvider.onReceive` (`‹`, `›`, `SYNC`), `AdrWidgetProvider.onReceive`
  (`SYNC`) and the new invisible `OpenActivity` used by the table tap of both
  widgets (vibrates, opens the page, closes). `VIBRATE` permission added; UA
  `btmm-adr-widget/1.5`; build defaults 6 / 1.5. APK 58,586 bytes, sha256
  `72501936...`; build v2+v3, manifest, dex and `javap -c` checks pass. Copied
  to the phone (hash matches), installer opened 02:21 UTC; the phone had
  versionCode 5, the user must tap Update. Not checked: the vibration itself
  and the taps on the phone. The bot widget app is not changed. Details in
  `alerts/README.md`.
- **3 Page Dashboard widget v1.4 (2026-12-23 02:13 UTC):** the user asked for
  the three live pages (`/`, `/tracker`, `/bot`) in one Android widget with
  arrow cells to change the page, in the same Market Maker table style as the
  3x ADR widget. Added as a third widget provider (`DashWidgetProvider`, label
  "3 Page Dashboard") in the same app `BTMM 3x ADR` (v1.4, versionCode 5,
  sha256 `2e4169a4...`, 58,586 bytes). Top bar: blue `‹` and `›` cells (page
  change, saved per widget id in `dash_page_<id>`), pink SYNC, gold title with
  the company logo and `BTMM · ALERTS` / `BTMM · TRACKER` / `BTMM · DEMO BOT`,
  state cell. ALERTS table from `/api/status`, TRACKER table (same as the 3x
  ADR widget) from `/api/tracker`, DEMO BOT tables from `/api/bot` (read only,
  no FLATTEN). Service fetches all three APIs every 30 s (UA
  `btmm-adr-widget/1.4`); rows cleared with `removeAllViews`. Checked: build
  v2+v3, manifest receiver + widget info, dex strings, JVM test against live
  data (12/12 alerts rows and bot cells match the pages, tracker 12 rows,
  state cases). APK copied to the phone, hash matches, installer opened
  02:13 UTC; phone showed versionCode 4, the user must tap Update. Not seen:
  widget display, arrow taps, SYNC and resize on the phone. Details in
  `alerts/README.md`.
- **Pair Chart widget v1.6 + /api/charts (2026-12-23 02:45 UTC):** the user
  asked for a daily candlestick chart widget like the attached reference image
  (light card, blue/red candles, right price axis, dashed last-price line with
  blue dot and bold blue price, month labels, title `Germany 40 · D1`) with
  the Asia range added, one widget per watchlist pair. Worker: new
  `alerts/pair_chart.mjs` rolls up D1 candles from E8 1h history (110 days,
  same UTC-day rules as the tracker, 66 kept) and the Asia range (00:00–07:00
  UTC high/low) in the same KV state value; the 2-minute cron rebuilds at
  most every 1800 s; new `GET /api/charts` (live: 12 symbols, 60,020 bytes).
  `chart-test.mjs` 46/46, other tests pass, deployed 02:33 UTC. Android: new
  "Pair Chart" widget (`ChartWidgetProvider`, pair picker `ChartConfigActivity`,
  one pair per widget saved in `chart_pair_<id>`), chart drawn into a Bitmap
  by `ChartDraw.java` (cap 320,000 px), gold Asia band behind candles, AH/AL
  dashed lines, live price merged from the tracker payload, footer with Asia
  H / L / pips; same app `BTMM 3x ADR` v1.6 (versionCode 7, UA
  `btmm-adr-widget/1.6`, 75,277 bytes, sha256 `41be7c38...`). Checks: build,
  manifest, dex/dexdump, JVM test 47/47 on live data, desktop mock of the
  chart drawing (`shots/preview_pair_chart_*_mock.png`). APK copied to the
  phone (hash matches), installer opened 02:45 UTC; the user tapped Update:
  `pm` shows versionCode 7 at 02:46 UTC. Add one widget per pair. Not seen:
  the widget on the phone (bitmap, labels, picker, taps, resize). Details in
  `alerts/README.md`.
- **News Releases widget v1.8: ShowMyTrades economic calendar (2026-12-23 03:35 UTC):**
  the user asked for a home-screen widget of high-priority economic releases
  with buttons to change what it shows, and wanted to use "that BTMM_LOGO
  API". `BTMM_LOGO` is the OHLC.io Free key (US stocks daily bars; news ->
  HTTP 403 `capability-not-entitled`), so it cannot fuel a news calendar. In
  chat the user picked the ShowMyTrades public calendar (free, no key:
  9 currencies, impact high/medium/low, UTC time, forecast/previous/actual,
  status) and the simpler toggle set: impact and window only. Worker
  `news_calendar.mjs`: the 2-minute cron fetches the calendar every 10 minutes
  (retry after 120 s on error), trims it into `st.news` (same KV state, no
  extra writes) and serves `GET /api/news` (5,118 bytes, 38 events, 9 high at
  03:26 UTC) and a `/news` page with the same filters. Android v1.8
  (versionCode 9, 83,767 bytes, sha256 `06fb9dc8...`): 4th widget "News
  Releases" — white card, `BTMM · NEWS`, state chip, pink SYNC, `NEXT 13:30 UTC
  · 10h 02m · CAD` line (red in the last hour), two blue toggle cells (`HIGH`
  <-> `HIGH+MED`, `TODAY` -> `24H` -> `WEEK`, saved per widget, vibration),
  upcoming releases only with time/currency/title and impact badge + `F … ·
  P …`, footer; tap opens `/news`. Design: `btmm_desk/out/news_widget_design.md`.
  Checks: news-test 130/130, other worker tests pass, deploy exit 0; JVM test
  of `NewsData` 83/83 on live data; `/news` checked in the browser (filters
  redrew 43 rows); mocks `shots/preview_news_*_mock.png`, `shots/news_page.png`.
  APK copied to the phone, installer opened 03:32 UTC; phone was on
  versionCode 8. Not seen: the widget on the phone. Details in
  `alerts/README.md`.
- **News Releases widget v1.9: resize down to 1x1 cell (2026-12-23 03:46 UTC):**
  the user asked to scale the News Releases widget all the way down to 1x1
  cell. `news_widget_info.xml` now has `minResizeWidth`/`minResizeHeight`
  40/40 dp (was 230/200). Below 162 x 174 dp (about 3x3) the widget shows a
  new mini card (`widget_news_mini.xml`): `NEWS` + state chip, blue currency
  chip + UTC time, time left (`in 10h 02m`, red in the last hour), event title
  when the card is tall enough, and the same two blue toggle cells at the
  bottom (`HIGH` / `H+MED` and `TODAY` / `24H` / `WEEK`, saved per widget,
  vibration); tap opens `/news`. The full card is unchanged from about 3x3
  up. v1.9, versionCode 10, 87,940 bytes, sha256 `1ef12e6c...`. Checks:
  build exit 0, v2+v3 signed, minResize 40 dp in the APK, mini layout + ids
  present, mini fitting checked with a desktop mock
  (`shots/preview_news_mini_*_mock.png`). APK copied to the phone, installer
  opened 03:46 UTC; phone was on versionCode 8. Not seen: the widget on the
  phone, the 1x1 mini card, the resize itself. Details in `alerts/README.md`.
- **Pair Chart v2.0: no candle limit on the chart (2026-12-23 04:05 UTC):**
  the user asked to remove the candle limit of the Asia-to-London-open chart.
  The Pair Chart widget now shows today's M5 candles from 00:00 UTC (Asia
  open) to the newest candle, up to 288 buckets, instead of stopping at 07:00
  UTC (84). Worker `pair_chart.mjs`: default merge window is the whole UTC
  day, no freeze at 07:00 UTC, backfill covers the day, `closed` = Asia
  window done, `asiaRange(m5, 07:00 UTC)` for the box, `/api/charts` buckets
  288 + asiaBuckets 84 (wire stays v2, so the installed apps still draw the
  Asia session). Android v2.0 (versionCode 11, 87,940 bytes, sha256
  `a7bb272e...`): `ChartDraw` axis spans 00:00 to the newest candle with
  candles thinning out over the day, the gold box stays over 00:00-07:00
  after 07:00 UTC, the hour grid and labels adapt (3 h up to 8 h, 6 h after),
  newest candle time at the right edge. Checks: chart-test 126/126, other
  worker tests pass, deploy exit 0, live payload 12 pairs x 49 buckets at
  04:04 UTC; JVM test 79/79 on live data; desktop mocks
  `shots/preview_pair_card_dax_{live,1000,2000}_mock.png`. APK copied to the
  phone, installer opened 04:04 UTC (phone had versionCode 10, v1.9
  installed). Not seen: the chart on the phone, the after-07:00 growth live
  (unit tests only). Details in `alerts/README.md`.
- **Phone server: everything moves from Cloudflare to the phone (2026-12-23 04:44 UTC):**
  Cloudflare sent the user usage alert limits, so the Cloudflare Worker is
  replaced by a Node server on the phone itself (Termux service
  `btmmhack-server`, port 8787, `http://127.0.0.1:8787` on the phone,
  `http://100.76.87.66:8787` on the tailnet). New `alerts/phone_server.mjs`
  runs the unchanged worker code: KV -> `~/btmmhack-server/kv.json` (migrated
  state 103,081 B: 12 pairs, 34 alerts, tracker 15 events, charts 12, news 38),
  D1 -> `~/btmmhack-server/bot.db` (node:sqlite), cron -> timer on even UTC
  minutes, HTTP on 8787 + `/health`. Cloudflare cron removed 04:41:27 UTC
  (`schedules []`, cloud KV frozen at 04:42:23). Phone clients switched to
  127.0.0.1:8787: alert client v1.1, bot status publisher, NSDQ demo bot
  (flatten loop tested: `FLATTEN OK ... already flat` 04:43:38 UTC). Phone app
  v2.2 (versionCode 13, 92,195 B, sha256 `a23802ed...`): widgets call
  `http://127.0.0.1:8787`, cleartext allowed for localhost only
  (`network_security_config.xml`). Checks: phone-server-test 54/54, worker
  tests + JVM TestChart 90/90 pass, all phone endpoints 200 over Tailscale.
  APK copied to the phone, installer opened 04:43:59 UTC; phone was on
  versionCode 12 -> user must tap Update. Not seen: the app against the
  phone server, a new alert notification, boot start after a reboot.
  Details in `alerts/README.md`.
- **Pair Chart v2.1: resize down to 1x1 cell (2026-12-23 04:26 UTC):**
  the user said the 1x1 resize was meant for the Pair Chart too. Android-only
  (Worker unchanged): `chart_widget_info.xml` `minResize` 230/200 -> 40/40 dp;
  below 162 x 174 dp a new mini card (`widget_chart_mini.xml`) shows the pair
  short name + state chip, the live last price, the session change in pips
  (when tall enough) and a tiny close-line chart of today's candles with the
  gold Asia band and a dot at the live price (`ChartDraw.renderMini`); tap
  opens /tracker; the full chart card is unchanged from about 3x3 up. v2.1,
  versionCode 12, 92,114 bytes, sha256 `c531e118...`. Checks: build exit 0,
  v2+v3 signed, minResize 40 dp + mini layout/ids in the APK, JVM test 90/90
  on live data (incl. `changePips`, `isMini`, `miniScaleFor`), mini mocks
  `shots/preview_chart_mini_*_mock.png`. APK copied to the phone, installer
  opened 04:25 UTC; phone was on versionCode 11 (v2.0). Not seen: the mini
  card on the phone, the 1x1 resize itself. Details in `alerts/README.md`.
- **Pair Chart v1.7: FxBlue-style card + live Asia box (2026-12-23 03:10 UTC):**
  the user asked to change the whole look of the Pair Chart widget to the
  FxBlue market-data cards (white rounded card, pair name + timeframe on top,
  mini candlestick chart) and to draw the Asia box; a whole-day chart is too
  small in a widget, so the chart shows the Asia session only (00:00 UTC to
  the London open 07:00 UTC). Worker `pair_chart.mjs` v2 merges the 1-minute
  candles of the existing 2-minute cron into M5 buckets (84 slots) and stores
  the session + Asia high/low in `st.charts` — no extra E8 call in the normal
  path (backfill only after gaps), no extra KV write; `/api/charts` v2 is
  22 KB at 03:05 UTC (12 pairs, 00:00-03:05, no gaps). Android v1.7
  (versionCode 8, 75,353 bytes, sha256 `69538d34...`): new white card layout
  (logo, pair, `M5`, date `Today`/`Fri 18 Dec`, state chip, pink SYNC), chart
  bitmap with blue/red M5 candles, gold dashed Asia box that grows to the
  right (full width after 07:00 UTC), `ASIA` tag, gold H/L values on the
  right, live price line + dot + bold price (all day), time labels. Pair
  picker unchanged. Checks: chart-test 102/102, other worker tests pass,
  deploy exit 0, JVM test 67/67 on live data, desktop mock of the card
  (`shots/preview_pair_card_*_live_mock.png`). APK copied to the phone (hash
  matches), installer opened 03:11 UTC; phone had versionCode 7; the user
  tapped Update, at 03:12 UTC `pm` shows versionCode 8 with the same APK hash
  (`69538d34…`). Not seen: the widget on the phone (card look, box growth/full width, live line, picker,
  taps, resize). Details in `alerts/README.md`.
- "3x80r dashboard" = 3x ADR dashboard (`/tracker`). The user confirmed this
  on 2026-12-22. The Market Maker style all-pairs table there is the fill-out
  the user asked for.


## One app v2.3 + repo tidy (2026-12-23 05:05 UTC)

The user asked to consolidate the tools, tidy the code for release, merge the
tools into one app and upload the project to GitHub.

- **One app:** the old "BTMM Bot Status" app (`com.btmmhack.botwidget`) is
  merged into "BTMM 3x ADR" (`com.btmmhack.adrwidget`, now **v2.3**,
  versionCode 14, UA `btmm-adr-widget/2.3`): five widgets in one app (3x ADR
  Dashboard, 3 Page Dashboard, Pair Chart, News Releases, Bot Status). The old
  app is archived in `android/archive/btmm-bot-widget/`.
- **Build checks:** `build.sh` exit 0, 100,531 bytes, sha256
  `5c3cecbe3213dec593876a4a48b2280f97834cc26e22435c2fc884af1a1c917f`,
  signed v2+v3; manifest has the 5 widget receivers + FlattenActivity; dex
  check OK; JVM `TestChart` 90/90 on fresh phone server data (05:02 UTC).
  APK copied to the phone and installer opened 05:01 UTC; the user tapped
  Update: `pm` showed versionCode 14 at 05:05 UTC. Old app (versionCode 5) is
  still on the phone until the user removes it.
- **Repo:** new root `README.md` + `.gitignore`; secret scan clean (only the
  key files and `keystore.pass` hold secrets); GitHub repo
  `kymier14-sys/btmmhack` created **private** at 05:03 UTC. Only
  `.gitignore` and `README.md` are on `main` so far: the GitHub app tools
  cannot carry the full tree (~6-8 MB with `shots/`), so the full push waits
  for a `GITHUB_TOKEN` secret in Freebuff (Settings -> Project settings ->
  Secrets).
- **Not checked:** the Bot Status widget on the phone (look, SYNC, `/bot`
  tap, FLATTEN dialog, resize); the app on the phone against the phone
  server; the full GitHub upload. Details in `alerts/README.md`.

## YouTube archive: pattern labels v1 (2026-12-23 05:19 UTC)

The user asked to work on pattern recognition from the @BTMMHACK YouTube
screenshots (archive in `out/yt/`, 200 posts, 219 images).

- New `scripts/yt_patterns.py` (caption labels -> `out/yt/labels.csv` +
  `labels.json`, 224 rows: 219 image rows + 5 text-only posts) and
  `scripts/yt_image_features.py` (pixel features, Pillow + numpy in
  `/tmp/pylibs` -> `out/yt/image_features.json`).
- New report `out/yt/yt_patterns_report.md`: the author's markup decoded
  (MT4 box card: thick black box, **mid line at 50 %** median 0.50, level
  line running right at the box high 19 / inside 8 / low 2; cyan dashes at
  box high and low; gray box + dashed high/mid/low on the dark TradingView
  cards; the MONTHLY / WEEKLY / YESTERDAY rule card), setup catalog with
  counts (trap 37, typ1 28, typ2 24, typ3 1, ats_wave 10, peak_formation 9,
  box_trade 9, style22 9, brinks 8, half_bat 4, wolf_wave 5, id50 3,
  3dc 5, weekly_template 2), direction (sell 59 / buy 19 / mixed 4 on image
  posts), targets (21 pip targets 50-1200, median 300), claimed results.
- Image kinds: chart_dark_tv 88, chart_light 74, light_other 17, diagram 16,
  chart_dark 10, other 14. Box detected on 41 images (29 with level line).
- Labels come from caption text + pixel geometry. No OCR on the VM, no exact
  dates (`published` is relative). Outcome claims are the author's words, not
  audited. Next step ideas are in the report (date the posts, join to E8
  candles, box-break detector on M5 data). Not financial advice.

## YouTube box pattern backtest on NSDQ and BTCUSD (2026-12-23 05:26 UTC, TEMPORARY parameters)

The user asked to backtest the screenshot pattern on NASDAQ and Bitcoin, over
several timeframes, with the new fast 1m data. Parameters are temporary
(`TEMP_PARAMS` block in the script).

- Data: E8 1-minute candles, 220 days, one call per symbol:
  NSDQ 215,807 bars (2026-05-17 22:00 .. 2026-12-23 05:22) in 5.5 s,
  BTCUSD 316,260 bars (2026-05-17 05:23 .. 2026-12-23 05:22) in 8.1 s
  (`scripts/fetch_1m_data.py` -> `data/1m_6m_NSDQ.json`,
  `data/1m_6m_BTCUSD.json`). Timeframes 5m, 15m, 30m, 1h, 4h, 1D are
  resampled from 1m; every trade is walked minute by minute on 1m bars
  (stop first when one minute touches both).
- Temporary rule: box = high/low of the previous 8/16/32/64 bars; mid line =
  50 %. Variants: `trap_short` (sweep above box high, close back inside ->
  SELL, stop = sweep high + 5 % box, target = box low), `trap_long` (mirror),
  `trap_both`, `break_both` (close beyond the edge, measured move),
  `mid_both` (50 % line break). Cost 2 % of R, timeout 2 x box, split
  2026-10-01 (137 days train, 83 days test).
- Results: 240 settings, 150,832 trades, 36/36 bar-by-bar rechecks match.
  **`trap_short` is the only positive variant**: 24,492 trades, +1,790.8 R,
  31/48 settings positive, 17/48 positive in both halves (NSDQ +846.1 R,
  BTCUSD +944.7 R). 5m strongest (+1,351.1 R, 8/8 settings positive);
  15m/30m/1h mixed; 4h/1D too few trades. By box size: 8 bars +788.6 R,
  16 +423.7, 32 +338.4, 64 +240.1. `trap_long` -1,415.7 R (5/48),
  `break_both` -782.3 R, `mid_both` -794.7 R.
- Robust `trap_short` (both halves): NSDQ 5m box 8 +330.3 R (n=2991, win
  29.7 %, avg +0.110 R, PF 1.16), BTCUSD 5m box 8 +305.9 R (n=3695, 31.9 %,
  PF 1.12), BTCUSD 5m box 32 +235.7 R, NSDQ 5m box 16 +185.4 R, BTCUSD 5m
  box 16 +160.7 R, BTCUSD 15m box 8 +124.1 R, NSDQ 1h box 32 +63.3 R (PF 1.69),
  NSDQ 1h box 16 +48.6 R, plus 9 more.
- Sensitivity of the temporary knobs (trap_short, box 8/16, stop buffer
  0/0.05/0.10, timeout 1/2/4): 125/180 positive full, 75/180 positive in both
  halves (NSDQ 5m 16/18, NSDQ 15m 0/18, BTCUSD 5m 16/18, BTCUSD 15m 15/18,
  BTCUSD 1h 0/18).
- Verdict: box edge sweep works as a short trap on 5m (thin edge: avg +0.07
  to +0.17 R, win 20-33 %, losing runs 19-23 trades); long side, breakout
  and 50 % line break lose. In-sample only, no spread/slippage beyond the
  2 % R cost. Not financial advice.
- Files: `scripts/yt_box_backtest.py`, `out/yt_box_backtest_report.md`,
  `out/yt_box_backtest_summary.json`, `out/yt_box_backtest_trades.csv`.

## Alerts widget NO DATA fix + dashboard button / laser FX (2026-12-23 06:00 UTC)

The user saw the 3 Page Dashboard widget ALERTS page show NO DATA after the
test alerts and asked for button press effects and a tracing laser outline.

- **Widget NO DATA cause:** the app `Api.fetch` needs `"ok": true` in the
  JSON reply; `/api/status` (worker.mjs) had no `ok` field, so the app
  discarded every alerts reply (`server: not ok`) and the widget stayed on
  its default message. The other endpoints had `ok: true` (news widget
  worked). Fix: `/api/status` and `/api/run` now return `{ ok: true, ... }`.
  No app rebuild needed; the widget fills on its next 30 s poll (the app
  service was polling all along). The widget shows the weekly level table;
  alert events stay in "Recent alerts" on the web page.
- **Dashboard FX (`alerts/ui_fx.mjs`, all 4 pages):** pressed = sunk with a
  dark gradient; after a press the button pops back up with a dust-like black
  texture for 30 minutes (`data-fx="recent"`, time in localStorage, survives
  reloads, clears itself at 30 min). Two glowing comets (blue 7 s clockwise,
  gold 9 s counter-clockwise) trace the page edge with a blurred halo.
  Android widget buttons cannot animate (RemoteViews), so this is the web
  pages only. Not financial advice.
- **Checks:** phone-server-test 65/65 (status `ok`, fx on 4 pages), all
  suites pass; browser preview showed the pressed, dust, reload, expiry and
  outline states; phone server updated (7 modules, pid 12612, 06:00:11 UTC),
  `/api/status` has `ok: true`, pages carry the fx markup. Not checked: the
  phone screen (widget fill, effects in the phone browser). Details in
  `alerts/README.md`.

## Box sweep alert + daily Asia bias report (2026-12-23 ~06:55 UTC)

The user asked for (a) the box-sweep alert only, with a push that shows the
symbol and timeframe only, and (b) a daily AI report at the end of Asia (3:30
a.m. phone time, America/Chicago) that compares the 5-minute range with a
selling-bias template from the @BTMMHACK screenshots and gives a rating score
and a structure/setup prediction.

- **Box sweep alert** (`alerts/box_alert.mjs`, live on the phone server v1.2):
  box = high/low of the previous 8 closed 5-minute bars (`st.charts`, the 5m
  chart data; `/api/charts` serves the H1 last-week chart since v3); a bar that sweeps above the box high and
  closes back inside gives one alert, push text `NSDQ 5m` (symbol + timeframe
  only). No paper trade, no target, no stop. Cooldown 17 bars (85 min), sweeps
  older than 30 min skipped. This is the `trap_short` rule of the YouTube box
  backtest (`out/yt/yt_box_backtest_report.md`, 5m box 8 best, in-sample only).
- **25-pip anomaly skeleton:** the report measures price going >= 25 pips
  beyond the Asia high and then returning to the Asia high in a later closed
  5m bar (first/second leg of the M structure) for each selected pair.
- **Daily Asia bias report** (`alerts/asia_report.mjs`): at 03:30
  America/Chicago (09:30 UTC in winter; `BTMM_ASIA_TZ` / `BTMM_ASIA_TIME`
  override) the phone server builds the table from the 5m range (Asia high,
  low, mid, range pips, last close, sweep pips, 25-pip anomaly flag, rule score
  0-10 for the sell-bias template: sweep +2, 25-pip anomaly +3, quick return
  +1, back inside +1, below mid +1, below high +1, above low +1) and a rule
  structure guess (TYP1, TYP2, TYP3, 22, trap, range, breakout, breakdown).
  Gemini (`gemini-3.5-flash-lite`, project secret `GEMINI_API_KEY` now also in
  the phone env) reviews the brief with the template from the 219 screenshots
  and returns the final score, bias, structure, setup and note; on failure the
  rule values stay. Saved in KV key `asia_report`, shown on `/asia`, push +
  alert record of type `asia`. Manual run: `POST /api/asia-report/run`
  (`x-ui-key`).
- **Checks:** `alerts/box-test.mjs`, `alerts/asia-report-test.mjs` and all
  existing alert suites pass; phone server v1.2 (restarted 06:51 UTC, pid 29205),
  test box alert + Termux `TEST 5m` notification, manual report runs with
  Gemini ok (12 rows). Not checked: a real sweep alert, the scheduled 03:30 run
  (first real run 09:30 UTC today), phone screen. Details in `alerts/README.md`.
  Research only. Not financial advice.

## Follow-ups round 1 + box walk-forward study (2026-12-23 ~09:50 UTC)

The user asked to start the ranked follow-up list. All eight items are done; the
walk-forward study (#5) ran as a Freebuff sub-agent.

- **Walk-forward study (#5):** `scripts/yt_box_walkforward.py`,
  `out/yt_box_walkforward_report.md`, `out/yt_box_walkforward_summary.json`
  (+ fresh 1-minute data `data/1m_6m_*.json`, 220 days, 12 watchlist pairs).
  The old native 5m files disagree with E8 1m candles (21-30 % of bars, mostly
  May-Aug), so the study uses 1m bars merged into 5m. Paper rule: entry =
  signal bar close, stop = sweep high + 5 % box, target = box low, timeout 17
  bars, exit walked on 1m, cost 2 % of R.
  - Box 8: in-sample (to 2026-09-26) 11,361 trades, 28.3 % wins, avg +0.008 R
    (+91.40 R); out-of-sample 7,465 trades, 30.4 % wins, avg +0.077 R
    (+572.87 R), worst losing run 19; full +664.27 R (18,826 trades).
  - Rolling walk-forward (45-day train, next 20 days test, 8 windows): pooled
    +400.59 R (15,012 trades, avg +0.0267 R, 30.3 % wins), 5 of 8 windows
    positive, 2 clearly negative (-65 R, -126 R). Box 8 picked 5 times, box 6
    three times, box 10 never.
  - Costs: OOS avg +0.077 / +0.057 / +0.017 R at 2 / 4 / 8 % of R. But the
    average stop is only 2-6 pips on FX: break-even 0.26-0.54 pips on GBPCAD,
    GBPJPY, GBPUSD; GBPAUD, GBPCHF, GBPNZD lose before any cost; NSDQ (~4 pts),
    BTCUSD (~10 pts), DAX (~1 pt) have room; WTI (1 cent) none.
  - Per pair: positive in both halves: BTCUSD, DAX, GBPJPY, GBPUSD, NSDQ, SP.
  - Sessions (OOS): Asia +263.5 R, NY +244.0 R, London -6.0 R (flat overall).
    No session filter is justified.
  - 25-pip filter on the box alert: hurts (pass set 243 trades, avg -0.177 R).
    Rejected for the box alert; the 25-pip idea stays in the Asia report only.
  - Verdict: edge positive out of sample but thin and tied to the recent
    window; keep box 8 as an alert-only tool. Not financial advice.
- **Live code changes (alerts/, phone server v1.3):** box alert paper record
  (target / stop / both / timeout, fav / adv / ret pips in `st.box.recs`, `/box`
  page, push click -> `/box`); Asia report: scaled anomaly threshold (FX 25
  pips, indices / WTI / BTC 25 % of the Asia range, no 25-pip floor), partial
  Asia data flagged and left out, push only on SELL/WATCH
  (`BTMM_ASIA_PUSH=always` to push every day), weekend skip, failure push after
  two failed tries, 15:00 America/Chicago grade (sell calls that reached the
  Asia low first + structure seen), 14-day scorecard into the AI brief, and
  brief context (1h/2h trend, week levels, ADR(14), 3-day cycle). Details and
  checks in `alerts/README.md`. Phone 09:30 UTC: the scheduled 03:30 run fired
  on v1.3 (AI ok, 12 pairs, no partial rows, DAX and DOW 6/10 SELL TYP1,
  pushed, day marker set). Real box sweeps fired earlier under v1.2 (symbol and
  timeframe push only); the paper record starts with the next sweep.

## State rules

- `desk_state.json` is the only state file. It holds: settings, account
  (balance, drawdown), levels per pair, 3DC tags per pair, today's trade count
  (`0/3`), the last audit summary, and the forward-test state.
- At the end of each task the state file is updated (or the user is told what
  changed) so context does not drift between sessions.
- A new trading day resets `today` to count 0 and keeps the history.

## Daily candle convention (for levels and 3DC)

- Week starts Sunday 00:00 UTC (same as the alerts project).
- Day high/low = candle high/low. Body close = candle close. 3DC checks use the
  close, not the wicks.
- ADR(14) = average of the last 14 completed daily ranges (high - low).
- 3x ADR targets = current day open +/- 3 x ADR(14). The day open is the only reference price; no other price is used.
- **Warning (2026-12-22):** E8 `resolution D` candles are incomplete on many
  dates (see the ADR ladder study section). Do not build ADR(14) or daily
  levels from them. Roll up UTC days from intraday candles (5m/15m) instead.
  **Now in force:** `fetch_e8_data.py` builds `D` from 15m candles (stub days
  dropped, running day last) and the alert Worker rolls up 15m candles for
  weekly levels. See "Clean daily candles rerun (2026-12-22)".


## Eastern Time everywhere (2026-12-23 ~14:45 UTC)

User: "please change everything to Eastern standard time and I mean
everything". All schedules, page and widget times, alert and push text, logs
and bot labels now use Eastern Time (ET, `America/New_York`); details and
checks are in `alerts/README.md` (last section) and `termux-link/README.md`.

- **Asia report:** daily at 03:30 ET (08:30 UTC in winter, 07:30 UTC in
  summer), grade at 15:00 ET (20:00 UTC in winter, 19:00 UTC in summer).
- **NSDQ demo bot / status publisher:** `exitLabel` "HH:MM ET box close",
  strategy label "signals 08:30-15:00 ET in winter", 90-minute window label
  in ET, activity rows "HH:MM ET", field `lastBarEt`. The 90-minute grid and
  the 8:00-9:00 New York box math are unchanged (the grid is a UTC grid that
  lands on 08:30-15:00 ET in winter).
- **Phone:** phone server v1.4 with ET log timestamps; bot scripts uploaded to
  `~/btmmhack-bot/scripts/` (backups `*.bak-et`); `TZ=America/New_York` set
  for the Termux shell and the four btmmhack services; services restarted.
  Bot ARMED DEMO, flat; `/api/bot` live, `lastBarEt` "2026-12-23 09:20 ET".
- **Android app:** v2.4 (versionCode 15) shows ET in all five widgets (see
  `termux-link/README.md`).
- **Not checked:** the scheduled 03:30 ET run, the 15:00 ET grade run, the
  widgets on the phone after Update, the phone system time zone (still
  `America/Chicago`; Termux cannot change it, the user must set Eastern in
  Android Settings > Date & time > Time zone). Research only, demo account
  only. Not financial advice.


## Blank alert cards fixed + glow outline on the widgets (2026-12-23 ~15:00 UTC)

- **Blank alert cards:** box sweep alerts store only "NSDQ 5m" as title and
  body (push text rule). The home page alert list showed only that text. It now
  shows the sweep numbers too (swept / box low-high / closed back at); push
  text stays "NSDQ 5m". Weekly alerts were not blank (the page builds their
  text from name, side, kind, level, price).
- **Glow outline:** removed from the web pages (`ui_fx.mjs` keeps only the
  button press look). Added to the Android widgets in app v2.5 (versionCode 16)
  through `Glow.java` and the `AdrStatusService` glow timer (8 fps, screen on
  only). Server restarted 14:55 UTC (pid 6902); APK on the phone both paths
  (sha256 `d991d840...`), installer opened; user update tap pending.
- **Not checked:** the glow on the phone screen, the widgets after Update, the
  new alert card in a real browser. Not financial advice.

## Pair Chart H1 + last week box: mockup only (2026-12-23 ~17:30 UTC)

- User request: one hour (H1) chart with a box of last week's high and low,
  like the Asia box on the M5 chart; show the card first, before development.
- Mockups only (PIL, real E8 H1 candles + `/api/status` levels, not Android
  output, nothing built): `shots/preview_pair_h1_lastweek_dax_mock.png`,
  `shots/preview_pair_h1_lastweek_gbpusd_mock.png`. Details in
  `alerts/README.md`. Not financial advice.

## Pair Chart H1 + last week box: built (2026-12-23 ~18:00 UTC)

- User approved the mockups; built for the phone server and the Pair Chart
  widget. Phone server `/api/charts` v3: H1 candles of last week + this week
  (UTC weeks, Sunday 00:00 UTC) + last-week box (boxH / boxL), `st.h1charts`
  in the same KV value; 60-minute E8 fetch only once per UTC day per pair or
  after a gap of more than 420 s, 1-minute candles merged every 2-minute run;
  M5 `st.charts` unchanged for the box sweep alerts and the Asia report.
  Server restarted 17:53 UTC (pid 29471, v1.4): ticks ok, `h1Charts` 12,
  `charts` 12, errors 0; `/api/charts` v3 boxes equal the `/api/status`
  levels for all 12 pairs. Details in `alerts/README.md`.
- Android app **v2.6** (versionCode 17, 108,723 B, sha256
  `c7aa095394ee95fb4efb4f3ebd215abe3f99a766466489a881c67b7ea46641f1`): H1
  last-week box card as in the approved mockups (compressed x axis, 2-slot
  week gap, gold box with LAST WEEK tag, gold H / L on the right axis, ET
  time labels, footer "Last week 13–18 Dec ET · H · L · pips");
  mini card = 2-week close line with the gold band over last week. APK
  copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. The user must tap Update. Not seen: the card on the phone screen,
  the update tap, the mini card. Research only. Not financial advice.

## Widget glow: logo colors, 50 % smaller, 25 % slower (2026-12-23 ~18:10 UTC)

- User request: the glow animation must show the two colors of the logo;
  make the comets 50 % smaller and 25 % slower. Changed `Glow.java` only.
- Colors = logo blue `#2BA9E0` and logo orange `#F15A24` (halo, edge line,
  comets). Blue lap 7 s -> 8.75 s, orange lap 9 s -> 11.25 s (25 % slower).
  Comet head, tail span and glow radii halved (50 % smaller).
- App **v2.7** (versionCode 18, 108,723 B, sha256
  `99873ff89da89d2a4779ade1ac9df239e91f8ae9e6d236457f3cb85e4f801d88`),
  includes the v2.6 H1 card. Preview:
  `shots/preview_widget_glow_logo_2026-12-23.png`. APK copied to the phone
  (both paths, hash matches), `termux-open` exit 0; the user must tap
  Update. Not seen: the glow on the phone screen. Research UI only. Not
  financial advice.


## Pair Chart time frame button: H1 + M15 Asia range (2026-12-23 ~18:35 UTC)

- User request: add a time frame change button on the Pair Chart widget (like
  SYNC) to also monitor the 15-minute chart of the Asia range.
- Server `/api/charts` v4: both cards in one reply. `buildM15` builds today's
  15-minute candles on read from the stored M5 `st.charts` (3 x 5m rows);
  reply adds `m15:900`, `asia:{from:0, to:25200}` and per symbol `day`,
  `closed`, `asiaH`, `asiaL`, `m15`, `sessUpdatedAt`. Phone server live (18:18
  UTC restart, pid 12980; backups `*.bak-tf`), tick ok `charts` 12,
  `h1Charts` 12, errors 0; `/api/charts` v4 12 symbols, 74 M15 rows each,
  errors [].
- App **v2.8** (versionCode 19, 112,819 B, sha256 `0837dbd9afffb3a366a8987a420ea0217a81047ed6a62812262f2a5dfca3b513`): `w_tf` is now a
  blue time frame button "H1 / M15 + down arrow" (tap = toggle, saved per
  widget in `chart_tf_<id>`); H1 card unchanged, M15 Asia range card added
  (15-minute candles 00:00 UTC to newest, gold Asia range box 00:00-07:00
  UTC with ASIA tag, 3 h grid, ET labels, live price line); chip 2 shows
  "2 weeks" (H1) or "Today" / date (M15); footer shows the last-week box or
  the Asia range numbers; mini card follows the widget time frame. Tested:
  chart-test 185, e2e, phone-server-test, box, asia-report, news 130,
  tracker, bot, test; desktop JVM `ChartData` v4 ALL PASS against the live
  reply. APK copied to the phone (both paths, hash matches), `termux-open`
  exit 0; the user must tap Update. Not seen: the M15 card and the time
  frame tap on the phone screen. Research UI only. Not financial advice.


## Pair Chart H8 last-month box (2026-12-23 ~18:45 UTC)

- User request: next Pair Chart time frame = 8-hour (H8), box off last
  month's high and low.
- Server `/api/charts` v5: new H8 card built from E8 60-minute candles
  (8 rows per 8-hour bucket at 00:00 / 08:00 / 16:00 UTC) in a new state
  `st.h8charts` v4: last month + this month of 8-hour candles and the last
  month high/low box. Full history = two 60m calls per pair once per UTC day
  (last month, this month), 1-minute candles merged every 2-minute run.
  Phone server live (18:36 UTC restart, pid 20377; backups `*.bak-h8`), ticks
  ok `charts` 12, `h1Charts` 12, `h8Charts` 12, errors 0; `/api/charts` v5 12
  symbols, 122 H8 rows each (BTCUSD 159), boxes equal last month's max/min
  and match raw E8 November data (GBPUSD 1.35009 / 1.30106, DAX 27001.24 /
  24537.39, BTCUSD 81153.99 / 55133.73).
- App **v2.9** (versionCode 20, 116,915 B, sha256 `8a6e6b42b719f204bfa0e360593f26c83f88b9bf1e8580bad71c5a2dfa36ad4f`): the time frame
  chip cycles H1 -> M15 -> H8 (per widget). H8 card = 8-hour candles of last
  month, a gap, then this month; gold box around last month's high and low
  (LAST MONTH tag, gold H/L on the right axis); chip 2 shows "2 months";
  footer "Last month Nov 2026 ET . H ... . L ... . ... pips"; dotted grid
  line and ET day label at each UTC Monday 08:00 candle; live price line;
  mini card follows the time frame (gold band over last month). Tests:
  chart-test 247, e2e, phone-server-test, box, asia-report, news 130,
  tracker, bot, test; desktop JVM `ChartData` v5 ALL PASS against the live
  reply. APK copied to the phone (both paths, hash matches), `termux-open`
  exit 0; the user must tap Update. Not seen: the H8 card and the chip cycle
  on the phone screen. Research UI only. Not financial advice.

## Pair Chart notifications + NSDQ demo bot cancelled (2026-12-23 ~19:57 UTC)

- User request (approved design): cancel the NSDQ demo bot project; the one
  notification service is rebuilt on the three Pair Chart cards: leg A on
  touch of a gold box edge, 25-pip sweep, leg B on return to the edge; M15
  alerts start at 07:00 UTC. Design doc:
  `docs/superpowers/specs/2026-12-23-notifications-design.md`.
- New `alerts/pair_alerts.mjs` (H1 last-week box, M15 Asia range, H8
  last-month box; state in `st.pairAlerts`; only completed 1-minute candles).
  `alerts/worker.mjs` has no ntfy push now; `st.alerts` holds only
  `type: "pair"` alerts; weekly, tracker, box and Asia pushes stop (box stays
  a paper record on `/box`; Asia report stays a page). NSDQ research scripts
  and reports stay (no bot, no orders).
- Cancelled bot parts removed from the workspace: `btmm_desk/scripts/
  nsdq_demo_bot.py`, `btmm_desk/out/nsdq_bot.log`, `btmm_desk/trades/
  nsdq_bot*`, `alerts/bot_status.mjs`, `bot_status_publisher.py`,
  `bot-test.mjs`, `bot-key.txt`, `flatten-key.txt`, `ntfy-topic.txt`,
  `termux-link/phone/install-bot-status.sh`; app Bot Status widget, page 3 of
  the Page Dashboard and the FLATTEN button removed (app v3.0 / versionCode
  21, four widgets, 2 Page Dashboard).
- Tests (workspace): pair-alerts-test, test-e2e, phone-server-test, box,
  tracker, asia-report, chart 247, news 130, test all pass. Not run: a real
  E8 tick with the new engine (phone offline).
- Phone live at 20:16 UTC: the phone came back on Tailscale at ~20:08 UTC.
  Backups `*.bak-notify`; uploaded `worker.mjs`, `phone_server.mjs`,
  `pair_alerts.mjs`, `asia_report.mjs`, `termux-client.mjs`; env stripped to
  `E8_API_KEY`, `UI_KEY`, `GEMINI_API_KEY`; services `btmmhack-nsdqbot` and
  `btmmhack-botstatus` removed with `~/btmmhack-bot` and `bot.db` (the bot was
  flat, no FLATTEN needed); server (pid 23854) and alert client (v1.3)
  restarted. Live: `/health` v2.0, `/api/status` alerts 0, all `/bot` and
  `/api/bot*` routes 404, `/api/charts` v5 12 symbols errors 0, first tick
  3,452 ms with 72 `pairAlerts` edges (H1 / M15 / H8) bootstrapped from price.
  Found and fixed a lost-update race: a state write from an HTTP request during
  a tick was overwritten; `phone_server.mjs` now runs ticks and POST routes in
  one write queue (new test: slow tick + test alert -> both alerts kept).
  Test alert (`all`) at 20:14:46 ET: the alert client posted leg A and leg B
  (`Pair Chart · TEST H1`), leg B with the leg A notification id; the next
  tick kept both alerts (`alerts: 2`, errors 0). APK v3.0 copied to both phone
  paths (hash matches), `termux-open` exit 0; the user must tap Update. Not
  seen: a real E8 touch alert, the notification and the new app on the phone
  screen. Research UI only. No orders, no bot. Not financial advice.
- **Pair Chart M5 + M1 cards (2026-12-23 21:04 UTC):** design
  `docs/superpowers/specs/2026-12-23-m5-m1-cards-design.md` (approved, with
  dashed extension lines on the M1 boxes too). E8 has no 30-second candles,
  so the M1 card replaces the 30-second idea. `/api/charts` v6 + new state
  `st.shortcharts` v1 (rolling 2.5 h buffer of 5-minute buckets and
  1-minute candles per pair; merged from the 1-minute candles of each run,
  full fetch only on the first run or after a gap > 7 min). M5 card: last 2
  hours of 5-minute candles (24 slots) + gold box on the last 60 minutes +
  gold dashed high/low lines 5 slots right of the box. M1 card: last 2 hours
  of 1-minute candles (120 slots) + gold boxes on the first half hour of
  each hour (HH:00-HH:30 UTC, up to 3) + the same dashed lines. Charts only:
  no alerts. App v3.1 (versionCode 22): chip cycle H1 -> M15 -> H8 -> M5 ->
  M1 -> H1. Tests: `chart-test` 280, `test-e2e`, `phone-server-test`,
  `pair-alerts-test`, `box-test`, `tracker-test`, `asia-report-test`,
  `news-test` 130 pass. Phone: server restarted 21:01 UTC (pid 6231); ticks
  21:02:03 UTC (8,447 ms, 24 short history calls) and 21:04:03 UTC
  (3,447 ms) ok, `shortCharts` 12, errors 0; `/api/charts` v6 12 symbols,
  306,297 bytes. APK v3.1 (108,579 B, sha256 `21d81cd7...dcd6f`) copied to
  both phone paths (hash match), `termux-open` exit 0; the user must tap
  Update. Not seen: the M5 / M1 cards on the phone screen. Research UI
  only. Not financial advice.
- **Dashboard pairs follow the Pair Chart widgets (2026-12-23 21:30 UTC):**
  design `docs/superpowers/specs/2026-12-23-widget-pairs-design.md`
  (approved). `POST /api/widget-pairs` `{pairs:[...]}` sets `st.widgetPairs`
  and `st.selected` to the widget pairs (pairs already selected keep their
  place first, new pairs follow in widget order; `runCheck` runs at once
  only when the list changes; empty list keeps `selected`). Auth:
  `x-btmm-local: 1` (the phone server sets it for loopback connections only
  and drops any incoming value) or `x-ui-key`. 400 for an unknown pair or
  more than 12 pairs. `/api/catalog` adds `widgetPairs`; `stateSummary` adds
  the `widgetPairs` count. App v3.2 (versionCode 23, 112,675 B, sha256
  `f14be10a...0cd6`): the pair picker lists the full E8 catalog (Forex 28,
  Indices 6, Commodities 4, Crypto 33) with group headers; a 13th different
  pair is blocked with a message; `ChartWidgetProvider.syncPairs` POSTs the
  home screen pairs in the background when the list changes (on pick,
  `onDeleted`, `onUpdate`, app open). The web page pairs panel stays
  editable. Tests: `test-e2e`, `phone-server-test`, `chart-test` 280,
  `pair-alerts-test` pass. Phone: server restarted 21:24 UTC (pid 15207);
  ticks 21:24:49 and 21:26:03 UTC ok (`widgetPairs` 0, selected 12, alerts 3,
  errors 0); POST without key from the tailnet -> 403; loopback POST
  `{"pairs":[]}` -> 200 `applied` false, selected kept. APK v3.2 copied to
  both phone paths (hash match), `termux-open` exit 0; the user must tap
  Update and open the app so the widget pairs sync. Not seen: the full E8
  picker and the synced pairs on the phone. Research UI only. Not financial
  advice.
- **M5 card removed — M1 card only (2026-12-23 21:45 UTC):** design
  `docs/superpowers/specs/2026-12-23-m1-only-short-card-design.md` (approved).
  The user asked to change the M5 (5-minute) card to 1-minute candles with
  the half-hour boxes; the M1 card already is that, so the M5 card and chip
  are removed. Chip cycle H1 -> M15 -> H8 -> M1 -> H1; widgets set to M5
  show the M1 card. `/api/charts` v7 drops the M5 fields; `st.shortcharts`
  v2 keeps only the 1-minute buffer; `refreshShortCharts` backfills once
  per pair (resolution 1), so one fewer E8 call on a gap. Tests: `chart-test`
  280, `test-e2e`, `phone-server-test`, `pair-alerts-test`, `box-test`,
  `tracker-test`, `asia-report-test`, `news-test` 130 pass. Live 21:42 UTC:
  the v3.2 app synced the home screen widgets to 6 pairs (GBPUSD, GBPJPY,
  DOW, NSDQ, SP, BTCUSD; selected GBPJPY first, alerts 3); server restarted
  (pid 20015); ticks 21:42:20 UTC (3,553 ms, 6 backfill calls) and 21:44:01
  UTC (1,773 ms, normal path) ok, errors 0; `/api/charts` v7 152,396 bytes,
  6 symbols with 120 1-minute candles + 2 boxes each, no m5 keys; `kv.json`
  322K. App v3.3 (versionCode 24, 108,579 B, sha256 `f62e44e9...4654`) copied
  to both phone paths (hash match), `termux-open` exit 0; the user must tap
  Update. Not seen: an old M5 widget showing the M1 card on the phone.
  Research UI only. Not financial advice.
- **Widget glow at the screen frame rate (2026-12-23 22:00 UTC):** design
  `docs/superpowers/specs/2026-12-23-glow-vsync-design.md` (approved). The
  user wants the glow outline animation around the widgets at 60-120 Hz.
  Limit: widgets change only through `updateAppWidget`; the launcher draws
  the frames on its own thread. `Glow.java` now runs a frame timer at the
  display refresh rate (16.67 ms at 60 Hz, 8.33 ms at 120 Hz, re-read every
  2 s), comet position from `elapsedRealtimeNanos()`, a cached static layer
  per bitmap size, pre-drawn soft comet sprites, two frame buffers per size,
  and a light per-frame RemoteViews with only the glow ImageView (full
  widget RemoteViews every 1 s / on attach / on screen on). `AdrStatusService`
  calls `Glow.start` / `Glow.stop`; `MainActivity` shows "Glow outline:
  target N Hz · sent M fps". App v3.4 (versionCode 25, 112,675 B, sha256
  `3ba8592b...7e4a`) copied to both phone paths (hash match), `termux-open`
  exit 0; the user must tap Update. Not seen: the glow motion and the drawn
  frame rate on the phone screen. Server unchanged. Research UI only. Not
  financial advice.
- **Glow outline removed completely (2026-12-23 22:05 UTC):** design
  `docs/superpowers/specs/2026-12-23-remove-glow-design.md`. The user first
  asked for three small bouncing dotted lines in the bottom-right corner,
  then answered "just remove it all together": no animation replaces the
  glow. `Glow.java` deleted; `w_glow` ImageView removed from the six widget
  layouts; `Glow.attach` removed from the four widget providers;
  `Glow.start` / `Glow.stop` removed from `AdrStatusService`; the "Glow
  outline" line and the glow help sentence removed from `MainActivity`. No
  `Glow` / `w_glow` matches left in `src` / `res`. App v3.5 (versionCode 26,
  104,483 B, sha256 `095edbfc...6c49`) copied to both phone paths (hash
  match), `termux-open` exit 0; the user must tap Update. Server and web
  page unchanged. Not seen: the widgets without the glow on the phone
  screen. Research UI only. Not financial advice.
- **Trade Plan widget + automatic E8 trade log (2026-12-23 23:26 UTC):**
  design `docs/superpowers/specs/2026-12-23-trade-plan-widget-design.md`
  (approved). The PROP FUNDING $500,000 block of `TradePlan.xlsx` is now a
  live widget fed by an automatic, read-only E8 sync: 17 steps of +0.5 %,
  1 MONTH at step 8, 2 MONTH at step 17, TP 50 / 375 / 250 pips; the ladder
  is scaled to the account balance at link/reset (target n = base x
  1.005^n, lots = step profit / (10 x TP pips)) and the step is the first
  target above the real balance. `alerts/trade_plan.mjs` (new) holds the
  plan, the normalisers, the sync (every 10 minutes in the ticker, plus on
  demand with a 20 s gap) and the `/trade-plan` page (full trade log, ladder,
  controls). `worker.mjs` adds the `/api/trade-plan*` routes and the main
  page link; `phone_server.mjs` runs `maybeTradePlan` in the tick loop and
  adds `tradePlan` to `stateSummary`. Live E8 shapes confirmed on the phone
  (23:24 UTC): accounts rows use `accountId` + `accountNumber`, orders carry
  `amount`, `realizedPnl` and `matchedAt`; the SETTLED list is empty and all
  orders are FILLED, so the closed log is the FILLED orders with a non-zero
  realized P&L. Tests: `trade-plan-test` (ladder vs the sheet, sync, routes),
  `phone-server-test`, `chart-test` 280, `test-e2e`, `pair-alerts-test`,
  `box-test`, `tracker-test`, `asia-report-test`, `news-test` 130 pass.
  Phone: server restarted 23:26 UTC (pid 13174); first sync 18:26:57 ET
  linked the ACTIVE demo account SIM-MXVC10Y1F1FC (balance 199,124.78, step
  1, next target 200,120.40, need 995.62, lots 1.991248 / 0.2655 / 0.39825,
  0 open, 0 closed, 4-5 E8 calls); tick 18:28:02 ET 2,415 ms with the
  `tradePlan` summary in the log. App v3.6 (versionCode 27, 121,025 B,
  sha256 `6b829cf8...6531`): new Trade Plan widget (4x3 dark card; account
  chip cycles accounts, lots row cycles the TP presets, SYNC NOW, RESET LOG
  with two taps, HISTORY opens `/trade-plan`); APK copied to both phone
  paths (hash match), `termux-open` sent; the user must tap Update and add
  the widget. Not seen: the widget on the phone screen, the widget taps, a
  closed trade in the log (the account had no trades at sync time; the log
  starts at link time). Research UI only. Not financial advice.
- **Trade Plan title follows the account balance; bigger buttons (2026-12-23
  23:41 UTC):** the Trade Plan title no longer says $500K. `plan.sub` is the
  trading balance the ladder starts from (`subFor(base, currency)`, whole
  dollars with the currency symbol, e.g. "$199,125"; empty when no account
  is linked). The widget title reads "PROP FUNDING \u00b7 $199,125", the
  page pill "PROP FUNDING $199,125". The Trade Plan account chip (green
  when synced, cycles accounts) is 20 % bigger (text 7.0 -> 8.4 sp, padding
  5 / 3 dp). The Pair Chart time frame button (blue H1 / M15 / H8 / M1) is
  about 8 % bigger (text 7.2 -> 7.8 sp, padding 5.4 / 2.2 dp). Tests:
  `trade-plan-test`, `phone-server-test` pass. Phone: `trade_plan.mjs`
  uploaded (hash match a17545a3...35f6, backup `.bak-title`), server
  restarted 23:40 UTC (pid 23791); `/api/trade-plan` -> `plan.title`
  "PROP FUNDING", `plan.sub` "$199,125"; `/trade-plan` 200. App v3.7
  (versionCode 28, 121,025 B, sha256 `00580088...9450`) copied to both phone
  paths (hash match), `termux-open` sent; the user must tap Update. Not
  seen: the new title and bigger buttons on the phone screen. Research UI
  only. Not financial advice.
- **Trade Plan widget: exact mirror of the sheet block (2026-12-24 00:00
  UTC):** the user asked for the actual 1:1 copy of the PROP FUNDING TRADE
  PLAN block of `TradePlan.xlsx`; design
  `docs/superpowers/specs/2026-12-23-trade-plan-mirror-design.md` approved
  (numbers scaled to the account balance; 4x6 default with all 17 rows).
  Server: `trade_plan.mjs` title "PROP FUNDING TRADE PLAN", sheet precision
  (target 4 decimals, profit 6, lots 10 from raw values), `mark` 1MONTH /
  2MONTH, `plan.tpLabels` per TP preset (Forex / Index / N/A; 15M-TP / 4H-TP
  / D1-TP; none for the other two), compact view keeps the ladder. App v3.8
  (versionCode 29, 121,107 B, sha256 `bbd7151b...f9a6`): the widget shows
  the sheet title, account chip, DEPOSIT (account balance) and CHANGE
  (\u25b6 0.005 \u25c0) cells, the blue TP row and the 17 sheet rows (month
  mark, STEP, BALANCE, PROFIT, lots TP1 / TP2 / TP3); current row blue, done
  rows dim, month gold; 4x6 shows all 17 rows, smaller sizes show the rows
  around the current step; SYNC NOW / RESET LOG / HISTORY unchanged. Tests:
  `trade-plan-test`, `phone-server-test`, `chart-test` 280, `test-e2e`,
  `news-test` 130, `box-test`, JVM `TradePlanJvmTest` pass. Phone:
  `trade_plan.mjs` uploaded (hash match fccd877b...9a69, backup
  `.bak-mirror`), server restarted 00:00 UTC (pid 9001); `/api/trade-plan`
  title "PROP FUNDING TRADE PLAN", sub "$199,125", 17 rows, step 1, row 1
  200120.4038 / 995.623899 / 1.991247799 / 0.2654997065 / 0.3982495598;
  sync log ok (4 E8 calls, step 1/17). APK copied to both phone paths (hash
  match), `termux-open` sent; the user must tap Update. Not seen: the mirror
  widget on the phone screen, the row window, the taps. Research UI only.
  Not financial advice.
- 2026-12-24 00:26 UTC: **M1-only change reverted on the Pair Chart
  widgets** and **Trade Plan widget polish** (app **v3.9**, versionCode
  30, 121,107 B, sha256 `03836f9a...a738`). Pair Chart: server
  `pair_chart.mjs` back to v6 (sha256 `a33042b6...f21b`, backup
  `.bak-m1rev` on the phone), M5 card and five-frame chip cycle back;
  live `/api/charts` v6: 6 pairs, M5 18-24 buckets, M1 86-120 candles,
  errors []. Trade Plan: `TradePlan.java` clean text for JSON null (month
  blank, no "sync error: null" line); `widget_trade_plan_row.xml` row +
  1 dp horizontal line (`#2B3A4E`, `#4E86D6` on the current row). Tests
  pass: `chart-test` 282, `test-e2e`, `phone-server-test`,
  `pair-alerts-test`, `trade-plan-test`, `box-test`, `tracker-test`,
  `asia-report-test`, `news-test` 130, JVM `TradePlanJvmTest`. APK copied
  to both phone paths (hash match), `termux-open` sent; the user must tap
  Update. Not seen: the widget look on the phone, the M5 card, the chip
  cycle, taps. Research UI only. Not financial advice.
- 2026-12-24 00:55 UTC: **M15 Asia range card and M1 1-minute card rebuilt**
  (app **v3.10**, versionCode 31, 125,203 B, sha256 `ad77ef4d...a09b`; no
  server change, `/api/charts` v6). M15 card: fixed 96-slot UTC-day axis
  (00:00-24:00 UTC, 15-minute slots; candles stay thin at any hour), gold
  Asia box over the whole 00:00-07:00 UTC window (28 slots, H/L so far),
  ET labels 19:00 / every 3 h / 19:00, ASIA tag on a white plate, mini with
  the same fixed axis and band. M1 card: new `renderM1` (M5 card unchanged,
  `renderShort`), 120 one-minute slots + 5 ext slots, gold 30-minute boxes
  HH:00-HH:30 UTC, 30 MIN tags on white plates, dashed H/L extension lines
  5 slots right, right-axis H/L of the newest box, hour grid, ET labels.
  Time frame prefs now store labels ("M15" ... "M1"); old int 3 or 4 reads
  as M1, so a 1-minute widget saved before v3.9 shows the M1 card again.
  Render harness PNGs (live + synthetic day) checked; tests pass:
  `chart-test` 282, `test-e2e`, `phone-server-test`, `pair-alerts-test`,
  `trade-plan-test`, `box-test`, `tracker-test`, `asia-report-test`,
  `news-test` 130. APK copied to both phone paths (hash match; v3.9 kept
  as `.bak-v39`), `termux-open` sent; the user must tap Update. Not seen:
  the rebuilt cards on the phone, the pref migration, taps. Research UI
  only. Not financial advice.
- 2026-12-24 01:15 UTC: **News Releases widget: Eastern Standard Time made
  explicit + Eastern Time day fix** (app **v3.11**, versionCode 32, 125,203
  B, sha256 `53f12326...9396`; phone server `news_calendar.mjs` sha256
  `fb394e2b...2ec4`). Release times were already converted to ET; the
  widget now labels every time: rows "Thu 01:00 EST", NEXT "NEXT Thu 01:00
  EST · 4h 46m · JPY", footer "Updated 19:58 EST", mini "01:00 EST"
  (`NewsData.zoneLabel` EST/EDT, `whenLabelZ`). Fixed `NewsData.dayStart`:
  it took the ET day from the UTC date, so 19:00-24:00 ET got the next ET
  day (no day names, TODAY window a day too long); `dayEnd` = next ET
  midnight; the /news page TODAY end fixed the same way. JVM probes on live
  /api/news with device TZ America/Chicago; tests pass: `news-test` 130,
  `test-e2e`, `phone-server-test`, `chart-test` 282. Phone: server restart,
  `/news` 200, `/api/news` ok; APK copied to both phone paths (hash match;
  v3.10 kept as `.bak-v310`), `termux-open` sent; the user must tap Update.
  Not seen: the news widget on the phone after Update. Research UI only.
  Not financial advice.
- 2026-12-24 01:20 UTC: **M15 card rebuilt as a 2-hour 15-minute chart with
  the Asia range box where it falls in the window** (app **v3.12**,
  versionCode 33, 125,203 B, sha256 `96976c7c...9f15`; no server change).
  `ChartData.M15_SLOTS = 8`, `Pair.m15From`, span chip "2 hours";
  `ChartDraw.renderM15` / `renderMiniM15` rewritten: 8 fifteen-minute slots
  + 5 extension slots, gold Asia box = part of 00:00-07:00 UTC inside the
  2-hour window (forming box ends at the newest candle; a box that reaches
  07:00 UTC ends there), dashed H/L extension lines 5 slots right, gold H/L
  on the right axis, ASIA tag, dotted hour grid, ET labels window start /
  hours / window end, live price line; after about 03:45 ET the card shows
  the 15-minute candles only. Help, strings, rules and no-candles message
  updated. Render harness PNGs checked (live 01:25 UTC; synthetic 07:15 UTC
  box end; synthetic 14:45 UTC candles only; mini). Tests pass: `chart-test`
  282, `test-e2e`, `phone-server-test`, `news-test` 130. APK copied to both
  phone paths (hash match; v3.11 kept as `.bak-v311`), `termux-open` sent;
  the user must tap Update. Not seen: the M15 card on the phone after
  Update. Research UI only. Not financial advice.
- 2026-12-24 01:36 UTC: M15 window preview mockups (no app change): one rolling
  15-minute chart ending at the newest candle with the gold Asia boxes of
  yesterday (closed) and today (forming) — `shots/preview_pair_m15_24h_96c_mock.png`,
  `..._30h_120c_mock.png`, `..._36h_144c_mock.png`, `..._48h_192c_mock.png`,
  compare sheet `shots/preview_pair_m15_mock_compare.png`. Kept as a
  backup; no option picked, M15 card stays v3.12. Not financial advice.
- 2026-12-24 01:52 UTC: **Pair Chart live price change on all cards** (app **v3.13**,
  versionCode 34, 125,358 B, sha256 `4d83f261...ddcf`; phone server
  `pair_chart.mjs` f0a02059... + `worker.mjs` c4bc12dc..., pid 14608).
  Dashed blue live price line removed on H1, H8, M15, M5, M1 (and the mini
  link line); blue dot on the right edge kept; new small line "spread 0.6"
  under the live price (bid/ask from the E8 terminal ticks endpoint, stored
  in `st.ticks` by the tick, served on /api/charts as `bid` / `ask` +
  `ticksAt` while fresh, 7 min); LIVE chip now breathes (bright / dim
  drawables alternate on each rebuild). Help, strings and rules text
  updated. Render harness PNGs checked (GBPUSD M15, H1, M1 with spread);
  `/api/charts` live check shows bid/ask for all 6 selected pairs. Tests
  pass: `chart-test` 291, `test-e2e`, `phone-server-test`, `news-test` 130,
  `tracker-test`, `box-test`, `pair-alerts-test`, `asia-report-test`, `test`.
  APK copied to both phone paths (hash match; v3.12 kept as `.bak-v312`),
  `termux-open` sent; the user must tap Update. Not seen: the new label, the
  spread line and the glowing LIVE chip on the phone after Update. Research
  UI only. Not financial advice.
- 2026-12-24 02:06 UTC: **M15 and M5 Pair Chart cards removed** (user asked
  to delete the 15 minute widget and the 5 minute widget). App **v3.14**
  (versionCode 35, 117,166 B, sha256 `2ede07d9...05ca`): three time frames
  H1 -> H8 -> M1 on the blue chip, saved M15 -> H1, saved M5 -> M1,
  `renderM15` / `renderMiniM15` / `renderShort` removed, `renderMiniM1`
  (M1 only). Phone server (`pair_chart.mjs` sha256 `514ff260...7e2f`,
  `worker.mjs` sha256 `da63d304...35d0`, restarted pid 21639): wire v7
  serves H1 + H8 + M1 cards only plus bid / ask, shortcharts v2 (M1 only,
  1-minute fetch only); `st.charts` stays for the box sweep alerts, the
  Pair Chart alerts and the Asia report. Tests: chart-test 285, test-e2e,
  phone-server-test, news-test 130, tracker-test, box-test,
  pair-alerts-test, asia-report-test, test pass. APK copied to both phone
  paths (hash match; v3.13 kept as `.bak-v313`), `termux-open` sent; the
  user must tap Update. Not seen: the 3-frame chip cycle and the old
  M15 / M5 widgets on the phone after Update. Research UI only. Not
  financial advice.

## High/Low Break widget v1 (2026-12-24 ~02:48 UTC)

First of two indicators from the user's other platform ("High/Low Break
Alerts"): a new home-screen widget **High/Low Break**, chart only (user:
"Chart only for now"; alerts come later). Design:
`docs/superpowers/specs/2026-12-24-hl-break-widget-design.md`; mockup
`shots/preview_hl_break_widget_mock.png`.

- Card: 5-minute candles of the previous completed high/low period plus the
  current period (UTC aligned; 15m = 6 candles, 1h = 24, 4h = 96) plus 5
  empty slots on the right (Line Offset 5). Two solid black lines = previous
  period high / low, from slot 0 to 5 slots right of the newest candle, with
  small bold "H" / "L" labels after the line ends. Dotted period grid, ET time
  labels (window start, current period start, window end), blue live price
  dot + bold price plate + live spread line, footer "Prev 15m / 1h / 4h H ...
  · L ... · ... pips". Blue chip cycles 15m -> H1 -> 4h (default H1),
  grey chip "5m"; mini card below 162 x 174 dp (close line + the two black
  lines + live dot). Chart only: no alerts.
- Server wire v8 (`scripts/pair_chart.mjs`, `scripts/worker.mjs`; sha256
  dc41dbdaccd225aa5c82ab9ac611661ba950c5ef19ccf890d253108d0cf194a5 /
  7cb3929df1c5d5acd727d4239ff85e2f3297f547dff6f83ef5794baac76341cf; backups
  `.bak-v314`; service restarted): new rolling 5-minute buffer
  `st.hl5charts` v1 (12 h = 144 buckets per selected pair; normal path merges
  the tick's 1-minute bars, one E8 "5" history fetch on the first run of a
  pair and after a gap > 7 min); per symbol `hlFrom` (previous 4h start),
  `hl5` (5m rows from hlFrom to now, max 96) and `hl5UpdatedAt`.
- App v3.15 (versionCode 36, 129,526 B, sha256
  99bd72c920d275b5e0318cba3443dac7d68e6f42749227323fe63b7227e25812): new
  `HlData` (V = 8), `HlChartDraw`, `HlWidgetProvider`, `hl_widget_info.xml`,
  manifest receiver, strings; ChartData V = 8 and compact() keeps hl5 /
  hlFrom / hl5UpdatedAt; ChartWidgetProvider.widgetPairs() = Pair Chart +
  High/Low Break widgets (monitored pairs follow both); ChartConfigActivity
  picks the provider from the widget info; AdrStatusService renders the HL
  widgets; help text + status line; Api 3.15; build.sh 36 / 3.15.
- Checks: chart-test 307, test-e2e, phone-server-test, news-test 130,
  tracker-test, box-test, pair-alerts-test, asia-report-test, test pass.
  Live after restart (tick 02:45:26 UTC): /api/charts v8, 143,124 bytes, 6
  pairs, hlFrom 1798056000 (20:00 UTC), hl5 70-82 rows each, 5-minute aligned,
  errors [], bid/ask fresh; st.hl5charts v1, 6 symbols, 11.92 h span,
  kv.json 302,605 B. Harness PNGs `shots/preview_hl_break_widget_15m.png`,
  `_h1.png`, `_4h.png` (NSDQ). apksigner v2+v3 verified, badging 36 / 3.15.
  APK copied to both phone paths (hashes match; v3.14 kept as `.bak-v314`),
  `termux-open` sent; the user must tap Update (the old app shows STALE on
  wire v8 until then). Not seen: the new widget on the phone after Update.
  Research UI only. Not financial advice.

## High/Low Break widget: 90-minute vertical lines (2026-12-24 ~02:55 UTC)

Second indicator from the user's other platform ("90-Min Vertical Lines
(24h, Anchor 7:00 NY)"): added to the High/Low Break chart only, app v3.16
(versionCode 37, 129,526 B, sha256
3aca4c50a65a9c980b78edb2348c355b7d2f3bdcb1e8e4005467d87f303e9724); no server
change (wire stays v8). Inputs from the user's screenshot: Anchor Hour (NY
time) 9, Anchor Minute 0, Step 90 minutes, black, width 1, solid. Lines at
09:00 NY and every 90 minutes around the clock (24 h = 16 steps: 09:00,
10:30, 12:00 ... 07:30 NY; DST aware). `HlChartDraw.vlines()` builds the
line times; full card draws them behind the candles inside the candle window
(not in the 5 extension slots), mini card behind the close line. Checks:
vlines on the desktop JVM (4h window 15:00-23:00 ET -> 15:00, 16:30, 18:00,
19:30, 21:00, 22:30; H1 20:00-22:00 ET -> 21:00; 15m 21:30-22:00 ET -> none;
summer 09:00 EDT = 13:00 UTC; 48 h -> 32 lines); harness PNGs
`shots/preview_hl_break_widget_15m.png`, `_h1.png`, `_4h.png` updated;
apksigner v2+v3 verified, badging 37 / 3.16. APK copied to both phone paths
(hashes match; v3.15 kept as `.bak-v315`), `termux-open` sent; the user must
tap Update. Not seen: the lines on the widget card on the phone. The
indicator title in the user's platform says Anchor 7:00 NY while the inputs
show 9 (9 is used). Research UI only. Not financial advice.


## Chart type panel on the chart cards + dense 12 h High/Low Break Candles (2026-12-24 03:55 UTC)

User request: bottom chart-type panel on the High/Low Break and Pair Chart
full cards (blue type button, tap = next type; `◀ 25 ▶` pips stepper); chart
types Candles, Renko (wicks), Range Bars, Point & Figure; the chart area must
show about 100-200 bricks / bars / boxes; and the High/Low Break Candles
chart must also show about 100-200 five-minute candles (user: "Yes, Candles
too"). Design doc:
`docs/superpowers/specs/2026-12-24-chart-type-panel-design.md`. Preview:
`shots/preview_chart_types_v317.png`.

App v3.17 (versionCode 38, 141,955 B, sha256
`05c3860edaa06009d4e033a2fe33fe0b742be5be3d784e878aa23f9f9e3e9d8e`; `Api` UA
3.17, `build.sh` 38 / 3.17); phone server `scripts/pair_chart.mjs` sha256
`be1f34de3ebcc285b2503ea659f6c74cdeb43c5398c88f7b7241a676b0f6eb85` (backup
`.bak-v317`, service restarted, listening on `0.0.0.0:8787`); wire stays v8.

Server: `hl5View()` returns the last 12 h of 5-minute rows per monitored pair
(`[floor(now / 300) * 300 - 143 * 300, now]`, at most 144 rows, ending at the
newest candle bucket); `hlFrom` unchanged; old app 3.15 / 3.16 still work.
Live `/api/charts`: hl5 rows 132-144 per pair (GBPJPY 144, GBPUSD 144, DOW
134, NSDQ 136, SP 134, XAUUSD 132), span 11.92 h. Tests: `chart-test.mjs` 307
passed, `test-e2e.mjs` ok, `phone-server-test.mjs` ok.

App: new `ChartTypes.java` (types, labels, prefs `ctype_<id>` / `csize_<id>`,
pips ladder 1 ... 10000, `TARGET_OBJ` 150 / 100-200 band, `pipsFor`,
`ladderStep`) and `AltChartDraw.java` (renko with wicks, range bars, P&F
3-box columns, `count`, `pnfFrom`). Auto size picks the ladder value whose
object count is nearest 150 (band 100-200). Renko / Range draw the newest up
to 200 objects; P&F the newest columns holding about 150 boxes (max 64).
`HlChartDraw` and `ChartDraw` get `render(..., type, sizePips)` + `renderAlt`
(no time axis, no grid, no labels, no time boxes; HL black H/L lines across
the whole plot; Pair H1 / H8 gold band across the whole width + gold H/L
values on the right axis; M1 live price only). High/Low Break Candles now
shows the newest 12 h = up to 144 five-minute candles (window ending at the
newest candle bucket, newest candle at slot 143, + 5 offset slots), 3-hour
dotted grid and ET labels, 90-minute lines, H/L lines from
`max(prevFrom, winFrom)`; mini card same 12 h window; `HlData.WIN_SLOTS` 144,
`winFrom`, rows older than `hlFrom` kept, `changePips` / `changeOf` over the
12 h window. Providers: `ACTION_TYPE`, `ACTION_SIZE`, panel views `w_type` /
`w_minus` / `w_size` / `w_plus` / `w_unit` (stepper INVISIBLE on Candles),
22 dp x sc panel strip, type + pips in the signature, prefs removed in
`onDeleted`. Layout `w_panel` after `w_footer`; drawables `panel_bg.xml`,
`step_bg.xml`; `MainActivity` help; `ChartData.RULES`.

Checks: desktop JVM `PanelTest` 28 / 28 (NSDQ HL: Renko 8 pips -> 140
bricks, Range 25 -> 159 bars, P&F 8 -> 144 boxes; GBPUSD Pair H1: Renko 5 ->
196, Range 20 -> 156, P&F 8 -> 117; H8: 15 -> 125, 40 -> 161, 15 -> 128; M1:
1 -> 60, 2 -> 88, 1 -> 58). Renders: `shots/preview_hl_break_candles_12h.png`,
`preview_hl_break_renko.png`, `_range.png`, `_pnf.png`,
`preview_pair_renko_h1.png`, `_range_h1.png`, `_pnf_h1.png`,
`shots/preview_chart_types_v317.png`. apksigner v2+v3 verified, badging 38 /
3.17. APK copied to both phone paths (hashes match; v3.16 kept as
`.bak-v316`), `termux-open` sent; the user must tap Update. Not seen on the
phone: the panel, the type tap cycle, the stepper, the dense 12 h Candles
chart and the alt charts after Update. Research UI only. Not financial
advice.

## M15 Asia range card back: 48 h rolling 15-minute chart (app v3.18, server st.m15charts, 2026-12-24 04:50 UTC)

User request: bring the M15 "Asia range" card back of the Pair Chart widget as
one 15-minute chart with a good view (today's forming Asia box + the previous
day's full Asia box); after-effect mockups first. User picked option C: 48
hours = 192 candles. Mockups: `shots/preview_pair_m15_v317_compare.png`; final
previews (real app-render bitmaps from the live `/api/charts`):
`shots/preview_pair_m15_48h.png`, `shots/preview_pair_m15_48h_gbpjpy.png`,
`shots/preview_pair_m15_48h_renko.png`. Design doc:
`docs/superpowers/specs/2026-12-24-m15-asia-card-design.md`.

App v3.18 (versionCode 39, 146,051 B, sha256
`09a79f6b50ee45aa120fefac33d41ea95b4c017acf30914381d011ab4954e712`; `Api` UA
3.18, `build.sh` 39 / 3.18); phone server `scripts/pair_chart.mjs` sha256
`5a5c75e3d7e31507542fb90e8eee0c1bb25f87266024365ca5f7fcc88ec7b46b` (backup
`.bak-v317-m15`), `scripts/worker.mjs` sha256
`a84cab0af0e4dd1a83482fa00d7120b76b1ca22804d703a84b4e6e1666200bc4` (backup
`.bak-m15`); service restarted, listening on `0.0.0.0:8787`; wire stays v8.

Server: `st.m15charts` v1 = rolling 58-hour buffer of 15-minute buckets per
monitored pair (232 buckets): `refreshM15Charts` does one E8
`e8_trade_history` `resolution:"15"` fetch (from = now - 58 h, to = now) on
the first run of a pair and after a gap > 7 min; the normal path merges the
run's 1-minute bars into 15-minute buckets (`mergeM15`, same open / high /
low / close rules as `mergeM5`); closed market keeps the saved rows; failed
pair keeps old rows + error; fatal rethrown; trim to the newest 232 buckets.
`m15View` (built on read): window anchored at the newest saved bucket,
`m15From = newest - 191 * 900`, at most 192 rows. `buildChartsStatus`: `m15:
900` at the top; per symbol `m15`, `m15From`, `m15UpdatedAt`; `st.m15charts`
in the symbol union, `builtAt`, `errors`. `worker.mjs` step `6b2c` calls
`refreshM15Charts` after the High/Low Break refresh (same `chartSyms` /
`recentByE8`, no extra KV write, never fails the run). Live `/api/charts`
(04:47 UTC): v8, `m15` 900, errors [], 7 symbols with m15 rows 185-192
(GBPJPY 192, GBPUSD 192, DOW 186, NSDQ 191, SP 188, XAUUSD 185, AUDUSD 192),
`m15From` 1797915600, last bucket 1798087500; h1 / h8 / m1 / hl5 unchanged on
all pairs; old app 3.17 ignores the new fields.

App: `ChartData` `TF_M15 = 3`, `M15_SEC` 900, `M15_SLOTS` 192, `ASIA_END_SEC`
7 h, labels `M15` / `48 hours` / `Asia 19:00-02:00 ET`; `Pair.m15` /
`m15From` / `m15UpdatedAt` parsed and kept in `compact` (older payload: empty
list -> message); `candlesOf`; `nextTf` H1 -> M15 -> H8 -> M1 -> H1;
`utcDayStart`, `asiaHL`; `footer` = "Asia 19:00-02:00 ET . H . L . pips" of
today's box (UTC day of the newest candle); `spanLabel`; `RULES`; summary.
`ChartDraw.renderM15`: 192 candle slots + 5 extension slots (197 cols), newest
candle at slot 191; gold boxes = UTC day 00:00-07:00 (19:00-02:00 ET):
forming box grows to the newest candle with dashed gold H / L lines to the
right edge and gold H / L on the right axis (prefix dropped when wider than
the axis, rows pushed apart); previous full box with "H ..." / "L ..." white
plates inside top-right / bottom-right; clipped older box without values;
"ASIA" plate above the top-left corner of every box; price range = window
candles + box highs / lows + live, +-7 %; dotted 6-hour ET grid; bold ET date
at midnight ("Wed 23"); "HH:00" labels dropped within 28 dp of a date label
(a 6-hour line on the left edge keeps its date label); live dot on `plotR` +
white plate (price + "spread X"), plate moves left of today's box / tag when
it would cover the ASIA tag. `renderMiniM15`: close line + gold bands on the
Asia boxes + live dot. `renderAlt` unchanged for M15 (no band, no boxes; Renko
/ Range / P&F from the M15 candles). `ChartWidgetProvider`: tf prefs "M15"
(old ints 0 / 3 read as M15), chip cycle, signature includes the M15 rows,
no-data message, footer. `MainActivity` help + subtitle.

Checks: `chart-test.mjs` 332 passed, 0 failed; `test-e2e.mjs` all passed;
`phone-server-test.mjs` all passed. Desktop JVM `M15Draw` on the live rows:
box numbers match the approved mockup: GBPUSD previous 1.27970 / 1.27550,
today 1.27799 / 1.27483, 31.6 pips; GBPJPY previous 206.797 / 206.208, today
206.673 / 206.169, 50.4 pips. Pixels of the GBPUSD render: live dot centre x
568.5 (plotR 569.25), box borders 233 / 313 (previous), 506 / 555 (forming),
clipped box ends 39.6; zoom renders show the moved live plate clear of the
ASIA tag. `PanelTest` 28 / 28. Old server payload: `hasData` false, footer
"Asia 19:00-02:00 ET . no candles yet". Renders:
`shots/preview_pair_m15_48h.png`, `preview_pair_m15_48h_gbpjpy.png`,
`preview_pair_m15_48h_renko.png`. apksigner v2+v3 verified, badging 39 /
3.18. APK copied to both phone paths (hashes match; v3.17 kept as
`.bak-v317`), `termux-open` sent; the user must tap Update. Not seen on the
phone: the M15 card, chip cycle, alt types and mini card after Update.
Research UI only. Not financial advice.

## Widgets grey after v3.18: diagnostics build v3.19 (2026-12-24 05:09 UTC)

User report: 'no charts are loading' (screenshot: three grey loading placeholders
on the home screen) right after the v3.18 install. Server /api/charts fine (v8, 8
pairs, errors []). Last app call before the report: POST /api/widget-pairs 04:54:01
UTC (pairs 7 -> 8).

App v3.19 (versionCode 40, 150,147 B, sha256
`221cd39d3b8f3f75dab2ff875563d18a31112b0093f67bd399bd078bf6785708`; `Api` UA 3.19,
`build.sh` 40 / 3.19): new `Diag.java` (one-line stack text + background POST to
`/api/client-log`, deduped, max 60 per process). `ChartWidgetProvider`:
`onUpdate` / `onReceive` / `renderAll` catch `Throwable` + report;
`renderIds` reports `chart.data` on the shared block, `chart.id<id>` per widget
and then paints an error card (`errorViews`: "Chart error" + exception class and
message instead of the chart, tap = SYNC) so a failed widget is never left on the
launcher placeholder; `chart.ok<id>` line after each update (tf, type, pips, size
dp, mini flag, state, m15 rows); `chart.draw<id>` on the render catch.
`HlWidgetProvider`: `hl.onUpdate` / `hl.data` / `hl.id<id>` / `hl.ok<id>` /
`hl.draw<id>`. Other providers log `*.onUpdate n=`. `AdrStatusService.tick`
catches `Throwable` + `svc.tick`; `Api.fetch` reports `api.fetch<kind>`.
`BootReceiver` also handles `MY_PACKAGE_REPLACED` and redraws all widgets after
an app update (manifest intent-filter).

Phone server `scripts/phone_server.mjs` sha256
`ac50a304bd67499a274a3768dc739b1690c8ff3ecd52f0281d818f763c6a6408` (backup
`.bak-v318-clientlog`), restarted: `POST /api/client-log` loopback only -> `client
<text>` in `server.log`; selftest logged. Tests: `phone-server-test.mjs` pass,
`chart-test.mjs` 332. APK apksigner v2+v3 verified, badging 40 / 3.19; copied to
both phone paths (v3.18 kept as `.bak-v318`), hashes match, `termux-open` sent.
Waiting for the user to tap Update; cause not yet known. Not seen on the phone.
Research UI only. Not financial advice.


## Rollback to v3.16 after the grey widgets (2026-12-24 05:44 UTC)

User request: "The widgets don't load anymore. Can we revert back to the previous settings or before we added the wrinkles? I believe we should go back to that stage and maybe do a separate application for that chart feature." Read as: go back to the build before the Renko / Range / P&F chart-type panel (v3.17) and before the M15 Asia range card (v3.18); the chart-type feature can live in a separate app later.

### What v3.19 showed on the phone (read 05:31 UTC)

v3.19 was installed at 05:28:35 UTC (the installer ran ~3 min after termux-open).
`grep 'client ' ~/btmmhack-server/server.log`: `boot: android.intent.action.MY_PACKAGE_REPLACED`,
`dash.onUpdate: n=1`, `chart.onUpdate: n=19`, then `chart.ok<id>` for all 19 Pair
Chart widgets (tf H1 / M15 / H8 / M1, sizes 252x233 -> 334x189 and 461x399 dp,
`mini=false`, `LIVE`, m15 185-192 rows), `hl.onUpdate: n=2` + `hl.ok272/273`,
`news.onUpdate: n=1`, `svc.tick: ok`; later `hl.onUpdate: n=1` + `hl.ok275`
(new High/Low Break widget, 270x290 -> 343x488), `tp.onUpdate: n=1` (new Trade
Plan widget at 00:33 ET). Zero `chart.id*`, `chart.data*`, `chart.draw*` or
`hl.id*` error lines. So the app drew every widget and `updateAppWidget`
returned without error; the grey loading placeholder stays in the launcher
(One UI 9 / Android 17, build `S911U1UES8GZK4`, 17 Nov 2026). Cause not found;
no app-side exception. The same text is logged as JSON notes in
`btmm_desk/desk_state.json`.

### Rollback APK (v3.16 code, versionCode 41)

Android will not install a lower versionCode over v3.19, and a reinstall of the
old APK would drop every widget instance and pref. So the rollback APK is the
phone backup of v3.16 (`~/btmmhack-adr-widget/BTMMAdrWidget.apk.bak-v316`,
versionCode 37, 129,526 B, sha256
`3aca4c50a65a9c980b78edb2348c355b7d2f3bdcb1e8e4005467d87f303e9724`) with only
the `versionCode` value in the binary `AndroidManifest.xml` changed from 37 to
41 (in place; `versionName` stays 3.16). `classes.dex` sha256 unchanged
(`84d79d9f0017cb98ac977761b8b0f5a56d7f947905664931614e2e5cf30c1a05`), resource
dump unchanged, signer certificate SHA-256
`ae1e8cd40835c2d848191c4e6ae358d65f7eae2938461e6dfdb066ba46226367` (same as
v3.16 / v3.18), zipalign 4, apksigner v2 + v3 verified, 129,550 B, sha256
`c8ff7ae308f5ce9e946f0b34d66d13f15e7db664605331351cffccfdfcae4ebb`. Local copy
`android/btmm-adr-widget/dist/BTMMAdrWidget-v3.16-code41.apk`. It installs as
an update over v3.19 and keeps the home-screen widgets and their prefs.

v3.16 has: Pair Chart (H1 / H8 / M1), High/Low Break (12 h 5 m chart + 90-minute
vertical lines), ADR, Dash, News, Trade Plan widgets. It has no bottom button
panel (Candles / Renko / Range / P&F + stepper), no M15 Asia range card and no
`Diag` client-log code.

### Upload

Copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
`~/storage/downloads/BTMMAdrWidget.apk` (previous v3.19 kept as `.bak-v319` in
both, in two separate calls); both hashes `c8ff7ae3...4ebb`; `termux-open` sent
at 05:42 UTC. The user must tap Update. Not yet seen on the phone: whether the
widgets load after the rollback (the launcher placeholder may need a phone
restart or a widget remove / add).

### Notes

- App source stays at v3.19 (`ChartTypes.java`, `AltChartDraw.java`, M15 code in
  `ChartData` / `ChartDraw` / `ChartWidgetProvider`) as the base for the
  separate chart-type app (Renko / Range / P&F) the user suggested. A future
  widget build from this source must set `build.sh` above versionCode 41.
- Phone server unchanged (`/api/charts` v8; v3.16 reads `hl5` rows `t < hlFrom`
  as before; `/api/client-log` stays, harmless). Not seen on the phone yet.
  Research UI only. Not financial advice.


## Test alert sent: weekly high touch (2026-12-24 05:46 UTC)

User asked for a test of a weekly alert. Ran `POST /api/test-alert` with
`{"tool":"all"}` on the phone loopback `127.0.0.1:8787` (header `x-ui-key` read
from `~/btmmhack-server/env`, not printed): `ok: true`, ids
`test-TEST-H1-HIGH-A-1798091182` and `test-TEST-H1-HIGH-B-1798091182`.
Texts: "Pair Chart · TEST H1 | leg A: touched last week high 1.3000. Price
1.3005." and "leg B: back at last week high 1.3000 after a 31-pip sweep.
Potential second leg. Price 1.3002.". Alert client service
`btmmhack-alertclient` was running (v1.3), alerts ON (`alertsOff: false`), and
its log shows `ALERT test-TEST-H1-HIGH-A-...` at 05:46:35 UTC and
`ALERT test-TEST-H1-HIGH-B-...` at 05:46:38 UTC (the `ALERT` line is written
only after the Termux notification command succeeds). `/api/status`: 8 alerts,
the two test alerts on top. Not seen on the phone: the notification shade.
Research UI only. Not financial advice.


## Pattern Agent widget: first mockups only (2026-12-24 05:58 UTC)

User request (~05:50 UTC): the pattern recognition engine runs in a separate
widget itself; like the other chart widgets (the pictures on the user's
YouTube channel); "a live agent at the click of a button so quickly analyze
the charts and give out a future or a rating on the probability of a
particular setup demonstrating for predicting candles"; "always give me the
mock up of how it will look like before we build anything".

Mockups only (nothing built, no app or server change): generator
`btmm_desk/tools/mock_pattern_agent.py` (PIL; live `/api/charts` v8 payload,
GBP/USD H1 last 72 candles; GBP/JPY H1 for the SHORT example). Sheets:
`shots/preview_pattern_agent_options.png` (3 layouts, before and after the
tap), `shots/preview_pattern_agent_states.png` (Option A: scanning, LONG
result, SHORT result, 2x2 mini cards); single cards
`shots/preview_pattern_agent_card_ready.png`, `_card_long.png`,
`_card_short.png`, `_card_split.png`.

Concept shown: a separate "Pattern Agent" widget in the same family as the
other chart cards (white card, logo + pair, blue TF chip, new purple
`✦ AGENT` chip, LIVE, pink SYNC, candles, 5 forecast slots on the right).
Bottom blue `✦ ANALYZE CHART` button. Tap: scanning state (1-3 s) -> result:
bias chip (`▲ LONG` / `▼ SHORT`), setup name (e.g. `W · second leg`),
probability bar + % (72% / 64%), dashed "ghost" forecast candles for the next
5 H1 candles drawn into the right slots, green target zone (`TP 1.28130`,
`+42.1 pips`), red invalidation line (`SL 1.27420`, `-28.9 pips`), purple
W / M pattern mark on the chart and a one-line note. The 2x2 mini card shows
the rating, setup, mini forecast and an ANALYZE button.

Three layout options:
- **Option A, verdict strip** (recommended): chart stays big; a slim strip
  under it shows bias + setup + probability bar + %; the note line replaces
  the footer after a scan; ANALYZE button in the bottom panel.
- **Option B, agent panel**: dark navy panel at the bottom with a big %,
  bias, setup, forecast / TP / SL lines, note and a RE-SCAN button; the
  chart is smaller.
- **Option C, split card**: chart on the top half; bottom block has a
  probability gauge, bias, setup, forecast / TP / SL lines and the ANALYZE
  button; before the first scan it reads "Tap ANALYZE".

Open, waiting for the user: which option to build; chart and time frame
(H1 Pair Chart candles, TF chip?); the engine (AI model like the daily Asia
report's Gemini, a rule engine on the back-tested setups, or both); whether
the forecast stays 5 ghost candles + TP / SL; wording of the not-financial-
advice line on the card. Mockups only. Research UI only. Not financial advice.


## Pattern Agent widget: Option A picked, 2x2 mini card = same as the 4x4 card (2026-12-24 10:35 UTC)

User reply (~10:25 UTC): "the small card needs to represent the same thing on
the full cards. and I like option A.."

Mockups regenerated (still mockups only, nothing built, no app or server
change). Generator `btmm_desk/tools/mock_pattern_agent.py`:
- `render_mini()` now returns `render_A(info)` scaled to 378x432 (half of the
  758x866 card). The 2x2 mini card is the same Option A card at half size:
  header (logo, pair, H1 chip, AGENT chip, LIVE, SYNC), candles, 5 ghost
  forecast candles, green TP zone, red SL line, W / M mark, verdict strip
  (bias chip, setup, probability bar + %), note line and the ANALYZE /
  ANALYZE AGAIN button. Same states: ready, scan, long, short.
- The old separate mini design (big % + sparkline only) is gone.
- LONG note line now computes the pips from the live price; the old
  hardcoded +42.1 / -28.9 did not match the chart labels after the data
  refresh.
- Sheet captions shrink to fit the cell width (no more overlap).

Live `/api/charts` v8 fetched 10:32 UTC (GBP/USD H1 live 1.27675): LONG
example "W second leg" 72%, TP 1.28130 (+45.5 pips), SL 1.27420 (-25.5 pips);
SHORT example GBP/JPY "M second leg" 64%, TP 206.573 (+16.8), SL 206.857
(-11.6). Files in `shots/`: `preview_pattern_agent_states.png` (Option A:
scanning, LONG, SHORT + 2x2 minis), `preview_pattern_agent_options.png`
(3 layouts, A marked as pick), `preview_pattern_agent_card_ready.png`,
`_card_long.png`, `_card_short.png`, `_card_split.png`,
`preview_pattern_agent_mini_ready.png`, `_mini_long.png`, `_mini_short.png`.

Picked: Option A (verdict strip). Still open before the design doc: which
engine (AI model like the Asia report's Gemini, rule engine on the tested
setups, or both) and if the forecast stays "next 5 candles + TP / SL".
Mockups only. Research UI only. Not financial advice.

## Pattern Agent widget: design doc for approval — AI model, next 5 H1 candles (2026-12-24 11:30 UTC)

User reply (~11:20 UTC): the engine is the trained AI model ("trained AI
model will be the choice"), and forecast option 2 is correct (next 5
candles + TP / SL).

Design doc written (not built; no app or server change):
`docs/superpowers/specs/2026-12-24-pattern-agent-widget-design.md`.
Key points:
- Option A verdict-strip card; the 2x2 mini card is the same card at half
  size (378x432 from 758x866).
- Engine: the pre-trained Gemini model that the Asia report already uses
  (`GEMINI_API_KEY` in the phone env; `GEMINI_MODEL` or default
  `gemini-3.5-flash-lite`), prompted as a BTMM pattern analyst with the
  pair's last 72 H1 candles from `/api/charts` v8 and computed levels
  (week high / low, ADR(14), swings). No custom training.
- Reply: strict JSON with bias LONG / SHORT / NONE, setup name,
  probability, TP, SL, pattern start level and 5 forecast H1 candles. The
  server checks the numbers (TP / SL sides of live price, valid OHLC,
  final forecast close nearer the target), clamps the probability to
  50-95 (below 50 shows as NO SETUP) and writes the note line itself.
- Phone server extra route `POST /api/pattern/analyze` (x-ui-key) in new
  module `alerts/pattern_agent.mjs`; limits: one scan per pair at a time,
  8 s between scans of the same pair, 60 scans an hour; one log line per
  scan. No server save in this build.
- App: new widget "Pattern Agent" in the BTMM 3x ADR app (next build
  after the phone's v3.16, versionCode 42 or more). H1 fixed, one pair
  per widget through the existing pair picker. States: ready, scanning,
  LONG, SHORT, no setup, error. Every card shows "not financial advice"
  right of the ANALYZE button.
- Not in this build: push alerts, scorecard / grading, server history,
  model training, other time frames, Worker changes.
Waiting for the user's OK on the design doc before any build. Research UI
only. Not financial advice.

## Pattern Agent widget: self-taught loop added to the design (2026-12-24 11:40 UTC)

User (~11:35 UTC): "if we can have the pattern I mean the robot be
self-taught will be nice. because the screenshots and past results on a
YouTube channel are very unique setups".

Design doc updated (not built; no app or server change):
`docs/superpowers/specs/2026-12-24-pattern-agent-widget-design.md` now has
a "Self-taught loop" section. The Gemini model itself does not change
between calls (no fine-tuning), so the robot learns around it:
- Pattern library: `btmm_desk/data/pattern_library.json` (new) built once
  from the 219 marked screenshots (`out/yt/labels.json`: 146 rows with
  setup tags; typ1 33, typ2 25, trap 40, style22 10, box_trade 10, ...),
  `yt_patterns_report.md` and the box walk-forward study. One record per
  setup: name, price action, box markup, direction, count, back-test note.
  A compact copy goes into every scan brief. The channel teaches shapes:
  the archive has no dates or exit prices, so the posts are claims, not
  verified results.
- Scan log + grader: every scan saved in KV `pattern_scans` (last 300:
  pair, time, 72 H1 candles, live price, answer, displayed probability).
  The 2-min tick and each scan grade it with the real H1 candles: TP
  first, SL first (a candle that touches both counts as SL), open, none
  after 24 H1 candles, no data. Forecast score: real close after 5 H1
  candles vs the last ghost close (error in pips, direction ok / wrong).
- Next brief gets the record block (overall + per-setup record, last 3
  graded cases, lessons). Model must use it and return NONE when the
  setup has 6+ graded scans and hit rate <= 50 %. Displayed probability
  blended: `shown = round((6 * p_ai + tp_first) / (6 + graded))`, whole
  number 50-95, below 50 = NO SETUP. Label above the bar shows
  `probability · record 6/9` once the setup has 3+ graded scans.
- Weekly self-review ("coach"): Sunday after 10:00 UTC with >= 5 new
  graded scans; one Gemini call returns max 6 short lessons, saved in KV
  `pattern_lessons` (last 10 sets) and put into the next briefs. Text only:
  it cannot change the card, checks or TP / SL.
- Later (not in this build): at 300+ graded scans, try a small trained
  model (logistic regression) on our own features with walk-forward; turn
  on only if it beats the blended record on the last 50 graded scans.
- Mockups regenerated with the record label:
  `shots/preview_pattern_agent_card_long.png` (record 6/9),
  `_card_short.png` (record 11/16), `_card_ready.png`, `_card_scan.png`,
  `preview_pattern_agent_states.png`, `_mini_long.png`, `_mini_short.png`,
  `_mini_ready.png`; generator `btmm_desk/tools/mock_pattern_agent.py`
  (record label in Option A). Label checked: no overlap on the 4x4 card or
  the 2x2 mini.
Waiting for the user's OK on the design before any build. Research UI
only. Not financial advice.

## 2026-12-24 12:20 UTC — Pattern Agent widget v3.20 + self-taught loop built

User: "OK, build the Pattern Agent widget and the self-taught loop as designed."

**Server (phone server v2.1).** New `alerts/pattern_agent.mjs`,
`alerts/pattern_library.mjs` (compact copy of the pattern library, 18
setups) and a new route in `alerts/phone_server.mjs`:
- `POST /api/pattern/analyze {e8}`. Auth: **loopback OR `x-ui-key`** (the
  same `local || keyOk` check as `/api/widget-pairs` and
  `/api/trade-plan/*`): the widget app has no UI key. The design said
  `x-ui-key` only; this is the one deliberate deviation. 400 bad pair,
  403 non-loopback without key, 429 busy / 8 s gap per pair / 60 scans per
  hour, 503 no H1 chart or no key, 502 AI call failed or failed checks.
  Log: `pattern <E8> ok <bias> <ms> ms` or `pattern <E8> FAIL <reason>`
  (the key is never logged).
- `runPatternAgent`: last 72 H1 candles + live price + pattern library +
  record block (overall and per-setup record, last 3 graded cases,
  lessons) -> Gemini (`GEMINI_MODEL` or `gemini-3.5-flash-lite`), retry once
  on a retryable error. Reply checks (`validatePatternAnswer`): bias,
  setup, prob clamp 50-95, side order (`LONG: sl < live < tp`), tp / sl
  inside 3x the 72-bar range, `from` inside the range, 5 forecast candles
  with valid OHLC and at least 1 pip of range, inside a sane range, first
  open near live, last close nearer TP than SL. Bad reply -> 502.
- Blend in percent units: `shown = round((6 * p_ai + 100 * tp) /
  (6 + graded))`; own setup record when it has 3+ graded scans, else the
  overall record; clamp 50-95; raw below 50 or (graded >= 6 and hit-rate
  <= 50 %) -> NO SETUP. Label `probability · record a/b` when the record
  used has 3+ graded scans.
- Only LONG / SHORT scans are saved in KV `pattern_scans` (last 300).
  Grading (2-min tick and each scan): closed H1 bars only; TP / SL touched
  in the same candle = SL; OPEN with bars; NODATA after 2 days without
  chart data; forecast error in pips (real close after 5 H1 vs the last
  ghost close).
- Weekly coach review in the tick (`maybePattern`): Sunday (UTC) at
  >= 10:00 UTC, not yet run that UTC day, 5+ new graded scans -> Gemini
  returns max 6 lessons (100 chars each), saved in KV `pattern_lessons`
  with history (last 10 sets), added to the next briefs. Text only.
- Note format: `<setup> off <from> · TP <tp> (+<pips>) · SL <sl> (−<pips>)
  · HH:MM ET` (one decimal pips); NONE: `no clean setup · HH:MM ET`.
- Tests: new `alerts/pattern-test.mjs` — all pass. Existing `test.mjs`,
  `phone-server-test.mjs`, `chart-test.mjs` pass; `test-e2e.mjs` has 3
  old clock-dependent failures (worker pair edges / month box; not
  touched by this change).

**Android app v3.20 (versionCode 42).** New
`PatternAgentWidgetProvider.java`, `PatternData.java`,
`PatternChartDraw.java`, `res/layout/widget_pattern.xml`,
`res/xml/pattern_widget_info.xml`, drawables `pattern_btn_bg`,
`pattern_btn_busy_bg`, `chip_agent_bg`; manifest receiver; strings
(`Pattern Agent`). Card (Option A): header (logo, pair, blue H1 chip,
purple `✦ AGENT` chip, state chip, pink `↻ SYNC`), one bitmap = last 72
H1 candles + 5 ghost forecast candles (blue for LONG, red for SHORT) +
green TP band + red dashed SL line + price / pips labels + `W` / `M` ring
at the extreme swing candle + blue live price + ET date axis + verdict
strip (bias chip, setup, `probability · record a/b`, 10-segment bar, big
%), one note line, bottom panel with the blue `✦ ANALYZE CHART` /
`✦ ANALYZING…` / `✦ ANALYZE AGAIN` button and `not financial advice`
(shown in every state). The same layout is used at 2x2 (scale 0.6) up to
big sizes; bitmap RGB_565, capped at 320,000 pixels.
- ANALYZE tap -> provider broadcast -> `Api.postPatternAnalyze` (POST
  loopback, no key, read timeout 60 s) -> result saved in widget prefs ->
  every Pattern widget of that pair redraws. Result stays until ANALYZE
  AGAIN. A failed scan keeps the old result and shows the amber strip
  `Agent not ready · <short reason>` (or `Agent busy · try again in N s`).
  SYNC chip = refresh; chart tap = tracker page.
- Pair picker: same `ChartConfigActivity`; the pattern pair joins
  `ChartWidgetProvider.widgetPairs()` (monitored pairs, 12-pair limit).
  `AdrStatusService.tick` redraws Pattern widgets every 30 s.
  `Api.USER_AGENT` = `btmm-adr-widget/3.20`.
- Desktop JVM test `test/PatternJvmTest.java` passes (reply parse,
  guards, JSON round trip, labels, pips, buttons, error text, note line,
  pickCandles). APK: 166,918 bytes, sha256
  `758753a06d2a002dffefd49a9345d4130e95ad8ad24ce6f3c1da7e104a0e0574`,
  apksigner v2+v3 verified, badging 42 / 3.20.

**Deploy and live checks (12:17-12:20 UTC).**
- 3 files uploaded to `~/btmmhack-server/scripts/` (old `phone_server.mjs`
  kept as `phone_server.mjs.bak-v20`); `btmmhack-server` restarted (pid
  24358); `/health` v2.1; next tick ok.
- Live route test from the phone loopback (real `GEMINI_API_KEY`):
  GBPUSD 200 ok NONE `no clean setup · 07:18 ET` 1170 ms; GBPJPY 200 ok
  NONE 3208 ms; XAUUSD 200 ok NONE 837 ms. All three were NONE at this
  hour, so the live LONG / SHORT path (levels, forecast, blend, record)
  was checked with the fake Gemini tests only, not by the live model yet.
  No pattern key in `kv.json` yet (NONE scans are not saved).
- APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent (installer dialog open on the phone; user taps Update).
- Not seen: the widget on the home screen (display, tapping ANALYZE from
  the phone, a real LONG / SHORT card), grading after closed H1 bars, the
  Sunday coach review. Research UI only. Not financial advice.

## 2026-12-24 12:40 UTC — Widget blank-screen fix: app v3.21 (versionCode 43)

**Cause found.** The dark blank cards (launcher placeholder, no error in
  the app log) came from a plain `<View>` in the widget layouts. RemoteViews
  inflates only classes with the `@RemoteView` annotation (AOSP RemoteViews:
  `INFLATER_FILTER = clazz -> clazz.isAnnotationPresent(RemoteViews.RemoteView.class)`),
  and `android.view.View` has none (AOSP View.java:
  `@UiThread public class View implements ...`). The launcher fails to
  inflate the layout (`Class not allowed to be inflated android.view.View`)
  and shows its placeholder; `AppWidgetManager.updateAppWidget` in the app
  still succeeds, so the log showed `chart.ok...` for every card.
- **Where:**
  - `res/layout/widget_chart.xml` line 198: spacer in the new bottom panel
    `w_panel`, added in v3.17 -> all Pair Chart and High/Low Break cards
    failed from v3.17 to v3.20. This is why the v3.16 rollback worked and
    v3.20 failed again.
  - `res/layout/widget_news_mini.xml` line 140: spacer in the small News
    card (older) -> that card never inflated.
  - `res/layout/widget_trade_plan_row.xml` line 113: the `r_line` divider
    -> the Trade Plan card never inflated (added on the phone at 00:33 ET
    during the outage, so it was never seen working).
- **Fix:** all three `<View>` elements are now `<FrameLayout>` (allowed
  class; same size / weight / color). New guard test
  `alerts/widget-layout-test.mjs` checks every `res/layout/widget_*.xml`
  against the RemoteViews allowed class list: `widget layouts: 12 files,
  0 bad tags`. `grep '<View' res/layout/widget_*.xml` -> none. Compiled
  APK xmltree: no `E: View`; `FrameLayout` at the three places.
- **Build:** `build.sh` defaults VERSION_CODE 43 / VERSION_NAME 3.21;
  `Api.USER_AGENT` = `btmm-adr-widget/3.21`. APK 166,918 B, sha256
  `4d0ab6165e9feb5f58e8a68c3da036a458b482bf4b998527528171252c446afe`,
  apksigner v2+v3 verified, badging 43 / 3.21; `PatternJvmTest` passes.
- **Phone:** v3.20 APK kept as `BTMMAdrWidget-v3.20-code42.bak` in both
  dirs (sha `758753a0...0574`); v3.21 copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hashes match), `termux-open`
  sent. Installed at 12:39 UTC (versionCode 43 on the phone at 12:40 UTC;
  server log shows chart widget 233 redrawing `chart.ok` lines). The cards
  on the home screen are not seen yet; if a card stays blank, remove it
  and add it again.
- Not seen: the cards on the home screen after the update. Not financial
  advice.

## 2026-12-24 13:24 UTC — Pattern Agent bot: own dashboard, multi-time-frame (M15 / H1 / H8), side filter, M15 default; Asia range alerts removed

User request (12:50 UTC): the Pattern Agent bot needs its own dashboard; the
pair list must follow the home screen Pattern Agent widgets; the bot must run
on several time frames; the dashboard must switch time frames off and on and
pick buy-only / sell-only signals; the widget must let the user change the
time frame; the default must be M15 (Asia range TYP1/2/3 setups), not H1;
remove alerts on the M15 Asia range sweep, keep only the last-week (H1) and
last-month (H8) zone alerts.

**Server (alerts/):**
- `pattern_agent.mjs`: time frames `M15, H1, H8` (`PATTERN_TFS`,
  `PATTERN_DEFAULT_TF = "M15"`); `patternChartInfo(st, e8, now, tf)` reads
  `st.m15charts` (v1, `.m15`), `st.h1charts` (v3, `.h1`), `st.h8charts`
  (v4, `.h8`), closed candles only (`t + tfSec <= now`), last 72, min 24;
  brief adds `tf`, `tfSec`, `side`, `horizonBars`, `monthHigh / monthLow`;
  grading per time frame (`PATTERN_TF_GRADE_BARS`: M15 96 bars = 24 h, H1 24,
  H8 24 = 8 days; an OPEN scan older than 2 days becomes NODATA); side filter
  (LONG / SHORT): the other side becomes NONE with note
  `side filter: LONG only · HH:MM ET` and is not saved as a scan;
  `runPatternAgent` takes `opts.tf` (default M15) and `opts.side` (default
  BOTH).
- Bot state KV key `pattern_bot` (v1): `settings { tfs {M15,H1,H8}, side }`
  (defaults all on, BOTH), `pairs` (from the app), `last["E8|TF"]` (full
  result), `bar["E8|TF"]` (last scanned closed bar), `pairsAt`, `lastAutoAt`,
  `updatedAt`. Functions: `setPatternSettings`, `setPatternPairs` (upper
  case, dedupe, bad dropped, max 12; empty list stops the bot and clears
  `last` / `bar`; removed pairs are pruned), `runPatternScan` (agent +
  save), `maybePatternBot` (every 2-min tick: each pair x enabled time
  frame once per closed bar; a failed scan marks the bar so it is not
  retried every tick; shared hourly AI budget 120 calls, auto + manual),
  `patternBotState` (dashboard view, no candle rows), `patternSignalsView`
  (full results for the app poll), `recordByTf`, `recentGraded`,
  `patternBudget`.
- `pattern_page.mjs` (new): `/pattern` dashboard (dark style like
  `/trade-plan`): time frame buttons M15 / H1 / H8, side buttons Buy + sell /
  Buy only (LONG) / Sell only (SHORT), Scan enabled now, pairs + latest
  signal per pair and time frame, record overall + per time frame + per
  setup, recent 15 graded scans, coach lessons.
- `phone_server.mjs`: routes `GET /pattern` (+ `/pattern.html`),
  `GET /api/pattern/bot`, `GET /api/pattern/signals`,
  `POST /api/pattern/pairs`, `POST /api/pattern/settings`,
  `POST /api/pattern/run` (loopback or `x-ui-key`), updated
  `POST /api/pattern/analyze {e8, tf}` (default M15, bad tf 400, limit keys
  `E8|TF`, shared budget, log `pattern E8 TF ok ...`); `maybePattern` also
  runs `maybePatternBot` and logs `pattern bot: N scan(s), M failed`.
- `pair_alerts.mjs`: the M15 Asia range card is charts only: `pairCards()`
  returns H1 (last week) + H8 (last month) only; old saved M15 edges are
  pruned by the next run. `worker.mjs` home page text updated (no M15 alert
  line, new Pattern Agent link); `ChartData.RULES` text updated in the app.

**App (v3.22, versionCode 44):**
- Pattern widget: blue time frame chip (`M15 ▾` default; tap = M15 -> H1 ->
  H8 -> M15, saved per widget `pat_tf_<id>`, broadcast `ACTION_TF`); card
  shows the latest bot signal of its pair + time frame from
  `GET /api/pattern/signals` (polled every 30 s by `AdrStatusService`), or
  the local ANALYZE reply when newer; ANALYZE sends `{e8, tf}` and targets
  widgets of the same pair AND time frame; chart, footer, note, forecast pill
  (`next 5 <tf>`) and empty text (`No <tf> chart...`) use the chip time
  frame; default result parse for old saved data = H1.
- `PatternData`: `tf` field, `fromJson(body, e8, tf)`, `fromSignals(json,
  e8, tf)` (`last["E8|TF"]`), `isTf`, `nextTf`, `chartTf`, `noteLine(...,
  tf)`, error line for `no m15/h8 chart`, `bad time frame`.
- `ChartWidgetProvider.syncPairs`: also sends the Pattern Agent widget pairs
  to `POST /api/pattern/pairs` (prefs `pat_pairs_sig`); the general
  `/api/widget-pairs` list is unchanged (still includes Pattern widgets).
- `Api`: `USER_AGENT btmm-adr-widget/3.22`, `fetchPatternSignals`,
  `savedPatternSignals`, `postPatternPairs`, `postPatternAnalyze(ctx, e8, tf)`;
  `strings.xml` `pattern_widget_desc`, `MainActivity` sub / help / pages
  text, `widget_pattern.xml` default chip `M15`.

**Checks:** `node alerts/pattern-test.mjs` 184 checks pass; `pair-alerts-test`
pass (M15 block now expects no M15 card / edge / alert and pruning of an old
M15 edge); `test` 38, `phone-server-test` 86, `chart-test` pass;
`test-e2e` 142 pass / 1 fail (known clock-dependent H8 forming month box);
`widget-layout-test` passes; `build.sh` -> versionCode 44 / 3.22, 171,014 bytes,
sha256 `c36661a3f4ed175ca973d2e2e2a4543acad6c2e4df04202ad869ab11bd4618a6`,
apksigner v2+v3 verified; `PatternJvmTest` all checks pass.
**Phone:** NOT deployed yet: Tailscale pings the phone (DERP) but TCP ports
8022 (sshd) and 8787 (server) did not answer at 13:05-13:24 UTC, so the
scripts stay in `alerts/` and the APK in `android/btmm-adr-widget/dist/`.
The phone still runs server v2.1 and app v3.21. Push both together (server
first) when the phone answers again. Design:
`docs/superpowers/specs/2026-12-24-pattern-agent-bot-design.md`.
Not financial advice.

## 2026-12-24 15:05 UTC — Pattern Agent bot v3.22 deployed to the phone (server + app)

- **Phone server:** scripts copied to `~/btmmhack-server/scripts/` (old
  copies kept as `.bak-v21`): `pattern_agent.mjs` sha256
  `7983e859685a97b5f6c5cf0711c2bf7cab58a0c45f285504396de83b52515412`,
  `pattern_page.mjs` `6a3b4f4df9f221316ce0e3f6fdcd45009227595b8d09415b3cb7fa3b766e7448`
  (new), `phone_server.mjs`
  `060af50226b74dcb24eded05711da4d728e3e1299cdaa710c3edc5ab00d6d7ce`,
  `pair_alerts.mjs` `e9c10eb8d72c8adc4f8f9af5fed0f17fa5d2e288229d1e1d4a12ef075dec48d1`,
  `worker.mjs` `c1bd15684e3bd342f1d7cfa72a463b5d55438a0c6f99d07d708fa71cf06883af`;
  hashes match local; `node --check` ok; `sv restart btmmhack-server`
  (pid 3514). `/health` ok, `GET /pattern` 200 (19,092 B),
  `/api/pattern/bot` and `/api/pattern/signals` answer (pairs [], settings
  all time frames on, side BOTH).
- **SSH was down first:** at 13:05-13:24 UTC the phone pinged on Tailscale
  but TCP 8022 and 8787 did not answer; at 14:56 UTC only 8787 answered
  (server v2.1 up) and sshd stayed down until the user ran `sv up sshd` in
  Termux (service was "normally down", pid 27814).
- **Live bot check (loopback, temp pair GBPUSD, cleared afterwards):**
  14:58 UTC first run: 3 due (M15, H1, H8), 2 ok + 1 failed (H1 failed
  once; no reason was logged then). Added per-scan log lines
  (`pattern <E8> <TF> ok|FAIL ...`, via `opts.log`) in `maybePatternBot`
  and a one-pass-at-a-time guard (`botBusy` -> skipped, reason "busy"),
  because the 2-min tick and the forced run scanned the same bars together
  at 10:00 ET (2 + 3 calls). 15:00 UTC second run: `pattern bot: 3 scan(s),
  0 failed` from `POST /api/pattern/run` — M15 NONE "no clean setup",
  H1 LONG "W · second leg" 70 %, H8 LONG "W · second leg" 68 %. Log lines
  seen: `pattern pairs: GBPUSD`, `pattern GBPUSD M15 ok NONE 1198 ms`,
  `pattern GBPUSD H1 ok LONG 70% (AI 70) 3804 ms`, `pattern GBPUSD H8 ok
  LONG 68% (AI 68) 3020 ms`, `pattern bot: 2 scan(s), 0 failed`, `pattern
  scan now: 3 scan(s), 0 failed, 0 skipped`, `pattern pairs: (none)`;
  after clearing: pairs [], last {}. The live check saved real GBPUSD
  H1 / H8 LONG scans in `pattern_scans` (they grade like any scan).
  Tests after the change: `pattern-test` 184 pass, `phone-server-test` 86
  pass.
- **App:** v3.21 APK kept as `BTMMAdrWidget-v3.21-code43.bak` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/` (sha `4d0ab616...`).
  v3.22 copied to both dirs (sha `c36661a3...18a6` matches local),
  `termux-open` sent, installed: `cmd package list packages
  --show-versioncode` -> `com.btmmhack.adrwidget versionCode:44` at
  14:56 UTC (log `client boot: android.intent.action.MY_PACKAGE_REPLACED`,
  `client svc.tick: ok`, chart widgets redraw `chart.ok`).
- **Not seen yet:** no Pattern Agent widget is on the home screen at the
  moment (`pat.onUpdate` only at 07:41 ET for widget 280 NSDQ), so the app
  has not posted `/api/pattern/pairs` yet and the bot pairs stay empty.
  The time frame chip, the `/pattern` dashboard in a browser and the
  widget-pair sync need a Pattern Agent widget added to the home screen.
  Not financial advice.

## 2026-12-24 15:15 UTC — Pattern Agent v3.22 preview render + live SP widget fixes (bot retry, live-price rule)

- **Update prompt:** `termux-open ~/storage/downloads/BTMMAdrWidget.apk` re-sent
  at 15:07 UTC (v3.22 / versionCode 44 was already installed at 14:56 UTC;
  no Pattern Agent widget was on the home screen at that time).
- **Preview rendering:** `shots/preview_pattern_agent_v322_m15.png` (M15
  chip, real M15 candles from the phone `m15charts` for GBP/USD and
  GBP/JPY): before a scan, LONG 72 % with "next 5 M15" forecast, SHORT 64 %,
  and the 2x2 mini. Not a phone screenshot: `/system/bin/screencap` in Termux
  fails ("Capturing failed") on Android 14. `btmm_desk/tools/mock_pattern_agent.py`
  now takes a time frame (`prep(..., tf="M15")`, footer "Asia 19:00–02:00 ET
  · H ... · L ... · pips", pill "next 5 <tf>", M15 axis) and reads
  `/tmp/patmock/charts_m15.json`.
- **Live, from the home screen Pattern Agent widget (SP):** the app posted
  its pairs: `pattern pairs: AUDCAD` (10:05:57 ET), then `(none)`, then
  `pattern pairs: SP` (10:06:54 ET) -> pair sync works. The widget chip was
  tapped: `pat.ok290: e8=SP H8` (10:07:07 ET) -> the chip cycles M15 -> H1
  -> H8 on the phone. `pat.scan: SP H8 FAIL ...` came from an ANALYZE tap.
- **H1 / H8 failures:** SP H1 and H8 failed `AI reply failed checks: LONG
  needs sl < live < tp` (also H8 `SHORT needs tp < live < sl`). Cause: on SP
  H8 `live` (tick mid 7426.55) is far above the last closed H8 close
  (7388.7); the model set LONG levels from the closed candles, so tp sat
  behind live. Fix in `alerts/pattern_agent.mjs`: (1) one retry when the
  reply is not JSON or fails the checks (the retry text carries the check
  error and the tp/sl rules); (2) prompt rule: "live is the price NOW ...
  trade the right edge at live, not at lastClose ... if the target is
  already behind live, answer bias NONE"; brief text says the same. New
  test: failed check -> one retry with the error -> ok LONG (2 AI calls).
  `pattern-test` 185 checks pass, `phone-server-test` 86 pass.
- **Deployed:** `pattern_agent.mjs` sha256
  `7c0680d08100fa0ec398650a2919756a9eaddf7f6b1e75413917a3bb558b4179`,
  `sv restart btmmhack-server` (pid 12164). Forced run 15:14 UTC with the
  SP widget: `pattern scan now: 3 scan(s), 0 failed, 0 skipped`; SP|M15,
  SP|H1, SP|H8 all NONE "no clean setup · 10:14 ET".
- **Not seen yet:** a LONG / SHORT bot signal produced by the retry path on
  the phone, and the preview image vs the real card on the screen.
  Not financial advice.

## 2026-12-24 15:25 UTC — Pattern Agent widget v3.23 (versionCode 45): button card, no chart

User request (15:15 UTC): the box belongs to the chart widget (M15); the bot
widget should be a widget with buttons, not charts: press the button and it
scans that pair and time frame right then and there.

- **Button card, no chart** (`res/layout/widget_pattern.xml`,
  `PatternAgentWidgetProvider.java`): header (logo, pair, purple AGENT chip,
  state chip, pink SYNC), three time frame buttons **M15 / H1 / H8** (active =
  blue; tap selects that time frame on the card, no scan; `ACTION_TF` with
  data `btmmpat://tf/<id>/<TF>`; M15 default), the result panel (bias chip:
  green LONG / red SHORT / grey NO SETUP / purple READING; setup name;
  probability %; 10-segment text bar U+25B0 / U+25B1 + "probability · record
  x/y"; or "No scan yet · tap ANALYZE: the agent reads GBP/USD M15 now"),
  the note line (scan note or time frame footer), the blue button
  **✦ ANALYZE M15** (shows the selected time frame; "✦ ANALYZING…" while
  busy) and "not financial advice". Tap the result panel opens `/pattern`.
  No candle bitmap any more: `PatternChartDraw.render` is not called (the
  file stays: `pickCandles` is used by `PatternJvmTest`).
- **ANALYZE** sends `POST /api/pattern/analyze {e8, tf}` for the widget's pair
  + selected time frame (unchanged server route); every Pattern widget of the
  same pair + time frame shows READING and gets the reply; a newer local
  reply wins over the polled bot signal. No server change in this version.
- **Pair Chart card unchanged:** the Asia box stays on the Pair Chart M15
  card. The bot card has no box and no chart.
- **Files:** `widget_pattern.xml` rewritten; new drawables
  `pattern_tf_on_bg`, `pattern_tf_off_bg`, `pattern_result_bg`,
  `pattern_bias_long_bg`, `pattern_bias_short_bg`, `pattern_bias_none_bg`,
  `pattern_bias_busy_bg`; `pattern_widget_info.xml` (drop size 4x3 =
  250 x 140 dp, minResize 40 x 40); `PatternAgentWidgetProvider.java`
  rewritten; `PatternData.java` comment; `strings.xml`
  `pattern_widget_desc`; `MainActivity` help text; `build.sh` 45 / 3.23;
  `Api.USER_AGENT btmm-adr-widget/3.23`. Preview drawing
  `shots/preview_pattern_agent_v323_buttons.png` from the new
  `btmm_desk/tools/mock_pattern_agent_buttons.py` (drawing, not a phone
  screenshot).
- **Checks:** `widget-layout-test` 12 files, 0 bad tags; `build.sh` ->
  versionCode 45 / 3.23, 175,682 B, sha256
  `07e16bb20e77804902e3ce1073e00ba724c5e9ae399255d3c454e458033460e8`,
  apksigner v2+v3 verified; `PatternJvmTest` all checks passed.
- **Phone:** v3.22 APK kept as `BTMMAdrWidget-v3.22-code44.bak` in both
  dirs; v3.23 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent at 15:23 UTC; installed: `versionCode:45` at 15:23 UTC (log `client
  boot: android.intent.action.MY_PACKAGE_REPLACED`). The old SP Pattern
  widget was removed at 10:17 ET (`pattern pairs: (none)`), so no Pattern
  widget is on the screen after the update: add a new Pattern Agent widget
  to see the button card. **Not seen yet:** the button card on the screen, a
  time frame button tap, an ANALYZE scan from the new card.
  Not financial advice.

## 2026-12-24 15:40 UTC — /pattern dashboard in the tracker Market Maker table style; button card seen live

User request (15:28 UTC), with a screenshot of the ADR tracker
"Market Maker dashboard: all pairs" table: "I meant the widget should look
something like this as well as tell me again where are you scanning for what
does the box does". Read as the Pattern Agent dashboard (/pattern) look; the
home screen Pattern Agent widget stays the v3.23 button card.

- **`alerts/pattern_page.mjs` rewritten in the tracker look** (same header,
  brand logo, gold `table.mm` header cells, blue SYMBOL / TF / SCAN cells,
  green LONG, red SHORT, grey NO SETUP, bright blue PROB from 70 %, tables
  scroll sideways inside their panel; same API routes, same switches:
  `data-tf`, `data-side`, "Scan enabled now", `?key=` read-only rule).
  Main table "Pattern Agent dashboard: pairs and time frames": one row for
  each pair and time frame: SYMBOL | TF | BIAS | SETUP | PROB | RECORD |
  SCAN ET | NOTE. A TF that is off shows grey "H1 off" / "switched off in the
  settings"; a TF on without a scan yet shows "no scan yet: waiting for the
  next closed candle". Below: Settings (M15 / H1 / H8, Buy + sell / Buy only
  / Sell only, Scan enabled now), Record tiles, By time frame, By setup,
  Recent graded scans, Coach lessons, and a legend that says where the bot
  scans (pairs from the Pattern Agent widgets, last 72 closed candles of the
  time frame from the E8 Markets data, one call per closed candle) and what
  the box is (gold box on the Pair Chart M15 card = Asia range 00:00-07:00
  UTC = 19:00-02:00 ET, today's forming box and the day before; TYP1/2/3 on
  M15; Pair Chart H1 card = last-week box, H8 card = last-month box).
- **Checks:** page script `node --check` ok; `pattern-test` all pass,
  `phone-server-test` all pass; widget `alerts/pattern_page.mjs` sha256
  `49f719871109bfc325503d2b577376ca8dcc9bb582a3b6735280caa038b861b6`.
- **Phone (server):** `~/btmmhack-server/scripts/pattern_page.mjs` backed up
  as `pattern_page.mjs.bak-v322`, new file uploaded (phone sha = local sha),
  `sv restart btmmhack-server`, log `10:35:25 ET listening on
  http://0.0.0.0:8787 (worker code v2.1)`; `GET /pattern` -> 200, 23,399 bytes,
  has "Pattern Agent dashboard: pairs and time frames".
- **Rendered in a real browser** (Chromium, capture server
  `btmm_desk/tools/serve_pattern_page_capture.mjs` serving the phone's saved
  /pattern HTML + the real /api/pattern/bot reply at 10:35 UTC; no JS errors,
  no page overflow at 393 px or 925 px, tables scroll inside the panel):
  `shots/dashboard_pattern_v323_phone.png`,
  `shots/dashboard_pattern_v323_phone_right.png` (scrolled to NOTE) and
  `shots/dashboard_pattern_v323_wide.png`. Real data at that time: pairs
  ['NSDQ'], M15 on, H1 off, H8 off; NSDQ M15 = NO SETUP "no clean setup ·
  10:30 ET", H1 off, H8 off; Record 4 scans / 0 graded / 4 open; By setup
  "W · second leg" 4 open; no graded scans yet.
- **v3.23 button card seen live on the phone:** new widget 291 NSDQ
  343x360: `pat.ok291: e8=NSDQ M15 343x360 LIVE scan` ->
  `pat.scan: NSDQ M15 ok NONE no trade` -> `pat.ok291 ... LIVE NONE`;
  then H1 selected and scanned (`pat.scan: NSDQ H1 ok NONE no trade`);
  `pattern bot: 1 scan(s), 0 failed` at 10:30:06 ET; bot pairs ['NSDQ'].
  The user switched H1 and H8 off in the dashboard.
  Not financial advice.

## 2026-12-24 15:56 UTC — Pattern Agent widget v3.24 (versionCode 46): Market Maker table style

User request (15:44 UTC): "I wanted you to have the widget with the same type
of style that I just showed you in the picture" (the ADR tracker Market Maker
table: gold header cells, blue SYMBOL cell, coloured cells, dark gaps). The
home screen Pattern Agent widget now uses that table style; behaviour is the
same as v3.23 (time frame buttons select, ANALYZE scans that pair + time frame
now, tap the table opens /pattern).

- **`res/layout/widget_pattern.xml` rewritten** (no white card): dark table
  `pattern_table_bg` (#16202C, rounded 16dp, border #263A59). Rows:
  strip (logo on white plate, `PATTERN AGENT`, LIVE cell green / red ERROR /
  grey, SYNC cell blue); gold header cells `SYMBOL | TF | BIAS | PROB |
  RECORD` (#CFA93C, dark text, bold); data cells `p_sym` (blue #2E7BD6, white
  bold left), `p_tf` (blue #3F6F9F), `p_bias` (green #2E9E44 LONG, red
  #C0392B SHORT, grey #3D4B5C NO SETUP / NO SCAN / ERROR, bright blue
  #1E86E0 READING), `p_prob` (blue, bright blue from 70 %), `p_record`
  (grey); gold `NOTE` label cell + grey note cell (`p_note`, up to 2 lines,
  auto-fit); time frame button cells `p_tf_m15` / `p_tf_h1` / `p_tf_h8`
  (selected = blue like SYMBOL, others grey) + bright blue `p_analyze`
  ("✦ ANALYZE M15", busy: grey "✦ ANALYZING…"); `p_hint` "not financial
  advice". Tap `p_result` (the table) opens `/pattern`. Table rows share
  the free height (weights 0.52 / 1.2 / 0.98), so the same card works from
  2x2 up and fills the 343 x 360 dp NSDQ widget.
- **New files:** drawables `pattern_table_bg`, `pattern_logo_bg`,
  `pattern_cell_head`, `pattern_cell_sym`, `pattern_cell_green`,
  `pattern_cell_green_dim`, `pattern_cell_red`, `pattern_cell_blue`,
  `pattern_cell_hot`, `pattern_cell_grey`; `res/values/pattern_styles.xml`
  (`PatternHeadCell`, `PatternCell`, `PatternBtnCell`). Removed the v3.23
  drawables (`pattern_tf_on_bg`, `pattern_tf_off_bg`, `pattern_bias_*_bg`,
  `pattern_result_bg`, `pattern_btn_bg`, `pattern_btn_busy_bg`,
  `chip_agent_bg`).
- **`PatternAgentWidgetProvider.java`**: buildViews / applyScale rewritten
  for the new ids and cells (note auto-fit: innerW = wDp - 44 * sc, max 2
  lines; `segBar` removed); state chip in table colours; same ACTION_TF /
  ACTION_ANALYZE / refresh / open `/pattern` intents. `strings.xml`
  `pattern_widget_desc`, `MainActivity` help text, `PatternData.java`
  comment, `pattern_widget_info.xml` comment, `build.sh` 46 / 3.24,
  `Api.USER_AGENT btmm-adr-widget/3.24`.
- **Checks:** `widget-layout-test` 12 files, 0 bad tags; `build.sh` ->
  versionCode 46 / 3.24, 179,771 B, sha256
  `8c92625ca64530841eeb6d5e8c2cc21f443963184177b0d6f376794574074085`,
  apksigner v2+v3 verified; `PatternJvmTest` all checks passed. Preview
  drawing `shots/preview_pattern_agent_v324_table.png` via new
  `btmm_desk/tools/mock_pattern_agent_table.py` (4 states at 343 x 360 dp,
  2 px per dp; drawing, not a phone screenshot).
- **Phone:** v3.23 APK kept as `BTMMAdrWidget-v3.23-code45.bak` in both
  dirs; v3.24 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent at 15:55 UTC; installed: `versionCode:46` at 15:55 UTC; log
  `client pat.onUpdate: n=1`, `client pat.ok291: e8=NSDQ M15 343x360 LIVE
  NONE`, `client boot: android.intent.action.MY_PACKAGE_REPLACED` at 10:55:35
  ET: the existing NSDQ widget (291) redrew with the new table layout
  without errors. **Not seen:** the new card on the phone screen. If the
  launcher keeps the old card, remove and re-add the Pattern Agent widget.
  Not financial advice.

2026-12-24 16:25 UTC: Pattern Agent follow-ups (server + widget v3.25, versionCode 47).
Server (phone `scripts/`, backups `.bak-v324`, `sv restart btmmhack-server`,
`GET /pattern` 200, 30,560 B): (1) NONE note keeps the model reason
("no clean setup · <reason> · HH:MM ET"); the prompt asks for a short NONE
reason and explains the Asia box fields. (2) `POST /api/pattern/replay
{e8, tf}` runs 6 older cuts of the chart (8, 20, 32, 44, 56, 68 bars back),
nothing saved; live test NSDQ M15: 6 cuts, 0 signals, 6 NONE, 0 failed, each
note with a real reason. (3) Dashboard "Open scans" table: live price, pips
from entry, progress to TP, bars left (live view: 4 open scans, e.g. GBPUSD
H8 LONG -8.9 pips, 1 bar, 23 left). (5a) M15 brief carries the Asia box of
the UTC day 00:00-07:00 (`asiaHigh`, `asiaLow`, `asiaMid`, `asiaPips`,
`asiaDay`, `asiaForming`), null on H1 / H8. (7) Scan history `log` in the bot
doc (last 30; dashboard "Scan history (last 20)"; ERROR rows for failed bot
scans). (8) `/api/pattern/bot` and `/api/pattern/signals` carry `nextRunAt` /
`nextRunTf` (+ `nextAt` per TF); dashboard banner shows the next scan time.
Replay panel on the dashboard ("Replay 6 older cuts"). Tests: pattern-test and
phone-server-test pass.
Widget v3.25 (183,947 bytes, sha256
7424c60d5441e2c8586c1c484e4deb92be32f1143be19286b3776b96fd303e14; build.sh
47 / 3.25, widget-layout-test 13 files 0 bad, PatternJvmTest pass; backups
`BTMMAdrWidget-v3.24-code46.bak`): (4) phone alert for a new LONG / SHORT of a
pair with a Pattern Agent widget (PatternAlerts: channel pattern_signals, one
alert per scan, signals older than 15 min are only marked seen, tap opens
/pattern); (5b) TF cell "H1 off" grey and note "bot off for H1 · tap ANALYZE
to scan now" when the bot does not scan that time frame; (6) stuck ANALYZING
fix: the busy mark saves its time (`K_BUSY_AT`) and clears after 110 s with
"AI reply timed out"; (8) hint "not financial advice · next bot scan M15
~HH:MM ET"; (9a) mini card `widget_pattern_mini.xml` when the widget is
smaller than 2x2 (`isMini`; the NSDQ widget showed 160x105 dp in the log);
(9b) Pair Chart M15 card draws entry (blue), TP (green) and SL (red) dashed
lines with labels for the latest bot M15 signal of that pair (max 48 h old,
candles type only).
**Seen:** server live checks (`/pattern`, bot view, replay), tests, build.
**Not seen:** the v3.25 widget on the phone screen (install not confirmed
yet: package still `versionCode:46` at 16:23 UTC), the phone alert popup, the
mini card and the M15 level lines. Not financial advice.

## 2026-12-24 17:09 UTC — Pattern Agent capabilities + rule set infographic

User request (17:02 UTC): "regenerate a picture demonstrating about capabilities
and rule set". New drawing `shots/pattern_agent_capabilities_rules.png` (1800 x 2905, 667416 bytes,
sha256 `63794dac3707dfc4...`) from new `btmm_desk/tools/mock_pattern_agent_infographic.py`
(PIL, DejaVu fonts, app / dashboard palette; drawing only, not a phone
screenshot). Source of truth: `alerts/pattern_library.mjs` +
`alerts/pattern_agent.mjs` (v3.25).

- **Left column — Capabilities:** auto bot (pairs of the Pattern Agent widgets,
  max 12; M15 / H1 / H8; side filter Buy + sell / Buy only / Sell only; next
  scan time; 120 AI scans per hour; failed scan marks the bar); on demand
  (ANALYZE on the widget, "Scan enabled now", "Replay 6 older cuts" 8 / 20 /
  32 / 44 / 56 / 68 bars back, nothing saved); `/pattern` dashboard (main
  table, open scans with live pips / progress / bars left, scan history last
  20, record, lessons); widget + phone (table card, small card under 162 x
  174 dp, phone alert for a new LONG / SHORT max 15 min old, Pair Chart M15
  Entry / TP / SL lines for the latest bot M15 signal max 48 h, candles chart
  only); grades + weekly coach; limits (research only, no orders, no position
  sizes, shapes are study notes); card examples (LONG, SHORT, NO SETUP,
  ERROR, OFF / BUSY); good to know (closed candles only, pairs follow
  widgets, settings keep signals, alert age, shared budget).
- **Right column — Rule set:** what it sees (last 72 closed candles, live mid,
  week / month boxes, Asia box 00:00-07:00 UTC on M15, ADR 14, day open,
  24-bar swings); all 18 library shapes with direction tags and core reads
  (TYP1, TYP2, Box trade / Trap / Stop hunt, W / M second leg); must-pass
  checks (LONG needs SL < live < TP, SHORT needs TP < live < SL; TP / SL in
  the 72-bar range +- 3x; from inside the chart; prob 50-95; 5 valid forecast
  candles, start within 1 range of live, end nearer TP than SL; one retry,
  else ERROR; NONE cases); shown probability formula
  `(6 x AI prob + 100 x TP-first) / (6 + graded)`, own record from 3 graded,
  below 50 % or 6+ graded with hit rate 50 % or less -> NO SETUP, clamp
  50-95 %; grading (TP / SL first, both -> SL; 96 M15 / 24 H1 / 24 H8 bars;
  NONE; OPEN; NODATA after 2 days; forecast score after 5 bars); weekly coach
  (Sunday 10:00 UTC+, 5+ new graded, max 6 lessons of 100 chars or less,
  text only).
- **Bottom band:** one scan step by step (1 Trigger -> 2 Brief -> 3 AI answer
  -> 4 Checks -> 5 Filter + blend -> 6 Output -> 7 Grade + coach). Footer:
  research only, not financial advice.
- **Checked:** viewed the PNG (text fits, both columns end level, no clipped
  cells). No server, app or test change. Not financial advice.

## 2026-12-25 01:20 UTC — Trade Plan: dollar signs, whole dollars, cell lines (page + widget v3.26)

User request (2026-12-25 01:05 UTC): "for the prop fund trading plan there needs
to be dollar signs on the dollar amounts. and then for some odd reason you are
having too much decimals or digits for the cent we don't need to know the exact
cent. and then there's vertical lines that separates the other cells that's
missing".

- **Server page (`/trade-plan`, `alerts/trade_plan.mjs`):** `money()` shows
  whole dollars with the currency sign and thousands commas (`$200,120`,
  `+$996`, no cents); `lots()` shows at most 2 decimals (trailing zeros
  dropped: `1.99`, `0.27`, `0.4`); all tables get vertical cell lines
  (`border-right: 1px solid #22314d`; off on the last cell; lighter
  `#2f5a91` on the blue current row). Fixed a page script syntax error that
  was already in the template (a template-literal escape on the Open P&L line
  turned the class attribute into a broken JS string), so the script did not
  parse and the page stayed on "Loading..." without calling the API. The
  Open P&L line now uses single-quoted strings. `trade-plan-test` adds checks
  that the page script parses and that the page carries the cell lines and
  whole-dollar money code.
- **Widget v3.26 (versionCode 48, 183,947 bytes, sha256
  `471a47b162842efced4a6c72c04a8dc53eb381d9a9f19b0fa09169a33d8036bc`):**
  BALANCE and PROFIT cells show whole dollars with the currency sign and
  commas (`$200,120`, `$996`; new `TradePlan.money` and `curSym`), lots show
  at most 2 decimals (`rowLot` uses `sheetNum(..., 2)`); vertical 1 dp cell
  lines (`r_s1`..`r_s6` in `widget_trade_plan_row.xml`, row colour: `#2B3A4E`,
  `#4E86D6` on the current blue row) and a vertical line between the DEPOSIT
  and CHANGE header cells (`w_tp_hsep`). `strings.xml` and `MainActivity` help
  updated. build.sh 48 / 3.26, `Api.USER_AGENT` 3.26; widget-layout-test 13
  files 0 bad; `TradePlanJvmTest` pass on the live payload (whole-dollar
  money cases, lots 2 dp, rows 1 and 17).
- **Phone:** `trade_plan.mjs` uploaded (backup `trade_plan.mjs.bak-v326`,
  sha256 `bc2867900d219b6f9e4a024938f74ef0b5dbc7d3c21eb004677d6f4143d26e0d`
  matches), `sv restart btmmhack-server` (pid 3445), log 20:16:32 ET
  "listening on http://0.0.0.0:8787"; loopback `GET /trade-plan` 200, 17,978 B
  with the new CSS and `Math.round(v)` money; `/api/trade-plan` ok (title PROP
  FUNDING TRADE PLAN, sub $199,125, 17 rows). APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), backups
  `BTMMAdrWidget-v3.25-code47.bak` in both dirs, `termux-open` sent 01:16 UTC.
- **Seen:** the `/trade-plan` page rendered in a browser (separate capture
  server: page HTML with the live `/api/trade-plan` JSON inlined, because the
  preview proxy needs a sign-in cookie for API paths): 17 rows, values
  `$200,120` / `$996` / `1.99 · 0.27 · 0.4`, header `$199,125`, vertical cell
  lines between all columns (1 px solid, none after the last column), blue
  current row. Screenshots `shots/preview_trade_plan_page_v326_wide.png` and
  `shots/preview_trade_plan_page_v326.png`. Tests and build: trade-plan-test,
  widget-layout-test, TradePlanJvmTest pass; badging 48 / 3.26, apksigner v2+v3
  ok.
- **Install confirmed (2026-12-25 01:40 UTC):** `termux-open` sent again at
  01:39 UTC (`open_rc=0`); `cmd package list packages --show-versioncode`
  returned `com.btmmhack.adrwidget versionCode:48`. Phone server log 20:39:48
  ET: `client boot: android.intent.action.MY_PACKAGE_REPLACED`, `client
  tp.onUpdate: n=1`, `client pat.onUpdate: n=7`, `client news.onUpdate: n=1`,
  `client svc.tick: ok`, many `client chart.ok*` lines.
- **Not seen:** the v3.26 widget on the phone screen (Termux has no phone
  screenshot; the log shows the widget update ran), the cell lines and `$`
  values in the real widget, the `/trade-plan` page in the phone browser (the
  same HTML is live on the phone server, 200).
- Not financial advice.

## 2026-12-25 02:07 UTC — Bigger widget chip buttons: 3 preview options (no change yet)

User request: the chip buttons in the widgets must be bigger (pictures: the
Pattern Agent bottom row with M15 cut to "M…", the chart bottom panel
"Candles ▾", the chart top chips M15 ▾ / LIVE / ↻ SYNC). New rule from the
user: make a preview picture with 3 options first, pick one, then change the
app.

- **Preview drawing** `shots/preview_widget_chips_options.png` (2,174 x 962,
  227,995 B, sha256
  `d8388f7e9c3340264874a14064e2eaf7c3eff5034c8432c1f52988efeb15f86f`) via new
  `btmm_desk/tools/mock_widget_chips.py` (PIL, Roboto Bold / Regular, system
  font scale 1.5; not a phone screenshot). Same card sizes the phone logs
  show: Pair Chart / High-Low Break 252 x 233 dp (sc 0.80), Pattern Agent
  343 x 360 dp (sc 1.24).
- **Options:**
  - A Medium (~+25 %): taller boxes, one-line chart header stays; TF 8.2sp,
    LIVE/SYNC 7.6sp, Candles 8.6sp, bigger stepper (arrows minW 16 dp);
    Pattern TF 11.5sp in wider cells (weights 0.78 / 0.52 / 0.52, ANALYZE
    2.88) so M15 fits, ANALYZE 12sp, padding y 6.2.
  - B Large (~+45 %): chart header 2 lines (logo + pair + LIVE + SYNC, then
    TF chip + span); TF 11sp, LIVE/SYNC 10sp, Candles 11sp, panel minH 31;
    Pattern TF 12sp, ANALYZE 12.5sp (weights 0.84 / 0.55 / 0.55 / 2.95),
    padding y 7.4; chart a little shorter.
  - C Extra large (~+65 %): 2-line header; TF 12.8sp, LIVE/SYNC 11.5sp,
    Candles 12.8sp, panel minH 36; Pattern TF 12.5sp, ANALYZE 12.5sp (weights
    0.92 / 0.62 / 0.62 / 3.30, pad x 5.4), padding y 8.8; shortest chart.
- **Fit check** inside the tool at font scale 1.55: all A/B/C rows fit (spare
  at least 1.1 dp); NOW reproduces the cut M15 (-2.9 dp) and the tight
  one-line header (0.5 dp spare).

## 2026-12-25 02:43 UTC — Chip buttons Option A + chip text size settings + spread plate preview

User picked Option A, asked for settings on the web page to adjust the text
size of the chips, and asked for a preview of changes to the white spread
plate that hides candles on the chart cards.

- **Widget v3.27 (versionCode 49, 183,947 B, sha256
  `c1e7801d5f34789c324f11394b0c923c1f854bf6545b6d37eed8c63a278ad7e2`)**:
  - Option A chip sizes, chart cards (`ChartWidgetProvider`, `HlWidgetProvider`,
    `widget_chart.xml`): title 11.5sp; TF chip 8.2sp, pad 5.8 / 3.9 dp; date
    7.8sp, padL 2.4; LIVE 7.6sp, pad 4.6 / 2.6, minW 32 dp; SYNC 7.6sp, pad
    5.8 / 3.6; type chip 8.6sp, pad 7.0 / 4.4, panel minH 26 dp; arrows 8.0sp,
    minW 16 dp, pad 3.6 / 3.0; size 9.4sp, minW 22 dp, pad x 2.0; unit 8.0sp.
    Header row 17 -> 22 dp, panel 22 -> 26 dp in both providers; the chart
    area gets a little shorter.
  - Option A, Pattern Agent (`PatternAgentWidgetProvider`, `widget_pattern.xml`,
    `pattern_styles.xml`): TF cells 11.5sp, pad x 1.9 / y 6.2 dp, weights
    0.78 / 0.52 / 0.52; ANALYZE weight 2.88, 12.0sp, pad 5.2 / 6.2. Pattern
    strip (LIVE / SYNC) and the mini card stay unchanged.
  - Live chip text scale: `Api.CHIP_SETTINGS_URL` (`/api/chip-settings`),
    `Api.fetchChipSettings` (fetch kind 7, payload kept as is), `chipPct` /
    `chipMul` (70..140 %, default 100). `AdrStatusService.tick` and the
    MainActivity "Refresh now" worker call it (every 30 s in live mode).
    `applyScale` multiplies TF / LIVE / SYNC / type chip sp by pct / 100 on
    the chart cards, and the Pattern TF cell / ANALYZE sp by patTf / patAn.
  - `build.sh` 49 / 3.27, `Api.USER_AGENT` 3.27, `strings.xml` descriptions
    and MainActivity help text updated. Checks: `widget-layout-test` 13 files,
    0 bad tags; `PatternJvmTest` and `TradePlanJvmTest` pass; aapt2 badging
    49 / 3.27; apksigner v2 + v3 verified.
- **Chip text size settings (web page `/`)**:
  - New `alerts/widget_chips.mjs`: KV key `widgetChips`, chips `tf`, `live`,
    `sync`, `type` (chart cards) and `patTf`, `patAn` (Pattern Agent);
    70 .. 140 %, step 5, 100 % = the Option A sizes; `cleanChipSizes`,
    `applyChipSettings`, `chipsView`.
  - `alerts/worker.mjs`: `GET /api/chip-settings` (always 200 with defaults)
    and `POST /api/chip-settings` (needs `x-ui-key` or loopback
    `x-btmm-local: 1`; 400 on bad input; saves to KV). New "Widget chip text
    sizes" panel on `/` (6 sliders with a live preview, Save, Reset, note).
  - New test `alerts/widget-chips-test.mjs`: 31 checks pass (defaults, clamp
    / round, 403 without key, 400 bad input, save + read back, loopback POST,
    page panel markup, page script parse).
- **Deployed on the phone server**: `widget_chips.mjs` (new) and
  `worker.mjs` uploaded (backup `worker.mjs.bak-v327`; sha256 match:
  widget_chips `ff55be67f7dd4638f07261b1478ff9124071d9640156520bba0464890299fc3a`,
  worker `50fb1f7bad873f18293847a9ba43dd8f20d88de994d05a7cc21681d452e00e09`),
  `sv restart btmmhack-server` 21:40:40 ET listening. Loopback checks: GET
  defaults 200, POST {tf:115, live:90} saved (updatedAt 1798166444), GET after
  = saved, bad number -> 400, reset to 100 -> ok, `GET /` serves the panel.
- **Spread plate preview (pick pending)**: new
  `btmm_desk/tools/mock_spread_options.py` (sha256
  `b3fe75c8a1f76a7474138669f2c7781e5baff5cfb01fa3a3d418649976b74e62`) ->
  `shots/preview_widget_spread_options.png` (1,734 x 1,298, 256,517 B, sha256
  `4e5b2e63ef1336482cbf12b8a248e5ae56f544b642e8f9acdc3f1b2fa7dc6487`; drawing,
  not a phone screenshot). NOW: white 0xF2FFFFFF plate behind the live price
  and "spread 0.6", 48 x 23 dp (~1111 dp2); Option 1 price box only
  (48 x 12 dp, -47 %) with "spread 0.6" at the right end of the bottom panel
  (Candles mode); Option 2 no box, blue price + grey spread with a white
  outline; Option 3 dark pill 60 % opaque. Waiting for the user to pick 1, 2,
  3 or keep NOW; no chart drawing code changed yet.
- **APK v3.27 copied** to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match `c1e7801d...7e2`),
  v3.26 kept as `BTMMAdrWidget-v3.26-code48.bak` in both dirs, `termux-open`
  sent 02:41 UTC (rc 0). At 02:42 UTC the installed version is still
  versionCode 48: the user must tap Update. Not seen yet: the v3.27 chips on
  the phone screen, a chip size change reaching a widget, the web page panel
  in a browser (page script parse checked offline only).
- Not financial advice.
- **Status:** waiting for the user to pick A, B or C. No app, server or phone
  change in this step. Not financial advice.

## 2026-12-25 03:40 UTC — Live price = blue dot only (v3.28, user pick)

User pick for the live price / spread plate: "just keep it as a blue dot".
No option 1, 2 or 3: the white plate, the price number and the spread text
are removed. The blue dot on the right edge shows the live last price.

- **Widget v3.28 (versionCode 50, 183,947 B, sha256
  `cd09eeb0b242f1b10f8e80c61acaba8d0393849f0268f1d5ea1d9c7ef0b075f8`)**:
  - `ChartDraw.drawLive(cv, plotR, u, sc, yP)`: blue dot only (same size and
    color 0xFF1F6FEB). `C_PLATE` removed; no price text, no spread text, no
    move-left rule for the ASIA tag. Used by the H1, M15, H8, M1 cards, the
    alternate chart types (Renko / Range / P&F), `HlChartDraw` (Candles and
    Renko / Range / P&F) and `PatternChartDraw`.
  - Comments, `strings.xml`, `HlData.RULES` and MainActivity help text now
    say: blue dot only, no price or spread text.
  - `build.sh` 50 / 3.28, `Api.USER_AGENT` 3.28. Checks:
    `widget-layout-test` 13 files 0 bad tags; `PatternJvmTest` pass;
    `TradePlanJvmTest` pass; aapt2 badging 50 / 3.28; apksigner v2 + v3
    verified.
- **Preview drawing (before / after)**: `btmm_desk/tools/mock_spread_options.py`
  new arg `dot` (sha256
  `893932a2ff05e22016f08fe739977d5421f804be2fdaaf02f55a5c1473690cde`) ->
  `shots/preview_widget_spread_dot.png` (882 x 1,235, 167,204 B, sha256
  `32b5a8d35acf36ee10fb24930585760df402c11bc071f45ab8278175ba5eba2f`;
  drawing, not a phone screenshot). Left: v3.27 white price + spread box;
  right: v3.28 blue dot only. Checked by viewing the PNG (title and captions
  fit).
- **Deployed**: APK v3.28 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  and `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match
  `cd09eeb0...75f8`), v3.27 kept as `BTMMAdrWidget-v3.27-code49.bak` in both
  dirs, `termux-open` sent 03:38 UTC (rc 0). The user had installed v3.27
  (versionCode 49 seen at 03:38 UTC); v3.28 is installed: versionCode 50 at
  03:39 UTC, log 22:38:56 ET `MY_PACKAGE_REPLACED`, `svc.tick: ok`,
  `pat.ok*` and `chart.ok*` lines.
- Not seen: the dot-only cards on the phone screen (Termux has no
  screenshot). Check a Pair Chart and a High/Low Break card on the home
  screen. Not financial advice.

## 2026-12-25 04:02 UTC — Master Pattern contraction indicator: 3 look options (preview, pick pending)

User request: "can you replicate this into a indicator?" with the TRADE ATS
video "The Best Way to Call Tops and Bottoms - Defining Master Pattern
Contraction Points" (https://youtu.be/Au8S-npP0Dk, 2020). The video is a manual
drawing method: contraction (lower highs + higher lows), expansion (sweeps
the box high and the box low), trend (move up or down); box = high and low
of the tightening zone; box centre = sensitive price level; confirmed when
the first two expansion legs sweep the box low and the box high; price later
returns to the centre line. The video gives no fixed numbers.

- New drawing `btmm_desk/tools/mock_master_pattern.py` (sha256
  `2c4adac22c695c4fb238ef75f656cbd0f7e1e6c0b83dd906dfb04142814409b9`) ->
  `shots/preview_master_pattern_options.png` (1,536 x 802, 84,904 B, sha256
  `722f1ef2b9b9c1faf09316390c8a447913f192bb258beb3ef1bda4657135834e`;
  drawing, not a TradingView screenshot). Dark TradingView-style chart,
  EUR/USD 15m, 90 sample candles built for the preview: rise, contraction
  box (high 1.08544, low 1.08505, centre 1.08525), expand low (1), expand
  high (2), confirmation, trend down, return to the centre line.
- Three looks, same rules: **A** ATS style (blue box with fill, CONTRACTION
  tag, gold sensitive line with axis price tag, amber 1 / 2 circles, green
  CONFIRMED tag); **B** Clean levels (no fill, thin grey box, orange
  sensitive line + axis price tag + label, small grey 1 / 2 circles); **C**
  Phase colors (background bands + legend for CONTRACTION / EXPANSION /
  TREND, plain box, white dotted sensitive line, amber dots).
- Proposed rules for the TradingView Pine indicator (all inputs): swing
  highs / lows 3 bars left + 3 right; contraction = 2 lower swing highs + 2
  higher swing lows in a row; box = highest high and lowest low of that
  zone; waiting box dashed, confirmed (solid) when price trades below the
  box low and above the box high within 20 bars; phase label contraction /
  expansion / trend; last 5 boxes; alerts box confirmed, price at centre
  line, box high / low break.
- Waiting for the user: pick A, B or C for the look; map + alerts only or
  also buy / sell arrows. No app, server or phone change. Not financial
  advice.
- Update 04:18 UTC: the user picked **B** (clean levels) and made the
  Master Pattern a **widget indicator**, toggled on / off by a new chip
  button on the widgets. New drawing
  `shots/preview_master_pattern_widget.png` (not a phone screenshot):
  Pair Chart card 252x233 dp, GBP/USD M15 sample candles, look B on,
  chip "MP" (grey = off, blue = on) in 3 places: 1 bottom panel next to
  Candles, 2 small badge inside the chart top-left, 3 bottom panel right
  end. Header chip not offered (it cuts the pair name on the 252 dp
  card). Waiting for the user: pick option 1, 2 or 3. No app, server or
  phone change yet. Not financial advice.
- Update 04:28 UTC: the user asked for a second chip: one switch for the
  range boxes (Asia, last week, last month, first 30 min) that works for
  all time frames and also changes the other widgets, so the chips do not
  have to be switched off one by one. New drawing
  `shots/preview_widget_boxes_chip.png` (not a phone screenshot): two
  chips on the Pair Chart cards - MP (Master Pattern, this widget only)
  and BOX (range boxes, global: every Pair Chart widget, H1 / M15 / H8 /
  M1, full and mini cards). 3 layouts: 1 both chips in the bottom panel
  after Candles, 2 MP badge in the chart top-left + BOX at the panel
  right end, 3 both at the panel right end. Row 2 shows 4 other Pair
  Chart widgets (H1, M15, H8, M1, different pairs) after one tap on BOX:
  no gold box, no tag, no gold H / L values, BOX grey everywhere, footer
  "Boxes off \u00b7 tap BOX on any card to show them". High/Low Break and
  Pattern cards have no range boxes. Waiting for the user: pick 1, 2 or 3
  and confirm the BOX chip text. No app, server or phone change yet. Not
  financial advice.
- Update 04:56 UTC: user picked option 3 (both chips at the right end of the
  bottom panel). Built in widget v3.29 (versionCode 51, 192,139 B, sha256
  a9f48a0d51d7514cd593ac4bc71df832bff0bec1d0a4d87d27b14863504512d6).
  New MasterPattern.java (pure Java): swing highs / lows 3 bars left + 3
  right, simple zigzag, contraction = 2 lower swing highs + 2 higher swing
  lows in a row (4 alternating swings; overlapping windows merge), box =
  highest high and lowest low of the tightening zone, centre = (high + low)
  / 2 = sensitive price level, expansion leg 1 = lowest low below the box
  low in the next 20 bars, leg 2 = high above the box high after leg 1
  (circle on the highest high up to that bar), confirmed when both legs
  exist else waiting, last 5 boxes. ChartDraw.drawMasterPattern (look B):
  thin grey #788394 box solid / dashed (waiting), orange #F57C00 sensitive
  line from the box left edge to the right edge, orange price tag on the
  right axis with the centre price + small orange "sensitive level" label
  above the line (newest confirmed box, white halo), grey #55677C circles
  1 / 2 on the two legs; drawn on the H1 / M15 / H8 / M1 Candles cards
  when the per-widget MP chip is on (prefs chart_mp_<id>, default off).
  BOX chip = global pref chart_boxes_on (default on): gates the gold box
  of H1 / H8 / M1 / M15 (fill, dashed border, tag, H / L plates and axis
  values, dashed extension lines), the gold band of Renko / Range / P&F
  and the light gold band of the mini cards; footer "Boxes off \u00b7 tap
  BOX on any card to show them". Two chips at the right end of w_panel
  after w_unit (w_mp, w_box; 8.2 sp bold white, pad 5.2 / 3.4 dp, grey
  #55677C off, blue #2F7FE0 on); actions CHART_MP (btmmchart://mp/<id>,
  request code id*10+8) and CHART_BOX (btmmchart://box/<id>, id*10+9,
  clears LAST_SIG + renderAll); MP / BOX in the render signature; mini
  cards have no chips and no MP drawing. build.sh 51 / 3.29, Api UA
  btmm-adr-widget/3.29, MainActivity help, strings.xml chart_widget_desc,
  spec docs/superpowers/specs/2026-12-25-master-pattern-widget-design.md.
  Checks: build exit 0; desktop JVM MpTest ALL PASS (confirmed box bars
  4..32 hi 1.1061 lo 1.0979 centre 1.1020, leg1 bar 36, leg2 bar 40;
  waiting box not confirmed; no box on a trend; empty list); PatternJvmTest
  pass; TradePlanJvmTest pass; widget-layout-test 13 files 0 bad; APK ids
  w_mp / w_box and dex strings CHART_MP / CHART_BOX / chart_boxes_on /
  "Boxes off" / "sensitive level" / 3.29 present. Phone: backup
  BTMMAdrWidget-v3.28-code50.bak in both dirs; APK copied to
  ~/storage/downloads and ~/btmmhack-adr-widget (sha256 matches),
  termux-open sent 04:53 UTC; installed versionCode 51 at 04:53 UTC; the
  chart widgets redrew at 04:53:39 UTC (6 full cards chart.ok). Not seen
  on the phone: the new chips, MP chip tap, BOX tap, look B drawing and
  the "Boxes off" footer (no screenshots from Termux). Not financial advice.
