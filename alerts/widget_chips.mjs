// Widget chip text size settings (2026-12-25, widget v3.27, Option A chips).
//
// The main web page (/ , worker.mjs PAGE_HTML) has a "Widget chip text sizes"
// panel: one slider per chip button, in percent of the new default size
// (100 % = Option A). The home screen widget app reads GET /api/chip-settings
// every 30 s (Api.fetchChipSettings) and multiplies its base chip text sizes by
// pct / 100.
//
// Stored in its own KV key (widgetChips); it never touches the trading state
// and places no orders. Read only research UI. Not financial advice.

export const WIDGET_CHIPS_KEY = "widgetChips";
export const WIDGET_CHIPS_V = 1;
export const CHIP_MIN = 70;
export const CHIP_MAX = 140;
export const CHIP_STEP = 5;

/** Chip names (same keys the widget app asks for: Api.chipMul(ctx, name)). */
export const CHIP_NAMES = ["tf", "live", "sync", "type", "patTf", "patAn"];

/** 100 % = the Option A base sizes of the widget app. */
export const CHIP_DEFAULTS = { tf: 100, live: 100, sync: 100, type: 100, patTf: 100, patAn: 100 };

/** Labels used by the page and the logs. */
export const CHIP_LABELS = {
  tf: "Chart time frame chip (M15 / H1 / H8)",
  live: "Chart LIVE chip",
  sync: "Chart SYNC chip",
  type: "Chart bottom button (Candles / Renko / Range / P&F)",
  patTf: "Pattern Agent time frame cells (M15 / H1 / H8)",
  patAn: "Pattern Agent ANALYZE button",
};

/** Clean percent values: 70..140, step 5, missing or bad -> 100. */
export function cleanChipSizes(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const k of CHIP_NAMES) {
    let v = Number(src[k]);
    if (!Number.isFinite(v)) v = CHIP_DEFAULTS[k];
    v = Math.round(v / CHIP_STEP) * CHIP_STEP;
    if (v < CHIP_MIN) v = CHIP_MIN;
    if (v > CHIP_MAX) v = CHIP_MAX;
    out[k] = v;
  }
  return out;
}

export function emptyWidgetChips() {
  return { v: WIDGET_CHIPS_V, sizes: { ...CHIP_DEFAULTS }, updatedAt: 0 };
}

/** Saved chip settings from KV key widgetChips (defaults when nothing is saved). */
export async function readWidgetChips(env) {
  let raw = null;
  try {
    raw = await env.ALERTS.get(WIDGET_CHIPS_KEY, "json");
  } catch (_) {}
  const out = emptyWidgetChips();
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    out.sizes = cleanChipSizes(raw.sizes);
    out.updatedAt = Number(raw.updatedAt) || 0;
  }
  return out;
}

/** GET /api/chip-settings reply (and the reply of a saved POST). */
export function chipsView(doc) {
  const d = doc && doc.sizes ? doc : emptyWidgetChips();
  return {
    ok: true,
    sizes: cleanChipSizes(d.sizes),
    defaults: { ...CHIP_DEFAULTS },
    min: CHIP_MIN,
    max: CHIP_MAX,
    step: CHIP_STEP,
    updatedAt: Number(d.updatedAt) || 0,
  };
}

/**
 * Apply a POST body { sizes: { tf: 110, ... } } to the doc (in place).
 * Missing keys keep their saved value; bad numbers -> error; out of range is
 * clamped and rounded to the step. Returns { ok, sizes } or { ok: false, err }.
 */
export function applyChipSettings(doc, body, now) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !body.sizes || typeof body.sizes !== "object" || Array.isArray(body.sizes)) {
    return { ok: false, err: "Bad request: send { sizes: { tf: 110, live: 100, sync: 100, type: 100, patTf: 100, patAn: 100 } }." };
  }
  const raw = body.sizes;
  const cur = doc && doc.sizes ? cleanChipSizes(doc.sizes) : { ...CHIP_DEFAULTS };
  let touched = 0;
  for (const k of CHIP_NAMES) {
    if (raw[k] === undefined || raw[k] === null) continue;
    const v = Number(raw[k]);
    if (!Number.isFinite(v)) {
      return { ok: false, err: "Bad request: " + k + " must be a number (percent, " + CHIP_MIN + "-" + CHIP_MAX + ")." };
    }
    cur[k] = v;
    touched++;
  }
  if (!touched) return { ok: false, err: "Bad request: no chip sizes in the request." };
  const clean = cleanChipSizes(cur);
  doc.v = WIDGET_CHIPS_V;
  doc.sizes = clean;
  doc.updatedAt = now;
  return { ok: true, sizes: clean };
}
