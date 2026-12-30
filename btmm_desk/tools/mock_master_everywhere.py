#!/usr/bin/env python3
"""Preview: Master Pattern on more cards - options for the mini Pair Chart
cards and the Pattern Agent card, plus the Master Pattern alert rules (PIL
drawing only, not a phone screenshot).

Item 6 of the missing list ("Master Pattern everywhere you asked"): the
indicator works on the Pair Chart full cards (Candles) and has no mini-card
drawing, no Pattern Agent card display and no alerts. The Pattern Agent card
has been the Market Maker table card since v3.24 (no chart anymore), so its
options add the Master Pattern as a value, a strip or a header chip.

Draws 3 mini Pair Chart card options (at 2x2-ish 160 x 166 dp and at 1x1
74 x 84 dp):
  M1  grey box + orange sensitive line to the right edge + orange edge dot
  M2  M1 + two small grey leg dots (leg 1 low, leg 2 high)
  M3  grey box + orange edge dot only (no line across the chart)
and 3 Pattern Agent table card options (343 x 360 dp, M15 / H1 / H8):
  P1  a new MP column after RECORD (orange sensitive level, grey "-")
  P2  a thin MP strip between the data row and NOTE
  P3  an orange MP pill in the header strip next to LIVE
plus the Master Pattern alert rules and the open points.

Writes shots/preview_master_pattern_everywhere_options.png.
No app, server, phone or data change; not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
import mock_master_pattern_widget as W  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

# ---- colours (same family as the widgets / other preview sheets)
PAGE = (9, 16, 28)
COL_BG, COL_LINE = M.COL_BG, M.COL_LINE
SHEET_TEXT, SHEET_DIM, SHEET_GOLD, BODY = M.SHEET_TEXT, M.SHEET_DIM, M.SHEET_GOLD, M.BODY
WHITE = (255, 255, 255)
EDGE = (216, 225, 237)
INK = (22, 35, 58)           # C_TXT #16233A
UP = (47, 127, 224)          # C_UP #2F7FE0
DOWN = (229, 72, 77)         # C_DOWN #E5484D
LAST = (31, 111, 235)        # C_LAST #1F6FEB
BOX_FILL = (251, 242, 219)   # 0x24E0A100 gold 14 % over white
MP_BOX = (120, 131, 148)     # C_MP_BOX #788394
MP_LINE = (245, 124, 0)      # C_MP_LINE #F57C00
MP_CIRC = (85, 103, 124)     # C_MP_CIRC #55677C
# Pattern Agent table colours (pattern_cell_*.xml)
TABLE = (22, 32, 44)
BORDER = (38, 58, 89)
GOLD = (207, 169, 60)
HEAD_INK = (18, 22, 29)
SYM = (46, 123, 214)
GREEN = (46, 158, 68)
RED = (192, 57, 43)
BLUE = (63, 111, 159)
HOT = (30, 134, 224)
GREY = (61, 75, 92)
CELL_TXT = (242, 246, 251)
SOFT = (220, 229, 240)
MUTED = (180, 194, 212)
NOTE_TXT = (237, 243, 250)
HINT = (143, 163, 188)
MP_CELL_BG = (74, 54, 30)
MP_TXT = (255, 178, 86)

N = len(W.BARS)  # 90 sample bars (GBP/USD story, same as the MP previews)
CLOSES = [b[3] for b in W.BARS]
LASTP = 1.26810  # live last price shown on the cards (31 pips over 1.26500)


class Pad:
    """Small drawing surface in dp units at z px per dp."""

    def __init__(self, w_dp, h_dp, z, bg=PAGE):
        self.z = z
        self.w = int(round(w_dp * z))
        self.h = int(round(h_dp * z))
        self.img = Image.new("RGB", (self.w, self.h), bg)
        self.d = ImageDraw.Draw(self.img, "RGBA")

    def _b(self, x0, y0, x1, y1):
        z = self.z
        return [round(x0 * z), round(y0 * z), round(x1 * z), round(y1 * z)]

    def rrect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(self._b(x0, y0, x1, y1), radius=round(r * self.z), fill=fill,
                                 outline=outline, width=(0 if outline is None else max(1, int(round(width * self.z)))))

    def line(self, pts, fill, width=1.0):
        self.d.line([(round(x * self.z), round(y * self.z)) for x, y in pts], fill=fill,
                    width=max(1, int(round(width * self.z))), joint="curve")

    def circle(self, cx, cy, r, fill=None, outline=None, width=1.0):
        self.d.ellipse(self._b(cx - r, cy - r, cx + r, cy + r), fill=fill, outline=outline,
                       width=(0 if outline is None else max(1, int(round(width * self.z)))))

    def _font(self, size, bold):
        return M.sfont(max(5, int(round(size * self.z))), bold)

    def text(self, x, y, s, size, fill, bold=True, anchor="mm"):
        self.d.text((round(x * self.z), round(y * self.z)), s, font=self._font(size, bold), fill=fill, anchor=anchor)

    def tw(self, s, size, bold=True):
        return self._font(size, bold).getlength(s) / self.z

    def fit(self, s, size, bold, maxw):
        if self.tw(s, size, bold) <= maxw:
            return s
        while len(s) > 1 and self.tw(s + "\u2026", size, bold) > maxw:
            s = s[:-1]
        return s.rstrip() + "\u2026"


def dash(p, x0, y0, x1, y1, col, width, dash_len, gap_len):
    """Dashed straight line (vertical / horizontal only)."""
    dx, dy = x1 - x0, y1 - y0
    ln = (dx * dx + dy * dy) ** 0.5
    if ln <= 0:
        return
    ux, uy = dx / ln, dy / ln
    t = 0.0
    while t < ln:
        t1 = min(ln, t + dash_len)
        p.line([(x0 + ux * t, y0 + uy * t), (x0 + ux * t1, y0 + uy * t1)], col, width)
        t += dash_len + gap_len


# ------------------------------------------------------------------ mini cards
def mini_card(mode, w_dp=160.0, h_dp=166.0, z=2.0):
    """Pair Chart mini card (2x2 or 1x1) with one Master Pattern option."""
    p = Pad(w_dp, h_dp, z)
    sc = max(0.8, min(1.9, min(w_dp / 60.0, h_dp / 66.0)))
    p.rrect(0, 0, w_dp, h_dp, r=10, fill=PAGE)
    pad = 3.0
    p.rrect(pad, pad, w_dp - pad, h_dp - pad, r=11, fill=WHITE, outline=EDGE, width=0.8)
    cpad = 4.0
    x0, y0, x1, y1 = pad + cpad, pad + cpad, w_dp - pad - cpad, h_dp - pad - cpad

    st_size = 6.0 * sc
    st_w = p.tw("LIVE", st_size, True) + 4.0
    st_h = st_size * 1.18 + 2.0
    p.rrect(x1 - st_w, y0, x1, y0 + st_h, r=1.6, fill=GREEN)
    p.text(x1 - st_w / 2, y0 + st_h / 2 - 0.1, "LIVE", st_size, WHITE, True, "mm")
    p.text(x0, y0 + st_h / 2, "GBPUSD", 7.6 * sc, INK, True, "lm")
    y = y0 + st_h + 1.0

    pr_size = 11.5 * sc
    p.text(x0, y + pr_size * 0.62, "%.5f" % LASTP, pr_size, LAST, True, "lm")
    y += pr_size * 1.22
    ch_size = 7.2 * sc
    if h_dp >= 84:
        p.text(x0, y + ch_size * 0.60, "+31.0 pips", ch_size, UP, True, "lm")
        y += ch_size * 1.25 + 1.0
    p.line([(x0, y), (x1, y)], (232, 238, 245), 0.6)
    y += 1.0

    # chart area: close-price line of the 90 bars + light gold band on last week
    plotL, plotT, plotR, plotB = x0 + 1.0, y + 1.0, x1 - 1.0, y1 - 1.0
    hi = max(b[1] for b in W.BARS)
    lo = min(b[2] for b in W.BARS)
    hi = max(hi, LASTP)
    lo = min(lo, LASTP)
    span = hi - lo
    if not span > 0:
        span = 0.001
    hi += span * 0.08
    lo -= span * 0.08
    slot = (plotR - plotL) / N
    kY = (plotB - plotT) / (hi - lo)
    Y = lambda v: plotB - (v - lo) * kY

    p.rrect(plotL, plotT, plotL + 22 * slot, plotB, r=0, fill=BOX_FILL)
    col = UP if LASTP >= W.BARS[0][0] else DOWN
    p.line([(plotL + (i + 0.5) * slot, Y(CLOSES[i])) for i in range(N)], col, 1.3)

    # Master Pattern look B (simplified for the mini card)
    xa = plotL + W.C0 * slot
    xb = plotL + (W.C1 + 1) * slot
    yH, yL, yC = Y(W.BOX_H), Y(W.BOX_L), Y(W.CENTER)
    if mode in ("M1", "M2", "M3"):
        p.rrect(xa, yH, xb, yL, r=0, outline=MP_BOX, width=1.0)
    if mode in ("M1", "M2"):
        p.line([(xa, yC), (plotR, yC)], MP_LINE, 1.0)
        p.circle(plotR, yC, 1.5, fill=MP_LINE)
    elif mode == "M3":
        p.circle(plotR, yC, 1.8, fill=MP_LINE)
    if mode == "M2":
        x1l, y1l = plotL + (W.I_LO + 0.5) * slot, Y(W.BARS[W.I_LO][2])
        x2l, y2l = plotL + (W.I_HI + 0.5) * slot, Y(W.BARS[W.I_HI][1])
        p.circle(x1l, y1l, 1.3, fill=MP_CIRC)
        p.circle(x2l, y2l, 1.3, fill=MP_CIRC)

    # live last price dot on the right edge of the plot (blue, v3.28)
    p.circle(plotR, Y(LASTP), 1.7, fill=LAST)
    return p


# ------------------------------------------------------------------ Pattern Agent card
def logo_mark(p, x, y, s):
    p.rrect(x, y, x + s, y + s, r=3.3, fill=WHITE)
    lw = max(1.0, s * 0.085)
    p.line([(x + s * 0.28, y + s * 0.42), (x + s * 0.52, y + s * 0.14),
            (x + s * 0.58, y + s * 0.36), (x + s * 0.80, y + s * 0.12)], (241, 90, 36), lw)
    p.line([(x + s * 0.22, y + s * 0.88), (x + s * 0.48, y + s * 0.52),
            (x + s * 0.58, y + s * 0.80), (x + s * 0.80, y + s * 0.50)], (43, 169, 224), lw)


def pattern_card(mode, z=1.16, mp_level="1.27025", mp_lo="1.27005", mp_hi="1.27044", mp_on=True):
    """Pattern Agent table card (343 x 360 dp, scale 1.24, GBP/USD H1 LONG 72 %) with one MP option."""
    p = Pad(343, 360, z)
    sc = 1.24
    p.rrect(0, 0, 343, 360, r=16, fill=TABLE, outline=BORDER, width=1.3)
    m = (3 + 1) * sc
    x0, y0, x1, y1 = m, m, 343 - m, 360 - m
    gap = 1.3

    # ---- strip: logo, title, [MP pill in P3], LIVE, SYNC
    ch_size = 8.2 * sc
    ch_h = ch_size * 1.20 + 2 * 1.9 * sc
    chip_px = 3.2 * sc
    sync_txt = "\u21bb SYNC"
    sw = p.tw(sync_txt, ch_size, True) + 2 * chip_px
    lw_ = max(8.0 * sc, p.tw("LIVE", ch_size, True) + 2 * chip_px)
    sx1 = x1 - 1.0
    sx0 = sx1 - sw
    logo = 17.0 * sc / 1.24 * 1.0
    logo = 17.0
    row_h = max(logo, ch_h)
    mid = y0 + row_h / 2
    logo_mark(p, x0 + 1.0, mid - logo / 2, logo)
    p.rrect(sx0, mid - ch_h / 2, sx1, mid + ch_h / 2, r=2.2, fill=BLUE)
    p.text((sx0 + sx1) / 2, mid - 0.1, sync_txt, ch_size, WHITE, True, "mm")
    lx1 = sx0 - gap
    lx0 = lx1 - lw_
    p.rrect(lx0, mid - ch_h / 2, lx1, mid + ch_h / 2, r=2.2, fill=GREEN)
    p.text((lx0 + lx1) / 2, mid - 0.1, "LIVE", ch_size, WHITE, True, "mm")
    title_x = x0 + 1.0 + logo + 4.0 * sc
    title_size = 12.0 * sc
    right = lx0 - gap
    if mode == "P3":
        txt = ("MP " + mp_level) if mp_on else "MP \u2014"
        pw = p.tw(txt, ch_size, True) + 2 * chip_px
        px0 = right - pw
        p.rrect(px0, mid - ch_h / 2, right, mid + ch_h / 2, r=2.2, fill=MP_LINE if mp_on else GREY)
        p.text((px0 + right) / 2, mid - 0.1, txt, ch_size, WHITE if mp_on else MUTED, True, "mm")
        right = px0 - gap
    p.text(title_x, mid, p.fit("PATTERN AGENT", title_size, True, right - title_x), title_size, CELL_TXT, True, "lm")
    ty0 = y0 + row_h + 2.0

    # ---- bottom: hint + buttons (M15 | H1 | H8 | ANALYZE H1)
    hint_size = 7.0 * sc
    hint_h = hint_size * 1.25
    hint_y = y1 - hint_h
    p.text((x0 + x1) / 2, hint_y + hint_h / 2, "not financial advice", hint_size, HINT, False, "mm")
    btn_size = 11.2 * sc
    btn_h = btn_size * 1.22 + 2 * 4.0 * sc
    btn_y1 = hint_y - 2.0 * sc
    btn_y0 = btn_y1 - btn_h
    usable = (x1 - x0) - 3 * gap
    weights = [("M15", 0.6, False), ("H1", 0.6, True), ("H8", 0.6, False), ("ANALYZE H1", 2.7, True)]
    tot = sum(w_ for _, w_, _ in weights)
    cx = x0
    for name, wgt, is_an in weights:
        cw = usable * wgt / tot
        bg = (GREY if name == "M15" or name == "H8" else (SYM if not is_an else HOT))
        p.rrect(cx, btn_y0, cx + cw, btn_y1, r=2.2, fill=bg)
        p.text(cx + cw / 2, (btn_y0 + btn_y1) / 2 - 0.1, name, btn_size, WHITE if (is_an and name != "M15" and name != "H8") else SOFT, True, "mm")
        cx += cw + gap

    # ---- table rows
    t_top = ty0
    t_bot = btn_y0 - gap
    w_head, w_data, w_mp, w_note = 0.52, 1.2, (0.40 if mode == "P2" else 0.0), (0.78 if mode == "P2" else 0.98)
    avail = (t_bot - t_top) - (3 if mode == "P2" else 2) * gap
    wsum = w_head + w_data + w_mp + w_note
    h_head = avail * w_head / wsum
    h_data = avail * w_data / wsum
    h_mp = avail * w_mp / wsum
    h_note = avail * w_note / wsum

    if mode == "P1":
        cols = [("SYMBOL", 1.16), ("TF", 0.54), ("BIAS", 1.16), ("PROB", 0.70), ("RECORD", 0.72), ("MP", 1.12)]
    else:
        cols = [("SYMBOL", 1.30), ("TF", 0.72), ("BIAS", 1.45), ("PROB", 0.85), ("RECORD", 0.95)]
    usable = (x1 - x0) - (len(cols) - 1) * gap
    ctot = sum(c[1] for c in cols)
    xs = [x0]
    for name, wgt in cols:
        xs.append(xs[-1] + usable * wgt / ctot + gap)
    cells = [(xs[i], xs[i + 1] - gap) for i in range(len(cols))]

    f_head = 8.2 * sc
    hy0, hy1 = t_top, t_top + h_head
    for i, (name, wgt) in enumerate(cols):
        a, b = cells[i]
        p.rrect(a, hy0, b, hy1, r=2.2, fill=GOLD)
        p.text((a + b) / 2, (hy0 + hy1) / 2 - 0.1, name, f_head, HEAD_INK, True, "mm")

    dy0, dy1 = hy1 + gap, hy1 + gap + h_data
    dmid = (dy0 + dy1) / 2
    a, b = cells[0]
    p.rrect(a, dy0, b, dy1, r=2.2, fill=SYM)
    p.text(a + 4.0 * sc, dmid, p.fit("GBP/USD", 11.4 * sc, True, (b - a) - 7.0 * sc), 11.4 * sc, WHITE, True, "lm")
    a, b = cells[1]
    p.rrect(a, dy0, b, dy1, r=2.2, fill=BLUE)
    p.text((a + b) / 2, dmid - 0.1, "H1", 11.5 * sc, WHITE, True, "mm")
    a, b = cells[2]
    p.rrect(a, dy0, b, dy1, r=2.2, fill=GREEN)
    p.text((a + b) / 2, dmid - 0.1, "LONG", 10.8 * sc, WHITE, True, "mm")
    a, b = cells[3]
    p.rrect(a, dy0, b, dy1, r=2.2, fill=HOT)
    p.text((a + b) / 2, dmid - 0.1, "72%", 13.0 * sc, WHITE, True, "mm")
    a, b = cells[4]
    p.rrect(a, dy0, b, dy1, r=2.2, fill=GREY)
    p.text((a + b) / 2, dmid - 0.1, "6/9", 11.0 * sc, WHITE, True, "mm")
    if mode == "P1":
        a, b = cells[5]
        p.rrect(a, dy0, b, dy1, r=2.2, fill=MP_CELL_BG if mp_on else GREY)
        p.text((a + b) / 2, dmid - 0.1, mp_level if mp_on else "\u2014", 9.4 * sc,
               MP_TXT if mp_on else MUTED, True, "mm")

    ny0 = dy1 + gap
    if mode == "P2":
        my0, my1 = dy1 + gap, dy1 + gap + h_mp
        p.rrect(x0, my0, x1, my1, r=2.2, fill=MP_CELL_BG if mp_on else GREY, outline=(150, 92, 18) if mp_on else None, width=0.6)
        tag = "MP"
        tw = p.tw(tag, f_head, True) + 2 * 3.0 * sc
        p.rrect(x0, my0, x0 + tw, my1, r=2.2, fill=MP_LINE if mp_on else GREY)
        p.text(x0 + tw / 2, (my0 + my1) / 2 - 0.1, tag, f_head, WHITE, True, "mm")
        if mp_on:
            txt = "level %s \u00b7 box %s\u2013%s \u00b7 confirmed" % (mp_level, mp_lo, mp_hi)
            p.text(x0 + tw + gap + 2.0 * sc, (my0 + my1) / 2, p.fit(txt, 8.2 * sc, True, (x1 - x0) - tw - gap - 6.0 * sc),
                   8.2 * sc, MP_TXT, True, "lm")
        else:
            p.text(x0 + tw + gap + 2.0 * sc, (my0 + my1) / 2, "no confirmed box yet", 8.2 * sc, MUTED, False, "lm")
        ny0 = my1 + gap
    ny1 = t_bot

    # NOTE row: gold label + grey note cell, up to 2 lines
    lab_w = p.tw("NOTE", f_head, True) + 8.0 * sc
    p.rrect(x0, ny0, x0 + lab_w, ny1, r=2.2, fill=GOLD)
    p.text(x0 + lab_w / 2, (ny0 + ny1) / 2 - 0.1, "NOTE", f_head, HEAD_INK, True, "mm")
    nx0 = x0 + lab_w + gap
    p.rrect(nx0, ny0, x1, ny1, r=2.2, fill=GREY)
    note = "W \u00b7 second leg off 1.27695 \u00b7 TP 1.28550 (+45.5) \u00b7 SL 1.27840 (\u221225.5) \u00b7 10:13 ET"
    maxw = (x1 - nx0) - 2 * 4.0 * sc
    size = 9.2 * sc
    words = note.split(" ")

    def wrap2(sz):
        fnt = p._font(sz, False)
        lines, cur = [], ""
        for wd in words:
            t = (cur + " " + wd).strip()
            if not cur or fnt.getlength(t) / p.z <= maxw:
                cur = t
            else:
                lines.append(cur)
                cur = wd
        if cur:
            lines.append(cur)
        return lines[:2]

    while True:
        lines = wrap2(size)
        widest = max(p.tw(l, size, False) for l in lines)
        fits = widest <= maxw and len(lines) * size * 1.25 <= (ny1 - ny0) - 2 * 2.4 * sc
        if fits or size <= 5.0 * sc:
            break
        size *= 0.94
    lh = size * 1.24
    ly = (ny0 + ny1) / 2 - lh * len(lines) / 2 + lh / 2
    for l in lines:
        p.text(nx0 + 4.0 * sc, ly, l, size, NOTE_TXT, False, "lm")
        ly += lh
    return p


# ------------------------------------------------------------------ sheet
CAPS = {
    "M1": ("MINI M1 \u2014 box + sensitive line",
           "Recommended. The grey contraction box (solid when confirmed, dashed while waiting), the orange sensitive "
           "level line from the box to the right edge and a small orange dot on the right edge at the level. No text, "
           "no numbers: it stays readable at 1x1 and larger."),
    "M2": ("MINI M2 \u2014 M1 + leg dots",
           "M1 plus two small grey dots on the leg 1 low and the leg 2 high (the \u201c1\u201d and \u201c2\u201d circles of the "
           "full card, as dots). A little more information, still no text."),
    "M3": ("MINI M3 \u2014 box + right-edge marker",
           "Only the grey box and an orange dot on the right edge at the sensitive level (no line across the chart). "
           "The calmest look; the level is less obvious."),
    "P1": ("PATTERN P1 \u2014 new MP cell",
           "Recommended. A sixth column MP after RECORD: the orange value is the sensitive level of the newest confirmed "
           "box (1.27025), grey \u201c\u2014\u201d when there is none. Same number as the orange tag on the Pair Chart."),
    "P2": ("PATTERN P2 \u2014 MP strip under the table",
           "One thin strip between the data row and NOTE: orange MP tag + level, box and state (confirmed / waiting) in "
           "one line. With no confirmed box it reads \u201cno confirmed box yet\u201d."),
    "P3": ("PATTERN P3 \u2014 header MP pill",
           "An orange pill \u201cMP 1.27025\u201d in the header strip next to LIVE; grey \u201cMP \u2014\u201d when no box. No table "
           "row changes; the title gets a bit less room."),
}

RULES = [
    "Mini card: Master Pattern follows the MP chip of that same widget (chip ON = the mini card of that widget draws "
    "it too, chip OFF = no MP). No new chip on a mini card (no room). Same look B colours: grey #788394 box, orange "
    "#F57C00 level, grey #55677C legs; last 5 boxes; solid = confirmed, dashed = waiting.",
    "The Pattern Agent card has no chart since v3.24 (it is the Market Maker table card), so MP shows as a value from "
    "the same Master Pattern rules for that card's pair and time frame (M15 / H1 / H8, the last 72 closed candles of "
    "the card): no chart comes back. \u201c\u2014\u201d / \u201cno confirmed box yet\u201d when there is none.",
    "Cards only (app v3.49, code 71): plain drawing code, no new library, no server change for the cards. Text sizes "
    "scale with the widget size like the rest of the card.",
]

ALERTS = [
    "New phone alert type MP (server, phone): a JS copy of the widget's Master Pattern rules in a new alerts/"
    "master_pattern.mjs (3-bar swings, 2 lower swing highs + 2 higher swing lows, box = highest high / lowest low of "
    "the zone, centre = sensitive level, 20-bar legs, last 5 boxes). It runs with the 2-minute tick on the chart "
    "candles of the watch-list pairs (same pairs as the charts, max 12) on H1, M15 and H8. Closed candles only; the "
    "forming candle is ignored, so a box never repaints. No M1 alerts.",
    "Alert 1 \u2014 box confirmed: once per box, when both expansion legs exist (low below the box low, then a high "
    "above the box high). Title \u201cMaster Pattern \u00b7 GBPUSD H1\u201d; body: sensitive level, box high / low, leg 1 low, "
    "leg 2 high, price.",
    "Alert 2 \u2014 back at the sensitive level: after confirmation, once per box, the first later closed candle that "
    "trades across the centre level (the return to the level from the video). Same title; body: level, box, confirm "
    "time (ET), price.",
    "Same alert list and phone notification as the Pair Chart alerts (type \u201cmp\u201d, text in / and in the phone alert "
    "app). Muted (no notification) while the master alerts switch is OFF or the kill switch is OFF. State: st.mpAlerts "
    "remembers which box + kind was sent. Test route: POST /api/test-alert {\"tool\":\"mp\"} (UI key) adds a test MP "
    "alert. No arrows, no orders.",
]

OPEN = [
    "Pick the mini card look: M1 (recommended), M2 or M3.",
    "Pick the Pattern Agent look: P1 (recommended), P2 or P3.",
    "Alerts: both kinds (box confirmed + back at the sensitive level) or only box confirmed? Pairs / time frames: the "
    "watch-list pairs on H1 + M15 + H8 \u2014 OK?",
    "Mini card: MP follows the widget's own MP chip \u2014 OK, or do you want one global MP switch for all cards?",
]

FOOT = "Preview drawing only \u2014 no app, server or phone change yet \u00b7 not a phone screenshot \u00b7 research only, not financial advice"


def wrap_px(text, px, maxw, bold=False):
    return M.swwrap(text, px, maxw, bold)


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    z_mini, z_pat = 2.0, 1.16
    minis = {k: (mini_card(k, 160.0, 166.0, z_mini), mini_card(k, 74.0, 84.0, z_mini)) for k in ("M1", "M2", "M3")}
    pats = {k: pattern_card(k, z_pat) for k in ("P1", "P2", "P3")}

    margin, gutter = 26, 20
    col_w = 420
    cols = 3
    W = 2 * margin + cols * col_w + (cols - 1) * gutter
    cap_px, cap_lh = 15, 21
    cap_f = M.sfont(cap_px, False)
    fT = M.sfont(27, True)
    fC = M.sfont(19, True)
    fS = M.sfont(12, True)
    fTxt = M.sfont(15, False)

    caps_m = [wrap_px(CAPS[k][1], cap_px, col_w - 28) for k in ("M1", "M2", "M3")]
    caps_p = [wrap_px(CAPS[k][1], cap_px, col_w - 28) for k in ("P1", "P2", "P3")]
    mini_h = minis["M1"][0].h
    small_h = minis["M1"][1].h
    pat_h = pats["P1"].h
    lines_m = max(len(c) for c in caps_m)
    lines_p = max(len(c) for c in caps_p)

    y_title, y_sub = 34, 66
    y_sec1 = 100
    h_row_m = 58 + mini_h + 10 + small_h + 12 + lines_m * cap_lh + 16
    y_sec2 = y_sec1 + 56 + h_row_m + 34
    h_row_p = 58 + pat_h + 12 + lines_p * cap_lh + 16
    y_bottom = y_sec2 + 56 + h_row_p + 26

    pad = 20
    colw_left = 700
    colw_right = (W - 2 * margin) - colw_left - 20
    tpx, tlh = 14, 20
    left_h = pad + 24 + 14 + M.bullets_height(RULES, tpx, colw_left - 2 * pad, tlh, 8) + 6 + \
        M.bullets_height(ALERTS, tpx, colw_left - 2 * pad, tlh, 8) + pad
    right_h = pad + 24 + 14 + M.bullets_height(OPEN, tpx, colw_right - 2 * pad, tlh, 8) + pad
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((margin, y_title), "Master Pattern on more cards \u2014 mini Pair Chart cards + Pattern Agent cards + alerts",
           font=fT, fill=SHEET_TEXT, anchor="lm")
    d.text((margin, y_sub), "Preview drawing \u00b7 mini card 160\u00d7166 dp and 1\u00d71 (74\u00d784 dp) \u00b7 Pattern Agent card 343\u00d7360 dp "
                            "\u00b7 same look B colours \u00b7 design only until you pick",
           font=fTxt, fill=SHEET_DIM, anchor="lm")

    # ---- section 1: mini cards
    d.text((margin, y_sec1), "1 \u00b7 PAIR CHART MINI CARDS (MP on, same sample box on every card)", font=fC, fill=SHEET_GOLD, anchor="la")
    d.text((margin, y_sec1 + 28), "GREY BOX = CONTRACTION ZONE \u00b7 ORANGE = SENSITIVE LEVEL \u00b7 BLUE DOT = LIVE PRICE",
           font=fS, fill=SHEET_DIM, anchor="la")
    for i, k in enumerate(("M1", "M2", "M3")):
        x0 = margin + i * (col_w + gutter)
        y0 = y_sec1 + 56
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + h_row_m], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d.text((x0 + 14, y0 + 12), CAPS[k][0], font=fC, fill=SHEET_GOLD, anchor="la")
        big, small = minis[k]
        px0 = x0 + (col_w - big.w) // 2
        py0 = y0 + 58
        sheet.paste(big.img, (px0, py0))
        sy0 = py0 + big.h + 10
        sx0 = x0 + 18
        sheet.paste(small.img, (sx0, sy0))
        d.text((sx0 + small.w + 12, sy0 + small.h / 2 - 10), "1\u00d71 cell", font=fS, fill=SHEET_GOLD, anchor="lm")
        d.text((sx0 + small.w + 12, sy0 + small.h / 2 + 10), "74\u00d784 dp \u00b7 same MP", font=fS, fill=SHEET_DIM, anchor="lm")
        yy = sy0 + small.h + 12
        for line in caps_m[i]:
            d.text((x0 + 14, yy), line, font=cap_f, fill=BODY, anchor="la")
            yy += cap_lh

    # ---- section 2: Pattern Agent cards
    d.text((margin, y_sec2), "2 \u00b7 PATTERN AGENT CARD (table card, no chart since v3.24) \u2014 SAME EXAMPLE: GBP/USD H1 \u00b7 LONG 72 %",
           font=fC, fill=SHEET_GOLD, anchor="la")
    d.text((margin, y_sec2 + 28), "MP VALUE COMES FROM THE SAME MASTER PATTERN RULES ON THE CARD'S PAIR + TIME FRAME \u00b7 LAST 72 CLOSED CANDLES",
           font=fS, fill=SHEET_DIM, anchor="la")
    for i, k in enumerate(("P1", "P2", "P3")):
        x0 = margin + i * (col_w + gutter)
        y0 = y_sec2 + 56
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + h_row_p], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d.text((x0 + 14, y0 + 12), CAPS[k][0], font=fC, fill=SHEET_GOLD, anchor="la")
        pc = pats[k]
        px0 = x0 + (col_w - pc.w) // 2
        py0 = y0 + 58
        sheet.paste(pc.img, (px0, py0))
        yy = py0 + pc.h + 12
        for line in caps_p[i]:
            d.text((x0 + 14, yy), line, font=cap_f, fill=BODY, anchor="la")
            yy += cap_lh

    # ---- bottom left: what changes + alerts
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + colw_left, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    lx = x0 + pad
    y = y0 + pad
    d.text((lx, y), "WHAT CHANGES IN ALL OPTIONS (CARDS)", font=fC, fill=SHEET_GOLD, anchor="la")
    y = M.draw_bullets(d, lx, y + 24 + 14, RULES, tpx, BODY, colw_left - 2 * pad, tlh, 8)
    d.text((lx, y + 6), "MASTER PATTERN ALERTS (PHONE SERVER, IN ALL OPTIONS)", font=fC, fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y + 6 + 24 + 14, ALERTS, tpx, BODY, colw_left - 2 * pad, tlh, 8)

    # ---- bottom right: open points
    rx0 = margin + colw_left + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=fC, fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 14, OPEN, tpx, BODY, colw_right - 2 * pad, tlh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_master_pattern_everywhere_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
