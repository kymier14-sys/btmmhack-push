// Serves a saved copy of the Pattern Agent dashboard (/pattern HTML + the
// /api/pattern/bot reply captured from the phone server) on a local port, so
// the real page can be rendered in a desktop browser for a screenshot.
// Usage: node btmm_desk/tools/serve_pattern_page_capture.mjs <html> <bot.json> [port]
// Read-only: GET only, no POST. Not financial advice.
import http from "node:http";
import fs from "node:fs";

const htmlPath = process.argv[2];
const botPath = process.argv[3];
const port = Number(process.argv[4] || 8791);

http
  .createServer((req, res) => {
    const u = req.url.split("?")[0];
    if (u === "/" || u === "/pattern" || u === "/pattern.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(fs.readFileSync(htmlPath));
      return;
    }
    if (u === "/api/pattern/bot") {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(fs.readFileSync(botPath));
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  })
  .listen(port, "0.0.0.0", () => console.log("pattern capture on http://127.0.0.1:" + port + "/pattern"));
