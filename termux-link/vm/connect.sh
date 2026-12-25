#!/usr/bin/env sh
# BTMMHACK: SSH to the phone over Tailscale (fixed address, no public URL).
# Usage: sh connect.sh [termux-user] [command...]
#   default user: u0_a349
#   phone Tailscale IP: 100.76.87.66 (override with PHONE_TS_IP)
# Run vm/tailscale-up.sh first in a new session.
set -e

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
KEY="${HOME}/.ssh/termux_link"
PHONE_IP="${PHONE_TS_IP:-100.76.87.66}"
USER_NAME="${1:-u0_a349}"
if [ "$#" -gt 0 ]; then shift; fi

exec ssh \
  -i "$KEY" \
  -o IdentitiesOnly=yes \
  -o BatchMode=yes \
  -o StrictHostKeyChecking=accept-new \
  -o HostKeyAlias=btmmhack-phone \
  -o UserKnownHostsFile="${HOME}/.ssh/known_hosts_termux" \
  -o ServerAliveInterval=15 \
  -o ServerAliveCountMax=4 \
  -o "ProxyCommand=python3 '${DIR}/tailscale-proxy.py' %h %p" \
  -p 8022 \
  "${USER_NAME}@${PHONE_IP}" "$@"
