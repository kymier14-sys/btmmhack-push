// Read-only E8 trade recon for the trade panel design. Places no order.
// Never prints the key. Run on the phone.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let key = process.env.E8_API_KEY || "";
if (!key) {
  for (const f of ["env", ".env"]) {
    try {
      const txt = fs.readFileSync(path.join(os.homedir(), "btmmhack-server", f), "utf8");
      for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/^\s*E8_API_KEY\s*=\s*(.*)$/);
        if (m) key = m[1].trim().replace(/^['"]|['"]$/g, "");
      }
    } catch (_) {}
  }
}
if (!key) {
  console.log("no E8 key found");
  process.exit(1);
}
const URL = "https://trade.e8markets.com/api/mcp";
let nextId = 1;
async function rpc(method, params) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + key },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  const text = await res.text();
  let d;
  try { d = JSON.parse(text); } catch (_) { return { __http: res.status, __text: text.slice(0, 200) }; }
  if (d.error) return { __error: d.error.message || JSON.stringify(d.error) };
  return d.result || d;
}
async function tool(name, args) {
  const r = await rpc("tools/call", { name, arguments: args });
  if (r && r.__error) return r;
  const p = r && r.content && r.content[0] && r.content[0].text;
  if (typeof p !== "string") return { __empty: JSON.stringify(r).slice(0, 200) };
  try { return JSON.parse(p); } catch (_) { return { __raw: p.slice(0, 400) }; }
}

const accs = await tool("e8_accounts_list", {});
const list = Array.isArray(accs) ? accs : (accs && accs.accounts) || [];
console.log("== accounts: " + list.length);
for (const a of list) {
  const num = String(a.accountNumber || "");
  console.log("- " + num.replace(/[A-Z0-9]{4}$/, "****") + " | " + a.status + " | " + (num.startsWith("SIM-") ? "SIM" : "LIVE?") + " | balance " + (a.balance != null ? Number(a.balance).toFixed(2) : "?"));
}
const active = list.find((a) => String(a.status).toUpperCase() === "ACTIVE");
const aid = active ? String(active.accountId || active.id || "") : "";
console.log("active: " + (active ? active.accountNumber : "none"));
if (!aid) process.exit(0);

const tmRes = await fetch("http://127.0.0.1:8787/api/trade-manager");
let watch = [];
try {
  const tm = await tmRes.json();
  watch = (tm.watch || []).map((w) => w.e8).filter(Boolean);
} catch (_) {}
if (!watch.length) watch = ["GBPUSD", "EURUSD", "NSDQ", "XAUUSD", "BTCUSD"];
console.log("\n== watch pairs: " + watch.join(", "));
for (const sym of watch) {
  const a = await tool("e8_trade_asset_get", { symbol: sym });
  console.log("- " + sym + " | " + JSON.stringify({ class: a.class, minSize: a.minSize, sizePrecision: a.sizePrecision, pricePrecision: a.pricePrecision, tickSize: a.tickSize, lastPrice: a.lastPrice, isMarketOpen: a.isMarketOpen, nextOpenLabel: a.nextOpenLabel, error: a.__error || a.__raw || undefined }));
}
console.log("\n== recent orders (safe fields)");
const o = await tool("e8_orders_list", { accountId: aid, page: 1, pageSize: 3 });
const ol = Array.isArray(o) ? o : (o && (o.orders || o.items || o.rows)) || [];
console.log("shape keys: " + JSON.stringify(Object.keys(o || {})));
for (const x of ol) {
  console.log("- " + JSON.stringify({ id: String(x.id || x.orderId || "").slice(0, 10) + "…", symbol: x.symbol, side: x.side, type: x.type, status: x.status, amount: x.amount || x.volume, clientOrderId: x.clientOrderId, createdAt: x.createdAt || x.created_at }));
}
