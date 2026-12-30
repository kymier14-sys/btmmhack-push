// BTMMHACK MM Cycle Guide - manual backtest marks (2026-12-29).
//
// The BACKTEST tab in the MM Cycle Guide page (/mm-guide) lets the user replay
// a session and mark "I would enter here" / "I would exit here". Every closed
// mark is stored on the phone server in KV key mm_backtest, so Pattern Agent
// and future bots can read the same list. The page also exports the list as
// JSON. Marks are notes only: no orders, no bot, no trading change.
//
// KV key mm_backtest:
//   { v: 1, updatedAt: <unix seconds>, trades: [trade] }
//   trade = {
//     id: "bt_...", v: 1, sym: "NSDQ", symName: "NSDQ", day: "YYYY-MM-DD",
//     dayLabel: "Mon 28 Dec", side: "long" | "short",
//     entry: { t, ts, clock, px, bar }, exit: { t, ts, clock, px, bar },
//     points, pct, result: "win" | "loss" | "flat", barsHeld, minutesHeld,
//     rule: { key, state, title, badge, tone, plan, bias, mode, step, failed,
//             status, agreed, missed },
//     ctx: { boxH, boxL, boxM, boxR, adr, adrPct, smallBox, pdh, pdl, dayOpen },
//     outcome: { dayResult, dayResultLabel, raidEndT, shiftT, rtoT, stopT,
//                hitT1T, hitT2T },
//     createdAt: "<ISO UTC>", updatedAt: "<ISO UTC>"
//   }
// rule is a snapshot of what the guide said at the entry bar (causal, as of T).
// rule.agreed = true when the guide had an active cycle setup on the marked
// side (mode "cycle", plan = side, not failed). rule.missed = !agreed: the user
// marked a setup the rule engine did not give (no setup / opposite side /
// trap failed / breakout / expired / too early). The server recomputes both
// flags from the guide state; it does not trust the client flags.
//
// Routes: GET / POST /api/mm-backtest (worker.mjs). POST is loopback only
// (x-btmm-local: 1 set by phone_server.mjs) or the page edit key (x-ui-key).
// Not financial advice.

export const MM_BACKTEST_KEY = "mm_backtest";
export const MM_BACKTEST_VERSION = 1;
export const MM_BACKTEST_MAX = 1000;

const ID_RE = /^bt_[a-z0-9_]{6,40}$/;
const SYM_RE = /^[A-Z0-9]{2,12}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SIDE_OK = { long: true, short: true };
const CTX_NUM_KEYS = ["boxH", "boxL", "boxM", "boxR", "adr", "adrPct", "pdh", "pdl", "dayOpen"];
const OUTCOME_NUM_KEYS = ["raidEndT", "shiftT", "rtoT", "stopT", "hitT1T", "hitT2T"];

function isObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function str(v, max) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

function numOrNull(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

function intOr(v, def, min, max) {
  const n = numOrNull(v);
  if (n === null) return def;
  const i = Math.round(n);
  if (i < min || i > max) return def;
  return i;
}

function round(n, d) {
  const m = Math.pow(10, d == null ? 2 : d);
  return Math.round(n * m) / m;
}

function cleanId(v) {
  return typeof v === "string" && ID_RE.test(v) ? v : null;
}

/** Server-side agreement test, same rule as the page: an active cycle setup on the marked side. */
export function isRuleAgreed(rule, side) {
  return !!(
    isObj(rule) &&
    SIDE_OK[side] &&
    rule.mode === "cycle" &&
    rule.plan === side &&
    !rule.failed &&
    rule.key !== "invalidated"
  );
}

function cleanRule(raw, side) {
  if (!isObj(raw)) return null;
  const rule = {
    key: str(raw.key, 40),
    state: str(raw.state, 40) || str(raw.key, 40),
    title: str(raw.title, 160),
    badge: str(raw.badge, 80),
    tone: str(raw.tone, 16) || "grey",
    plan: raw.plan === "long" || raw.plan === "short" ? raw.plan : null,
    bias: str(raw.bias, 16) || "none",
    mode: str(raw.mode, 16) || "none",
    step: intOr(raw.step, 0, 0, 9),
    failed: raw.failed === true,
    status: str(raw.status, 240),
    agreed: false,
    missed: true,
  };
  const agreed = isRuleAgreed(rule, side);
  rule.agreed = agreed;
  rule.missed = !agreed;
  return rule;
}

function cleanCtx(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const k of CTX_NUM_KEYS) {
    const v = numOrNull(raw[k]);
    if (v !== null) out[k] = v;
  }
  out.smallBox = raw.smallBox === true ? true : raw.smallBox === false ? false : null;
  return out;
}

function cleanOutcome(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  out.dayResult = str(raw.dayResult, 40) || null;
  out.dayResultLabel = str(raw.dayResultLabel, 160) || null;
  for (const k of OUTCOME_NUM_KEYS) {
    const v = numOrNull(raw[k]);
    if (v !== null) out[k] = v;
  }
  return out;
}

function cleanLeg(raw, label) {
  if (!isObj(raw)) return { error: "Bad request: trade." + label + " is missing." };
  const t = numOrNull(raw.t);
  const ts = numOrNull(raw.ts);
  const px = numOrNull(raw.px);
  if (t === null || t < 0 || t > 86400) return { error: "Bad request: trade." + label + ".t must be 0..86400 seconds." };
  if (ts === null || ts <= 0) return { error: "Bad request: trade." + label + ".ts is not a valid time." };
  if (px === null || px <= 0) return { error: "Bad request: trade." + label + ".px must be a price above 0." };
  return {
    leg: {
      t: Math.round(t),
      ts: Math.round(ts),
      clock: str(raw.clock, 8) || "",
      px,
      bar: intOr(raw.bar, 0, 0, 100000),
    },
  };
}

/** Validate and normalize one trade. Returns { trade } or { error }. */
export function normalizeTrade(raw, nowSec, prev) {
  if (!isObj(raw)) return { error: "Bad request: trade is missing." };
  const id = cleanId(raw.id);
  if (!id) return { error: "Bad request: trade.id is missing or has a bad format (bt_...)." };
  const sym = str(raw.sym, 12).toUpperCase();
  if (!SYM_RE.test(sym)) return { error: "Bad request: trade.sym is missing or has a bad format." };
  const day = str(raw.day, 10);
  if (!DAY_RE.test(day)) return { error: "Bad request: trade.day must be YYYY-MM-DD." };
  const side = str(raw.side, 8).toLowerCase();
  if (!SIDE_OK[side]) return { error: "Bad request: trade.side must be long or short." };
  const e = cleanLeg(raw.entry, "entry");
  if (e.error) return e;
  const x = cleanLeg(raw.exit, "exit");
  if (x.error) return x;
  if (x.leg.t < e.leg.t || x.leg.ts < e.leg.ts) {
    return { error: "Bad request: trade.exit must be at or after trade.entry." };
  }
  const rule = cleanRule(raw.rule, side);
  if (!rule) return { error: "Bad request: trade.rule (guide state at entry) is missing." };
  const dir = side === "long" ? 1 : -1;
  const points = round((x.leg.px - e.leg.px) * dir, 2);
  const pct = round((x.leg.px / e.leg.px - 1) * 100 * dir, 2);
  const nowIso = new Date(nowSec * 1000).toISOString();
  return {
    trade: {
      id,
      v: MM_BACKTEST_VERSION,
      sym,
      symName: str(raw.symName, 40) || sym,
      day,
      dayLabel: str(raw.dayLabel, 40) || day,
      side,
      entry: e.leg,
      exit: x.leg,
      points,
      pct,
      result: points > 0 ? "win" : points < 0 ? "loss" : "flat",
      barsHeld: Math.max(0, x.leg.bar - e.leg.bar),
      minutesHeld: round((x.leg.ts - e.leg.ts) / 60, 1),
      rule,
      ctx: cleanCtx(raw.ctx),
      outcome: cleanOutcome(raw.outcome),
      createdAt: prev && prev.createdAt ? String(prev.createdAt) : nowIso,
      updatedAt: nowIso,
    },
  };
}

/** Read the stored document. Never throws; a missing or bad document is an empty list. */
export async function readMmBacktest(env) {
  let doc = null;
  try {
    doc = await env.ALERTS.get(MM_BACKTEST_KEY, "json");
  } catch (_) {}
  const trades = isObj(doc) && Array.isArray(doc.trades) ? doc.trades.filter((t) => isObj(t) && typeof t.id === "string") : [];
  return {
    v: MM_BACKTEST_VERSION,
    updatedAt: isObj(doc) && Number.isFinite(doc.updatedAt) ? doc.updatedAt : 0,
    trades: trades.slice(0, MM_BACKTEST_MAX),
  };
}

/** View returned by GET /api/mm-backtest and every successful POST. */
export async function mmBacktestView(env) {
  const doc = await readMmBacktest(env);
  return { ok: true, v: doc.v, updatedAt: doc.updatedAt, count: doc.trades.length, trades: doc.trades };
}

function byCreated(a, b) {
  return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
}

async function saveDoc(env, trades, nowSec) {
  const doc = { v: MM_BACKTEST_VERSION, updatedAt: nowSec, trades };
  try {
    await env.ALERTS.put(MM_BACKTEST_KEY, JSON.stringify(doc));
  } catch (_) {
    return { status: 500, body: { ok: false, error: "Could not save the backtest marks on the phone server." } };
  }
  return {
    status: 200,
    body: { ok: true, v: MM_BACKTEST_VERSION, updatedAt: nowSec, count: trades.length, trades },
  };
}

/**
 * POST /api/mm-backtest body:
 *   { action: "save", trade: {...} }   -> add or replace one trade by id
 *   { action: "delete", id: "bt_..." } -> remove one trade by id
 * Returns { status, body, log }.
 */
export async function mmBacktestPost(env, body, nowSec) {
  const now = Number.isFinite(nowSec) ? Math.floor(nowSec) : Math.floor(Date.now() / 1000);
  if (!isObj(body)) {
    return { status: 400, body: { ok: false, error: 'Bad request: send { action: "save", trade } or { action: "delete", id }.' } };
  }
  const action = str(body.action, 16).toLowerCase();
  const doc = await readMmBacktest(env);
  let trades = doc.trades.slice();

  if (action === "save") {
    const raw = body.trade;
    const id = isObj(raw) ? cleanId(raw.id) : null;
    if (!id) return { status: 400, body: { ok: false, error: "Bad request: trade.id is missing or has a bad format (bt_...)." } };
    const idx = trades.findIndex((t) => t.id === id);
    const prev = idx >= 0 ? trades[idx] : null;
    const norm = normalizeTrade(raw, now, prev);
    if (norm.error) return { status: 400, body: { ok: false, error: norm.error } };
    if (idx >= 0) trades[idx] = norm.trade;
    else trades.push(norm.trade);
    if (trades.length > MM_BACKTEST_MAX) {
      trades.sort(byCreated);
      trades = trades.slice(trades.length - MM_BACKTEST_MAX);
    }
    const saved = await saveDoc(env, trades, now);
    if (saved.status === 200) {
      saved.body.trade = norm.trade;
      saved.log = `mm-backtest: saved ${norm.trade.id} ${norm.trade.sym} ${norm.trade.day} ${norm.trade.side} ${norm.trade.points} pts${norm.trade.rule.missed ? " (rule missed)" : " (rule agreed)"}`;
    }
    return saved;
  }

  if (action === "delete") {
    const id = cleanId(body.id);
    if (!id) return { status: 400, body: { ok: false, error: "Bad request: id is missing or has a bad format (bt_...)." } };
    const had = trades.some((t) => t.id === id);
    trades = trades.filter((t) => t.id !== id);
    const saved = await saveDoc(env, trades, now);
    if (saved.status === 200) saved.log = `mm-backtest: deleted ${id}${had ? "" : " (not found)"} (${trades.length} left)`;
    return saved;
  }

  return {
    status: 400,
    body: { ok: false, error: 'Bad request: send { action: "save", trade } or { action: "delete", id }.' },
  };
}
