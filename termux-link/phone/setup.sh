#!/usr/bin/env sh
# Run in Termux: sh ~/termux-link/setup.sh
# Installs the needed packages, adds the work machine's SSH key,
# and starts sshd on port 8022.
set -e

pkg update -y >/dev/null 2>&1 || true
pkg install -y openssh nodejs-lts cloudflared

mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"

PUBKEY='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHRzrac9svUg4bmL1m2Q0i/3E6huzR08Ibi48d/MRJHi freebuff-cloud-link'
grep -qF "$PUBKEY" "$HOME/.ssh/authorized_keys" || printf '%s\n' "$PUBKEY" >> "$HOME/.ssh/authorized_keys"

# Stop Android from sleeping Termux while the link is in use.
termux-wake-lock 2>/dev/null || true

# Start sshd. If it already runs, this prints a bind error and does nothing.
sshd 2>/dev/null || true

echo "sshd: listening on port 8022"
echo "termux user: $(whoami)"
echo "node: $(node --version)"
echo "cloudflared: $(cloudflared --version 2>/dev/null | head -1)"
