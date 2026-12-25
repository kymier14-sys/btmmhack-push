# Dashboard pairs follow the Pair Chart widgets — design

Date: 2026-12-23
Status: approved — built and live on the phone 2026-12-23 21:30 UTC (app v3.2, versionCode 23)

## Intent

The Pair Chart widgets on the home screen set the monitored pairs on the
phone server. You add a Pair Chart widget for a pair, and the 2 Page
Dashboard widget (ALERTS + TRACKER pages), the Pair Chart alerts, the
tracker, the weekly table and the charts all follow that pair list. You do
not add the same pair again on the web page.

Decisions from the user:

- Everything follows the widget pairs (not only the dashboard widget).
- Maximum 12 different pairs: the picker stops a 13th different pair and
  shows a message.
- The web page pairs panel stays editable; the next widget change sets the
  list back to the widget pairs.

## Rule

- The monitored list (`st.selected`) = the different pairs of the Pair Chart
  widgets on the home screen, in widget order (pairs already selected keep
  their place first, new pairs follow).
- New pairs are bootstrapped at the current price (no past alerts), the
  same way as `POST /api/selection`. Removed pairs lose their state.
- No Pair Chart widgets on the home screen (empty list): the current
  monitored list stays; the server only clears `st.widgetPairs`.
- The web page can still change the list by hand. The app sends a list
  only when the set of Pair Chart widgets changes (add, remove, app
  update, app open), so a manual change stays until the next widget change.
- 12 different pairs maximum (E8 call limit). A widget for a pair that is
  already on the home screen does not count twice.

## Server

- `POST /api/widget-pairs` in `alerts/worker.mjs`, body
  `{ "pairs": ["GBPUSD", "DAX", ...] }` (different pairs, widget order).
- Auth: the phone app (same phone) or the UI key. `alerts/phone_server.mjs`
  sets the header `x-btmm-local: 1` only for loopback connections
  (127.0.0.1 / ::1) and removes any incoming value; the route accepts
  `x-btmm-local: 1` or `x-ui-key: UI_KEY`. Other callers get 403.
- Checks: unknown pair -> 400 `Not on E8: ...`; more than 12 -> 400
  `Too many pairs: maximum 12 at the same time.`
- Apply: `st.widgetPairs = pairs`. If the monitored list changes:
  `st.selected = next` and `runCheck` runs at once (same as the selection
  route: drop removed state, bootstrap new pairs, refresh charts). If
  nothing changes: no `runCheck`, only the state write (no E8 call).
- Reply: `{ ok, applied, widgetPairs, selected, maxSelected }`.
- `GET /api/catalog` adds `widgetPairs`. `stateSummary` (phone server)
  adds `widgetPairs` (count) for the tick log.
- New state field `st.widgetPairs` (array of e8 codes, default `[]`).

## Android app (v3.2, versionCode 23)

- Pair picker (`ChartConfigActivity`): lists all E8 pairs from
  `GET /api/catalog` (grouped: Forex, Indices, Commodities, Crypto), not
  only the monitored pairs. Offline fallback: the last saved catalog, then
  the 12-pair fallback list. New `Api.fetchCatalog` + saved catalog
  payload; rows get group headers.
- Limit: if the picked pair is not already on the home screen and there
  are already 12 different widget pairs, the picker shows:
  `12 pairs max (E8 call limit). Remove a Pair Chart widget first.` and
  does not pick.
- `ChartWidgetProvider.widgetPairs(context)`: the different pairs of all
  Pair Chart widgets (widget id order).
- `ChartWidgetProvider.syncPairs(context)`: when the widget pair list
  differs from the last sent list (prefs `pairs_sig`), POST
  `/api/widget-pairs` in a background thread; on success save the
  signature and call `AdrStatusService.requestRefresh(context)` so the
  widgets reload the new data. One send at a time.
- Calls to `syncPairs`: after a pick in the picker, after a widget is
  deleted (`onDeleted`), in `onUpdate`, and when the app opens
  (`MainActivity`).
- Web page: no change (pairs panel stays editable).

## Tests and checks

- `alerts/test-e2e.mjs`: `/api/widget-pairs` without header/key -> 403;
  with `x-btmm-local: 1` or UI key -> 200; unknown pair -> 400; 13 pairs ->
  400; list sets `selected`, bootstraps a new pair without alert and drops
  a removed pair; order keeps selected pairs first; same list again ->
  `applied: false` with no `runCheck`; empty list keeps `selected`.
- `alerts/phone-server-test.mjs`: loopback POST without key accepted (the
  phone sets `x-btmm-local`); `/api/catalog` shows `widgetPairs`;
  `stateSummary` counts `widgetPairs`.
- APK build (`build.sh`), badging check, phone deploy, live check of
  `st.widgetPairs` / `st.selected` and a live `/api/charts` check.
- No desktop JVM test of the app side; the picker and the send path are
  checked by build and on the phone.

## Non-goals

- No change to the Pair Chart drawing, the alert rules or the web page.
- No new E8 call on the normal tick; the widget change runs the normal
  check once.
- No sync from the server back to the widgets (the widgets are the
  source).
