// Local tests for the AI Desk (ai_desk.mjs, desk_page.mjs): tap log, state view,
// brief, tick line, ASK, checks, limits, the phone-server routes
// (/desk, GET /api/desk/state, POST /api/desk/tap, POST /api/desk/ask).
// No network: fake Gemini fetch, fake local runner.
// Run: node alerts/desk-test.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createApp } from "./phone_server.mjs";
import {
  DESK_KEY,
  DESK_TAPS_KEY,
  DESK_TAPS_MAX,
  DESK_FEED_MAX,
  DESK_FEED_VIEW,
  DESK_TICK_GAP_SEC,
  DESK_DAY_CALLS_MAX,
  DESK_ASK_PER_HOUR,
  DESK_TRIES_MAX,
  DESK_LINE_MIN,
  DESK_LINE_MAX,
  DESK_ANSWER_MAX,
  DESK_CHART_QUESTION,
  DESK_LOCAL_TIMEOUT_MS,
  DESK_LINE_SCHEMA,
  DESK_ANSWER_SCHEMA,
  DESK_SYSTEM_PROMPT,
  DESK_ATT_MAX,
  DESK_TEXT_MAX,
  DESK_ATT_MIMES,
  DESK_INPUT_SRCS,
  DESK_INPUT_TILES,
  DESK_LIVE_AUDIO_MAX,
  DESK_LIVE_MODEL_DEFAULT,
  DESK_DEFAULT_QUESTIONS,
  DESK_LIVE_SYSTEM_PROMPT,
  DESK_TAP_KEYS,
  deskCleanName,
  deskMime,
  deskDefaultQuestion,
  checkDeskAttachment,
  deskAttachmentParts,
  checkDeskLiveBody,
  geminiLiveCall,
  deskLive,
  deskDay,
  deskEtHHMM,
  deskPairName,
  deskPatternDetail,
  deskTapLabel,
  checkDeskTap,
  readDeskTaps,
  addDeskTap,
  emptyDesk,
  normalizeDesk,
  readDesk,
  deskState,
  deskChartRows,
  deskSnapshot,
  deskChanged,
  buildDeskBrief,
  deskBriefText,
  checkDeskLine,
  checkDeskAnswer,
  maybeDeskTick,
  deskAsk,
} from "./ai_desk.mjs";
import { readAiState, writeAiState } from "./local_ai.mjs";
import { DESK_PAGE_HTML } from "./desk_page.mjs";

let failed = 0;
function eq(name, got, want) {
  const good = JSON.stringify(got) === JSON.stringify(want);
  if (!good) failed++;
  console.log((good ? "PASS " : "FAIL ") + name + (good ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
function ok(name, cond) {
  if (!cond) failed++;
  console.log((cond ? "PASS " : "FAIL ") + name);
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "btmm-desk-"));
const NOW = Date.UTC(2026, 11, 24, 12, 0, 0) / 1000; // Thu 2026-12-24 12:00 UTC = 07:00 ET
const H1 = 3600;
const WEEK = Date.UTC(2026, 11, 20, 0, 0, 0) / 1000;
const LAST_T = Math.floor(NOW / H1) * H1 - H1;

// In-memory KV (fast; no file).
function mkKv(init) {
  const data = Object.assign({}, init || {});
  return {
    async get(k, type) {
      const v = data[k];
      if (v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) {
      data[k] = String(v);
    },
    async delete(k) {
      delete data[k];
    },
    _data: data,
  };
}

// Fake Gemini: reply object -> JSON text; or a function (body, url, n) -> object | string | {httpError, text}.
function fakeGemini(reply) {
  const calls = [];
  const fn = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ url, headers: init ? init.headers : {}, body });
    const out = typeof reply === "function" ? await reply(body, url, calls.length) : reply;
    if (out && out.httpError) return new Response(String(out.text || "quota"), { status: out.httpError });
    const text = typeof out === "string" ? out : JSON.stringify(out);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  fn.calls = calls;
  return fn;
}

// 80 H1 candles of GBPUSD (5 decimals, pip 0.0001), last close 1.2750.
const H1ROWS = [];
for (let i = 0; i < 80; i++) {
  const t = LAST_T - (79 - i) * H1;
  const p = 1.275 + 0.01 * Math.sin((i - 79) * 0.7);
  const o = i === 0 ? p : 1.275 + 0.01 * Math.sin((i - 1 - 79) * 0.7);
  H1ROWS.push([t, +o.toFixed(5), +(Math.max(o, p) + 0.0008).toFixed(5), +(Math.min(o, p) - 0.0008).toFixed(5), +p.toFixed(5)]);
}

function mkState(alerts) {
  return {
    selected: ["GBPUSD"],
    widgetPairs: ["GBPUSD"],
    alerts: alerts || [],
    h1charts: {
      v: 3,
      builtAt: NOW - 30,
      weekStart: WEEK,
      symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, weekStart: WEEK, h1: H1ROWS, boxH: 1.2810, boxL: 1.2700, updatedAt: NOW - 30 } },
    },
    ticks: { ts: NOW - 5, q: { GBPUSD: { bid: 1.2760, ask: 1.2762 } } },
    tracker: { symbols: { GBPUSD: { e8: "GBPUSD", name: "GBPUSD", prec: 5, pip: 0.0001, price: 1.2760, day: "2026-12-24", ladder: { adr: 0.005, dayOpen: 1.2750, high: 1.2810, low: 1.2700, touches: {}, bands: [] }, builtAt: NOW - 20 } }, events: [] },
  };
}

const ALERT_1 = { id: "GBPUSD-H1-HIGH-A-1", type: "pair", leg: "A", t: NOW - 240, sym: "GBPUSD", name: "GBPUSD", tf: "H1", side: "HIGH", edge: "last week high", level: 1.2810, price: 1.2813, prec: 5 };
const ALERT_2 = { id: "NSDQ-H1-LOW-B-2", type: "pair", leg: "B", t: NOW - 100, sym: "NSDQ", name: "NSDQ", tf: "H1", side: "LOW", edge: "last week low", level: 20000, price: 19990, prec: 1, sweepPips: 33 };

function mkBot(mode, last) {
  return {
    v: 1,
    settings: { tfs: { M15: true, H1: true, H8: true }, side: "BOTH", localFilter: true, aiMode: mode || "auto", localAuto: false },
    pairs: ["GBPUSD"],
    last: last || {},
    bar: {},
    log: [],
    filter: null,
  };
}

function mkDesk(over) {
  return Object.assign(emptyDesk(), { seeded: true }, over || {});
}

// ---------- 1. labels, pair names, tap checks ----------
{
  eq("pair name: GBPUSD -> GBP/USD, NSDQ stays", [deskPairName("GBPUSD"), deskPairName("NSDQ"), deskPairName("xauusd")], ["GBP/USD", "NSDQ", "XAU/USD"]);
  eq("et time: 12:00 UTC = 07:00 ET", deskEtHHMM(NOW), "07:00");
  eq("et time: summer 12:00 UTC = 08:00 EDT", deskEtHHMM(Date.UTC(2026, 6, 1, 12, 0, 0) / 1000), "08:00");
  eq("tap labels", [
    deskTapLabel({ k: "button" }),
    deskTapLabel({ k: "cat", which: "ai" }),
    deskTapLabel({ k: "cat", which: "dash" }),
    deskTapLabel({ k: "back" }),
    deskTapLabel({ k: "close" }),
    deskTapLabel({ k: "hide" }),
    deskTapLabel({ k: "ask" }),
    deskTapLabel({ k: "chart" }),
    deskTapLabel({ k: "soon", tile: "voice" }),
    deskTapLabel({ k: "page", page: "tracker" }),
    deskTapLabel({ k: "page", page: "mm-guide" }),
  ], [
    "AI Desk button",
    "AI Desk menu \u00b7 AI DESK",
    "AI Desk menu \u00b7 DASHBOARDS",
    "Back",
    "Close",
    "Hide button",
    "ASK",
    "CHART",
    "Soon: voice",
    "Peak Formations",
    "MM Cycle Guide",
  ]);
  eq("tap labels: all 7 page names", ["hl", "tracker", "mm-guide", "trade-plan", "news", "asia", "box"].map((p) => deskTapLabel({ k: "page", page: p })), ["High Low Alerts", "Peak Formations", "MM Cycle Guide", "Trade Plan", "News Releases", "Asia Report", "Box Record"]);
  ok("pattern detail: latest signal pair + tf, empty when none", deskPatternDetail(mkBot("auto", { "GBPUSD|M15": { at: NOW - 500 }, "NSDQ|H1": { at: NOW - 100 } })) === "NSDQ H1" && deskPatternDetail(mkBot("auto")) === "");
  eq("check tap: ok button", checkDeskTap({ k: "button" }), { ok: true, tap: { k: "button" } });
  eq("check tap: ok cat / page / soon", [checkDeskTap({ k: "cat", which: "dash" }).ok, checkDeskTap({ k: "page", page: "trade-plan" }).ok, checkDeskTap({ k: "soon", tile: "gallery" }).ok], [true, true, true]);
  eq("check tap: bad k, bad which, missing page, bad page, bad tile, non-object -> error", [
    checkDeskTap({ k: "jump" }).ok, checkDeskTap({ k: "cat", which: "x" }).ok, checkDeskTap({ k: "page" }).ok, checkDeskTap({ k: "page", page: "charts" }).ok, checkDeskTap({ k: "soon", tile: "screenx" }).ok, checkDeskTap(null).ok, checkDeskTap([]).ok,
  ], [false, false, false, false, false, false, false]);
  ok("check tap: bad input names the field", /k must be one of/.test(checkDeskTap({ k: "x" }).error || "") && /which must be ai, dash or trade/.test(checkDeskTap({ k: "cat" }).error || "") && /page must be one of/.test(checkDeskTap({ k: "page" }).error || "") && /tile must be one of/.test(checkDeskTap({ k: "soon" }).error || ""));
}

// ---------- 2. tap log (ring buffer, labels, pattern detail) ----------
{
  const env = { ALERTS: mkKv() };
  let r = await addDeskTap(env, NOW, { k: "button" });
  eq("tap: button saved, label, reply", [r.ok, r.at, r.label, (await readDeskTaps(env)).length], [true, NOW, "AI Desk button", 1]);
  r = await addDeskTap(env, NOW + 1, { k: "page", page: "mm-guide" });
  eq("tap: page mm-guide -> label", r.label, "MM Cycle Guide");
  r = await addDeskTap(env, NOW + 2, { k: "page", page: "pattern" });
  eq("tap: old pattern page -> MM Cycle Guide label", r.label, "MM Cycle Guide");
  let taps = await readDeskTaps(env);
  eq("tap: newest first, 3 taps", taps.map((t) => t.label), ["MM Cycle Guide", "MM Cycle Guide", "AI Desk button"]);
  r = await addDeskTap(env, NOW + 3, { k: "bogus" });
  eq("tap: bad k -> not saved", [r.ok, (await readDeskTaps(env)).length], [false, 3]);
  // ring buffer: 2,005 taps -> 2,000 kept, newest first
  const env2 = { ALERTS: mkKv() };
  for (let i = 0; i < DESK_TAPS_MAX + 5; i++) await addDeskTap(env2, NOW + i, { k: "button" });
  taps = await readDeskTaps(env2);
  eq("tap log: cap 2,000 kept, newest first, oldest dropped", [taps.length, taps[0].at, taps[taps.length - 1].at, DESK_TAPS_MAX], [DESK_TAPS_MAX, NOW + DESK_TAPS_MAX + 4, NOW + 5, 2000]);
}

// ---------- 3. desk doc + state view ----------
{
  const env = { ALERTS: mkKv() };
  await env.ALERTS.put(DESK_KEY, JSON.stringify({ v: 1, seeded: true, feed: [{ at: NOW - 30, kind: "tick", text: "line one", engine: "gemini" }, { at: NOW - 10, kind: "ask", q: "q?", text: "answer two", engine: "local" }], day: deskDay(NOW), dayCalls: 2 }));
  await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot("local")));
  await writeAiState(env, { day: deskDay(NOW), geminiCalls: 17 });
  await addDeskTap(env, NOW - 5, { k: "cat", which: "ai" });
  const s = await deskState(env, NOW);
  eq("state view: lastTap, lastLine, feed, taps count", [s.ok, s.lastTap.k, s.lastTap.label, s.lastLine.text, s.lastLine.kind, s.lastLine.engine, s.feed.length, s.taps], [true, "cat", "AI Desk menu \u00b7 AI DESK", "answer two", "ask", "local", 2, 1]);
  eq("state view: ai block (mode, calls, cap, flags, local model)", [s.ai.mode, s.ai.callsToday, s.ai.cap, s.ai.capped, s.ai.quotaOut, s.ai.localModel], ["local", 17, 400, false, false, "local:qwen3.5-0.8b"]);
  await writeAiState(env, { day: deskDay(NOW), geminiCalls: 400 });
  eq("state view: capped + no ai yet", [(await deskState(env, NOW)).ai.capped, (await deskState(env, NOW + 86400)).ai.callsToday], [true, 0]);
  eq("normalizeDesk: empty and junk -> defaults", [normalizeDesk(null).seeded, normalizeDesk({ feed: "x" }).feed.length, normalizeDesk({ feed: [{ at: 5, text: "ok" }] }).feed[0].kind], [false, 0, "tick"]);
  const empty = await deskState({ ALERTS: mkKv() }, NOW);
  eq("state view: empty server -> null lastTap and lastLine", [empty.lastTap, empty.lastLine, empty.feed.length, empty.taps], [null, null, 0, 0]);
  const many = [];
  for (let i = 0; i < DESK_FEED_MAX; i++) many.push({ at: NOW - 1000 + i, kind: "tick", text: "l" + i, engine: "gemini" });
  const env3 = { ALERTS: mkKv({ [DESK_KEY]: JSON.stringify({ v: 1, seeded: true, feed: many }) }) };
  eq("state view: feed view capped at 20 (last 20)", (await deskState(env3, NOW)).feed.length, DESK_FEED_VIEW);
}

// ---------- 4. brief + chart rows ----------
{
  const env = { ALERTS: mkKv() };
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto", { "GBPUSD|M15": { at: NOW - 120, bias: "LONG", setup: "W \u00b7 second leg", prob: 72 } })));
  await env.ALERTS.put("asia_report", JSON.stringify({ v: 1, day: "2026-12-24", dayUtc: "2026-12-24", summary: "Top: GBPUSD 6/10 TYP1.", rows: [{ sym: "GBPUSD", bias: "SELL", score: 6, structure: "TYP1", partial: false }, { sym: "NSDQ", bias: "NEUTRAL", score: 1, structure: "range", partial: true }] }));
  await addDeskTap(env, NOW - 20, { k: "page", page: "tracker" });
  const doc = mkDesk({ feed: [{ at: NOW - 60, kind: "tick", text: "earlier line", engine: "gemini" }] });
  const snap = await deskSnapshot(env, NOW);
  eq("snapshot: alerts row (pair, leg, level, pips, time ET)", snap.alerts[0].row, { pair: "GBP/USD", tf: "H1", leg: "A", edge: "last week high", level: 1.281, price: 1.2813, distPips: 3, time: "06:56" });
  eq("snapshot: signals row", snap.signals[0].row, { pair: "GBP/USD", tf: "M15", bias: "LONG", setup: "W \u00b7 second leg", prob: 72, time: "06:58" });
  eq("snapshot: asia rows (partial dropped)", snap.asia.rows, [{ pair: "GBP/USD", bias: "SELL", score: 6, structure: "TYP1" }]);
  eq("snapshot: tracker row (widget pair, ADR used %)", snap.tracker, [{ pair: "GBP/USD", price: 1.276, adrPips: 50, usedPct: 120 }]);
  const ch = deskChanged(snap, doc);
  eq("changed: everything not yet seen", [ch.alerts.length, ch.signals.length, ch.asia && ch.asia.day], [1, 1, "2026-12-24"]);
  const doc2 = mkDesk({ seenAlerts: [snap.alerts[0].key], seenSignals: [snap.signals[0].key], seenAsia: "2026-12-24" });
  const ch2 = deskChanged(snap, doc2);
  eq("changed: seen items are not new", [ch2.alerts.length, ch2.signals.length, ch2.asia], [0, 0, null]);
  const brief = buildDeskBrief(snap, doc, NOW, { changed: ch });
  ok("brief: at, atET, taps, alerts, signals, tracker, asia, feed, changed", brief.at === NOW && brief.atET === "07:00 ET" && brief.taps[0].label === "Peak Formations" && brief.alerts.length === 1 && brief.signals.length === 1 && brief.tracker.length === 1 && brief.asia.day === "2026-12-24" && brief.feed[0].text === "earlier line" && brief.changed.alerts.length === 1 && brief.changed.asia.day === "2026-12-24" && brief.charts === undefined);
  const txt = deskBriefText(brief, { kind: "tick" });
  ok("brief text: JSON + tick instruction asking for {\"line\"}", JSON.parse(txt.split("\n")[0]).at === NOW && /"line"/.test(txt) && /tick line/.test(txt));
  const qtxt = deskBriefText(brief, { kind: "ask", q: "What changed?" });
  ok("brief text: ask JSON + question + {\"answer\"}", /Question: What changed\?/.test(qtxt) && /"answer"/.test(qtxt));
  const localBrief = buildDeskBrief(snap, doc, NOW, { changed: ch, local: true });
  eq("brief: local shortens the lists", [localBrief.taps.length, localBrief.alerts.length, localBrief.tracker.length, localBrief.feed.length], [1, 1, 1, 1]);
  // chart rows from /api/charts data
  const rows = deskChartRows(mkState([]), NOW, 4, 24);
  eq("chart rows: 1 widget pair, live, week/month box + pips, 24 H1 candles [o,h,l,c]", [rows.length, rows[0].pair, rows[0].live.bid, rows[0].weekBox.high, rows[0].weekBox.low, rows[0].weekBox.toHighPips, rows[0].weekBox.toLowPips, rows[0].h1.length, rows[0].h1[23].length, rows[0].monthBox.high], [1, "GBP/USD", 1.276, 1.281, 1.27, -50, 60, 24, 4, null]);
  eq("chart rows: no state -> []", deskChartRows(null, NOW), []);
  const briefChart = buildDeskBrief(snap, doc, NOW, { mode: "chart" });
  ok("brief: chart mode adds charts", Array.isArray(briefChart.charts) && briefChart.charts.length === 1 && briefChart.charts[0].pair === "GBP/USD" && briefChart.charts[0].h1.length === 24);
  const localChart = buildDeskBrief(snap, doc, NOW, { mode: "chart", local: true });
  eq("brief: local chart mode keeps 12 candles of 2 pairs max", [localChart.charts[0].h1.length, localChart.charts.length], [12, 1]);
}

// ---------- 5. checkDeskLine / checkDeskAnswer ----------
{
  eq("line ok: trimmed, single line, markdown marks removed", checkDeskLine("  **GBP/USD** touched the H1 box high.\nWatch leg B.  "), { ok: true, text: "GBP/USD touched the H1 box high. Watch leg B." });
  eq("line: too short / too long / not text", [checkDeskLine("short").ok, checkDeskLine("x".repeat(DESK_LINE_MAX + 1)).ok, checkDeskLine(null).ok, checkDeskLine("x".repeat(DESK_LINE_MIN)).ok, checkDeskLine("x".repeat(DESK_LINE_MAX)).ok], [false, false, false, true, true]);
  eq("answer ok: bullets and headings cleaned, empty lines dropped", checkDeskAnswer("## Read\n\n- GBP/USD near the H1 box high\n- *NSDQ* swept the low\n\nWatch the retest."), { ok: true, text: "Read\nGBP/USD near the H1 box high\nNSDQ swept the low\nWatch the retest." });
  const lines15 = [];
  for (let i = 0; i < 15; i++) lines15.push("line " + i);
  eq("answer: cut to 12 lines", checkDeskAnswer(lines15.join("\n")).text.split("\n").length, 12);
  eq("answer: empty / too long / not text", [checkDeskAnswer("   ").ok, checkDeskAnswer("x".repeat(DESK_ANSWER_MAX + 1)).ok, checkDeskAnswer(7).ok, checkDeskAnswer("ok").ok], [false, false, false, true]);
}

// ---------- 6. maybeDeskTick: seed, no change, alert line, dedupe ----------
{
  const logs = [];
  const env = { ALERTS: mkKv() };
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto", { "GBPUSD|M15": { at: NOW - 120, bias: "LONG", setup: "W test", prob: 72 } })));
  const fg = fakeGemini({ line: "GBP/USD touched the H1 box high; watch for a sweep and leg B." });
  const opts = { geminiKey: "test-key", fetchImpl: fg, retryMs: 0, log: (m) => logs.push(m) };
  let r = await maybeDeskTick(env, NOW, opts);
  const d1 = await readDesk(env);
  eq("tick: first look seeds, no AI call, no feed line", [r.ok, r.skipped, r.reason, fg.calls.length, d1.feed.length, d1.seenAlerts.length, d1.seenSignals.length, d1.seeded], [true, true, "seeded", 0, 0, 1, 1, true]);
  ok("tick: seed log line", logs.some((l) => /desk tick: first look, seen now: 1 alert\(s\), 1 signal\(s\)/.test(l)));
  r = await maybeDeskTick(env, NOW + 120, opts);
  eq("tick: no change -> no AI call", [r.reason, fg.calls.length, (await readDesk(env)).feed.length], ["no change", 0, 0]);
  // new alert -> one Gemini call, line saved, seen updated
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1, ALERT_2])));
  r = await maybeDeskTick(env, NOW + 130, opts);
  const d2 = await readDesk(env);
  eq("tick: new alert -> one Gemini call, line saved, dayCalls 1", [r.ok, r.engine, r.line, fg.calls.length, d2.feed.length, d2.feed[0].kind, d2.feed[0].engine, d2.dayCalls, d2.lastTickLineAt, d2.tries], [true, "gemini", "GBP/USD touched the H1 box high; watch for a sweep and leg B.", 1, 1, "tick", "gemini", 1, NOW + 130, 0]);
  ok("tick: seen lists updated (2 alerts), log line", d2.seenAlerts.length === 2 && logs.some((l) => /desk tick: "GBP\/USD touched the H1 box high; watch for a sweep and leg B\." \(gemini\)/.test(l)));
  const req = fg.calls[0];
  ok("tick: Gemini request (model, key, system prompt rules, brief JSON with changed + tap log + new alert)", /models\/gemini-3\.5-flash-lite:generateContent$/.test(req.url) && req.headers["x-goog-api-key"] === "test-key" && req.body.system_instruction.parts[0].text === DESK_SYSTEM_PROMPT && /never place orders/.test(req.body.system_instruction.parts[0].text) && (() => { const b = JSON.parse(req.body.contents[0].parts[0].text.split("\n")[0]); return b.changed.alerts.length === 1 && b.changed.alerts[0].pair === "NSDQ" && b.alerts.length === 2 && b.signals.length === 1 && b.changed.signals.length === 0; })());
  ok("tick: Gemini call counted on the shared day counter", (await readAiState(env)).geminiCalls === 1);
  r = await maybeDeskTick(env, NOW + 140, opts);
  eq("tick: same alert again -> no repeat call", [r.reason, fg.calls.length], ["no change", 1]);
  // gap: new signal within 10 min
  await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto", { "GBPUSD|M15": { at: NOW + 100, bias: "SHORT", setup: "M test", prob: 66 }, "NSDQ|H1": { at: NOW - 50, bias: "NONE", setup: "", prob: null } })));
  r = await maybeDeskTick(env, NOW + 200, opts);
  eq("tick: new signal inside the 10-min gap -> wait (pending, no call)", [r.skipped, r.reason, r.pending, fg.calls.length], [true, "gap", 2, 1]);
  eq("tick: pending change not marked seen", (await readDesk(env)).seenSignals.length, 1);
  r = await maybeDeskTick(env, NOW + 130 + DESK_TICK_GAP_SEC, opts);
  eq("tick: after the 10-min gap -> line for the new signals", [r.ok, r.engine, fg.calls.length, (await readDesk(env)).seenSignals.length], [true, "gemini", 2, 2]);
  const b2 = JSON.parse(fg.calls[1].body.contents[0].parts[0].text.split("\n")[0]);
  ok("tick: second brief: changed signals = 2, their rows (pair, tf, bias, setup, prob), no old alert", b2.changed.signals.length === 2 && b2.changed.signals[0].pair === "GBP/USD" && b2.changed.signals[0].tf === "M15" && b2.changed.signals[0].bias === "SHORT" && b2.changed.signals[0].setup === "M test" && b2.changed.signals[0].prob === 66 && b2.changed.alerts.length === 0);
  // asia: new report today
  await env.ALERTS.put("asia_report", JSON.stringify({ v: 1, day: "2026-12-24", dayUtc: "2026-12-24", summary: "Top: GBPUSD 6/10 TYP1.", rows: [{ sym: "GBPUSD", bias: "SELL", score: 6, structure: "TYP1" }] }));
  r = await maybeDeskTick(env, NOW + 130 + DESK_TICK_GAP_SEC + DESK_TICK_GAP_SEC, opts);
  eq("tick: new Asia report -> line, seenAsia saved", [r.ok, (await readDesk(env)).seenAsia, JSON.parse(fg.calls[2].body.contents[0].parts[0].text.split("\n")[0]).changed.asia.day], [true, "2026-12-24", "2026-12-24"]);
}

// ---------- 7. maybeDeskTick: limits, bad replies, drop after 3 tries ----------
{
  const logs = [];
  // day limit: 60 desk calls today -> wait, pending stays
  const env = { ALERTS: mkKv() };
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  const fg = fakeGemini({ line: "A line that is long enough." });
  await maybeDeskTick(env, NOW, { geminiKey: "k", fetchImpl: fg, retryMs: 0, log: () => {} }); // seed
  await env.ALERTS.put(DESK_KEY, JSON.stringify(mkDesk({ seeded: true, seenAlerts: [ALERT_1.id], seenSignals: [], seenAsia: "", day: deskDay(NOW), dayCalls: DESK_DAY_CALLS_MAX })));
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_2])));
  let r = await maybeDeskTick(env, NOW + 60, { geminiKey: "k", fetchImpl: fg, retryMs: 0, log: (m) => logs.push(m) });
  eq("tick: 60 desk calls today -> day limit, no call, pending stays", [r.skipped, r.reason, r.pending, fg.calls.length], [true, "day limit", 1, 0]);
  // bad reply twice per tick -> 1 failed try per tick; after 3 tries the change is dropped
  const env2 = { ALERTS: mkKv() };
  await env2.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  const logs2 = [];
  const fgBad = fakeGemini({ line: "" });
  await maybeDeskTick(env2, NOW, { geminiKey: "k", fetchImpl: fgBad, retryMs: 0, log: () => {} }); // seed
  await env2.ALERTS.put("state", JSON.stringify(mkState([ALERT_2])));
  const o2 = { geminiKey: "k", fetchImpl: fgBad, retryMs: 0, log: (m) => logs2.push(m) };
  r = await maybeDeskTick(env2, NOW + 60, o2);
  eq("tick: bad reply -> try 1/3, no line, change still pending", [r.ok, r.failed, (await readDesk(env2)).tries, (await readDesk(env2)).feed.length, fgBad.calls.length, (await readDesk(env2)).seenAlerts.length], [false, true, 1, 0, 2, 1]);
  r = await maybeDeskTick(env2, NOW + 120, o2);
  eq("tick: second bad tick -> tries 2/3", [(await readDesk(env2)).tries, fgBad.calls.length], [2, 4]);
  r = await maybeDeskTick(env2, NOW + 180, o2);
  const d3 = await readDesk(env2);
  eq("tick: third bad tick -> dropped, seen marked, tries reset", [d3.tries, d3.seenAlerts.length, d3.feed.length, fgBad.calls.length], [0, 1, 0, 6]);
  ok("tick: failure + drop log lines (no line text, no key)", logs2.some((l) => /desk tick failed \[gemini\] try 1\/3: AI reply failed the checks/.test(l)) && logs2.some((l) => /desk tick dropped after 3 tries \[gemini\]/.test(l)));
  r = await maybeDeskTick(env2, NOW + 240, o2);
  eq("tick: after drop -> no change", [r.reason, fgBad.calls.length], ["no change", 6]);
  eq("tick: 6 Gemini calls counted (each bad reply is a call)", (await readAiState(env2)).geminiCalls, 6);
  // Gemini quota error -> noteGeminiFail; next tick in Auto starts the local job
  const env3 = { ALERTS: mkKv() };
  await env3.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  const logs3 = [];
  const fgQ = fakeGemini({ httpError: 429, text: "RESOURCE_EXHAUSTED: quota exceeded" });
  await maybeDeskTick(env3, NOW, { geminiKey: "k", fetchImpl: fgQ, retryMs: 0, log: () => {} });
  await env3.ALERTS.put("state", JSON.stringify(mkState([ALERT_2])));
  r = await maybeDeskTick(env3, NOW + 60, { geminiKey: "k", fetchImpl: fgQ, retryMs: 0, log: (m) => logs3.push(m) });
  const ai3 = await readAiState(env3);
  ok("tick: Gemini quota error -> failed tick, quotaOut set", r.failed === true && ai3.quotaOut === true && /AI call failed: Gemini HTTP 429/.test(r.error || ""));
  // no local runner in this tick's opts -> real runLocalJob would run; give a fake one: Auto + quotaOut -> local job starts
  const lc = [];
  const lr = async (env0, now0, system, user, o) => {
    lc.push({ system, user, o });
    return { ok: true, text: JSON.stringify({ line: "Local line: new alert on NSDQ H1 after the sweep." }) };
  };
  r = await maybeDeskTick(env3, NOW + 120, { geminiKey: "k", fetchImpl: fgQ, retryMs: 0, runLocalJobImpl: lr, log: (m) => logs3.push(m) });
  eq("tick: Auto + quota out -> background local job started (tick not blocked)", [r.ok, r.skipped, r.reason, r.local], [true, true, "local started", true]);
  for (let i = 0; i < 50; i++) {
    if ((await readDesk(env3)).feed.length > 0) break;
    await new Promise((res) => setTimeout(res, 5));
  }
  const d4 = await readDesk(env3);
  eq("tick: local line saved (engine local), dayCalls +1, seen updated", [d4.feed.length, d4.feed[0] && d4.feed[0].text, d4.feed[0] && d4.feed[0].engine, d4.dayCalls, d4.seenAlerts.length], [1, "Local line: new alert on NSDQ H1 after the sweep.", "local", 1, 1]);
  ok("tick: local runner got the local prompt, line schema, timeouts; log line", lc.length === 1 && /^You are the AI Desk of a one-person BTMM research desk/.test(lc[0].system) && lc[0].o.schema === DESK_LINE_SCHEMA && lc[0].o.timeoutMs === DESK_LOCAL_TIMEOUT_MS && /changed/.test(lc[0].user) && /"line"/.test(lc[0].user) && logs3.some((l) => /desk tick: "Local line: new alert on NSDQ H1 after the sweep\." \(local\)/.test(l)) && logs3.some((l) => /desk tick: local line started \(1 change\(s\), Gemini quota out\)/.test(l)));
}

// ---------- 8. maybeDeskTick: engine modes (Local only, Auto capped, Gemini only capped) ----------
{
  async function tickEnv(mode, aiState) {
    const env = { ALERTS: mkKv() };
    await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
    await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot(mode)));
    const fg = fakeGemini({ line: "Gemini line about the new alert on the chart." });
    const logs = [];
    await maybeDeskTick(env, NOW, { geminiKey: "k", fetchImpl: fg, retryMs: 0, log: () => {} }); // seed
    await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_2])));
    if (aiState) await writeAiState(env, Object.assign({ day: deskDay(NOW) }, aiState));
    return { env, fg, logs };
  }
  const waitFeed = async (env) => {
    for (let i = 0; i < 50; i++) {
      if ((await readDesk(env)).feed.length > 0) return;
      await new Promise((res) => setTimeout(res, 5));
    }
  };
  // Auto + capped -> local
  let t = await tickEnv("auto", { geminiCalls: 400 });
  let lc = [];
  let lr = async (e, n, s, u, o) => {
    lc.push(o);
    return { ok: true, text: JSON.stringify({ line: "Capped Gemini: local line for the new alert." }) };
  };
  let r = await maybeDeskTick(t.env, NOW + 60, { geminiKey: "k", fetchImpl: t.fg, retryMs: 0, runLocalJobImpl: lr, log: (m) => t.logs.push(m) });
  await waitFeed(t.env);
  let d = await readDesk(t.env);
  eq("tick: Auto + Gemini day cap -> local backup, no Gemini call", [r.reason, r.local, t.fg.calls.length, lc.length, d.feed[0] && d.feed[0].engine, d.feed[0] && d.feed[0].text], ["local started", true, 0, 1, "local", "Capped Gemini: local line for the new alert."]);
  ok("tick: Auto cap log line names the day cap", t.logs.some((l) => /desk tick: local line started \(1 change\(s\), Gemini day cap\)/.test(l)));
  // Gemini only + capped -> wait, no Gemini, no local
  t = await tickEnv("gemini", { geminiCalls: 400 });
  lc = [];
  lr = async (e, n, s, u, o) => {
    lc.push(o);
    return { ok: true, text: JSON.stringify({ line: "should not run" }) };
  };
  r = await maybeDeskTick(t.env, NOW + 60, { geminiKey: "k", fetchImpl: t.fg, retryMs: 0, runLocalJobImpl: lr, log: (m) => t.logs.push(m) });
  await new Promise((res) => setTimeout(res, 20));
  eq("tick: Gemini only + day cap -> skipped, no call, no local", [r.skipped, r.reason, r.pending, t.fg.calls.length, lc.length, (await readDesk(t.env)).feed.length], [true, "gemini day cap", 1, 0, 0, 0]);
  // Gemini only + quota out -> skipped
  t = await tickEnv("gemini", { geminiCalls: 10, quotaOut: true });
  r = await maybeDeskTick(t.env, NOW + 60, { geminiKey: "k", fetchImpl: t.fg, retryMs: 0, runLocalJobImpl: async () => ({ ok: true, text: "{}" }), log: () => {} });
  eq("tick: Gemini only + quota out -> skipped, no call", [r.reason, t.fg.calls.length], ["gemini quota out", 0]);
  // Local only -> local even when Gemini is fine
  t = await tickEnv("local", null);
  lc = [];
  lr = async (e, n, s, u, o) => {
    lc.push(o);
    return { ok: true, text: JSON.stringify({ line: "Local only mode line for the new alert." }) };
  };
  r = await maybeDeskTick(t.env, NOW + 60, { geminiKey: "k", fetchImpl: t.fg, retryMs: 0, runLocalJobImpl: lr, log: () => {} });
  await waitFeed(t.env);
  d = await readDesk(t.env);
  eq("tick: Local only -> local job, no Gemini call", [r.reason, t.fg.calls.length, lc.length, d.feed[0] && d.feed[0].engine], ["local started", 0, 1, "local"]);
  // local job fails -> failed try, then drop after 3
  t = await tickEnv("local", null);
  const logsF = t.logs;
  const lrFail = async () => ({ ok: false, error: "local model: not enough free memory (900 MB free, need 1500 MB)" });
  for (let i = 0; i < 3; i++) {
    await maybeDeskTick(t.env, NOW + 60 * (i + 1), { geminiKey: "k", fetchImpl: t.fg, retryMs: 0, runLocalJobImpl: lrFail, log: (m) => logsF.push(m) });
    await new Promise((res) => setTimeout(res, 20));
  }
  d = await readDesk(t.env);
  eq("tick: local job out of memory three times -> change dropped, no line", [d.tries, d.seenAlerts.length, d.feed.length], [0, 1, 0]);
  ok("tick: local failure logs name the reason", logsF.some((l) => /desk tick failed \[local\] try 1\/3: local model: not enough free memory/.test(l)) && logsF.some((l) => /desk tick dropped after 3 tries \[local\]/.test(l)));
}

// ---------- 9. deskAsk ----------
{
  const env = { ALERTS: mkKv() };
  await env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  await env.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto", { "GBPUSD|M15": { at: NOW - 120, bias: "LONG", setup: "W test", prob: 72 } })));
  await env.ALERTS.put(DESK_KEY, JSON.stringify(mkDesk({ seeded: true, seenAlerts: [ALERT_1.id], seenSignals: ["GBPUSD|M15|" + (NOW - 120)], seenAsia: "" })));
  const logs = [];
  let fg = fakeGemini({ answer: "**GBP/USD** is 3 pips above the H1 box high.\n- Watch a sweep and a close back inside." });
  const opts = { geminiKey: "test-key", fetchImpl: fg, retryMs: 0, log: (m) => logs.push(m) };
  let r = await deskAsk(env, NOW, { q: "  What   changed?  " }, opts);
  eq("ask: ok, answer cleaned, engine gemini, at", [r.ok, r.answer, r.engine, r.at], [true, "GBP/USD is 3 pips above the H1 box high.\nWatch a sweep and a close back inside.", "gemini", NOW]);
  let d = await readDesk(env);
  eq("ask: feed entry (kind ask, q, text, engine), dayCalls 1, askTimes 1", [d.feed.length, d.feed[0].kind, d.feed[0].q, d.feed[0].engine, d.dayCalls, d.askTimes.length], [1, "ask", "What changed?", "gemini", 1, 1]);
  ok("ask: log line + Gemini prompt has the brief and the question", logs.some((l) => /desk ask: "What changed\?" -> "GBP\/USD is 3 pips above the H1 box high\. Watch a sweep and a close back inside\." \(gemini\)/.test(l)) && /Question: What changed\?/.test(fg.calls[0].body.contents[0].parts[0].text) && /"answer"/.test(fg.calls[0].body.contents[0].parts[0].text) && fg.calls[0].body.system_instruction.parts[0].text === DESK_SYSTEM_PROMPT);
  eq("ask: Gemini call counted on the shared day counter", (await readAiState(env)).geminiCalls, 1);
  eq("ask: seen lists untouched by a question", [(await readDesk(env)).seenAlerts.length, (await readDesk(env)).seenSignals.length], [1, 1]);
  // bad input
  eq("ask: empty q -> 400", [(await deskAsk(env, NOW, { q: "   " }, opts)).status, (await deskAsk(env, NOW, {}, opts)).status], [400, 400]);
  eq("ask: long q -> 400", (await deskAsk(env, NOW, { q: "x".repeat(601) }, opts)).status, 400);
  eq("ask: bad mode -> 400", (await deskAsk(env, NOW, { q: "hi", mode: "voice" }, opts)).status, 400);
  eq("ask: non-object -> 400", (await deskAsk(env, NOW, "hi", opts)).status, 400);
  eq("ask: bad input made no AI call", fg.calls.length, 1);
  // chart mode without q -> fixed chart question, brief has charts
  fg = fakeGemini({ answer: "GBP/USD sits 50 pips under the last-week box high and 60 above the low." });
  r = await deskAsk(env, NOW + 5, { mode: "chart" }, Object.assign({}, opts, { fetchImpl: fg }));
  const chartBody = JSON.parse(fg.calls[0].body.contents[0].parts[0].text.split("\n")[0]);
  ok("ask chart: fixed question used, brief has charts (pair, week box, 24 H1 candles)", r.ok === true && /Question: Read my charts: what stands out and what would you watch next\?/.test(fg.calls[0].body.contents[0].parts[0].text) && Array.isArray(chartBody.charts) && chartBody.charts.length === 1 && chartBody.charts[0].pair === "GBP/USD" && chartBody.charts[0].h1.length === 24 && chartBody.charts[0].weekBox.high === 1.281 && DESK_CHART_QUESTION === "Read my charts: what stands out and what would you watch next?");
  eq("ask chart: feed q is the chart question", (await readDesk(env)).feed.slice(-1)[0].q, DESK_CHART_QUESTION);
  // limits: 15 an hour
  const many = [];
  for (let i = 0; i < DESK_ASK_PER_HOUR; i++) many.push(NOW - 100 - i);
  await env.ALERTS.put(DESK_KEY, JSON.stringify(mkDesk({ seeded: true, day: deskDay(NOW), dayCalls: 20, askTimes: many })));
  fg = fakeGemini({ answer: "should not run" });
  r = await deskAsk(env, NOW, { q: "One more?" }, Object.assign({}, opts, { fetchImpl: fg }));
  ok("ask: 15 in an hour -> 429 with retryAfter, no call", r.ok === false && r.status === 429 && /ask limit reached \(15 an hour\)/.test(r.error || "") && r.retryAfter > 0 && fg.calls.length === 0);
  // limits: 60 a day
  await env.ALERTS.put(DESK_KEY, JSON.stringify(mkDesk({ seeded: true, day: deskDay(NOW), dayCalls: DESK_DAY_CALLS_MAX, askTimes: [] })));
  r = await deskAsk(env, NOW, { q: "One more?" }, Object.assign({}, opts, { fetchImpl: fg }));
  ok("ask: 60 desk calls today -> 429 daily limit, no call", r.ok === false && r.status === 429 && /desk daily limit reached \(60 calls today\)/.test(r.error || "") && fg.calls.length === 0);
  // a new UTC day resets the day counter (askTimes from yesterday ignored)
  await env.ALERTS.put(DESK_KEY, JSON.stringify(mkDesk({ seeded: true, day: deskDay(NOW - 86400), dayCalls: 60, askTimes: many.map((t) => t - 86400) })));
  fg = fakeGemini({ answer: "A new day answer." });
  r = await deskAsk(env, NOW + 86400, { q: "New day?" }, Object.assign({}, opts, { fetchImpl: fg }));
  eq("ask: new UTC day resets the day calls and the hour list", [r.ok, r.answer, (await readDesk(env)).dayCalls, fg.calls.length], [true, "A new day answer.", 1, 1]);
  // bad Gemini answer twice -> 502, no feed, no count on dayCalls (Gemini only: no local backup)
  const envB = { ALERTS: mkKv() };
  await envB.ALERTS.put("pattern_bot", JSON.stringify(mkBot("gemini")));
  const fgBad = fakeGemini({ answer: "x".repeat(DESK_ANSWER_MAX + 5) });
  r = await deskAsk(envB, NOW, { q: "Explain everything." }, { geminiKey: "test-key", fetchImpl: fgBad, retryMs: 0, log: () => {} });
  ok("ask: answer too long twice -> 502, 2 Gemini calls, no feed, no day call counted", r.ok === false && r.status === 502 && /AI reply failed the checks: answer too long/.test(r.error || "") && fgBad.calls.length === 2 && (await readDesk(envB)).feed.length === 0 && (await readDesk(envB)).dayCalls === 0 && (await readAiState(envB)).geminiCalls === 2);
}

// ---------- 10. deskAsk: busy guard, Auto fallback, Gemini only cap, Local only, local errors ----------
{
  // busy: a second ASK while the first one is still waiting -> 429
  const env = { ALERTS: mkKv() };
  let release;
  const gate = new Promise((res) => {
    release = res;
  });
  const fgSlow = async (url, init) => {
    const body = JSON.parse(init.body);
    await gate;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "Slow answer for: " + body.contents[0].parts[0].text.split("Question: ")[1].split("\n")[0] }) }] } }] }), { status: 200 });
  };
  const p1 = deskAsk(env, NOW, { q: "First?" }, { geminiKey: "k", fetchImpl: fgSlow, retryMs: 0, log: () => {} });
  await new Promise((res) => setTimeout(res, 10));
  const r2 = await deskAsk(env, NOW + 1, { q: "Second?" }, { geminiKey: "k", fetchImpl: fgSlow, retryMs: 0, log: () => {} });
  eq("ask: one at a time -> 429 busy", [r2.ok, r2.status, r2.error, r2.retryAfter], [false, 429, "busy: answer in progress", 3]);
  release();
  const r1 = await p1;
  eq("ask: first one finishes ok, second one was not saved", [r1.ok, r1.answer, (await readDesk(env)).feed.length], [true, "Slow answer for: First?", 1]);
  const r3 = await deskAsk(env, NOW + 5, { q: "Third?" }, { geminiKey: "k", fetchImpl: fgSlow, retryMs: 0, log: () => {} });
  eq("ask: after the first one -> not busy any more", [r3.ok, r3.answer], [true, "Slow answer for: Third?"]);
  // Auto + Gemini capped -> local backup
  const envC = { ALERTS: mkKv() };
  await envC.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  await writeAiState(envC, { day: deskDay(NOW), geminiCalls: 400 });
  const fgC = fakeGemini({ answer: "should not be used" });
  let lc = [];
  let lr = async (e, n, s, u, o) => {
    lc.push({ s, u, o });
    return { ok: true, text: JSON.stringify({ answer: "Local answer: GBP/USD is near the H1 box high." }) };
  };
  let r = await deskAsk(envC, NOW, { q: "What do you see?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: lr, log: () => {} });
  eq("ask: Auto + Gemini day cap -> local answer, no Gemini call", [r.ok, r.answer, r.engine, fgC.calls.length, lc.length], [true, "Local answer: GBP/USD is near the H1 box high.", "local", 0, 1]);
  ok("ask: local runner got the local prompt + answer schema + user question", lc[0].o.schema === DESK_ANSWER_SCHEMA && lc[0].o.schemaName === "desk_answer" && lc[0].o.timeoutMs === DESK_LOCAL_TIMEOUT_MS && /Question: What do you see\?/.test(lc[0].u) && /"answer"/.test(lc[0].u) && /^You are the AI Desk of a one-person BTMM research desk/.test(lc[0].s));
  eq("ask: local answer saved in the feed with engine local", [(await readDesk(envC)).feed[0].engine, (await readDesk(envC)).feed[0].text, (await readDesk(envC)).dayCalls], ["local", "Local answer: GBP/USD is near the H1 box high.", 1]);
  // Auto + quota out -> local
  const envQ = { ALERTS: mkKv() };
  await writeAiState(envQ, { day: deskDay(NOW), geminiCalls: 5, quotaOut: true });
  r = await deskAsk(envQ, NOW, { q: "Quota out?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: lr, log: () => {} });
  eq("ask: Auto + quota out -> local answer", [r.ok, r.engine], [true, "local"]);
  // Auto + no key -> local
  const envK = { ALERTS: mkKv() };
  r = await deskAsk(envK, NOW, { q: "No key?" }, { geminiKey: "", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: lr, log: () => {} });
  eq("ask: Auto + no key -> local answer", [r.ok, r.engine], [true, "local"]);
  // Gemini only + capped -> 429, no local
  const envG = { ALERTS: mkKv() };
  await envG.ALERTS.put("pattern_bot", JSON.stringify(mkBot("gemini")));
  await writeAiState(envG, { day: deskDay(NOW), geminiCalls: 400 });
  let localRan = 0;
  r = await deskAsk(envG, NOW, { q: "Gemini only?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: async () => { localRan++; return { ok: true, text: "{}" }; }, log: () => {} });
  ok("ask: Gemini only + day cap -> 429, no call, no local", r.ok === false && r.status === 429 && /Gemini daily cap reached \(400 calls today\)/.test(r.error || "") && fgC.calls.length === 0 && localRan === 0);
  // Gemini only + quota out -> 429; no key -> 503
  await writeAiState(envG, { day: deskDay(NOW), geminiCalls: 5, quotaOut: true });
  r = await deskAsk(envG, NOW, { q: "Gemini only?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, log: () => {} });
  eq("ask: Gemini only + quota out -> 429", [r.status, /Gemini quota is out/.test(r.error || "")], [429, true]);
  r = await deskAsk(envG, NOW, { q: "Gemini only?" }, { geminiKey: "", fetchImpl: fgC, retryMs: 0, log: () => {} });
  eq("ask: Gemini only + no key -> 503", [r.status, r.error], [503, "AI key is not set"]);
  // Auto: Gemini call fails -> local backup for this question
  const envF = { ALERTS: mkKv() };
  const fgErr = fakeGemini({ httpError: 500, text: "server error" });
  r = await deskAsk(envF, NOW, { q: "Fallback?" }, { geminiKey: "k", fetchImpl: fgErr, retryMs: 0, runLocalJobImpl: lr, log: () => {} });
  eq("ask: Auto + Gemini 500 -> local backup answer", [r.ok, r.engine], [true, "local"]);
  // Local only mode -> local; local reply bad -> 502; local busy -> 429; low memory -> 503
  const envL = { ALERTS: mkKv() };
  await envL.ALERTS.put("pattern_bot", JSON.stringify(mkBot("local")));
  r = await deskAsk(envL, NOW, { q: "Local?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: async () => ({ ok: true, text: "not json" }), log: () => {} });
  eq("ask: Local only + bad local reply -> 502", [r.status, /local reply: (answer is not text|reply was not JSON)|local reply:/.test(r.error || "")], [502, true]);
  r = await deskAsk(envL, NOW, { q: "Local?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: async () => ({ ok: false, error: "local model: busy with another job" }), log: () => {} });
  eq("ask: local model busy -> 429", [r.status, r.error], [429, "local model: busy with another job"]);
  r = await deskAsk(envL, NOW, { q: "Local?" }, { geminiKey: "k", fetchImpl: fgC, retryMs: 0, runLocalJobImpl: async () => ({ ok: false, error: "local model: not enough free memory (900 MB free, need 1500 MB)" }), log: () => {} });
  eq("ask: local model low memory -> 503", [r.status, /not enough free memory/.test(r.error || "")], [503, true]);
  eq("ask: Local only never called Gemini", fgC.calls.length, 0);
}

// ---------- 10b. build 2: input tap keys, default questions, attachments (Gemini only) ----------
{
  eq("build 2: input tiles list + tap keys", [DESK_INPUT_TILES.join(","), DESK_TAP_KEYS.slice(-6).join(",")], ["screen,voice,live,camera,gallery,file", "screen,voice,live,camera,gallery,file"]);
  eq("build 2: new tap labels are uppercase", ["screen", "voice", "live", "camera", "gallery", "file"].map((k) => deskTapLabel({ k })), ["SCREEN", "VOICE", "LIVE", "CAMERA", "GALLERY", "FILE"]);
  eq("build 2: old soon label still works", deskTapLabel({ k: "soon", tile: "gallery" }), "Soon: gallery");
  eq("build 2: check tap accepts each input key", ["screen", "voice", "live", "camera", "gallery", "file"].map((k) => checkDeskTap({ k }).ok), [true, true, true, true, true, true]);
  eq("build 2: check tap still accepts old soon + page", [checkDeskTap({ k: "soon", tile: "screen" }).ok, checkDeskTap({ k: "page", page: "box" }).ok, checkDeskTap({ k: "camera", tile: "x" }).ok], [true, true, true]);
  const envT = { ALERTS: mkKv() };
  const tapR = await addDeskTap(envT, NOW, { k: "camera" });
  eq("build 2: camera tap saved + label CAMERA", [tapR.ok, tapR.label, (await readDeskTaps(envT))[0].k], [true, "CAMERA", "camera"]);

  eq("build 2: clean name", [deskCleanName("C:\\x\\Trade Plan.pdf"), deskCleanName("a\u0001b\nc.txt"), deskCleanName(""), deskCleanName("x".repeat(100) + ".pdf").length], ["Trade Plan.pdf", "a b c.txt", "file", 80]);
  eq("build 2: mime normalize", [deskMime(" Image/JPEG ; q=1"), deskMime(null)], ["image/jpeg", ""]);
  eq("build 2: default questions", [
    deskDefaultQuestion("screen", "x.jpg"),
    deskDefaultQuestion("camera", "photo.jpg"),
    deskDefaultQuestion("gallery", "p.png"),
    deskDefaultQuestion("file", "Trade Plan.pdf"),
    deskDefaultQuestion("file", ""),
    deskDefaultQuestion("file", "file"),
  ], [
    DESK_DEFAULT_QUESTIONS.screen,
    DESK_DEFAULT_QUESTIONS.camera,
    DESK_DEFAULT_QUESTIONS.gallery,
    "Read this file: Trade Plan.pdf. What stands out and what would you watch next?",
    DESK_DEFAULT_QUESTIONS.file,
    DESK_DEFAULT_QUESTIONS.file,
  ]);

  // checkDeskAttachment: successes
  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);
  const cj = checkDeskAttachment({ name: "../x/photo.jpg", mime: "image/jpeg", data: jpegBytes.toString("base64") });
  eq("att: jpeg ok, name cleaned, size, mime", [cj.ok, cj.att.name, cj.att.mime, cj.att.size, cj.att.text === undefined], [true, "photo.jpg", "image/jpeg", jpegBytes.length, true]);
  const pj = deskAttachmentParts(cj.att);
  eq("att: jpeg parts -> inline_data", [pj.length, pj[0].inline_data.mime_type, pj[0].inline_data.data === cj.att.b64, pj[0].text === undefined], [1, "image/jpeg", true, true]);
  const dataUri = checkDeskAttachment({ name: "screen.png", mime: "image/png", data: "data:image/png;base64," + jpegBytes.toString("base64") });
  eq("att: data URI prefix accepted", [dataUri.ok, dataUri.att.mime, dataUri.att.size], [true, "image/png", jpegBytes.length]);
  const cpdf = checkDeskAttachment({ mime: "application/pdf", data: jpegBytes.toString("base64") });
  eq("att: pdf ok, missing name -> file", [cpdf.ok, cpdf.att.name, cpdf.att.mime], [true, "file", "application/pdf"]);
  eq("att: pdf parts -> inline_data", [deskAttachmentParts(cpdf.att)[0].inline_data.mime_type, deskAttachmentParts(cpdf.att)[0].text === undefined], ["application/pdf", true]);
  const ctxt = checkDeskAttachment({ name: "notes.txt", mime: "text/plain; charset=utf-8", data: Buffer.from("line one\nline two").toString("base64") });
  eq("att: text ok (mime params dropped), text carried", [ctxt.ok, ctxt.att.mime, ctxt.att.text], [true, "text/plain", "line one\nline two"]);
  const ptxt = deskAttachmentParts(ctxt.att);
  eq("att: text parts -> text part, no inline_data", [ptxt.length, /Attached file notes\.txt \(text\/plain, 17 bytes\):\nline one\nline two/.test(ptxt[0].text || ""), ptxt[0].inline_data === undefined], [1, true, true]);
  const ccsv = checkDeskAttachment({ name: "data.csv", mime: "text/csv", data: Buffer.from("sym,price\nGBPUSD,1.2750\n").toString("base64") });
  eq("att: csv text part", [ccsv.ok, ccsv.att.mime, /GBPUSD,1.2750/.test(deskAttachmentParts(ccsv.att)[0].text || "")], [true, "text/csv", true]);
  const bigText = checkDeskAttachment({ name: "long.txt", mime: "text/plain", data: Buffer.from("a".repeat(DESK_TEXT_MAX + 50)).toString("base64") });
  eq("att: long text cut at DESK_TEXT_MAX", [bigText.ok, bigText.att.text.length, bigText.att.text.endsWith("[cut at " + DESK_TEXT_MAX + " characters]")], [true, DESK_TEXT_MAX + 27, true]); // 100000 chars + "\n[cut at 100000 characters]" (27)
  const exact6 = checkDeskAttachment({ name: "exact.jpg", mime: "image/jpeg", data: Buffer.alloc(DESK_ATT_MAX, 1).toString("base64") });
  eq("att: exactly 6 MB allowed", [exact6.ok, exact6.att.size], [true, DESK_ATT_MAX]);

  // checkDeskAttachment: failures
  eq("att: 6 MB + 1 -> 413", [checkDeskAttachment({ mime: "image/jpeg", data: Buffer.alloc(DESK_ATT_MAX + 1, 1).toString("base64") }).ok, checkDeskAttachment({ mime: "image/jpeg", data: Buffer.alloc(DESK_ATT_MAX + 1, 1).toString("base64") }).status], [false, 413]);
  eq("att: bad mime -> 400 names allowed", [/mime must be image\/jpeg/.test(checkDeskAttachment({ mime: "application/zip", data: jpegBytes.toString("base64") }).error || ""), checkDeskAttachment({ mime: "application/zip", data: "AAAA" }).ok], [true, false]);
  eq("att: empty data / bad base64", [checkDeskAttachment({ mime: "image/jpeg", data: "" }).ok, checkDeskAttachment({ mime: "image/jpeg", data: "@@@" }).ok, /data must be base64/.test(checkDeskAttachment({ mime: "image/jpeg", data: "abcde" }).error || "")], [false, false, true]);
  eq("att: non-object body", [checkDeskAttachment(null).ok, checkDeskAttachment([]).ok], [false, false]);
  ok("build 2: allowed mimes + srcs", DESK_ATT_MIMES.join(",") === "image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv" && DESK_INPUT_SRCS.join(",") === "screen,voice,live,camera,gallery,file");

  // deskAsk + attachment: Gemini only, no local fallback, no bytes saved
  const envA = { ALERTS: mkKv() };
  await envA.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  const fgA = fakeGemini({ answer: "The screen shows GBP/USD near the H1 box high." });
  const logsA = [];
  const askB64 = jpegBytes.toString("base64");
  let r = await deskAsk(envA, NOW, { q: "What is on this screen?", src: "screen", name: "screen.jpg", mime: "image/jpeg", data: askB64 }, { geminiKey: "k", fetchImpl: fgA, retryMs: 0, log: (m) => logsA.push(m) });
  eq("ask att: ok, answer, engine gemini, one call", [r.ok, r.answer, r.engine, fgA.calls.length], [true, "The screen shows GBP/USD near the H1 box high.", "gemini", 1]);
  const partsA = fgA.calls[0].body.contents[0].parts;
  ok("ask att: prompt has attachment note + question; 2 parts with inline_data", partsA.length === 2 && /screen "screen\.jpg" \(image\/jpeg, 9 bytes\): the file is attached as the next part/.test(partsA[0].text) && /Question: What is on this screen\?/.test(partsA[0].text) && partsA[1].inline_data && partsA[1].inline_data.mime_type === "image/jpeg" && partsA[1].inline_data.data === askB64);
  const docA = await readDesk(envA);
  eq("ask att: feed entry has no attachment fields, day call counted", [docA.feed.length, Object.keys(docA.feed[0]).sort().join(","), docA.dayCalls, docA.askTimes.length], [1, "at,engine,kind,q,text", 1, 1]);
  ok("ask att: feed has no bytes/name; log has size tag, no base64", JSON.stringify(docA).indexOf(askB64) < 0 && JSON.stringify(docA).indexOf("screen.jpg") < 0 && logsA.some((l) => /desk ask: "What is on this screen\?" -> "The screen shows GBP\/USD near the H1 box high\." \(gemini\).*\[screen 9 B\]$/.test(l)) && logsA.every((l) => l.indexOf(askB64) < 0));

  // default question when q is missing (SERVER side default)
  const fgD = fakeGemini({ answer: "The file shows a trade plan ladder." });
  r = await deskAsk(envA, NOW + 1, { src: "file", name: "Trade Plan.pdf", mime: "application/pdf", data: askB64 }, { geminiKey: "k", fetchImpl: fgD, retryMs: 0, log: () => {} });
  eq("ask att: default file question used when q missing", [r.ok, (await readDesk(envA)).feed[1].q], [true, "Read this file: Trade Plan.pdf. What stands out and what would you watch next?"]);
  ok("ask att: pdf prompt note says file text is not in next part", /file "Trade Plan\.pdf" \(application\/pdf, 9 bytes\): the file is attached as the next part/.test(fgD.calls[0].body.contents[0].parts[0].text));
  const fgT = fakeGemini({ answer: "The notes mention GBP/USD." });
  r = await deskAsk(envA, NOW + 2, { src: "file", name: "notes.txt", mime: "text/plain", data: Buffer.from("GBPUSD near high").toString("base64") }, { geminiKey: "k", fetchImpl: fgT, retryMs: 0, log: () => {} });
  const partsT = fgT.calls[0].body.contents[0].parts;
  ok("ask att: text file note + text part; default file question", r.ok && /file \"notes\.txt\" \(text\/plain, 16 bytes\): the file text is in the next part/.test(partsT[0].text) && partsT.length === 2 && /Attached file notes\.txt/.test(partsT[1].text) && partsT[1].inline_data === undefined && (await readDesk(envA)).feed[2].q === "Read this file: notes.txt. What stands out and what would you watch next?");

  // Gemini only errors: no key, local mode, quota out, capped, Gemini failure -> no local fallback
  const envE = { ALERTS: mkKv() };
  await envE.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  let localRan = 0;
  const noLocal = async () => { localRan++; return { ok: true, text: JSON.stringify({ answer: "local" }) }; };
  const bodyJ = { q: "Read this.", src: "gallery", name: "p.jpg", mime: "image/jpeg", data: askB64 };
  r = await deskAsk(envE, NOW, bodyJ, { geminiKey: "", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, runLocalJobImpl: noLocal, log: () => {} });
  eq("ask att: Auto + no key -> 503, no local", [r.ok, r.status, r.error, localRan], [false, 503, "AI key is not set", 0]);
  await envE.ALERTS.put("pattern_bot", JSON.stringify(mkBot("local")));
  r = await deskAsk(envE, NOW, bodyJ, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, runLocalJobImpl: noLocal, log: () => {} });
  eq("ask att: Local mode -> 503 needs Gemini, no local", [r.status, /Pictures and files need Gemini/.test(r.error || ""), localRan], [503, true, 0]);
  await envE.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  await writeAiState(envE, { day: deskDay(NOW), geminiCalls: 10, quotaOut: true });
  r = await deskAsk(envE, NOW, bodyJ, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, runLocalJobImpl: noLocal, log: () => {} });
  eq("ask att: quota out -> 429, no local", [r.status, /pictures and files need Gemini/.test(r.error || ""), localRan], [429, true, 0]);
  await writeAiState(envE, { day: deskDay(NOW), geminiCalls: 400, quotaOut: false });
  r = await deskAsk(envE, NOW, bodyJ, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, runLocalJobImpl: noLocal, log: () => {} });
  eq("ask att: Gemini daily cap -> 429, no local", [r.status, /Gemini daily cap reached \(400 calls today\); pictures and files need Gemini/.test(r.error || ""), localRan], [429, true, 0]);
  const envF = { ALERTS: mkKv() };
  const fgFail = fakeGemini({ httpError: 500, text: "server error" });
  r = await deskAsk(envF, NOW, bodyJ, { geminiKey: "k", fetchImpl: fgFail, retryMs: 0, runLocalJobImpl: noLocal, log: () => {} });
  eq("ask att: Gemini failure -> 502, no local fallback, no feed", [r.ok, r.status, localRan, (await readDesk(envF)).feed.length], [false, 502, 0, 0]);
  r = await deskAsk(envF, NOW, { q: "", src: "screen", name: "s.jpg", mime: "image/jpeg", data: askB64 }, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, log: () => {} });
  eq("ask att: empty q + screen uses screen default question", [r.ok, (await readDesk(envF)).feed[0].q], [true, DESK_DEFAULT_QUESTIONS.screen]);
  r = await deskAsk(envF, NOW, { q: "x", src: "badsrc", mime: "image/jpeg", data: askB64 }, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, log: () => {} });
  eq("ask att: bad src -> 400 names sources", [r.status, /src must be one of screen, voice, live, camera, gallery, file/.test(r.error || "")], [400, true]);
  r = await deskAsk(envF, NOW, { q: "x", mime: "image/jpeg", data: Buffer.alloc(DESK_ATT_MAX + 1, 1).toString("base64") }, { geminiKey: "k", fetchImpl: fakeGemini({ answer: "x" }), retryMs: 0, log: () => {} });
  eq("ask att: 6 MB + 1 -> 413", [r.status, r.error], [413, "Too large: files must be 6 MB or less."]);
}

// ---------- 10c. build 2: LIVE (Gemini Live API voice) ----------
{
  // checkDeskLiveBody
  const pcm = Buffer.alloc(640, 2);
  const pcmB64 = pcm.toString("base64");
  let c = checkDeskLiveBody({ audio: pcmB64 });
  eq("live body: valid audio base64 -> Buffer 640, empty q/src", [c.ok, c.audio.length, c.audio.equals(pcm), c.q, c.src], [true, 640, true, "", ""]);
  c = checkDeskLiveBody({ audio: "data:audio/pcm;base64," + pcmB64, src: "live", q: "  what   changed " });
  eq("live body: data URI + src live + q collapse", [c.ok, c.src, c.q], [true, "live", "what changed"]);
  eq("live body: bad src / empty / not base64 / short / too big / bad q", [
    checkDeskLiveBody({ audio: pcmB64, src: "bogus" }).ok,
    checkDeskLiveBody({ audio: "" }).error,
    checkDeskLiveBody({ audio: "@@@" }).ok,
    checkDeskLiveBody({ audio: Buffer.alloc(100, 1).toString("base64") }).error,
    checkDeskLiveBody({ audio: Buffer.alloc(DESK_LIVE_AUDIO_MAX + 1, 1).toString("base64") }).status,
    checkDeskLiveBody({ audio: pcmB64, q: "x".repeat(601) }).ok,
    checkDeskLiveBody(null).ok,
  ], [false, "Bad request: audio is empty.", false, "Bad request: audio is too short.", 413, false, false]);
  ok("live body: 6 MB exactly allowed", checkDeskLiveBody({ audio: Buffer.alloc(DESK_LIVE_AUDIO_MAX, 1).toString("base64") }).ok);

  // geminiLiveCall with a fake WebSocket
  const tick = () => new Promise((res) => setTimeout(res, 0));
  let inst = null;
  class FakeWS {
    constructor(url) { this.url = url; this.sent = []; this.closed = false; inst = this; }
    send(d) { this.sent.push(JSON.parse(d)); }
    close() { this.closed = true; }
  }
  const inAudio = Buffer.alloc(40000, 1);
  const p = geminiLiveCall({ key: "k&1", audio: inAudio, systemPrompt: "SYS PROMPT", model: "gemini-3.8-live", WebSocketImpl: FakeWS, timeoutMs: 2000 });
  await tick();
  eq("live ws: url has key + default endpoint; constructor one socket", [inst.url, inst.url.indexOf("key=k%261") > 0, inst.url.indexOf("BidiGenerateContent") > 0], [inst.url, true, true]);
  inst.onopen();
  await tick();
  const setup = inst.sent[0].setup;
  eq("live ws: setup model, generationConfig audio only, no top-level responseModalities", [setup.model, setup.generationConfig && setup.generationConfig.responseModalities, setup.responseModalities === undefined, setup.systemInstruction.parts[0].text, setup.inputAudioTranscription, setup.outputAudioTranscription], ["models/gemini-3.8-live", ["AUDIO"], true, "SYS PROMPT", {}, {}]);
  inst.onmessage({ data: JSON.stringify({ setupComplete: {} }) });
  await tick();
  const audioMsgs = inst.sent.slice(1).filter((m) => m.realtimeInput && m.realtimeInput.audio);
  const endMsg = inst.sent.slice(1).find((m) => m.realtimeInput && m.realtimeInput.audioStreamEnd);
  const n0 = Buffer.from(audioMsgs[0].realtimeInput.audio.data, "base64").length;
  const n1 = Buffer.from(audioMsgs[1].realtimeInput.audio.data, "base64").length;
  eq("live ws: audio sent in 2 chunks 32768 + 7232 with 16 kHz mime, then audioStreamEnd", [audioMsgs.length, n0, n1, audioMsgs[0].realtimeInput.audio.mimeType, !!endMsg], [2, 32768, 7232, "audio/pcm;rate=16000", true]);
  const a1 = Buffer.alloc(480, 3).toString("base64");
  const a2 = Buffer.alloc(480, 4).toString("base64");
  inst.onmessage({ data: JSON.stringify({ serverContent: { inputTranscription: { text: "What changed " }, outputTranscription: { text: "GBP/USD is near " }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: a1 } }] } } }) });
  await tick();
  inst.onmessage({ data: JSON.stringify({ serverContent: { inputTranscription: { text: "in the last hour?" }, outputTranscription: { text: "the high." }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: a2 } }] }, turnComplete: true } }) });
  const wr = await p;
  eq("live ws: done -> audio 960 B, answer from output transcript, heard from input transcript", [wr.ok, wr.audio.length, wr.audio.equals(Buffer.concat([Buffer.alloc(480, 3), Buffer.alloc(480, 4)])), wr.answer, wr.heard], [true, 960, true, "GBP/USD is near the high.", "What changed in the last hour?"]);
  ok("live ws: socket closed after turnComplete", inst.closed);

  // error message from server
  const pErr = geminiLiveCall({ key: "k", audio: pcm, WebSocketImpl: FakeWS, timeoutMs: 2000 });
  await tick();
  inst.onopen();
  inst.onmessage({ data: JSON.stringify({ error: { message: "API key not valid" } }) });
  const er = await pErr;
  eq("live ws: server error -> ok false with message", [er.ok, /API key not valid/.test(er.error || "")], [false, true]);

  // close before complete
  const pClose = geminiLiveCall({ key: "k", audio: pcm, WebSocketImpl: FakeWS, timeoutMs: 2000 });
  await tick();
  inst.onopen();
  inst.onclose({ code: 1008, reason: "policy" });
  const cr = await pClose;
  eq("live ws: close -> ok false code + reason", [cr.ok, /Gemini Live closed \(1008\): policy/.test(cr.error || "")], [false, true]);

  // timeout
  const tr = await geminiLiveCall({ key: "k", audio: pcm, WebSocketImpl: FakeWS, timeoutMs: 20 });
  eq("live ws: timeout -> ok false", [tr.ok, tr.error], [false, "Gemini Live timed out"]);

  // deskLive with fake liveCallImpl
  const envL = { ALERTS: mkKv() };
  await envL.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  const seenLive = [];
  const okCall = async (a) => { seenLive.push(a); return { ok: true, audio: Buffer.alloc(960, 9), answer: "Voice answer: watch the H1 box high.", heard: "what changed?" }; };
  const logsL = [];
  const lr = await deskLive(envL, NOW, { audio: pcmB64, src: "live" }, { geminiKey: "k", liveCallImpl: okCall, log: (m) => logsL.push(m) });
  eq("deskLive: ok answer, heard, audio base64 960 B, audioMime, engine, at", [lr.ok, lr.answer, lr.heard, lr.audio === Buffer.alloc(960, 9).toString("base64"), lr.audioMime, lr.engine, lr.at], [true, "Voice answer: watch the H1 box high.", "what changed?", true, "audio/pcm;rate=24000", "gemini-live", NOW]);
  eq("deskLive: call got key, model default, system prompt with brief, audio, 60 s timeout", [seenLive.length, seenLive[0].key, seenLive[0].model, seenLive[0].audio.equals(pcm), seenLive[0].timeoutMs, seenLive[0].systemPrompt.indexOf(DESK_LIVE_SYSTEM_PROMPT) === 0 && /Desk brief JSON/.test(seenLive[0].systemPrompt)], [1, "k", DESK_LIVE_MODEL_DEFAULT, true, 60000, true]);
  const docL = await readDesk(envL);
  eq("deskLive: feed saved as ask with engine gemini, q = heard, dayCalls + askTimes", [docL.feed.length, docL.feed[0].kind, docL.feed[0].q, docL.feed[0].text, docL.feed[0].engine, docL.dayCalls, docL.askTimes.length], [1, "ask", "what changed?", "Voice answer: watch the H1 box high.", "gemini", 1, 1]);
  ok("deskLive: no audio bytes saved; log line has gemini-live + audio size, no base64", JSON.stringify(docL).indexOf(lr.audio) < 0 && logsL.some((l) => /desk live: "what changed\?" -> "Voice answer: watch the H1 box high\." \(gemini-live\) \d+ ms \[audio 960 B\]$/.test(l)) && logsL.every((l) => l.indexOf(lr.audio) < 0));
  // model + key override
  const emptyHeardCall = async (a) => { seenLive.push(a); return { ok: true, audio: Buffer.alloc(480, 5), answer: "Second answer.", heard: "" }; };
  const lr2 = await deskLive(envL, NOW + 1, { audio: pcmB64, q: "spoken fallback?" }, { geminiKey: "k2", liveModel: "gemini-live-test", liveCallImpl: emptyHeardCall, log: () => {} });
  eq("deskLive: model override, q fallback when heard empty", [lr2.ok, seenLive[1].model, seenLive[1].key, /The user's question, if the audio is unclear: spoken fallback\?/.test(seenLive[1].systemPrompt || ""), (await readDesk(envL)).feed[1].q], [true, "gemini-live-test", "k2", true, "spoken fallback?"]);
  const noQCall = async (a) => { seenLive.push(a); return { ok: true, audio: Buffer.alloc(480, 5), answer: "Third answer.", heard: "" }; };
  const lr3 = await deskLive(envL, NOW + 2, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: noQCall, log: () => {} });
  eq("deskLive: no heard and no q -> feed q 'Voice question'", [lr3.ok, (await readDesk(envL)).feed[2].q], [true, "Voice question"]);

  // guards: bad body, kill switch, no key, local mode, quota out, cap, day limit, busy, no audio, call fail
  let calls = 0;
  const countCall = async () => { calls++; return { ok: true, audio: Buffer.alloc(480, 1), answer: "x", heard: "y" }; };
  let r = await deskLive(envL, NOW, { audio: "" }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: empty audio -> 400, no call", [r.ok, r.status, r.error, calls], [false, 400, "Bad request: audio is empty.", 0]);
  const envOff = { ALERTS: mkKv({ kill_switch: JSON.stringify({ v: 1, off: true, at: 1, onAt: 0, snapshot: null }) }) };
  r = await deskLive(envOff, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: kill switch off -> 409, no call", [r.status, /kill switch/i.test(r.error || ""), calls], [409, true, 0]);
  const envN = { ALERTS: mkKv() };
  r = await deskLive(envN, NOW, { audio: pcmB64 }, { geminiKey: "", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: no key -> 503, no call", [r.status, r.error, calls], [503, "AI key is not set", 0]);
  await envN.ALERTS.put("pattern_bot", JSON.stringify(mkBot("local")));
  r = await deskLive(envN, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: local AI mode -> 503 needs Gemini", [r.status, /Gemini Live needs Gemini/.test(r.error || ""), calls], [503, true, 0]);
  await envN.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  await writeAiState(envN, { day: deskDay(NOW), geminiCalls: 10, quotaOut: true });
  r = await deskLive(envN, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: quota out -> 429", [r.status, /Gemini Live needs Gemini/.test(r.error || ""), calls], [429, true, 0]);
  await writeAiState(envN, { day: deskDay(NOW), geminiCalls: 400, quotaOut: false });
  r = await deskLive(envN, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: Gemini daily cap -> 429", [r.status, /Gemini daily cap reached \(400 calls today\); Gemini Live needs Gemini/.test(r.error || ""), calls], [429, true, 0]);
  await writeAiState(envN, { day: deskDay(NOW), geminiCalls: 0, quotaOut: false });
  const envDay = { ALERTS: mkKv({ [DESK_KEY]: JSON.stringify(mkDesk({ day: deskDay(NOW), dayCalls: DESK_DAY_CALLS_MAX, askTimes: [] })) }) };
  r = await deskLive(envDay, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: 60 desk calls today -> 429", [r.status, /desk daily limit reached \(60 calls today\)/.test(r.error || ""), calls], [429, true, 0]);
  const hourTimes = [];
  for (let i = 0; i < DESK_ASK_PER_HOUR; i++) hourTimes.push(NOW - 10 - i);
  const envHr = { ALERTS: mkKv({ [DESK_KEY]: JSON.stringify(mkDesk({ day: deskDay(NOW), dayCalls: 15, askTimes: hourTimes })) }) };
  r = await deskLive(envHr, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: 15 asks in an hour -> 429 retryAfter", [r.status, /ask limit reached \(15 an hour\)/.test(r.error || ""), r.retryAfter > 0, calls], [429, true, true, 0]);

  // live busy while an ASK is in flight (shared one-at-a-time lock)
  let release;
  const gate = new Promise((res) => { release = res; });
  const slowAsk = async () => { await gate; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "slow" }) }] } }] }), { status: 200 }); };
  const envBusy = { ALERTS: mkKv() };
  const askP = deskAsk(envBusy, NOW, { q: "Hold the lock?" }, { geminiKey: "k", fetchImpl: slowAsk, retryMs: 0, log: () => {} });
  await tick();
  r = await deskLive(envBusy, NOW + 1, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: countCall, log: () => {} });
  eq("deskLive: busy while ASK runs -> 429, no call", [r.status, r.error, r.retryAfter, calls], [429, "busy: answer in progress", 3, 0]);
  release();
  await askP;

  // live call failures: no audio / error -> 502, feed unchanged
  const envF = { ALERTS: mkKv() };
  await envF.ALERTS.put("pattern_bot", JSON.stringify(mkBot("auto")));
  r = await deskLive(envF, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: async () => ({ ok: true, audio: Buffer.alloc(0), answer: "x", heard: "y" }), log: () => {} });
  eq("deskLive: no audio -> 502, feed empty", [r.status, r.error, (await readDesk(envF)).feed.length], [502, "Gemini Live returned no audio", 0]);
  r = await deskLive(envF, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: async () => ({ ok: false, error: "bad key" }), log: () => {} });
  eq("deskLive: call error -> 502 with reason, feed empty", [r.status, r.error, (await readDesk(envF)).feed.length], [502, "Gemini Live failed: bad key", 0]);
  r = await deskLive(envF, NOW, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: async () => { throw new Error("boom"); }, log: () => {} });
  eq("deskLive: call throws -> 502, feed empty", [r.status, /Gemini Live failed: boom/.test(r.error || ""), (await readDesk(envF)).feed.length], [502, true, 0]);
  // quiet after failure -> works again
  r = await deskLive(envF, NOW + 2, { audio: pcmB64 }, { geminiKey: "k", liveCallImpl: okCall, log: () => {} });
  eq("deskLive: works after failures, dayCalls 1", [r.ok, r.engine, (await readDesk(envF)).dayCalls], [true, "gemini-live", 1]);
}

// ---------- 11. phone server routes ----------
{
  function lanIp() {
    const all = os.networkInterfaces();
    for (const k of Object.keys(all)) for (const a of all[k] || []) if (a.family === "IPv4" && !a.internal) return a.address;
    return "";
  }
  const logs = [];
  const fakeWorker = { fetch: async () => new Response("{}"), scheduled: async () => {} };
  let fg = fakeGemini({ answer: "Route answer: GBP/USD is 3 pips above the H1 box high." });
  const app = createApp({
    worker: fakeWorker,
    env: { UI_KEY: "ui-key-test" },
    kvFile: path.join(TMP, "kv-desk-route.json"),
    tickenabled: false,
    log: (m) => logs.push(m),
    deskOpts: {
      geminiKey: "test-key",
      fetchImpl: (u, i) => fg(u, i),
      retryMs: 0,
      liveCallImpl: async (a) => ({ ok: true, audio: Buffer.alloc(960, 7), answer: "Voice route answer for the desk.", heard: "what changed?" }),
      log: (m) => logs.push(m),
    },
  });
  await app.env.ALERTS.put("state", JSON.stringify(mkState([ALERT_1])));
  const addr = await app.start(0, "0.0.0.0");
  const base = "http://127.0.0.1:" + addr.port;
  const post = async (b, p, body, headers) => {
    const r = await fetch(b + p, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: typeof body === "string" ? body : JSON.stringify(body) });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text };
  };
  const get = async (p) => {
    const r = await fetch(base + p);
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (_) {}
    return { status: r.status, body: j, text };
  };
  let r = await get("/desk");
  ok("route: GET /desk -> page (title, strip, feed, question box, chips, chart auto-send, autofocus, not financial advice)", r.status === 200 && /<h1>AI Desk<\/h1>/.test(r.text) && /data-page="desk"/.test(r.text) && /id="sidenav"/.test(r.text) && /id="navBtn"/.test(r.text) && /id="dtiles"/.test(r.text) && /What this means/.test(r.text) && /id="watch"/.test(r.text) && /id="last"/.test(r.text) && /id="feed"/.test(r.text) && /id="q"/.test(r.text) && /Read my charts/.test(r.text) && /mode === "chart"/.test(r.text) && /autofocus/.test(r.text) && /Not financial advice\./.test(r.text) && /\/api\/desk\/ask/.test(r.text) && /\/api\/desk\/state/.test(r.text) && /x-ui-key/.test(r.text) && /href="\/tracker"/.test(r.text) && /href="\/mm-guide"/.test(r.text));
  r = await get("/desk.html");
  eq("route: /desk.html alias", [r.status, /AI Desk/.test(r.text)], [200, true]);
  ok("page: no template leaks (no ${ and no >undefined< in the HTML)", DESK_PAGE_HTML.indexOf("${") < 0 && !/>undefined</.test(DESK_PAGE_HTML));
  r = await get("/api/desk/state");
  eq("route: GET /api/desk/state empty -> ok, nulls, ai block", [r.status, r.body.ok, r.body.lastTap, r.body.lastLine, r.body.feed, r.body.taps, r.body.ai.mode, r.body.ai.cap, r.body.ai.callsToday, r.body.ai.capped, r.body.ai.quotaOut, r.body.ai.localModel], [200, true, null, null, [], 0, "auto", 400, 0, false, false, "local:qwen3.5-0.8b"]);
  r = await post(base, "/api/desk/tap", { k: "button" });
  eq("route: POST /api/desk/tap loopback (no key) -> 200 + label", [r.status, r.body.ok, r.body.label, typeof r.body.at], [200, true, "AI Desk button", "number"]);
  r = await post(base, "/api/desk/tap", { k: "page", page: "box" });
  eq("route: tap page box -> label Box Record", [r.status, r.body.label], [200, "Box Record"]);
  r = await post(base, "/api/desk/tap", { k: "nope" });
  eq("route: tap bad k -> 400", [r.status, r.body.ok, /k must be one of/.test(r.body.error || "")], [400, false, true]);
  r = await post(base, "/api/desk/tap", "not json");
  eq("route: tap bad JSON -> 400", r.status, 400);
  r = await fetch(base + "/api/desk/tap");
  eq("route: GET /api/desk/tap -> 405", r.status, 405);
  r = await post(base, "/api/desk/ask", { q: "What changed?" });
  eq("route: POST /api/desk/ask loopback -> 200 answer + engine + at", [r.status, r.body.ok, r.body.answer, r.body.engine, typeof r.body.at], [200, true, "Route answer: GBP/USD is 3 pips above the H1 box high.", "gemini", "number"]);
  ok("route: ask log line", logs.some((l) => /desk ask: "What changed\?" -> "Route answer: GBP\/USD is 3 pips above the H1 box high\." \(gemini\)/.test(l)));
  r = await post(base, "/api/desk/ask", { q: "" });
  eq("route: ask empty q -> 400", [r.status, r.body.ok], [400, false]);
  r = await post(base, "/api/desk/ask", { mode: "chart" });
  eq("route: ask chart mode -> 200", [r.status, r.body.ok, r.body.engine], [200, true, "gemini"]);
  r = await get("/api/desk/state");
  ok("route: state after taps + asks: last tap Box Record, last line = answer, feed 2, taps 2, calls 2", r.body.lastTap && r.body.lastTap.label === "Box Record" && r.body.lastLine && r.body.lastLine.kind === "ask" && r.body.lastLine.text === "Route answer: GBP/USD is 3 pips above the H1 box high." && r.body.feed.length === 2 && r.body.taps === 2 && r.body.ai.callsToday === 2);
  // build 2 routes: taps for the input tiles, attachments, /api/desk/live, 10 MB body limit
  r = await post(base, "/api/desk/tap", { k: "screen" });
  eq("route: tap screen -> label SCREEN", [r.status, r.body.label], [200, "SCREEN"]);
  r = await post(base, "/api/desk/tap", { k: "soon", tile: "gallery" });
  eq("route: old soon tap still accepted", [r.status, r.body.label], [200, "Soon: gallery"]);
  r = await post(base, "/api/desk/ask", { q: "Read this picture.", src: "camera", name: "photo.jpg", mime: "image/jpeg", data: Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]).toString("base64") });
  eq("route: ask with picture -> 200 gemini", [r.status, r.body.ok, r.body.engine, r.body.answer], [200, true, "gemini", "Route answer: GBP/USD is 3 pips above the H1 box high."]);
  ok("route: ask with picture log has [camera 6 B]", logs.some((l) => /desk ask: "Read this picture\.".*\[camera 6 B\]$/.test(l)));
  r = await post(base, "/api/desk/ask", { q: "Bad file.", mime: "application/zip", data: "AAAA" });
  eq("route: ask bad mime -> 400", [r.status, r.body.ok], [400, false]);
  const liveAudio = Buffer.alloc(640, 2).toString("base64");
  r = await post(base, "/api/desk/live", { audio: liveAudio, src: "live" });
  eq("route: POST /api/desk/live loopback -> 200 voice reply", [r.status, r.body.ok, r.body.answer, r.body.heard, r.body.engine, r.body.audioMime, Buffer.from(r.body.audio || "", "base64").length], [200, true, "Voice route answer for the desk.", "what changed?", "gemini-live", "audio/pcm;rate=24000", 960]);
  ok("route: live log line has gemini-live + audio size", logs.some((l) => /desk live: "what changed\?" -> "Voice route answer for the desk\." \(gemini-live\) \d+ ms \[audio 960 B\]$/.test(l)));
  r = await post(base, "/api/desk/live", { audio: "" });
  eq("route: live empty audio -> 400", [r.status, r.body.ok], [400, false]);
  r = await post(base, "/api/desk/live", { audio: Buffer.alloc(100, 1).toString("base64") });
  eq("route: live short audio -> 400", [r.status, r.body.ok], [400, false]);
  r = await post(base, "/api/desk/live", { audio: Buffer.alloc(DESK_LIVE_AUDIO_MAX + 1, 1).toString("base64") });
  eq("route: live audio over 6 MB -> 413", [r.status, r.body.ok], [413, false]);
  r = await get("/api/desk/live");
  eq("route: GET /api/desk/live -> 405", r.status, 405);
  const huge = JSON.stringify({ q: "x", pad: "a".repeat(10 * 1024 * 1024 + 50) });
  r = await post(base, "/api/desk/ask", huge);
  eq("route: body over 10 MB -> 413 JSON", [r.status, r.body && r.body.ok], [413, false]);
  r = await get("/api/desk/state");
  ok("route: state after build 2 routes: feed 4, calls 4, last line = voice answer", r.body.feed.length === 4 && r.body.ai.callsToday === 4 && r.body.lastLine && r.body.lastLine.text === "Voice route answer for the desk.");
  // non-loopback: needs x-ui-key
  const ip = lanIp();
  if (ip) {
    const lb = "http://" + ip + ":" + addr.port;
    r = await post(lb, "/api/desk/tap", { k: "button" });
    eq("route: non-loopback without key -> 403", [r.status, r.body.ok], [403, false]);
    r = await post(lb, "/api/desk/tap", { k: "button" }, { "x-ui-key": "wrong" });
    eq("route: non-loopback wrong key -> 403", r.status, 403);
    r = await post(lb, "/api/desk/tap", { k: "ask" }, { "x-ui-key": "ui-key-test" });
    eq("route: non-loopback + x-ui-key -> 200 label ASK", [r.status, r.body.label], [200, "ASK"]);
    r = await post(lb, "/api/desk/ask", { q: "From the tailnet?" });
    eq("route: non-loopback ask without key -> 403", r.status, 403);
    const before = fg.calls.length;
    r = await post(lb, "/api/desk/ask", { q: "From the tailnet?" }, { "x-ui-key": "ui-key-test" });
    eq("route: non-loopback ask + x-ui-key -> 200, one Gemini call", [r.status, r.body.ok, fg.calls.length - before], [200, true, 1]);
    r = await post(lb, "/api/desk/live", { audio: liveAudio });
    eq("route: non-loopback live without key -> 403", [r.status, r.body.ok], [403, false]);
    r = await post(lb, "/api/desk/live", { audio: liveAudio, pad: "a".repeat(300 * 1024) });
    eq("route: non-loopback live without key over 200 KB -> 413 (no 10 MB read)", [r.status, r.body.ok], [413, false]);
    r = await post(lb, "/api/desk/live", { audio: liveAudio, pad: "a".repeat(300 * 1024) }, { "x-ui-key": "ui-key-test" });
    eq("route: non-loopback live with key over 200 KB -> 200", [r.status, r.body.ok, r.body.engine], [200, true, "gemini-live"]);
    r = await post(lb, "/api/desk/live", { audio: liveAudio }, { "x-ui-key": "ui-key-test" });
    eq("route: non-loopback live + x-ui-key -> 200 voice reply", [r.status, r.body.ok, r.body.engine], [200, true, "gemini-live"]);
  } else {
    console.log("SKIP non-loopback route checks (no non-loopback IPv4 interface)");
  }
  // app.maybeDeskTick wrapper: seeds the desk on the first look
  r = await app.maybeDeskTick(Math.floor(Date.now() / 1000));
  ok("route: app.maybeDeskTick first look seeds (no change comment)", r.ok === true && r.skipped === true && r.reason === "seeded" && logs.some((l) => /desk tick: first look, seen now:/.test(l)));
  r = await app.maybeDeskTick(Math.floor(Date.now() / 1000));
  eq("route: app.maybeDeskTick again -> no change", [r.ok, r.reason], [true, "no change"]);
  await app.close();
}

fs.rmSync(TMP, { recursive: true, force: true });
if (failed) {
  console.log("FAILED: " + failed);
  process.exit(1);
}
console.log("all ai desk tests passed");
