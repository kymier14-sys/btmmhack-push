# Pair Chart notifications — design

Date: 2026-12-23
Status: approved

## Intent

Replace the four old alert pushes (weekly high/low touch, 5-minute box
sweep, ADR tracker, daily Asia report) with one notification service that
is driven by the three Pair Chart cards: H1 last-week box, M15 Asia range,
H8 last-month box. Cancel the NSDQ demo bot project. A new bot comes later.

## Rule per box edge

One edge = top or bottom of one card's gold box. Each edge has its own
state.

1. **Leg A (phase 1)**: a 1-minute candle touches the edge (high >= top, or
   low <= bottom). Send notification 1. State: TOUCHED.
2. **Sweep**: price goes 25 pips or more past the edge (`(extreme - edge)
   / pip >= 25` for the top, `(edge - extreme) / pip >= 25` for the
   bottom). No notification. State: SWEPT. The sweep size in pips is kept
   for the leg B text.
3. **Leg B (phase 2)**: after a sweep, price touches the edge again. Send
   notification 2 (leg B, potential second leg). On the phone, leg B
   updates the same Android notification that leg A opened.

Resets:
- Touch, then back inside with less than a 25-pip sweep: no leg B, and no
  second leg A. The edge stays TOUCHED and waits for a 25-pip sweep.
- After leg B: state goes back to TOUCHED. A plain touch sends no leg A.
  Only a new 25-pip sweep and return sends a new leg B.
- New box: state resets to ARMED (leg A can fire again). New UTC week for
  H1 (Sunday 00:00 UTC), new month for H8 (1st, 00:00 UTC), new day for
  M15 (00:00 UTC).

## Cards

| Card | Edges | Box values | New box |
|------|-------|-----------|---------|
| H1 | last week high, last week low | `h1charts.symbols[X].boxH/boxL` | UTC week, Sunday 00:00 UTC |
| M15 | Asia high, Asia low | `charts.symbols[X].asiaH/asiaL` | UTC day, 00:00 UTC |
| H8 | last month high, last month low | `h8charts.symbols[X].boxH/boxL` | UTC month, 1st 00:00 UTC |

- The alert engine reads the same box values that feed `/api/charts`.
- M15 alerts start at 07:00 UTC, when the Asia range is fixed. Before
  07:00 UTC the box still grows and the edges move.
- An edge with a null box value is skipped.
- The pip size is the symbol `pip` from the same state (same as the card
  footer).
- Check every 2 minutes (Cloudflare cron `*/2`; phone server tick) on
  1-minute E8 candles. A touch is the first 1-minute candle that reaches
  the edge. A sweep is the max high / min low seen since leg A within the
  same box period.
- The selected pairs are the same selection as the chart cards and the
  old alerts (KV `state.selected`, max 12).

## Notification text

Title: `Pair Chart · <SYM> <TF>`

- Leg A: `leg A: touched last week high 1.29228. Price 1.29251.`
- Leg B: `leg B: back at last week high 1.29228 after a 31-pip sweep.
  Potential second leg. Price 1.29234.`

Edge names: `last week high` / `last week low` (H1), `Asia high` /
`Asia low` (M15), `last month high` / `last month low` (H8).

Alert record type in `st.alerts`: `type: "pair"`, `id`, `leg` (`"A"` or
`"B"`), `t` (check time), `candleTs` (1-minute candle open time), `sym`,
`name`, `tf` (`"H1"`, `"M15"`, `"H8"`), `side` (`"HIGH"`/`"LOW"`), `edge`
(name), `level`, `price` (candle close), `prec`, `sweepPips` (leg B only),
`notifyId`, `title`, `body`, `muted`. Alert id:
`<SYM>-<TF>-<SIDE>-<LEG>-<candleTs>`. Leg B uses the same notification id
as its leg A (`notifyId` = leg A alert id) so the phone updates one
notification.

## Server

- One new module `alerts/pair_alerts.mjs`: state machine, 1m scan, text
  builder. Called with the 1-minute candles already fetched by the alert
  check. State kept in the main state object (`st.pairAlerts`), keyed by
  `<TF>|<SYM>|<SIDE>`, with the box period marker and edge value so a new
  box resets the edge.
- `st.alerts` is a clean list: only `pair` alerts (newest first, capped).
  The old weekly `touch`/`retest`, `box`, `tracker` and `asia` pushes stop
  and are not written to the list. Tracker and Asia report pages stay.
  `runBoxAlerts` and `runAsiaReport` stay available for their pages, but
  do not push.
- ntfy is removed (`sendPush` and topic config). The phone client still
  shows the Android notification.
- Alerts OFF switch (`/api/alerts-off`, KV `alerts_off`) still works.

## Cancel NSDQ bot

- Phone: stop and remove services `btmmhack-nsdqbot` and
  `btmmhack-botstatus` (only after checking the bot state is flat; run
  FLATTEN if it is not).
- Phone files: `~/btmmhack-bot` (scripts, state, trades, logs), bot
  install script copies.
- Server: remove `/bot`, `/api/bot/*`, `bot_status.mjs` import and the
  bot publish/flatten/command routes.
- App: remove Bot Status widget, page 3 of 3 of the Page Dashboard
  (back to 2 pages), FLATTEN button, `BOT_URL` and `/api/bot` calls,
  `bot-test.mjs`.
- Keep: research notes/scripts (`nsdq_*.py`, `nsdq_*.pine`) that are
  strategy research only; no service, no push, no widget. (Or remove if
  only bot-related — decided in the plan.)

## Non-goals

- No orders, no trade execution, no new bot.
- No change to the Pair Chart drawing or box values.
- No change to the tracker or Asia report pages.

## Limits and calls

- Fixed 25-pip sweep on all three cards, using the pair pip size.
- M15 starts at 07:00 UTC.
- After leg B the edge is TOUCHED, so only a new sweep gives a new leg B.
- One alert record per event; the alert list keeps the newest 100.
