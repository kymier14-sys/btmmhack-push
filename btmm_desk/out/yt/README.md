# YouTube archive: @BTMMHACK posts (past trades)

Collected 2026-12-22 from https://www.youtube.com/@BTMMHACK/posts (public page,
no login, read-only) with `btmm_desk/scripts/yt_posts.py`.

## Files
- `posts.json`: 200 posts with `postId`, `url`, `published` (relative label),
  `text`, `images` (remote URLs) and `local_images` (local paths).
- `posts.csv`: flat index: postId, url, published, text, n_images, images.
- `images/`: 219 downloaded images (about 20 MB).
  195 of 200 posts have at least one image; 19 posts have 2-3 images.
- `labels.csv` / `labels.json`: pattern labels v1 (2026-12-23), made by
  `btmm_desk/scripts/yt_patterns.py` from the captions + `image_features.json`.
  One row per image (219) + one row per text-only post (5). Columns: caption
  kind, symbols, timeframes, setups, cycle, level, direction, target pips /
  USD, claim words, image kind, box geometry (box_h, mid_pos, level_pos,
  level_side, ...).
- `image_features.json`: pixel features per image, made by
  `btmm_desk/scripts/yt_image_features.py` (needs Pillow + numpy):
  image kind, gray box / black box, 50 % mid line, level line side, candles.
- `yt_patterns_report.md`: what the markups are, the setup catalog with
  counts, the box geometry numbers and the limits.
- Backtest of the box pattern (2026-12-23, TEMPORARY parameters): report
  `btmm_desk/out/yt_box_backtest_report.md`, results
  `btmm_desk/out/yt_box_backtest_summary.json`, trades
  `btmm_desk/out/yt_box_backtest_trades.csv`, script
  `btmm_desk/scripts/yt_box_backtest.py`, 1m data `btmm_desk/data/1m_6m_*.json`
  (fetched by `btmm_desk/scripts/fetch_1m_data.py`).

## What is in the posts
- Dark TradingView charts (88 images): gray box + dashed high / 50 % / low,
  swing markers, ADR bands, phone screenshots with P&L.
- White MT4/MT5 charts (74 images): 22 with the thick black box markup (box,
  50 % mid line, level line running right, cyan dashes at box high / low).
- 16 white rule cards (for example the MONTHLY / WEEKLY / YESTERDAY box rules,
  post 75), 17 white phone / dashboard shots, 10 other dark shots, 14 other.
- Account dashboards (win rate, weekly P&L, payouts), promo posts and a few
  text-only posts.
- Captions use desk terms: "brinks trade", "3 day cycle reverse",
  "peak formation template", "week sell template", "iD 50 move",
  "box trade", "TYP1 / TYP2 / TYP3", "22 style", "half bat", "ATS wave".
- `published` is a relative YouTube label ("10 days ago", "1 year ago"), not an
  exact date.

## Status: labels v1 extracted (2026-12-23)

Done:
- Caption labels for all 200 posts: 117 posts name a symbol and a setup;
  setups: trap 37, typ1 28, typ2 24, ats_wave 10, peak_formation 9,
  box_trade 9, style22 9, ny_open 9, brinks 8, reversal 8, stop_hunt 7,
  double_top 6, 3dc 5, wolf_wave 5, half_bat 4, end_of_day 4, london 4,
  id50 3, hs_pattern 3, plus singletons (typ3 1, weekly_template 2, ...).
  Targets: 21 captions give pips (50-1200, median 300), 15 give USD.
- Image features for all 219 images: 41 with a detected box; 31 with the
  mid line (median 0.50 of the box height); 29 with a level line (top 19,
  inside 8, bottom 2).
- Pattern report: `yt_patterns_report.md`.

Not done yet: exact dates of the posts, entry / stop / exit prices, outcome
check against E8 candles, a box-break detector on the desk's own M5 data.
Details and next steps are in `yt_patterns_report.md`.

Not financial advice.
