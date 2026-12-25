# OHLC.io API notes (Free plan key, tested 2026-12-23 02:50 UTC)

The user added the secret `BTMM_LOGO` (Freebuff, Project settings -> Secrets).
It is an OHLC.io API key (`ohlc_...`, 37 chars). The key value is not written
in any file. All tests below are live calls with that key; nothing was changed
in the Worker or the apps.

## What it is

- Provider: OHLC.io (OHLC LLC, Arizona). REST API at `https://api.ohlc.io/v2`.
- Auth: `Authorization: Bearer <key>` (or `?api_key=` for tools that cannot
  set headers; do not put the key in URLs).
- Response shape: `{ "data": [...], "meta": { "as_of", "next_cursor", ... } }`.
  Prices are exact decimal strings. Dates are `YYYY-MM-DD` (exchange trading
  date); timestamps are UTC RFC 3339 with `Z`. Errors are RFC 7807 problem
  JSON with `code`, `detail`, `request_id`.

## The key's plan (from `GET /v2/usage`)

| Item | Limit | Live value |
| --- | --- | --- |
| Plan | Free ($0) | `plan: "free"` |
| Distinct symbols per UTC day | 100 | 8 used |
| Credits per UTC day | 25,000 (reset 00:00 UTC) | 195 used, 24,805 left |
| Requests per minute | 30 | |
| Concurrent requests | 2 | |
| MCP server calls per day | 10 | 0 used |
| History | 5 years (back to 2021-12-23) | 2021-12-22 -> 403 |
| Usage rights | Personal use only | |
| Cost of a request | `x-credits-cost`, `x-credits-remaining` headers | |

## What works with this key (tested live)

- `GET /v2/eod` daily bars for U.S. stocks and ETFs, any ticker
  (`XNAS:TSLA`, `XNYS:JNJ`, `XNAS:QQQ`, bare tickers `SPY,QQQ,DIA` all 200).
  Docs say Free is limited to AAPL, NVDA, JNJ, PEP, MSFT, QQQ, but live TSLA,
  SPY, DIA worked and each counted in `daily_symbols.used`, so the docs note
  looks out of date. Cost: 5 credits per symbol per request.
- History: 5 years of daily bars (AAPL 2021-12-23 -> 2026-12-22 is 1,257
  rows = 3 pages of 500). `limit` max 500 (501 -> 422 `invalid-limit`).
  Every cursor page costs 5 credits per symbol again (page 2 = 5 credits).
- `from` / `to` / `order=asc|desc` / `date` (single session) work.
- Batches: `symbols=A,B,C` in one call; cost = 5 x symbols (6 symbols = 30
  credits). Unresolved names come back in `meta.errors` (for example
  `XNYS:PEP` -> `symbol-not-resolved`; PEP is `XNAS:PEP`).
- `If-None-Match` with the previous `ETag` -> 304, costs 0 credits. Good for
  polling a daily request.
- `GET /v2/quotes` (5 credits per symbol): latest delayed quote
  (`last_price`, `timestamp`). At 02:51 UTC it returned the 20:59 UTC snapshot
  of the previous U.S. session (delayed at least 15 minutes, never real time).
- `GET /v2/snapshot` (5), `/v2/instruments?symbols=` (5), `/v2/calendar` (5),
  `/v2/exchanges` (5), `/v2/dividends` (5), `/v2/splits` (5),
  `/v2/earnings` (5), `/v2/ticker-types` (5), `/v2/market-status` (5),
  `/v2/financials/metrics` (50), `/v2/health` (0).
- ETF proxies for our index pairs: `SPY` (ARCX, S&P 500), `QQQ` (XNAS,
  Nasdaq 100), `DIA` (XNYS, Dow 30) return daily bars on this key.

## What does NOT work (403 / 404 with this key)

- FX pairs: `FOREX:GBP-USD` -> 403 `market-not-entitled` (Pro and up).
- Index levels: `INDEX:GSPC` -> 403 `market-not-entitled` (Pro and up).
- Crypto: `CRYPTO:BTC-USD` -> 403 `market-not-entitled` (Pro and up).
- Non-U.S. exchanges: `XLON:VOD` -> 403; `XETR:DAX` -> 404 (no such symbol).
- Intraday bars: `GET /v2/bars` -> 403 `capability-not-entitled` (Pro and up).
  On Free there are no 5m / 1h / 1m bars, so no Asia range (00:00-07:00 UTC)
  can be built from this key.
- Whole-market queries: `GET /v2/instruments` (no symbols), `GET /v2/eod`
  with only `date` -> 403 `whole-market-not-entitled`.
- News and indicators: 403 `capability-not-entitled` (Pro and up).
- History before 2021-12-23: 403 `history-not-entitled`.
- Nothing is real time: daily bars are end of day (the newest bar on
  2026-12-23 02:50 UTC was 2026-12-22), quotes are delayed 15+ minutes.

## Can it back up the BTMM watchlist?

No, not on the Free plan. Our 12 pairs are 6 GBP FX pairs, 3 index CFD
symbols (DAX, DOW, NSDQ), S&P 500, WTI crude and BTCUSD. This key covers only
U.S.-listed stocks and ETFs, daily bars, 5 years back. It cannot give FX or
crypto prices, index levels, WTI, intraday bars, the Asia range, or a live
forming daily candle.

What it can do for BTMM (research only):

1. Back up the S&P 500, Nasdaq 100 and Dow 30 daily candles with the U.S.
   ETFs SPY, QQQ and DIA (end-of-day only, 5 years of history). These are
   proxies in USD, not the index CFD prices, and they have no Asia session.
2. Add a small U.S. stock / ETF watchlist (up to 100 tickers a day) with 5
   years of daily bars for backtests and long-history checks.
3. Use quotes (delayed 15+ min) only as a last-resort check after the U.S.
   close, never as a live price.

If the user wants FX, indices, crypto, intraday bars and 15 years of history
from OHLC.io, that needs the Pro plan ($149/month); full history needs
Commercial ($899/month). Free and Developer are U.S. stocks only.

## Use in the Worker (not done yet)

The key is only in Freebuff Secrets as `BTMM_LOGO`. To use it from the Worker
it must be added as a Worker secret (for example `OHLC_API_KEY` via
`wrangler secret put`), then a read-only endpoint can call
`https://api.ohlc.io/v2/eod` with the header `Authorization: Bearer ...`.
No code was added in this task.

## Cost examples (Free plan)

- 1 symbol, 1 page (up to 500 daily bars): 5 credits.
- 1 symbol, 5 years (3 pages): 15 credits.
- 12 symbols, latest bar each (1 call): 60 credits.
- 12 symbols, 5 years (3 pages each): 180 credits.
- 100 distinct symbols/day cap is reached long before the 25,000-credit cap
  (100 symbols x 3 pages x 5 = 1,500 credits).

## Not checked

- Behaviour when the 100-symbol daily cap or the 30/min rate limit is hit
  (not tested to avoid using the user's daily allowance).
- MCP server, WebSocket, flat files, bulk exports (not on Free).
- Any paid-plan feature.
