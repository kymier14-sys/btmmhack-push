#!/usr/bin/env python3
"""Pattern Agent infographic: capabilities + rule set (PIL drawing, not a screenshot).

Built from the live code: alerts/pattern_library.mjs (18 shapes, 219 marked
screenshots) and alerts/pattern_agent.mjs (v3.25: bot, checks, blend, grading,
coach, dashboard, widget). Palette = the app / /pattern dashboard (page
#09101C, card #101B2B, border #263A59, gold #CFA93C, blue #2E7BD6, green
#2E9E44, red #C0392B, bright blue #1E86E0). Writes
shots/pattern_agent_capabilities_rules.png. Research only, not financial
advice.
"""
import os

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")

PAGE = (9, 16, 28)
CARD = (16, 27, 43)
CARD2 = (21, 33, 50)
BORDER = (38, 58, 89)
GOLD = (207, 169, 60)
INK = (18, 22, 29)
HOT = (30, 134, 224)
GREEN = (46, 158, 68)
RED = (192, 57, 43)
WHITE = (255, 255, 255)
TXT = (236, 242, 250)
SOFT = (208, 220, 236)
LEAD = (245, 214, 120)      # bold lead-in text
MUTED = (142, 162, 188)
DIM = (104, 124, 150)
RED_TXT = (255, 148, 138)
GREEN_TXT = (110, 220, 132)
GOLD_TXT = (224, 190, 108)
HOT_TXT = (124, 205, 255)

W = 1800
M = 56
GAP = 34
COLW = (W - 2 * M - GAP) // 2  # 827

_fonts = {}


def F(size, bold=False):
    key = (round(size, 1), bold)
    if key not in _fonts:
        name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
        _fonts[key] = ImageFont.truetype(os.path.join(FD, name), max(6, int(round(size))))
    return _fonts[key]


def seg(text, bold=False, color=SOFT):
    return (text, bold, color)


def lead(a, b, c=LEAD):
    """Bold gold lead-in + soft body text."""
    return [seg(a, True, c), seg(" " + b, False, SOFT)]


def draw_rich(d, x, y, maxw, segs, size=19.0, lh=1.36, draw=True):
    """Word-wrapped text with bold / colour runs; returns y below the block."""
    toks = []
    for text, bold, color in segs:
        for w in text.split():
            toks.append((w, bold, color))
    lines = []
    cur = []
    curw = 0.0
    for word, bold, color in toks:
        f = F(size, bold)
        ww = d.textlength(word, font=f)
        sp = d.textlength(" ", font=f)
        if cur and curw + sp + ww > maxw:
            lines.append(cur)
            cur = []
            curw = 0.0
        if cur:
            curw += sp
        cur.append((word, bold, color, ww, sp))
        curw += ww
    if cur:
        lines.append(cur)
    yy = y
    if draw:
        for ln in lines:
            xx = x
            first = True
            for word, bold, color, ww, sp in ln:
                if not first:
                    xx += sp
                d.text((xx, yy), word, font=F(size, bold), fill=color, anchor="la")
                xx += ww
                first = False
            yy += size * lh
    else:
        yy = y + len(lines) * size * lh
    return yy


# ---------- setup library (alerts/pattern_library.mjs) ----------

LIB_COLS = [
    [
        ("TYP1", "SHORT", False),
        ("TYP2", "SHORT", False),
        ("TYP3", "SHORT", False),
        ("22 setup (style 22)", "SHORT", False),
        ("Box trade (box trap)", "SHORT · mirror", True),
        ("Trap", "SHORT · mirror", True),
        ("Stop hunt", "SHORT · mirror", True),
        ("Peak formation (1 PFH)", "SHORT", False),
        ("Weekly sell template", "SHORT", False),
    ],
    [
        ("Half bat", "SHORT", False),
        ("W-V-V-M (wolf wave)", "SHORT · mirror", True),
        ("ATS wave", "SHORT · mirror", True),
        ("iD50 move", "SHORT", False),
        ("3-day cycle (3DC)", "SHORT", False),
        ("Double / triple top", "SHORT", False),
        ("Head & shoulders", "SHORT", False),
        ("Brinks trade", "SHORT", False),
        ("Reversal", "SHORT · mirror", True),
    ],
]
LIB_ROW = 34


def draw_lib(d, x, y, w, draw):
    subw = (w - 22) // 2
    for j, col in enumerate(LIB_COLS):
        x0 = x + j * (subw + 22)
        for i, (name, tag, mirror) in enumerate(col):
            ry = y + i * LIB_ROW
            if draw:
                if i % 2 == 0:
                    d.rounded_rectangle([x0 - 6, ry - 2, x0 + subw + 2, ry + LIB_ROW - 6], radius=6, fill=(20, 32, 49))
                d.text((x0 + 4, ry + LIB_ROW / 2 - 5), name, font=F(17.5, True), fill=TXT, anchor="lm")
                d.text((x0 + subw - 4, ry + LIB_ROW / 2 - 5), tag, font=F(13.5, True),
                       fill=GOLD_TXT if mirror else RED_TXT, anchor="rm")
    return y + 9 * LIB_ROW + 2


def body(d, x, y, w, items, draw):
    size = 19.0
    for kind, val in items:
        if kind == "b":  # bullet
            if draw:
                d.ellipse([x + 2, y + size * 0.45, x + 9, y + size * 0.45 + 7], fill=HOT)
            y = draw_rich(d, x + 22, y, w - 22, val, size, 1.36, draw)
            y += 8
        elif kind == "p":  # paragraph, no bullet
            y = draw_rich(d, x, y, w, val, size, 1.36, draw)
            y += 8
        elif kind == "sub":  # gold sub-heading
            y += 6
            if draw:
                d.text((x, y), val, font=F(19, True), fill=GOLD, anchor="la")
            y += 30
        elif kind == "gap":
            y += val
        elif kind == "lib":
            y = draw_lib(d, x, y, w, draw)
        elif kind == "formula":
            y += 2
            if draw:
                d.rounded_rectangle([x, y, x + w, y + 64], radius=12, fill=(11, 24, 40), outline=HOT, width=2)
                d.text((x + w / 2, y + 32), val, font=F(23, True), fill=HOT_TXT, anchor="mm")
            y += 64 + 12
    return y - 8


def card(d, x, y, w, num, title, items, draw=True, fill=CARD):
    pad = 22
    inner = w - 2 * pad
    head = 44
    b0 = y + pad + head
    b1 = body(d, x + pad, b0, inner, items, False)
    bh = b1 - b0
    total = pad + head + bh + pad - 6
    if draw:
        d.rounded_rectangle([x, y, x + w, y + total], radius=16, fill=fill, outline=BORDER, width=2)
        d.rounded_rectangle([x + pad, y + pad, x + pad + 30, y + pad + 30], radius=8, fill=GOLD)
        d.text((x + pad + 15, y + pad + 15), str(num), font=F(18, True), fill=INK, anchor="mm")
        d.text((x + pad + 42, y + pad + 15), title, font=F(21, True), fill=WHITE, anchor="lm")
        body(d, x + pad, y + pad + head, inner, items, True)
    return y + total


def bar(d, x, y, w, title, draw=True):
    h = 46
    if draw:
        d.rounded_rectangle([x, y, x + w, y + h], radius=11, fill=GOLD)
        d.text((x + 20, y + h / 2), title, font=F(23, True), fill=INK, anchor="lm")
    return y + h


# ---------- content: capabilities (left column) ----------

CAPS = [
    ("1", "AUTO BOT", [
        ("b", lead("Pairs:", "the pairs of the Pattern Agent widgets on the home screen. Max 12.")),
        ("b", lead("Time frames:", "M15 (15 min) · H1 (1 hour) · H8 (8 hours). The dashboard switches each one on or off.")),
        ("b", lead("Side filter:", "Buy + sell · Buy only (LONG) · Sell only (SHORT).")),
        ("b", lead("When:", "on each closed candle of an enabled time frame. The dashboard and the widget show the next scan time (ET).")),
        ("b", lead("Budget:", "120 AI scans per hour (auto + manual). A failed scan marks the bar as done.")),
    ]),
    ("2", "ON DEMAND", [
        ("b", lead("ANALYZE:", "tap the widget to scan that pair and its selected time frame now. Every widget of the same pair and TF updates.")),
        ("b", lead("Dashboard:", "“Scan enabled now” scans all enabled pairs and TFs. “Replay 6 older cuts” tests cuts 8 / 20 / 32 / 44 / 56 / 68 bars back and saves nothing.")),
    ]),
    ("3", "DASHBOARD /pattern", [
        ("b", lead("Main table:", "one row for each pair × time frame: BIAS · SETUP · PROB · RECORD · SCAN ET · NOTE.")),
        ("b", lead("Open scans:", "live price, pips from entry, progress to TP, bars left.")),
        ("b", lead("More:", "scan history (last 20), record overall / by time frame / by setup, recent graded scans, coach lessons.")),
    ]),
    ("4", "WIDGET + PHONE", [
        ("b", lead("Table card:", "SYMBOL | TF | BIAS | PROB | RECORD, M15 / H1 / H8 keys, ANALYZE and the next-scan hint. A TF the bot skips shows grey “H1 off”.")),
        ("b", lead("Mini card:", "when the widget is small (under 162 dp wide or 174 dp high): SYMBOL | BIAS | NOTE | TF | ANALYZE.")),
        ("b", lead("Phone alert:", "one alert for each new LONG / SHORT of a widget pair. Tap it to open /pattern.")),
        ("b", lead("Pair Chart M15:", "dashed Entry (blue) / TP (green) / SL (red) lines for the latest bot M15 signal (max 48 h old, candles chart only).")),
    ]),
    ("5", "GRADES + COACH", [
        ("b", lead("Grade:", "every saved LONG / SHORT gets a real result from the candles: TP, SL, NONE or NODATA.")),
        ("b", lead("Weekly coach:", "Sunday from 10:00 UTC with 5+ new graded scans. It writes max 6 short lessons that go into the next scans.")),
    ]),
    ("6", "LIMITS", [
        ("b", lead("Research only:", "no orders and no position sizes.")),
        ("b", lead("Not a verified record:", "the shapes are study notes from 219 hand-marked screenshots.")),
        ("b", lead("Fixed model:", "the AI model is pre-trained and does not change between calls. Lessons are text only.")),
    ]),
    ("7", "WHAT THE CARD SHOWS (examples)", [
        ("b", [seg("LONG:", True, GREEN_TXT), seg(" green cell LONG · setup · 72 % · record 6/9. Note: “W · second leg off 1.27296 · TP 1.28130 (+45.5) · SL 1.27420 (−25.5) · 10:25 ET”.", False, SOFT)]),
        ("b", [seg("SHORT:", True, RED_TXT), seg(" red cell SHORT · setup · probability · record. Same note format, for example “M · second leg”.", False, SOFT)]),
        ("b", [seg("NO SETUP:", True, MUTED), seg(" grey cell. Note: “no clean setup · <reason> · HH:MM ET”, “side filter: LONG only · HH:MM ET” or “<setup> · record 2/7 · no trade · HH:MM ET”.", False, SOFT)]),
        ("b", [seg("ERROR:", True, RED_TXT), seg(" red cell. Note: “AI reply failed checks: LONG needs sl < live < tp” or “AI reply timed out” (after 110 s).", False, SOFT)]),
        ("b", [seg("OFF / BUSY:", True, GOLD_TXT), seg(" grey “H1 off” with “bot off for H1 · tap ANALYZE to scan now”; bright blue “READING” and “✦ ANALYZING…” while a scan runs.", False, SOFT)]),
    ]),
    ("8", "GOOD TO KNOW", [
        ("b", lead("Closed candles only:", "72 candles, min 24. An old scan without a TF counts as H1.")),
        ("b", lead("Pairs follow widgets:", "removing the last Pattern Agent widget stops the bot; removing a pair drops its signals.")),
        ("b", lead("Settings:", "switching a time frame or the side filter keeps the latest signals.")),
        ("b", lead("Alerts:", "a new LONG / SHORT of a widget pair, max 15 min old. Older signals are marked seen without a popup.")),
        ("b", lead("One budget:", "the 120 AI scans per hour are shared by the bot, ANALYZE and replay.")),
    ]),
]

# ---------- content: rule set (right column) ----------

RULES = [
    ("1", "WHAT IT SEES (one pair, one time frame)", [
        ("b", lead("Chart:", "the last 72 closed candles [t, o, h, l, c] of M15, H1 or H8. Min 24 closed candles.")),
        ("b", lead("Price:", "live = (bid + ask) / 2 now. lastClose is only the last closed candle.")),
        ("b", lead("Boxes:", "last week high / low (H1 chart) and last month high / low (H8 chart).")),
        ("b", lead("Asia box (M15 only):", "00:00–07:00 UTC (19:00–02:00 ET): high, low, 50 % mid, pips, forming flag.")),
        ("b", lead("Also:", "ADR 14, day open, 24-bar swing high / low, pip size, price precision, side filter, horizon bars.")),
    ]),
    ("2", "SETUP LIBRARY — 18 shapes from 219 marked screenshots", [
        ("lib", None),
        ("sub", "CORE READS"),
        ("b", lead("TYP1:", "sweep above the box high → big fall through the box and low → small retest at the box low → SHORT. Target the box low; stop above the sweep high.")),
        ("b", lead("TYP2:", "cluster of highs at the box high → fall through the 50 % mid and the box low → retest at the box low → SHORT.")),
        ("b", lead("Box trade / Trap / Stop hunt:", "sweep a high or box edge, close back inside → SHORT toward the other side; stop above the sweep wick. Mirror at lows.")),
        ("b", lead("W second leg:", "sweep low → bounce → second leg holds above the low → LONG; stop under the W low.")),
        ("b", lead("M second leg:", "sweep high → pullback → second leg fails under the high → SHORT; stop above the M high.")),
        ("p", lead("All 18 shapes go into every brief with their full rule text. ", "Mirror = the same read at the other side of the range.", MUTED)),
    ]),
    ("3", "MUST-PASS CHECKS (bad reply = ERROR, never a signal)", [
        ("b", lead("Sides:", "LONG needs SL < live < TP. SHORT needs TP < live < SL.")),
        ("b", lead("Range:", "TP and SL must stay inside the 72-bar range ± 3× that range. from must be inside the 72-bar high / low.")),
        ("b", lead("Prob:", "whole number 50–95.")),
        ("b", lead("Forecast:", "exactly 5 candles [o, h, l, c]; h ≥ max(o, c); l ≤ min(o, c); not flat; stays in a sane range; starts within 1 range of live; ends nearer TP than SL.")),
        ("b", lead("Retry:", "one retry with the failed check. If it fails again → ERROR.")),
        ("b", lead("NO SETUP:", "no clean setup · target already behind live · other side of the side filter → NONE.")),
    ]),
    ("4", "PROBABILITY SHOWN", [
        ("formula", "shown = (6 × AI prob + 100 × TP-first) ÷ (6 + graded)"),
        ("b", lead("Record pick:", "use the setup's own record from 3 graded scans; before that, the overall record.")),
        ("b", lead("NO SETUP:", "shown below 50 % → NO SETUP. A setup with 6+ graded and hit rate 50 % or less → NO SETUP.")),
        ("b", lead("Clamp:", "the shown number stays in 50–95 %.")),
    ]),
    ("5", "GRADING — real candles, closed bars after the scan", [
        ("b", lead("Result:", "TP first → TP. SL first → SL. One candle that touches both → SL.")),
        ("b", lead("Horizon:", "96 M15 = 24 h · 24 H1 = 1 day · 24 H8 = 8 days.")),
        ("b", lead("Other:", "neither level reached → NONE. Still running → OPEN. No chart data after 2 days → NODATA.")),
        ("b", lead("Forecast:", "scored after 5 closed bars: error in pips and direction right / wrong.")),
    ]),
    ("6", "WEEKLY COACH", [
        ("b", lead("When:", "Sunday at 10:00 UTC or later, with 5+ new graded scans.")),
        ("b", lead("What:", "one AI call writes max 6 lessons (100 chars or less); the last 10 sets are kept.")),
        ("b", lead("Limit:", "text only. The coach cannot change the checks, the library, TP or SL.")),
    ]),
]

# ---------- flow band ----------

FLOW = [
    ("1", "TRIGGER", "A closed candle of an enabled TF (M15 / H1 / H8), or tap ANALYZE."),
    ("2", "BRIEF", "72 closed candles, levels, Asia box, 18 setup rules, real record, lessons."),
    ("3", "AI ANSWER", "bias (LONG / SHORT / NONE), setup, prob 50–95, from, TP, SL, next 5 candles."),
    ("4", "CHECKS", "Prices vs live, from inside the chart, forecast shape. One retry, else ERROR."),
    ("5", "FILTER + BLEND", "Side filter. Shown prob = blend with the real record. Below 50 % → NO SETUP."),
    ("6", "OUTPUT", "Widget card / mini card, phone alert, /pattern row, M15 Entry / TP / SL lines."),
    ("7", "GRADE + COACH", "Real candles: TP / SL / NONE. The weekly coach writes up to 6 lessons."),
]


def flow_band(d, x, y, w, draw=True):
    n = len(FLOW)
    gap = 12
    bw = (w - gap * (n - 1)) / n
    pad = 16
    # measure tallest box
    heights = []
    for _, _, txt in FLOW:
        lines_y = draw_rich(d, 0, 0, bw - 2 * pad, [seg(txt)], 15.0, 1.34, False)
        heights.append(52 + (lines_y - 0) + pad - 4)
    bh = max(heights)
    if draw:
        for i, (num, title, txt) in enumerate(FLOW):
            bx = x + i * (bw + gap)
            d.rounded_rectangle([bx, y, bx + bw, y + bh], radius=14, fill=CARD2, outline=BORDER, width=2)
            d.rounded_rectangle([bx + pad, y + pad, bx + pad + 26, y + pad + 26], radius=13, fill=HOT)
            d.text((bx + pad + 13, y + pad + 13), num, font=F(15, True), fill=WHITE, anchor="mm")
            d.text((bx + pad + 34, y + pad + 13), title, font=F(15.5, True), fill=GOLD_TXT, anchor="lm")
            draw_rich(d, bx + pad, y + pad + 40, bw - 2 * pad, [seg(txt, False, SOFT)], 15.0, 1.34, True)
            if i < n - 1:
                ax = bx + bw + gap / 2
                ay = y + bh / 2
                d.polygon([(ax - 5, ay - 7), (ax + 5, ay), (ax - 5, ay + 7)], fill=GOLD)
    return y + bh


def main():
    d = ImageDraw.Draw(Image.new("RGB", (W, 3600), PAGE))
    img = Image.new("RGB", (W, 3600), PAGE)
    d = ImageDraw.Draw(img)

    # ----- header -----
    y = 44
    d.rounded_rectangle([M, y + 4, M + 8, y + 66], radius=4, fill=GOLD)
    d.text((M + 26, y - 4), "PATTERN AGENT", font=F(46, True), fill=GOLD, anchor="la")
    d.text((M + 26, y + 50), "Capabilities & rule set", font=F(32, True), fill=WHITE, anchor="la")
    sub = "Research desk tool · App v3.25 (versionCode 47) · 24 Dec 2026 · M15 default"
    d.text((M + 28, y + 98), sub, font=F(17.5), fill=MUTED, anchor="la")

    # right-side rule badge
    bw, bh = 560, 84
    bx, by = W - M - bw, y + 10
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=14, fill=(24, 21, 12), outline=GOLD, width=2)
    d.text((bx + bw / 2, by + 26), "RESEARCH ONLY · NO ORDERS", font=F(20, True), fill=GOLD_TXT, anchor="mm")
    d.text((bx + bw / 2, by + 56), "No position sizes · Not financial advice", font=F(17), fill=SOFT, anchor="mm")

    y = 190

    # ----- two columns -----
    xl = M
    xr = M + COLW + GAP
    yl = bar(d, xl, y, COLW, "CAPABILITIES — WHAT IT DOES")
    yr = bar(d, xr, y, COLW, "RULE SET — HOW IT DECIDES")
    yl += 18
    yr += 18
    for num, title, items in CAPS:
        yl = card(d, xl, yl, COLW, num, title, items) + 16
    for num, title, items in RULES:
        yr = card(d, xr, yr, COLW, num, title, items) + 16

    ycols = max(yl, yr) - 16

    # ----- flow band -----
    yf = ycols + 16
    yf = bar(d, M, yf, W - 2 * M, "ONE SCAN — STEP BY STEP") + 14
    yf = flow_band(d, M, yf, W - 2 * M) + 26

    # ----- footer -----
    d.line([M, yf, W - M, yf], fill=BORDER, width=2)
    yf += 16
    d.text((M, yf), "Research only · not an order system · not financial advice · shapes are study notes, not verified results.",
           font=F(17, True), fill=GOLD_TXT, anchor="la")
    d.text((M, yf + 28), "Drawn from alerts/pattern_library.mjs and alerts/pattern_agent.mjs (24 Dec 2026). Preview drawing, not a phone screenshot.",
           font=F(15.5), fill=MUTED, anchor="la")
    H = int(yf + 28 + 26 + 30)

    out = img.crop((0, 0, W, H))
    path = os.path.join(os.path.dirname(__file__), "..", "..", "shots", "pattern_agent_capabilities_rules.png")
    out.save(path)
    print("wrote", os.path.abspath(path), out.size)


if __name__ == "__main__":
    main()
