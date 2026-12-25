#!/usr/bin/env node
// Quality test of a local model on the REAL Pattern Agent and Asia report
// prompts (step 1 of the local backup plan).
//
// It runs the server's own code from the scripts dir (pattern_agent.mjs,
// asia_report.mjs): same chart info, same brief text, same system prompt,
// same JSON parse and the same validatePatternAnswer / mergeAi checks. The
// only difference is the AI call: it goes to the local llama-server
// (OpenAI-format /v1/chat/completions) instead of Gemini.
//
// Read only for the server: it reads kv.json once (state, pattern_scans,
// pattern_lessons, pattern_bot, asia_report) and never calls a KV put.
//
// Usage (llama-server already running on 127.0.0.1:8089):
//   node ~/local-ai/local-ai-quality.mjs --model qwen3-1.7b --pairs BTCUSD --tfs M15
// Options:
//   --kv <file>       default $HOME/btmmhack-server/kv.json
//   --scripts <dir>   default $HOME/btmmhack-server/scripts
//   --base <url>      default http://127.0.0.1:8089 (llama-server)
//   --model <name>    label saved in the result (default local)
//   --pairs <A,B>     default BTCUSD
//   --tfs <M15,H1,H8> default M15
//   --asia 0|1        also test the Asia report brief (default 1)
//   --prompt full|local  Pattern prompt: the exact Gemini one (default full),
//                     or the short local variant (short system prompt, no
//                     18-rule list, last N candles as [o,h,l,c], answer
//                     shape forced by a JSON schema grammar). Same checks.
//   --candles <n>     candles in the local prompt (default 40)
//   --timeout <s>     HTTP timeout per call (default 900)
//   --out <file>      default $HOME/local-ai/quality-result-<model>.json
//
// Pattern Agent test: up to 2 attempts, like runPatternAgent (second try
// carries the same "Your last answer failed the checks" suffix). Each attempt
// is saved: ms, prompt / answer tokens (from the server usage), JSON ok,
// validatePatternAnswer ok or err. The Gemini result in pattern_bot.last is
// copied next to it for comparison.
// Asia test: one attempt, like runAsiaReport; mergeAi counts usable rows.
// Not financial advice.

import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    const v = i + 1 < process.argv.length && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : "1";
    args[k] = v;
  }
}
const H = process.env.HOME || ".";
const kvFile = args.kv || path.join(H, "btmmhack-server", "kv.json");
const scriptsDir = args.scripts || path.join(H, "btmmhack-server", "scripts");
const base = String(args.base || "http://127.0.0.1:8089").replace(/\/+$/, "");
const modelLabel = String(args.model || "local").replace(/[^A-Za-z0-9._-]/g, "_");
const pairs = String(args.pairs || "BTCUSD").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const tfs = String(args.tfs || "M15").split(",").map((s) => s.trim()).filter(Boolean);
const asiaWanted = args.asia == null ? true : !/^(0|false|no)$/i.test(String(args.asia));
const promptMode = /^local$/i.test(String(args.prompt || "full")) ? "local" : "full";
const localCandles = Math.max(12, Math.min(72, Number(args.candles) || 40));
const timeoutMs = Math.max(10, Number(args.timeout) || 900) * 1000;

// Short system prompt for the local model (candidate: PATTERN_SYSTEM_PROMPT_LOCAL
// in pattern_agent.mjs). Same JSON answer and the same rules the answer check
// enforces; no 18-setup rule list because the local brief drops `setups`.
const LOCAL_SYSTEM_PROMPT = `You are the Pattern Agent of a one-person BTMM research desk. Research only, not financial advice. You never place orders and never give position sizes.
You read ONE chart of one time frame (M15, H1 or H8) from the JSON brief: candles are the last closed candles of that time frame, each row [open,high,low,close], oldest first; live = the price now; weekHigh / weekLow and monthHigh / monthLow are the boxes; on M15 the Asia range box is asiaHigh, asiaLow, asiaMid, asiaPips; swingHigh / swingLow; record (graded results: tp, sl, none, open); lessons (max 6 short notes).
Pick the single best BTMM-style setup at the right edge of the chart, at live (the price now; the candles end at the last CLOSED candle, which can be far from live).
Common shapes: Asia range TYP1, TYP2 and TYP3 on M15; W second leg (sweep to a low, bounce, second leg holds above the low -> LONG, stop under the W low); M second leg (sweep to a high, pullback, second leg fails under the high -> SHORT, stop above the M high).
Rules:
- Use only the numbers in the brief. All prices (from, tp, sl, forecast) must be on the brief's price scale, near live. Never copy numbers from this prompt.
- No clean setup at the right edge: answer bias NONE with a short note (max 60 chars).
- side LONG allows only LONG; side SHORT only SHORT; side BOTH allows both. If the clean setup is on the other side, answer bias NONE.
- LONG needs tp > live and sl < live. SHORT needs tp < live and sl > live. tp = a realistic next target (box edge / box low / box high, swing level). sl = just beyond the invalidation (sweep extreme, pattern low / high). from = where the pattern started.
- If the target is already behind live, answer bias NONE.
- forecast = exactly 5 next candles of the time frame, each [o,h,l,c] (no time), starting near live, following the expected path, ending nearer tp than sl. Every candle: h >= max(o,c), l <= min(o,c), h > l (not flat).
- prob = whole number 50-95 that tp is reached before sl within horizonBars candles. Follow the lessons when they fit. Weak setup record: lower prob. A setup with 6 or more graded scans and a hit rate of 50 % or less: answer bias NONE.
- setup = one short name, max 24 characters (for example "W second leg", "M second leg", "TYP2").
Reply with one JSON object only. For a setup give: bias, setup, prob, from, tp, sl, forecast. For no setup give: bias "NONE" and note.`;

// JSON schema for the local Pattern answer (llama-server turns it into a
// grammar: one object, bias enum, forecast = exactly 5 x [o,h,l,c] numbers).
const PATTERN_SCHEMA = {
  type: "object",
  properties: {
    bias: { type: "string", enum: ["LONG", "SHORT", "NONE"] },
    setup: { type: "string" },
    prob: { type: "integer" },
    from: { type: "number" },
    tp: { type: "number" },
    sl: { type: "number" },
    forecast: { type: "array", minItems: 5, maxItems: 5, items: { type: "array", minItems: 4, maxItems: 4, items: { type: "number" } } },
    note: { type: "string" },
  },
  required: ["bias"],
};
const outFile = args.out || path.join(H, "local-ai", "quality-result-" + modelLabel + ".json");

const pa = await import(pathToFileURL(path.join(scriptsDir, "pattern_agent.mjs")).href);
const ar = await import(pathToFileURL(path.join(scriptsDir, "asia_report.mjs")).href);

const kvRaw = JSON.parse(fs.readFileSync(kvFile, "utf8"));
const getJ = (k) => {
  try {
    return kvRaw[k] == null ? null : JSON.parse(kvRaw[k]);
  } catch (_) {
    return null;
  }
};
const st = getJ("state");
if (!st) {
  console.error("no state in " + kvFile);
  process.exit(2);
}
const scans = getJ("pattern_scans") || [];
const lessonsDoc = getJ("pattern_lessons");
const lessons = lessonsDoc && Array.isArray(lessonsDoc.lessons) ? lessonsDoc.lessons.slice(0, pa.PATTERN_LESSONS_MAX) : [];
const bot = getJ("pattern_bot") || {};
const side = (bot.settings && bot.settings.side) || "BOTH";
const now = Math.floor(Date.now() / 1000);

function log(line) {
  console.log(line);
}

async function askLocal(system, user, maxTokens, temperature, responseFormat) {
  const body = {
    model: "local",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    max_tokens: maxTokens,
    temperature,
    stream: false,
    // Default like Gemini's responseMimeType: application/json (one JSON object).
    response_format: responseFormat || { type: "json_object" },
    chat_template_kwargs: { enable_thinking: false },
  };
  const t0 = Date.now();
  try {
    const res = await fetch(base + "/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await res.text();
    const ms = Date.now() - t0;
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {}
    if (!res.ok) return { ok: false, ms, err: "HTTP " + res.status + " " + String(raw).replace(/\s+/g, " ").slice(0, 200) };
    const ch = data && data.choices && data.choices[0];
    const text = String((ch && ch.message && ch.message.content) || "").trim();
    const u = (data && data.usage) || {};
    return {
      ok: true,
      ms,
      text,
      finish: (ch && ch.finish_reason) || "",
      promptTok: u.prompt_tokens == null ? null : u.prompt_tokens,
      answerTok: u.completion_tokens == null ? null : u.completion_tokens,
    };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, err: String((e && e.message) || e).replace(/\s+/g, " ").slice(0, 200) };
  }
}

async function testPattern(pair, tf) {
  const info = pa.patternChartInfo(st, pair, now, tf);
  if (!info) return { kind: "pattern", pair, tf, skipped: "no chart data in state" };
  const record = pa.computeRecord(scans);
  let payload = pa.buildPatternBriefPayload(info, record, pa.recentCases(scans, pa.PATTERN_RECENT_MAX), lessons, side);
  let systemPrompt = pa.PATTERN_SYSTEM_PROMPT;
  if (promptMode === "local") {
    payload = JSON.parse(JSON.stringify(payload));
    delete payload.setups;
    payload.candles = payload.candles.slice(-localCandles).map((c) => [c[1], c[2], c[3], c[4]]);
    systemPrompt = LOCAL_SYSTEM_PROMPT;
  }
  const briefTxt = pa.patternBriefText(payload);
  const out = {
    kind: "pattern",
    promptMode,
    candles: promptMode === "local" ? localCandles : payload.candles.length,
    pair,
    tf,
    live: info.live,
    lastCandleAt: info.lastTs,
    briefChars: briefTxt.length,
    systemChars: systemPrompt.length,
    attempts: [],
    ok: false,
  };
  let ans = null;
  let v = null;
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const userTxt =
      attempt === 0
        ? briefTxt
        : briefTxt +
          "\nYour last answer failed the checks: " +
          lastErr +
          ". Answer again with one JSON object only. Rules: tp and sl are relative to live (the price now), not to the last closed candle close; LONG needs tp > live and sl < live; SHORT needs tp < live and sl > live; forecast starts near live; if the target is already behind live, answer bias NONE.";
    const r = await askLocal(
      systemPrompt,
      userTxt,
      1600,
      0.2,
      promptMode === "local" ? { type: "json_schema", json_schema: { name: "pattern_answer", schema: PATTERN_SCHEMA } } : null
    );
    const a = {
      attempt: attempt + 1,
      ms: r.ms,
      promptTokens: r.promptTok == null ? null : r.promptTok,
      answerTokens: r.answerTok == null ? null : r.answerTok,
      finish: r.finish || null,
      httpOk: r.ok,
    };
    if (!r.ok) {
      a.error = r.err;
      out.attempts.push(a);
      lastErr = "AI call failed: " + r.err;
      log("[pattern] " + pair + " " + tf + " attempt " + a.attempt + " HTTP FAIL " + r.err + " (" + Math.round(r.ms / 1000) + " s)");
      break;
    }
    a.replyHead = r.text.replace(/\s+/g, " ").slice(0, 160);
    ans = ar.parseGeminiJson(r.text);
    if (!ans) {
      a.json = false;
      out.attempts.push(a);
      v = null;
      lastErr = "reply was not JSON";
      log("[pattern] " + pair + " " + tf + " attempt " + a.attempt + " NOT JSON (" + Math.round(r.ms / 1000) + " s, prompt " + a.promptTokens + ", answer " + a.answerTokens + ")");
      continue;
    }
    a.json = true;
    v = pa.validatePatternAnswer(ans, info);
    a.valid = v.ok;
    if (!v.ok) a.err = v.err;
    out.attempts.push(a);
    log(
      "[pattern] " +
        pair +
        " " +
        tf +
        " attempt " +
        a.attempt +
        " " +
        (v.ok ? "VALID" : "INVALID: " + v.err) +
        " (" +
        Math.round(r.ms / 1000) +
        " s, prompt " +
        a.promptTokens +
        ", answer " +
        a.answerTokens +
        ", finish " +
        a.finish +
        ") head=" +
        a.replyHead
    );
    if (v.ok) break;
    lastErr = v.err;
  }
  out.ok = !!(ans && v && v.ok);
  if (out.ok) {
    out.bias = v.bias;
    out.none = !!v.none;
    out.setup = v.setup || "";
    out.probAi = v.probAi == null ? null : v.probAi;
    if (!v.none) {
      out.tp = v.tp;
      out.sl = v.sl;
      out.from = v.from;
    }
    const bl = v.none ? null : pa.blendProbability(v.probAi, record, v.setup);
    if (bl) out.blend = { shown: bl.shown, none: !!bl.none, reason: bl.reason || "", label: bl.label || "" };
  } else {
    out.error = lastErr || "no usable JSON";
  }
  const g = (bot.last || {})[pair + "|" + tf];
  if (g) {
    out.gemini = { bias: g.bias, setup: g.setup || "", probAi: g.probAi == null ? null : g.probAi, ms: g.ms || 0, model: g.model || "", at: g.at || 0, note: g.note || "" };
  }
  return out;
}

async function testAsia() {
  const prev = getJ("asia_report") || {};
  const scard = (Array.isArray(prev.history) ? prev.history : [])
    .filter((h) => h && h.grade && h.day)
    .map((h) => ({ day: h.day, calls: Number(h.grade.calls) || 0, worked: Number(h.grade.worked) || 0 }));
  const report = ar.buildAsiaReport(st, now, { tz: ar.ASIA_DEFAULT_TZ, at: ar.ASIA_DEFAULT_TIME, scorecard: scard });
  const brief = ar.buildAsiaBrief(report);
  const scored = report.rows.filter((r) => !r.partial);
  const out = {
    kind: "asia",
    rows: report.rows.length,
    scoredRows: scored.length,
    day: report.day,
    liveRows: scored.map((r) => r.sym),
    briefChars: brief.length,
    systemChars: ar.ASIA_SYSTEM_PROMPT.length,
    attempts: [],
    ok: false,
  };
  if (!report.rows.length) {
    out.skipped = "no Asia rows today";
    return out;
  }
  if (!scored.length) {
    out.skipped = "all Asia rows partial";
    return out;
  }
  const r = await askLocal(ar.ASIA_SYSTEM_PROMPT, brief, 1600, 0.2);
  const a = {
    attempt: 1,
    ms: r.ms,
    promptTokens: r.promptTok == null ? null : r.promptTok,
    answerTokens: r.answerTok == null ? null : r.answerTok,
    finish: r.finish || null,
    httpOk: r.ok,
  };
  if (!r.ok) {
    a.error = r.err;
    out.attempts.push(a);
    out.error = "AI call failed: " + r.err;
    log("[asia] HTTP FAIL " + r.err + " (" + Math.round(r.ms / 1000) + " s)");
    return out;
  }
  a.replyHead = r.text.replace(/\s+/g, " ").slice(0, 240);
  const parsed = ar.parseGeminiJson(r.text);
  a.json = !!parsed;
  let updated = 0;
  if (parsed) {
    try {
      updated = ar.mergeAi(JSON.parse(JSON.stringify(report)), parsed);
    } catch (_) {
      updated = 0;
    }
  }
  a.updatedRows = updated;
  out.attempts.push(a);
  if (parsed && updated > 0) {
    out.ok = true;
    out.updatedRows = updated;
    out.summary = String(parsed.summary || "").slice(0, 240);
    out.rowsAi = (parsed.symbols || []).length;
    if (prev.summary) out.geminiSummary = String(prev.summary).slice(0, 240);
  } else {
    out.error = parsed ? "JSON has no usable symbol rows" : "reply was not JSON";
  }
  log(
    "[asia] " +
      (out.ok ? "OK rows updated " + updated + "/" + scored.length : "FAIL " + out.error) +
      " (" +
      Math.round(r.ms / 1000) +
      " s, prompt " +
      a.promptTokens +
      ", answer " +
      a.answerTokens +
      ", finish " +
      a.finish +
      ") head=" +
      a.replyHead
  );
  return out;
}

const startedAt = new Date().toISOString();
const t0 = Date.now();
const result = {
  model: modelLabel,
  promptMode,
  localCandles: promptMode === "local" ? localCandles : null,
  base,
  startedAt,
  kvFile,
  scriptsDir,
  now,
  side,
  pairs,
  tfs,
  pattern: [],
  asia: null,
};
log("quality test model=" + modelLabel + " prompt=" + promptMode + (promptMode === "local" ? "(" + localCandles + " candles)" : "") + " base=" + base + " pairs=" + pairs.join(",") + " tfs=" + tfs.join(",") + " asia=" + asiaWanted + " now=" + startedAt);

for (const pair of pairs) {
  for (const tf of tfs) {
    if (!pa.PATTERN_TFS.includes(tf)) {
      log("[pattern] " + pair + " " + tf + " skipped: bad time frame");
      continue;
    }
    const r = await testPattern(pair, tf);
    result.pattern.push(r);
    if (r.skipped) log("[pattern] " + pair + " " + tf + " skipped: " + r.skipped);
  }
}
if (asiaWanted) {
  result.asia = await testAsia();
  if (result.asia && result.asia.skipped) log("[asia] skipped: " + result.asia.skipped);
}
result.totalS = Math.round((Date.now() - t0) / 1000);
try {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
} catch (e) {
  console.error("cannot write " + outFile + ": " + String((e && e.message) || e));
}
const okP = result.pattern.filter((x) => x.ok).length;
const tryP = result.pattern.filter((x) => !x.skipped).length;
log(
  "RESULT model=" +
    modelLabel +
    " pattern_ok=" +
    okP +
    "/" +
    tryP +
    (result.asia && !result.asia.skipped ? " asia_ok=" + (result.asia.ok ? "yes" : "no") : "") +
    " total_s=" +
    result.totalS +
    " file=" +
    outFile
);
