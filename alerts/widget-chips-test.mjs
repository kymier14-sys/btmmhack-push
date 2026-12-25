#!/usr/bin/env node
// Widget chip text size settings test (2026-12-25, widget v3.27 Option A):
// alerts/widget_chips.mjs + worker.mjs routes GET/POST /api/chip-settings and
// the "Widget chip text sizes" panel on the main page (/). Offline, no network.
import worker from "./worker.mjs";
import {
  cleanChipSizes,
  applyChipSettings,
  emptyWidgetChips,
  chipsView,
  readWidgetChips,
  WIDGET_CHIPS_KEY,
  CHIP_DEFAULTS,
  CHIP_MIN,
  CHIP_MAX,
  CHIP_NAMES,
  CHIP_LABELS,
} from "./widget_chips.mjs";

let pass = 0;
let fail = 0;
function ok(name, cond, extra) {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log("FAIL " + name + (extra !== undefined ? " :: " + JSON.stringify(extra) : ""));
  }
}
function eq(name, got, want) {
  ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
}

function fakeKV(init) {
  const map = new Map(Object.entries(init || {}));
  return {
    map,
    async get(k, type) {
      const v = map.has(k) ? map.get(k) : null;
      if (v === null) return null;
      if (type === "json") return JSON.parse(v);
      return v;
    },
    async put(k, v) {
      map.set(k, String(v));
    },
    async delete(k) {
      map.delete(k);
    },
  };
}

const kv = fakeKV();
const env = { ALERTS: kv, UI_KEY: "k" };
async function call(path, init) {
  const r = await worker.fetch(new Request("http://phone.test" + path, init), env);
  const text = await r.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch (_) {}
  return { status: r.status, body, text };
}
const post = (body, headers) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...(headers || {}) },
  body: JSON.stringify(body),
});

// 1. pure helpers
eq("defaults: all 100 %", CHIP_DEFAULTS, { tf: 100, live: 100, sync: 100, type: 100, patTf: 100, patAn: 100 });
eq("names have labels", CHIP_NAMES.every((k) => typeof CHIP_LABELS[k] === "string" && CHIP_LABELS[k].length > 3), true);
eq("clean: empty / bad -> defaults", [cleanChipSizes(null), cleanChipSizes("x"), cleanChipSizes({})], [CHIP_DEFAULTS, CHIP_DEFAULTS, CHIP_DEFAULTS]);
eq("clean: clamps to 70..140 and rounds to 5", cleanChipSizes({ tf: 500, live: 1, sync: 112, type: 133, patTf: "120", patAn: 70 }), { tf: 140, live: 70, sync: 110, type: 135, patTf: 120, patAn: 70 });
eq("clean: bad number -> default", cleanChipSizes({ tf: "abc" }).tf, 100);
ok("range 70..140 step 5", CHIP_MIN === 70 && CHIP_MAX === 140, [CHIP_MIN, CHIP_MAX]);

{
  const doc = emptyWidgetChips();
  eq("empty doc", [doc.v, doc.sizes, doc.updatedAt], [1, CHIP_DEFAULTS, 0]);
  const bad = applyChipSettings(doc, { sizes: { tf: "abc" } }, 1000);
  eq("apply: bad number -> error, doc untouched", [bad.ok, typeof bad.err, doc.updatedAt, doc.sizes.tf], [false, "string", 0, 100]);
  const none = applyChipSettings(doc, { sizes: {} }, 1000);
  eq("apply: no sizes -> error", [none.ok, typeof none.err], [false, "string"]);
  const noBody = applyChipSettings(doc, { tf: 110 }, 1000);
  eq("apply: body without sizes -> error", noBody.ok, false);
  const good = applyChipSettings(doc, { sizes: { tf: 115, live: 90 } }, 1000);
  eq("apply: partial save keeps the rest", [good.ok, good.sizes, doc.updatedAt], [true, { tf: 115, live: 90, sync: 100, type: 100, patTf: 100, patAn: 100 }, 1000]);
  const v = chipsView(doc);
  eq("view: reply shape", [v.ok, v.sizes.tf, v.defaults.tf, v.min, v.max, v.step, v.updatedAt], [true,115,100,70,140,5,1000]);
}

// 2. routes
{
  const r = await call("/api/chip-settings");
  eq("GET /api/chip-settings: defaults", [r.status, r.body.ok, r.body.sizes, r.body.min, r.body.max, r.body.step], [200, true, CHIP_DEFAULTS, 70, 140, 5]);
  eq("GET: nothing saved in KV yet", kv.map.has(WIDGET_CHIPS_KEY), false);

  let w = await call("/api/chip-settings", post({ sizes: { tf: 115 } }));
  eq("POST without key -> 403, not saved", [w.status, w.body.ok, kv.map.has(WIDGET_CHIPS_KEY)], [403, false, false]);

  w = await call("/api/chip-settings", post({ sizes: { tf: 115 } }, { "x-ui-key": "wrong" }));
  eq("POST wrong key -> 403", [w.status, kv.map.has(WIDGET_CHIPS_KEY)], [403, false]);

  w = await call("/api/chip-settings", post({ sizes: { tf: 115, live: 90 } }, { "x-ui-key": "k" }));
  eq("POST page key: saves tf 115 live 90, rest 100", [w.status, w.body.ok, w.body.sizes], [200, true, { tf: 115, live: 90, sync: 100, type: 100, patTf: 100, patAn: 100 }]);
  eq("POST: saved in KV key widgetChips", JSON.parse(kv.map.get(WIDGET_CHIPS_KEY)).sizes, { tf: 115, live: 90, sync: 100, type: 100, patTf: 100, patAn: 100 });

  const g = await call("/api/chip-settings");
  eq("GET after save", [g.body.sizes.tf, g.body.sizes.live, typeof g.body.updatedAt === "number" && g.body.updatedAt > 0], [115, 90, true]);

  w = await call("/api/chip-settings", post({ sizes: { tf: 500, sync: 10, type: 112 } }, { "x-ui-key": "k" }));
  eq("POST clamps + rounds, keeps other saved values", [w.status, w.body.sizes], [200, { tf: 140, live: 90, sync: 70, type: 110, patTf: 100, patAn: 100 }]);

  w = await call("/api/chip-settings", post({ sizes: { tf: "abc" } }, { "x-ui-key": "k" }));
  eq("POST bad number -> 400", [w.status, w.body.ok, typeof w.body.error], [400, false, "string"]);

  w = await call("/api/chip-settings", post({}, { "x-ui-key": "k" }));
  eq("POST without sizes -> 400", w.status, 400);

  w = await call("/api/chip-settings", post({ sizes: { patTf: 130, patAn: 120 } }, { "x-btmm-local": "1" }));
  eq("POST loopback (phone app) without key -> saves patTf/patAn", [w.status, w.body.sizes.patTf, w.body.sizes.patAn, w.body.sizes.tf], [200, 130, 120, 140]);

  const doc = await readWidgetChips(env);
  eq("readWidgetChips: last saved", [doc.sizes.patTf, doc.sizes.patAn], [130, 120]);

  w = await call("/api/chip-settings", post({ sizes: { tf: 100, live: 100, sync: 100, type: 100, patTf: 100, patAn: 100 } }, { "x-ui-key": "k" }));
  eq("reset to 100 % saves defaults", [w.status, w.body.sizes], [200, CHIP_DEFAULTS]);
}

// 3. main page panel
{
  const r = await call("/");
  const html = r.text;
  eq("page / : 200 html", [r.status, html.includes("Widget chip text sizes")], [200, true]);
  ok("page: chip panel markup + ids", ['id="chipPanel"', 'id="chipRows"', 'id="chipSaveBtn"', 'id="chipResetBtn"', 'id="chipMsg"'].every((x) => html.includes(x)));
  ok("page: reads and saves /api/chip-settings", html.includes("fetch('/api/chip-settings'") && html.includes("method: 'POST'") && (html.match(/\/api\/chip-settings/g) || []).length >= 2);
  ok("page: six chip sliders 70..140 step 5", html.includes("CHIP_MIN = 70") && html.includes("CHIP_MAX = 140") && html.includes('step="5"') && html.includes("Pattern Agent ANALYZE button") && html.includes("Pattern Agent time frame cells"));
  ok("page: script has no nested template literal", !html.includes("${"));
  let jsOk = true;
  try {
    const si = html.indexOf("<script>") + 8;
    const sj = html.indexOf("</script>", si);
    new Function(html.slice(si, sj));
  } catch (e) {
    jsOk = false;
    console.log("page script error: " + e.message);
  }
  ok("page: main script parses", jsOk);
}

console.log("widget-chips-test: " + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
