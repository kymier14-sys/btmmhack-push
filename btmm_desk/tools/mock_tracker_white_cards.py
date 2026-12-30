#!/usr/bin/env python3
"""Mockup only: Tracker page in the white-card phone layout (SoFi-like),
shown twice side by side: teal-and-white and BTMMHack violet.

No app or web page code changes. Sample data = Market Maker dashboard rows of
the Dec 23 2026 tracker snapshot (phone was offline from this workspace).
Writes shots/mockup_tracker_white_cards_teal_vs_violet.png.
Not financial advice.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "btmm_desk", "tools"))
from make_wallpaper_logo import render_logo  # noqa: E402

SW, SH = 390, 844          # dp, phone screen
P = 3                      # draw scale (px per dp), downsample to 2x at the end
OUT_SCALE = 2

FLEX = "/tmp/RobotoFlex-Regular.ttf"
try:
    import matplotlib
    DEJAVU_R = os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans.ttf")
    DEJAVU_B = os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans-Bold.ttf")
except Exception:
    DEJAVU_R = DEJAVU_B = None

_fonts = {}


def F(size_dp, weight="Regular"):
    key = (round(size_dp * P), weight)
    if key in _fonts:
        return _fonts[key]
    if os.path.exists(FLEX):
        f = ImageFont.truetype(FLEX, key[0])
        try:
            f.set_variation_by_name(weight)
        except Exception:
            pass
    else:
        bold = weight in ("SemiBold", "Bold", "ExtraBold", "Black")
        f = ImageFont.truetype(DEJAVU_B if bold else DEJAVU_R, key[0])
    _fonts[key] = f
    return f


def Q(v):
    return v * P


def mix(c1, c2, t):
    return tuple(int(round(c1[k] + (c2[k] - c1[k]) * t)) for k in range(3))


TEAL = dict(
    name="Teal and white",
    bg=(246, 245, 241),
    head_top=(18, 163, 196), head_bottom=(5, 141, 172),
    card=(255, 255, 255), line=(236, 233, 228),
    ink=(21, 21, 21), dim=(115, 114, 110),
    accent=(11, 147, 181), accent_ink=(10, 130, 158),
    green_t=(30, 142, 76), green_b=(223, 243, 228),
    red_t=(208, 69, 59), red_b=(251, 227, 225),
    nav_bg=(252, 252, 250), nav_dim=(155, 154, 150),
    shadow_a=44,
)

VIOLET = dict(
    name="BTMMHack violet",
    bg=(245, 243, 252),
    head_top=(123, 66, 232), head_bottom=(78, 34, 170),
    card=(255, 255, 255), line=(227, 221, 245),
    ink=(27, 22, 48), dim=(91, 84, 117),
    accent=(109, 40, 217), accent_ink=(98, 38, 200),
    green_t=(4, 120, 87), green_b=(220, 245, 233),
    red_t=(197, 38, 38), red_b=(252, 226, 226),
    nav_bg=(255, 255, 255), nav_dim=(142, 134, 172),
    shadow_a=46,
)

# Market Maker dashboard rows, Dec 23 2026 snapshot: sym, PF side, days since peak, STATUS, REAL TIME
ROWS = [
    ("BTCUSD", "L", 7, 2.19, 1.84),
    ("GBPJPY", "L", 6, 1.15, 1.07),
    ("GBPUSD", "L", 6, 1.07, 0.92),
    ("NAS100", "H", 2, 0.78, 0.75),
    ("GBPCHF", "L", 6, 0.46, 0.31),
    ("US30", "H", 1, 0.26, 0.23),
    ("GBPAUD", "L", 1, 0.29, 0.19),
]

HEADER_H = 182
ROW_H = 56
CARD_X0, CARD_X1 = 18, 372
STRIP_Y0, STRIP_Y1 = 196, 268
LIST_Y0 = 316
LIST_Y1 = LIST_Y0 + ROW_H * len(ROWS) + 40
NAV_Y = 780


def rline(d, pts, col, lw, caps=True):
    p = [(Q(x), Q(y)) for x, y in pts]
    w = max(1, int(round(lw * P)))
    d.line(p, fill=col, width=w, joint="curve")
    if caps:
        r = w / 2.0
        for x, y in (p[0], p[-1]):
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)


def text(d, x, y, s, size, weight, col, anchor="lm"):
    d.text((Q(x), Q(y)), s, font=F(size, weight), fill=col, anchor=anchor)


def info_icon(d, cx, cy, col, r=6.0):
    w = max(1, int(round(1.3 * P)))
    d.ellipse([Q(cx - r), Q(cy - r), Q(cx + r), Q(cy + r)], outline=col, width=w)
    rr = 0.85
    d.ellipse([Q(cx - rr), Q(cy - 2.9 - rr), Q(cx + rr), Q(cy - 2.9 + rr)], fill=col)
    rline(d, [(cx, cy - 0.7), (cx, cy + 3.4)], col, 1.6)


def bell_icon(d, cx, cy, s, col, dot_col):
    lw = 1.9
    w = int(round(lw * P))
    d.arc([Q(cx - 0.30 * s), Q(cy - 0.42 * s), Q(cx + 0.30 * s), Q(cy + 0.18 * s)],
          180, 360, fill=col, width=w)
    rline(d, [(cx - 0.30 * s, cy - 0.12 * s), (cx - 0.30 * s, cy + 0.16 * s),
              (cx - 0.42 * s, cy + 0.28 * s)], col, lw)
    rline(d, [(cx + 0.30 * s, cy - 0.12 * s), (cx + 0.30 * s, cy + 0.16 * s),
              (cx + 0.42 * s, cy + 0.28 * s)], col, lw)
    rline(d, [(cx - 0.44 * s, cy + 0.28 * s), (cx + 0.44 * s, cy + 0.28 * s)], col, lw)
    rline(d, [(cx, cy - 0.50 * s), (cx, cy - 0.40 * s)], col, lw)
    d.arc([Q(cx - 0.13 * s), Q(cy + 0.24 * s), Q(cx + 0.13 * s), Q(cy + 0.46 * s)],
          0, 180, fill=col, width=w)
    r = 0.60
    dx, dy = cx + 0.40 * s, cy - 0.40 * s
    d.ellipse([Q(dx - r), Q(dy - r), Q(dx + r), Q(dy + r)], fill=dot_col)


def trend_arrow(d, cx, cy, s, col, up):
    lw = 2.0
    if up:
        a, b = (cx - 0.30 * s, cy + 0.30 * s), (cx + 0.28 * s, cy - 0.28 * s)
        h1, h2 = (cx - 0.02 * s, cy - 0.28 * s), (cx + 0.28 * s, cy + 0.02 * s)
    else:
        a, b = (cx - 0.30 * s, cy - 0.30 * s), (cx + 0.28 * s, cy + 0.28 * s)
        h1, h2 = (cx - 0.02 * s, cy + 0.28 * s), (cx + 0.28 * s, cy - 0.02 * s)
    rline(d, [a, b], col, lw)
    rline(d, [h1, b], col, lw)
    rline(d, [b, h2], col, lw)


def home_icon(d, cx, cy, s, col):
    lw = 1.8
    rline(d, [(cx - 0.42 * s, cy - 0.02 * s), (cx, cy - 0.42 * s), (cx + 0.42 * s, cy - 0.02 * s)], col, lw)
    rline(d, [(cx - 0.30 * s, cy - 0.12 * s), (cx - 0.30 * s, cy + 0.36 * s),
              (cx + 0.30 * s, cy + 0.36 * s), (cx + 0.30 * s, cy - 0.12 * s)], col, lw)


def bars_icon(d, cx, cy, s, col, active):
    lw = 1.8
    w = max(1, int(round(lw * P)))
    d.rounded_rectangle([Q(cx - 0.40 * s), Q(cy - 0.40 * s), Q(cx + 0.40 * s), Q(cy + 0.40 * s)],
                        radius=Q(0.14 * s), outline=col, width=w)
    bw = 0.12 * s if active else 1.7
    base = cy + 0.21 * s
    for dx, top in ((-0.17 * s, 0.03 * s), (0.0, -0.15 * s), (0.17 * s, -0.05 * s)):
        if active:
            d.rounded_rectangle([Q(cx + dx - bw / 2), Q(base - (base - (cy + top))), Q(cx + dx + bw / 2),
                                 Q(base)], radius=Q(0.035 * s), fill=col)
        else:
            rline(d, [(cx + dx, base), (cx + dx, cy + top)], col, lw)


def news_icon(d, cx, cy, s, col):
    lw = 1.8
    w = max(1, int(round(lw * P)))
    d.rounded_rectangle([Q(cx - 0.36 * s), Q(cy - 0.42 * s), Q(cx + 0.36 * s), Q(cy + 0.42 * s)],
                        radius=Q(0.10 * s), outline=col, width=w)
    rline(d, [(cx - 0.20 * s, cy - 0.18 * s), (cx + 0.20 * s, cy - 0.18 * s)], col, 1.6)
    rline(d, [(cx - 0.20 * s, cy), (cx + 0.20 * s, cy)], col, 1.6)
    rline(d, [(cx - 0.20 * s, cy + 0.18 * s), (cx + 0.04 * s, cy + 0.18 * s)], col, 1.6)


def trade_icon(d, cx, cy, s, col):
    lw = 1.8
    rline(d, [(cx - 0.36 * s, cy - 0.20 * s), (cx + 0.34 * s, cy - 0.20 * s)], col, lw)
    rline(d, [(cx + 0.12 * s, cy - 0.40 * s), (cx + 0.34 * s, cy - 0.20 * s),
              (cx + 0.12 * s, cy)], col, lw)
    rline(d, [(cx + 0.36 * s, cy + 0.20 * s), (cx - 0.34 * s, cy + 0.20 * s)], col, lw)
    rline(d, [(cx - 0.12 * s, cy), (cx - 0.34 * s, cy + 0.20 * s),
              (cx - 0.12 * s, cy + 0.40 * s)], col, lw)


def sparkle_icon(d, cx, cy, s, col):
    R, r = 0.46 * s, 0.13 * s
    pts = []
    for i in range(8):
        ang = -1.5708 + i * 0.7854
        rad = R if i % 2 == 0 else r
        pts.append((Q(cx + rad * __import__("math").cos(ang)), Q(cy + rad * __import__("math").sin(ang))))
    d.polygon(pts, fill=col)


def draw_screen(T):
    img = Image.new("RGB", (int(Q(SW)), int(Q(SH))), T["bg"])
    d = ImageDraw.Draw(img)

    # Teal / violet header band with a soft top-to-bottom shift.
    hb = int(Q(HEADER_H))
    for i in range(hb):
        t = i / max(1, hb - 1)
        d.line([(0, i), (img.size[0], i)], fill=mix(T["head_top"], T["head_bottom"], t))

    white = (255, 255, 255)
    soft = mix(T["head_bottom"], white, 0.86)
    softer = mix(T["head_bottom"], white, 0.72)

    # Top bar: BTMMHack logo badge left, title center, bell right.
    logo = render_logo(int(Q(34)))
    lx, ly = int(Q(20)), int(Q(38) - logo.size[1] / 2)
    img.paste(logo, (lx, ly), logo)
    text(d, 195, 38, "Tracker", 17.5, "SemiBold", white, "mm")
    bell_icon(d, 351, 38, 21, white, (241, 90, 36))

    # Headline: 2 of 10 pairs at 1x+ ADR (from the shown REAL TIME values).
    text(d, 24, 92, "2 of 10", 38, "ExtraBold", white)
    lab = "Pairs at 1\u00d7+ ADR today"
    text(d, 24, 129, lab, 13.5, "Medium", soft)
    lw_px = d.textlength(lab, font=F(13.5, "Medium"))
    info_icon(d, 24 + lw_px / P + 12, 129, soft, 6.2)
    text(d, 24, 151, "Sample data \u00b7 tracker snapshot Dec 23", 11.5, "Regular", softer)

    # Card shadows.
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    for (x0, y0, x1, y1, r) in ((CARD_X0, STRIP_Y0, CARD_X1, STRIP_Y1, 16),
                                (CARD_X0, LIST_Y0, CARD_X1, LIST_Y1, 18)):
        sd.rounded_rectangle([Q(x0), Q(y0 + 3), Q(x1), Q(y1 + 3)], radius=Q(r),
                             fill=(20, 18, 40, T["shadow_a"]))
    sh = sh.filter(ImageFilter.GaussianBlur(5 * P))
    img = Image.alpha_composite(img.convert("RGBA"), sh).convert("RGB")
    d = ImageDraw.Draw(img)

    # 3-stat strip card (like the icon action strip of the reference).
    d.rounded_rectangle([Q(CARD_X0), Q(STRIP_Y0), Q(CARD_X1), Q(STRIP_Y1)], radius=Q(16), fill=T["card"])
    stats = [("0.56\u00d7", "Avg ADR used"), ("0", "3\u00d7 ADR today"), ("1", "Events today")]
    cw = (CARD_X1 - CARD_X0) / 3.0
    for i, (val, lab_s) in enumerate(stats):
        cx = CARD_X0 + cw * (i + 0.5)
        text(d, cx, 223, val, 16.5, "Bold", T["ink"], "mm")
        text(d, cx, 244, lab_s, 10.5, "Regular", T["dim"], "mm")
        if i:
            x = CARD_X0 + cw * i
            d.line([(Q(x), Q(STRIP_Y0 + 15)), (Q(x), Q(STRIP_Y1 - 15))], fill=T["line"], width=max(1, int(Q(0.5))))

    # Section heading row.
    text(d, 20, 292, "Market Maker", 19, "Bold", T["ink"])
    text(d, 372, 293, "All pairs \u203a", 12.5, "SemiBold", T["accent_ink"], "rm")

    # Pair list card.
    d.rounded_rectangle([Q(CARD_X0), Q(LIST_Y0), Q(CARD_X1), Q(LIST_Y1)], radius=Q(18), fill=T["card"])
    for i, (sym, side, days, far, rt) in enumerate(ROWS):
        cy = LIST_Y0 + ROW_H * (i + 0.5)
        long_side = side == "L"
        col_t, col_b = (T["green_t"], T["green_b"]) if long_side else (T["red_t"], T["red_b"])
        # Round tinted badge with a trend arrow (long = up, short = down).
        bcx = CARD_X0 + 14 + 19
        d.ellipse([Q(bcx - 19), Q(cy - 19), Q(bcx + 19), Q(cy + 19)], fill=col_b)
        trend_arrow(d, bcx, cy, 19, col_t, long_side)
        # Symbol + sub line.
        tx = CARD_X0 + 14 + 38 + 12
        text(d, tx, cy - 9.5, sym, 15, "SemiBold", T["ink"])
        text(d, tx, cy + 10, "PF %s \u00b7 %d day%s since peak" % (side, days, "" if days == 1 else "s"),
             11.5, "Regular", T["dim"])
        # REAL TIME pill + STATUS under it.
        ptxt = "%.2f\u00d7 ADR" % rt
        fp = F(12.5, "SemiBold")
        tw = d.textlength(ptxt, font=fp) / P
        pw, ph = tw + 20, 26
        px1 = CARD_X1 - 14
        px0 = px1 - pw
        py0 = cy - 8 - ph / 2
        d.rounded_rectangle([Q(px0), Q(py0), Q(px1), Q(py0 + ph)], radius=Q(8.5), fill=col_b)
        text(d, (px0 + px1) / 2, cy - 8, ptxt, 12.5, "SemiBold", col_t, "mm")
        text(d, px1, cy + 13, "far %.2f\u00d7" % far, 10.5, "Regular", T["dim"], "rm")
        # Divider under the row (also above the VIEW ALL footer).
        dy = LIST_Y0 + ROW_H * (i + 1)
        d.line([(Q(CARD_X0 + 16), Q(dy)), (Q(CARD_X1 - 16), Q(dy))], fill=T["line"], width=max(1, int(Q(0.5))))
    text(d, 195, LIST_Y0 + ROW_H * len(ROWS) + 20, "VIEW ALL", 11.5, "Bold", T["ink"], "mm")

    # Bottom navigation: 5 tabs, Markets active.
    d.rectangle([0, Q(NAV_Y), img.size[0], img.size[1]], fill=T["nav_bg"])
    d.line([(0, Q(NAV_Y)), (img.size[0], Q(NAV_Y))], fill=T["line"], width=max(1, int(Q(0.5))))
    tabs = ["Home", "Markets", "News", "Trade", "Desk"]
    for i, name in enumerate(tabs):
        cx = 39 + i * 78
        active = i == 1
        col = T["ink"] if active else T["nav_dim"]
        icy = 804
        if i == 0:
            home_icon(d, cx, icy, 21, col)
        elif i == 1:
            bars_icon(d, cx, icy, 21, col, active)
        elif i == 2:
            news_icon(d, cx, icy, 21, col)
        elif i == 3:
            trade_icon(d, cx, icy, 21, col)
        else:
            sparkle_icon(d, cx, icy, 21, col)
        text(d, cx, 825, name, 9.5, "Bold" if active else "Medium", col, "mm")

    return img.resize((SW * OUT_SCALE, SH * OUT_SCALE), Image.LANCZOS)


def main():
    left = draw_screen(TEAL)
    right = draw_screen(VIOLET)
    pw, ph = left.size
    gap, margin, top = 72, 60, 112
    W = margin * 2 + pw * 2 + gap
    H = top + ph + 76
    canvas = Image.new("RGB", (W, H), (226, 223, 217))
    cd = ImageDraw.Draw(canvas)
    title_font = ImageFont.truetype(FLEX, 38) if os.path.exists(FLEX) else ImageFont.truetype(DEJAVU_B, 34)
    try:
        title_font.set_variation_by_name("Bold")
    except Exception:
        pass
    cap_font = ImageFont.truetype(FLEX, 22) if os.path.exists(FLEX) else ImageFont.truetype(DEJAVU_R, 20)
    try:
        cap_font.set_variation_by_name("Regular")
    except Exception:
        pass
    for i, (img, title) in enumerate(((left, TEAL["name"]), (right, VIOLET["name"]))):
        x = margin + i * (pw + gap)
        y = top
        # Soft drop shadow + rounded phone mask.
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        sd.rounded_rectangle([x + 2, y + 14, x + pw - 2, y + ph + 14], radius=64, fill=(30, 26, 40, 95))
        sh = sh.filter(ImageFilter.GaussianBlur(22))
        canvas = Image.alpha_composite(canvas.convert("RGBA"), sh).convert("RGB")
        cd = ImageDraw.Draw(canvas)
        mask = Image.new("L", (pw, ph), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, pw - 1, ph - 1], radius=64, fill=255)
        canvas.paste(img, (x, y), mask)
        cd.text((x + pw / 2, 54), title, font=title_font, fill=(32, 30, 28), anchor="mm")
    cd.text((W / 2, top + ph + 40),
            "Tracker page \u00b7 white-card layout \u00b7 mockup only \u00b7 sample data (Dec 23 tracker snapshot)",
            font=cap_font, fill=(92, 88, 82), anchor="mm")
    out = os.path.join(ROOT, "shots", "mockup_tracker_white_cards_teal_vs_violet.png")
    canvas.save(out, "PNG", optimize=True)
    print(out, canvas.size)


if __name__ == "__main__":
    main()
