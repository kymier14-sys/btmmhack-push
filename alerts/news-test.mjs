// Unit checks for the economic release calendar module (news_calendar.mjs, v1).
// Run: node alerts/news-test.mjs
// Read only research code. No orders. Not financial advice.

import {
  NEWS_VERSION,
  NEWS_REFRESH_SEC,
  NEWS_RETRY_SEC,
  NEWS_STALE_AFTER_SEC,
  NEWS_DAYS,
  NEWS_KEEP_PAST_SEC,
  NEWS_MAX_EVENTS,
  NEWS_SOURCE_URL,
  NEWS_SOURCE,
  normalizeEvents,
  emptyNews,
  refreshNews,
  buildNewsStatus,
  NEWS_PAGE_HTML,
} from "./news_calendar.mjs";

let pass = 0;
let fail = 0;
function eq(name, got, want) {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a === b) {
    pass++;
  } else {
    fail++;
    console.log("FAIL " + name + "\n  got  " + a + "\n  want " + b);
  }
}
function ok(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL " + name);
  }
}

const NOW = Date.UTC(2026, 11, 23, 3, 15, 0) / 1000; // 2026-12-23 03:15 UTC
const H = 3600;
const D = 86400;

// One raw source event (shape of the ShowMyTrades public calendar).
function raw(over) {
  return Object.assign(
    {
      ts: NOW + 10 * H,
      time: "2026-12-23T13:30:00Z",
      currency: "USD",
      impact: "high",
      title: "Core PCE MoM",
      forecast: "0.2%",
      previous: "0.3%",
      actual: "",
      id: "usd-core-pce.20261223T1330",
      status: "scheduled",
      moved_from: "",
      period: "2026-11",
      confidence: "official",
    },
    over
  );
}

function fakeFetch(status, body) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  fn.calls = calls;
  return fn;
}

function stWith(events, fetchedAt, extra) {
  return {
    selected: ["GBPUSD"],
    news: Object.assign({ v: NEWS_VERSION, fetchedAt, triedAt: fetchedAt, from: "a", to: "b", events, lastErr: null }, extra || {}),
  };
}

// ---------- constants ----------
eq("version", NEWS_VERSION, 1);
eq("refresh sec", NEWS_REFRESH_SEC, 600);
eq("retry sec", NEWS_RETRY_SEC, 120);
eq("stale after", NEWS_STALE_AFTER_SEC, 1800);
eq("days", NEWS_DAYS, 7);
eq("keep past", NEWS_KEEP_PAST_SEC, 3600);
ok("source url days", NEWS_SOURCE_URL.startsWith("https://showmytrades.com/api/public/calendar/v1?"));
ok("source url params", NEWS_SOURCE_URL.includes("days=7") && NEWS_SOURCE_URL.includes("impact=high,medium") && NEWS_SOURCE_URL.includes("format=json"));
eq("source name", NEWS_SOURCE.name, "ShowMyTrades");
ok("source attribution", NEWS_SOURCE.attribution.includes("ShowMyTrades"));

// ---------- normalizeEvents ----------
{
  const out = normalizeEvents([raw({ ts: NOW + 5 * H, id: "b" }), raw({ ts: NOW + 2 * H, id: "a" })], NOW);
  eq("sort by time", out.map((e) => e.t), [NOW + 2 * H, NOW + 5 * H]);
  eq("event keys", Object.keys(out[0]), ["t", "ccy", "imp", "title", "f", "p", "a", "s"]);
  eq("event values", out[0], { t: NOW + 2 * H, ccy: "USD", imp: "high", title: "Core PCE MoM", f: "0.2%", p: "0.3%", a: "", s: "scheduled" });
}
eq("medium kept", normalizeEvents([raw({ impact: "medium" })], NOW).length, 1);
eq("low dropped", normalizeEvents([raw({ impact: "Low" })], NOW).length, 0);
eq("unknown impact dropped", normalizeEvents([raw({ impact: "holiday" })], NOW).length, 0);
eq("impact upper case normalised", normalizeEvents([raw({ impact: "HIGH" })], NOW)[0].imp, "high");
eq("currency upper case", normalizeEvents([raw({ currency: "usd" })], NOW)[0].ccy, "USD");
eq("bad currency dropped", normalizeEvents([raw({ currency: "US" })], NOW).length, 0);
eq("empty title dropped", normalizeEvents([raw({ title: "   " })], NOW).length, 0);
eq("no ts dropped", normalizeEvents([raw({ ts: undefined })], NOW).length, 0);
eq("NaN ts dropped", normalizeEvents([raw({ ts: "abc" })], NOW).length, 0);
eq("ts as string accepted", normalizeEvents([raw({ ts: String(NOW + H) })], NOW)[0].t, NOW + H);
eq("null rows dropped", normalizeEvents([null, 5, "x", raw({})], NOW).length, 1);
eq("not array -> empty", normalizeEvents(null, NOW).length, 0);
eq("past 59 min kept", normalizeEvents([raw({ ts: NOW - 3540 })], NOW).length, 1);
eq("past 1 h exact kept", normalizeEvents([raw({ ts: NOW - 3600 })], NOW).length, 1);
eq("past 1 h + 1 s dropped", normalizeEvents([raw({ ts: NOW - 3601 })], NOW).length, 0);
eq("future 7 d + 1 h kept", normalizeEvents([raw({ ts: NOW + 7 * D + 3600 })], NOW).length, 1);
eq("future 7 d + 1 h + 1 s dropped", normalizeEvents([raw({ ts: NOW + 7 * D + 3601 })], NOW).length, 0);
eq("duplicate id dropped", normalizeEvents([raw({}), raw({ title: "Other" })], NOW).length, 1);
eq("different ids kept", normalizeEvents([raw({ id: "1" }), raw({ id: "2" })], NOW).length, 2);
{
  const e = normalizeEvents([raw({ title: "  Core   PCE\n MoM  " })], NOW)[0];
  eq("title whitespace collapsed", e.title, "Core PCE MoM");
  eq("long title cut", normalizeEvents([raw({ title: "x".repeat(300) })], NOW)[0].title.length, 160);
}
{
  const e = normalizeEvents([raw({ forecast: 0.2, previous: 0, actual: null, status: "MOVED" })], NOW)[0];
  eq("number forecast text", e.f, "0.2");
  eq("zero previous text", e.p, "0");
  eq("null actual empty", e.a, "");
  eq("moved status", e.s, "moved");
}
eq("tentative status", normalizeEvents([raw({ status: "tentative" })], NOW)[0].s, "tentative");
eq("unknown status -> scheduled", normalizeEvents([raw({ status: "weird" })], NOW)[0].s, "scheduled");
eq("missing status -> scheduled", normalizeEvents([raw({ status: undefined })], NOW)[0].s, "scheduled");
{
  const many = [];
  for (let i = 0; i < NEWS_MAX_EVENTS + 40; i++) many.push(raw({ ts: NOW + H + i * 60, id: "e" + i }));
  eq("cap at max events", normalizeEvents(many, NOW).length, NEWS_MAX_EVENTS);
}

// ---------- refreshNews ----------
{
  // First run fetches, stores trimmed events.
  const st = {};
  const f = fakeFetch(200, { from: "2026-12-22T21:15:00Z", to: "2026-12-30T03:15:00Z", events: [raw({ ts: NOW + 10 * H }), raw({ ts: NOW + 2 * H, id: "x", currency: "GBP" }), raw({ impact: "low" })] });
  const n = await refreshNews({}, st, NOW, f);
  eq("first run: one call", f.calls.length, 1);
  eq("first run: url", f.calls[0], NEWS_SOURCE_URL);
  eq("first run: fetchedAt", n.fetchedAt, NOW);
  eq("first run: triedAt", n.triedAt, NOW);
  eq("first run: events", n.events.length, 2);
  eq("first run: order", n.events.map((e) => e.ccy), ["GBP", "USD"]);
  eq("first run: no error", n.lastErr, null);
  eq("first run: from", n.from, "2026-12-22T21:15:00Z");
  eq("first run: stored", st.news, n);
  // Second run 2 min later: no call.
  const n2 = await refreshNews({}, st, NOW + 120, f);
  eq("fresh: no call", f.calls.length, 1);
  eq("fresh: same fetchedAt", n2.fetchedAt, NOW);
  // 599 s later: still no call.
  await refreshNews({}, st, NOW + 599, f);
  eq("just under refresh: no call", f.calls.length, 1);
  // 600 s later: fetch again.
  const n3 = await refreshNews({}, st, NOW + 600, f);
  eq("after refresh sec: call", f.calls.length, 2);
  eq("after refresh sec: new fetchedAt", n3.fetchedAt, NOW + 600);
}
{
  // Source error keeps the saved list, retries on the next cron run (120 s).
  const ev = normalizeEvents([raw({ ts: NOW + 3 * H })], NOW);
  const st = stWith(ev, NOW);
  const bad = fakeFetch(500, "oops");
  const n = await refreshNews({}, st, NOW + 601, bad);
  eq("http 500: called", bad.calls.length, 1);
  eq("http 500: keeps events", n.events.length, 1);
  eq("http 500: keeps fetchedAt", n.fetchedAt, NOW);
  eq("http 500: triedAt", n.triedAt, NOW + 601);
  eq("http 500: lastErr", n.lastErr, "ShowMyTrades HTTP 500");
  const bad2 = fakeFetch(503, "down");
  await refreshNews({}, st, NOW + 601 + 119, bad2);
  eq("error: no retry before 120 s", bad2.calls.length, 0);
  const good = fakeFetch(200, { events: [raw({ ts: NOW + 4 * H, id: "n1" })] });
  const n2 = await refreshNews({}, st, NOW + 601 + 120, good);
  eq("error: retry at 120 s", good.calls.length, 1);
  eq("error: cleared", n2.lastErr, null);
  eq("error: new fetchedAt", n2.fetchedAt, NOW + 721);
  eq("error: new events", n2.events.length, 1);
}
{
  // First run fails: no fetchedAt, error saved, stale status, retry after 120 s.
  const st = {};
  const bad = fakeFetch(502, "x");
  const n = await refreshNews({}, st, NOW, bad);
  eq("first error: events empty", n.events.length, 0);
  eq("first error: fetchedAt 0", n.fetchedAt, 0);
  eq("first error: triedAt", n.triedAt, NOW);
  const s = buildNewsStatus(st, NOW + 30);
  eq("first error: stale", s.stale, true);
  eq("first error: fetchedAt 0", s.fetchedAt, 0);
  eq("first error: ageSec null", s.ageSec, null);
  eq("first error: errors", s.errors, ["ShowMyTrades HTTP 502"]);
  const again = fakeFetch(502, "x");
  await refreshNews({}, st, NOW + 119, again);
  eq("first error: wait 120 s", again.calls.length, 0);
  const good = fakeFetch(200, { events: [raw({})] });
  await refreshNews({}, st, NOW + 120, good);
  eq("first error: retry", good.calls.length, 1);
  eq("first error: recovered", buildNewsStatus(st, NOW + 120).errors, []);
}
{
  // Non-JSON, missing events list, thrown fetch: errors kept, never throws.
  const ev = normalizeEvents([raw({ ts: NOW + 3 * H })], NOW);
  const st = stWith(ev, NOW);
  const n1 = await refreshNews({}, st, NOW + 601, fakeFetch(200, "<html>not json</html>"));
  eq("non-JSON error", n1.lastErr, "ShowMyTrades returned non-JSON");
  eq("non-JSON keeps events", n1.events.length, 1);
  const n2 = await refreshNews({}, st, NOW + 601 + 130, fakeFetch(200, { ok: true }));
  eq("no events list error", n2.lastErr, "ShowMyTrades reply has no events list");
  const thrower = async () => {
    throw new Error("network down");
  };
  const n3 = await refreshNews({}, st, NOW + 601 + 260, thrower);
  eq("throw -> lastErr", n3.lastErr, "network down");
  eq("throw keeps events", n3.events.length, 1);
  eq("throw keeps fetchedAt", n3.fetchedAt, NOW);
}
{
  // Empty events list is a valid reply. Old state version is replaced.
  const st = { news: { v: 0, events: [{ t: NOW + H }], fetchedAt: NOW - 100 } };
  const f = fakeFetch(200, { events: [] });
  const n = await refreshNews({}, st, NOW, f);
  eq("old state version: fetched", f.calls.length, 1);
  eq("empty events: valid", [n.fetchedAt, n.lastErr, n.events.length], [NOW, null, 0]);
  eq("empty events status", buildNewsStatus(st, NOW + 5).events, []);
}
{
  // No source state: still fetches. missing st.news handled.
  const st = { selected: ["GBPUSD"] };
  const f = fakeFetch(200, { events: [raw({ ts: NOW - 4 * H, id: "old" }), raw({ ts: NOW + H, id: "new" })] });
  const n = await refreshNews({}, st, NOW, f);
  eq("missing state: fetch", f.calls.length, 1);
  eq("missing state: old event dropped", n.events.length, 1);
  eq("missing state: new event kept", n.events[0].t, NOW + H);
}

// ---------- buildNewsStatus ----------
{
  const s = buildNewsStatus(null, NOW);
  eq("empty: ok", s.ok, true);
  eq("empty: v", s.v, 1);
  eq("empty: fetchedAt", s.fetchedAt, 0);
  eq("empty: builtAt", s.builtAt, 0);
  eq("empty: ageSec", s.ageSec, null);
  eq("empty: stale", s.stale, true);
  eq("empty: events", s.events, []);
  eq("empty: errors", s.errors, []);
  eq("empty: staleAfter", s.staleAfter, 1800);
  eq("empty: refreshSec", s.refreshSec, 600);
  eq("empty: days", s.days, 7);
  eq("empty: source name", s.source.name, "ShowMyTrades");
  ok("empty: source page", s.source.page.startsWith("https://showmytrades.com/"));
  ok("empty: attribution", s.source.attribution.length > 0);
  eq("old v state ignored", buildNewsStatus({ news: { v: 0, events: [raw({})], fetchedAt: NOW } }, NOW).fetchedAt, 0);
}
{
  const events = normalizeEvents([raw({ ts: NOW + 2 * H }), raw({ ts: NOW + 30 * H, id: "b", currency: "GBP" })], NOW);
  // Add a stale stored past event (older than 1 h at serve time) to test the serve filter.
  events.push({ t: NOW - 2 * H, ccy: "USD", imp: "high", title: "Old", f: "", p: "", a: "1", s: "scheduled" });
  const st = stWith(events, NOW - 60);
  const s = buildNewsStatus(st, NOW);
  eq("status: fetchedAt", s.fetchedAt, NOW - 60);
  eq("status: builtAt", s.builtAt, NOW - 60);
  eq("status: ageSec", s.ageSec, 60);
  eq("status: stale false", s.stale, false);
  eq("status: old event left out", s.events.length, 2);
  eq("status: event keys", Object.keys(s.events[0]), ["t", "ccy", "imp", "title", "f", "p", "a", "s"]);
  eq("status: errors none", s.errors, []);
  eq("status: exact stale boundary fresh", buildNewsStatus(stWith(events, NOW - NEWS_STALE_AFTER_SEC), NOW).stale, false);
  eq("status: stale after boundary", buildNewsStatus(stWith(events, NOW - NEWS_STALE_AFTER_SEC - 1), NOW).stale, true);
  eq("status: lastErr in errors", buildNewsStatus(stWith(events, NOW - 60, { lastErr: "ShowMyTrades HTTP 500" }), NOW).errors, ["ShowMyTrades HTTP 500"]);
  eq("status: ageSec never negative", buildNewsStatus(stWith(events, NOW + 30), NOW).ageSec, 0);
  const size = JSON.stringify(buildNewsStatus(st, NOW)).length;
  ok("status: 2-event payload small (" + size + " B)", size < 1200);
}
{
  // 40 realistic events stay well inside the widget payload budget.
  const many = [];
  for (let i = 0; i < 40; i++) many.push(raw({ ts: NOW + 3600 + i * 3 * 3600, id: "ev" + i, title: "Core Personal Consumption Expenditure - Price Index MoM (Nov)" }));
  const s = buildNewsStatus(stWith(normalizeEvents(many, NOW), NOW), NOW);
  const size = JSON.stringify(s).length;
  eq("40 events kept", s.events.length, 40);
  ok("40-event payload under 9 KB (" + size + " B)", size < 9000);
}

// ---------- /news page ----------
ok("page: title", NEWS_PAGE_HTML.includes("BTMMHACK - Economic Calendar"));
ok("page: polls /api/news", NEWS_PAGE_HTML.includes('fetch("/api/news"'));
ok("page: 60 s poll", NEWS_PAGE_HTML.includes("setInterval(load, 60000)"));
ok("page: impact buttons", NEWS_PAGE_HTML.includes('id="imp0">HIGH<') && NEWS_PAGE_HTML.includes('id="imp1">HIGH+MED<'));
ok("page: window buttons", NEWS_PAGE_HTML.includes('id="win0">TODAY<') && NEWS_PAGE_HTML.includes('id="win1">24H<') && NEWS_PAGE_HTML.includes('id="win2">WEEK<'));
ok("page: columns", ["<th>ET</th>", "<th>CCY</th>", "<th>Impact</th>", "<th>Event</th>", "<th>Forecast</th>", "<th>Previous</th>", "<th>Actual</th>", "<th>Status</th>"].every((x) => NEWS_PAGE_HTML.includes(x)));
ok("page: attribution link", NEWS_PAGE_HTML.includes("Economic calendar by ShowMyTrades"));
ok("page: disclaimer", NEWS_PAGE_HTML.includes("Not financial advice"));
ok("page: links (app shell + JSON)", NEWS_PAGE_HTML.includes('href="/tracker"') && NEWS_PAGE_HTML.includes('href="/api/news"') && NEWS_PAGE_HTML.includes('href="/"') && !NEWS_PAGE_HTML.includes('href="/bot"'));
ok("page: new theme + app shell", NEWS_PAGE_HTML.includes('data-page="news"') && NEWS_PAGE_HTML.includes('class="sidenav"') && NEWS_PAGE_HTML.includes('id="navBtn"') && NEWS_PAGE_HTML.includes("--bg:#0D0B18"));
ok("page: tiles + what this means", NEWS_PAGE_HTML.includes('id="ntiles"') && NEWS_PAGE_HTML.includes("uiTile(") && NEWS_PAGE_HTML.includes("What this means"));
ok("page: no nested template literal", !NEWS_PAGE_HTML.includes("${"));
ok("page: JS escapes HTML", NEWS_PAGE_HTML.includes("function esc(s)"));
ok("page: default filter HIGH + 24H", NEWS_PAGE_HTML.includes("var st = { imp: 0, win: 1, data: null };"));
{
  let parses = true;
  let perr = "";
  let blocks = 0;
  let from = 0;
  for (;;) {
    const si = NEWS_PAGE_HTML.indexOf("<script>", from);
    if (si < 0) break;
    const sj = NEWS_PAGE_HTML.indexOf("</script>", si);
    if (sj < 0) { parses = false; perr = "unclosed script"; break; }
    blocks++;
    try {
      new Function(NEWS_PAGE_HTML.slice(si + 8, sj));
    } catch (e) {
      parses = false;
      perr = String(e);
    }
    from = sj + 9;
  }
  ok("page: all inline scripts parse (" + blocks + " blocks)" + (parses ? "" : " (" + perr + ")"), parses && blocks >= 2);
}

console.log(pass + "/" + (pass + fail) + " pass");
if (fail) process.exit(1);
