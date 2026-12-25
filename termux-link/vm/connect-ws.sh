#!/usr/bin/env sh
# BTMMHACK fallback: SSH to the phone through the WebSocket bridge and a
# Cloudflare quick tunnel. Use only if Tailscale is not available.
# Usage: sh connect-ws.sh wss://<name>.trycloudflare.com [termux-user] [command...]
set -e

URL="$1"
USER_NAME="${2:-u0_a349}"
shift 2 2>/dev/null || shift $# 2>/dev/null || true

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
KEY="${HOME}/.ssh/termux_link"

if [ -z "$URL" ]; then
  echo "usage: sh connect-ws.sh wss://<name>.trycloudflare.com [termux-user] [command...]" >&2
  exit 2
fi

exec ssh \
  -i "$KEY" \
  -o IdentitiesOnly=yes \
  -o BatchMode=yes \
  -o StrictHostKeyChecking=accept-new \
  -o HostKeyAlias=btmmhack-phone-ws \
  -o UserKnownHostsFile="${HOME}/.ssh/known_hosts_termux" \
  -o ServerAliveInterval=15 \
  -o ServerAliveCountMax=4 \
  -o "ProxyCommand=node '${DIR}/proxy.mjs' '${URL}'" \
  -p 8022 \
  "${USER_NAME}@termux" "$@"
