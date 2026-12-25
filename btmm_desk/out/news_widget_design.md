# News Releases widget: short design (2026-12-23)

Approved by the user in chat: ShowMyTrades free calendar as the source; two
toggles only (impact and window).

## Intent

The user wants an Android home screen widget with the high-priority economic
releases (the news that moves price: CPI, payrolls, central bank decisions and
so on), with buttons to change what it shows. The user asked to fuel it with
the `BTMM_LOGO` secret. That key is an OHLC.io Free-plan key (US stocks and
ETFs, daily price bars); it returns HTTP 403 for news and indicators and has
no economic calendar. So the widget uses another source.

## Data source (tested live 2026-12-23 03:15 UTC, free, no key)

- **Pick: ShowMyTrades public calendar** -
  `GET https://showmytrades.com/api/public/calendar/v1?days=7&impact=high,medium&format=json`.
  9 currencies (USD, EUR, GBP, JPY, AUD, NZD, CAD, CHF, CNY), impact
  high/medium/low, UTC time, forecast, previous, actual, status
  (scheduled / moved / tentative). 7-day sample: 39 events. No key, no signup.
  Attribution not required (the page gives credit anyway).
- Not picked: FXMacroData free (USD only, no forecasts, values 15 min late,
  $50/month for all currencies); Forex Factory weekly feed (no actual values,
  HTTP 429 after repeated calls); Finance Calendar ($4.99/month).

Limits accepted: small site, unknown rate limits; the Worker fetches only
once per 10 minutes (144 calls a day) and keeps the last good copy. A source
outage shows STALE, not an empty widget.

## Worker (news_calendar.mjs, /api/news, /news)

- The 2-minute cron calls `refreshNews(env, st, now)`: fetch when there is no
  saved copy, the saved copy is older than 600 s, or the last try failed more
  than 120 s ago. Saved in `st.news` in the same KV state value (no extra KV
  writes). A failed fetch keeps the saved events and records `lastErr`.
- Events are trimmed: `t` (UTC seconds), `ccy`, `imp` (high | medium), `title`,
  `f` forecast, `p` previous, `a` actual, `s` status. Rows older than 1 hour
  before the fetch or more than 7 days + 1 hour ahead are dropped. Sorted by
  time. Cap 250 rows.
- `GET /api/news` -> `{ok, v:1, now, builtAt, fetchedAt, ageSec, stale,
  staleAfter, refreshSec, days, source:{name, page, attribution}, events,
  errors}`. `stale` when there is no copy or the copy is older than 1800 s.
  Events released more than 1 hour ago are left out of the reply.
- `GET /news` -> dark page in the look of `/bot`: state pill, filter buttons
  (HIGH / HIGH+MED, TODAY / 24H / WEEK), "next" line, table of the week with
  UTC day headers, forecast / previous / actual / status columns. Polls every
  60 s. Read only.

## Android: "News Releases" widget (4th widget in the BTMM 3x ADR app, v1.8)

- White card on the dark background (same as the Pair Chart card). Header:
  logo, `BTMM · NEWS`, state chip (LIVE / STALE / NO DATA / ERROR), pink
  `↻ SYNC`. Then the next line (`NEXT 13:30 UTC · 10h 15m · USD`, red text
  when the release is within 60 minutes), then two blue toggle cells, then
  the list of upcoming releases, then the footer
  (`Updated 03:30 UTC · ShowMyTrades · tap = /news`).
- Row: line 1 = time cell (UTC, `13:30`, or `Thu 13:30` on another day),
  currency cell, event title; line 2 = impact badge (`HIGH` red, `MED`
  amber) and `F 0.2% · P 0.3%` (forecast and previous; `moved` / `tentative`
  when the source says so).
- Toggles (one tap, saved per widget, short vibration, redraw at once):
  - `HIGH` <-> `HIGH+MED` (impact filter, default HIGH).
  - `TODAY` -> `24H` -> `WEEK` (window: rest of today UTC / next 24 h / next
    7 days).
- Only upcoming events (release time not yet passed) are listed; the
  countdown and the list refresh on every 30 s service tick. No currency
  filter, no released-results toggle (the user chose the simpler set).
- Number of rows comes from the widget height at the current scale
  (about 9 rows at 4x4 / 270x290 dp, up to 12). Rows are cleared with
  `removeAllViews` before they are added.
- Resize (v1.9): default 4x4 (270 x 290 dp), and it can be resized down to
  1x1 cell (`minResize` 40 x 40 dp). Below 162 x 174 dp (about 3x3) a mini
  card (`widget_news_mini.xml`) shows NEWS + state chip, currency + UTC time,
  `in 10h 02m`, the title when hDp >= 104 dp, and the two toggle cells
  (`HIGH` / `H+MED`, `TODAY` / `24H` / `WEEK`); tap opens `/news`.
- Tapping the list opens `/news` through `OpenActivity` (vibration, then the
  browser). `↻ SYNC` refreshes through the live service.
- Data: `Api.fetchNews` -> `NewsData.compact` saved in prefs; `NewsData`
  holds the pure filter, countdown and label logic (checked on a desktop JVM).
- State: LIVE when the phone fetch is <= 150 s old, `fetchedAt` is <= 1800 s
  old and the reply is not stale; else STALE. No payload -> NO DATA; bad
  reply -> ERROR.

## Not in this change

- Alerts / notifications before a release (ntfy is still rate limited; a
  later step through the phone client).
- Currency filter, released-results toggle, history.
- Any order placement. Research calendar only. Not financial advice.
