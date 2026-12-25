#!/usr/bin/env python3
"""Preview drawing: second chip "BOX" (range boxes) on the Pair Chart widgets - 3 chip layouts.

User request (2026-12-25, after the look B pick): "also there should be a chip
to control the boxes of the ranges for all time frames. and at the same time
that would affect other widgets as well so the user doesn't have to
individually click chips off".

So there are two chips on the Pair Chart cards:
  MP   Master Pattern indicator (look B), on / off for THIS widget.
  BOX  the gold range boxes (M15 Asia, H1 last week, H8 last month, M1 first
       30 minutes), ONE global switch: one tap changes every Pair Chart
       widget and every time frame (full and mini cards).
User rule: show a picture with 3 options first, pick one, then change the app.

Sheet:
  row 1  the 3 chip layout options on the real-looking M15 card (Asia boxes on,
         BOX blue, MP grey = off so the boxes stay clear)
  row 2  4 other Pair Chart widgets (H1, M15, H8, M1, different pairs) AFTER
         one tap on BOX: boxes off everywhere, BOX grey everywhere, footer
         "Boxes off . tap BOX to show them"
  row 3  chip legend (MP grey / blue, BOX grey / blue)
Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_widget_boxes_chip.png. Not financial advice.
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mock_widget_chips as M  # noqa: E402
import mock_spread_options as S  # noqa: E402

Z, FS, SC = M.Z, M.FS, M.CHART_SC

AXIS = (107, 122, 144)
GRID = (232, 237, 243)
DOWN = (229, 72, 77)
DOT = (31, 111, 235)
OFF_C = (85, 103, 124)
MP_SP, MP_PX, MP_PY = 8.2, 5.2, 3.4
BOX_TXT = "BOX"
FOOT_OFF = "Boxes off \u00b7 tap BOX on any card to show them"


def dtext(d, x, ymid, text, sp_px, fill, bold=True, anchor="l"):
    return M.draw_text(d, x, ymid, text, sp_px, fill, bold, anchor)


def font(bold, size):
    p = (M.RB if bold else M.RR)
    return ImageFont.truetype(p if os.path.exists(p) else (M.DB if bold else M.DR), size)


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


# ---- chip geometry in the bottom panel (same numbers as the app layout) ----
def chip_wh(text):
    o = M.CHART["A"]
    P = lambda v: v * SC * Z
    Sf = lambda sp: sp * SC * FS
    w = M.text_w(text, Sf(MP_SP), True) + 2 * P(MP_PX)
    h = Sf(MP_SP) * 1.18 + 2 * P(MP_PY)
    return w, h


def panel_geo(W, H):
    """Panel box and type-chip box of the 252 x 233 dp card (same as mock_spread_options.card)."""
    o = M.CHART["A"]
    P = lambda v: v * SC * Z
    Sf = lambda sp: sp * SC * FS
    rp = P(4)
    cx0 = rp + P(5) + P(1)
    cx1 = W - 1 - rp - P(5) - P(1)
    bottom = H - 1 - rp - P(5) - P(1)
    type_h = Sf(o["type"]) * 1.18 + 2 * P(o["type_py"])
    ph = max(P(o["panel_minh"]), type_h + 2 * P(o["panel_py"]))
    py0 = bottom - ph
    tw = M.text_w("Candles \u25be", Sf(o["type"]), True) + 2 * P(o["type_px"])
    tx = cx0 + P(o["panel_px"])
    return dict(cx0=cx0, cx1=cx1, py0=py0, ph=ph, tx=tx, tw=tw, mid=py0 + ph / 2.0, P=P, Sf=Sf)


def draw_chip(d, x, mid, text, on, w, h):
    d.rounded_rectangle([x, mid - h / 2.0, x + w, mid + h / 2.0], radius=min(h * 0.24, 5.0),
                        fill=M.BLUE if on else OFF_C)
    dtext(d, x + w / 2.0, mid, text, MP_SP * SC * FS, M.WHITE, True, "m")


# ---- option cards: real-looking M15 card (Asia boxes, dot only) + the chips ----
def option_card(opt, bars):
    img, _geo = S.card("dot", bars)
    img = img.copy()
    d = ImageDraw.Draw(img)
    W, H = img.size
    g = panel_geo(W, H)
    P, Sf = g["P"], g["Sf"]
    mp_w, mp_h = chip_wh("MP")
    bx_w, bx_h = chip_wh(BOX_TXT)
    gap = P(2.6)
    mid = g["mid"]
    if opt == "badge":
        draw_chip(d, g["cx1"] - P(3.0) - bx_w, mid, BOX_TXT, True, bx_w, bx_h)
        # MP badge inside the chart, top-left corner of the plot
        o = M.CHART["A"]
        row_h = max(P(o["logo"]), Sf(o["tf"]) * 1.18 + 2 * P(o["tf_py"]), Sf(o["st"]) * 1.18 + 2 * P(o["st_py"]),
                    Sf(o["sy"]) * 1.18 + 2 * P(o["sy_py"]), Sf(o["date"]) * 1.18, Sf(o["title"]) * 1.18)
        cy0 = P(4) + P(5) + P(1) + row_h + P(1.0) + P(0.5)
        draw_chip(d, g["cx0"] + 3 * Z + 2.0 * Z, cy0 + 4 * Z + 1.0 * Z + mp_h / 2.0, "MP", False, mp_w, mp_h)
    elif opt == "right":
        x = g["cx1"] - P(3.0) - bx_w - gap - mp_w
        draw_chip(d, x, mid, "MP", False, mp_w, mp_h)
        draw_chip(d, x + mp_w + gap, mid, BOX_TXT, True, bx_w, bx_h)
    else:  # left group after Candles
        x = g["tx"] + g["tw"] + P(3.0)
        draw_chip(d, x, mid, "MP", False, mp_w, mp_h)
        draw_chip(d, x + mp_w + gap, mid, BOX_TXT, True, bx_w, bx_h)
    return img


# ---- generic card for the "after one tap" row (boxes off) ----
def walk(n, base, step, seed, drift=0.0, start=0.0):
    rnd = random.Random(seed)
    p = start
    out = []
    for _ in range(n):
        o = p
        c = o + rnd.uniform(-step, step) + drift
        h = max(o, c) + rnd.random() * step * 0.9
        l = min(o, c) - rnd.random() * step * 0.9
        out.append((base + o, base + h, base + l, base + c))
        p = c
    return out


def tf_card(title, tf_txt, span, rows, slots, grid, footer):
    """252 x 233 dp Pair Chart card, boxes off, look B off, chips in the option 1 place (all grey)."""
    o = M.CHART["A"]
    wDp, hDp = 252.0, 233.0
    sc = SC
    W, H = int(round(wDp * Z)), int(round(hDp * Z))
    img = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(img)
    P = lambda v: v * sc * Z
    Sf = lambda sp: sp * sc * FS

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
        return max(M.text_w(text, Sf(sp), True) + 2 * P(px), P(minw))

    def chip_hh(sp, py):
        return Sf(sp) * 1.18 + 2 * P(py)

    # header
    logo = P(o["logo"])
    tf_w, tf_h = chip_w(tf_txt, o["tf"], o["tf_px"]), chip_hh(o["tf"], o["tf_py"])
    date_w = M.text_w(span, Sf(o["date"]), False) + P(o["date_pl"])
    st_w = chip_w("LIVE", o["st"], o["st_px"], o["st_minw"])
    st_h = chip_hh(o["st"], o["st_py"])
    sy_w, sy_h = chip_w("\u21bb SYNC", o["sy"], o["sy_px"]), chip_hh(o["sy"], o["sy_py"])
    t_sp = Sf(o["title"])
    row_h = max(logo, tf_h, st_h, sy_h, Sf(o["date"]) * 1.18, t_sp * 1.18)
    mid = y + row_h / 2.0
    d.rounded_rectangle([cx0, mid - logo / 2, cx0 + logo, mid + logo / 2], radius=P(4), fill=M.WHITE)
    lw = max(2, logo * 0.09)
    d.line([(cx0 + logo * 0.28, mid - logo * 0.08), (cx0 + logo * 0.52, mid - logo * 0.36),
            (cx0 + logo * 0.58, mid - logo * 0.14), (cx0 + logo * 0.80, mid - logo * 0.38)],
           fill=(241, 90, 36), width=int(lw), joint="curve")
    d.line([(cx0 + logo * 0.22, mid + logo * 0.38), (cx0 + logo * 0.48, mid + logo * 0.02),
            (cx0 + logo * 0.58, mid + logo * 0.30), (cx0 + logo * 0.80, mid + logo * 0.0)],
           fill=(43, 169, 224), width=int(lw), joint="curve")
    rest = logo + P(o["tf_ml"]) + tf_w + date_w + st_w + P(o["sy_ml"]) + sy_w
    dtext(d, cx0 + logo + P(3), mid, M.fit_text(title, t_sp, cw - rest - P(3)), t_sp, M.TITLE, True, "l")
    x = cx0 + cw - rest + logo + P(o["tf_ml"])
    ty = mid - tf_h / 2.0
    d.rectangle([x, ty, x + tf_w, ty + tf_h], fill=M.BLUE)
    dtext(d, x + tf_w / 2, mid, tf_txt, Sf(o["tf"]), M.WHITE, True, "m")
    x += tf_w
    dtext(d, x + P(o["date_pl"]), mid, span, Sf(o["date"]), M.DATE_C, False, "l")
    x += date_w
    M.live_chip(d, x, mid - st_h / 2.0, st_w, st_h, "LIVE", Sf(o["st"]))
    x += st_w + P(o["sy_ml"])
    ty = mid - sy_h / 2.0
    d.rectangle([x, ty, x + sy_w, ty + sy_h], fill=M.PINK)
    dtext(d, x + sy_w / 2, mid, "\u21bb SYNC", Sf(o["sy"]), (20, 16, 24), True, "m")
    y += row_h
    header_bottom = y + P(1.0)

    # panel (Candles + MP grey + BOX grey)
    bottom = H - 1 - rp - P(5) - P(1)
    type_txt = "Candles \u25be"
    type_h = Sf(o["type"]) * 1.18 + 2 * P(o["type_py"])
    ph = max(P(o["panel_minh"]), type_h + 2 * P(o["panel_py"]))
    py0 = bottom - ph
    d.rounded_rectangle([cx0, py0, cx1, bottom], radius=P(6), fill=M.PANEL_BG, outline=M.PANEL_EDGE,
                        width=max(1, int(round(P(1)))))
    tw = M.text_w(type_txt, Sf(o["type"]), True) + 2 * P(o["type_px"])
    tx = cx0 + P(o["panel_px"])
    ty = py0 + (ph - type_h) / 2.0
    d.rectangle([tx, ty, tx + tw, ty + type_h], fill=M.BLUE)
    dtext(d, tx + tw / 2, ty + type_h / 2, type_txt, Sf(o["type"]), M.WHITE, True, "m")
    mp_w, mp_h = chip_wh("MP")
    bx_w, bx_h = chip_wh(BOX_TXT)
    pm = py0 + ph / 2.0
    draw_chip(d, tx + tw + P(3.0), pm, "MP", False, mp_w, mp_h)
    draw_chip(d, tx + tw + P(3.0) + mp_w + P(2.6), pm, BOX_TXT, False, bx_w, bx_h)

    f_sp = Sf(7.8)
    f_h = f_sp * 1.18
    fy1 = py0 - P(2.0)
    fy0 = fy1 - P(2.0) - f_h
    dtext(d, (cx0 + cx1) / 2, (fy0 + fy1) / 2, M.fit_text(footer, f_sp, cw, False), f_sp, M.FOOT_C, False, "m")

    # chart: candles, time grid, time labels, blue dot. No boxes, no axis values.
    cy0 = header_bottom + P(0.5)
    cy1 = fy0 - P(0.5)
    d.rectangle([cx0, cy0, cx1, cy1], fill=M.WHITE_CARD)
    u = Z
    plotL = cx0 + 3 * u
    plotT = cy0 + 5 * u
    plotR = cx1 - (3 + 42 * sc) * u
    plotB = cy1 - 12 * sc * u
    step = (plotR - plotL) / float(slots)
    xs = lambda s: plotL + (s + 0.5) * step
    hi = max(r[2] for r in rows)
    lo = min(r[3] for r in rows)
    pad = (hi - lo) * 0.09
    hi += pad
    lo -= pad
    Y = lambda v: plotB - (v - lo) * (plotB - plotT) / (hi - lo)
    for s, txt, anchor in grid:
        gx = xs(s)
        S.dash_line(d, gx, plotT, gx, plotB, GRID, 1, 1.6 * u, 2.6 * u)
        dtext(d, gx, plotB + 7.0 * sc * u, txt, 7.4 * sc * FS, AXIS, anchor == "m", anchor)
    bodyW = max(1.2, step * 0.62)
    for s, o_, h_, l_, c_ in rows:
        cx = xs(s)
        col = M.BLUE if c_ >= o_ else DOWN
        d.line([(cx, Y(h_)), (cx, Y(l_))], fill=col, width=1)
        top, bot = Y(max(o_, c_)), Y(min(o_, c_))
        d.rectangle([cx - bodyW / 2.0, top, cx + bodyW / 2.0, max(top + 1.1, bot)], fill=col)
    yDot = Y(rows[-1][4])
    dotR = max(2.2 * u, 2.4 * sc * u)
    d.ellipse([plotR - dotR, yDot - dotR, plotR + dotR, yDot + dotR], fill=DOT)
    return img


def trail_data():
    """4 cards for the 'after one tap' row: H1, M15, H8, M1, different pairs, boxes off."""
    out = []
    # H1 GBP/USD: last week 120 hours, 2-slot gap, this week 36 hours
    a = walk(120, 1.26400, 0.00040, 5, drift=-0.000035, start=0.0022)
    b = walk(36, a[-1][3], 0.00040, 6, drift=0.00005, start=0.0)
    rows = [(i, *c) for i, c in enumerate(a)] + [(i + 122, *c) for i, c in enumerate(b)]
    grid = [(0, "Mon 21", "l"), (48, "Wed 23", "m"), (96, "Fri 25", "m"), (157, "Tue 29 11:00", "r")]
    out.append(("H1 \u00b7 GBP/USD \u00b7 2 weeks", "GBP/USD", "H1 \u25be", "2 weeks", rows, 158, grid))

    # M15 EUR/USD: 48 hours = 192 slots (plus 5 extension slots on the right)
    a = walk(192, 1.08500, 0.00028, 7, drift=0.000012, start=-0.0028)
    rows = [(i, *c) for i, c in enumerate(a)]
    grid = [(20, "Wed 23", "m"), (68, "12:00", "m"), (116, "Thu 24", "m"), (164, "12:00", "m")]
    out.append(("M15 \u00b7 EUR/USD \u00b7 48 hours", "EUR/USD", "M15 \u25be", "48 hours", rows, 197, grid))

    # H8 Gold: last month 90 x 8 h, 2-slot gap, this month 30 x 8 h
    a = walk(90, 2650.0, 2.4, 8, drift=0.25, start=-45.0)
    b = walk(30, a[-1][3], 2.4, 9, drift=0.35, start=0.0)
    rows = [(i, *c) for i, c in enumerate(a)] + [(i + 92, *c) for i, c in enumerate(b)]
    grid = [(0, "Nov 1", "l"), (45, "Nov 15", "m"), (121, "Dec 10 16:00", "r")]
    out.append(("H8 \u00b7 Gold \u00b7 2 months", "Gold", "H8 \u25be", "2 months", rows, 122, grid))

    # M1 USD/JPY: 120 one-minute candles + 5 extension slots
    a = walk(120, 156.40, 0.035, 10, drift=-0.004, start=0.30)
    rows = [(i, *c) for i, c in enumerate(a)]
    grid = [(0, "09:30", "l"), (30, "10:00", "m"), (90, "11:00", "m"), (119, "11:30", "r")]
    out.append(("M1 \u00b7 USD/JPY \u00b7 2 hours", "USD/JPY", "M1 \u25be", "2 hours", rows, 125, grid))
    return out


TITLES = {
    "left": "OPTION 1 \u2014 Bottom panel: MP and BOX after Candles",
    "badge": "OPTION 2 \u2014 MP badge in the chart + BOX at the panel right end",
    "right": "OPTION 3 \u2014 Bottom panel: MP and BOX at the right end",
}
CAPS = {
    "left": "Both chips sit in the left group, right after the \u201cCandles \u25be\u201d chip. Same place in every "
            "chart type (Candles, Renko, Range, P&F). The size stepper keeps its room on the right.",
    "badge": "MP is a small badge in the chart\u2019s top-left corner, like the indicator name in TradingView "
             "(a tall candle can pass under it). BOX sits at the right end of the bottom panel; in Renko / Range / "
             "P&F the stepper is to its left.",
    "right": "Both chips sit at the right end of the bottom panel. In Renko / Range / P&F the stepper sits to "
             "their left; on Candles they stand alone at the right.",
}


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    bars = S.make_candles()
    codes = ["left", "badge", "right"]
    cards = {c: option_card(c, bars) for c in codes}

    fT, fS, fC, fL, fB, fLb = font(True, 25), font(False, 14), font(True, 17), font(True, 11), font(False, 14), font(True, 15)
    margin, gutter, top = 26, 24, 122
    W = 1624
    inner = W - 2 * margin
    col_w = (inner - 2 * gutter) / 3.0
    card_w, card_h = cards["left"].size

    caps_px = {c: wrap_px(CAPS[c], fB, col_w - 28) for c in codes}
    cap_lines = max(len(v) for v in caps_px.values())
    body_h = 14 + 24 + 18 + card_h + 14 + cap_lines * 20 + 14

    trails = trail_data()
    trail_imgs = []
    for label, title, tf_txt, span, rows, slots, grid in trails:
        trail_imgs.append((label, tf_card(title, tf_txt, span, rows, slots, grid, FOOT_OFF)))
    trail_h = 24 + card_h
    legend_h = 82
    H = top + body_h + 28 + 30 + 40 + trail_h + 26 + legend_h + 62

    sh = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(sh)

    d.text((margin, 30), "Range-box chip + Master Pattern chip on the widgets \u2014 3 chip layouts (preview drawing)",
           font=fT, fill=M.TEXT, anchor="lm")
    d.text((margin, 60), "Pair Chart card 252\u00d7233 dp, Option A chips, Roboto, font scale 150 % (assumed). GBP/USD M15, two Asia "
                          "boxes. Blue dot on the right = live price (v3.28). Not a phone screenshot.", font=fS, fill=M.DIM,
           anchor="lm")
    d.text((margin, 82), "MP = Master Pattern (look B): on / off for THIS widget only.   BOX = range boxes (Asia, last week, "
                          "last month, first 30 min): ONE switch for ALL Pair Chart widgets and ALL time frames.", font=fS,
           fill=(255, 226, 140), anchor="lm")
    d.text((margin, 104), "On the 3 option cards MP is grey (off) so the gold Asia boxes stay clear; MP blue (on) and BOX grey "
                           "(off) are in the legend at the bottom.", font=fS, fill=M.DIM, anchor="lm")

    # ---- row 1: 3 options ----
    for i, c in enumerate(codes):
        x0 = margin + i * (col_w + gutter)
        y0 = top
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + body_h], radius=16, fill=M.COL, outline=M.COL_LINE, width=2)
        d.text((x0 + 14, y0 + 22), TITLES[c], font=fC, fill=(255, 226, 140), anchor="lm")
        d.text((x0 + 14, y0 + 44), "BOX ON (blue)  \u00b7  MP OFF (grey)  \u00b7  ASIA BOXES SHOWN", font=fL, fill=M.DIM, anchor="lm")
        sh.paste(cards[c], (int(x0 + (col_w - card_w) / 2.0), y0 + 56))
        y = y0 + 56 + card_h + 14
        for line in caps_px[c]:
            d.text((x0 + 14, y + 7), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 20

    # ---- row 2: one tap -> all widgets, all time frames ----
    y2 = top + body_h + 24
    d.text((margin, y2 + 8), "ONE TAP ON BOX ON ANY CARD  \u00bb  BOXES OFF ON EVERY PAIR CHART WIDGET AND EVERY TIME FRAME",
           font=fC, fill=(255, 226, 140), anchor="lm")
    d.text((margin, y2 + 32), "After one tap on BOX: these 4 other Pair Chart widgets (different pairs, H1 / M15 / H8 / M1) show "
                               "no gold box, no tag, no gold H / L values and no box numbers. The BOX chip is grey on every card; "
                               "the footer says \u201cBoxes off\u201d.", font=fS, fill=M.DIM, anchor="lm")
    d.text((margin, y2 + 52), "Mini cards (small widget sizes) also lose their gold band. High/Low Break and Pattern cards have "
                               "no range boxes, so nothing changes there. Tap BOX again to bring the boxes back everywhere.",
           font=fS, fill=M.DIM, anchor="lm")
    ty0 = y2 + 74
    for i, (label, img) in enumerate(trail_imgs):
        x0 = margin + i * (card_w + 20)
        d.text((x0 + 4, ty0 + 8), label.upper() + "  \u00b7  BOXES OFF", font=fLb, fill=(214, 226, 240), anchor="lm")
        sh.paste(img, (x0, ty0 + 24))

    # ---- row 3: chip legend ----
    ly = ty0 + 24 + card_h + 24
    d.rounded_rectangle([margin, ly, W - margin, ly + legend_h], radius=14, fill=M.COL, outline=M.COL_LINE, width=2)
    mp_w, mp_h = chip_wh("MP")
    bx_w, bx_h = chip_wh(BOX_TXT)
    cw_, ch_ = mp_w * (24.0 / mp_h), 24.0
    mx_w = M.text_w("MP", MP_SP * SC * FS, True) + 2 * (MP_PX * SC * Z) * (24.0 / mp_h)
    bxw_ = M.text_w(BOX_TXT, MP_SP * SC * FS, True) + 2 * (MP_PX * SC * Z) * (24.0 / mp_h)

    def leg_chip(x, mid, text, w, on, col):
        d.rounded_rectangle([x, mid - 12, x + w, mid + 12], radius=6, fill=col if on else OFF_C)
        d.text((x + w / 2.0, mid), text, font=font(True, 14), fill=M.WHITE, anchor="mm")

    mid = ly + legend_h / 2.0
    row1, row2 = mid - 16, mid + 16
    lx = margin + 18
    leg_chip(lx, row1, "MP", mx_w, False, OFF_C)
    d.text((lx + mx_w + 8, row1), "MP off \u2014 this widget only", font=fB, fill=(214, 226, 240), anchor="lm")
    lx2 = lx + mx_w + 8 + fB.getlength("MP off \u2014 this widget only") + 40
    leg_chip(lx2, row1, "MP", mx_w, True, M.BLUE)
    d.text((lx2 + mx_w + 8, row1), "MP on \u2014 this widget only (look B drawn on its chart)", font=fB,
           fill=(214, 226, 240), anchor="lm")
    leg_chip(lx, row2, BOX_TXT, bxw_, False, OFF_C)
    d.text((lx + bxw_ + 8, row2), "BOX off \u2014 boxes hidden on every Pair Chart widget and every time frame", font=fB,
           fill=(214, 226, 240), anchor="lm")
    lx2 = lx + bxw_ + 8 + fB.getlength("BOX off \u2014 boxes hidden on every Pair Chart widget and every time frame") + 40
    leg_chip(lx2, row2, BOX_TXT, bxw_, True, M.BLUE)
    d.text((lx2 + bxw_ + 8, row2), "BOX on \u2014 boxes shown on every Pair Chart widget and every time frame", font=fB,
           fill=(214, 226, 240), anchor="lm")

    d.text((margin, H - 26), "Preview drawing only. Pick option 1, 2 or 3 for the chip place; say if you want another BOX chip "
                              "text. The look B drawing and the box drawing stay the same. Not financial advice.", font=fS,
           fill=M.DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_widget_boxes_chip.png")
    sh.save(out)
    print("wrote", out, sh.size)
    print("MP chip %.1f x %.1f px | BOX chip %.1f x %.1f px | card %dx%d | col_w %.0f" % (mp_w, mp_h, bx_w, bx_h, card_w, card_h, col_w))


if __name__ == "__main__":
    main()
