#!/usr/bin/env python3
"""Preview drawings of the Pattern Agent table card (v3.24, PIL, no app build).

The widget follows the ADR tracker Market Maker table look: dark table, gold
header cells (SYMBOL, TF, BIAS, PROB, RECORD), blue SYMBOL cell, coloured value
cells (green LONG / LIVE, red SHORT / ERROR, grey NO SETUP, blue TF / PROB,
bright blue PROB 70 %+ / READING / ANALYZE), gold NOTE label with the note
cell, time frame cells M15 (default) / H1 / H8 and one ANALYZE button. Draws 4
states at the phone's widget size (343 x 360 dp, 2 px per dp, scale 1.24):
before a scan, scanning, H1 LONG 72 %, SP M15 NO SETUP. Writes
shots/preview_pattern_agent_v324_table.png. Drawing only, not a phone
screenshot. Research UI, no orders. Not financial advice.
"""
import os
import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")


def F(size, bold=False):
    return ImageFont.truetype(os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"), max(6, int(round(size))))


# Palette = res/drawable/pattern_cell_*.xml and res/values/pattern_styles.xml.
PAGE = (9, 16, 28)
TABLE = (22, 32, 44)       # #16202C
BORDER = (38, 58, 89)      # #263A59
GOLD = (207, 169, 60)      # #CFA93C
HEAD_INK = (18, 22, 29)    # #12161D
SYM = (46, 123, 214)       # #2E7BD6
GREEN = (46, 158, 68)      # #2E9E44
GREEN_DIM = (39, 126, 58)  # #277E3A
RED = (192, 57, 43)        # #C0392B
BLUE = (63, 111, 159)      # #3F6F9F
HOT = (30, 134, 224)       # #1E86E0
GREY = (61, 75, 92)        # #3D4B5C
WHITE = (255, 255, 255)
CELL_TXT = (242, 246, 251)
SOFT = (220, 229, 240)
MUTED = (180, 194, 212)
ERR_TXT = (255, 180, 191)
NOTE_TXT = (237, 243, 250)
HINT = (143, 163, 188)

Z = 2.0          # px per dp
SC = 1.24        # scaleFor(343, 360)
W_DP, H_DP = 343, 360
W, H = int(W_DP * Z), int(H_DP * Z)


def P(v):
    """Scaled dp / sp value in px (provider: base * sc * density, density 3 = 1 dp = 3 px -> here Z px per dp)."""
    return v * SC * Z


def text_c(d, x, y, s, font, fill):
    d.text((x, y), s, font=font, fill=fill, anchor="mm")


def text_l(d, x, y, s, font, fill):
    d.text((x, y), s, font=font, fill=fill, anchor="lm")


def text_r(d, x, y, s, font, fill):
    d.text((x, y), s, font=font, fill=fill, anchor="rm")


def cell(d, x0, y0, x1, y1, bg, r=3):
    d.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=bg)


def wrap2(d, s, font, maxw):
    """Split s into at most 2 lines that fit maxw (word wrap)."""
    words = s.split(" ")
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:2]


def card(state):
    img = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(img, "RGBA")
    pad = int(round(P(3)))
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=int(round(16 * Z)), fill=TABLE, outline=BORDER, width=2)
    x0, y0, x1, y1 = pad, pad, W - pad, H - pad
    cpad = int(round(P(1)))
    x0 += cpad
    y0 += cpad
    x1 -= cpad
    y1 -= cpad
    gap = 3

    # ---- Strip: logo plate, PATTERN AGENT, LIVE cell, SYNC cell
    f_title = F(P(12), True)
    f_chip = F(P(8.2), True)
    ch_h = int(round(P(8.2) * 1.28 + 2 * P(2.6)))
    logo = int(round(17 * Z))
    sy = y0
    d.rounded_rectangle([x0 + 2, sy, x0 + 2 + logo, sy + logo], radius=int(round(4 * Z)), fill=WHITE)
    # small company logo sketch: orange upper and blue lower zigzag
    lw = max(2, logo // 10)
    d.line([(x0 + 2 + logo * 0.28, sy + logo * 0.42), (x0 + 2 + logo * 0.52, sy + logo * 0.14),
            (x0 + 2 + logo * 0.58, sy + logo * 0.36), (x0 + 2 + logo * 0.80, sy + logo * 0.12)], fill=(241, 90, 36), width=lw, joint="curve")
    d.line([(x0 + 2 + logo * 0.22, sy + logo * 0.88), (x0 + 2 + logo * 0.48, sy + logo * 0.52),
            (x0 + 2 + logo * 0.58, sy + logo * 0.80), (x0 + 2 + logo * 0.80, sy + logo * 0.50)], fill=(43, 169, 224), width=lw, joint="curve")
    strip_mid = sy + max(logo, ch_h) // 2
    text_l(d, x0 + 2 + logo + P(4), strip_mid, "PATTERN AGENT", f_title, CELL_TXT)
    sync_txt = "\u21bb SYNC"
    live_txt = state.get("live", "LIVE")
    sw = d.textlength(sync_txt, font=f_chip) + 2 * P(5)
    lw_ = max(P(7.8) * 1.5, d.textlength(live_txt, font=f_chip) + 2 * P(5))
    sx1 = x1 - 2
    sx0 = sx1 - sw
    live_bg = GREEN if live_txt == "LIVE" else (RED if live_txt == "ERROR" else GREY)
    d.rounded_rectangle([sx0, strip_mid - ch_h / 2, sx1, strip_mid + ch_h / 2], radius=3, fill=BLUE)
    text_c(d, (sx0 + sx1) / 2, strip_mid, sync_txt, f_chip, WHITE)
    lx1 = sx0 - gap
    lx0 = lx1 - lw_
    d.rounded_rectangle([lx0, strip_mid - ch_h / 2, lx1, strip_mid + ch_h / 2], radius=3, fill=live_bg)
    text_c(d, (lx0 + lx1) / 2, strip_mid, live_txt, f_chip, WHITE if live_txt != "STALE" and live_txt != "NO DATA" else SOFT)
    strip_bottom = sy + max(logo, ch_h) + int(round(P(3)))

    # ---- Bottom: ANALYZE row + hint
    f_hint = F(P(7))
    hint_h = int(round(P(7) * 1.25))
    f_btn = F(P(11.5), True)
    btn_h = int(round(P(11.5) * 1.25 + 2 * P(3.8)))
    hint_y = y1 - hint_h
    btn_y0 = hint_y - int(round(P(2.4))) - btn_h
    btn_y1 = btn_y0 + btn_h
    text_c(d, (x0 + x1) / 2, hint_y + hint_h / 2, "not financial advice", f_hint, HINT)
    tf = state.get("tf", "M15")
    weights = [("M15", 0.6), ("H1", 0.6), ("H8", 0.6)]
    an_w = 2.7
    tot = 1.8 + an_w
    f_tfbtn = F(P(11), True)
    cx = x0
    usable = (x1 - x0) - 3 * gap
    for name, wgt in weights:
        cw = usable * wgt / tot
        on = name == tf
        d.rounded_rectangle([cx, btn_y0, cx + cw, btn_y1], radius=3, fill=SYM if on else GREY)
        text_c(d, cx + cw / 2, (btn_y0 + btn_y1) / 2, name, f_tfbtn, WHITE if on else SOFT)
        cx += cw + gap
    a_w = usable * an_w / tot
    busy = state.get("kind", "ready") == "scan"
    d.rounded_rectangle([cx, btn_y0, cx + a_w, btn_y1], radius=3, fill=GREY if busy else HOT)
    text_c(d, cx + a_w / 2, (btn_y0 + btn_y1) / 2, state.get("btn", "\u2726 ANALYZE " + tf), f_btn, SOFT if busy else WHITE)

    # ---- Table: gold header, data row, NOTE row (weights 0.62 / 1.25 / 0.85)
    ty0 = strip_bottom
    ty1 = btn_y0 - gap
    avail = (ty1 - ty0) - 2 * gap
    wsum = 0.52 + 1.2 + 0.98
    h_head = avail * 0.52 / wsum
    h_data = avail * 1.2 / wsum
    h_note = avail - h_head - h_data
    cols = [("SYMBOL", 1.3), ("TF", 0.72), ("BIAS", 1.45), ("PROB", 0.85), ("RECORD", 0.95)]
    ctot = sum(c[1] for c in cols)
    usable = (x1 - x0) - 4 * gap
    xs = [x0]
    for name, wgt in cols:
        xs.append(xs[-1] + usable * wgt / ctot + gap)
    centers = [((xs[i]), (xs[i + 1] - gap)) for i in range(5)]
    # header
    f_head = F(P(8.2), True)
    hy0, hy1 = ty0, ty0 + h_head
    for i, (name, wgt) in enumerate(cols):
        a, b = centers[i]
        d.rounded_rectangle([a, hy0, b, hy1], radius=3, fill=GOLD)
        text_c(d, (a + b) / 2, (hy0 + hy1) / 2, name, f_head, HEAD_INK)
    # data row
    dy0, dy1 = hy1 + gap, hy1 + gap + h_data
    kind = state.get("kind", "ready")
    bias = state.get("bias")
    f_sym = F(P(12.5), True)
    f_tf = F(P(11.5), True)
    f_bias = F(P(11), True)
    f_prob = F(P(13.5), True)
    f_rec = F(P(11), True)
    a, b = centers[0]
    d.rounded_rectangle([a, dy0, b, dy1], radius=3, fill=SYM)
    text_l(d, a + P(4), (dy0 + dy1) / 2, state.get("pair", "GBP/USD"), f_sym, WHITE)
    a, b = centers[1]
    d.rounded_rectangle([a, dy0, b, dy1], radius=3, fill=BLUE)
    text_c(d, (a + b) / 2, (dy0 + dy1) / 2, tf, f_tf, WHITE)
    a, b = centers[2]
    a3, b3 = centers[3]
    a4, b4 = centers[4]
    if kind == "ready":
        bias_bg, bias_txt, bias_tfg = GREY, "NO SCAN", SOFT
        prob, prob_bg, prob_tfg, rec, rec_tfg = "-", GREY, MUTED, "-", MUTED
        note = "tap ANALYZE: the agent reads %s %s now" % (state.get("pair", "GBP/USD"), tf)
    elif kind == "scan":
        bias_bg, bias_txt, bias_tfg = HOT, "\u2726 READING", WHITE
        prob, prob_bg, prob_tfg, rec, rec_tfg = "-", GREY, MUTED, "-", MUTED
        note = "agent is reading the chart \u00b7 usually 1\u20133 s"
    else:
        if bias == "LONG":
            bias_bg, bias_txt, bias_tfg = GREEN, "\u25b2 LONG", WHITE
        elif bias == "SHORT":
            bias_bg, bias_txt, bias_tfg = RED, "\u25bc SHORT", WHITE
        else:
            bias_bg, bias_txt, bias_tfg = GREY, "NO SETUP", SOFT
        if bias in ("LONG", "SHORT"):
            prob = "%d%%" % state["prob"]
            prob_bg, prob_tfg = (HOT if state["prob"] >= 70 else BLUE), WHITE
            rec = state.get("record", "-")
            rec_tfg = WHITE if rec != "-" else MUTED
        else:
            prob, prob_bg, prob_tfg, rec, rec_tfg = "-", GREY, MUTED, "-", MUTED
        note = state.get("note", "")
    d.rounded_rectangle([a, dy0, b, dy1], radius=3, fill=bias_bg)
    text_c(d, (a + b) / 2, (dy0 + dy1) / 2, bias_txt, f_bias, bias_tfg)
    d.rounded_rectangle([a3, dy0, b3, dy1], radius=3, fill=prob_bg)
    text_c(d, (a3 + b3) / 2, (dy0 + dy1) / 2, prob, f_prob, prob_tfg)
    d.rounded_rectangle([a4, dy0, b4, dy1], radius=3, fill=GREY)
    text_c(d, (a4 + b4) / 2, (dy0 + dy1) / 2, rec, f_rec, rec_tfg)
    # NOTE row: gold label cell + grey note cell, up to 2 lines
    ny0 = dy1 + gap
    ny1 = ty1
    lab_w = d.textlength("NOTE", font=f_head) + 2 * P(4)
    d.rounded_rectangle([x0, ny0, x0 + lab_w, ny1], radius=3, fill=GOLD)
    text_c(d, x0 + lab_w / 2, (ny0 + ny1) / 2, "NOTE", f_head, HEAD_INK)
    nx0 = x0 + lab_w + gap
    d.rounded_rectangle([nx0, ny0, x1, ny1], radius=3, fill=GREY)
    maxw = (x1 - nx0) - 2 * P(4)
    # provider: innerW = wDp - 44 * sc dp
    base = P(9.2)
    size = base
    while True:
        nf = F(size)
        lines = wrap2(d, note, nf, maxw)
        widest = max(d.textlength(l, font=nf) for l in lines) if lines else 0
        fits = widest <= maxw and len(lines) * size * 1.25 <= (ny1 - ny0) - 2 * P(2.4) and len(lines) <= 2
        if fits or size <= P(5.0):
            break
        size *= 0.94
    lh = size * 1.24
    total = lh * len(lines)
    ly = (ny0 + ny1) / 2 - total / 2 + lh / 2
    for l in lines:
        text_l(d, nx0 + P(4), ly, l, nf, NOTE_TXT)
        ly += lh
    return img


def sheet(cards, out):
    pad = 26
    cw, chh = W, H + 46
    cols, rows = 2, (len(cards) + 1) // 2
    sh = Image.new("RGB", (pad * 2 + cols * cw + (cols - 1) * pad, 84 + rows * chh + (rows - 1) * pad + pad), PAGE)
    d = ImageDraw.Draw(sh)
    d.text((pad, 42), "Pattern Agent widget v3.24 \u2014 Market Maker table style (drawing, not a phone screenshot)",
           font=F(28, True), fill=(232, 240, 250), anchor="lm")
    for i, (im, cap) in enumerate(cards):
        r, c = divmod(i, 2)
        x = pad + c * (cw + pad)
        y = 84 + r * (chh + pad)
        sh.paste(im, (x, y))
        d.text((x + cw / 2, y + H + 24), cap, font=F(20, True), fill=(214, 224, 238), anchor="mm")
    sh.save(out)


if __name__ == "__main__":
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    cards = [
        (card(dict(pair="GBP/USD", tf="M15", kind="ready")), "Before a scan \u00b7 M15 selected (default)"),
        (card(dict(pair="GBP/USD", tf="M15", kind="scan", btn="\u2726 ANALYZING\u2026")), "ANALYZE tapped \u00b7 scanning now"),
        (card(dict(pair="GBP/USD", tf="H1", kind="sig", bias="LONG", prob=72, record="6/9",
                   note="W \u00b7 second leg off 1.27695 \u00b7 TP 1.28550 (+45.5) \u00b7 SL 1.27840 (\u221225.5) \u00b7 10:13 ET")),
         "H1 selected + scanned \u00b7 LONG 72 %"),
        (card(dict(pair="SP", tf="M15", kind="sig", bias="NONE", note="no clean setup \u00b7 10:14 ET")),
         "M15 result with no setup \u00b7 NO SETUP"),
    ]
    out = os.path.join(out_dir, "preview_pattern_agent_v324_table.png")
    sheet(cards, out)
    print("wrote", out)
