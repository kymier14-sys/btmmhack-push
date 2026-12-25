# Trade Plan widget + automatic E8 trade log — design

Date: 2026-12-23
Status: approved by the user ("Yes, build it") and built + deployed 2026-12-23 23:26 UTC (app v3.6, versionCode 27; live E8 shapes confirmed 23:24 UTC: accounts rows use `accountId` + `accountNumber`, orders carry `realizedPnl`, `amount` and `matchedAt`, SETTLED list is empty, closed trades are FILLED orders with a non-zero `realizedPnl`; server + page live, APK copied to the phone, widget add + taps not yet seen on the phone screen)

## Intent

The user has a spreadsheet, `TradePlan.xlsx` (attached in this chat), with a
"PROP FUNDING TRADE PLAN" section. They want that plan as a new home screen
widget ("Trade Plan") in the BTMM widget app, tied to their E8 Markets demo
or prop account so that the plan reflects real trades by itself:

- when they place a trade, it shows up;
- when a trade closes (win or loss), the plan and its history update by
  themselves, with no manual logging;
- a few parameters can be changed from the widget itself.

The user's words: "turn that into a fully functional widget ... import the
prop fund trading plan that's within the spreadsheet ... an agent managing
the widget because it's going to be tied to my demo account or any other
account that are open within a prop firm ... when I place trades or lose
something the spreadsheet automatically reflects that data and then that's
about it ... you should be able to change certain parameters on the widget
itself."

## What the spreadsheet holds (read 2026-12-23)

`TradePlan.xlsx` has two sheets ("11" and "Copy"); each sheet shows one
"4pp" ladder (186 trades from $5) and two plan blocks side by side.

- **PROP FUNDING TRADE PLAN** (sheet "11"), three deposit blocks:
  - **$500,000**: 17 steps, +0.5% per step, TP 50 / 375 / 250 pips (labelled
    Forex / Index / N/A), 1 MONTH at step 8, 2 MONTH at step 17.
  - $40,000: 17 steps, +20% per step, TP 50 / 100 / 1500 pips.
  - $100,000: 17 steps, +0.1555% per step, TP 500 / 1000 / 1500 pips.
- **TRADE•LOCKER•CONQUEST•PLAN** (sheet "11"): $4M, $40k, $100k accounts.
- **SIMPLIFIED BTMM TRADE PLAN #1–#8** (sheet "Copy"): #1 $5k, #2 $50k,
  #3 $1M filled; #4–#8 are empty.

Each $500,000 step row gives: the balance after the step, the profit for that
step, and the lot size for each of the 3 TP distances. The lot formula the
sheet uses is `lots = profit / (10 x TP pips)` (step 1: 2500 / 500 = 5,
2500 / 3750 = 0.6667, 2500 / 2500 = 1.0). Balance[n] = 500,000 x 1.005^n.

## Decisions taken with the user (2026-12-23)

- Plan imported: **PROP FUNDING $500,000 only** (the 4pp ladder, the
  TRADE•LOCKER•CONQUEST•PLAN blocks and the Simplified plans stay out).
- Log: **full trade log with history**: each closed trade kept: date,
  symbol, side, lots, result, amount, shown on the web page and partly on
  the widget. (No step column: the log is rebuilt from E8 order history,
  which has no plan step, so the log holds the real account facts only.)
- Build approach **C + live sync**: the phone server holds the plan, the
  synced account data and the log; the web page shows the full history; the
  widget is display first and opens the web page when tapped. An automatic
  job on the phone server (the "agent") syncs the account from the E8 API.
- Step logic: **balance decides the step; ladder scaled to the account**.
  The log fills itself from the account's closed trades (real P&L, WIN/LOSS).
  The current step is the first ladder target above the real account
  balance. The ladder keeps +0.5% per step for 17 steps and starts from the
  linked account's balance at link time (for a $500,000 account this gives
  the exact sheet numbers; for a smaller account the same ladder scales, lots
  included).
- Widget controls (chosen by the user): account switcher, take-profit pips,
  reset log, sync now. Starting balance is not a widget control: the ladder
  starts at the account balance when linked, and Reset re-bases it to the
  current balance.
- TP pips are one global setting (`state.tps`, default 50 / 375 / 250) used
  for the lot columns of every account's ladder; changing them works even
  before an account is linked.
- First sync with no account selected: the sync still runs, lists the
  accounts, and auto-links the first ACTIVE account (a `SIM-*` demo account
  first when present): `base` = its balance, `since` = now. The user can
  switch accounts on the widget or the page at any time.
- When the user was asked about losses before the sync idea came up, they
  said the account should drive it. So a LOSS is a closed trade with P&L < 0
  from the account; no manual WIN/LOSS buttons and no reset-to-step-1 rule.

## Goals

1. `alerts/trade_plan.mjs` (new): the imported plan, ladder maths, the E8
   sync ("agent"), state helpers, view builder and the `/trade-plan` page.
2. Phone server sync job: runs from the phone server ticker every 10 minutes
   and on demand; reads the E8 account, open positions and closed orders;
   stores a snapshot and the auto log in KV key `tradePlan`.
3. Routes: `GET /api/trade-plan`, `POST /api/trade-plan/sync`,
   `POST /api/trade-plan/settings`, `POST /api/trade-plan/reset`,
   `GET /trade-plan` (page), link from the main page.
4. Android app v3.6 (versionCode 27): new 5th widget "Trade Plan"
   (`TradePlanWidgetProvider`, `widget_trade_plan.xml`,
   `trade_plan_widget_info.xml`, receiver in the manifest), `TradePlan.java`
   model, `Api` fetch + POST helpers, refresh from the 30 s service tick and
   the provider's own Refresh button, help text entry.
5. Tests: new `alerts/trade-plan-test.mjs` (plan maths against the sheet,
   sync with a fake E8 caller, log rules, routes, page smoke); small
   `phone-server-test.mjs` additions (tick cadence, `stateSummary`).

## Non-goals

- No orders, no cancel, no close: the sync uses read-only E8 tools only.
- No AI model. The E8 API returns exact numbers; the sync is plain code.
- No manual trade entry buttons on the widget (the user chose the
  account-driven log). The web page also has no manual trade entry.
- No other plans from the sheet; no changes to the existing four widgets.
- No Cloudflare deploy: the live server is the phone server. The Worker
  `fetch` gets the routes because the phone server runs `worker.fetch`.

## Constraints and facts

- E8 API = MCP endpoint `https://trade.e8markets.com/api/mcp`, JSON-RPC
  `tools/call`, `Authorization: Bearer E8_API_KEY` (existing `e8Call` in
  `worker.mjs`; reuse it, export it, or pass it in as a parameter).
- E8 tools that exist (docs, 2026-12-23): `e8_accounts_list`,
  `e8_account_info(accountId)`, `e8_positions_list(accountId)`,
  `e8_orders_list(accountId, status?, symbol?, page?, pageSize?)`,
  `e8_order_get`, `e8_account_limits(accountId)`, analytics/dashboards,
  execution tools. **There is no "trade history" (closed round-trip) tool.**
  Closed trades have to come from order history: `e8_orders_list` with one
  status per call (the E8 trade-journal recipe uses FILLED, then SETTLED;
  newest first; pageSize max 100). The Trade History tab in the terminal has
  closed round-trips (symbol, side, size, gross/net PnL, opened, closed);
  order history has every order event with PnL, status, created/closed time.
- Exact payload field names of `e8_accounts_list`, `e8_account_info`,
  `e8_positions_list`, `e8_orders_list` are **not yet verified live** (the
  phone was offline when this design was written). The live verification is
  the first build step (see Open items).
- `accountId` rule (E8 docs): always pass `accountId`; without it
  `e8_account_info` / `e8_positions_list` fail with 2+ active accounts and
  `e8_orders_list` mixes all accounts.
- E8 call budget: the daily call budget is shared with the alerts/chart
  ticks. The trade plan sync must stay small: about 4 calls per sync, one
  sync per 10 minutes = ~580 calls/day, plus on-demand syncs. The widget and
  page never call E8; they read the KV snapshot.
- Phone server: `phone_server.mjs` runs `worker.scheduled` every 2 min under
  `withStateLock`, then `maybeAsiaReport` and `maybeAsiaGrade`; the trade
  plan sync is added in the same place (after the Asia steps), and the POST
  routes go through `worker.fetch` under the same state lock.
- Widget auth pattern: local requests carry `x-btmm-local: 1` (set by
  `phone_server.mjs` for loopback only); the page edit key is `x-ui-key`.
  The trade-plan POST routes accept either, like `POST /api/widget-pairs`.
- The phone browser opening `http://127.0.0.1:8787/trade-plan` is loopback,
  so the page buttons work there without a key. From the tailnet the page is
  read-only unless opened with `?key=<UI_KEY>` (the page sends `x-ui-key`
  from the URL like the main page).

## Approaches considered

- **A — server log + WIN/LOSS/UNDO buttons on the widget + web history.**
  Rejected by the user: logging by hand is not what they want; the account
  should drive it.
- **B — app only (plan and log inside the Android app).** Rejected: no web
  history, no server-side E8 sync, and the log would live only on the phone.
- **C — server holds the plan and the log; web page shows the history;
  widget is display first and opens the page.** Chosen by the user, extended
  with (1) an automatic E8 sync job on the phone server and (2) a few
  on-widget controls (account, TP pips, Reset, Sync now).

## Server design

### Module `alerts/trade_plan.mjs`

Constants:

```
TRADE_PLAN_KEY = "tradePlan"
PLAN = { id: "prop500k", title: "PROP FUNDING", sub: "$500K", source: "TradePlan.xlsx",
         start: 500000, stepPct: 0.005, steps: 17, monthStep: 8, month2Step: 17,
         tp: [50, 375, 250], tpLabels: ["Forex", "Index", "N/A"] }
TP_PRESETS = [[50, 375, 250], [50, 100, 500], [50, 100, 1500], [500, 1000, 1500]]
SYNC_EVERY_SEC = 600
SYNC_MIN_GAP_SEC = 20
CLOSED_MAX = 200
ORDERS_PAGE_SIZE = 100
ORDERS_MAX_PAGES = 3
```

Ladder maths (pure functions):

- `ladder(base, tps)` → `[{ n, target, profit, lots: [l1, l2, l3], month }]`,
  `target = base * 1.005^n`, `profit = target - prev`, `lots[i] = profit / (10 * tps[i])`,
  `month = n === 8 ? "1 MONTH" : n === 17 ? "2 MONTH" : null`.
  Rounding only for display (money 2 dp, lots 4 significant dp as the sheet
  shows: 5.050125, 0.67335 ...); keep full precision in the JSON.
- `stepOf(ladder, balance)`: the smallest `n` with `balance < ladder[n-1].target`;
  `null` when `balance >= ladder[16].target` (plan complete).
- `stats(closed)`: wins (pnl > 0), losses (pnl < 0), flats (pnl = 0), net
  (sum of pnl), count.

Sync: `syncTradePlan(env, now, e8Call, opts)`:

1. If no `env.E8_API_KEY` → record `auto.lastErr = "no E8 key"`, keep state.
2. Accounts: if `state.accounts` is missing or older than 24 h, call
   `e8_accounts_list` and store normalised accounts
   `{ id, name, type, status, currency }`. Pick the default active account if
   none is set: first account with `status === "ACTIVE"` (prefer a `SIM-*`
   demo account when present).
3. Link: if the active account has no per-account entry, create it with
   `base = balance` (from step 4), `since = now`.
4. Account snapshot: `e8_account_info(accountId)` →
   `{ balance, equity, currency, marginUsed, freeMargin }` (parse
   defensively across likely field names / nested `account`).
5. Open positions: `e8_positions_list(accountId)` → list of
   `{ sym, side, lots, pnl }`; `openPnl` = sum; `openCount`.
6. Closed orders: for status in `["FILLED", "SETTLED"]`, page 1..3
   (newest first, `pageSize: 100`), stop when a page is shorter than 100, a
   page has no new ids, or the oldest `closedAt`/time on the page is older
   than `since` or older than 90 days. Dedupe by order id. Keep only closed
   orders (have a close time and a finite `pnl`) → `closed` entry
   `{ id, at, sym, side, lots, pnl, result: pnl > 0 ? "WIN" : pnl < 0 ? "LOSS" : "FLAT" }`.
   Filter `at >= since`; sort newest first; cap at `CLOSED_MAX`.
   (If the live payload shows that only one status carries closed orders,
   only that status is queried.)
7. Save: `state.perAccount[id].snap`, `.closed`, `.syncAt`, `.syncOk`,
   `.syncErr`, `state.auto = { lastAt, lastOk, lastErr, lastMs }`,
   `state.updatedAt = now`. One KV write per sync.
8. Errors: a failed E8 call sets `syncErr` and keeps the last good snapshot
   and log; never throws into the tick.

Cadence (in `phone_server.mjs` ticker, after the Asia steps):
`maybeTradePlan(now)` runs `syncTradePlan` when `now - auto.lastAt >=
SYNC_EVERY_SEC` (or never synced), even when no account is set yet (that is
how the first account is discovered and linked). Errors are logged as one
line (`trade plan sync ...`). It uses the same `withStateLock` as the tick.

State shape (KV key `tradePlan`, v1):

```
{ v: 1, activeAccountId, accounts: [...], accountsAt, tps: [50, 375, 250],
  auto: {...},
  perAccount: { "<id>": { id, name, base, since,
    snap: { at, balance, equity, currency, marginUsed, freeMargin,
            open: [{ sym, side, lots, pnl }], openPnl, openCount },
    closed: [{ id, at, sym, side, lots, pnl, result }],
    syncAt, syncOk, syncErr } },
  updatedAt }
```

View `tradePlanView(state, now)` (what the API returns):

```
{ ok: true, v: 1, now, plan: { id, title, sub, steps, monthStep, source },
  activeAccountId, accounts: [{ id, name, type, status, selected }],
  tps, presets: TP_PRESETS,
  linked, base, since, balance, equity, currency,
  step, monthInfo, ladder: [{ n, target, profit, lots, month }],
  nextTarget, remaining, complete,
  stats: { wins, losses, flats, net, count },
  open: [...], openPnl, openCount,
  closed: [... newest first ...],
  auto: { everySec, lastAt, lastOk, lastErr, syncAt, syncOk, syncErr },
  updatedAt }
```

`tradePlanCompact(view)` for the widget: keep everything except the 17-row
`ladder` (the widget needs only the current step row: `lots`, `profit`,
`nextTarget`) and keep only the newest 6 `closed` entries. Target ≤ 8 KB.

Routes in `worker.mjs`:

- `GET /api/trade-plan` → `tradePlanView(await get(TRADE_PLAN_KEY), now)`.
- `POST /api/trade-plan/sync` → auth local or `x-ui-key`; rate limit 1 per
  20 s per state (`auto.lastAt`; returns the current view when too soon);
  runs `syncTradePlan(..., { force: true })`; returns the view.
- `POST /api/trade-plan/settings` → auth local or `x-ui-key`; body
  `{ accountId? , tps? }`.
  - `accountId` must be in `state.accounts`; sets `activeAccountId`; a new
    account gets linked on the next sync (base = its balance, since = now).
    The route runs one sync right away so the view has the new account's
    numbers.
  - `tps`: array of 3 numbers, each 1..100000, finite, rounded to 2 dp;
    stored as the global `state.tps` (works with or without a linked
    account).
- `POST /api/trade-plan/reset` → auth local or `x-ui-key`; for the active
  account: `base = snap.balance` (sync first when the snapshot is older than
  10 min), `since = now`, `closed = []`, save, return view.
- `GET /trade-plan` → `TRADE_PLAN_PAGE_HTML`. `GET /trade-plan.json` not
  needed.

### Web page `/trade-plan`

Same dark style as the other pages (tracker/news/box). Content:

- Header: "Trade Plan" + nav links back to the main page and the other
  pages; account selector row (a button per account from `accounts`,
  active = highlighted); links show whether the page has the edit key.
- Plan card: "PROP FUNDING · $500K", step n / 17, month note ("5 steps to
  1 MONTH" / "Month 2"), big balance, equity, next target + remaining,
  progress bar, lots line for TP 50 / 375 / 250 (with the sheet labels
  Forex / Index / N/A), stats (wins, losses, net, open P&L).
- Controls: "Sync now" button; TP pips: three number inputs + "Save TP";
  "Reset log" with a confirm step; all POST with `x-ui-key` when the URL has
  `?key=`; otherwise a note that editing works on the phone.
- Open positions table (symbol, side, lots, P&L) or "No open trades".
- Closed trades table: newest first — time (ET), symbol, side, lots, P&L,
  WIN/LOSS; "No closed trades yet" when empty.
- Ladder table: 17 rows (step, target balance, profit, lots 50/375/250,
  month marker, status: done / current / ahead).
- Auto sync line: last sync time ET, result, error text when present.
- Footer: "Read-only research widget. No orders. Not financial advice."

## Android design (v3.6, versionCode 27)

- `Api.java`: `TRADE_PLAN_URL = BASE + "/api/trade-plan"`,
  `fetchTradePlan(ctx)` (kind 5 → `TradePlan.compact`), `savedTradePlan`,
  `postTradePlan(ctx, path, json)` (generalised POST like
  `postWidgetPairs`), `USER_AGENT btmm-adr-widget/3.6`.
- `TradePlan.java` (new, like `NewsData`/`ChartData`): `fromPayload` →
  `Model` fields (title, step, steps, monthNote, balance, equity, nextTarget,
  remaining, tps[], lots[3], wins, losses, net, openCount, openPnl,
  closed[6], accounts[], auto, error). `compact(JSONObject view)` keeps the
  compact fields (same server view, ladder dropped if sent).
- `res/layout/widget_trade_plan.xml`: root `FrameLayout` id `widget_root`
  with the dark card background used by the other widgets; vertical
  LinearLayout:
  1. header row: title `w_tp_title` ("PROP FUNDING · $500K") and account
     chip `w_tp_acct` (tap = cycle account, shows e.g. "SIM-MXVC… ▾").
  2. step row: `w_tp_step` ("STEP 3 / 17 · Month 1 · 5 steps to 1 MONTH") +
     `ProgressBar` `w_tp_bar` (max 17).
  3. balance row: `w_tp_bal` ("BALANCE $507,537.56") + `w_tp_eq` ("EQUITY …").
  4. target row: `w_tp_target` ("NEXT $510,075.25 · NEED +$2,537.69").
  5. lots row `w_tp_lots`: "LOTS · TP 50/375/250 · 5.05 · 0.67 · 1.01"
     (tap = cycle TP presets).
  6. stats row `w_tp_stats`: "OPEN 1 −$45.00 · W 4 · L 1 · NET +$2,100.00".
  7. last closed row `w_tp_last`: "BUY NSDQ 0.49 +$210.50 · 14:32 ET" or
     "No closed trades yet".
  8. buttons row: `w_tp_sync` ("SYNC NOW"), `w_tp_reset` ("RESET LOG" →
     "TAP AGAIN TO RESET" for 15 s), `w_tp_open` ("HISTORY").
  Empty/error states: no payload → "No trade plan data yet. Tap SYNC NOW or
  open the app."; `syncErr` → small line "sync error: …".
- `res/xml/trade_plan_widget_info.xml`: 4×3 default (minWidth 270dp,
  minHeight 200dp), resizable (minResize 180×140dp), `updatePeriodMillis
  1800000`, previewLayout = the layout.
- `TradePlanWidgetProvider` (new): `ACTION_REFRESH`, `ACTION_ACCT`,
  `ACTION_TP`, `ACTION_RESET`, `ACTION_SYNC`.
  - `onUpdate`: `Api.fetchTradePlan` (network on the provider's thread?
    other providers do fetch in `onUpdate` via a thread — follow
    `AdrWidgetProvider`), render all ids.
  - `ACTION_ACCT`: pick the next account id in `accounts`; POST
    `/api/trade-plan/settings {accountId}`; then fetch + render.
  - `ACTION_TP`: next preset after the current `tps` in `presets`; POST
    `/api/trade-plan/settings {tps}`; fetch + render.
  - `ACTION_SYNC`: POST `/api/trade-plan/sync`; fetch + render.
  - `ACTION_RESET`: first tap stores `reset_confirm_ms` in prefs and renders
    "TAP AGAIN TO RESET"; a second tap within 15 s POSTs
    `/api/trade-plan/reset` and clears the flag; otherwise clears the flag.
  - Root tap and `w_tp_open` → `OpenActivity.pending(..., Api.BASE + "/trade-plan")`.
  - All POSTs run on a background thread (`Thread`/`Executor`) then
    re-render; failures keep the old payload and show "tap failed: …" via a
    small prefs text (same idea as other widgets' errors).
- `AdrStatusService.tick()`: add `Api.fetchTradePlan(this);` and
  `TradePlanWidgetProvider.renderAll(this);` after the news step.
- `MainActivity`: help text adds the Trade Plan widget line (tap chips,
  TP row, Sync now, Reset log; opens the history page); maybe the live
  status line is unchanged.
- `AndroidManifest.xml`: fifth receiver
  `com.btmmhack.adrwidget.TradePlanWidgetProvider` with
  `APPWIDGET_UPDATE` and `trade_plan_widget_info`.
- `strings.xml`: widget label `Trade Plan` + description; no apostrophes.
- `ChartData.catalogCompact` and the pair picker are untouched.

## Tests

New `alerts/trade-plan-test.mjs` (`node alerts/trade-plan-test.mjs`):

- Ladder vs the sheet: all 17 rows of the $500k plan (target, profit, lots
  at 50/375/250) within 1e-6 of the sheet values (list in the test); month
  markers at 8 and 17.
- Scaling: base 200,000 step 1 target 201,000, profit 1,000, lots
  2 / 0.26667 / 0.4; custom TP.
- `stepOf`: below base → 1; at 502,500 → step 2; between → right step;
  at/above 544,243.25 → complete.
- `stats`: wins, losses, flats, net.
- Normalisers: accounts/account info/positions/orders payloads (several
  field-name variants), closed filter (time, pnl, dedupe, cap, result).
- `syncTradePlan` with a fake `e8Call`: happy path (accounts, link at
  balance, snapshot, open positions, closed orders from FILLED and SETTLED,
  dedupe), reset since filter, second sync updates, error keeps old data,
  no key, account switch link, throttle.
- Routes through `worker.fetch` with a fake KV: GET view, POST settings
  (account + tps + validation), sync, reset, auth 403 for non-loopback
  without key, page HTML smoke (title, ids, "Not financial advice").
- Compact view size and fields.

`alerts/phone-server-test.mjs`: tick calls the trade plan sync when due and
skips it inside the 10 min window (fake worker/state check like the Asia
tests); `stateSummary` reports `tradePlan` (active account id or 0).

## Build, deploy, checks

1. Verify live E8 payloads (phone online): `tools/list` + one call each of
   `e8_accounts_list`, `e8_account_info`, `e8_positions_list`,
   `e8_orders_list` (FILLED, SETTLED, pageSize 5) for the demo account; print
   shapes only (never the key). Adjust the normalisers.
2. Implement server module + worker routes + phone_server hook + page; run
   `node alerts/trade-plan-test.mjs`, `phone-server-test.mjs`, and the
   existing tests that touch worker/phone_server (`test-e2e.mjs`,
   `chart-test.mjs`, `pair-alerts-test.mjs`, `tracker-test.mjs`,
   `box-test.mjs`, `asia-report-test.mjs`, `news-test.mjs`).
3. Build the app (`BTMM_TOOLCHAIN=/tmp/btmm-toolchain bash build.sh`),
   apksigner verify, badging 27 / 3.6.
4. Deploy to the phone: `trade_plan.mjs` new, `worker.mjs`,
   `phone_server.mjs` (backup `.bak-tradeplan`), restart
   `sv restart btmmhack-server`, check `/health`, `GET /api/trade-plan`,
   the first live sync result, `/trade-plan` page HTML bytes, tick log
   lines, E8 call count for the sync.
5. Copy the APK to both phone paths, verify sha256, `termux-open`; the user
   taps Update; then adds the Trade Plan widget.
6. Update the 6 docs + this design doc status; report what was and was not
   seen on the phone.

## Open items (confirm live before coding the normalisers)

- Exact field names of the four E8 responses (accounts, account info,
  positions, orders). The code parses defensively, but the first live call
  decides the primary names.
- Which order status carries the realized P&L of a closed trade
  (FILLED vs SETTLED), and whether an entry fill appears there with PnL 0.
  Log entries are closed orders with a close time and a finite PnL; if a
  closing order has no PnL field, the entry's PnL is taken from
  `e8_analytics_account` `chart_data.trade_pnl_values` only if that turns
  out to be needed (fallback plan, not built now).
- Whether the demo account `SIM-MXVC10Y1F1FC` is in `e8_accounts_list` for
  the phone's key; the default pick is the first ACTIVE account.

## Out of scope for this design

- Manual trade entry, WIN/LOSS buttons, undo.
- Other sheet plans (4pp, TLCP, Simplified #1–#8) and other prop firms
  without an E8-style API.
- Notifications about trade plan changes; the widget refreshes on the 30 s
  poll and on taps.

## Calls made after the builder check (2026-12-23)

- First sync with no selected account: the ticker sync runs anyway and
  auto-links the first ACTIVE account (prefer `SIM-*`). Without this the
  widget would stay empty on a fresh state.
- The closed-trade log has no step column (the E8 order history has no plan
  step; the log is rebuilt from it each sync).
- TP pips live once in `state.tps` (global), not per account, so they can be
  changed before any account is linked; every account's ladder uses them.
