# YouTube archive: pattern recognition v1 (2026-12-23)

Source: the public posts of https://www.youtube.com/@BTMMHACK/posts, archived
2026-12-22 in `btmm_desk/out/yt/` (200 posts, 219 images). This study turns the
posts and screenshots into labelled data and lists the chart patterns the
author marks by hand.

Scripts (both in `btmm_desk/scripts/`):

- `yt_patterns.py` - reads `posts.json` (+ `image_features.json`) and writes
  `labels.csv` and `labels.json`: one row per image (219) plus one row per
  text-only post (5). Labels: caption kind, symbol, timeframe, setups, cycle,
  level, direction, target pips / USD, claim words, image kind, box geometry.
- `yt_image_features.py` - pixel features (Pillow + numpy): image kind, dark
  TV gray box, MT4 black box geometry (box, 50 % mid line, level line),
  candle colours. Heuristic; it marks candidates for review.

Re-run: `python3 btmm_desk/scripts/yt_patterns.py` and
`PYTHONPATH=/tmp/pylibs python3 btmm_desk/scripts/yt_image_features.py`
(Pillow and numpy are not system packages on this VM).

Not financial advice. All outcomes below are the author's own post claims;
they are not audited.

## 1. What the archive holds

| Image kind | Count | What it is |
| --- | ---: | --- |
| `chart_dark_tv` | 88 | Dark TradingView chart (slate background, teal/red candles); some are phone screenshots with a position P&L overlay, some are cropped cards with a gray box |
| `chart_light` | 74 | White MT4/MT5 chart; 22 have a detected black box, 20 of those with the full box + mid + level markup (box trade cards) |
| `light_other` | 17 | White phone / dashboard / promo screenshots |
| `diagram` | 16 | White cards with heavy black drawing (box rules, some chart cards) |
| `chart_dark` | 10 | Other dark screenshots (PocketOption, dark UI) |
| `other` | 14 | Certificates, photos, contest boards |

Caption kinds (200 posts): trade plan 125, trade result 26, other 15, promo 10,
account 9, lesson 9, bot 6. Five posts have no image (index 0, 3, 49, 101, 152).

Caption labels: 117 posts name both a symbol and a setup. Timeframes on image
posts: M15 81, H4 36, M1 32, W1 27, D1 22, H1 15, MN 1. Symbols on image
posts: XAUUSD 40, US30 27, EURUSD 15, GBPUSD 14, RUSSELL2000 11, USOIL 6,
BTCUSD 6, USDJPY 6, USHEATOIL 4, EURGBP 4, then 3 or fewer each.

## 2. The markups: how the author draws a setup

### 2.1 MT4 "box card" (white chart, black markup)

29 images have a detected level line (20 `chart_light`, 6 `diagram`, 3
`light_other`); 41 images have a detected box (22 `chart_light`, 10 `diagram`,
5 `light_other`, 3 `chart_dark_tv`, 1 `other`). Every marked MT4 chart has the
same three objects. The pixel detector finds them in the same places on all
29:

1. **Box** - a thick black rectangle drawn over a session range (an earlier
   consolidation). Box height = the range; box right edge = the moment of the
   decision.
2. **Mid line** - a thick black line inside the box that starts at the left
   border and stops at the right border. Measured position: 31 boxes, median
   **0.50** of the box height, range 0.40-0.63. In other words: the 50 % level
   of the range ("the level").
3. **Level line** - a thick black line that restarts at the right border and
   runs right, past the box, to the live price. It is the trigger line.
   Measured side: **top 19, inside 8, bottom 2**.
   - top: at the box high (or just under it, 0.01-0.15 of the box) - a break
     above the box high, then a reversal back into the box (trap of buyers);
   - bottom: at the box low - the mirror case;
   - inside: an inner level (0.17-0.73), e.g. the 1 PFH line, a mid-week
     level, or a 2 ADR / 3 ADR band on the H4 chart.
4. **Cyan dashes** at the box high and box low = the two box extremes (the
   target zone). Example #81 (GBPUSD H4, "TYP1 22, 280 PIP TP"): the level
   line sits at the box high; box high - box low = 280 pips = the stated
   target. Example #86 (GBPCHF H4): level line at the box low, cyan dashes at
   the box high and low. Example #85 (US30 H4 "HALF BAT"): level lines at the
   box high and at 0.31 inside.
5. Chart furniture: red/green dashed ADR bands labelled "2 ADR", "3 ADR"; a
   black label "1 PFH" (peak formation high); a "Long 0.0 / Short 0.0" panel
   bottom-left; trade timers ("< 25:34"); open-order lines (dashed red/green
   with ticket numbers and sizes).

### 2.2 "Simple and Easy rules" card (#75, three images)

The author's own rule diagram, one card for **MONTHLY**, one for **WEEKLY**,
one for **YESTERDAY**. Each card: a box, a cyan **HIGH** line above the box, a
cyan **LOW** line below the box, and a thick black **level line at the 50 %
of the box running to the right**. Detector: three boxes, level line at 0.49,
0.49, 0.49 of the box. Reading: for each period (month, week, day) mark the
range high and low and its 50 % level; a break of the 50 % level is the trade
trigger; the box extremes are the targets.

### 2.3 Dark TradingView cards (gray box)

The dark "overview" charts (#47 DAX40 TYP3, #48 ETHBTC TYP2, #50 USDMXN TYP1)
use the same object in a dark theme:

- **gray shaded box** (RGB 105,105,105) over the range; three white dashed
  lines = box high, **50 % mid**, box low;
- orange dot = swing high marker, green dot = swing low, small red dashed
  boxes = marked swing highs ("touches"), "SSL Taken" label = sell-side
  liquidity taken, blue dotted line = "PDL" (previous day low), pink dashed
  line + timer = live price;
- H4 cards add the ADR bands ("1 PFH" black, "2 ADR" / "3 ADR" red/green
  dashed).

What the three "type" cards show (as drawn on the 15m charts):

| Card | Image | Structure drawn |
| --- | --- | --- |
| **TYP1** | #50 USDMXN 15M | Price sweeps **up out of the box high**, marks the high (orange dot, "SSL taken" at the mid), then one large candle falls back through the whole box, breaks the box low, makes a small retest at the box low and continues down |
| **TYP2** | #48 ETHBTC 15M | Price runs to the **box high**, prints a cluster of swing highs there (red dashed boxes), then falls back through the mid and the box low, makes a retest at the box low and continues down |
| **TYP3** | #47 DAX40 15M | Price falls from the box high through the box to the box low, makes an **M bounce at the box mid** (24280-24290), then breaks the box low and expands down (PDL line below) |

In all three the box is the earlier range; the trade is the **trap at a box
edge and the return through the box**; the "22" style is the retest after the
break.

## 3. Setups named in the captions

Counts = posts whose caption names the setup (out of 200). Direction = the
caption words (sell/buy/none).

| Setup | Posts | Sell / Buy | Notes from the captions |
| --- | ---: | --- | --- |
| `typ1` | 28 | 10 / 2 | "Type One - M sell 2nd leg setup... peak formation last week, suggesting a possible level one consolidation" (#136); "TYPE 1M ... head and shoulders pattern failed during the Asia close" (#138) |
| `typ2` | 24 | 8 / 1 | "TYP2 M SELL HIGH ... M top formation played out at the weekly high, retest at last week's extreme, order block rejection" (#137); "TYP 2 - 22, week opening trap bias, another stop hunt on buyers" (#143) |
| `typ3` | 1 | 0 / 0 | #47 DAX40 15M overview card |
| `style22` | 9 | 2 / 1 | written "22 setup", "TYP 2 - 22", "22 style trap", "TYP1 22": the retest leg after the break |
| `brinks` | 8 | 1 / 0 | "brinks trade" / "brinks truck set up" (#10 GBPCHF, #13 RUSSELL 15M "3am 3 day cycle reverse", #21 NATGAS "TYP2 - 4K target", #22 RUSSELL "WKLY SELL TEMPLATE - $6K target", #145 XAU 1H "TYP1 200 pips") |
| `peak_formation` | 9 | 3 / 0 | "PEAK FORMATION DEVELOPING" (#32), "PEAK IS SET FOR THE WEEK" (#30), "PEAK LOCKED" (#70), "1 PFH" line on H4 cards |
| `box_trade` | 9 | 2 / 1 | "BOX TRADE - TYP 2 - 500 TP" (#74), "BOX TRADE - 4H TYP2 - 100 PIP" (#92), "RUSS2000 BOX TRADE WINNER" (#106), "WEEKLY BOX" bot (#12) |
| `half_bat` | 4 | 3 / 0 | "SELL MODEL - HALF BAT" (#73), "US30 4H: HALF BAT - target last WL" (#85), "first week of the month showing classic MM sell (half bat)" (#150) |
| `wolf_wave` / `W-V-V-M` | 5 | 0 / 0 | "WOLF WAVE - WKLY TYP1 W - 100 PIP" (#94), "classic W-V-V-M market maker cycle" (#88), Wolf Waves indicator (#139) |
| `ats_wave` | 10 | 5 / 1 | "ATS WAVE 1 SELL" (#98, #128), "ATS TYP 1", "ATS wave 2" (#133), "ATS 3 vector to HOD" (#121) |
| `id50` | 3 | 2 / 0 | "iD 50 move peak formation template" (#20), "XAU 15M: ID50 sell" (#129), "box trade rejection, ID50 move" (#134) |
| `3dc` (3-day cycle) | 5 | 1 / 1 | "3am 3 day cycle reverse" (#13), "3 day cycle reset" (#108), "three day cycle is complete... bearish cycle in trance" (#144), bot "set up for a 3-day cycle" (#14) |
| `weekly_template` | 2 | 2 / 0 | "WKLY SELL TEMPLATE ACTIVATED - LV3 IN PLACE" (#26), "WKLY SELL TEMPLATE - $6K TARGET" (#22) |
| `trap` | 37 | 9 / 3 | generic word: "CLASSIC TYPE 1 TRAP", "END OF MONTH TRAP", "ASIA OFF SET CYCLE TRAP", "EOD NY TRAP", "QUADRUPLE TRAP TOP", "Equity Trap", "fractional disparity" traps |
| `stop_hunt` | 7 | 3 / 4 | "ST HUNT ON BUYERS" (#96), "SHORT TERM STOP HUNT" (#83), "STOP HUNT - SELL" (#198) |
| `double_top` | 6 | 2 / 1 | "3x Top" (#80, #84), "W/ PINs to WKLY H" (#84), "Double Top" (#126), "quadruple trap top" (#35) |
| `hs_pattern` | 3 | 2 / 0 | "H&S pattern - sell trend looming" (#89), "head and shoulders" (#123, #138) |
| `3x ADR`, `LV1/2/3` | 12 | - | level counts: LV1 8, LV2 3, LV3 1: "3X ADR - END OF MONTH TRAP" (#62), "LV2 sell" (#66), "LEV1 heading for level 2" (#104), "LV3 in place" (#26) |
| Session words | 30 mentions | - | Asia 11 (Asia open / close / top / low), NY 9 (NY open, NY rev, NY trap), London 4, end of day 4, end of month 2 (posts can name more than one) |

Cycle named in the caption: monthly M 28, weekly W 8. Direction on all image
posts: sell 59, buy 19, mixed 4, none 137 (most captions are statements, not
orders). The author's stated bias is sell-side ("MM SELL BIAS", "BEAR TREND").

### How the setups sit on the box

| Setup | level at top | inside | at bottom |
| --- | ---: | ---: | ---: |
| typ1 | 7 | 2 | 0 |
| typ2 | 5 | 1 | 2 |
| style22 | 3 | 0 | 0 |
| box_trade | 2 | 0 | 1 |
| half_bat | 1 | 1 | 0 |
| wolf_wave | 2 | 0 | 0 |
| typ3 / trap / reversal | 3 | 3 | 2 |

Reading: the marked "type 1 / type 2 / 22 / box trade" charts mostly put the
trigger line at the **box high** (a sweep above the range, then the sell back
through the box = short). The box low is the target. A "FLAT/BUY" mirror
exists (#37, #99) but is rare in the archive.

## 4. Targets and claims

- Pip targets in captions: 21 posts, from 50 to 1200 pips, median **300**
  (50, 70, 100, 100, 150, 200, 280, 300 x4, 400, 450, 500 x4, 900, 1000,
  1200 x2). USD targets / claims: 15 posts ($6K, $4K, $25k, $600K account,
  $330,417 contest).
- Claimed results (author's words, not audited): 70 pip winner (#95), 50 pipp
  winner (#105), 720 pips booked (#104), 100 pips taken (#107), 105+ pips
  captured (#118), 200 pips (#108), 280 pips (#79 450 TP), 3x top 300 TP
  (#80), 110 pip+ and 70 pip+ NY open trades (#121, #122), $25k on a $9k
  target (#1).
- Outcome check from the screenshots is not automatic: the pictures carry no
  reliable date (YouTube shows "1 year ago", "7 months ago"), and entry /
  stop / exit prices are only in the MT4 panel on a few cards (for example
  #88 shows two sell orders: one closed at +225, one open). These are labels
  for pattern shape, not a verified P&L record.

## 5. Limits

- 219 images: 188 are charts, but only 20 light charts carry the full
  box + mid + level markup (29 images with a level line in all); 3 dark charts
  have the gray box; the rest are
  phone screenshots and P&L panels where the geometry is not readable by the
  pixel rules.
- Text on the images (ticket names, timers, order sizes) is not read: no OCR
  on this VM. All text labels come from the captions.
- `published` is relative; exact dates need the YouTube API or a manual list.
- The detector is a first pass: `box_h` on diagrams / light_other shots can be
  a false positive (check `image_kind`).

## 6. Next steps (not done)

1. Date the posts (manual or YouTube Data API) and join each box card to E8
   M5/M15 candles for the symbol, so entry / stop / target and outcome can be
   measured instead of taken from the caption.
2. ~~Turn the box rules into a detector on the desk's own M5 data~~ DONE
   2026-12-23: `yt_box_backtest.py` on NSDQ and BTCUSD 1m data (220 days,
   5m..1D), temporary parameters; results in `yt_box_backtest_report.md`
   (trap_short positive: +1,790.8 R, 17/48 settings positive in both halves;
   long, breakout and 50 % line break negative).
3. Add the setup tags (typ1 / typ2 / typ3 / 22 / brinks / box trade) to the
   tracker event log when a box break matches.
