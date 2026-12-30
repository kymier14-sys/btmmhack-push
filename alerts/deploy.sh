#!/usr/bin/env bash
# Deploy the BTMMHACK weekly high/low alert Worker to Cloudflare.
# Needs in the environment (or in the files next to this script):
#   CLOUDFLARE_API_EMAIL, CLOUDFLARE_API_TOKEN (Global API Key)
#   E8_API_KEY (E8 Markets API key)
#   UI_KEY (edit key for the page, test alerts and /api/run) -> defaults to alerts/ui-key.txt
# Uses the existing KV namespace and the btmmhack.workers.dev subdomain.
# The production service is the phone server (termux-link/vm/upload-phone-server.sh);
# this script keeps the Cloudflare Worker copy in step.
set -euo pipefail

AID="11931d54bc66c481e3776c51d2fa8bc9"
KV_ID="780d60c85ef1413d845681e1195c6790"
SCRIPT="btmmhack-alerts"
API="https://api.cloudflare.com/client/v4/accounts/$AID"
DIR="$(cd "$(dirname "$0")" && pwd)"
H1="X-Auth-Email: $CLOUDFLARE_API_EMAIL"
H2="X-Auth-Key: $CLOUDFLARE_API_TOKEN"
URL="https://$SCRIPT.btmmhack.workers.dev"

UI_KEY="${UI_KEY:-$(cat "$DIR/ui-key.txt" 2>/dev/null || true)}"
if [ -z "$UI_KEY" ]; then echo "UI_KEY is required"; exit 1; fi

show() { python3 -c "import sys,json; d=json.load(sys.stdin); print('  success:', d.get('success'), '| errors:', d.get('errors'))"; }

echo "== 1. upload worker script"
META=$(python3 -c "
import json
print(json.dumps({
  'main_module': 'worker.mjs',
  'compatibility_date': '2026-12-01',
  'bindings': [
    {'type': 'kv_namespace', 'name': 'ALERTS', 'namespace_id': '$KV_ID'},
    {'type': 'plain_text', 'name': 'PAGE_URL', 'text': '$URL/'}
  ]
}))")
curl -s --max-time 60 -X PUT "$API/workers/scripts/$SCRIPT" \
  -H "$H1" -H "$H2" \
  -F "metadata=$META;type=application/json" \
  -F "worker.mjs=@$DIR/worker.mjs;type=application/javascript+module" \
  -F "adr_tracker.mjs=@$DIR/adr_tracker.mjs;type=application/javascript+module" \
  -F "pair_alerts.mjs=@$DIR/pair_alerts.mjs;type=application/javascript+module" \
  -F "pair_chart.mjs=@$DIR/pair_chart.mjs;type=application/javascript+module" \
  -F "news_calendar.mjs=@$DIR/news_calendar.mjs;type=application/javascript+module" \
  -F "ui_fx.mjs=@$DIR/ui_fx.mjs;type=application/javascript+module" \
  -F "box_alert.mjs=@$DIR/box_alert.mjs;type=application/javascript+module" \
  -F "asia_report.mjs=@$DIR/asia_report.mjs;type=application/javascript+module" \
  -F "mm_backtest.mjs=@$DIR/mm_backtest.mjs;type=application/javascript+module" \
  -F "mm_guide_page.mjs=@$DIR/mm_guide_page.mjs;type=application/javascript+module" \
  -F "mm_playbook_data.mjs=@$DIR/mm_playbook_data.mjs;type=application/javascript+module" | show

echo "== 2. secrets (E8 key, UI key)"
for pair in "E8_API_KEY=$E8_API_KEY" "UI_KEY=$UI_KEY"; do
  name="${pair%%=*}"; value="${pair#*=}"
  payload=$(python3 -c "import json,sys; print(json.dumps({'name': sys.argv[1], 'text': sys.argv[2], 'type': 'secret_text'}))" "$name" "$value")
  curl -s --max-time 60 -X PUT "$API/workers/scripts/$SCRIPT/secrets" \
    -H "$H1" -H "$H2" -H 'Content-Type: application/json' \
    -d "$payload" | show
done

echo "== 3. cron schedule (every 2 minutes)"
curl -s --max-time 60 -X PUT "$API/workers/scripts/$SCRIPT/schedules" \
  -H "$H1" -H "$H2" -H 'Content-Type: application/json' \
  -d '[{"cron":"*/2 * * * *"}]' | python3 -c "import sys,json; d=json.load(sys.stdin); print('  success:', d.get('success'), '| errors:', d.get('errors'), '| schedules:', d.get('result'))"

echo "== 4. enable workers.dev route"
curl -s --max-time 60 -X POST "$API/workers/scripts/$SCRIPT/subdomain" \
  -H "$H1" -H "$H2" -H 'Content-Type: application/json' \
  -d '{"enabled":true,"previews_enabled":false}' | show

echo "== 5. page check + warm the pair catalog + run one check"
sleep 3
# The workers.dev edge sometimes returns an empty reply right after a deploy.
# Retry each call and send a normal User-Agent so the API never sees a 403.
fetch_text() {
  local url="$1" out="" i
  for i in 1 2 3 4 5; do
    out=$(curl -sS -A 'curl/8.0' --max-time 60 "$url" 2>/dev/null || true)
    if [ -n "$out" ]; then printf '%s' "$out"; return 0; fi
    sleep 2
  done
  return 1
}
curl -sS -A 'curl/8.0' -o /dev/null -w "  GET $URL/ -> HTTP %{http_code}\n" --max-time 20 "$URL/" || true
CATALOG=$(fetch_text "$URL/api/catalog")
printf '%s' "$CATALOG" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if not d.get('ok'): print('  catalog error:', d.get('error')); raise SystemExit(1)
print('  catalog:', ', '.join(g['label'] + ' ' + str(len(g['items'])) for g in d['groups']), '| selected:', len(d.get('selected', [])))
"
RUN_OUT=""
for i in 1 2 3 4; do
  RUN_OUT=$(curl -sS -A 'curl/8.0' --max-time 60 -X POST -H "x-ui-key: $UI_KEY" "$URL/api/run" 2>/dev/null || true)
  if [ -n "$RUN_OUT" ]; then break; fi
  sleep 3
done
printf '%s' "$RUN_OUT" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if 'error' in d: print('  run error:', d['error'][:500]); raise SystemExit(1)
print('  lastRun:', d['lastRun'], '| symbols:', len(d['symbols']), '| alerts:', len(d['alerts']), '| alertsOff:', d.get('alertsOff'), '| errors:', d['errors'][:4], '| fatal:', d['fatal'])
"
TRK=$(fetch_text "$URL/api/tracker")
printf '%s' "$TRK" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('  tracker: ok', d.get('ok'), '| version', d.get('version'), '| day', d.get('day'), '| symbols', len(d.get('symbols', [])), '| events', len(d.get('events', [])), '| errors', d.get('errors'))
"
CHARTS=$(fetch_text "$URL/api/charts")
printf '%s' "$CHARTS" | python3 -c "
import sys, json
d = json.load(sys.stdin)
sy = d.get('symbols', [])
print('  charts: ok', d.get('ok'), '| v', d.get('v'), '| builtAt', d.get('builtAt'), '| weekStart', d.get('weekStart'), '| symbols', len(sy), '| h1', [len(x.get('h1', [])) for x in sy[:3]], '| box', [(x.get('boxH'), x.get('boxL')) for x in sy[:2]], '| m15', [len(x.get('m15', [])) for x in sy[:3]], '| asia', [(x.get('asiaH'), x.get('asiaL')) for x in sy[:2]], '| h8', [len(x.get('h8', [])) for x in sy[:3]], '| h8box', [(x.get('h8BoxH'), x.get('h8BoxL')) for x in sy[:2]], '| errors', d.get('errors'))
"
NEWS=$(fetch_text "$URL/api/news")
printf '%s' "$NEWS" | python3 -c "
import sys, json
d = json.load(sys.stdin)
ev = d.get('events', [])
hi = [e for e in ev if e.get('imp') == 'high']
nxt = ev[0] if ev else {}
print('  news: ok', d.get('ok'), '| v', d.get('v'), '| fetchedAt', d.get('fetchedAt'), '| ageSec', d.get('ageSec'), '| stale', d.get('stale'), '| events', len(ev), '| high', len(hi), '| next', (nxt.get('ccy'), str(nxt.get('title'))[:34]) if nxt else None, '| errors', d.get('errors'))
"
# The cancelled NSDQ demo bot routes must be gone (want 404).
curl -sS -A 'curl/8.0' -o /dev/null -w "  GET /bot -> HTTP %{http_code} (want 404)\n" --max-time 20 "$URL/bot" || true
curl -sS -A 'curl/8.0' -o /dev/null -w "  GET /api/bot -> HTTP %{http_code} (want 404)\n" --max-time 20 "$URL/api/bot" || true
# Edit and run routes must refuse calls without the UI key (want 403).
curl -sS -A 'curl/8.0' -o /dev/null -w "  POST /api/alerts-off (no key) -> HTTP %{http_code} (want 403)\n" --max-time 20 -X POST -H 'content-type: application/json' -d '{"off":true}' "$URL/api/alerts-off" || true
curl -sS -A 'curl/8.0' -o /dev/null -w "  POST /api/run (no key) -> HTTP %{http_code} (want 403)\n" --max-time 20 -X POST "$URL/api/run" || true

