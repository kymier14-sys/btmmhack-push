// Phone-side check for the trade plan routes (prints a summary, no secrets).
const base = "http://127.0.0.1:8787";
async function jget(p) {
  const r = await fetch(base + p);
  return { status: r.status, text: await r.text() };
}
async function jpost(p, body) {
  const r = await fetch(base + p, { method: "POST", headers: { "content-type": "application/json", "x-btmm-local": "1" }, body: JSON.stringify(body || {}) });
  return { status: r.status, text: await r.text() };
}
function sum(v) {
  return {
    ok: v.ok,
    sync: v.sync,
    acct: v.activeAccountId ? String(v.activeAccountId).slice(0, 4) + "\u2026" : null,
    linked: v.linked,
    base: v.base,
    bal: v.balance,
    eq: v.equity,
    cur: v.currency,
    step: v.step,
    steps: v.steps,
    complete: v.complete,
    mnote: v.monthNote,
    next: v.nextTarget,
    rem: v.remaining,
    profit: v.current && v.current.profit,
    lots: v.current && v.current.lots,
    tps: v.tps,
    stats: v.stats,
    openCount: v.openCount,
    openPnl: v.openPnl,
    closed: (v.closed || []).slice(0, 5),
    accts: (v.accounts || []).map((a) => [a.name, a.status, a.selected]),
    auto: v.auto,
  };
}
const h = await jget("/health");
console.log("health:", h.status, h.text.slice(0, 320));
const pg = await jget("/trade-plan");
console.log("page:", pg.status, pg.text.length, pg.text.includes("Not financial advice."), pg.text.includes("Trade Plan"));
const main = await jget("/");
console.log("main has link:", main.text.includes('href="/trade-plan"'));
const g = await jget("/api/trade-plan");
console.log("GET before:", JSON.stringify(sum(JSON.parse(g.text))).slice(0, 500));
const s = await jpost("/api/trade-plan/sync", {});
console.log("sync status:", s.status);
try {
  console.log("sync:", JSON.stringify(sum(JSON.parse(s.text))));
} catch (e) {
  console.log("sync raw:", s.text.slice(0, 300));
}
const s2 = await jpost("/api/trade-plan/sync", {});
try {
  console.log("sync again:", JSON.stringify(sum(JSON.parse(s2.text)).sync));
} catch (e) {
  console.log("sync again raw:", s2.text.slice(0, 200));
}
const s3 = await fetch(base + "/api/trade-plan/sync", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
console.log("sync no auth:", s3.status);
const s4 = await fetch(base + "/api/trade-plan/sync");
console.log("GET sync:", s4.status);
