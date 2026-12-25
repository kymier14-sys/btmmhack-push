# MQL5 product 58535 - Market Maker Dashboard by G Labs (notes)

Page: https://www.mql5.com/en/market/product/58535#!tab=overview
Notes taken: 2026-12-22.
Local copies of the product images: `btmm_desk/data/mql5_58535/` (`s1.jpg`, `s2.png` ... `s6.png`, `s7.png`, `s8.png`).
Extra source: G-Labs user guide, https://www.g-labs.software/guides/Market_Maker_Dashboard_User_Guide.html

## 1. Product facts

| Item | Value |
|---|---|
| Name | Market Maker Dashboard by G labs |
| Author | Garry James Goodchild (G-Labs) |
| Platform | MetaTrader 4 indicator (MT5 version is a separate product, 126448) |
| Price | 69 USD to buy. Rent: 30 USD for 1 month, 40 USD for 1 year |
| Published | 2 December 2020 |
| Version | 1.1, updated 26 November 2023 |
| Rating | 4.6 (17 reviews on the product page), 55 comments |
| Activations | 5 |
| Demo | Free demo, 356 downloads |
| Version 1.1 changes | Stop hunts fixed; Daily Ranges fixed; Show/hide Asian Range; Push/pop-up notifications |

Demo limit: MQL5 adds a demo build by default. The demo runs on one symbol and one timeframe, so the multi-pair scanner and the dashboard do not run in the demo build. Only the paid licence runs the full scanner. The tool is an analytical indicator only; it does not place trades.

## 2. What the product does (from the page text)

- Scans a configurable symbol list. Default is 28+ major forex pairs. Broker suffixes are supported.
- Shows peak formation labels for cycle context: PFH (Peak Formation High) and PFL (Peak Formation Low).
- Shows ADR (Average Daily Range) cycle status and real-time expansion in ADR multiples.
- Builds the Asian session range from the early H4 session; optional rectangle on the chart.
- Highlights stop-hunt proximity to session range extremes after the session window.
- Shows daily range in pips versus ADR.
- Shows M15 RSI with colour-coded cells.
- Colour-coded table cells for fast scanning.
- Minimise toggle to reduce the on-chart footprint.
- Optional screen alerts and mobile push notifications for ADR and stop-hunt events.
- Optional 1, 2 and 3 ADR guide lines plus a PF label on the active chart symbol.

## 3. What the screenshots show

| File | Size | What it shows |
|---|---|---|
| `s7.png` | 1862x948 | Current look. CADJPY row highlighted gold. 28 pair rows: AUDCAD ... USDJPY. G-CASH / G-Labs logo bottom right. |
| `s8.png` | 1862x927 | Current look. EURUSD row highlighted gold. Same columns and colours. |
| `s5.png` | 640x480 | Current look. GBPJPY row highlighted gold. DR cells red for USDJPY (93.3 vs ADR 73.6) and USDCHF (85.1 vs ADR 64.6). |
| `s6.png` | 640x480 | Current look, NZDJPY active, on-chart annotation bubbles for the 1 / 2 / 3 ADR markers and PF label. |
| `s2.png` | 640x480 | Current look table in the top-left corner of an AUDCAD H1 chart. |
| `s4.png` | 640x480 | Older layout with numbered callouts 1-7 explaining the columns. |
| `s1.jpg` | 640x480 | Oldest layout: columns PF H/L, STATUS, REAL TIME, ADR PIPS, StopHunt, DR. CADJPY chart with 1 ADR / 2 ADR / 3 ADR lines and a "3 PFL" label. |
| `s3.png` | 640x480 | Old layout, GBPJPY chart, same table, chart overlay lines. |

### Panel layout in the current screenshots (s7, s8)

- Top-left: pink `MINIMIZE` cell. It sits over the symbol column.
- Gold header strip with black bold labels: `PF H/L | STATUS | REAL TIME | ADR PIPS | StopHunt | DR | RSI`.
- One row per pair. The symbol cell is blue with white bold text. The active chart symbol row is highlighted gold/yellow (CADJPY in s7, EURUSD in s8).
- Panel fills the width of the chart. All cells are flat coloured rectangles with thin dark gaps between them.

### Column guide

| Column | Meaning | Colours in the screenshots |
|---|---|---|
| SYMBOL | Pair name. Click a row to load that pair on the chart. | Blue cell. Active row is gold. |
| PF H/L | PFL (bullish cycle anchor) or PFH (bearish cycle anchor) plus a number. The number is how many days back the peak sits. Fresh peaks (1-2) are brighter. `0 PF H` / `0 PF L` sits in a dark cell. | Green for PFL with 1+ days, red for PFH with 1+ days, dark grey for 0 / none. |
| STATUS | The furthest the leg has moved from the peak so far, in ADR multiples (for example `1.13*ADR`). | Blue-grey cell. Brighter blue when the ADR multiplier is exceeded. |
| REAL TIME | Same distance, measured to current price (for example `0.41*ADR`). It drops below STATUS on a pullback. | Blue-grey cell. Brighter blue when extended. |
| ADR PIPS | Average Daily Range in pips over the lookback of complete days. It is the ruler behind every `*ADR` number. | Plain grey-blue cell. |
| StopHunt | After the early session box, when price runs beyond the box: `L 8.6 pips` (below the box low) or `H 27.0 pips` (above the box high). Empty when no signal. | Green cell when shown. |
| DR | Today's high-low range in pips. | Plain cell. Red when today's range is above ADR. |
| RSI | M15 RSI, 4 decimals (for example `47.8360`). | Plain cell. Colour flags overbought / oversold. |

Colour key from the G-Labs guide: gold = column headers and active row; pink = MINIMISE; grey-blue = normal cells; deep blue = STATUS / REAL TIME when extended; green = PFL, low-side stop hunt, oversold RSI; red = PFH, high-side stop hunt, overbought RSI.

### Chart overlays (active symbol only)

- PF text label at the formation price (for example `3 PFL` / `2 PFH`).
- Dotted horizontal lines at 1x, 2x and 3x ADR from the peak, with small `1 ADR`, `2 ADR`, `3 ADR` tags.
- Optional early-session (Asian) rectangle with its width in pips.
- Optional alerts / push when an ADR multiple or a stop-hunt condition triggers.

## 4. BTMM ideas behind the columns (G-Labs guide)

- Day cycle: accumulation (Asian box) -> manipulation (stop hunt) -> distribution (the real move).
- Levels per leg: Level 1 = below about 1x ADR (early); Level 2 = about 1x-2x ADR; Level 3+ = above about 2x ADR (peak formation / reversal zone).
- Cycle ladder: PFL -> L1 -> L2 -> L3 -> PFH -> L1 -> L2 -> L3 -> PFL.
- H1 cycle direction: fast EMA (13) vs slow EMA (50). Fast above slow = bullish cycle (PFL anchor); fast below slow = bearish cycle (PFH anchor).
- STATUS = highest level of the leg. REAL TIME = where price is now. A big gap between them = pullback inside the cycle.
- MAAW week rhythm: Mon markup, Tue accumulation, Wed distribution, Thu-Fri wind-down. DR vs ADR is the weekly volume/volatility meter.
- RSI is context only, never a signal by itself.

## 5. How our own tools map to this layout

We do not copy the product code or its artwork. We copy the layout ideas only: colours, column order and part names.

### `/tracker` page: "Market Maker dashboard: all pairs" table (added 2026-12-22)

Data source: `/api/tracker` (our own 12 selected E8 pairs, ADR(14) from rolled-up UTC days, 3-day cycle logic).

| G-Labs column | Our source | Note |
|---|---|---|
| SYMBOL | `name` | Blue cell. |
| PF H/L | `cycle.peakLabel` + days between `cycle.peakTs` date and today (UTC) | `N PF L` = green, `N PF H` = red, 0 days or no cycle = grey. `0 PF L` = peak made today. |
| STATUS | furthest extreme from the cycle peak, divided by ADR(14) | Blue cell. Bright blue at 3x ADR or more. |
| REAL TIME | (price - peak) in the cycle direction, divided by ADR(14) | Blue cell. Bright blue at 3x ADR or more. |
| ADR PIPS | `adrPips` (rounded) | Plain cell. |
| DR | (high - low) / pip, 1 decimal | Red when above ADR(14). |
| 3x ADR LADDER | highest band touched today from `path` | Blue cell; gold when 3x ADR is touched. This column is our own addition for the 3x ADR tracker. |
| StopHunt | not shown | We do not track the Asian session box yet. |
| RSI | not shown | We do not track M15 RSI yet. |

### Android widget (BTMM Bot Status, version 1.1)

The bot widget uses the same dashboard look for the NSDQ demo bot:
pink `SYNC` cell (same place as MINIMIZE), gold title cell, state cell, gold column headers, blue symbol cell, deep blue mode cell, green LIVE, red for off / disabled / loss, amber for stale / loss streak, grey-blue for plain numbers.

| Widget cell | Bot data |
|---|---|
| SYMBOL | `NSDQ` |
| MODE | bot mode (for example `ARMED DEMO`) |
| TRADES | `tradesToday / maxTrades` |
| P&L | `pnlTodayUsd` |
| STREAK | `consecutiveLosses / maxLossStreak` |
| OPEN | `FLAT` or side + lots when a trade is open |
| SESSION | session phase (`WINDOW OPEN`, `BOX FORMING`, ...) |
| NEXT | next session change time |
| EVENT | short form of the last bot event |

## 6. Limits and cautions

- The G-Labs product is an MT4 indicator for analysis only. It does not place orders. Past behaviour does not guarantee future results. Not financial advice.
- StopHunt in the product needs the Asian session box (broker-time dependent). Our table leaves that column out until we build the box.
- RSI in the product is M15 RSI(14). Our tracker data has no M15 RSI yet, so the column is left out.
- Our PF H/L uses our own 3-day cycle rule (fresh 5-day extreme, 0.35x ADR close beyond it, EMA50(15m) filter, opposite peak needs Level III). It will not match the product's H1 EMA13/50 count exactly.
- Screenshots belong to G-Labs. Keep them local for reference only; do not republish them.
