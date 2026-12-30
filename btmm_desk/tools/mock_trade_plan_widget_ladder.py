#!/usr/bin/env python3
"""Preview only: Trade Plan widget (full 4x6 card + mini 2x2 card) with the
progress look: completed rows (blue gradient + blue check), floating rows
(wave fill + outline check), current row (wave 40% + wavy edge + marker),
plus the live equity strip (BAL / EQ / open P&L, STEP / LIVE pills, bar).

Sample data: balance $507,900, equity $513,650. Dark violet widget theme.
No app or web page code changes. Writes shots/preview_trade_plan_widget.png.
Not financial advice.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mock_trade_plan_ladder as B  # noqa: E402

OUT = os.path.join(B.ROOT, "shots", "preview_trade_plan_widget.png")

CW, CH = 640, 560
P = B.P
OUT_SCALE = B.OUT_SCALE

BG = (13, 11, 24)
CARD = (24, 20, 43)
CARD2 = (17, 14, 34)
LINE = (44, 37, 71)
TXT = (241, 238, 255)
DIM = (167, 159, 200)
DIM2 = (142, 134, 172)
AMBER = (251, 191, 36)
AMBER2 = (245, 158, 11)
GREEN = (52, 211, 153)
WHITE = (255, 255, 255)
BLUE1, BLUE2, SKY, LAV = B.BLUE1, B.BLUE2, B.SKY, B.LAV
ACC1, ACC2 = (139, 92, 246), (236, 72, 153)      # accent pill 8B5CF6 -> EC4899
STATE_BG, STATE_FG = (46, 158, 68), (126, 226, 168)  # green sync chip (BG_GREEN / FG_GREEN)
GRID = B.mix(LINE, SKY, 0.14)

# 17-step ladder, same maths as alerts/trade_plan.mjs
BASEV = 500000.0
TPS = [50, 375, 250]
ROWS = []
_prev = BASEV
for _n in range(1, 18):
    _t = BASEV * (1.005 ** _n)
    _p = _t - _prev
    ROWS.append({"n": _n, "target": _t, "profit": _p, "lots": [_p / (10 * tp) for tp in TPS],
                 "mark": "1MONTH" if _n == 8 else "2MONTH" if _n == 17 else ""})
    _prev = _t

BAL = 507900.0
EQ = 513650.0
OPN = EQ - BAL
STEP_BAL = B.STEP_BAL      # 4
STEP_LIVE = B.STEP_LIVE    # 6
LIVE_PCT = B.LIVE_PCT      # 40
CLOSED_STEPS = B.CLOSED_STEPS
LIVE_STEPS = B.LIVE_STEPS


def frac(row, v):
    start = BASEV * (1.005 ** (row["n"] - 1))
    end = row["target"]
    return max(0.0, min(1.0, (v - start) / (end - start)))


STATE = {}
for _r in ROWS:
    _n = _r["n"]
    if _r["target"] <= BAL:
        STATE[_n] = "done"
    elif _r["target"] <= EQ:
        STATE[_n] = "floating"
    elif _n == STEP_LIVE:
        STATE[_n] = "current"
    else:
        STATE[_n] = "future"


def px(v):
    return int(round(v * P))


def wcheck(d, cx, cy, r, filled):
    box = [px(cx - r), px(cy - r), px(cx + r), px(cy + r)]
    if filled:
        d.ellipse(box, fill=B.mix(BLUE1, BLUE2, 0.42))
        ck = WHITE
        lw = max(0.95, r * 0.34)
    else:
        d.ellipse(box, outline=SKY, width=max(1, px(0.95)))
        ck = SKY
        lw = max(0.85, r * 0.30)
    B.rline(d, [(cx - 0.40 * r, cy + 0.03 * r), (cx - 0.10 * r, cy + 0.34 * r),
                (cx + 0.42 * r, cy - 0.32 * r)], ck, lw)


def make_bg():
    small = Image.new("RGB", (CW, CH), BG)
    glow = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([420, -180, 900, 240], fill=(139, 92, 246, 120))
    gd.ellipse([-160, 330, 320, 760], fill=(34, 211, 238, 70))
    gd.ellipse([520, 300, 880, 640], fill=(236, 72, 153, 58))
    glow = glow.filter(ImageFilter.GaussianBlur(85))
    small = Image.alpha_composite(small.convert("RGBA"), glow).convert("RGB")
    return small.resize((CW * P, CH * P), Image.BICUBIC).convert("RGBA")


def main():
    img = make_bg()
    d = ImageDraw.Draw(img)

    def grad_pill(x, y, w, h, c1, c2):
        wpx, hpx = px(w), px(h)
        strip = B.grad_strip(wpx, hpx, c1, c2, 1.0, 1.0)
        mask = Image.new("L", (wpx, hpx), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, wpx - 1, hpx - 1], radius=hpx // 2, fill=255)
        strip.putalpha(mask)
        img.alpha_composite(strip, (px(x), px(y)))

    def chip(x, y, label, size, weight, fg, bg=None, outline=None, padx=5.0, h=12.0, align="left", caret=False):
        f = B.F(size, weight)
        tw = d.textlength(label, font=f) / P
        cw = 5.0 if caret else 0.0
        w = tw + 2 * padx + cw
        if align == "right":
            x0 = x - w
        elif align == "center":
            x0 = x - w / 2.0
        else:
            x0 = x
        x1 = x0 + w
        ow = max(1, px(0.95)) if outline else 0
        d.rounded_rectangle([px(x0), px(y - h / 2.0), px(x1), px(y + h / 2.0)],
                            radius=px(h / 2.0), fill=bg, outline=outline, width=ow)
        if caret:
            d.text((px(x0 + padx), px(y - 0.25)), label, font=f, fill=fg, anchor="lm")
            tx = x0 + padx + tw + 1.2
            d.polygon([(px(tx), px(y - 2.1)), (px(tx + 3.8), px(y - 2.1)), (px(tx + 1.9), px(y + 1.9))], fill=fg)
        else:
            d.text((px((x0 + x1) / 2.0), px(y - 0.25)), label, font=f, fill=fg, anchor="mm")
        return x0, x1

    # ---------- page title ----------
    B.text(d, 24, 27, "Trade Plan widget \u00b7 new look preview", 17, "Bold", TXT)
    B.text(d, 24, 48, f"Sample data \u00b7 balance {B.money(BAL)} \u00b7 equity {B.money(EQ)} \u00b7 open P&L {B.signed(OPN)} \u00b7 same numbers as the page preview",
           10.2, "Regular", DIM)

    # =====================================================================
    # full card 4x6: 270 x 420 dp at (24, 70)
    # =====================================================================
    ox, oy = 24.0, 70.0
    d.rounded_rectangle([px(ox), px(oy), px(ox + 270), px(oy + 420)], radius=px(14),
                        fill=CARD, outline=LINE, width=max(1, px(1)))
    CX0, CX1 = 8.0, 262.0
    IW = CX1 - CX0  # 254

    # 1. title + account chip (green = sync ok, as in the real widget)
    B.text(d, ox + CX0, oy + 15, "PROP FUNDING TRADE PLAN", 9.2, "Bold", AMBER)
    chip(ox + CX1, oy + 15, "SIM DEMO", 8.0, "Bold", STATE_FG, bg=STATE_BG, padx=5.0, h=13.0, align="right", caret=True)

    # 2. DEPOSIT + CHANGE cells (little triangles drawn as shapes: the font has no \u25b6 \u25c0 glyphs)
    B.text(d, ox + CX0, oy + 32, "DEPOSIT $500,000", 8.0, "Bold", TXT)
    fch = B.F(7.2, "Bold")
    wc1 = d.textlength("CHANGE", font=fch) / P
    wc2 = d.textlength("0.005", font=fch) / P
    tri_w, gapc = 4.2, 2.6
    total_c = wc1 + gapc + tri_w + gapc + wc2 + gapc + tri_w
    xc = ox + CX1 - total_c
    yc = oy + 32
    B.text(d, xc, yc, "CHANGE", 7.2, "Bold", AMBER)
    t1 = xc + wc1 + gapc
    d.polygon([(px(t1), px(yc - 2.4)), (px(t1 + tri_w), px(yc)), (px(t1), px(yc + 2.4))], fill=AMBER)
    xc2 = t1 + tri_w + gapc
    B.text(d, xc2, yc, "0.005", 7.2, "Bold", AMBER)
    t2 = xc2 + wc2 + gapc
    d.polygon([(px(t2 + tri_w), px(yc - 2.4)), (px(t2), px(yc)), (px(t2 + tri_w), px(yc + 2.4))], fill=AMBER)
    sx = ox + CX1 - total_c - 6
    d.line([px(sx), px(oy + 26), px(sx), px(oy + 38)], fill=LINE, width=max(1, px(1)))

    # 3. TP row (blue pill, tap = next TP preset)
    grad_pill(ox + CX0, oy + 41.5, IW, 13.5, BLUE1, BLUE2)
    B.text(d, ox + CX0 + 5, oy + 48.0, "TP 50 | 375 | 250  \u00b7  Forex | Index | N/A", 7.5, "Bold", WHITE)

    # 4. live equity strip (new): BAL / EQ / open P&L, STEP + LIVE pills, two-layer bar
    ly = oy + 63.4
    x = ox + CX0
    s1 = f"BAL {B.money(BAL)}"
    B.text(d, x, ly, s1, 6.6, "Bold", TXT)
    x += d.textlength(s1, font=B.F(6.6, "Bold")) / P + 6
    s2 = f"EQ {B.money(EQ)}"
    B.text(d, x, ly, s2, 6.6, "Bold", LAV)
    x += d.textlength(s2, font=B.F(6.6, "Bold")) / P + 5
    B.text(d, x, ly, B.signed(OPN), 6.6, "Bold", GREEN)
    bx0, _ = chip(ox + CX1, ly, f"LIVE {STEP_LIVE} \u00b7 {LIVE_PCT}%", 6.3, "Bold", LAV,
                  bg=B.mix(CARD, BLUE1, 0.22), outline=BLUE1, padx=4.5, h=11.5, align="right")
    ax0, _ = chip(bx0 - 3, ly, f"STEP {STEP_BAL} / 17", 6.3, "Bold", (26, 19, 5), bg=AMBER,
                  padx=4.5, h=11.5, align="right")

    by = oy + 70.6
    bh = 4.6
    d.rounded_rectangle([px(ox + CX0), px(by), px(ox + CX1), px(by + bh)], radius=px(bh / 2),
                        fill=CARD2, outline=LINE, width=max(1, px(0.9)))
    fy, fh, fx, fw = by + 1.1, bh - 2.2, ox + CX0 + 1.2, IW - 2.4
    wc = fw * CLOSED_STEPS / 17.0
    wl = fw * LIVE_STEPS / 17.0 - wc
    img.alpha_composite(B.grad_strip(px(wc), px(fh), BLUE1, BLUE2, 0.96, 0.86), (px(fx), px(fy)))
    ws, edges = B.wave_partial_strip(px(max(0.2, wl - 0.8)), px(fh), BLUE2, B.mix(BLUE2, WHITE, 0.25),
                                     0.62, 0.44, amp_dp=0.9, wl_dp=7.0, soft_dp=1.2, phase=1.1)
    img.alpha_composite(ws, (px(fx + wc), px(fy)))
    d.rounded_rectangle([px(ox + CX0), px(by), px(ox + CX1), px(by + bh)], radius=px(bh / 2),
                        outline=LINE, width=max(1, px(0.9)))

    # 5. rows (all 17 steps)
    rows_y0, rows_y1 = oy + 80.0, oy + 396.0
    rh = (rows_y1 - rows_y0) / 17.0
    wts = [0.85, 0.72, 1.9, 1.45, 1.2, 1.2, 1.2]
    unit = (IW - 6) / sum(wts)
    cols = []
    cx = 0.0
    for wv in wts:
        cols.append((cx, cx + wv * unit))
        cx += wv * unit + 1.0
    ah = px(rh)

    for i, row in enumerate(ROWS):
        n = row["n"]
        st = STATE[n]
        y0 = rows_y0 + i * rh
        mid = y0 + rh / 2.0
        yb = y0 + rh

        if st == "done":
            img.alpha_composite(B.grad_strip(px(IW), ah, BLUE1, BLUE2, 0.28, 0.055), (px(ox + CX0), px(y0)))
            img.alpha_composite(B.grad_strip(px(1.6), ah, BLUE1, BLUE2, 0.95, 0.72), (px(ox + CX0), px(y0)))
        elif st == "floating":
            ws_dp = IW * frac(row, BAL)
            if ws_dp > 0.05:
                img.alpha_composite(B.grad_strip(px(ws_dp), ah, BLUE1, BLUE2, 0.50, 0.38), (px(ox + CX0), px(y0)))
            img.alpha_composite(B.grad_strip(px(IW - ws_dp), ah, BLUE1, BLUE2, 0.22, 0.085), (px(ox + CX0 + ws_dp), px(y0)))
            img.alpha_composite(B.stripe_layer(IW, rh, [IW * 0.58, IW * 0.86], 11.0, 6.5,
                                               B.mix(BLUE2, WHITE, 0.45), 30), (px(ox + CX0), px(y0)))
        elif st == "current":
            img.alpha_composite(B.grad_strip(px(IW), ah, BLUE1, BLUE2, 0.085, 0.02), (px(ox + CX0), px(y0)))
            fl = frac(row, EQ)
            strip, sedges = B.wave_partial_strip(px(IW * fl - 0.6), ah, BLUE1, BLUE2, 0.44, 0.26,
                                                 amp_dp=2.3, wl_dp=11.5, soft_dp=2.8, phase=0.7)
            img.alpha_composite(strip, (px(ox + CX0), px(y0)))
            img.alpha_composite(B.stripe_layer(IW, rh, [IW * fl * 0.50], 9.5, 5.5,
                                               B.mix(BLUE2, WHITE, 0.45), 30), (px(ox + CX0), px(y0)))
            img.alpha_composite(B.edge_layer(strip.size[0], ah, sedges), (px(ox + CX0), px(y0)))

        # cell lines
        for k in range(6):
            gx = ox + CX0 + cols[k][1] + 0.5
            d.line([px(gx), px(y0 + 1.0), px(gx), px(yb - 1.0)], fill=GRID, width=max(1, px(0.7)))

        # month mark
        if row["mark"]:
            B.text(d, ox + CX0 + cols[0][0] + 1.6, mid, row["mark"], 6.0, "Bold", AMBER)

        fut = st == "future"
        col_txt = DIM2 if fut else TXT
        num_w = "ExtraBold" if st == "current" else ("SemiBold" if not fut else "Medium")
        sxl, sxr = cols[1]
        B.text(d, ox + CX0 + sxr - 3.4, mid, str(n), 7.0, num_w, col_txt, "rm")
        if st == "done":
            wcheck(d, ox + CX0 + sxl + 5.6, mid, 3.4, True)
        elif st == "floating":
            wcheck(d, ox + CX0 + sxl + 5.6, mid, 3.3, False)
        elif st == "current":
            tx = ox + CX0 + sxl + 3.2
            d.polygon([(px(tx), px(mid)), (px(tx + 5.4), px(mid - 3.0)), (px(tx + 5.4), px(mid + 3.0))], fill=SKY)
        num_w2 = "Bold" if st == "current" else ("SemiBold" if not fut else "Medium")
        B.text(d, ox + CX0 + cols[2][1] - 2.4, mid, B.money(row["target"]), 7.0, num_w2, col_txt, "rm")
        B.text(d, ox + CX0 + cols[3][1] - 2.4, mid, B.money(row["profit"]), 7.0, num_w2, col_txt, "rm")
        for k in (4, 5, 6):
            B.text(d, ox + CX0 + cols[k][1] - 2.4, mid, B.lots(row["lots"][k - 4]), 6.6,
                   "SemiBold" if not fut else "Medium", col_txt, "rm")

        if i < 16:
            d.line([px(ox + CX0), px(yb), px(ox + CX1), px(yb)], fill=GRID, width=max(1, px(0.7)))

    # 6. buttons
    by2, bh2, gap = oy + 398.0, 13.2, 2.0
    ub = (IW - 2 * gap) / 3.4
    ws1, wr1, wh1 = ub, ub * 1.45, ub * 0.95
    xs = ox + CX0
    grad_pill(xs, by2, ws1, bh2, ACC1, ACC2)
    B.text(d, xs + ws1 / 2, by2 + bh2 / 2 - 0.2, "SYNC NOW", 7.1, "Bold", WHITE, "mm")
    xs += ws1 + gap
    grad_pill(xs, by2, wr1, bh2, AMBER, AMBER2)
    B.text(d, xs + wr1 / 2, by2 + bh2 / 2 - 0.2, "RESET LOG", 7.2, "Bold", (13, 11, 24), "mm")
    xs += wr1 + gap
    grad_pill(xs, by2, wh1, bh2, BLUE1, BLUE2)
    B.text(d, xs + wh1 / 2, by2 + bh2 / 2 - 0.2, "HISTORY", 7.1, "Bold", TXT, "mm")

    # =====================================================================
    # mini card 2x2: 110 x 110 dp at (310, 70)
    # =====================================================================
    mx, my = 310.0, 70.0
    d.rounded_rectangle([px(mx), px(my), px(mx + 110), px(my + 110)], radius=px(14),
                        fill=CARD, outline=LINE, width=max(1, px(1)))
    IX0, IX1, IWM = 5.0, 105.0, 100.0
    B.text(d, mx + IX0, my + 11.5, "PROP FUNDING", 6.9, "Bold", AMBER)
    chip(mx + IX1, my + 11.5, "SIM DEMO", 6.0, "Bold", STATE_FG, bg=STATE_BG, padx=3.2, h=10.2, align="right", caret=True)
    B.text(d, mx + IX0, my + 23.0, "DEPOSIT $500,000", 6.3, "Bold", TXT)
    grad_pill(mx + IX0, my + 29.5, IWM, 10.5, BLUE1, BLUE2)
    B.text(d, mx + IX0 + IWM / 2, my + 34.6, "TP 50 | 375 | 250", 5.9, "Bold", WHITE, "mm")

    ry0, ry1 = my + 43.0, my + 86.0
    mrh = (ry1 - ry0) / 2.0
    mwts = [0.62, 1.5, 0.85]
    munit = (IWM - 2) / sum(mwts)
    mcols = []
    mcx = 0.0
    for wv in mwts:
        mcols.append((mcx, mcx + wv * munit))
        mcx += wv * munit + 1.0
    mah = px(mrh)

    for j, n in enumerate((5, 6)):
        row = ROWS[n - 1]
        st = STATE[n]
        y0 = ry0 + j * mrh
        mid = y0 + mrh / 2.0
        yb = y0 + mrh
        if st == "floating":
            img.alpha_composite(B.grad_strip(px(IWM), mah, BLUE1, BLUE2, 0.22, 0.085), (px(mx + IX0), px(y0)))
            img.alpha_composite(B.stripe_layer(IWM, mrh, [IWM * 0.60, IWM * 0.88], 8.5, 5.0,
                                               B.mix(BLUE2, WHITE, 0.45), 30), (px(mx + IX0), px(y0)))
        else:
            img.alpha_composite(B.grad_strip(px(IWM), mah, BLUE1, BLUE2, 0.09, 0.02), (px(mx + IX0), px(y0)))
            fl = frac(row, EQ)
            strip, sedges = B.wave_partial_strip(px(IWM * fl - 0.4), mah, BLUE1, BLUE2, 0.46, 0.26,
                                                 amp_dp=2.0, wl_dp=10.0, soft_dp=2.4, phase=0.7)
            img.alpha_composite(strip, (px(mx + IX0), px(y0)))
            img.alpha_composite(B.stripe_layer(IWM, mrh, [IWM * fl * 0.5], 8.0, 4.6,
                                               B.mix(BLUE2, WHITE, 0.45), 30), (px(mx + IX0), px(y0)))
            img.alpha_composite(B.edge_layer(strip.size[0], mah, sedges), (px(mx + IX0), px(y0)))
        for k in range(2):
            gx = mx + IX0 + mcols[k][1] + 0.5
            d.line([px(gx), px(y0 + 1.0), px(gx), px(yb - 1.0)], fill=GRID, width=max(1, px(0.7)))
        sxl, sxr = mcols[0]
        B.text(d, mx + IX0 + sxr - 2.8, mid, str(n), 6.8, "ExtraBold" if st == "current" else "Bold", TXT, "rm")
        if st == "floating":
            wcheck(d, mx + IX0 + sxl + 5.0, mid, 3.1, False)
        else:
            tx = mx + IX0 + sxl + 2.7
            d.polygon([(px(tx), px(mid)), (px(tx + 4.9), px(mid - 2.7)), (px(tx + 4.9), px(mid + 2.7))], fill=SKY)
        B.text(d, mx + IX0 + mcols[1][1] - 2.2, mid, B.money(row["target"]), 6.8,
               "ExtraBold" if st == "current" else "SemiBold", TXT, "rm")
        B.text(d, mx + IX0 + mcols[2][1] - 2.2, mid, B.lots(row["lots"][0]), 6.8,
               "ExtraBold" if st == "current" else "SemiBold", TXT, "rm")
        if j == 0:
            d.line([px(mx + IX0), px(yb), px(mx + IX1), px(yb)], fill=GRID, width=max(1, px(0.7)))

    by3, bh3, gapm = my + 90.0, 11.0, 1.5
    ub2 = (IWM - gapm) / 2.15
    ws2, wr2 = ub2, ub2 * 1.15
    grad_pill(mx + IX0, by3, ws2, bh3, ACC1, ACC2)
    B.text(d, mx + IX0 + ws2 / 2, by3 + bh3 / 2 - 0.2, "SYNC", 5.9, "Bold", WHITE, "mm")
    grad_pill(mx + IX0 + ws2 + gapm, by3, wr2, bh3, AMBER, AMBER2)
    B.text(d, mx + IX0 + ws2 + gapm + wr2 / 2, by3 + bh3 / 2 - 0.2, "RESET", 5.9, "Bold", (13, 11, 24), "mm")

    # ---------- captions under the cards ----------
    B.text(d, 24, 508, "Full card \u00b7 4\u00d76 \u00b7 270 \u00d7 420 dp \u00b7 all 17 steps fit", 10.2, "SemiBold", TXT)
    B.text(d, 24, 523, "Done 1\u20133 \u00b7 floating 4\u20135 \u00b7 live 40% in step 6 \u00b7 future 7\u201317 plain", 9.2, "Regular", DIM2)
    B.text(d, mx, 196, "Mini card \u00b7 2\u00d72 \u00b7 110 \u00d7 110 dp", 10.2, "SemiBold", TXT)
    B.text(d, mx, 211, "2 rows around the live step: 5 floating, 6 current", 9.2, "Regular", DIM2)

    # ---------- legend card (right column) ----------
    lx0, lx1, ly0, ly1 = 310.0, 616.0, 232.0, 440.0
    d.rounded_rectangle([px(lx0), px(ly0), px(lx1), px(ly1)], radius=px(16), fill=CARD, outline=LINE, width=max(1, px(1)))
    B.text(d, 326, 250, "ROW STATES", 8.6, "SemiBold", DIM)
    items = [
        ("COMPLETED", "Closed balance passed it. Locked.", "done"),
        ("FLOATING", "Live equity passed it. Can drop back.", "floating"),
        ("CURRENT", "Live progress here. Solid closed, wave live.", "current"),
    ]
    for j, (name, desc, kind) in enumerate(items):
        y = 274.0 + j * 34.0
        sw0, sw1, sy0, sy1 = 326.0, 378.0, y, y + 14.0
        cy = (sy0 + sy1) / 2.0
        if kind == "done":
            d.rounded_rectangle([px(sw0), px(sy0), px(sw1), px(sy1)], radius=px(4.5), fill=B.mix(CARD, BLUE1, 0.30))
            wcheck(d, sw0 + 9.5, cy, 4.9, True)
        elif kind == "floating":
            base_c = B.mix(CARD, B.mix(BLUE1, BLUE2, 0.45), 0.18)
            d.rounded_rectangle([px(sw0), px(sy0), px(sw1), px(sy1)], radius=px(4.5), fill=base_c)
            d.polygon([(px(sw0 + 28), px(sy0)), (px(sw0 + 35), px(sy0)), (px(sw0 + 30), px(sy1)), (px(sw0 + 23), px(sy1))],
                      fill=B.mix(base_c, WHITE, 0.14))
            wcheck(d, sw0 + 9.5, cy, 4.9, False)
        else:
            d.rounded_rectangle([px(sw0), px(sy0), px(sw1), px(sy1)], radius=px(4.5), fill=CARD2, outline=LINE, width=max(1, px(1)))
            d.rounded_rectangle([px(sw0 + 1), px(sy0 + 1), px(sw0 + 30), px(sy1 - 1)], radius=px(3.5), fill=B.mix(CARD, BLUE1, 0.38))
            d.rectangle([px(sw0 + 28.5), px(sy0 + 1), px(sw0 + 31.2), px(sy1 - 1)], fill=SKY)
        B.text(d, 390, y + 1.5, name, 9.6, "Bold", LAV)
        B.text(d, 390, y + 13.0, desc, 8.8, "Regular", DIM)
    d.line([px(326), px(366), px(600), px(366)], fill=LINE, width=max(1, px(1)))
    B.text(d, 326, 382, "TOP STRIP", 8.4, "SemiBold", DIM)
    B.text(d, 326, 397, "Left: BAL $507,900 \u00b7 EQ $513,650 \u00b7 +$5,750 (open P&L).", 8.8, "Regular", DIM2)
    B.text(d, 326, 412, "Right: STEP 4 / 17 (amber) \u00b7 LIVE 6 \u00b7 40% (blue).", 8.8, "Regular", DIM2)
    B.text(d, 326, 427, "Bar: solid = closed \u00b7 wave = live. Green chip = sync ok.", 8.8, "Regular", DIM2)

    # ---------- footer ----------
    B.text(d, 24, 547, "Preview only \u00b7 sample data \u00b7 dark violet theme \u00b7 not built yet. Not financial advice.", 9.2, "Regular", DIM2)

    out = img.convert("RGB").resize((CW * OUT_SCALE, CH * OUT_SCALE), Image.LANCZOS)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.save(OUT, "PNG", optimize=True)
    print("saved", OUT, out.size, os.path.getsize(OUT), "bytes")
    print("steps:", {k: STATE[k] for k in (1, 2, 3, 4, 5, 6, 7, 17)}, "live pct", LIVE_PCT)


if __name__ == "__main__":
    main()
