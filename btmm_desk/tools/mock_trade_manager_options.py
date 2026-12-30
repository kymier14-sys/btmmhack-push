#!/usr/bin/env python3
"""Preview: Trade Manager 4 Lite (TODO item 17) - three layout markups (drawing only).

User request 2026-12-27 ~05:40 UTC: "Let's start on number three: Trade
Manager 4 Lite (item 17). Draw the layout markups first, then I'll pick."

From Trade Manager 4 Lite (MT4 utility, product 21108): on-chart panel with
TP / SL / entry lines, Break Even, Trailing Stop Loss, 65 order combinations,
one-click close buttons. BTMMHACK is research only and E8 is read-only, so
the markups show only the parts that can be copied:
  - plan lines on a chart (entry, stop, target, break-even trigger),
  - stop-move alerts (break-even, trailing: the phone says where to move the
    SL; you move it in MT4),
  - an order checklist (pre-trade checks from the plan).

Three layouts, phone width 393 dp, example plan GBPUSD H1 BUY 1.26800,
SL 1.26600 (-20 pips), TP 1.27200 (+40 pips), 0.20 lots, balance $199,125
(live from /api/trade-plan 2026-12-27 05:25 UTC):
  A  On-chart panel (the product look): chart lines + tiles + guard switches
  B  Ticket + alert ladder: no chart, the ticket and every alert in order
  C  Checklist + armed plans: order checklist and the armed plan track

Drawing only: no app, server or phone change. Writes
shots/preview_trade_manager_options.png. Not financial advice.
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_trade_portfolio_options as B  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

W, Z, MARGIN = B.W, B.Z, B.MARGIN
BG, CARD, CARD2, LINE, LINE2 = B.BG, B.CARD, B.CARD2, B.LINE, B.LINE2
TXT, DIM, DIM2 = B.TXT, B.DIM, B.DIM2
GOOD, GREEN_TX, RED_TX, WARN = B.GOOD, B.GREEN_TX, B.RED_TX, B.WARN
BLUE_BAR, BLUE_TX, CHIP_BG, BTN_BG, BTN_LINE = B.BLUE_BAR, B.BLUE_TX, B.CHIP_BG, B.BTN_BG, B.BTN_LINE

# Trade Manager page accent (draft): cyan -> blue
ACC = (34, 211, 238)        # #22D3EE
ACC_DK = (8, 47, 73)
ORANGE = (251, 146, 60)     # #FB923C trail
UP = (47, 127, 224)         # candle up (same as the widgets)
DOWN = (229, 72, 77)        # candle down
GRN = (52, 211, 153)        # target line
RED = (244, 63, 94)         # stop line
ENT = (226, 232, 240)       # entry line

# ---------------------------------------------------------------- example plan
PIP = 0.0001
PLAN = dict(pair="GBPUSD", tf="H1", side="BUY", entry=1.26800, sl=1.26600, tp=1.27200, lots=0.20)
BAL = 199125.0
BE_PIPS, TRAIL_FROM, TRAIL_STEP = 15, 20, 10
NOW = 1.26910
BE_LVL = round(PLAN["entry"] + BE_PIPS * PIP, 5)          # 1.26950
TR_LVL = round(PLAN["entry"] + TRAIL_FROM * PIP, 5)       # 1.27000
SL_PIPS = round((PLAN["sl"] - PLAN["entry"]) / PIP)       # -20
TP_PIPS = round((PLAN["tp"] - PLAN["entry"]) / PIP)       # +40
NOW_PIPS = round((NOW - PLAN["entry"]) / PIP)             # +11
PIP_VAL = 0.20 * 10.0                                      # $2 a pip at 0.20 lots (GBPUSD)
RISK = abs(SL_PIPS) * PIP_VAL                             # $40
REWARD = TP_PIPS * PIP_VAL                                 # $80
RISK_PCT = RISK / BAL * 100.0                              # 0.02%
RR = TP_PIPS / float(abs(SL_PIPS))                         # 2.0
ALERT_BODY = "Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800."
NOTIFY_TITLE = "Trade Manager \u00b7 GBPUSD H1"


def signed(n, plus=True):
    if n > 0 and plus:
        return "+%d" % n
    return ("\u2212%d" % -n) if n < 0 else "0"


def make_candles(n=56):
    """GBPUSD H1 example candles: drift to the high, pull back, close at NOW."""
    rnd = random.Random(17)
    anchors = [(0, 1.26635), (8, 1.26790), (14, 1.26670), (24, 1.27030), (30, 1.26870),
               (37, 1.27090), (44, 1.26860), (50, 1.26960), (55, NOW)]

    def base(i):
        for (a, va), (b, vb) in zip(anchors, anchors[1:]):
            if a <= i <= b:
                t = (i - a) / float(b - a)
                return va + (vb - va) * t
        return anchors[-1][1]

    out, prev = [], anchors[0][1]
    for i in range(n):
        c = base(i) + (0.0 if i == n - 1 else rnd.uniform(-0.00030, 0.00030))
        if i == n - 1:
            c = NOW
        o = prev
        hi = max(o, c) + rnd.uniform(0.00008, 0.00042)
        lo = min(o, c) - rnd.uniform(0.00008, 0.00042)
        out.append((o, hi, lo, c))
        prev = c
    return out


CAND = make_candles()
Y_TOP, Y_BOT = 1.27260, 1.26540


# ------------------------------------------------------------------ small parts
def dot(p, cx, cy, r, fill=None, outline=None, width=1.0):
    p.d.ellipse([(cx - r) * Z, (cy - r) * Z, (cx + r) * Z, (cy + r) * Z], fill=fill, outline=outline,
                width=(0 if outline is None else max(1, int(round(width * Z)))))


def pill(p, x, y, text, fg, bg, ln, size=9.0, bold=True, padx=6.0, h=16.0):
    w = p.tw(text, size, bold) + 2 * padx
    p.rect(x, y - h / 2.0, x + w, y + h / 2.0, r=h / 2.0, fill=bg, outline=ln, width=0.9)
    p.text(x + w / 2.0, y - 0.2, text, size, fg, bold, "mm")
    return w


def toggle(p, xr, y, on=True):
    w, h = 32.0, 18.0
    x = xr - w
    p.rect(x, y - h / 2.0, xr, y + h / 2.0, r=h / 2.0, fill=GOOD if on else LINE2)
    kx = xr - h / 2.0 if on else x + h / 2.0
    dot(p, kx, y, 6.2, fill=(255, 255, 255))


def tick_icon(p, cx, cy, kind, r=7.0):
    if kind == "pass":
        bg, ln, fg = (16, 62, 50), (30, 110, 88), GREEN_TX
    else:
        bg, ln, fg = (58, 42, 12), (150, 110, 34), WARN
    dot(p, cx, cy, r, fill=bg, outline=ln, width=0.9)
    p.line([(cx - 3.1, cy + 0.1), (cx - 0.8, cy + 2.4), (cx + 3.3, cy - 2.4)], fg, 1.7)


def price_tag(p, x0, x1, yc, text, col, h=15.0, size=8.2):
    s = size
    while s > 6.8 and p.tw(text, s, True) > (x1 - x0) - 8:
        s -= 0.2
    p.rect(x0, yc - h / 2.0, x1, yc + h / 2.0, r=5.0, fill=(14, 20, 36), outline=col, width=0.9)
    p.text((x0 + x1) / 2.0, yc - 0.2, text, s, col, True, "mm")


def notify_box(p, x, y, w, title, body, accent):
    pad = 10.0
    lines = p.wrap(body, 10.2, False, w - 2 * pad - 12)
    h = pad + 12 + 6 + 15 + 4 + len(lines) * 14.5 + pad - 2
    p.rect(x, y, x + w, y + h, r=14, fill=(16, 22, 32), outline=(52, 66, 88), width=1.0)
    p.rect(x + 1.5, y + 12, x + 5.0, y + h - 12, r=1.5, fill=accent)
    cx = x + pad + 8
    dot(p, cx, y + pad + 6, 4.0, fill=(236, 72, 153))
    p.text(cx + 8, y + pad + 6, "BTMMHACK  \u00b7  now", 8.8, DIM2, True, "lm")
    p.text(x + pad + 4, y + pad + 12 + 4 + 7.5, title, 11.6, (255, 255, 255), True, "lm")
    yy = y + pad + 12 + 6 + 15 + 4
    for ln in lines:
        p.text(x + pad + 4, yy + 7, ln, 10.2, (216, 225, 238), False, "lm")
        yy += 14.5
    return h


def alert_preview_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    lines = p.wrap(ALERT_BODY, 10.2, False, (ir - ix) - 2 * 10 - 12)
    nh = 10 + 12 + 6 + 15 + 4 + len(lines) * 14.5 + 8
    h = 12 + 13 + 6 + nh + 12
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    p.text(ix, y + 12 + 6.5, "PHONE ALERT \u00b7 EXAMPLE", 8.6, DIM2, True, "lm")
    notify_box(p, ix, y + 12 + 13 + 6, ir - ix, NOTIFY_TITLE, ALERT_BODY, WARN)
    return y + h


def foot(p, y):
    p.text(MARGIN, y + 8.0, "Alerts only. You move the stop in MT4. Not financial advice.", 9.8, DIM2, False, "lm")
    p.text(MARGIN, y + 24.0, "Example plan GBPUSD H1 \u00b7 balance $199,125 \u00b7 preview drawing.", 9.8, DIM2, False, "lm")
    return y + 34.0


# ------------------------------------------------------- Option A: on-chart panel
def draw_plan_chart(p, x, y, w, h):
    """GBPUSD H1 candles + plan lines inside the box (x, y, w, h) dp."""
    def py(v):
        return y + (Y_TOP - v) / (Y_TOP - Y_BOT) * h

    tag_w = 98.0
    px0 = x + 2.0
    px1 = x + w - tag_w
    dx = (px1 - px0) / float(len(CAND))
    for lv in (1.26600, 1.26800, 1.27000, 1.27200):
        p.hline(px0, px1, py(lv), LINE2, 0.8)

    for i, (o, hi, lo, c) in enumerate(CAND):
        cx = px0 + (i + 0.5) * dx
        col = UP if c >= o else DOWN
        p.vline(cx, py(hi), py(lo), col, 0.9)
        yt, yb = py(max(o, c)), py(min(o, c))
        if yb - yt < 1.3:
            mid = (yt + yb) / 2.0
            yt, yb = mid - 0.65, mid + 0.65
        p.rect(cx - dx * 0.32, yt, cx + dx * 0.32, yb, r=0.4, fill=col)

    def dline(yy, col, width=1.3, dash=5.0, gap=4.0):
        xx = px0
        while xx < px1:
            p.hline(xx, min(xx + dash, px1), yy, col, width)
            xx += dash + gap

    def sline(yy, col, width=1.5):
        p.hline(px0, px1, yy, col, width)

    sline(py(PLAN["tp"]), GRN, 1.5)                 # target
    dline(py(BE_LVL), WARN, 1.3, 1.6, 3.4)          # break-even trigger (dotted)
    dline(py(NOW), BLUE_BAR, 1.2, 4.0, 4.0)         # live price
    dline(py(PLAN["entry"]), ENT, 1.4, 5.0, 4.0)    # entry
    sline(py(PLAN["sl"]), RED, 1.5)                 # stop

    cx_last = px0 + (len(CAND) - 0.5) * dx
    dot(p, cx_last, py(NOW), 2.4, fill=BLUE_BAR)
    ltxt = "%.5f" % NOW
    lw = p.tw(ltxt, 8.8, True) + 12
    lx1 = px1 - 2.0
    lyc = py(NOW) - 10.5
    p.rect(lx1 - lw, lyc - 7.0, lx1, lyc + 7.0, r=5.0, fill=BLUE_BAR)
    p.text(lx1 - lw / 2.0, lyc - 0.2, ltxt, 8.8, (255, 255, 255), True, "mm")

    # right-hand price tags (top to bottom)
    tx0, tx1 = px1 + 6.0, x + w
    for price, text, col in (
        (PLAN["tp"], "TP 1.27200 +40", GRN),
        (BE_LVL, "BE 1.26950 +15", WARN),
        (PLAN["entry"], "ENTRY 1.26800", ENT),
        (PLAN["sl"], "SL 1.26600 \u221220", RED),
    ):
        price_tag(p, tx0, tx1, py(price), text, col)


def card_chart(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    ch = 150.0
    h = 12 + 20 + 6 + ch + 14 + 6 + 12 + 8 + 11 + 10
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    # header: pair + TF | lots + side
    p.text(ix, yy + 10, "GBPUSD", 15.5, TXT, True, "lm")
    px = ix + p.tw("GBPUSD", 15.5, True) + 8
    pw = pill(p, px, yy + 10, "H1", TXT, CHIP_BG, LINE, size=8.8, padx=6.0, h=16.0)
    B.chev(p, px + pw + 7, yy + 10.5, 3.2, DIM, down=True, lw=1.5)
    lt = "0.20 lots"
    ltw = p.tw(lt, 9.8, False)
    p.text(ir, yy + 10, lt, 9.8, DIM, False, "rm")
    bw = B.side_badge_w(p, "BUY")
    B.side_badge(p, ir - ltw - 8 - bw, yy + 10, "BUY")
    yy += 20 + 6
    draw_plan_chart(p, ix, yy, ir - ix, ch)
    yy += ch
    # time axis under the plot
    plot_x1 = ix + (ir - ix) - 98.0
    p.text(ix + 2, yy + 8, "09:00", 8.2, DIM2, False, "lm")
    p.text((ix + 2 + plot_x1) / 2.0, yy + 8, "13:00", 8.2, DIM2, False, "mm")
    p.text(plot_x1, yy + 8, "16:00 ET", 8.2, DIM2, False, "rm")
    yy += 14 + 6
    # legend
    lx = ix
    for lab, col in (("Entry", ENT), ("Stop", RED), ("Target", GRN), ("BE trigger", WARN)):
        dot(p, lx + 3.0, yy + 6.0, 3.0, fill=col)
        p.text(lx + 10.0, yy + 6.0, lab, 8.8, DIM, False, "lm")
        lx += 10.0 + p.tw(lab, 8.8, False) + 14.0
    yy += 12 + 8
    p.text(ix, yy + 5.5, "Close 1.26910 \u00b7 +11 pips from entry \u00b7 4 pips to break-even", 9.3, DIM2, False, "lm")
    return y + h


def summary_strip(p, y):
    x0, x1 = MARGIN, W - MARGIN
    h = 38.0
    p.rect(x0, y, x1, y + h, r=14, fill=CARD, outline=LINE, width=1.0)
    cols = [("LOTS", "0.20", TXT), ("RISK", "$40 \u00b7 0.02%", WARN), ("REWARD", "R:R 1:2", BLUE_TX)]
    cw = (x1 - x0) / 3.0
    for i, (lab, val, col) in enumerate(cols):
        cx = x0 + i * cw
        if i:
            p.vline(cx, y + 9, y + h - 9, LINE2, 1.0)
        p.text(cx + 12, y + 11, lab, 7.8, DIM2, True, "lm")
        p.text(cx + 12, y + 25, val, 10.8, col, True, "lm")
    return y + h


def guards_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rows = [
        ("Break-even", "At +15 pips (1.26950): alert to move SL to entry", WARN),
        ("Trailing stop", "From +20 pips: every +10 pips, alert to move SL up", ORANGE),
        ("Target and stop", "Alert when price touches the TP or SL line", RED),
    ]
    rh = 38.0
    h = 12 + 18 + 6 + 22 + 6 + len(rows) * rh + 4
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    p.text(ix, yy + 8, "Stop-move alerts", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "alerts only \u00b7 no orders", 9.2, DIM2, False, "rm")
    yy += 18 + 6
    p.rect(ix, yy, ir, yy + 22, r=8, fill=(38, 30, 14), outline=(120, 88, 26), width=0.9)
    dot(p, ix + 11, yy + 11, 3.0, fill=WARN)
    p.text(ix + 20, yy + 10.8, "Next: break-even at 1.26950 \u00b7 4 pips away", 9.8, TXT, False, "lm")
    yy += 22 + 6
    for i, (name, sub, col) in enumerate(rows):
        if i:
            p.hline(ix, ir, yy, LINE2, 0.9)
        ym = yy + rh / 2.0
        dot(p, ix + 3.0, ym - 6.5, 3.0, fill=col)
        p.text(ix + 12, ym - 6.5, name, 11.4, TXT, True, "lm")
        p.text(ix + 12, ym + 7.0, sub, 9.3, DIM, False, "lm")
        toggle(p, ir, ym, True)
        yy += rh
    return y + h


def option_a():
    p = B.P(1060)
    B.topbar(p)
    y = 62.0
    y = B.page_title(p, y, "Trade Manager", "Plan lines on a chart and alerts to move your stop. Alerts only: no orders.")
    y += 6
    y = B.acct_row(p, y)
    y += 10
    y = card_chart(p, y)
    y += 8
    y = B.tiles3(p, y, [
        ("Entry", "1.26800", "BUY \u00b7 0 pips", TXT),
        ("Stop loss", "1.26600", "\u221220 pips \u00b7 $40", RED_TX),
        ("Take profit", "1.27200", "+40 pips \u00b7 $80", GREEN_TX),
    ])
    y += 8
    y = summary_strip(p, y)
    y += 10
    y = guards_card(p, y)
    y += 10
    y = alert_preview_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(B.CAP_DP, y + 6))


# ------------------------------------------------ Option B: ticket + alert ladder
def ticket_card_b(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    fh, gap = 42.0, 6.0
    h = 12 + 24 + 8 + 2 * fh + gap + 8 + 26 + 8 + 34 + 12
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    # pair chip + BUY / SELL switch
    pw = p.tw("GBPUSD", 11.2, True) + 34
    p.rect(ix, yy, ix + pw, yy + 24, r=12, fill=CHIP_BG, outline=LINE, width=0.9)
    p.text(ix + 10, yy + 11.8, "GBPUSD", 11.2, TXT, True, "lm")
    B.chev(p, ix + pw - 11, yy + 12.5, 3.2, DIM, down=True, lw=1.5)
    segw = 50.0
    sx = ir - 2 * segw - 4
    p.rect(sx, yy, sx + segw, yy + 24, r=9, fill=(15, 52, 62), outline=(34, 140, 170), width=1.0)
    p.text(sx + segw / 2.0, yy + 11.8, "BUY", 10.2, (165, 243, 252), True, "mm")
    sx2 = sx + segw + 4
    p.rect(sx2, yy, sx2 + segw, yy + 24, r=9, fill=CARD2, outline=BTN_LINE, width=0.9)
    p.text(sx2 + segw / 2.0, yy + 11.8, "SELL", 10.2, DIM, True, "mm")
    yy += 24 + 8
    # 2 x 2 fields
    fw = (ir - ix - gap) / 2.0
    fields = [
        ("ENTRY", "1.26800", "BUY", TXT, DIM2),
        ("STOP LOSS", "1.26600", "\u221220 pips", TXT, RED_TX),
        ("TAKE PROFIT", "1.27200", "+40 pips", TXT, GREEN_TX),
        ("LOTS", "0.20", "$2 / pip", TXT, DIM2),
    ]
    for i, (lab, val, hint, vcol, hcol) in enumerate(fields):
        fx = ix + (i % 2) * (fw + gap)
        fy = yy + (i // 2) * (fh + gap)
        p.rect(fx, fy, fx + fw, fy + fh, r=10, fill=CARD2, outline=BTN_LINE, width=0.9)
        p.text(fx + 10, fy + 11.5, lab, 8.2, DIM2, True, "lm")
        p.text(fx + 10, fy + 28, val, 13.2, vcol, True, "lm")
        p.text(fx + fw - 10, fy + 28, hint, 8.8, hcol, False, "rm")
    yy += 2 * fh + gap + 8
    p.text(ix, yy + 13, "Risk $40 (0.02% of $199,125) \u00b7 Reward $80", 9.6, DIM, False, "lm")
    p.text(ir, yy + 13, "R:R 1:2", 10.4, BLUE_TX, True, "rm")
    yy += 26 + 8
    bw2 = 76.0
    p.rect(ix, yy, ir - bw2 - 8, yy + 34, r=11, fill=ACC, outline=None)
    p.text((ix + ir - bw2 - 8) / 2.0, yy + 16.8, "Arm plan", 11.6, ACC_DK, True, "mm")
    p.rect(ir - bw2, yy, ir, yy + 34, r=11, fill=BTN_BG, outline=BTN_LINE, width=0.9)
    p.text(ir - bw2 / 2.0, yy + 16.8, "Clear", 11.2, DIM, True, "mm")
    return y + h


def ladder_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rows = [
        ("Target", "TP 1.27200", "+40 pips", "Take profit level reached.", "", GRN, GREEN_TX, False),
        ("Trail", "from 1.27000", "+20 pips", "Every +10 pips: SL to 10 pips below price.", "", ORANGE, ORANGE, False),
        ("Break-even", "BE 1.26950", "+15 pips", "Move SL to entry 1.26800.", "NEXT \u00b7 4 PIPS", WARN, WARN, True),
        ("Entry", "1.26800", "0 pips", "Price now 1.26910 (+11 pips).", "", BLUE_BAR, BLUE_TX, False),
        ("Stop loss", "SL 1.26600", "\u221220 pips", "Stop level reached.", "", RED, RED_TX, False),
    ]
    rh = 38.0
    h = 12 + 18 + 4 + len(rows) * rh + 4
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    p.text(ix, yy + 8, "Alert ladder", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "GBPUSD BUY \u00b7 5 alerts", 9.4, DIM2, False, "rm")
    yy += 18 + 4
    rail_x = ix + 6.0
    cx0 = ix + 20.0
    if rows:
        p.vline(rail_x, yy + rh / 2.0, yy + (len(rows) - 1) * rh + rh / 2.0, LINE, 1.4)
    for i, (name, level, rt, text, rb, col, tcol, nxt) in enumerate(rows):
        ym = yy + i * rh + rh / 2.0
        if nxt:
            dot(p, rail_x, ym, 4.8, fill=col)
        else:
            dot(p, rail_x, ym, 4.8, fill=CARD, outline=col, width=1.8)
        p.text(cx0, ym - 7.0, name, 11.0, TXT, True, "lm")
        p.text(cx0 + p.tw(name, 11.0, True) + 6, ym - 7.0, level, 10.4, tcol, True, "lm")
        p.text(ir, ym - 7.0, rt, 10.0, tcol, True, "rm")
        p.text(cx0, ym + 7.0, text, 9.3, DIM, False, "lm")
        if rb:
            rw = p.tw(rb, 7.8, True) + 10
            pill(p, ir - rw, ym + 7.0, rb, WARN, (58, 42, 12), (150, 110, 34), size=7.8, padx=5.0, h=13.5)
    return y + h


def option_b():
    p = B.P(1060)
    B.topbar(p)
    y = 62.0
    y = B.page_title(p, y, "Trade Manager", "Set the ticket. The phone watches price and tells you when to move your stop. No orders.")
    y += 6
    y = ticket_card_b(p, y)
    y += 10
    y = ladder_card(p, y)
    y += 10
    y = alert_preview_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(B.CAP_DP, y + 6))


# ------------------------------------------------- Option C: checklist + armed plans
def checklist_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    rows = [
        ("Risk $40 \u00b7 0.02% of $199,125", "pass"),
        ("Reward $80 \u00b7 R:R 1:2", "pass"),
        ("Stop 20 pips (max 40)", "pass"),
        ("Break-even at +15 pips \u2192 SL to entry", "on"),
        ("Trailing from +20 pips \u00b7 10-pip steps", "on"),
        ("Phone alerts ON \u00b7 kill switch ON", "pass"),
    ]
    rh = 27.0
    h = 12 + 18 + 4 + len(rows) * rh + 8
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    p.text(ix, yy + 8, "Order checklist", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "GBPUSD BUY \u00b7 6 checks", 9.4, DIM2, False, "rm")
    yy += 18 + 4
    for i, (text, kind) in enumerate(rows):
        ym = yy + i * rh + rh / 2.0
        if i:
            p.hline(ix + 22, ir, yy + i * rh, LINE2, 0.8)
        tick_icon(p, ix + 7.0, ym, kind)
        p.text(ix + 22.0, ym - 0.2, text, 10.8, TXT, False, "lm")
        if kind == "pass":
            pill(p, ir - (p.tw("PASS", 8.0, True) + 12), ym, "PASS", GREEN_TX, (16, 62, 50), (30, 110, 88),
                 size=8.0, padx=6.0, h=15.0)
        else:
            pill(p, ir - (p.tw("ON", 8.0, True) + 12), ym, "ON", WARN, (58, 42, 12), (150, 110, 34),
                 size=8.0, padx=6.0, h=15.0)
    return y + h


def track_block(p, x0, x1, y, bh):
    """Expanded armed plan: header row, SL-to-TP track with now / BE, next line."""
    p.rect(x0, y, x1, y + bh, r=12, fill=CARD2, outline=LINE2, width=0.9)
    bx0, bx1 = x0 + 10.0, x1 - 10.0
    hy = y + 10 + 8
    p.text(bx0, hy, "GBPUSD", 12.4, TXT, True, "lm")
    bw = B.side_badge(p, bx0 + p.tw("GBPUSD", 12.4, True) + 8, hy, "BUY")
    p.text(bx0 + p.tw("GBPUSD", 12.4, True) + 8 + bw + 8, hy, "0.20 lots", 9.8, DIM, False, "lm")
    p.text(bx1, hy, "+11 pips", 10.6, GREEN_TX, True, "rm")
    ty = y + 48.0
    lo, hi = PLAN["sl"], PLAN["tp"]

    def tx(v):
        return bx0 + (v - lo) / (hi - lo) * (bx1 - bx0)

    p.rect(bx0, ty - 2.2, bx1, ty + 2.2, r=2.2, fill=(36, 30, 62))
    p.rect(tx(PLAN["entry"]), ty - 2.2, tx(NOW), ty + 2.2, r=2.0, fill=BLUE_BAR)
    for v, col in ((PLAN["sl"], RED), (PLAN["entry"], ENT), (BE_LVL, WARN), (PLAN["tp"], GRN)):
        p.vline(tx(v), ty - 6.5, ty + 6.5, col, 1.5)
    nxp = tx(NOW)
    ntxt = "NOW 1.26910 (+11)"
    p.text(nxp, ty - 12.0, ntxt, 8.4, BLUE_TX, True, "mm")
    dot(p, nxp, ty, 4.6, fill=BLUE_BAR, outline=(255, 255, 255), width=1.0)
    ly = ty + 13.0
    p.text(bx0, ly, "SL 1.26600", 8.8, RED_TX, True, "lm")
    p.text(tx(PLAN["entry"]), ly, "ENTRY 1.26800", 8.8, ENT, True, "mm")
    p.text(tx(BE_LVL), ly, "BE 1.26950", 8.8, WARN, True, "mm")
    p.text(bx1, ly, "TP 1.27200", 8.8, GREEN_TX, True, "rm")
    ny = ty + 31.0
    dot(p, bx0 + 3.0, ny, 3.0, fill=WARN)
    p.text(bx0 + 11.0, ny, "Next: break-even alert at 1.26950 \u00b7 4 pips away", 9.6, WARN, False, "lm")


def armed_card(p, y):
    x0, x1 = MARGIN, W - MARGIN
    ix, ir = x0 + 12.0, x1 - 12.0
    bh, add_h = 100.0, 32.0
    h = 12 + 18 + 6 + bh + 8 + add_h + 12
    p.rect(x0, y, x1, y + h, r=16, fill=CARD, outline=LINE, width=1.0)
    yy = y + 12
    p.text(ix, yy + 8, "Armed plans", 13, TXT, True, "lm")
    p.text(ir, yy + 8, "1 plan \u00b7 12 watch-list pairs", 9.4, DIM2, False, "rm")
    yy += 18 + 6
    track_block(p, ix, ir, yy, bh)
    yy += bh + 8
    p.rect(ix, yy, ir, yy + add_h, r=11, fill=CARD2, outline=BTN_LINE, width=0.9)
    p.text((ix + ir) / 2.0, yy + add_h / 2.0 - 0.2, "+ New plan for another pair", 10.6, BLUE_TX, True, "mm")
    return y + h


def option_c():
    p = B.P(1060)
    B.topbar(p)
    y = 62.0
    y = B.page_title(p, y, "Trade Manager", "Run the checks, then arm the plan. The server watches price; you move the stop in MT4.")
    y += 6
    y = checklist_card(p, y)
    y += 10
    y = armed_card(p, y)
    y += 10
    y = alert_preview_card(p, y)
    y += 12
    y = foot(p, y)
    return p.crop_to(min(B.CAP_DP, y + 6))


# ------------------------------------------------------------------ sheet text
A_TAG = "The product look: entry, stop and target lines on the chart, with the ticket and the stop-move switches under it."
A_CAP = [
    "Chart: GBPUSD H1 candles, the plan lines Entry (white dashed), Stop (red), Target (green) and the break-even trigger (amber dotted). Blue tag = live price 1.26910. Tap the pair name to change it.",
    "3 tiles: Entry 1.26800, Stop loss 1.26600 (\u221220 pips, $40), Take profit 1.27200 (+40 pips, $80).",
    "Strip: 0.20 lots \u00b7 Risk $40 (0.02% of the balance) \u00b7 R:R 1:2.",
    "Stop-move alerts: the Next line (break-even at 1.26950, 4 pips away) + 3 switches: Break-even, Trailing stop, Target and stop.",
    "Phone alert preview at the bottom.",
]
B_TAG = "No chart: the ticket and every alert in order, from target down to stop."
B_CAP = [
    "Ticket: pair, BUY / SELL, Entry, Stop loss (\u221220 pips), Take profit (+40 pips), Lots. Arm plan saves the plan and starts the watch (no order); Clear removes it.",
    "Strip: Risk $40 (0.02% of $199,125) \u00b7 Reward $80 \u00b7 R:R 1:2.",
    "Alert ladder: the 5 alerts from top (Target) to bottom (Stop): Target, Trail, Break-even (NEXT \u00b7 4 pips), Entry, Stop. Each row: the level, the pips and what the phone says.",
    "Phone alert preview at the bottom.",
]
C_TAG = "Check first, then watch: the order checklist, then the armed plan on a price track."
C_CAP = [
    "Order checklist: 6 checks from the ticket: risk $ and % of balance, reward and R:R, stop distance, break-even, trailing, phone alerts ON. PASS (green) = rule met; ON (amber) = switch armed.",
    "Armed plans: the GBPUSD plan on a price track from SL to TP: Entry, now, BE trigger, with the next alert line (break-even at 1.26950, 4 pips away).",
    "+ New plan: one plan per pair.",
    "Phone alert preview at the bottom.",
]
COPIED_TITLE = "WHAT CAN BE COPIED FROM THE PRODUCT"
COPIED = [
    "Copied: the TP / SL / entry lines on the chart. Here they are plan lines that you type in (price or pips); you do not drag them.",
    "Copied: Break Even and Trailing Stop Loss as phone alerts. When price reaches the level, the phone says where to move the SL; you move it in MT4.",
    "Copied: an order checklist. It checks the plan before you place the trade in MT4.",
    "Not copied: order placement (65 combinations, Buy / Sell buttons, many orders in one click, one cancels the other, trailing pending order, pending expiry, delete pending). E8 is read only: BTMMHACK sends no orders.",
    "Not copied: the close buttons (all / buy / sell / profit / loss) and the maximum spread. Same reason: no orders, no spread feed.",
]
RULES = [
    "The plan is yours: pair, side, entry, stop, target and lots. E8 open positions carry no entry price, SL or TP, so the manager cannot follow a live E8 order.",
    "One plan per pair, on the 12 watch-list pairs. It is saved on the phone server in one new key (/api/trade-manager: plan + 3 switches). No new E8 calls.",
    "Prices come from the same data as the Pair Chart cards (watch list, candles + live price). The check runs in the 2-minute tick.",
    "Each alert fires once per level. Trailing fires again only after the next +10 pip step.",
    "Same gates as the other alerts: alert switches and kill switch ON. A test alert tool (tm) for the phone check.",
    "New page /trade-manager in the web menu (Extra tools, like /portfolio). No app change in this build. Lines on the Pair Chart widget card would be a later app update.",
    "Example plan: GBPUSD H1, BUY 1.26800, SL 1.26600, TP 1.27200, 0.20 lots. Balance $199,125 (live, 05:25 UTC).",
]
OPEN_PTS = [
    "Pick A, B or C, or a mix (for example A's chart with C's checklist).",
    "The plan is typed by hand: entry, stop and target as price or pips; lots by hand or from a risk % of the balance?",
    "Rule values: break-even at +15 pips (SL to entry); trailing from +20 pips, SL 10 pips below price, next step every +10 pips. Any value you type, or fixed?",
    "Trigger on the live price (suggested: faster) or on closed candles only (like the box and reversal alerts: fewer false triggers)?",
    "Web page only first (suggested), or also the plan lines on the Pair Chart widget card + a Trade Manager widget (needs an app update)?",
]
PICK = [
    "Option A. The entry, stop and target lines on the chart are the product's core; the ticket tiles and the 3 switches fit under it on one phone screen. Add C's checklist under the switches if you want it.",
]
FOOT = ("Preview drawing only (not a phone screenshot). Design only: nothing changes on the phone or server "
        "until you pick. Pick A, B or C or a mix. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    panels = {"A": option_a(), "B": option_b(), "C": option_c()}
    for k, im in panels.items():
        print("panel", k, im.size)

    M, G = 44, 40
    PW = round(W * Z)
    SW = 2 * M + 2 * PW + G
    TAG_PX, CAP_PX, CAP_LH, CAP_GAP = 14, 15, 21.5, 5
    TITLE_H, TAG_LH = 32, 20

    def cell_parts(key, title, tag, cap):
        img = panels[key]
        tag_lines = B.swwrap(tag, TAG_PX, PW)
        cap_h = B.bullets_height(cap, CAP_PX, PW, CAP_LH, CAP_GAP) if cap else 0
        h = TITLE_H + len(tag_lines) * TAG_LH + 10 + img.height + 14 + cap_h
        return {"title": title, "tag": tag, "img": img, "cap": cap, "tag_lines": tag_lines, "h": h}

    a_cell = cell_parts("A", "OPTION A \u2014 On-chart panel (recommended)", A_TAG, A_CAP)
    b_cell = cell_parts("B", "OPTION B \u2014 Ticket + alert ladder", B_TAG, B_CAP)
    c_cell = cell_parts("C", "OPTION C \u2014 Checklist + armed plans", C_TAG, C_CAP)

    notes_pad = 18
    nw = PW - 2 * notes_pad

    def sec_h(title, items):
        return 26 + 8 + B.bullets_height(items, CAP_PX, nw, CAP_LH, CAP_GAP) + 14

    notes_h = (notes_pad + sec_h(COPIED_TITLE, COPIED) + sec_h("DATA AND LIMITS (ALL OPTIONS)", RULES)
               + sec_h("OPEN POINTS FOR YOU", OPEN_PTS) + sec_h("IF I WERE PICKING", PICK) - 14 + notes_pad)

    rows = [(a_cell, b_cell), (c_cell, None)]
    row_hs = [max(l["h"], (r["h"] if r else notes_h)) for l, r in rows]

    top = 126
    gap_rows = 26
    foot_lines = B.swwrap(FOOT, 14, SW - 2 * M)
    foot_h = 26 + len(foot_lines) * 20 + 22
    H = int(round(top + sum(row_hs) + gap_rows * (len(rows) - 1) + foot_h))
    sheet = Image.new("RGB", (SW, H), B.SHEET_BG)
    d = ImageDraw.Draw(sheet)

    title = "Trade Manager 4 Lite \u2014 three layout markups (preview drawing)"
    tpx = 31
    while tpx > 18 and B.sfont(tpx, True).getlength(title) > SW - 2 * M:
        tpx -= 1
    d.text((M, 30), title, font=B.sfont(tpx, True), fill=B.S_TXT, anchor="la")
    sub = ("From Trade Manager 4 Lite (MT4 utility): TP / SL / entry lines on a chart, break-even, trailing stop, "
           "order buttons. BTMMHACK sends no orders, so only the read-only parts are drawn. Phone width 393 dp. "
           "Example plan GBPUSD H1; balance $199,125 (live, 05:25 UTC).")
    sy = 76
    for ln in B.swwrap(sub, 15, SW - 2 * M):
        d.text((M, sy), ln, font=B.sfont(15, False), fill=B.S_DIM, anchor="la")
        sy += 21

    def paste_phone(img, x, y):
        x, y = int(round(x)), int(round(y))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=22, fill=255)
        sheet.paste(img, (x, y), mask)
        d.rounded_rectangle([x, y, x + img.width - 1, y + img.height - 1], radius=22, outline=B.COL_LINE, width=2)

    def draw_cell(cell, x, y):
        d.text((x, y), cell["title"], font=B.sfont(21, True), fill=B.S_GOLD, anchor="la")
        yy = y + TITLE_H
        for ln in cell["tag_lines"]:
            d.text((x, yy), ln, font=B.sfont(TAG_PX, False), fill=B.S_DIM, anchor="la")
            yy += TAG_LH
        yy += 10
        paste_phone(cell["img"], x, yy)
        yy += cell["img"].height + 14
        if cell["cap"]:
            yy = B.draw_bullets(d, x, yy, cell["cap"], CAP_PX, B.S_SOFT, PW, CAP_LH, CAP_GAP)
        return yy

    def draw_notes(nx, y, rh):
        d.rounded_rectangle([nx, int(round(y)), nx + PW, int(round(y + rh))], radius=18,
                            fill=B.COL_BG, outline=B.COL_LINE, width=2)
        ny = y + notes_pad
        for heading, items in ((COPIED_TITLE, COPIED), ("DATA AND LIMITS (ALL OPTIONS)", RULES),
                               ("OPEN POINTS FOR YOU", OPEN_PTS), ("IF I WERE PICKING", PICK)):
            d.text((nx + notes_pad, ny), heading, font=B.sfont(19, True), fill=B.S_GOLD, anchor="la")
            ny += 26 + 8
            ny = B.draw_bullets(d, nx + notes_pad, ny, items, CAP_PX, B.S_SOFT, nw, CAP_LH, CAP_GAP)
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
    d.line([(M, fy - 16), (SW - M, fy - 16)], fill=B.COL_LINE, width=1)
    for i, ln in enumerate(foot_lines):
        d.text((M, fy + i * 20), ln, font=B.sfont(14, False), fill=B.S_DIM, anchor="la")

    out = os.path.join(out_dir, "preview_trade_manager_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


def debug():
    print("candles", len(CAND), "low %.5f" % min(c[2] for c in CAND), "high %.5f" % max(c[1] for c in CAND))
    print("chart range %.5f .. %.5f" % (Y_BOT, Y_TOP))
    print("pips sl %+d tp %+d be %+d trail %+d now %+d" % (SL_PIPS, TP_PIPS, round((BE_LVL - PLAN["entry"]) / PIP),
                                                           round((TR_LVL - PLAN["entry"]) / PIP), NOW_PIPS))
    print("be %.5f trail %.5f risk $%.2f (%.4f%%) reward $%.2f rr 1:%.2f" % (BE_LVL, TR_LVL, RISK, RISK_PCT, REWARD, RR))


if __name__ == "__main__":
    if "--debug" in sys.argv:
        debug()
    else:
        main()
