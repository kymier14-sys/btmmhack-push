#!/usr/bin/env python3
"""Preview drawing: Master Pattern contraction-point indicator - 3 look options.

User request (2026-12-25): "can you replicate this into a indicator?" with
the TRADE ATS video "The Best Way to Call Tops and Bottoms - Defining Master
Pattern Contraction Points" (https://youtu.be/Au8S-npP0Dk).
User rule: show a picture with 3 options first, pick one, then build.

The video is a manual method (draw a box with the map tools):
  - Contraction zone = price tightens (lower highs + higher lows).
  - Box = high and low of that tightening zone.
  - Centre line of the box = the sensitive price level.
  - Lagging confirmation = the first expansion legs sweep the box low and the
    box high (either order: expand low / expand high).
  - Then the trend phase; later price often returns to the centre line.

This tool draws a dark TradingView-style chart (sample EUR/USD 15m candles
built for the preview, 90 bars) with the SAME rules in three looks:
  A  ATS style: blue box with fill, tag, gold sensitive line, amber 1 / 2
     circles on the expansion legs, green CONFIRMED tag.
  B  Clean levels: no fill, thin grey box, orange sensitive line with price
     tag on the right axis, small grey 1 / 2 circles only.
  C  Phase colors: background bands + legend for contraction / expansion /
     trend, plain outline box, white dotted sensitive line, amber dots.
Drawing only: no app or server change, not a TradingView screenshot.
Writes shots/preview_master_pattern_options.png. Not financial advice.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"
try:
    import matplotlib
    FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
    DB = os.path.join(FD, "DejaVuSans-Bold.ttf")
    DR = os.path.join(FD, "DejaVuSans.ttf")
except Exception:  # pragma: no cover
    DB, DR = RB, RR

# page colours (same family as the other preview sheets)
PAGE = (9, 16, 28)
COL = (15, 24, 39)
COL_LINE = (34, 52, 78)
TEXT = (232, 240, 250)
DIM = (150, 166, 188)
GOLD_TITLE = (255, 226, 140)

# dark TradingView-style chart colours
BG = (19, 23, 34)
GRID = (30, 34, 45)
AXIS = (120, 123, 134)
UP = (38, 166, 154)
DOWN = (239, 83, 80)
BLUE = (33, 150, 243)
GOLD = (255, 193, 7)
ORANGE = (255, 152, 0)
GREEN = (76, 175, 80)
WHITE = (255, 255, 255)
GREY = (178, 181, 190)
AMBER = (255, 183, 77)
DK = (18, 22, 30)

N = 90
W_CH, H_CH = 460, 440
plotL, plotR, plotT, plotB = 10, 408, 44, 412

# Sample path in pips (EUR/USD 1.08000 + pips). Textbook Master Pattern:
# rise -> contraction (lower highs + higher lows) -> expand low -> expand
# high -> trend down -> return to the centre line -> drop.
ANCH = [(0, 0), (4, 10), (8, 22), (12, 40), (15, 33), (19, 55), (21, 51),
        (24, 54), (27, 52), (30, 53.6), (33, 52.4), (34, 53.0),
        (36, 47), (37, 44), (39, 52), (42, 60), (43, 62),
        (45, 58), (47, 49), (50, 54.5), (53, 41), (56, 46), (60, 31),
        (63, 36), (67, 21), (70, 29), (73, 43), (77, 53.0), (80, 47),
        (83, 39), (86, 42.5), (89, 31)]

C0, C1 = 22, 34          # contraction bars
TREND_END = 67           # trend phase ends here

_cache = {}


def font(size, bold):
    key = (round(size), bool(bold))
    if key not in _cache:
        path = (RB if bold else RR) if os.path.exists(RB) else (DB if bold else DR)
        _cache[key] = ImageFont.truetype(path, max(5, int(round(size))))
    return _cache[key]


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
        hi = max(o, c) + rnd.uniform(0.15, 0.85)
        lo = min(o, c) - rnd.uniform(0.15, 0.85)
        bars.append((o, hi, lo, c))
        prev = c
    return bars


BARS = make_bars()
LO = min(b[2] for b in BARS)
HI = max(b[1] for b in BARS)
PAD = max((HI - LO) * 0.12, 5.0)
LO -= PAD
HI += PAD
K = (plotB - plotT) / (HI - LO)
STEP = (plotR - plotL) / float(N)


def X(i):
    return plotL + (i + 0.5) * STEP


def Y(p):
    return plotB - (p - LO) * K


def px(p):
    return "%.5f" % (1.08 + p / 10000.0)


BOX_H = max(BARS[i][1] for i in range(C0, C1 + 1))
BOX_L = min(BARS[i][2] for i in range(C0, C1 + 1))
CENTER = (BOX_H + BOX_L) / 2.0
I_LO = min(range(C1 + 1, C1 + 9), key=lambda i: BARS[i][2])       # expand low
I_HI = max(range(I_LO + 1, 46), key=lambda i: BARS[i][1])         # expand high
CONFIRM = min(i for i in range(I_LO + 1, 47) if BARS[i][1] > BOX_H)
I_RETEST = max(range(68, 80), key=lambda i: BARS[i][1])


def dashed_h(d, x0, x1, y, col, w=1, dash=6, gap=5):
    x = x0
    while x < x1:
        d.line([(x, y), (min(x + dash, x1), y)], fill=col, width=w)
        x += dash + gap


def halo(d, x, y, text, fill, size=10, bold=True, anchor="l", stroke=2):
    a = {"l": "lm", "m": "mm", "r": "rm"}.get(anchor, anchor)
    d.text((x, y), text, font=font(size, bold), fill=fill, anchor=a,
           stroke_width=stroke, stroke_fill=BG)


def pill(d, x, y, text, fill, fg, size=9, bold=True, padx=5, pady=2, anchor="l"):
    f = font(size, bold)
    w = f.getlength(text) + 2 * padx
    h = size * 1.22 + 2 * pady
    if anchor == "r":
        x -= w
    elif anchor == "m":
        x -= w / 2.0
    d.rounded_rectangle([x, y, x + w, y + h], radius=h / 2.0, fill=fill)
    d.text((x + w / 2.0, y + h / 2.0), text, font=f, fill=fg, anchor="mm")
    return x, y, x + w, y + h


def axis_tag(d, y, text, bg, fg):
    w = 48
    d.rectangle([plotR + 4, y - 9, plotR + 4 + w, y + 9], fill=bg)
    d.text((plotR + 4 + w / 2.0, y), text, font=font(11, True), fill=fg, anchor="mm")


def alpha_rect(img, box, fill):
    x0, y0, x1, y1 = box
    w, h = max(1, int(round(x1 - x0))), max(1, int(round(y1 - y0)))
    layer = Image.new("RGBA", (w, h), fill)
    img.paste(layer, (int(round(x0)), int(round(y0))), layer)


# ---- shared chart base ------------------------------------------------------
def base_chart(style):
    img = Image.new("RGB", (W_CH, H_CH), BG)
    d = ImageDraw.Draw(img)

    # horizontal grid + right axis labels (every 15 pips)
    v = math.ceil(LO / 15.0) * 15
    while v <= HI:
        y = Y(v)
        d.line([(plotL, y), (plotR, y)], fill=GRID, width=1)
        d.text((plotR + 6, y), px(v), font=font(11, False), fill=AXIS, anchor="lm")
        v += 15
    # vertical grid + time labels
    for i, lab in ((8, "09:00"), (46, "12:00"), (84, "15:00")):
        x = X(i)
        d.line([(x, plotT), (x, plotB)], fill=(25, 29, 39), width=1)
        d.text((x, plotB + 15), lab, font=font(11, False), fill=AXIS, anchor="mm")

    # phase background bands (style C only), behind the candles
    if style == "C":
        xa = X(C0) - STEP / 2.0
        xb = X(C1) + STEP / 2.0
        xc = X(CONFIRM) + STEP / 2.0
        xd = X(TREND_END) + STEP / 2.0
        for x0, x1, rgba in ((xa, xb, (120, 123, 134, 34)),
                             (xb, xc, (255, 152, 0, 30)),
                             (xc, xd, (239, 83, 80, 28))):
            alpha_rect(img, (x0, plotT, x1, plotB), rgba)

    # candles
    for i, (o, hi, lo, c) in enumerate(BARS):
        cx = X(i)
        col = UP if c >= o else DOWN
        d.line([(cx, Y(hi)), (cx, Y(lo))], fill=col, width=1)
        top, bot = Y(max(o, c)), Y(min(o, c))
        if bot - top < 1.2:
            bot = top + 1.2
        d.rectangle([cx - 1.7, top, cx + 1.7, bot], fill=col)

    # chart header
    d.text((12, 21), "EUR/USD \u00b7 15m", font=font(15, True), fill=(209, 212, 220), anchor="lm")
    d.text((W_CH - 12, 21), "Master Pattern", font=font(12, False), fill=AXIS, anchor="rm")

    if style == "C":
        # phase legend row
        x = plotL + 6
        for txt, col in (("CONTRACTION", GREY), ("EXPANSION", AMBER), ("TREND", (255, 138, 128))):
            d.rectangle([x, plotT + 6, x + 5, plotT + 11], fill=col)
            d.text((x + 9, plotT + 9), txt, font=font(9, True), fill=col, anchor="lm")
            x += 9 + font(9, True).getlength(txt) + 12
    return img, d


def draw_box_common(img, d, style):
    xa = X(C0) - STEP / 2.0
    xb = X(C1) + STEP / 2.0
    yH, yL, yC = Y(BOX_H), Y(BOX_L), Y(CENTER)
    return xa, xb, yH, yL, yC


def draw(style):
    """One 460 x 440 chart panel for look A, B or C."""
    img, d = base_chart(style)
    xa, xb, yH, yL, yC = draw_box_common(img, d, style)

    if style == "A":
        alpha_rect(img, (xa, yH, xb, yL), (33, 150, 243, 52))
        d.rectangle([xa, yH, xb, yL], outline=BLUE, width=2)
        pill(d, xa - 3, yH - 22, "CONTRACTION", BLUE, WHITE, 9)
        d.line([(xa, yC), (plotR, yC)], fill=GOLD, width=2)
        axis_tag(d, yC, px(CENTER), GOLD, DK)
        # expansion legs
        x1, y1 = X(I_LO), Y(BARS[I_LO][2]) + 21
        d.ellipse([x1 - 9, y1 - 9, x1 + 9, y1 + 9], fill=GOLD)
        d.text((x1, y1), "1", font=font(11, True), fill=DK, anchor="mm")
        halo(d, x1 + 15, y1, "expand low", GOLD, 10)
        x2, y2 = X(I_HI), Y(BARS[I_HI][1]) - 21
        d.ellipse([x2 - 9, y2 - 9, x2 + 9, y2 + 9], fill=GOLD)
        d.text((x2, y2), "2", font=font(11, True), fill=DK, anchor="mm")
        halo(d, x2 + 15, y2, "expand high", GOLD, 10)
        pill(d, x2 - 6, y2 - 32, "CONFIRMED", GREEN, DK, 9)

    elif style == "B":
        d.rectangle([xa, yH, xb, yL], outline=GREY, width=1)
        dashed_h(d, xb, X(CONFIRM) + 10, yH, (110, 114, 125), 1, 5, 5)
        dashed_h(d, xb, X(CONFIRM) + 10, yL, (110, 114, 125), 1, 5, 5)
        d.line([(xa, yC), (plotR, yC)], fill=ORANGE, width=2)
        axis_tag(d, yC, px(CENTER), ORANGE, DK)
        halo(d, plotR - 4, yC + 14, "sensitive price level", ORANGE, 10, True, "r")
        x1, y1 = X(I_LO), Y(BARS[I_LO][2]) + 19
        d.ellipse([x1 - 8, y1 - 8, x1 + 8, y1 + 8], fill=(70, 74, 84), outline=GREY, width=1)
        d.text((x1, y1), "1", font=font(10, True), fill=WHITE, anchor="mm")
        x2, y2 = X(I_HI), Y(BARS[I_HI][1]) - 19
        d.ellipse([x2 - 8, y2 - 8, x2 + 8, y2 + 8], fill=(70, 74, 84), outline=GREY, width=1)
        d.text((x2, y2), "2", font=font(10, True), fill=WHITE, anchor="mm")

    else:  # C
        d.rectangle([xa, yH, xb, yL], outline=WHITE, width=1)
        dashed_h(d, xa, plotR, yC, WHITE, 2, 3, 4)
        axis_tag(d, yC, px(CENTER), WHITE, DK)
        x1, y1 = X(I_LO), Y(BARS[I_LO][2]) + 18
        d.ellipse([x1 - 4, y1 - 4, x1 + 4, y1 + 4], fill=AMBER)
        halo(d, x1 + 10, y1, "expand low", AMBER, 10)
        x2, y2 = X(I_HI), Y(BARS[I_HI][1]) - 18
        d.ellipse([x2 - 4, y2 - 4, x2 + 4, y2 + 4], fill=AMBER)
        halo(d, x2 + 10, y2, "expand high", AMBER, 10)

    # small reaction mark at the return to the centre line (all styles)
    xr, yr = X(I_RETEST), Y(BARS[I_RETEST][1]) - 20
    halo(d, xr, yr, "return to level", (170, 176, 189), 9, False, "m")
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
    "A": "OPTION A \u2014 ATS style",
    "B": "OPTION B \u2014 Clean levels",
    "C": "OPTION C \u2014 Phase colors",
}
CAPTIONS = {
    "A": "Blue box with light fill and a CONTRACTION tag. Gold sensitive-price line with a price "
         "tag on the right axis. Amber circles 1 and 2 on the two expansion legs, green "
         "CONFIRMED tag.",
    "B": "No fill, thin grey box. Orange sensitive-price line with a price tag on the right axis "
         "and a label above it. Only small grey circles 1 and 2 on the expansion legs.",
    "C": "Tinted background bands for the three phases plus a legend row: CONTRACTION (grey), "
         "EXPANSION (amber), TREND (red, down move). Plain outline box, white dotted sensitive "
         "line, amber dots on the expansion legs.",
}


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    codes = ["A", "B", "C"]
    panels = {c: draw(c) for c in codes}

    col_w, gutter, margin, top = 480, 22, 26, 122
    fT = font(25, True)
    fS = font(14, False)
    fC = font(18, True)
    fB = font(14, False)
    fL = font(11, True)

    caps_px = {}
    for c in codes:
        caps_px[c] = wrap_px(CAPTIONS[c], fB, col_w - 28)
    cap_lines = max(len(v) for v in caps_px.values())

    pad_chart = 10
    chart_h = panels["A"].height
    body_h = 20 + 18 + chart_h + 14 + 20 + 20 + cap_lines * 19 + 16
    W = 2 * margin + 3 * col_w + 2 * gutter
    H = top + body_h + 56
    sh = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(sh)

    d.text((margin, 30), "Master Pattern indicator (TRADE ATS video) \u2014 3 look options",
           font=fT, fill=TEXT, anchor="lm")
    d.text((margin, 60), "Preview drawing, not a TradingView screenshot. EUR/USD 15m, sample candles drawn for this "
                         "preview. Rules in all three: contraction box (lower highs +", font=fS, fill=DIM, anchor="lm")
    d.text((margin, 80), "higher lows), box centre = sensitive price level, confirmed when the two expansion legs "
                         "sweep the box low (1) and the box high (2).", font=fS, fill=DIM, anchor="lm")

    for i, c in enumerate(codes):
        x0 = margin + i * (col_w + gutter)
        y0 = top
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + body_h], radius=16, fill=COL,
                            outline=COL_LINE, width=2)
        y = y0 + 14
        d.text((x0 + 14, y + 6), TITLES[c], font=fC, fill=GOLD_TITLE, anchor="lm")
        y += 30
        d.text((x0 + 14, y + 4), "90 SAMPLE CANDLES  \u00b7  PREVIEW DRAWING", font=fL,
               fill=DIM, anchor="lm")
        y += 20
        sh.paste(panels[c], (x0 + pad_chart, y))
        y += chart_h + 12
        for line in caps_px[c]:
            d.text((x0 + 14, y + 6), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 19

    d.text((margin, H - 26), "Preview drawing only. Pick A, B or C for the look; the rules stay the same. "
                             "Not financial advice.", font=fS, fill=DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_master_pattern_options.png")
    sh.save(out)
    print("wrote", out, sh.size)
    print("box high %.2f low %.2f center %.2f | expand low bar %d | expand high bar %d | confirm bar %d | retest bar %d"
          % (BOX_H, BOX_L, CENTER, I_LO, I_HI, CONFIRM, I_RETEST))


if __name__ == "__main__":
    main()
