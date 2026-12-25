#!/data/data/com.termux/files/usr/bin/sh
# BTMMHACK: install the phone server (everything that used to run on the
# Cloudflare Worker) as a termux-services service (btmmhack-server).
# Node 24 on the phone runs the same worker code behind a small adapter:
# KV -> ~/btmmhack-server/kv.json, the 2-minute cron -> a timer, HTTP on
# 0.0.0.0:8787 (127.0.0.1 on the phone).
#
# Files expected under ~/btmmhack-server before running:
#   scripts/phone_server.mjs, scripts/worker.mjs, scripts/adr_tracker.mjs,
#   scripts/pair_alerts.mjs, scripts/pair_chart.mjs, scripts/news_calendar.mjs,
#   scripts/ui_fx.mjs, scripts/box_alert.mjs, scripts/asia_report.mjs
#   env      (mode 600: E8_API_KEY, UI_KEY;
#             optional GEMINI_API_KEY for the daily Asia bias report)
#   kv.json  (optional but normal: the migrated KV store {"state":..,"catalog":..,"alerts_off":..})
#
# Run on the phone over SSH: sh -s < install-phone-server.sh
# Safe to run more than once.
set -u

DIR="$HOME/btmmhack-server"
SCR="$DIR/scripts"
ENVF="$DIR/env"
SVC="$PREFIX/var/service/btmmhack-server"
LOGS="$HOME/termux-link/logs"
PORT="${BTMM_PORT:-8787}"
export SVDIR="${SVDIR:-$PREFIX/var/service}"
export LOGDIR="${LOGDIR:-$PREFIX/var/log}"

echo "== 1. checks"
if ! command -v node >/dev/null 2>&1; then echo "ERROR: node is missing (pkg install nodejs-lts)"; exit 1; fi
echo "node: $(node --version)"
for f in phone_server.mjs worker.mjs adr_tracker.mjs pair_alerts.mjs pair_chart.mjs news_calendar.mjs ui_fx.mjs box_alert.mjs asia_report.mjs; do
  if [ ! -f "$SCR/$f" ]; then echo "ERROR: missing $SCR/$f"; exit 1; fi
  node --check "$SCR/$f" || { echo "ERROR: $SCR/$f has a syntax error"; exit 1; }
done
if [ ! -s "$ENVF" ]; then echo "ERROR: missing $ENVF"; exit 1; fi
chmod 600 "$ENVF"
grep -q '^E8_API_KEY=.' "$ENVF" || { echo "ERROR: E8_API_KEY is missing in $ENVF"; exit 1; }
grep -q '^UI_KEY=.' "$ENVF" || echo "warning: UI_KEY is missing in $ENVF (test alerts need it)"
grep -q '^GEMINI_API_KEY=.' "$ENVF" || echo "note: GEMINI_API_KEY is missing in $ENVF (the daily Asia report will use the rule score only)"
if [ -f "$DIR/kv.json" ]; then echo "kv.json: $(wc -c < "$DIR/kv.json" | tr -d ' ') bytes"; else echo "kv.json: not there yet (fresh start)"; fi
if ! command -v runsvdir >/dev/null 2>&1 || ! command -v sv >/dev/null 2>&1; then echo "ERROR: termux-services is missing"; exit 1; fi

echo "== 2. stop the old copy (if any)"
if [ -d "$SVC" ] && sv status "$SVC" 2>/dev/null | grep -q '^run:'; then
  sv down "$SVC" 2>/dev/null || true
  sleep 2
fi

echo "== 3. one-shot check (E8 call, up to ~90 s; verbose svlog goes to the service log)"
node "$SCR/phone_server.mjs" --once
RC=$?
if [ "$RC" -ne 0 ]; then echo "ERROR: the one-shot check failed (rc=$RC); service not started"; exit 1; fi

echo "== 4. service: btmmhack-server"
mkdir -p "$SVC/log" "$LOGS"
cat > "$SVC/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
exec 2>&1
export TZ="America/New_York"
export BTMM_SERVER_DIR="$HOME/btmmhack-server"
exec node "$HOME/btmmhack-server/scripts/phone_server.mjs" >> "$HOME/btmmhack-server/server.log"
EOS
chmod 700 "$SVC/run"
rm -f "$SVC/down"
cat > "$SVC/log/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
export LOGDIR="${LOGDIR:-$PREFIX/var/log}"
exec "$PREFIX/share/termux-services/svlogger"
EOS
chmod 700 "$SVC/log/run"

echo "== 5. wake lock + service supervisor"
termux-wake-lock >/dev/null 2>&1 || true
if ! pgrep -f runsvdir >/dev/null 2>&1; then
  if command -v setsid >/dev/null 2>&1; then
    setsid runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  else
    nohup runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  fi
  sleep 3
fi

echo "== 6. start + check"
sv up "$SVC" 2>&1 || true
sleep 4
sv status "$SVC" 2>&1 || true
node -e "fetch('http://127.0.0.1:$PORT/health').then(r=>r.text()).then(t=>console.log('health: '+t)).catch(e=>console.log('health ERROR: '+e.message))"
echo "--- server.log tail:"
tail -n 6 "$DIR/server.log" 2>/dev/null || echo "(no server.log yet)"
echo
echo "Done. Notes:"
echo "- Phone server: http://127.0.0.1:$PORT on the phone (pages /, /tracker, /news, /box, /asia, API /api/*)."
echo "- Daily Asia bias report: 03:30 ET (America/New_York; 08:30 UTC in winter, 07:30 UTC in summer), page /asia, JSON /api/asia-report."
echo "- All times on the pages, alerts and logs are Eastern Time (ET); the service run script sets TZ=America/New_York."
echo "- Tailnet address (this phone): http://100.76.87.66:$PORT"
echo "- Data: $DIR/kv.json (alert state, catalog, alerts switch, tracker, charts, news)."
echo "- Starts on phone boot through runsvdir (btmmhack boot script); battery for Termux must stay Unrestricted."
