// BTMMHACK phone server: AI Desk behind the overlay button (overlay menu + /desk page).
//
// The AI Desk watches the taps of the overlay button, its menus and the dashboard
// list (KV ai_desk_taps, last 2,000) and, every 2 minutes, adds one short AI line
// to its feed when a big change arrived: a new Pair Chart alert, a new saved
// signal or a new Asia report. ASK / CHART (POST /api/desk/ask) answer a
// question on the /desk page with the desk brief.
//
// Engine = the shared AI mode (auto / gemini / local): Auto uses Gemini,
// the local model when Gemini is quota out or day capped; Gemini calls count on
// the shared 400/day counter (ai_state, noteGeminiOk / noteGeminiFail). Limits:
// one tick line per 10 minutes, at most 60 desk calls per UTC day (tick + ask),
// at most 15 ASK an hour, one ASK at a time.
//
// KV keys:
//   ai_desk       { v, seeded, feed, seenAlerts, seenSignals, seenAsia,
//                   lastTickLineAt, tries, day, dayCalls, askTimes }
//   ai_desk_taps  { v, taps: [{ at, k, label }] }  ring buffer, last 2,000
//
// Research only: no orders, no push alerts, no settings changed. Not financial advice.

import { readPatternBot, askGemini } from "./pattern_agent.mjs";
import { GEMINI_MODEL_DEFAULT, parseGeminiJson } from "./asia_report.mjs";
import {
  GEMINI_DAY_CAP,
  readAiState,
  geminiDayCapped,
  noteGeminiOk,
  noteGeminiFail,
  runLocalJob,
  localModelLabel,
} from "./local_ai.mjs";
import { buildChartsStatus } from "./pair_chart.mjs";
import { buildTrackerStatus } from "./adr_tracker.mjs";
import { readKillSwitch, KILL_MSG } from "./kill_switch.mjs";

export const DESK_V = 1;
export const DESK_KEY = "ai_desk";
export const DESK_TAPS_KEY = "ai_desk_taps";
export const DESK_TAPS_MAX = 2000; // ring buffer of the last taps
export const DESK_FEED_MAX = 30;
export const DESK_FEED_VIEW = 20;
export const DESK_SEEN_MAX = 120; // seen alert ids / signal keys kept
export const DESK_TICK_GAP_SEC = 600; // at most one tick line per 10 minutes
export const DESK_DAY_CALLS_MAX = 60; // desk AI calls per UTC day (tick + ask)
export const DESK_ASK_PER_HOUR = 15;
export const DESK_TRIES_MAX = 3; // failed tries for the same pending change, then drop
export const DESK_Q_MAX = 600;
export const DESK_Q_FEED = 300;
export const DESK_LINE_MIN = 8;
export const DESK_LINE_MAX = 240;
export const DESK_ANSWER_MAX = 900;
export const DESK_ANSWER_LINES = 12;
export const DESK_TICK_TIMEOUT_MS = 30000;
export const DESK_ASK_TIMEOUT_MS = 45000;
export const DESK_LOCAL_TIMEOUT_MS = 180000;
export const DESK_LOCAL_ASK_TOKENS = 400;
export const DESK_LOCAL_TICK_TOKENS = 120;
export const DESK_BRIEF_TAPS = 12;
export const DESK_BRIEF_ALERTS = 12;
export const DESK_BRIEF_SIGNALS = 12;
export const DESK_BRIEF_TRACKER = 8;
export const DESK_BRIEF_ASIA = 8;
export const DESK_BRIEF_FEED = 5;
export const DESK_CHART_PAIRS = 4;
export const DESK_CHART_CANDLES = 24;
// Build 2 inputs: pictures and files (POST /api/desk/ask) and Gemini Live voice (POST /api/desk/live).
export const DESK_ATT_MAX = 6 * 1024 * 1024; // 6 MB decoded
export const DESK_TEXT_MAX = 100000; // text / CSV characters sent to the model
export const DESK_ATT_MIMES = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain", "text/csv"];
export const DESK_INPUT_SRCS = ["screen", "voice", "live", "camera", "gallery", "file"];
export const DESK_LIVE_AUDIO_MAX = 6 * 1024 * 1024; // raw PCM16 16 kHz, about 3 minutes
export const DESK_LIVE_MODEL_DEFAULT = "gemini-3.8-live";
export const DESK_LIVE_WS_URL = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
export const DESK_LIVE_TIMEOUT_MS = 60000;
export const DESK_DEFAULT_QUESTIONS = {
  screen: "Read this screen. What stands out and what would you watch next?",
  camera: "Read this picture. What stands out and what would you watch next?",
  gallery: "Read this picture. What stands out and what would you watch next?",
  file: "Read this file. What stands out and what would you watch next?",
};

// Taps: k must be one of these; cat needs which, page needs a page id, soon needs a tile.
// Build 2: the six input tiles log their own key (screen, voice, live, camera, gallery, file).
export const DESK_TAP_KEYS = ["button", "cat", "back", "close", "hide", "ask", "chart", "page", "soon", "screen", "voice", "live", "camera", "gallery", "file"];
export const DESK_INPUT_TILES = ["screen", "voice", "live", "camera", "gallery", "file"];
export const DESK_CAT_WHICH = ["ai", "dash", "trade"];
export const DESK_PAGE_IDS = ["hl", "tracker", "mm-guide", "trade-plan", "news", "asia", "box"];
export const DESK_PAGE_LABELS = {
  hl: "High Low Alerts",
  tracker: "Peak Formations",
  "mm-guide": "MM Cycle Guide",
  "trade-plan": "Trade Plan",
  news: "News Releases",
  asia: "Asia Report",
  box: "Box Record",
};
export const DESK_SOON_TILES = ["screen", "voice", "live", "camera", "gallery", "file"];

export const DESK_CHART_QUESTION = "Read my charts: what stands out and what would you watch next?";

export const DESK_SYSTEM_PROMPT = `You are the AI Desk of a one-person BTMM research desk (the BTMMHACK phone dashboard). Research only, not financial advice. You never place orders, never give position sizes and never tell the user to buy or sell. You do not change any setting.
You see one JSON brief: at (UTC seconds), atET, changed (what is new since the last look: alerts, signals, asia), taps (the last taps on the AI Desk button, its menu and the dashboard list: label, time ET), alerts (current Pair Chart alerts: pair, tf, leg "A" = first touch of a box edge, leg "B" = back at the edge after a sweep / potential second leg, edge, level, price, distPips, time), signals (latest Pattern Agent result per pair and time frame: bias LONG / SHORT / NONE, setup, prob, time), tracker (pairs on the home screen widgets: price, ADR(14) in pips, usedPct = part of the ADR used today), asia (today's Asia report: pair, bias SELL / WATCH / NEUTRAL, score 0-10, structure), feed (your last lines), and on a chart question charts (up to 4 widget pairs: live bid / ask, last-week box high / low, last-month box high / low, the last 24 H1 candles [open,high,low,close] oldest first, and the pips from live to each box edge).
Rules:
- Use only the numbers in the brief. Do not invent prices, levels, times or news.
- Say "no data" when something is missing. If nothing big changed, say that in a short line.
- No orders, no trade instructions, no position sizes. You may say what to watch (levels, boxes, sweeps, legs, alerts) as research notes.
- Plain text only: no markdown, no bullets, no headings.
- Tick line: 1-2 short sentences, max 240 characters, about what changed and what to watch next.
- Answer: max 900 characters, max 12 short lines, direct and useful for the question.
Answer with one JSON object only: {"line":"..."} for a tick line, or {"answer":"..."} for a question.`;

export const DESK_SYSTEM_PROMPT_LOCAL = `You are the AI Desk of a one-person BTMM research desk. Research only, not financial advice. Never place orders and never give position sizes. You get a JSON brief: changed (new alerts, signals, asia), taps, alerts, signals, tracker, asia, charts (for chart questions), feed. Use only the numbers in the brief. Do not invent prices. Plain text, no markdown. Tick line: 1-2 short sentences, max 240 characters. Answer: max 900 characters, short lines. Answer with one JSON object only: {"line":"..."} for a tick line or {"answer":"..."} for a question.`;

export const DESK_LIVE_SYSTEM_PROMPT = `You are the AI Desk of a one-person BTMM research desk (the BTMMHACK phone dashboard), on a voice call. Research only, not financial advice. You never place orders, never give position sizes and never tell the user to buy or sell. You do not change any setting. You get the desk brief as JSON below the rules. Use only the numbers in the brief. Do not invent prices, levels, times or news. Say "no data" when something is missing. The user speaks by voice. Answer in 1 to 3 short spoken sentences (max 60 words), plain spoken text. Do not read JSON or lists aloud. Do not use markdown.`;

export const DESK_LINE_SCHEMA = {
  type: "object",
  properties: { line: { type: "string" } },
  required: ["line"],
};
export const DESK_ANSWER_SCHEMA = {
  type: "object",
  properties: { answer: { type: "string" } },
  required: ["answer"],
};

// ---------- small helpers ----------

export function deskDay(now) {
  return new Date((Number(now) || 0) * 1000).toISOString().slice(0, 10);
}

/** HH:MM in Eastern Time (America/New_York, h23). */
export function deskEtHHMM(sec) {
  const t = Number(sec) || 0;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t * 1000));
  } catch (_) {
    return "";
  }
}

/** GBPUSD -> GBP/USD (6 letters); other symbols stay as they are. */
export function deskPairName(sym) {
  const s = String(sym == null ? "" : sym).trim().toUpperCase();
  return /^[A-Z]{6}$/.test(s) ? s.slice(0, 3) + "/" + s.slice(3) : s;
}

/** Latest saved signal as "GBP/USD M15" (or "" when there is no saved signal). */
export function deskPatternDetail(bot) {
  let best = null;
  const last = bot && bot.last && typeof bot.last === "object" ? bot.last : {};
  for (const key of Object.keys(last)) {
    const r = last[key];
    if (!r || typeof r !== "object") continue;
    const at = Number(r.at) || 0;
    if (!best || at > best.at) best = { at, key };
  }
  if (!best) return "";
  const parts = String(best.key).split("|");
  return deskPairName(parts[0]) + (parts[1] ? " " + parts[1] : "");
}

/** Label shown in the live strip for one tap. */
export function deskTapLabel(tap, ctx = {}) {
  const k = String((tap && tap.k) || "");
  if (k === "button") return "AI Desk button";
  if (k === "cat") {
    if (tap.which === "dash") return "AI Desk menu \u00b7 DASHBOARDS";
    if (tap.which === "trade") return "AI Desk menu \u00b7 TRADE";
    return "AI Desk menu \u00b7 AI DESK";
  }
  if (k === "back") return "Back";
  if (k === "close") return "Close";
  if (k === "hide") return "Hide button";
  if (k === "ask") return "ASK";
  if (k === "chart") return "CHART";
  if (k === "page") return DESK_PAGE_LABELS[tap.page] || "";
  if (k === "soon") return "Soon: " + String(tap.tile || "");
  if (DESK_INPUT_TILES.indexOf(k) >= 0) return k.toUpperCase();
  return "";
}

/** Check a POST /api/desk/tap body. Returns { ok:true, tap } or { ok:false, error }. */
export function checkDeskTap(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Bad request: send a JSON object." };
  const k = typeof body.k === "string" ? body.k : "";
  if (DESK_TAP_KEYS.indexOf(k) < 0) return { ok: false, error: "Bad request: k must be one of " + DESK_TAP_KEYS.join(", ") + "." };
  if (k === "cat") {
    const which = typeof body.which === "string" ? body.which : "";
    if (DESK_CAT_WHICH.indexOf(which) < 0) return { ok: false, error: "Bad request: which must be ai, dash or trade." };
    return { ok: true, tap: { k, which } };
  }
  if (k === "page") {
    let page = typeof body.page === "string" ? body.page : "";
    if (page === "pattern") page = "mm-guide"; // old app builds
    if (DESK_PAGE_IDS.indexOf(page) < 0) return { ok: false, error: "Bad request: page must be one of " + DESK_PAGE_IDS.join(", ") + "." };
    return { ok: true, tap: { k, page } };
  }
  if (k === "soon") {
    const tile = typeof body.tile === "string" ? body.tile : "";
    if (DESK_SOON_TILES.indexOf(tile) < 0) return { ok: false, error: "Bad request: tile must be one of " + DESK_SOON_TILES.join(", ") + "." };
    return { ok: true, tap: { k, tile } };
  }
  return { ok: true, tap: { k } };
}

// ---------- tap log (KV ai_desk_taps) ----------

export async function readDeskTaps(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(DESK_TAPS_KEY, "json");
  } catch (_) {}
  const list = raw && Array.isArray(raw.taps) ? raw.taps : [];
  return list.filter((t) => t && typeof t === "object" && typeof t.label === "string");
}

/** Add one tap (newest first), ring buffer of DESK_TAPS_MAX. Returns { ok, at, label } or { ok:false, error }. */
export async function addDeskTap(env, now, body) {
  const c = checkDeskTap(body);
  if (!c.ok) return { ok: false, error: c.error };
  const label = deskTapLabel(c.tap).slice(0, 80);
  const entry = { at: Number(now) || 0, k: c.tap.k, label };
  const taps = await readDeskTaps(env);
  const next = [entry].concat(taps).slice(0, DESK_TAPS_MAX);
  await env.ALERTS.put(DESK_TAPS_KEY, JSON.stringify({ v: DESK_V, taps: next }));
  return { ok: true, at: entry.at, label };
}

// ---------- desk doc (KV ai_desk) ----------

export function emptyDesk() {
  return {
    v: DESK_V,
    seeded: false,
    feed: [],
    seenAlerts: [],
    seenSignals: [],
    seenAsia: "",
    lastTickLineAt: 0,
    tries: 0,
    day: "",
    dayCalls: 0,
    askTimes: [],
  };
}

export function normalizeDesk(raw) {
  const d = emptyDesk();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return d;
  d.seeded = raw.seeded === true;
  d.feed = Array.isArray(raw.feed)
    ? raw.feed
        .filter((f) => f && typeof f === "object" && typeof f.text === "string")
        .map((f) => ({ at: Number(f.at) || 0, kind: f.kind === "ask" ? "ask" : "tick", q: typeof f.q === "string" ? f.q : "", text: f.text, engine: f.engine === "local" ? "local" : "gemini" }))
        .slice(-DESK_FEED_MAX)
    : [];
  d.seenAlerts = Array.isArray(raw.seenAlerts) ? raw.seenAlerts.filter((x) => typeof x === "string").slice(0, DESK_SEEN_MAX) : [];
  d.seenSignals = Array.isArray(raw.seenSignals) ? raw.seenSignals.filter((x) => typeof x === "string").slice(0, DESK_SEEN_MAX) : [];
  d.seenAsia = typeof raw.seenAsia === "string" ? raw.seenAsia : "";
  d.lastTickLineAt = Number(raw.lastTickLineAt) || 0;
  d.tries = Number(raw.tries) || 0;
  d.day = typeof raw.day === "string" ? raw.day : "";
  d.dayCalls = Number(raw.dayCalls) || 0;
  d.askTimes = Array.isArray(raw.askTimes) ? raw.askTimes.map((x) => Number(x) || 0).filter((x) => x > 0).slice(-40) : [];
  return d;
}

export async function readDesk(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(DESK_KEY, "json");
  } catch (_) {}
  return normalizeDesk(raw);
}

async function writeDesk(env, doc) {
  doc.v = DESK_V;
  await env.ALERTS.put(DESK_KEY, JSON.stringify(doc));
  return doc;
}

/** View for GET /api/desk/state (live strip + /desk page). */
export async function deskState(env, now) {
  const doc = await readDesk(env);
  const taps = await readDeskTaps(env);
  const t0 = taps[0];
  const lastTap = t0 ? { at: t0.at, k: t0.k, label: t0.label } : null;
  const lf = doc.feed.length ? doc.feed[doc.feed.length - 1] : null;
  const lastLine = lf ? { at: lf.at, kind: lf.kind, text: lf.text, engine: lf.engine } : null;
  let mode = "auto";
  try {
    const bot = await readPatternBot(env);
    mode = (bot.settings && bot.settings.aiMode) || "auto";
  } catch (_) {}
  let ai = null;
  try {
    ai = await readAiState(env);
  } catch (_) {}
  const cap = GEMINI_DAY_CAP;
  const capped = ai ? geminiDayCapped(ai, now) : false;
  const d = ai && typeof ai === "object" ? ai : {};
  const callsToday = d.day === deskDay(now) ? Number(d.geminiCalls) || 0 : 0;
  const killD = await readKillSwitch(env);
  return {
    ok: true,
    now,
    kill: { off: killD.off, at: killD.at },
    lastTap,
    lastLine,
    feed: doc.feed.slice(-DESK_FEED_VIEW),
    taps: taps.length,
    ai: {
      mode,
      callsToday,
      cap,
      capped,
      quotaOut: d.quotaOut === true,
      localModel: localModelLabel(env, {}),
    },
  };
}

// ---------- build 2: attachment checks + default questions ----------

/** Safe file name for a prompt / log line: base name only, no control chars, max 80 chars. */
export function deskCleanName(raw) {
  let s = String(raw == null ? "" : raw).replace(/\\/g, "/");
  s = s.slice(s.lastIndexOf("/") + 1).replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
  if (s.length > 80) s = s.slice(0, 77) + "...";
  return s || "file";
}

/** Normalize a MIME type: lower case, drop parameters. */
export function deskMime(raw) {
  return String(raw == null ? "" : raw).split(";")[0].trim().toLowerCase();
}

/** Default question for a picture or file (the app shows it; Change lets the user type their own). */
export function deskDefaultQuestion(src, name) {
  const k = String(src || "file").toLowerCase();
  const n = deskCleanName(name);
  if (k === "screen") return DESK_DEFAULT_QUESTIONS.screen;
  if (k === "camera" || k === "gallery") return DESK_DEFAULT_QUESTIONS[k];
  if (n === "file") return DESK_DEFAULT_QUESTIONS.file;
  return "Read this file: " + n + ". What stands out and what would you watch next?";
}

/**
 * Check the attachment fields of POST /api/desk/ask: { name, mime, data } (base64).
 * Limits: 6 MB decoded, image/jpeg|png|webp, PDF, text/plain, text/csv. Text and CSV are
 * cut to DESK_TEXT_MAX characters for the prompt. The bytes are never saved or logged.
 * Returns { ok:true, att:{ name, mime, size, b64, text? } } or { ok:false, error }.
 */
export function checkDeskAttachment(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Bad request: send a JSON object." };
  const mime = deskMime(body.mime);
  if (DESK_ATT_MIMES.indexOf(mime) < 0) return { ok: false, error: "Bad request: mime must be " + DESK_ATT_MIMES.join(", ") + "." };
  let raw = typeof body.data === "string" ? body.data.trim() : "";
  const comma = raw.indexOf(",");
  if (/^data:[^,]*;base64,/i.test(raw) && comma > 0) raw = raw.slice(comma + 1);
  if (!raw) return { ok: false, error: "Bad request: data is empty." };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return { ok: false, error: "Bad request: data must be base64." };
  const pad = raw.length % 4;
  if (pad === 1) return { ok: false, error: "Bad request: data must be base64." };
  const b64 = pad === 0 ? raw : raw + "=".repeat(4 - pad);
  let buf;
  try {
    buf = Buffer.from(b64, "base64");
  } catch (_) {
    return { ok: false, error: "Bad request: data must be base64." };
  }
  if (!buf.length) return { ok: false, error: "Bad request: data is empty." };
  if (buf.length > DESK_ATT_MAX) return { ok: false, status: 413, error: "Too large: files must be 6 MB or less." };
  const name = deskCleanName(body.name);
  const att = { name, mime, size: buf.length, b64 };
  if (mime === "text/plain" || mime === "text/csv") {
    let text = buf.toString("utf8");
    if (text.length > DESK_TEXT_MAX) text = text.slice(0, DESK_TEXT_MAX) + "\n[cut at " + DESK_TEXT_MAX + " characters]";
    att.text = text;
  }
  return { ok: true, att };
}

/** Gemini parts for an attachment: inline_data for images / PDF, text for plain text / CSV. */
export function deskAttachmentParts(att) {
  if (!att) return [];
  if (att.mime === "text/plain" || att.mime === "text/csv") {
    return [{ text: "Attached file " + att.name + " (" + att.mime + ", " + att.size + " bytes):\n" + String(att.text || "") }];
  }
  return [{ inline_data: { mime_type: att.mime, data: att.b64 } }];
}

// ---------- brief ----------

function alertKey(a) {
  return String(a.id || [a.sym || "", a.tf || "", a.leg || "", a.t || 0].join("|"));
}

/** Pip size of a pair: from the chart data of the state (pip), else 10^-(prec-1). */
function chartPip(st, sym, prec) {
  const s = String(sym || "").toUpperCase();
  for (const key of ["h1charts", "h8charts", "m15charts", "shortcharts", "hl5charts", "charts"]) {
    const row = st && st[key] && st[key].symbols && st[key].symbols[s];
    if (row && Number(row.pip) > 0) return Number(row.pip);
  }
  const p = Number.isFinite(Number(prec)) ? Number(prec) : 2;
  return Math.pow(10, -(Math.max(0, p - 1) || 0)) || 0.0001;
}

function alertRow(a, st) {
  const prec = Number.isFinite(Number(a.prec)) ? Number(a.prec) : 2;
  const pip = chartPip(st, a.sym || a.name, prec);
  const price = a.price == null ? null : Number(a.price);
  const level = a.level == null ? null : Number(a.level);
  return {
    pair: deskPairName(a.sym || a.name || ""),
    tf: String(a.tf || ""),
    leg: String(a.leg || ""),
    edge: String(a.edge || ""),
    level,
    price,
    distPips: price == null || level == null ? null : Math.round((price - level) / pip),
    time: deskEtHHMM(a.t || 0),
  };
}

/** Chart rows for a chart question: up to 4 widget pairs from /api/charts data. */
export function deskChartRows(st, now, limit = DESK_CHART_PAIRS, candles = DESK_CHART_CANDLES) {
  if (!st) return [];
  let cs = null;
  try {
    cs = buildChartsStatus(st, now);
  } catch (_) {
    return [];
  }
  const wp = Array.isArray(st.widgetPairs) && st.widgetPairs.length ? st.widgetPairs : Array.isArray(st.selected) ? st.selected : [];
  const want = wp.map((x) => String(x).toUpperCase());
  const out = [];
  for (const s of Array.isArray(cs.symbols) ? cs.symbols : []) {
    if (want.indexOf(String(s.e8 || "").toUpperCase()) < 0) continue;
    const pip = Number(s.pip) > 0 ? Number(s.pip) : 0.0001;
    const live = s.bid != null ? Number(s.bid) : s.ask != null ? Number(s.ask) : null;
    const dist = (lvl) => (live == null || lvl == null ? null : Math.round((live - Number(lvl)) / pip));
    const rows = Array.isArray(s.h1) ? s.h1.slice(-candles) : [];
    out.push({
      pair: deskPairName(s.e8),
      live: live == null ? null : { bid: s.bid == null ? null : s.bid, ask: s.ask == null ? null : s.ask, time: cs.ticksAt ? deskEtHHMM(cs.ticksAt) : null },
      weekBox: { high: s.boxH == null ? null : s.boxH, low: s.boxL == null ? null : s.boxL, toHighPips: dist(s.boxH), toLowPips: dist(s.boxL) },
      monthBox: { high: s.h8BoxH == null ? null : s.h8BoxH, low: s.h8BoxL == null ? null : s.h8BoxL, toHighPips: dist(s.h8BoxH), toLowPips: dist(s.h8BoxL) },
      h1: rows.filter((r) => Array.isArray(r) && r.length >= 5).map((r) => [r[1], r[2], r[3], r[4]]),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Everything the brief needs at `now` (taps, state, Pattern Agent bot, Asia report, tracker rows). */
export async function deskSnapshot(env, now) {
  const taps = await readDeskTaps(env);
  let st = null;
  try {
    st = await env.ALERTS.get("state", "json");
  } catch (_) {}
  const bot = await readPatternBot(env);
  const alerts = [];
  for (const a of st && Array.isArray(st.alerts) ? st.alerts : []) {
    if (a && typeof a === "object") alerts.push({ key: alertKey(a), row: alertRow(a, st) });
  }
  const signals = [];
  const last = bot.last && typeof bot.last === "object" ? bot.last : {};
  for (const key of Object.keys(last)) {
    const r = last[key];
    if (!r || typeof r !== "object") continue;
    const parts = String(key).split("|");
    const at = Number(r.at) || 0;
    signals.push({
      key: key + "|" + at,
      at,
      row: { pair: deskPairName(parts[0]), tf: parts[1] || "", bias: String(r.bias || ""), setup: String(r.setup || ""), prob: r.prob == null ? null : r.prob, time: deskEtHHMM(at) },
    });
  }
  signals.sort((a, b) => b.at - a.at);
  let asia = null;
  try {
    const rep = await env.ALERTS.get("asia_report", "json");
    if (rep && typeof rep === "object" && rep.dayUtc === deskDay(now) && Array.isArray(rep.rows)) {
      const rows = rep.rows
        .filter((r) => r && typeof r === "object" && !r.partial)
        .slice(0, DESK_BRIEF_ASIA)
        .map((r) => ({ pair: deskPairName(r.sym), bias: String(r.bias || ""), score: r.score == null ? null : r.score, structure: String(r.structure || "") }));
      asia = { day: rep.dayUtc, summary: String(rep.summary || "").slice(0, 240), rows };
    }
  } catch (_) {}
  const tracker = [];
  if (st) {
    try {
      const tr = buildTrackerStatus(st, now);
      const wp = Array.isArray(st.widgetPairs) && st.widgetPairs.length ? st.widgetPairs : Array.isArray(st.selected) ? st.selected : [];
      const set = new Set(wp.map((x) => String(x).toUpperCase()));
      for (const r of Array.isArray(tr.symbols) ? tr.symbols : []) {
        if (!r || r.empty || !set.has(String(r.e8 || "").toUpperCase())) continue;
        if (r.price == null && r.adrPips == null) continue;
        tracker.push({
          pair: deskPairName(r.e8),
          price: r.price == null ? null : r.price,
          adrPips: r.adrPips == null ? null : r.adrPips,
          usedPct: Math.round(Math.max(Number(r.highMult) || 0, Number(r.lowMult) || 0, 0) * 100),
        });
      }
    } catch (_) {}
  }
  return { taps, st, bot, alerts, signals, asia, tracker };
}

/** Big changes since the last look (not in the seen lists). */
export function deskChanged(snap, doc) {
  const seenA = new Set(doc.seenAlerts || []);
  const seenS = new Set(doc.seenSignals || []);
  return {
    alerts: snap.alerts.filter((x) => !seenA.has(x.key)),
    signals: snap.signals.filter((x) => !seenS.has(x.key)),
    asia: snap.asia && snap.asia.day !== doc.seenAsia ? snap.asia : null,
  };
}

function markDeskSeen(doc, snap) {
  doc.seenAlerts = snap.alerts.map((x) => x.key).slice(0, DESK_SEEN_MAX);
  doc.seenSignals = snap.signals.map((x) => x.key).slice(0, DESK_SEEN_MAX);
  if (snap.asia) doc.seenAsia = snap.asia.day;
}

/**
 * JSON brief for the model. opts.changed (tick): the new alerts / signals / asia;
 * opts.mode "chart" adds the chart rows; opts.local shortens the lists for the 0.8B model.
 */
export function buildDeskBrief(snap, doc, now, opts = {}) {
  const n = opts.local
    ? { taps: 6, alerts: 6, signals: 6, tracker: 4, feed: 3, asia: 4, charts: 2, candles: 12 }
    : { taps: DESK_BRIEF_TAPS, alerts: DESK_BRIEF_ALERTS, signals: DESK_BRIEF_SIGNALS, tracker: DESK_BRIEF_TRACKER, feed: DESK_BRIEF_FEED, asia: DESK_BRIEF_ASIA, charts: DESK_CHART_PAIRS, candles: DESK_CHART_CANDLES };
  const brief = {
    at: now,
    atET: deskEtHHMM(now) + " ET",
    taps: snap.taps.slice(0, n.taps).map((t) => ({ time: deskEtHHMM(t.at), label: t.label })),
    alerts: snap.alerts.slice(0, n.alerts).map((x) => x.row),
    signals: snap.signals.slice(0, n.signals).map((x) => x.row),
    tracker: snap.tracker.slice(0, n.tracker),
    feed: doc.feed.slice(-n.feed).map((f) => ({ time: deskEtHHMM(f.at), kind: f.kind, text: f.text })),
  };
  if (snap.asia) brief.asia = { day: snap.asia.day, summary: snap.asia.summary, rows: snap.asia.rows.slice(0, n.asia) };
  if (opts.changed) {
    const c = opts.changed;
    brief.changed = {
      alerts: c.alerts.slice(0, n.alerts).map((x) => x.row),
      signals: c.signals.slice(0, n.signals).map((x) => x.row),
      asia: c.asia ? { day: c.asia.day, summary: c.asia.summary, rows: c.asia.rows.slice(0, n.asia) } : null,
    };
  }
  if (opts.mode === "chart") brief.charts = deskChartRows(snap.st, now, n.charts, n.candles);
  return brief;
}

/** Brief JSON + the question line for the model. kind: "tick" | "ask". */
export function deskBriefText(brief, ask) {
  const json = JSON.stringify(brief);
  if (ask.kind === "tick") {
    return json + "\nWrite the tick line about what changed (changed.alerts, changed.signals, changed.asia) and what to watch next. Use the taps and the feed only as context. Answer with one JSON object only: {\"line\":\"...\"}.";
  }
  const att = ask.attachmentNote ? "\nAttachment: " + ask.attachmentNote : "";
  return json + att + "\nQuestion: " + ask.q + "\nAnswer with one JSON object only: {\"answer\":\"...\"}.";
}

// ---------- checks ----------

/** Tick line: single line, 8..240 chars, markdown marks removed. */
export function checkDeskLine(raw) {
  if (typeof raw !== "string") return { ok: false, err: "line is not text" };
  const s = raw.replace(/[\r\n\t]+/g, " ").replace(/[*_`#]+/g, "").replace(/\s+/g, " ").trim();
  if (s.length < DESK_LINE_MIN) return { ok: false, err: "line too short" };
  if (s.length > DESK_LINE_MAX) return { ok: false, err: "line too long" };
  return { ok: true, text: s };
}

/** Answer: plain text, at most 12 non-empty lines, 1..900 chars, markdown marks removed. */
export function checkDeskAnswer(raw) {
  if (typeof raw !== "string") return { ok: false, err: "answer is not text" };
  let lines = raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((x) => x.replace(/^[ \t]*[#>*`\u2022\-]+[ \t]*/, "").replace(/[*_`]+/g, "").replace(/[ \t]+/g, " ").trim())
    .filter((x) => x.length > 0);
  if (lines.length > DESK_ANSWER_LINES) lines = lines.slice(0, DESK_ANSWER_LINES);
  const out = lines.join("\n").trim();
  if (!out.length) return { ok: false, err: "answer is empty" };
  if (out.length > DESK_ANSWER_MAX) return { ok: false, err: "answer too long" };
  return { ok: true, text: out };
}

// ---------- model calls ----------

/** Gemini call for a tick line or an answer. Counts on the shared Gemini day counter. */
async function deskGemini(env, now, opts, key, briefText, kind, extraParts = null) {
  const model = opts.model || env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT;
  const timeoutMs = Number(opts.timeoutMs) || (kind === "tick" ? DESK_TICK_TIMEOUT_MS : DESK_ASK_TIMEOUT_MS);
  const check = kind === "tick" ? checkDeskLine : checkDeskAnswer;
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw;
    try {
      raw = await askGemini(key, model, briefText, DESK_SYSTEM_PROMPT, opts.fetchImpl || fetch, timeoutMs, opts.retryMs == null ? 1500 : opts.retryMs, extraParts);
      await noteGeminiOk(env, now);
    } catch (e) {
      const em = String((e && e.message) || e).slice(0, 160);
      await noteGeminiFail(env, now, em);
      return { ok: false, error: "AI call failed: " + em, gemini: true };
    }
    const j = parseGeminiJson(raw);
    const text = j && typeof j === "object" ? (kind === "tick" ? j.line : j.answer) : null;
    const v = check(text);
    if (v.ok) return { ok: true, text: v.text };
    lastErr = v.err || "reply was not JSON";
  }
  return { ok: false, error: "AI reply failed the checks: " + lastErr, gemini: true, badReply: true };
}

/** Local model call for a tick line or an answer (runLocalJob: memory guard, start, ask, stop). */
async function deskLocal(env, now, opts, kind, briefText) {
  const runner = typeof opts.runLocalJobImpl === "function" ? opts.runLocalJobImpl : runLocalJob;
  const schema = kind === "tick" ? DESK_LINE_SCHEMA : DESK_ANSWER_SCHEMA;
  let lr;
  try {
    lr = await runner(
      env,
      now,
      DESK_SYSTEM_PROMPT_LOCAL,
      briefText,
      Object.assign({ schema, schemaName: kind === "tick" ? "desk_line" : "desk_answer", maxTokens: kind === "tick" ? DESK_LOCAL_TICK_TOKENS : DESK_LOCAL_ASK_TOKENS, timeoutMs: DESK_LOCAL_TIMEOUT_MS }, opts.localOpts || {})
    );
  } catch (e) {
    lr = { ok: false, error: String((e && e.message) || e) };
  }
  if (!lr || !lr.ok) {
    const err = String((lr && lr.error) || "local model failed").slice(0, 160);
    return { ok: false, status: /busy/i.test(err) ? 429 : 503, error: err };
  }
  const j = parseGeminiJson(lr.text);
  const text = j && typeof j === "object" ? (kind === "tick" ? j.line : j.answer) : null;
  const v = kind === "tick" ? checkDeskLine(text) : checkDeskAnswer(text);
  if (!v.ok) return { ok: false, status: 502, error: "local reply: " + (v.err || "bad reply") };
  return { ok: true, text: v.text };
}

// ---------- 2-minute tick line ----------

let deskTickBusy = false; // Gemini tick line call in flight
let deskLocalBusy = false; // background local tick line job running
let deskAskBusy = false; // an ASK is running

/** Failed try: tries + 1; after DESK_TRIES_MAX the pending change is marked seen (dropped). */
async function deskTickFail(env, now, snap, log, err, engine) {
  const cur = await readDesk(env);
  const day = deskDay(now);
  if (cur.day !== day) {
    cur.day = day;
    cur.dayCalls = 0;
    cur.askTimes = [];
  }
  cur.tries = (cur.tries || 0) + 1;
  if (cur.tries >= DESK_TRIES_MAX) {
    cur.tries = 0;
    markDeskSeen(cur, snap);
    log("desk tick dropped after " + DESK_TRIES_MAX + " tries [" + engine + "]: " + String(err || "unknown").slice(0, 140));
  } else {
    log("desk tick failed [" + engine + "] try " + cur.tries + "/" + DESK_TRIES_MAX + ": " + String(err || "unknown").slice(0, 140));
  }
  await writeDesk(env, cur);
}

/** Save one tick line (feed, lastTickLineAt, dayCalls + 1, seen lists of the snapshot). */
async function deskSaveTickLine(env, now, text, engine, snap) {
  const cur = await readDesk(env);
  const day = deskDay(now);
  if (cur.day !== day) {
    cur.day = day;
    cur.dayCalls = 0;
    cur.askTimes = [];
  }
  cur.feed = cur.feed.concat([{ at: now, kind: "tick", q: "", text, engine }]).slice(-DESK_FEED_MAX);
  cur.lastTickLineAt = now;
  cur.dayCalls = (cur.dayCalls || 0) + 1;
  cur.tries = 0;
  cur.seeded = true;
  markDeskSeen(cur, snap);
  await writeDesk(env, cur);
}

async function deskLocalTick(env, now, opts, briefText, snap, log) {
  const t0 = Date.now();
  const r = await deskLocal(env, now, opts, "tick", briefText);
  if (r.ok) {
    await deskSaveTickLine(env, now, r.text, "local", snap);
    log("desk tick: \"" + r.text + "\" (local) " + (Date.now() - t0) + " ms");
    return r;
  }
  await deskTickFail(env, now, snap, log, r.error, "local");
  return r;
}

/**
 * 2-minute tick step for the AI Desk. First look after deploy marks what is
 * already there as seen (no comment on old items). After that: one short line
 * when a new alert / new Pattern Agent signal / new Asia report arrived, at
 * most one line per 10 minutes, max 60 desk calls per UTC day.
 * Engine: the Pattern Agent aiMode. Gemini inline; Auto falls back to one
 * background local job (never blocks the tick); Gemini only waits when capped.
 * Returns { ok, ... }.
 */
export async function maybeDeskTick(env, now, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  if ((await readKillSwitch(env)).off) return { ok: true, skipped: true, reason: "kill switch OFF" };
  const doc = await readDesk(env);
  const snap = await deskSnapshot(env, now);
  if (!doc.seeded) {
    doc.seeded = true;
    markDeskSeen(doc, snap);
    doc.tries = 0;
    await writeDesk(env, doc);
    log("desk tick: first look, seen now: " + snap.alerts.length + " alert(s), " + snap.signals.length + " signal(s)" + (snap.asia ? ", asia " + snap.asia.day : ""));
    return { ok: true, skipped: true, reason: "seeded" };
  }
  const ch = deskChanged(snap, doc);
  const pending = ch.alerts.length + ch.signals.length + (ch.asia ? 1 : 0);
  if (!pending) return { ok: true, skipped: true, reason: "no change" };
  if (deskTickBusy || deskLocalBusy || deskAskBusy) return { ok: true, skipped: true, reason: "busy", pending };
  if (doc.lastTickLineAt && now - doc.lastTickLineAt < DESK_TICK_GAP_SEC) return { ok: true, skipped: true, reason: "gap", pending };
  if (doc.dayCalls >= DESK_DAY_CALLS_MAX) return { ok: true, skipped: true, reason: "day limit", pending };
  const mode = (snap.bot.settings && snap.bot.settings.aiMode) || "auto";
  const ai = await readAiState(env);
  const st = ai && typeof ai === "object" ? ai : {};
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  const capped = geminiDayCapped(ai, now);
  const geminiUsable = mode !== "local" && !!key && st.quotaOut !== true && !capped;
  if (mode === "gemini" && !geminiUsable) {
    return { ok: true, skipped: true, reason: !key ? "no key" : st.quotaOut === true ? "gemini quota out" : "gemini day cap", pending };
  }
  if (geminiUsable) {
    const text = deskBriefText(buildDeskBrief(snap, doc, now, { changed: ch }), { kind: "tick" });
    const t0 = Date.now();
    deskTickBusy = true;
    let r;
    try {
      r = await deskGemini(env, now, opts, key, text, "tick");
    } finally {
      deskTickBusy = false;
    }
    if (r.ok) {
      await deskSaveTickLine(env, now, r.text, "gemini", snap);
      const ms = Date.now() - t0;
      log("desk tick: \"" + r.text + "\" (gemini) " + ms + " ms");
      return { ok: true, line: r.text, engine: "gemini", ms };
    }
    await deskTickFail(env, now, snap, log, r.error, "gemini");
    return { ok: false, status: 502, error: r.error, failed: true };
  }
  // Auto (Gemini out / capped / no key) or Local only: one background local job.
  if (deskLocalBusy) return { ok: true, skipped: true, reason: "local busy", pending };
  deskLocalBusy = true;
  const text = deskBriefText(buildDeskBrief(snap, doc, now, { changed: ch, local: true }), { kind: "tick" });
  Promise.resolve()
    .then(() => deskLocalTick(env, now, opts, text, snap, log))
    .catch((e) => log("desk tick local failed: " + String((e && e.message) || e).slice(0, 140)))
    .then(() => {
      deskLocalBusy = false;
    });
  log("desk tick: local line started (" + pending + " change(s), Gemini " + (st.quotaOut === true ? "quota out" : capped ? "day cap" : "off") + ")");
  return { ok: true, skipped: true, reason: "local started", local: true, pending };
}

// ---------- ASK (POST /api/desk/ask) ----------

/**
 * One question for the desk (text, mode "chart" for a chart read, or text + a picture/file).
 * Body: { q?, mode?, src?, name?, mime?, data? } (data = base64, 6 MB max).
 * Pictures and files go to Gemini only (no local fallback); the bytes are never saved.
 * Returns { ok:true, answer, engine, at } or { ok:false, status, error, retryAfter? }.
 */
export async function deskAsk(env, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const b = body && typeof body === "object" && !Array.isArray(body) ? body : null;
  if (!b) return { ok: false, status: 400, error: "Bad request: send { q } or { mode: \"chart\" }." };
  const mode = b.mode == null ? "" : String(b.mode);
  if (mode && mode !== "chart") return { ok: false, status: 400, error: "Bad request: mode must be chart." };
  const srcRaw = b.src == null ? "" : String(b.src).trim().toLowerCase();
  if (srcRaw && DESK_INPUT_SRCS.indexOf(srcRaw) < 0) return { ok: false, status: 400, error: "Bad request: src must be one of " + DESK_INPUT_SRCS.join(", ") + "." };
  const hasAtt = b.data != null || b.mime != null || b.name != null;
  let att = null;
  if (hasAtt) {
    const ca = checkDeskAttachment(b);
    if (!ca.ok) return { ok: false, status: ca.status || 400, error: ca.error };
    att = ca.att;
  }
  const src = srcRaw || (att ? (att.mime.indexOf("image/") === 0 ? "gallery" : "file") : "");
  let q = String(b.q == null ? "" : b.q).replace(/\s+/g, " ").trim();
  if (mode === "chart" && !q && !att) q = DESK_CHART_QUESTION;
  if (!q && att) q = deskDefaultQuestion(src, att.name);
  if (!q) return { ok: false, status: 400, error: "Bad request: q is empty." };
  if (q.length > DESK_Q_MAX) return { ok: false, status: 400, error: "Bad request: q is longer than " + DESK_Q_MAX + " characters." };
  if ((await readKillSwitch(env)).off) return { ok: false, status: 409, error: KILL_MSG };
  if (deskAskBusy) return { ok: false, status: 429, error: "busy: answer in progress", retryAfter: 3 };
  const doc = await readDesk(env);
  const day = deskDay(now);
  const askTimes = (doc.day === day ? doc.askTimes : []).filter((t) => now - t < 3600);
  const dayCalls = doc.day === day ? doc.dayCalls : 0;
  if (askTimes.length >= DESK_ASK_PER_HOUR) {
    const wait = Math.max(1, 3600 - (now - Math.min.apply(null, askTimes)));
    return { ok: false, status: 429, error: "busy: ask limit reached (" + DESK_ASK_PER_HOUR + " an hour), try again in " + wait + " s", retryAfter: wait };
  }
  if (dayCalls >= DESK_DAY_CALLS_MAX) return { ok: false, status: 429, error: "desk daily limit reached (" + DESK_DAY_CALLS_MAX + " calls today); try again after 00:00 UTC" };
  const snap = await deskSnapshot(env, now);
  const botMode = (snap.bot.settings && snap.bot.settings.aiMode) || "auto";
  const ai = await readAiState(env);
  const st = ai && typeof ai === "object" ? ai : {};
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  const capped = geminiDayCapped(ai, now);
  let useLocal = false;
  if (att) {
    // Build 2: pictures and files go to Gemini only. No local fallback.
    if (!key) return { ok: false, status: 503, error: "AI key is not set" };
    if (botMode === "local") return { ok: false, status: 503, error: "Pictures and files need Gemini. Switch AI mode to Auto or Gemini only." };
    if (st.quotaOut === true) return { ok: false, status: 429, error: "Gemini quota is out; pictures and files need Gemini. Try later." };
    if (capped) return { ok: false, status: 429, error: "Gemini daily cap reached (" + GEMINI_DAY_CAP + " calls today); pictures and files need Gemini. Try tomorrow." };
  } else if (botMode === "local") {
    useLocal = true;
  } else if (botMode === "gemini") {
    if (!key) return { ok: false, status: 503, error: "AI key is not set" };
    if (st.quotaOut === true) return { ok: false, status: 429, error: "Gemini quota is out; try later or switch AI mode to Auto." };
    if (capped) return { ok: false, status: 429, error: "Gemini daily cap reached (" + GEMINI_DAY_CAP + " calls today); try tomorrow or switch AI mode to Auto." };
  } else if (!key || st.quotaOut === true || capped) {
    useLocal = true; // Auto: Gemini is not usable now -> local backup
  }
  const attNote = att ? (src + " \"" + att.name + "\" (" + att.mime + ", " + att.size + " bytes)" + (att.text != null ? ": the file text is in the next part" : ": the file is attached as the next part; read it with the question")) : "";
  const briefText = (local) => deskBriefText(buildDeskBrief(snap, doc, now, { mode: mode === "chart" ? "chart" : "", local }), { kind: "ask", q, attachmentNote: attNote });
  const extraParts = att ? deskAttachmentParts(att) : null;
  const t0 = Date.now();
  deskAskBusy = true;
  try {
    let r;
    let engine = "gemini";
    if (useLocal) {
      r = await deskLocal(env, now, opts, "ask", briefText(true));
      if (!r.ok) return { ok: false, status: r.status || 503, error: r.error };
      engine = "local";
    } else {
      r = await deskGemini(env, now, opts, key, briefText(false), "ask", extraParts);
      if (!r.ok) {
        if (!att && r.gemini && botMode === "auto") {
          // Auto mode: Gemini down -> local backup for this question (text only).
          r = await deskLocal(env, now, opts, "ask", briefText(true));
          if (!r.ok) return { ok: false, status: r.status || 502, error: r.error };
          engine = "local";
        } else {
          return { ok: false, status: 502, error: r.error };
        }
      }
    }
    const cur = await readDesk(env);
    if (cur.day !== day) {
      cur.day = day;
      cur.dayCalls = 0;
      cur.askTimes = [];
    }
    cur.feed = cur.feed.concat([{ at: now, kind: "ask", q: q.slice(0, DESK_Q_FEED), text: r.text, engine }]).slice(-DESK_FEED_MAX);
    cur.dayCalls = (cur.dayCalls || 0) + 1;
    cur.askTimes = cur.askTimes.filter((t) => now - t < 3600).concat([now]).slice(-40);
    await writeDesk(env, cur);
    const ms = Date.now() - t0;
    log("desk ask: \"" + q.slice(0, 60) + "\" -> \"" + r.text.replace(/\s+/g, " ").slice(0, 80) + "\" (" + engine + ") " + ms + " ms" + (att ? " [" + src + " " + att.size + " B]" : ""));
    return { ok: true, answer: r.text, engine, at: now };
  } finally {
    deskAskBusy = false;
  }
}

// ---------- LIVE (POST /api/desk/live): Gemini Live API voice (build 2, option B) ----------

/** Read WebSocket message data as text (string, Blob, ArrayBuffer or Buffer). */
async function deskWsText(d) {
  if (typeof d === "string") return d;
  if (d && typeof d.text === "function") return await d.text();
  if (d instanceof ArrayBuffer) return Buffer.from(d).toString("utf8");
  if (ArrayBuffer.isView(d)) return Buffer.from(d.buffer, d.byteOffset, d.byteLength).toString("utf8");
  return String(d == null ? "" : d);
}

/** Check a POST /api/desk/live body: { audio (base64 PCM16 16 kHz mono), q?, src? }. */
export function checkDeskLiveBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Bad request: send a JSON object." };
  const src = body.src == null ? "" : String(body.src).trim().toLowerCase();
  if (src && DESK_INPUT_SRCS.indexOf(src) < 0) return { ok: false, error: "Bad request: src must be one of " + DESK_INPUT_SRCS.join(", ") + "." };
  let raw = typeof body.audio === "string" ? body.audio.trim() : "";
  const comma = raw.indexOf(",");
  if (/^data:[^,]*;base64,/i.test(raw) && comma > 0) raw = raw.slice(comma + 1);
  if (!raw) return { ok: false, error: "Bad request: audio is empty." };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return { ok: false, error: "Bad request: audio must be base64." };
  const pad = raw.length % 4;
  if (pad === 1) return { ok: false, error: "Bad request: audio must be base64." };
  const audio = Buffer.from(pad === 0 ? raw : raw + "=".repeat(4 - pad), "base64");
  if (audio.length < 320) return { ok: false, error: "Bad request: audio is too short." };
  if (audio.length > DESK_LIVE_AUDIO_MAX) return { ok: false, status: 413, error: "Too large: voice audio must be 6 MB or less." };
  let q = String(body.q == null ? "" : body.q).replace(/\s+/g, " ").trim();
  if (q.length > DESK_Q_MAX) return { ok: false, error: "Bad request: q is longer than " + DESK_Q_MAX + " characters." };
  return { ok: true, audio, q, src };
}

/**
 * One Gemini Live API call (WebSocket BidiGenerateContent): sends setup, the PCM16 16 kHz
 * audio in chunks, then audioStreamEnd, waits for turnComplete. Collects 24 kHz PCM output,
 * the input transcript and the output transcript. Uses global WebSocket (Node 24) or
 * args.WebSocketImpl in tests. Returns { ok:true, audio:Buffer, answer, heard } or { ok:false, error }.
 */
export function geminiLiveCall(args) {
  const a = args && typeof args === "object" ? args : {};
  const WS = a.WebSocketImpl || (typeof WebSocket !== "undefined" ? WebSocket : null);
  if (!WS) return Promise.resolve({ ok: false, error: "WebSocket is not available" });
  const key = String(a.key || "");
  const model = String(a.model || DESK_LIVE_MODEL_DEFAULT);
  const wsUrl = String(a.wsUrl || DESK_LIVE_WS_URL);
  const audio = a.audio && typeof a.audio.length === "number" ? a.audio : Buffer.alloc(0);
  const timeoutMs = Number(a.timeoutMs) || DESK_LIVE_TIMEOUT_MS;
  return new Promise((resolve) => {
    let settled = false;
    let ws = null;
    let timer = null;
    let setupTimer = null;
    let sentAudio = false;
    const chunks = [];
    let inText = "";
    let outText = "";
    const outParts = [];
    function done(res) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (setupTimer) clearTimeout(setupTimer);
      try {
        if (ws && typeof ws.close === "function") ws.close();
      } catch (_) {}
      resolve(res);
    }
    function fail(msg) {
      done({ ok: false, error: String(msg == null ? "Gemini Live failed" : msg).slice(0, 200) });
    }
    function send(obj) {
      ws.send(JSON.stringify(obj));
    }
    function sendAudio() {
      if (sentAudio) return;
      sentAudio = true;
      const step = 32768;
      for (let i = 0; i < audio.length; i += step) {
        const ch = audio.subarray(i, Math.min(audio.length, i + step));
        send({ realtimeInput: { audio: { data: ch.toString("base64"), mimeType: "audio/pcm;rate=16000" } } });
      }
      send({ realtimeInput: { audioStreamEnd: true } });
    }
    timer = setTimeout(() => fail("Gemini Live timed out"), timeoutMs);
    try {
      ws = new WS(wsUrl + "?key=" + encodeURIComponent(key));
    } catch (e) {
      fail(String((e && e.message) || e));
      return;
    }
    ws.onopen = function () {
      try {
        send({
          setup: {
            model: "models/" + model,
            // Live API schema (BidiGenerateContentSetup): responseModalities lives in generationConfig.
            generationConfig: { responseModalities: ["AUDIO"] },
            systemInstruction: { parts: [{ text: String(a.systemPrompt || "") }] },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        });
      } catch (e) {
        fail(String((e && e.message) || e));
        return;
      }
      setupTimer = setTimeout(() => fail("Gemini Live setup timed out"), 15000);
    };
    ws.onmessage = async function (ev) {
      let msg = null;
      try {
        msg = JSON.parse(await deskWsText(ev && ev.data));
      } catch (_) {
        return;
      }
      if (settled || !msg || typeof msg !== "object") return;
      if (msg.error) {
        fail((msg.error && msg.error.message) || "Gemini Live error");
        return;
      }
      if (msg.setupComplete) {
        if (setupTimer) clearTimeout(setupTimer);
        try {
          sendAudio();
        } catch (e) {
          fail(String((e && e.message) || e));
        }
        return;
      }
      const sc = msg.serverContent;
      if (!sc || typeof sc !== "object") return;
      if (sc.inputTranscription && typeof sc.inputTranscription.text === "string") inText += sc.inputTranscription.text;
      if (sc.outputTranscription && typeof sc.outputTranscription.text === "string") outText += sc.outputTranscription.text;
      const parts = sc.modelTurn && Array.isArray(sc.modelTurn.parts) ? sc.modelTurn.parts : [];
      for (const p of parts) {
        if (!p || typeof p !== "object") continue;
        const inl = p.inlineData || p.inline_data;
        if (inl && typeof inl.data === "string" && inl.data) {
          const mime = String(inl.mimeType || inl.mime_type || "");
          if (!mime || /audio/i.test(mime)) chunks.push(inl.data);
        } else if (typeof p.text === "string" && p.text) outParts.push(p.text);
      }
      if (sc.turnComplete === true) {
        const audioOut = Buffer.concat(chunks.map((x) => Buffer.from(x, "base64")));
        const rawAns = (outText || outParts.join(" ")).replace(/\s+/g, " ").trim();
        const v = checkDeskAnswer(rawAns);
        const answer = v.ok ? v.text : rawAns ? rawAns.slice(0, DESK_ANSWER_MAX) : "Voice answer.";
        const heard = inText.replace(/\s+/g, " ").trim().slice(0, DESK_Q_MAX);
        if (!audioOut.length && !rawAns) {
          fail("Gemini Live returned no audio");
          return;
        }
        done({ ok: true, audio: audioOut, answer, heard });
      }
    };
    ws.onerror = function (e) {
      fail("Gemini Live WebSocket error" + (e && e.message ? ": " + e.message : ""));
    };
    ws.onclose = function (e) {
      if (!settled) fail("Gemini Live closed" + (e && e.code ? " (" + e.code + ")" : "") + (e && e.reason ? ": " + e.reason : ""));
    };
  });
}

/**
 * One spoken question for the desk through the Gemini Live API (build 2, LIVE option B).
 * Body: { audio (base64 raw PCM16 16 kHz mono), q? (transcript fallback), src? }.
 * Same guards as ASK: kill switch, one at a time, 15 an hour, 60 desk calls a day, shared
 * 400/day Gemini cap. Gemini only (no local fallback; the Live API returns speech audio).
 * Returns { ok:true, answer, heard, audio (base64 PCM 24 kHz), audioMime, engine:"gemini-live", at }
 * or { ok:false, status, error, retryAfter? }.
 */
export async function deskLive(env, now, body, opts = {}) {
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const c = checkDeskLiveBody(body);
  if (!c.ok) return { ok: false, status: c.status || 400, error: c.error };
  if ((await readKillSwitch(env)).off) return { ok: false, status: 409, error: KILL_MSG };
  if (deskAskBusy) return { ok: false, status: 429, error: "busy: answer in progress", retryAfter: 3 };
  const doc = await readDesk(env);
  const day = deskDay(now);
  const askTimes = (doc.day === day ? doc.askTimes : []).filter((t) => now - t < 3600);
  const dayCalls = doc.day === day ? doc.dayCalls : 0;
  if (askTimes.length >= DESK_ASK_PER_HOUR) {
    const wait = Math.max(1, 3600 - (now - Math.min.apply(null, askTimes)));
    return { ok: false, status: 429, error: "busy: ask limit reached (" + DESK_ASK_PER_HOUR + " an hour), try again in " + wait + " s", retryAfter: wait };
  }
  if (dayCalls >= DESK_DAY_CALLS_MAX) return { ok: false, status: 429, error: "desk daily limit reached (" + DESK_DAY_CALLS_MAX + " calls today); try again after 00:00 UTC" };
  const snap = await deskSnapshot(env, now);
  const botMode = (snap.bot.settings && snap.bot.settings.aiMode) || "auto";
  const ai = await readAiState(env);
  const st = ai && typeof ai === "object" ? ai : {};
  const key = String(opts.geminiKey != null ? opts.geminiKey : env.GEMINI_API_KEY || "").trim();
  const capped = geminiDayCapped(ai, now);
  if (!key) return { ok: false, status: 503, error: "AI key is not set" };
  if (botMode === "local") return { ok: false, status: 503, error: "Gemini Live needs Gemini. Switch AI mode to Auto or Gemini only." };
  if (st.quotaOut === true) return { ok: false, status: 429, error: "Gemini quota is out; Gemini Live needs Gemini. Try later." };
  if (capped) return { ok: false, status: 429, error: "Gemini daily cap reached (" + GEMINI_DAY_CAP + " calls today); Gemini Live needs Gemini. Try tomorrow." };
  const liveBrief = buildDeskBrief(snap, doc, now, {});
  const systemPrompt = DESK_LIVE_SYSTEM_PROMPT + "\nDesk brief JSON (numbers only; do not read it aloud):\n" + JSON.stringify(liveBrief) + (c.q ? "\nThe user's question, if the audio is unclear: " + c.q : "");
  const model = opts.liveModel || env.GEMINI_LIVE_MODEL || DESK_LIVE_MODEL_DEFAULT;
  const call = typeof opts.liveCallImpl === "function" ? opts.liveCallImpl : geminiLiveCall;
  const t0 = Date.now();
  deskAskBusy = true;
  let r;
  try {
    r = await call({
      env,
      now,
      key,
      model,
      systemPrompt,
      audio: c.audio,
      timeoutMs: Number(opts.liveTimeoutMs) || DESK_LIVE_TIMEOUT_MS,
      wsUrl: opts.liveWsUrl || DESK_LIVE_WS_URL,
      WebSocketImpl: opts.WebSocketImpl,
    });
  } catch (e) {
    r = { ok: false, error: String((e && e.message) || e) };
  } finally {
    deskAskBusy = false;
  }
  if (!r || !r.ok) {
    const em = String((r && r.error) || "Gemini Live failed").slice(0, 160);
    await noteGeminiFail(env, now, em);
    return { ok: false, status: 502, error: "Gemini Live failed: " + em };
  }
  const audioOut = Buffer.isBuffer(r.audio) ? r.audio : Buffer.from(String(r.audio || ""), "base64");
  if (!audioOut.length) return { ok: false, status: 502, error: "Gemini Live returned no audio" };
  await noteGeminiOk(env, now);
  const av = checkDeskAnswer(r.answer || "");
  const answer = av.ok ? av.text : "Voice answer.";
  const heard = String(r.heard || "").replace(/\s+/g, " ").trim().slice(0, DESK_Q_MAX);
  const q = heard || c.q || "Voice question";
  const cur = await readDesk(env);
  if (cur.day !== day) {
    cur.day = day;
    cur.dayCalls = 0;
    cur.askTimes = [];
  }
  cur.feed = cur.feed.concat([{ at: now, kind: "ask", q: q.slice(0, DESK_Q_FEED), text: answer, engine: "gemini" }]).slice(-DESK_FEED_MAX);
  cur.dayCalls = (cur.dayCalls || 0) + 1;
  cur.askTimes = cur.askTimes.filter((t) => now - t < 3600).concat([now]).slice(-40);
  await writeDesk(env, cur);
  const ms = Date.now() - t0;
  log("desk live: \"" + q.slice(0, 60) + "\" -> \"" + answer.replace(/\s+/g, " ").slice(0, 80) + "\" (gemini-live) " + ms + " ms [audio " + audioOut.length + " B]");
  return { ok: true, answer, heard, audio: audioOut.toString("base64"), audioMime: "audio/pcm;rate=24000", engine: "gemini-live", at: now };
}
