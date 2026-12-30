// Local tests for the daily Asia bias report (no network, fake Gemini).
// Run: node alerts/asia-report-test.mjs
import {
  ASIA_REPORT_KEY,
  ASIA_PAGE_HTML,
  ASIA_DEFAULT_TZ,
  ASIA_DEFAULT_TIME,
  parseClock,
  localDayMinutes,
  asiaReportDue,
  analyseAsia,
  buildAsiaReport,
  buildAsiaBrief,
  parseGeminiJson,
  mergeAi,
  trimLocalSummary,
  ASIA_LOCAL_SUMMARY_MAX,
  sortRows,
  askGemini,
  runAsiaReport,
  ASIA_GRADE_KEY,
  isFxSymbol,
  anomalyMinPips,
  tradingDayUtc,
  isPartialAsia,
  asiaGradeDue,
  buildRowContext,
  gradeAsiaRow,
  gradeAsiaReport,
  notifyAsiaFailure,
} from "./asia_report.mjs";
import { alertTitle, alertBody } from "./termux-client.mjs";

let failed = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want)));
}
function ok(name, cond) {
  if (!cond) failed++;
  console.log((cond ? "PASS " : "FAIL ") + name);
}

const D0 = Date.UTC(2026, 11, 23) / 1000; // 2026-12-23 00:00 UTC
const DAY = 86400;
const B = 300;
const ASIA_END = 7 * 3600;

// ---------- time helpers ----------
{
  eq("clock: parse 03:30", parseClock("03:30"), 210);
  eq("clock: bad values -> null", [parseClock("24:00"), parseClock("3h"), parseClock(""), parseClock(null)], [null, null, null, null]);
  const t = Date.UTC(2026, 11, 23, 8, 30) / 1000; // 03:30 EST
  eq("local: 08:30 UTC = 03:30 America/New_York", localDayMinutes(t, "America/New_York"), { day: "2026-12-23", minutes: 210, hhmm: "03:30" });
  const s = Date.UTC(2026, 6, 15, 7, 30) / 1000; // summer: EDT = UTC-4
  eq("local: 07:30 UTC in July = 03:30 America/New_York (EDT)", localDayMinutes(s, "America/New_York").hhmm, "03:30");
  eq("local: default zone is America/New_York", ASIA_DEFAULT_TZ, "America/New_York");
  eq("local: UTC zone", localDayMinutes(Date.UTC(2026, 11, 23, 3, 30) / 1000, "UTC"), { day: "2026-12-23", minutes: 210, hhmm: "03:30" });
  const before = Date.UTC(2026, 11, 23, 8, 29) / 1000;
  eq("due: 03:29 local -> not due", asiaReportDue(before, { tz: "America/New_York", at: "03:30" }), false);
  eq("due: 03:30 local, no report today -> due", asiaReportDue(t, { tz: "America/New_York", at: "03:30", lastDay: "2026-12-22" }), true);
  eq("due: report already saved for this local day -> no", asiaReportDue(t, { tz: "America/New_York", at: "03:30", lastDay: "2026-12-23" }), false);
  eq("due: default time 03:30", ASIA_DEFAULT_TIME, "03:30");
  eq("due: custom time 04:00 at 03:30 -> not due", asiaReportDue(t, { tz: "America/New_York", at: "04:00" }), false);
}

// ---------- fixtures: today's 5-minute range ----------
function prefilled(H, L, mid, n = 84) {
  const m5 = [];
  for (let i = 0; i < n; i++) {
    const t = D0 + i * B;
    const h = i === 10 ? H : mid + 0.3 * (H - mid);
    const l = i === 30 ? L : mid - 0.3 * (mid - L);
    m5.push([t, mid, h, l, mid]);
  }
  return m5;
}
function post(t, o, h, l, c) {
  return [D0 + ASIA_END + t * B, o, h, l, c];
}
// GBPUSD (pip 0.0001): Asia 1.1000 / 1.0900 (100 pips). 07:05 sweeps +30 pips and
// closes above the high; 07:10 falls back to 1.0940 (below mid) -> full template.
const GBP_M5 = [
  ...prefilled(1.1, 1.09, 1.095),
  post(0, 1.095, 1.096, 1.094, 1.0955),
  post(1, 1.096, 1.103, 1.0955, 1.102),
  post(2, 1.102, 1.1025, 1.0935, 1.094),
];
// GBPJPY (pip 0.01): Asia 206.80 / 206.20 (60 pips). 07:00 sweeps only 5 pips and
// closes below mid -> partial (WATCH).
const JPY_M5 = [...prefilled(206.8, 206.2, 206.5), post(0, 206.55, 206.85, 206.45, 206.45)];
// DAX (pip 1): no sweep, last close inside below mid -> range, score 4.
const DAX_M5 = [...prefilled(26100, 26000, 26050), post(0, 26050, 26060, 26010, 26020)];
// NSDQ (pip 1): close above the Asia high -> breakout, score 3.
const NSDQ_M5 = [...prefilled(27600, 27400, 27500), post(0, 27500, 27660, 27490, 27650)];
// BTCUSD (pip 1): low swept 40 pips below the Asia low and reclaimed -> buy mirror.
const BTC_M5 = [...prefilled(48000, 47000, 47500), post(0, 47400, 47450, 46960, 47100)];

const NOW = D0 + ASIA_END + 20 * 60; // 07:20 UTC = 02:20 America/New_York
const chart = (e8, pip, prec, m5, day = "2026-12-23") => ({ e8, name: e8, pip, prec, day, m5, asiaH: null, asiaL: null, closed: true, updatedAt: NOW });
const state = {
  selected: ["GBPUSD", "GBPJPY", "DAX", "NSDQ", "BTCUSD"],
  alerts: [],
  charts: {
    symbols: {
      GBPUSD: chart("GBPUSD", 0.0001, 5, GBP_M5),
      GBPJPY: chart("GBPJPY", 0.01, 3, JPY_M5),
      DAX: chart("DAX", 1, 2, DAX_M5),
      NSDQ: chart("NSDQ", 1, 2, NSDQ_M5),
      BTCUSD: chart("BTCUSD", 1, 2, BTC_M5),
    },
  },
};

// ---------- analyseAsia ----------
{
  const g = analyseAsia(state.charts.symbols.GBPUSD, NOW);
  eq("GBPUSD: range, sweep, anomaly, position", [g.asiaHigh, g.asiaLow, g.asiaMid, g.rangePips, g.last, g.lastEt, g.sweepHighPips, g.anomaly25High, g.returnBars, g.sweepLowPips, g.posPct], [1.1, 1.09, 1.095, 100, 1.094, "02:10", 30, true, 1, 0, 40]);
  eq("GBPUSD: checks all match -> score 10", [g.checks.filter((c) => c.ok).map((c) => c.k), g.ruleScore], [["sweep_high", "anomaly_25", "quick_return", "back_inside", "below_mid", "below_high", "above_low"], 10]);
  eq("GBPUSD: rule guess SELL TYP1", [g.ruleBias, g.ruleStructure], ["SELL", "TYP1"]);
  ok("GBPUSD: rule note mentions the return", /back to the high in 1 bar/.test(g.ruleNote));

  const j = analyseAsia(state.charts.symbols.GBPJPY, NOW);
  eq("GBPJPY: 5-pip sweep is no 25-pip anomaly -> score 6 WATCH trap", [j.sweepHighPips, j.anomaly25High, j.ruleScore, j.ruleBias, j.ruleStructure], [5, false, 6, "WATCH", "trap"]);

  const d = analyseAsia(state.charts.symbols.DAX, NOW);
  eq("DAX: no sweep -> range, score 4, NEUTRAL", [d.sweepHighPips, d.ruleScore, d.ruleBias, d.ruleStructure], [0, 4, "NEUTRAL", "range"]);

  const n = analyseAsia(state.charts.symbols.NSDQ, NOW);
  eq("NSDQ: close above the Asia high -> breakout, score 3", [n.sweepHighPips, n.anomaly25High, n.ruleScore, n.ruleBias, n.ruleStructure], [60, false, 3, "NEUTRAL", "breakout"]);

  const b = analyseAsia(state.charts.symbols.BTCUSD, NOW);
  eq("BTCUSD: 40-pip sweep below a 1,000-pip range is under the 250-pip scaled threshold -> no mirror flag", [b.anomMinPips, b.anomaly25Low, b.anomaly25High, b.sweepLowPips, b.ruleScore], [250, false, false, 40, 4]);
  const btcHit = [...prefilled(48000, 47000, 47500), post(0, 47400, 47450, 46740, 46900), post(1, 46900, 47050, 46850, 47050)];
  const bs = analyseAsia({ ...state.charts.symbols.BTCUSD, m5: btcHit }, NOW);
  eq("BTCUSD scaled: 260-pip sweep below the low then reclaim -> anomaly25Low true", [bs.anomMinPips, bs.sweepLowPips, bs.anomaly25Low], [250, 260, true]);
  eq("thresholds used: GBPUSD FX 25, NSDQ 50 (25 % of 200), DAX 25 (25 % of 100)", [g.anomMinPips, n.anomMinPips, d.anomMinPips, n.anomScaled, g.anomScaled], [25, 50, 25, true, false]);

  // Forming bucket is not used; a chart from another day is skipped.
  const forming = [...JPY_M5, post(4, 206.4, 207.5, 206.3, 206.35)]; // 07:20 bucket still open at NOW (07:20 UTC)
  eq("forming bucket left out (last close still 206.45)", analyseAsia({ ...state.charts.symbols.GBPJPY, m5: forming }, NOW).last, 206.45);
  eq("old chart day -> null", analyseAsia({ ...state.charts.symbols.GBPUSD, day: "2026-12-22" }, NOW), null);
  eq("no Asia bars -> null", analyseAsia({ ...state.charts.symbols.GBPUSD, m5: [post(0, 1.095, 1.096, 1.094, 1.095)] }, NOW), null);
  eq("full row: not partial, 84 expected bars, coverage 1", [g.partial, g.expectedBars, g.coverage, g.missingBars], [false, 84, 1, 0]);
  const thin = [...prefilled(1.1, 1.09, 1.095).slice(0, 40), ...GBP_M5.slice(84)];
  const p = analyseAsia({ ...state.charts.symbols.GBPUSD, m5: thin }, NOW);
  eq("partial row: 40 of 84 Asia bars -> partial, score 0, NEUTRAL other", [p.partial, p.asiaBars, p.expectedBars, p.missingBars, p.coverage, p.ruleScore, p.ruleBias, p.ruleStructure, /Partial Asia data/.test(p.ruleSetup), /left out of the score/.test(p.ruleNote)], [true, 40, 84, 44, 0.48, 0, "NEUTRAL", "other", true, true]);
}

// ---------- scaled threshold (#3), trading day, partial helper (#4a) ----------
{
  eq("fx: GBP pairs yes; BTCUSD, XAUUSD, DAX, WTI no", [isFxSymbol("GBPUSD"), isFxSymbol("GBPJPY"), isFxSymbol("GBPAUD"), isFxSymbol("BTCUSD"), isFxSymbol("XAUUSD"), isFxSymbol("DAX"), isFxSymbol("WTI")], [true, true, true, false, false, false, false]);
  eq("threshold: FX = 25 pips", [anomalyMinPips("GBPUSD", 42), anomalyMinPips("GBPJPY", 58.9)], [25, 25]);
  eq("threshold: non-FX = 25 % of the range (no 25-pip floor: WTI 1-pip range -> 0.3; no range -> 0.25 floor)", [anomalyMinPips("NSDQ", 325.8), anomalyMinPips("BTCUSD", 1473.8), anomalyMinPips("WTI", 1), anomalyMinPips("DAX", 0)], [81.5, 368.5, 0.3, 0.25]);
  eq("trading day: Mon 21 / Tue 22 yes; Sat 26 / Sun 27 no", [tradingDayUtc(Date.UTC(2026, 11, 21, 9, 30) / 1000), tradingDayUtc(Date.UTC(2026, 11, 22, 9, 30) / 1000), tradingDayUtc(Date.UTC(2026, 11, 26, 9, 30) / 1000), tradingDayUtc(Date.UTC(2026, 11, 27, 9, 30) / 1000)], [true, true, false, false]);
  eq("partial: 84/84 no, 67/84 yes (under 80 %), 68/84 no", [isPartialAsia(84, 84), isPartialAsia(67, 84), isPartialAsia(68, 84)], [false, true, false]);
  eq("partial: early window 12/12 no, 9/12 yes", [isPartialAsia(12, 12), isPartialAsia(9, 12)], [false, true]);
}

// ---------- buildAsiaReport ----------
{
  const rep = buildAsiaReport(state, NOW, { tz: "America/New_York", at: "03:30" });
  eq("report: day / dayUtc / localTime / tz / at", [rep.day, rep.dayUtc, rep.localTime, rep.tz, rep.at], ["2026-12-23", "2026-12-23", "02:20", "America/New_York", "03:30"]);
  eq("report: rows sorted by rule score, ties by symbol", rep.rows.map((r) => [r.sym, r.ruleScore]), [["GBPUSD", 10], ["GBPJPY", 6], ["BTCUSD", 4], ["DAX", 4], ["NSDQ", 3]]);
  eq("report: rule values copied to score/bias/structure/source", [rep.rows[0].score, rep.rows[0].bias, rep.rows[0].structure, rep.rows[0].source], [10, "SELL", "TYP1", "rule"]);
  eq("report: rule summary", rep.summary, "1 of 5 pairs match the sell-bias template, 1 on watch. Top: GBPUSD 10/10 TYP1.");
  eq("report: ai not called yet", rep.ai.ok, false);
  const brief = buildAsiaBrief(rep);
  ok("brief: has date, window, 25 pips, symbols and anomaly flag", brief.includes("2026-12-23") && brief.includes("00:00-07:00 UTC") && brief.includes("25 pips") && brief.includes('"sym":"GBPUSD"') && brief.includes('"anomaly25High":true'));
  ok("brief: anomMinPips, partial flag and ctx in every row", brief.includes('"anomMinPips":25') && brief.includes('"partial":false') && brief.includes('"ctx":{'));

  // Partial pair: last, score 0, noted in the summary, skipped by the AI.
  const stPart = JSON.parse(JSON.stringify(state));
  stPart.selected.push("GBPCHF");
  stPart.charts.symbols.GBPCHF = chart("GBPCHF", 0.0001, 5, [...prefilled(1.105, 1.095, 1.1).slice(0, 30), post(0, 1.1, 1.102, 1.098, 1.099)]);
  const rp = buildAsiaReport(stPart, NOW, {});
  eq("report partial: 5 scored + 1 partial last, summary + partialCount", [rp.rows.length, rp.rows[0].sym, rp.rows[5].sym, rp.rows[5].partial, rp.rows[5].score, /1 pair left out \(partial Asia data\)\.$/.test(rp.summary)], [6, "GBPUSD", "GBPCHF", true, 0, true]);
  const merged = mergeAi(rp, { symbols: [{ sym: "GBPCHF", score: 10, bias: "SELL", structure: "TYP1", setup: "x", note: "y" }, { sym: "GBPUSD", score: 9, bias: "SELL" }] });
  eq("merge: partial row is skipped by AI", [merged, rp.rows[5].source, rp.rows[5].score, rp.rows[5].bias], [1, "rule", 0, "NEUTRAL"]);
}

// ---------- AI brief context (#7) ----------
{
  const stX = { symbols: { GBPUSD: { levelHigh: 1.105, levelLow: 1.085 } } };
  const trk = { adrPips: 80, dayOpen: 1.0955, cycle: { dir: "DOWN", peakLabel: "PFH", phaseLabel: "LEVEL_2" } };
  const row = buildAsiaReport(state, NOW, {}).rows.find((r) => r.sym === "GBPUSD");
  const bars = [];
  for (let i = 0; i < 27; i++) bars.push({ t: D0 + i * B, o: 1.1, h: 1.1, l: 1.09, c: i === 26 || i === 2 ? 1.094 : i === 14 ? 1.09 : 1.096 });
  const ctx = buildRowContext(stX, state.charts.symbols.GBPUSD, row, trk, bars);
  eq("ctx: week levels + position", [ctx.weekHigh, ctx.weekLow, ctx.weekPos, ctx.toWeekHighPips, ctx.toWeekLowPips], [1.105, 1.085, "inside, lower half", 110, 90]);
  eq("ctx: tracker ADR + cycle", [ctx.adrPips, ctx.dayOpen, ctx.cycleDir, ctx.cycleLabel, ctx.cyclePhase], [80, 1.0955, "DOWN", "PFH", "LEVEL_2"]);
  eq("ctx: h1/h2 pips + trend", [ctx.h1Pips, ctx.h2Pips, ctx.chgFromOpenPips, ctx.trend], [40, 0, -60, "mixed"]);
  eq("ctx: day range in ADR %", ctx.adrUsedPct, 125);
  eq("ctx: defaults when no data", JSON.stringify(buildRowContext({}, null, row, null, [])), JSON.stringify({ weekHigh: null, weekLow: null, weekPos: null, toWeekHighPips: null, toWeekLowPips: null, adrPips: null, adrUsedPct: null, dayOpen: null, chgFromOpenPips: null, cycleDir: null, cycleLabel: null, cyclePhase: null, h1Pips: null, h2Pips: null, trend: null }));
}

// ---------- Gemini JSON parsing + merge ----------
{
  eq("json: plain object", parseGeminiJson('{"summary":"x"}'), { summary: "x" });
  eq("json: fenced block", parseGeminiJson("```json\n{\"a\":1}\n```"), { a: 1 });
  eq("json: text around the object", parseGeminiJson("Here: {\"a\":2} thanks"), { a: 2 });
  eq("json: not json -> null", parseGeminiJson("no json here"), null);
  const rep = buildAsiaReport(state, NOW, {});
  const n = mergeAi(rep, {
    summary: "AI: one clean sell trap.",
    symbols: [
      { sym: "GBPUSD", score: 9, bias: "SELL", structure: "TYP1", setup: "sweep high and sell", note: "Clean 30-pip sweep and return." },
      { sym: "nsdq", score: 99, bias: "weird", structure: "breakout" },
      { sym: "NOPE", score: 5, bias: "SELL", structure: "TYP1" },
    ],
  });
  eq("merge: 2 of 3 known symbols updated", n, 2);
  const g = rep.rows.find((r) => r.sym === "GBPUSD");
  eq("merge: AI score/bias/structure/setup/note/source", [g.score, g.bias, g.structure, g.setup, g.note, g.source], [9, "SELL", "TYP1", "sweep high and sell", "Clean 30-pip sweep and return.", "ai"]);
  const d = rep.rows.find((r) => r.sym === "NSDQ");
  eq("merge: score clamped to 10, bad bias kept as rule, lowercase sym matched", [d.score, d.bias, d.structure, d.source], [10, "NEUTRAL", "breakout", "ai"]);
  eq("merge: summary replaced", rep.summary, "AI: one clean sell trap.");
  eq("merge: unknown symbol ignored", rep.rows.find((r) => r.sym === "NOPE"), undefined);
  eq("merge: bad input -> 0", mergeAi(rep, null), 0);
  eq("sortRows: by score then symbol", (() => { sortRows(rep.rows); return rep.rows.map((r) => r.sym); })(), ["NSDQ", "GBPUSD", "GBPJPY", "BTCUSD", "DAX"]);
}

// ---------- runAsiaReport ----------
function memKV(init) {
  const data = { ...(init || {}) };
  return {
    async get(k, type) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) return null;
      const v = data[k];
      if (type === "json") {
        try {
          return JSON.parse(v);
        } catch (_) {
          return null;
        }
      }
      return String(v);
    },
    async put(k, v) {
      data[k] = String(v);
    },
    _data: data,
  };
}
function makeFetch(mode) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    if (mode === "error") return { ok: false, status: 503, text: async () => "busy" };
    if (mode === "garbage") {
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "not json at all" }] } }] }) };
    }
    const reply = {
      summary: "AI: one clean sell trap.",
      symbols: [
        { sym: "GBPUSD", score: 9, bias: "SELL", structure: "TYP1", setup: "sweep high and sell", note: "Clean 30-pip sweep and return." },
        { sym: "NSDQ", score: 99, bias: "weird", structure: "breakout" },
      ],
    };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(reply) + "\n```" }] } }] }) };
  };
  fn.calls = calls;
  return fn;
}

{
  // 1) AI review ok.
  const kv = memKV({ state: JSON.stringify(state) });
  const fetchImpl = makeFetch("ok");
  const pushes = [];
  const env = { ALERTS: kv, NTFY_TOPIC: "topic-test", GEMINI_API_KEY: "test-key" };
  const r = await runAsiaReport(env, NOW, { tz: "America/New_York", at: "03:30", fetchImpl, sendPush: async (e, a) => { pushes.push(a); return { ok: true }; } });
  eq("run: ok, AI used, saved", [r.ok, r.report.ai.ok, r.report.model, r.report.pushed], [true, true, "gemini-3.5-flash-lite", true]);
  eq("run: Gemini request (url, key, system, brief)", [fetchImpl.calls.length, /models\/gemini-3\.5-flash-lite:generateContent$/.test(fetchImpl.calls[0].url), fetchImpl.calls[0].headers["x-goog-api-key"], fetchImpl.calls[0].body.system_instruction.parts[0].text.includes("SELL-BIAS TEMPLATE"), fetchImpl.calls[0].body.contents[0].parts[0].text.includes("GBPUSD")], [1, true, "test-key", true, true]);
  eq("run: AI values applied, sorted by AI score (NSDQ clamped to 10)", r.report.rows.map((x) => [x.sym, x.score, x.source]).slice(0, 3), [["NSDQ", 10, "ai"], ["GBPUSD", 9, "ai"], ["GBPJPY", 6, "rule"]]);
  eq("run: one report push with the summary", pushes.map((p) => [p.type, p.title, p.body]), [["asia", "BTMMHACK · Asia bias report", "AI: one clean sell trap."]]);
  const stA = JSON.parse(kv._data.state);
  eq("run: report recorded in the alert list (Termux client path)", [stA.alerts.length, stA.alerts[0].type, stA.alerts[0].title, stA.alerts[0].body, stA.alerts[0].pushed, stA.alerts[0].muted === true], [1, "asia", "BTMMHACK · Asia bias report", "AI: one clean sell trap.", true, false]);
  eq("run: termux client text for the report alert", [alertTitle(stA.alerts[0]), alertBody(stA.alerts[0])], ["BTMMHACK · Asia bias report", "AI: one clean sell trap."]);
  const saved = JSON.parse(kv._data[ASIA_REPORT_KEY]);
  eq("run: saved in KV asia_report + history", [saved.day, saved.pushed, saved.history.length, saved.history[0].top[0].sym, saved.history[0].ai], ["2026-12-23", true, 1, "NSDQ", true]);
  eq("run: manual run (no markDone) leaves the day open for the 03:30 run", kv._data.asia_report_done, undefined);

  // 2) Next day: history grows, newest first.
  const st2 = JSON.parse(JSON.stringify(state));
  const D1 = D0 + DAY;
  st2.selected = ["GBPUSD"];
  st2.charts.symbols = { GBPUSD: chart("GBPUSD", 0.0001, 5, GBP_M5.map((b) => [b[0] + DAY, b[1], b[2], b[3], b[4]]), "2026-12-24") };
  await kv.put("state", JSON.stringify(st2));
  const r2 = await runAsiaReport({ ALERTS: kv, NTFY_TOPIC: "t", GEMINI_API_KEY: "k" }, NOW + DAY, { tz: "America/New_York", at: "03:30", fetchImpl: makeFetch("ok"), sendPush: async () => ({ ok: true }) });
  eq("run: next day appends history (newest first)", [r2.ok, r2.report.rows.length, r2.report.history.map((h) => h.day)], [true, 1, ["2026-12-24", "2026-12-23"]]);
  eq("run: day 2 last close shifts by one day", r2.report.rows[0].lastEt, "02:10");

  // 3) No key -> rule fallback, still saved and summarised.
  const kv3 = memKV({ state: JSON.stringify(state) });
  const pushes3 = [];
  const r3 = await runAsiaReport({ ALERTS: kv3, NTFY_TOPIC: "t" }, NOW, { tz: "America/New_York", at: "03:30", sendPush: async (e, a) => { pushes3.push(a); return { ok: true }; } });
  eq("run no key: rule fallback", [r3.ok, r3.report.ai.ok, r3.report.ai.err, r3.report.rows[0].source], [true, false, "GEMINI_API_KEY is not set", "rule"]);
  eq("run no key: rule summary pushed", [pushes3.length, pushes3[0].body], [1, "1 of 5 pairs match the sell-bias template, 1 on watch. Top: GBPUSD 10/10 TYP1."]);

  // 4) Alerts OFF: report made, no push.
  const kv4 = memKV({ state: JSON.stringify(state), alerts_off: JSON.stringify({ off: true, at: 5 }) });
  let pushedOff = 0;
  const r4 = await runAsiaReport({ ALERTS: kv4, NTFY_TOPIC: "t" }, NOW, { sendPush: async () => { pushedOff++; return { ok: true }; } });
  const st4 = JSON.parse(kv4._data.state);
  eq("run alerts OFF: saved, not pushed, alert muted", [r4.ok, r4.report.pushed, pushedOff, st4.alerts[0].muted, st4.alerts[0].pushed], [true, false, 0, true, false]);

  // 5) Gemini HTTP error -> rule fallback with the error kept (no retry wait in tests).
  const kv5 = memKV({ state: JSON.stringify(state) });
  const fetch503 = makeFetch("error");
  const r5 = await runAsiaReport({ ALERTS: kv5, NTFY_TOPIC: "t", GEMINI_API_KEY: "k" }, NOW, { fetchImpl: fetch503, retryMs: 0, sendPush: async () => ({ ok: true }) });
  ok("run Gemini 503: rule fallback, error saved", r5.ok && r5.report.ai.ok === false && /Gemini HTTP 503/.test(r5.report.ai.err) && r5.report.rows[0].source === "rule");

  // 5b) A busy 503 is retried: second try succeeds.
  let n503 = 0;
  const flaky = async () => {
    n503++;
    if (n503 === 1) return { ok: false, status: 503, text: async () => "busy" };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }) };
  };
  eq("askGemini: one 503 retry succeeds", [await askGemini("k", "m", "brief", flaky, 1000, 1), n503], ['{"a":1}', 2]);
  let n400 = 0;
  const bad = async () => {
    n400++;
    return { ok: false, status: 400, text: async () => "bad key" };
  };
  let err400 = "";
  try {
    await askGemini("k", "m", "brief", bad, 1000, 1);
  } catch (e) {
    err400 = String(e.message || e);
  }
  eq("askGemini: 400 is not retried", [n400, /Gemini HTTP 400/.test(err400)], [1, true]);

  // 6) Gemini garbage -> rule fallback.
  const kv6 = memKV({ state: JSON.stringify(state) });
  const r6 = await runAsiaReport({ ALERTS: kv6, NTFY_TOPIC: "t", GEMINI_API_KEY: "k" }, NOW, { fetchImpl: makeFetch("garbage"), sendPush: async () => ({ ok: true }) });
  eq("run Gemini garbage: rule fallback + message", [r6.ok, r6.report.ai.ok, r6.report.ai.err], [true, false, "Gemini reply was not usable JSON"]);

  // 7) No data today -> error, nothing saved.
  const kv7 = memKV({ state: JSON.stringify({ selected: ["GBPUSD"], charts: { symbols: { GBPUSD: { ...chart("GBPUSD", 0.0001, 5, GBP_M5), day: "2026-12-22" } } } }) });
  const r7 = await runAsiaReport({ ALERTS: kv7, NTFY_TOPIC: "t" }, NOW, {});
  eq("run no data: ok false, not saved", [r7.ok, /no closed Asia/.test(r7.err), kv7._data[ASIA_REPORT_KEY]], [false, true, undefined]);

  // 8) Scheduled run marks the local day done; a same-day manual report is replaced.
  const kv8 = memKV({ state: JSON.stringify(state) });
  const r8a = await runAsiaReport({ ALERTS: kv8, NTFY_TOPIC: "t" }, NOW, { markDone: true, sendPush: async () => ({ ok: true }) });
  const r8b = await runAsiaReport({ ALERTS: kv8, NTFY_TOPIC: "t" }, NOW + 60, { markDone: true, sendPush: async () => ({ ok: true }) });
  eq("run scheduled: day marked done", [r8a.ok, JSON.parse(kv8._data.asia_report_done).day], [true, "2026-12-23"]);
  eq("run scheduled: same-day history replaced, not duplicated", [r8b.ok, r8b.report.history.length, r8b.report.history[0].day], [true, 1, "2026-12-23"]);

  // 9) Push only on a signal (#6): NEUTRAL day -> report saved, no push, no alert record.
  const calmState = JSON.parse(JSON.stringify(state));
  calmState.selected = ["DAX"];
  calmState.charts.symbols = { DAX: state.charts.symbols.DAX };
  const kv9 = memKV({ state: JSON.stringify(calmState) });
  let p9 = 0;
  const r9 = await runAsiaReport({ ALERTS: kv9, NTFY_TOPIC: "t" }, NOW, { sendPush: async () => { p9++; return { ok: true }; } });
  eq("run signal mode, no SELL/WATCH: saved, not pushed, no alert record", [r9.ok, r9.report.pushed, r9.report.signal, r9.report.pushMode, r9.report.pushSkipped, p9, JSON.parse(kv9._data.state).alerts.length, JSON.parse(kv9._data[ASIA_REPORT_KEY]).day], [true, false, false, "signal", "no signal", 0, 0, "2026-12-23"]);
  // 10) BTMM_ASIA_PUSH=always -> push every day.
  const kv10 = memKV({ state: JSON.stringify(calmState) });
  let p10 = 0;
  const r10 = await runAsiaReport({ ALERTS: kv10, NTFY_TOPIC: "t", BTMM_ASIA_PUSH: "always" }, NOW, { sendPush: async () => { p10++; return { ok: true }; } });
  eq("run push mode always: NEUTRAL day still pushed", [r10.ok, r10.report.pushMode, r10.report.signal, r10.report.pushed, p10, JSON.parse(kv10._data.state).alerts.length], [true, "always", false, true, 1, 1]);
}

// ---------- end-of-day grade (#2) ----------
{
  const T15 = Date.UTC(2026, 11, 23, 20, 0) / 1000; // 15:00 EST
  eq("grade clock: 14:59 local -> not due; 15:00 local -> due; done -> no", [asiaGradeDue(Date.UTC(2026, 11, 23, 19, 59) / 1000, { tz: "America/New_York", at: "15:00" }), asiaGradeDue(T15, { tz: "America/New_York", at: "15:00" }), asiaGradeDue(T15, { tz: "America/New_York", at: "15:00", lastDay: "2026-12-23" })], [false, true, false]);
  const rowG = buildAsiaReport(state, NOW, {}).rows.find((r) => r.sym === "GBPUSD");
  // Report built at NOW (07:20). After it: 07:25 high 1.1005 (Asia high first), 07:30 low 1.0895 (Asia low).
  const gHighFirst = [...GBP_M5, post(5, 1.094, 1.1005, 1.0935, 1.1), post(6, 1.1, 1.1, 1.0895, 1.095)];
  const g1 = gradeAsiaRow(rowG, chart("GBPUSD", 0.0001, 5, gHighFirst), NOW, NOW + 15 * 60);
  eq("grade row: Asia high first -> sell call not worked, reversal_down", [g1.worked, g1.firstTouch, g1.hitLow, g1.hitHigh, g1.structureSeen, g1.structure], [false, "high", true, true, "reversal_down", "TYP1"]);
  eq("grade row: day high/low/last, bars after the report, day range, close position", [g1.dayHigh, g1.dayLow, g1.dayLast, g1.dayLastEt, g1.bars, g1.dayRangePips, g1.dayPos], [1.103, 1.0895, 1.095, "02:30", 2, 135, "above mid"]);
  // Low first, then a close above the Asia high -> call worked, structure breakout.
  const gLowFirst = [...GBP_M5, post(5, 1.094, 1.0945, 1.0895, 1.09), post(6, 1.09, 1.101, 1.0895, 1.1005)];
  const g2 = gradeAsiaRow(rowG, chart("GBPUSD", 0.0001, 5, gLowFirst), NOW, NOW + 15 * 60);
  eq("grade row: Asia low first -> sell call worked; close above the high -> breakout", [g2.worked, g2.firstTouch, g2.structureSeen, g2.dayPos], [true, "low", "breakout", "above high"]);
  const g3 = gradeAsiaRow({ ...rowG, bias: "NEUTRAL" }, chart("GBPUSD", 0.0001, 5, gHighFirst), NOW, NOW + 15 * 60);
  eq("grade row: NEUTRAL call has worked null", g3.worked, null);
  eq("grade row: no closed bars after the report yet -> null", gradeAsiaRow(rowG, chart("GBPUSD", 0.0001, 5, gHighFirst), NOW, NOW + 60), null);

  // Full report grade: GBPUSD (SELL, failed) + GBPJPY (WATCH, low first -> worked).
  const repG = buildAsiaReport(state, NOW, {});
  repG.history = [{ day: repG.day, dayUtc: repG.dayUtc, builtAt: NOW, ai: false, signal: true, summary: repG.summary, top: [] }];
  const stG = JSON.parse(JSON.stringify(state));
  stG.charts.symbols.GBPUSD = chart("GBPUSD", 0.0001, 5, gHighFirst);
  stG.charts.symbols.GBPJPY = chart("GBPJPY", 0.01, 3, [...JPY_M5, post(5, 206.45, 206.5, 206.1, 206.15)]);
  const kvG = memKV({ state: JSON.stringify(stG), [ASIA_REPORT_KEY]: JSON.stringify(repG) });
  const gr = await gradeAsiaReport({ ALERTS: kvG }, NOW + 15 * 60, { tz: "America/New_York", at: "15:00", markDone: true });
  eq("grade report: saved, 1 of 2 sell-side calls worked (SELL 0/1, WATCH 1/1)", [gr.ok, gr.report.grade.calls, gr.report.grade.worked, gr.report.grade.sell, gr.report.grade.sellWorked, gr.report.grade.watch, gr.report.grade.watchWorked, gr.report.grade.rows.map((x) => [x.sym, x.worked])], [true, 2, 1, 1, 0, 1, 1, [["GBPUSD", false], ["GBPJPY", true]]]);
  const savedG = JSON.parse(kvG._data[ASIA_REPORT_KEY]);
  eq("grade report: history line updated + grade done key", [savedG.history[0].grade.calls, savedG.history[0].grade.worked, JSON.parse(kvG._data[ASIA_GRADE_KEY]).day], [2, 1, "2026-12-23"]);
  const gr2 = await gradeAsiaReport({ ALERTS: kvG }, NOW + 20 * 60, { tz: "America/New_York", at: "15:00", markDone: true });
  eq("grade report: second call -> already graded, no change", [gr2.ok, gr2.skipped, gr2.reason], [true, true, "already graded"]);

  // Next day's report + brief carry the scorecard of the graded day.
  const stNext = JSON.parse(JSON.stringify(state));
  const D1 = D0 + DAY;
  stNext.selected = ["GBPUSD"];
  stNext.charts.symbols = { GBPUSD: chart("GBPUSD", 0.0001, 5, GBP_M5.map((b) => [b[0] + DAY, b[1], b[2], b[3], b[4]]), "2026-12-24") };
  await kvG.put("state", JSON.stringify(stNext));
  const rNext = await runAsiaReport({ ALERTS: kvG, NTFY_TOPIC: "t" }, NOW + DAY, { tz: "America/New_York", at: "03:30", sendPush: async () => ({ ok: true }) });
  const sc = rNext.ok ? rNext.report.scorecard : [];
  ok("scorecard: next day report + history + brief carry the graded day", rNext.ok && sc.length === 1 && sc[0].day === "2026-12-23" && sc[0].worked === 1 && sc[0].calls === 2 && rNext.report.history.length === 2 && rNext.report.history[1].grade.calls === 2 && buildAsiaBrief(rNext.report).includes("Recent scorecard (past graded days, sell-side calls that reached the Asia low before the Asia high): 2026-12-23 1/2"));
}

// ---------- failure push (#4b) ----------
{
  const kvF = memKV({ state: JSON.stringify({ alerts: [] }) });
  const pushesF = [];
  const aF = await notifyAsiaFailure({ ALERTS: kvF, NTFY_TOPIC: "t" }, NOW, { day: "2026-12-23", hhmm: "10:00" }, "America/New_York", "no closed Asia 5-minute bars for today", async (e, a) => { pushesF.push(a); return { ok: true }; });
  eq("failure push: title, body, pushed, alert list record", [aF.title, /No Asia bias report today yet \(10:00 ET\)/.test(aF.body), aF.pushed, pushesF.length, JSON.parse(kvF._data.state).alerts[0].id, JSON.parse(kvF._data.state).alerts[0].pushed], ["BTMMHACK · Asia report FAILED", true, true, 1, "asia-fail-2026-12-23", true]);
  const kvF2 = memKV({ state: JSON.stringify({ alerts: [] }), alerts_off: JSON.stringify({ off: true, at: 1 }) });
  let pushedF2 = 0;
  const aF2 = await notifyAsiaFailure({ ALERTS: kvF2, NTFY_TOPIC: "t" }, NOW, { day: "2026-12-23", hhmm: "10:00" }, "America/New_York", "boom", async () => { pushedF2++; return { ok: true }; });
  eq("failure push: alerts OFF -> muted, no push", [aF2.muted, aF2.pushed, pushedF2, JSON.parse(kvF2._data.state).alerts[0].muted], [true, false, 0, true]);
}

// ---------- local backup fallback (Gemini quota out) ----------
function makeLocalFetch(answer, mode) {
  const calls = [];
  const fn = async (url, init) => {
    const u = String(url);
    const method = (init && init.method) || "GET";
    calls.push({ url: u, method, body: init && init.body ? JSON.parse(init.body) : null });
    if (u.endsWith("/health")) return { ok: true, status: 200, json: async () => ({ status: "ok" }) };
    if (mode === "error") return { ok: false, status: 500, text: async () => "model crashed" };
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: typeof answer === "string" ? answer : JSON.stringify(answer) }, finish_reason: "stop" }], usage: { prompt_tokens: 1311, completion_tokens: 90 } }) };
  };
  fn.calls = calls;
  return fn;
}
function makeQuotaFetch() {
  const calls = [];
  const fn = async (url) => {
    calls.push({ url: String(url) });
    return { ok: false, status: 429, text: async () => '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}' };
  };
  fn.calls = calls;
  return fn;
}
const localAsiaAnswer = {
  summary: "AI (local): GBPUSD swept the Asia high.",
  symbols: [{ sym: "GBPUSD", score: 8, bias: "SELL", structure: "TYP1", setup: "sweep high and sell", note: "Sweep above the Asia high, back inside." }],
};
{
  // 1) Gemini 429 quota -> one local call -> AI values applied, model local:qwen3.5-0.8b
  const kvL = memKV({ state: JSON.stringify(state) });
  const qf = makeQuotaFetch();
  const lfRaw = makeLocalFetch(localAsiaAnswer);
  const lfState = { up: false };
  const lf = async (url, init) => (String(url).endsWith("/health") ? (lfState.up ? { ok: true, status: 200, json: async () => ({ status: "ok" }) } : { ok: false, status: 503, json: async () => ({ status: "loading" }) }) : lfRaw(url, init));
  lf.calls = lfRaw.calls;
  let started = 0;
  let stopped = 0;
  const localOpts = { base: "http://127.0.0.1:8089", fetchImpl: lf, memAvailable: () => 2000, startServer: async () => { started++; lfState.up = true; }, stopServer: async () => { stopped++; lfState.up = false; } };
  const r = await runAsiaReport({ ALERTS: kvL, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { tz: "America/New_York", at: "03:30", fetchImpl: qf, retryMs: 0, localOpts, sendPush: async () => ({ ok: true }) });
  eq("local fallback: Gemini 429 quota -> local model used, model local:qwen3.5-0.8b", [r.ok, r.report.ai.ok, r.report.ai.model, r.report.model, r.report.ai.geminiErr && /Gemini HTTP 429/.test(r.report.ai.geminiErr), started, stopped], [true, true, "local:qwen3.5-0.8b", "local:qwen3.5-0.8b", true, 1, 1]);
  const rowG = r.report.rows.find((x) => x.sym === "GBPUSD");
  eq("local fallback: AI values + summary applied", [rowG.score, rowG.bias, rowG.structure, rowG.source, r.report.summary], [8, "SELL", "TYP1", "ai", "AI (local): GBPUSD swept the Asia high."]);
  const lp = lf.calls.find((c) => c.method === "POST");
  ok("local fallback: same brief and system prompt, grammar schema for the rows", lp.url === "http://127.0.0.1:8089/v1/chat/completions" && lp.body.messages[0].content.includes("SELL-BIAS TEMPLATE") && lp.body.messages[1].content.includes("GBPUSD") && lp.body.response_format.type === "json_schema" && lp.body.response_format.json_schema.name === "asia_report" && lp.body.response_format.json_schema.schema.required.includes("symbols"));
  eq("local fallback: Gemini called once, local once", [qf.calls.length, lf.calls.filter((c) => c.method === "POST").length], [1, 1]);
  eq("local fallback: saved report has the local model", JSON.parse(kvL._data[ASIA_REPORT_KEY]).model, "local:qwen3.5-0.8b");
  const aiL = JSON.parse(kvL._data.ai_state);
  eq("local fallback: ai_state quota out, last local job ok", [aiL.quotaOut, aiL.quotaAt, aiL.lastLocalOk, aiL.lastLocalAt], [true, NOW, true, NOW]);

  // 2) local model fails -> rule values kept, both errors saved
  const kvL2 = memKV({ state: JSON.stringify(state) });
  const lf2 = makeLocalFetch(localAsiaAnswer, "error");
  const r2 = await runAsiaReport({ ALERTS: kvL2, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { fetchImpl: makeQuotaFetch(), retryMs: 0, localOpts: Object.assign({}, localOpts, { fetchImpl: lf2 }), sendPush: async () => ({ ok: true }) });
  ok("local fallback: local model fails -> rule values kept, both errors saved", r2.ok && r2.report.ai.ok === false && r2.report.model === "gemini-3.5-flash-lite" && /Gemini HTTP 429/.test(r2.report.ai.err) && /local model HTTP 500/.test(r2.report.ai.err) && r2.report.rows.every((x) => x.source === "rule") && lf2.calls.some((c) => c.method === "POST"));

  // 2b) long rambling local summary is saved as whole sentences (phone 0.8B wrote 400+ chars, clipped mid-word)
  const S1 = "First sentence about the Asia session.";
  const S2 = "Second sentence about the sweep above the Asia high and the return inside the box.";
  const S3 = "Third sentence with more words that push the text well past the summary limit.";
  const S4 = "Fourth sentence adds more words so the cut lands in the middle of a sentence here.";
  const longSum = [S1, S2, S3, S4, "Symbol: BTCUSD"].join(" ");
  eq("summary trim: long text -> whole sentences up to the limit, no cut word", trimLocalSummary(longSum), [S1, S2, S3].join(" "));
  ok("summary trim: result is under the limit and ends with a full stop", trimLocalSummary(longSum).length <= ASIA_LOCAL_SUMMARY_MAX && trimLocalSummary(longSum).endsWith("limit."));
  eq("summary trim: short text unchanged (whitespace collapsed)", trimLocalSummary("  One clean sell trap.  "), "One clean sell trap.");
  const noStop = trimLocalSummary("word ".repeat(100));
  ok("summary trim: no sentence end -> cut at a space with an ellipsis", noStop.endsWith("\u2026") && noStop.length <= ASIA_LOCAL_SUMMARY_MAX + 1 && !noStop.includes("  "));
  const kvL2b = memKV({ state: JSON.stringify(state) });
  const lf2b = makeLocalFetch({ summary: longSum, symbols: localAsiaAnswer.symbols });
  const r2b = await runAsiaReport({ ALERTS: kvL2b, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { fetchImpl: makeQuotaFetch(), retryMs: 0, localOpts: Object.assign({}, localOpts, { fetchImpl: lf2b }), sendPush: async () => ({ ok: true }) });
  ok("local fallback: long summary saved as whole sentences (no mid-word clip)", r2b.ok && r2b.report.ai.ok === true && r2b.report.summary === [S1, S2, S3].join(" ") && r2b.report.summary.length <= ASIA_LOCAL_SUMMARY_MAX && !r2b.report.summary.includes("Symbol"));
  eq("local fallback: history row carries the trimmed summary", r2b.report.history[0].summary, [S1, S2, S3].join(" "));

  // 3) memory guard refuses -> rule values kept, no model call
  const kvL3 = memKV({ state: JSON.stringify(state) });
  let started3 = 0;
  const lf3 = makeLocalFetch(localAsiaAnswer);
  const r3 = await runAsiaReport({ ALERTS: kvL3, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { fetchImpl: makeQuotaFetch(), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: lf3, memAvailable: () => 1100, startServer: async () => { started3++; }, stopServer: async () => {} }, sendPush: async () => ({ ok: true }) });
  ok("local fallback: low memory -> refused, rule values kept, no model call", r3.ok && r3.report.ai.ok === false && /not enough free memory \(1100 MB free, need 1500 MB\)/.test(r3.report.ai.err) && r3.report.rows.every((x) => x.source === "rule") && started3 === 0 && !lf3.calls.some((c) => c.method === "POST"));

  // 4) Gemini 503 is not a quota error -> no local call (rule fallback as before)
  const kvL4 = memKV({ state: JSON.stringify(state) });
  let started4 = 0;
  const r4 = await runAsiaReport({ ALERTS: kvL4, NTFY_TOPIC: "t", GEMINI_API_KEY: "k" }, NOW, { fetchImpl: makeFetch("error"), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: makeLocalFetch(localAsiaAnswer), memAvailable: () => 2000, startServer: async () => { started4++; }, stopServer: async () => {} }, sendPush: async () => ({ ok: true }) });
  ok("local fallback: Gemini 503 is not a quota error -> rule fallback, no local call", r4.ok && r4.report.ai.ok === false && /Gemini HTTP 503/.test(r4.report.ai.err) && r4.report.rows.every((x) => x.source === "rule") && started4 === 0);
  const ai4 = JSON.parse(kvL4._data.ai_state);
  eq("local fallback: 503 saved as one failed Gemini call (not quota out)", [ai4.quotaOut, ai4.failStreak], [false, 1]);

  // 5) Gemini ok -> ai_state ok, no local call, model Gemini
  const kvL5 = memKV({ state: JSON.stringify(state) });
  let started5 = 0;
  const r5 = await runAsiaReport({ ALERTS: kvL5, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { fetchImpl: makeFetch("ok"), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: makeLocalFetch(localAsiaAnswer), memAvailable: () => 2000, startServer: async () => { started5++; }, stopServer: async () => {} }, sendPush: async () => ({ ok: true }) });
  const ai5 = JSON.parse(kvL5._data.ai_state);
  eq("no fallback: Gemini ok -> model Gemini, ai_state ok, no local call", [r5.ok, r5.report.ai.ok, r5.report.model, started5, ai5.quotaOut, ai5.lastGeminiOkAt, ai5.geminiCalls], [true, true, "gemini-3.5-flash-lite", 0, false, NOW, 1]);

  // 6) daily Gemini soft cap reached -> no Gemini call, local backup writes the AI rows, not marked quota out
  const dayC = new Date(NOW * 1000).toISOString().slice(0, 10);
  const kvL6 = memKV({ state: JSON.stringify(state), ai_state: JSON.stringify({ day: dayC, geminiCalls: 400, quotaOut: false }) });
  const qf6 = makeQuotaFetch();
  let started6 = 0;
  const lf6 = makeLocalFetch(localAsiaAnswer);
  const r6 = await runAsiaReport({ ALERTS: kvL6, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { tz: "America/New_York", at: "03:30", fetchImpl: qf6, retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: lf6, memAvailable: () => 2000, startServer: async () => { started6++; }, stopServer: async () => {} }, sendPush: async () => ({ ok: true }) });
  const row6 = r6.report.rows.find((x) => x.sym === "GBPUSD");
  const ai6 = JSON.parse(kvL6._data.ai_state);
  eq("daily cap: Gemini cap reached -> no Gemini call, local model used", [r6.ok, qf6.calls.length, lf6.calls.filter((c) => c.method === "POST").length, r6.report.ai.ok, r6.report.ai.model, r6.report.model], [true, 0, 1, true, "local:qwen3.5-0.8b", "local:qwen3.5-0.8b"]);
  ok("daily cap: AI values applied, error says the cap, ai_state not marked quota out and counter kept", row6.source === "ai" && row6.bias === "SELL" && /Daily AI cap reached \(400 calls today\)/.test(r6.report.ai.geminiErr || "") && ai6.quotaOut === false && ai6.failStreak === 0 && ai6.geminiCalls === 400 && ai6.day === dayC && ai6.lastLocalOk === true);
  // next UTC day: Gemini is called again
  const kvL7 = memKV({ state: JSON.stringify(state), ai_state: JSON.stringify({ day: "2026-12-22", geminiCalls: 400, quotaOut: false }) });
  let started7 = 0;
  const r7 = await runAsiaReport({ ALERTS: kvL7, NTFY_TOPIC: "t", GEMINI_API_KEY: "test-key" }, NOW, { tz: "America/New_York", at: "03:30", fetchImpl: makeFetch("ok"), retryMs: 0, localOpts: { base: "http://127.0.0.1:8089", fetchImpl: makeLocalFetch(localAsiaAnswer), memAvailable: () => 2000, startServer: async () => { started7++; }, stopServer: async () => {} }, sendPush: async () => ({ ok: true }) });
  eq("daily cap: old day count does not block Gemini the next UTC day", [r7.ok, r7.report.ai.ok, r7.report.model, started7, JSON.parse(kvL7._data.ai_state).geminiCalls], [true, true, "gemini-3.5-flash-lite", 0, 1]);
}

// ---------- /asia page ----------
{
  ok("page: title + report API + template legend", ASIA_PAGE_HTML.includes("Asia bias report") && ASIA_PAGE_HTML.includes("/api/asia-report") && ASIA_PAGE_HTML.includes("Score 0&ndash;10"));
  ok("page: partial chip, scaled anomaly note, grade legend, push mode note", ASIA_PAGE_HTML.includes("PARTIAL") && ASIA_PAGE_HTML.includes("25% of the Asia range") && ASIA_PAGE_HTML.includes("graded at 15:00") && ASIA_PAGE_HTML.includes("BTMM_ASIA_PUSH=always"));
  ok("page: button press + dust fx markup, no glowing outline", ASIA_PAGE_HTML.includes('data-fx="recent"') && !ASIA_PAGE_HTML.includes("fx-beam") && !ASIA_PAGE_HTML.includes("fx-frame") && !ASIA_PAGE_HTML.includes("fx-laser"));
  ok("page: theme shell + tiles + what card", ASIA_PAGE_HTML.includes('data-page="asia"') && ASIA_PAGE_HTML.includes('id="sidenav"') && ASIA_PAGE_HTML.includes('id="atiles"') && ASIA_PAGE_HTML.includes("What this means"));
  let jsErr = "";
  const jsBlocks = ASIA_PAGE_HTML.split("<script>").slice(1).map((s) => s.split("</script>")[0]);
  try {
    eq("page: 3 script blocks (shell, page, ui fx)", jsBlocks.length, 3);
    for (const b of jsBlocks) new Function(b);
  } catch (e) {
    jsErr = String((e && e.message) || e);
  }
  eq("page: script syntax ok", jsErr, "");
}

console.log(failed ? "\n" + failed + " FAILED" : "\nall asia report tests passed");
process.exit(failed ? 1 : 0);
