#!/usr/bin/env python3
"""Preview only: Trade Plan ladder rows with the progress look.

Completed rows: blue gradient fill + filled blue check (locked, closed balance).
Floating rows: live equity passed the target, closed balance has not (light
wave fill + outlined blue check + FLOATING chip).
Current row: live progress sits inside the row (solid = closed, wave = live).

Dark violet page theme. Sample data (balance $507,900, equity $513,650).
No app or web page code changes. Writes shots/preview_trade_plan_ladder.png.
Not financial advice.
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "btmm_desk", "tools"))
from make_wallpaper_logo import render_logo  # noqa: E402

OUT = os.path.join(ROOT, "shots", "preview_trade_plan_ladder.png")

W, H = 640, 836
P = 3            # draw scale (px per dp)
OUT_SCALE = 2    # final px per dp

FLEX = "/tmp/RobotoFlex-Regular.ttf"
try:
    import matplotlib
    DEJAVU_R = os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans.ttf")
    DEJAVU_B = os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans-Bold.ttf")
except Exception:
    DEJAVU_R = DEJAVU_B = None

# Theme colours (alerts/ui_theme.mjs, trade-plan page = dark violet + lime accent)
BG = (13, 11, 24)
CARD = (24, 20, 43)
CARD2 = (17, 14, 34)
LINE = (44, 37, 71)
LINE2 = (34, 28, 58)
TXT = (241, 238, 255)
DIM = (167, 159, 200)
DIM2 = (142, 134, 172)
WARN = (251, 191, 36)
GREEN = (52, 211, 153)
BLUE1 = (59, 130, 246)     # #3B82F6
BLUE2 = (34, 211, 238)     # #22D3EE
SKY = (125, 211, 252)      # #7DD3FC
SKY2 = (165, 243, 252)     # #A5F3FC
LAV = (147, 197, 253)      # #93C5FD
WHITE = (255, 255, 255)

_fonts = {}


def px(v):
    return int(round(v * P))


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


def mix(c1, c2, t):
    return tuple(int(round(c1[k] + (c2[k] - c1[k]) * t)) for k in range(3))


def text(d, x, y, s, size, weight, col, anchor="lm"):
    d.text((px(x), px(y)), s, font=F(size, weight), fill=col, anchor=anchor)


def rline(d, pts, col, lw, caps=True):
    p = [(px(x), px(y)) for x, y in pts]
    w = max(1, int(round(lw * P)))
    d.line(p, fill=col, width=w, joint="curve")
    if caps:
        r = w / 2.0
        for x, y in (p[0], p[-1]):
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)


def check_circle(d, cx, cy, r, filled=True):
    box = [px(cx - r), px(cy - r), px(cx + r), px(cy + r)]
    if filled:
        d.ellipse(box, fill=mix(BLUE1, BLUE2, 0.42))
        d.arc(box, 205, 320, fill=mix(BLUE2, WHITE, 0.35), width=max(1, px(1.1)))
        ck = WHITE
    else:
        d.ellipse(box, outline=SKY, width=max(1, px(1.8)))
        ck = SKY
    rline(d, [(cx - 0.38 * r, cy + 0.02 * r), (cx - 0.10 * r, cy + 0.34 * r),
              (cx + 0.44 * r, cy - 0.32 * r)], ck, max(1.6, r * 0.30))


def pill(d, x, y, label, size, bg, fg, outline=None, padx=9, h=20, weight="Bold", align="left"):
    f = F(size, weight)
    tw = d.textlength(label, font=f) / P
    w = tw + 2 * padx
    if align == "right":
        x0 = x - w
    elif align == "center":
        x0 = x - w / 2.0
    else:
        x0 = x
    x1 = x0 + w
    ow = max(1, px(1.0)) if outline else 0
    d.rounded_rectangle([px(x0), px(y - h / 2.0), px(x1), px(y + h / 2.0)],
                        radius=px(h / 2.0), fill=bg, outline=outline, width=ow)
    d.text((px((x0 + x1) / 2.0), px(y - 0.3)), label, font=f, fill=fg, anchor="mm")
    return x0, x1


def grad_strip(w_px, h_px, col_a, col_b, alpha_a, alpha_b):
    strip = Image.new("RGBA", (w_px, 1))
    for x in range(w_px):
        t = x / max(1, w_px - 1)
        c = mix(col_a, col_b, t)
        a = alpha_a + (alpha_b - alpha_a) * t
        strip.putpixel((x, 0), (c[0], c[1], c[2], int(round(max(0.0, min(1.0, a)) * 255))))
    return strip.resize((w_px, h_px))


def wave_partial_strip(width_px, height_px, col_a, col_b, alpha_a, alpha_b,
                       amp_dp=4.2, wl_dp=21.0, soft_dp=4.5, phase=0.6):
    """Left-anchored fill with a wavy live edge. Returns (strip, edge_x_per_row_px)."""
    amp_px = px(amp_dp)
    wl_px = px(wl_dp)
    soft_px = max(1.0, px(soft_dp))
    total_w = int(round(width_px + amp_px + 2))
    strip = Image.new("RGBA", (total_w, height_px), (0, 0, 0, 0))
    pix = strip.load()
    edges = []
    for y in range(height_px):
        edge = width_px + amp_px * math.sin(2 * math.pi * (y / wl_px) + phase)
        edges.append(edge)
        for x in range(total_w):
            dx = edge - x
            if dx <= 0:
                continue
            f = min(1.0, dx / soft_px)
            t = min(1.0, x / max(1.0, width_px))
            c = mix(col_a, col_b, t)
            a = (alpha_a + (alpha_b - alpha_a) * t) * (0.35 + 0.65 * f)
            pix[x, y] = (c[0], c[1], c[2], int(round(max(0.0, min(1.0, a)) * 255)))
    return strip, edges


def edge_layer(strip_w_px, height_px, edges, col=SKY):
    layer = Image.new("RGBA", (strip_w_px, height_px), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    pts = [(e, y + 0.5) for y, e in enumerate(edges)]
    ld.line(pts, fill=(col[0], col[1], col[2], 46), width=max(1, px(4.6)), joint="curve")
    ld.line(pts, fill=(col[0], col[1], col[2], 225), width=max(1, px(1.5)), joint="curve")
    return layer


def stripe_layer(w_dp, h_dp, centers_dp, stripe_w_dp, skew_dp, col, alpha):
    layer = Image.new("RGBA", (px(w_dp), px(h_dp)), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for c in centers_dp:
        pts = [
            (px(c - stripe_w_dp / 2.0 + skew_dp / 2.0), 0),
            (px(c + stripe_w_dp / 2.0 + skew_dp / 2.0), 0),
            (px(c + stripe_w_dp / 2.0 - skew_dp / 2.0), px(h_dp)),
            (px(c - stripe_w_dp / 2.0 - skew_dp / 2.0), px(h_dp)),
        ]
        ld.polygon(pts, fill=(col[0], col[1], col[2], alpha))
    return layer


# ---------- numbers (same ladder maths as alerts/trade_plan.mjs) ----------

BASE = 500000.0
TPS = [50, 375, 250]
BALANCE = 507900.0
EQUITY = 513650.0
OPEN_PNL = EQUITY - BALANCE


def jsround(v):
    return int(math.floor(v + 0.5)) if v >= 0 else -int(math.floor(-v + 0.5))


def money(v):
    return ("-" if v < 0 else "") + "$" + f"{jsround(abs(v)):,}"


def signed(v):
    return ("+" if v > 0 else "-" if v < 0 else "") + money(abs(v))


def lots(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


LADDER = []
_prev = BASE
for _n in range(1, 9):
    _t = BASE * (1.005 ** _n)
    _p = _t - _prev
    LADDER.append({"n": _n, "target": _t, "profit": _p, "lots": [_p / (10 * tp) for tp in TPS]})
    _prev = _t


def frac_in_row(v, i):
    start = BASE * (1.005 ** i)
    end = LADDER[i]["target"]
    return max(0.0, min(1.0, (v - start) / (end - start)))


STEP_BAL = next(r["n"] for r in LADDER if BALANCE < r["target"] - 1e-4)
STEP_LIVE = next(r["n"] for r in LADDER if EQUITY < r["target"] - 1e-4)
STATE = {}
for _i, _row in enumerate(LADDER):
    _n = _i + 1
    if _row["target"] <= BALANCE:
        STATE[_n] = "done"
    elif _row["target"] <= EQUITY:
        STATE[_n] = "floating"
    elif _n == STEP_LIVE:
        STATE[_n] = "current"
    else:
        STATE[_n] = "future"

CLOSED_STEPS = (STEP_BAL - 1) + frac_in_row(BALANCE, STEP_BAL - 1)
LIVE_STEPS = (STEP_LIVE - 1) + frac_in_row(EQUITY, STEP_LIVE - 1)
LIVE_PCT = int(math.floor(frac_in_row(EQUITY, STEP_LIVE - 1) * 100 + 0.5))


# ---------- draw ----------

def main():
    img = Image.new("RGBA", (px(W), px(H)), BG + (255,))
    d = ImageDraw.Draw(img)

    # --- top bar ---
    logo = render_logo(px(30))
    img.paste(logo, (px(24), px(30) - logo.size[1] // 2), logo)
    text(d, W / 2, 30, "Trade Plan", 17, "Bold", TXT, "mm")
    pill(d, W - 24, 30, f"STEP {STEP_BAL} / 17", 9.5, WARN, (26, 19, 5), padx=10, h=22, align="right")

    text(d, 24, 58, "The plan, the ladder and the paper trades.", 10.5, "Regular", DIM)
    text(d, W - 24, 58, "Read only from your E8 account", 10, "Regular", DIM2, "rm")

    # --- summary card ---
    d.rounded_rectangle([px(24), px(78), px(W - 24), px(196)], radius=px(16), fill=CARD, outline=LINE, width=max(1, px(1)))
    text(d, 40, 100, "PLAN STEP", 8.6, "SemiBold", DIM)
    f_big = F(26, "ExtraBold")
    text(d, 40, 124, str(STEP_BAL), 26, "ExtraBold", TXT)
    x_after = 40 + d.textlength(str(STEP_BAL), font=f_big) / P + 5
    text(d, x_after, 127, "/ 17", 12, "Medium", DIM)
    x_live = x_after + d.textlength("/ 17", font=F(12, "Medium")) / P + 10
    pill(d, x_live, 125, f"LIVE STEP {STEP_LIVE}", 8.6, mix(CARD, BLUE1, 0.22), LAV, outline=BLUE1, padx=8, h=19)
    text(d, 40, 149, f"Closed into step {STEP_BAL} \u00b7 live progress in step {STEP_LIVE}", 9.6, "Regular", DIM2)

    d.line([px(238), px(94), px(238), px(146)], fill=LINE, width=max(1, px(1)))
    text(d, 254, 102, "BALANCE \u00b7 CLOSED", 8.4, "SemiBold", DIM)
    text(d, 254, 124, money(BALANCE), 15.5, "SemiBold", TXT)
    text(d, 396, 102, "EQUITY \u00b7 LIVE", 8.4, "SemiBold", LAV)
    text(d, 396, 124, money(EQUITY), 15.5, "SemiBold", TXT)
    text(d, 510, 102, "OPEN P&L", 8.4, "SemiBold", DIM)
    text(d, 510, 124, signed(OPEN_PNL), 15.5, "SemiBold", GREEN)

    # two-layer bar: solid = closed balance, wave = live equity
    bx0, bx1, byc, bh = 40.0, 600.0, 163.0, 8.0
    d.rounded_rectangle([px(bx0), px(byc - bh / 2), px(bx1), px(byc + bh / 2)], radius=px(bh / 2),
                        fill=CARD2, outline=LINE, width=max(1, px(1)))
    fx0, fy0, fh = bx0 + 1.5, byc - 2.5, 5.0
    fw = (bx1 - bx0) - 3.0
    w_closed = fw * CLOSED_STEPS / 17.0
    w_live = fw * LIVE_STEPS / 17.0 - w_closed
    if w_closed > 0.5:
        img.alpha_composite(grad_strip(px(w_closed), px(fh), BLUE1, BLUE2, 0.96, 0.86), (px(fx0), px(fy0)))
    if w_live > 0.5:
        ws, edges = wave_partial_strip(px(w_live - 1.6), px(fh), BLUE2, mix(BLUE2, WHITE, 0.25),
                                       0.62, 0.44, amp_dp=1.5, wl_dp=11.0, soft_dp=2.0, phase=1.1)
        img.alpha_composite(ws, (px(fx0 + w_closed), px(fy0)))
    d.rounded_rectangle([px(bx0), px(byc - bh / 2), px(bx1), px(byc + bh / 2)], radius=px(bh / 2),
                        outline=LINE, width=max(1, px(1)))
    text(d, 40, 182, "Solid = closed balance", 9.0, "Regular", DIM2)
    text(d, 600, 182, "Wave = live equity (open P&L)", 9.0, "Regular", LAV, "rm")

    # --- ladder heading ---
    text(d, 24, 219, "Ladder", 14, "ExtraBold", TXT)
    text(d, W - 24, 220, "17 steps \u00b7 +0.5% per step \u00b7 lots at TP 50 / 375 / 250 pips", 9.6, "Regular", DIM2, "rm")

    # --- table card ---
    cap_t, hdr_h, row_h, n_rows = 232.0, 34.0, 45.0, 8
    t0 = cap_t + hdr_h
    t1 = t0 + row_h * n_rows
    d.rounded_rectangle([px(24), px(cap_t), px(W - 24), px(t1)], radius=px(16), fill=CARD, outline=LINE, width=max(1, px(1)))

    R_TARGET, R_PROFIT, R_TP1, R_TP2, R_TP3 = 178.0, 266.0, 338.0, 410.0, 482.0
    MARK_X = 496.0
    IX0, IX1 = 25.0, W - 25.0
    IW = IX1 - IX0

    hy = cap_t + hdr_h / 2.0 - 0.5
    text(d, 36, hy, "STEP", 8.2, "SemiBold", DIM)
    text(d, R_TARGET, hy, "TARGET BALANCE", 8.2, "SemiBold", DIM, "rm")
    text(d, R_PROFIT, hy, "PROFIT", 8.2, "SemiBold", DIM, "rm")
    text(d, R_TP1, hy, "LOTS TP1", 8.2, "SemiBold", DIM, "rm")
    text(d, R_TP2, hy, "LOTS TP2", 8.2, "SemiBold", DIM, "rm")
    text(d, R_TP3, hy, "LOTS TP3", 8.2, "SemiBold", DIM, "rm")
    text(d, MARK_X, hy, "MARK", 8.2, "SemiBold", DIM)
    d.line([px(IX0), px(t0), px(IX1), px(t0)], fill=LINE, width=max(1, px(1)))

    for i, row in enumerate(LADDER):
        n = row["n"]
        st = STATE[n]
        y0 = t0 + i * row_h
        mid = y0 + row_h / 2.0
        bottom = y0 + row_h
        row_h_px = px(row_h)

        # fills
        if st == "done":
            img.alpha_composite(grad_strip(px(IW), row_h_px, BLUE1, BLUE2, 0.27, 0.055), (px(IX0), px(y0)))
            img.alpha_composite(grad_strip(px(3.0), row_h_px, BLUE1, BLUE2, 0.95, 0.70), (px(IX0), px(y0)))
        elif st == "floating":
            f_solid = frac_in_row(BALANCE, i)
            ws_px = px(IW * f_solid)
            if ws_px > 0:
                img.alpha_composite(grad_strip(ws_px, row_h_px, BLUE1, BLUE2, 0.50, 0.38), (px(IX0), px(y0)))
            wv_px = px(IW) - ws_px
            img.alpha_composite(grad_strip(wv_px, row_h_px, BLUE1, BLUE2, 0.21, 0.085), (px(IX0) + ws_px, px(y0)))
            stripes = stripe_layer(IW, row_h, [IW * c for c in (0.36, 0.56, 0.76, 0.93)],
                                   row_h * 0.55, row_h * 0.30, mix(BLUE2, WHITE, 0.45), 26)
            img.alpha_composite(stripes, (px(IX0), px(y0)))
        elif st == "current":
            f_live = frac_in_row(EQUITY, i)
            strip, edges = wave_partial_strip(px(IW * f_live - 0.8), row_h_px, BLUE1, BLUE2,
                                              0.42, 0.24, amp_dp=4.4, wl_dp=22.0, soft_dp=5.0, phase=0.7)
            img.alpha_composite(strip, (px(IX0), px(y0)))
            stripes = stripe_layer(IW, row_h, [IW * f_live * 0.52], row_h * 0.52, row_h * 0.28,
                                   mix(BLUE2, WHITE, 0.45), 28)
            img.alpha_composite(stripes, (px(IX0), px(y0)))
            img.alpha_composite(edge_layer(strip.size[0], row_h_px, edges), (px(IX0), px(y0)))

        # text and marks
        if st == "done":
            text(d, 36, mid, str(n), 12.5, "ExtraBold", TXT)
            check_circle(d, 66, mid, 8.0, filled=True)
            text(d, R_TARGET, mid, money(row["target"]), 12, "SemiBold", TXT, "rm")
            text(d, R_PROFIT, mid, money(row["profit"]), 11.4, "Medium", TXT, "rm")
            for xx, lv in ((R_TP1, row["lots"][0]), (R_TP2, row["lots"][1]), (R_TP3, row["lots"][2])):
                text(d, xx, mid, lots(lv), 11.4, "Medium", TXT, "rm")
        elif st == "floating":
            text(d, 36, mid, str(n), 12.5, "ExtraBold", TXT)
            check_circle(d, 66, mid, 8.0, filled=False)
            text(d, R_TARGET, mid, money(row["target"]), 12, "SemiBold", TXT, "rm")
            text(d, R_PROFIT, mid, money(row["profit"]), 11.4, "Medium", TXT, "rm")
            for xx, lv in ((R_TP1, row["lots"][0]), (R_TP2, row["lots"][1]), (R_TP3, row["lots"][2])):
                text(d, xx, mid, lots(lv), 11.4, "Medium", TXT, "rm")
            pill(d, MARK_X, mid, "FLOATING", 8.2, mix(CARD, BLUE1, 0.22), LAV, outline=BLUE1, padx=8, h=19)
        elif st == "current":
            f_b = F(12.5, "ExtraBold")
            text(d, 36, mid, str(n), 12.5, "ExtraBold", TXT)
            nx = 36 + d.textlength(str(n), font=f_b) / P + 6
            d.polygon([(px(nx), px(mid)), (px(nx + 8.5), px(mid - 4.0)), (px(nx + 8.5), px(mid + 4.0))], fill=SKY)
            text(d, R_TARGET, mid, money(row["target"]), 12, "SemiBold", TXT, "rm")
            text(d, R_PROFIT, mid, money(row["profit"]), 11.4, "Medium", TXT, "rm")
            for xx, lv in ((R_TP1, row["lots"][0]), (R_TP2, row["lots"][1]), (R_TP3, row["lots"][2])):
                text(d, xx, mid, lots(lv), 11.4, "Medium", TXT, "rm")
            pill(d, MARK_X, mid, f"LIVE {LIVE_PCT}%", 8.2, mix(CARD, BLUE2, 0.16), SKY2,
                 outline=(56, 189, 248), padx=8, h=19)
        else:
            text(d, 36, mid, str(n), 12.5, "ExtraBold", DIM2)
            text(d, R_TARGET, mid, money(row["target"]), 12, "SemiBold", DIM2, "rm")
            text(d, R_PROFIT, mid, money(row["profit"]), 11.4, "Medium", DIM2, "rm")
            for xx, lv in ((R_TP1, row["lots"][0]), (R_TP2, row["lots"][1]), (R_TP3, row["lots"][2])):
                text(d, xx, mid, lots(lv), 11.4, "Medium", DIM2, "rm")
            if n == 8:
                text(d, MARK_X, mid, "1 MONTH", 8.8, "SemiBold", DIM2)

        if i < n_rows - 1:
            d.line([px(IX0), px(bottom), px(IX1), px(bottom)], fill=LINE2, width=max(1, px(1)))

    # --- legend card ---
    ly0, ly1 = 644.0, 762.0
    d.rounded_rectangle([px(24), px(ly0), px(W - 24), px(ly1)], radius=px(16), fill=CARD, outline=LINE, width=max(1, px(1)))
    text(d, 40, ly0 + 17, "ROW STATES", 8.6, "SemiBold", DIM)

    sw_x0, sw_x1 = 40.0, 98.0
    rows = [
        ("COMPLETED", "the closed balance has passed this target. Locked.", "done"),
        ("FLOATING", "live equity has passed it; the closed balance has not. It can drop back.", "floating"),
        ("CURRENT", "live progress is inside this row. Solid = closed. Wave = live.", "current"),
    ]
    for j, (name, desc, kind) in enumerate(rows):
        cy = ly0 + 42 + j * 26
        if kind == "done":
            d.rounded_rectangle([px(sw_x0), px(cy - 9), px(sw_x1), px(cy + 9)], radius=px(5),
                                fill=mix(CARD, BLUE1, 0.30))
            check_circle(d, sw_x0 + 13, cy, 6.2, filled=True)
        elif kind == "floating":
            base_c = mix(CARD, mix(BLUE1, BLUE2, 0.45), 0.18)
            d.rounded_rectangle([px(sw_x0), px(cy - 9), px(sw_x1), px(cy + 9)], radius=px(5), fill=base_c)
            d.polygon([(px(sw_x0 + 34), px(cy - 9)), (px(sw_x0 + 42), px(cy - 9)),
                       (px(sw_x0 + 36), px(cy + 9)), (px(sw_x0 + 28), px(cy + 9))],
                      fill=mix(base_c, WHITE, 0.14))
            check_circle(d, sw_x0 + 13, cy, 6.2, filled=False)
        else:
            d.rounded_rectangle([px(sw_x0), px(cy - 9), px(sw_x1), px(cy + 9)], radius=px(5),
                                fill=CARD2, outline=LINE, width=max(1, px(1)))
            d.rounded_rectangle([px(sw_x0 + 1), px(cy - 8), px(sw_x0 + 34), px(cy + 8)], radius=px(4),
                                fill=mix(CARD, BLUE1, 0.38))
            d.rectangle([px(sw_x0 + 32), px(cy - 8), px(sw_x0 + 34.5), px(cy + 8)], fill=SKY)
        f1, f2 = F(10.2, "Bold"), F(10.2, "Regular")
        d.text((px(112), px(cy)), name, font=f1, fill=LAV, anchor="lm")
        nw = d.textlength(name, font=f1) / P
        d.text((px(112 + nw + 7), px(cy)), "\u2014 " + desc, font=f2, fill=DIM, anchor="lm")

    # --- footer ---
    text(d, 24, 782, f"Preview only \u00b7 sample data: balance {money(BALANCE)} \u00b7 equity {money(EQUITY)} \u00b7 open P&L {signed(OPEN_PNL)}", 9.4, "Regular", DIM2)
    text(d, 24, 798, "Dark violet page theme. On the page, the wave moves when equity updates and a sweep runs when a step completes.", 9.4, "Regular", DIM2)
    text(d, 24, 814, "Not in the app or the web page yet. Not financial advice.", 9.4, "Regular", DIM2)

    out = img.convert("RGB").resize((W * OUT_SCALE, H * OUT_SCALE), Image.LANCZOS)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.save(OUT, "PNG", optimize=True)
    print("saved", OUT, out.size, os.path.getsize(OUT), "bytes")
    print("steps:", {k: STATE[k] for k in sorted(STATE)}, "balance step", STEP_BAL, "live step", STEP_LIVE,
          "live pct", LIVE_PCT)


if __name__ == "__main__":
    main()
