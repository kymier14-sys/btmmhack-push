#!/usr/bin/env bash
# BTMMHACK (work machine side): upload the phone server files to the phone.
# Usage: bash termux-link/vm/upload-phone-server.sh [kv.json]
#   kv.json  optional migrated KV store ({"state":"..","catalog":"..","alerts_off":".."});
#            without it the phone keeps the kv.json it already has.
# Secrets go from the environment (E8_API_KEY, optional GEMINI_API_KEY for the
# daily Asia report) and alerts/ui-key.txt (UI key) into
# ~/btmmhack-server/env on the phone (mode 600).
# No secret is printed. The phone-side installer is
# termux-link/phone/install-phone-server.sh (run separately over ssh).
set -euo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PHONE="sh $DIR/termux-link/vm/connect.sh u0_a349"
KV="${1:-}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
chmod 700 "$TMP"

put() { # put <local file> <phone path>
  $PHONE "cat > \"$2\"" < "$1"
}

echo "== 1. folders"
$PHONE 'mkdir -p "$HOME/btmmhack-server/scripts" && chmod 700 "$HOME/btmmhack-server"'

echo "== 2. code (worker code + shared page UI fx + Pair Chart alerts + box alerts + Asia report + MM Cycle Guide / Backtest)"
for f in phone_server.mjs worker.mjs adr_tracker.mjs pair_alerts.mjs pair_chart.mjs news_calendar.mjs ui_fx.mjs box_alert.mjs asia_report.mjs mm_backtest.mjs mm_guide_page.mjs mm_playbook_data.mjs; do
  put "$DIR/alerts/$f" "\$HOME/btmmhack-server/scripts/$f"
  echo "  $f"
done

echo "== 3. env file (mode 600, values not printed)"
[ -n "${E8_API_KEY:-}" ] || { echo "ERROR: E8_API_KEY is not set here"; exit 1; }
{
  printf 'E8_API_KEY=%s\n' "$E8_API_KEY"
  printf 'UI_KEY=%s\n' "$(cat "$DIR/alerts/ui-key.txt")"
  if [ -n "${GEMINI_API_KEY:-}" ]; then printf 'GEMINI_API_KEY=%s\n' "$GEMINI_API_KEY"; fi
} > "$TMP/env"
chmod 600 "$TMP/env"
put "$TMP/env" "\$HOME/btmmhack-server/env"
$PHONE 'chmod 600 "$HOME/btmmhack-server/env" && wc -l < "$HOME/btmmhack-server/env"'
if [ -n "${GEMINI_API_KEY:-}" ]; then echo "  GEMINI_API_KEY: set (not printed)"; else echo "  GEMINI_API_KEY: not set (Asia report uses the rule score only)"; fi

if [ -n "$KV" ]; then
  echo "== 4. kv.json (migrated state)"
  chmod 600 "$KV"
  put "$KV" "\$HOME/btmmhack-server/kv.json"
  $PHONE 'chmod 600 "$HOME/btmmhack-server/kv.json" && wc -c < "$HOME/btmmhack-server/kv.json"'
fi
echo "upload done. Next: sh termux-link/vm/connect.sh u0_a349 'sh -s' < termux-link/phone/install-phone-server.sh"
