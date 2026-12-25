#!/usr/bin/env bash
# BTMMHACK: start tailscaled (userspace networking) and bring the Tailscale
# link up. Run this first in a new chat session, before vm/connect.sh.
# Needs the auth key only if this workspace is logged out:
# secret btmmhack_workspace (or TAILSCALE_AUTHKEY).
set -u
TS_DIR="$HOME/.local/tailscale"
TS="$TS_DIR/tailscale"
TS_SOCK="$TS_DIR/tailscaled.sock"
TS_STATE="$TS_DIR/tailscaled.state"
LOG="$TS_DIR/tailscaled.log"
mkdir -p "$TS_DIR"

if [ ! -x "$TS" ] || [ ! -x "$TS_DIR/tailscaled" ]; then
  echo "downloading tailscale..."
  VER=$(curl -fsSL --max-time 20 'https://pkgs.tailscale.com/stable/?mode=json' | python3 -c 'import sys,json; print(json.load(sys.stdin)["Version"])')
  mkdir -p /tmp/tsdl && cd /tmp/tsdl
  curl -fsSL --max-time 120 -o ts.tgz "https://pkgs.tailscale.com/stable/tailscale_${VER}_amd64.tgz"
  tar -xzf ts.tgz
  cp "tailscale_${VER}_amd64/tailscale" "tailscale_${VER}_amd64/tailscaled" "$TS_DIR/"
  chmod +x "$TS" "$TS_DIR/tailscaled"
fi

if ! pgrep -f 'tailscaled --tun=userspace' >/dev/null 2>&1; then
  setsid nohup "$TS_DIR/tailscaled" \
    --tun=userspace-networking \
    --state="$TS_STATE" \
    --socket="$TS_SOCK" \
    --socks5-server=127.0.0.1:1055 \
    --outbound-http-proxy-listen=127.0.0.1:1056 >> "$LOG" 2>&1 &
  sleep 3
fi

IP="$("$TS" --socket="$TS_SOCK" ip -4 2>/dev/null | head -1)"
if [ -z "$IP" ]; then
  # Logged out: join with the saved auth key.
  KEY="${btmmhack_workspace:-${TAILSCALE_AUTHKEY:-}}"
  if [ -n "$KEY" ]; then
    "$TS" --socket="$TS_SOCK" up --auth-key="$KEY" --hostname=btmmhack-workspace --reset
    IP="$("$TS" --socket="$TS_SOCK" ip -4 2>/dev/null | head -1)"
  fi
fi

"$TS" --socket="$TS_SOCK" status
echo
if [ -n "$IP" ]; then
  echo "workspace Tailscale IP: $IP"
else
  echo "workspace is not connected to Tailscale" >&2
  exit 1
fi
