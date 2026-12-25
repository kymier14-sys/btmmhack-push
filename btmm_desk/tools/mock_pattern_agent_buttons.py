#!/usr/bin/env python3
"""Preview drawings of the Pattern Agent button card (v3.23, PI, no app build).

The widget is a button card, no chart: three time frame buttons (M15 default,
H1, H8), the result panel (bias chip, setup, probability, note) and one
ANALYZE button. Draws 4 states: before a scan, scanning, LONG result, NO
SETUP. Writes shots/preview_pattern_agent_v323_buttons.png. Research UI only.
Not financial advice.
"""
import os
import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")


def F(size, bold=False):
    return ImageFont.truetype(os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"), size)


PAGE = (9, 16, 28)
DARK = (12, 22, 38)
WHITE = (255, 255, 255)
INK = (22, 35, 58)
GREY = (94, 111, 133)
GREEN = (24, 150, 88)
RED = (214, 58, 63)
BLUE = (47, 127, 224)
PURPLE = (98, 82, 232)
PINK = (226, 84, 154)
CHIP_GREY = (122, 138, 160)
PANEL = (246, 249, 253)
PANEL_BORDER = (221, 230, 241)
BTN_OFF = (238, 242, 246)
BTN_OFF_BORDER = (201, 210, 222)
W, H = 760, 440  # 4x3 card at 3x (250 x 140 dp)


def chip(d, x, y, text, bg, fg=WHITE, fs=26, padx=12, h=40, anchor="l"):
    f = F(fs, True)
    tw = d.textlength(text, font=f)
    if anchor == "r":
        x0 = x - tw - 2 * padx
        d.rounded_rectangle([x0, y, x, y + h], radius=7, fill=bg)
        d.text((x0 + padx, y + h / 2), text, font=f, fill=fg, anchor="lm")
        return x0
    d.rounded_rectangle([x, y, x + tw + 2 * padx, y + h], radius=7, fill=bg)
    d.text((x + padx, y + h / 2), text, font=f, fill=fg, anchor="lm")
    return x + tw + 2 * padx


def card(state):
    img = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=30, fill=DARK)
    d.rounded_rectangle([8, 8, W - 9, H - 9], radius=24, fill=WHITE)

    # Header: logo, pair, AGENT chip, LIVE, SYNC
    d.rounded_rectangle([26, 24, 62, 60], radius=9, fill=BLUE)
    d.line([(35, 48), (45, 36), (45, 44), (53, 36)], fill=WHITE, width=4, joint="curve")
    d.text((72, 42), state.get("pair", "GBP/USD"), font=F(34, True), fill=INK, anchor="lm")
    x = 72 + d.textlength(state.get("pair", "GBP/USD"), font=F(34, True)) + 12
    chip(d, x, 25, "\u2726 AGENT", PURPLE, fs=19, padx=10, h=34)
    xr = chip(d, W - 26, 24, "\u21bb SYNC", PINK, fg=(20, 16, 24), fs=20, padx=12, h=34, anchor="r")
    chip(d, xr - 8, 24, "LIVE", GREEN, fs=20, padx=12, h=34, anchor="r")

    # Time frame buttons: M15 / H1 / H8
    tf = state.get("tf", "M15")
    bw = (W - 52 - 2 * 8) / 3.0
    for i, name in enumerate(("M15", "H1", "H8")):
        x0 = 26 + i * (bw + 8)
        on = name == tf
        d.rounded_rectangle([x0, 76, x0 + bw, 118], radius=8, fill=BLUE if on else BTN_OFF,
                            outline=(36, 104, 196) if on else BTN_OFF_BORDER, width=2)
        d.text((x0 + bw / 2, 97), name, font=F(24, True), fill=WHITE if on else INK, anchor="mm")

    # Result panel
    d.rounded_rectangle([26, 130, W - 26, H - 92], radius=14, fill=PANEL, outline=PANEL_BORDER, width=2)
    kind = state.get("kind", "ready")
    cy = 178
    if kind == "ready":
        d.text((48, cy - 16), "No scan yet", font=F(30, True), fill=INK, anchor="lm")
        d.text((48, cy + 26), "tap ANALYZE: the agent reads %s %s now" % (state.get("pair", "GBP/USD"), tf),
               font=F(22), fill=GREY, anchor="lm")
    elif kind == "scan":
        xe = chip(d, 48, cy - 19, "\u2726 READING", PURPLE, fs=23, padx=12, h=38)
        d.text((xe + 14, cy), "%s %s" % (state.get("pair", "GBP/USD"), tf), font=F(30, True), fill=INK, anchor="lm")
        d.text((48, cy + 42), "agent is reading the chart", font=F(22), fill=GREY, anchor="lm")
    else:
        bias = state["bias"]
        bg = GREEN if bias == "LONG" else (RED if bias == "SHORT" else CHIP_GREY)
        label = {"LONG": "\u25b2 LONG", "SHORT": "\u25bc SHORT", "NONE": "NO SETUP"}[bias]
        xe = chip(d, 48, cy - 19, label, bg, fs=23, padx=12, h=38)
        d.text((xe + 14, cy), state["setup"], font=F(31, True), fill=INK, anchor="lm")
        if bias != "NONE":
            col = GREEN if bias == "LONG" else RED
            d.text((W - 48, cy), "%d%%" % state["prob"], font=F(40, True), fill=col, anchor="rm")
            filled = int(round(state["prob"] / 10.0))
            bx = 48
            for i in range(10):
                d.rounded_rectangle([bx + i * 22, cy + 34, bx + i * 22 + 16, cy + 50], radius=3,
                                    fill=col if i < filled else (222, 228, 238))
            d.text((bx + 10 * 22 + 8, cy + 42), state.get("record", ""), font=F(19), fill=GREY, anchor="lm")
        else:
            d.text((48, cy + 42), "no trade \u00b7 wait", font=F(21), fill=GREY, anchor="lm")

    # Note line
    note = state.get("note", "")
    nf = F(21)
    size = 21
    while size > 13 and d.textlength(note, font=F(size)) > W - 70:
        size -= 1
        nf = F(size)
    d.text((W / 2, H - 112), note, font=nf, fill=GREY, anchor="mm")

    # Bottom panel: ANALYZE button + hint
    d.rounded_rectangle([20, H - 92, W - 20, H - 18], radius=12, fill=BTN_OFF, outline=BTN_OFF_BORDER, width=2)
    bl = state.get("btn", "\u2726 ANALYZE " + tf)
    busy = kind == "scan"
    d.rounded_rectangle([26, H - 86, 470, H - 24], radius=8, fill=(124, 152, 214) if busy else BLUE,
                        outline=(100, 128, 190) if busy else (36, 104, 196), width=2)
    d.text((248, H - 55), bl, font=F(26, True), fill=WHITE, anchor="mm")
    d.text((W - 34, H - 55), "not financial advice", font=F(19), fill=GREY, anchor="rm")
    return img


def sheet(cards, out):
    pad = 26
    cw, chh = W, H + 46
    cols, rows = 2, (len(cards) + 1) // 2
    sh = Image.new("RGB", (pad * 2 + cols * cw + (cols - 1) * pad, 84 + rows * chh + (rows - 1) * pad + pad), PAGE)
    d = ImageDraw.Draw(sh)
    d.text((pad, 42), "Pattern Agent widget v3.23 \u2014 button card, no chart (M15 / H1 / H8 + ANALYZE)",
           font=F(31, True), fill=(232, 240, 250), anchor="lm")
    for i, (im, cap) in enumerate(cards):
        r, c = divmod(i, 2)
        x = pad + c * (cw + pad)
        y = 84 + r * (chh + pad)
        sh.paste(im, (x, y))
        d.text((x + cw / 2, y + H + 24), cap, font=F(22, True), fill=(214, 224, 238), anchor="mm")
    sh.save(out)


if __name__ == "__main__":
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    cards = [
        (card(dict(pair="GBP/USD", tf="M15", kind="ready",
                   note="Asia 19:00\u201302:00 ET \u00b7 H 1.27799 \u00b7 L 1.27483 \u00b7 31.6 pips")),
         "Before a scan \u00b7 M15 selected (default)"),
        (card(dict(pair="GBP/USD", tf="M15", kind="scan", btn="\u2726 ANALYZING\u2026",
                   note="agent is reading the chart \u00b7 usually 1\u20133 s")),
         "ANALYZE tapped \u00b7 scanning now"),
        (card(dict(pair="GBP/USD", tf="H1", kind="sig", bias="LONG", setup="W \u00b7 second leg", prob=72,
                   record="probability \u00b7 record 6/9",
                   note="W second leg off 1.27695 \u00b7 TP 1.28550 (+45.5) \u00b7 SL 1.27840 (\u221225.5) \u00b7 10:13 ET")),
         "H1 selected + scanned \u00b7 LONG 72%"),
        (card(dict(pair="SP", tf="M15", kind="sig", bias="NONE", setup="no clean setup",
                   note="no clean setup \u00b7 10:14 ET")),
         "M15 result with no setup \u00b7 NONE"),
    ]
    out = os.path.join(out_dir, "preview_pattern_agent_v323_buttons.png")
    sheet(cards, out)
    print("wrote", out)
