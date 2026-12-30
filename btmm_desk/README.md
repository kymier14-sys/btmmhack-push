# BTMM Trading Desk Operations (Sole-Trader Compliant)

Isolated module. Nothing here touches the alerts project (`alerts/`, `termux-link/`).

Role: BTMM quantitative analyst, developer, risk gatekeeper and post-trade
auditor. The sole trader (the user) makes every decision and places every trade
manually. Exception: the Asia range TYP demo bot (`scripts/asia_typ_demo_bot.py`,
strategy `asiatyp`, 2026-12-28) places orders on the named E8 SIM demo account
only (see "Asia range TYP demo bot: strategy asiatyp" below). The NSDQ demo
bot (`nsdq_demo_bot.py`, strategy `247utc`) was stopped on 2026-12-28 because
its backtest LOST money; its files stay on the phone for history. The Asia
rule tests only a thin edge (see the warning in the asiatyp section). No live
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
                       nsdq_demo_bot.py     NSDQ 5m demo bot (E8 SIM demo only), rebuilt 2026-12-28:
                                            strategy 247utc (90-min UTC boxes, 24/7, no 100 filter);
                                            STOPPED 2026-12-28 (backtest lost money); files kept
                       asia_typ_demo_bot.py Asia range TYP demo bot (E8 SIM demo only), 2026-12-28:
                                            strategy asiatyp (step-2 Asia box 00:00-07:00 UTC,
                                            TYP1/TYP2/TYP3 shorts, 5 symbols); dry run, guards,
                                            trip wire, SIM demo orders -> trades/asia_bot[_dryrun]_*
                                            + out/asia_bot.log
                       asia_typ_study.py    asiatyp 6-month study (imports the bot rule) ->
                                            out/asia_typ_report.md, asia_typ_summary.json,
                                            data/asia_5m_6m.json
                       mm_model_study.py    market maker model (MMXM type 1) study on BTCUSD + NSDQ
                                            5m: sweep -> break of structure -> FVG/OB entry;
                                            ETM London Asia-range cycle -> out/mm_model/report.md,
                                            results_tables.md, summary.json
                       mm_cycle_guide.mjs   MM Cycle Guide + Backtest (no bot): 15m candles + Asia box
                                            + PDF rails + line schematic overlay, guide panel,
                                            next-session playbook, Template 101, BACKTEST tab
                                            (ENTER LONG / ENTER SHORT / EXIT marks, saved on
                                            the phone server KV mm_backtest) ->
                                            out/mm_cycle_guide/{index.html, data.json,
                                            guide_report.md} + alerts/mm_guide_page.mjs;
                                            --fetch (E8 1m, read-only, 40d), --selftest
                                            (26 checks), --diag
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
  the E8 key read-only. The Asia range TYP demo bot (2026-12-28, strategy
  asiatyp) may place orders on the named E8 SIM demo account only (see the
  asiatyp section).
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
- 2026-12-25 21:04 UTC: AI Desk overlay build 1 (app v3.34, versionCode
  56, 212,619 B, sha256 22732f4f46b17e1e…; phone server restarted 21:03
  UTC). The Option B gradient sparkle pill floats over other apps; tap =
  category menu (Option 2: AI DESK, DASHBOARDS); AI DESK opens the Option B
  panel (ASK pill + mic -> /desk chat page, CHART -> /desk?mode=chart,
  SCREEN / VOICE / LIVE / CAMERA / GALLERY / FILE dimmed "soon" -> toast
  "Next build"); DASHBOARDS opens the list of 7 pages (High Low Alerts,
  Peak Formations, Pattern Agent, Trade Plan, News Releases, Asia Report,
  Box Record). Live strip shows the last tap + last desk line from
  GET /api/desk/state. Server: alerts/ai_desk.mjs (tap log KV ai_desk_taps
  last 2,000; feed KV ai_desk last 30; tick line on big changes; ASK with
  15/hour, 60 desk calls/day, 400/day Gemini cap shared, Auto -> local
  backup), alerts/desk_page.mjs (/desk), alerts/desk-test.mjs 125 PASS.
  App: AiDesk.java, AiDeskOverlay.java, AiDeskService.java (specialUse
  foreground service; overlay permission), MainActivity "AI Desk button"
  card, BootReceiver, manifest SYSTEM_ALERT_WINDOW; AiDeskJvmTest and the
  other JVM tests pass. Phone: server modules live, APK in both folders
  (sha256 matches), installer opened 21:04 UTC. Not seen on the phone
  yet: the button, menu, panels, page opens, live strip (the user must
  tap Update, open the app, tap "Show AI Desk button" and allow "Display
  over other apps"). Build 2 not built: SCREEN, CAMERA / GALLERY / FILE,
  VOICE, LIVE. Not financial advice.
- 2026-12-25 21:30 UTC: AI Desk button v3.35 (versionCode 57, 212,619 B,
  sha256 c09fa7ca1c8a21af…) — edge panel drag. After the user tried v3.34
  on the phone (19 taps, CHART read by Gemini), the ask: drag the button
  to the side like an edge panel handle. Now: press and drag at once (no
  long-press wait); on release it docks flush on the left or right edge
  and keeps the height; square corners at the screen edge and round inner
  corners; alpha 0.55 after 3 s; gesture exclusion rect so the back
  gesture does not take the handle; vibration at drag start and dock; tap
  still opens the menu. Server unchanged. APK backup .bak-v334 in both
  phone folders, new APK copied to both (sha256 match), installer opened
  21:30 UTC. Not seen on the phone yet: the drag and the docked look (tap
  Update, then drag the button along the edge or to the other side). Not
  financial advice.
- 2026-12-25 22:11 UTC: floating widget overlay (app v3.36, versionCode
  58, 224,907 B, sha256 1d81a787770d749c…) — edge tab + slide-out widget
  card (go 22:05 UTC; user pick 21:52 UTC "option one"). New
  `WidgetOverlay.java` + `WidgetOverlayService.java` (specialUse
  foreground service, notification 44): a white 28x56 dp tab sits flush
  on the left or right edge; tap = the widget card (Pair Chart,
  High/Low Break, Pattern Agent, News Releases or Trade Plan) opens over
  the current app with a 25 % dim; tap outside, Back, or drag the card
  back closes it; the tab drags like the AI Desk button (press + drag at
  once, dock nearest edge, see-through after 3 s). The card is the real
  widget RemoteViews rendered for virtual widget id 990001 (provider
  hooks in the 5 providers; the overlay pair joins the phone server watch
  lists while on). MainActivity "Floating widget" card: kind cycle, pair
  picker, Show / Hide. Server unchanged (pid 7848). Build ok;
  WidgetOverlayJvmTest (64 checks) + 5 JVM tests pass. APK backup
  .bak-v335 in both phone folders, copies match, installer opened 22:11
  UTC. Not seen on the phone yet: tab, card, chips, drag-back (tap
  Update, open the app, pick kind + pair, tap "Show floating widget").
  Not financial advice.
- 2026-12-25 22:38 UTC: floating widget v3.37 (versionCode 59, 229,003 B,
  sha256 02ce926c66da997e…) — up to 6 tabs + card fixes. User feedback
  after v3.36: tapping the tab showed only a gray box; wants multiple
  chart tabs. Now: slots 0..5 (ids 990001..990006), one edge tab per
  active slot with its own side / y; the "Floating widget" card has Tab:
  N of 6, Add another tab (copies kind + pair, selects the next free
  slot), Show this tab, Hide this tab; a kind switch copies the pair
  across Pair Chart / High/Low Break / Pattern Agent; all active slot
  pairs join the watch lists. The card shows built-in cards ("Loading
  ...", "Pick a pair ...", "Widget card failed to draw ... Tap to
  retry") instead of an empty dim, plus Diag lines ov.show / ov.rv /
  ov.open / ov.apply ok|FAIL / ov.fail. Server unchanged (pid 7848).
  Build ok; WidgetOverlayJvmTest (+24 checks) + 5 JVM tests pass; backup
  .bak-v336 in both phone folders, copies match, installer opened 22:38
  UTC. Not seen on the phone yet: multi-tab flow, built-in cards,
  whether the widget card draws. Not financial advice.
- 2026-12-25 22:52 UTC: v3.37 confirmed working on the phone (17:43:58 ET
  `ov.open: slot=0 rv=yes`, `ov.apply: slot=0 ok kids=1 840x814`; chip
  taps on the overlay card 17:44:07 / 08 ET) — the gray box is gone. User
  request 22:45 UTC: "dedicated widget dashboard for the overlay" (hard
  to add and delete tabs; cap of six). Design written (no code yet): app
  screen `OverlayDashboardActivity` with the tab list + Add / Edit /
  Delete, cap 6 → 24, MainActivity card → one button, AI Desk
  DASHBOARDS row "Overlay widgets", `forgetSlot` fix. App only, v3.38.
  Spec: `docs/superpowers/specs/2026-12-25-overlay-widget-dashboard-design.md`.
  Not financial advice.
- 2026-12-25 23:06 UTC: overlay widget dashboard v3.38 (versionCode 60,
  233,099 B, sha256 cf00c4fe3daf0cc0…) — new screen "Overlay widgets"
  (`OverlayDashboardActivity`): list of the floating tabs, Edit (kind /
  pair / edge), Delete (one tap), "＋ Add widget" (kind → same pair
  picker); cap 6 → 24 tabs, new tabs auto-stack on their edge;
  MainActivity "Floating widget" card = state line + "Open overlay widget
  dashboard"; AI Desk DASHBOARDS has an eighth row "Overlay widgets" that
  opens the screen; `forgetSlot` fix for hide → show. Server unchanged
  (pid 7848). Build ok; WidgetOverlayJvmTest + AiDeskJvmTest updated, all
  6 JVM tests pass; backup .bak-v337 in both phone folders, copies match,
  installer opened 23:06 UTC. Not seen on the phone yet. Not financial
  advice.
- 2026-12-25 23:26 UTC: user 23:20 UTC asks for a truly floating overlay
  card (it snaps back after a drag), tabs that auto-adjust to the screen
  size when pairs are added, and a 1x / 2x / 3x size scale. Log: v3.38
  dashboard worked (add Trade Plan tab, card drawn 840x1155 at 18:15 ET;
  at 18:16:45 ET kind → Pair Chart with no pair → `ov.show: n=0`, tab off
  screen until a pair is picked). Design written (no code yet):
  `docs/superpowers/specs/2026-12-25-free-floating-card-sizes-design.md` —
  card stays where dropped with a saved spot per tab, close by dim tap /
  Back / drag onto the tab, auto-fit `fitY` tabs per edge, `ov_scale{i}`
  1x small / 2x medium (today) / 3x large in dashboard Edit. App only,
  v3.39. Not financial advice.
- 2026-12-25 23:34 UTC: free-floating card + auto-fit tabs + 1x/2x/3x
  size live (v3.39, versionCode 61, 237,195 B, sha256 134c4f5e6ca5d1f4…) —
  card stays where dropped and keeps its spot per tab (`ov_cx{i}`,
  `ov_cy{i}`), drag onto the tab closes it, Edit has "Reset card
  position" and "Size: 1x small / 2x medium / 3x large" (`ov_scale{i}`);
  auto tabs fit their edge (`fitY`: 72 dp stack, then touching, then
  even spread; about 12 per edge); providers' `sizeDp` uses
  `slotCardSizeDp`. Server unchanged (pid 7848). Build ok;
  WidgetOverlayJvmTest +60 checks, all 6 JVM tests pass; backup
  .bak-v338 in both phone folders, copies match, installer opened 23:34
  UTC. Not seen on the phone yet. Not financial advice.
- 2026-12-26 00:12 UTC: AI Desk menu blank fix v3.40 (versionCode 62,
  237,195 B, sha256 ed3e052451f91be…) — also brings v3.39. Phone was on
  v3.38; user reported the AI Desk overlay shows only a dark see-through
  screen (no AI DESK / DASHBOARDS card); the tap log shows button → close
  1 s later ten times since the v3.38 install; bytecode diff shows the
  menu code unchanged since v3.37 (only onPage / buildDashPanel /
  isAppPage) → suspected reused menu view re-added to WindowManager. Fix:
  fresh MenuRoot + cardHolder every open, closeMenu nulls them, fallback
  card ("AI Desk menu failed / is empty ... Tap to close"), Diag desk.open
  / desk.laid BAD / desk.card FAIL|EMPTY / desk.menu FAIL / desk.pos
  FAIL, Diag MAX 60 → 300. Server unchanged (pid 7848). Build ok; all 6
  JVM tests pass; backup .bak-v339 in both phone folders, copies match,
  installer opened 00:12 UTC. Not seen on the phone yet: whether the card
  comes back. Not financial advice.
- 2026-12-26 00:49 UTC: floating card drag + card content fix v3.41
  (versionCode 63, 237,195 B, sha256 80274da44d467fd2…) — user video
  (from v3.38) "when I drag it and it doesn't stay anywhere". On v3.40 the
  AI Desk menu card came back (`desk.open: cat kids=1 525x416@450,849` at
  19:37:51 ET), but `ov.open: slot=0 rv=no` at 19:37:53 ET and nothing
  after: the boot widget render came before the overlay service ran → RV
  dropped; `renderAll` skips an unchanged signature → card stuck on the
  built "Loading ..." placeholder (no drag listener). Fix: force render
  of the slot's widget card when it has no RV, draggable placeholder, RV
  updates during a drag deferred and applied after the drop, CANCEL
  during drag saves the spot, Diag `ov.rv req|pending`, `ov.drop slot=<s>
  x,y dp=dx,dy`, `ov.drop cancel`. App only; server unchanged (pid 7848).
  Build ok; all 6 JVM tests pass; backups `.bak-v340`, copies match,
  installer opened 00:49 UTC. Not seen on the phone yet. Not financial
  advice.
- 2026-12-26 01:04 UTC: overlay card content + tab switch fix v3.42
  (versionCode 64, 241,291 B, sha256 593e19ef92fcf30…) — user: drag "was
  perfect" but touching another tab "cancels out that tab / closes that
  pair". Log on v3.41: slot 0 placeholder drags and stays, but `ov.rv:
  req slot=0` never became `ov.rv: slot=0` / `ov.apply` (silent failure on
  the Intent/RemoteViews path); slot 1 added at 00:54:08 worked; 00:54:20
  `del slot=1`, `del slot=0` (no overlay tab on now). Also the card's dim
  window is above the older tab windows → tapping another tab closed the
  card. Fix: `deliver` posts the RV straight to the running service
  (`inst.main` → `onRv`), Intent only fallback, silent paths log `ov.rv
  skip|FAIL|null`; dim tap on a tab opens that tab's card, elsewhere
  closes. Adding a tab does not resize or minimize other cards. App only;
  server unchanged (pid 7848). Build ok; all 6 JVM tests pass; backups
  `.bak-v341`, copies match, installer opened 01:04 UTC. Not seen on the
  phone yet. Not financial advice.
- 2026-12-26 01:30 UTC: bulk add tabs + AI Desk button look v3.43
  (versionCode 65, 245,468 B, sha256 c53aec23aba4586…) — both designs
  built in one APK after "go for both": Overlay widgets > Add widget >
  pair kind opens Bulk add tabs (3 type buttons, pair list with ✓, Done —
  add N tabs, `WidgetOverlay.bulkPlan`, Diag `ov.dash: bulk ...`); AI Desk
  button: BTMM logo in white (ic_desk_logo_white.xml, no badge), text
  "BTMM" / "Desk", tiny white dot + faint radar ring, cycle 6 s, redraw
  40 ms while attached. App only; server unchanged (pid 7848). Build ok;
  all 6 JVM tests pass (new bulkPlan cases); backups `.bak-v342`, copies
  match, installer opened 01:30 UTC. Not seen on the phone yet. Not
  financial advice.
- 2026-12-26 02:25 UTC: web pages redesign (server pages only) — one dark
  violet theme + app shell (sidebar wide / top bar + Menu on phones) for
  `/`, `/tracker`, `/asia`, `/box`, `/news`, `/pattern`, `/trade-plan`,
  `/desk`; new `alerts/ui_theme.mjs`; per-page accent, 4 stat tiles (ring
  charts), 8th grade words, "What this means" card. No API or data change.
  Phone files uploaded (backups `*.bak-webred`), server restarted 02:24:50
  UTC -> pid 26708; all 8 pages HTTP 200, APIs 200. Look not seen on the
  phone yet. Not financial advice.
- 2026-12-26 03:14 UTC: 6-step trade setup flow + click-for-info icons on
  the 8 server pages ("What this means" pill and round info buttons open
  one popup; legends moved into hidden panels), steps 1 News, 2 Asia
  Report, 3 High Low, 4 Tracker, 5 Pattern Agent, 6 Trade Plan; Box Sweeps
  and AI Desk are extra tools; step chip + next-step card on each page; 6
  step map on home. Pattern Agent stop loss rule: 27-30 pips from live,
  hard max 40 (brief fields, both prompts, answer check; wider -> bias
  NONE). Spec
  `docs/superpowers/specs/2026-12-26-web-steps-info-icons-sl-design.md`.
  Tests pass; phone files uploaded (backups `*.bak-info`), server restarted
  03:14:34 UTC -> pid 16924; pages + APIs HTTP 200. Popups not seen on the
  phone; no live AI scan with the new rule yet. Not financial advice.
- 2026-12-26 09:00 UTC: OFF / ON kill-switch widget mockups (TODO item 14,
  drawing only, nothing built). `btmm_desk/tools/mock_kill_switch_options.py`
  -> `shots/preview_kill_switch_widget_options.png` (1602x1816, sha256
  938efe9950d69ec996505edc01e08c309e29971f638dc9dd3e9c3d57392c64a4).
  3 looks for one home screen widget with two large buttons (OFF red, ON
  green), each on a fake home screen (270x224 dp crop) in two states (ON,
  after tap OFF): A dark control bar 4x1 250x76 dp; B white status card 4x2
  250x132 dp with rows ALERTS 3/3 ON/OFF, PATTERN AUTOS ON/PAUSED, LOCAL AI
  idle/stopped; C two big round buttons 2x2 164x164 dp. State button has a
  white ring + check. Draft OFF list (alerts 3 switches, Pattern auto scans
  + slow local auto, running local job; no order closing; one shared state)
  and open points on the sheet. Live phone state read 08:55 UTC for the
  examples: alerts_switches all true, alerts_off false, pattern pairs NSDQ +
  BTCUSD, tfs M15+H1+H8, side SHORT, localFilter true, aiMode auto, localAuto
  false. Waiting for the user pick. Not financial advice.
- 2026-12-26 09:40 UTC: OFF / ON kill-switch widget design (TODO item 14,
  spec only, nothing built). User picks 09:15 UTC: option B white status
  card (4×2, 250×132 dp); ON restores the alert switch mix from a snapshot;
  OFF confirm = two taps (5 s prompt), ON one tap; OFF also pauses the AI
  Desk 2-minute line, the weekly coach review and the Asia report AI job;
  manual AI taps blocked while OFF; home screen widget only. Spec
  docs/superpowers/specs/2026-12-26-kill-switch-widget-design.md; preview
  shots/preview_kill_switch_widget_options.png. Waiting for go. Not
  financial advice.
- 2026-12-26 09:56 UTC: OFF / ON kill-switch widget built and deployed
  (TODO item 14, app v3.44 code 66, phone server pid 23637). New
  alerts/kill_switch.mjs + GET/POST /api/kill-switch (POST loopback only);
  OFF snapshots the alert switch mix, sets the 3 alert switches off, stops
  a local model job, gates every AI path (409 "Kill switch is OFF: turn it
  ON on the home screen widget."), pages /pattern /desk show an OFF banner
  and disable AI buttons, home switch cards disabled; ON restores the
  snapshot. Live check on the phone passed (OFF -> gates -> ON restored
  3/3, KV + log correct). Tests: kill-switch-test.mjs 103, existing server
  suites, KillSwitchJvmTest 98, 6 JVM tests, widget-layout-test 14/0. APK
  sha256 a215659e…552d94a in both phone folders, backups .bak-v343-code65,
  installer opened; installed app still code 65 until the user taps
  Update. Spec + build log
  docs/superpowers/specs/2026-12-26-kill-switch-widget-design.md. Not seen
  yet: the card on the screen, a real widget tap. Not financial advice.
- 2026-12-26 10:08 UTC: High/Low Break widget removed from the app (TODO
  item 19, app v3.45 code 67; server unchanged). Deleted HlWidgetProvider,
  HlData, HlChartDraw, hl_widget_info.xml + manifest receiver + strings;
  overlay KIND_HL removed (4 kinds; old "hl" tab reads as Pair Chart);
  Api.currentHl, ChartData hl5/hlFrom compact fields, HL hooks and help
  text removed; AltChartDraw stays. Tests: 7 JVM tests (WidgetOverlayJvmTest
  updated), widget-layout-test 14/0. APK sha256 ac0a8874…e36627 in both
  phone folders, backups BTMMAdrWidget-v3.44-code66.bak, installer opened
  10:08 UTC; installed app still code 65 until the user taps Update. Spec
  docs/superpowers/specs/2026-12-26-remove-hl-break-widget-design.md. Not
  seen yet: the install, the home screen after the update. Not financial
  advice.
- 2026-12-26 10:30 UTC: every widget resizes down to a 2x2 square + overlay
  tab drag-to-trash (TODO item 20, app v3.46 code 68; server unchanged).
  minResize 40dp on adr / dash / trade_plan / kill_switch infos; new mini
  cards widget_adr_mini, widget_dash_mini, widget_trade_plan_mini,
  widget_kill_switch_mini (+ row layouts) below the old full-card minimum;
  helpers KillSwitch.isMini, TradePlan.isMini, Tracker.widgetIsMini,
  Dash.isMini/groupCell; widget-layout-test now checks every widget info
  (minResize <= 110dp, horizontal|vertical, widget_X_mini.xml beside
  widget_X.xml). Overlay: red trash bin at bottom center while a tab is
  dragged; drop on it deletes the tab (deleteSlot); logs ov.trash. Tests: 7
  JVM tests (KillSwitch 109), widget-layout 21 files 0 bad + 7 infos 0 bad.
  APK sha256 d803a95b…c4b198771 in both phone folders, backups
  BTMMAdrWidget-v3.45-code67.bak, installer opened 10:30 UTC; installed app
  still code 67 until the user taps Update. Spec
  docs/superpowers/specs/2026-12-26-widget-2x2-and-overlay-trash-design.md.
  Not seen yet: the install, the 2x2 cards, the trash bin in a real drag. Not
  financial advice.
- 2026-12-26 11:02 UTC: widget / overlay / AI Desk pages open in the app's
  Private tabs folder instead of Chrome (TODO item 21, app v3.47 code 69;
  server unchanged). Chrome cannot open Incognito tabs or Chrome tab groups
  from other apps, so `PrivateTabsActivity` (WebView + folder list, one tab
  per URL, nothing saved, cleared when leaving or Clear all, folder re-created
  on next tap) handles every page entry (OpenActivity, AiDeskService,
  MainActivity buttons). Model PrivateTabs, test PrivateTabsJvmTest 114
  checks; all 8 JVM tests pass; widget-layout 21 files 0 bad + 7 infos 0 bad.
  APK sha256 f8620b67…a2b3bf86 in both phone folders, backups
  BTMMAdrWidget-v3.46-code68.bak, installer opened 11:02 UTC; installed app
  still code 68 until the user taps Update. Spec
  docs/superpowers/specs/2026-12-26-private-tabs-folder-design.md. Not seen
  yet: the install, the private tabs screen, Clear all. Not financial advice.
- 2026-12-26 14:47 UTC: overlay DASHBOARDS panel Option B — grouped tiles
  (TODO item 22, app v3.48 code 70; server unchanged). User picked Option B
  from the 12:54 UTC preview. `AiDeskOverlay.buildDashPanel` + `dashTile`:
  dark 250 dp card, BACK + DASHBOARDS + `8 tools`, 3 groups with 8.2 sp
  labels TRADING (4 tiles) / BRIEFING (2) / RECORDS & TOOLS (2), 2 columns
  of 54 dp tiles, each a 24 dp colored badge (2-letter code; 4-square icon
  for Overlay widgets) + name 10 sp; no paths / dots / chevrons; about
  250 x 393 dp (was 499 dp). Pure helpers in `AiDesk` (`DASH_IDS`,
  `DASH_CODES`, `DASH_GROUP_NAMES`, `DASH_GROUPS`, `dash*`), help paragraph
  `DASHBOARDS PANEL (v3.48)`. Tests: all 8 JVM tests pass (AiDeskJvmTest
  +35 checks); widget-layout 21 files 0 bad + 7 infos 0 bad. APK sha256
  260b5282…3a06fe3 in both phone folders, backups
  BTMMAdrWidget-v3.47-code69.bak, installer opened 14:47 UTC; installed app
  still code 69 until the user taps Update. Spec
  docs/superpowers/specs/2026-12-26-overlay-dash-grouped-tiles-design.md.
  Not seen yet: the install, the grouped tiles card on the phone. Not
  financial advice.
- 2026-12-26 16:39 UTC: Master Pattern on more cards + Master Pattern
  alerts — options preview (TODO item 6, drawing only, not built). User
  picked item 3 of the "what's next" list. New
  `btmm_desk/tools/mock_master_everywhere.py` (sha256 9c95533c…ab954) ->
  `shots/preview_master_pattern_everywhere_options.png` (1,352 x 2,259,
  293,437 B, sha256 627391d1…d070be). Mini Pair Chart card: M1 grey box +
  orange sensitive line + right-edge dot (suggested), M2 + leg dots, M3
  box + right-edge dot only (at 160 x 166 dp and 1x1); MP follows that
  widget's MP chip. Pattern Agent card (table card since v3.24, no
  chart): P1 new MP cell after RECORD (suggested), P2 MP strip above
  NOTE, P3 orange MP pill in the header; value from the same MP rules on
  the card's pair + time frame (last 72 closed candles). Alerts (new
  alerts/master_pattern.mjs, type mp): watch-list pairs on H1 + M15 + H8,
  closed candles only; box confirmed once per box + back at the sensitive
  level once per box after confirmation; muted when alerts are OFF / kill
  switch OFF; test-alert tool mp; no arrows. Spec
  docs/superpowers/specs/2026-12-26-master-pattern-everywhere-design.md.
  Waiting for the picks (M, P, alert kinds) and the go. Not financial
  advice.
- 2026-12-26 17:32 UTC: Market Reversal Alerts (TODO item 15) — rule + 3
  options preview (drawing only, not built). User 17:15 UTC: "do the
  market reversal alerts". New `btmm_desk/tools/mock_market_reversal_options.py`
  (sha256 8284fa2e…2a55a5) -> `shots/preview_market_reversal_options.png`
  (1,352 x 2,071, 289,432 B, sha256 ae6d9629…f0148d). Rule on one sample
  GBP/USD H1 chart (61 bars): rectangle trails on the last opposite-colour
  candle; close through it = SHIFT (block + alert); return into the block
  + close beyond the break close = RE-TEST; mirror LONG case. Options:
  A SHIFT + RE-TEST (recommended), B SHIFT only, C RE-TEST only. In all:
  phone alert type rev, watch-list pairs on H1 + M15 + H8, closed candles
  only, muted when alerts are OFF / kill switch OFF, test-alert tool rev;
  server only, no chart drawing on the cards. Spec
  docs/superpowers/specs/2026-12-26-market-reversal-alerts-design.md.
  Waiting for the pick (A, B or C) and the go. Not financial advice.
- 2026-12-26 18:55 UTC: Market Reversal Alerts + Master Pattern on more
  cards and alerts built (TODO items 15 and 6; app v3.49 code 71, server
  code v2.2). Picks: A SHIFT + RE-TEST (H1 + M15 + H8, lookback 5), M3
  mini card (grey box + orange right-edge dot), P1 Pattern Agent MP cell,
  both MP alert kinds, one global MP switch for all Pair Chart cards
  (`chart_mp_on`). Server: new `alerts/reversal_alerts.mjs` (type `rev`,
  state `st.revAlerts`) and `alerts/master_pattern.mjs` (type `mp`, state
  `st.mpAlerts`), worker blocks 6c2 / 6c3, test-alert tools `rev` and
  `mp`, termux-client + `/` page accept both; tests:
  `reversal-alerts-test.mjs` 51 PASS, `master-pattern-test.mjs` 51 PASS,
  `phone-server-test.mjs` 90 PASS; all other server tests pass except two
  existing `test-e2e.mjs` checks (real-clock H8 bucket; "exactly one
  script block"). Phone deploy 18:55 UTC: 6 files shas match, services
  restarted, `/health` ok, state has `revAlerts` + `mpAlerts`, test
  alerts `rev` / `mp` pushed (client log, 4 alerts). App: build OK (71 /
  3.49), all 9 JVM tests pass, widget-layout 21 layouts 0 bad; APK 280,120
  B sha256 `1f5218c5…4e3121b5`; backups `BTMMAdrWidget-v3.48-code70.bak`,
  installer opened 18:56 UTC, installed app still code 70. Not seen yet:
  the install, M3 mini cards, MP cell, global MP chip, test notifications.
  Not financial advice.
- 2026-12-26 19:19 UTC: mini Pair Chart cards draw candles (app v3.50,
  code 72; server unchanged; TODO item 6 follow-up). User: "the mini chart
  cards must show candles and it must be optimized". The four mini renderers
  (H1, M15, H8, M1) now draw wicks + bodies, blue up / red down, instead of
  the close line. Optimized: newest candle slots only (target 2.6 dp per
  slot, 12 to 48 candles: 1x1 -> 25, 2x2 -> 48), visible range only, gold
  band and MP box clipped to the visible window, two reused paints, float
  rects only (no Path / RectF per candle). New `ChartDraw.miniCandleSlots`
  / `miniFirstSlot`, new `test/MiniCandlesJvmTest.java`; build OK (72 /
  3.50); all 10 JVM tests pass; widget-layout 21 files 0 bad. APK 280,120 B,
  sha256 `47345e53…ba6aaa1`; phone was code 71 (user installed v3.49),
  backups `BTMMAdrWidget-v3.49-code71.bak`, installer opened 19:19 UTC,
  installed app still code 71 until Update. Not seen yet: the install, the
  mini candles. Not financial advice.
- 2026-12-26 19:40 UTC: Master Pattern box-count chip MP 1..MP 6 (app
  v3.51, code 73; TODO item 6 follow-up; server `master_pattern.mjs` now
  keeps 6 boxes). New chip right of MP on the Pair Chart full card: each
  tap cycles 1 -> 2 -> ... -> 6 -> 1 boxes drawn, oldest box first (MP 1 =
  the oldest box only, MP 6 = up to six boxes oldest to newest, the tap
  after 6 goes back to 1); one global pref `chart_mp_count` (default 1) for
  all Pair Chart cards (full + mini); mini cards draw the first n boxes
  that touch the visible window. `MasterPattern.MAX_BOXES` 6; new helpers
  `firstBoxes` / `nextBoxCount` / `boxCount`; `ChartDraw` `mpBoxes`
  argument; chip `w_mpn` in `widget_chart.xml`; help + RULES + strings; build
  OK (73 / 3.51); all 10 JVM tests pass (`MasterPatternJvmTest` sixBoxes);
  `master-pattern-test` passes; widget-layout 21 files 0 bad. APK 280,120 B,
  sha256 `b27324c5…347e48a5`. Server 19:38 UTC: `master_pattern.mjs` sha256
  `e202593d…7503c4b` (backup `.bak-v351`), restarted (pid 5758), `/health`
  ok. Phone was code 72; backups `BTMMAdrWidget-v3.50-code72.bak`, installer
  opened 19:39 UTC, installed app still code 72 until Update. Not seen yet:
  the install, the MP n chip. Not financial advice.
- 2026-12-26 21:38 UTC: Peak Formations page four layout markups (preview
  only, `/tracker`; TODO waiting on you). New
  `btmm_desk/tools/mock_peak_formations_options.py` (sha256
  `1891997d…a6e2350a`, drawing only, live `/api/tracker` numbers) ->
  `shots/preview_peak_formations_options.png` (1,150 x 4,148, 644,221 B,
  sha256 `94dcdc54…072f6bd0`): NOW + A Fit & tidy / B Scoreboard + day log
  / C Three tabs / D At a glance + open on tap, plus what changes in all
  4, open points and suggested path. No app, server or phone change.
  Waiting for the user pick. Not financial advice.
- 2026-12-27 03:52 UTC: Peak Formations page (/tracker) Option B
  (scoreboard + day log) built from the 21:38 UTC markups (user: "option
  b") and live on the phone server. `alerts/adr_tracker.mjs` page CSS +
  script only (sha256 `9ebca538…4e39c0`, backup `.bak-optionb`,
  restarted pid 22355); week tiles, band bars, tap-for-more paper rows,
  event filter chips + ET day groups + compact rows; `/api/tracker`
  unchanged (v3). `alerts/tracker-test.mjs` page block (15 checks) pass
  (84 PASS); browser check on a local snapshot of live data at 393 px
  and 1280 px. Not seen on the phone screen yet. Not financial advice.
- 2026-12-27 04:33 UTC: Trade Portfolio Dashboard (TODO item 16) three
  layout markups (preview only; user: "let's start with number two").
  New `btmm_desk/tools/mock_trade_portfolio_options.py` (sha256
  `f6604296…35acfd`, drawing only) ->
  `shots/preview_trade_portfolio_options.png` (1,150 x 3,202, 502,521 B,
  sha256 `907b3748…daefcb`): phone crops at 393 dp with example numbers
  (live 04:20 UTC: account SIM-MXVC10Y1F1FC, balance and equity
  $199,125, 0 open, 0 closed, journal 0) + live-today /
  data-and-limits / open-points boxes. A One scroll (recommended: 4
  tiles, day + week bars, open rows with heat chips, exposure bars,
  journal line), B Calendar heatmap (weeks x days grid, open heat tiles,
  exposure bars), C Three tabs (Closed | Open | Exposure). Data: E8
  read-only sync on /trade-plan + /pattern journal; no close buttons, no
  "D" outline (no entry price). No app, server or phone change. Waiting
  for the user pick. Not financial advice.
- 2026-12-27 05:04 UTC: Trade Portfolio Dashboard (item 16) — user picked
  Option B (calendar heatmap), new page `/portfolio`, exposure rule as
  drafted, web menu only. Design spec written
  (`docs/superpowers/specs/2026-12-27-trade-portfolio-dashboard-design.md`);
  not built, waiting for "go". Not financial advice.
- 2026-12-27 05:24 UTC: Trade Portfolio Dashboard (item 16) — Option B
  calendar heatmap live on `/portfolio` (new `alerts/portfolio_page.mjs`,
  route in `worker.mjs`, "Portfolio" in the web menu via `ui_theme.mjs`;
  no app change). `alerts/portfolio-test.mjs` 69 PASS; phone deployed
  05:24 UTC; live data empty (balance $199,125, 0 open/closed/journal).
  Preview shots `shots/preview_portfolio_page_phone.png`,
  `_day.png`, `_360.png`, `_wide.png`, `_live_empty.png`. Not seen in
  the phone browser. Not financial advice.
- 2026-12-27 06:15 UTC: Trade Manager 4 Lite (TODO item 17) three
  layout markups (preview only; user: "Let's start on number three:
  Trade Manager 4 Lite (item 17). Draw the layout markups first, then
  I'll pick."). New `btmm_desk/tools/mock_trade_manager_options.py`
  (sha256 `27a28c59…7ba251`, drawing only) ->
  `shots/preview_trade_manager_options.png` (1,150 x 3,141, 537,645 B,
  sha256 `c0664786…6688ac`): phone crops at 393 dp, example plan GBPUSD
  H1 (BUY 1.26800, SL 1.26600, TP 1.27200, 0.20 lots, BE +15 pips,
  trail from +20 pips; balance $199,125 live 05:25 UTC) +
  what-can-be-copied / data-and-limits / open-points boxes. A On-chart
  panel (recommended: chart lines, 3 tiles, lots / risk / R:R strip, 3
  stop-move switches), B Ticket + alert ladder (ticket fields,
  5-alert ladder), C Checklist + armed plans (6 checks, plan price
  track). Copied: plan lines typed by hand, break-even / trailing as
  phone alerts, order checklist; not copied: orders, close buttons,
  max spread (E8 read only). No app, server or phone change. Waiting
  for the user pick. Not financial advice.
- 2026-12-27 16:10 UTC: Trade Manager 4 Lite (TODO item 17) — user picked
  Option C (checklist + armed plans; message "option c"). Open points
  unanswered, so my calls: plan typed by hand (prices + lots by hand),
  rule values typed per plan (defaults break-even +15 pips, trail from
  +20 pips, 10-pip steps), live price trigger, web page only first.
  Design spec written
  (`docs/superpowers/specs/2026-12-27-trade-manager-design.md`); not
  built, waiting for "go". No app, server or phone change. Not financial
  advice.
- 2026-12-27 16:50 UTC: Trade Manager 4 Lite (TODO item 17) — Option C
  built and live on the phone (`/trade-manager`): order checklist (6
  rows), typed ticket (pair, side, entry, SL, TP, lots, 3 switches, rule
  values), armed plans on an SL -> TP price track with next alert line,
  phone alert card. Alerts only: no orders, no close buttons, no spread
  check. New `alerts/trade_manager.mjs` + `alerts/trade_manager_page.mjs`,
  KV key `trade_manager`, watcher in the 2-minute tick, test alert tool
  `tm`. `alerts/trade-manager-test.mjs` 188 PASS. No app change, no new
  E8 calls. Shots: `shots/preview_trade_manager_page_phone_full.png`,
  `_phone_ticket.png`, `_phone_empty.png`, `_phone_done.png`,
  `_wide.png`. Not financial advice.
- 2026-12-27 19:15 UTC: AI Desk TRADE panel — manual market orders on the
  E8 SIM account live (server + app v3.52, code 74; TODO item 23). Third
  row TRADE in the AI Desk overlay menu opens a compact 176 dp floating
  ticket (solid bid / spread / ask blocks, red SELL / green BUY, chips,
  no outer card, no dim), order details pod + keypad, pair picker, arm
  confirm, confirm / sending and result sheets (FILLED / ACCEPTED / NOT
  PLACED / UNKNOWN with CHECK ORDER). Market orders only (no pending, no
  cancel / close), SIM only, trading switch OFF by default, SL optional,
  lots 0.01..5.00, daily room >= 2.00%, market open, fresh quote, confirm
  tap for every order, one `e8_order_place` call max, `clientOrderId`
  duplicate checks, no auto-retry, loopback-only `/api/trade-panel`.
  Server module `alerts/trade_panel.mjs`; app files `TradePanel.java`,
  `TradePanelOverlay.java`, `AiDeskService` / `AiDeskOverlay` / `Api`
  changes; `alerts/trade-panel-test.mjs` 162 PASS; all 11 JVM tests pass
  (new `TradePanelJvmTest` 215 checks); APK sha256 `43b380b5…f21044a1`.
  Live phone 19:12 UTC: SIM-MXVC10Y1F1FC room 4.00%, BTCUSD open with a
  live quote, other watch pairs closed, arm ON / OFF 200, 0 attempts (no
  order placed). Not seen: the phone screen panels and a real SIM fill.
  Not financial advice.
- 2026-12-27 19:40 UTC: AI Desk TRADE panel click-through fix (app v3.53,
  code 75; server unchanged). User report: a chart tap outside the panel
  closed it and lost the order ticket. In `MODE_TRADE` the overlay window
  now wraps only the panel (`WRAP_CONTENT` + `FLAG_NOT_TOUCH_MODAL`) at the
  card position; `positionCard()` moves it with the card; outside touches
  pass to the chart or app below and the ticket / sub-screens stay open.
  Close with the x chip. AI Desk / DASHBOARDS keep the dim and outside-tap
  close. All 11 JVM tests pass; APK sha256
  `481d689796e16bcfacc92e8e272b80406b4e963a032814ad737345d5215766ee`;
  backups `.bak-v352`; new APK matches on the phone; installer opened
  19:38 UTC. Not seen: the update tap and click-through on the phone
  screen. Not financial advice.
- 2026-12-27 20:00 UTC: Pages screen in the app (TODO item 12, app v3.54,
  code 76; server unchanged). User said "let's do item 12"; choice = a
  Pages screen in the current app. New native `PagesActivity` opened from
  `Open Pages` in MainActivity: Back, `Tabs · N`, intro card, "Trade
  setup · 6 steps" (News Releases, Asia Report, High Low Alerts, Peak
  Formations, Pattern Agent, Trade Plan) and "Extra tools" (Box Sweeps,
  AI Desk, Portfolio, Trade Manager). Each row: badge, name, one short
  line, path, chevron. Tap opens the page in the private tabs folder. New
  `Pages.java` + `PagesJvmTest` 183 checks; PrivateTabs titles for
  `/portfolio` and `/trade-manager`; `tabCount`; manifest entry; help
  paragraph; `build.sh` 76 / 3.54; UA 3.54. Build OK; all 12 JVM tests
  pass (`PrivateTabsJvmTest` 114, `TradePanelJvmTest` 215);
  `widget-layout-test` OK. APK sha256
  `36529965e90918fc65a4d1dd877967830f4f6536e0588cea2516eb2d0f152996`;
  backups `.bak-v353`; copies match on the phone; installer sent. Not
  seen: the Pages screen on the phone. Not financial advice.
- 2026-12-27 22:20 UTC: High Low Alerts: "Find a trade setup in 6 steps"
  link block removed (web only; server restarted). User: no links to
  other pages (tabs and the Pages screen already select pages). Removed
  `stepsBlock("home")` from `alerts/high_low_page.mjs` and the unused
  `stepsBlock` / `stepsHelpHtml` + `.steps` / `.stepgrid` / `.stepcard`
  CSS from `alerts/ui_theme.mjs`. Step chip, bottom next-step card and
  Menu / sidebar links stay. Tests pass; phone backups
  `.bak-stepblock`; live `/` 200 with the block gone, all 10 pages 200.
  Not seen on the phone screen. Not financial advice.
- 2026-12-28 04:15 UTC: AI Desk Build 2 built + deployed (server v2.3,
  app v3.55 code 77). All six inputs live and all option pairs in the new
  Settings screen, A first = default: Answer card over the app (A) vs
  `/desk` page (B); Default question + Change (A) vs default only (B);
  LIVE Phone speech + Google TTS (A) vs Gemini Live API voice (B); Tap
  vibration On (A) vs Off (B). New app files `DeskSettings`,
  `SettingsActivity`, `DeskCaptureActivity`, `DeskPreviewActivity`,
  `DeskLiveActivity`, `DeskMedia`, `DeskFileProvider`; `AiDeskOverlay`
  SETTINGS pill, `AiDeskService.onInput/onSettings/captureScreen`;
  permissions `RECORD_AUDIO` + `FOREGROUND_SERVICE_MEDIA_PROJECTION`.
  Server: attachments 6 MB, pictures to Gemini only, text/CSV 100k chars,
  Live WebSocket route `/api/desk/live`, 10 MB desk body limit, v2.3.
  `desk-test`, `phone-server-test`, `pattern-test`, `widget-layout-test`,
  all 13 JVM tests pass (`DeskSettingsJvmTest` new); APK 341,560 B sha256
  `065ebbd9f9bd71d02fbbcf225a0cdb0b95b0291183a17d1dd81f8a4d82d4ac84`;
  phone server restarted pid 29127, `/health` v2.3, `/desk` 200; APK
  copies match on phone, installer sent. Not seen: Update tap, Settings,
  all six input flows, preview/answer cards, LIVE A/B. Spec:
  `docs/superpowers/specs/2026-12-27-ai-desk-build2-design.md`. Not
  financial advice.
- 2026-12-28 04:40 UTC: AI Desk Build 2 fresh-eyes review fixes (app
  v3.56 code 78, server v2.3). Fixed Gemini Live setup shape
  (`generationConfig.responseModalities`), capture activity re-create
  state, desk task affinity (cards over the current app, not the BTMMHACK
  task), LIVE mode A TTS-failure fallback, question setting scope (VOICE
  keeps CHANGE), worker-thread file read/base64, auth-gated 10 MB desk
  body limit, 24 h temp cleanup + partial JPEG cleanup, DeskFileProvider
  `query` and open mode, and dead-code cleanup. `desk-test`,
  `phone-server-test`, `pattern-test`, `widget-layout-test` and all 13
  JVM tests pass; APK 341,560 B sha256
  `e6b370ae32c9c8f53a49dd29e8a855e6ae0d7115e4b6eecffcb33ca7bde6f18b`
  (backup `.bak-v355`; phone had code 77; code 78 copies match, installer
  sent 04:38 UTC); phone server restarted pid 11330 (backups
  `.bak-desk2fix`), `/health` v2.3, `/desk` 200. Not seen: code 78
  install, Settings and the six tools on the phone. Not financial advice.
- 2026-12-28 07:54 UTC: TRADE panel Build 2 (2A) + Floating overlay Build
  2 (3A) live (server v2.4, app v3.57, code 79). TRADE panel: LIMIT / STOP
  entries with a price (SL / TP checked against the order price), ORDERS
  list (working entries, SL, TP) with CANCEL, POSITIONS list with CLOSE
  (whole netting position) and CLOSE ALL, confirm sheet for every action,
  closing cancels the `sl-` / `tp-` protective orders, CHECK ORDER reads
  E8 only, no auto-retry; server `trade_panel.mjs` actions `cancel`,
  `close`, `close_all`, `orderType` / `price` on `order`, view `working` /
  `positions` / `actions` (15 s cache), KV `actions[]`. Overlay: Mini card
  size (150 x 160 dp, mini layouts) as the 4th size, swipe a tab toward
  the screen center (24 dp) to open its card; vertical drag and Edit >
  Edge stay. `trade-panel-test` 314 PASS, all 17 server suites and all 13
  JVM tests pass (`TradePanelJvmTest` 360 checks); APK 357,944 B sha256
  `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`.
  Phone 07:53 UTC: backups `.bak-trade2` (`trade_panel.mjs`,
  `phone_server.mjs`), server restarted pid 22775, `/health` v2.4, live
  view enabled with 17 working SL / TP orders and 1 position (BTCUSD SELL
  0.20, +454.53); APK backup `.bak-v356`, copies match, installer opened.
  Not seen: Update tap, new trade screens, Mini size and swipe on the
  phone screen; no order, cancel or close placed. Not financial advice.

## NSDQ demo bot rebuilt: strategy 247utc - 24/7, no 100 filter (2026-12-28 ~17:10 UTC)

- **Request:** user: "take away the timing window that's supposed to trade at
  9:00 a.m. and take away the 100 level as well so I can trade 24/7 with
  less restrictions". The old bot was cancelled on 2026-12-23 and its code
  was deleted. Four rule versions were tested on the same 6 months
  (2026-06-22..2026-12-22, SL 80 / TP 20 / cost 2): old rule (near-100 +
  13:30-20:00 UTC) +458.6 pts (n=95, PF 1.49); near-100 24/7 +613.1 pts
  (n=294, PF 1.18); no filter NY session -2,707.4 pts (n=441); **no filter
  24/7 -4,532.3 pts (n=1,352, PF 0.79)**. User pick: "24/7, no 100 filter
  (as asked)".
- **Strategy `247utc` (the only strategy; rebuilt from scratch):**
  - Boxes: 90 minutes aligned to 00:00 UTC (16 per day: 00:00-01:30,
    01:30-03:00, ...), all days. No session window. No round-100 filter.
  - Clean box: 18 aligned 5-minute bars of that box, no gap. The PRIOR clean
    box gives Box High and Box Low for the next box (known before it
    starts).
  - Signal: in the next box, closed 5m bars only; first close above Box
    High = BUY, first close below Box Low = SELL. A missing 5m bar stops
    the scan (the box must be aligned from its start). The signal bar must
    close at least 5 minutes before the box ends (slots 0..16; the last bar
    never signals). One trade per box. If the first signal of the box was
    on an earlier bar the bot did not take, the rest of the box is skipped.
  - Trade: market order right after the signal bar close (signal bar older
    than 30 s is skipped) with attached SL 80 pts and TP 20 pts. The stop
    is checked before the target inside a bar. Time exit at box close via
    `e8_position_close`. Cost 2 pts in tests.
- **Backtest warning (do not skip):** the live rule is slightly looser than
  the tested rule (tested: the current box must be clean too; live: prior
  box clean, bars aligned from the box start so far, a gap later in the box
  does not cancel a signal already taken). Replay of the live rule on the
  same data: **1,372 trades, 70.2% wins, -3.65 pts/trade, -5,006.7 pts, PF
  0.77, TP/SL/box 933/198/241; train 761 trades -3.81 PF 0.76; test 611
  trades -3.44 PF 0.79; all 7 months negative** (Jun -180.9, Jul -964.5,
  Aug -1,569.9, Sep -186.2, Oct -456.0, Nov -704.0, Dec -944.5). Tested
  rule: 1,352 trades, 70.7% wins, -3.35 pts/trade, -4,532.3 pts, PF 0.79,
  TP/SL/box 926/192/234; train 758 -3.72 PF 0.77; test 594 -2.89 PF 0.82;
  all 7 months negative. The rule wins ~70% of trades on the 20-pt target,
  but the 80-pt stop makes the average negative. The bot runs on the E8 SIM
  demo account for a forward test only, at the user's direction.
- **Account:** E8 SIM demo `SIM-MXVC10Y1F1FC`, UUID
  `2c8a3632-0d75-4c71-a952-797a3054561d`, hard-coded. No live / funded /
  other account. E8 key: env `E8_API_KEY`, else `~/btmmhack-bot/e8_api_key`,
  else `~/btmmhack-server/env`.
- **Same risk guards as the old bot:** default 0.10% of balance per trade
  (0.49 lots at $199,408; $196 risk at 80 pts), hard caps 0.25% / $500 /
  1.00 lot (5 USD per point per lot, lot step 0.01), max 12 trades per UTC
  day, no entry if an NSDQ position or working order is open, market
  closed, daily room < 2.0 pp, total room < 3.0 pp, custom daily loss <=
  -1.0% (equity vs dailyStartBalance), account not ACTIVE, or limits
  breached. Trip wire: 3 losing trades in a row disables the bot until
  `--reset-trip`. A flat scan once per box (positions + PENDING / VALIDATED
  NSDQ orders) and an orphan NSDQ position / order disables the bot. One
  instance (lock file). `--arm` is required for demo orders; without it the
  bot is a dry run (simulated fills and exits from candles, `_dryrun`
  files, no E8 writes).
- **Orders:** `clientOrderId` `btmm-247utc-<box start epoch>` (passes the
  TRADE panel id filter). Duplicate checked before placement (recent orders
  + FILLED page 1). One E8 write per action, never retried. State is saved
  before the place call. On a place timeout: one read-only lookup by
  clientOrderId; order found -> adopted; not found -> bot disables itself.
  A clear E8 rejection (e.g. market closed) clears the trade and keeps the
  box done. After the place reply the order is confirmed once with
  `e8_order_get`. In trade: poll every 8 s for the position; when it is
  gone, read FILLED rows for the closing `realizedPnl`, cancel leftover
  `sl-` / `tp-` orders, book the trade (CSV + state), result TIME / TP /
  SL. At box end + 2 s while the position is still open: one
  `e8_position_close`, then verify once flat; not confirmed after 30 s ->
  disable. Startup reconciles an open state (placing / open / exiting)
  before any new trade.
- **Files:** state `trades/nsdq_bot_247utc_state.json` (armed) and
  `trades/nsdq_bot_247utc_dryrun_state.json` (dry); trades
  `trades/nsdq_bot_247utc_trades.csv` / `_dryrun_trades.csv`; log
  `out/nsdq_bot.log`; lock `trades/nsdq_bot.lock`. Design:
  `docs/superpowers/specs/2026-12-28-nsdq-bot-247-design.md`.
- **Commands:** `--selftest`, `--check` (read-only E8 link + account),
  `--strategy 247utc` (dry run), `--strategy 247utc --arm` (SIM demo
  orders), `--status`, `--reset-trip`, `--canary --arm` (one 0.01-lot BUY
  with brackets, closed at once).
- **Checks done (workspace + phone, 2026-12-28):** `--selftest` PASS, 84
  checks, 0 failed in both places; replay matched tested 1,352 / -4,532.3 /
  PF 0.79 and live 1,372 / -5,006.7 / PF 0.77 exactly; fake-E8 scenarios:
  BUY entry (one place call, brackets, state filled), same box skipped,
  existing clientOrderId skipped, place timeout not found -> disabled,
  timeout found -> adopted, rejection -> no retry, TP hit booked, time exit
  (one close call, protectives cancelled, TIME), trip wire after 3 losses,
  every guard (12 trades, daily room, total room, breached, not ACTIVE,
  market closed, daily loss, position open, working order open, limits
  error), orphan scans, startup reconcile, dry run (no E8 writes, TIME -8.0
  pts / -$19.60 on 0.49 lots). Phone `--check` at 17:06:55 UTC: CHECK OK,
  ACTIVE, balance $199,408.41, equity $199,115.84, daily room 4.00 pp,
  total room 5.56 pp, breached false, NSDQ market open (last 27816.77), 0
  NSDQ positions, 0 working orders, size 0.49 lots. Phone `--canary --arm`
  17:07:10 UTC: BUY 0.01 NSDQ market SL 27736.17 TP 27836.17 (client
  `btmm-canary-20261228-170710`), order 62d9ebdb FILLED 27816.24, flat
  after close, P&L -$0.0485, 0 protectives left to cancel.
- **Phone deploy (2026-12-28 17:07 UTC):** Termux service
  `btmmhack-nsdqbot` (`$PREFIX/var/service/btmmhack-nsdqbot/run`:
  `exec python3 "$HOME/btmmhack-bot/scripts/nsdq_demo_bot.py" --strategy
  247utc --arm >> "$HOME/btmmhack-bot/out/bot_stdout.log" 2>&1`, svlogger
  log, starts at boot through runsvdir) started 17:07:49 UTC. **Loop fix
  17:14:56 UTC:** the first build slept to the next 5m boundary after the
  first pass, so it did not process the bar that had just closed; the flat
  wait is now "process the last closed bar 3 s after its close, else sleep
  to the next close + 3 s". Fixed script re-uploaded (sha256
  `12758d25b02b595e5b42abe6755a91ea69fa8eec7859c3094bd873ff85b9761c` =
  workspace), selftest 84 pass, phone compile ok, `sv restart` pid 25151.
  Live check 17:20:23 UTC: service running 328 s; state `lastBarT` moved
  17:05 -> 17:10 -> 17:15 at 17:15:03 and 17:20:03 UTC, `lastScanBox`
  333051 (16:30-18:00 box), `mode=armed`, flat, not disabled, no signal
  yet. Files: `~/btmmhack-bot/scripts/nsdq_demo_bot.py` and
  `~/btmmhack-bot/data/nsdq_5m_6m.json` (3,000,066 B, sha256 `c82fa076...`
  = workspace). Log `~/btmmhack-bot/out/nsdq_bot.log`: `BOT START
  strategy=247utc mode=ARMED DEMO account=SIM-MXVC10Y1F1FC (2c8a3632)
  risk=0.10% sl=80 tp=20 boxes=90m UTC no window no 100 filter`. No app
  change, no phone server change.
- **Not seen / limits:** no live 247utc signal and trade on the phone yet.
  No exchange holiday early-close calendar: on an early-close day a time
  exit can fail because the market is closed; the bot then disables
  itself for manual action (the attached SL / TP stays on the position).
  No slippage model beyond E8 fills, no news filter. The NSDQ daily break
  (23:55-01:05 UTC) makes the 22:30 and 00:00 boxes unclean. Simulated
  past results do not promise future profit; this rule LOST in the 6-month
  test. Not financial advice.

**Stopped 2026-12-28 ~18:35 UTC:** the user scrapped the 247utc bot as
unprofitable and asked for a bot on the step-2 Asia report section. On the
phone the service `btmmhack-nsdqbot` was stopped with `sv down` (state was
flat: 0 trades today, no open position, not disabled). The files, log and
state stay in `~/btmmhack-bot` for history. No NSDQ orders or positions are
open. The new bot is below.

## Asia range TYP demo bot: strategy asiatyp (2026-12-28 ~18:45 UTC)

- **Request:** user: "so didn't Liz just scrap this but if it's unprofitable
  and let's focus on building a bot on the Asia's report section that we
  have on step two because that's literally what I'm trying to focus on is
  capturing a type 1 type 2 type 3 setup".
- **Stopped first:** the NSDQ `247utc` demo bot service on the phone (`sv
  down $PREFIX/var/service/btmmhack-nsdqbot`; it was flat, 0 trades today).
- **Decision:** trade the step-2 Asia report box (Asia range 00:00-07:00
  UTC, the `/asia` page box) and the three archive shapes: TYP1 single
  sweep of the Asia high, TYP2 cluster at the high, TYP3 M bounce after a
  fall to the low. Watchlist = the live watchlist in the phone KV
  (`state.selected`): **DOW, NSDQ, SP, BTCUSD, XAUUSD**. SHORT only, UTC
  weekdays only, one trade per symbol per UTC day, first signal wins.
- **Rule `asiatyp`:**
  - Asia box = High / Low of closed 5m bars 00:00-07:00 UTC; needs >= 68
    of the 84 bars (80 %). Mid = (H+L)/2, R = H-L.
  - Watch window: closed 5m bars 07:00-20:00 UTC of the same day.
  - TYP1: a bar high >= H; the first later bar closing <= H (and > L)
    within 8 bars with only one touch so far. Entry = that close. SL =
    sweep high + 10 % of R. TP = L.
  - TYP2: >= 2 bars with high >= H within 12 bars of the first touch,
    then the first bar closing <= H (and > L). SL = cluster high + 10 %
    of R. TP = L.
  - TYP3: a bar high in the top 10 % of R below H, then a bar low in the
    bottom 10 % of R above L, then a bar high >= mid (a later high >= H
    cancels it), then a bar close < L. SL = bounce high (with the break
    bar) + 10 % of R. TP = L - 50 % of R. A break bar already at/below TP
    is skipped (day done).
  - A close <= L before the TYP1/TYP2 entry ends their scan for the day.
  - Entry at the signal bar close (the bot wakes 3 s after the close; a
    signal bar older than 30 s is skipped; a signal found on an earlier
    bar marks the symbol done for the day). Time exit = min(entry + 48
    bars, 20:00 UTC).
- **Backtest warning (do not skip):** E8 1m data walked minute by minute,
  spread cost once from entry (DOW 3, NSDQ 1.3, SP 1, BTCUSD 20, XAUUSD
  0.5 pts), 2026-06-22..2026-12-22: **401 trades, 34.9 % wins, +0.062 R per
  trade, +24.7 R, PF 1.10, TP/SL/time 61/241/99, max losing run 17.** Train
  (< 2026-10-01): 223 trades, -0.032 R, PF 0.95. Test: 178 trades,
  +0.179 R, PF 1.31. TYP1 235 trades +0.091 R PF 1.13; TYP2 153 trades
  +0.034 R PF 1.06; **TYP3 13 trades -0.134 R PF 0.57.** Symbols: DOW
  +0.034, NSDQ +0.195, SP -0.079, BTCUSD +0.188, XAUUSD +0.008. Months:
  Jun -0.124, Jul -0.245, Aug -0.079, Sep +0.300, Oct +0.327, Nov +0.194,
  Dec -0.057 (4 of 7 positive). Cost x2: +0.025 R PF 1.04; cost x3:
  -0.008 R PF 0.99. Full data 2026-05-18..2026-12-28: 484 trades, +0.104 R,
  PF 1.17; TYP3 -0.099 (n=17). Conservative 5m replay of the main window:
  401 trades, 34.2 % wins, +0.047 R, PF 1.08 (the `--selftest` numbers).
  **The edge is thin, the first half is negative, and TYP3 lost money.**
  TYP3 stays in the bot because the user asked for type 1, type 2 and
  type 3. SIM demo forward test only. Report:
  `out/asia_typ_report.md`; numbers: `out/asia_typ_summary.json`.
- **Account:** E8 SIM demo `SIM-MXVC10Y1F1FC`, UUID
  `2c8a3632-0d75-4c71-a952-797a3054561d`, hard-coded. No live / funded /
  other account. E8 key: env `E8_API_KEY`, else `~/btmmhack-bot/e8_api_key`,
  else `~/btmmhack-server/env`.
- **Sizing:** 0.10 % of balance risk per trade ~ lots = floor(min(balance x
  0.10 %, balance x 0.25 %, $500) / (stop distance x USD per point per
  lot) / 0.01) x 0.01, cap 1.00 lot. USD per 1 price unit per 1.00 lot:
  DOW 5, NSDQ 5, SP 20, BTCUSD 1, XAUUSD 100.
- **Guards:** max 5 trades per UTC day (one per symbol), daily room >= 2.0
  pp, total room >= 3.0 pp, custom daily loss <= -1.0 % (equity vs
  dailyStartBalance), account ACTIVE and not breached, market open, no
  position and no working order on that symbol, lots >= 0.01, one
  instance (lock file), state saved before the place call, one E8 write
  per action, never retried. Trip wire: 3 losing trades in a row disables
  the bot until `--reset-trip`. `--arm` is required for demo orders;
  without it the bot is a dry run (`_dryrun` files, simulated fills and
  exits from candles, no E8 writes).
- **Manual BTCUSD positions are safe:** the two open BTCUSD shorts (1 lot
  each, not bot orders) are never touched. The entry gate skips any
  symbol with an existing position or working order, so BTCUSD is skipped
  while they are open. Positions on other symbols do not disable the bot.
- **Orders:** `clientOrderId` `btmm-asia-<sym lowercase>-<day start epoch>`
  (passes the TRADE panel id filter); an existing order with that id skips
  the trade. SELL market order with `stopLoss` and `takeProfit` attached;
  confirmed once with `e8_order_get`. On a place timeout: one read-only
  lookup by clientOrderId; found -> adopted; not found -> bot disables
  itself. A clear rejection clears the trade, keeps the symbol done.
  In trade: poll every 15 s (one positions call for all symbols). When the
  position is gone, read the FILLED rows for the closing `realizedPnl`
  (result TP / SL from the filled `tp-` / `sl-` order), cancel leftover
  `sl-` / `tp-` orders only when no position is left on that symbol, book
  the trade (CSV + state), trip wire on a loss streak. At `timeExitT + 2 s`
  while still open: one `e8_position_close` ONLY when the symbol has
  exactly one position and it is the bot's short (same side and size);
  otherwise the bot disables itself for a manual close. Startup reconcile
  handles only the open trades of the state file; other E8 positions are
  never touched.
- **Files:** `scripts/asia_typ_demo_bot.py`, `scripts/asia_typ_study.py`,
  `data/asia_5m_6m.json` (7.9 MB, 5m bars of the main window + spreads),
  `out/asia_typ_report.md`, `out/asia_typ_summary.json`, state
  `trades/asia_bot_state.json` (armed) / `trades/asia_bot_dryrun_state.json`
  (dry), trades `trades/asia_bot_trades.csv` / `_dryrun_trades.csv`, log
  `out/asia_bot.log`, lock `trades/asia_bot.lock`. Design:
  `docs/superpowers/specs/2026-12-28-asia-typ-bot-design.md`.
- **Commands:** `--selftest`, `--check` (read-only E8 link + account), no
  flag (dry run), `--arm` (SIM demo orders), `--status`, `--reset-trip`,
  `--canary --arm` (one 0.01-lot BUY with brackets on a free symbol, closed
  at once).
- **Checks done (workspace + phone, 2026-12-28):** `--selftest` PASS, 85
  checks, 0 failed in both places (5m replay matched 401 / 34.2 % / +0.047 /
  PF 1.08 and each type and symbol; TYP1/TYP2/TYP3 fixtures; sizing;
  fake-E8: clean SELL entry on DOW, same day skipped, existing
  clientOrderId skipped, second symbol enters while the first is open,
  manual BTCUSD positions block only BTCUSD, place timeout not found ->
  disabled, timeout found -> adopted, rejection -> no retry, TP hit booked,
  SL hit, trip wire 3 losses -> disabled, time exit (one close call,
  protectives cancelled, TIME), extra position on the symbol -> no close
  call + disabled, manual positions on another symbol untouched, working
  order / daily room / market closed / daily loss cap / not ACTIVE gates,
  close error -> disabled, dry entry + dry TP, handle_bar (signal taken,
  missed earlier bar -> done, weekend no fetch), startup reconcile). Phone
  `--check` 18:42:24 UTC: CHECK OK, ACTIVE, balance $199,408.36, equity
  $199,239.05, daily room 4.00 pp, total room 5.62 pp, breached false,
  2 positions and 2 working orders on BTCUSD only (manual), all 5 markets
  open, 0 working orders on DOW/NSDQ/SP/XAUUSD, Asia boxes 84 bars each
  (DOW TYP1 signal at 16:50 UTC, before the bot started). Phone `--canary
  --arm` 18:43:41 UTC: BUY 0.01 DOW market SL 50429.23 TP 50580.82 (client
  `btmm-canary-20261228-184341`), order 0164b18f FILLED 50532.13, flat
  after close, P&L -$0.0925, 0 protectives left to cancel.
- **Phone deploy (2026-12-28 18:42:53 UTC):** uploaded
  `~/btmmhack-bot/scripts/asia_typ_demo_bot.py` (sha256 `e3832ffa...5579`)
  and `~/btmmhack-bot/data/asia_5m_6m.json` (sha256 `069bd920...a131`),
  both match the workspace. Termux service `btmmhack-asiabot`
  (`$PREFIX/var/service/btmmhack-asiabot/run`: `exec python3
  "$HOME/btmmhack-bot/scripts/asia_typ_demo_bot.py" --arm >>
  "$HOME/btmmhack-bot/out/asia_bot_stdout.log" 2>&1`, svlogger log,
  starts at boot through runsvdir; no `finish` file: the bot sleeps while
  disabled) pid 27172. Log `~/btmmhack-bot/out/asia_bot.log`: `BOT START
  strategy=asiatyp mode=ARMED DEMO account=SIM-MXVC10Y1F1FC (2c8a3632)
  symbols=DOW,NSDQ,SP,BTCUSD,XAUUSD risk=0.10% box=Asia 00:00-07:00 UTC
  watch 07:00-20:00 UTC types=TYP1/TYP2/TYP3 hold=48 bars`. Live state
  18:45:05 UTC: mode armed, `lastBarT` 18:40:00 (the 18:45:03 wake
  processed the bar), done DOW (first setup 16:50 was an earlier bar:
  skipped), tradesToday 0, open none, disabled none. Phone commands:
  `SVDIR=$PREFIX/var/service sv status btmmhack-asiabot` (the bare `sv`
  in the ssh shell has no SVDIR), `python3 scripts/asia_typ_demo_bot.py
  --status` from `~/btmmhack-bot`.
- **Not seen / limits:** no live asiatyp signal and order fill on the
  phone yet. No exchange holiday early-close calendar (an early-close day
  can make the time exit fail; the bot then disables itself for manual
  action). No slippage model beyond E8 fills, no news filter; the fixed
  windows and buffers are a simplified version of the Asia report text.
  The edge is thin; TYP3 tested negative; cost x3 removes the edge. No
  app change, no phone server change, no new route, no bot status widget
  or FLATTEN (not rebuilt). Simulated past results do not promise future
  profit. Not financial advice.

## Market maker model (MMXM type 1) video study: BTCUSD + NSDQ (2026-12-28 ~19:35 UTC)

- **Request:** user sent three YouTube links (search "Market maker type 1
  model"): Steel NQ "How Market Maker Models Actually Work (In Depth Look at
  MMXMs)" (`-H7kyB-X5HM`), Traders Reality "A Citadel Market Maker Explains
  How Markets Really Work" (`323k5b7Ivas`), ETM FX "Beat The Smart Money
  Market Maker Model | BTMM + SMC" (`B5B8I5HXQnY`): "study these video links
  acquire the knowledge and back test on ... Bitcoin and NASDAQ with our
  mindset and study knowledge please compare notes in your studies with the
  PDF document as well".
- **Transcripts:** YouTube blocks the VM IP. Fetched on the phone IP with
  youtube-transcript-api (`~/pytools`) -> `out/mm_model/transcript_<id>.txt`
  (49k / 23k / 17k chars).
- **Knowledge:** Steel NQ: MMXM cycle (original consolidation -> manipulation
  -> displacement leg -> low-risk -> first stage -> second stage -> smart
  money reversal / AMD, flip of the curve). Traders Reality: market maker
  inventory, stopping and vector candles, stop runs (BTC 66,427 -> 65,360),
  no rules. ETM FX: BTMM traps; Asia accumulation -> London purge -> break of
  structure (external-to-external CHoCH) -> return to range (RTO) -> OB /
  breaker / FVG entry -> exit at NY open; late London or NY entries fail.
  "Type 1" = the basic SMR reversal (purge + break of structure + PD array
  entry); the videos do not use the label.
- **Tests** (`scripts/mm_model_study.py`; 1m E8 data rolled to 5m, window
  2026-06-22..2026-12-22, train < 2026-10-01, spread once: BTCUSD 20 pts,
  NSDQ 1.3 pts):
  - Model 1 (5m, all day, weekdays): wick sweep of latest swing high (pivot
    2) closing back below -> close below latest swing low within 12 bars ->
    entry `bos` / `fvg` / `ob`, SL = sweep extreme + 10% of leg, TP 1R or 2R
    else exit 24 bars. 12 variants: BTCUSD -0.082..-0.173R (0 positive);
    NSDQ -0.065..+0.024R (best fvg 1R, n=278, test +0.001). Gross (zero
    spread) about flat at 1R (+0.01..+0.06R), negative at 2R. BTCUSD at
    spread 66.9: -0.31..-0.49R at 2R. Grid 54 combos: 0/54 positive BTCUSD,
    5/54 NSDQ, 0 both. Filters (London / NY AM signal, sweep takes PDH/PDL,
    leg >= 1 or 2 ATR, combinations): 1 of 48 rows positive (+0.009R, n=36).
  - Model 2 (ETM London cycle: Asia box 00:00-07:00 UTC, purge 07:00-12:30,
    break of the other side, `bos` / `rto` entry, exit 13:00 or 20:00 UTC):
    too rare: 3-5 trades per symbol in all 32 variants (BTCUSD 4-5, all in
    train).
  - Lead only (post-hoc): NSDQ shorts, FVG, 1R: n=156, +0.083R, PF 1.20,
    train +0.111 / test +0.049, all months >= -0.01 except Jun n=5; fails
    with pivot k=3 (+0.019) or 1.5R / 2R targets (-0.039 / -0.107). Not an
    edge.
- **PDF comparison:** the same AMD skeleton as Steve Mauro (intraday = 3-day
  cycle: accumulation -> manipulation -> distribution; peak formation, 3
  swipes, stop hunt, ADR levels, Levels I-III, NYC reversal, best hours 1-5
  and 8-11 AM ET). Differences: the PDF uses indicators (TDI, EMA 50/200,
  reversal candles) and fixed ADR / level stops; the videos use structure
  only (break of structure, OB / FVG, displacement). Earlier PDF tests on
  clean data are mostly negative (C3 1x ADR rejection -6.50 pips PF 0.64,
  P4 the only flat pattern). Not tested: ADR levels as sweep targets,
  TDI / EMA filters, weekly trap, 3-day cycle, OB / FVG quality grading.
- **Verdict:** no edge at desk costs on BTCUSD or NSDQ. No bot built, no
  orders, asiatyp bot and manual BTCUSD positions untouched. Report
  `out/mm_model/report.md`, tables `out/mm_model/results_tables.md`, numbers
  `out/mm_model/summary.json`. Not financial advice.

## MM Cycle Guide: market maker cycle template overlay (2026-12-28 ~23:00 UTC)

- **Request:** "what if we come up with a bat that tries to project or predict
  the market maker cycle template with an overlay of a line schematic instead
  of creating a bot to trade we just create things that guide us to leading
  us to believable perceived market to trade". Guide tool only: no bot, no
  orders. The asiatyp bot and the 2 manual BTCUSD positions are untouched.
  Not deployed to the phone.
- **Build:** `scripts/mm_cycle_guide.mjs` (engine + generator; `--fetch`
  pulls 40 days of E8 1m data read-only, `--selftest` 27 checks, `--diag`)
  and `scripts/mm_cycle_guide_page.html` (page template). Writes a
  self-contained page `out/mm_cycle_guide/index.html` (data embedded, works
  offline) + `data.json` + `guide_report.md`. Raw cache:
  `data/mm_guide_BTCUSD.json` (57,581 bars), `data/mm_guide_NSDQ.json`
  (36,700 bars), 2026-11-18 22:08 .. 2026-12-28 22:07 UTC.
- **Template rules coded (2026-12-28 study + Mauro PDF):** Asia box
  00:00-07:00 UTC (>= 23 of 28 fifteen-minute bars; "small" = <= 55% of
  ADR(14)). Raid 07:00-12:30 UTC = edge breach + close back inside within
  4 bars (15m bars, up to 60 min). Shift = 15m close beyond the opposite
  box edge before 12:30 UTC. All bars are 15-minute bars only (changed
  from 5m on 2026-12-29 02:15 UTC; see the last entry below).
  RTO = return to the broken edge. Distribution 13:00-16:00 UTC. T1 = 1x box.
  T2 = PDL/PDH or ADR band beyond T1. Stop = raid extreme +/- 10% of box.
  Trap failed = close back beyond the raided edge. Time stop 16:00 UTC. The
  page shows the last 20 valid sessions per symbol.
- **Page:** 15m candles only + Asia box, PDH/PDL and ADR(14) +/-1x rails, numbered
  line-schematic overlay (accumulation, raid, shift, RTO, distribution,
  T1/T2; dashed = projected) with a replay slider and play button, guide
  panel (state, what the crowd believes vs what the market maker likely
  intends, checklist, levels), next-session playbook schematic (projected
  box = last close +/- 0.225 x ADR(14), bear and bull levels), and
  Template 101 (schematic + phase table + PDF/video notes). The page says
  the full cycle is rare and the mechanical test had no edge at desk costs.
- **Latest read (2026-12-28, 15m bars):** BTCUSD box 48,044.3-49,387.9
  (56% ADR, wide); first edge breach below Asia low at 07:15, no raid ->
  BREAKOUT, NO TRAP. NSDQ box 27,729.7-27,941.1 (29% ADR, small); first
  edge breach below Asia low at 07:15, no raid -> BREAKOUT, NO TRAP. In the
  40-day cache (15m bars): BTCUSD 1 full cycle in 40 valid sessions; NSDQ
  1 in 27 (stopped).
- **Next session (Tue 29 Dec) levels** (full text in `guide_report.md`):
  BTCUSD projected box 48,138.1-49,208.2; bear raid 49,529.2 / stop
  49,636.2 / shift 48,138.1 / T1 47,068.0 / T2 46,295.2; bull raid 47,817.1
  / stop 47,710.1 / shift 49,208.2 / T1 50,278.3 / T2 51,051.0. NSDQ
  projected box 27,771.9-28,100.1; bear raid 28,198.6 / stop 28,231.4 /
  shift 27,771.9 / T1 27,443.7 / T2 27,206.7; bull raid 27,673.4 / stop
  27,640.6 / shift 28,100.1 / T1 28,428.3 / T2 28,665.2.
- **Checks:** `--selftest` 26 pass, 0 fail; generator OK; inline script
  `node --check` OK; served on port 3000 and loaded in the cloud browser at
  500 px width: no JS errors, no page overflow. Checked: symbol tab switch,
  day select, replay slider states (accumulation -> raid set -> stopped on
  NSDQ 14 Dec), prev/next buttons, overlay and level toggles, play/pause.
  Not seen: desktop-width rendering, a visual review of the charts.
- **Live site (2026-12-29 ~00:03 UTC):** public link
  https://mm-cycle-guide-hdcmn3.freebuff.site (preview environment:
  https://mm-cycle-guide-hdcmn3-preview.freebuff.site). Static copy of the
  same page. Files: `deploy.json` (root manifest),
  `out/mm_guide_site/worker.mjs` (serves `env.ASSETS`),
  `out/mm_guide_site/public/index.html` (copy of the page),
  `out/mm_cycle_guide/site.json` (site id + URLs). To update: regenerate the
  page, copy it to `out/mm_guide_site/public/index.html`, then deploy
  `deploy.json` to preview and production. Checked: production is published,
  HTTP 200, bytes identical to the local page, loaded in the cloud browser
  (title, canvas, 10 day chips, only console error is favicon 404). Not
  checked: the link on the phone browser. Not financial advice.
- **Widget chip + photo (2026-12-29 ~00:46 UTC):** the Pair Chart widget
  full card now has a violet `MM` chip at the right end of the bottom panel
  (after MP, MP n, BOX); a tap opens the live guide in the app's private
  tabs folder (app v3.58, code 80; guide page, site and phone server are
  unchanged). `out/mm_cycle_guide/example_photo.png` is replaced with a new
  generated photo-style illustration of the short-cycle pattern without the
  blue Asia zone highlight. APK built and staged on the phone; install
  pending. See `alerts/README.md` for the app change. Not seen: the chip on
  the phone. Not financial advice.
- **BACKTEST tab + phone server marks (2026-12-29 ~01:22 UTC):** user
  request: a separate place where you can replay and tell the bot "I would
  have entered here" / "I would have exit here" because the rules miss
  good setups; tie it into Pattern Agent and future bots later; the setup
  is good but it is missing entry point. User picked **Backtest tab in the
  guide** + **phone server + export**.
  - Page (`scripts/mm_cycle_guide_page.html`, regenerated into
    `out/mm_cycle_guide/index.html` 687,560 B sha256 `be83835f…1a8b6` and
    `alerts/mm_guide_page.mjs` 707,191 B sha256 `22ddac7f…3ceada`): header
    tabs `GUIDE` / `BACKTEST`. Backtest
    view hides the guide panel, next-session playbook and Template 101; the
    same replay chart, phase strip, day controls and slider stay. Panel:
    `ENTER LONG`, `ENTER SHORT`, `EXIT & SAVE`, `CANCEL ENTRY`, open mark
    card with unrealized points and guide state, marked-setup list (tap a
    row to jump to that day/bar, 2-tap delete: first tap = `DELETE?`, second
    tap within 3.5 s removes it; no native `confirm()` dialog because WebView
    does not show it), sync line, `EXPORT JSON` box with
    copy fallback. Marks draw on the chart (circle entry, diamond exit,
    connector, pills). In Backtest view a new day starts at bar 0.
  - Each trade stores: id, sym, day, side, entry/exit `{t, ts, clock, px,
    bar}`, points, pct, result, barsHeld, minutesHeld, `rule` (guide state
    at entry: key/state/title/badge/tone/plan/bias/mode/step/failed/status,
    `agreed`, `missed`), `ctx` (box H/L/M/R, ADR, ADR %, smallBox, PDH/PDL,
    dayOpen), `outcome` (day result + raid/shift/RTO/stop/T1/T2 times),
    createdAt/updatedAt. `rule.agreed` = guide had an active cycle setup on
    the marked side; `rule.missed` = RULE MISSED (no setup, opposite side,
    trap failed, breakout, expired, too early). Server recomputes both.
  - Phone server: `alerts/mm_backtest.mjs` (KV key `mm_backtest`,
    `{v:1, updatedAt, trades:[…]}` max 1000; `readMmBacktest`, view, save /
    delete, `isRuleAgreed`), `alerts/mm_guide_page.mjs` (generated page),
    routes `GET /mm-guide` (`/mm-guide.html`) and `GET/POST /api/mm-backtest`
    in `worker.mjs`; POST is loopback only (`x-btmm-local: 1` set by
    `phone_server.mjs`) or `x-ui-key: UI_KEY`. Public static site has no
    API: the page falls back to browser storage and retries the phone
    server on reload.
  - Guide generator (`scripts/mm_cycle_guide.mjs`) now also writes
    `alerts/mm_guide_page.mjs`; `--selftest` 26 pass.
  - Checks: `node alerts/mm-backtest-test.mjs` 95 checks PASS (math,
    agreement recompute, validation, KV save/replace/delete, loopback 403,
    x-ui-key 200/wrong 403, routes, page markup, no external URLs); inline
    page script `node --check` OK. Cloud browser at 408x693 on the local
    worker (phone_server loopback simulated): GUIDE/BACKTEST switch hides
    guide/next/template; BTCUSD 28 Dec short 08:25→15:05 trap-failed entry
    saved RULE MISSED (-612.05 pts) on KV; NSDQ 14 Dec short 10:30 RTO
    entry saved RULE AGREED (-137.6 pts); reload reloads both; row tap
    jumps to exit bar; 2-tap delete (first tap `DELETE?`, second tap removes
    it on the server; checked with two clicks); export JSON box parses
    (2 marks); offline fallback kept a mark in browser and uploaded it on
    the next reload after a boot-read fix; no horizontal overflow; chart
    marks and panel viewed in screenshots. Not seen: the page or marks on
    the phone itself, the MM chip opening /mm-guide in the app, the
    Android installer Update tap.
  - Phone server 01:20 UTC: backups `worker.mjs.bak-mmbt-20261229`,
    `phone_server.mjs.bak-mmbt-20261229`; uploaded `mm_backtest.mjs`
    (sha256 `4bc44397…5c2a`), `mm_guide_page.mjs` (first
    `3a489a94…b6089c`, updated to `22ddac7f…3ceada` for the 2-tap delete),
    `worker.mjs` (`0910094c…3e01e`), `phone_server.mjs` comment only
    (`d879a8c3…3dbf6`); hashes match, `node --check` OK; `sv restart
    btmmhack-server` OK (pid 9550, then pid 13757 after the page update);
    loopback `/mm-guide` 200 (687,560 B, sha256 matches local, `DELETE?`
    present, no `confirm(`); API round trip on the phone: save test trade ->
    count 1, 5 pts, rule missed true; delete -> count 0; KV `mm_backtest`
    clean ({v:1, trades:0}); log lines `mm-backtest: saved/deleted`; tick ok.
  - Public site redeployed preview then production twice (second time with
    the 2-tap delete page; deployed_at 2026-12-29T01:28:13.504Z): 200,
    687,560 B, sha256 matches local, `id="btPanel"` and `DELETE?` present,
    no external URLs, no `confirm(`; `/api/mm-backtest` 404 on static host
    (expected); production published (the first fetch after deploy briefly
    served the cache; a recheck returned the new file).
  - Not changed: bots, orders, the 2 open BTCUSD short positions, Trade
    Panel, Pattern Agent code (reads KV `mm_backtest` later). Not financial
    advice.
- **15-minute bars only (2026-12-29 ~02:15 UTC):** user ask: "change it from
  the 5 minute chart to the 15 minute chart solely". The whole guide now
  uses closed 15m bars only (BAR = 900 s), resampled from the same cached
  E8 1m data: engine, Asia box, raid/shift/RTO/targets, chart candles,
  guide text, report, next-session panel and Backtest tab. No 5m chart or
  rule is left.
  - Rules scaled to 15m: Asia box needs 23 of 28 15m bars (old 68 of 84 5m
    bars); raid window stays 4 bars (now up to 60 min after the breach
    bar); shift deadline stays 12:30 UTC (15m close); previous-day minimum
    7 bars (~105 min, old 20 x 5m); ADR full-day minimum 20 bars (5 h, old
    60 x 5m); a day now holds up to 96 bars. One boundary bug fixed while
    converting: the next day's 00:00 bucket is no longer counted in the
    prior UTC day (was 97 bars; now max 96).
  - New files/sizes: `out/mm_cycle_guide/index.html` 360,321 B sha256
    `25f5443b…24c648`; `alerts/mm_guide_page.mjs` 379,914 B sha256
    `1e0ef514…56f4c7db`; `data.json` 262,586 B; `guide_report.md`
    regenerated. Earlier hashes in the entries above are the 5m builds.
  - Checks: guide `--selftest` 27 pass (new 15m resample check; synthetic
    days rebuilt on 15m closes); `alerts/mm-backtest-test.mjs` 96 checks
    pass (new check: page has `"timeframe":"15m"`, `"barSec":900`, `15m
    close`, and no 5m wording); inline page script and module `node --check`
    OK. All 40 embedded days: 75-96 bars, every bar time a multiple of
    900 s, Asia box never above 28 bars, no `5m` text in the rendered page.
    Cloud browser at 408x693 on the local worker (port 3000): `E8 1m → 15m`
    header, 15m bar tooltip, chart and candles viewed in screenshots; made a
    Backtest mark on BTCUSD Thu 24 Dec, short entry 08:15 (bar 32) -> exit
    09:15 (bar 36), 4 bars / 60 min, `RULE AGREED` (manipulation, plan
    short), saved on KV; reload showed it; 2-tap delete (`DELETE?`) removed
    it (count 0 on server); no horizontal overflow.
  - Phone server 02:13 UTC: uploaded `mm_guide_page.mjs` (sha256
    `1e0ef514…56f4c7db`, matches local, `node --check` OK), `sv restart
    btmmhack-server` OK (pid 2920); loopback `/mm-guide` 200 (360,321 B,
    sha256 matches local, `"timeframe":"15m"`, `"barSec":900`, no 5m
    wording, `DELETE?` present, `confirm(` 0); KV `mm_backtest` still 0
    marks; tick log line OK. `worker.mjs`, `mm_backtest.mjs` and
    `phone_server.mjs` unchanged.
  - Public site redeployed preview then production: preview 200, 360,321 B,
    sha256 matches local; production 200 on recheck after a few seconds,
    360,321 B, sha256 matches local, `"timeframe":"15m"` and `15-minute
    chart only` present, published true (`deployed_at
    2026-12-29T02:14:35.962Z`); `/api/mm-backtest` 404 on the static host
    (expected). `site.json` updated.
  - Not seen: the 15m page on the phone itself. Android app unchanged
    (v3.59 APK still staged, installed app code 80 until Update). No bot,
    order, position, Pattern Agent or Trade Panel change. Not financial
    advice.
- 2026-12-29 ~02:50 UTC: **MM Playbook widget payload**: `mm_cycle_guide.mjs`
  writes `alerts/mm_playbook_data.mjs` (`MM_PLAYBOOK`) next to the guide
  page; `buildPlaybook(data)` exports the compact next-session projection
  per symbol (15m timeframe, barSec 900, no embedded day history) for
  `GET /api/mm-playbook`. Regenerating the guide rewrote `index.html`
  (360,321 B, sha256 `3abc81e6…06696e55`), `mm_guide_page.mjs` (379,914 B,
  sha256 `ce3a30a7…2efd680`) and `mm_playbook_data.mjs` (1,602 B, sha256
  `c98d377f…3c31cc15`); only generatedAt changed in the page. Phone module
  uploaded and API verified; public site not redeployed. Android widget
  v3.60 (see root README and `alerts/README.md`); not viewed on the phone.
- 2026-12-29 ~03:10 UTC: **All-pair MM Playbook payload** (widget v3.61):
  user ask "show all pairs like default" in the MM Playbook widget picker.
  `mm_cycle_guide.mjs` now keeps `data/e8_catalog.json` (6,524 B, the
  71-pair E8 catalog copy) and `data/mm_playbook_days.json` (214,478 B,
  compact 15m daily summaries for the 69 non-guide pairs). New flag
  `--fetch-playbook` fetches 26 days of 15m bars per non-guide pair from
  E8 MCP (`resolution:"15"`), stores per-UTC-day open/high/low/close, bar
  count and Asia 00:00-07:00 bar count/high/low; `latestForPlaybook()` and
  `playbookDecimals()` compute the next session from the same guide rules
  (ADR 14 prior days >= 20 bars, latest day >= 23 Asia bars). `buildNext`
  now rounds by `symInfo.decimals` (FX 5/3, indices/commodities 2, crypto
  by price size 2-6; BTCUSD/NSDQ keep 1). Symbols whose latest valid next
  session is before today are skipped (ASX only: latest valid Asia box
  23 Dec, next 24 Dec stale). `buildPlaybook(data, all)` writes 70 of 71
  pairs into `alerts/mm_playbook_data.mjs` (36,488 B, sha256
  `e0196f69…439a96f4`), BTCUSD/NSDQ `next` unchanged. Regenerating also
  rewrote `index.html` (360,321 B, sha256 `2d94ca11…c86c594a`),
  `mm_guide_page.mjs` (sha256 `518de2bf…03b84898`) and `data.json` with a
  new generatedAt only. Guide `--selftest` 27 pass; phone server module
  uploaded and `/api/mm-playbook` verified (70 pairs). Public site not
  redeployed. Not viewed on the phone. Not financial advice.
