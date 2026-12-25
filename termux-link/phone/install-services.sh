#!/data/data/com.termux/files/usr/bin/sh
# BTMMHACK: install termux-services, add the bridge + tunnel services,
# enable sshd as a service, and add the boot script.
# Run on the phone over SSH: sh -s < install-services.sh
# Safe to run more than once.
set -u

LINK="$HOME/termux-link"
LOGS="$LINK/logs"
SVDIR="$PREFIX/var/service"
SVLOG="$PREFIX/share/termux-services/svlogger"
BOOT="$HOME/.termux/boot/btmmhack.sh"
export SVDIR
export LOGDIR="$PREFIX/var/log"

echo "== 1. install termux-services"
pkg install -y termux-services >/dev/null 2>&1
if ! command -v runsvdir >/dev/null 2>&1 || ! command -v sv >/dev/null 2>&1; then
  echo "ERROR: termux-services install failed"
  exit 1
fi
echo "runit: $(command -v runsvdir) $(command -v sv)"

mkdir -p "$LOGS" "$HOME/.termux/boot"

# Log helper: svlogger needs LOGDIR, which runsvdir only has when it was started
# from a normal Termux shell or the boot script.
make_log() {
  mkdir -p "$SVDIR/$1/log"
  rm -f "$SVDIR/$1/log/run"
  cat > "$SVDIR/$1/log/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
export LOGDIR="${LOGDIR:-$PREFIX/var/log}"
exec "$PREFIX/share/termux-services/svlogger"
EOS
  chmod 700 "$SVDIR/$1/log/run"
}

echo "== 2. service: btmmhack-bridge (ws 127.0.0.1:8081 -> tcp 127.0.0.1:8022)"
mkdir -p "$SVDIR/btmmhack-bridge"
cat > "$SVDIR/btmmhack-bridge/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
exec 2>&1
exec node "$HOME/termux-link/bridge.mjs" 8081 8022
EOS
chmod 700 "$SVDIR/btmmhack-bridge/run"
rm -f "$SVDIR/btmmhack-bridge/down"
make_log btmmhack-bridge

echo "== 3. service: btmmhack-tunnel (cloudflared quick tunnel -> 8081)"
mkdir -p "$SVDIR/btmmhack-tunnel"
cat > "$SVDIR/btmmhack-tunnel/run" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
exec 2>&1
exec cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8081
EOS
chmod 700 "$SVDIR/btmmhack-tunnel/run"
rm -f "$SVDIR/btmmhack-tunnel/down"
make_log btmmhack-tunnel

echo "== 4. enable sshd service"
rm -f "$SVDIR/sshd/down"
make_log sshd
chmod 700 "$SVDIR/sshd/run" 2>/dev/null || true

echo "== 5. boot script: $BOOT"
cat > "$BOOT" <<'EOS'
#!/data/data/com.termux/files/usr/bin/sh
# BTMMHACK: start on phone boot (runs through the Termux:Boot app).
# Starts the wake lock and the runit service supervisor. The services
# sshd, btmmhack-bridge and btmmhack-tunnel then start by themselves.
export PATH="$PREFIX/bin:$PATH"
export SVDIR="$PREFIX/var/service"
export LOGDIR="$PREFIX/var/log"
mkdir -p "$HOME/termux-link/logs"
exec >> "$HOME/termux-link/logs/boot.log" 2>&1
echo "=== boot $(date) ==="
termux-wake-lock
if ! pgrep -f runsvdir >/dev/null 2>&1; then
  runsvdir -P "$SVDIR" &
fi
EOS
chmod 700 "$BOOT"

echo "== 6. stop hand-started sshd listener (open SSH sessions keep running)"
pkill -x sshd 2>/dev/null || true
sleep 1

echo "== 7. start runsvdir"
if ! pgrep -f runsvdir >/dev/null 2>&1; then
  if command -v setsid >/dev/null 2>&1; then
    setsid runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  else
    nohup runsvdir -P "$SVDIR" >> "$LOGS/runsvdir.log" 2>&1 &
  fi
fi
sleep 8

echo "== 8. status"
sv status "$SVDIR/sshd" "$SVDIR/btmmhack-bridge" "$SVDIR/btmmhack-tunnel" 2>&1
echo "== new tunnel address:"
grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOGDIR/sv/btmmhack-tunnel/current" 2>/dev/null | tail -1
echo "== note: stop any hand-started bridge/cloudflared and open Termux:Boot + Battery settings by hand."
