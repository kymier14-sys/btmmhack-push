#!/usr/bin/env python3
"""Preview drawings: bigger chip buttons in the chart cards and Pattern Agent card.

User request (2026-12-25): "the chip buttons in the widgets needs to be bigger"
with 3 pictures: Pattern Agent bottom row (M15 cut to "M..."), chart bottom
panel "Candles" chip, chart top chips (M15, LIVE, SYNC). Rule from the user:
show a picture with 3 options first, pick one, then change the app.

This tool draws the current look (NOW) and three size options (A, B, C) at
the card sizes the phone logs show: Pair Chart 252 x 233 dp (scale 0.80) and
Pattern Agent 343 x 360 dp (scale 1.24). Fonts: Roboto Bold / Regular (the
app font) with a system font scale of 1.5, the value that makes "M15" cut
in the current Pattern Agent card (the phone font size is set large).
Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_widget_chips_options.png. Not financial advice.
"""
import os
import random
import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"
DB = os.path.join(FD, "DejaVuSans-Bold.ttf")
DR = os.path.join(FD, "DejaVuSans.ttf")

Z = 1.5          # px per dp on the sheet
FS = 1.5         # system font scale (seen in the user's pictures)
FS_CHK = 1.55    # fit check with a small safety margin

PAGE = (9, 16, 28)
COL = (15, 24, 39)
COL_LINE = (34, 52, 78)
TEXT = (232, 240, 250)
DIM = (150, 166, 188)
GOLD = (207, 169, 60)
WHITE = (255, 255, 255)
CARD_BG = (24, 35, 47)
CARD_EDGE = (14, 22, 32)
WHITE_CARD = (255, 255, 255)
WHITE_EDGE = (201, 210, 222)
TITLE = (22, 35, 58)
DATE_C = (107, 122, 144)
BLUE = (47, 127, 224)
PINK = (226, 84, 154)
PANEL_BG = (238, 242, 246)
PANEL_EDGE = (217, 226, 236)
STEP_EDGE = (206, 216, 228)
UNIT_C = (94, 111, 133)
FOOT_C = (94, 111, 133)
PAT_BG = (22, 32, 44)
PAT_EDGE = (38, 58, 89)
PAT_GREY = (61, 75, 92)
PAT_SYM = (46, 123, 214)
PAT_HOT = (30, 134, 224)
PAT_SOFT = (220, 229, 240)
PAT_HEAD = (18, 22, 29)
PAT_NOTE = (237, 243, 250)
PAT_HINT = (143, 163, 188)

PAT_SC = max(0.6, min(2.4, min(343 / 270.0, 360 / 290.0)))   # 1.24
CHART_SC = max(0.6, min(2.4, min(252 / 270.0, 233 / 290.0)))  # 0.803

SYMS = set("\u2726\u25be\u21bb\u25c0\u25b6")


# ---------------------------------------------------------------- text helpers
def runs(text):
    """Split text into (segment, is_symbol) runs; symbols use DejaVu."""
    out, cur = [], ""
    for ch in text:
        if ch in SYMS:
            if cur:
                out.append((cur, False))
                cur = ""
            out.append((ch, True))
        else:
            cur += ch
    if cur:
        out.append((cur, False))
    return out


def font_for(sp_dp, bold, sym):
    px = max(5, int(round(sp_dp * Z)))
    if sym:
        return ImageFont.truetype(DB if bold else DR, max(5, int(round(px * 0.9))))
    if os.path.exists(RB):
        return ImageFont.truetype(RB if bold else RR, px)
    return ImageFont.truetype(DB if bold else DR, px)


def text_w(text, sp_dp, bold=True):
    return sum(font_for(sp_dp, bold, sym).getlength(seg) for seg, sym in runs(text))


def draw_text(d, x, ymid, text, sp_dp, fill, bold=True, anchor="l"):
    w = text_w(text, sp_dp, bold)
    x0 = x - w / 2 if anchor == "m" else (x - w if anchor == "r" else x)
    for seg, sym in runs(text):
        f = font_for(sp_dp, bold, sym)
        d.text((x0, ymid), seg, font=f, fill=fill, anchor="lm")
        x0 += f.getlength(seg)
    return w


def fit_text(text, sp_dp, maxw, bold=True):
    if text_w(text, sp_dp, bold) <= maxw:
        return text
    t = text
    while len(t) > 1 and text_w(t + "\u2026", sp_dp, bold) > maxw:
        t = t[:-1]
    return t + "\u2026"


def wrap(text, fnt, maxw):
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


# ------------------------------------------------------------------- options
# All sp / dp values are base values at scale 1 (the provider multiplies by sc).
# minw values are static dp like the XML android:minWidth.
CHART = {
    "now": dict(two_rows=False, title=12.5, logo=16.0,
                tf=7.8, tf_px=5.4, tf_py=2.2, tf_ml=2.0, date=8.0, date_pl=3.0,
                st=7.2, st_minw=34.0, st_px=4.0, st_py=1.0,
                sy=7.2, sy_px=5.0, sy_py=2.0, sy_ml=3.0,
                type=7.8, type_px=5.4, type_py=2.6, panel_minh=20.0, panel_px=3.0, panel_py=1.5,
                arrow=7.0, arrow_minw=13.0, arrow_px=3.0, arrow_py=1.8,
                size=8.4, size_minw=20.0, unit=7.2, unit_pl=3.0),
    "A": dict(two_rows=False, title=11.5, logo=16.0,
              tf=8.2, tf_px=5.8, tf_py=3.9, tf_ml=1.6, date=7.8, date_pl=2.4,
              st=7.6, st_minw=32.0, st_px=4.6, st_py=2.6,
              sy=7.6, sy_px=5.8, sy_py=3.6, sy_ml=2.4,
              type=8.6, type_px=7.0, type_py=4.4, panel_minh=26.0, panel_px=3.0, panel_py=1.5,
              arrow=8.0, arrow_minw=16.0, arrow_px=3.6, arrow_py=3.0,
              size=9.4, size_minw=22.0, unit=8.0, unit_pl=3.0),
    "B": dict(two_rows=True, title=13.5, logo=16.0, row2_mt=2.0,
              tf=11.0, tf_px=8.0, tf_py=3.4, tf_ml=0.0, date=9.6, date_pl=3.0,
              st=10.0, st_minw=44.0, st_px=6.0, st_py=3.0,
              sy=10.0, sy_px=6.5, sy_py=3.0, sy_ml=2.4,
              type=11.0, type_px=8.6, type_py=4.2, panel_minh=31.0, panel_px=3.0, panel_py=1.8,
              arrow=9.8, arrow_minw=20.0, arrow_px=4.4, arrow_py=3.0,
              size=11.2, size_minw=26.0, unit=9.6, unit_pl=3.0),
    "C": dict(two_rows=True, title=14.5, logo=16.0, row2_mt=2.4,
              tf=12.8, tf_px=9.0, tf_py=4.0, tf_ml=0.0, date=10.6, date_pl=3.0,
              st=11.5, st_minw=50.0, st_px=7.0, st_py=3.4,
              sy=11.5, sy_px=7.0, sy_py=3.4, sy_ml=2.4,
              type=12.8, type_px=9.4, type_py=4.8, panel_minh=36.0, panel_px=3.0, panel_py=2.0,
              arrow=11.0, arrow_minw=23.0, arrow_px=5.0, arrow_py=3.4,
              size=12.8, size_minw=29.0, unit=10.6, unit_pl=3.0),
}

PATTERN = {
    "now": dict(tf=11.0, px=1.67, py=3.8, an=11.5, an_px=5.0, an_py=3.8,
                w_m15=0.60, w_h1=0.60, w_h8=0.60, w_an=2.70),
    "A": dict(tf=11.5, px=1.9, py=6.2, an=12.0, an_px=5.2, an_py=6.2,
              w_m15=0.78, w_h1=0.52, w_h8=0.52, w_an=2.88),
    "B": dict(tf=12.0, px=2.0, py=7.4, an=12.5, an_px=5.5, an_py=7.4,
              w_m15=0.84, w_h1=0.55, w_h8=0.55, w_an=2.95),
    "C": dict(tf=12.5, px=2.0, py=8.8, an=12.5, an_px=5.4, an_py=8.8,
              w_m15=0.92, w_h1=0.62, w_h8=0.62, w_an=3.30),
}

CAPTIONS = {
    "now": ("NOW \u2014 as on the phone",
            "Pair Chart: TF 7.8sp, LIVE/SYNC 7.2sp, Candles 7.8sp, thin chips on a 252 dp card. "
            "Pattern Agent: TF 11sp, ANALYZE 11.5sp; the M15 cell is too narrow, so it shows \u201cM\u2026\u201d."),
    "A": ("OPTION A \u2014 Medium (+ ~25 %)",
          "Taller chip boxes, one-line header stays. TF 8.2sp \u00b7 LIVE/SYNC 7.6sp \u00b7 Candles 8.6sp \u00b7 bigger arrows. "
          "Pattern: TF 11.5sp in wider cells (M15 fits) \u00b7 ANALYZE 12sp."),
    "B": ("OPTION B \u2014 Large (+ ~45 %)",
          "Chart header on 2 lines: pair + LIVE + SYNC, then TF chip + span. TF 11sp \u00b7 LIVE/SYNC 10sp \u00b7 Candles 11sp. "
          "Pattern: TF 12sp \u00b7 ANALYZE 12.5sp. The chart gets a little shorter."),
    "C": ("OPTION C \u2014 Extra large (+ ~65 %)",
          "Chart header on 2 lines. TF 12.8sp \u00b7 LIVE/SYNC 11.5sp \u00b7 Candles 12.8sp \u00b7 biggest stepper. "
          "Pattern: TF 12.5sp \u00b7 ANALYZE 12.5sp. The chart is the shortest of the three."),
}


# ----------------------------------------------------------------- fit check
def tw_dp(text, sp_dp, bold=True):
    return text_w(text, sp_dp, bold) / Z


def fit_check(code):
    c, p = CHART[code], PATTERN[code]
    sc = CHART_SC
    W = 252.0
    content = W - 2 * (4.0 + 5.0) * sc
    F = FS_CHK
    title_w = tw_dp("GBP/USD", c["title"] * sc * F) + 3.0 * sc
    tf_w = tw_dp("M15 \u25be", c["tf"] * sc * F) + 2 * c["tf_px"] * sc
    date_w = tw_dp("48 hours", c["date"] * sc * F) + c["date_pl"] * sc
    live_w = max(tw_dp("LIVE", c["st"] * sc * F) + 2 * c["st_px"] * sc, c["st_minw"])
    sync_w = tw_dp("\u21bb SYNC", c["sy"] * sc * F) + 2 * c["sy_px"] * sc
    logo = c["logo"] * sc
    if c["two_rows"]:
        row1 = logo + 3.0 * sc + title_w + live_w + c["sy_ml"] * sc + sync_w
        row2 = tf_w + c["date_pl"] * sc + date_w
        print("  %s chart rows: content %.1f | row1 needs %.1f (spare %.1f) | row2 needs %.1f (spare %.1f)"
              % (code, content, row1, content - row1, row2, content - row2))
        out = [content - row1, content - row2]
    else:
        need = logo + c["tf_ml"] * sc + tf_w + date_w + live_w + c["sy_ml"] * sc + sync_w + title_w
        print("  %s chart row: content %.1f | needs %.1f (spare %.1f) %s"
              % (code, content, need, content - need, "OK" if need <= content - 2 else "TIGHT/OVER"))
        out = [content - need]
    # bottom panel: type chip + stepper (shown on Renko)
    pnl = content - 2 * c["panel_px"] * sc
    type_w = tw_dp("Candles \u25be", c["type"] * sc * F) + 2 * c["type_px"] * sc
    arrow_w = max(0.9 * c["arrow"] * sc * F + 2 * c["arrow_px"] * sc, c["arrow_minw"])
    size_w = max(1.14 * c["size"] * sc * F + 4.0 * sc, c["size_minw"])
    unit_w = tw_dp("pips", c["unit"] * sc * F, False) + c["unit_pl"] * sc
    pneed = type_w + arrow_w + size_w + arrow_w + unit_w
    print("  %s panel: content %.1f | needs %.1f (spare %.1f)" % (code, pnl, pneed, pnl - pneed))
    out.append(pnl - pneed)

    # Pattern bottom row
    sc = PAT_SC
    pw = 343.0 - 2 * 3.0 * sc - 2 * 1.0 * sc
    usable = pw - 3 * 1.2
    wts = [("M15", p["w_m15"], "M15"), ("H1", p["w_h1"], "H1"), ("H8", p["w_h8"], "H8"),
           ("AN", p["w_an"], "\u2726 ANALYZE M15")]
    tot = sum(w for _, w, _ in wts)
    print("  %s pattern row: usable %.1f" % (code, usable))
    for key, wgt, label in wts:
        cell = usable * wgt / tot
        if key == "AN":
            need = tw_dp(label, p["an"] * sc * F) + 2 * p["an_px"] * sc
        else:
            need = tw_dp(label, p["tf"] * sc * F) + 2 * p["px"] * sc
        flag = "OK" if need <= cell else ("CUT (as now)" if code == "now" else "OVER")
        print("    %-3s cell %.1f | needs %.1f (spare %.1f) %s" % (key, cell, need, cell - need, flag))
        out.append(cell - need)
    return out


# -------------------------------------------------------------- chip drawing
def live_chip(d, x, y, w, h, text, sp_dp):
    """Green LIVE chip (chip_live_bright.xml: halo + green gradient pill)."""
    r = 5 * Z
    halo = Image.new("RGBA", (int(w + 6), int(h + 6)), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.rounded_rectangle([0, 0, halo.width - 1, halo.height - 1], radius=r, fill=(75, 230, 128, 150))
    hd.rounded_rectangle([1 * Z, 1 * Z, halo.width - 1 - 1 * Z, halo.height - 1 - 1 * Z], radius=r - 1 * Z,
                         fill=(79, 210, 124, 255))
    d._image.paste(halo, (int(round(x - 3)), int(round(y - 3))), halo)
    draw_text(d, x + w / 2, y + h / 2, text, sp_dp, WHITE, True, "m")


# ------------------------------------------------------------------ Pair card
def draw_chart_area(d, x0, y0, x1, y1):
    w, h = x1 - x0, y1 - y0
    if w < 20 or h < 20:
        return
    d.rectangle([x0, y0, x1, y1], fill=WHITE)
    for i in range(1, 6):
        yy = y0 + h * i / 6.0
        d.line([(x0, yy), (x1, yy)], fill=(238, 243, 248), width=1)
    for i in range(1, 8):
        xx = x0 + w * i / 8.0
        d.line([(xx, y0), (xx, y1)], fill=(242, 246, 250), width=1)
    rnd = random.Random(11)
    n = 40
    step = w / (n + 3.0)
    bw = max(2.0, step * 0.52)
    p = 0.0
    mids, his, los = [], [], []
    seq = []
    for i in range(n):
        drift = 0.16 if i < n * 0.62 else -0.05
        o = p
        c = o + (rnd.random() - 0.5 + drift) * 1.9
        hi = max(o, c) + rnd.random() * 0.7
        lo = min(o, c) - rnd.random() * 0.7
        seq.append((o, hi, lo, c))
        mids.append((hi + lo) / 2)
        p = c
    mmax, mmin = max(m[1] for m in seq), min(m[2] for m in seq)
    span = max(0.2, mmax - mmin)

    def Y(v):
        return y1 - (v - mmin + 0.12) / (span + 0.24) * h

    for i, (o, hi, lo, c) in enumerate(seq):
        cx = x0 + step * (i + 1.0)
        col = (47, 127, 224) if c >= o else (226, 84, 154)
        d.line([(cx, Y(hi)), (cx, Y(lo))], fill=col, width=max(1, int(round(Z * 0.5))))
        top, bot = Y(max(o, c)), Y(min(o, c))
        d.rectangle([cx - bw / 2, top, cx + bw / 2, max(top + 1.5, bot)], fill=col)
    # gold Asia range box around the middle candles
    a, b = int(n * 0.42), int(n * 0.80)
    ah = max(s[1] for s in seq[a:b])
    al = min(s[2] for s in seq[a:b])
    bx0, bx1 = x0 + step * (a + 0.4), x0 + step * (b + 0.4)
    d.rectangle([bx0, Y(ah), bx1, Y(al)], outline=GOLD, width=max(2, int(round(Z * 1.1))))
    last = seq[-1][3]
    yl = Y(last)
    d.line([(x0 + step * (n + 0.6), yl), (x1 - 3, yl)], fill=(47, 127, 224), width=max(1, int(round(Z * 0.9))))
    dot = Z * 2.0
    d.ellipse([x1 - 6 - dot, yl - dot / 2, x1 - 6, yl + dot / 2], fill=(47, 127, 224))
    lab = "50483.87"
    fpx = max(8, int(round(9.6 * CHART_SC * FS * Z)))
    fnt = ImageFont.truetype(RB if os.path.exists(RB) else DB, fpx)
    tw = fnt.getlength(lab)
    d.text((x1 - 8, max(y0 + fpx * 0.6, yl - fpx * 0.85)), lab, font=fnt, fill=(30, 100, 200), anchor="rm")


def panel_img(o, kind="Candles"):
    """Bottom button panel strip (light grey) at the 252 dp card width."""
    sc = CHART_SC
    W = int(round(252 * Z))
    P = lambda v: v * sc * Z
    S = lambda sp: sp * sc * FS
    rp = P(4) + P(5) + P(1)
    cw = W - 2 * rp
    type_txt = kind + " \u25be"
    th = int(round(S(o["type"]) * 1.18 + 2 * P(o["type_py"])))
    ah = int(round(max(S(o["arrow"]) * 1.18 + 2 * P(o["arrow_py"]), P(o["arrow_minw"]))))
    ph = int(round(max(P(o["panel_minh"]), th + 2 * P(o["panel_py"]))))
    img = Image.new("RGB", (W, ph + int(P(2))), WHITE)
    d = ImageDraw.Draw(img)
    y0 = int(P(1))
    d.rounded_rectangle([rp, y0, W - 1 - rp, y0 + ph - 1], radius=P(6), fill=PANEL_BG, outline=PANEL_EDGE,
                        width=max(1, int(round(P(1)))))
    # blue type chip (sharp rectangle, #2F7FE0)
    tw = text_w(type_txt, S(o["type"]), True) + 2 * P(o["type_px"])
    tx = rp + P(o["panel_px"])
    ty = y0 + (ph - th) / 2.0
    d.rectangle([tx, ty, tx + tw, ty + th], fill=BLUE)
    draw_text(d, tx + tw / 2, ty + th / 2, type_txt, S(o["type"]), WHITE, True, "m")
    if kind != "Candles":
        # stepper on the right: arrow, size, arrow, unit
        ux1 = W - rp - P(o["panel_px"])
        u_sp = S(o["unit"])
        u_w = text_w("pips", u_sp, False)
        draw_text(d, ux1 - u_w, y0 + ph / 2.0, "pips", u_sp, UNIT_C, False)
        s_sp = S(o["size"])
        s_w = max(text_w("25", s_sp, True) + 2 * P(2.0), P(o["size_minw"]))
        a_w = max(0.9 * S(o["arrow"]) + 2 * P(o["arrow_px"]), P(o["arrow_minw"]))
        ax1 = ux1 - u_w - P(o["unit_pl"])
        for side in ("plus", "size", "minus"):
            if side == "size":
                cx = ax1 - s_w
                draw_text(d, cx + s_w / 2, y0 + ph / 2.0, "25", s_sp, TITLE, True, "m")
                ax1 = cx
            else:
                cx = ax1 - a_w
                ch = "\u25b6" if side == "plus" else "\u25c0"
                d.rounded_rectangle([cx, ty, cx + a_w, ty + ah], radius=P(4), fill=WHITE,
                                    outline=STEP_EDGE, width=max(1, int(round(P(1)))))
                draw_text(d, cx + a_w / 2, ty + ah / 2.0, ch, S(o["arrow"]), TITLE, True, "m")
                ax1 = cx
    return img


def pair_card(o):
    wDp, hDp = 252.0, 233.0
    sc = CHART_SC
    W, H = int(round(wDp * Z)), int(round(hDp * Z))
    img = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(img)
    d._image = img
    P = lambda v: v * sc * Z
    S = lambda sp: sp * sc * FS
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=round(P(10)), fill=CARD_BG, outline=CARD_EDGE,
                        width=max(2, round(P(1))))
    rp = P(4)
    d.rounded_rectangle([rp, rp, W - 1 - rp, H - 1 - rp], radius=round(P(6)), fill=WHITE_CARD,
                        outline=WHITE_EDGE, width=max(1, round(P(1))))
    cx0 = rp + P(5) + P(1)
    cx1 = W - 1 - rp - P(5) - P(1)
    cw = cx1 - cx0
    y = rp + P(5) + P(1)

    def chip_w(text, sp, px, minw=0.0):
        return max(text_w(text, S(sp), True) + 2 * P(px), P(minw))

    def chip_h(sp, py):
        return S(sp) * 1.18 + 2 * P(py)

    def draw_logo(x, ymid, size):
        d.rounded_rectangle([x, ymid - size / 2, x + size, ymid + size / 2], radius=P(4), fill=WHITE)
        lw = max(2, size * 0.09)
        d.line([(x + size * 0.28, ymid - size * 0.08), (x + size * 0.52, ymid - size * 0.36),
                (x + size * 0.58, ymid - size * 0.14), (x + size * 0.80, ymid - size * 0.38)],
               fill=(241, 90, 36), width=int(lw), joint="curve")
        d.line([(x + size * 0.22, ymid + size * 0.38), (x + size * 0.48, ymid + size * 0.02),
                (x + size * 0.58, ymid + size * 0.30), (x + size * 0.80, ymid + size * 0.0)],
               fill=(43, 169, 224), width=int(lw), joint="curve")

    tf_txt = "M15 \u25be"
    date_txt = "48 hours"
    live_txt = "LIVE"
    sync_txt = "\u21bb SYNC"
    logo = P(o["logo"])
    tf_w = chip_w(tf_txt, o["tf"], o["tf_px"])
    tf_h = chip_h(o["tf"], o["tf_py"])
    date_w = text_w(date_txt, S(o["date"]), False) + P(o["date_pl"])
    st_w = chip_w(live_txt, o["st"], o["st_px"], o["st_minw"])
    st_h = chip_h(o["st"], o["st_py"])
    sy_w = chip_w(sync_txt, o["sy"], o["sy_px"])
    sy_h = chip_h(o["sy"], o["sy_py"])
    t_sp = S(o["title"])
    t_need = text_w("GBP/USD", t_sp, True) + P(3)

    if not o["two_rows"]:
        row_h = max(logo, tf_h, date_w * 0, st_h, sy_h, S(o["date"]) * 1.18, t_sp * 1.18)
        mid = y + row_h / 2.0
        draw_logo(cx0, mid, logo)
        rest = logo + P(o["tf_ml"]) + tf_w + date_w + st_w + P(o["sy_ml"]) + sy_w
        avail = cw - rest - P(3)
        draw_text(d, cx0 + logo + P(3), mid, fit_text("GBP/USD", t_sp, avail), t_sp, TITLE, True)
        x = cx0 + cw - rest + logo + P(o["tf_ml"])
        # TF chip
        ty = mid - tf_h / 2.0
        d.rectangle([x, ty, x + tf_w, ty + tf_h], fill=BLUE)
        draw_text(d, x + tf_w / 2, mid, tf_txt, S(o["tf"]), WHITE, True, "m")
        x += tf_w
        draw_text(d, x + P(o["date_pl"]), mid, date_txt, S(o["date"]), DATE_C, False)
        x += date_w
        live_chip(d, x, mid - st_h / 2.0, st_w, st_h, live_txt, S(o["st"]))
        x += st_w + P(o["sy_ml"])
        ty = mid - sy_h / 2.0
        d.rectangle([x, ty, x + sy_w, ty + sy_h], fill=PINK)
        draw_text(d, x + sy_w / 2, mid, sync_txt, S(o["sy"]), (20, 16, 24), True, "m")
        y += row_h
    else:
        row1_h = max(logo, st_h, sy_h, t_sp * 1.18)
        mid = y + row1_h / 2.0
        draw_logo(cx0, mid, logo)
        avail = cw - logo - P(3) - st_w - P(o["sy_ml"]) - sy_w
        draw_text(d, cx0 + logo + P(3), mid, fit_text("GBP/USD", t_sp, avail), t_sp, TITLE, True)
        x = cx0 + cw - st_w - P(o["sy_ml"]) - sy_w
        live_chip(d, x, mid - st_h / 2.0, st_w, st_h, live_txt, S(o["st"]))
        x += st_w + P(o["sy_ml"])
        ty = mid - sy_h / 2.0
        d.rectangle([x, ty, x + sy_w, ty + sy_h], fill=PINK)
        draw_text(d, x + sy_w / 2, mid, sync_txt, S(o["sy"]), (20, 16, 24), True, "m")
        y += row1_h + P(o["row2_mt"])
        row2_h = max(tf_h, S(o["date"]) * 1.18)
        mid = y + row2_h / 2.0
        ty = mid - tf_h / 2.0
        d.rectangle([cx0, ty, cx0 + tf_w, ty + tf_h], fill=BLUE)
        draw_text(d, cx0 + tf_w / 2, mid, tf_txt, S(o["tf"]), WHITE, True, "m")
        draw_text(d, cx0 + tf_w + P(o["date_pl"]), mid, date_txt, S(o["date"]), DATE_C, False)
        y += row2_h
    header_bottom = y + P(1.0)

    # bottom up: panel, footer, chart
    bottom = H - 1 - rp - P(5) - P(1)
    type_txt = "Candles \u25be"
    type_h = S(o["type"]) * 1.18 + 2 * P(o["type_py"])
    ph = max(P(o["panel_minh"]), type_h + 2 * P(o["panel_py"]))
    panel_mt = P(2.0)
    py0 = bottom - ph
    d.rounded_rectangle([cx0, py0, cx1, bottom], radius=P(6), fill=PANEL_BG, outline=PANEL_EDGE,
                        width=max(1, int(round(P(1)))))
    tw = text_w(type_txt, S(o["type"]), True) + 2 * P(o["type_px"])
    tx = cx0 + P(o["panel_px"])
    ty = py0 + (ph - type_h) / 2.0
    d.rectangle([tx, ty, tx + tw, ty + type_h], fill=BLUE)
    draw_text(d, tx + tw / 2, ty + type_h / 2, type_txt, S(o["type"]), WHITE, True, "m")
    # footer line (centred, ellipsized like Android)
    f_sp = S(7.8)
    f_h = f_sp * 1.18
    fy1 = py0 - panel_mt
    fy0 = fy1 - P(2.0) - f_h
    foot = "\u2026 H 50512.0 \u00b7 L 50210.5 \u00b7 301.5 pips"
    foot = "Asia 19:00\u201302:00 ET " + foot
    foot = fit_text(foot, f_sp, cw, False)
    draw_text(d, (cx0 + cx1) / 2, (fy0 + fy1) / 2, foot, f_sp, FOOT_C, False, "m")
    # chart
    draw_chart_area(d, cx0, header_bottom + P(0.5), cx1, fy0 - P(0.5))
    return img


# -------------------------------------------------------- Pattern bottom slice
def pattern_bottom(p):
    sc = PAT_SC
    W = int(round(343 * Z))
    P = lambda v: v * sc * Z
    S = lambda sp: sp * sc * FS
    inner0 = P(3) + P(1)
    inner1 = W - inner0
    inner_w = inner1 - inner0

    tf_h = S(p["tf"]) * 1.18 + 2 * P(p["py"])
    an_h = S(p["an"]) * 1.18 + 2 * P(p["an_py"])
    row_h = max(tf_h, an_h)
    note_h = P(20)
    hint_sp = S(7.0)
    hint_h = hint_sp * 1.18
    H = int(round(inner0 * 2 + note_h + P(1.2) + row_h + P(2.4) + hint_h))
    img = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=round(P(16)), fill=PAT_BG, outline=PAT_EDGE,
                        width=max(2, int(round(P(1)))))
    y = inner0
    # NOTE row (gold label + grey note cell)
    f_head = S(8.2)
    lab = "NOTE"
    lw = text_w(lab, f_head, True) + 2 * P(4.0)
    d.rounded_rectangle([inner0, y, inner0 + lw, y + note_h], radius=P(2), fill=GOLD)
    draw_text(d, inner0 + lw / 2, y + note_h / 2, lab, f_head, PAT_HEAD, True, "m")
    nx0 = inner0 + lw + P(1.2)
    d.rounded_rectangle([nx0, y, inner1, y + note_h], radius=P(2), fill=PAT_GREY)
    draw_text(d, nx0 + P(4.0), y + note_h / 2, "no clean setup \u00b7 10:14 ET", S(8.2), PAT_NOTE, False)
    y += note_h + P(1.2)
    # time frame cells + ANALYZE (H1 selected, as in the user's picture)
    wts = [("M15", p["w_m15"]), ("H1", p["w_h1"]), ("H8", p["w_h8"])]
    tot = p["w_m15"] + p["w_h1"] + p["w_h8"] + p["w_an"]
    gap = 1.2 * Z
    usable = inner_w - 3 * gap
    x = inner0
    for name, wgt in wts:
        cw = usable * wgt / tot
        on = name == "H1"
        ty = y + (row_h - tf_h) / 2.0
        d.rounded_rectangle([x, ty, x + cw, ty + tf_h], radius=P(2), fill=PAT_SYM if on else PAT_GREY)
        label = fit_text(name, S(p["tf"]), cw - 2 * P(p["px"]))
        draw_text(d, x + cw / 2, y + row_h / 2, label, S(p["tf"]), WHITE if on else PAT_SOFT, True, "m")
        x += cw + gap
    aw = usable * p["w_an"] / tot
    ty = y + (row_h - an_h) / 2.0
    d.rounded_rectangle([x, ty, x + aw, ty + an_h], radius=P(2), fill=PAT_HOT)
    alabel = fit_text("\u2726 ANALYZE H1", S(p["an"]), aw - 2 * P(p["an_px"]))
    draw_text(d, x + aw / 2, y + row_h / 2, alabel, S(p["an"]), WHITE, True, "m")
    y += row_h + P(2.4)
    draw_text(d, (inner0 + inner1) / 2, y + hint_h / 2, "not financial advice", hint_sp, PAT_HINT, False, "m")
    return img


# ---------------------------------------------------------------------- sheet
def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    print("fit check (font scale %.2f, safety margin):" % FS_CHK)
    for code in ("now", "A", "B", "C"):
        fit_check(code)

    codes = ["now", "A", "B", "C"]
    col_w = int(round(343 * Z))
    gutter, margin, top = 22, 26, 104
    cols = {}
    for code in codes:
        pc = pair_card(CHART[code])
        ren = panel_img(CHART[code], "Renko")
        pb = pattern_bottom(PATTERN[code])
        cols[code] = (pc, ren, pb)
    max_col_h = 0
    for code in codes:
        pc, ren, pb = cols[code]
        _t, body = CAPTIONS[code]
        f = ImageFont.truetype(RB if os.path.exists(RB) else DB, 15) if os.path.exists(RB) else ImageFont.truetype(DB, 15)
        lines = len(wrap(body, f, col_w - 28))
        h = 56 + 20 + pc.height + 30 + 20 + ren.height + 24 + 20 + pb.height + 14 + lines * 21 + 20
        max_col_h = max(max_col_h, h)
    W = 2 * margin + 4 * col_w + 3 * gutter
    H = top + max_col_h + 62
    sh = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(sh)
    fT = ImageFont.truetype(RB if os.path.exists(RB) else DB, 27)
    fS = ImageFont.truetype(RR if os.path.exists(RR) else DR, 15)
    d.text((margin, 32), "Widget chip buttons \u2014 3 size options (preview drawing, not a phone screenshot)",
           font=fT, fill=TEXT, anchor="lm")
    d.text((margin, 62), "Same cards as on your phone: Pair Chart 252\u00d7233 dp (3 columns) and Pattern Agent 343\u00d7360 dp "
                         "(4 columns). Drawn with Roboto and the phone's large system font (150 %).",
           font=fS, fill=DIM, anchor="lm")
    fC = ImageFont.truetype(RB if os.path.exists(RB) else DB, 20)
    fL = ImageFont.truetype(RB if os.path.exists(RB) else DB, 12)
    fB = ImageFont.truetype(RR if os.path.exists(RR) else DR, 15)
    for i, code in enumerate(codes):
        pc, ren, pb = cols[code]
        title, body = CAPTIONS[code]
        x0 = margin + i * (col_w + gutter)
        y0 = top
        bg = COL if code != "now" else (13, 21, 34)
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + max_col_h], radius=16, fill=bg, outline=COL_LINE, width=2)
        y = y0 + 16
        tcol = (255, 255, 255) if code == "now" else (255, 226, 140)
        d.text((x0 + 14, y), title, font=fC, fill=tcol, anchor="lm")
        y += 34
        d.text((x0 + 14, y), "PAIR CHART / HIGH-LOW BREAK  \u00b7  252\u00d7233 dp", font=fL, fill=DIM, anchor="lm")
        y += 16
        sh.paste(pc, (x0 + (col_w - pc.width) // 2, y))
        y += pc.height + 10
        d.text((x0 + 14, y), "bottom panel on Renko (stepper shown)", font=fL, fill=DIM, anchor="lm")
        y += 12
        sh.paste(ren, (x0 + (col_w - ren.width) // 2, y))
        y += ren.height + 16
        d.text((x0 + 14, y), "PATTERN AGENT  \u00b7  343\u00d7360 dp  \u00b7  bottom (NOTE row + buttons)", font=fL, fill=DIM, anchor="lm")
        y += 16
        sh.paste(pb, (x0 + (col_w - pb.width) // 2, y))
        y += pb.height + 12
        for line in wrap(body, fB, col_w - 28):
            d.text((x0 + 14, y), line, font=fB, fill=(214, 226, 240), anchor="lm")
            y += 21
    foot = ("Preview drawing only. Pick A, B or C; nothing in the app changes until you pick. "
            "All chip text and padding still grow and shrink with the widget size, like now. Not financial advice.")
    d.text((margin, H - 30), foot, font=fS, fill=DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_widget_chips_options.png")
    sh.save(out)
    print("wrote", out, sh.size)


if __name__ == "__main__":
    main()
