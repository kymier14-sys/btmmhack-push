#!/usr/bin/env python3
"""Preview: the 6-step block on the web pages - three options (drawing only).

User request 2026-12-27 ~20:10 UTC with a phone screenshot of High Low Alerts:
"this particular segment of the widget or trade plan kind of unfits all the
other web pages can you fix it to relate to other web pages please send me
examples before you make any chances"

The segment is the "Find a trade setup in 6 steps" block on the High Low
Alerts page (step cards 1 News .. 6 Trade Plan). It sits only on High Low,
takes about half the phone screen, and links to 6 of the 10 web pages.

Three drawn options, each shown on High Low and on another page:
  A  Shared Pages switch on every page: 6 step chips + 4 extra tool chips,
     current page highlighted. Replaces the 6 big cards.
  B  All 10 pages map on High Low only (6 steps + 4 extra tools in compact
     cards); every other page gets a small "All pages" pill.
  C  Remove the block; an "All pages" pill next to "What this means" on every
     page opens a bottom sheet with all 10 pages.

Drawing only: no web page, server, app or phone change. Writes
shots/preview_pages_block_options.png. Not financial advice.
"""
import os
from functools import lru_cache

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"

Z = 1.3
W = 393.0
CAP_DP = 600.0

BG = (13, 11, 24)
CARD = (24, 20, 43)
CARD2 = (21, 17, 42)
LINE = (44, 37, 71)
LINE2 = (34, 28, 58)
TXT = (241, 238, 255)
DIM = (167, 159, 200)
DIM2 = (142, 134, 172)
GOOD = (52, 211, 153)
GREEN_TX = (110, 231, 183)
WARN = (251, 191, 36)
CHIP_BG = (34, 28, 58)
BTN_BG = (27, 22, 48)
BTN_LINE = (58, 49, 96)

SHEET_BG = (8, 7, 15)
COL_BG = (15, 13, 27)
COL_LINE = (44, 38, 72)
S_TXT = (241, 238, 255)
S_DIM = (162, 155, 190)
S_SOFT = (203, 197, 224)
S_GOLD = (255, 226, 140)

ACC_HOME = ((139, 92, 246), (236, 72, 153))     # violet -> pink
ACC_PORT = ((245, 158, 11), (251, 113, 133))    # amber -> rose
ACC_PLAN = ((34, 197, 94), (163, 230, 53))      # green -> lime

STEPS = [
    ("1", "news", "News Releases", "News", "Check the news"),
    ("2", "asia", "Asia Report", "Asia", "Read the Asia bias"),
    ("3", "home", "High Low Alerts", "High Low", "Check the key levels"),
    ("4", "tracker", "Peak Formations", "Tracker", "Check the cycle"),
    ("5", "pattern", "Pattern Agent", "Pattern", "Read the signal"),
    ("6", "trade-plan", "Trade Plan", "Trade Plan", "Check your plan"),
]
EXTRAS = [
    ("BX", "box", "Box Sweeps", "Box Sweeps", "Paper box record"),
    ("AI", "desk", "AI Desk", "AI Desk", "Chat with the desk"),
    ("PF", "portfolio", "Portfolio", "Portfolio", "Results calendar"),
    ("TM", "trade-manager", "Trade Manager", "Trade Manager", "Checklist + plans"),
]


def _font_file(bold):
    for pth in ((RB if bold else RR), os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")):
        if os.path.exists(pth):
            return pth
    raise SystemExit("no TTF font found")


@lru_cache(maxsize=None)
def _font(px, bold):
    return ImageFont.truetype(_font_file(bold), px)


def dp_px(size_dp, bold=False):
    return _font(max(5, int(round(size_dp * Z))), bold)


def sfont(px, bold=False):
    return _font(px, bold)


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
        elif anchor == "rm":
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

    def circle(self, cx, cy, r, fill=None, outline=None, width=1.0):
        self.d.ellipse(
            [round((cx - r) * Z), round((cy - r) * Z), round((cx + r) * Z), round((cy + r) * Z)],
            fill=fill, outline=outline, width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def hline(self, x0, x1, y, color, width=1.0):
        self.d.line([(round(x0 * Z), round(y * Z)), (round(x1 * Z), round(y * Z))],
                    fill=color, width=max(1, int(round(width * Z))))

    def line(self, pts, color, width=1.0):
        self.d.line([(round(px * Z), round(py * Z)) for px, py in pts], fill=color,
                    width=max(1, int(round(width * Z))), joint="curve")

    def elide(self, s, size, bold, maxw):
        if self.tw(s, size, bold) <= maxw:
            return s
        while len(s) > 1 and self.tw(s + "\u2026", size, bold) > maxw:
            s = s[:-1]
        return s.rstrip() + "\u2026"

    def dim(self, alpha=182):
        ov = Image.new("RGBA", self.img.size, (5, 4, 12, alpha))
        base = self.img.convert("RGBA")
        base.alpha_composite(ov)
        self.img = base.convert("RGB")
        self.d = ImageDraw.Draw(self.img)

    def out(self):
        return self.img.crop((0, 0, self.img.width, int(round(CAP_DP * Z))))


def mix(c1, c2, t):
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(3))


# ---------------------------------------------------------------- shared page parts
def topbar(p, a1, a2):
    p.rect(0, 0, W, 48, fill=(13, 11, 24))
    p.hline(0, W, 48, LINE, 1)
    # small BTMM logo
    p.rect(14, 11, 40, 35, r=7, fill=(255, 255, 255))
    p.line([(19, 27), (24, 21), (28, 28), (34, 20)], (241, 90, 36), 2.2)
    p.line([(19, 31), (25, 25), (29, 31), (35, 25)], (43, 169, 224), 1.9)
    p.text(47, 22.5, "BTMM", 15.5, TXT, True)
    bw = p.tw("BTMM", 15.5, True)
    p.text(47 + bw, 22.5, "HACK", 15.5, a2, True)
    # menu pill
    p.rect(W - 14 - 66, 11, W - 14, 37, r=13, fill=CHIP_BG, outline=BTN_LINE, width=1)
    p.text(W - 14 - 33, 23.5, "Menu \u25be", 11.5, TXT, True, "mm")


def step_chip(p, x, y, label, a2):
    w = p.tw(label, 8.8, True) + 18
    p.rect(x, y, x + w, y + 18, r=9, fill=mix(CARD, a2, 0.16), outline=LINE, width=0.9)
    p.text(x + w / 2.0, y + 8.6, label, 8.8, a2, True, "mm")
    return w


def help_pill(p, x, y, label, a2=None, icon=True):
    w = p.tw(label, 11, False) + 30
    p.rect(x, y, x + w, y + 27, r=13.5, fill=BTN_BG, outline=BTN_LINE, width=0.9)
    if icon:
        p.circle(x + 14, y + 13.5, 7.5, fill=None, outline=DIM, width=1.1)
        p.text(x + 14, y + 13, "i", 8.5, DIM, True, "mm")
        p.text(x + 26, y + 13.3, label, 11, DIM, False)
    else:
        p.text(x + w / 2.0, y + 13.3, label, 11, TXT, True, "mm")
    return w


def page_head(p, chip, title, sub, a1, a2, live=False, all_pages=False):
    y = 58
    step_chip(p, 14, y, chip, a2)
    y += 24
    p.text(14, y + 10, title, 24, TXT, True)
    y += 28
    p.text(14, y + 6, sub, 11.5, DIM, False)
    y += 18
    w = help_pill(p, 14, y, "What this means", a2)
    if all_pages:
        help_pill(p, 14 + w + 7, y, "All pages \u25be", a2, icon=False)
    y += 32
    if live:
        # live pill + sound button on one row
        lw = p.tw("last check 14:56:00 ET", 10.2, False) + 26
        p.rect(14, y, 14 + lw, y + 25, r=12.5, fill=CARD, outline=LINE, width=0.9)
        p.circle(25, y + 12.5, 3.6, fill=a2)
        p.text(33, y + 12.8, "last check 14:56:00 ET", 10.2, DIM, False)
        bx = 14 + lw + 7
        bw = p.tw("Turn on sound + alerts", 10.8, True) + 22
        p.rect(bx, y, bx + bw, y + 25, r=12.5, fill=CHIP_BG, outline=BTN_LINE, width=1)
        p.text(bx + bw / 2.0, y + 12.6, "Turn on sound + alerts", 10.8, TXT, True, "mm")
        y += 34
    return y


def stat_tile(p, x, y, w, h, label, value, sub, vcol=TXT):
    p.rect(x, y, x + w, y + h, r=15, fill=CARD, outline=LINE, width=1)
    p.text(x + 11, y + 15, label, 8.8, DIM, True)
    p.text(x + 11, y + 37, value, 21, vcol, True)
    p.text(x + 11, y + 57, sub, 8.6, DIM, False)


def home_tiles(p, y):
    x1, x2 = 14, 14 + 179
    gap = 7
    stat_tile(p, x1, y, 179, 72, "PAIRS WATCHED", "5", "of 12 max")
    stat_tile(p, x2 + gap, y, 179, 72, "WAITING", "20", "ARMED")
    y += 79
    stat_tile(p, x1, y, 179, 72, "TOUCHED", "0", "FIRED")
    stat_tile(p, x2 + gap, y, 179, 72, "25+ PIPS PAST", "2", "BEYOND")
    return y + 72


def portfolio_content(p, y):
    gap = 7
    stat_tile(p, 14, y, 179, 72, "NET P&L \u00b7 MONTH", "+$1,240", "closed trades", GREEN_TX)
    stat_tile(p, 14 + 179 + gap, y, 179, 72, "CLOSED", "34", "this month")
    y += 79
    # small calendar heat card
    p.rect(14, y, W - 14, y + 128, r=16, fill=CARD, outline=LINE, width=1)
    p.text(26, y + 16, "DECEMBER HEAT MAP", 9.2, DIM, True)
    p.text(W - 26, y + 16, "EXAMPLE", 8.2, DIM2, True, "rm")
    days = [4.2, -2.8, 0.6, 5.1, -1.3, 3.8, 2.2, -4.4, 1.7, 0.0, 4.9, -0.8, 3.1, 6.2,
            -2.1, 0.9, -3.6, 2.8, 1.1, 4.4, 0.0, 0.0, -1.9, 3.2, 2.6, -2.7, 0.5, 5.3]
    bw, bh, g = 27.6, 22, 4.6
    for i, v in enumerate(days):
        r, c = divmod(i, 7)
        x = 26 + c * (bw + g)
        yy = y + 30 + r * (bh + g)
        if v > 0:
            col = mix((17, 48, 42), (52, 211, 153), min(1.0, 0.25 + v / 7.0))
            tc = (6, 30, 22)
        elif v < 0:
            col = mix((52, 24, 34), (244, 63, 94), min(1.0, 0.25 + (-v) / 5.0))
            tc = (46, 8, 18)
        else:
            col, tc = (28, 23, 48), DIM2
        p.rect(x, yy, x + bw, yy + bh, r=6, fill=col, outline=LINE2, width=0.8)
        if v != 0:
            p.text(x + bw / 2.0, yy + bh / 2.0 - 0.3, ("+" if v > 0 else "\u2212") + ("%.1f" % abs(v)), 7.6, tc, True, "mm")
    return y + 128


def trade_plan_content(p, y):
    gap = 7
    stat_tile(p, 14, y, 179, 72, "DEPOSIT", "$199,125", "start balance")
    stat_tile(p, 14 + 179 + gap, y, 179, 72, "STEP", "11", "of 17")
    y += 79
    p.rect(14, y, W - 14, y + 106, r=16, fill=CARD, outline=LINE, width=1)
    p.text(26, y + 18, "STEP 11 \u00b7 TARGET $200,120", 9.2, DIM, True)
    p.text(26, y + 38, "LOTS TP1 0.18  \u00b7  TP2 0.36  \u00b7  TP3 0.72", 11.5, TXT, True)
    p.rect(26, y + 54, W - 26, y + 56, r=1, fill=LINE)
    p.text(26, y + 70, "Current row is marked blue on the live page.", 9.8, DIM, False)
    p.text(26, y + 86, "Tap a row to see the full ladder and trade log.", 9.8, DIM, False)
    return y + 106


# ---------------------------------------------------------------- Option A: shared switch
def pages_switcher(p, y, active, a1, a2):
    x0, x1 = 14, W - 14
    pad = 10
    h = 178
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1)
    p.text(x0 + pad + 2, y + 14, "PAGES", 9.4, DIM2, True)
    p.text(x1 - pad - 2, y + 14, "Tap a page to switch", 8.8, DIM, False, "rm")
    x_in0, x_in1 = x0 + pad, x1 - pad
    gap = 5
    cw = (x_in1 - x_in0 - 2 * gap) / 3.0
    yy = y + 25
    p.text(x_in0 + 2, yy + 5, "TRADE SETUP \u00b7 6 STEPS", 8.0, DIM2, True)
    yy += 14
    for i, (num, pid, full, short, _) in enumerate(STEPS):
        r, c = divmod(i, 3)
        cx = x_in0 + c * (cw + gap)
        cy = yy + r * (27 + gap)
        on = pid == active
        p.rect(cx, cy, cx + cw, cy + 27, r=10, fill=a2 if on else BTN_BG, outline=a2 if on else LINE, width=1)
        if on:
            p.text(cx + cw / 2.0, cy + 13.0, num + "  " + short + " \u00b7 here", 9.4, (255, 255, 255), True, "mm")
        else:
            fg_num = a2
            nw = p.tw(num, 9.4, True)
            label = short
            total = nw + 4 + p.tw(label, 9.6, True)
            sx = cx + (cw - total) / 2.0
            p.text(sx, cy + 13.0, num, 9.4, fg_num, True)
            p.text(sx + nw + 4, cy + 13.0, label, 9.6, TXT, True)
    yy += 2 * 27 + gap + 9
    p.text(x_in0 + 2, yy + 5, "EXTRA TOOLS", 8.0, DIM2, True)
    yy += 14
    cw2 = (x_in1 - x_in0 - gap) / 2.0
    for i, (code, pid, full, short, _) in enumerate(EXTRAS):
        r, c = divmod(i, 2)
        cx = x_in0 + c * (cw2 + gap)
        cy = yy + r * (26 + gap)
        on = pid == active
        p.rect(cx, cy, cx + cw2, cy + 26, r=10, fill=a2 if on else BTN_BG, outline=a2 if on else LINE, width=1)
        fg = (255, 255, 255) if on else TXT
        fg_code = (255, 255, 255) if on else a2
        total = p.tw(code, 8.2, True) + 6 + p.tw(short, 9.6, True)
        sx = cx + (cw2 - total) / 2.0
        p.text(sx, cy + 12.7, code, 8.2, fg_code, True)
        p.text(sx + p.tw(code, 8.2, True) + 6, cy + 12.7, short + (" \u00b7 here" if on else ""), 9.6, fg, True)
    return y + h


# ---------------------------------------------------------------- Option B: all-pages directory
def compact_tile(p, x, y, w, h, badge, name, sub, on, a2):
    p.rect(x, y, x + w, y + h, r=13, fill=mix(CARD, a2, 0.13) if on else CARD, outline=a2 if on else LINE, width=1.1 if on else 1)
    p.circle(x + 23, y + h / 2.0, 11.5, fill=a2 if on else CHIP_BG, outline=None if on else LINE, width=1)
    p.text(x + 23, y + h / 2.0 - 0.3, badge, 8.8, (255, 255, 255) if on else a2, True, "mm")
    p.text(x + 41, y + 15, p.elide(name, 11.4, True, w - 50), 11.4, TXT, True)
    p.text(x + 41, y + 31, p.elide(sub, 8.8, False, w - 50), 8.8, DIM, False)


def pages_directory(p, y, active, a1, a2):
    x0, x1 = 14, W - 14
    p.text(x0, y + 9, "All pages", 15, TXT, True)
    p.circle(x0 + p.tw("All pages", 15, True) + 14, y + 9, 8, fill=CHIP_BG, outline=LINE, width=0.9)
    p.text(x0 + p.tw("All pages", 15, True) + 14, y + 8.7, "i", 8.5, DIM, True, "mm")
    p.text(x1, y + 9, "10 pages \u00b7 tap to open", 9.4, DIM, False, "rm")
    y += 26
    gap = 7
    tw = (x1 - x0 - gap) / 2.0
    th = 46
    p.text(x0 + 1, y + 5, "TRADE SETUP \u00b7 6 STEPS", 8.2, DIM2, True)
    y += 14
    for i, (num, pid, full, short, sub) in enumerate(STEPS):
        r, c = divmod(i, 2)
        compact_tile(p, x0 + c * (tw + gap), y + r * (th + gap), tw, th, num, full, sub, pid == active, a2)
    y += 3 * th + 2 * gap + 12
    p.text(x0 + 1, y + 5, "EXTRA TOOLS", 8.2, DIM2, True)
    y += 14
    for i, (code, pid, full, short, sub) in enumerate(EXTRAS):
        r, c = divmod(i, 2)
        compact_tile(p, x0 + c * (tw + gap), y + r * (th + gap), tw, th, code, full, sub, pid == active, a2)
    return y + 2 * th + gap


# ---------------------------------------------------------------- Option C: bottom sheet
def all_pages_sheet(p, active, a2):
    top = 168
    p.rect(0, top, W, CAP_DP + 40, r=22, fill=CARD, outline=LINE, width=1.2)
    p.rect(W / 2.0 - 19, top + 10, W / 2.0 + 19, top + 14, r=2, fill=LINE)
    p.text(18, top + 32, "All pages", 17, TXT, True)
    p.text(18, top + 51, "Tap a page to open it. 10 pages in two groups.", 10.2, DIM, False)
    # close button
    p.circle(W - 18 - 14, top + 30, 14, fill=CHIP_BG, outline=BTN_LINE, width=1)
    p.text(W - 18 - 14, top + 29.5, "\u2715", 11, TXT, False, "mm")
    x0, x1 = 14, W - 14
    gap = 6
    tw = (x1 - x0 - gap) / 2.0
    th = 39
    y = top + 66
    p.text(x0 + 1, y + 5, "TRADE SETUP \u00b7 6 STEPS", 8.2, DIM2, True)
    y += 14
    for i, (num, pid, full, short, sub) in enumerate(STEPS):
        r, c = divmod(i, 2)
        compact_tile(p, x0 + c * (tw + gap), y + r * (th + gap), tw, th, num, full, sub, pid == active, a2)
    y += 3 * th + 2 * gap + 9
    p.text(x0 + 1, y + 5, "EXTRA TOOLS", 8.2, DIM2, True)
    y += 14
    for i, (code, pid, full, short, sub) in enumerate(EXTRAS):
        r, c = divmod(i, 2)
        compact_tile(p, x0 + c * (tw + gap), y + r * (th + gap), tw, th, code, full, sub, pid == active, a2)
    p.text(W / 2.0, CAP_DP - 16, "Research pages only. Not financial advice.", 8.8, DIM2, False, "mm")


# ---------------------------------------------------------------- phone screens
def home_base(a1, a2, content_y):
    p = P()
    topbar(p, a1, a2)
    y = page_head(p, "STEP 3 OF 6", "High Low Alerts", "Live prices. Checked every 2 minutes.", a1, a2, live=True)
    return p, y


def screen_a_home():
    p, y = home_base(*ACC_HOME, 0)
    y = pages_switcher(p, y, "home", *ACC_HOME)
    y += 12
    p.text(14, y + 8, "PAIRS AND LEVELS", 11.5, TXT, True)
    y += 18
    home_tiles(p, y)
    return p.out()


def screen_a_portfolio():
    p = P()
    topbar(p, *ACC_PORT)
    y = page_head(p, "EXTRA TOOL", "Portfolio", "Closed results by day and week.", *ACC_PORT)
    y = pages_switcher(p, y, "portfolio", *ACC_PORT)
    y += 12
    portfolio_content(p, y)
    return p.out()


def screen_b_home():
    p, y = home_base(*ACC_HOME, 0)
    y = pages_directory(p, y, "home", *ACC_HOME)
    y += 14
    p.text(14, y + 8, "PAIRS AND LEVELS", 11.5, TXT, True)
    y += 18
    stat_tile(p, 14, y, 179, 72, "PAIRS WATCHED", "5", "of 12 max")
    stat_tile(p, 14 + 179 + 7, y, 179, 72, "WAITING", "20", "ARMED")
    return p.out()


def screen_b_trade_plan():
    p = P()
    topbar(p, *ACC_PLAN)
    y = page_head(p, "STEP 6 OF 6", "Trade Plan", "PROP FUNDING plan and E8 trade log.", *ACC_PLAN, all_pages=True)
    trade_plan_content(p, y)
    # small next-step card peeking at the bottom
    yy = 566
    p.rect(14, yy, W - 14, yy + 26, r=13, fill=CARD, outline=LINE, width=1)
    p.text(26, yy + 13, "End of the 6 steps \u00b7 Start again at step 1 \u2192", 9.4, DIM, False)
    return p.out()


def screen_c_portfolio():
    p = P()
    topbar(p, *ACC_PORT)
    y = page_head(p, "EXTRA TOOL", "Portfolio", "Closed results by day and week.", *ACC_PORT, all_pages=True)
    y += 2
    portfolio_content(p, y)
    return p.out()


def screen_c_home_sheet():
    p, y = home_base(*ACC_HOME, 0)
    # same page with no step cards: tiles start right under the header
    home_tiles(p, y + 2)
    p.dim(185)
    all_pages_sheet(p, "home", ACC_HOME[1])
    return p.out()


# ---------------------------------------------------------------- sheet helpers
def swrap(d, text, px, maxw, bold=False):
    f = sfont(px, bold)
    words, out, cur = text.split(" "), [], ""
    for wd in words:
        cand = wd if not cur else cur + " " + wd
        if not cur or d.textlength(cand, font=f) <= maxw:
            cur = cand
        else:
            out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def bullets_height(items, px, maxw, lh=21.0, gap=5):
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    h = 0
    for it in items:
        n = len(swrap(d, it, px, maxw - 16))
        h += n * lh + gap
    return h


def draw_bullets(d, x, y, items, px, fill, maxw, lh=21.0, gap=5):
    f = sfont(px, False)
    for it in items:
        lines = swrap(d, it, px, maxw - 16)
        d.ellipse([x, y + 8, x + 5, y + 13], fill=S_GOLD)
        for i, ln in enumerate(lines):
            d.text((x + 14, y), ln, font=f, fill=fill, anchor="la")
            y += lh
        y += gap
    return y


A_TAG = "One small Pages switch on every page. No 6-card block."
A_CAP = [
    "The big 6-step cards are gone from High Low.",
    "Same switch on all 10 pages: 6 steps + 4 extra tools.",
    "The current page is filled with the page colour (High Low pink, Portfolio rose).",
    "On High Low the tiles move up by about 250 dp.",
    "Every page links to every other page in one tap.",
]
B_TAG = "High Low becomes the full map of all 10 pages."
B_CAP = [
    "High Low keeps the 6 steps and adds the 4 extra tools (Box, AI Desk, Portfolio, Trade Manager).",
    "Compact 2-column cards: badge, page name, one short job. No long sentences.",
    "Page names match the page titles (News Releases, Peak Formations, and so on).",
    "Every other page gets a small \u201cAll pages\u201d pill next to \u201cWhat this means\u201d (see Trade Plan).",
]
C_TAG = "Remove the block. One \u201cAll pages\u201d button opens a sheet."
C_CAP = [
    "No step cards on High Low or on any other page.",
    "\u201cAll pages \u25be\u201d sits next to \u201cWhat this means\u201d on every page (see Portfolio).",
    "Tap it: a bottom sheet shows all 10 pages in two groups; the current page is highlighted.",
    "Pages keep the step chip and the Next step card, so nothing is lost.",
]
RULES = [
    "The 10 page names, paths and URLs do not change.",
    "The 6-step order and the Next step card stay.",
    "Only the page links block changes: alerts/ui_theme.mjs and high_low_page.mjs (and the other pages when the switch or pill is added to all pages). No server, app or data change.",
]
OPEN = [
    "Pick A, B or C, or a mix (for example A on every page + the B names).",
    "A and C put all 10 pages on every page; B keeps the full map only on High Low.",
    "Should the current page say \u201cyou are here\u201d in words, or only use colour?",
]
PATH = [
    "Option A is my pick: one shared, compact Pages switch on every page. It fits the phone and links all 10 pages.",
    "Option C is second if you want the page body to stay very short.",
    "Option B keeps the full map on High Low only.",
]
FOOT = ("Preview drawing only (not a phone screenshot). Nothing changes on the phone or server until you pick. "
        "Pick A, B, C or a mix. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    phones = {
        "a_home": screen_a_home(), "a_port": screen_a_portfolio(),
        "b_home": screen_b_home(), "b_plan": screen_b_trade_plan(),
        "c_port": screen_c_portfolio(), "c_sheet": screen_c_home_sheet(),
    }
    for k, im in phones.items():
        print("phone", k, im.size)

    M, G = 40, 46
    PW = round(W * Z)
    PH = phones["a_home"].height
    LEFT = 330
    SW = 2 * M + LEFT + G + 2 * PW + 16
    TITLE_PX, TAG_PX, BUL_PX, BUL_LH, BUL_GAP = 24, 14, 14, 20.0, 4
    TOP = 112
    HEAD_H = 46
    LABEL_H = 24
    ROW_GAP = 30

    measure = ImageDraw.Draw(Image.new("RGB", (10, 10)))

    def left_height(title, tag, caps, w):
        t_lines = len(swrap(measure, title, 18.5, w))
        g_lines = len(swrap(measure, tag, TAG_PX, w))
        return 6 + t_lines * 23 + 6 + g_lines * 19 + 8 + bullets_height(caps, BUL_PX, w, BUL_LH, BUL_GAP)

    opts = [
        ("A", "OPTION A \u2014 Pages switch on every page", A_TAG, A_CAP, "a_home", "HIGH LOW ALERTS \u00b7 HOME", "a_port", "PORTFOLIO \u00b7 EXTRA TOOL"),
        ("B", "OPTION B \u2014 All-pages map on High Low", B_TAG, B_CAP, "b_home", "HIGH LOW ALERTS \u00b7 HOME (FULL MAP)", "b_plan", "TRADE PLAN \u00b7 STEP 6"),
        ("C", "OPTION C \u2014 All pages button + sheet", C_TAG, C_CAP, "c_port", "PORTFOLIO \u00b7 EXTRA TOOL (CLOSED)", "c_sheet", "HIGH LOW ALERTS \u00b7 SHEET OPEN"),
    ]
    row_hs = []
    for _, title, tag, caps, *_ in opts:
        row_hs.append(max(left_height(title, tag, caps, LEFT), LABEL_H + PH))

    notes_pad = 18
    notes_w = 2 * PW + 16
    notes_lines_h = (26 + 8 + bullets_height(RULES, 15, notes_w - 2 * notes_pad, 21.5, 5)
                     + 16 + 26 + 8 + bullets_height(OPEN, 15, notes_w - 2 * notes_pad, 21.5, 5)
                     + 16 + 26 + 8 + bullets_height(PATH, 15, notes_w - 2 * notes_pad, 21.5, 5) + notes_pad)
    TOTAL_H = int(round(TOP + sum(row_hs) + ROW_GAP * len(row_hs) + 18 + notes_lines_h + 20 + 54))

    sheet = Image.new("RGB", (SW, TOTAL_H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((M, 26), "Pages block on the web pages \u2014 three options (preview drawing)", font=sfont(31, True), fill=S_TXT, anchor="la")
    d.text((M, 70), "You pointed at the \u201cFind a trade setup in 6 steps\u201d block on High Low Alerts. "
                    "Below: three ways to make it fit and relate to all 10 web pages. Phone width 393 dp. Drawing only.",
           font=sfont(15, False), fill=S_DIM, anchor="la")

    def paste_phone(img, x, y, radius=20):
        x, y = int(round(x)), int(round(y))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
        sheet.paste(img, (x, y), mask)
        d.rounded_rectangle([x, y, x + img.width - 1, y + img.height - 1], radius=radius, outline=COL_LINE, width=2)

    y = TOP
    x_phones = M + LEFT + G
    for (key, title, tag, caps, k1, lab1, k2, lab2), rh in zip(opts, row_hs):
        # left description column
        lx = M
        yy = y + 4
        for ln in swrap(d, title, 18.5, LEFT):
            d.text((lx, yy), ln, font=sfont(18.5, True), fill=S_GOLD, anchor="la")
            yy += 23
        yy += 6
        for ln in swrap(d, tag, TAG_PX, LEFT):
            d.text((lx, yy), ln, font=sfont(TAG_PX, False), fill=S_DIM, anchor="la")
            yy += 19
        yy += 8
        draw_bullets(d, lx, yy, caps, BUL_PX, S_SOFT, LEFT, BUL_LH, BUL_GAP)
        # phones
        x1 = x_phones
        x2 = x_phones + PW + 16
        d.text((x1, y), lab1, font=sfont(12.5, True), fill=S_DIM, anchor="la")
        d.text((x1 + PW - 6, y), "EXAMPLE DATA", font=sfont(10.5, True), fill=S_DIM, anchor="ra")
        d.text((x2, y), lab2, font=sfont(12.5, True), fill=S_DIM, anchor="la")
        d.text((x2 + PW - 6, y), "EXAMPLE DATA", font=sfont(10.5, True), fill=S_DIM, anchor="ra")
        paste_phone(phones[k1], x1, y + LABEL_H)
        paste_phone(phones[k2], x2, y + LABEL_H)
        y += rh + ROW_GAP

    # notes panel on the right of the last row? Full-width panel under rows.
    nx0, ny0 = M, y + 8
    nx1 = SW - M
    ny1 = ny0 + notes_lines_h
    d.rounded_rectangle([nx0, ny0, nx1, ny1], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    ny = ny0 + notes_pad
    d.text((nx0 + notes_pad, ny), "WHAT STAYS THE SAME IN ALL 3 OPTIONS", font=sfont(19, True), fill=S_GOLD, anchor="la")
    ny += 26 + 8
    ny = draw_bullets(d, nx0 + notes_pad, ny, RULES, 15, S_SOFT, nx1 - nx0 - 2 * notes_pad, 21.5, 5)
    ny += 16
    d.text((nx0 + notes_pad, ny), "OPEN POINTS FOR YOU", font=sfont(19, True), fill=S_GOLD, anchor="la")
    ny += 26 + 8
    ny = draw_bullets(d, nx0 + notes_pad, ny, OPEN, 15, S_SOFT, nx1 - nx0 - 2 * notes_pad, 21.5, 5)
    ny += 16
    d.text((nx0 + notes_pad, ny), "SUGGESTED PATH", font=sfont(19, True), fill=S_GOLD, anchor="la")
    ny += 26 + 8
    draw_bullets(d, nx0 + notes_pad, ny, PATH, 15, S_SOFT, nx1 - nx0 - 2 * notes_pad, 21.5, 5)

    d.line([(M, TOTAL_H - 44), (SW - M, TOTAL_H - 44)], fill=COL_LINE, width=1)
    d.text((M, TOTAL_H - 24), FOOT, font=sfont(13.5, False), fill=S_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_pages_block_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
