# AI Desk TRADE panel: market-order ticket in the overlay (2026-12-27)

Date: 2026-12-27
Status: **built and live on the phone 2026-12-27 (server + app v3.53, code 75; v3.53 adds click-through outside the trade panel) — see Build and deploy log at the end**.
Related: `docs/superpowers/specs/2026-12-25-ai-desk-overlay-design.md`, `2026-12-27-trade-manager-design.md`.
Preview drawing: `shots/preview_trade_panel_overlay.png` (design only, not a phone screenshot).

## Intent

The user asked for a screen overlay trade panel for market or pending orders,
with market orders as the preference, to place live trades:
"now we need a screen overlay widget of a trade panel for market execution
orders or pending orders but my preference is market order and this will enable
us the place live trades".

Picks (2026-12-27):

- **Where:** inside the AI Desk menu (the floating BTMM Desk button).
- **Order types:** market orders only in build 1. Pending orders come later.
- **Safety:** manual ticket. SIM account only; trading switch OFF by default;
  stop loss optional; max 5.00 lots per order; daily room check; market-open
  check; confirm sheet before every order; no auto-retry.
- **Style (2026-12-27, after the first preview):** compact floating controls,
  like the Trade Manager 4 Pro order window. Small solid chips and buttons
  with transparent gaps, no outer card and no dim behind the ticket. The pod
  is 176 dp wide and about 127 dp tall at rest. Stop loss, take profit and
  lots open in a small Order details pod; the number pad opens only while a
  field is typed. See section 2.

This is the first feature that can place orders. It changes the app from
"alerts only" to "alerts plus manual market orders on the E8 SIM account".
The AI Desk, pattern scans, trade manager and other tools stay read-only.
Not financial advice.

## What exists today (checked 2026-12-27, read only)

- E8 MCP `tools/list` shows 47 tools, including `e8_order_place`,
  `e8_order_cancel`, `e8_position_close`, `e8_positions_close_all`,
  `e8_account_limits` and `e8_trade_asset_get`. No order was placed.
- The E8 login has 7 accounts, all demo (`SIM-`). Only `SIM-MXVC10Y1F1FC` is
  ACTIVE: balance $199,124.78, equity $199,124.78, 0 open positions, 0
  pending orders. The other six are BREACHED or PASSED.
- Account limits: max daily loss 4 %, max total loss 6 %, daily room 4.00
  percentage points, total room 5.56, no breach.
- Watch list today: DOW, NSDQ, SP, BTCUSD, XAUUSD (5 pairs). DOW, NSDQ, SP and
  XAUUSD are closed until Monday; BTCUSD is open.
- E8 docs: `e8_order_place` takes `amount` in **lots**; `type: "market"` works
  on Classic Markets symbols only; orders are refused when the market is
  closed; `clientOrderId` is **not** deduplicated; a timeout may still have
  placed the order, so look it up in `e8_orders_list` before any retry; a
  market order must be closed with `e8_position_close`, not an opposite order.
- The AI Desk overlay (`AiDeskService`, `AiDeskOverlay`) is a focused overlay
  window with a category menu (AI DESK, DASHBOARDS), a live strip poll, and
  Back/outside-tap handling. The AI Desk server validates tap-log keys in
  `alerts/ai_desk.mjs` (`which` is `ai` or `dash`).
- The phone server forwards loopback calls to the worker with
  `x-btmm-local: 1` (it strips any value sent from outside). Orders must use
  that, not a page key.

## Goals

1. Tap the BTMM Desk button, tap **TRADE**, and get a market-order ticket over
   any app.
2. Choose a watch-list pair, see its bid/ask and open/closed state, enter lots
   and optional stop loss and take profit, and tap BUY or SELL.
3. See a confirm sheet with every order detail. Only the confirm button sends
   the order.
4. Send the order to E8 with a unique `clientOrderId`, show the real result,
   and never auto-retry an uncertain order.
5. Keep an audit trail of attempts on the phone server and in the server log.
6. Cover the server and app helpers with tests, deploy to the phone, and
   update the docs.

## Non-goals (build 1)

- No pending orders (Limit / Stop), no order list, no cancel button.
- No close buttons, no close-all, no partial close, no trailing, no break-even
  automation, no SL/TP changes after entry.
- No live-money accounts. The active account must be a `SIM-` account.
- No web page, no new edge tab, no new overlay widget kind, no AI analysis of
  orders, no notifications on fills.
- No leverage input, no partial SL/TP amounts (`slAmount` / `tpAmount`), no
  custom slippage (use the E8 account default), no order sizing from risk %.
- No change to the Trade Manager alerts, Pattern Agent, Kill Switch widget
  logic or other read-only tools.

## Anti-goals (must never happen)

- An order sent without a user confirm tap in this overlay.
- An order on a non-SIM account, a non-ACTIVE account, a breached account, or
  any account other than the active account selected in Trade Plan.
- A duplicate order from a double tap, a repeated `clientOrderId`, or a retry
  after a timeout.
- An order while the trading switch is OFF, the kill switch is OFF, the market
  is closed, the daily room is under 2 percentage points, or lots exceed 5.00.
- A fake, estimated or remembered price shown as live. Show only prices E8
  returned, with the time they were read.
- A route reachable from outside the phone (only loopback + `x-btmm-local: 1`).
- Secrets in logs, docs, the app or the repo.

## Constraints

- Server runs on the phone in Termux (`alerts/worker.mjs` behind
  `phone_server.mjs`). KV is the existing local adapter. E8 key stays in
  `~/btmmhack-server/env`; never sent to the app.
- App is plain Java, no Gradle/AndroidX, overlay permission already used by
  the AI Desk button. Min SDK 26, target 34.
- E8 API key rate limits are per key; do not poll E8 hard. Panel poll is every
  10 s while the trade panel is open; account limits and asset info are cached
  (see Server design).
- The market is closed for most pairs on the build day. Deploy and read-only
  checks can run now. A first real order test is done by the user on the SIM
  account when the market is open (BTCUSD is open on weekends).
- No order may be placed by the assistant during build or test without the
  user's explicit request in that turn.

## Approaches considered

### Overlay placement

| Option | What it is | Trade-off |
|---|---|---|
| A. Overlay widget kind (not picked) | Add Trade Panel as a fifth floating tab kind, managed in Overlay widgets | Same manager as widget cards, but a new remote-view provider, a new edge tab and more code |
| B. Separate TRADE edge tab (not picked) | Its own floating service and edge tab | Duplicates tab drag/trash logic and can overlap the 24 widget tabs |
| **C. Inside the AI Desk menu (picked)** | Third row in the AI Desk category card (AI DESK, DASHBOARDS, TRADE); ticket opens in the same overlay card | More taps than a dedicated tab, but no new tab manager and the card code already supports menus, Back and dismiss |

### Order types

- **Market only first (picked):** one ticket, BUY / SELL, lots, optional SL and
  TP. Test on SIM first. Pending orders can be added as a later Market / Limit
  / Stop switch with a pending list and cancel.
- Market + pending now (not picked): adds a price field, pending order list
  and cancel, plus more E8 paths and UI before the first real order test.
- Market default with pending switch in the same ticket (not picked): middle
  ground, but still adds pending paths to the first order build.

### Safety rules

- **Manual ticket (picked):** SIM only, trading switch OFF by default, SL
  optional, max 5.00 lots per order, daily room at least 2 percentage points,
  market open, fresh quote, confirm sheet, no auto-retry.
- Strict guardrails (not picked): also required SL and a 1 % risk cap.
- Strict with other limits (not picked).

## User experience (app)

### 1. AI Desk menu

The category card gets a third row, same shape as AI DESK and DASHBOARDS:

```text
AI DESK      ask · tiles              >
DASHBOARDS   8 tools                  >
TRADE        market order · SIM        >
```

- Width stays 200 dp; the card grows about 60 dp. The small X still hides the
  button.
- Tap TRADE = haptic, log `{"k":"cat","which":"trade"}` to `/api/desk/tap`,
  then open the compact trade pod in the same overlay window, with a
transparent window background and no dim layer (see section 2).
- No order fields or order actions go to the AI Desk tap log. Only the menu
  row above is logged, with label `AI Desk menu · TRADE`.

### 2. Trade ticket: compact floating pod (style pick 2026-12-27)

User feedback on the first drawing: it must be compact and minimized, and it
does not need a background. The reference is the Trade Manager 4 Pro order
window: small solid boxes for bid / spread / ask, SELL and BUY buttons, and a
Market / Pending tab. This ticket copies that shape: opaque mini controls with
transparent gaps, no outer card, no dim behind the ticket. The app or chart
under it stays visible. Built in code. No system keyboard; the numeric keypad
is a compact pod that appears only while a field is edited.

Size at rest: **176 dp wide, about 127 dp tall**. Example state (example quote,
not live data):

```text
[ BTCUSD ▾ ] [ SIM ]           [ ON ] [ × ]      22 dp
+-----------+ +--------+ +-----------+
| BID       | |  4.38  | | ASK       |           quote blocks 25 dp
| 49,946.82 | | SPREAD | | 49,951.20 |
+-----------+ |        | +-----------+
|   SELL    | |        | |    BUY    |           buttons 29 dp
+-----------+ +--------+ +-----------+
[ LOTS 0.10 ] [ SL OFF ] [ TP OFF ] [ ▾ ]        22 dp
SIM-MXVC10Y1F1FC · OPEN · 17:12 ET               10 dp
Room 4.00% · Not financial advice.               10 dp
```

The code block shows the structure only; in the real pod the gaps between
controls are transparent and every control is a small rounded solid chip.

- Widths: left and right columns 56 dp, centre SPREAD block 58 dp (25 + 2 +
  29 = 56 dp tall), gaps 3 dp. Colours: SELL solid red, BUY solid green,
  SPREAD solid blue (as the reference). Quote blocks and chips solid navy
  (`#111E34` / `#1B2C4A`); text light. Corners 6 to 10 dp.
- Header chips (22 dp): pair chip (64 dp, `BTCUSD` + down chevron), `SIM`
  chip (30 dp, green dot when the active account is a SIM account), trading
  chip (34 dp: `ON` green, `OFF` amber, `KILL` rose), close chip (`×`, 20 dp,
  closes the panel like closing the menu). Gaps 3 dp.
  - Trading chip tap when OFF → compact arm confirm (below). Tap when ON →
    posts `{action:"arm", on:false}` at once and shows `OFF`. Tap when KILL
    → shows `Kill switch is OFF: turn it ON on the home screen widget.` in
    the amber strip and sends nothing. If the view has no valid SIM account,
    arming is refused and the reason shows in the amber strip.
  - Pair chip tap → compact pair picker (below).
- Quote blocks: small `BID` label over the price; small `ASK` label over the
  price. Bid/ask come from the server view (fresh ticks, 7-minute window);
  show `—` when no fresh quote exists. The centre block shows the spread in
  pips with 1 decimal (ask − bid, divided by the pair pip) over the label
  `SPREAD`. No price is invented.
- SELL / BUY: solid buttons under the bid and ask blocks, 29 dp tall, 7.4 sp
  bold white labels. Both are dimmed (alpha 0.4) and inert when trading is
  OFF, kill switch is OFF, no valid SIM account, view not loaded, market is
  closed, or no live quote. The reason shows in a thin amber strip above the
  chips row (it replaces the two footer lines while present): for example
  `Trading is OFF`, `Kill switch is OFF`, `Market closed: Opens Mon 01:05
  EET`, `No live quote`, or the server reason. Tapping a dimmed button does
  nothing.
- Field chips row (22 dp): `LOTS 0.10` (60 dp), `SL OFF` (44 dp), `TP OFF`
  (44 dp), expand/collapse chevron chip (22 dp). When set: `SL 49451.20`,
  `TP 50951.2` (input as typed, up to 10 chars). Tap `LOTS`, `SL` or `TP` →
  open the Order details pod with that field focused and the keypad open.
  Tap the chevron → open the pod with no field focused (keypad closed); tap
  it again → close the pod (values stay).
- Footer lines (no background, 4.4 sp dim, 10 dp each):
  `SIM-MXVC10Y1F1FC · OPEN · 17:12 ET` (state OPEN or CLOSED; quote time in
  ET) and `Room 4.00% · Not financial advice.` (`Room —` when unknown). The
  account line always includes the SIM account number. No page and no new
  tab opens from the ticket.

#### Order details pod (like the "New Order" block in the reference)

Opens at the TOP of the pod stack: the quote / SELL / BUY block and the chips
stay in place, so the buttons do not move under the thumb. Width 176 dp;
about 116 dp tall, plus about 130 dp while the keypad is open. The container
stays transparent; only each control is solid.

```text
[ ORDER ]                    [ HIDE ▴ ]          20 dp
[ LOTS   ] [ − ] [ 0.10 ] [ + ]                  24 dp
[ TAKE PROFIT ] [ 50951.2 ] [ × ]                24 dp
[ STOP LOSS   ] [ 49451.20 ] [ × ]               24 dp
Stop 500 pips · Target 1000 pips · R:R 1:2        12 dp
```

- Lots row: label chip `LOTS`, minus chip, value field (focused = purple
  border + cursor), plus chip. `−` / `+` step by 0.01 (clamp 0.01 to 5.00,
  no wrap). Tap the value to focus it and open the keypad. First use starts
  at 0.01; after a successful order the last lots used are saved in prefs
  (`trade_lots`). Input is digits plus one dot, max 4 chars.
- TAKE PROFIT row: label chip, value field (`OFF` dim when empty), clear
  chip (`×`; sets the field to OFF). Tap the value to focus it and type a
  price (digits plus one dot, max 10 chars). Same for STOP LOSS.
- Math line (no background): `Stop N pips · Target M pips · R:R 1:x`, pips
  from the pair pip, R:R = target pips / stop pips when both values are
  valid. With one field set, show only its pips. With an invalid typed value,
  show the reason in rose (for example `Stop must be below the ask` for BUY);
  no R:R then. No dollar value (E8 gives no contract size for every symbol).
- `HIDE ▴` closes the order details pod and the keypad; the values stay in
  the chips.
- Keypad (only while a field is focused; it opens between the order details
  pod and the quote block): width 176 dp, 3 columns `1 2 3`, `4 5 6`,
  `7 8 9`, `. 0 DEL`; keys 24 dp tall, 3 dp gaps, then a full-width `DONE`
  bar 24 dp. Keys and DONE are solid rounded chips. `DEL` removes the last
  character. Tapping another field moves the focus and keeps the keypad.
  `DONE` closes the keypad; local validation runs and the math line shows any
  error. No EditText, no system keyboard.
- If the pod is taller than the space beside the pill (for example with the
  keypad open near the bottom), `positionCard()` moves it up; the pod stays
  clamped inside the screen and the pill stays docked.

#### Pair picker (compact)

Tap the pair chip → a 176 dp wide list at the ticket position (same window,
transparent gaps, each row solid navy). Up to 5 rows show at once; scroll
for the rest (watch list up to 12). Header chips `WATCH LIST` and `×`. Each
row is 30 dp: symbol (bold) and state (`OPEN` green / `CLOSED` amber) on the
first line; `bid / ask` (or `—`) on the second line. Closed rows are still
selectable (the ticket then shows CLOSED and BUY/SELL stay dimmed). Tap a row
→ back to the resting ticket with that pair. The pair is saved in prefs
(`trade_pair`); if it is not in the watch list, use the first watch pair.

#### Arm confirm (compact)

A small solid navy box, 190 dp wide and about 62 dp tall, at the ticket
position: `Turn trading ON for SIM-MXVC10Y1F1FC (demo)?` then `[ CANCEL ]`
and `[ TURN ON ]`. `TURN ON` posts `{action:"arm", on:true}`; the buttons
dim while the request runs; success returns to the ticket with `ON`.

### 3. Confirm sheet (compact)

Opened by BUY or SELL after local validation. A new `clientOrderId` is made
(`btmm-<base36 ms>-<4 hex>`, e.g. `btmm-m4z1ab-7f3c`) and kept until the
result. A compact solid navy box, **196 dp wide and about 215 dp tall**, at
the ticket position; no keypad. It is a small dialog, not a full-screen card,
so the chart around it stays visible.

```text
[ CONFIRM ORDER ]                       [ × ]
[ BUY ] 0.10 BTCUSD
Account  SIM-MXVC10Y1F1FC (demo)
Type     Market · price at fill can change
Quote    49,946.82 / 49,951.20 · 17:12 ET
Stop     49,451.20  (-500 pips)      [or OFF]
Target   50,951.20  (+1000 pips)     [or OFF]
R:R      1:2                        [when both set]
This sends a real order to your E8 SIM account.
[ CANCEL ]                 [ CONFIRM BUY ]
```

- `×` / `CANCEL` / Back returns to the ticket; no request is sent.
- `CONFIRM BUY` / `CONFIRM SELL` posts `{action:"order", clientOrderId,
  accountName, symbol, side, lots, sl, tp}` (`accountName` is the account the
  sheet was built on; see the account gate in Server design). The buttons are
  disabled and the sheet shows `SENDING ORDER...` until the reply. Outside
  tap and Back are ignored while the request is in flight.
- If the quote or market state changed since the ticket, the sheet still
  shows the values it was built from; the server rechecks fresh and may
  reject. The result sheet shows the server message.
- A 400/409 gate reply (for example `Active account changed`) closes the
  confirm, returns to the ticket and shows the message in the amber strip;
  no order was sent.

### 4. Result sheet (compact)

A compact solid navy box, **196 dp wide**, about 170 dp tall for FILLED /
ACCEPTED / NOT PLACED, about 200 dp for UNKNOWN.

- **ORDER FILLED** (green header, check mark): `BUY 0.10 BTCUSD · #864b9223`,
  `Filled at 49,951.20 · 17:12 ET`, `Stop 49,451.20 · Target 50,951.20`
  (or `OFF`), then full-width `[ DONE ]` → fresh ticket view. Order id is
  the first 8 chars of the E8 id. Fill price shows only when E8 returned it.
- **ORDER ACCEPTED** (blue header): `BUY 0.10 BTCUSD · #id`, E8 status (for
  example `MATCHING`) and `Check open positions in E8.` Then `[ DONE ]` →
  ticket.
- **ORDER NOT PLACED** (red header): E8 message (max 240 chars) and
  `No order was placed.` Then `[ DONE ]` → ticket. A new BUY/SELL tap creates
  a new confirm with a new `clientOrderId`.
- **ORDER STATUS UNKNOWN** (amber header): `E8 did not answer in time, or
  the status is not known. Check E8 before you try again.` Two buttons:
  `[ CHECK ORDER ]` and `[ DONE ]`. `CHECK ORDER` posts `{action:"reconcile",
  clientOrderId}` and dims to `CHECKING...`; when a match is found the sheet
  switches to FILLED / ACCEPTED / NOT PLACED. If the check finds nothing it
  stays UNKNOWN with `E8 has no order with that id yet. Check E8 again.`
  `[ DONE ]` → ticket. No automatic retry is ever sent.
- If the app loses the server reply after confirming (read timeout), it shows
  the UNKNOWN sheet with that `clientOrderId`; `CHECK ORDER` asks the server
  to reconcile. A new order always needs a new confirm tap and a new id.
- No server gate message is shown as UNKNOWN: a 409/400 reply returns to the
  ticket and shows the message there; no order was sent.

### 5. Refresh and errors

- On opening TRADE, show a compact solid chip `Loading...` (about 176 x 40
  dp) and call `GET /api/trade-panel` on a background thread.
- While the ticket (with or without the order details pod or keypad) or pair
  picker is open, poll the view every 10 s. Updated quotes/account data
  replace the old values; typed lots/SL/TP, the open pod, the active field
  and the keypad state are kept.
- Do not poll while the confirm sheet is open, while sending, or on the
  result sheet (except after a result/arm action refreshes once).
- **Late reply guard:** each view fetch carries a generation number. A reply
  is applied only when trade mode is still open, the generation is still the
  latest, and the screen is still the ticket (including the order details
  pod or keypad) or pair picker (or loading). Opening the confirm sheet,
  starting a send, showing a result, arming, using Back or closing the menu
  bumps the generation. A poll that returns late can never overwrite the
  confirm, sending or result screen. This is a pure helper in `TradePanel`
  with a JVM test.
- Server unreachable: show `Server not reachable · <error>` in the amber
  strip, keep the last values, disable BUY/SELL.
- E8 not ready (no key, no active account, rate limit): show the server
  reason in the amber strip; disable BUY/SELL. Arming stays possible only
  with a valid active SIM account.
- Back behavior, one level at a time: keypad open → close the keypad; order
  details pod open → close the pod; pair picker, arm confirm, confirm sheet
  or result sheet → ticket (while sending, Back does nothing); ticket →
  category menu.
- Outside tap (v3.53): outside touches go to the chart or app below (the
  trade window wraps only the panel, `WRAP_CONTENT` +
  `FLAG_NOT_TOUCH_MODAL`). The panel and the ticket stay open on every
  screen. Close the panel with the x chip; Back steps back one level at a
  time while the panel has focus.

### 6. AI Desk menu interactions

- `AiDeskService` gets `MODE_TRADE` (4) and trade sub-screens: ticket (with
  the order details pod and keypad as flags), pair picker, arm confirm, order
  confirm, sending, result. The ticket and order details pod are not separate
  screens for polling: they are one ticket screen.
- **No dim, click-through outside the panel (v3.53):** in `MODE_TRADE`,
  `menuRoot.setBackgroundColor(Color.TRANSPARENT)` instead of `SCRIM`; the
  window is `WRAP_CONTENT` × `WRAP_CONTENT` with
  `FLAG_LAYOUT_IN_SCREEN | FLAG_NOT_TOUCH_MODAL`, placed at the card x / y
  and moved by `positionCard()` when the card size or clamp changes. AI Desk
  and DASHBOARDS keep the full-screen dim. The chart or app behind the trade
  pod stays visible, and touches outside the panel go to the app below, so
  the user can pan the chart while the ticket stays open. Touches inside the
  panel (including gaps) stay on the panel.
- The pod sits next to the docked pill with the same `positionCard()` code
  and clamping; when it grows (order details pod, keypad) near the bottom it
  moves up. The pill stays docked and visible.
- `onCategory("trade")`: log the `cat` tap as `which:"trade"`, open
  `MODE_TRADE`, start the trade fetch.
- The live strip poll (`GET /api/desk/state`) runs only in `MODE_AI` and
  `MODE_DASH`; trade mode uses its own 10 s view poll. Closing the menu stops
  both polls.
- Existing AI Desk tap log accepts `which:"trade"` in `alerts/ai_desk.mjs`
  and labels it `AI Desk menu · TRADE`. Add `"trade"` to `DESK_CAT_WHICH`.
  No other tap keys change.
- No new edge tab, no new overlay widget, no new Android permission.

## Server design

### New module: `alerts/trade_panel.mjs`

Owns the KV doc, view, gates, E8 order call, idempotency and result parsing.
No HTML page.

Constants:

```js
TRADE_PANEL_KEY = "trade_panel"
TRADE_PANEL_VERSION = 1
TP_MIN_LOTS = 0.01
TP_MAX_LOTS = 5.00          // hard cap per order (lots)
TP_LOT_STEP = 0.01
TP_MIN_DAILY_ROOM_PCT = 2   // percentage points still available
TP_SIM_ONLY = true
TP_ORDER_TIMEOUT_MS = 35000
TP_ATTEMPTS_MAX = 20        // kept in the KV doc
TP_VIEW_ATTEMPTS = 5        // sent in the view
TP_ACCOUNT_CACHE_MS = 15000 // view cache for account limits
TP_ASSET_CACHE_MS = 60000   // view cache for asset open state
TP_ORDER_PAGE_SIZE = 20     // history lookup for clientOrderId
```

KV doc (`trade_panel`):

```json
{
  "v": 1,
  "enabled": false,
  "updatedAt": 0,
  "attempts": [
    {
      "clientOrderId": "btmm-m4z1ab-7f3c",
      "at": 1798390000,
      "accountId": "2c8a",
      "accountName": "SIM-MXVC10Y1F1FC",
      "symbol": "BTCUSD",
      "side": "BUY",
      "lots": 0.1,
      "sl": null,
      "tp": null,
      "status": "placing | filled | accepted | rejected | unknown",
      "orderId": "",
      "fillPrice": null,
      "e8Status": "",
      "msg": "",
      "updatedAt": 1798390001
    }
  ]
}
```

- `enabled` defaults to false. Arm ON/OFF updates it. Attempts keep the
  newest last, capped at `TP_ATTEMPTS_MAX`.
- Normalize on read; bad or missing doc gives `{v:1, enabled:false, updatedAt:0,
  attempts:[]}`.

### Active account and SIM rule

- Active account id = `activeAccountId` from `readTradePlan(env)` /
  `tradePlanView`. Do not use "first active account" from E8; use the account
  selected on `/trade-plan`.
- Account number comes from the trade-plan `accounts` list (`name` field,
  e.g. `SIM-MXVC10Y1F1FC`). If the id is missing or has no account number,
  block and show `No active account in Trade Plan`.
- Block unless the account number starts with `SIM-` (`kind` = `SIM` vs
  `LIVE`). Build 1 is hard-locked to SIM; a live account shows `SIM only in
  this build`.
- Call `e8_account_limits({accountId})` for the live check. Block unless
  `status === "ACTIVE"` and `breached.daily`, `breached.total`,
  `breached.margin` are all false.
- Block unless `room.dailyPct` is a finite number and `>= 2.0` (percentage
  points). `null` or missing = block (`Daily loss room is not available from
  E8`). This fails closed.
- Always pass `accountId` explicitly to every account-scoped E8 call.

### View: `tradePanelView(env, st, now, opts)`

Used by `GET /api/trade-panel`. Returns:

```json
{
  "ok": true,
  "v": 1,
  "now": 1798390000,
  "simOnly": true,
  "enabled": true,
  "killOff": false,
  "account": {
    "name": "SIM-MXVC10Y1F1FC", "kind": "SIM", "status": "ACTIVE",
    "balance": 199124.78, "equity": 199124.78, "currency": ""
  },
  "limits": {
    "dailyRoomPct": 4.0, "totalRoomPct": 5.56,
    "maxDailyLossPct": 4, "maxTotalLossPct": 6,
    "breached": false, "positionsCount": 0,
    "minLots": 0.01, "maxLots": 5.0, "minDailyRoomPct": 2.0
  },
  "watch": [
    {
      "e8": "BTCUSD", "name": "BTCUSD", "pip": 1, "prec": 2,
      "bid": 49946.82, "ask": 49951.2, "live": true,
      "marketOpen": true, "nextOpenLabel": null
    }
  ],
  "reason": null,
  "attempts": [ "... newest 5 attempts ..." ]
}
```

- Watch list and pips/precision come from the existing `watchList(st)` helper
  (`alerts/trade_manager.mjs`). No new pair list.
- Bid/ask come from `ticksView(st, now)` (fresh 7-minute window); stale or
  missing quotes give `bid:null, ask:null, live:false`. No price is invented.
- `marketOpen` / `nextOpenLabel` come from `e8_trade_asset_get({symbol})` per
  watch pair. Cache asset info for 60 s (module cache, per symbol; view uses
  cache; order POST always calls fresh). A failed asset call gives
  `marketOpen:null`; the app disables the ticket for that pair.
- Account/limits are cached for 15 s for the view. If the E8 call fails, set
  `account`/`limits` to null (or keep the previous snapshot for that response
  only if clearly marked? simpler: null) and `reason` to the error; the app
  disables BUY/SELL. The arm chip also needs a valid account.
- If kill switch is OFF: `killOff:true`. If `doc.enabled` is true while kill
  is OFF, auto-disarm: set `enabled:false`, save, log once
  `trade panel: disarmed (kill switch OFF)`. `enabled` in the view is always
  false when `killOff` is true.
- `reason` is null when everything needed for trading is fine; otherwise one
  short text (for example `No active account in Trade Plan`, `SIM only in
  this build`, `Trading switch is OFF`, `Kill switch is OFF`, E8 error).
  The app uses server booleans and account data for per-pair state; the server
  still enforces every gate on order.
- Tests must be able to inject fake E8 calls, clock and cache (clear cache or
  pass `opts.noCache`).

### Arm action

`POST /api/trade-panel` `{ "action": "arm", "on": true | false }`.

- `on:false`: save `enabled:false`, return view. Always allowed.
- `on:true`:
  - Kill switch OFF → 409 `Kill switch is OFF: turn it ON on the home screen
    widget.` (`KILL_MSG`).
  - Resolve active account, require SIM + ACTIVE + not breached + daily room
    not low (fresh E8 limits). If not, 409 with the reason. (Market may be
    closed; arming is still allowed.)
  - Set `enabled:true` and save. Log
    `trade panel: arm ON for SIM-MXVC10Y1F1FC` / `arm OFF for ...`.
  - Return view with `ok:true`.
- Bad body → 400 `Bad request: send { action: "arm", on: true|false }`.

### Order action

`POST /api/trade-panel` body:

```json
{
  "action": "order",
  "clientOrderId": "btmm-m4z1ab-7f3c",
  "accountName": "SIM-MXVC10Y1F1FC",
  "symbol": "BTCUSD",
  "side": "BUY",
  "lots": 0.1,
  "sl": null,
  "tp": null
}
```

Validation and gates, in this order. Any failure returns JSON `{ok:false,error}`
with 400/409 and places nothing:

1. Server loopback only (`x-btmm-local: 1`), checked before the body.
2. Body is an object; `action === "order"`.
3. `clientOrderId` matches `/^btmm-[a-z0-9-]{8,40}$/`; no reserved prefixes
   (`liq-`, `tourn-`, `tilt-`, `dp-`, `auto-close-`, `tp-`, `sl-`).
4. One order at a time: module-level `orderBusy` flag; if set → 409
   `Another order is being sent. Wait.` (phone_server's state lock also
   serializes writes).
5. Trading switch ON (`doc.enabled === true`) and kill switch not OFF.
6. Active account rule (SIM, ACTIVE, no breach, daily room >= 2.0) from fresh
   `e8_account_limits`; use explicit accountId.
6a. `accountName` from the body must equal the active account name shown in
   the view the confirm sheet was built from. If it differs (the Trade Plan
   account was switched between view and send) → 409 `Active account changed.
   Check the ticket again.` No order is sent. The confirm sheet can never
   place on a different account than the one it showed.
7. `symbol` is in the watch list (`st.selected`), not starting with `HL_`
   (Classic Markets only).
8. `side` is `BUY` or `SELL`.
9. `lots` is a finite number `0.01..5.00` in steps of `0.01` (2 decimals).
10. Optional `sl` / `tp`: null, or finite number > 0. Price direction uses a
    fresh E8 quote fetched for this symbol (E8 terminal ticks endpoint, HTTP
    GET, 8 s timeout):
    - BUY: `sl < ask` (when set), `tp > ask` (when set)
    - SELL: `sl > bid` (when set), `tp < bid` (when set)
    - No fresh bid/ask → 409 `No live quote for <symbol>. Try again.`
    - Wrong side → 400 `Stop loss must be below the ask` / `Take profit must
      be above the ask` (BUY), mirrored for SELL.
11. Fresh `e8_trade_asset_get({symbol})`: require `isMarketOpen === true`;
    else 409 `Market closed: <nextOpenLabel or "market is closed">`.
12. Duplicate protection:
    - If `doc.attempts` already has this `clientOrderId`: do not call E8
      place. If the order is in flight (`orderBusy`) → 409 `Order is still
      being placed. Wait.` If the attempt is final (`filled`/`accepted`/
      `rejected`), return 200 with the existing attempt and `duplicate:true`.
      If the attempt is `unknown`, or a stale `placing` record from an earlier
      server run, run one reconcile lookup; if found update it, else keep/mark
      `unknown`, and return 200 with `duplicate:true` and that attempt.
    - Call `e8_orders_list({accountId, symbol, page:1, pageSize:20})` (no
      status, newest first) and look for the exact `clientOrderId`. If found,
      record that order as an attempt and return 200 with `duplicate:true`; do
      not place. If this lookup call fails → 502 `Could not check open
      orders. No order was placed. Try again.` and do not call place.
13. Set `orderBusy = true` before the first `await` of this action and clear
    it in `finally`. Append an attempt with `status:"placing"`, `accountId`,
    `accountName` and save the doc **before** the E8 call. Log one line:
    `trade order: SIM-MXVC10Y1F1FC BTCUSD BUY 0.10 SL off TP off client
    btmm-... -> placing`.
14. Call `e8_order_place` with exactly:
    ```json
    {
      "accountId": "<active>",
      "symbol": "BTCUSD",
      "side": "buy",
      "type": "market",
      "amount": 0.1,
      "clientOrderId": "btmm-m4z1ab-7f3c",
      "stopLoss": 49000.0,
      "takeProfit": 51000.0
    }
    ```
    Omit `stopLoss` / `takeProfit` when null. No `leverage`, no `slippage`, no
    `slAmount`/`tpAmount`, no `limitPrice`. Use `e8Call` with
    `timeoutMs: 35000` (AbortController; add an optional 4th `opts` argument to
    `e8Call` in `worker.mjs`; existing callers unchanged).

Result handling:

- **Success:** extract order from payload shapes: top level, `order`, or
  first of `orders`; accept fields `id`/`orderId`, `status`, fill price from
  `fillPrice`/`avgFillPrice`/`price`, `clientOrderId`. If an order id is
  present, optionally call `e8_order_get({orderId})` once to confirm the final
  status/fill; failure keeps the place reply. Map E8 status:
  `FILLED`/`SETTLED` → `filled`; `PENDING`/`VALIDATED`/`MATCHING` →
  `accepted`; `REJECTED`/`FAILED` → `rejected` with the payload's
  `error`/`reason`/`message` text copied to `msg` (max 240 chars). Save
  attempt with id, status, fill price (if any).
  - If success has no order id, run reconcile; if no match (or the lookup
    fails), set `unknown` with message `E8 accepted the call but returned no
    order id. Check E8.`
- **Error classes:** `e8Call` is extended (see E8 call helper below) so a
  caught error carries `httpStatus` and `errKind` (`http` | `rpc` | `result`
  | `timeout` | `network` | `parse` | `empty`).
- **Clear E8 rejection** (definite "not placed"): HTTP 4xx except 408 (so
  400/401/403/404/409/422/429 count), `Insufficient permissions`, and known
  refusal texts or codes: market closed, trading disabled / paused, symbol
  not permitted, invalid volume / amount / lots, insufficient margin or
  funds, leverage not allowed, invalid stop loss or take profit. These save
  the attempt as `rejected` with the E8 message (max 240 chars). Do not run
  reconcile for a clear rejection. Return 200 with the attempt.
- **Unknown outcome** (the order may exist): request timeout (the 35 s
  abort), network error, HTTP 5xx, HTTP 408, non-JSON or empty reply, and
  any error text or code that is not in the clear rejection list. Save
  attempt `unknown`, run one reconcile lookup by `clientOrderId`
  (`e8_orders_list` as above) with a 10 s timeout. If found, update to that
  order's status/id. If not found, or the lookup fails, keep `unknown` with
  message `Order status unknown. Check E8 before you try again.` Return 200
  with the attempt. Never call `e8_order_place` a second time.
- **KV write fails before the E8 call:** return 502, do not call E8.
- Save the updated doc after every outcome; cap attempts.
- Log one outcome line, for example
  `trade order: SIM-MXVC10Y1F1FC BTCUSD BUY 0.10 -> filled 864b9223 @ 49948.1`
  or `... -> rejected: ORDER_MARKET_CLOSED` or `... -> unknown (client
  btmm-...)`. Never log the API key, UI key or full account id.
- Order POST returns HTTP 200 on any reached-E8 result (including rejected
  and unknown) with the full view plus `attempt` (the new attempt) and
  `duplicate:false`. Pre-E8 gate errors return 400/409 with `{ok:false,error}`.

### Reconcile action

`POST /api/trade-panel` `{ "action": "reconcile", "clientOrderId": "..." }`.

- Find the attempt in the doc. If missing → 404 `No order attempt with that
  id.`
- If already final (`filled`/`accepted`/`rejected`), return 200 with the view
  (no E8 call needed).
- If the order is in flight (`orderBusy`) → 409 `Order is still being placed.
  Wait.` A `placing` row with `orderBusy` false is a stale record from an
  earlier server run and is treated like `unknown`.
- If `unknown` (or stale `placing`): call `e8_orders_list({accountId: attempt
  .accountId, symbol: attempt.symbol, page:1, pageSize:20})` using the
  account stored in the attempt (not today's active account, so a later
  account switch cannot hide the order). Match `clientOrderId` exactly. If
  found, update attempt status/id/fill; if not found or the lookup fails,
  keep `unknown` with `E8 has no order with that id yet. Check E8 again.`
  (lookup failure) / the existing message (no match). Return 200. Never
  place an order. Log `trade order: ... reconcile -> <status>`.
- Return view + `attempt`.

### Routes in `alerts/worker.mjs`

Single route `/api/trade-panel`, GET and POST:

- Loopback only: require `request.headers.get("x-btmm-local") === "1"` for
  both GET and POST. Otherwise 403 `Forbidden: only the trade panel on this
  phone can use this route.` No `x-ui-key` path, no page HTML, no CORS.
  (phone_server strips an incoming value and sets the header only for real
  loopback calls; direct worker tests pass the header.)
- GET: load state (same fallback as `/api/trade-manager`: `st` with
  `selected`, `symbols`, `h1charts`, `ticks`); return `tradePanelView`.
- POST: parse JSON object; call `tradePanelPost(env, st, now, body)`; log the
  returned `log` line with `console.log`; return its status/body.
- No `/trade` page route. No changes to `phone_server.mjs` routes.
- Add `which:"trade"` to `DESK_CAT_WHICH` in `alerts/ai_desk.mjs`; label
  `AI Desk menu · TRADE` in `deskTapLabel`. Nothing else in AI Desk changes.

### E8 call helper changes in `alerts/worker.mjs`

Extend `e8Call(env, tool, args, opts)` so order errors can be classified.
Existing callers pass no `opts` and keep their current behavior and messages.

- `opts = { timeoutMs }` (optional; default none/current). Use an
  `AbortController`; on abort throw `Error(tool + ": timeout")` with
  `errKind:"timeout"`. Network failures (fetch reject) get `errKind:"network"`.
- Timeout and network errors are marked `unknownOutcome = true`.
- HTTP non-2xx (except the existing 401/403 fatal and 429 messages): throw
  with `httpStatus: res.status`, `errKind:"http"`; 408 and 5xx are
  `unknownOutcome`, other 4xx are definite. 429 keeps its text, gets
  `httpStatus:429`, definite (the request was refused).
- JSON-RPC `data.error`: keep the current message and `fatal` flag for
  `Insufficient permissions`; add `errKind:"rpc"`, `rpcCode` if present.
- `result.isError === true`: read the error text from `content[0].text` or
  the payload; throw with `errKind:"result"` and the text.
- Non-JSON and empty results: `errKind:"parse"` / `"empty"` (unknown
  outcome for an order call unless the text is a known refusal).
- `e8Call` never logs the key or the Authorization header.

The trade panel helper `classifyE8Error(e)` returns `"rejected"` only for
`Insufficient permissions`, definite HTTP 4xx, or the known refusal texts and
codes listed in Result handling; everything else is `"unknown"`. Tests cover
both classes and the existing callers' behavior (a plain `e8Call(env, tool,
args)` error message is unchanged).

### Example error texts

- `Trading is OFF. Tap OFF to turn it on.`
- `Kill switch is OFF: turn it ON on the home screen widget.`
- `No active account in Trade Plan.`
- `SIM only in this build.`
- `Daily loss room is low: 1.20% left (need 2.00%).`
- `Pair is not in the watch list.`
- `Market orders support Classic Markets symbols only.`
- `Lots must be 0.01 to 5.00 (2 decimals).`
- `Market closed: Opens Mon 01:05 EET.`
- `No live quote for BTCUSD. Try again.`

## App design

Files (plain Java, package `com.btmmhack.adrwidget`):

- **New `TradePanel.java`** — pure helpers, no Android view:
  - constants: min/max lots, step, status chip texts, order status strings;
  - parse view JSON from `GET /api/trade-panel` into a small model (account,
    limits, watch rows, enabled/killOff/reason, attempts);
  - `clientOrderId(long nowMs, int rand)` → `btmm-<base36>-<4 hex>`;
  - lots/price input parsing and validation; pips and R:R math; SL/TP
    direction check against watch bid/ask;
  - `orderJson(...)` (includes `accountName` from the view the confirm was
    built on), `confirmLines(...)`, `resultLines(...)` for the sheets;
  - helpers for `stateChip(...)`, `canOpenConfirm(...)` and
    `shouldApplyView(modeTrade, screen, replyGen, curGen)` for the late-reply
    guard;
  - compact pod helpers: `spreadPips(bid, ask, pip)` → 1 decimal on the
    ask − bid spread (null when no quote); `stepLots(text, dir)` → 0.01 step,
    clamp 0.01..5.00; `shortPrice(text, maxChars)` for the 44 dp chips;
    `fieldError(side, lots, sl, tp, bid, ask)`; `podTapTarget(...)` mapping
    a chip name to the next screen/focus state.
- **New `TradePanelOverlay.java`** — builds the overlay views in code with
  the same styling helpers as `AiDeskOverlay`:
  - the compact 176 dp trade pod: header chips, quote blocks + blue spread
    block, red SELL / green BUY, field chips, tiny footer lines, amber reason
    strip; each control is its own solid rounded `GradientDrawable` and the
    container has no background (transparent gaps);
  - order details pod and compact keypad shown only while open/focused;
  - compact solid boxes for the pair picker (176 dp list), arm confirm,
    confirm sheet and result sheet (190-196 dp wide); loading chip;
  - custom numeric keypad and text rows; no `EditText`, no outer ticket card;
  - calls back into `AiDeskService` callbacks (`onTradePair`, `onTradeField`,
    `onTradeKey`, `onTradeDone`, `onTradeArm`, `onTradeSide`,
    `onTradeConfirm`, `onTradeCancel`, `onTradeBack`, `onTradeResultDone`,
    `onTradeReconcile`, `onTradeToggleForm`, `onTradeStepLots`,
    `onTradeClearField`, `onTradeHideForm`).
- **`AiDesk.java`** — add `TAP_CAT` `which` value `trade` via
  `DESK_CAT_WHICH`/client constant if needed; keep existing page helpers.
- **`AiDeskOverlay.java`** — add `IconView.K_TRADE` (up/down arrows) and the
  third `catRow("TRADE", "market order \u00b7 SIM", K_TRADE, 2, ...)` that
  calls `svc.onCategory("trade")`. Update the class comment (3 rows).
- **`AiDeskService.java`** — `MODE_TRADE`; trade state object (view JSON,
  pair, lots string, SL string, TP string, active field, form open flag,
  keypad open flag, screen, client order id, sending flag, error, pending
  action); transparent root background in `MODE_TRADE` (no SCRIM); loading
  and 10 s polling (`exec` + `main`); arm/order/reconcile POSTs; keep typed
  values and open pod/keypad on refresh; outside-tap and Back rules from
  section 5; block Back/outside tap while sending; update `onCategory`
  mapping, buildCard, strip poll condition, closeMenu cleanup, logOpen mode
  name.
- **`Api.java`** — `getTradePanel(ctx)` (GET, 8 s connect / 15 s read) and
  `postTradePanel(ctx, json, readMs)` (POST, 8 s connect; caller picks the
  read timeout: arm 15 s, order 75 s, reconcile 30 s; returns `PostResult`
  with HTTP status + body or error, like `postKillSwitch`). The 75 s order
  read timeout covers the server's worst case (prechecks + 35 s place timeout
  + lookup + view). Update `USER_AGENT` to `btmm-adr-widget/3.52`.
- **`build.sh`** — defaults `VERSION_CODE=74`, `VERSION_NAME=3.52`.
- **`test/TradePanelJvmTest.java`** — pure helper checks (client id format,
  lots/price validation, pips/R:R, SL/TP direction, view JSON parse, confirm
  and result text, state chip, late-reply guard, order JSON with accountName,
  spread pips, lots step clamp, short price, pod tap mapping, form/keypad
  open flags keep values).
- No manifest change, no new permissions, no resources (all views in code).

Settings saved in app prefs: `trade_pair` (selected E8 pair) and `trade_lots`
(last lots used after a successful order; initial `0.01`). SL/TP are never
saved. `clientOrderId` lives only in the current confirm/result state.

## Tests

New `alerts/trade-panel-test.mjs` (local, fake E8 and fake ticks; no network):

1. Pure helpers: lots 0.01..5.00, step 0.01, rejects 0, 5.01, 0.015, NaN;
   optional SL/TP null ok; BUY/SELL direction checks; pips and R:R; client id
   pattern and reserved prefixes.
2. View: watch list from state, quotes only when fresh, asset cache open/closed
   + next open label, account limits fields, kill switch auto-disarm, enabled
   flag, attempts list, E8 error reason.
3. Arm: ON with valid SIM, OFF always, kill switch 409, live/breached/low-room
   account 409, bad body 400, no E8 order call.
4. Gates on order: trading OFF, kill OFF, no active account, live account,
   breached, daily room low/null, symbol not in watch list, `HL_` symbol, bad
   side, lots over max/step, market closed, no quote, SL on wrong side, TP on
   wrong side.
5. Order success: exact `e8_order_place` arguments (no leverage/slippage/
   limitPrice, optional SL/TP omitted when null), filled/ accepted/rejected
   mapping, attempt persisted, log line.
6. Duplicate/timing: same `clientOrderId` in local attempts returns existing
   and does not call place; same id in E8 orders history found and not placed;
   in-flight 409; timeout → history finds order → filled; timeout → no match →
   unknown and only one place call; clear E8 rejection → rejected without a
   reconcile lookup (test both clear and unknown error classes, including
   `result.isError`, 429, 403, 500 and abort); KV write fail before place →
   502, no E8 call; pre-place duplicate lookup failure → 502, no place call.
6a. Account gate: wrong `accountName` → 409 and no E8 place call; matching
   name passes; a stale `placing` row is reconciled without a second place.
7. Reconcile action: missing id 404; in-flight 409; unknown found → filled;
   unknown not found stays unknown; lookup failure stays unknown; stale
   `placing` row is looked up; uses the attempt's stored `accountId` even
   after the active account changes; final returns without E8; never calls
   place.
8. Routes behind `createApp`/worker: GET/POST loopback 200; no header 403 for
   GET and POST; `x-ui-key` alone 403; no `/trade` page (404); order route
   with loopback header works; `phone_server` sets the loopback header (existing
   pattern, direct worker test).
9. AI Desk tap: `which:"trade"` accepted and labeled; existing tap keys still
   pass.
9a. `e8Call` opts: timeout abort throws `errKind:"timeout"` with
   `unknownOutcome`; 500 is unknown; 429/403 are definite; JSON-RPC error
   keeps its message; `result.isError` throws; existing two-argument calls
   still work.
10. Regression: existing tests that check worker routes/tap keys still pass.

Android checks:

- Build APK with `bash android/btmm-adr-widget/build.sh`.
- Run existing JVM tests (`AiDeskJvmTest`, `KillSwitchJvmTest`,
  `TradePlanJvmTest`, `DashJvmTest`, `WidgetOverlayJvmTest`,
  `PrivateTabsJvmTest`, `MasterPatternJvmTest`, `MiniCandlesJvmTest`,
  `BoxJvmTest`) and the new `TradePanelJvmTest`. Update `AiDeskJvmTest` only
  for new pure constants if added.
- Run `widget-layout-test.mjs` (no layout files change).

## Preview drawing

`btmm_desk/tools/mock_trade_panel.py` draws `shots/preview_trade_panel_overlay.png`
(design only, PIL, not a phone screenshot): AI Desk menu with the TRADE row,
compact ticket on a chart with no dim, order details pod with the keypad,
confirm sheet and result sheet. Example data, clearly marked.

## Deploy plan (after user says go)

1. Server: backup the changed phone files (`*.bak-tradepanel`); upload
   `alerts/trade_panel.mjs`, `alerts/worker.mjs`, `alerts/ai_desk.mjs`;
   `node --check`; restart `btmmhack-server`.
2. Live read-only checks on the phone: `GET /api/trade-panel` (SIM account,
   limits, watch list, market states; no order), loopback-only refusal from
   non-loopback test, arm ON/OFF (no order), test AI Desk tap `which:trade`.
3. App: build v3.52 (code 74), verify signature/badging; backup the old APK;
   copy the new APK to `~/btmmhack-adr-widget/` and downloads; open the
   installer with `termux-open`.
4. User step: tap Update, open AI Desk > TRADE, arm trading on SIM, test with
   small lots (0.01) when the market is open. The assistant places no test
   order unless the user asks for one.
5. Docs: `alerts/README.md`, root `README.md`, `btmm_desk/README.md`,
   `termux-link/README.md`, `termux-link/STATUS.txt`, `TODO.md` (new item for
   the AI Desk trade panel), this spec status line. Mention the SIM-only
   limit, manual market orders, no pending/close, and what was not seen (the
   phone screen itself).

## Risks and limits

- E8 key scope: the key sees `e8_order_place` in `tools/list`; an actual
  order call may still return "Insufficient permissions" if the key lacks
  `trade:execute`. That result is shown as `ORDER NOT PLACED`; fix by using a
  key with the scope (no key handling in the app or the overlay).
- Market orders are immediate but price can move between the confirm sheet and
  the fill. The confirm sheet says so. Slippage uses the E8 account setting.
- A timed-out order can fill later. The app shows UNKNOWN and `CHECK ORDER`;
  it never resends.
- Build 1 is SIM only; later live-account use needs an explicit change and a
  fresh review.
- Not seen until the user tests: the panel on the phone screen, the compact
  pod over another app, the keypad inside the overlay window, a real SIM
  fill, the confirm/result sheets.
- No orders are placed during build, deploy or tests.

## What is left to the builder

Settled above: placement, order types, safety limits, API routes, KV shape,
E8 call arguments, UI layout, confirm/result flows, test list, deploy plan.
The builder may settle wording, spacing, colors, helper names and the exact
attempt JSON field names; none of those change what the user gets.

## Build and deploy log (2026-12-27)

- Server: `alerts/trade_panel.mjs` (new; KV `trade_panel`; view, arm,
  order, reconcile; error classes; one `e8_order_place` call max; never
  retries), `alerts/worker.mjs` (env-bound `e8` adapter for the trade
  panel, `e8Call` optional timeout and error fields, loopback-only
  `GET/POST /api/trade-panel`), `alerts/ai_desk.mjs` (`which:"trade"`,
  label `AI Desk menu · TRADE`). `alerts/trade-panel-test.mjs`: 162 PASS.
  Existing server suites pass. Phone 19:12 UTC: backups
  `worker.mjs.bak-tradepanel` / `ai_desk.mjs.bak-tradepanel`, files
  uploaded, `node --check` OK, `btmmhack-server` restarted. Live checks:
  non-loopback GET 403 (even with spoofed headers); loopback view
  SIM-MXVC10Y1F1FC ACTIVE, balance 199,124.78, daily room 4.00%, BTCUSD
  open with a live quote, other watch pairs closed, attempts []; arm ON
  200 enabled true, arm OFF 200 enabled false; AI Desk tap `which:trade`
  logged with label `AI Desk menu · TRADE`. No order was placed. (First
  live check showed a 401 from E8 limits because the worker passed raw
  `e8Call` without `env`; fixed with an env-bound adapter, redeployed and
  rechecked.)
- App: `TradePanel.java`, `TradePanelOverlay.java`, `AiDeskService.java`
  (`MODE_TRADE`, transparent root, 10 s poll + late-reply guard, prefs
  `trade_pair` / `trade_lots`), `AiDeskOverlay.java` (third row TRADE),
  `Api.java` (`getTradePanel`, `postTradePanel`, UA 3.52), `build.sh`
  74 / 3.52, `test/TradePanelJvmTest.java` (215 checks). Build OK, badging
  74 / 3.52, v2 + v3 signature; APK 308,792 B, sha256
  `43b380b5e60751370545cc8bc506266724f28b195a64303467b27256f21044a1`.
  All 11 JVM tests pass. APK backups `.bak-v351`; copies in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/` match; installer
  opened 19:15 UTC. `MainActivity` help text was not changed (no new
  permission or resource).
- Docs updated: `alerts/README.md`, root `README.md`, `btmm_desk/README.md`,
  `termux-link/README.md`, `termux-link/STATUS.txt`, `TODO.md` (item 23),
  this status line and log.
- Not seen: the user's Update tap, the panel on the phone screen, the
  compact pod over another app, the keypad inside the overlay, the pair
  picker / arm / confirm / result sheets, a lost-reply reconnect, and a
  real SIM fill. The E8 key scope for `e8_order_place` is not tested by a
  real order yet; `Insufficient permissions` shows as ORDER NOT PLACED.

## Follow-up: click-through outside the panel (2026-12-27 19:40 UTC, app v3.53, code 75; server unchanged)

- User report: a tap on the chart outside the trade panel (to move candles
  out from under the buttons) closed the panel and lost the order ticket.
- Change: in `MODE_TRADE` the overlay window is `WRAP_CONTENT` ×
  `WRAP_CONTENT` with `FLAG_LAYOUT_IN_SCREEN | FLAG_NOT_TOUCH_MODAL`,
  placed at the card x / y. `positionCard()` keeps margins at 0 and moves
  the window when the card size or clamp changes. Outside touches go to the
  chart or app below; the panel, ticket and sub-screens stay open.
  `onMenuOutsideTap()` never closes or cancels the trade panel. The x chip
  closes the panel. AI Desk / DASHBOARDS are unchanged (full-screen dim,
  tap outside closes).
- App files: `AiDeskService.java`, `build.sh` 75 / 3.53, `Api.USER_AGENT`
  3.53. APK 308,792 B, sha256
  `481d689796e16bcfacc92e8e272b80406b4e963a032814ad737345d5215766ee`,
  v2 + v3 signature. All 11 JVM tests pass; `widget-layout-test` 21 layouts
  0 bad. Backups `BTMMAdrWidget.apk.bak-v352` on the phone; new APK copies
  match; installer opened 19:38 UTC. Installed app is still v3.52 until the
  user taps Update.
- Not seen: the update tap and click-through on the phone screen (outside
  touch must pan the chart and keep the ticket). No order was placed.
