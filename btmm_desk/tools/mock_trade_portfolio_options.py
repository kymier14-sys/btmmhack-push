#!/usr/bin/env python3
"""Preview: Trade Portfolio Dashboard - three layout markups (drawing only).

User request (2026-12-27 ~04:25 UTC): "let's start with number two" = item 16
in TODO.md, the Trade Portfolio Dashboard (MT4 utility, product 132081):
closed trade history by day and week, open trades, currency exposure, a
heatmap of open trades. Quick close buttons and auto close pairs cannot be
copied (BTMMHACK never sends orders).

Real data from the phone 2026-12-27 ~04:20 UTC (/api/trade-plan and
/api/pattern/trades): active account SIM-MXVC10Y1F1FC (ACTIVE), balance and
equity $199,125, open positions 0, closed orders 0, journal trades 0. The
drawings use 34 example closed trades over 4 ET weeks, 4 example open trades
and a 12-trade example journal, marked EXAMPLE.

Drawing only (not a phone screenshot, no app, server or phone change):
  A   One scroll: 4 tiles, day + week bars, open rows, exposure bars, journal
  B   Calendar heatmap: weeks x days grid, open heat tiles, exposure bars
  C   Three tabs: Closed | Open | Exposure

Writes shots/preview_trade_portfolio_options.png. Not financial advice.
"""
import os
from functools import lru_cache

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")


def _font_file(bold):
    for pth in (("/tmp/Roboto-Bold.ttf" if bold else "/tmp/Roboto-Regular.ttf"),
                os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")):
        if os.path.exists(pth):
            return pth
    raise SystemExit("no TTF font found")


Z = 1.3  # px per dp on the phone drawings
W = 393.0  # phone page width in dp (CSS px)
MARGIN = 14.0
CAP_DP = 1060.0  # tallest phone crop in dp

# page colours (same as alerts/ui_theme.mjs THEME_CSS); new page accent amber -> rose
BG = (13, 11, 24)      # #0D0B18
CARD = (24, 20, 43)    # #18142B
CARD2 = (21, 17, 42)   # #15112A
LINE = (44, 37, 71)    # #2C2547
LINE2 = (34, 28, 58)   # #221C3A
TXT = (241, 238, 255)  # #F1EEFF
DIM = (167, 159, 200)  # #A79FC8
DIM2 = (142, 134, 172) # #8E86AC
GOOD = (52, 211, 153)  # #34D399
GREEN_TX = (110, 231, 183)
RED_TX = (255, 143, 163)
WARN = (251, 191, 36)
BAD = (244, 63, 94)    # #F43F5E
A1 = (245, 158, 11)    # #F59E0B amber
A2 = (251, 113, 133)   # #FB7185 rose
BLUE_BAR = (96, 165, 250)
BLUE_TX = (147, 197, 253)
CHIP_BG = (34, 28, 58)
BTN_BG = (27, 22, 48)
BTN_LINE = (58, 49, 96)

# sheet colours
SHEET_BG = (8, 7, 15)
COL_BG = (15, 13, 27)
COL_LINE = (38, 34, 62)
S_TXT = (241, 238, 255)
S_DIM = (162, 155, 190)
S_SOFT = (203, 197, 224)
S_GOLD = (255, 226, 140)

# ---------------------------------------------------------------- example data
# Closed P&L per ET day, 4 recent weeks (Mon..Sun). EXAMPLE numbers.
CAL = [
    ("30 Nov", [14.5, -31.0, 3.8, -8.7, 11.0, 0.0, 0.0], -10.40),
    ("7 Dec", [12.5, -9.5, 41.2, -28.0, 33.6, 0.0, 0.0], 49.80),
    ("14 Dec", [-18.0, 36.5, -42.25, 15.0, 63.3, 0.0, 0.0], 54.55),
    ("21 Dec", [26.5, 39.2, -45.5, 51.0, 47.8, 0.0, 0.0], 119.00),
]
DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
DAY_LABELS = ["Mon 21", "Tue 22", "Wed 23", "Thu 24", "Fri 25", "Sat 26", "Sun 27"]
DAYS_THIS_WEEK = CAL[3][1]
WEEKS = [(w[0], w[2]) for w in CAL]
# Open E8 positions: symbol, side, lots, open P&L in $. EXAMPLE numbers.
OPEN = [
    ("XAUUSD", "BUY", 0.20, 36.40),
    ("GBPUSD", "SELL", 0.30, -18.60),
    ("NSDQ", "SELL", 0.10, 12.80),
    ("EURUSD", "BUY", 0.40, -6.20),
]
# Currency exposure in lots from the open trades above. EXAMPLE numbers.
EXPO = [("USD", -0.40), ("EUR", 0.40), ("GBP", -0.30), ("XAU", 0.20)]
# Last closed trades (ET close day, symbol, side, lots, P&L). EXAMPLE numbers.
LAST_CLOSED = [
    ("Thu 24", "XAUUSD", "BUY", 0.30, 62.00),
    ("Thu 24", "DOW", "SELL", 0.15, -11.00),
    ("Wed 23", "GBPJPY", "BUY", 0.20, -31.00),
    ("Wed 23", "BTCUSD", "BUY", 0.05, -14.50),
    ("Tue 22", "EURUSD", "BUY", 0.40, 12.40),
    ("Tue 22", "XAUUSD", "SELL", 0.20, 35.00),
    ("Tue 22", "NSDQ", "SELL", 0.10, -8.20),
]


@lru_cache(maxsize=None)
def _font(px, bold):
    return ImageFont.truetype(_font_file(bold), px)


def dp_px(size_dp, bold=False):
    return _font(max(5, int(round(size_dp * Z))), bold)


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
        while len(s) > 1 and self.tw(s + "\u2026", size, bold) > maxw:
            s = s[:-1]
        return s.rstrip() + "\u2026"

    def crop_to(self, hdp):
        px = min(self.img.height, int(round(hdp * Z)))
        return self.img.crop((0, 0, self.img.width, px))


# ----------------------------------------------------------- small parts
def info_icon(p, x, y, r=8.0):
    p.rect(x - r, y - r, x + r, y + r, r=r, fill=CHIP_BG, outline=LINE, width=0.9)
    p.text(x, y - 0.1, "i", 10.0, DIM, True, "mm")


def chev(p, cx, cy, s=5.0, col=DIM, down=False, lw=1.8):
    if down:
        pts = [(cx - s, cy - s * 0.45), (cx, cy + s * 0.5), (cx + s, cy - s * 0.45)]
    else:
        pts = [(cx - s * 0.45, cy - s), (cx + s * 0.5, cy), (cx - s * 0.45, cy + s)]
    p.line(pts, col, lw)


def side_badge_w(p, s, size=8.6, padx=5.5):
    return p.tw(s, size, True) + 2 * padx


def side_badge(p, x, y, s, size=8.6, padx=5.5, h=15.0):
    w = side_badge_w(p, s, size, padx)
    if s == "BUY":
        bg, fg, ln = (15, 52, 62), (165, 243, 252), (34, 140, 170)
    else:
        bg, fg, ln = (62, 21, 36), (254, 205, 211), (170, 60, 90)
    p.rect(x, y - h / 2.0, x + w, y + h / 2.0, r=h / 2.0, fill=bg, outline=ln, width=0.9)
    p.text(x + w / 2.0, y - 0.2, s, size, fg, True, "mm")
    return w


def fmt_pnl(v, cents=False):
    if v is None:
        return "-"
    if cents:
        sign = "+" if v > 0 else "-" if v < 0 else ""
        return sign + "$" + ("%.2f" % abs(v))
    return ("+" if v > 0 else "-" if v < 0 else "") + "$" + str(abs(w0(v)))


def w0(v):
    """Whole dollars, half away from zero."""
    return int(v + 0.5) if v >= 0 else -int(-v + 0.5)


def pnl_chip(p, xr, y, txt, pnl, size=10.2, padx=7.0, h=19.0):
    w = p.tw(txt, size, True) + 2 * padx
    if pnl > 0:
        bg, fg, ln = (16, 62, 50), GREEN_TX, (30, 110, 88)
    elif pnl < 0:
        bg, fg, ln = (66, 20, 38), RED_TX, (126, 36, 62)
    else:
        bg, fg, ln = CHIP_BG, DIM, LINE
    p.rect(xr - w, y - h / 2.0, xr, y + h / 2.0, r=7.0, fill=bg, outline=ln, width=0.9)
    p.text(xr - w / 2.0, y - 0.2, txt, size, fg, True, "mm")
    return w


def heat_col(v):
    """Closed P&L calendar cell colours (deeper = bigger)."""
    a = abs(v)
    if v > 0:
        if a >= 40:
            return (16, 92, 66), (190, 255, 226)
        if a >= 20:
            return (16, 72, 54), (150, 240, 205)
        if a >= 5:
            return (15, 52, 42), (120, 225, 190)
        return (15, 42, 36), (110, 210, 180)
    if v < 0:
        if a >= 40:
            return (104, 26, 48), (255, 200, 212)
        if a >= 20:
            return (82, 22, 42), (255, 180, 195)
        if a >= 5:
            return (60, 19, 36), (250, 160, 178)
        return (46, 17, 30), (240, 150, 168)
    return CARD2, DIM2


# ------------------------------------------------------------ page chrome
def topbar(p):
    p.rect(0, 0, W, 50, fill=(13, 11, 24))
    p.hline(0, W, 50, LINE, 1.0)
    p.rect(14, 12, 44, 38, r=7.5, fill=(255, 255, 255))
    p.line([(19.5, 31), (29.5, 18.5), (34.5, 28.5), (39.5, 20)], (241, 90, 36), 2.0)
    p.line([(19.5, 35.5), (31.5, 23), (36.5, 32.5), (40.5, 26.5)], (43, 169, 224), 1.7)
    p.text(52, 25, "BTMM", 14, TXT, True, "lm")
    p.text(52 + p.tw("BTMM", 14, True), 25, "HACK", 14, A2, True, "lm")
    mw = p.tw("Menu", 11.5, True) + 30
    p.rect(W - 14 - mw, 11.5, W - 14, 38.5, r=13.5, fill=CHIP_BG, outline=LINE, width=1.0)
    p.text(W - 14 - mw + 13, 24.7, "Menu", 11.5, TXT, True, "lm")
    chev(p, W - 14 - 12, 25.2, 3.3, DIM, down=True, lw=1.5)


def page_title(p, y, title, sub):
    p.text(MARGIN, y + 10, title, 21, TXT, True, "lm")
    info_icon(p, MARGIN + p.tw(title, 21, True) + 16, y + 10)
    y += 27
    for ln in p.wrap(sub, 12.2, False, W - 2 * MARGIN):
        p.text(MARGIN, y + 7.5, ln, 12.2, DIM, False, "lm")
        y += 16.5
    return y


def acct_row(p, y):
    name, st = "SIM-MXVC10Y1F1FC", "ACTIVE"
    sw = p.tw(name, 10.2, True) + 6 + p.tw(st, 9.0, True) + 10
    w = 22 + sw + 8
    p.rect(MARGIN, y, MARGIN + w, y + 24, r=12, fill=CHIP_BG, outline=LINE, width=0.9)
    p.d.ellipse([(MARGIN + 8) * Z, (y + 9.5) * Z, (MARGIN + 13) * Z, (y + 14.5) * Z], fill=GOOD)
    p.text(MARGIN + 17, y + 11.7, name, 10.2, TXT, True, "lm")
    sx = MARGIN + 17 + p.tw(name, 10.2, True) + 6
    p.rect(sx, y + 5, sx + p.tw(st, 9.0, True) + 10, y + 19, r=7, fill=(16, 60, 48))
    p.text(sx + 5, y + 11.8, st, 9.0, GREEN_TX, True, "lm")
    tag = "Synced 2 min ago"
    p.text(W - MARGIN, y + 11.8, tag, 10.0, DIM, False, "rm")
    cx = W - MARGIN - p.tw(tag, 10.0, False) - 9
    p.d.ellipse([(cx - 3) * Z, (y + 9) * Z, (cx + 3) * Z, (y + 15) * Z], fill=A2)
    return y + 24


def tile(p, x, y, w, h, label, value, sub, vcol=TXT, pct=None):
    p.rect(x, y, x + w, y + h, r=14, fill=CARD, outline=LINE, width=1.0)
    p.text(x + 12, y + 15, label.upper(), 9.4, DIM, True, "lm")
    maxw = w - 24 - (36 if pct is not None else 0)
    p.text(x + 12, y + 38, p.elide(value, 19, True, maxw), 19, vcol, True, "lm")
    p.text(x + 12, y + 57, p.elide(sub, 9.8, False, w - 24), 9.8, DIM, False, "lm")
    if pct is not None:
        cx, cy, r = x + w - 25, y + 40, 13
        wd = max(2, int(round(3.2 * Z)))
        p.d.ellipse([(cx - r) * Z, (cy - r) * Z, (cx + r) * Z, (cy + r) * Z], outline=LINE2, width=wd)
        p.d.arc([(cx - r) * Z, (cy - r) * Z, (cx + r) * Z, (cy + r) * Z], -90, -90 + 360 * pct, fill=A2, width=wd)
        p.text(cx, cy - 0.3, str(int(round(pct * 100))) + "%", 8.4, TXT, True, "mm")


def tiles2(p, y, items):
    gap, tw_, th = 8.0, (W - 2 * MARGIN - 8.0) / 2.0, 72.0
    for i, it in enumerate(items):
        tile(p, MARGIN + (i % 2) * (tw_ + gap), y + (i // 2) * (th + gap), tw_, th, **it)
    return y + 2 * th + gap


def tiles3(p, y, items):
    gap, tw_, th = 7.0, (W - 2 * MARGIN - 14.0) / 3.0, 66.0
    for i, (lab, val, sub, col) in enumerate(items):
        tx = MARGIN + i * (tw_ + gap)
        p.rect(tx, y, tx + tw_, y + th, r=14, fill=CARD, outline=LINE, width=1.0)
        p.text(tx + 10, y + 14, lab.upper(), 8.8, DIM, True, "lm")
        p.text(tx + 10, y + 35, p.elide(val, 17, True, tw_ - 20), 17, col, True, "lm")
        p.text(tx + 10, y + 54, p.elide(sub, 9.2, False, tw_ - 20), 9.2, DIM, False, "lm")
    return y + th


# ---------------------------------------------------------------- charts
def day_fmt(v):
    if v > 0:
        return "+$%.2f" % v, GREEN_TX
    if v < 0:
        return "-$%.2f" % -v, RED_TX
    return "$0", DIM2


def week_fmt(v):
    if v > 0:
        return "+$%.2f" % v, GREEN_TX
    if v < 0:
        return "-$%.2f" % -v, RED_TX
    return "$0", DIM2


def bar_chart(p, x0, x1, ytop, data, fmt, hi_idx=None, maxbar=28.0):
    """Zero-line bar chart: data = [(label, value)]; fmt(v) -> (text, colour)."""
    absmax = max([abs(v) for _, v in data] + [1e-9])
    colw = (x1 - x0) / float(len(data))
    yz = ytop + 14.0 + maxbar
    p.hline(x0, x1, yz, LINE, 0.9)
    for i, (lab, v) in enumerate(data):
        cx = x0 + colw * (i + 0.5)
        h = (abs(v) / absmax) * maxbar
        if v > 0:
            p.rect(cx - 9, yz - h, cx + 9, yz, r=3.0, fill=GOOD)
        elif v < 0:
            p.rect(cx - 9, yz, cx + 9, yz + h, r=3.0, fill=BAD)
        else:
            p.rect(cx - 9, yz - 0.9, cx + 9, yz + 0.9, r=0.9, fill=DIM2)
        txt, col = fmt(v)
        p.text(cx, yz - h - 8.5 if v >= 0 else yz + h + 8.5, txt, 9.4, col, True, "mm")
        hi = hi_idx is not None and i == hi_idx
        p.text(cx, yz + maxbar + 17.5, lab, 9.3, A2 if hi else DIM, hi, "mm")
    return yz + maxbar + 26.0


# -------------------------------------------------------------- card parts
def closed_card_a(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    h = 12.0 + 16.0 + 14.0 + 96.0 + 6.0 + 14.0 + 92.0 + 10.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Closed P&L", 13, TXT, True, "lm")
    p.text(ir, yy + 8.0, "in $ \u00b7 example", 10.2, DIM2, False, "rm")
    yy += 16.0
    p.text(ix, yy + 7.0, "By day \u00b7 this week (Mon 21 - Sun 27 Dec, ET)", 10.2, DIM, False, "lm")
    yy += 14.0
    yy = bar_chart(p, ix, ir, yy, list(zip(DAY_LABELS, DAYS_THIS_WEEK)), day_fmt, maxbar=28)
    yy += 6.0
    p.text(ix, yy + 7.0, "By week \u00b7 last 4 weeks (Mon - Sun)", 10.2, DIM, False, "lm")
    yy += 14.0
    bar_chart(p, ix, ir, yy, WEEKS, week_fmt, hi_idx=3, maxbar=26)
    return y + h


def open_card_rows(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rh = 27.0
    h = 12.0 + 18.0 + len(OPEN) * rh + 8.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Open trades", 13, TXT, True, "lm")
    p.text(ir, yy + 8.0, "4 open \u00b7 +$24", 10.2, DIM, False, "rm")
    yy += 18.0
    for i, (sym, side, lots, pnl) in enumerate(OPEN):
        ym = yy + rh / 2.0
        if i:
            p.hline(ix, ir, yy, LINE2, 0.9)
        p.text(ix, ym - 0.1, sym, 12.0, TXT, True, "lm")
        bw = side_badge(p, ix + 58.0, ym, side)
        p.text(ix + 58.0 + bw + 8.0, ym - 0.1, "%.2f lots" % lots, 10.2, DIM, False, "lm")
        pnl_chip(p, ir, ym, fmt_pnl(pnl, True), pnl)
        yy += rh
    return y + h


def open_card_tiles(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    gap, rgap, th = 8.0, 5.0, 56.0
    tw_ = (ir - ix - gap) / 2.0
    h = 12.0 + 18.0 + 2 * th + rgap + 10.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Open trades heatmap", 13, TXT, True, "lm")
    p.text(ir, yy + 8.0, "4 open \u00b7 +$24", 10.2, DIM, False, "rm")
    yy += 18.0
    for i, (sym, side, lots, pnl) in enumerate(OPEN):
        tx = ix + (i % 2) * (tw_ + gap)
        ty = yy + (i // 2) * (th + rgap)
        bg, ln = ((16, 52, 44), (30, 100, 80)) if pnl > 0 else ((56, 20, 37), (110, 32, 58))
        p.rect(tx, ty, tx + tw_, ty + th, r=12, fill=bg, outline=ln, width=1.0)
        p.text(tx + 10.0, ty + 16.0, sym, 12.5, TXT, True, "lm")
        side_badge(p, tx + tw_ - 10.0 - side_badge_w(p, side), ty + 16.0, side)
        p.text(tx + 10.0, ty + 40.0, "%.2f lots" % lots, 9.8, DIM, False, "lm")
        p.text(tx + tw_ - 10.0, ty + 40.0, fmt_pnl(pnl, True), 13.0,
               GREEN_TX if pnl > 0 else RED_TX, True, "rm")
    return y + h


def calendar_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    name_w, tot_w, cgap, ch, rgap = 38.0, 46.0, 2.5, 30.0, 4.0
    cx0 = ix + name_w + 3.0
    cx1 = ir - tot_w - 3.0
    cw = (cx1 - cx0 - 6 * cgap) / 7.0
    h = 12.0 + 18.0 + 14.0 + 16.0 + 4 * (ch + rgap) - rgap + 10.0 + 14.0 + 10.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Closed P&L calendar", 13, TXT, True, "lm")
    p.text(ir, yy + 8.0, "in $ \u00b7 example", 10.2, DIM2, False, "rm")
    yy += 18.0
    p.text(ix, yy + 7.0, "Last 4 weeks \u00b7 Mon-Sun ET \u00b7 whole dollars", 10.2, DIM, False, "lm")
    yy += 14.0
    hm = yy + 8.0
    for i, d in enumerate(DAYS):
        p.text(cx0 + i * (cw + cgap) + cw / 2.0, hm, d, 7.6, DIM, True, "mm")
    p.text(ir, hm, "WEEK", 7.6, DIM, True, "rm")
    yy += 16.0
    for wi, (wl, vals, tot) in enumerate(CAL):
        cur = wi == len(CAL) - 1
        ym = yy + ch / 2.0
        p.text(ix, ym - 0.1, wl, 9.6, A2 if cur else TXT, True, "lm")
        for i, v in enumerate(vals):
            bx = cx0 + i * (cw + cgap)
            bg, fg = heat_col(v)
            p.rect(bx, yy, bx + cw, yy + ch, r=7.0, fill=bg,
                   outline=(LINE2 if abs(v) < 0.005 else None), width=0.8)
            txt = "\u00b7" if abs(v) < 0.005 else ("+" if v > 0 else "-") + str(abs(w0(v)))
            p.text(bx + cw / 2.0, ym - 0.1, txt, 9.3, fg, True, "mm")
        tc = GREEN_TX if tot > 0 else RED_TX if tot < 0 else DIM2
        ts = ("+" if tot > 0 else "-" if tot < 0 else "") + "$" + str(abs(w0(tot)))
        p.text(ir, ym - 0.1, ts, 10.0, tc, True, "rm")
        yy += ch + rgap
    yy = yy - rgap + 10.0
    p.text(ix, yy + 7.0, "Green = plus \u00b7 red = minus \u00b7 tap a day for its trades", 9.3, DIM2, False, "lm")
    return y + h


def exposure_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rh = 24.0
    h = 12.0 + 18.0 + len(EXPO) * rh + 6.0 + 14.0 + 8.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Currency exposure", 13, TXT, True, "lm")
    lx = ir - 78.0
    p.rect(lx, yy + 5, lx + 8, yy + 11, r=2.5, fill=GOOD)
    p.text(lx + 11, yy + 8.0, "long", 9.3, DIM, False, "lm")
    p.rect(lx + 42, yy + 5, lx + 50, yy + 11, r=2.5, fill=BLUE_BAR)
    p.text(lx + 53, yy + 8.0, "short", 9.3, DIM, False, "lm")
    yy += 18.0
    tx0, tx1 = ix + 42.0, ir - 48.0
    cx = (tx0 + tx1) / 2.0
    half = (tx1 - tx0) / 2.0 - 2.0
    mx = max(abs(v) for _, v in EXPO)
    for name, v in EXPO:
        ym = yy + rh / 2.0
        p.text(ix, ym - 0.1, name, 11.5, TXT, True, "lm")
        p.rect(tx0, ym - 4.0, tx1, ym + 4.0, r=4.0, fill=CARD2, outline=LINE2, width=0.8)
        p.vline(cx, ym - 6.0, ym + 6.0, LINE, 1.0)
        w = abs(v) / mx * half
        if v > 0:
            p.rect(cx, ym - 4.0, cx + max(w, 3.0), ym + 4.0, r=3.0, fill=GOOD)
            col = GREEN_TX
        else:
            p.rect(cx - max(w, 3.0), ym - 4.0, cx, ym + 4.0, r=3.0, fill=BLUE_BAR)
            col = BLUE_TX
        p.text(ir, ym - 0.1, ("+" if v > 0 else "-") + ("%.2f" % abs(v)), 10.5, col, True, "rm")
        yy += rh
    p.text(ix, yy + 7.0, "Open trades only. Lots, from the pair name. Example.", 9.4, DIM2, False, "lm")
    return y + h


def journal_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    h = 12.0 + 18.0 + 16.0 + 15.0 + 9.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Trade journal", 12.5, TXT, True, "lm")
    p.text(ir - 8, yy + 8.0, "Open /pattern", 10.4, A2, True, "rm")
    chev(p, ir - 2.5, yy + 8.0, 3.2, A2, lw=1.5)
    yy += 18.0
    p.text(ix, yy + 7.0, "12 trades \u00b7 7 W / 5 L \u00b7 win 58% \u00b7 avg R +0.42", 10.6, TXT, False, "lm")
    yy += 16.0
    p.text(ix, yy + 6.5, "Manual log on /pattern. Example numbers.", 9.4, DIM2, False, "lm")
    return y + h


def foot(p, y):
    p.text(MARGIN, y + 8.0, "Read only. No orders. Not financial advice.", 9.8, DIM2, False, "lm")
    p.text(MARGIN, y + 24.0, "Data: E8 sync + /pattern journal \u00b7 example numbers.", 9.8, DIM2, False, "lm")
    return y + 34.0


# ============================================================ OPTION A
def draw_a():
    p = P(1060)
    topbar(p)
    y = 62.0
    y = page_title(p, y, "Portfolio", "Closed P&L, open trades and currency exposure. Read only from your E8 account.")
    y += 6
    y = acct_row(p, y)
    y += 10
    y = tiles2(p, y, [
        dict(label="Balance", value="$199,125", sub="Equity $199,125"),
        dict(label="Open P&L", value="+$24", sub="4 open trades", vcol=GREEN_TX),
        dict(label="Closed this week", value="+$119", sub="12 trades \u00b7 6 W / 6 L", vcol=GREEN_TX),
        dict(label="Win rate", value="50%", sub="17 W / 17 L \u00b7 4 weeks", pct=0.50),
    ])
    y += 10
    y = closed_card_a(p, y)
    y += 10
    y = open_card_rows(p, y)
    y += 10
    y = exposure_card(p, y)
    y += 10
    y = journal_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(CAP_DP, y + 6))


# ============================================================ OPTION B
def draw_b():
    p = P(1060)
    topbar(p)
    y = 62.0
    y = page_title(p, y, "Portfolio", "Closed P&L, open trades and currency exposure. Read only from your E8 account.")
    y += 6
    y = acct_row(p, y)
    y += 10
    y = tiles3(p, y, [
        ("Balance", "$199,125", "Equity $199,125", TXT),
        ("Open P&L", "+$24", "4 open", GREEN_TX),
        ("This week", "+$119", "12 trades", GREEN_TX),
    ])
    y += 10
    y = calendar_card(p, y)
    y += 10
    y = open_card_tiles(p, y)
    y += 10
    y = exposure_card(p, y)
    y += 10
    y = journal_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(CAP_DP, y + 6))


# ============================================================ OPTION C
def last_closed_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rh = 25.0
    h = 12.0 + 18.0 + len(LAST_CLOSED) * rh + 6.0 + 14.0 + 8.0
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12.0
    p.text(ix, yy + 8.0, "Last closed trades", 13, TXT, True, "lm")
    p.text(ir, yy + 8.0, "newest first \u00b7 34", 10.2, DIM, False, "rm")
    yy += 18.0
    for i, (day, sym, side, lots, pnl) in enumerate(LAST_CLOSED):
        ym = yy + rh / 2.0
        if i:
            p.hline(ix, ir, yy, LINE2, 0.9)
        p.text(ix, ym - 0.1, day, 9.8, DIM, False, "lm")
        p.text(ix + 46.0, ym - 0.1, sym, 11.6, TXT, True, "lm")
        bw = side_badge(p, ix + 104.0, ym, side, size=8.2, padx=5.0, h=14.0)
        p.text(ix + 104.0 + bw + 8.0, ym - 0.1, "%.2f" % lots, 10.0, DIM, False, "lm")
        p.text(ir, ym - 0.1, fmt_pnl(pnl, True), 11.0, GREEN_TX if pnl > 0 else RED_TX, True, "rm")
        yy += rh
    p.text(ix, yy + 7.0, "Close time in ET. From the E8 closed orders. Example.", 9.4, DIM2, False, "lm")
    return y + h


def draw_c():
    p = P(1060)
    topbar(p)
    y = 62.0
    y = page_title(p, y, "Portfolio", "Closed P&L, open trades and currency exposure. Read only from your E8 account.")
    y += 6
    y = acct_row(p, y)
    y += 10
    # sticky tab switch: Closed | Open | Exposure
    th = 36.0
    p.rect(MARGIN, y, W - MARGIN, y + th, r=11, fill=CARD2, outline=LINE2, width=0.9)
    inner = (W - 2 * MARGIN) - 6.0
    tx = MARGIN + 3.0
    for lab, frac, act in (("Closed", 0.36, True), ("Open 4", 0.30, False), ("Exposure", 0.34, False)):
        w = inner * frac
        if act:
            p.rect(tx, y + 3, tx + w, y + th - 3, r=8.5, fill=A2)
            p.text(tx + w / 2.0, y + th / 2.0 - 0.3, lab, 11.2, (40, 14, 24), True, "mm")
        else:
            p.text(tx + w / 2.0, y + th / 2.0 - 0.3, lab, 11.2, DIM, True, "mm")
        tx += w
    y += th + 10
    y = tiles3(p, y, [
        ("Closed this week", "+$119", "12 trades", GREEN_TX),
        ("Last 4 weeks", "+$213", "34 trades", GREEN_TX),
        ("Win rate", "50%", "17 W / 17 L", TXT),
    ])
    y += 10
    y = closed_card_a(p, y)
    y += 10
    y = last_closed_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(CAP_DP, y + 6))


# ================================================================= sheet
@lru_cache(maxsize=None)
def sfont(px, bold=False):
    return ImageFont.truetype(_font_file(bold), px)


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
        d.text((x, y), "\u2022", font=sfont(px, True), fill=S_GOLD, anchor="la")
        for ln in swwrap(it, px, maxw - 16):
            d.text((x + 16, y), ln, font=sfont(px, False), fill=fill, anchor="la")
            y += lh
        y += gap
    return y


A_TAG = "One page, one scroll. No tabs, no taps."
A_CAP = [
    "4 tiles: Balance, Open P&L, Closed this week, Win rate.",
    "Closed P&L: 7 day bars (Mon-Sun, ET, this week) and 4 week bars under it. Green = plus, red = minus.",
    "Open trades: one row per position: symbol, side, lots, open P&L in a heat chip (green = plus, red = minus).",
    "Currency exposure: bars in lots from the open trades. Right = long, left = short.",
    "Journal line: the manual /pattern journal numbers + a link.",
]
B_TAG = "The product look: closed P&L as a week-by-day grid."
B_CAP = [
    "Closed P&L calendar: columns Mon-Sun, rows the last 4 weeks, week total at right. Green cell = plus, red = minus; deeper = bigger. Tap a day to list its trades.",
    "Open trades heatmap: one tile per open position (symbol, side, lots, open P&L).",
    "3 tiles: Balance, Open P&L, Closed this week.",
    "Currency exposure bars and the journal line under it.",
]
C_TAG = "Split it: Closed | Open | Exposure."
C_CAP = [
    "Sticky tab switch at the top. Each tab holds one part, so the page stays short.",
    "Closed tab (drawn): 3 tiles, day bars, week bars, last closed trades (day, symbol, side, lots, P&L).",
    "Open tab: heatmap tiles + rows with lots and open P&L.",
    "Exposure tab: currency bars + long / short lots per currency.",
    "Journal link sits in the page head.",
]
LIVE_TITLE = "LIVE ON THE PHONE TODAY (REAL DATA)"
LIVE_CAP = [
    "Account SIM-MXVC10Y1F1FC (ACTIVE): balance $199,125, equity $199,125.",
    "Open positions 0 \u00b7 closed orders 0 \u00b7 journal trades 0.",
    "Empty lines used today: \"No open trades now.\" \u00b7 \"No closed trades yet.\" \u00b7 \"No journal trades yet.\"",
    "All 34 closed trades, 4 open trades and the journal numbers in the drawings are EXAMPLES so you can judge the layout.",
]
RULES = [
    "Data: the E8 read-only sync you already have on /trade-plan (closed orders, open positions, balance; every 10 min) + the manual trade journal on /pattern. No new E8 calls.",
    "No close buttons and no auto-close pairs: the app never sends orders (E8 is read only).",
    "Open positions carry no entry price, so the product's \"D\" outline (drawdown above the average price) is out. Heat = open P&L only.",
    "Currency exposure draft: lots per currency from the pair name (EURUSD BUY 0.40 = EUR +0.40 / USD -0.40). XAU and BTC get own rows; indices (NSDQ, SP, DOW, DAX) count in USD.",
    "Days and weeks use ET time. Week = Monday to Sunday ET.",
    "New page /portfolio. One new page file + route; no server data change; no app change.",
]
OPEN_PTS = [
    "Pick A, B or C, or a mix (for example B's calendar inside A's one scroll).",
    "Where it lives: new page /portfolio (suggested), or a block on /trade-plan or /pattern?",
    "Which parts: closed by day + week, open trades, currency exposure, journal line. All four are drawn - say if one can go.",
    "Exposure rule and Mon-Sun ET weeks OK as drafted? Add /portfolio to the app's AI Desk DASHBOARDS panel later (app update), or web menu only (suggested)?",
]
PICK = [
    "Option A. One scroll fits the phone, shows all four parts and needs no taps. Add B's calendar if you want the product look.",
]
FOOT = ("Preview drawing only (not a phone screenshot). Design only: nothing changes on the phone or server "
        "until you pick. Pick A, B, C or a mix. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    panels = {"A": draw_a(), "B": draw_b(), "C": draw_c()}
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

    a_cell = cell_parts("A", "OPTION A \u2014 One scroll (recommended)", A_TAG, A_CAP)
    b_cell = cell_parts("B", "OPTION B \u2014 Calendar heatmap", B_TAG, B_CAP)
    c_cell = cell_parts("C", "OPTION C \u2014 Three tabs", C_TAG, C_CAP)

    notes_pad = 18
    nw = PW - 2 * notes_pad

    def sec_h(title, items):
        return 26 + 8 + bullets_height(items, CAP_PX, nw, CAP_LH, CAP_GAP) + 14

    notes_h = (notes_pad + sec_h(LIVE_TITLE, LIVE_CAP) + sec_h("DATA AND LIMITS (ALL OPTIONS)", RULES)
               + sec_h("OPEN POINTS FOR YOU", OPEN_PTS) + sec_h("IF I WERE PICKING", PICK) - 14 + notes_pad)

    rows = [(a_cell, b_cell), (c_cell, None)]
    row_hs = [max(l["h"], (r["h"] if r else notes_h)) for l, r in rows]

    top = 126
    gap_rows = 26
    foot_lines = swwrap(FOOT, 14, SW - 2 * M)
    foot_h = 26 + len(foot_lines) * 20 + 22
    H = int(round(top + sum(row_hs) + gap_rows * (len(rows) - 1) + foot_h))
    sheet = Image.new("RGB", (SW, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    title = "Trade Portfolio Dashboard \u2014 three layout markups (preview drawing)"
    tpx = 31
    while tpx > 18 and sfont(tpx, True).getlength(title) > SW - 2 * M:
        tpx -= 1
    d.text((M, 30), title, font=sfont(tpx, True), fill=S_TXT, anchor="la")
    sub = ("From the Trade Portfolio Dashboard (MT4 utility): closed P&L by day and week, open trades, "
           "currency exposure. Phone width 393 dp. Example numbers \u2014 live E8 sync has 0 closed orders "
           "and 0 open trades, journal 0 trades.")
    sy = 76
    for ln in swwrap(sub, 15, SW - 2 * M):
        d.text((M, sy), ln, font=sfont(15, False), fill=S_DIM, anchor="la")
        sy += 21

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

    def draw_notes(nx, y, rh):
        d.rounded_rectangle([nx, int(round(y)), nx + PW, int(round(y + rh))], radius=18,
                            fill=COL_BG, outline=COL_LINE, width=2)
        ny = y + notes_pad
        for title, items in ((LIVE_TITLE, LIVE_CAP), ("DATA AND LIMITS (ALL OPTIONS)", RULES),
                             ("OPEN POINTS FOR YOU", OPEN_PTS), ("IF I WERE PICKING", PICK)):
            d.text((nx + notes_pad, ny), title, font=sfont(19, True), fill=S_GOLD, anchor="la")
            ny += 26 + 8
            ny = draw_bullets(d, nx + notes_pad, ny, items, CAP_PX, S_SOFT, nw, CAP_LH, CAP_GAP)
            ny += 14

    y = top
    for (left, right), rh in zip(rows, row_hs):
        draw_cell(left, M, y)
        if right is not None:
            draw_cell(right, M + PW + G, y)
        else:
            draw_notes(int(round(M + PW + G)), y, rh)
        y += rh + gap_rows

    fy = H - 22 - len(foot_lines) * 20
    d.line([(M, fy - 16), (SW - M, fy - 16)], fill=COL_LINE, width=1)
    for i, ln in enumerate(foot_lines):
        d.text((M, fy + i * 20), ln, font=sfont(14, False), fill=S_DIM, anchor="la")

    out = os.path.join(out_dir, "preview_trade_portfolio_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
