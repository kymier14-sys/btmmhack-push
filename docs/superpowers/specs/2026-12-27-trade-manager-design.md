# Trade Manager 4 Lite (item 17): Option C — order checklist + armed plans on a new `/trade-manager` page

Date: 2026-12-27
Status: **built and live** on the phone 2026-12-27 16:50 UTC (user "go" 16:45 UTC). Option C as written, with one arithmetic fix: a SELL plan's break-even level is `entry - bePips` (entry 1.26800, bePips 15 -> 1.26650; the "1.26750" examples below were slips). Build, tests and deploy: `alerts/README.md` (2026-12-27 16:50 UTC).
Preview: `shots/preview_trade_manager_options.png` (panel C), drawing only.
Product reference: Trade Manager 4 Lite (MT4 utility, MQL5 market product 21108).

## Intent

The user picked **Option C — Checklist + armed plans** from the three drawn
layouts (message 2026-12-27 ~16:00 UTC: "option c"). The user gave no answers
yet on the open points of the markup sheet, so this spec uses these calls
(easy to change before the build):

- **Plan typed by hand**: pair (from the 12-pair watch list), side, entry,
  stop loss, take profit as prices (pips show live under the fields), lots by
  hand. No "lots from a risk %".
- **Rule values typed, per plan**, defaults: break-even at +15 pips, trail
  from +20 pips, 10-pip steps. The trailing stop sits `trailStep` pips behind
  the price.
- **Trigger on the live price**: the fresh E8 tick (BUY at bid, SELL at ask);
  if there is no fresh tick, the last 1-minute close. Checked in the same
  2-minute server tick as the other alerts.
- **Web page only first**: new page `/trade-manager` in the web menu (Extra
  tools, like `/portfolio`). No app change, no lines on the Pair Chart widget.

The page and the watcher are **alerts only**: no orders, no close buttons, no
spread check. The phone tells you when price reaches a plan level; you move
the stop in MT4.

## My calls on the checklist rules (change them if you like)

| # | Row | PASS / ON when | FAIL / OFF |
|---|---|---|---|
| 1 | Risk `$40 · 0.02% of $199,125` | risk $ is 1% of the balance or less (when both the balance and the $ value are known); else stop is 1..40 pips | risk over 1% |
| 2 | Reward `$80 · R:R 1:2` | target on the right side and R:R 1:1 or better | R:R under 1:1 |
| 3 | Stop `20 pips (max 40)` | stop is 1..40 pips | stop over 40 pips |
| 4 | Break-even `at +15 pips → SL to entry` | switch `be` ON (and bePips below the target) | OFF (dim); FAIL when bePips is at or past the target |
| 5 | Trailing `from +20 pips · 10-pip steps` | switch `trail` ON (and trailFrom below the target) | OFF (dim); FAIL when trailFrom is at or past the target |
| 6 | Phone alerts `ON · kill switch ON` | alerts master ON and kill switch ON | `Phone alerts OFF` / `Kill switch OFF` (red) |

- Risk `$` uses **$10 per pip per 1.00 lot** for FX pairs quoted in USD
  (6 letters ending `USD` with pip 0.0001: EURUSD, GBPUSD, AUDUSD, NZDUSD).
  Other pairs (GBPJPY, GBPCHF, XAUUSD, BTCUSD, indices) show **pips only**
  (`Risk 20 pips · no $ value for this pair`). The page says this in the help
  panel.
- Balance comes from the existing trade plan sync; if no account is linked:
  `Risk $40 · balance not loaded` (pass when the stop is 1..40 pips).
- The 4 PASS/FAIL rows (1, 2, 3, 6) block saving: the `Arm plan` button stays
  disabled until all 4 show PASS, and the server refuses the same cases. The
  ON/OFF rows (4, 5) are settings, not blockers; at least one of the 3
  switches (`be`, `trail`, `tpsl`) must be on.

## Data

New KV key `trade_manager` (one new key; written only by the page POST):

```json
{
  "v": 1,
  "updatedAt": 1798390000,
  "plans": {
    "GBPUSD": {
      "pair": "GBPUSD", "side": "BUY",
      "entry": 1.268, "sl": 1.266, "tp": 1.272, "lots": 0.2,
      "be": true, "trail": true, "tpsl": true,
      "bePips": 15, "trailFrom": 20, "trailStep": 10,
      "at": 1798390000
    }
  }
}
```

- One plan per pair: a new save for the same pair replaces the old plan.
  `at` = save time (Unix seconds); a new `at` resets the watch state.
- Pairs: only pairs in the current watch list (`st.selected`, max 12). A
  plan whose pair leaves the watch list stays saved but is not watched
  (`watching: false`).
- Watcher state (fired levels per pair) lives in the big state value
  `st.tmAlerts` = `{ v: 1, plans: { "GBPUSD": { at, beFired, tpFired, slFired,
  trailK } } }`, like `st.revAlerts` / `st.mpAlerts`. State of a pair with no
  plan is dropped.
- Prices: the same data as the Pair Chart cards. Fresh tick `st.ticks` via
  `ticksView(st, now)` (already fetched each tick; BUY = bid, SELL = ask);
  else the last 1-minute close `st.symbols[id].price`. Pip size `pip` and
  decimals `prec` from `st.h1charts.symbols[id]` / `st.symbols[id]`.
  No new E8 calls.
- Balance, currency and sync time for the account row: the existing trade
  plan sync (`readTradePlan(env)` + `tradePlanView`).
- Gates: same as the other alert services. Alerts master OFF or kill switch
  OFF: new alerts are recorded with `muted: true`, and arming is blocked
  (POST 409). The three Pair Chart group switches (week / month / asia) do
  not touch the Trade Manager.

## Page layout (phone width 393 dp; wide screens use the same cards wider)

```
[toolbar: logo BTMMHACK | Menu]
Extra tool
Trade Manager (i)
Run the checks, then arm the plan. The server watches price; you move the stop in MT4.
[What this means]
[chip: SIM-MXVC10Y1F1FC  ACTIVE]        Balance $199,125 · Synced 2 min ago

Order checklist (i)                     GBPUSD BUY · 6 checks
(✓) Risk $40 · 0.02% of $199,125               [PASS]
(✓) Reward $80 · R:R 1:2                       [PASS]
(✓) Stop 20 pips (max 40)                      [PASS]
(✓) Break-even at +15 pips → SL to entry         [ON]
(✓) Trailing from +20 pips · 10-pip steps        [ON]
(✓) Phone alerts ON · kill switch ON           [PASS]

Armed plans (i)                     1 plan · 12 watch-list pairs
┌────────────────────────────────────────────────────┐
│ GBPUSD [BUY] 0.20 lots                     +11 pips │
│                NOW 1.26910 (+11)                   │
│ SL 1.26600  ENTRY 1.26800  BE 1.26950  TP 1.27200  │
│ [SL |========= entry → now ===== BE ===== TP]      │
│ ● Next: break-even alert at 1.26950 · 4 pips away  │
│                                             [Clear] │
└────────────────────────────────────────────────────┘
[ + New plan for another pair ]

PHONE ALERT · NEXT (i)
[ BTMMHACK · now
  Trade Manager · GBPUSD
  Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800. ]

Alerts only. You move the stop in MT4. Not financial advice.
Data: Pair Chart prices + E8 balance. Saved on the phone server.
```

Visual rules follow the shared theme (`alerts/ui_theme.mjs`): `body`
background `#0D0B18`, card `#18142B`, card2 `#15112A`, line `#2C2547`; page
accent for `trade-manager`: `--a1:#22D3EE` (cyan) -> `--a2:#60A5FA` (blue),
`--as:rgba(96,165,250,.14)`. Good `#34D399`, bad `#F43F5E`, warn (amber)
`#FBBF24`, blue bar `#60A5FA`, stop red `#F43F5E`, target green `#34D399`,
entry white `#E2E8F0`.

### Page head + account row

- Shell: `shellTop("trade-manager")`, `stepChip("trade-manager")` ("Extra
  tool" chip), `<h1>Trade Manager</h1>`, sub line "Run the checks, then arm
  the plan. The server watches price; you move the stop in MT4.",
  `helpBtn("what")`.
- `<title>BTMMHACK - Trade Manager</title>`.
- Account chip row like `/portfolio`: active account `name` + `status` pill
  (green for ACTIVE, gray otherwise), else "No account linked yet". Right
  side: `Balance $199,125 · Synced N min ago` (balance with the account
  currency, whole dollars with thousands commas; the time from the trade
  plan sync, same wording as `/portfolio`: "just now" under 60 s, N min,
  N h, else the date). No balance: `No balance yet`.

### Order checklist card

- Title "Order checklist" + `infoBtn("checks")`; right caption
  `<PAIR> <SIDE> · 6 checks` (the ticket it checks).
- Which ticket it checks:
  1. the open ticket form (live, updates on every input, no server call);
  2. else the selected armed plan (default: the newest saved plan);
  3. no plan and no ticket: the card shows `No plan yet. Tap + New plan, type
     the ticket, and the checks run here.` and no rows.
- 6 rows, each with a round icon (green tick for PASS / ON, red ✕ for FAIL,
  dim `·` for an empty ticket), the row text (10.8 px) and a right pill:
  `PASS` (green), `FAIL` (red), `ON` (amber), `OFF` (dim).
  Text and values as in the rules table above; examples: `Risk $40 · 0.02%
  of $199,125` (0.02% = 2 dp, under 0.01% shows `<0.01%`), `Reward $80 ·
  R:R 1:2` (R:R `1:2`, one decimal only when not round: `1:1.5`), `Stop 20
  pips (max 40)`, `Break-even at +15 pips → SL to entry`, `Trailing from +20
  pips · 10-pip steps`, `Phone alerts ON · kill switch ON`.
- Ticket not complete yet (empty fields): rows show the text of the missing
  values as `—` with a dim `·` pill, for example `Risk — · balance $199,125`
  -> keep it simple: `Risk —`, `Reward —`, `Stop —`, and the two switch rows
  still show ON / OFF with the typed (or default) pips.

### Ticket form card (New plan / Edit plan)

- Hidden until `+ New plan for another pair` or a plan block is tapped.
  Position: directly under the Order checklist card (so the checks sit right
  above the fields).
- Header: `New plan` or `Edit plan` + `infoBtn("ticket")`; right `Cancel`
  (small ghost button: closes the form, no save).
- Fields (same style as the drawn Option B ticket):
  - Pair: `<select>` of the watch-list pairs (`watch` from the GET view);
    a pair that already has a plan shows `· armed`. Locked (disabled) when
    editing (one plan per pair; use New plan for another pair).
  - Side: two buttons `BUY` / `SELL` (selected = accent fill).
  - 2x2 grid: `Entry`, `Stop loss` (hint under: `−20 pips`), `Take profit`
    (hint: `+40 pips`), `Lots` (hint: `0.20 lots`). Number inputs,
    `inputmode="decimal"`.
  - Strip: `Risk $40 (0.02% of $199,125) · Reward $80` on the left and
    `R:R 1:2` on the right (pips forms for pairs with no $ value:
    `Risk 20 pips · Reward 40 pips`).
  - 3 switch rows (same toggle look as the drawn markups):
    `Break-even [switch] at [15] pips → SL to entry`;
    `Trailing [switch] from [20] pips · [10]-pip steps`;
    `Target and stop [switch]`. The three numbers are 3-digit inputs with
    the defaults 15 / 20 / 10.
  - Buttons: `Arm plan` (primary gradient; **disabled until the 4 PASS/FAIL
    checks show PASS**; while saving `Saving…`) and, when editing an armed
    plan, `Clear` (ghost, red text; removes the plan at once). When the pair
    already has a plan, `Arm plan` reads `Update plan`.
  - Save error line (red) under the buttons: `Cannot save the plan: <error>`.
- A 15 s refresh never overwrites the form: typed values and the open/closed
  state stay in the page.

### Armed plans card

- Title "Armed plans" + `infoBtn("plans")`; right `<N> plan(s) · <M>
  watch-list pairs`.
- One block per plan (card2 background, line2 outline, radius 12), order:
  newest `at` first.
  - Header: pair (bold), side badge (BUY / SELL), `<lots> lots` (2 dp);
    right: signed profit in pips at the live price (`+11 pips` green plus,
    red minus, dim `0 pips`). Done plans show a pill there instead: `TARGET
    HIT` (green) or `STOP HIT` (red).
  - Price track (about 100 dp high, like the mock): one horizontal bar;
    left end = stop, right end = target. Fraction for a value `v`: BUY
    `(v − sl) / (tp − sl)`, SELL `(sl − v) / (sl − tp)` (so SL is always
    left and TP always right). Ticks on the bar: SL (red), ENTRY (white),
    BE trigger (amber, only when `be` is on), TP (green). A blue bar runs
    from ENTRY to the now point; a blue dot with a white ring marks now and
    the tag above reads `NOW 1.26910 (+11)` (clamped inside the track). When
    the price is outside SL..TP the now marker sits on the end of the track.
  - Labels under the bar: `SL 1.26600` (left), `ENTRY 1.26800`, `BE 1.26950`
    (only when `be` on), `TP 1.27200` (right); each centred on its tick and
    clamped inside the track; a label that would touch the one before is
    hidden (priority SL, TP, ENTRY, BE).
  - Next line (amber dot + text): `Next: break-even alert at 1.26950 · 4
    pips away`. Alert names: `break-even alert`, `trailing alert`,
    `take-profit alert`, `stop-loss alert`. Distances are whole pips.
    Other states: `Watch done · Clear or edit the plan to arm it again.`
    (after a target or stop alert); `Pair is not in the watch list · not
    watched.`; `Waiting for price data.`
  - `Clear` small ghost button at the lower right of the block: removes the
    plan at once (it is a watch, not an order). A failed Clear shows `Cannot
    clear the plan: <error>` at the bottom of the card.
  - Tap the block (not Clear): select the plan (accent outline, the
    checklist shows its checks) and open the ticket prefilled (Edit plan).
- Empty: `No armed plans. Tap + New plan and type the ticket.`
- Bottom row: `+ New plan for another pair` (full width, card2, blue text):
  opens the ticket with the pair preset to the first watch-list pair without
  a plan. When every watch-list pair has a plan: `All 12 watch-list pairs
  have a plan` (disabled).

### Next phone alert card

- Title `PHONE ALERT · NEXT` + `infoBtn("alert")`; with no armed plan the
  title is `PHONE ALERT · EXAMPLE`.
- Inside, a phone notification box like the mock: app line `BTMMHACK · now`,
  bold title, body text (amber accent bar at the left).
- With plans: title `Trade Manager · <pair>` and the body text of the next
  alert of the selected plan (or of the plan with the nearest next line when
  none is selected). When every armed plan is done: body `No more alerts for
  the armed plans.`
- Example (no plans): `Trade Manager · GBPUSD` / `Break-even hit: price +15
  pips (1.26950). Move SL to entry 1.26800.`

### Foot + help

- Foot: `Alerts only. You move the stop in MT4. Not financial advice.` and
  `Data: Pair Chart prices + E8 balance. Saved on the phone server.`
- `helpBtn("what")` -> `infoPanel("what", "What this means", …)` bullets:
  checklist (rules above; risk $ = $10 per pip per 1.00 lot for FX pairs
  quoted in USD; PASS = rule met; ON = switch armed); armed plans (typed by
  hand; one plan per pair on the watch list; watched on the live price every
  2 minutes); phone alerts (each level once; trailing again at the next
  step; you move the stop in MT4; the server sends no orders); gates (phone
  alerts master and kill switch must be ON). Card info panels `checks`,
  `ticket`, `plans`, `alert`.

### Errors and refresh

- `GET /api/trade-manager` fails: banner at the top `Cannot load the Trade
  Manager: <error>`; the last good data stays; the banner clears on the next
  good load.
- `POST` errors: `Cannot save the plan: <error>` / `Cannot clear the plan:
  <error>` next to the action; the saved data stays as before.
- Reload both GETs every 15 s and when the tab becomes visible again. The
  open ticket, its typed values and the selected plan stay across reloads.
- No watch-list pairs at all (`watch: []`): the checklist shows the empty
  line, the plans card notes `No watch-list pairs yet. Pick pairs on High
  Low.` and `+ New plan` is disabled.

## Rules and maths (pure functions in `alerts/trade_manager.mjs`)

- `pips` of a price move: BUY `(price − entry) / pip`, SELL `(entry − price)
  / pip`. `stopPips = |entry − sl| / pip`, `tpPips = |tp − entry| / pip`,
  `rr = tpPips / stopPips`.
- `usdPerPip(pair, pip)`: 6 letters ending `USD` and `pip === 0.0001` -> 10
  per 1.00 lot (EURUSD, GBPUSD, AUDUSD, NZDUSD); else `null`.
- `risk = stopPips × lots × usdPerPip`, `reward = tpPips × lots ×
  usdPerPip`, `riskPct = risk / balance × 100` (null when balance or
  usdPerPip is null).
- `checkPlan(plan, ctx)` (ctx: `{ pip, prec, balance, alertsOn, killOff }`)
  returns the 6 rows `{ key, text, state, blocking }` with `key` = `risk`,
  `reward`, `stop`, `be`, `trail`, `alerts`; `state` = `pass` | `fail` | `on`
  | `off` | `empty`. Blocking rows: risk, reward, stop, alerts.
  - risk: `riskPct <= 1` when both are known; else stopPips in 1..40.
  - reward: target on the right side, tpPips > 0 and rr >= 1.
  - stop: 0 < stopPips <= 40.
  - be: switch off -> `off`; on -> `on` when bePips < tpPips, else `fail`.
  - trail: switch off -> `off`; on -> `on` when trailFrom < tpPips, else
    `fail`.
  - alerts: `pass` when alertsOn && !killOff (`Phone alerts ON · kill switch
    ON`); else `fail` with `Phone alerts OFF` or `Kill switch OFF`.
- Validation on save (POST 400 with a clear message; the page shows the same
  rows): pair in the watch list; side BUY or SELL; entry, sl, tp finite and
  > 0; lots 0.01..100 with 2 dp; BUY needs sl < entry < tp, SELL needs tp <
  entry < sl; stopPips 1..40; tpPips >= stopPips and <= 5000; bePips,
  trailFrom, trailStep whole numbers 1..500; `be` on needs bePips < tpPips;
  `trail` on needs trailFrom < tpPips; risk <= 1% of the balance when both
  are known; at least one of `be`, `trail`, `tpsl` on.

## Watcher (the 2-minute tick)

`runTradeManagerAlerts(st, doc, now)` — pure given `st` (mutates
`st.tmAlerts`), `doc` (the `trade_manager` key) and `now`. Returns the new
alerts. Runs after the Master Pattern block (new block 6c4 in
`alerts/worker.mjs`), on the prices already in `st` (no new E8 call).

- For each plan `p` whose pair is in the watch list and has a price:
  - `px` = fresh tick (`ticksView(st, now)`) bid for BUY / ask for SELL;
    else the last 1-minute close `st.symbols[id].price`. No price: skip
    (state kept).
  - profit `q = pips(px)`.
  - **First look** (no state, or `state.at !== p.at`): store `{ at: p.at,
    beFired: q >= bePips, tpFired: q >= tpPips, slFired: q <= -stopPips,
    trailK: q >= trailFrom ? floor((q − trailFrom) / trailStep) : -1 }` and
    send nothing (no burst of past levels after arming or editing).
  - Done (`tpFired || slFired`): skip.
  - Stop / target (when `tpsl` on): `q <= -stopPips` -> STOP alert once,
    `slFired = true` (done). Else `q >= tpPips` -> TARGET alert once,
    `tpFired = true` (done).
  - Else inside:
    - `be` on and not `beFired` and `q >= bePips` -> BREAK-EVEN alert,
      `beFired = true`.
    - `trail` on and `q >= trailFrom`: `k = floor((q − trailFrom) /
      trailStep)`; if `k > trailK` -> ONE TRAILING alert for `k`,
      `trailK = k` (a gap over two steps still sends one alert, with the
      stop behind the current price).
  - Order in one tick: break-even before trailing. First-look rule above
    keeps target/stop out of bursts.
- Worker gate: `if (offSwitch.off) a.muted = true;` (same as `rev` / `mp`;
  the kill switch OFF turns alerts OFF, so it mutes too).
- Alert shape: `{ id: "tm-<sym>-<kind>-<k>-<now>", type: "tm", kind: "be" |
  "trail" | "tp" | "sl", sym, name, side, title: "Trade Manager · <sym>",
  body, level, price, pips, prec, pip, lots, t, test? }`. `level` is the
  plan level that fired (BE level, the trail level = entry ±
  `trailFrom + k·trailStep`, tp or sl); `price` is `px`; `pips` is `q`
  rounded.
- Bodies (ASCII, signed whole pips, prices with `prec`):
  - be: `Break-even hit: price +15 pips (1.26950). Move SL to entry
    1.26800.`
  - trail: `Trailing stop: price +20 pips (1.27000). Move SL to 1.26900
    (10 pips behind price).`
  - tp: `Take profit level reached: price 1.27200 (+40 pips).`
  - sl: `Stop level reached: price 1.26600 (-20 pips).`
  SELL plans use the same text with the SELL levels (profit +15 -> 1.26750,
  stop 10 pips above the price).
- **Next line** (in the GET view, no state change): compute the upcoming
  level from the price and the state. Candidates ahead of the price in
  profit space (level pips > `q`): break-even (`bePips`, when `be` on and
  not fired), the next trailing step (when `trail` on: `trailFrom` when
  `trailK < 0`, else `trailFrom + (trailK + 1) · trailStep`), target
  (`tpPips`, when `tpsl` on and not fired). Pick the lowest candidate above
  `q`. None above `q`: the stop (`-stopPips`, when `tpsl` on and not
  fired). Text: `Next: <name> at <level> · <n> pips away`; `<name>` =
  `break-even alert` | `trailing alert` | `take-profit alert` | `stop-loss
  alert`; `<level>` with `prec`; `<n>` whole pips = candidate pips − `q`
  for profit levels, `q + stopPips` for the stop.

## API

### `GET /trade-manager` (and `/trade-manager.html`)

`TRADE_MANAGER_PAGE_HTML`, 200, `text/html; charset=utf-8`,
`cache-control: no-store` (route next to `/portfolio` in `worker.mjs`).

### `GET /api/trade-manager`

Public read (no key), like `/api/trade-plan`. Computed by
`tradeManagerView(env, st, now)`:

```
{
  ok: true, v: 1, now,
  linked: true, balance: 199124.78, currency: "$", syncedAt: 1798390000,
  alertsOn: true, killOff: false,
  watch: [ { e8: "GBPUSD", name: "GBPUSD", pip: 0.0001, prec: 5, price: 1.2691, live: true } ],
  plans: [ {
    pair: "GBPUSD", name: "GBPUSD", side: "BUY", entry: 1.268, sl: 1.266, tp: 1.272, lots: 0.2,
    be: true, trail: true, tpsl: true, bePips: 15, trailFrom: 20, trailStep: 10, at: 1798390000,
    prec: 5, pip: 0.0001, watching: true, live: true, price: 1.2691, pips: 11,
    stopPips: 20, tpPips: 40, rr: 2, risk: 40, reward: 80, riskPct: 0.0201,
    checks: [ { key: "risk", text: "Risk $40 · 0.02% of $199,125", state: "pass", blocking: true }, ...6 ],
    beFired: false, tpFired: false, slFired: false, trailK: -1, done: null,
    beLevel: 1.2695,
    next: { kind: "be", level: 1.2695, pipsAway: 4, name: "break-even alert",
            text: "Next: break-even alert at 1.26950 · 4 pips away",
            title: "Trade Manager · GBPUSD",
            body: "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800." },
    track: { sl: 1.266, entry: 1.268, be: 1.2695, tp: 1.272, now: 1.2691 }
  } ]
}
```

- `watch` lists the watch-list pairs in `st.selected` order with the current
  price (`live` = fresh tick, else last 1-minute close, else null).
- `plans` keeps saved plans even when the pair is not in the watch list
  (`watching: false`, `price: null`, `next: null`); `checks` and `next` are
  computed with the rules above; `done` = `"tp"` | `"sl"` | null. `next`
  is null when done, not watched, or no price.
- `alertsOn` = alerts master ON (not `off.off`, not all 3 switches off);
  `killOff` = kill switch OFF. `syncedAt` = trade plan sync time.

### `POST /api/trade-manager`

JSON body; auth like the other edit routes: `x-ui-key` header = `UI_KEY`,
no key / wrong key -> 403 `{ ok: false, error: "forbidden" }`.

- `{ "action": "save", "plan": { pair, side, entry, sl, tp, lots, be,
  trail, tpsl, bePips, trailFrom, trailStep } }`:
  - kill switch OFF -> 409 `{ ok: false, error: KILL_MSG }`;
  - alerts master OFF -> 409 `{ ok: false, error: "Phone alerts are OFF: turn
    them on first." }`;
  - pair not in the watch list -> 400 `pair is not in the watch list`;
  - bad numbers / rules -> 400 with the first failed rule (`stop over 40
    pips`, `R:R below 1:1`, `risk over 1% of the balance`, `turn on at least
    one alert switch`, ...);
  - OK -> plan stored under `plans[pair]` with `at = now`, KV write, log
    `trade manager: save GBPUSD BUY 1.268/1.266/1.272 0.20 lots`, 200 with
    the fresh view.
- `{ "action": "clear", "pair": "GBPUSD" }`: removes `plans[pair]`,
  log `trade manager: clear GBPUSD`, 200 with the fresh view (clearing a
  missing pair is a no-op, still 200).
- Anything else -> 400 `bad request: action must be save or clear`.

### Test alert

`POST /api/test-alert {"tool":"tm"}` adds one test alert:
`{ id: "test-TEST-TM-be-<now>", test: true, type: "tm", kind: "be", sym:
"TEST", name: "TEST", title: "Trade Manager · TEST", body: "Break-even
hit: price +15 pips (1.26950). Move SL to entry 1.26800." }`.
`TEST_ALERT_TOOLS` = `["legA", "legB", "rev", "mp", "tm"]`; `all`
includes `tm`; bad tool error becomes `bad request: tool must be all, legA,
legB, rev, mp or tm`.

## Files

1. **New `alerts/trade_manager.mjs`** — constants (`TRADE_MANAGER_KEY =
   "trade_manager"`, `TM_VERSION = 1`, `TM_DEFAULTS = { bePips: 15, trailFrom:
   20, trailStep: 10 }`, `TM_STOP_MAX = 40`, `TM_RISK_MAX_PCT = 1`),
   `emptyTradeManager`, `normTradeManager`, `readTradeManager(env)`,
   `applyTradeManager(doc, now, body, ctx)` (validate + save/clear),
   `checkPlan(plan, ctx)`, `tmPips`, `usdPerPip`, `tmAlertText`,
   `emptyTmAlerts`, `runTradeManagerAlerts(st, doc, now, opts)`,
   `tradeManagerView(env, st, now)`.
2. **New `alerts/trade_manager_page.mjs`** — `TRADE_MANAGER_PAGE_HTML`:
   page HTML/CSS/JS only, built on `ui_theme.mjs` (`THEME_CSS`, `shellTop`,
   `SHELL_JS`, `stepChip`, `helpBtn`, `infoBtn`, `infoPanel`). Read-only
   fetches (`/api/trade-manager`; the page does not need `/api/status`:
   `alertsOn` + `killOff` come in the view), POSTs only on Arm plan / Clear
   / Update. Page key from `?key=` like the `/` page; without a key the page
   is read-only (`Read-only: add ?key=YOUR_UI_KEY to the link to save
   plans.`).
3. **`alerts/worker.mjs`** — import both modules; init `st.tmAlerts`;
   block 6c4 after Master Pattern: `const tmDoc = await
   readTradeManager(env); const tm = runTradeManagerAlerts(st, tmDoc, now);
   for (const a of tm) { if (offSwitch.off) a.muted = true; newAlerts.push(a); }`;
   routes `/trade-manager` (page) and `/api/trade-manager` (GET / POST,
   POST key check); header comment (`tm` alert type).
4. **`alerts/ui_theme.mjs`** — `EXTRAS` gains `{ id: "trade-manager", href:
   "/trade-manager", name: "Trade Manager", icon: "target" }` after
   portfolio; `ICON_PATHS.target` (target / crosshair: circle + tick marks);
   `body[data-page="trade-manager"] { --a1:#22D3EE; --a2:#60A5FA;
   --as:rgba(96,165,250,.14); }`; header comment lists `/trade-manager`.
5. **`alerts/phone_server.mjs`** — `TEST_ALERT_TOOLS` + `tm`, the `mkTm`
   test alert, `runTestAlert` result mapping `tool: "tm"`, error text.
6. **`alerts/termux-client.mjs`** — accept `type: "tm"` in the title and
   body checks (same two lines as `rev` / `mp`).
7. **`alerts/high_low_page.mjs`** — `alertText` also shows the body for
   `tm` (`if (a.type === "rev" || a.type === "mp" || a.type === "tm")`).
8. **New `alerts/trade-manager-test.mjs`** — local tests (below), no
   network.
9. **Existing tests to update**: `alerts/portfolio-test.mjs` (EXTRAS is
   now 4 entries and trade-manager is last; the Portfolio entry check uses
   find/id, `PAGES` = 6 + 4); `alerts/phone-server-test.mjs` (bad-tool
   message, `all` now adds the `tm` test alert: counts and newest-first
   order); any worker-tick test that counts `st.alerts` after a tick. Other
   suites must pass unchanged.
10. Docs after the build: `alerts/README.md`, `README.md`,
    `btmm_desk/README.md`, `termux-link/README.md`, `termux-link/STATUS.txt`,
    `TODO.md` (item 17) and the status line of this file.

No change to `alerts/trade_plan.mjs`, `alerts/pattern_agent.mjs`,
`alerts/pair_chart.mjs`, `alerts/kill_switch.mjs`, the alert switches, other
KV keys, or the Android app.

## Tests (`node alerts/trade-manager-test.mjs`)

Uses a temp KV and `worker.fetch` like `portfolio-test.mjs` / `trade-plan-test.mjs`,
and runs the page script in a fake DOM with fake `fetch` like `portfolio-test.mjs`.

1. Pure maths + checks on the drawn example plan (GBPUSD H1 BUY 1.26800, SL
   1.26600, TP 1.27200, 0.20 lots, balance $199,124.78): pips +11 at
   1.26910, stopPips 20, tpPips 40, rr 2, risk $40, reward $80, riskPct
   0.0201; checks = Risk PASS, Reward PASS, Stop PASS, Break-even ON,
   Trailing ON, Phone alerts PASS (texts as in the mock, `R:R 1:2`).
   - SELL mirror (entry 1.26800, SL 1.27000, TP 1.26400): stopPips 20,
     tpPips 40, BE level 1.26750, pips +11 at 1.26690.
   - FAIL cases: stop 41 pips; R:R 0.5; risk over 1% of the balance (small
     balance); wrong side (BUY with TP below entry); bePips >= tpPips with
     `be` on; trailFrom >= tpPips with `trail` on; switch rows OFF when the
     switches are off; `Phone alerts OFF` / `Kill switch OFF` row.
   - Pairs with no $ value (GBPJPY pip 0.01, XAUUSD pip 1): pips-only risk
     row, PASS when the stop is 1..40 pips; no balance -> `balance not
     loaded`.
   - Validation: lots 0.00 / 0.001 / 100.01 rejected; at least one switch
     required; bePips / trailFrom / trailStep 0 or 501 rejected; tpPips
     over 5000 rejected.
2. Watcher (`runTradeManagerAlerts`) with a fake `st` (ticks + symbols):
   - first look sends nothing (price +11, BE at +15 not fired; state saved);
   - price 1.26950 (bid) -> one `be` alert, body `Break-even hit: price
     +15 pips (1.26950). Move SL to entry 1.26800.`, title `Trade Manager ·
     GBPUSD`, type `tm`, kind `be`; same tick again -> no second alert;
   - price 1.27000 -> one `trail` alert with SL 1.26900; 1.27050 -> none;
     1.27100 -> one `trail` alert with SL 1.27000;
   - price 1.27200 -> one `tp` alert, done; later prices -> none;
   - stop path: price 1.26590 -> one `sl` alert, done; first look already
     below the stop marks `slFired` and never alerts;
   - SELL plan uses the ask (ask 1.26690 -> +11 pips) and the mirrored
     levels; missing fresh tick falls back to `st.symbols[id].price`;
   - switches: `be` off skips break-even; `trail` off skips trailing; `tpsl`
     off skips target and stop (watch keeps running);
   - edit (new `at`) resets the state (first look again); pair not in the
     watch list or no price -> skipped, state kept; state of a removed plan
     is dropped; a gap from below BE to +25 sends `be` then one `trail`.
3. Worker tick (`runCheck` with fake E8): a tick with a saved plan fires the
   `tm` alert into `st.alerts`; with alerts OFF the alert is recorded with
   `muted: true`; missing `st.tmAlerts` is initialised and old alerts kept.
4. Routes and API: `GET /trade-manager` -> 200 html, `TRADE_MANAGER_PAGE_HTML`
   sha-equal, `no-store`; `GET /api/trade-manager` view of the example plan
   (pips +11, next BE at 1.26950 · 4 pips away, checks, track); `POST
   /api/trade-manager` without key -> 403, bad action -> 400, pair not in the
   watch list -> 400, stop 41 pips -> 400, kill switch OFF -> 409 KILL_MSG,
   alerts OFF -> 409 `Phone alerts are OFF: turn them on first.`, good save
   -> 200 + KV `trade_manager` doc + log line; second save for the same pair
   replaces the plan; clear -> 200 and the plan is gone; `GET /api/status`
   still ok.
   - `POST /api/test-alert {"tool":"tm"}` -> 200 with one `tm` test alert;
     `all` includes it; bad tool message lists `tm`.
5. Menu + theme: `EXTRAS` = box, desk, portfolio, trade-manager (`icon:
   "target"`); `PAGES` = 10; `ICON_PATHS.target` in the shell SVG; `/` and
   `/portfolio` HTML has `href="/trade-manager"`; accent `--a1:#22D3EE`,
   `--a2:#60A5FA`.
6. Page script (fake DOM, fixture view of the example plan):
   - checklist shows the 6 rows with PASS/ON and the header `GBPUSD BUY · 6
     checks`;
   - armed plan block: pair, BUY badge, `0.20 lots`, `+11 pips`, labels `SL
     1.26600`, `ENTRY 1.26800`, `BE 1.26950`, `TP 1.27200`, next line, Clear
     button; tick positions (SL left end, TP right end) and the now marker
     position;
   - `+ New plan` opens the ticket: typing 1.268 / 1.266 / 1.272 / 0.2
     updates the checklist live (`Risk $40 · 0.02% of $199,125`); a stop of
     41 pips turns the Stop row red and disables Arm plan; Arm plan POSTs
     `{ action: "save", plan: ... }` with the key header, then shows the
     plan; Clear POSTs `{ action: "clear", pair }` and removes the block;
   - no plans -> empty lines + `PHONE ALERT · EXAMPLE`; done plan -> `TARGET
     HIT` + `Watch done...`; pair not in the watch list -> `Pair is not in
     the watch list · not watched.`;
   - view fetch rejects -> banner `Cannot load the Trade Manager: …`, last
     good data stays, good load clears it; save POST fails -> `Cannot save
     the plan: …`;
   - refresh (15 s): both GETs again, the open ticket keeps its typed
     values, the selected plan stays selected.
   - page script parses with `new Function`; no `${` leak; no POST except
     `/api/trade-manager`; no order / close words.
7. Existing tests: `alerts/portfolio-test.mjs`, `alerts/phone-server-test.mjs`
   (updated as in Files), `trade-plan-test.mjs`, `pattern-test.mjs`,
   `desk-test.mjs`, `reversal-alerts-test.mjs`, `master-pattern-test.mjs`,
   `tracker-test.mjs`, `box-test.mjs`, `kill-switch-test.mjs`,
   `news-test.mjs`, `chart-test.mjs`, `pair-alerts-test.mjs`, `test.mjs`
   pass; `test-e2e.mjs` keeps only its 18 known pre-existing failures
   (same list with the edits removed in a copy).

## Build, deploy, checks

1. Write `trade_manager.mjs`, `trade_manager_page.mjs`, the worker /
   theme / phone_server / termux-client / high_low_page edits, the tests;
   run `node --check` on changed files and the checks above.
2. Local preview with fixture data (stub server on the VM, not the phone):
   screenshot `/trade-manager` at 393 px (phone width) and wide (~1100 px)
   into `shots/preview_trade_manager_page_*.png` (checklist + armed plan,
   open ticket, empty state, done state); view and fix layout faults.
3. Phone deploy: back up `worker.mjs`, `ui_theme.mjs`, `phone_server.mjs`,
   `high_low_page.mjs` (`~/btmmhack-server/scripts/*.bak-trademanager`) and
   `termux-client.mjs` (`~/btmmhack-alerts/`); upload the new
   `trade_manager.mjs` + `trade_manager_page.mjs` and the changed files;
   sha256 match; `node --check`; `sv restart btmmhack-server` and the alert
   client; check `GET /trade-manager` -> 200 and HTML has
   `data-page="trade-manager"` and `href="/trade-manager"`; `GET
   /api/trade-manager` ok with the watch list (live balance $199,124.78,
   today 0 plans -> empty state); `POST /api/test-alert {"tool":"tm"}` ->
   the alert client log shows the push; server log has no errors.
4. Live phone data today (2026-12-27, Saturday, market closed): balance
   $199,125, no plans yet -> the phone shows the empty states. Arms with
   real plans are checked only in local tests/preview; the user types the
   first real plan.
5. The page in the phone's browser (menu entry, ticket, taps) cannot be
   seen from Termux: report it as not viewed.
6. Docs: update the 6 files; mark this spec built/live with the time.

## Out of scope

- Orders of any kind; the product's 65 order combinations, Buy / Sell
  buttons, close buttons (all / buy / sell / profit / loss), pending
  orders, one-cancels-the-other, trailing pending order, pending expiry,
  max spread (E8 read only, no trade API, no spread feed).
- App change (Pair Chart widget lines, a Trade Manager widget), widget
  cards.
- Moving the stop in MT4 (the user moves it); following real E8 orders (the
  open feed has no entry, SL or TP); lots from a risk %; more than one
  target; partial close; sound; CSV; plans on pairs outside the watch
  list.
- Changing the alert switch limits or the shared /api/status shape.

Not financial advice.

