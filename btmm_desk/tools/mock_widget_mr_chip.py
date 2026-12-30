#!/usr/bin/env python3
"""Preview drawing of the v3.80 Pair Chart MR chip (Market Reversal indicator on the
Candles cards): the bottom panel chip row with the MR chip and the H1 card with the
indicator drawn by the app rule (MarketReversal, same as alerts/reversal_alerts.mjs
simulate). v3.80: the indicator draws the current setup only (newest trailing rectangle,
open or re-tested SHIFT block, SHIFT triangle, RE-TEST dot); the MR chip works like BOX
(1 tap = this card only, 2 quick taps = all Pair Chart cards).
Three cards: dark theme MR on, white theme MR on, dark theme MR off.
Preview only: not a phone screenshot. Writes shots/preview_pair_chart_mr_chip.png.
Not financial advice.
"""
import os
import sys
import matplotlib
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_market_reversal_options as R  # CANDLES, simulate, rect_trail

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf" if os.path.exists("/tmp/Roboto-Bold.ttf") else os.path.join(FD, "DejaVuSans-Bold.ttf")
RR = "/tmp/Roboto-Regular.ttf" if os.path.exists("/tmp/Roboto-Regular.ttf") else os.path.join(FD, "DejaVuSans.ttf")

Z = 3  # px per dp
W_DP, H_DP = 270.0, 290.0
PAGE = (9, 14, 24)

DARK = dict(root=(16, 12, 36), card=(26, 21, 52), edge=(44, 37, 71), text=(241, 238, 255), dim=(167, 159, 200),
            panel=(22, 18, 44), panel_edge=(44, 37, 71), off_chip=(44, 38, 70), off_txt=(241, 238, 255),
            grid=(44, 37, 71), up=(59, 130, 246), down=(244, 63, 94), last=(34, 211, 238),
            rect=(142, 134, 172), fill=(74, 57, 46), line=(245, 158, 11), brk=(229, 231, 235),
            short=(244, 63, 94), long=(59, 130, 246), retest=(242, 201, 76), step=(30, 25, 58))
WHITE = dict(root=(238, 240, 246), card=(255, 255, 255), edge=(221, 214, 238), text=(27, 22, 48), dim=(107, 100, 136),
             panel=(246, 244, 251), panel_edge=(221, 214, 238), off_chip=(236, 233, 244), off_txt=(27, 22, 48),
             grid=(221, 214, 238), up=(37, 99, 235), down=(225, 29, 72), last=(8, 145, 178),
             rect=(124, 116, 152), fill=(253, 236, 211), line=(217, 119, 6), brk=(51, 65, 85),
             short=(225, 29, 72), long=(37, 99, 235), retest=(180, 83, 9), step=(238, 235, 246))

BLUE = (47, 127, 224)
GREEN = (22, 163, 74)
VIOLET = (124, 92, 255)
PINK = (226, 84, 154)


def fnt(path, sp):
    return ImageFont.truetype(path, max(7, int(round(sp * Z * 0.96))))


def tw(d, text, f):
    return d.textlength(text, font=f)


def dash_rect(d, box, col, width, dash=6, gap=5):
    x0, y0, x1, y1 = box
    for (ax, ay, bx, by) in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)):
        dash_line(d, ax, ay, bx, by, col, width, dash, gap)


def dash_line(d, ax, ay, bx, by, col, width, dash=6, gap=5):
    ln = ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5
    if ln <= 0:
        return
    ux, uy = (bx - ax) / ln, (by - ay) / ln
    pos = 0.0
    while pos < ln:
        e = min(ln, pos + dash)
        d.line([(ax + ux * pos, ay + uy * pos), (ax + ux * e, ay + uy * e)], fill=col, width=width)
        pos += dash + gap


def chip(d, x, ymid, text, f, bg, fg, padx=5.2, h=None):
    w = tw(d, text, f) + 2 * padx * Z
    hh = h if h else f.size * 1.20 + 2 * 3.4 * Z
    d.rounded_rectangle([x, ymid - hh / 2, x + w, ymid + hh / 2], radius=2.2 * Z, fill=bg)
    d.text((x + w / 2, ymid), text, font=f, fill=fg, anchor="mm")
    return w


def card(theme, mr_on):
    T = theme
    W, H = int(W_DP * Z), int(H_DP * Z)
    img = Image.new("RGB", (W, H), T["root"])
    d = ImageDraw.Draw(img)
    X = lambda dp: int(round(dp * Z))
    d.rounded_rectangle([X(4), X(4), W - 1 - X(4), H - 1 - X(4)], radius=X(7), fill=T["card"], outline=T["edge"], width=2)
    # header
    f_title = fnt(RB, 11.0)
    f_chip = fnt(RB, 8.2)
    f_date = fnt(RR, 7.6)
    f_small = fnt(RR, 7.4)
    d.text((X(14), X(19)), "PAIR CHART", font=f_small, fill=T["dim"], anchor="lm")
    d.text((X(14), X(29)), "GBPUSD", font=f_title, fill=T["text"], anchor="lm")
    x = X(74)
    x += chip(d, x, X(25), "DARK" if T is DARK else "WHITE", f_chip, T["off_chip"], T["off_txt"]) + X(3)
    d.text((x + X(2), X(25)), "Dec 24 \u00b7 11:00 ET", font=f_date, fill=T["dim"], anchor="lm")
    live = "LIVE"
    lw = tw(d, live, f_chip) + 2 * 4.0 * Z
    d.rounded_rectangle([W - X(14) - lw, X(25) - f_chip.size * 0.72, W - X(14), X(25) + f_chip.size * 0.72],
                        radius=2.2 * Z, fill=GREEN)
    d.text((W - X(14) - lw / 2, X(25)), live, font=f_chip, fill=(255, 255, 255), anchor="mm")

    # chart area
    px0, px1 = X(13), W - X(13)
    py0, py1 = X(42), X(240)
    d.rectangle([px0, py0, px1, py1], fill=T["card"])
    for gy in range(py0 + X(30), py1, X(40)):
        dash_line(d, px0, gy, px1, gy, T["grid"], 1, 3, 6)

    cand = R.CAND
    n = len(cand)
    hi = max(c["h"] for c in cand)
    lo = min(c["l"] for c in cand)
    span = (hi - lo) * 1.12
    mid = (hi + lo) / 2
    hi2, lo2 = mid + span / 2, mid - span / 2
    plotL, plotR = px0 + X(3), px1 - X(30)
    slot = (plotR - plotL) / n
    XC = lambda i: plotL + (i + 0.5) * slot
    Y = lambda v: py1 - (v - lo2) / (hi2 - lo2) * (py1 - py0)
    sim = R.simulate(cand)
    trail = R.rect_trail(sim["rects"])
    lb = sim["blocks"][-1] if sim["blocks"] else None
    lb_live = lb is not None and lb.get("end", "") in ("", "retest")  # v3.80: open or re-tested block only
    lr = trail[-1] if trail else None
    show_rect = mr_on and lr is not None and (lb is None or lr["to"] > lb["from"])

    if show_rect:
        # 1. the trailing rectangle that follows price: the newest run only (v3.80)
        r = lr
        x0, x1 = XC(r["from"]) - slot * 0.5, XC(r["to"]) + slot * 0.5
        y0, y1 = Y(r["hi"]), Y(r["lo"])
        if y1 - y0 < 1.4 * Z:
            m = (y0 + y1) / 2
            y0, y1 = m - 0.7 * Z, m + 0.7 * Z
        dash_rect(d, (x0, y0, x1, y1), T["rect"], max(1, int(round(0.9 * Z))), dash=2.4 * Z, gap=2.0 * Z)

    # 2. candles
    bw = max(2.0, slot * 0.62)
    for i, c in enumerate(cand):
        col = T["up"] if c["c"] >= c["o"] else T["down"]
        cx = XC(i)
        d.line([(cx, Y(c["h"])), (cx, Y(c["l"]))], fill=col, width=max(1, int(round(slot * 0.16))))
        top, bot = Y(max(c["o"], c["c"])), Y(min(c["o"], c["c"]))
        d.rectangle([cx - bw / 2, top, cx + bw / 2, max(top + 1, bot)], fill=col)

    if mr_on and lb_live:
        # 3. the SHIFT block (open or re-tested only): amber fill and outline, dashed break close (v3.80)
        b = lb
        x0, x1 = XC(b["from"]) - slot * 0.5, XC(b["to"]) + slot * 0.5
        y0, y1 = Y(b["hi"]), Y(b["lo"])
        if y1 - y0 < 1.8 * Z:
            m = (y0 + y1) / 2
            y0, y1 = m - 0.9 * Z, m + 0.9 * Z
        d.rectangle([x0, y0, x1, y1], fill=T["fill"])
        d.rectangle([x0, y0, x1, y1], outline=T["line"], width=max(1, int(round(1.1 * Z))))
        yb = Y(b["breakClose"]) if "breakClose" in b else Y(cand[b["from"]]["c"])
        dash_line(d, x0, yb, x1, yb, T["brk"], max(1, int(round(0.9 * Z))), dash=2.8 * Z, gap=2.2 * Z)
        # 4. markers: SHIFT triangle at the shift candle, RE-TEST dot at the re-test close
        s = 3.0 * Z
        c = cand[b["from"]]
        cx = XC(b["from"])
        if b["dir"] == "SHORT":
            tip = Y(c["h"]) - 1.6 * Z
            d.polygon([(cx, tip), (cx - s, tip - 2 * s), (cx + s, tip - 2 * s)], fill=T["short"])
        else:
            tip = Y(c["l"]) + 1.6 * Z
            d.polygon([(cx, tip), (cx - s, tip + 2 * s), (cx + s, tip + 2 * s)], fill=T["long"])
        if b.get("end") == "retest" and b.get("retestBar", -1) >= 0:
            i = b["retestBar"]
            r = 2.4 * Z
            cx2, cy = XC(i), Y(cand[i]["c"])
            d.ellipse([cx2 - r, cy - r, cx2 + r, cy + r], fill=T["retest"])
    # live dot on the right edge
    ly = Y(cand[-1]["c"])
    r = 2.2 * Z
    d.ellipse([plotR - 2 * r, ly - r, plotR, ly + r], fill=T["last"])

    # price labels on the right (last high / low area, simple)
    f_ax = fnt(RB, 7.2)
    d.text((plotR + X(2), Y(hi)), "H " + f"{hi:.5f}", font=f_ax, fill=(245, 158, 11) if T is DARK else (180, 83, 9), anchor="lm")
    d.text((plotR + X(2), Y(lo)), "L " + f"{lo:.5f}", font=f_ax, fill=(245, 158, 11) if T is DARK else (180, 83, 9), anchor="lm")

    # footer + bottom panel
    d.text((X(14), X(250)), "Last week box \u00b7 H 1.27050 \u00b7 L 1.26582 \u00b7 46.8 pips", font=f_small, fill=T["dim"], anchor="lm")
    py = X(270)
    d.rounded_rectangle([X(10), py - X(11), W - X(10), py + X(11)], radius=X(6), fill=T["panel"], outline=T["panel_edge"], width=1)
    f_bt = fnt(RB, 8.6)
    f_c = fnt(RB, 8.2)
    ttext = "Candles \u25be"
    tch = chip(d, X(14), py, ttext, f_bt, BLUE, (255, 255, 255), padx=6.6, h=f_bt.size * 1.20 + 2 * 4.0 * Z)
    # right group: zoom pill, MP, MP 1, MR, BOX, MM
    right = []
    for text, bg, fg in (("MP", T["off_chip"], T["off_txt"]), ("MP 1", T["off_chip"], T["off_txt"]),
                         ("MR", BLUE if mr_on else T["off_chip"], (255, 255, 255) if mr_on else T["off_txt"]),
                         ("BOX", BLUE, (255, 255, 255)), ("MM", VIOLET, (255, 255, 255))):
        right.append((text, bg, fg))
    widths = [tw(d, t, f_c) + 2 * 5.2 * Z for t, _, _ in right]
    zp_w = 2 * (18 * Z * 0.72) + 2 * Z
    total = zp_w + sum(widths) + 2 * Z * (len(right) - 1) + 2 * 2.2 * Z
    rx = W - X(14) - total
    # zoom pill
    d.rounded_rectangle([rx, py - 9 * Z, rx + zp_w, py + 9 * Z], radius=4 * Z, fill=(10, 9, 20))
    f_z = fnt(RB, 11.0)
    d.text((rx + zp_w * 0.27, py), "+", font=f_z, fill=(241, 238, 255), anchor="mm")
    d.text((rx + zp_w * 0.73, py), "\u2212", font=f_z, fill=(241, 238, 255), anchor="mm")
    rx += zp_w + 2.2 * Z
    for (text, bg, fg), w in zip(right, widths):
        chip(d, rx, py, text, f_c, bg, fg, padx=5.2)
        rx += w + 2 * Z
    return img


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    cards = [("DARK theme \u00b7 MR on", card(DARK, True)),
             ("WHITE theme \u00b7 MR on", card(WHITE, True)),
             ("DARK theme \u00b7 MR off", card(DARK, False))]
    margin, gutter, top = 30, 26, 92
    ch = cards[0][1].height
    W = 2 * margin + 3 * cards[0][1].width + 2 * gutter
    H = top + 40 + ch + 124
    sh = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(sh)
    fT = ImageFont.truetype(RB, 27)
    fS = ImageFont.truetype(RR, 15)
    fL = ImageFont.truetype(RB, 15)
    d.text((margin, 32), "v3.80 \u2014 MR chip like BOX, current setup only (preview drawing, not a phone screenshot)",
           font=fT, fill=(232, 240, 250), anchor="lm")
    d.text((margin, 62), "Full Pair Chart card 270\u00d7290 dp. MR chip in the bottom panel, right of MP 1: blue = on, grey = off. 1 tap = this card only; "
                         "2 quick taps = all Pair Chart cards (like BOX). Mini cards follow the all-cards choice.", font=fS, fill=(150, 166, 188), anchor="lm")
    for i, (lab, img) in enumerate(cards):
        x0 = margin + i * (img.width + gutter)
        d.text((x0, top - 8), lab, font=fL, fill=(255, 226, 140), anchor="lm")
        sh.paste(img, (x0, top + 14))
    fB = ImageFont.truetype(RR, 14)
    lines = [
        "Indicator rule = the Market Reversal alerts / widget rule on the closed candles of the card (H1 / M15 / H8 / M1 Candles cards). v3.80: current setup only.",
        "  grey dashed rectangle = the trailing support / resistance rectangle that follows price (newest run, newer than the last shift)   \u00b7   amber block = the open or",
        "  re-tested SHIFT block, dashed line = break close   \u00b7   red triangle above the candle = SHIFT SHORT   \u00b7   blue triangle below the candle = SHIFT LONG",
        "  \u00b7   yellow dot = RE-TEST. Old runs and old blocks (failed, expired or replaced by a newer shift) are not drawn.",
        "MR chip shows on the Candles cards only (Renko / Range / P&F hide the chip). Preview drawing only; the app UI was not viewed on a phone. Not financial advice.",
    ]
    y = top + 14 + ch + 22
    for ln in lines:
        d.text((margin, y), ln, font=fB, fill=(214, 226, 240), anchor="lm")
        y += 20
    out = os.path.join(out_dir, "preview_pair_chart_mr_chip.png")
    sh.save(out)
    print("wrote", out, sh.size)


if __name__ == "__main__":
    main()
