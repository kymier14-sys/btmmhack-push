#!/usr/bin/env python3
"""Preview drawing: live price + spread plate on the chart cards (3 options).

User request (2026-12-25): "the spread on all those particular widgets has a
white background ... obstructing the view of the candles so please show me a
preview of what changes we can make with that as well".
Rule from the user: show a picture with 3 options first, pick one, then change
the app.

Draws the Pair Chart card (252 x 233 dp, Option A chips, Roboto, system font
scale 1.5 like the chip preview) as NOW + three options for the live price /
spread drawing of ChartDraw.drawLive / the M15 block (same code is used by
the High/Low Break chart):
  1  white plate keeps the price only; "spread 0.6" moves to the bottom panel
  2  no plate: blue price + grey spread with a white outline (halo)
  3  dark see-through pill (60 % opaque)
Chart scene: GBP/USD M15 at 14:00 ET (48 h window, two completed Asia boxes,
no forming box), so the plate stays at the right edge over the candles.
User pick (2026-12-25, later): "just keep it as a blue dot".
Variant "dot" = v3.28 drawing: blue dot on the right edge only, no plate,
no price text, no spread text. Run with argument "dot" for the before /
after sheet shots/preview_widget_spread_dot.png.
Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_widget_spread_options.png (no arg) or
shots/preview_widget_spread_dot.png (arg "dot"). Not financial advice.
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mock_widget_chips as M  # noqa: E402

Z, FS, SC = M.Z, M.FS, M.CHART_SC

# ChartDraw colours
C_LAST = (31, 111, 235)       # 0xFF1F6FEB live price
C_AXIS = (107, 122, 144)      # 0xFF6B7A90
C_UP = (47, 127, 224)         # 0xFF2F7FE0
C_DOWN = (229, 72, 77)        # 0xFFE5484D
C_BOX_LINE = (201, 148, 26)   # 0xFFC9941A
C_BOX_TEXT = (138, 98, 0)     # 0xFF8A6200
C_BOX_FILL = (224, 161, 0, 36)  # 0x24E0A100
C_GRID = (232, 237, 243)      # 0xFFE8EDF3
C_PLATE = (255, 255, 255, 242)  # 0xF2FFFFFF

PRICE_SP = 9.6
SPREAD_SP = 7.2
PRICE_TXT = "1.26635"
SPREAD_TXT = "spread 0.6"

SLOTS = 197                   # 192 x 15 min + 5 extension slots
CANDLES = 192
BOX1 = (20, 48)               # Asia box 1: 19:00 ET Dec 22 - 02:00 ET Dec 23
BOX2 = (116, 144)             # Asia box 2: 19:00 ET Dec 23 - 02:00 ET Dec 24
LO_V, HI_V = 1.26175, 1.26865
TICKS = [1.2620, 1.2635, 1.2650, 1.2665, 1.2680]
# 6-hour grid lines; labels under the plot: ET date (bold) at midnight, HH:00 only when clear of a date
GRID_SLOTS = [40, 64, 88, 112, 136, 160, 184]
LABELS = [(40, "Wed 23", True), (88, "12:00", False), (136, "Thu 24", True), (184, "12:00", False)]


def dtext(d, x, ymid, text, sp_px, fill, bold=True, anchor="l"):
    return M.draw_text(d, x, ymid, text, sp_px, fill, bold, anchor)


def fill_round(img, box, radius, rgba):
    """Alpha-blend a rounded rectangle (RGBA fill) onto the RGB card."""
    x0, y0, x1, y1 = box
    w = max(1, int(round(x1 - x0)))
    h = max(1, int(round(y1 - y0)))
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([0, 0, w - 1, h - 1], radius=max(1, int(round(radius))), fill=rgba)
    img.paste(layer, (int(round(x0)), int(round(y0))), layer)


def halo_text(d, xr, ymid, text, sp_px, fill, bold=True, stroke=2):
    """Right-aligned text with a white outline (no plate). Returns width."""
    f = M.font_for(sp_px, bold, False)
    w = f.getlength(text)
    d.text((xr - w, ymid), text, font=f, fill=fill, anchor="lm", stroke_width=stroke,
           stroke_fill=(255, 255, 255))
    return w


def dash_line(d, xa, ya, xb, yb, color, width, dash, gap):
    seg = math.hypot(xb - xa, yb - ya)
    if seg <= 0:
        return
    ux, uy = (xb - xa) / seg, (yb - ya) / seg
    on, rem, pos = True, dash, 0.0
    while pos < seg - 1e-6:
        step = min(rem, seg - pos)
        if on:
            d.line([(xa + ux * pos, ya + uy * pos), (xa + ux * (pos + step), ya + uy * (pos + step))],
                   fill=color, width=width)
        pos += step
        rem -= step
        if rem <= 1e-6:
            on = not on
            rem = dash if on else gap


def dash_rect(d, x0, y0, x1, y1, color, width, dash, gap):
    dash_line(d, x0, y0, x1, y0, color, width, dash, gap)
    dash_line(d, x1, y0, x1, y1, color, width, dash, gap)
    dash_line(d, x1, y1, x0, y1, color, width, dash, gap)
    dash_line(d, x0, y1, x0, y0, color, width, dash, gap)


# ---------------------------------------------------------------------- data
def make_candles():
    """192 M15 candles for GBP/USD (k = pips from 1.26300), deterministic."""
    rnd = random.Random(31)
    u = 0.0001
    ks = []

    def add(o, c, hi, lo):
        ks.append((o, c, hi, lo))
        return c

    p = 4.0
    for i in range(0, 20):  # early drift up
        c = max(0.5, min(12.0, p + 0.30 + (rnd.random() - 0.5) * 1.6))
        add(p, c, min(14.0, max(p, c) + rnd.random() * 0.8), max(-1.0, min(p, c) - rnd.random() * 0.8))
        p = c
    for i in range(20, 48):  # Asia box 1: tight, low -6 pips (48h low 1.26240)
        c = max(-3.4, min(1.4, -0.3 * p + (rnd.random() - 0.5) * 2.0))
        lo = max(-3.6, min(p, c) - rnd.random() * 0.8)
        if i == 30:
            lo = -6.0
        add(p, c, min(2.0, max(p, c) + rnd.random() * 0.8), lo)
        p = c
    for i in range(48, 116):  # rally to the 48h high (51 pips at bar 104), then chop
        if i < 98:
            c = p + 0.75 + (rnd.random() - 0.5) * 1.9
            hi = max(p, c) + rnd.random() * 0.9
            lo = min(p, c) - rnd.random() * 0.9
            if i == 104:
                hi = 51.0
        else:
            c = max(28.0, min(45.0, p + 0.3 * (40.0 - p) + (rnd.random() - 0.5) * 3.6))
            hi = min(46.5, max(p, c) + rnd.random() * 1.4)
            lo = max(27.0, min(p, c) - rnd.random() * 1.4)
        add(p, c, hi, lo)
        p = c
    p = max(28.0, min(33.0, p))
    for i in range(116, 144):  # Asia box 2: tight, low 25 (1.26550), high 34 (1.26640)
        c = max(26.4, min(33.0, p + 0.3 * (30.0 - p) + (rnd.random() - 0.5) * 1.8))
        hi = min(34.0, max(p, c) + rnd.random() * 0.8)
        lo = max(25.5, min(p, c) - rnd.random() * 0.8)
        if i == 124:
            lo = 25.0
        if i == 136:
            hi = 34.0
        add(p, c, hi, lo)
        p = c
    p = max(28.0, min(32.0, p))
    for i in range(144, 192):  # chop after the box, partly under the live plate
        c = max(30.0, min(44.5, p + 0.25 * (39.0 - p) + (rnd.random() - 0.5) * 3.4))
        hi = min(45.5, max(p, c) + rnd.random() * 1.3)
        lo = max(29.0, min(p, c) - rnd.random() * 1.3)
        if i == 176:
            hi = 47.0
        if i == 191:
            c = 33.5  # close = live price 1.26635
            hi, lo = max(p, c) + 0.5, min(p, c) - 0.5
        add(p, c, hi, lo)
        p = c
    return [(1.26300 + o * u, 1.26300 + h * u, 1.26300 + l * u, 1.26300 + c * u) for (o, c, h, l) in ks]


# ---------------------------------------------------------------------- chart
def draw_chart(d, img, x0, y0, x1, y1, variant, bars):
    u = Z
    sc = SC
    plotL = x0 + 3 * u
    plotT = y0 + 4 * u
    plotR = x1 - (3 + 42 * sc) * u
    plotB = y1 - 12 * sc * u
    step = (plotR - plotL) / float(SLOTS)
    slot_x = lambda i: plotL + i * step
    kY = (plotB - plotT) / (HI_V - LO_V)
    Y = lambda v: plotB - (v - LO_V) * kY

    def box_hl(a, b):
        return max(bars[a:b][i][1] for i in range(b - a)), min(bars[a:b][i][2] for i in range(b - a))

    # 1. grid: 6-hour vertical lines and dotted horizontal price lines
    grid_dash, grid_gap = 1.6 * u, 2.6 * u
    for slot in GRID_SLOTS:
        gx = slot_x(slot)
        dash_line(d, gx, plotT, gx, plotB, C_GRID, 1, grid_dash, grid_gap)
    for v in TICKS:
        gy = Y(v)
        dash_line(d, plotL, gy, plotR, gy, C_GRID, 1, grid_dash, grid_gap)

    # 2. Asia box fills (gold, 14 % opaque)
    for (a, b) in (BOX1, BOX2):
        hi, lo = box_hl(a, b)
        fill_round(img, (slot_x(a), Y(hi), slot_x(b), Y(lo)), 2.5 * u, C_BOX_FILL)

    # 3. candles
    bodyW = max(2.0, step * 0.62)
    wickW = max(1, int(round(0.8 * u)))
    for i, (o, h, l, c) in enumerate(bars):
        cx = slot_x(i + 0.5)
        col = C_UP if c >= o else C_DOWN
        d.line([(cx, Y(h)), (cx, Y(l))], fill=col, width=wickW)
        top, bot = Y(max(o, c)), Y(min(o, c))
        d.rectangle([cx - bodyW / 2.0, top, cx + bodyW / 2.0, max(top + 1.5, bot)], fill=col)

    # 4. dashed gold borders of the completed boxes
    bw = max(1, int(round(1.3 * u)))
    for (a, b) in (BOX1, BOX2):
        hi, lo = box_hl(a, b)
        dash_rect(d, slot_x(a), Y(hi), slot_x(b), Y(lo), C_BOX_LINE, bw, 4.2 * u, 2.6 * u)

    # 5. ASIA tags on white plates above the top left corner of each box
    tag_sp = 6.6 * sc * FS
    gPadX, gPadY = 2.4 * u, 1.2 * u
    twd = M.text_w("ASIA", tag_sp, True)
    gPlateH = tag_sp * Z * 0.86 + 2 * gPadY
    for (a, b) in (BOX1, BOX2):
        hi, _lo = box_hl(a, b)
        yh = Y(hi)
        px0 = slot_x(a) + 1.5 * u
        right = min(plotR, slot_x(b))
        if px0 + twd + 2 * gPadX + 1.5 * u > right:
            px0 = right - twd - 2 * gPadX - 1.5 * u
        if px0 < plotL:
            px0 = plotL
        py = yh - gPlateH - 1.8 * u
        if py < plotT:
            py = min(plotB - gPlateH, yh + 1.8 * u)
        fill_round(img, (px0, py, px0 + twd + 2 * gPadX, py + gPlateH), 1.8 * u, (255, 255, 255, 235))
        dtext(d, px0 + gPadX, py + gPlateH / 2.0, "ASIA", tag_sp, C_BOX_TEXT, True, "l")

    # 6. price axis tick labels (no forming box -> no gold H / L labels)
    ax_sp = 7.2 * sc * FS
    for v in TICKS:
        dtext(d, plotR + 2.5 * u, Y(v), "%.5f" % v, ax_sp, C_AXIS, False, "l")

    # 7. time labels under the plot
    tl_sp = 7.4 * sc * FS
    for slot, txt, bold in LABELS:
        dtext(d, slot_x(slot), plotB + 7.5 * sc * Z, txt, tl_sp, C_AXIS, bold, "m")

    # 8. live last price: blue dot on the right edge + plate / text (varies)
    yP = Y(float(PRICE_TXT))
    dotR = max(2.2 * u, 2.4 * sc * u)
    d.ellipse([plotR - dotR, yP - dotR, plotR + dotR, yP + dotR], fill=C_LAST)
    lth = PRICE_SP * sc * FS * Z
    sth = SPREAD_SP * sc * FS * Z
    ltw = M.text_w(PRICE_TXT, PRICE_SP * sc * FS, True)
    stw = M.text_w(SPREAD_TXT, SPREAD_SP * sc * FS, False)
    padX, padY = 2.2 * u, 1.5 * u
    line2 = sth * 1.26
    BASE_K = 0.3415  # baseline -> middle anchor offset (Roboto)

    def place(plateW, plateH):
        """Same rule as ChartDraw.drawLive: left of the dot, above it; below it near the top."""
        px = plotR - plateW
        py = yP - 3.4 * u - plateH
        if py < plotT + u:
            py = yP + 3.4 * u
        if py + plateH > plotB:
            py = max(plotT + u, yP - 3.4 * u - plateH)
        return px, py

    geo = dict(plotL=plotL, plotR=plotR, plotT=plotT, plotB=plotB, dot=(plotR, yP), yP=yP)

    if variant == "now":
        plateW = max(ltw, stw) + 2 * padX
        plateH = padY + lth * 0.86 + line2 + padY * 0.6
        px, py = place(plateW, plateH)
        fill_round(img, (px, py, px + plateW, py + plateH), 2 * u, C_PLATE)
        base1 = py + padY + lth * 0.80
        dtext(d, px + padX, base1 - BASE_K * lth, PRICE_TXT, PRICE_SP * sc * FS, C_LAST, True)
        dtext(d, px + padX, base1 + line2 - BASE_K * sth, SPREAD_TXT, SPREAD_SP * sc * FS, C_AXIS, False)
        geo["plate"] = (px, py, px + plateW, py + plateH)
    elif variant == "o1":
        # price box only; "spread 0.6" is drawn in the bottom panel by card()
        plateW = ltw + 2 * padX
        plateH = padY + lth * 0.86 + padY * 0.6
        px, py = place(plateW, plateH)
        fill_round(img, (px, py, px + plateW, py + plateH), 2 * u, C_PLATE)
        base1 = py + padY + lth * 0.80
        dtext(d, px + padX, base1 - BASE_K * lth, PRICE_TXT, PRICE_SP * sc * FS, C_LAST, True)
        geo["plate"] = (px, py, px + plateW, py + plateH)
    elif variant == "o2":
        # no plate: white outline text, right-aligned above the dot
        blockH = lth * 0.86 + line2
        top = yP - 3.4 * u - blockH
        if top < plotT + u:
            top = yP + 3.4 * u
        if top + blockH > plotB:
            top = max(plotT + u, yP - 3.4 * u - blockH)
        xr = plotR - padX
        halo_text(d, xr, top + lth * 0.80 - BASE_K * lth, PRICE_TXT, PRICE_SP * sc * FS, C_LAST, True, 2)
        halo_text(d, xr, top + lth * 0.80 + line2 - BASE_K * sth, SPREAD_TXT, SPREAD_SP * sc * FS, C_AXIS, False, 2)
        geo["plate"] = (xr - max(ltw, stw), top, xr, top + blockH)
    elif variant == "dot":
        # v3.28 (user pick): blue dot only. The dot is drawn above; no plate,
        # no price text, no spread text.
        geo["plate"] = (plotR, yP, plotR, yP)
    else:
        # o3: dark see-through pill (60 % opaque)
        padX3, padY3 = 2.0 * u, 1.1 * u
        line2b = sth * 1.24
        plateW = max(ltw, stw) + 2 * padX3
        plateH = padY3 + lth * 0.86 + line2b + padY3 * 0.6
        px, py = place(plateW, plateH)
        fill_round(img, (px, py, px + plateW, py + plateH), 3 * u, (15, 24, 39, 153))
        base1 = py + padY3 + lth * 0.80
        dtext(d, px + padX3, base1 - BASE_K * lth, PRICE_TXT, PRICE_SP * sc * FS, (255, 255, 255), True)
        dtext(d, px + padX3, base1 + line2b - BASE_K * sth, SPREAD_TXT, SPREAD_SP * sc * FS, (201, 214, 230), False)
        geo["plate"] = (px, py, px + plateW, py + plateH)
    return geo


# ---------------------------------------------------------------------- card
def card(variant, bars):
    o = M.CHART["A"]
    wDp, hDp = 252.0, 233.0
    sc = SC
    W, H = int(round(wDp * Z)), int(round(hDp * Z))
    img = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(img)
    d._image = img
    P = lambda v: v * sc * Z
    S = lambda sp: sp * sc * FS
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=round(P(10)), fill=M.CARD_BG, outline=M.CARD_EDGE,
                        width=max(2, round(P(1))))
    rp = P(4)
    d.rounded_rectangle([rp, rp, W - 1 - rp, H - 1 - rp], radius=round(P(6)), fill=M.WHITE_CARD,
                        outline=M.WHITE_EDGE, width=max(1, round(P(1))))
    cx0 = rp + P(5) + P(1)
    cx1 = W - 1 - rp - P(5) - P(1)
    cw = cx1 - cx0
    y = rp + P(5) + P(1)

    def chip_w(text, sp, px, minw=0.0):
        return max(M.text_w(text, S(sp), True) + 2 * P(px), P(minw))

    def chip_h(sp, py):
        return S(sp) * 1.18 + 2 * P(py)

    # --- header (Option A, one row) ---
    tf_txt, date_txt, live_txt, sync_txt = "M15 \u25be", "48 hours", "LIVE", "\u21bb SYNC"
    logo = P(o["logo"])
    tf_w, tf_h = chip_w(tf_txt, o["tf"], o["tf_px"]), chip_h(o["tf"], o["tf_py"])
    date_w = M.text_w(date_txt, S(o["date"]), False) + P(o["date_pl"])
    st_w = chip_w(live_txt, o["st"], o["st_px"], o["st_minw"])
    st_h = chip_h(o["st"], o["st_py"])
    sy_w, sy_h = chip_w(sync_txt, o["sy"], o["sy_px"]), chip_h(o["sy"], o["sy_py"])
    t_sp = S(o["title"])
    row_h = max(logo, tf_h, st_h, sy_h, S(o["date"]) * 1.18, t_sp * 1.18)
    mid = y + row_h / 2.0
    # logo plate (Broker Fusion style mark)
    d.rounded_rectangle([cx0, mid - logo / 2, cx0 + logo, mid + logo / 2], radius=P(4), fill=M.WHITE)
    lw = max(2, logo * 0.09)
    d.line([(cx0 + logo * 0.28, mid - logo * 0.08), (cx0 + logo * 0.52, mid - logo * 0.36),
            (cx0 + logo * 0.58, mid - logo * 0.14), (cx0 + logo * 0.80, mid - logo * 0.38)],
           fill=(241, 90, 36), width=int(lw), joint="curve")
    d.line([(cx0 + logo * 0.22, mid + logo * 0.38), (cx0 + logo * 0.48, mid + logo * 0.02),
            (cx0 + logo * 0.58, mid + logo * 0.30), (cx0 + logo * 0.80, mid + logo * 0.0)],
           fill=(43, 169, 224), width=int(lw), joint="curve")
    rest = logo + P(o["tf_ml"]) + tf_w + date_w + st_w + P(o["sy_ml"]) + sy_w
    avail = cw - rest - P(3)
    dtext(d, cx0 + logo + P(3), mid, M.fit_text("GBP/USD", t_sp, avail), t_sp, M.TITLE, True, "l")
    x = cx0 + cw - rest + logo + P(o["tf_ml"])
    ty = mid - tf_h / 2.0
    d.rectangle([x, ty, x + tf_w, ty + tf_h], fill=M.BLUE)
    dtext(d, x + tf_w / 2, mid, tf_txt, S(o["tf"]), M.WHITE, True, "m")
    x += tf_w
    dtext(d, x + P(o["date_pl"]), mid, date_txt, S(o["date"]), M.DATE_C, False, "l")
    x += date_w
    M.live_chip(d, x, mid - st_h / 2.0, st_w, st_h, live_txt, S(o["st"]))
    x += st_w + P(o["sy_ml"])
    ty = mid - sy_h / 2.0
    d.rectangle([x, ty, x + sy_w, ty + sy_h], fill=M.PINK)
    dtext(d, x + sy_w / 2, mid, sync_txt, S(o["sy"]), (20, 16, 24), True, "m")
    y += row_h
    header_bottom = y + P(1.0)

    # --- bottom up: panel, footer, chart ---
    bottom = H - 1 - rp - P(5) - P(1)
    type_txt = "Candles \u25be"
    type_h = S(o["type"]) * 1.18 + 2 * P(o["type_py"])
    ph = max(P(o["panel_minh"]), type_h + 2 * P(o["panel_py"]))
    py0 = bottom - ph
    d.rounded_rectangle([cx0, py0, cx1, bottom], radius=P(6), fill=M.PANEL_BG, outline=M.PANEL_EDGE,
                        width=max(1, int(round(P(1)))))
    tw = M.text_w(type_txt, S(o["type"]), True) + 2 * P(o["type_px"])
    tx = cx0 + P(o["panel_px"])
    ty = py0 + (ph - type_h) / 2.0
    d.rectangle([tx, ty, tx + tw, ty + type_h], fill=M.BLUE)
    dtext(d, tx + tw / 2, ty + type_h / 2, type_txt, S(o["type"]), M.WHITE, True, "m")
    if variant == "o1":
        # option 1: spread text at the right end of the bottom panel (Candles mode: right side free)
        dtext(d, cx1 - P(3.0), py0 + ph / 2.0, SPREAD_TXT, S(7.6), M.UNIT_C, False, "r")

    f_sp = S(7.8)
    f_h = f_sp * 1.18
    fy1 = py0 - P(2.0)
    fy0 = fy1 - P(2.0) - f_h
    foot = M.fit_text("Asia 19:00\u201302:00 ET \u00b7 H 1.26640 \u00b7 L 1.26550 \u00b7 9.0 pips", f_sp, cw, False)
    dtext(d, (cx0 + cx1) / 2, (fy0 + fy1) / 2, foot, f_sp, M.FOOT_C, False, "m")

    cy0 = header_bottom + P(0.5)
    cy1 = fy0 - P(0.5)
    d.rectangle([cx0, cy0, cx1, cy1], fill=M.WHITE_CARD)
    geo = draw_chart(d, img, cx0, cy0, cx1, cy1, variant, bars)
    geo.update(dict(cx0=cx0, cx1=cx1, W=W, H=H, foot=foot))
    return img, geo


# ---------------------------------------------------------------------- sheet
def wrap_px(text, fnt, maxw):
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if not cur or fnt.getlength(t) <= maxw:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    bars = make_candles()
    lo_all = min(b[2] for b in bars)
    hi_all = max(b[1] for b in bars)
    hi1 = max(b[1] for b in bars[BOX1[0]:BOX1[1]])
    lo1 = min(b[2] for b in bars[BOX1[0]:BOX1[1]])
    hi2 = max(b[1] for b in bars[BOX2[0]:BOX2[1]])
    lo2 = min(b[2] for b in bars[BOX2[0]:BOX2[1]])
    print("candles: 48h low %.5f high %.5f | box1 H %.5f L %.5f | box2 H %.5f L %.5f | last close %.5f"
          % (lo_all, hi_all, hi1, lo1, hi2, lo2, bars[-1][3]))

    codes = ["now", "o1", "o2", "o3"]
    cards = {}
    for c in codes:
        img, geo = card(c, bars)
        cards[c] = (img, geo)
        p = geo["plate"]
        w_dp, h_dp = (p[2] - p[0]) / Z, (p[3] - p[1]) / Z
        print("  %-3s box %.1f x %.1f dp = %.0f dp2 at x %.1f..%.1f dp y %.1f..%.1f dp | footer: %s"
              % (c, w_dp, h_dp, w_dp * h_dp, p[0] / Z, p[2] / Z, p[1] / Z, p[3] / Z, geo["foot"]))

    def area(c):
        p = cards[c][1]["plate"]
        return ((p[2] - p[0]) / Z) * ((p[3] - p[1]) / Z)

    def size(c):
        p = cards[c][1]["plate"]
        return "%.0f \u00d7 %.0f dp" % ((p[2] - p[0]) / Z, (p[3] - p[1]) / Z)

    a_now = area("now")
    caps = {
        "now": ("NOW \u2014 as on the phone",
                "White 95 %% opaque plate behind the live price and \u201cspread 0.6\u201d (9.6sp + 7.2sp). "
                "On the 252 dp card it is about %s (%d dp\u00b2). The box hides the candles under it \u2014 see the zoom."
                % (size("now"), int(round(a_now)))),
        "o1": ("OPTION 1 \u2014 price box only, spread in panel",
               "The white plate keeps the live price only: same width, %s instead of %s (about %d %% less area). "
               "\u201cspread 0.6\u201d moves to the right end of the bottom grey panel. In Candles mode that space is "
               "free (as drawn); in Renko / Range / P&F the stepper uses it, so the spread text hides there."
               % (size("o1"), size("now"), 100 - int(round(100.0 * area("o1") / a_now)))),
        "o2": ("OPTION 2 \u2014 no box, white outline text",
               "No plate at all: bold blue price and grey spread text, each letter with a thin white outline. "
               "Only the letters cover the candles; between the two lines and between the letters the candles show."),
        "o3": ("OPTION 3 \u2014 dark see-through pill",
               "Dark rounded pill, 60 %% opaque (%s), white price and light grey spread, a little tighter padding. "
               "The candles stay visible through it, dimmed." % size("o3")),
    }

    # zoom crop around the live price area (no time labels, whole Asia box 2, plate, dot, axis)
    _, g0 = cards["now"]
    crop = (176, int(round(g0["plotT"] - 6)), int(round(g0["cx1"] + 8)), int(round(g0["plotB"] + 3)))
    zs = 1.9
    col_w = 404
    gutter, margin, top = 22, 26, 122
    fb = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 15)
    zooms, cap_lines = {}, {}
    for c in codes:
        img, g = cards[c]
        cr = img.crop(crop)
        zooms[c] = cr.resize((int(round(cr.width * zs)), int(round(cr.height * zs))), Image.LANCZOS)
        cap_lines[c] = wrap_px(caps[c][1], fb, col_w - 28)
    max_h = 0
    for c in codes:
        h = 56 + 20 + cards[c][0].height + 26 + 20 + zooms[c].height + 14 + 22 + len(cap_lines[c]) * 21 + 18
        max_h = max(max_h, h)
    W = 2 * margin + 4 * col_w + 3 * gutter
    H = top + max_h + 62
    sh = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(sh)
    fT = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 27)
    fS = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 15)
    d.text((margin, 30), "Live price + spread on the chart cards \u2014 3 options (preview drawing, not a phone screenshot)",
           font=fT, fill=M.TEXT, anchor="lm")
    d.text((margin, 58), "Pair Chart card 252\u00d7233 dp, Option A chips, Roboto, system font scale 150 % (assumed). GBP/USD M15 at "
                         "14:00 ET (two completed Asia boxes).", font=fS, fill=M.DIM, anchor="lm")
    d.text((margin, 80), "Only the live price + spread drawing changes; chips, boxes, candles and footer stay the same. "
                         "Zoom (1.9\u00d7) under each card: right part of the chart.", font=fS, fill=M.DIM, anchor="lm")
    fC = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 18)
    fL = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 12)
    fB = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 15)
    for i, c in enumerate(codes):
        img, g = cards[c]
        title, _body = caps[c]
        x0 = margin + i * (col_w + gutter)
        y0 = top
        bg = (13, 21, 34) if c == "now" else M.COL
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + max_h], radius=16, fill=bg, outline=M.COL_LINE, width=2)
        y = y0 + 16
        tcol = (255, 255, 255) if c == "now" else (255, 226, 140)
        d.text((x0 + 14, y), title, font=fC, fill=tcol, anchor="lm")
        y += 30
        d.text((x0 + 14, y), "PAIR CHART  \u00b7  252\u00d7233 dp  \u00b7  GBP/USD M15  \u00b7  OPTION A CHIPS", font=fL, fill=M.DIM,
               anchor="lm")
        y += 20
        sh.paste(img, (x0 + (col_w - img.width) // 2, y))
        y += img.height + 12
        d.text((x0 + 14, y), "ZOOM 1.9\u00d7  \u00b7  live price at the right edge (blue dot)", font=fL, fill=M.DIM, anchor="lm")
        y += 18
        zm = zooms[c]
        sh.paste(zm, (x0 + (col_w - zm.width) // 2, y))
        y += zm.height + 14
        for line in cap_lines[c]:
            d.text((x0 + 14, y), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 21
    foot = ("Preview drawing only. Pick 1, 2 or 3 (or keep the white box); nothing in the app changes until you pick. "
            "The new drawing would apply to the Pair Chart, High/Low Break and M1 time frames. Not financial advice.")
    d.text((margin, H - 30), foot, font=fS, fill=M.DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_widget_spread_options.png")
    sh.save(out)
    print("wrote", out, sh.size)


def main_dot():
    """Before / after sheet for the user pick: now (plate) vs v3.28 (blue dot only)."""
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    bars = make_candles()
    cols = [("now", "NOW (v3.27) \u2014 white price + spread box"),
            ("dot", "NEW (v3.28) \u2014 blue dot only")]
    cards = {}
    for c, _t in cols:
        cards[c] = card(c, bars)
    _, g0 = cards["now"]
    crop = (176, int(round(g0["plotT"] - 6)), int(round(g0["cx1"] + 8)), int(round(g0["plotB"] + 3)))
    zs = 1.9
    col_w = 404
    gutter, margin, top = 22, 26, 122
    fT = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 27)
    fS = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 15)
    fC = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 18)
    fL = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 12)
    fB = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 15)
    bodies = {
        "now": "White 95 % opaque plate behind the live price and \u201cspread 0.6\u201d. "
               "The box hides the candles under it.",
        "dot": "Plate, price number and spread text are removed. The blue dot on the right edge "
               "shows the live last price; the candles stay clear.",
    }
    zooms, cap_lines = {}, {}
    for c, _t in cols:
        img, g = cards[c]
        cr = img.crop(crop)
        zooms[c] = cr.resize((int(round(cr.width * zs)), int(round(cr.height * zs))), Image.LANCZOS)
        cap_lines[c] = wrap_px(bodies[c], fB, col_w - 28)
    max_h = 0
    for c, _t in cols:
        h = 56 + 20 + cards[c][0].height + 26 + 20 + zooms[c].height + 14 + 22 + len(cap_lines[c]) * 21 + 18
        max_h = max(max_h, h)
    W = 2 * margin + 2 * col_w + gutter
    H = top + max_h + 62
    sh = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(sh)
    d.text((margin, 30), "Live price on the chart cards \u2014 blue dot only (preview drawing)",
           font=fT, fill=M.TEXT, anchor="lm")
    d.text((margin, 58), "Pair Chart 252\u00d7233 dp, Option A chips, Roboto, font scale 150 % (assumed). "
                         "GBP/USD M15, 14:00 ET, two Asia boxes.", font=fS, fill=M.DIM, anchor="lm")
    d.text((margin, 80), "Same drawing on all Pair Chart cards, High/Low Break and Pattern. "
                         "Zoom 1.9\u00d7: right part of the chart.", font=fS, fill=M.DIM, anchor="lm")
    for i, (c, title) in enumerate(cols):
        img, g = cards[c]
        x0 = margin + i * (col_w + gutter)
        y0 = top
        bg = (13, 21, 34) if c == "now" else M.COL
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + max_h], radius=16, fill=bg, outline=M.COL_LINE, width=2)
        y = y0 + 16
        tcol = (255, 255, 255) if c == "now" else (255, 226, 140)
        d.text((x0 + 14, y), title, font=fC, fill=tcol, anchor="lm")
        y += 30
        d.text((x0 + 14, y), "PAIR CHART  \u00b7  252\u00d7233 dp  \u00b7  GBP/USD M15  \u00b7  OPTION A CHIPS", font=fL, fill=M.DIM,
               anchor="lm")
        y += 20
        sh.paste(img, (x0 + (col_w - img.width) // 2, y))
        y += img.height + 12
        d.text((x0 + 14, y), "ZOOM 1.9\u00d7  \u00b7  live price at the right edge (blue dot)", font=fL, fill=M.DIM, anchor="lm")
        y += 18
        zm = zooms[c]
        sh.paste(zm, (x0 + (col_w - zm.width) // 2, y))
        y += zm.height + 14
        for line in cap_lines[c]:
            d.text((x0 + 14, y), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 21
    d.text((margin, H - 30), "Preview drawing only. Not a phone screenshot. Not financial advice.", font=fS, fill=M.DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_widget_spread_dot.png")
    sh.save(out)
    print("wrote", out, sh.size)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "dot":
        main_dot()
    else:
        main()
