#!/usr/bin/env node
// SSH ProxyCommand client. Runs on the work machine.
// Pipes stdin/stdout of ssh to the WebSocket bridge on the phone.
// Usage: node proxy.mjs wss://<name>.trycloudflare.com
const url = process.argv[2];
if (!url) {
  process.stderr.write('usage: node proxy.mjs wss://<name>.trycloudflare.com\n');
  process.exit(2);
}

const ws = new WebSocket(url);
ws.binaryType = 'arraybuffer';

ws.onopen = () => {
  process.stdin.on('data', (d) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(d);
  });
  process.stdin.on('end', () => {
    try { ws.close(); } catch {}
  });
  process.stdin.resume();
};

ws.onmessage = (e) => {
  process.stdout.write(
    typeof e.data === 'string' ? Buffer.from(e.data) : Buffer.from(e.data)
  );
};

ws.onerror = () => {
  process.stderr.write('proxy: websocket error\n');
  process.exit(1);
};

ws.onclose = () => process.exit(0);
