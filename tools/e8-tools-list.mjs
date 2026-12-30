// List the E8 MCP tool names, descriptions and input fields. Read only: no
// tool is called here and the key is never printed. Run on the phone.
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
const res = await fetch("https://trade.e8markets.com/api/mcp", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: "Bearer " + key,
  },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
});
const text = await res.text();
let d;
try {
  d = JSON.parse(text);
} catch (_) {
  console.log("non-json HTTP " + res.status + ": " + text.slice(0, 200));
  process.exit(1);
}
if (d.error) {
  console.log("error: " + (d.error.message || JSON.stringify(d.error)));
  process.exit(1);
}
const tools = (d.result && d.result.tools) || [];
console.log("tools " + tools.length);
for (const t of tools) {
  const s = String(t.description || "").replace(/\s+/g, " ").slice(0, 300);
  const schema = t.inputSchema || {};
  const props = Object.keys(schema.properties || {});
  const req = schema.required || [];
  console.log("\n" + t.name);
  console.log("  desc: " + s);
  console.log("  required: " + req.join(", "));
  console.log("  fields: " + props.join(", "));
}
