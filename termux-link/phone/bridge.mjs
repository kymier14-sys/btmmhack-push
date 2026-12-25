#!/usr/bin/env node
// WebSocket -> TCP bridge. Runs on the phone in Termux.
// Exposes the local SSH server (port 8022) as a WebSocket on port 8080.
// No npm packages needed.
// Usage: node bridge.mjs [wsPort] [sshPort]
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';

const WS_PORT = Number(process.argv[2] || 8080);
const SSH_PORT = Number(process.argv[3] || 8022);
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('termux-link bridge is running\n');
});

function sendFrame(sock, op, payload) {
  const len = payload.length;
  let head;
  if (len < 126) {
    head = Buffer.from([0x80 | op, len]);
  } else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | op;
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | op;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  sock.write(Buffer.concat([head, payload]));
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  socket.setNoDelay(true);

  const tcp = net.connect(SSH_PORT, '127.0.0.1');
  tcp.setNoDelay(true);

  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        off = 10;
      }
      let mask = null;
      if (masked) {
        if (buf.length < off + 4) return;
        mask = buf.subarray(off, off + 4);
        off += 4;
      }
      if (buf.length < off + len) return;
      const payload = Buffer.from(buf.subarray(off, off + len));
      buf = buf.subarray(off + len);
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      if (op === 0x8) {
        socket.end();
        return;
      } else if (op === 0x9) {
        sendFrame(socket, 0xa, payload);
      } else if (op === 0x1 || op === 0x2 || op === 0x0) {
        if (payload.length) tcp.write(payload);
      }
    }
  });

  tcp.on('data', (d) => {
    if (!socket.destroyed) sendFrame(socket, 0x2, d);
  });
  tcp.on('error', () => socket.destroy());
  tcp.on('close', () => {
    if (!socket.destroyed) {
      try { sendFrame(socket, 0x8, Buffer.alloc(0)); } catch {}
      socket.end();
    }
  });
  socket.on('error', () => tcp.destroy());
  socket.on('close', () => tcp.destroy());
});

server.listen(WS_PORT, '127.0.0.1', () => {
  console.log(`bridge: ws://127.0.0.1:${WS_PORT} -> tcp 127.0.0.1:${SSH_PORT}`);
});
