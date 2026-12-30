#!/usr/bin/env node
// BTMMHACK alert client for Termux (Android phone).
//
// Polls the BTMMHACK phone server status API (127.0.0.1:8787, Termux service
// btmmhack-server; it replaced the Cloudflare Worker on 2026-12-23) and shows
// one Android notification for every new alert. It needs no browser and does
// not use ntfy. The server keeps the Pair Chart alert list in /api/status
// (type "pair": leg A on touch, leg B on return after a 25-pip sweep). A
// leg B alert carries its leg A id in notifyId, so it updates the same Android
// notification that leg A opened (phase 2 of notification 1). Type "ai" is the
// Pattern Agent alert when the Gemini quota runs out (one per quota-out episode).
//
// Run as a termux-services service (btmmhack-alertclient) or by hand:
//   node termux-client.mjs          run forever, poll every ALERT_POLL_SEC
//   node termux-client.mjs --once   one poll, then exit
//   node termux-client.mjs --test   show a test notification, then exit
//
// Environment (all optional):
//   ALERT_STATUS_URL   default http://127.0.0.1:8787/api/status
//   ALERT_POLL_SEC     default 15 (min 5, max 300)
//   ALERT_STATE_FILE   default $HOME/btmmhack-alerts/seen.json
//   ALERT_NOTIFY_CMD   default termux-notification (Termux:API)

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

const VERSION = "1.4";
const DEFAULT_URL = "http://127.0.0.1:8787/api/status";
const HOME = process.env.HOME || homedir();
const HOME_DIR = join(HOME, "btmmhack-alerts");

function pollSeconds() {
  const n = Number(process.env.ALERT_POLL_SEC);
  if (!Number.isFinite(n) || n <= 0) return 15;
  return Math.min(300, Math.max(5, Math.round(n)));
}

const CFG = {
  url: process.env.ALERT_STATUS_URL || DEFAULT_URL,
  pollSec: pollSeconds(),
  stateFile: process.env.ALERT_STATE_FILE || join(HOME_DIR, "seen.json"),
  notifyCmd: process.env.ALERT_NOTIFY_CMD || "termux-notification",
  heartbeatSec: 600,
  maxSeen: 400,
  fetchTimeoutMs: 15000,
  notifyTimeoutMs: 20000,
};

// ---------- small helpers ----------

function isoNow() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function log(msg) {
  console.log(isoNow() + " " + msg);
}

function errText(e) {
  return String((e && e.message) || e);
}

function alertKey(a) {
  if (!a || typeof a !== "object") return null;
  if (a.id) return String(a.id);
  if (a.sym && a.side && (a.candleTs || a.t)) {
    return a.sym + "-" + a.side + "-" + (a.candleTs || a.t);
  }
  return null;
}

function sideDir(a) {
  return a.side === "HIGH" ? "HIGH" : "LOW";
}

function fmtNum(v, prec) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toFixed(Number.isInteger(prec) ? prec : 2);
}

export function alertTitle(a) {
  // Pair Chart alerts carry their own title: "Pair Chart · GBPUSD H1".
  // Old tracker / box / Asia alerts, the Pattern Agent quota alert ("ai"),
  // Market Reversal ("rev"), Master Pattern ("mp") and Trade Manager ("tm")
  // alerts also carry a title.
  if (a && (a.type === "pair" || a.type === "tracker" || a.type === "box" || a.type === "asia" || a.type === "ai" || a.type === "rev" || a.type === "mp" || a.type === "tm") && a.title) return String(a.title);
  const verb = a.kind === "retest" ? "back at" : "touched";
  return "BTMMHACK: " + (a.name || a.sym) + " " + verb + " last week " + sideDir(a);
}

export function alertBody(a) {
  if (a && (a.type === "pair" || a.type === "tracker" || a.type === "box" || a.type === "asia" || a.type === "ai" || a.type === "rev" || a.type === "mp" || a.type === "tm") && a.body) return String(a.body);
  const verb = a.kind === "retest" ? "returned to" : "touched";
  return (
    (a.name || a.sym) + " (" + a.sym + ") " + verb + " last week's " + sideDir(a) + " " +
    fmtNum(a.level, a.prec) + ". Price " + fmtNum(a.price, a.prec) + "."
  );
}

// ---------- Android notification (termux-notification) ----------

function notify(title, body, id) {
  const args = [
    "--id", id,
    "--title", title,
    "--content", body,
    "--priority", "high",
    "--group", "btmmhack",
    "--sound",
    "--vibrate", "500,200,500",
  ];
  const r = spawnSync(CFG.notifyCmd, args, {
    encoding: "utf8",
    timeout: CFG.notifyTimeoutMs,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.error) {
    if (r.error.code === "ENOENT") {
      return { ok: false, err: "command not found: " + CFG.notifyCmd };
    }
    return { ok: false, err: errText(r.error) };
  }
  const out = ((r.stdout || "") + (r.stderr || "")).trim();
  if (r.status !== 0) {
    return { ok: false, err: "exit " + r.status + (out ? ": " + out.slice(0, 240) : "") };
  }
  return { ok: true, err: "" };
}

// ---------- seen-alert state ----------

let order = []; // alert keys, oldest first
let seen = new Set();
let lastFatal = null;
let stateLoaded = false;

function loadState() {
  let raw;
  try {
    raw = readFileSync(CFG.stateFile, "utf8");
  } catch (e) {
    if (e && e.code === "ENOENT") return; // true first run
    log("warn: cannot read state file (" + errText(e) + "); treating as first run");
    return;
  }
  try {
    const st = JSON.parse(raw);
    const ids = Array.isArray(st && st.ids) ? st.ids.filter((x) => typeof x === "string") : [];
    order = ids.slice(-CFG.maxSeen);
    seen = new Set(order);
    lastFatal = typeof (st && st.lastFatal) === "string" ? st.lastFatal : null;
    stateLoaded = true;
  } catch (e) {
    log("warn: state file is not valid JSON (" + errText(e) + "); treating as first run");
  }
}

function remember(key) {
  if (!seen.has(key)) {
    seen.add(key);
    order.push(key);
  }
  while (order.length > CFG.maxSeen) {
    const old = order.shift();
    seen.delete(old);
  }
}

function saveState() {
  try {
    mkdirSync(dirname(CFG.stateFile), { recursive: true });
    const tmp = CFG.stateFile + ".tmp";
    writeFileSync(
      tmp,
      JSON.stringify({ v: 1, updated: Math.floor(Date.now() / 1000), lastFatal, ids: order }, null, 0),
    );
    renameSync(tmp, CFG.stateFile);
  } catch (e) {
    logThrottled("cannot write state file (" + errText(e) + ")", 300);
  }
}

// ---------- throttled log lines ----------

const lastLogAt = new Map();

function logThrottled(msg, everySec) {
  const now = Date.now();
  const prev = lastLogAt.get(msg) || 0;
  if (now - prev >= everySec * 1000) {
    lastLogAt.set(msg, now);
    log(msg);
  }
}

// ---------- one poll ----------

export async function pollOnce() {
  if (!stateLoaded) loadState();
  const res = await fetch(CFG.url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(CFG.fetchTimeoutMs),
  });
  if (!res.ok) throw new Error("status API HTTP " + res.status);
  const data = await res.json();
  if (!data || !Array.isArray(data.alerts)) throw new Error("status API has no alerts list");

  const alerts = data.alerts;

  if (!stateLoaded) {
    // First run: mark everything already on the server as seen. Do not send
    // a burst of notifications for alerts from before the client existed.
    for (const a of alerts) {
      const k = alertKey(a);
      if (k) remember(k);
    }
    stateLoaded = true;
    lastFatal = data.fatal || null;
    saveState();
    log("first run: " + alerts.length + " existing alert(s) on server, " + seen.size + " marked as seen");
    return { firstRun: true, existing: alerts.length, newAlerts: 0, notified: 0, failed: 0, alerts: alerts.length, lastRun: data.lastRun || 0, fatal: data.fatal || null };
  }

  // Alerts switched OFF on the dashboard: show nothing. Remember every alert
  // on the server as seen so turning alerts back ON sends no burst of old
  // notifications. The feed-error state is also updated silently.
  if (data.alertsOff === true) {
    let marked = 0;
    for (const a of alerts) {
      const k = alertKey(a);
      if (k && !seen.has(k)) {
        remember(k);
        marked++;
      }
    }
    const fatalOff = data.fatal ? String(data.fatal) : null;
    if (fatalOff !== lastFatal) lastFatal = fatalOff;
    if (marked > 0) saveState();
    logThrottled("alerts are OFF on the dashboard: " + alerts.length + " alert(s) on server, no notifications", 600);
    return { firstRun: false, alertsOff: true, existing: alerts.length, newAlerts: 0, notified: 0, muted: marked, failed: 0, alerts: alerts.length, lastRun: data.lastRun || 0, fatal: fatalOff };
  }

  // New alerts, oldest first so they show in time order on the phone.
  const fresh = [];
  const batch = new Set();
  for (const a of alerts) {
    const k = alertKey(a);
    if (!k || seen.has(k) || batch.has(k)) continue;
    batch.add(k);
    fresh.push([k, a]);
  }
  fresh.reverse();

  let notified = 0;
  let failed = 0;
  let muted = 0;
  for (const [k, a] of fresh) {
    // Alerts recorded while the switch was OFF are marked muted: remember
    // them without a notification.
    if (a.muted === true) {
      remember(k);
      muted++;
      continue;
    }
    const title = alertTitle(a);
    const body = alertBody(a);
    // leg B carries the leg A alert id in notifyId: it updates the same Android
    // notification that leg A opened (phase 2 of notification 1).
    const nid = "btmmhack-" + (a.notifyId ? String(a.notifyId) : k);
    const r = notify(title, body, nid);
    if (r.ok) {
      remember(k);
      notified++;
      log("ALERT " + k + " | " + title + " | " + body);
    } else {
      failed++;
      logThrottled("notify FAILED for " + k + ": " + r.err, 300);
    }
  }
  if (notified > 0 || muted > 0) saveState();
  if (muted > 0) log("muted: " + muted + " alert(s) recorded while alerts were OFF, no notifications");

  // Feed error from the Worker (E8 feed down): warn once per distinct error.
  const fatal = data.fatal ? String(data.fatal) : null;
  if (fatal && fatal !== lastFatal) {
    const r = notify("BTMMHACK alerts: feed error", "The alert check stopped: " + fatal.slice(0, 180), "btmmhack-feed-error");
    if (r.ok) log("feed error notified: " + fatal.slice(0, 180));
    else logThrottled("feed error notify FAILED: " + r.err, 300);
  }
  if (fatal !== lastFatal) {
    lastFatal = fatal;
    saveState();
  }
  // Alerts whose notification failed stay unseen, so the next poll retries them.

  return { firstRun: false, alertsOff: false, existing: alerts.length, newAlerts: fresh.length, notified, muted, failed, alerts: alerts.length, lastRun: data.lastRun || 0, fatal };
}

// ---------- modes ----------

function cmdTest() {
  const r = notify(
    "BTMMHACK test alert",
    "Termux alert client is running. Alerts will show here with the browser closed.",
    "btmmhack-test",
  );
  if (r.ok) {
    console.log("test notification sent (check the phone notification shade)");
    return 0;
  }
  console.error("test notification FAILED: " + r.err);
  console.error("Check on the phone: pkg install termux-api; install the Termux:API app (F-Droid); allow notifications for Termux:API.");
  return 1;
}

async function cmdOnce() {
  try {
    const s = await pollOnce();
    console.log(JSON.stringify(s));
    return 0;
  } catch (e) {
    console.error("poll failed: " + errText(e));
    return 1;
  }
}

async function cmdRun() {
  loadState();
  log("start v" + VERSION + " url=" + CFG.url + " poll=" + CFG.pollSec + "s state=" + CFG.stateFile + " notify=" + CFG.notifyCmd);
  let stopping = false;
  const stop = () => {
    stopping = true;
    log("stop requested");
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  let lastHeartbeat = 0;
  let lastError = "";
  while (!stopping) {
    const started = Date.now();
    try {
      const s = await pollOnce();
      if (lastError) {
        log("poll OK again");
        lastError = "";
      }
      if (s.firstRun || s.notified > 0 || s.failed > 0) lastHeartbeat = started;
      if (started - lastHeartbeat >= CFG.heartbeatSec * 1000) {
        lastHeartbeat = started;
        log("heartbeat: alerts=" + s.alerts + " new=" + s.newAlerts + " seen=" + seen.size + " lastRun=" + s.lastRun);
      }
    } catch (e) {
      const msg = errText(e);
      if (msg !== lastError) {
        log("poll failed: " + msg + " (will retry every " + CFG.pollSec + "s)");
        lastError = msg;
      } else {
        logThrottled("poll still failing: " + msg, 300);
      }
    }
    const waitMs = Math.max(1000, CFG.pollSec * 1000 - (Date.now() - started));
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  return 0;
}

function usage() {
  console.log(
    [
      "BTMMHACK Termux alert client v" + VERSION,
      "Usage: node termux-client.mjs [--run | --once | --test | --help]",
      "  (no flag)  poll " + CFG.url + " every " + CFG.pollSec + "s and notify new alerts",
      "  --once     one poll, print the result as JSON, exit",
      "  --test     show a test notification through termux-notification",
      "Env: ALERT_STATUS_URL, ALERT_POLL_SEC, ALERT_STATE_FILE, ALERT_NOTIFY_CMD",
    ].join("\n"),
  );
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("-h") || args.has("--help")) {
    usage();
    return 0;
  }
  if (args.has("--test")) return cmdTest();
  if (args.has("--once")) return cmdOnce();
  return cmdRun();
}

// Run only when this file is the script path. `node --input-type=module -e`
// leaves argv[1] undefined, so importing the helpers from a one-liner must not
// start the polling loop.
const invokedDirectly = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().then((code) => process.exit(code)).catch((e) => {
    console.error("fatal: " + errText(e));
    process.exit(1);
  });
}
