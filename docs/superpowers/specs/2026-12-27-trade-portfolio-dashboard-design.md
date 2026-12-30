# Trade Portfolio Dashboard (item 16): Option B calendar heatmap on a new `/portfolio` page

Date: 2026-12-27
Status: approved by the user (pick and open points answered 2026-12-27 05:04 UTC; "go" given 2026-12-27 ~05:15 UTC); built and live on the phone 2026-12-27 05:24 UTC (see "Built and live" at the end).
Preview: `shots/preview_trade_portfolio_options.png` (cell B), drawing only.
Product reference: Trade Portfolio Dashboard (MT4 utility, MQL5 market product 132081).

## Intent

The user picked **Option B — Calendar heatmap** from the three drawn layouts and
answered the open points:

- Layout: **B**. Closed P&L as a week-by-day calendar (columns Mon-Sun ET, rows
  the last 4 weeks, week total at right, tap a day for its trades), 3 tiles,
  open trades heatmap tiles, currency exposure bars, journal line.
- Place: **a new page** `/portfolio`. One new page file + one route. No server
  data change, no new KV key, no new E8 calls.
- Exposure rule: **yes, as drafted** (lots per currency from the pair name;
  XAU and BTC get own rows; indices count in USD).
- Menu: **web menu only** (Extra tools in the shared shell). No app change: the
  AI Desk DASHBOARDS panel in the app stays at its 7 hard-coded pages.

The page is read only: it sends no orders, no close buttons, no auto-close
pairs, no "D" outline (the E8 open-position feed has no entry price, so heat =
open P&L only). Days and weeks use Eastern Time (ET); a week is Monday to
Sunday ET.

## Data (no server change)

The page fetches two existing same-origin GET APIs every 15 s (and when the
tab becomes visible again):

1. `GET /api/trade-plan` (`alerts/trade_plan.mjs`, worker route) — the
   read-only E8 sync: `balance`, `equity`, `currency`, `linked`, `open[]`
   (`{ sym, side, lots, pnl }`), `openCount`, `openPnl`, `closed[]`
   (`{ id, at, sym, side, lots, pnl, result }`, newest first, max 200, from
   `acc.since`, 90-day order age), `stats`, `auto` (`lastAt`, `lastOk`,
   `lastErr`, `syncedAt`…), `accounts[]`, `activeAccountId`, `now`.
2. `GET /api/pattern/trades` (phone server) — the manual journal stats:
   `stats` (`total`, `open`, `win`, `loss`, `be`, `cancelled`, `closed`,
   `winRate` (0..1 or null), `avgR` (or null), `pips`, …).

If `/api/pattern/trades` fails (for example on the cloud worker host, which
has no pattern routes), only the journal card shows "Journal not loaded." The
rest of the page still works. The page is made for the phone
(`127.0.0.1:8787/portfolio`), like `/pattern` and `/desk`.

## Page layout (phone width 393 dp; wide screens use the same cards wider)

```
[toolbar: logo BTMMHACK | Menu]
Extra tool
Portfolio (i)
Closed P&L, open trades and currency exposure. Read only from your E8 account.
[What this means]
[chip: SIM-MXVC10Y1F1FC  ACTIVE]                 Synced 2 min ago (rose dot)

[ Balance        ] [ OPEN P&L   ] [ THIS WEEK  ]
[ $199,125       ] [ +$24       ] [ +$119      ]
[ Equity $199,125] [ 4 open      ] [ 12 trades  ]

Closed P&L calendar (i)                     in $ · E8 closed orders
Last 4 weeks · Mon-Sun ET · whole dollars
         MON   TUE   WED   THU   FRI   SAT   SUN    WEEK
30 Nov    +15   -31    +4    -9   +11    ·     ·    -$10
7 Dec     +13   -10   +41   -28   +34    ·     ·     +$50
14 Dec    -18   +37   -42   +15   +63    ·     ·     +$55
21 Dec    +27   +39   -46   +51   +48    ·     ·    +$119     <- this week (rose)
Green = plus · red = minus · tap a day for its trades
(tap a day: list of that day's closed trades appears under the grid)

Open trades heatmap (i)                              4 open · +$24
[ XAUUSD        BUY ]  [ GBPUSD       SELL ]
[ 0.20 lots   +$36.40] [ 0.30 lots  -$18.60]
[ NSDQ          SELL ] [ EURUSD        BUY ]
[ 0.10 lots   +$12.80] [ 0.40 lots   -$6.20]

Currency exposure (i)                          long ■   short ■
USD   <---- short bar ----|                      -0.40
EUR                       |---- long bar ---->   +0.40
GBP   <-- short bar ------|                      -0.30
XAU                       |-- long bar -->       +0.20
Open trades only. Lots, from the pair name.

Trade journal (i)                              Open /pattern >
12 trades · 7 W / 5 L · win 58% · avg R +0.42
Manual log on /pattern.

Read only. No orders. Not financial advice.
Data: E8 sync + /pattern journal.
```

Visual rules follow the shared theme (`alerts/ui_theme.mjs`): `body` background
`#0D0B18`, card `#18142B`, line `#2C2547`; per-page accent for `portfolio`:
`--a1:#F59E0B` (amber) -> `--a2:#FB7185` (rose), `--as:rgba(251,113,133,.14)`.
Good `#34D399`, bad `#F43F5E`, long bar green `#34D399`, short bar blue
`#60A5FA`.

### Page head + account row

- Shell: `shellTop("portfolio")`, `stepChip("portfolio")` renders the
  existing "Extra tool" chip, `<h1>Portfolio</h1>`, sub line "Closed P&L, open
  trades and currency exposure. Read only from your E8 account.", `helpBtn("what")`.
- `<title>BTMMHACK - Portfolio</title>`.
- Account chip row: active account `name` + `status` pill (green for ACTIVE;
  gray for anything else), else "No account linked yet". Right side: sync
  state from `auto` — `Synced N min ago` (relative to `V.now` vs `auto.lastAt`:
  "just now" under 60 s, N min, N h, else the ET date) with a rose dot, or
  `Sync failed: <lastErr>` in red when `auto.lastErr` is set, or "Not synced
  yet" before the first sync.

### Tiles (3, one row)

A compact 3-column grid (`.tiles.pt3`, own CSS that beats the 4-column wide
rule): label 8.8 px uppercase, value 17 px bold, sub 9.2 px.

1. **Balance** — `money(balance, currency)` whole dollars with thousands
   commas and the currency sign (`$`, `€`, `£`, else `CODE `). Sub: `Equity ` +
   `money(equity, currency)`. No link: value `—`, sub "No account linked yet".
2. **Open P&L** — signed whole dollars from `openPnl` (`+$24`, `-$7`, `$0`),
   green plus / red minus / dim zero. Sub: `openCount + " open"`.
3. **This week** — signed whole dollars: net P&L of `closed` orders whose ET
   close day is in the current ET week (Monday 00:00 ET to now). Green / red /
   dim. Sub: `N + " trades"` (count in this ET week).

### Closed P&L calendar card

- Title "Closed P&L calendar" + `infoBtn("cal")`; right caption
  `in $ · E8 closed orders`. Sub line: `Last 4 weeks · Mon-Sun ET · whole
  dollars`.
- Grid: header row with blank week column, `MON TUE WED THU FRI SAT SUN`, and
  `WEEK` right. Four week rows: the Monday date labels (`30 Nov`, `7 Dec`,
  `14 Dec`, `21 Dec`) for the 4 ET weeks ending with the current ET week (the
  current week is the last row, its label in rose).
- Each day is a `<button class="cd" data-day="YYYY-MM-DD">`. Text = signed
  whole dollars of the day's net closed P&L: `+47`, `-31`, `·` when no closed
  trade that day. Zero-trade days are disabled. Day net from ±1000 shows the
  short `k` form (`+1.2k`); the `title` attribute carries the exact amount
  (`+$1,234.56`). Week total column = signed whole dollars with `$`
  (`+$119`, `-$10`, `$0`), coloured.
- Heat colours (deeper = bigger |net| in $): under 20, 20 to under 40, 40
to under 100, 100 and up; green for plus, red for minus; no-trade cell =
  `--card2` with a dim `·`.

  | level | plus bg / text | minus bg / text |
  |---|---|---|
  | h1 (< 20) | `#0F2A24` / `#6ED2B4` | `#2E111E` / `#F096A8` |
  | h2 (20–40) | `#0F342A` / `#78E1BE` | `#3C1324` / `#FAA0B2` |
  | h3 (40–100) | `#104836` / `#96F0CD` | `#52162A` / `#FFB4C3` |
  | h4 (>= 100) | `#105C42` / `#BEFFE2` | `#681A30` / `#FFC8D4` |

- Tap a day: the day button gets an `on` outline and `#dayList` opens under the
  note. Header `Thu 24 Dec · 2 trades · +$51`; rows newest first: close time
  ET `HH:MM`, symbol, side badge (BUY / SELL, like the existing pages), lots
  (2 dp), P&L signed whole dollars coloured. Tap the same day again closes the
  list; tap another day switches. The list is rebuilt on each refresh if its
  day still has closed trades.
- Note: `Green = plus · red = minus · tap a day for its trades`. With no
  closed orders in the 4 weeks the grid stays (all `·`, week totals `$0`) and
  the note reads `No closed trades yet. Closed E8 orders show here on their
  own.`

### Open trades heatmap card

- Title "Open trades heatmap" + `infoBtn("open")`; right caption
  `N open · +$P` (signed whole dollars of `openPnl`).
- Grid of tiles: 2 columns on phones, 4 columns at >= 720 px. One tile per
  open position: symbol (bold), side badge, `0.20 lots` (2 dp), open P&L chip
  `+$36.40` / `-$18.60` (signed, cents, green / red; zero neutral). Tile
  background green-tinted (`#10342C`, line `#1E6450`) for plus, red-tinted
  (`#381425`, line `#6E203A`) for minus, neutral card for zero. Not clickable.
- No open positions: `No open trades now.`

### Currency exposure card

- Title "Currency exposure" + `infoBtn("expo")`; right legend `long` (green
  square) and `short` (blue square).
- Rows from the open positions only (lots from the symbol, signed: plus = long
  for that currency, minus = short):

  1. Symbol starts with a metal or crypto code `XAU`, `XAG`, `XPT`, `XPD`,
     `BTC`, `ETH`: that code gets its own row with +lots (BUY) or -lots
     (SELL). If the rest of the symbol is a known currency code
     (`XAUUSD`, `BTCUSD`), that currency gets the opposite lots.
  2. Else a 6-letter symbol whose first 3 and last 3 letters are both known
     currency codes (`EURUSD`, `GBPJPY`): base gets +lots (BUY) / -lots
     (SELL), quote gets the opposite.
  3. Else (indices and anything unknown: `NSDQ`, `SP`, `DOW`, `DAX`, …):
     counted in `USD`: +lots (BUY) / -lots (SELL).

  Known currency codes: USD, EUR, GBP, JPY, CHF, CAD, AUD, NZD, CNH, MXN,
  ZAR, TRY, SEK, NOK, PLN, HUF, CZK, SGD, HKD. Zero-net rows are dropped.
  Rows sort by |lots| descending, then name.
  Worked example (the drawn open trades): XAUUSD BUY 0.20 -> XAU +0.20, USD
  -0.20; GBPUSD SELL 0.30 -> GBP -0.30, USD +0.30; NSDQ SELL 0.10 -> USD
  -0.10; EURUSD BUY 0.40 -> EUR +0.40, USD -0.40. Result: USD -0.40, EUR
  +0.40, GBP -0.30, XAU +0.20.
- Row: name (bold 11.5 px), track with a centre line and a bar scaled to the
  largest |lots|: long = green bar right of centre, short = blue bar left;
  value at right `+0.40` / `-0.40` (2 dp, green / blue).
- Caption: `Open trades only. Lots, from the pair name.` No open positions:
  `No open trades now.`

### Trade journal card

- Title "Trade journal" + `infoBtn("journal")`; link `Open /pattern` with a
  chevron (`href="/pattern"`).
- Line from `/api/pattern/trades` `stats`: `12 trades · 7 W / 5 L · win 58% ·
  avg R +0.42`. Parts drop out when null: no win rate without wins+losses, no
  avg R without graded R (OPEN-only or empty journal). Empty journal: `No
  journal trades yet.` Journal request failed: `Journal not loaded.`
- Caption: `Manual log on /pattern.`

### Foot + help

- Foot: `Read only. No orders. Not financial advice.` and `Data: E8 sync +
  /pattern journal.`
- `helpBtn("what")` -> `infoPanel("what", "What this means", …)` with short
  bullets: calendar (ET, Mon-Sun weeks, whole dollars, green plus / red
  minus, tap a day), open trades heatmap (open P&L only; the feed has no entry
  price), currency exposure (lots from the pair name; metals and crypto own
  rows; indices in USD; open trades only), journal (manual /pattern log),
  data (existing read-only E8 sync, no new E8 calls, no orders, no close
  buttons). Section panels `cal`, `open`, `expo`, `journal` for the card info
  icons.

### Errors and refresh

- `/api/trade-plan` request fails: banner at the top `Cannot load the
  portfolio: <error>`; the last good data stays on screen; the banner clears on
  the next good load.
- `linked: false`: tiles show `—`, `$0`, `$0`; account chip "No account linked
  yet"; calendar all `·` with the empty note; cards show their empty lines.
- Reload every 15 s; keep the selected day open across reloads when it still
  has trades. Browser `visibilitychange` -> visible triggers a load.

## ET date helpers (page script)

- ET day key `YYYY-MM-DD` from a Unix second: `Intl.DateTimeFormat("en-CA",
  { timeZone: "America/New_York", year: "numeric", month: "2-digit",
  day: "2-digit" })` (formatToParts).
- ET weekday of a day key: `Date.UTC(y, m-1, d)` -> `getUTCDay()` (0 = Sun).
  Week start (Monday) = day key minus `(wd + 6) % 7` days. All key arithmetic
  in UTC on the key date, so DST changes do not move a day.
- Calendar rows: current ET week's Monday and the 3 Mondays before it; each
  row's 7 cells = Monday + 0..6 days. Day label = `d Mmm` (UTC date made from
  the key, `en-GB` short month); day-detail header = `Www d Mmm`.
- Closed `at` is the E8 close time (Unix seconds, UTC in the JSON). ET day
  bucketing with the helpers above.

## Files

1. **New `alerts/portfolio_page.mjs`** — exports `PORTFOLIO_PAGE_HTML`: page
   HTML/CSS/JS only (like `pattern_page.mjs`), built on `ui_theme.mjs`
   (`THEME_CSS`, `shellTop`, `SHELL_JS`, `stepChip`, `helpBtn`, `infoBtn`,
   `infoPanel`). No data, no API code, no server logic.
2. **`alerts/worker.mjs`** — import `PORTFOLIO_PAGE_HTML` and add the route
   `if (url.pathname === "/portfolio" || url.pathname === "/portfolio.html")`
   -> HTML, `cache-control: no-store` (next to the `/trade-plan` route).
   The phone server passes unknown paths to `worker.fetch`, so `/portfolio`
   works on the phone without a `phone_server.mjs` change.
3. **`alerts/ui_theme.mjs`** —
   - `EXTRAS` gains `{ id: "portfolio", href: "/portfolio", name: "Portfolio",
     icon: "pie" }` (after `desk`), so it shows in the sidebar / phone menu
     under "Extra tools" on every page.
   - `ICON_PATHS.pie`: a simple pie-chart SVG path.
   - `THEME_CSS`: `body[data-page="portfolio"] { --a1:#F59E0B;
     --a2:#FB7185; --as:rgba(251,113,133,.14); }`.
   - Header comment lists `/portfolio`.
4. **New `alerts/portfolio-test.mjs`** — local tests (below), no network.
5. Docs after deploy: `alerts/README.md`, `README.md`, `btmm_desk/README.md`,
   `termux-link/README.md`, `termux-link/STATUS.txt`, `TODO.md` (item 16
   status), and the status line of this file.

No change to `alerts/trade_plan.mjs`, `alerts/pattern_agent.mjs`,
`alerts/pattern_page.mjs`, `alerts/phone_server.mjs`, KV keys or the app.

## Tests (`node alerts/portfolio-test.mjs`)

Uses a temp KV and `worker.fetch` like `trade-plan-test.mjs`, and runs the
page script in a fake DOM with fake `fetch` like `tracker-test.mjs`.

1. Route: `GET /portfolio` -> 200, `text/html`, has `BTMMHACK`, `Portfolio`,
   `/api/trade-plan`, `/api/pattern/trades`, `Not financial advice.`; every
   inline `<script>` parses with `new Function`; no `${` leak; `data-page=
   "portfolio"`, `id="sidenav"`, `id="navBtn"`, `--a1:#F59E0B`,
   `--a2:#FB7185`, `What this means`; ids `tiles`, `calGrid`, `dayList`,
   `openGrid`, `expoRows`, `journalLine`, `banner`.
2. Menu: `EXTRAS` has portfolio (id, href, name, icon) and `PAGES` = 6 steps +
   3 extras; page HTML (e.g. `/trade-plan` or `/`) has `href="/portfolio"` and
   `>Portfolio<`; `ICON_PATHS.pie` exists in the shell SVG.
3. Page script with fixture data (the example numbers of the mockup: 34 closed
   trades over 4 ET weeks, 4 open trades, 12 journal trades 7 W / 5 L, now =
   2026-12-27 12:00 ET):
   - tiles: Balance `$199,125` with sub `Equity $199,125`; Open P&L `+$24`,
     `4 open`; This week `+$119`, `12 trades`.
   - calendar: 4 week rows with labels `30 Nov`, `7 Dec`, `14 Dec`, `21 Dec`;
     28 day buttons; sample cells `+15`, `-31`, `+48`, empty `·` disabled;
     week totals `-$10`, `+$50`, `+$55`, `+$119`; current week label marked.
   - ET week boundary: an order at 2026-12-21T04:30Z (Sun 20 Dec 23:30 ET)
     lands in the `14 Dec` week; one at 2026-12-21T05:30Z (Mon 21 Dec 00:30
     ET) lands in the `21 Dec` week. Day totals add up per ET day.
   - day tap: clicking `Thu 24` shows its 3 trades newest first with ET time,
     symbol, side, lots, P&L and header `2 trades`; clicking again closes;
     a zero day button is disabled.
   - open tiles: 4 tiles with symbol, side, lots and P&L (`+$36.40`,
     `-$18.60`, `+$12.80`, `-$6.20`); no open trades -> `No open trades now.`
   - exposure: rows EUR `+0.40`, USD `-0.40`, GBP `-0.30`, XAU `+0.20`
     (sorted by |lots| then name); extra rule cases: `BTCUSD BUY 0.05` -> BTC
     +0.05 / USD -0.05; `NSDQ SELL 0.10` -> USD -0.10; `US500 BUY 0.25` -> USD
     +0.25; `EURUSD SELL` and `EURUSD BUY` of the same size cancel to no row.
   - journal line `12 trades · 7 W / 5 L · win 58% · avg R +0.42` + link
     `href="/pattern"`; empty stats -> `No journal trades yet.`; rejected
     journal fetch -> `Journal not loaded.` and the rest still renders.
   - empty trade-plan (`linked:false`, balance null, no open, no closed):
     `—`, `$0`, `$0`, all `·`, empty notes, no errors.
   - trade-plan fetch rejects -> banner `Cannot load the portfolio: …`; last
     good data stays; good load clears the banner.
   - refresh: 15 s timer calls both APIs again; the open day list stays open
     when the day still has trades.
4. Existing tests: `trade-plan-test.mjs`, `phone-server-test.mjs`,
   `pattern-test.mjs`, `desk-test.mjs` pass; `test-e2e.mjs` keeps only its 2
   known pre-existing failures.

## Build, deploy, checks

1. Write `portfolio_page.mjs`, route + theme change, tests; run checks above
   and `node --check` on changed files.
2. Local preview with fixture data (stub server on the VM, not the phone):
   screenshot the page at 393 px (phone width) and wide (~1100 px) into
   `shots/preview_portfolio_page_*.png`; view and fix layout faults.
3. Phone deploy: back up `worker.mjs` and `ui_theme.mjs` on the phone
   (`.bak-portfolio`), upload `portfolio_page.mjs` (new), `worker.mjs`,
   `ui_theme.mjs`; sha256 match; `sv restart btmmhack-server`; check
   `GET /portfolio` -> 200 and HTML has `data-page="portfolio"`,
   `href="/portfolio"`, `--a2:#FB7185`; check `/api/trade-plan` and
   `/api/pattern/trades` still answer; check the server log for errors.
4. Live phone data today (2026-12-27 04:20 UTC read): balance and equity
   $199,125, 0 open, 0 closed, 0 journal -> the phone shows the empty states.
   The populated layout is checked only in the local preview.
5. The page in the phone's browser (menu entry, taps, day list) cannot be seen
   from Termux: report it as not viewed.
6. Docs: update the 6 files; mark this spec built/live with the time.

## Built and live (2026-12-27 05:24 UTC)

User "go" ~05:15 UTC. Built and live on the phone 2026-12-27 05:24 UTC.

- New `alerts/portfolio_page.mjs` (sha256 `59a1b4bd…f2482c`, 534 lines):
  `PORTFOLIO_PAGE_HTML`; 3 compact tiles, closed P&L calendar (4 ET weeks,
  tap a day), open trades heatmap tiles (2 columns on phones, 4 at >= 720
  px), currency exposure bars, journal line + `/pattern` link, account chip +
  sync text, load-error banner, info panels (what, cal, open, expo, journal).
  Two GET fetches (`/api/trade-plan`, `/api/pattern/trades`) every 15 s; no
  POST, no orders, no new server data.
- `alerts/worker.mjs` (sha256 `e72fb168…0892a8`): `PORTFOLIO_PAGE_HTML` import
  + route `/portfolio` / `/portfolio.html` next to `/trade-plan`.
- `alerts/ui_theme.mjs` (sha256 `cb48b1e2…4f7b33`): `EXTRAS` Portfolio entry
  (`icon: "pie"`), `pie` SVG path, `body[data-page="portfolio"]` accent
  `--a1:#F59E0B; --a2:#FB7185; --as:rgba(251,113,133,.14)`.
- New `alerts/portfolio-test.mjs` (324 lines): 69 PASS 0 FAIL (page markup,
  menu, route, script parse, tiles, calendar + heat levels, ET week boundary
  incl. summer DST, day tap open/close/disabled, open tiles, exposure rules,
  journal variants, empty states, errors, sync text, EUR currency, refresh
  keep-open). `trade-plan-test`, `phone-server-test`, `pattern-test`,
  `desk-test`, `tracker-test`, `box-test`, `kill-switch-test`, `news-test`
  pass. `test-e2e.mjs` has 18 failures, the same list with the edits removed
  in a copy (real-clock chart / alert / selection checks and the page
  script-block count; all pre-existing).
- Local preview (temp stub on port 3000, example data; not in the repo):
  browser check at 393 px, 360 px and 1280 px -> no horizontal overflow,
  console empty, day tap opens and closes the list, wide menu shows Extra
  tools -> Portfolio (active), open grid 4 columns. Shots:
  `shots/preview_portfolio_page_phone.png`,
  `shots/preview_portfolio_page_day.png`,
  `shots/preview_portfolio_page_360.png`,
  `shots/preview_portfolio_page_wide.png`. Live snapshot 05:25 UTC:
  `shots/preview_portfolio_page_live_empty.png` (tiles $199,125 / $0 /
  $0, 4 empty weeks, empty lines, "Synced 7 min ago").
- Phone 05:20-05:25 UTC: backups `worker.mjs.bak-portfolio` (old sha
  `9592b8f6…e45ad59`) and `ui_theme.mjs.bak-portfolio` (old sha
  `4ca90c1d…39d1f2e`); uploaded `portfolio_page.mjs` (new), `worker.mjs`,
  `ui_theme.mjs`; all sha256 match local; `node --check` OK;
  `SVDIR=$PREFIX/var/service sv restart btmmhack-server` (pid 4746, 00:24:54
  ET = 05:24:54 UTC); log "listening on http://0.0.0.0:8787 (worker code
  v2.2)"; `/health` ok v2.2; `GET /portfolio` 200, sha256 `bc88008c…e42ed`
  matches the local page (54,183 B); `/` and `/trade-plan` have the
  `href="/portfolio"` menu link; `/api/trade-plan` ok (SIM-MXVC10Y1F1FC
  ACTIVE, balance $199,124.78, 0 open, 0 closed); `/api/pattern/trades` ok
  (0 trades).
- Not seen: the page in the phone's own browser (open Menu -> Portfolio on
  the phone, or 127.0.0.1:8787/portfolio). Not financial advice.

## Out of scope

- App change (the AI Desk DASHBOARDS panel stays 7 pages), widget.
- Close buttons, cancel, auto-close pairs, "D" outline (no trade API; no entry
  price in the open feed).
- Server data changes, new KV keys, new E8 calls, order history beyond the
  existing sync window (200 orders, 90 days, since the account link).
- Tabs (Option C), day + week bar charts (Option A), a win-rate tile, ranges
  other than the last 4 ET weeks, CSV export, sound.

Not financial advice.
