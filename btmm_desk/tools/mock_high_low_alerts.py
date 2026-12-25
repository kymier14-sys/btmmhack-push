#!/usr/bin/env python3
"""Preview: High Low Alerts dashboard (3 design options) + Peak Formations rename.

User request (2026-12-25):
  "the btmm tracker needs to be renamed to simply peak formations. then the
   dashboard for btmm alerts just needs to be high low alerts and reconfigure
   the dashboard to where it only shows toggles to receive alerts for last
   week's high and low last month's high and low and 15 minutes Asian range
   high and low touches. we can still keep the status where it says beyond or
   armd, even if so please give me design my cups of what we can do before we
   build."
User rule: show a picture with 3 options first; nothing gets built until the
user picks.

Drawing only (not a phone screenshot, no app or server change):
  Option 1 - switches on top, one card per pair (three level lines each)
  Option 2 - one board per alert type (switch in each board header)
  Option 3 - compact 3-switch strip + HIGH/LOW matrix per pair
Bottom: the Peak Formations rename header + what all three options share.

Writes shots/preview_high_low_alerts_options.png. Not financial advice.
"""
import os
from functools import lru_cache

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"
DB = os.path.join(FD, "DejaVuSans-Bold.ttf")
DR = os.path.join(FD, "DejaVuSans.ttf")

Z = 1.5  # px per dp on the phone drawings
PHONE_W, PHONE_H = 393, 790  # dp (CSS px on the phone page)

# page colours (same as alerts/worker.mjs PAGE_HTML)
BG = (11, 18, 32)
PANEL = (16, 26, 45)
LINE = (29, 43, 68)
TEXT = (230, 237, 246)
SUB = (138, 160, 189)
DIM = (127, 149, 179)
HEAD = (184, 212, 245)
BLUE = (77, 163, 255)
BTN_BG = (23, 50, 90)
BTN_BR = (43, 78, 130)
GOLD = (207, 169, 60)
AMBER = (232, 196, 104)

SHEET_BG = (9, 16, 28)
COL_BG = (15, 24, 39)
COL_LINE = (34, 52, 78)
SHEET_TEXT = (232, 240, 250)
SHEET_DIM = (150, 166, 188)
SHEET_GOLD = (255, 226, 140)

BADGE = {
    "ARMED": ((19, 51, 92), (140, 196, 255)),
    "FIRED": ((74, 52, 16), (255, 207, 112)),
    "BEYOND": ((59, 22, 32), (255, 157, 176)),
}
BADGE_DIM = {
    "ARMED": ((26, 40, 64), (108, 128, 158)),
    "FIRED": ((46, 38, 24), (142, 120, 82)),
    "BEYOND": ((43, 24, 31), (140, 104, 116)),
}

SYMS = set("\u2192\u203a\u25be")  # arrow, single angle quote, small down triangle


# ------------------------------------------------------------------ fonts
@lru_cache(maxsize=None)
def font_for(size_dp, bold, sym):
    px = max(5, int(round(size_dp * Z)))
    if sym:
        return ImageFont.truetype(DB if bold else DR, max(5, int(round(px * 0.95))))
    return ImageFont.truetype(RB if bold else RR, px)


@lru_cache(maxsize=None)
def sfont(px, bold=False):
    return ImageFont.truetype(RB if bold else RR, px)


def runs(text):
    out, cur = [], ""
    for ch in text:
        if ch in SYMS:
            if cur:
                out.append((cur, False))
                cur = ""
            out.append((ch, True))
        else:
            cur += ch
    if cur:
        out.append((cur, False))
    return out


# ---------------------------------------------------------------- phone canvas
class Phone:
    def __init__(self):
        self.w = int(round(PHONE_W * Z))
        self.h = int(round(PHONE_H * Z))
        self.img = Image.new("RGB", (self.w, self.h), BG)
        self.d = ImageDraw.Draw(self.img)

    # --- measuring
    def _tw_px(self, text, size, bold=False):
        return sum(font_for(size, bold, sym).getlength(seg) for seg, sym in runs(text))

    def tw(self, text, size, bold=False):
        return self._tw_px(text, size, bold) / Z

    # --- drawing
    def rect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(
            [round(x0 * Z), round(y0 * Z), round(x1 * Z), round(y1 * Z)],
            radius=round(r * Z),
            fill=fill,
            outline=outline,
            width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def hline(self, x0, x1, y, color, width=1.0):
        self.d.line(
            [(round(x0 * Z), round(y * Z)), (round(x1 * Z), round(y * Z))],
            fill=color,
            width=max(1, int(round(width * Z))),
        )

    def text(self, x, y, s, size, fill, bold=False, anchor="lm"):
        wpx = self._tw_px(s, size, bold)
        if anchor in ("mm", "cm"):
            cx = x * Z - wpx / 2.0
        elif anchor in ("rm",):
            cx = x * Z - wpx
        else:
            cx = x * Z
        for seg, sym in runs(s):
            f = font_for(size, bold, sym)
            self.d.text((cx, y * Z), seg, font=f, fill=fill, anchor="lm")
            cx += f.getlength(seg)


# ------------------------------------------------------------- small widgets
def draw_logo(p, x, y, w=40.0, h=35.0):
    """Small company logo drawing (white tile, orange + blue zigzag)."""
    p.rect(x, y, x + w, y + h, r=w * 0.2, fill=(255, 255, 255))
    lw = max(2, int(round(2.0 * Z)))
    d = p.d
    d.line(
        [(x * Z + w * Z * 0.26, y * Z + h * Z * 0.52), (x * Z + w * Z * 0.48, y * Z + h * Z * 0.25),
         (x * Z + w * Z * 0.56, y * Z + h * Z * 0.45), (x * Z + w * Z * 0.74, y * Z + h * Z * 0.20)],
        fill=(241, 90, 36), width=lw, joint="curve",
    )
    d.line(
        [(x * Z + w * Z * 0.20, y * Z + h * Z * 0.82), (x * Z + w * Z * 0.44, y * Z + h * Z * 0.55),
         (x * Z + w * Z * 0.55, y * Z + h * Z * 0.76), (x * Z + w * Z * 0.78, y * Z + h * Z * 0.48)],
        fill=(43, 169, 224), width=max(2, lw - 1), joint="curve",
    )


def badge_w(p, state):
    return p.tw(state, 9.5, True) + 10.0


def badge(p, x, ymid, state, dim=False):
    w = badge_w(p, state)
    h = 15.5
    bg, tx = (BADGE_DIM if dim else BADGE)[state]
    p.rect(x, ymid - h / 2, x + w, ymid + h / 2, r=h / 2, fill=bg)
    p.text(x + w / 2, ymid - 0.2, state, 9.5, tx, True, "mm")
    return w


def draw_switch(p, x, y, on, w=46.0, h=24.0):
    if on:
        p.rect(x, y, x + w, y + h, r=h / 2, fill=(37, 132, 76), outline=(62, 192, 112), width=0.9)
        knob = h - 5.0
        p.rect(x + w - 2.5 - knob, y + 2.5, x + w - 2.5, y + 2.5 + knob, r=knob / 2, fill=(255, 255, 255))
        p.text(x + 7, y + h / 2, "ON", 8.5, (255, 255, 255), True, "lm")
    else:
        p.rect(x, y, x + w, y + h, r=h / 2, fill=(28, 41, 63), outline=(58, 78, 108), width=0.9)
        knob = h - 5.0
        p.rect(x + 2.5, y + 2.5, x + 2.5 + knob, y + 2.5 + knob, r=knob / 2, fill=(154, 171, 194))
        p.text(x + w - 6, y + h / 2, "OFF", 8.0, (174, 190, 212), True, "rm")


def hl_cell(p, x, ymid, letter, price, state, dim=False):
    """H price [BADGE] or L price [BADGE] in one row."""
    p.text(x, ymid, letter, 9, DIM, True, "lm")
    px = x + 9.5
    p.text(px, ymid, price, 11.5, (112, 131, 156) if dim else TEXT, True, "lm")
    px += p.tw(price, 11.5, True) + 4.0
    badge(p, px, ymid, state, dim)


# ----------------------------------------------------------------- data
# price, last week H/L, last month H/L, Asia 15m H/L
PAIRS = [
    ("GBPUSD", "1.26715", {
        "LW": ("1.26840", "ARMED", "1.26550", "ARMED"),
        "LM": ("1.27210", "FIRED", "1.26020", "ARMED"),
        "AS": ("1.27280", "ARMED", "1.27080", "BEYOND"),
    }),
    ("EURUSD", "1.15405", {
        "LW": ("1.15030", "BEYOND", "1.14620", "ARMED"),
        "LM": ("1.15890", "FIRED", "1.14970", "FIRED"),
        "AS": ("1.15480", "ARMED", "1.15210", "ARMED"),
    }),
    ("GBPJPY", "187.420", {
        "LW": ("187.850", "ARMED", "186.900", "ARMED"),
        "LM": ("188.300", "FIRED", "186.400", "ARMED"),
        "AS": ("187.900", "ARMED", "187.100", "ARMED"),
    }),
]
LEVELS = [("LW", "Last week", "Last week high & low", "H1 box · high touch and low touch", "H1 box"),
          ("LM", "Last month", "Last month high & low", "H8 box · high touch and low touch", "H8 box"),
          ("AS", "Asian range", "Asian range 15m high & low", "M15 · 00:00\u201307:00 UTC · high and low touches", "M15 00\u201307 UTC")]


# ------------------------------------------------------------- shared header
def draw_phone_header(p):
    draw_logo(p, 16, 13)
    x = 66.0
    ymid = 30.5
    p.text(x, ymid, "BTMMHACK", 18, BLUE, True, "lm")
    x += p.tw("BTMMHACK", 18, True)
    p.text(x, ymid, " \u00b7 High Low Alerts", 18, TEXT, True, "lm")
    p.text(16, 59, "E8 Markets candles \u00b7 checked every 2 min \u00b7 12 pairs", 12, SUB, False, "lm")
    p.text(16, 75, "ARMED = waiting \u00b7 FIRED = touched \u00b7 BEYOND = 25+ pips past", 12, SUB, False, "lm")
    label = "Enable sound + browser alerts"
    bw = p.tw(label, 12.5, False) + 20
    p.rect(16, 88, 16 + bw, 117, r=8, fill=BTN_BG, outline=BTN_BR, width=1)
    p.text(16 + bw / 2, 102.5, label, 12.5, TEXT, False, "mm")
    p.text(16 + bw + 11, 102.5, "Peak Formations \u2192", 12, BLUE, False, "lm")
    p.text(16, 130, "last check 15s ago", 11, DIM, False, "lm")
    p.hline(0, PHONE_W, 143, LINE, 1)
    return 153.0


def section_head(p, y, left, chip=True):
    p.text(12, y + 11, left, 14, HEAD, True, "lm")
    if chip:
        label = "Pairs (12) \u203a"
        w = p.tw(label, 11, True) + 14
        x0 = 381 - w
        p.rect(x0, y, 381, y + 22, r=7, fill=BTN_BG, outline=BTN_BR, width=1)
        p.text((x0 + 381) / 2, y + 11, label, 11, TEXT, True, "mm")


def draw_recent(p, y):
    p.text(12, y + 10, "Recent alerts", 14, HEAD, True, "lm")
    items = [
        ("14:32 ET", "GBPUSD touched last month high 1.27210", BADGE["FIRED"][1]),
        ("13:58 ET", "EURUSD touched last month low 1.14970", BADGE["BEYOND"][1]),
    ]
    yy = y + 24
    for tm, txt, col in items:
        p.rect(12, yy, 381, yy + 28, r=9, fill=PANEL, outline=LINE, width=1)
        p.rect(12, yy + 5, 15, yy + 23, r=1.5, fill=col)
        p.text(22, yy + 14, tm, 10.5, DIM, False, "lm")
        p.text(22 + p.tw(tm, 10.5, False) + 7, yy + 14, txt, 11, TEXT, False, "lm")
        yy += 33
    return yy


# ------------------------------------------------------------ option 1
def draw_pair_card_rows(p, cy, pair, dim_groups=()):
    sym, price, d = pair
    p.rect(12, cy, 381, cy + 114, r=12, fill=PANEL, outline=LINE, width=1)
    p.text(24, cy + 21, sym, 16, TEXT, True, "lm")
    p.text(369, cy + 21, price, 16, TEXT, True, "rm")
    for i, (key, _short, _long, _sub, _s) in enumerate(LEVELS):
        ymid = cy + 50 + 24 * i
        dim = key in dim_groups
        label = {"LW": "LAST WEEK", "LM": "LAST MONTH", "AS": "ASIA 15M"}[key]
        p.text(24, ymid, label, 9.5, DIM, True, "lm")
        hg = d[key]
        hl_cell(p, 90, ymid, "H", hg[0], hg[1], dim)
        hl_cell(p, 228, ymid, "L", hg[2], hg[3], dim)
        if i < 2:
            p.hline(24, 369, cy + 62 + 24 * i, (24, 36, 56), 0.8)
    return cy + 114


def phone_option1():
    p = Phone()
    y = draw_phone_header(p)
    py0 = y
    ph = 199.0
    p.rect(12, py0, 381, py0 + ph, r=12, fill=PANEL, outline=LINE, width=1)
    p.text(24, py0 + 20, "Alerts to receive", 14, HEAD, True, "lm")
    p.text(369, py0 + 20, "3 of 3 on", 11, DIM, False, "rm")
    ry = py0 + 36
    for i, (_key, _short, long_lab, sub, _s) in enumerate(LEVELS):
        p.text(24, ry + 15, long_lab, 13.5, TEXT, True, "lm")
        p.text(24, ry + 33, sub, 11, SUB, False, "lm")
        draw_switch(p, 323, ry + 12, True)
        if i < 2:
            p.hline(23, 370, ry + 50, LINE, 0.9)
        ry += 51
    y2 = py0 + ph + 10
    section_head(p, y2, "Status")
    cy = y2 + 30
    cy = draw_pair_card_rows(p, cy, PAIRS[0])
    cy += 10
    cy = draw_pair_card_rows(p, cy, PAIRS[1])
    cy += 6
    p.text(196.5, cy + 10, "\u2026 10 more pairs", 11, DIM, False, "mm")
    cy += 26
    draw_recent(p, cy)
    return p


# ------------------------------------------------------------ option 2
def draw_board(p, y, idx, on=True):
    key, short, long_lab, sub, _s = LEVELS[idx]
    h = 139.0
    dim = not on
    p.rect(12, y, 381, y + h, r=12, fill=PANEL, outline=LINE, width=1)
    p.text(24, y + 21, long_lab, 14, (162, 178, 200) if dim else TEXT, True, "lm")
    p.text(24, y + 39, sub, 11, SUB, False, "lm")
    draw_switch(p, 323, y + 11, on)
    ry = y + 56
    for pair in PAIRS:
        sym, _price, d = pair
        ymid = ry + 11
        p.text(24, ymid, sym, 11.5, (112, 131, 156) if dim else TEXT, True, "lm")
        hg = d[key]
        hl_cell(p, 86, ymid, "H", hg[0], hg[1], dim)
        hl_cell(p, 228, ymid, "L", hg[2], hg[3], dim)
        ry += 22
    if on:
        p.text(24, y + 130, "All 12 pairs \u25be", 11, BLUE, False, "lm")
    else:
        p.text(24, y + 130, "Alerts off \u00b7 status still updates", 10.5, AMBER, False, "lm")
    return y + h


def phone_option2():
    p = Phone()
    y = draw_phone_header(p)
    section_head(p, y, "Status by alert type")
    y += 28
    y = draw_board(p, y, 0, True)
    y += 10
    y = draw_board(p, y, 1, True)
    y += 10
    y = draw_board(p, y, 2, False)
    y += 10
    draw_recent(p, y)
    return p


# ------------------------------------------------------------ option 3
def draw_matrix_card(p, cy, pair, dim_groups=()):
    sym, price, d = pair
    p.rect(12, cy, 381, cy + 134, r=12, fill=PANEL, outline=LINE, width=1)
    p.text(24, cy + 21, sym, 16, TEXT, True, "lm")
    p.text(369, cy + 21, price, 16, TEXT, True, "rm")
    hx0, hx1 = 92.0, 227.5
    lx0, lx1 = 232.5, 369.0
    p.text((hx0 + hx1) / 2, cy + 41, "HIGH", 9, DIM, True, "mm")
    p.text((lx0 + lx1) / 2, cy + 41, "LOW", 9, DIM, True, "mm")
    for i, (key, _short, _long, _sub, _s) in enumerate(LEVELS):
        y0 = cy + 50 + 26 * i
        ym = y0 + 12.5
        dim = key in dim_groups
        label = {"LW": "LAST WEEK", "LM": "LAST MONTH", "AS": "ASIA 15M"}[key]
        p.text(24, ym, label, 9, DIM, True, "lm")
        hg = d[key]
        for (x0, x1, val, state) in ((hx0, hx1, hg[0], hg[1]), (lx0, lx1, hg[2], hg[3])):
            p.rect(x0, y0, x1, y0 + 25, r=6,
                   fill=(14, 21, 34) if dim else (12, 21, 37),
                   outline=(21, 32, 52) if dim else (23, 38, 60), width=0.8)
            p.text(x0 + 8, ym, val, 11.5, (112, 131, 156) if dim else TEXT, True, "lm")
            bw = badge_w(p, state)
            badge(p, x1 - 6 - bw, ym, state, dim)
    return cy + 134


def phone_option3():
    p = Phone()
    y = draw_phone_header(p)
    py0 = y
    ph = 124.0
    p.rect(12, py0, 381, py0 + ph, r=12, fill=PANEL, outline=LINE, width=1)
    p.text(24, py0 + 18, "Alerts to receive", 13.5, HEAD, True, "lm")
    p.text(369, py0 + 18, "tap to switch", 10.5, DIM, False, "rm")
    cells = [("Last week", "high & low", "H1 box", True),
             ("Last month", "high & low", "H8 box", True),
             ("Asian range", "15m high & low", "M15 00\u201307 UTC", False)]
    gap = 8.0
    cw = (345.0 - 2 * gap) / 3.0
    for i, (l1, l2, sub, on) in enumerate(cells):
        cx0 = 24 + i * (cw + gap)
        cx1 = cx0 + cw
        cx = (cx0 + cx1) / 2
        if on:
            p.rect(cx0, py0 + 34, cx1, py0 + 114, r=10, fill=(12, 27, 25), outline=(35, 102, 66), width=1)
            txtcol = TEXT
        else:
            p.rect(cx0, py0 + 34, cx1, py0 + 114, r=10, fill=(12, 22, 39), outline=(32, 48, 72), width=1)
            txtcol = (150, 168, 192)
        draw_switch(p, cx - 23, py0 + 41, on)
        p.text(cx, py0 + 80, l1, 11, txtcol, True, "mm")
        p.text(cx, py0 + 93, l2, 11, txtcol, True, "mm")
        p.text(cx, py0 + 105.5, sub, 9, DIM, False, "mm")
    y2 = py0 + ph + 10
    section_head(p, y2, "Status")
    cy = y2 + 30
    cy = draw_matrix_card(p, cy, PAIRS[0], dim_groups=("AS",))
    cy += 10
    cy = draw_matrix_card(p, cy, PAIRS[1], dim_groups=("AS",))
    cy += 6
    p.text(196.5, cy + 10, "\u2026 10 more pairs", 11, DIM, False, "mm")
    cy += 26
    draw_recent(p, cy)
    return p


# ----------------------------------------------------------------- sheet text
def swwrap(text, px, maxw, bold=False):
    f = sfont(px, bold)
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if not cur or f.getlength(t) <= maxw:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def bullets_height(items, px, maxw, lh=21, gap=8):
    h = 0
    for it in items:
        h += len(swwrap(it, px, maxw - 16)) * lh + gap
    return h


def draw_bullets(d, x, y, items, px, fill, maxw, lh=21, gap=8):
    for it in items:
        d.text((x, y), "\u2022", font=sfont(px, True), fill=SHEET_GOLD, anchor="la")
        for line in swwrap(it, px, maxw - 16):
            d.text((x + 16, y), line, font=sfont(px, False), fill=fill, anchor="la")
            y += lh
        y += gap
    return y


def draw_para(d, x, y, text, px, fill, maxw, lh=21, gap=9, bold=False):
    for line in swwrap(text, px, maxw, bold):
        d.text((x, y), line, font=sfont(px, bold), fill=fill, anchor="la")
        y += lh
    return y + gap


# --------------------------------------------------------------------- sheet
CAPTIONS = {
    1: ("OPTION 1 \u2014 Switches first, cards by pair",
        "One panel with the three switches. Each pair card shows three lines: last week, last month, Asia 15m. "
        "Each line has the HIGH and LOW price with its ARMED / FIRED / BEYOND badge. Simple to read; the page is a little longer."),
    2: ("OPTION 2 \u2014 One board per alert type",
        "Each alert type has its own board, with its switch in the board header and its pair rows under it. "
        "An OFF board dims and says that status still updates. Longest page, but each switch sits next to the levels it controls."),
    3: ("OPTION 3 \u2014 Compact switch strip + HIGH / LOW matrix",
        "Three small switches in one strip. Each pair has a compact matrix of HIGH / LOW cells per level. Shortest page. "
        "Asia 15m is shown OFF so you can see the dim look."),
}

RENAME_ITEMS = [
    "Page title, header and links become \u201cPeak Formations\u201d (was \u201cADR & Peak Formation Tracker\u201d).",
    "Link on the alerts page: \u201cPeak Formations \u2192\u201d (was \u201cADR & Peak tracker \u2192\u201d). The back button on the tracker page becomes \u201cHigh Low Alerts\u201d.",
    "Page content stays the same: Market Maker table, ADR ladder, events and legend.",
    "Widget title (2-page dashboard, page 2): \u201cBTMM \u00b7 TRACKER\u201d \u2192 \u201cBTMM \u00b7 PEAKS\u201d (short, fits the cell) or \u201cBTMM \u00b7 PEAK FORMATIONS\u201d (may cut off). Page 1 \u201cBTMM \u00b7 ALERTS\u201d can stay or become \u201cBTMM \u00b7 HIGH LOW\u201d. Tell me your pick.",
]

COMMON_ITEMS = [
    "Page name: \u201cBTMMHACK \u00b7 High Low Alerts\u201d (was \u201cPair Chart Alerts\u201d). The old single ALERTS ON/OFF button is replaced by the three switches.",
    "One switch per level pair: last week high + low, last month high + low, Asian range 15m high + low. Each switch covers HIGH and LOW together for all 12 selected pairs.",
    "Switches only control phone alerts. Status keeps updating: ARMED = waiting for a touch, FIRED = touched, BEYOND = 25+ pips past.",
    "Pair picker stays behind the \u201cPairs (12) \u203a\u201d button. Widget chip-size sliders leave this page (move to the Pattern Agent page or the app). Recent alerts stay at the bottom.",
    "Page sync: turning the page on one 2 Page Dashboard widget (left / right arrow) turns every 2 Page Dashboard widget to the same page. One saved page for all of them, like the BOX switch.",
    "The 15m Asian range alerts are new: today that card is charts only. The build comes after you pick.",
]


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    phones = {1: phone_option1(), 2: phone_option2(), 3: phone_option3()}

    margin, gutter, top = 26, 22, 104
    col_w = phones[1].w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter

    # caption heights
    cap_px, cap_lh = 15, 21
    cap_h = {}
    for k, (_t, body) in CAPTIONS.items():
        cap_h[k] = len(swwrap(body, cap_px, col_w - 28)) * cap_lh
    col_h = 16 + 26 + 20 + 10 + phones[1].h + 12 + max(cap_h.values()) + 18

    y_cols = top
    y_bottom = y_cols + col_h + 26

    # bottom panels
    left_w = 760
    right_w = (W - 2 * margin) - left_w - 20
    pad = 20
    lx = margin + pad
    # left: rename panel content height
    l_y = pad + 24  # heading
    l_y = 56 + 110 + 16  # mini header block
    # measure body
    body_h = 0
    body_px, body_lh = 14, 20
    for it in RENAME_ITEMS:
        body_h += len(swwrap(it, body_px, left_w - 2 * pad)) * body_lh + 8
    left_h = pad + 24 + 16 + 110 + 16 + 12 + body_h + 12

    r_x = lx + left_w + 20
    r_y = pad + 24 + 16
    common_px, common_lh = 14, 20
    common_h = bullets_height(COMMON_ITEMS, common_px, right_w - 2 * pad, common_lh, 8)
    right_h = r_y + common_h + pad - 4

    bottom_h = max(left_h, right_h)
    H = y_bottom + bottom_h + 34 + 44

    sheet = Image.new("RGB", (W, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    # title
    d.text((margin, 32), "High Low Alerts dashboard \u2014 3 design options (preview drawing, not a phone screenshot)",
           font=sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "Names: BTMM alerts dashboard \u2192 High Low Alerts  \u00b7  ADR & Peak Formation tracker \u2192 Peak Formations  \u00b7  "
                         "design only: nothing is built until you pick option 1, 2 or 3.",
           font=sfont(15, False), fill=SHEET_DIM, anchor="lm")

    # columns
    fC = sfont(20, True)
    fL = sfont(12, True)
    fB = sfont(cap_px, False)
    for i, k in enumerate((1, 2, 3)):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        title, body = CAPTIONS[k]
        d.text((x0 + 14, y0 + 16), title, font=fC, fill=SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 46), "HIGH LOW ALERTS  \u00b7  MOBILE PAGE 393 dp  \u00b7  preview drawing",
               font=fL, fill=SHEET_DIM, anchor="la")
        ph_img = phones[k].img
        # rounded mask for the phone page
        mask = Image.new("L", (ph_img.width, ph_img.height), 0)
        md = ImageDraw.Draw(mask)
        md.rounded_rectangle([0, 0, ph_img.width - 1, ph_img.height - 1], radius=round(16 * Z), fill=255)
        px0 = x0 + (col_w - ph_img.width) // 2
        py0 = y0 + 72
        sheet.paste(ph_img, (px0, py0), mask)
        d.rounded_rectangle([px0, py0, px0 + ph_img.width - 1, py0 + ph_img.height - 1],
                            radius=round(16 * Z), outline=COL_LINE, width=2)
        yy = py0 + ph_img.height + 12
        for line in swwrap(body, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh

    # ---- bottom left panel: rename ----
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + bottom_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((lx, y0 + pad), "RENAME \u2014 THE TRACKER BECOMES PEAK FORMATIONS",
           font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    my0 = y0 + pad + 24 + 16
    d.rounded_rectangle([lx, my0, lx + left_w - 2 * pad, my0 + 110], radius=12, fill=BG, outline=COL_LINE, width=2)
    # mini tracker header
    draw_logo_px(d, lx + 16, my0 + 14, 44, 38)
    tx = lx + 16 + 44 + 10
    d.text((tx, my0 + 33), "BTMMHACK", font=sfont(21, True), fill=BLUE, anchor="lm")
    tw_ = sfont(21, True).getlength("BTMMHACK")
    d.text((tx + tw_, my0 + 33), " \u00b7 Peak Formations", font=sfont(21, True), fill=SHEET_TEXT, anchor="lm")
    d.text((lx + 16, my0 + 67), "E8 15m + 1m candles \u00b7 checked every 2 minutes \u00b7 ADR(14) from rolled-up days \u00b7 all times ET",
           font=sfont(12, False), fill=SHEET_DIM, anchor="lm")
    bw = sfont(12, True).getlength("High Low Alerts") + 20
    d.rounded_rectangle([lx + 16, my0 + 80, lx + 16 + bw, my0 + 104], radius=7, fill=BTN_BG, outline=BTN_BR, width=1)
    d.text((lx + 16 + bw / 2, my0 + 92), "High Low Alerts", font=sfont(12, True), fill=SHEET_TEXT, anchor="mm")
    d.text((lx + 16 + bw + 10, my0 + 92), "back to the alerts page", font=sfont(11, False), fill=SHEET_DIM, anchor="lm")

    by = my0 + 110 + 16
    for it in RENAME_ITEMS:
        by = draw_para(d, lx, by, it, body_px, (214, 226, 240), left_w - 2 * pad, body_lh, 8)

    # ---- bottom right panel: common ----
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + bottom_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((r_x, y0 + pad), "COMMON TO ALL 3 OPTIONS", font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    draw_bullets(d, r_x, y0 + pad + 24 + 16, COMMON_ITEMS, common_px, (214, 226, 240), right_w - 2 * pad, common_lh, 8)

    # footer
    foot = ("Preview drawing only. Pick option 1, 2 or 3, or mix them (for example option 1 switches with option 3 cards). "
            "Nothing on the phone or server changes until you pick. Not financial advice.")
    d.text((margin, H - 34), foot, font=sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_high_low_alerts_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


def draw_logo_px(d, x, y, w, h):
    d.rounded_rectangle([x, y, x + w, y + h], radius=w * 0.2, fill=(255, 255, 255))
    d.line([(x + w * 0.26, y + h * 0.52), (x + w * 0.48, y + h * 0.25),
            (x + w * 0.56, y + h * 0.45), (x + w * 0.74, y + h * 0.20)],
           fill=(241, 90, 36), width=3, joint="curve")
    d.line([(x + w * 0.20, y + h * 0.82), (x + w * 0.44, y + h * 0.55),
            (x + w * 0.55, y + h * 0.76), (x + w * 0.78, y + h * 0.48)],
           fill=(43, 169, 224), width=3, joint="curve")


if __name__ == "__main__":
    main()
