// Test the phone alert client with a Pattern Agent "ai" alert (Gemini quota out).
// No real notification: a fake notify script writes its arguments to a log file
// and a fake status server serves the alert list on 127.0.0.1. The live alert
// client state (seen.json) is not touched.
// Run on the phone: node ~/local-ai/ai-alert-client-test.mjs
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";

const HOME = process.env.HOME || "";
const CLIENT = path.join(HOME, "btmmhack-alerts", "termux-client.mjs");
const DIR = path.join(HOME, "local-ai", "ai-alert-test");
fs.mkdirSync(DIR, { recursive: true });
const stateFile = path.join(DIR, "seen.json");
const notifyLog = path.join(DIR, "notify.log");
const notifyScript = path.join(DIR, "fake-notify.sh");
for (const f of [stateFile, notifyLog]) {
  try {
    fs.rmSync(f);
  } catch (_) {}
}
fs.writeFileSync(notifyScript, "#!/data/data/com.termux/files/usr/bin/sh\necho \"$@\" >> " + JSON.stringify(notifyLog) + "\nexit 0\n", { mode: 0o755 });

const alert = {
  id: "ai-quota-1798219000",
  type: "ai",
  t: 1798219000,
  title: "BTMMHACK \u00b7 Gemini quota out",
  body: "Gemini quota out: automatic scans paused. ANALYZE and the weekly review use the local backup model. One tiny Gemini test runs every 30 minutes until Gemini answers.",
};
let active = [{ id: "pair-old-1", type: "pair", title: "Pair Chart \u00b7 GBPUSD H1", body: "old alert" }];
const srv = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true, alerts: active, alertsOff: false, lastRun: 1 }));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
// Async spawn: the fake status server runs in this process, so the event loop
// must stay free while the client polls it.
const run = () =>
  new Promise((resolve) => {
    const c = spawn(process.execPath, [CLIENT, "--once"], {
      env: Object.assign({}, process.env, {
        ALERT_STATUS_URL: "http://127.0.0.1:" + port + "/api/status",
        ALERT_STATE_FILE: stateFile,
        ALERT_NOTIFY_CMD: notifyScript,
      }),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "",
      err = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (err += d));
    const to = setTimeout(() => {
      try {
        c.kill();
      } catch (_) {}
    }, 20000);
    c.on("close", (code) => {
      clearTimeout(to);
      resolve({ stdout: out, stderr: err, status: code });
    });
  });
const lastJson = (s) => {
  const line = String(s || "")
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .pop();
  try {
    return line ? JSON.parse(line) : null;
  } catch (_) {
    return null;
  }
};

// 1) first run: existing alerts are marked seen, nothing is sent
let r = await run();
const j1 = lastJson(r.stdout);
// 2) a new "ai" alert arrives: one notification with its title and body
active = [alert].concat(active);
r = await run();
const j2 = lastJson(r.stdout);
const notifyText = fs.existsSync(notifyLog) ? fs.readFileSync(notifyLog, "utf8") : "";
const lines = notifyText.split("\n").filter(Boolean);
// 3) same alert on the next poll: no second notification
r = await run();
const j3 = lastJson(r.stdout);
// 4) an "ai" alert queued muted (alerts were off): marked seen silently
active = [Object.assign({}, alert, { id: "ai-quota-1798219999", muted: true })].concat(active);
r = await run();
const j4 = lastJson(r.stdout);
srv.close();
if (!j2) console.log("client output:", JSON.stringify(r.stdout), "stderr:", JSON.stringify(r.stderr));

const usable =
  j1 && j1.firstRun === true && j1.notified === 0 &&
  j2 && j2.firstRun === false && j2.notified === 1 && j2.failed === 0 &&
  j3 && j3.notified === 0 && j3.failed === 0 &&
  j4 && j4.notified === 0 && j4.muted === 1 &&
  lines.length === 1 &&
  lines[0].includes(alert.title) &&
  lines[0].includes(alert.body) &&
  lines[0].includes("--id btmmhack-ai-quota-1798219000");
console.log("first run:", JSON.stringify(j1));
console.log("new ai alert:", JSON.stringify(j2));
console.log("same alert again:", JSON.stringify(j3));
console.log("muted ai alert:", JSON.stringify(j4));
console.log("fake notify lines:", lines.length);
if (lines[0]) console.log("fake notify args:", lines[0]);
console.log("USABLE", usable);
process.exit(usable ? 0 : 2);
