# AI Desk TRADE panel Build 2: Limit / Stop orders, working orders, cancel, close

Date: 2026-12-28
Status: approved scope (user pick 2A, 2026-12-28 ~07:00 UTC) — for build.
Build 1 design: `docs/superpowers/specs/2026-12-27-ai-desk-trade-panel-design.md` (market orders, app v3.52–3.53, server module `trade_panel.mjs`).
Not financial advice.

## Request

User (2026-12-28): pick 2A of the "what's next" list:

- Ticket: Market / Limit / Stop orders with a price field.
- ORDERS list of working orders with CANCEL (shows stop-loss and take-profit orders too).
- POSITIONS list with CLOSE (whole position) and CLOSE ALL.
- A confirm sheet for every action. No auto-retry.

Not in this build (cannot be built on the E8 tools, or not picked):

- **Change SL / TP or a pending price.** E8 has no "modify order" tool (`tools/list` has no
  `e8_order_modify`). To change, cancel and place a new order.
- **Partial close.** `e8_position_close` takes only accountId, symbol, positionId, slippage — no
  amount. The active account is a netting account (one position per symbol), so CLOSE closes the
  whole position for that symbol.
- Pending-order expiry, OCO, trailing, break-even automation, live accounts, web page, order
  notifications, AI analysis of orders.

## What E8 gives us (checked 2026-12-28, `tools/list`)

| Tool | Use |
| --- | --- |
| `e8_order_place` | `type`: `market` \| `limit` \| `stop`; `limitPrice` required for limit and stop; also `stopLoss` / `takeProfit` optional; `clientOrderId` not deduplicated; `limit` is feature-gated server-side (may be refused with a clear message). |
| `e8_order_cancel` | `{ orderId }` — order must be PENDING or VALIDATED. |
| `e8_order_get` | Confirm the order state (status, symbol, side, amount, limitPrice, accountId when present). |
| `e8_orders_list` | `status` filter: `PENDING` / `VALIDATED` / ...; `accountId`, `symbol`, `page`, `pageSize` (max 100). |
| `e8_positions_list` | Open positions of the account (`symbol`, `side` short/long, `size`, `entryPrice`, `markPrice`, `unrealizedPnl`, `margin`, `leverage`). |
| `e8_position_close` | `{ accountId, symbol }` — closes the whole net position of the symbol. |
| `e8_positions_close_all` | `{ accountId }` — closes every open position of the account. |

Live facts used for the tests: the open BTCUSD short 0.20 has a separate working stop order
`BUY STOP 0.20 @ 50400`, status `VALIDATED`, `clientOrderId = sl-<accountId>-BTCUSD:<orderId>`.
E8 makes stop-loss / take-profit orders as separate working orders (`sl-...`, `tp-...`), so a
closed position can leave a working stop that would open a new trade. CLOSE and CLOSE ALL must
cancel the protective orders tied to the closed position(s).

## Goals

1. Limit and Stop entry orders from the same compact ticket, with a price field.
2. ORDERS list of working orders (entries, stop-loss, take-profit) with CANCEL.
3. POSITIONS list of open positions with CLOSE (whole position) and CLOSE ALL.
4. Every send (order, cancel, close, close all) needs a confirm sheet, gets a unique request id,
   and is never retried automatically. A timeout is UNKNOWN with CHECK ORDER.
5. Closing a position also cancels the stop-loss / take-profit orders tied to it.
6. Tests (server + JVM), phone deploy notes, docs.

## Anti-goals (must never happen)

- An order, cancel or close sent without a user confirm tap.
- An action on a non-SIM, non-ACTIVE or other account than the active Trade Plan account.
- A duplicate action from a double tap, a repeated request id, or a retry after a timeout.
- A new entry (market or pending) while the trading switch is OFF, the kill switch is OFF, the
  daily room is under 2.00 %, the market is closed for that symbol, or the quote is not live.
- CLOSE / CLOSE ALL / CANCEL refused only because the daily room is low or the account is
  breached: these reduce risk. They still need the kill switch ON, the trading switch ON, the
  active SIM account and the accountName match.
- A fake price. Only E8 prices, with the time they were read.
- A route reachable from outside the phone (only loopback + `x-btmm-local: 1`).
- Secrets in logs, docs, the app or the repo.

## Server: `alerts/trade_panel.mjs`

Version: KV doc stays `v: 1`; new optional arrays/fields are added. `TP_VERSION = 1` stays (the
app checks `ok`, not the version). Server version bumps to 2.4 in `phone_server.mjs` (release).

### KV doc

```
trade_panel = { v:1, enabled, updatedAt,
                attempts:[attempt],     // placed orders, as today
                actions:[action] }      // cancel / close / close_all, max 20
attempt = { ...as today..., orderType: "market"|"limit"|"stop", price: number|null }
action  = { clientOrderId, at, accountId, accountName, kind: "cancel"|"close"|"close_all",
            orderId, symbol, side, lots, orderType, price,
            status: "sending"|"done"|"rejected"|"unknown",
            msg, protectIds: [orderId], updatedAt }
```

- `normTradePanel` normalizes `actions` too; old docs without `actions` read as `[]`.
- Old attempts without `orderType` / `price` read as `market` / `null`.
- `viewAttempt` adds `orderType`, `price`.
- `viewAction(a)` (sent in the view and replies, no `accountId` / `protectIds`):
  `clientOrderId, at, kind, accountName, orderId, symbol, side, lots, orderType, price, status, msg, updatedAt`.
- `TP_ACTIONS_MAX = 20`, `TP_VIEW_ACTIONS = 5`.

### View (`tradePanelView`)

Same shape as build 1 plus:

- `working`: working orders (status PENDING or VALIDATED) of the active account, newest first:
  `{ id, symbol, side, orderType, amount, price, status, kind, clientOrderId, createdAt }`
  - `orderType`: E8 `orderType` upper (`LIMIT`, `STOP`, `MARKET`, ...).
  - `price`: `limitPrice` (or `price` / `stopPrice`) as a number, else null.
  - `amount`: number (lots).
  - `kind`: `SL` when clientOrderId starts `sl-`, `TP` when `tp-`, `ENTRY` when `btmm-`, else `ORDER`.
  - `workingErr`: string when the last fetch failed (keep the last cached list if any).
- `positions`: open positions of the active account, newest first (E8 order):
  `{ symbol, side: "BUY"|"SELL", lots, entryPrice, markPrice, pnl, margin, leverage }`
  (`short` → `SELL`, `long` → `BUY`; `size` → `lots`; `unrealizedPnl` → `pnl`).
  `positionsErr`: string when the last fetch failed (keep the last cached list if any).
- `actions`: newest `TP_VIEW_ACTIONS` actions, newest first, `viewAction` shape.
- `limits.positionsCount` comes from E8 limits as today (not changed).

Caches: working orders + positions are cached 15 s per account (`TP_ORDERS_CACHE_MS = 15000`),
fetched only when the account is valid, E8 is ready and the kill switch is ON. Working orders
come from two `e8_orders_list` calls (`status: "PENDING"`, `status: "VALIDATED"`,
`accountId`, `page: 1`, `pageSize: 100`). Positions come from `e8_positions_list`
(`accountId`, timeout `TP_VIEW_TIMEOUT_MS`). `clearTradePanelCache()` clears them too.
Every order / cancel / close / close_all action clears these caches so its reply view is fresh.

### `order` action (extended)

Body: `{ action:"order", clientOrderId, accountName, symbol, side, lots, orderType?, price?, sl?, tp? }`.

- `orderType`: `MARKET` (default when missing), `LIMIT` or `STOP`. Other value → 400
  `Order type must be MARKET, LIMIT or STOP.`
- `price`: required number > 0 for LIMIT / STOP → else 400 `Limit / Stop price must be a number above 0.`
  Ignored for MARKET.
- Fresh quote (as today). Side / price checks:
  - LIMIT: BUY price must be **below** the ask (`price < ask`), SELL price must be **above** the bid
    (`price > bid`). Else 400 `Limit buy must be below the ask.` / `Limit sell must be above the bid.`
  - STOP: BUY price must be **above** the ask (`price > ask`), SELL price must be **below** the bid
    (`price < bid`). Else 400 `Stop buy must be above the ask.` / `Stop sell must be below the bid.`
  - MARKET: as today.
- SL / TP direction: reference price = the **order price** for LIMIT / STOP, the ask (BUY) / bid
  (SELL) for MARKET. BUY: SL < ref, TP > ref. SELL: SL > ref, TP < ref. Same 400 messages
  (`Stop loss must be below the order price.` etc. — messages may name the price).
- Market-open check as today (fresh `e8_trade_asset_get`).
- Gates as today for every entry: trading ON, kill switch ON, active SIM account, accountName
  match, fresh limits gate (ACTIVE, no breach, daily room ≥ 2.00 %).
- `e8_order_place` args: `{ accountId, symbol, side: lower, type: lower, amount: lots, clientOrderId }`
  plus `limitPrice: price` for LIMIT / STOP, plus `stopLoss` / `takeProfit` when set. One call
  max, timeout `TP_ORDER_TIMEOUT_MS`, no retry.
- Attempt gets `orderType` (lower) and `price` (number or null). Duplicate checks and reconcile
  work as today (same `clientOrderId`).
- Status mapping is unchanged: FILLED/SETTLED → filled; PENDING/VALIDATED/MATCHING → accepted
  (`e8Status` holds `PENDING` / `VALIDATED`); REJECTED/FAILED/... → rejected.
- Log lines (keep the exact build-1 MARKET lines; add the type + price for LIMIT / STOP):
  - placing (market, unchanged): `trade order: SIM-... BTCUSD SELL 0.20 SL 50400 TP off client btmm-... -> placing`
  - placing (limit): `trade order: SIM-... BTCUSD BUY LIMIT 0.20 @ 49500 SL off TP off client btmm-... -> placing`
  - outcome (unchanged shape): `trade order: ... -> accepted <id8>` / `-> filled <id8> @ <price>` / `-> rejected: <msg>` / `-> unknown (client ...)`.

### `cancel` action (new)

Body: `{ action:"cancel", clientOrderId, accountName, orderId }`.

- `clientOrderId` must be a valid btmm id (400 as today). `orderId` must be a non-empty string
  (1..80 chars) → else 400 `Bad request: orderId is required.`
- Gates: kill switch ON (disarm + 409 as today), trading ON (409 `TP_OFF_MSG`), active SIM
  account, accountName match, E8 ready. **No limits / room gate.**
- Duplicate request id in `actions`: final (`done` / `rejected`) → 200 same action with
  `duplicate: true`, no E8 call; not final → resolve through the reconcile path once.
- Before any send: `e8_order_get { orderId }`.
  - Failure → 502 `Could not check the order. Nothing was cancelled. Try again.` (no action saved).
  - Order missing → 409 `Order not found. Nothing was cancelled.`
  - Account id in the reply is present and different from the active account → 409
    `Order belongs to another account. Nothing was cancelled.`
  - Status not PENDING / VALIDATED → 409 `Order is no longer working (<STATUS>). Nothing was cancelled.`
- Save the action as `sending` (kind `cancel`, orderId, symbol, side, lots, orderType, price from
  the order). Log:
  `trade cancel: SIM-... BTCUSD BUY STOP 0.20 @ 50400 order 295db8ad client btmm-... -> sending`
- One `e8_order_cancel { orderId }` call (timeout `TP_ORDER_TIMEOUT_MS`).
  - Definite E8 refusal (`classifyE8Error` = rejected) → `rejected`, msg = clean E8 message.
  - Otherwise verify once with `e8_order_get { orderId }` (timeout `TP_ASSET_TIMEOUT_MS`):
    status CANCELLED / CANCELED / EXPIRED → `done`, msg `Order cancelled.`; status FILLED /
    SETTLED → `rejected`, msg `The order filled before the cancel.`; still PENDING / VALIDATED →
    `unknown`, msg `E8 has not confirmed the cancel. Check the order.`; lookup failure →
    `unknown`, msg `E8 did not answer in time. Check the order before you try again.`
- Outcome log: `trade cancel: <acct> <SYMBOL> <SIDE> <TYPE> <lots> @ <price> order <id8> -> cancelled`
  / `-> rejected: <msg>` / `-> unknown (client <id>)`.
- Save, clear caches, reply `{ ...view, action: viewAction(a), duplicate: false }`.

### `close` action (new)

Body: `{ action:"close", clientOrderId, accountName, symbol }`.

- `clientOrderId` valid; `symbol` upper, `/^[A-Z0-9.]{2,20}$/` → else 400 `Bad request: symbol is required.`
- Gates: same as cancel (kill switch ON, trading ON, active SIM, accountName match, E8 ready;
  NO limits / room gate). Duplicate request id handled as cancel.
- Fresh `e8_positions_list { accountId }`:
  - Failure → 502 `Could not check open positions. Nothing was closed. Try again.`
  - No position for the symbol → 409 `No open position for <SYMBOL>.`
- Fresh working orders for the symbol (`e8_orders_list` status VALIDATED + PENDING, accountId,
  symbol, pageSize 100; failures tolerated → empty list). Protective orders =
  `isProtectiveOrder(row, symbol)`: row symbol equals the symbol AND clientOrderId starts with
  `sl-` or `tp-` (case-insensitive). Keep their ids in `protectIds`.
- Save action `sending` (kind `close`, symbol, side/lots from the position). Log:
  `trade close: SIM-... BTCUSD SELL 0.20 -> sending (1 stop/target order)` (0 → `(no stop/target orders)`).
- One `e8_position_close { accountId, symbol }` call (timeout `TP_ORDER_TIMEOUT_MS`).
  - Definite refusal → `rejected`.
  - Otherwise verify with a fresh `e8_positions_list { accountId }`: symbol absent → `done`;
    symbol still there or lookup failure → `unknown` (msg `E8 has not confirmed the close. Check the positions.`).
- On `done`: cancel each `protectIds` order once (`e8_order_cancel { orderId }`, timeout
  `TP_ASSET_TIMEOUT_MS`; errors collected, never retried). msg = `Position closed.` plus
  ` Cancelled 1 stop/target order.` or ` Could not cancel 1 stop/target order: <msg>`.
- Outcome log: `trade close: <acct> <SYMBOL> <SIDE> <lots> -> closed` (+ ` (cancelled N stop/target order(s))`)
  / `-> rejected: <msg>` / `-> unknown (client <id>)`.
- Save, clear caches, reply `{ ...view, action, duplicate: false }`.

### `close_all` action (new)

Body: `{ action:"close_all", clientOrderId, accountName }`.

- Same gates / duplicate handling as close.
- Fresh `e8_positions_list`: failure → 502; no positions → 409 `No open positions.`
- Protective orders across all position symbols: one `e8_orders_list` per status VALIDATED and
  PENDING (accountId, pageSize 100), keep rows where the symbol is a position symbol and
  `isProtectiveOrder(row, row.symbol)`; `protectIds` = their ids.
- Save `sending` (kind `close_all`). Log:
  `trade close_all: SIM-... 2 positions -> sending (3 stop/target orders)`.
- One `e8_positions_close_all { accountId }` call (timeout `TP_ORDER_TIMEOUT_MS`); verify with
  a fresh `e8_positions_list`: empty → `done`; not empty → `unknown`.
- On `done`: cancel the protective orders best effort (as close). msg `Closed 2 positions.` +
  cancel note.
- Outcome log: `trade close_all: <acct> 2 positions -> closed (cancelled 3 stop/target orders)` /
  `-> rejected: <msg>` / `-> unknown (client <id>)`.

### `reconcile` (extended)

Body `{ action:"reconcile", clientOrderId }`.
- Attempt found → exactly as today.
- Else action found with that id:
  - Final status → 200 with the action (no E8 call).
  - `cancel`: `e8_order_get` once → CANCELLED/CANCELED/EXPIRED → `done`; FILLED/SETTLED →
    `rejected` msg `The order filled before the cancel.`; PENDING/VALIDATED or lookup failure →
    `unknown` with `E8 has no cancel for this order yet. Check again.` Log
    `trade cancel: ... order <id8> reconcile -> <status>`.
  - `close`: `e8_positions_list` once → symbol absent → `done` (msg `Position closed.`); else
    `unknown` msg `The position is still open. Close it again if you want.` Log
    `trade close: ... reconcile -> <status>`.
  - `close_all`: `e8_positions_list` → none left → `done`; else `unknown` msg
    `Positions are still open. Close them again if you want.`
  - Reconcile only reads E8 (no cancel, no place, no close). Protective orders left after a
    reconciled close stay in the ORDERS list; the msg notes `Check the stop/target orders.`
  - No action with the id → 404 `No order attempt with that id.` (unchanged).
- Reply `{ ...view, attempt }` or `{ ...view, action }`.

### Busy lock, errors, tests

- One module-level `orderBusy` covers `order`, `cancel`, `close`, `close_all`, `reconcile`.
  Busy message `TP_BUSY_MSG = "Another trade action is being sent. Wait."` (409).
- `TP_BAD_BODY_MSG` lists the new actions.
- Error classes stay `classifyE8Error`: definite refusal → `rejected`; timeout / network / parse /
  5xx → `unknown`, never retried.
- `alerts/trade-panel-test.mjs`: keep all build-1 checks (update fake E8 call counts where the
  view now fetches working orders + positions; the fake E8 records calls). Add checks for:
  limit/stop arg shape and price / SL / TP direction (vs order price), missing price, bad type,
  HL symbol; accepted PENDING/VALIDATED attempts and log lines; view `working`, `positions`,
  `actions` shapes, `kind`, cache reuse and cache clear after actions; `isProtectiveOrder`;
  cancel happy path (order_get → cancel → order_get CANCELLED, logs), filled → 409, other
  account → 409, cancel refusal → rejected, cancel timeout → unknown → reconcile; close happy
  path (closes + cancels the protective stop, msg), no position → 409, close timeout → unknown →
  reconcile, protective cancel failure note; close_all happy path; duplicate request ids return
  the saved action without a second E8 write; busy lock 409 for cancel/close; non-loopback
  still 403.

## App: `TradePanel.java`, `TradePanelOverlay.java`, `AiDeskService.java`, `Api.java`

Style: same compact floating pods as build 1 (176 dp ticket, opaque chips, no outer card, no
dim). All new text in simple English. `Api.postTradePanel(ctx, json, readMs)` is reused (75 s
read timeout).

### Ticket changes

- New type row of 3 small chips under the header: `MARKET | LIMIT | STOP` (selected = blue).
  Saved in prefs `trade_type` (default `MARKET`).
- When LIMIT or STOP is selected, a `PRICE` chip shows in the field row (next to LOTS / SL /
  TP): e.g. `PRICE 49500`. Tapping it focuses the price field in the order details pod (same
  keypad, `maxCharsFor("price") = 10`). MARKET hides the price chip and keeps the build-1 chip.
- New bottom row of 2 chips: `ORDERS <n>` and `POSITIONS <n>` (counts from the view lists;
  `ORDERS 0` / `POSITIONS 0` allowed). Tap opens the ORDERS or POSITIONS pod.
- Validation: `priceError(orderType, side, priceText, bid, ask)`:
  - MARKET → null.
  - Empty / bad number → `Price must be a number`.
  - No live quote → `No live quote`.
  - LIMIT: BUY `price >= ask` → `Limit buy must be below the ask`; SELL `price <= bid` →
    `Limit sell must be above the bid`.
  - STOP: BUY `price <= ask` → `Stop buy must be above the ask`; SELL `price >= bid` →
    `Stop sell must be below the bid`.
  - SL / TP checks and the math line / confirm pips use the order price as the reference for
    LIMIT / STOP (market keeps bid/ask).
- A SELL/BUY tap opens the confirm sheet only when all fields are valid (baseReason + lots +
  price + stop + target).

### Confirm sheet (order)

- Same sheet, with `Type` line: `Market · price at fill can change` (MARKET) or
  `Limit at 49,500.00` / `Stop at 51,000.00` (the order price, pair precision).
- Body line stays `This sends a real order to your E8 SIM account.`
- `TradePanel.orderJson` adds `"orderType": "market"|"limit"|"stop"` and
  `"price": <number|null>` (null for market). Button stays `CONFIRM BUY` / `CONFIRM SELL`.

### ORDERS pod (new screen `orders`)

- Header `ORDERS` + `×` (back to ticket); one row per working order (up to 4 rows, then scroll
  or `+N more`):
  - line 1: `BUY STOP 0.20 BTCUSD` + status chip `PENDING` / `VALIDATED` (amber/grey).
  - line 2: `at 50,400.00 · SL` (or `· TP` / `· ENTRY` / `· ORDER`) + `[ CANCEL ]` chip.
  - Empty: `No working orders.` + hint `Limit, stop, stop-loss and take-profit orders show here.`
- `CANCEL` opens the cancel confirm sheet. Refresh the view when the pod opens and after each
  action.
- Footer line: `Room 4.00% · Not financial advice.` (as today).

### POSITIONS pod (new screen `positions`)

- Header `POSITIONS` + `×`; one row per open position:
  - line 1: `BTCUSD SELL 0.20` + P/L `+346.75` (green / red, 2 decimals, `$` optional).
  - line 2: `Entry 50,128.71 · Mark 48,394.95` + `[ CLOSE ]` chip.
  - Empty: `No open positions.`
- Bottom `[ CLOSE ALL ]` chip when there is at least one position.
- `CLOSE` / `CLOSE ALL` open the matching confirm sheet.

### Action confirm sheets (new screen `action_confirm`)

Compact sheet like the order confirm sheet, with title, body lines and `[ KEEP ]` + action button:

- Cancel: title `CANCEL ORDER`; lines: `Cancel BUY STOP 0.20 BTCUSD at 50,400.00?`,
  `Account  SIM-... (demo)`, `This cancels the order in E8.`; button `CANCEL ORDER` (red).
- Close: title `CLOSE POSITION`; lines: `Close BTCUSD SELL 0.20 at market?`,
  `Closes the full position.`, `Also cancels 1 stop/target order.` (only when there are
  protective orders; count from the view list for that symbol), `Account  SIM-... (demo)`,
  `This sends a real close order to your E8 SIM account.`; button `CLOSE POSITION` (red).
- Close all: title `CLOSE ALL`; lines: `Close all 2 open positions at market?`,
  `Also cancels 3 stop/target orders.` (if any), `Account  SIM-... (demo)`,
  `This sends a real close order to your E8 SIM account.`; button `CLOSE ALL` (red).
- `KEEP` / `×` / Back returns to the list; nothing sent.

### Action sending and result (new screens `action_sending`, `action_result`)

- Sending shows `SENDING...` (buttons off).
- Result sheet (like the order result sheet): header title by kind + status:
  - kind `cancel`: done `ORDER CANCELLED` (blue), rejected `ORDER NOT CANCELLED` (red),
    unknown `CANCEL STATUS UNKNOWN` (amber).
  - kind `close`: done `POSITION CLOSED` (green), rejected `POSITION NOT CLOSED` (red),
    unknown `CLOSE STATUS UNKNOWN` (amber).
  - kind `close_all`: done `ALL POSITIONS CLOSED` (green), rejected `POSITIONS NOT CLOSED` (red),
    unknown `CLOSE ALL STATUS UNKNOWN` (amber).
- Body lines: headline (for cancel: `BUY STOP 0.20 BTCUSD · #295db8ad`; close: `BTCUSD SELL 0.20`;
  close all: `2 positions`), then for done / rejected the action msg (or a default line:
  `The order was not cancelled.` / `The position was not closed.` / `The positions were not closed.`),
  for unknown the text `E8 did not answer in time, or the status is not known. Check E8 before you
  try again.` + msg.
- Buttons: `DONE` (all), `CHECK ORDER` (unknown only; posts `{action:"reconcile", clientOrderId}`
  and dims to `CHECKING...`). No automatic retry. A new attempt always starts from a new tap with
  a new clientOrderId.
- `DONE` / `×` returns to the list the action started from (ORDERS or POSITIONS) and refreshes.

### Pending order result (order result sheet, updated)

- Headline includes the type for limit / stop: `BUY LIMIT 0.20 BTCUSD · #864b9223`.
- `accepted` (working): line 2 `Working at 49,500.00 · VALIDATED` (or `PENDING`), line 3
  `See ORDERS to cancel it.` (market keeps `Check open positions in E8.`).
- `filled` / `rejected` / `unknown`: as build 1 (stop / target lines still shown when set).

### App state (`TradePanel.java`, `AiDeskService.java`, `TradePanelOverlay.java`)

- Model: `WorkingOrder`, `PositionRow`, `TradeAction`; `View` gets `orders`, `positions`,
  `actions`; `Attempt` gets `orderType`, `price`; `Confirm` gets `orderType`, `priceSet`,
  `priceValue`; new `ActionConfirm` (kind, clientOrderId, accountName, symbol, side, lots,
  orderType, price, orderId, protectiveCount, positionCount).
- Screen constants: `orders`, `positions`, `action_confirm`, `action_sending`, `action_result`.
- JSON builders: `orderJson` (extended), `cancelJson`, `closeJson`, `closeAllJson` (all carry
  `action`, `clientOrderId`, `accountName` + orderId / symbol). Request ids use
  `TradePanel.clientOrderId(nowMs, rand)` (new id per confirm sheet, created when the sheet opens).
- Parsers: `parseView` reads `working`, `positions`, `actions`, `workingErr`, `positionsErr`;
  `parseReplyAction` reads `action`; `parseReplyAttempt` as today.
- Polling: the 10 s view poll runs on `ticket`, `pair`, `orders`, `positions` (not on confirm /
  sending / result screens). `shouldApplyView` allows those 4 screens. The late-reply guard stays.
- Back: ticket → closes the panel (as today); pair / orders / positions → ticket;
  action confirm → its list; sending → ignored; action result → its list; arm / order confirm /
  order result as today.
- Prefs: `trade_type` (new), `trade_pair`, `trade_lots` (as today).
- `MainActivity` help text gets paragraphs for trade panel build 2 (main agent at release).

## Tests and checks

- Server: `node --check alerts/trade_panel.mjs`; `node alerts/trade-panel-test.mjs` (existing +
  new checks); `node alerts/phone-server-test.mjs`; other server suites unchanged.
- App: `TradePanelJvmTest` keeps its checks and adds: parse view orders / positions / actions
  (empty, fields, kinds), priceError (all types + sides), SL/TP reference at the order price,
  convert price, confirm lines with Limit / Stop, orderJson with orderType + price (market sends
  null), action JSON builders, action confirm lines (cancel / close / close all, protective
  counts), action result lines, parseReplyAction, shouldApplyView for the list screens.
- Release (main agent): build APK with `build.sh`, version code 79 / name 3.57, `Api.USER_AGENT`
  3.57, `phone_server.mjs` `SERVER_VERSION` 2.4; run all JVM tests (`build/classes` + all test
  classes) and server tests; deploy server files + APK to the phone; docs updates
  (`alerts/README.md`, `README.md`, `termux-link/README.md`, `termux-link/STATUS.txt`, TODO,
  this spec's deploy notes).

## Limits and failure modes

- `limit` orders are feature-gated by E8: a clear refusal shows `ORDER NOT PLACED` with the E8
  message; stop orders are used live by E8 for stop-loss.
- A cancel that races a fill: the confirm ends `ORDER NOT CANCELLED` with `The order filled
  before the cancel.` (and the ORDERS list refreshes).
- Closing a netting position closes the whole size. There is no partial close.
- Protective orders not made by this app (no `sl-` / `tp-` clientOrderId) are not cancelled; the
  ORDERS list shows them, the user can cancel them there.
- If the phone is offline or E8 times out, every action ends `unknown` with CHECK ORDER; CHECK
  only reads E8. Nothing is sent twice.
- E8 call budget: working orders + positions are cached 15 s and refreshed after each action;
  the 10 s view poll never hits E8 more than once per 15 s for them.

## Build and deploy log (2026-12-28 07:54 UTC; server v2.4, app v3.57, code 79)

- Server: `alerts/trade_panel.mjs` + `alerts/trade-panel-test.mjs` built per this spec
  (314 PASS). `reconcile` replies carry `action` for actions and `attempt` for attempts.
  Small additions: a request id already used by an attempt for cancel / close / close_all ->
  409 `That request id was already used by an order. Tap again.`; action reconcile clears the
  local working / positions cache only (no E8 write); `close_all` puts the position count in
  `action.lots`; error text `E8 working orders failed: …` / `E8 positions failed: …`.
- App: `TradePanel.java`, `TradePanelOverlay.java`, `AiDeskService.java`, `Api.java` (comment
  only), `test/TradePanelJvmTest.java` (360 checks). Ticket uses two field rows for LIMIT / STOP
  (LOTS | PRICE | chevron, then SL | TP). 400 / 409 / 502 errors from `Api.postTradePanel` now
  show from `r.err` for both order and action sends. `AiDeskService` posts reconcile with a
  30 s read timeout. Not seen on the phone screen: all new views.
- Overlay build 2 (`docs/superpowers/specs/2026-12-28-overlay-build2-design.md`) shipped in the
  same APK: Mini size + swipe-to-open.
- Version: `build.sh` 79 / 3.57, `Api.USER_AGENT` 3.57, `phone_server.mjs` `SERVER_VERSION` 2.4;
  `MainActivity` help adds `AI DESK TRADE PANEL BUILD 2 (v3.57)` and `OVERLAY MINI SIZE AND EDGE
  SWIPE (v3.57)`. Checks: all 17 server suites and all 13 JVM tests pass. APK 357,944 B,
  sha256 `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`, v2 + v3 signed.
- Phone 07:53 UTC: backups `trade_panel.mjs.bak-trade2`, `phone_server.mjs.bak-trade2`; uploaded
  both (sha256 match), `node --check` ok; `sv restart btmmhack-server` pid 22775; `/health` ok
  v2.4. Live loopback `GET /api/trade-panel`: enabled true, 17 working orders (BTCUSD SL STOP
  50400 VALIDATED; 8 other symbols SL / TP PENDING), 1 position (BTCUSD SELL 0.20, entry
  50128.71, mark 47856.04, +454.53), 0 actions, no errors. APK backups `.bak-v356` in both phone
  folders; new APK copied to `~/btmmhack-adr-widget/` and `~/storage/downloads/` (sha256 match);
  `termux-open` rc 0. No order, cancel or close was sent; no E8 write call was made. Not seen:
  the Update tap, all new trade screens, a real SIM limit / stop order, cancel, close or close
  all. Not financial advice.
