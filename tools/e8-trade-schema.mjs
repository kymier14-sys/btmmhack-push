// Print the E8 order tool schemas and safe read-only account limits. This
// script places no order. It never prints the API key or full account ids.
// Run on the phone: node ~/e8-trade-schema.mjs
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
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: "Bearer " + key,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  const text = await res.text();
  let d;
  try {
    d = JSON.parse(text);
  } catch (_) {
    return { __http: res.status, __text: text.slice(0, 200) };
  }
  if (d.error) return { __error: d.error.message || JSON.stringify(d.error) };
  return d.result || d;
}
async function tool(name, args) {
  const r = await rpc("tools/call", { name, arguments: args });
  if (r && r.__error) return r;
  const p = r && r.content && r.content[0] && r.content[0].text;
  if (typeof p !== "string") return { __empty: JSON.stringify(r).slice(0, 200) };
  try {
    return JSON.parse(p);
  } catch (_) {
    return { __raw: p.slice(0, 400) };
  }
}
function maskId(v) {
  if (typeof v !== "string") return v;
  return v.length > 8 ? v.slice(0, 4) + "…" + v.slice(-2) : "...";
}
function safe(v, depth = 0) {
  if (v === null || v === undefined) return v;
  if (Array.isArray(v)) return v.slice(0, 5).map((x) => safe(x, depth + 1));
  if (typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) {
      const x = v[k];
      if (/^(id|accountId|account_id|positionId|login|name|email|userId|clientOrderId)$/i.test(k)) o[k] = typeof x === "string" ? maskId(x) : x;
      else if (depth > 4) o[k] = typeof x;
      else o[k] = safe(x, depth + 1);
    }
    return o;
  }
  return v;
}

const tl = await rpc("tools/list", {});
const tools = (tl && tl.tools) || [];
const want = [
  "e8_order_place",
  "e8_order_cancel",
  "e8_position_close",
  "e8_positions_close_all",
  "e8_account_limits",
  "e8_trade_asset_get",
];
for (const name of want) {
  const t = tools.find((x) => x.name === name);
  if (!t) continue;
  console.log("\n== " + name);
  console.log(String(t.description || "").replace(/\s+/g, " "));
  console.log(JSON.stringify(t.inputSchema || {}, null, 2));
}

const accs = await tool("e8_accounts_list", {});
const list = Array.isArray(accs) ? accs : (accs && (accs.accounts || accs.data || accs.result)) || [];
console.log("\n== accounts (safe)");
console.log(JSON.stringify(safe(list), null, 2));
const all = Array.isArray(accs) ? accs : [];
const first = all.find((a) => /^SIM-/i.test(String(a.id || a.accountId || ""))) || all[0];
const aid = first ? String(first.id || first.accountId || "") : "";
console.log("\n== picked account: " + (aid ? maskId(aid) + " of " + all.length : "none"));
if (aid) {
  console.log("\n== e8_account_limits (safe)");
  const lim = await tool("e8_account_limits", { accountId: aid });
  console.log(JSON.stringify(safe(lim), null, 2));
  console.log("\n== e8_positions_list (safe)");
  const pos = await tool("e8_positions_list", { accountId: aid });
  console.log(JSON.stringify(safe(pos), null, 2));
}
console.log("\n== e8_trade_asset_get GBPUSD (safe)");
console.log(JSON.stringify(safe(await tool("e8_trade_asset_get", { symbol: "GBPUSD" })), null, 2));
