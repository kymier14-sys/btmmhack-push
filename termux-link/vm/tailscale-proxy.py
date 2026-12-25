#!/usr/bin/env python3
"""SSH ProxyCommand through the local tailscaled SOCKS5 proxy.

tailscaled runs with --tun=userspace-networking in this workspace, so apps
reach the Tailscale network through the SOCKS5 proxy on 127.0.0.1:1055.

Usage: tailscale-proxy.py <host> <port>
"""
import os
import socket
import struct
import sys
import threading

PROXY_HOST = os.environ.get("TS_SOCKS_HOST", "127.0.0.1")
PROXY_PORT = int(os.environ.get("TS_SOCKS_PORT", "1055"))


def recvn(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("proxy closed the connection")
        buf += chunk
    return buf


def main():
    if len(sys.argv) < 3:
        sys.stderr.write("usage: tailscale-proxy.py <host> <port>\n")
        return 2
    host, port = sys.argv[1], int(sys.argv[2])

    sock = socket.create_connection((PROXY_HOST, PROXY_PORT), timeout=20)
    sock.sendall(b"\x05\x01\x00")  # SOCKS5, no auth
    if recvn(sock, 2) != b"\x05\x00":
        sys.stderr.write("tailscale proxy: SOCKS5 greeting failed\n")
        return 1

    try:
        ip = socket.inet_aton(socket.gethostbyname(host))
        req = b"\x05\x01\x00\x01" + ip + struct.pack(">H", port)
    except OSError:
        hb = host.encode()
        req = b"\x05\x01\x00\x03" + bytes([len(hb)]) + hb + struct.pack(">H", port)
    sock.sendall(req)
    rep = recvn(sock, 4)
    if rep[1] != 0:
        sys.stderr.write(f"tailscale proxy: connect failed (code {rep[1]})\n")
        return 1
    if rep[3] == 1:
        recvn(sock, 4 + 2)
    elif rep[3] == 3:
        recvn(sock, recvn(sock, 1)[0] + 2)
    else:
        recvn(sock, 16 + 2)
    sock.settimeout(None)

    def stdin_to_sock():
        try:
            while True:
                data = os.read(0, 65536)
                if not data:
                    break
                sock.sendall(data)
        except OSError:
            pass
        try:
            sock.shutdown(socket.SHUT_WR)
        except OSError:
            pass

    threading.Thread(target=stdin_to_sock, daemon=True).start()
    try:
        while True:
            data = sock.recv(65536)
            if not data:
                break
            os.write(1, data)
    except OSError:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
