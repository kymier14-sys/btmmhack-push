// OFF / ON kill switch (TODO item 14): one shared state on the phone server.
//
// OFF saves the alert switch mix (alerts_switches + legacy alerts_off) in a
// snapshot, then turns all three phone-alert switches OFF and the legacy
// alerts_off switch OFF. The caller stops a running local model job
// (opts.stopLocalServer). ON writes the snapshot back first, then clears the
// kill doc. Nothing is deleted. OFF cannot close or open trades: this app has
// no trade API. Research only, not financial advice.
//
// KV key kill_switch: { v: 1, off, at, onAt, snapshot }
//   snapshot = { switches: { week, month, asia }, alertsOff: { off, at } } | null
//
// No imports of other project modules: worker, pattern_agent, ai_desk,
// asia_report and local_ai all import this file.

export const KILL_KEY = "kill_switch";
export const KILL_MSG = "Kill switch is OFF: turn it ON on the home screen widget.";

const SW_KEYS = ["week", "month", "asia"];
const ALERTS_SWITCHES_KEY = "alerts_switches";
const ALERTS_OFF_KEY = "alerts_off";
const PATTERN_BOT_KEY = "pattern_bot";
const LOCAL_ERR = "kill switch is OFF: AI work is paused";

/** Error text for AI calls refused while the kill switch is OFF. */
export const KILL_AI_ERR = LOCAL_ERR;

function normSwitches(raw) {
  const out = { week: true, month: true, asia: true };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const k of SW_KEYS) if (typeof raw[k] === "boolean") out[k] = raw[k];
  }
  return out;
}

function normAlertsOff(raw) {
  if (raw && raw.off === true) return { off: true, at: Number(raw.at) || 0 };
  return { off: false, at: 0 };
}

function countOn(sw) {
  let n = 0;
  for (const k of SW_KEYS) if (sw[k]) n++;
  return n;
}

async function kvGet(env, key) {
  try {
    if (!env || !env.ALERTS || typeof env.ALERTS.get !== "function") return null;
    return await env.ALERTS.get(key, "json");
  } catch (_) {
    return null;
  }
}

async function kvPut(env, key, val) {
  await env.ALERTS.put(key, JSON.stringify(val));
}

/** Normalize a kill doc (missing or bad value -> OFF false, no snapshot). */
export function normKill(raw) {
  const out = { v: 1, off: false, at: 0, onAt: 0, snapshot: null };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  out.off = raw.off === true;
  out.at = Number(raw.at) || 0;
  out.onAt = Number(raw.onAt) || 0;
  const s = raw.snapshot;
  if (out.off && s && typeof s === "object" && !Array.isArray(s)) {
    out.snapshot = { switches: normSwitches(s.switches), alertsOff: normAlertsOff(s.alertsOff) };
  }
  return out;
}

/** Read the kill doc from KV (never throws). */
export async function readKillSwitch(env) {
  return normKill(await kvGet(env, KILL_KEY));
}

/** Current alert switches, same rules as worker.readAlertSwitches. */
async function readSwitches(env) {
  const v = await kvGet(env, ALERTS_SWITCHES_KEY);
  if (v && typeof v === "object" && !Array.isArray(v)) return normSwitches(v);
  const off = await kvGet(env, ALERTS_OFF_KEY);
  if (off && off.off === true) return { week: false, month: false, asia: false };
  return { week: true, month: true, asia: true };
}

/**
 * Turn the kill switch OFF (off = true) or ON (off = false).
 * Idempotent: an OFF when already OFF (or ON when already ON) changes nothing
 * and keeps the first snapshot. Options: stopLocalServer (function, called
 * after OFF writes), log (function(text)).
 * Returns { ok: true, changed, doc }.
 */
export async function setKillSwitch(env, now, off, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const cur = await readKillSwitch(env);
  if (off === true && cur.off) return { ok: true, changed: false, doc: cur };
  if (off !== true && !cur.off) return { ok: true, changed: false, doc: cur };
  if (off === true) {
    const sw = await readSwitches(env);
    const aoff = normAlertsOff(await kvGet(env, ALERTS_OFF_KEY));
    const onN = countOn(sw);
    const snapshot = { switches: sw, alertsOff: aoff };
    const doc = { v: 1, off: true, at: now, onAt: cur.onAt, snapshot };
    // Kill doc first: if a later write fails, OFF still holds and the snapshot is kept.
    await kvPut(env, KILL_KEY, doc);
    await kvPut(env, ALERTS_SWITCHES_KEY, { week: false, month: false, asia: false });
    await kvPut(env, ALERTS_OFF_KEY, { off: true, at: now });
    let stopped = "local job none";
    if (typeof opts.stopLocalServer === "function") {
      try {
        await opts.stopLocalServer();
        stopped = "local job stopped";
      } catch (e) {
        stopped = "stop error: " + String((e && e.message) || e);
      }
    }
    log("kill switch: OFF (alerts " + onN + "/3 -> 0/3, snapshot saved, " + stopped + ")");
    return { ok: true, changed: true, doc };
  }
  // ON: put back the alert switches that were on before OFF (no snapshot -> all on).
  const snap = cur.snapshot;
  const sw = snap ? normSwitches(snap.switches) : { week: true, month: true, asia: true };
  const aoff = snap ? normAlertsOff(snap.alertsOff) : { off: false, at: 0 };
  const doc = { v: 1, off: false, at: 0, onAt: now, snapshot: null };
  await kvPut(env, ALERTS_SWITCHES_KEY, sw);
  await kvPut(env, ALERTS_OFF_KEY, aoff);
  await kvPut(env, KILL_KEY, doc);
  log("kill switch: ON (alerts restored " + countOn(sw) + "/3)");
  return { ok: true, changed: true, doc };
}

/**
 * Read-only view for GET /api/kill-switch and the home screen widget:
 * { ok, v, now, off, at, onAt, alerts{week,month,asia,on}, pattern{pairs,
 *   aiMode, localAuto, auto, paused}, local{busy} }.
 * opts.localBusy = true when a local model job is running (localJobBusy()).
 */
export async function killStateView(env, now, opts = {}) {
  const doc = await readKillSwitch(env);
  const sw = await readSwitches(env);
  const bot = await kvGet(env, PATTERN_BOT_KEY);
  const b = bot && typeof bot === "object" && !Array.isArray(bot) ? bot : {};
  const st = b.settings && typeof b.settings === "object" && !Array.isArray(b.settings) ? b.settings : {};
  const pairs = Array.isArray(b.pairs) ? b.pairs.length : 0;
  const aiMode = st.aiMode === "gemini" || st.aiMode === "local" ? st.aiMode : "auto";
  const localAuto = st.localAuto === true;
  return {
    ok: true,
    v: 1,
    now,
    off: doc.off,
    at: doc.at,
    onAt: doc.onAt,
    alerts: { week: sw.week, month: sw.month, asia: sw.asia, on: countOn(sw) },
    pattern: { pairs, aiMode, localAuto, auto: pairs > 0 && (aiMode !== "local" || localAuto), paused: doc.off },
    local: { busy: opts.localBusy === true },
  };
}
