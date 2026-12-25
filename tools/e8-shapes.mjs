// Print the SHAPE of the E8 MCP payloads the trade plan sync reads.
// Runs on the phone: node ~/e8-shapes.mjs . Never prints the API key.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = path.join(os.homedir(), "btmmhack-server");
let key = process.env.E8_API_KEY || "";
if (!key) {
  for (const f of ["env", ".env"]) {
    try {
      const txt = fs.readFileSync(path.join(dir, f), "utf8");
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
  try {
    d = JSON.parse(text);
  } catch (_) {
    return { __http: res.status, __text: String(text).slice(0, 160) };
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
    return { __raw: p.slice(0, 240) };
  }
}
function shape(v, depth = 0) {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return v.length ? [shape(v[0], depth + 1)] : [];
  if (typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) o[k] = depth > 3 ? typeof v[k] : shape(v[k], depth + 1);
    return o;
  }
  return typeof v;
}
const SECRET_KEYS = /^(id|accountid|account_id|uuid|login|name|accountname|email|userid|user_id|ticket|dealId|positionId|orderId|clientId|groupId)$/i;
function sample(v, depth = 0) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.length > 24 ? v.slice(0, 4) + "…(" + v.length + ")" : v;
  if (typeof v !== "object") return v;
  if (Array.isArray(v)) return v.length ? [sample(v[0], depth + 1)] : [];
  const o = {};
  for (const k of Object.keys(v)) {
    const x = v[k];
    if (typeof x === "string" && SECRET_KEYS.test(k)) o[k] = x.length > 24 ? x.slice(0, 4) + "…(" + x.length + ")" : x.length > 4 ? x.slice(0, 2) + "…" : "…";
    else if (depth > 3) o[k] = typeof x;
    else o[k] = sample(x, depth + 1);
  }
  return o;
}
function show(tag, r) {
  if (r && (r.__error || r.__http || r.__raw || r.__empty)) {
    console.log("== " + tag + " -> " + JSON.stringify(r).slice(0, 240));
    return null;
  }
  console.log("== " + tag + " shape: " + JSON.stringify(shape(r)).slice(0, 1400));
  console.log("   sample: " + JSON.stringify(sample(r)).slice(0, 1400));
  return r;
}

const tl = await rpc("tools/list", {});
const tools = tl && Array.isArray(tl.tools) ? tl.tools.map((t) => t.name) : [];
console.log("== tools (" + tools.length + "): " + tools.filter((n) => /e8_(accounts|account_info|positions|orders|account_limits)/.test(n)).join(", "));
const accs = show("e8_accounts_list", await tool("e8_accounts_list", {}));
const list = Array.isArray(accs) ? accs : (accs && (accs.accounts || accs.data || accs.result)) || [];
const sim = list.find((a) => /^SIM-/i.test(String(a.id || a.accountId || ""))) || list[0];
const aid = sim ? String(sim.id || sim.accountId || sim.account_id || "") : "";
console.log("== picked account: " + (aid ? aid.slice(0, 4) + "…(" + aid.length + ")" : "none") + " of " + list.length);
if (aid) {
  show("e8_account_info", await tool("e8_account_info", { accountId: aid }));
  show("e8_positions_list", await tool("e8_positions_list", { accountId: aid }));
  show("e8_orders_list FILLED p1", await tool("e8_orders_list", { accountId: aid, status: "FILLED", page: 1, pageSize: 5 }));
  show("e8_orders_list SETTLED p1", await tool("e8_orders_list", { accountId: aid, status: "SETTLED", page: 1, pageSize: 5 }));
  show("e8_orders_list (no status) p1", await tool("e8_orders_list", { accountId: aid, page: 1, pageSize: 5 }));
}
