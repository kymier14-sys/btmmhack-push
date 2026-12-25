#!/usr/bin/env python3
"""Preview drawing: Master Pattern indicator (look B) on the Pair Chart widget - 3 chip options.

User request (2026-12-25): the Master Pattern indicator goes on our widgets,
controlled by a chip button on the widget (tap = indicator on / off).
User picked look B (clean levels): no fill, thin grey box, orange sensitive
price line with a price tag on the right axis, small grey 1 / 2 circles on
the two expansion legs.

This sheet shows the Pair Chart card (252 x 233 dp, Option A chips, Roboto,
font scale 150 % like the other previews) with the indicator ON and the
"MP" chip in three places:
  1  bottom panel, right after the chart type chip (Candles)
  2  header, between the span text and the LIVE chip
  3  bottom panel, right end
Chip: "MP" (Master Pattern). Grey = off, blue = on (same look as the other
chips). Sample GBP/USD 15m candles (90 bars) drawn for this preview; the gold
Asia boxes of the M15 card are left out so the sample reads clear.
Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_master_pattern_widget.png. Not financial advice.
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
ORANGE = (245, 124, 0)
GREY_BOX = (120, 131, 148)
CIRC = (85, 103, 124)
MP_OFF = (85, 103, 124)
DOWN = (229, 72, 77)
DOT = (31, 111, 235)

N = 90
# GBP/USD 15m sample story in pips over 1.26500: rise -> contraction ->
# expand low (1) -> expand high (2) -> trend down -> return to the centre.
ANCH = [(0, 0), (4, 10), (8, 22), (12, 40), (15, 33), (19, 55), (21, 51),
        (24, 54), (27, 52), (30, 53.6), (33, 52.4), (34, 53.0),
        (36, 47), (37, 44), (39, 52), (42, 60), (43, 62),
        (45, 58), (47, 49), (50, 54.5), (53, 41), (56, 46), (60, 31),
        (63, 36), (67, 21), (70, 29), (73, 43), (77, 53.0), (80, 47),
        (83, 39), (86, 42.5), (89, 31)]
C0, C1 = 22, 34
BASE = 1.26500


def interp(i):
    for k in range(len(ANCH) - 1):
        a, b = ANCH[k], ANCH[k + 1]
        if a[0] <= i <= b[0]:
            t = (i - a[0]) / float(b[0] - a[0])
            return a[1] + (b[1] - a[1]) * t
    return ANCH[-1][1]


def make_bars():
    rnd = random.Random(11)
    bars = []
    prev = interp(0)
    for i in range(N):
        base = interp(i)
        c = base + rnd.uniform(-0.45, 0.45)
        o = prev
        h = max(o, c) + rnd.uniform(0.15, 0.85)
        l = min(o, c) - rnd.uniform(0.15, 0.85)
        bars.append((BASE + o / 10000.0, BASE + h / 10000.0, BASE + l / 10000.0, BASE + c / 10000.0))
        prev = c
    return bars


BARS = make_bars()
LO = min(b[2] for b in BARS)
HI = max(b[1] for b in BARS)
PAD = (HI - LO) * 0.14
LO -= PAD
HI += PAD
BOX_H = max(BARS[i][1] for i in range(C0, C1 + 1))
BOX_L = min(BARS[i][2] for i in range(C0, C1 + 1))
CENTER = (BOX_H + BOX_L) / 2.0
I_LO = min(range(C1 + 1, C1 + 9), key=lambda i: BARS[i][2])
I_HI = max(range(I_LO + 1, 46), key=lambda i: BARS[i][1])


def dtext(d, x, ymid, text, sp_px, fill, bold=True, anchor="l"):
    return M.draw_text(d, x, ymid, text, sp_px, fill, bold, anchor)


def draw_chart(d, x0, y0, x1, y1):
    """White M15-style chart area with the sample candles and look B on top."""
    u = Z
    sc = SC
    plotL = x0 + 3 * u
    plotT = y0 + 5 * u
    plotR = x1 - (3 + 42 * sc) * u
    plotB = y1 - 12 * sc * u
    step = (plotR - plotL) / float(N)
    xs = lambda i: plotL + (i + 0.5) * step
    kY = (plotB - plotT) / (HI - LO)
    Y = lambda v: plotB - (v - LO) * kY

    # price grid (every 15 pips) + right axis labels
    t = math.ceil((LO - BASE) * 10000 / 15.0) * 15
    while BASE + t / 10000.0 <= HI:
        gy = Y(BASE + t / 10000.0)
        S.dash_line(d, plotL, gy, plotR, gy, GRID, 1, 1.6 * u, 2.6 * u)
        dtext(d, plotR + 2.5 * u, gy, "%.5f" % (BASE + t / 10000.0), 7.2 * sc * FS, AXIS, False, "l")
        t += 15
    # time grid + labels
    for i, txt in ((8, "09:00"), (46, "12:00"), (84, "15:00")):
        gx = xs(i)
        S.dash_line(d, gx, plotT, gx, plotB, GRID, 1, 1.6 * u, 2.6 * u)
        dtext(d, gx, plotB + 7.0 * sc * u, txt, 7.4 * sc * FS, AXIS, False, "m")

    # candles
    bodyW = max(1.8, step * 0.62)
    for i, (o_, h_, l_, c_) in enumerate(BARS):
        cx = xs(i)
        col = M.BLUE if c_ >= o_ else DOWN
        d.line([(cx, Y(h_)), (cx, Y(l_))], fill=col, width=1)
        top, bot = Y(max(o_, c_)), Y(min(o_, c_))
        d.rectangle([cx - bodyW / 2.0, top, cx + bodyW / 2.0, max(top + 1.2, bot)], fill=col)

    # live last price: blue dot on the right edge (v3.28: dot only)
    yDot = Y(BARS[-1][3])
    dotR = max(2.2 * u, 2.4 * sc * u)
    d.ellipse([plotR - dotR, yDot - dotR, plotR + dotR, yDot + dotR], fill=DOT)

    # ---- Master Pattern, look B ----
    xa = xs(C0) - step / 2.0
    xb = xs(C1) + step / 2.0
    yH, yL, yC = Y(BOX_H), Y(BOX_L), Y(CENTER)
    d.rectangle([xa, yH, xb, yL], outline=GREY_BOX, width=2)
    d.line([(xa, yC), (plotR, yC)], fill=ORANGE, width=2)
    # orange price tag on the right axis
    ax0 = plotR + 3.0 * u
    ax1 = x1 - 1.0 * u
    th = 7.6 * sc * FS * 1.5
    d.rectangle([ax0, yC - th / 2.0, ax1, yC + th / 2.0], fill=ORANGE)
    dtext(d, (ax0 + ax1) / 2.0, yC, "%.5f" % CENTER, 7.6 * sc * FS, M.WHITE, True, "m")
    # small orange label above the line, right aligned near the axis (white halo over candles)
    lf = M.font_for(6.4 * sc * FS, True, False)
    lab = "sensitive level"
    lw = lf.getlength(lab)
    d.text((plotR - 2.5 * u - lw, yC - 5.8 * sc * u), lab, font=lf, fill=ORANGE, anchor="lm",
           stroke_width=2, stroke_fill=(255, 255, 255))
    # grey circles 1 and 2 on the two expansion legs
    cr = 5.2 * sc * Z
    x1c, y1c = xs(I_LO), Y(BARS[I_LO][2]) + cr + 3.2 * sc * Z
    d.ellipse([x1c - cr, y1c - cr, x1c + cr, y1c + cr], fill=CIRC)
    dtext(d, x1c, y1c, "1", 6.6 * sc * FS, M.WHITE, True, "m")
    x2c, y2c = xs(I_HI), Y(BARS[I_HI][1]) - cr - 3.2 * sc * Z
    d.ellipse([x2c - cr, y2c - cr, x2c + cr, y2c + cr], fill=CIRC)
    dtext(d, x2c, y2c, "2", 6.6 * sc * FS, M.WHITE, True, "m")


def chip(d, x, y0, w, h, text, sp_px, bg, fg):
    d.rounded_rectangle([x, y0, x + w, y0 + h], radius=min(h * 0.24, 5.0), fill=bg)
    dtext(d, x + w / 2.0, y0 + h / 2.0, text, sp_px, fg, True, "m")


def card(opt, bars):
    """One 378 x 350 px Pair Chart card; opt = left | hdr | right (MP chip place)."""
    o = M.CHART["A"]
    wDp, hDp = 252.0, 233.0
    sc = SC
    W, H = int(round(wDp * Z)), int(round(hDp * Z))
    img = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(img)
    P = lambda v: v * sc * Z
    Sf = lambda sp: sp * sc * FS

    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=round(P(10)), fill=M.CARD_BG,
                        outline=M.CARD_EDGE, width=max(2, round(P(1))))
    rp = P(4)
    d.rounded_rectangle([rp, rp, W - 1 - rp, H - 1 - rp], radius=round(P(6)), fill=M.WHITE_CARD,
                        outline=M.WHITE_EDGE, width=max(1, round(P(1))))
    cx0 = rp + P(5) + P(1)
    cx1 = W - 1 - rp - P(5) - P(1)
    cw = cx1 - cx0
    y = rp + P(5) + P(1)

    def chip_w(text, sp, px, minw=0.0):
        return max(M.text_w(text, Sf(sp), True) + 2 * P(px), P(minw))

    def chip_h(sp, py):
        return Sf(sp) * 1.18 + 2 * P(py)

    # ---- header ----
    tf_txt, date_txt, live_txt, sync_txt = "M15 \u25be", "48 hours", "LIVE", "\u21bb SYNC"
    logo = P(o["logo"])
    tf_w, tf_h = chip_w(tf_txt, o["tf"], o["tf_px"]), chip_h(o["tf"], o["tf_py"])
    date_w = M.text_w(date_txt, Sf(o["date"]), False) + P(o["date_pl"])
    st_w = chip_w(live_txt, o["st"], o["st_px"], o["st_minw"])
    st_h = chip_h(o["st"], o["st_py"])
    sy_w, sy_h = chip_w(sync_txt, o["sy"], o["sy_px"]), chip_h(o["sy"], o["sy_py"])
    mp_sp, mp_px, mp_py = 8.2, 5.2, 3.4
    mp_w, mp_h = chip_w("MP", mp_sp, mp_px), chip_h(mp_sp, mp_py)
    t_sp = Sf(o["title"])
    row_h = max(logo, tf_h, st_h, sy_h, Sf(o["date"]) * 1.18, t_sp * 1.18)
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
    dtext(d, x + tf_w / 2, mid, tf_txt, Sf(o["tf"]), M.WHITE, True, "m")
    x += tf_w
    dtext(d, x + P(o["date_pl"]), mid, date_txt, Sf(o["date"]), M.DATE_C, False, "l")
    x += date_w
    M.live_chip(d, x, mid - st_h / 2.0, st_w, st_h, live_txt, Sf(o["st"]))
    x += st_w + P(o["sy_ml"])
    ty = mid - sy_h / 2.0
    d.rectangle([x, ty, x + sy_w, ty + sy_h], fill=M.PINK)
    dtext(d, x + sy_w / 2, mid, sync_txt, Sf(o["sy"]), (20, 16, 24), True, "m")
    y += row_h
    header_bottom = y + P(1.0)

    # ---- bottom up: panel, footer, chart ----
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
    if opt == "left":
        chip(d, tx + tw + P(3.0), py0 + (ph - mp_h) / 2.0, mp_w, mp_h, "MP", Sf(mp_sp), M.BLUE, M.WHITE)
    elif opt == "right":
        chip(d, cx1 - P(3.0) - mp_w, py0 + (ph - mp_h) / 2.0, mp_w, mp_h, "MP", Sf(mp_sp), M.BLUE, M.WHITE)

    f_sp = Sf(7.8)
    f_h = f_sp * 1.18
    fy1 = py0 - P(2.0)
    fy0 = fy1 - P(2.0) - f_h
    foot = "Preview \u00b7 box %.5f\u2013%.5f \u00b7 level %.5f \u00b7 %.1f pips" % (
        BOX_L, BOX_H, CENTER, (BOX_H - BOX_L) * 10000.0)
    foot = M.fit_text(foot, f_sp, cw, False)
    dtext(d, (cx0 + cx1) / 2, (fy0 + fy1) / 2, foot, f_sp, M.FOOT_C, False, "m")

    cy0 = header_bottom + P(0.5)
    cy1 = fy0 - P(0.5)
    d.rectangle([cx0, cy0, cx1, cy1], fill=M.WHITE_CARD)
    draw_chart(d, cx0, cy0, cx1, cy1)
    if opt == "badge":
        # small "MP" badge inside the chart, top-left corner (indicator legend style)
        bx = cx0 + 3 * Z + 2.0 * Z
        by = cy0 + 5 * Z + 1.0 * Z
        chip(d, bx, by, mp_w, mp_h, "MP", Sf(mp_sp), M.BLUE, M.WHITE)
    return img


# ---- sheet ------------------------------------------------------------------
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


TITLES = {
    "left": "OPTION 1 \u2014 Bottom panel, next to Candles",
    "badge": "OPTION 2 \u2014 MP badge inside the chart, top-left",
    "right": "OPTION 3 \u2014 Bottom panel, right end",
}
CAPS = {
    "left": "MP chip sits right after the chart type chip. Same place in every chart type "
            "(Candles, Renko, Range, P&F); the size stepper keeps its room on the right.",
    "badge": "Small MP badge in the chart's top-left corner, like the indicator name in TradingView. "
             "It is part of the chart, so a tall candle can pass under it.",
    "right": "MP chip at the right end of the bottom panel. In Renko / Range / P&F the stepper "
             "sits to its left; on Candles it stands alone at the right.",
}


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    bars = make_bars()
    codes = ["left", "badge", "right"]
    cards = {c: card(c, bars) for c in codes}

    col_w, gutter, margin, top = 420, 20, 24, 126
    fT = M.font_for(25 * Z * 0.66, True, False) if False else ImageFont.truetype(
        M.RB if os.path.exists(M.RB) else M.DB, 25)
    fS = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 14)
    fC = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 17)
    fB = ImageFont.truetype(M.RR if os.path.exists(M.RR) else M.DR, 14)
    fL = ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 11)

    caps_px = {c: wrap_px(CAPS[c], fB, col_w - 28) for c in codes}
    cap_lines = max(len(v) for v in caps_px.values())
    card_h = cards["left"].height
    body_h = 14 + 26 + 18 + card_h + 14 + cap_lines * 19 + 14
    W = 2 * margin + 3 * col_w + 2 * gutter
    legend_h = 64
    H = top + body_h + legend_h + 44
    sh = Image.new("RGB", (W, H), M.PAGE)
    d = ImageDraw.Draw(sh)

    d.text((margin, 30), "Master Pattern indicator on the widgets \u2014 chip options (look B)",
           font=fT, fill=M.TEXT, anchor="lm")
    d.text((margin, 60), "Preview drawing, not a phone screenshot. Pair Chart card 252\u00d7233 dp, Option A chips, "
                         "GBP/USD M15 sample candles (90 bars) drawn for this preview.", font=fS, fill=M.DIM,
           anchor="lm")
    d.text((margin, 80), "MP = Master Pattern. Rules in all options: contraction box (lower highs + higher lows), "
                         "centre line = sensitive price level, confirmed when expansion", font=fS, fill=M.DIM,
           anchor="lm")
    d.text((margin, 100), "leg 1 sweeps the box low and leg 2 sweeps the box high. Look B = thin grey box, orange "
                          "line + price tag, grey 1 / 2 circles. No fill, no phase colours. Header chip: not offered "
                          "(it cuts the pair name on the 252 dp card).", font=fS, fill=M.DIM, anchor="lm")

    for i, c in enumerate(codes):
        x0 = margin + i * (col_w + gutter)
        y0 = top
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + body_h], radius=16, fill=M.COL,
                            outline=M.COL_LINE, width=2)
        y = y0 + 12
        d.text((x0 + 14, y + 8), TITLES[c], font=fC, fill=(255, 226, 140), anchor="lm")
        y += 28
        d.text((x0 + 14, y + 4), "INDICATOR ON  \u00b7  MP CHIP BLUE  \u00b7  SAMPLE CANDLES", font=fL, fill=M.DIM,
               anchor="lm")
        y += 20
        sh.paste(cards[c], (x0 + (col_w - cards[c].width) // 2, y))
        y += card_h + 14
        for line in caps_px[c]:
            d.text((x0 + 14, y + 6), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 19

    # chip state legend
    ly = top + body_h + 14
    d.rounded_rectangle([margin, ly, W - margin, ly + legend_h - 8], radius=14, fill=M.COL, outline=M.COL_LINE,
                        width=2)
    lx = margin + 18
    lmid = ly + (legend_h - 8) / 2.0
    # off chip
    cw_off, ch_off = 38, 24
    d.rounded_rectangle([lx, lmid - ch_off / 2, lx + cw_off, lmid + ch_off / 2], radius=6, fill=MP_OFF)
    d.text((lx + cw_off / 2.0, lmid), "MP", font=ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 14),
           fill=M.WHITE, anchor="mm")
    d.text((lx + cw_off + 10, lmid), "OFF \u2014 grey chip, chart has no Master Pattern drawing",
           font=fB, fill=(214, 226, 240), anchor="lm")
    lx2 = lx + cw_off + 10 + fB.getlength("OFF \u2014 grey chip, chart has no Master Pattern drawing") + 34
    d.rounded_rectangle([lx2, lmid - ch_off / 2, lx2 + cw_off, lmid + ch_off / 2], radius=6, fill=M.BLUE)
    d.text((lx2 + cw_off / 2.0, lmid), "MP", font=ImageFont.truetype(M.RB if os.path.exists(M.RB) else M.DB, 14),
           fill=M.WHITE, anchor="mm")
    d.text((lx2 + cw_off + 10, lmid), "ON \u2014 blue chip, look B drawn on this widget",
           font=fB, fill=(214, 226, 240), anchor="lm")

    d.text((margin, H - 22), "Preview drawing only. Pick option 1, 2 or 3 for the MP chip place; the look B drawing "
                             "and the rules stay the same. Not financial advice.", font=fS, fill=M.DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_master_pattern_widget.png")
    sh.save(out)
    print("wrote", out, sh.size)
    print("box high %.5f low %.5f center %.5f | leg1 bar %d | leg2 bar %d | last close %.5f"
          % (BOX_H, BOX_L, CENTER, I_LO, I_HI, BARS[-1][3]))
    # header title fit check for the header-chip option (longest display names)
    o = M.CHART["A"]
    sc = SC
    P = lambda v: v * sc * Z
    Sf = lambda sp: sp * sc * FS
    logo = P(o["logo"])
    tf_w = max(M.text_w("M15 \u25be", Sf(o["tf"]), True) + 2 * P(o["tf_px"]), 0)
    date_w = M.text_w("48 hours", Sf(o["date"]), False) + P(o["date_pl"])
    st_w = max(M.text_w("LIVE", Sf(o["st"]), True) + 2 * P(o["st_px"]), P(o["st_minw"]))
    sy_w = M.text_w("\u21bb SYNC", Sf(o["sy"]), True) + 2 * P(o["sy_px"])
    mp_w = M.text_w("MP", Sf(8.2), True) + 2 * P(5.2)
    cw = int(round(252.0 * Z)) - 1 - 2 * (P(4) + P(5) + P(1)) - 2 * (P(4) + P(5) + P(1))
    rest = logo + P(o["tf_ml"]) + tf_w + date_w + st_w + P(o["sy_ml"]) + sy_w
    avail = cw - rest - P(3) - mp_w
    print("  header with an MP chip would leave the title %.1f px (GBP/USD needs %.1f px) -> not offered"
          % (avail, M.text_w("GBP/USD", Sf(o["title"]), True)))


if __name__ == "__main__":
    main()
