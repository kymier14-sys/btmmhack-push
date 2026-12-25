#!/usr/bin/env python3
"""Preview: High Low Alerts widget (3 design options) + Peak Formations rename.

User request (2026-12-25):
  "I like option 3 for the high and Low dashboard but I was also speaking of the
   widget not really the website version but I like this design so we can keep
   it as well so I was asking you to make mockups for the widget"
Earlier in the same thread: the alerts dashboard becomes "High Low Alerts" with
3 switches (last week H/L, last month H/L, Asia 15m H/L), the status stays
(ARMED / FIRED / BEYOND), the tracker page becomes "Peak Formations", the
2 Page Dashboard widgets share one page, and the Pair Chart BOX chip needs the
double-tap rule. Web pick: Option 3 (kept).

This tool draws the 2 Page Dashboard widget (page 1, 270 x 320 dp, 4x5) with
three design options. Drawing only: no app, server or widget change, not a
phone screenshot. Writes shots/preview_high_low_widget_options.png.
Not financial advice.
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

Z = 2.2  # px per dp on the widget drawings
WID_W, WID_H = 270.0, 320.0  # dp: 4x5 default size of the 2 Page Dashboard widget

# sheet colours
SHEET_BG = (9, 16, 28)
COL_BG = (15, 24, 39)
COL_LINE = (34, 52, 78)
SHEET_TEXT = (232, 240, 250)
SHEET_DIM = (150, 166, 188)
SHEET_GOLD = (255, 226, 140)

# widget colours (res/values + Tracker.java / Dash.java)
W_BG = (24, 35, 47)       # #18232F
W_EDGE = (14, 22, 32)     # #0E1620
SLATE = (61, 75, 92)      # #3D4B5C
SYM = (46, 123, 214)      # #2E7BD6
DEEP = (31, 90, 168)      # #1F5AA8
GOLD = (207, 169, 60)     # #CFA93C
GOLD_TX = (18, 22, 29)    # #12161D
PINK = (226, 84, 154)     # #E2549A
PINK_TX = (20, 16, 24)    # #141018
GREEN = (46, 158, 68)     # #2E9E44
GREEN_TX = (126, 226, 168)  # #7EE2A8
GRAY = (85, 103, 124)     # #55677C
AMBER = (201, 148, 26)    # #C9941A
AMBER_TX = (18, 22, 29)
RED = (192, 57, 43)       # #C0392B
TXT = (242, 246, 251)     # #F2F6FB
FG_SYM = (244, 248, 252)  # #F4F8FC
OFF = (159, 176, 196)     # #9FB0C4
FOOT = (157, 178, 204)    # #9DB2CC

SYMS = set("\u2039\u203a\u21bb\u25be\u2192")  # < > refresh triangle arrow


def state_colors(st, alerts_on=True):
    if not alerts_on:
        return SLATE, OFF
    if st == "FIRED":
        return AMBER, AMBER_TX
    if st == "BEYOND":
        return RED, TXT
    if st == "ARMED":
        return DEEP, TXT
    return SLATE, OFF


def fmt_dist(v):
    r = round(v * 10.0) / 10.0
    if abs(r - round(r)) < 1e-9:
        s = str(int(round(r)))
    else:
        s = "%.1f" % r
    return ("+" if r >= 0 else "") + s


# price, and per level: (HIGH, HIGH state, HIGH dist pips, LOW, LOW state, LOW dist pips)
PAIRS = [
    ("GBPUSD", "1.26715", {
        "LW": ("1.26840", "ARMED", -12.5, "1.26550", "ARMED", 16.5),
        "LM": ("1.27260", "FIRED", -54.5, "1.26020", "ARMED", 69.5),
        "AS": ("1.27280", "ARMED", -56.5, "1.27080", "BEYOND", 36.5),
    }),
    ("EURUSD", "1.15405", {
        "LW": ("1.15030", "BEYOND", 37.5, "1.14620", "ARMED", 78.5),
        "LM": ("1.15890", "FIRED", -48.5, "1.14970", "FIRED", 43.5),
        "AS": ("1.15480", "ARMED", -7.5, "1.15210", "ARMED", 19.5),
    }),
    ("GBPJPY", "187.420", {
        "LW": ("187.850", "ARMED", -43.0, "186.900", "ARMED", 52.0),
        "LM": ("188.300", "FIRED", -88.0, "186.400", "ARMED", 102.0),
        "AS": ("187.900", "ARMED", -48.0, "187.100", "ARMED", 32.0),
    }),
    ("GBPNZD", "2.08420", {
        "LW": ("2.08600", "ARMED", -18.0, "2.08100", "ARMED", 32.0),
        "LM": ("2.09100", "FIRED", -68.0, "2.07800", "ARMED", 62.0),
        "AS": ("2.08550", "ARMED", -13.0, "2.08250", "ARMED", 17.0),
    }),
    ("GBPAUD", "1.92450", {
        "LW": ("1.92100", "BEYOND", 35.0, "1.91800", "ARMED", 65.0),
        "LM": ("1.93000", "ARMED", -55.0, "1.91700", "ARMED", 75.0),
        "AS": ("1.92600", "ARMED", -15.0, "1.92300", "ARMED", 15.0),
    }),
    ("GBPCHF", "1.11240", {
        "LW": ("1.11350", "ARMED", -11.0, "1.11000", "ARMED", 24.0),
        "LM": ("1.11600", "FIRED", -36.0, "1.10900", "ARMED", 34.0),
        "AS": ("1.11300", "ARMED", -6.0, "1.11100", "ARMED", 14.0),
    }),
    ("GER30", "24310.5", {
        "LW": ("24420.0", "ARMED", -109.5, "24210.0", "ARMED", 100.5),
        "LM": ("24680.0", "FIRED", -369.5, "23900.0", "ARMED", 410.5),
        "AS": ("24450.0", "ARMED", -139.5, "24260.0", "ARMED", 50.5),
    }),
    ("US30", "43250.0", {
        "LW": ("43400.0", "ARMED", -150.0, "42900.0", "ARMED", 350.0),
        "LM": ("43800.0", "FIRED", -550.0, "42700.0", "ARMED", 550.0),
        "AS": ("43320.0", "ARMED", -70.0, "43180.0", "ARMED", 70.0),
    }),
    ("NAS100", "20150.0", {
        "LW": ("20090.0", "BEYOND", 60.0, "19950.0", "ARMED", 200.0),
        "LM": ("20400.0", "FIRED", -250.0, "19800.0", "ARMED", 350.0),
        "AS": ("20180.0", "ARMED", -30.0, "20080.0", "ARMED", 70.0),
    }),
    ("WTI", "71.25", {
        "LW": ("70.90", "BEYOND", 35.0, "70.10", "ARMED", 115.0),
        "LM": ("72.80", "FIRED", -155.0, "69.50", "ARMED", 175.0),
        "AS": ("71.60", "ARMED", -35.0, "70.80", "ARMED", 45.0),
    }),
    ("XAUUSD", "2635.40", {
        "LW": ("2645.00", "ARMED", -96.0, "2620.00", "ARMED", 154.0),
        "LM": ("2668.00", "FIRED", -326.0, "2605.00", "ARMED", 304.0),
        "AS": ("2639.00", "ARMED", -36.0, "2630.00", "ARMED", 54.0),
    }),
    ("BTCUSD", "96250", {
        "LW": ("95800", "BEYOND", 450.0, "94100", "ARMED", 2150.0),
        "LM": ("98500", "FIRED", -2250.0, "93000", "ARMED", 3250.0),
        "AS": ("96500", "ARMED", -250.0, "95850", "ARMED", 400.0),
    }),
]

# switches (shown the same in all options; OFF for Asia to show the grey look)
LV = [("LW", "LAST WEEK", True), ("LM", "LAST MONTH", True), ("AS", "ASIA 15M", False)]
LVON = {k: on for k, _lab, on in LV}


# ------------------------------------------------------------------ fonts
@lru_cache(maxsize=None)
def font_for(sp, bold, sym):
    px = max(5, int(round(sp * Z)))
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


# -------------------------------------------------------------- widget canvas
class Wid:
    """One 2 Page Dashboard widget (or a strip of it) at Z px per dp."""

    def __init__(self, w_dp=WID_W, h_dp=WID_H, bg=COL_BG):
        self.w = int(round(w_dp * Z))
        self.h = int(round(h_dp * Z))
        self.img = Image.new("RGB", (self.w, self.h), bg)
        self.d = ImageDraw.Draw(self.img)

    def _tw_px(self, text, sp, bold):
        return sum(font_for(sp, bold, sym).getlength(seg) for seg, sym in runs(text))

    def tw(self, text, sp, bold=True):
        return self._tw_px(text, sp, bold) / Z

    def rect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(
            [round(x0 * Z), round(y0 * Z), round(x1 * Z), round(y1 * Z)],
            radius=round(r * Z),
            fill=fill,
            outline=outline,
            width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def text(self, x, y, s, sp, fill, bold=True, anchor="mm"):
        wpx = self._tw_px(s, sp, bold)
        if anchor in ("mm", "cm"):
            cx = x * Z - wpx / 2.0
        elif anchor == "rm":
            cx = x * Z - wpx
        else:
            cx = x * Z
        for seg, sym in runs(s):
            f = font_for(sp, bold, sym)
            self.d.text((cx, y * Z), seg, font=f, fill=fill, anchor="lm")
            cx += f.getlength(seg)


def cell(w, x0, y0, x1, y1, text, sp, bg, fg, bold=True):
    w.rect(x0, y0, x1, y1, fill=bg)
    if text:
        w.text((x0 + x1) / 2.0, (y0 + y1) / 2.0 - 0.15, text, sp, fg, bold, "mm")


def draw_logo(w, x, y, ww, hh):
    w.rect(x, y, x + ww, y + hh, r=min(ww, hh) * 0.22, fill=(255, 255, 255))
    d = w.d
    lw = max(2, int(round(0.8 * Z)))
    x0, y0, Wp, Hp = x * Z, y * Z, ww * Z, hh * Z
    d.line([(x0 + Wp * 0.25, y0 + Hp * 0.55), (x0 + Wp * 0.46, y0 + Hp * 0.27),
            (x0 + Wp * 0.56, y0 + Hp * 0.47), (x0 + Wp * 0.74, y0 + Hp * 0.22)],
           fill=(241, 90, 36), width=lw, joint="curve")
    d.line([(x0 + Wp * 0.20, y0 + Hp * 0.82), (x0 + Wp * 0.42, y0 + Hp * 0.56),
            (x0 + Wp * 0.54, y0 + Hp * 0.78), (x0 + Wp * 0.78, y0 + Hp * 0.50)],
           fill=(43, 169, 224), width=max(2, lw - 1), joint="curve")


def draw_topbar(w, title):
    """Top bar: < | refresh SYNC | [logo] title | > | LIVE (same weights as widget_dash.xml)."""
    x0, x1 = 5.0, 265.0
    y0, y1 = 5.0, 36.0
    gap = 2.0
    state_w = 46.0
    unit = ((x1 - x0) - state_w - 4 * gap) / (0.68 + 0.9 + 3.0 + 0.68)
    wp, ws, wt, wn = unit * 0.68, unit * 0.9, unit * 3.0, unit * 0.68
    x = x0
    cell(w, x, y0, x + wp, y1, "\u2039", 14, DEEP, TXT)
    x += wp + gap
    cell(w, x, y0, x + ws, y1, "\u21bb SYNC", 7.8, PINK, PINK_TX)
    x += ws + gap
    w.rect(x, y0, x + wt, y1, fill=GOLD)
    pad = 2.0
    logo_w = (wt - 2 * pad) * 0.45 / 3.45
    logo_h = logo_w * 68.0 / 78.0
    draw_logo(w, x + pad, (y0 + y1) / 2.0 - logo_h / 2.0, logo_w, logo_h)
    tx0, tx1 = x + pad + logo_w, x + wt - pad
    w.text((tx0 + tx1) / 2.0, (y0 + y1) / 2.0 - 0.2, title, 9.2, GOLD_TX, True, "mm")
    x += wt + gap
    cell(w, x, y0, x + wn, y1, "\u203a", 14, DEEP, TXT)
    x += wn + gap
    cell(w, x, y0, x + state_w, y1, "LIVE", 8.5, GREEN, GREEN_TX)


def draw_footer(w, text):
    w.text(135.0, 308.0, text, 8.0, FOOT, False, "mm")


def toggle_strip(w, y0, y1):
    x0 = 5.0
    cw = (260.0 - 4.0) / 3.0
    for i, (_k, lab, on) in enumerate(LV):
        cx0 = x0 + i * (cw + 2.0)
        cell(w, cx0, y0, cx0 + cw, y1, lab + ("  ON" if on else "  OFF"), 7.2,
             GREEN if on else GRAY, FG_SYM)


# ------------------------------------------------------------ option 1
def widget_option1():
    """All 3 levels at once: 3 switches + state matrix (no prices)."""
    w = Wid()
    w.rect(0, 0, WID_W, WID_H, r=10, fill=W_BG, outline=W_EDGE, width=1)
    draw_topbar(w, "BTMM \u00b7 HIGH LOW")
    x0, x1 = 5.0, 265.0
    gap = 2.0

    toggle_strip(w, 38.0, 55.0)

    hy0, hy1 = 57.0, 74.0
    unit = ((x1 - x0) - 6 * gap) / 7.25
    sym_w, st_w = unit * 1.25, unit
    hx = x0
    cell(w, hx, hy0, hx + sym_w, hy1, "SYMBOL", 6.5, GOLD, GOLD_TX)
    hx += sym_w + gap
    grp_w = st_w * 2 + gap
    for _k, lab, _on in LV:
        cell(w, hx, hy0, hx + grp_w, hy1, lab, 6.5, GOLD, GOLD_TX)
        hx += grp_w + gap

    ry0, ry1 = 76.0, 299.0
    row_gap = 2.0
    rh = (ry1 - ry0 - 12 * row_gap) / 12.0
    for i, (sym, _price, d) in enumerate(PAIRS):
        y = ry0 + i * (rh + row_gap)
        x = x0
        cell(w, x, y, x + sym_w, y + rh, sym, 7.6, SYM, FG_SYM)
        x += sym_w + gap
        for key, _lab, on in LV:
            hi, his, _hid, lo, los, _lod = d[key]
            for st in (his, los):
                bgc, fgc = state_colors(st, on)
                cell(w, x, y, x + st_w, y + rh, st, 6.3, bgc, fgc)
                x += st_w + gap
        # (the loop added one extra gap after the last cell; harmless)

    draw_footer(w, "Page 1/2 \u00b7 14:32 ET \u00b7 tap = /")
    return w


# ------------------------------------------------------------ option 2 / 3 shared table
WEIGHTS = [1.18, 1.22, 1.36, 1.02, 0.92, 1.36, 1.02, 0.92]
HEADERS = ["SYMBOL", "PRICE", "HIGH", "ST", "DIST", "LOW", "ST", "DIST"]


def detail_columns():
    gap = 2.0
    unit = (260.0 - 7 * gap) / sum(WEIGHTS)
    xs, x = [], 5.0
    for wt in WEIGHTS:
        cw = unit * wt
        xs.append((x, x + cw))
        x += cw + gap
    return xs


def detail_header(w, y0, y1):
    for (a, b), lab in zip(detail_columns(), HEADERS):
        cell(w, a, y0, b, y1, lab, 6.3, GOLD, GOLD_TX)


def detail_rows(w, level, y0, y1, st_sp=6.3, val_sp=6.8, sym_sp=7.2):
    xs = detail_columns()
    row_gap = 2.0
    rh = (y1 - y0 - 12 * row_gap) / 12.0
    on = LVON[level]
    for i, (sym, price, d) in enumerate(PAIRS):
        y = y0 + i * (rh + row_gap)
        hi, his, hid, lo, los, lod = d[level]
        nearh = abs(hid) <= 50.0 + 1e-9
        nearl = abs(lod) <= 50.0 + 1e-9
        s_h_bg, s_h_fg = state_colors(his, on)
        s_l_bg, s_l_fg = state_colors(los, on)
        vals = [
            (sym, sym_sp, SYM, FG_SYM),
            (price, val_sp, SLATE, TXT),
            (hi, val_sp, SLATE, TXT),
            (his, st_sp, s_h_bg, s_h_fg),
            (fmt_dist(hid), val_sp, AMBER if nearh else SLATE, AMBER_TX if nearh else TXT),
            (lo, val_sp, SLATE, TXT),
            (los, st_sp, s_l_bg, s_l_fg),
            (fmt_dist(lod), val_sp, AMBER if nearl else SLATE, AMBER_TX if nearl else TXT),
        ]
        for (a, b), (txt, sp, bg, fg) in zip(xs, vals):
            cell(w, a, y, b, y + rh, txt, sp, bg, fg)


def widget_option2():
    """Level tabs with own ON/OFF chips + full table for the selected level."""
    w = Wid()
    w.rect(0, 0, WID_W, WID_H, r=10, fill=W_BG, outline=W_EDGE, width=1)
    draw_topbar(w, "BTMM \u00b7 HIGH LOW")
    x0 = 5.0

    # tabs: 3 cells, each = name cell + 1 dp + ON/OFF chip cell
    ty0, ty1 = 38.0, 56.0
    tabw = (260.0 - 4.0) / 3.0
    chip_w = 26.0
    selected = "LW"
    for i, (key, lab, on) in enumerate(LV):
        tx0 = x0 + i * (tabw + 2.0)
        lab_w = tabw - 1.0 - chip_w
        sel = key == selected
        cell(w, tx0, ty0, tx0 + lab_w, ty1, lab, 6.6, DEEP if sel else SLATE, FG_SYM)
        cell(w, tx0 + lab_w + 1.0, ty0, tx0 + tabw, ty1, "ON" if on else "OFF", 6.2,
             GREEN if on else GRAY, FG_SYM)

    detail_header(w, 58.0, 77.0)
    detail_rows(w, "LW", 79.0, 299.0)
    draw_footer(w, "Page 1/2 \u00b7 LAST WEEK \u00b7 14:32 ET \u00b7 tap = /")
    return w


# ------------------------------------------------------------ option 3
def widget_option3():
    """3 switches on top + gold cycle bar + full table for the shown level."""
    w = Wid()
    w.rect(0, 0, WID_W, WID_H, r=10, fill=W_BG, outline=W_EDGE, width=1)
    draw_topbar(w, "BTMM \u00b7 HIGH LOW")

    toggle_strip(w, 38.0, 55.0)
    cell(w, 5.0, 57.0, 265.0, 75.0, "LAST WEEK \u25be  tap = next level", 7.4, GOLD, GOLD_TX)
    detail_header(w, 77.0, 95.0)
    detail_rows(w, "LW", 97.0, 299.0, st_sp=6.1, val_sp=6.7, sym_sp=7.0)
    draw_footer(w, "Page 1/2 \u00b7 LAST WEEK \u00b7 14:32 ET \u00b7 tap = /")
    return w


def mini_topbar(title):
    w = Wid(WID_W, 42.0)
    w.rect(0, 0, WID_W, 42.0, r=10, fill=W_BG, outline=W_EDGE, width=1)
    draw_topbar(w, title)
    return w.img


# ----------------------------------------------------------------- sheet text
def swwrap(text, px, maxw, bold=False):
    f = sfont(px, bold)
    words, lines, cur = text.split(" "), [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if not cur or f.getlength(t) <= maxw:
            cur = t
        else:
            lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    return lines


def bullets_height(items, px, maxw, lh=20, gap=8):
    h = 0
    for it in items:
        h += len(swwrap(it, px, maxw - 16)) * lh + gap
    return h


def draw_bullets(d, x, y, items, px, fill, maxw, lh=20, gap=8):
    for it in items:
        d.text((x, y), "\u2022", font=sfont(px, True), fill=SHEET_GOLD, anchor="la")
        for line in swwrap(it, px, maxw - 16):
            d.text((x + 16, y), line, font=sfont(px, False), fill=fill, anchor="la")
            y += lh
        y += gap
    return y


def draw_para(d, x, y, text, px, fill, maxw, lh=20, gap=8):
    for line in swwrap(text, px, maxw):
        d.text((x, y), line, font=sfont(px, False), fill=fill, anchor="la")
        y += lh
    return y + gap


CAPTIONS = {
    1: ("OPTION 1 \u2014 All 3 levels at once: switches + state matrix",
        "3 switch cells on top (green ON, grey OFF). Below, one table for all 12 pairs: 2 state cells per level "
        "(HIGH and LOW) with ARMED / FIRED / BEYOND. A level that is OFF turns grey. No prices or distances; fastest to scan."),
    2: ("OPTION 2 \u2014 Level tabs with ON/OFF chips + full table",
        "3 tab cells: tap the name to show that level; tap its ON/OFF chip to switch alerts for that level. "
        "The table below is the current full table for the shown level: price, HIGH, state, distance, LOW, state, distance."),
    3: ("OPTION 3 \u2014 Switches on top + one level table with a cycle bar",
        "3 switch cells on top (same as option 1). A gold bar shows the level; tap it to cycle LAST WEEK, LAST MONTH, ASIA 15M. "
        "The table below is the full table for that level (same columns as option 2)."),
}

RULES_ITEMS = [
    "Same widget, same top bar and footer. Page 1 title: BTMM \u00b7 HIGH LOW. Page 2 title: BTMM \u00b7 PEAKS. Tap the table = open the High Low Alerts page (/); SYNC refreshes now.",
    "The 3 switches are the 3 alert settings, shared with the web page: last week high/low, last month high/low, Asia 15m high/low. All 3 start ON. A switch only stops phone alerts for that level; the status keeps updating.",
    "Switch OFF = that level's cells turn grey, but the state word stays and still updates. ARMED = deep blue, FIRED = gold, BEYOND = red. A distance up to 50 pips away is amber (options 2 and 3).",
    "Asia 15m is drawn OFF in all 3 pictures only to show the grey look. In the real widget all 3 switches start ON.",
    "12 pairs = the same selected pairs. Text scales with the widget size like now. The page arrows save one page for all 2 Page Dashboard widgets: tap an arrow on one, and all of them turn to that page.",
    "Pair Chart BOX chip rule (from our chat): 1 tap = boxes for that card only; 2 quick taps = boxes on/off for all cards. Mini cards follow the all-cards choice.",
    "15m Asian range alerts are new: today that M15 card is charts only. The web page (Option 3, your pick) and this widget use the same 3 switches.",
]


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    widgets = {1: widget_option1(), 2: widget_option2(), 3: widget_option3()}

    margin, gutter, top = 26, 22, 104
    col_w = widgets[1].w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter

    cap_px, cap_lh = 15, 21
    cap_h = {k: len(swwrap(body, cap_px, col_w - 28)) * cap_lh for k, (_t, body) in CAPTIONS.items()}
    col_h = 16 + 26 + 20 + 10 + widgets[1].h + 12 + max(cap_h.values()) + 18

    y_cols = top
    y_bottom = y_cols + col_h + 26

    sheet = Image.new("RGB", (W, 200), SHEET_BG)
    d0 = ImageDraw.Draw(sheet)

    # bottom panels first (measure heights)
    pad = 20
    left_w = 900
    right_w = (W - 2 * margin) - left_w - 20
    lx = margin + pad
    r_x = margin + left_w + 20 + pad
    rules_px, rules_lh = 14, 20
    rules_h = bullets_height(RULES_ITEMS, rules_px, left_w - 2 * pad, rules_lh, 8)
    left_h = pad + 24 + 16 + rules_h + pad - 4

    bars = [("BTMM \u00b7 HIGH LOW", "Page 1 \u2014 High Low Alerts (was BTMM \u00b7 ALERTS)"),
            ("BTMM \u00b7 PEAKS", "Page 2 \u2014 Peak Formations (was BTMM \u00b7 TRACKER)")]
    WEB_ITEMS = [
        "Why short titles: the gold title cell is about 99 dp wide. BTMM \u00b7 HIGH LOW ALERTS and BTMM \u00b7 PEAK FORMATIONS cut off; BTMM \u00b7 HIGH LOW and BTMM \u00b7 PEAKS fit. Tell me if you want other words.",
        "Web dashboard: Option 3 is kept (web preview: shots/preview_high_low_alerts_options.png). It uses the same 3 switches as the widget: last week H/L, last month H/L, Asia 15m H/L.",
        "Page sync: the left and right arrows save one page for all 2 Page Dashboard widgets. Tap an arrow on one widget and every 2 Page Dashboard widget turns to that page.",
    ]
    bar_step = 42 * Z + 6 + 24  # bar image + 6 px gap + caption line
    web_h = 2 * bar_step + 4  # two mini top bars, then the text
    for it in WEB_ITEMS:
        web_h += len(swwrap(it, 14, right_w - 2 * pad)) * 20 + 8
    right_h = pad + 24 + 16 + web_h + pad

    bottom_h = max(left_h, right_h)
    H = int(round(y_bottom + bottom_h + 34 + 44))
    sheet = Image.new("RGB", (W, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    # title
    d.text((margin, 32), "High Low Alerts widget \u2014 3 design options (preview drawing, not a phone screenshot)",
           font=sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "2 Page Dashboard widget \u00b7 page 1 \u00b7 4x5 (270 \u00d7 320 dp) \u00b7 Market Maker cell style, Roboto \u00b7 "
                         "web dashboard keeps Option 3 \u00b7 design only until you pick.",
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
        d.text((x0 + 14, y0 + 46), "2 PAGE DASHBOARD  \u00b7  PAGE 1 HIGH LOW ALERTS  \u00b7  270\u00d7320 dp  \u00b7  preview drawing",
               font=fL, fill=SHEET_DIM, anchor="la")
        img = widgets[k].img
        px0 = x0 + (col_w - img.width) // 2
        py0 = y0 + 72
        sheet.paste(img, (px0, py0))
        yy = py0 + img.height + 12
        for line in swwrap(body, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh

    # ---- bottom left: rules ----
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + bottom_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((lx, y0 + pad), "ALL 3 OPTIONS \u2014 SAME RULES", font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    draw_bullets(d, lx, y0 + pad + 24 + 16, RULES_ITEMS, rules_px, (214, 226, 240), left_w - 2 * pad, rules_lh, 8)

    # ---- bottom right: titles + web ----
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + bottom_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((r_x, y0 + pad), "TOP BAR TITLES + WEB PAGE", font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    yy = y0 + pad + 24 + 16
    for title, cap in bars:
        sheet.paste(mini_topbar(title), (int(round(r_x)), int(round(yy))))
        yy += 42 * Z + 6
        d.text((r_x + 2, yy), cap, font=sfont(13, False), fill=SHEET_DIM, anchor="la")
        yy += 24.0
    yy += 4
    for it in WEB_ITEMS:
        yy = draw_para(d, r_x, yy, it, 14, (214, 226, 240), right_w - 2 * pad, 20, 8)

    # footer
    foot = ("Preview drawing only. Pick option 1, 2 or 3 for the widget (or mix, for example option 1 switches with option 2 table). "
            "Nothing on the phone or server changes until you pick. Not financial advice.")
    d.text((margin, H - 34), foot, font=sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_high_low_widget_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
