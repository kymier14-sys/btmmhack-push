#!/usr/bin/env python3
"""Preview drawing of the v3.81 Pair Chart E8 SIM order dots: blue = order / fill,
red = stop loss, green = take profit, at their price on the right edge of the plot.
Dots only (no lines across the chart); dots that sit close together are pushed
apart a little, in price order, so each one stays visible; each dot has a thin
background ring. Drawn after the live dot.

Data: the real DOW (US30) H1 / H8 candles of the phone /api/charts snapshot
(/tmp/charts_phone.json, Dec 29 2026 23:08 UTC) and the E8 SIM levels that were
active then (two open DOW sells, one DOW fill, the bot TP fill, one DOW close).
Preview only: not a phone screenshot. Writes shots/preview_pair_chart_order_dots.png.
Not financial advice.
"""
import json
import os
import sys
import matplotlib
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf" if os.path.exists("/tmp/Roboto-Bold.ttf") else os.path.join(FD, "DejaVuSans-Bold.ttf")
RR = "/tmp/Roboto-Regular.ttf" if os.path.exists("/tmp/Roboto-Regular.ttf") else os.path.join(FD, "DejaVuSans.ttf")

Z = 2.4  # px per dp
CARD_W, CARD_H = 270.0, 290.0
PAGE = (9, 14, 24)

DARK = dict(card=(26, 21, 52), edge=(44, 37, 71), text=(241, 238, 255), dim=(167, 159, 200), grid=(44, 37, 71),
            up=(59, 130, 246), down=(244, 63, 94), last=(34, 211, 238), axis=(167, 159, 200),
            order=(96, 165, 250), sl=(239, 68, 68), tp=(34, 197, 94), chip=(45, 98, 196))
WHITE = dict(card=(255, 255, 255), edge=(221, 214, 238), text=(27, 22, 48), dim=(107, 100, 136), grid=(221, 214, 238),
             up=(37, 99, 235), down=(225, 29, 72), last=(8, 145, 178), axis=(107, 100, 136),
             order=(37, 99, 235), sl=(220, 38, 38), tp=(22, 163, 74), chip=(37, 99, 235), lite=(255, 255, 255))

# DOW H1 dots of the E8 SIM snapshot: 3 orders / fills + 1 TP fill, no SL (SL rejected by E8).
DOW_H1_DOTS = [("o", 50353.11), ("t", 50393.08), ("o", 50447.28), ("o", 50462.76)]
DOW_H8_DOTS = DOW_H1_DOTS
LIVE = 50461.04


def fnt(path, sp):
    return ImageFont.truetype(path, max(7, int(round(sp * Z * 0.96))))


def load_candles():
    try:
        d = json.load(open("/tmp/charts_phone.json"))
        x = [s for s in d["symbols"] if s.get("e8") == "DOW"][0]
        return x["h1"], x["h8"]
    except Exception:
        return None, None


def placement(items, r, gap, plotT, plotB):
    """items: [(y, col)] top first -> ys pushed apart in order, kept inside the plot."""
    ys = [y for y, _ in items]
    cols = [c for _, c in items]
    m = len(ys)
    for i in range(1, m):
        if ys[i] < ys[i - 1] + gap:
            ys[i] = ys[i - 1] + gap
    bot = plotB - r
    if ys[m - 1] > bot:
        ys[m - 1] = bot
        for i in range(m - 2, -1, -1):
            if ys[i] > ys[i + 1] - gap:
                ys[i] = ys[i + 1] - gap
    top = plotT + r
    if ys[0] < top:
        ys[0] = top
        for i in range(1, m):
            if ys[i] < ys[i - 1] + gap:
                ys[i] = ys[i - 1] + gap
    return [(y, cols[i]) for i, y in enumerate(ys)]


def draw_dots(d, dots, x, y_of, lo, hi, plotT, plotB, r, gap, T, mini=False):
    items = []
    for k, p in dots:
        if p < lo or p > hi:
            continue
        items.append((y_of(p), T["sl"] if k == "s" else (T["tp"] if k == "t" else T["order"])))
    items.sort(key=lambda t: t[0])
    ring = max(1.0, 0.9 * Z)
    for y, col in placement(items, r, gap, plotT, plotB):
        d.ellipse([x - r - ring / 2, y - r - ring / 2, x + r + ring / 2, y + r + ring / 2], fill=T["card"])
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)


def full_card(T, candles, tf, dots, label):
    W, H = int(CARD_W * Z), int(CARD_H * Z)
    img = Image.new("RGB", (W, H), T["card"])
    d = ImageDraw.Draw(img)
    X = lambda dp: int(round(dp * Z))
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=X(7), fill=T["card"], outline=T["edge"], width=2)
    d.text((X(14), X(13)), "PAIR CHART", font=fnt(RR, 7.4), fill=T["dim"], anchor="lm")
    d.text((X(14), X(25)), "US30", font=fnt(RB, 11.0), fill=T["text"], anchor="lm")
    chip = tf + " \u25be"
    fch = fnt(RB, 8.2)
    cw = d.textlength(chip, font=fch) + 8 * Z
    d.rounded_rectangle([X(72), X(25) - fch.size * 0.72, X(72) + cw, X(25) + fch.size * 0.72], radius=2.2 * Z, fill=T["chip"])
    d.text((X(72) + cw / 2, X(25)), chip, font=fch, fill=(255, 255, 255), anchor="mm")
    # chart bitmap area (252 x 216 dp) at (9, 31) dp
    bx, by, bw, bh = X(9), X(31), X(252), X(216)
    u = Z
    plotL, plotR = bx + 3 * u, bx + (252 - 3 - 42) * u
    plotT, plotB = by + 8 * u, by + (216 - 22) * u
    for gy in range(int(plotT) + X(26), int(plotB), X(32)):
        d.line([(plotL, gy), (plotR, gy)], fill=T["grid"], width=1)
    cs = candles[-120:]
    lo = min(c[3] for c in cs)
    hi = max(c[2] for c in cs)
    span = (hi - lo) * 1.10
    mid = (hi + lo) / 2
    lo2, hi2 = mid - span / 2, mid + span / 2
    kY = (plotB - plotT) / (hi2 - lo2)
    y_of = lambda v: plotB - (v - lo2) * kY
    slot = (plotR - plotL) / len(cs)
    bodyW = max(1.0, slot * 0.6)
    for i, c in enumerate(cs):
        x = plotL + (i + 0.5) * slot
        up = c[4] >= c[1]
        col = T["up"] if up else T["down"]
        d.line([(x, y_of(c[2])), (x, y_of(c[3]))], fill=col, width=max(1, int(slot * 0.25)))
        y0, y1 = sorted([y_of(c[1]), y_of(c[4])])
        d.rectangle([x - bodyW / 2, y0, x + bodyW / 2, max(y1, y0 + 1)], fill=col)
    # axis: last price, high, low
    fa = fnt(RR, 7.0)
    for v in (hi, lo):
        d.text((plotR + 2.5 * u, max(plotT, min(plotB, y_of(v)))), f"{v:,.0f}", font=fa, fill=T["axis"], anchor="lm")
    # live dot, then order dots on top (same order as the app)
    yP = max(plotT, min(plotB, y_of(LIVE)))
    rLive = max(2.2 * u, 2.4 * u)
    d.ellipse([plotR - rLive, yP - rLive, plotR + rLive, yP + rLive], fill=T["last"])
    r = max(2.0 * u, 2.2 * u)
    draw_dots(d, dots, plotR, y_of, lo2, hi2, plotT, plotB, r, 2 * r + 0.5 * u, T)
    # bottom panel strip
    d.rounded_rectangle([X(12), X(255), W - X(12), X(277)], radius=2.2 * Z, fill=(22, 18, 44) if T is DARK else (246, 244, 251),
                        outline=T["edge"], width=1)
    d.text((X(17), X(266)), "MM  BOX  MR  MP 1", font=fnt(RB, 7.2), fill=T["dim"], anchor="lm")
    d.text((X(16), X(14)), "", font=fnt(RR, 7.0), fill=T["dim"])
    d.text((W / 2, H - X(4)), label, font=fnt(RR, 7.6), fill=T["dim"], anchor="mm")
    return img


def mini_card(T, candles, tf, dots, label):
    Wd, Hd = 76.0, 96.0
    W, H = int(Wd * Z), int(Hd * Z)
    img = Image.new("RGB", (W, H), T["card"])
    d = ImageDraw.Draw(img)
    X = lambda dp: int(round(dp * Z))
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=X(6), fill=T["card"], outline=T["edge"], width=2)
    d.text((X(7), X(10)), "US30", font=fnt(RB, 8.6), fill=T["text"], anchor="lm")
    d.text((W - X(7), X(10)), "LIVE", font=fnt(RB, 6.2), fill=(22, 163, 74), anchor="rm")
    d.text((X(7), X(22)), "50461.0", font=fnt(RB, 8.0), fill=T["last"], anchor="lm")
    pad = 1.2 * Z
    bx0, by0 = X(4), X(31)
    bw, bh = W - X(8), X(46)
    plotT, plotB = by0 + pad, by0 + bh - pad
    plotL, plotR = bx0 + pad, bx0 + bw - pad
    cs = candles[-48:]
    lo = min(c[3] for c in cs)
    hi = max(c[2] for c in cs)
    span = (hi - lo) * 1.16
    mid = (hi + lo) / 2
    lo2, hi2 = mid - span / 2, mid + span / 2
    kY = (plotB - plotT) / (hi2 - lo2)
    y_of = lambda v: plotB - (v - lo2) * kY
    slot = (plotR - plotL) / len(cs)
    for i, c in enumerate(cs):
        x = plotL + (i + 0.5) * slot
        col = T["up"] if c[4] >= c[1] else T["down"]
        d.line([(x, y_of(c[2])), (x, y_of(c[3]))], fill=col, width=1)
        y0, y1 = sorted([y_of(c[1]), y_of(c[4])])
        d.rectangle([x - slot * 0.3, y0, x + slot * 0.3, max(y1, y0 + 1)], fill=col)
    yP = max(plotT, min(plotB, y_of(LIVE)))
    rLive = max(1.6 * Z, 2.2)
    d.ellipse([plotR - rLive, yP - rLive, plotR + rLive, yP + rLive], fill=T["last"])
    r = max(1.5 * Z, 2.0)
    draw_dots(d, dots, plotR, y_of, lo2, hi2, plotT, plotB, r, 2 * r + 0.5 * Z, T, mini=True)
    d.text((W / 2, H - X(5)), label, font=fnt(RR, 6.6), fill=T["dim"], anchor="mm")
    return img


def main():
    h1, h8 = load_candles()
    if not h1:
        print("missing /tmp/charts_phone.json (DOW candles); nothing drawn")
        return 1
    cards = [
        full_card(DARK, h1, "H1", DOW_H1_DOTS, "DARK theme: blue order / fill, green TP, live cyan dot"),
        full_card(WHITE, h1, "H1", DOW_H1_DOTS, "WHITE theme"),
        full_card(DARK, h8, "H8", DOW_H8_DOTS, "DARK theme: dots near each other move apart"),
    ]
    mini = mini_card(DARK, h1, "H1", DOW_H1_DOTS, "mini 1x1 dark")
    W, H = cards[0].width, cards[0].height
    mini2 = mini_card(WHITE, h1, "H1", DOW_H1_DOTS, "mini 1x1 white")
    gap = 18
    sheet = Image.new("RGB", (W * 3 + gap * 4 + mini.width * 2 + gap * 2, H + gap * 2 + 22), PAGE)
    x = gap
    for c in cards:
        sheet.paste(c, (x, gap))
        x += W + gap
    sheet.paste(mini, (x, gap + 40))
    sheet.paste(mini2, (x + mini.width + gap, gap + 40))
    dr = ImageDraw.Draw(sheet)
    dr.text((x + 4, gap + 8), "mini cards (1x1): same dots, smaller", font=ImageFont.truetype(RR, 15), fill=(200, 195, 220))
    os.makedirs(os.path.join(ROOT, "shots"), exist_ok=True)
    out = os.path.join(ROOT, "shots", "preview_pair_chart_order_dots.png")
    sheet.save(out)
    print("wrote", out, sheet.size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
