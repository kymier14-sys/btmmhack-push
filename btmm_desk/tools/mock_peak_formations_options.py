#!/usr/bin/env python3
"""Preview: Peak Formations page - four layout markups (drawing only).

User request (2026-12-26 ~20:05 UTC): "we can do better at organizing is the
located more presentable give me four markups of what we can do" with two
phone screenshots of /tracker: the This week (ET) panel (paper results table
cut off on the right, values wrapped) and the Events and paper log (long
stacked cards that repeat "BTCUSD (BTCUSD)").

Real numbers come from the phone /api/tracker reply of 2026-12-26 ~20:15 UTC
(week start 12-19 19:00 ET, band touches 3x..0.5x, cycle events peaks 2 /
level reaches 9 / Level III + ADR 1, 38 live events).

Drawing only (not a phone screenshot, no app, server or phone change):
  NOW   current page as in the screenshots
  A     Fit & tidy: same page and order, tables and cards that fit the phone
  B     Scoreboard + day log: week tiles and bars, events by day + filters
  C     Three tabs: Pairs | This week | Events
  D     At a glance + open on tap: one summary card, sections closed by default

Writes shots/preview_peak_formations_options.png. Not financial advice.
"""
import os
from functools import lru_cache

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"

Z = 1.3  # px per dp on the phone drawings
W = 393.0  # phone page width in dp (CSS px)
MARGIN = 14.0
CAP_DP = 760.0  # tallest phone crop in dp (one phone screen)

# page colours (same as alerts/ui_theme.mjs THEME_CSS, tracker page)
BG = (13, 11, 24)      # #0D0B18
CARD = (24, 20, 43)    # #18142B
CARD2 = (21, 17, 42)   # #15112A
LINE = (44, 37, 71)    # #2C2547
LINE2 = (34, 28, 58)   # #221C3A
TXT = (241, 238, 255)  # #F1EEFF
DIM = (167, 159, 200)  # #A79FC8
DIM2 = (142, 134, 172)  # #8E86AC
GOOD = (52, 211, 153)  # #34D399
GREEN_TX = (110, 231, 183)
RED_TX = (255, 143, 163)
WARN = (251, 191, 36)  # #FBBF24
BAD = (244, 63, 94)    # #F43F5E
A1 = (59, 130, 246)    # #3B82F6
A2 = (34, 211, 238)    # #22D3EE
PEAK = (178, 141, 255)  # #B28DFF
CHIP_BG = (34, 28, 58)
BTN_BG = (27, 22, 48)
BTN_LINE = (58, 49, 96)

# sheet colours
SHEET_BG = (8, 7, 15)
COL_BG = (15, 13, 27)
COL_LINE = (44, 38, 72)
S_TXT = (241, 238, 255)
S_DIM = (162, 155, 190)
S_SOFT = (203, 197, 224)
S_GOLD = (255, 226, 140)


@lru_cache(maxsize=None)
def _font(px, bold):
    return ImageFont.truetype(RB if bold else RR, px)


def dp_px(size_dp, bold=False):
    return _font(max(5, int(round(size_dp * Z))), bold)


# ------------------------------------------------------------------ data
# /api/tracker 2026-12-26 ~20:15 UTC
BANDS = [
    ("3x ADR", 0, 0, 0, 0),
    ("2.5x ADR", 0, 0, 0, 0),
    ("2x ADR", 0, 0, 0, 0),
    ("1.5x ADR", 1, 0, 1, 1),
    ("1x ADR", 3, 1, 4, 4),
    ("0.5x ADR", 7, 8, 15, 15),
]
PAPER = [
    ("1.5x ADR", 1, [0.35, 0.28, 1.05, 1.05], [0.42, 0.42, 0.42, 0.88]),
    ("1x ADR", 4, [0.18, 0.37, 0.54, 0.53], [0.33, 0.41, 0.71, 1.40]),
    ("0.5x ADR", 15, [0.11, 0.18, 0.28, 0.77], [0.22, 0.34, 0.41, 1.08]),
    ("ADR touch", 20, [0.13, 0.22, 0.40, 0.78], [0.25, 0.36, 0.47, 1.11]),
    ("Peak formation", 2, [0.22, 0.22, 0.22, None], [0.06, 0.18, 0.55, None]),
    ("Cycle level", 9, [0.18, 0.21, 0.31, 0.56], [0.18, 0.28, 0.58, 0.61]),
    ("Level III + ADR", 1, [0.35, 0.28, 1.05, 1.05], [0.42, 0.42, 0.42, 0.88]),
]
EV1 = {"sym": "BTCUSD", "kind": "CYCLE LEVEL I", "type": "level", "time": "Fri 08:15 ET", "wd": "Fri",
       "label": "Cycle Level I reached",
       "desc": "DOWN cycle from PFH 50612.04 · price 49512.00 · paper sell",
       "chips": ["1h +0.06/+0.14 R", "2h +0.18/+0.14 R", "EOD +0.18/+0.30 R"]}
EV2 = {"sym": "BTCUSD", "kind": "0.5x ADR UP", "type": "adr", "time": "Fri 04:41 ET", "wd": "Fri",
       "label": "0.5x ADR UP touched",
       "desc": "Band 50337.81 · price 50197.63 · ADR 2371 pips · fade sell · London",
       "chips": ["1h +0.03/+0.18 R", "2h +0.07/+0.18 R", "EOD +0.47/+0.18 R", "back open yes"]}
EV3 = {"sym": "BTCUSD", "kind": "CYCLE LEVEL I", "type": "level", "time": "Thu 13:23 ET", "wd": "Thu",
       "label": "Cycle Level I reached",
       "desc": "DOWN cycle from PFH 49912.62 · price 48755.03 · paper sell",
       "chips": ["1h +0.20/+0.06 R", "2h +0.25/+0.06 R", "EOD +0.25/+0.28 R", "1d +0.25/+0.78"]}
EV4 = {"sym": "GBPJPY", "kind": "1x ADR UP", "type": "adr", "time": "Thu 10:11 ET", "wd": "Thu",
       "label": "1x ADR UP touched",
       "desc": "Band 207.431 · price 207.432 · ADR 116 pips · fade sell · New York",
       "chips": ["1h +0.23/+0.12 R", "2h +0.34/+0.12 R", "EOD +0.45/+0.12 R", "back open no"]}

ALSO_A = ("Also in the same cards: 0.5x ADR (n 15), then by event type ADR touch (n 20), "
          "Peak formation (n 2), Cycle level (n 9), Level III + ADR (n 1). Empty 3x / 2.5x / 2x ADR groups fold into one line.")

SYM_BG, SYM_FG, SYM_LINE = (30, 58, 138), (219, 234, 254), (59, 130, 246)
TYPE_STYLE = {
    "adr": ((17, 54, 66), (165, 243, 252), (34, 211, 238)),
    "peak": ((48, 38, 84), (221, 214, 254), (139, 92, 246)),
    "level": ((64, 48, 14), (253, 230, 138), (251, 191, 36)),
    "conf": ((70, 22, 36), (254, 205, 211), (244, 63, 94)),
}


def fs(v):
    """Signed 2 dp, or '-' when null."""
    if v is None:
        return "-"
    return ("+" if v >= 0 else "-") + ("%.2f" % abs(v))


def fsw(v):
    """Worst (MAE) value with a minus sign, or '-' when null."""
    if v is None:
        return "-"
    return "-%.2f" % abs(v)


# ------------------------------------------------------------- phone canvas
class P:
    def __init__(self, hdp=CAP_DP):
        self.img = Image.new("RGB", (int(round(W * Z)), int(round(hdp * Z))), BG)
        self.d = ImageDraw.Draw(self.img)

    def tw(self, s, size, bold=False):
        return dp_px(size, bold).getlength(s) / Z

    def text(self, x, y, s, size, fill, bold=False, anchor="lm"):
        f = dp_px(size, bold)
        wpx = f.getlength(s)
        if anchor in ("mm", "cm"):
            cx = x * Z - wpx / 2.0
        elif anchor in ("rm",):
            cx = x * Z - wpx
        else:
            cx = x * Z
        self.d.text((cx, y * Z), s, font=f, fill=fill, anchor="lm")

    def rect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(
            [round(x0 * Z), round(y0 * Z), round(x1 * Z), round(y1 * Z)],
            radius=round(r * Z), fill=fill, outline=outline,
            width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def hline(self, x0, x1, y, color, width=1.0):
        self.d.line([(round(x0 * Z), round(y * Z)), (round(x1 * Z), round(y * Z))],
                    fill=color, width=max(1, int(round(width * Z))))

    def vline(self, x, y0, y1, color, width=1.0):
        self.d.line([(round(x * Z), round(y0 * Z)), (round(x * Z), round(y1 * Z))],
                    fill=color, width=max(1, int(round(width * Z))))

    def line(self, pts, color, width=1.0):
        self.d.line([(round(px * Z), round(py * Z)) for px, py in pts], fill=color,
                    width=max(1, int(round(width * Z))), joint="curve")

    def wrap(self, s, size, bold, maxw):
        words, out, cur = s.split(" "), [], ""
        for wd in words:
            cand = wd if not cur else cur + " " + wd
            if not cur or self.tw(cand, size, bold) <= maxw:
                cur = cand
            else:
                out.append(cur)
                cur = wd
        if cur:
            out.append(cur)
        return out

    def elide(self, s, size, bold, maxw):
        if self.tw(s, size, bold) <= maxw:
            return s
        while len(s) > 1 and self.tw(s + "…", size, bold) > maxw:
            s = s[:-1]
        return s.rstrip() + "…"

    def crop_to(self, hdp):
        px = min(self.img.height, int(round(hdp * Z)))
        return self.img.crop((0, 0, self.img.width, px))


# ----------------------------------------------------------- small parts
def info_icon(p, x, y, r=8.2):
    p.rect(x - r, y - r, x + r, y + r, r=r, fill=CHIP_BG, outline=LINE, width=0.9)
    p.text(x, y - 0.1, "i", 10.2, DIM, True, "mm")


def chev(p, cx, cy, s=5.0, col=DIM, down=False, lw=1.8):
    if down:
        pts = [(cx - s, cy - s * 0.45), (cx, cy + s * 0.5), (cx + s, cy - s * 0.45)]
    else:
        pts = [(cx - s * 0.45, cy - s), (cx + s * 0.5, cy), (cx - s * 0.45, cy + s)]
    p.line(pts, col, lw)


def badge_w(p, s, size=9.5, padx=6.5, bold=True):
    return p.tw(s, size, bold) + 2 * padx


def badge(p, x, y, s, bg, fg, border=None, size=9.5, h=16.5, padx=6.5, bold=True):
    w = badge_w(p, s, size, padx, bold)
    p.rect(x, y - h / 2.0, x + w, y + h / 2.0, r=h / 2.0, fill=bg, outline=border, width=0.9)
    p.text(x + w / 2.0, y - 0.3, s, size, fg, bold, "mm")
    return w


def sym_badge(p, x, y, s, size=9.5, h=16.5):
    return badge(p, x, y, s, SYM_BG, SYM_FG, SYM_LINE, size=size, h=h)


def type_badge(p, x, y, kind, key, size=9.5, h=16.5):
    bg, fg, ln = TYPE_STYLE[key]
    return badge(p, x, y, kind, bg, fg, ln, size=size, h=h)


def kv_pill_w(p, label, value, size=10.5, padx=9.0, gap=4.0, bold_val=True):
    return 2 * padx + p.tw(label, size, True) + gap + p.tw(value, size, bold_val)


def kv_pill(p, x, y, label, value, size=10.5, padx=9.0, gap=4.0, h=24.0):
    w = kv_pill_w(p, label, value, size, padx, gap)
    p.rect(x, y - h / 2.0, x + w, y + h / 2.0, r=h / 2.0, fill=CHIP_BG, outline=LINE, width=0.85)
    p.text(x + padx, y - 0.2, label, size, DIM, True, "lm")
    p.text(x + padx + p.tw(label, size, True) + gap, y - 0.2, value, size, TXT, True, "lm")
    return w


def paper_chip_w(p, s, size=9.6, padx=5.5, gap=3.5):
    a, _, b = s.partition(" ")
    return 2 * padx + p.tw(a, size, True) + gap + p.tw(b, size, False)


def paper_chip(p, x, y, s, size=9.6, padx=5.5, gap=3.5, h=18.5):
    a, _, b = s.partition(" ")
    w = paper_chip_w(p, s, size, padx, gap)
    p.rect(x, y - h / 2.0, x + w, y + h / 2.0, r=6.5, fill=CHIP_BG, outline=LINE2, width=0.8)
    p.text(x + padx, y - 0.2, a, size, DIM, True, "lm")
    p.text(x + padx + p.tw(a, size, True) + gap, y - 0.2, b, size, TXT, False, "lm")
    return w


def chip_rows(p, chips, x0, x1, size=9.6, gapx=5.0):
    x, rows = x0, 1
    for c in chips:
        w = paper_chip_w(p, c, size)
        if x > x0 and x + w > x1 + 0.01:
            rows += 1
            x = x0
        x += w + gapx
    return rows


def ghost_btn(p, xc, y, label, size=11.5, h=31.0, padx=15.0, down=False):
    tw_ = p.tw(label, size, True)
    cw = 12.0 if down else 0.0
    w = tw_ + 2 * padx + cw
    x0 = xc - w / 2.0
    p.rect(x0, y - h / 2.0, x0 + w, y + h / 2.0, r=h / 2.0, fill=BTN_BG, outline=BTN_LINE, width=1.0)
    p.text(x0 + padx, y - 0.2, label, size, TXT, True, "lm")
    if down:
        chev(p, x0 + padx + tw_ + 8.0, y, 3.8, TXT, down=True, lw=1.6)
    return w


def elide_line(p, x0, x1, y, s, size, fill, bold=False, right=None):
    """One elided line between x0 and x1 (minus an optional right label width)."""
    maxw = x1 - x0 - (right or 0.0)
    p.text(x0, y, p.elide(s, size, bold, maxw), size, fill, bold, "lm")


def rich_lines(p, parts, size, maxw):
    """Wrap mixed bold / regular parts into lines of (word, bold) tokens."""
    toks = []
    for text, bold in parts:
        for wd in text.split(" "):
            if wd:
                toks.append((wd, bold))
    sp = p.tw(" ", size, False)
    lines, cur, curw = [], [], 0.0
    for wd, bold in toks:
        ww = p.tw(wd, size, bold)
        add = ww if not cur else sp + ww
        if cur and curw + add > maxw:
            lines.append(cur)
            cur, curw = [(wd, bold)], ww
        else:
            cur.append((wd, bold))
            curw += add
    if cur:
        lines.append(cur)
    return lines


def rich_draw(p, x, ymid, lines, size, lh, fill):
    sp = p.tw(" ", size, False)
    yy = ymid
    for ln in lines:
        cx = x
        for i, (wd, bold) in enumerate(ln):
            if i:
                cx += sp
            p.text(cx, yy, wd, size, fill, bold, "lm")
            cx += p.tw(wd, size, bold)
        yy += lh
    return yy


# ---------------------------------------------------------- event cards
def event_tidy(p, x0, x1, ytop, ev):
    """Option A card: symbol + type badges, one time, plain sentence, paper chips."""
    pad = 10.0
    ix0 = x0 + pad + 4.0
    ix1 = x1 - pad
    maxw = ix1 - ix0
    desc = p.wrap(ev["desc"], 12.5, False, maxw)
    rows = chip_rows(p, ev["chips"], ix0, ix1)
    h = pad + 17.0 + 5.0 + len(desc) * 17.5 + 5.0 + (rows - 1) * 21.0 + 18.5 + pad
    p.rect(x0, ytop, x1, ytop + h, r=12, fill=CARD, outline=LINE, width=1.0)
    col = TYPE_STYLE[ev["type"]][2]
    p.rect(x0 + 1.5, ytop + 1.5, x0 + 5.5, ytop + h - 1.5, r=2.0, fill=col)
    y = ytop + pad
    hm = y + 8.5
    bx = ix0
    bx += sym_badge(p, bx, hm, ev["sym"]) + 6.0
    bx += type_badge(p, bx, hm, ev["kind"], ev["type"])
    if bx + 6 <= ix1 - p.tw(ev["time"], 10.8, False):
        p.text(ix1, hm - 0.2, ev["time"], 10.8, DIM, False, "rm")
    y += 17.0 + 5.0
    dm = y + 8.5
    for ln in desc:
        p.text(ix0, dm, ln, 12.5, TXT, False, "lm")
        dm += 17.5
    y += len(desc) * 17.5 + 5.0
    cm = y + 9.25
    cx = ix0
    for c in ev["chips"]:
        w = paper_chip_w(p, c)
        if cx > ix0 and cx + w > ix1 + 0.01:
            cx = ix0
            cm += 21.0
        paper_chip(p, cx, cm, c)
        cx += w + 5.0
    return ytop + h


def compact_paper_line(ev):
    return "Paper R: " + " · ".join(c.replace(" R", "") for c in ev["chips"])


def event_now(p, x0, x1, ytop, ev):
    """Current page card (as in the screenshots): bold title + text in one block."""
    pad_x, pad_y = 10.0, 8.0
    ix0, ix1 = x0 + pad_x + 3.0, x1 - pad_x
    maxw = ix1 - ix0
    parts = [(ev["sym"] + " (" + ev["sym"] + ") " + ev["label"], True), (" · ", False), (ev["desc"], False)]
    l1 = rich_lines(p, parts, 12.5, maxw)
    when = ev["time"] + " · " + ev["sym"] + " · " + ev["wd"]
    lo = p.wrap("Paper: " + " · ".join(ev["chips"]), 11.5, False, maxw)
    h = pad_y + len(l1) * 17.0 + 2.0 + 16.0 + (len(lo) - 1) * 15.5 + 15.0 + pad_y
    p.rect(x0, ytop, x1, ytop + h, r=12, fill=CARD, outline=LINE, width=1.0)
    col = TYPE_STYLE[ev["type"]][2]
    p.rect(x0 + 1.5, ytop + 1.5, x0 + 5.0, ytop + h - 1.5, r=1.8, fill=col)
    y = ytop + pad_y
    rich_draw(p, ix0, y + 8.5, l1, 12.5, 17.0, TXT)
    y += len(l1) * 17.0 + 2.0
    p.text(ix0, y + 7.0, when, 11.0, DIM, False, "lm")
    y += 16.0
    for ln in lo:
        p.text(ix0, y + 7.0, ln, 11.5, DIM, False, "lm")
        y += 15.5
    return ytop + h


def event_compact(p, x0, x1, ytop, ev, tm=None):
    """B / D row: time + badges, one sentence, one paper line."""
    pad = 9.5
    ix0 = x0 + pad
    ix1 = x1 - pad
    tmx = 56.0
    desc = p.wrap(ev["desc"], 11.3, False, ix1 - ix0)
    pl = p.wrap(compact_paper_line(ev), 10.2, False, ix1 - ix0)
    h = pad + 16.5 + 4.0 + len(desc) * 15.0 + 2.0 + len(pl) * 14.0 + pad
    p.rect(x0, ytop, x1, ytop + h, r=11, fill=CARD, outline=LINE, width=1.0)
    col = TYPE_STYLE[ev["type"]][2]
    p.rect(x0 + 1.5, ytop + 1.5, x0 + 5.0, ytop + h - 1.5, r=1.8, fill=col)
    y = ytop + pad
    hm = y + 8.25
    p.text(ix0, hm, tm or ev["time"].replace(" ET", ""), 10.3, DIM, True, "lm")
    bx = ix0 + tmx
    bx += sym_badge(p, bx, hm, ev["sym"], size=9.0, h=16.0) + 5.0
    type_badge(p, bx, hm, ev["kind"], ev["type"], size=9.0, h=16.0)
    chev(p, ix1 - 1.5, hm, 3.8, DIM2, lw=1.6)
    y += 16.5 + 4.0
    dm = y + 7.5
    for ln in desc:
        p.text(ix0, dm, ln, 11.3, TXT, False, "lm")
        dm += 15.0
    y += len(desc) * 15.0 + 2.0
    pm = y + 7.0
    for ln in pl:
        p.text(ix0, pm, ln, 10.2, DIM, False, "lm")
        pm += 14.0
    return ytop + h


def day_header(p, x0, x1, y, label, count_label):
    p.text(x0, y, label, 10.3, A2, True, "lm")
    tw_ = p.tw(label, 10.3, True)
    rw = p.tw(count_label, 10.0, False)
    p.hline(x0 + tw_ + 8, x1 - rw - 8, y, LINE2, 1.0)
    p.text(x1, y - 0.1, count_label, 10.0, DIM, False, "rm")


# -------------------------------------------------------- week blocks
def heading(p, ymid, title, x=MARGIN):
    p.text(x, ymid, title, 15, TXT, True, "lm")
    info_icon(p, x + p.tw(title, 15, True) + 14, ymid)
    return ymid


def band_table(p, ix, ir, y, compact=False):
    """Band touches table (5 columns that fit the phone). Returns next y."""
    hm = y + 8
    heads = [("UP", 170.0, "rm"), ("DOWN", 226.0, "rm"), ("WEEK", 300.0, "rm"), ("ALL LIVE", 367.0, "rm")]
    if not compact:
        heads = [("UP", 150.0, "rm"), ("DOWN", 204.0, "rm"), ("TOTAL THIS WEEK", 312.0, "rm"), ("ALL LIVE", 367.0, "rm")]
    p.text(ix, hm, "BAND", 10, DIM, True, "lm")
    for s, xx, an in heads:
        p.text(xx, hm, s, 10, DIM, True, an)
    y += 18.0
    rh = 22.0 if compact else 24.0
    for label, up, dn, twk, allv in BANDS:
        ym = y + rh / 2.0
        p.hline(ix, ir, y, LINE2, 0.9)
        p.text(ix, ym, label, 12.5, TXT, False, "lm")
        if compact:
            p.text(170.0, ym, str(up), 12.5, TXT, False, "rm")
            p.text(226.0, ym, str(dn), 12.5, TXT, False, "rm")
            p.text(300.0, ym, str(twk), 12.5, TXT, True, "rm")
            p.text(367.0, ym, str(allv), 12.5, TXT, False, "rm")
        else:
            p.text(150.0, ym, str(up), 12.5, TXT, False, "rm")
            p.text(204.0, ym, str(dn), 12.5, TXT, False, "rm")
            p.text(312.0, ym, str(twk), 12.5, TXT, False, "rm")
            p.text(367.0, ym, str(allv), 12.5, TXT, False, "rm")
        y += rh
    return y


def cycle_pills(p, x, ymid):
    """Peaks 2 | Level reaches 9 | Level III + ADR 1 as three chips."""
    items = [("Peaks", "2"), ("Level reaches", "9"), ("Level III + ADR", "1")]
    cx = x
    for label, val in items:
        w = kv_pill(p, cx, ymid, label, val)
        cx += w + 6.0
    return cx


def paper_card(p, x0, x1, ytop, name, n, best, worst):
    """A / C card: stages across (2H EOD 1D 3D), best + row and worst - row."""
    pad = 10.0
    ix0, ix1 = x0 + pad, x1 - pad
    h = pad + 17.0 + 13.0 + 17.0 + 17.0 + 9.0
    p.rect(x0, ytop, x1, ytop + h, r=12, fill=CARD2, outline=LINE2, width=1.0)
    y = ytop + pad
    p.text(ix0, y + 8.0, name, 13, TXT, True, "lm")
    p.text(ix1, y + 8.0, "n " + str(n), 11, DIM, False, "rm")
    y += 17.0
    xs = ix0 + 84.0
    colw = (ix1 - xs) / 4.0
    edges = [xs + colw * (i + 1) - 3.0 for i in range(4)]
    for i, lab in enumerate(("2H", "EOD", "1D", "3D")):
        p.text(edges[i], y + 6.0, lab, 9.0, DIM, True, "rm")
    y += 13.0
    p.text(ix0, y + 8.0, "best +", 11, GREEN_TX, True, "lm")
    p.text(ix0, y + 25.0, "worst -", 11, RED_TX, True, "lm")
    for i in range(4):
        b, wv = best[i], worst[i]
        p.text(edges[i], y + 8.0, fs(b), 12.5, GREEN_TX if b is not None else DIM2, True, "rm")
        p.text(edges[i], y + 25.0, fsw(wv), 12.5, RED_TX if wv is not None else DIM2, True, "rm")
    return ytop + h


# ============================================================ NOW (current)
def draw_now():
    p = P(980)
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    y = 14.0
    heading(p, y + 10, "This week (ET)")
    y += 28.0

    meta1 = "3x ADR by pair (week/all): DOW 0/0 · NSDQ 0/0 · SP 0/0 · BTCUSD 0/0 · XAUUSD 0/0 · GBPJPY 0/0 · GBPUSD 0/0"
    meta2 = "Cycle events this week: peaks 2 · level reaches 9 · Level III + ADR 1"
    pap_intro = "Paper results: live events, all time, no stops or costs."
    m1 = p.wrap(meta1, 11.0, False, ir - ix)
    m2 = p.wrap(meta2, 11.0, False, ir - ix)
    pi = p.wrap(pap_intro, 12, False, ir - ix)

    n_right, c2, ce, c1, c3 = 112.0, 160.0, 226.0, 290.0, 380.0
    paper_rows = [
        ("3x ADR", "0", [["- / -"], ["- / -"], ["- / -"], ["- / -"]]),
        ("2.5x ADR", "0", [["- / -"], ["- / -"], ["- / -"], ["- / -"]]),
        ("2x ADR", "0", [["- / -"], ["- / -"], ["- / -"], ["- / -"]]),
        ("1.5x ADR", "1", [["+0.35 /", "+0.42"], ["+0.28 / +0.42"], ["+1.05 /", "+0.42"], ["+1.05 /", "+0.88"]]),
        ("1x ADR", "4", [["+0.18 /", "+0.33"], ["+0.37 / +0.41"], ["+0.54 /", "+0.71"], ["+0.53 /", "+1.40"]]),
        ("0.5x ADR", "15", [["+0.11 /", "+0.22"], ["+0.18 / +0.34"], ["+0.28 /", "+0.41"], ["+0.77 /", "+1.08"]]),
        ("ADR touch", "20", [["+0.13 /", "+0.25"], ["+0.22 / +0.36"], ["+0.40 /", "+0.47"], ["+0.78 /", "+1.11"]]),
        ("Peak formation", "2", [["+0.22 /", "+0.06"], ["+0.22 / +0.18"], ["+0.22 /", "+0.55"], ["- / -"]]),
        ("Cycle level", "9", [["+0.18 /", "+0.18"], ["+0.21 / +0.28"], ["+0.31 /", "+0.58"], ["+0.56 /", "+0.61"]]),
    ]

    def glines(name):
        return p.wrap(name, 12.5, False, 72)

    def rh(cells, grp):
        mx = max([len(c) for c in cells] + [len(glines(grp))])
        return 7 + mx * 15.5 + 7

    rhs = [rh(r[2], r[0]) for r in paper_rows]
    ph = (14 + 20 + 18 + 6 * 24 + 4 + len(m1) * 16 + len(m2) * 16 + 4
          + len(pi) * 17 + 4 + 18 + sum(rhs) + 6 + 14)
    p.rect(x0, y, x1, y + ph, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 14
    p.text(ix, yy + 8, "Week start 12-19 19:00 ET.", 12, DIM, False, "lm")
    yy += 20
    hm = yy + 8
    p.text(ix, hm, "BAND", 10, DIM, True, "lm")
    for s, xx, an in (("UP", 150.0, "rm"), ("DOWN", 204.0, "rm"), ("TOTAL THIS WEEK", 312.0, "rm"), ("ALL LIVE", 367.0, "rm")):
        p.text(xx, hm, s, 10, DIM, True, an)
    yy += 18
    for label, up, dn, twk, allv in BANDS:
        ym = yy + 12
        p.hline(ix, ir, yy, LINE2, 0.9)
        p.text(ix, ym, label, 12.5, TXT, False, "lm")
        p.text(150.0, ym, str(up), 12.5, TXT, False, "rm")
        p.text(204.0, ym, str(dn), 12.5, TXT, False, "rm")
        p.text(312.0, ym, str(twk), 12.5, TXT, False, "rm")
        p.text(367.0, ym, str(allv), 12.5, TXT, False, "rm")
        yy += 24
    yy += 4
    for ln in m1 + m2:
        p.text(ix, yy + 7, ln, 11.0, DIM, False, "lm")
        yy += 16
    yy += 4
    for ln in pi:
        p.text(ix, yy + 8, ln, 12, DIM, False, "lm")
        yy += 17
    yy += 4
    hm = yy + 9
    p.text(ix, hm, "GROUP", 10, DIM, True, "lm")
    p.text(n_right, hm, "N", 10, DIM, True, "rm")
    p.text(c2, hm, "2H MFE/MAE", 10, DIM, True, "mm")
    p.text(ce, hm, "EOD MFE/MAE", 10, DIM, True, "mm")
    p.text(c1, hm, "1D MFE/MAE", 10, DIM, True, "mm")
    p.text(c3, hm, "3D MFE/MAE", 10, DIM, True, "mm")  # cut by phone edge
    yy += 18
    for (grp, n, cells), r_h in zip(paper_rows, rhs):
        p.hline(ix, W, yy, LINE2, 0.9)
        gl = glines(grp)
        gm = yy + 7 + 7.5
        for ln in gl:
            p.text(ix, gm, ln, 12.5, TXT, False, "lm")
            gm += 15.5
        nm = yy + 7 + 7.5
        p.text(n_right, nm, n, 12.5, TXT, False, "rm")
        for cx, cl in ((c2, cells[0]), (ce, cells[1]), (c1, cells[2]), (c3, cells[3])):
            cm = yy + 7 + 7.5
            for ln in cl:
                p.text(cx, cm, ln, 12.5, TXT, False, "mm")
                cm += 15.5
        yy += r_h
    yy += 6
    # panel bottom
    p.hline(ix, ir, yy, LINE2, 0.9)
    yy += 14

    # Events and paper log (current cards)
    yy += 18
    p.text(x0, yy + 8, "Events and paper log", 15, TXT, True, "lm")
    yy += 28
    for ev in (EV1, EV2):
        if yy > 850:
            break
        yy = event_now(p, x0, x1, yy, ev) + 6
    return p.crop_to(min(900.0, yy + 6))


# ============================================================ OPTION A
def draw_a():
    p = P(900)
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    y = 14.0
    heading(p, y + 10, "This week (ET)")
    y += 28.0

    # --- pre-measure panel
    top_pad = 14
    yr = 20 + 18 + 6 * 22 + 6 + 24 + 4 + 16 + 8   # week start, table, pills, none line, gap
    pap_hdr = 18 + 16 + 18 + 10
    card_h = 10 + 17 + 13 + 17 + 17 + 9
    lbl_h = 20.0
    also = p.wrap(ALSO_A, 10.5, False, ir - ix)
    body = (yr + pap_hdr + lbl_h + card_h + 8 + card_h + 8
            + len(also) * 15.0 + 6)
    ph = top_pad + body + 14
    p.rect(x0, y, x1, y + ph, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + top_pad
    p.text(ix, yy + 8, "Week start 12-19 19:00 ET.", 12, DIM, False, "lm")
    yy += 20
    yy = band_table(p, ix, ir, yy, compact=True)
    yy += 6
    cycle_pills(p, ix, yy + 12)
    yy += 24 + 4
    p.text(ix, yy + 7, "3x ADR by pair: none this week.", 11.5, DIM, False, "lm")
    yy += 16 + 8
    p.text(ix, yy + 8, "Paper results", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "live events, all time", 10.5, DIM, False, "rm")
    yy += 18
    p.text(ix, yy + 7, "Best + = MFE. Worst - = MAE. Both in ADR.", 10.5, DIM, False, "lm")
    yy += 16 + 18
    p.text(ix, yy + 6, "BY BAND", 9.3, DIM, True, "lm")
    yy += lbl_h
    yy = paper_card(p, ix, ir, yy, *PAPER[0]) + 8
    yy = paper_card(p, ix, ir, yy, *PAPER[1]) + 8
    for ln in also:
        p.text(ix, yy + 7, ln, 10.5, DIM, False, "lm")
        yy += 15.0
    yy += 6

    # events, tidy cards
    yy += 16
    p.text(x0, yy + 8, "Events and paper log", 15, TXT, True, "lm")
    p.text(x1, yy + 8, "38 live", 10.8, DIM, False, "rm")
    yy += 28
    for ev in (EV1, EV2, EV3):
        if yy > 820:
            break
        yy = event_tidy(p, x0, x1, yy, ev) + 6
    return p.crop_to(min(880.0, yy + 6))


# ============================================================ OPTION B
def draw_b():
    p = P(900)
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    y = 14.0
    heading(p, y + 10, "This week (ET)")
    y += 28.0

    # --- pre-measure panel
    tile_h = 50.0
    bar_rows = 3 * 26.0
    prow_h = 50.0
    prows = 3
    foot = 2 * 15.0
    ph = (14 + 20 + tile_h + 14 + 16 + bar_rows + 16 + 6
          + 18 + 16 + 20 + prows * (prow_h + 6) + 6 + foot + 14)
    p.rect(x0, y, x1, y + ph, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 14
    p.text(ix, yy + 8, "Week start 12-19 19:00 ET.", 12, DIM, False, "lm")
    yy += 20
    # 3 tiles
    gap = 7.0
    tw_ = (ir - ix - 2 * gap) / 3.0
    for i, (val, lab) in enumerate((("2", "PEAKS"), ("9", "LEVEL REACHES"), ("1", "LEVEL III + ADR"))):
        tx = ix + i * (tw_ + gap)
        p.rect(tx, yy, tx + tw_, yy + tile_h, r=12, fill=CARD2, outline=LINE2, width=1.0)
        p.text(tx + tw_ / 2, yy + 19, val, 21, TXT, True, "mm")
        p.text(tx + tw_ / 2, yy + 37, lab, 8.8, DIM, True, "mm")
    yy += tile_h + 14
    # band bars
    p.text(ix, yy + 8, "BAND TOUCHES THIS WEEK", 9.3, DIM, True, "lm")
    lx = ix + 0
    p.rect(ir - 122, yy + 5, ir - 114, yy + 11, r=3, fill=A2)
    p.text(ir - 110, yy + 8, "up", 9.5, DIM, False, "lm")
    p.rect(ir - 78, yy + 5, ir - 70, yy + 11, r=3, fill=A1)
    p.text(ir - 66, yy + 8, "down", 9.5, DIM, False, "lm")
    yy += 16
    for label, up, dn, twk, allv in BANDS[3:]:
        ym = yy + 13
        p.text(ix, ym, label, 12, TXT, False, "lm")
        bx0, bx1 = ix + 76.0, ix + 204.0
        p.rect(bx0, ym - 4, bx1, ym + 4, r=4, fill=LINE2)
        w = max(3.5, twk / 15.0 * (bx1 - bx0))
        uw = w * up / twk
        if uw > 0:
            p.rect(bx0, ym - 4, bx0 + max(uw, 2.2), ym + 4, r=2.5, fill=A2)
        if twk - up > 0:
            p.rect(bx0 + uw, ym - 4, bx0 + w, ym + 4, r=2.5, fill=A1)
        p.text(ix + 214, ym, "%d up · %d down" % (up, dn), 10.5, DIM, False, "lm")
        p.text(ir, ym, str(twk), 13, TXT, True, "rm")
        yy += 26
    p.text(ix, yy + 8, "2x, 2.5x and 3x ADR: none this week.", 10.8, DIM, False, "lm")
    yy += 16 + 6
    # paper results: compact rows
    p.text(ix, yy + 8, "Paper results", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "tap a row for more", 10.5, DIM, False, "rm")
    yy += 18
    p.text(ix, yy + 7, "Best + = MFE, worst - = MAE, in ADR. Empty groups are hidden.", 10.5, DIM, False, "lm")
    yy += 16 + 20
    rows = [(PAPER[0][0], PAPER[0][1], PAPER[0][2][0], PAPER[0][3][0]),
            (PAPER[1][0], PAPER[1][1], PAPER[1][2][0], PAPER[1][3][0]),
            (PAPER[2][0], PAPER[2][1], PAPER[2][2][0], PAPER[2][3][0])]
    for i, (name, n, best, worst) in enumerate(rows):
        p.rect(ix, yy, ir, yy + prow_h, r=12, fill=CARD2, outline=LINE2, width=1.0)
        padx = 11.0
        p.text(ix + padx, yy + 16, name, 12.5, TXT, True, "lm")
        p.text(ir - padx - 16, yy + 16, "n " + str(n), 11, DIM, False, "rm")
        chev(p, ir - padx - 5, yy + 16, 4.0, DIM, down=True, lw=1.6)
        y2 = yy + 35
        p.text(ix + padx, y2, "2H", 9.8, DIM, True, "lm")
        s1 = "best " + fs(best)
        p.text(ix + padx + 24, y2, s1, 11.3, GREEN_TX, True, "lm")
        p.text(ix + padx + 24 + p.tw(s1, 11.3, True) + 12, y2, "worst " + fsw(worst), 11.3, RED_TX, True, "lm")
        p.text(ir - padx, y2, "EOD · 1D · 3D", 9.8, DIM2, False, "rm")
        yy += prow_h + 6
    p.text(ix, yy + 7, "ADR touch, Peak formation, Cycle level and Level III + ADR follow.", 10.5, DIM, False, "lm")
    yy += 15
    yy += 14

    # events: filters, day groups, compact rows
    yy += 14
    p.text(x0, yy + 8, "Events and paper log", 15, TXT, True, "lm")
    yy += 28
    filters = [("All 38", True), ("ADR touch 20", False), ("Peak 2", False), ("Cycle level 9", False), ("Level III + ADR 1", False)]
    fx, fy = x0, yy + 12
    for lab, act in filters:
        fw = p.tw(lab, 10.5, True) + 18.0
        if fx > x0 and fx + fw > x1 + 0.01:
            fx = x0
            fy += 29.0
        if act:
            p.rect(fx, fy - 12, fx + fw, fy + 12, r=12, fill=A2)
            p.text(fx + fw / 2, fy - 0.2, lab, 10.5, (6, 20, 30), True, "mm")
        else:
            p.rect(fx, fy - 12, fx + fw, fy + 12, r=12, fill=CHIP_BG, outline=LINE, width=0.9)
            p.text(fx + fw / 2, fy - 0.2, lab, 10.5, DIM, True, "mm")
        fx += fw + 6.0
    yy = fy + 12 + 12
    day_header(p, x0, x1, yy + 5, "FRI DEC 26", "2 events")
    yy += 18
    yy = event_compact(p, x0, x1, yy, EV1, tm="08:15") + 5
    yy = event_compact(p, x0, x1, yy, EV2, tm="04:41") + 12
    day_header(p, x0, x1, yy + 5, "THU DEC 25", "5 events")
    yy += 18
    yy = event_compact(p, x0, x1, yy, EV3, tm="13:23") + 5
    yy = event_compact(p, x0, x1, yy, EV4, tm="10:11") + 5
    return p.crop_to(min(890.0, yy + 6))


# ============================================================ OPTION C
def draw_c():
    p = P(900)
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    # sticky tab bar
    p.rect(0, 0, W, 46, fill=(17, 14, 34))
    p.hline(0, W, 46, LINE, 1.0)
    p.rect(x0, 7, x1, 39, r=11, fill=CARD2, outline=LINE2, width=0.9)
    inner_w = (x1 - x0) - 6.0
    tabs = [("Pairs", 0.25, False), ("This week", 0.37, True), ("Events 38", 0.38, False)]
    tx = x0 + 3.0
    for label, frac, act in tabs:
        w = inner_w * frac
        if act:
            p.rect(tx, 10, tx + w, 36, r=8.5, fill=(36, 150, 214))
            p.text(tx + w / 2, 22.8, label, 11.5, (255, 255, 255), True, "mm")
        else:
            p.text(tx + w / 2, 22.8, label, 11.5, DIM, True, "mm")
        tx += w

    y = 46 + 14.0
    heading(p, y + 10, "This week (ET)")
    y += 28.0
    # panel: band tiles 3 x 2, cycle pills, 2 paper cards
    tile_w = (ir - ix - 2 * 7.0) / 3.0
    tile_h = 56.0
    card_h = 10 + 17 + 13 + 17 + 17 + 9
    ph = (14 + 20 + 16 + 2 * tile_h + 7 + 14 + 24 + 14
          + 18 + 16 + 20 + 2 * (card_h + 8) + 34 + 14)
    p.rect(x0, y, x1, y + ph, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 14
    p.text(ix, yy + 8, "Week start 12-19 19:00 ET.", 12, DIM, False, "lm")
    yy += 20
    p.text(ix, yy + 7, "BAND TOUCHES THIS WEEK", 9.3, DIM, True, "lm")
    yy += 16
    for i, (label, up, dn, twk, allv) in enumerate(BANDS):
        col, row = i % 3, i // 3
        tx = ix + col * (tile_w + 7.0)
        ty = yy + row * (tile_h + 7.0)
        dim = twk == 0
        p.rect(tx, ty, tx + tile_w, ty + tile_h, r=12, fill=CARD2, outline=LINE2, width=1.0)
        p.text(tx + tile_w / 2, ty + 13, label, 10, DIM, True, "mm")
        p.text(tx + tile_w / 2, ty + 31, str(twk), 19, DIM2 if dim else TXT, True, "mm")
        sub = "-" if dim else "%d up · %d down" % (up, dn)
        p.text(tx + tile_w / 2, ty + 46, sub, 9.0, DIM2 if dim else DIM, False, "mm")
    yy += 2 * tile_h + 7 + 14
    cycle_pills(p, ix, yy + 12)
    yy += 24 + 14
    p.text(ix, yy + 8, "Paper results", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "live events, all time", 10.5, DIM, False, "rm")
    yy += 18
    p.text(ix, yy + 7, "Best + = MFE. Worst - = MAE. Both in ADR.", 10.5, DIM, False, "lm")
    yy += 16 + 20
    yy = paper_card(p, ix, ir, yy, *PAPER[0]) + 8
    yy = paper_card(p, ix, ir, yy, *PAPER[3]) + 8
    ghost_btn(p, (ix + ir) / 2.0, yy + 15, "Show all 8 groups", down=True)
    yy += 34 + 14
    # small footnote hint at bottom
    fnote = p.wrap("Events tab: 38 events by day (Option B). Pairs tab: your pair cards.", 10.5, False, W - 2 * MARGIN)
    fy = y + ph + 14
    for ln in fnote:
        p.text(x0, fy, ln, 10.5, DIM, False, "lm")
        fy += 15.0
    return p.crop_to(min(CAP_DP, fy + 8))


# ============================================================ OPTION D
def draw_d():
    p = P(900)
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    y = 14.0
    p.text(x0, y + 9, "Peak Formations", 19, TXT, True, "lm")
    p.text(x1, y + 9, "Updated 22 min ago", 10.3, DIM, False, "rm")
    y += 26.0

    # --- glance card
    gh = 14 + 18 + 14 + 16 + 46 + 12 + 16 + 24 + 12 + 18 + 14
    p.rect(x0, y, x1, y + gh, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 14
    p.text(ix, yy + 8, "At a glance", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "this week", 10.5, DIM, False, "rm")
    yy += 18 + 14 - 10
    p.text(ix, yy + 6, "THIS WEEK", 9.3, A2, True, "lm")
    yy += 14
    cols = [("2", "PEAKS"), ("9", "LEVEL REACHES"), ("1", "LEVEL III + ADR")]
    cw = (ir - ix) / 3.0
    for i, (val, lab) in enumerate(cols):
        cx = ix + i * cw
        if i > 0:
            p.vline(cx - 2, yy + 2, yy + 42, LINE2, 1.0)
        p.text(cx + 2, yy + 15, val, 22, TXT, True, "lm")
        p.text(cx + 2, yy + 35, lab, 8.8, DIM, True, "lm")
    yy += 46 + 12
    p.text(ix, yy + 8, "Band touches", 10.3, DIM, True, "lm")
    bx = ix + 78
    for label, val in (("0.5x", "15"), ("1x", "4"), ("1.5x", "1")):
        bx += kv_pill(p, bx, yy + 8, label, val, size=9.8, padx=7.5, h=21) + 5.0
    p.text(bx + 2, yy + 8, "2x+ 0", 10.0, DIM2, False, "lm")
    yy += 24 + 12
    p.text(ix, yy + 8, "Latest", 10.3, DIM, True, "lm")
    p.text(ix + 44, yy + 8, "BTCUSD", 10.5, TXT, True, "lm")
    p.text(ix + 44 + p.tw("BTCUSD", 10.5, True) + 5, yy + 8, "Cycle Level I · Fri 08:15 ET", 10.5, DIM, False, "lm")
    yy += 18
    yy += 14
    p.rect(x0, y, x1, yy, r=16, outline=(46, 74, 110), width=1.2)

    # --- accordion 1: closed
    yy += 12
    ah = 54.0
    p.rect(x0, yy, x1, yy + ah, r=14, fill=CARD, outline=LINE, width=1.0)
    chev(p, x0 + 19, yy + ah / 2, 4.6, DIM, lw=1.7)
    p.text(x0 + 35, yy + 19, "This week details", 13, TXT, True, "lm")
    p.text(x0 + 35, yy + 37, "Band touches, 3x ADR by pair, paper results (8 groups)", 10.8, DIM, False, "lm")
    p.text(x1 - 13, yy + ah / 2, "closed", 9.3, DIM2, False, "rm")
    yy += ah + 10

    # --- accordion 2: open, events
    evs = ((EV1, "08:15"), (EV2, "04:41"), (EV3, "13:23"))
    pad = 9.5
    ix0, ix1 = x0 + pad, x1 - pad
    row_hs = []
    for ev, _t in evs:
        desc = p.wrap(ev["desc"], 11.3, False, ix1 - ix0)
        pl = p.wrap(compact_paper_line(ev), 10.2, False, ix1 - ix0)
        row_hs.append(pad + 16.5 + 4.0 + len(desc) * 15.0 + 2.0 + len(pl) * 14.0 + pad)
    oh = 12 + 30 + 8 + sum(row_hs) + 5 * 2 + 12 + 34 + 12
    p.rect(x0, yy, x1, yy + oh, r=14, fill=CARD, outline=LINE, width=1.0)
    hy = yy + 12
    chev(p, x0 + 19, hy + 13, 4.6, A2, down=True, lw=1.7)
    p.text(x0 + 35, hy + 11, "Events and paper log", 13, TXT, True, "lm")
    p.text(x1 - 13, hy + 11, "38 live", 10.3, DIM, False, "rm")
    p.text(x0 + 35, hy + 26, "Newest first · 3 of 38 shown", 10.5, DIM, False, "lm")
    ry = hy + 30 + 8
    for (ev, tm), rhh in zip(evs, row_hs):
        ry = event_compact(p, x0 + 10, x1 - 10, ry, ev, tm=tm) + 5
    ghost_btn(p, (x0 + x1) / 2.0, ry + 12, "Show all 38 events", down=True)
    ry += 12 + 34 + 2
    return p.crop_to(min(CAP_DP, ry + 12))


# ================================================================= sheet
@lru_cache(maxsize=None)
def sfont(px, bold=False):
    return ImageFont.truetype(RB if bold else RR, px)


def swwrap(text, px, maxw, bold=False):
    f = sfont(px, bold)
    out, cur = [], ""
    for wd in text.split(" "):
        cand = wd if not cur else cur + " " + wd
        if not cur or f.getlength(cand) <= maxw:
            cur = cand
        else:
            out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def bullets_height(items, px, maxw, lh=21.5, gap=5):
    return sum(len(swwrap(it, px, maxw - 16)) * lh + gap for it in items)


def draw_bullets(d, x, y, items, px, fill, maxw, lh=21.5, gap=5):
    for it in items:
        d.text((x, y), "•", font=sfont(px, True), fill=S_GOLD, anchor="la")
        for ln in swwrap(it, px, maxw - 16):
            d.text((x + 16, y), ln, font=sfont(px, False), fill=fill, anchor="la")
            y += lh
        y += gap
    return y


NOW_TAG = "What your two screenshots show."
NOW_CAP = [
    "Paper results table is wider than the phone: 3D MFE/MAE and Back open are cut off, and values break onto two lines (\"+0.35 /\" then \"+0.42\").",
    "\"3x ADR by pair\" lists 7 pairs, all 0/0.",
    "Event cards repeat \"BTCUSD (BTCUSD)\", run title and details into one block, and stack 38 cards with no day groups.",
]
A_TAG = "Same page, same order, same data. No new taps."
A_CAP = [
    "Band touches: 5 short columns that fit: Band, Up, Down, Week, All live.",
    "Cycle events: 3 chips (Peaks 2 · Level reaches 9 · Level III + ADR 1).",
    "3x ADR by pair: one line (\"none this week\" when all pairs are 0).",
    "Paper results: one card per group. 2H, EOD, 1D, 3D go across. \"best +\" is MFE, \"worst -\" is MAE. No wrap, nothing cut.",
    "Empty 3x, 2.5x, 2x ADR groups fold into a dim line. Band groups and event types get small labels.",
    "Events: symbol badge once, type badge, time. One short sentence. Paper results as chips. \"R\" stays.",
]
B_TAG = "This week as a scoreboard. Events grouped by day, with filter chips."
B_CAP = [
    "This week: 3 big tiles (Peaks 2, Level reaches 9, Level III + ADR 1).",
    "Band touches: short bars, split by up (cyan) and down (blue).",
    "Paper results: one row per group with n and 2H best / worst. Tap a row for EOD, 1D, 3D and Back open. Empty groups hide.",
    "Events: filter chips (All, ADR touch, Peak, Cycle level, Level III + ADR).",
    "Day headers (FRI DEC 26, THU DEC 25) group the log. One event = 3 short lines. Tap a row for the full text.",
]
C_TAG = "Split the long page: Pairs | This week | Events 38."
C_CAP = [
    "A sticky switch at the top of the page. Each tab holds one part.",
    "No more scrolling past 38 cards to reach Rules.",
    "This week tab: six band tiles (0.5x 15, 1x 4, 1.5x 1, 2x+ 0) and the clean paper cards from Option A.",
    "Events tab: the day groups and filters from Option B.",
    "Pairs tab: the pair cards you already have.",
]
D_TAG = "One short summary card. Long tables and the log stay closed until tapped."
D_CAP = [
    "New \"At a glance\" card at the top: this week's numbers, band touches and the latest event.",
    "\"This week details\" stays closed. Tap to open the band table and paper results.",
    "\"Events and paper log\" is open here: 3 newest rows, then \"Show all 38\".",
    "One page, no tabs. Good for a quick check on the phone.",
]
RULES = [
    "Same page, same data, same /tracker address. No API, server or app change.",
    "Every table fits the phone: no cut columns, no \"+0.35 /\" line breaks.",
    "Events: symbol once as a badge, type with a colour badge, paper results as chips.",
    "Plain words: MFE = best +, MAE = worst - (in ADR).",
    "Only alerts/adr_tracker.mjs changes (CSS + page script).",
]
OPEN = [
    "Pick A, B, C or D, or a mix (for example B scoreboard + A cards).",
    "B and D add taps and filters. A keeps the page tap-free.",
    "Hide empty groups (3x, 2.5x, 2x ADR), or show them as one dim line?",
    "Day groups use ET days, like the rest of the page.",
]
C_TABROWS = [
    ("Pairs", "the pair cards you have (unchanged)"),
    ("This week", "band tiles, cycle chips, paper cards"),
    ("Events 38", "filter chips, day groups, tap for detail"),
]
PATH = [
    "Start with Option A: it fixes the cut table and the card noise with no new taps.",
    "If you want filters and day headers, add Option B next.",
]
FOOT = ("Preview drawing only (not a phone screenshot). Design only: nothing changes on the phone or server "
        "until you pick. Pick A, B, C, D or a mix. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    panels = {"NOW": draw_now(), "A": draw_a(), "B": draw_b(), "C": draw_c(), "D": draw_d()}
    for k, im in panels.items():
        print("panel", k, im.size)

    M, G = 44, 40
    PW = round(W * Z)
    SW = 2 * M + 2 * PW + G
    TAG_PX, CAP_PX, CAP_LH, CAP_GAP = 14, 15, 21.5, 5
    TITLE_H, TAG_LH = 32, 20

    def cell_parts(key, title, tag, cap):
        img = panels[key]
        tag_lines = swwrap(tag, TAG_PX, PW)
        cap_h = bullets_height(cap, CAP_PX, PW, CAP_LH, CAP_GAP) if cap else 0
        h = TITLE_H + len(tag_lines) * TAG_LH + 10 + img.height + 14 + cap_h
        return {"title": title, "tag": tag, "img": img, "cap": cap, "tag_lines": tag_lines, "h": h}

    now_cell = cell_parts("NOW", "NOW — as on the phone today", NOW_TAG, NOW_CAP)
    a_cell = cell_parts("A", "OPTION A — Fit & tidy (smallest change)", A_TAG, A_CAP)
    b_cell = cell_parts("B", "OPTION B — Scoreboard + day log", B_TAG, B_CAP)
    c_cell = cell_parts("C", "OPTION C — Three tabs", C_TAG, C_CAP)
    cbox_h = 12 + 14 + 24 + 8 + len(C_TABROWS) * 26 + 14
    c_cell["h"] += cbox_h
    d_cell = cell_parts("D", "OPTION D — At a glance, open on tap", D_TAG, D_CAP)

    notes_pad = 18
    nw = PW - 2 * notes_pad
    notes_h = (notes_pad + 26 + 8 + bullets_height(RULES, 15, nw, CAP_LH, CAP_GAP)
               + 14 + 26 + 8 + bullets_height(OPEN, 15, nw, CAP_LH, CAP_GAP)
               + 14 + 26 + 8 + bullets_height(PATH, 15, nw, CAP_LH, CAP_GAP) + notes_pad)

    rows = [(now_cell, a_cell), (b_cell, c_cell), (d_cell, None)]
    row_hs = [max(l["h"], (r["h"] if r else notes_h)) for l, r in rows]

    top = 112
    gap_rows = 26
    H = int(round(top + sum(row_hs) + gap_rows * (len(rows) - 1) + 22 + 62))
    sheet = Image.new("RGB", (SW, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((M, 30), "Peak Formations page — four layout markups (preview drawing)", font=sfont(31, True), fill=S_TXT, anchor="la")
    d.text((M, 74), "The two parts from your screenshots: This week (ET) and Events and paper log. Phone width 393 dp. "
                    "Drawing only, not a phone screenshot.", font=sfont(15, False), fill=S_DIM, anchor="la")

    def paste_phone(img, x, y):
        x, y = int(round(x)), int(round(y))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=22, fill=255)
        sheet.paste(img, (x, y), mask)
        d.rounded_rectangle([x, y, x + img.width - 1, y + img.height - 1], radius=22, outline=COL_LINE, width=2)

    def draw_cell(cell, x, y):
        d.text((x, y), cell["title"], font=sfont(21, True), fill=S_GOLD, anchor="la")
        yy = y + TITLE_H
        for ln in cell["tag_lines"]:
            d.text((x, yy), ln, font=sfont(TAG_PX, False), fill=S_DIM, anchor="la")
            yy += TAG_LH
        yy += 10
        paste_phone(cell["img"], x, yy)
        yy += cell["img"].height + 14
        if cell["cap"]:
            yy = draw_bullets(d, x, yy, cell["cap"], CAP_PX, S_SOFT, PW, CAP_LH, CAP_GAP)
        return yy

    def draw_tabs_box(bx0, yb):
        by0 = yb + 12
        bh = 14 + 24 + 8 + len(C_TABROWS) * 26 + 14
        d.rounded_rectangle([bx0, round(by0), bx0 + PW, round(by0 + bh)], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d.text((bx0 + 16, by0 + 14), "TABS AT A GLANCE", font=sfont(18, True), fill=S_GOLD, anchor="la")
        ry = by0 + 14 + 24 + 8
        for name, desc in C_TABROWS:
            d.text((bx0 + 16, ry + 12), name, font=sfont(15, True), fill=S_TXT, anchor="lm")
            d.text((bx0 + 128, ry + 12), desc, font=sfont(15, False), fill=S_SOFT, anchor="lm")
            ry += 26

    y = top
    for (left, right), rh in zip(rows, row_hs):
        yb = draw_cell(left, M, y)
        if left is c_cell:
            draw_tabs_box(M, yb)
        if right is not None:
            yb_r = draw_cell(right, M + PW + G, y)
            if right is c_cell:
                draw_tabs_box(M + PW + G, yb_r)
        else:
            nx = int(round(M + PW + G))
            d.rounded_rectangle([nx, int(round(y)), nx + PW, int(round(y + rh))], radius=18, fill=COL_BG, outline=COL_LINE, width=2)
            ny = y + notes_pad
            d.text((nx + notes_pad, ny), "WHAT CHANGES IN ALL 4 OPTIONS", font=sfont(19, True), fill=S_GOLD, anchor="la")
            ny += 26 + 8
            ny = draw_bullets(d, nx + notes_pad, ny, RULES, CAP_PX, S_SOFT, PW - 2 * notes_pad, CAP_LH, CAP_GAP)
            ny += 14
            d.text((nx + notes_pad, ny), "OPEN POINTS FOR YOU", font=sfont(19, True), fill=S_GOLD, anchor="la")
            ny += 26 + 8
            ny = draw_bullets(d, nx + notes_pad, ny, OPEN, CAP_PX, S_SOFT, PW - 2 * notes_pad, CAP_LH, CAP_GAP)
            ny += 14
            d.text((nx + notes_pad, ny), "SUGGESTED PATH", font=sfont(19, True), fill=S_GOLD, anchor="la")
            ny += 26 + 8
            draw_bullets(d, nx + notes_pad, ny, PATH, CAP_PX, S_SOFT, PW - 2 * notes_pad, CAP_LH, CAP_GAP)
        y += rh + gap_rows

    d.line([(M, H - 64), (SW - M, H - 64)], fill=COL_LINE, width=1)
    d.text((M, H - 40), FOOT, font=sfont(14, False), fill=S_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_peak_formations_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
