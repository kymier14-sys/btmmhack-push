#!/data/data/com.termux/files/usr/bin/sh
# BTMMHACK: install and start the Termux alert client as a termux-services
# service (btmmhack-alertclient). The client polls the alert Worker and shows
# an Android notification for each new alert. No browser is needed.
#
# Run on the phone over SSH, after termux-client.mjs is in place:
#   sh -s < install-alert-client.sh
# Safe to run more than once.
set -u

DIR="$HOME/btmmhack-alerts"
CLIENT="$DIR/termux-client.mjs"
SVC="$PREFIX/var/service/btmmhack-alertclient"
LOGS="$HOME/termux-link/logs"
SVDIR="${SVDIR:-$PREFIX/var/service}"
export SVDIR
export LOGDIR="${LOGDIR:-$PREFIX/var/log}"

echo "== 1. packages (termux-api = notification command, nodejs-lts = client)"
if ! command -v termux-notification >/dev/null 2>&1; then
  pkg install -y termux-api >/dev/null 2>&1 || true
fi
if ! command -v node >/dev/null 2>&1; then
  pkg install -y nodejs-lts >/dev/null 2>&1 || true
fi
printf "node: %s\n" "$(node --version 2>/dev/null || echo MISSING)"
printf "termux-notification: %s\n" "$(command -v termux-notification 2>/dev/null || echo MISSING)"

if [ ! -f "$CLIENT" ]; then
  echo "ERROR: missing $CLIENT (upload termux-client.mjs first)"
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: node is missing (pkg install nodejs-lts failed)"
  exit 1
fi
if ! command -v termux-notification >/dev/null 2>&1; then
  echo "ERROR: termux-notification is missing (pkg install termux-api failed)"
  exit 1
fi
node --check "$CLIENT" || { echo "ERROR: $CLIENT has a syntax error"; exit 1; }

echo "== 2. termux-services"
if ! command -v runsvdir >/dev/null 2>&1 || ! command -v sv >/dev/null 2>&1; then
  pkg install -y termux-services >/dev/null 2>&1 || true
fi
if ! command -v runsvdir >/dev/null 2>&1 || ! command -v sv >/dev/null 2>&1; then
  echo "ERROR: termux-services is missing"
  exit 1
fi

echo "== 3. service: btmmhack-alertclient"
mkdir -p "$SVC/log" "$LOGS" "$DIR"
cat > "$SVC/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
exec 2>&1
exec node "$HOME/btmmhack-alerts/termux-client.mjs"
EOS
chmod 700 "$SVC/run"
rm -f "$SVC/down"
cat > "$SVC/log/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
export LOGDIR="${LOGDIR:-$PREFIX/var/log}"
exec "$PREFIX/share/termux-services/svlogger"
EOS
chmod 700 "$SVC/log/run"

echo "== 4. wake lock + service supervisor"
termux-wake-lock >/dev/null 2>&1 || true
if ! pgrep -f runsvdir >/dev/null 2>&1; then
  if command -v setsid >/dev/null 2>&1; then
    setsid runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  else
    nohup runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  fi
  sleep 3
fi
sleep 2
echo "--- sv status:"
sv status "$SVC" 2>&1 || true

echo "== 5. test notification (look at the phone now)"
node "$CLIENT" --test
echo "test exit: $?"
sleep 2

echo "== 6. client log (last lines)"
tail -n 10 "$LOGDIR/sv/btmmhack-alertclient/current" 2>/dev/null || echo "(log file not there yet; check again in 15 seconds)"
echo
echo "Done. Notes:"
echo "- First poll marks the alerts already on the server as seen; new alerts notify from then on."
echo "- The service starts again on phone boot when Termux:Boot + the btmmhack boot script run."
echo "- Set Termux and Termux:API battery use to Unrestricted; allow Termux:API notifications."
echo "- If the test notification made no sound, open Android Settings > Apps > Termux:API > Notifications."
