// Read-only E8 account check for the trade panel design: active account,
// limits, positions, and market status. Places no order. Never prints the key.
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
const active = list.find((a) => String(a.status).toUpperCase() === "ACTIVE");
const aid = active ? String(active.accountId || active.id || "") : "";
console.log("accounts: " + list.length + ", active: " + (active ? active.accountNumber + " (" + (String(active.accountNumber).startsWith("SIM-") ? "SIM" : "LIVE?") + ")" : "none"));
if (!aid) process.exit(0);
console.log("\n== account info");
console.log(JSON.stringify(await tool("e8_account_info", { accountId: aid }), null, 2));
console.log("\n== account limits");
console.log(JSON.stringify(await tool("e8_account_limits", { accountId: aid }), null, 2));
console.log("\n== positions");
console.log(JSON.stringify(await tool("e8_positions_list", { accountId: aid }), null, 2));
for (const sym of ["GBPUSD", "EURUSD", "NSDQ", "XAUUSD", "BTCUSD"]) {
  const a = await tool("e8_trade_asset_get", { symbol: sym });
  console.log("\n== asset " + sym + ": " + JSON.stringify({ symbol: a.symbol, class: a.class, minSize: a.minSize, sizePrecision: a.sizePrecision, pricePrecision: a.pricePrecision, tickSize: a.tickSize, lastPrice: a.lastPrice, isMarketOpen: a.isMarketOpen, nextOpenLabel: a.nextOpenLabel, error: a.__error || a.__raw || undefined }));
}
