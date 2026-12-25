#!/usr/bin/env python3
"""Mockups for the planned Pattern Agent widget (PIL, no app build).

Reads a live /api/charts payload (default /tmp/patmock/charts.json), draws the
4x4 card in the same style as the other chart widgets, and writes the option
sheet + states sheet to shots/. Research UI only. Not financial advice.
"""
import json, math, os, sys
from datetime import datetime, timezone
import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
def F(size, bold=False):
    return ImageFont.truetype(os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"), size)

DATA_FILE = os.environ.get("BTMM_CHARTS", "/tmp/patmock/charts.json")
SHOTS = os.environ.get("BTMM_SHOTS", "shots")
OUT = "/tmp/patmock/out"
os.makedirs(OUT, exist_ok=True)
os.makedirs(SHOTS, exist_ok=True)
DATA = json.load(open(DATA_FILE))
SYMS = {s["e8"]: s for s in DATA["symbols"]}

PAGE = (9, 16, 28); DARK = (12, 22, 38); WHITE = (255, 255, 255)
UP = (47, 127, 224); DN = (229, 72, 77); LAST = (24, 90, 219)
INK = (15, 27, 45); GREY = (91, 107, 128); LGREY = (150, 163, 180); GRID = (226, 232, 240); FOOT = (122, 135, 151)
GREEN = (24, 150, 88); GREEN_DK = (16, 112, 66); GREEN_FILL = (24, 150, 88, 40)
RED = (214, 58, 63); RED_DK = (170, 40, 46)
PURPLE = (98, 82, 232); PURPLE_DK = (70, 56, 190); PURPLE_TX = (168, 158, 255)
PANEL_BG = (238, 242, 246); PANEL_BORDER = (217, 226, 236)
NAVY = (17, 30, 52); NAVY_TX = (214, 224, 238); NAVY_DIM = (140, 156, 180)
PINK = (242, 92, 162)
W, H = 758, 866
ET = -5 * 3600


def et(ts):
    return datetime.fromtimestamp(ts + ET, tz=timezone.utc)


def spark(d, cx, cy, r, fill, sq=0.36):
    pts = []
    for i in range(8):
        a = -math.pi / 2 + i * math.pi / 4
        rr = r if i % 2 == 0 else r * sq
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=fill)


def hdashed(d, x0, x1, y, color, width=3, dash=9, gap=6):
    x = x0
    while x < x1:
        d.line([(x, y), (min(x + dash, x1), y)], fill=color, width=width)
        x += dash + gap


def vdotted(d, x, y0, y1, color, width=1, on=2, off=4):
    y = y0
    while y < y1:
        d.line([(x, y), (x, min(y + on, y1))], fill=color, width=width)
        y += on + off


def vdashed(d, x, y0, y1, color, width=2, dash=5, gap=4):
    y = y0
    while y < y1:
        d.line([(x, y), (x, min(y + dash, y1))], fill=color, width=width)
        y += dash + gap


def chip_r(d, xr, y, text, bg, fg=(255, 255, 255), fs=20, padx=12, h=34, bold=True, spark_=False):
    f = F(fs, bold)
    tw = d.textlength(text, font=f)
    extra = fs * 0.95 if spark_ else 0
    x0 = xr - tw - extra - 2 * padx
    d.rounded_rectangle([x0, y, xr, y + h], radius=6, fill=bg)
    tx = x0 + padx
    if spark_:
        spark(d, tx + fs * 0.36, y + h / 2, fs * 0.44, fg)
        tx += extra
    d.text((tx, y + h / 2), text, font=f, fill=fg, anchor="lm")
    return x0


def chip_l(d, x, y, text, bg, fg=(255, 255, 255), fs=20, padx=12, h=34, bold=True, spark_=False):
    f = F(fs, bold)
    tw = d.textlength(text, font=f)
    extra = fs * 0.95 if spark_ else 0
    x1 = x + tw + extra + 2 * padx
    d.rounded_rectangle([x, y, x1, y + h], radius=6, fill=bg)
    tx = x + padx
    if spark_:
        spark(d, tx + fs * 0.36, y + h / 2, fs * 0.44, fg)
        tx += extra
    d.text((tx, y + h / 2), text, font=f, fill=fg, anchor="lm")
    return x1


def card_bg():
    img = Image.new("RGB", (W, H), PAGE)
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=34, fill=DARK)
    d.rounded_rectangle([8, 8, W - 9, H - 9], radius=26, fill=WHITE)
    return img, d


def header(d, name, tf="H1"):
    d.rounded_rectangle([24, 30, 60, 66], radius=9, fill=(47, 127, 224))
    d.line([(33, 54), (43, 42), (43, 50), (51, 42)], fill=(255, 255, 255), width=4, joint="curve")
    f = F(29, True)
    d.text((70, 48), name, font=f, fill=INK, anchor="lm")
    x = 70 + d.textlength(name, font=f) + 10
    x = chip_l(d, x, 32, tf + " \u25be", (47, 127, 224), fs=20, padx=10, h=32) + 8
    chip_l(d, x, 32, "AGENT", PURPLE, fs=17, padx=10, h=32, spark_=True)
    x = chip_r(d, 734, 31, "\u27f3 SYNC", PINK, fs=20)
    chip_r(d, x - 8, 31, "LIVE", (30, 158, 90), fs=20)


def prep(sym_e8, N, state, tf="H1"):
    s = SYMS[sym_e8]
    src = s["m15"] if (tf == "M15" and "m15" in s) else s["h1"]
    win = src[-N:]
    prec = s["prec"]; pip = s["pip"]; live = win[-1][4]
    name = ({"GBPUSD": "GBP/USD", "GBPJPY": "GBP/JPY", "NSDQ": "NAS100", "XAUUSD": "XAU/USD"}).get(sym_e8, s["name"])
    info = dict(sym=sym_e8, name=name, prec=prec, pip=pip, live=live, win=win, N=N, state=state, tf=tf,
                boxH=s["boxH"], boxL=s["boxL"])
    lw = [c for c in win if c[0] < s["weekStart"]]
    if lw:
        info["lwH"] = max(c[2] for c in lw); info["lwL"] = min(c[3] for c in lw)
        info["lwFrom"] = et(lw[0][0]).strftime("%-d"); info["lwTo"] = et(lw[-1][0]).strftime("%-d")
    if tf == "M15" and s.get("asiaH") is not None:
        info["asiaH"] = s["asiaH"]; info["asiaL"] = s["asiaL"]
        info["asiaPips"] = (s["asiaH"] - s["asiaL"]) / pip
    if state == "long" and tf == "M15":
        # Illustrative M15 result built from the real live price (W second leg example).
        r5 = lambda x: round(x, prec)
        entry = r5(live - 40 * pip)
        tp = r5(live + 45.5 * pip); sl = r5(live - 25.5 * pip)
        tp_lo, tp_hi = r5(tp - 3 * pip), r5(tp + 3 * pip)
        steps = [0.10, 0.32, 0.55, 0.80, 1.0]
        fc = []
        for i in range(5):
            o = live + (tp - live) * (steps[i - 1] if i else 0.0)
            c = live + (tp - live) * steps[i]
            hi = max(o, c) + 4 * pip; lo = min(o, c) - 4 * pip
            fc.append((o, hi, lo, c))
        info.update(bias="LONG", setup="W \u00b7 second leg", prob=72, tp=tp, sl=sl, tp_lo=tp_lo, tp_hi=tp_hi, fc=fc,
                    secs=1.2, tone="long", record="6/9")
        info["note"] = ("W second leg off %." + str(prec) + "f \u00b7 TP %." + str(prec) + "f (+%.1f) \u00b7 SL %." + str(prec) + "f (\u2212%.1f) \u00b7 15:00 ET") % (
            entry, tp, (tp - live) / pip, sl, (live - sl) / pip)
        info["T"] = len(win) + 5
        return info
    if state == "short" and tf == "M15":
        r3 = lambda x: round(x, prec)
        sw = max(c[2] for c in win[-26:])
        sl = r3(max(sw + 5 * pip, live + 25 * pip)); risk = sl - live
        tp = r3(live - 1.45 * risk); tp_hi, tp_lo = tp, r3(tp - 40 * pip)
        pts = [live, live - 0.12 * risk, live - 0.42 * risk, live - 0.55 * risk, live - 1.05 * risk, tp]
        fc = []
        for i in range(5):
            o = pts[i]; c = pts[i + 1]
            hi = max(o, c) + 4 * pip; lo = min(o, c) - 4 * pip
            fc.append((o, hi, lo, c))
        info.update(bias="SHORT", setup="M \u00b7 second leg", prob=64, tp=tp, sl=sl, tp_lo=tp_lo, tp_hi=tp_hi, fc=fc,
                    secs=1.4, tone="short", swing_hi=sw, record="11/16")
        info["note"] = ("M second leg off %." + str(prec) + "f \u00b7 TP %." + str(prec) + "f (+%.1f) \u00b7 SL %." + str(prec) + "f (\u2212%.1f) \u00b7 15:00 ET") % (
            sw, tp, (live - tp) / pip, sl, (sl - live) / pip)
        info["T"] = len(win) + 5
        return info
    if state == "long":
        tp = 1.28130; sl = 1.27420; tp_lo, tp_hi = 1.28095, 1.28155
        fc = [(1.27709, 1.27755, 1.27630, 1.27662), (1.27662, 1.27842, 1.27648, 1.27812),
              (1.27812, 1.27962, 1.27792, 1.27934), (1.27934, 1.28072, 1.27912, 1.28030),
              (1.28030, 1.28152, 1.28008, 1.28130)]
        info.update(bias="LONG", setup="W \u00b7 second leg", prob=72, tp=tp, sl=sl, tp_lo=tp_lo, tp_hi=tp_hi, fc=fc,
                    secs=1.2, tone="long", record="6/9")
        info["note"] = ("W second leg off 1.27296 \u00b7 TP %.5f (+%.1f) \u00b7 SL %.5f (\u2212%.1f) \u00b7 %.1f s"
                        % (tp, (tp - live) / pip, sl, (live - sl) / pip, 1.2))
    elif state == "short":
        swing_hi = max(c[2] for c in win[-26:])
        sl = swing_hi + 0.05
        risk = sl - live
        tp = live - 1.45 * risk
        tp_hi, tp_lo = tp, tp - 0.30
        pts = [live, live - 0.12 * risk, live - 0.42 * risk, live - 0.55 * risk, live - 1.05 * risk, tp]
        fc = []
        for i in range(5):
            o = pts[i]; c = pts[i + 1]
            hi = max(o, c) + 0.10 * risk; lo = min(o, c) - 0.10 * risk
            fc.append((o, hi, lo, c))
        tp_p = (live - tp) / pip; sl_p = (sl - live) / pip
        info.update(bias="SHORT", setup="M \u00b7 second leg", prob=64, tp=tp, sl=sl, tp_lo=tp_lo, tp_hi=tp_hi, fc=fc,
                    secs=1.4, tone="short", swing_hi=swing_hi, record="11/16")
        info["note"] = ("M second leg off %.3f \u00b7 TP %.3f (+%.1f) \u00b7 SL %.3f (\u2212%.1f) \u00b7 1.4 s"
                        % (swing_hi, tp, tp_p, sl, sl_p))
    info["T"] = len(win) + 5
    return info


def chart_geo(info, box):
    PL, PT, PR, PB = box
    N = info["N"]; slot = (PR - PL) / (N + 5)
    win = info["win"]
    vals = [c[2] for c in win] + [c[3] for c in win] + [info["live"]]
    if "fc" in info:
        for o, h, l, c in info["fc"]:
            vals += [h, l]
        vals += [info["tp"], info["sl"], info["tp_hi"], info["tp_lo"]]
    hi = max(vals); lo = min(vals); rng = hi - lo
    hi += rng * 0.09; lo -= rng * 0.09
    def xc(i):
        return PL + (i + 0.5) * slot
    def yv(p):
        return PT + (hi - p) / (hi - lo) * (PB - PT)
    return dict(PL=PL, PT=PT, PR=PR, PB=PB, slot=slot, xc=xc, yv=yv, hi=hi, lo=lo)


def draw_chart(img, d, info, box, show_fc=False, annot=False, scanning=False):
    g = chart_geo(info, box)
    PL, PT, PR, PB = g["PL"], g["PT"], g["PR"], g["PB"]
    win = info["win"]; N = info["N"]; slot = g["slot"]; xc = g["xc"]; yv = g["yv"]
    prec = info["prec"]; pip = info["pip"]
    t0 = win[0][0]; tfsec = 900 if info.get("tf") == "M15" else 3600; t1 = win[-1][0] + 5 * tfsec
    step = 3 * 3600 if tfsec == 900 else 6 * 3600
    tt = t0 - (t0 + ET) % step
    if tt < t0: tt += step
    labels = []
    while tt <= t1:
        e = et(tt)
        fi = (tt - win[0][0]) / float(tfsec)
        xx = PL + (fi + 0.5) * slot
        if PL + 2 <= xx <= PR - 2:
            vdotted(d, xx, PT - 6, PB, GRID, 1, 2, 4)
            if e.hour == 0:
                labels.append((xx, e.strftime("%a %-d"), True))
            else:
                labels.append((xx, e.strftime("%H:%M"), False))
        tt += step
    if show_fc and "fc" in info:
        fc = info["fc"]; tp = info["tp"]; sl = info["sl"]; tp_hi = info["tp_hi"]; tp_lo = info["tp_lo"]
        yt = yv(tp_hi); yb = yv(tp_lo)
        d.rectangle([PL, yt, PR, yb], fill=GREEN_FILL)
        hdashed(d, PL, PR, yt, (24, 150, 88, 230), 3, 9, 6)
        hdashed(d, PL, PR, yb, (24, 150, 88, 230), 3, 9, 6)
        ytp = yv(tp); ysl = yv(sl)
        hdashed(d, xc(N - 1) + slot * 0.5, PR, ysl, RED, 3, 9, 6)
        for k, (o, h, l, c) in enumerate(fc):
            i = N + k; x = xc(i)
            col = UP if c >= o else DN
            vdashed(d, x, yv(h), yv(l), col + (210,), 2, 5, 4)
            yo, yc = yv(o), yv(c)
            top, bot = min(yo, yc), max(yo, yc)
            if bot - top < 2: bot = top + 2
            bw = slot * 0.62
            d.rounded_rectangle([x - bw / 2, top, x + bw / 2, bot], radius=1.5, fill=col + (64,), outline=col + (225,), width=2)
        px = PR + 10
        d.text((px, ytp), ("TP %." + str(prec) + "f") % tp, font=F(19, True), fill=GREEN_DK, anchor="lm")
        d.text((px, ytp + 19), "+%.1f pips" % ((tp - info["live"]) / pip), font=F(14, True), fill=GREEN, anchor="lm")
        d.text((px, ysl), ("SL %." + str(prec) + "f") % sl, font=F(19, True), fill=RED_DK, anchor="lm")
        d.text((px, ysl + 19), "\u2212%.1f pips" % ((info["live"] - sl) / pip), font=F(14, True), fill=RED, anchor="lm")
        pill = "AI forecast \u00b7 next 5 " + info.get("tf", "H1")
        f = F(15, True); tw = d.textlength(pill, font=f)
        bx = PR - 2; by = PT + 4
        d.rounded_rectangle([bx - tw - 40, by - 22, bx, by + 4], radius=6, fill=(238, 236, 254, 240), outline=(200, 194, 248, 255))
        spark(d, bx - tw - 28, by - 9, 6, PURPLE)
        d.text((bx - tw - 18, by - 9), pill, font=f, fill=PURPLE_DK, anchor="lm")
    plot = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plot)
    bw = max(1.2, slot * 0.62)
    for i, c in enumerate(win):
        xm = xc(i)
        col = UP if c[4] >= c[1] else DN
        pd.line([(xm, yv(c[2])), (xm, yv(c[3]))], fill=col, width=max(1, int(round(slot * 0.20))))
        yo, yc = yv(c[1]), yv(c[4])
        top, bot = min(yo, yc), max(yo, yc)
        if bot - top < 1.2: bot = top + 1.2
        pd.rounded_rectangle([xm - bw / 2, top, xm + bw / 2, bot], radius=min(1.5, bw / 3), fill=col)
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).rectangle([PL - 1, PT - 14, PR + 1, PB + 1], fill=255)
    img.paste(plot, (0, 0), Image.composite(plot.split()[3], Image.new("L", (W, H), 0), m))
    d = ImageDraw.Draw(img, "RGBA")
    if annot:
        if info["tone"] == "long":
            lows = [(i, win[i][3]) for i in range(max(0, N - 34), N - 3)]
            i1, p1 = min(lows, key=lambda z: z[1])
            cand2 = [(i, win[i][3]) for i in range(i1 + 3, N - 2)]
            i2, p2 = min(cand2, key=lambda z: z[1])
            ip, pp = max([(i, win[i][2]) for i in range(i1, i2 + 1)], key=lambda z: z[1])
            pts = [(xc(i1), yv(p1)), (xc(ip), yv(pp)), (xc(i2), yv(p2))]
            for a, b in zip(pts[:-1], pts[1:]):
                n = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) / 6))
                for k in range(n + 1):
                    if k % 2 == 0:
                        px = a[0] + (b[0] - a[0]) * k / n; py = a[1] + (b[1] - a[1]) * k / n
                        d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=PURPLE)
            x2, y2 = pts[2]
            d.ellipse([x2 - 12, y2 - 12, x2 + 12, y2 + 12], outline=PURPLE, width=3)
            d.rounded_rectangle([x2 - 20, y2 + 16, x2 + 20, y2 + 44], radius=6, fill=(238, 236, 254, 235))
            d.text((x2, y2 + 30), "W", font=F(19, True), fill=PURPLE_DK, anchor="mm")
        else:
            highs = [(i, win[i][2]) for i in range(max(0, N - 34), N - 3)]
            i1, p1 = max(highs, key=lambda z: z[1])
            cand2 = [(i, win[i][2]) for i in range(i1 + 3, N - 2)]
            i2, p2 = max(cand2, key=lambda z: z[1])
            ip, pp = min([(i, win[i][3]) for i in range(i1, i2 + 1)], key=lambda z: z[1])
            pts = [(xc(i1), yv(p1)), (xc(ip), yv(pp)), (xc(i2), yv(p2))]
            for a, b in zip(pts[:-1], pts[1:]):
                n = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) / 6))
                for k in range(n + 1):
                    if k % 2 == 0:
                        px = a[0] + (b[0] - a[0]) * k / n; py = a[1] + (b[1] - a[1]) * k / n
                        d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=PURPLE)
            x2, y2 = pts[2]
            d.ellipse([x2 - 12, y2 - 12, x2 + 12, y2 + 12], outline=PURPLE, width=3)
            d.rounded_rectangle([x2 - 20, y2 - 44, x2 + 20, y2 - 16], radius=6, fill=(238, 236, 254, 235))
            d.text((x2, y2 - 30), "M", font=F(19, True), fill=PURPLE_DK, anchor="mm")
    yl = yv(info["live"]); xl = PL + N * slot
    hdashed(d, xl, PR, yl, (24, 90, 219, 150), 2, 6, 5)
    d.ellipse([xl - 7, yl - 7, xl + 7, yl + 7], fill=LAST)
    lt = ("%." + str(prec) + "f") % info["live"]
    f = F(22, True); tw = d.textlength(lt, font=f)
    lx = xl - tw - 18; ly = yl - 40
    if ly < PT - 6: ly = yl + 10
    d.rounded_rectangle([lx - 7, ly - 4, lx + tw + 7, ly + 28], radius=6, fill=(255, 255, 255, 238), outline=(214, 226, 242))
    d.text((lx, ly + 12), lt, font=f, fill=LAST, anchor="lm")
    kept = [(xx, txt, bold) for xx, txt, bold in labels if bold]
    for xx, txt, bold in labels:
        if bold:
            continue
        if all(abs(xx - kx) > 66 for kx, kt, kb in kept):
            kept.append((xx, txt, bold))
    labels = sorted(kept, key=lambda z: z[0])
    for xx, txt, bold in labels:
        f = F(19, bold); tw = d.textlength(txt, font=f)
        cx = min(max(xx, PL + tw / 2), PR - tw / 2)
        d.text((cx, PB + 20), txt, font=f, fill=INK if bold else LGREY, anchor="mm")
    if scanning:
        d.rectangle([PL - 1, PT - 14, PR + 1, PB + 1], fill=(255, 255, 255, 110))
        sy = PT + (PB - PT) * 0.42
        for k, a in enumerate((40, 90, 150)):
            d.line([(PL, sy), (PR, sy)], fill=(98, 82, 232, a), width=14 - k * 4)
        f = F(15, True); txt = "scanning \u00b7 candles \u2192 levels \u2192 setups"
        tw = d.textlength(txt, font=f)
        d.rounded_rectangle([PR - tw - 38, sy - 44, PR - 4, sy - 16], radius=6, fill=(238, 236, 254, 245))
        spark(d, PR - tw - 26, sy - 30, 6, PURPLE)
        d.text((PR - tw - 16, sy - 30), txt, font=f, fill=PURPLE_DK, anchor="lm")
    return g


def bar(d, x, y, w, h, frac, col, n=10, bg=(222, 230, 240)):
    gap = 3
    sw = (w - gap * (n - 1)) / n
    filled = int(round(frac * n))
    for i in range(n):
        c = col if i < filled else bg
        d.rounded_rectangle([x + i * (sw + gap), y, x + i * (sw + gap) + sw, y + h], radius=3, fill=c)


def panel_bg(d, x0, y0, x1, y1, fill=PANEL_BG, border=PANEL_BORDER, r=10):
    d.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=fill, outline=border, width=2)


def button(d, x0, y0, x1, y1, label, bg=(47, 127, 224), fg=(255, 255, 255), fs=22, spark_=True):
    d.rounded_rectangle([x0, y0, x1, y1], radius=8, fill=bg)
    f = F(fs, True); tw = d.textlength(label, font=f)
    extra = fs * 1.0 if spark_ else 0
    tx = (x0 + x1) / 2 - (tw + extra) / 2
    if spark_:
        spark(d, tx + fs * 0.36, (y0 + y1) / 2, fs * 0.46, fg)
        tx += extra
    d.text((tx, (y0 + y1) / 2), label, font=f, fill=fg, anchor="lm")


def bias_chip(d, x, y, bias, fs=21, h=34, padx=10):
    if bias == "LONG":
        return chip_l(d, x, y, "\u25b2 LONG", GREEN, fs=fs, padx=padx, h=h)
    return chip_l(d, x, y, "\u25bc SHORT", RED, fs=fs, padx=padx, h=h)


def render_A(info, out_path=None):
    st = info["state"]
    img, d = card_bg(); header(d, info["name"], info.get("tf", "H1"))
    box = (40, 116, 590, 664)
    draw_chart(img, d, info, box, show_fc=(st in ("long", "short")), annot=(st in ("long", "short")), scanning=(st == "scan"))
    d = ImageDraw.Draw(img, "RGBA")
    prec = info["prec"]; pip = info["pip"]
    SX0, SY0, SX1, SY1 = 22, 700, 736, 760
    cy = (SY0 + SY1) / 2
    if st in ("long", "short"):
        panel_bg(d, SX0, SY0, SX1, SY1, fill=(246, 249, 253), border=(221, 230, 241))
        xe = bias_chip(d, SX0 + 12, cy - 17, info["bias"], fs=21, h=34, padx=10)
        d.text((xe + 12, cy), info["setup"], font=F(25, True), fill=INK, anchor="lm")
        col = GREEN if info["tone"] == "long" else RED
        col_dk = GREEN_DK if info["tone"] == "long" else RED_DK
        f = F(32, True); ptxt = "%d%%" % info["prob"]; tw = d.textlength(ptxt, font=f)
        rx = SX1 - 14 - tw
        bar(d, rx - 158, cy - 3, 104, 16, info["prob"] / 100.0, col, n=10)
        plab = "probability \u00b7 record " + info["record"] if info.get("record") else "probability"
        d.text((rx - 158, cy - 24), plab, font=F(15, True), fill=GREY, anchor="lm")
        d.text((rx, cy), ptxt, font=f, fill=col_dk, anchor="lm")
    elif st == "ready":
        panel_bg(d, SX0, SY0, SX1, SY1, fill=(246, 249, 253), border=(221, 230, 241))
        d.text((SX0 + 16, cy), "No scan yet", font=F(23, True), fill=INK, anchor="lm")
        d.text((SX0 + 162, cy), "\u00b7  tap ANALYZE: the live agent reads this chart", font=F(20), fill=GREY, anchor="lm")
    else:
        panel_bg(d, SX0, SY0, SX1, SY1, fill=(246, 249, 253), border=(221, 230, 241))
        spark(d, SX0 + 28, cy, 10, PURPLE)
        f1 = F(23, True); t1 = "Agent is reading the chart\u2026"
        d.text((SX0 + 46, cy), t1, font=f1, fill=PURPLE_DK, anchor="lm")
        x2 = SX0 + 46 + d.textlength(t1, font=f1) + 14
        d.text((x2, cy), "\u00b7  candles \u2192 levels \u2192 patterns \u2192 odds", font=F(19), fill=GREY, anchor="lm")
    if st in ("long", "short"):
        d.text((W / 2, 782), info["note"], font=F(17), fill=FOOT, anchor="mm")
    elif st == "ready":
        if info.get("tf") == "M15" and info.get("asiaH") is not None:
            ft = ("Asia 19:00\u201302:00 ET \u00b7 H %." + str(prec) + "f \u00b7 L %." + str(prec) + "f \u00b7 %.1f pips") % (
                info["asiaH"], info["asiaL"], info["asiaPips"])
        else:
            ft = ("Last week %s\u2013%s Dec ET \u00b7 H %." + str(prec) + "f \u00b7 L %." + str(prec) + "f \u00b7 %.1f pips") % (
                info.get("lwFrom", "13"), info.get("lwTo", "18"), info["boxH"], info["boxL"], (info["boxH"] - info["boxL"]) / pip)
        d.text((W / 2, 782), ft, font=F(18), fill=FOOT, anchor="mm")
    else:
        d.text((W / 2, 782), (info.get("tf", "H1") + " \u00b7 last 72 candles \u00b7 live price %." + str(prec) + "f") % info["live"], font=F(18), fill=FOOT, anchor="mm")
    panel_bg(d, 22, 796, 736, 842)
    lbl = {"ready": "ANALYZE CHART", "scan": "ANALYZING\u2026", "long": "ANALYZE AGAIN", "short": "ANALYZE AGAIN"}[st]
    button(d, 26, 800, 400, 838, lbl, bg=(47, 127, 224) if st != "scan" else (124, 152, 214), fs=22)
    rt = {"ready": "live agent \u00b7 1 tap", "scan": "usually 1\u20133 s", "long": "re-scan anytime", "short": "re-scan anytime"}[st]
    d.text((722, 819), rt, font=F(17), fill=GREY, anchor="rm")
    if out_path:
        img.save(out_path)
    return img


def render_B(info, out_path):
    st = info["state"]
    img, d = card_bg(); header(d, info["name"])
    box = (40, 116, 590, 596)
    draw_chart(img, d, info, box, show_fc=(st in ("long", "short")), annot=(st in ("long", "short")), scanning=(st == "scan"))
    d = ImageDraw.Draw(img, "RGBA")
    PX0, PY0, PX1, PY1 = 22, 656, 736, 842
    d.rounded_rectangle([PX0, PY0, PX1, PY1], radius=14, fill=NAVY)
    spark(d, PX0 + 26, PY0 + 24, 9, PURPLE_TX)
    d.text((PX0 + 42, PY0 + 24), "PATTERN AGENT", font=F(17, True), fill=PURPLE_TX, anchor="lm")
    if st in ("long", "short"):
        d.text((PX1 - 16, PY0 + 24), "scanned 00:51 ET \u00b7 %.1f s" % info["secs"], font=F(16), fill=NAVY_DIM, anchor="rm")
        col = (88, 214, 150) if info["tone"] == "long" else (255, 120, 124)
        d.text((PX0 + 26, PY0 + 88), "%d%%" % info["prob"], font=F(58, True), fill=col, anchor="lm")
        d.text((PX0 + 30, PY0 + 130), "probability", font=F(16), fill=NAVY_DIM, anchor="lm")
        bar(d, PX0 + 30, PY0 + 146, 116, 10, info["prob"] / 100.0, col, n=10, bg=(44, 62, 92))
        mx = PX0 + 208
        xe = bias_chip(d, mx, PY0 + 46, info["bias"], fs=19, h=30, padx=9)
        d.text((xe + 10, PY0 + 61), info["setup"], font=F(25, True), fill=(255, 255, 255), anchor="lm")
        tp_txt = ("TP %." + str(info["prec"]) + "f (%+.1f pips)") % (info["tp"], (info["tp"] - info["live"]) / info["pip"])
        sl_txt = ("SL %." + str(info["prec"]) + "f (\u2212%.1f pips)") % (info["sl"], (info["live"] - info["sl"]) / info["pip"])
        d.text((mx, PY0 + 96), ("next 5 \u00d7 H1 candles \u2192  %." + str(info["prec"]) + "f") % info["tp"], font=F(19), fill=NAVY_TX, anchor="lm")
        f = F(18); x = mx
        for seg, c in ((tp_txt, (110, 220, 160)), ("  \u00b7  ", NAVY_DIM), (sl_txt, (255, 130, 134))):
            d.text((x, PY0 + 124), seg, font=f, fill=c, anchor="lm"); x += d.textlength(seg, font=f)
        d.text((mx, PY0 + 150), info["note"].split(" \u00b7 TP")[0] + ".", font=F(16), fill=NAVY_DIM, anchor="lm")
        button(d, PX1 - 152, PY1 - 48, PX1 - 14, PY1 - 12, "RE-SCAN", bg=(47, 127, 224), fs=18)
    elif st == "ready":
        d.text((PX0 + 26, PY0 + 72), "Agent ready", font=F(34, True), fill=(255, 255, 255), anchor="lm")
        d.text((PX0 + 26, PY0 + 110), "Tap ANALYZE: the agent reads this chart,", font=F(19), fill=NAVY_TX, anchor="lm")
        d.text((PX0 + 26, PY0 + 136), "names the setup, rates the odds and draws", font=F(19), fill=NAVY_TX, anchor="lm")
        d.text((PX0 + 26, PY0 + 160), "the next 5 candles.  H1 \u00b7 72 candles", font=F(16), fill=NAVY_DIM, anchor="lm")
        button(d, PX1 - 222, PY0 + 66, PX1 - 16, PY0 + 112, "ANALYZE CHART", bg=(47, 127, 224), fs=21)
    else:
        d.text((PX0 + 26, PY0 + 66), "Reading the chart\u2026", font=F(30, True), fill=(255, 255, 255), anchor="lm")
        steps = [("\u25cf", "candles (72 H1)", (110, 220, 160)), ("\u25cf", "levels: last week box, range", (110, 220, 160)), ("\u25cb", "matching setups\u2026", PURPLE_TX)]
        yy = PY0 + 104
        for dot, txt, c in steps:
            d.text((PX0 + 28, yy), dot, font=F(15, True), fill=c, anchor="lm")
            d.text((PX0 + 50, yy), txt, font=F(18), fill=NAVY_TX, anchor="lm")
            yy += 26
        button(d, PX1 - 222, PY0 + 66, PX1 - 16, PY0 + 112, "ANALYZING\u2026", bg=(124, 152, 214), fs=21)
    img.save(out_path)


def render_C(info, out_path):
    st = info["state"]
    img, d = card_bg(); header(d, info["name"])
    box = (40, 116, 590, 440)
    draw_chart(img, d, info, box, show_fc=(st in ("long", "short")), annot=(st in ("long", "short")), scanning=(st == "scan"))
    d = ImageDraw.Draw(img, "RGBA")
    BX0, BY0, BX1, BY1 = 22, 482, 736, 842
    panel_bg(d, BX0, BY0, BX1, BY1, fill=(246, 249, 253), border=(221, 230, 241), r=14)
    spark(d, BX0 + 28, BY0 + 26, 9, PURPLE)
    d.text((BX0 + 44, BY0 + 26), "PATTERN AGENT", font=F(17, True), fill=PURPLE_DK, anchor="lm")
    cx, cy, R = BX0 + 100, BY0 + 146, 62
    if st in ("long", "short"):
        col = GREEN if info["tone"] == "long" else RED
        col_dk = GREEN_DK if info["tone"] == "long" else RED_DK
        d.text((BX1 - 16, BY0 + 26), "scanned 00:51 ET \u00b7 %.1f s" % info["secs"], font=F(16), fill=GREY, anchor="rm")
        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(222, 230, 240), width=14)
        d.arc([cx - R, cy - R, cx + R, cy + R], start=-90, end=-90 + 360 * info["prob"] / 100.0, fill=col, width=14)
        d.text((cx, cy - 4), "%d%%" % info["prob"], font=F(40, True), fill=col_dk, anchor="mm")
        d.text((cx, cy + R + 20), "probability", font=F(15), fill=GREY, anchor="mm")
        mx = BX0 + 196
        xe = bias_chip(d, mx, BY0 + 52, info["bias"], fs=21, h=34, padx=10)
        d.text((xe + 12, BY0 + 69), info["setup"], font=F(30, True), fill=INK, anchor="lm")
        d.text((mx, BY0 + 112), ("forecast:  next 5 H1 candles \u2192  %." + str(info["prec"]) + "f") % info["tp"], font=F(21, True), fill=INK, anchor="lm")
        d.text((mx, BY0 + 142), "target %+.1f pips  \u00b7  invalidation \u2212%.1f pips  (SL %.{0}f)".replace("%.{0}f", "%." + str(info["prec"]) + "f") % (
            (info["tp"] - info["live"]) / info["pip"], (info["live"] - info["sl"]) / info["pip"], info["sl"]), font=F(18), fill=GREY, anchor="lm")
        d.text((mx, BY0 + 172), info["note"].split(" \u00b7 TP")[0] + ", reclaimed range.", font=F(18), fill=GREY, anchor="lm")
        button(d, BX0 + 22, BY1 - 56, BX0 + 262, BY1 - 16, "ANALYZE AGAIN", bg=(47, 127, 224), fs=21)
        d.text((BX1 - 18, BY1 - 36), "tap to run the live agent again", font=F(17), fill=GREY, anchor="rm")
    elif st == "ready":
        d.text((BX1 - 16, BY0 + 26), "not scanned yet", font=F(16), fill=GREY, anchor="rm")
        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(210, 220, 232), width=14)
        d.text((cx, cy), "\u2014", font=F(44, True), fill=LGREY, anchor="mm")
        d.text((cx, cy + 34), "no rating", font=F(15), fill=LGREY, anchor="mm")
        mx = BX0 + 196
        d.text((mx, BY0 + 62), "Tap ANALYZE", font=F(30, True), fill=INK, anchor="lm")
        d.text((mx, BY0 + 102), "The live agent reads this H1 chart, names the setup,", font=F(19), fill=GREY, anchor="lm")
        d.text((mx, BY0 + 128), "rates the probability and draws the next candles.", font=F(19), fill=GREY, anchor="lm")
        d.text((mx, BY0 + 158), "72 candles \u00b7 last week box + range \u00b7 1\u20133 s", font=F(17), fill=LGREY, anchor="lm")
        button(d, BX0 + 22, BY1 - 56, BX0 + 262, BY1 - 16, "ANALYZE CHART", bg=(47, 127, 224), fs=21)
    else:
        d.text((BX1 - 16, BY0 + 26), "working\u2026", font=F(16), fill=GREY, anchor="rm")
        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(210, 220, 232), width=14)
        d.arc([cx - R, cy - R, cx + R, cy + R], start=-90, end=60, fill=PURPLE, width=14)
        d.text((cx, cy), "\u2026", font=F(44, True), fill=PURPLE_DK, anchor="mm")
        d.text((cx, cy + 34), "reading", font=F(15), fill=PURPLE_DK, anchor="mm")
        mx = BX0 + 196
        d.text((mx, BY0 + 62), "Agent is reading the chart", font=F(28, True), fill=INK, anchor="lm")
        d.text((mx, BY0 + 102), "candles \u2192 last week box \u2192 range \u2192 matching setups", font=F(19), fill=GREY, anchor="lm")
        d.text((mx, BY0 + 128), "usually 1\u20133 seconds", font=F(17), fill=LGREY, anchor="lm")
        button(d, BX0 + 22, BY1 - 56, BX0 + 262, BY1 - 16, "ANALYZING\u2026", bg=(124, 152, 214), fs=21)
    img.save(out_path)


def render_mini(info, out_path, size=(378, 432)):
    """2x2 mini card = the Option A card scaled to half width.

    Nothing is dropped or changed: header (logo, pair, TF chip, AGENT chip,
    LIVE, SYNC), chart with candles, ghost forecast candles, TP zone, SL line,
    W/M mark, verdict strip (bias, setup, probability bar + %, record label),
    note line and the ANALYZE button. Same states (ready / scan / long / short).
    """
    img = render_A(info, None)
    img.resize(size, Image.LANCZOS).save(out_path)


def sheet(items, cols, out, cell_pad=26, top=40, title=None):
    ims = [(Image.open(p).convert("RGB"), cap, sc) for p, cap, sc in items]
    cw = max(int(im.width * sc) for im, cap, sc in ims)
    ch = max(int(im.height * sc) for im, cap, sc in ims)
    rows = (len(ims) + cols - 1) // cols
    lab_h = 46
    Wt = cell_pad * 2 + cols * cw + (cols - 1) * cell_pad
    Ht = top + (58 if title else 0) + rows * (ch + lab_h) + (rows - 1) * cell_pad + cell_pad
    sh = Image.new("RGB", (Wt, Ht), PAGE)
    d = ImageDraw.Draw(sh, "RGBA")
    if title:
        d.text((cell_pad, 34), title, font=F(30, True), fill=(230, 238, 248), anchor="lm")
    y0 = top + (58 if title else 0)
    for i, (im, cap, sc) in enumerate(ims):
        r, c = divmod(i, cols)
        x = cell_pad + c * (cw + cell_pad) + (cw - int(im.width * sc)) // 2
        y = y0 + r * (ch + lab_h + cell_pad)
        sh.paste(im.resize((int(im.width * sc), int(im.height * sc)), Image.LANCZOS), (x, y))
        fsz = 19
        while fsz > 12 and d.textlength(cap, font=F(fsz, True)) > cw - 6:
            fsz -= 1
        d.text((cell_pad + c * (cw + cell_pad) + cw / 2, y + int(im.height * sc) + 22), cap, font=F(fsz, True), fill=(214, 224, 238), anchor="mm")
    sh.save(out)


if __name__ == "__main__":
    p = lambda n: os.path.join(OUT, n)
    has_h1 = "h1" in SYMS.get("GBPUSD", {})
    if has_h1:
        for st in ("ready", "scan", "long", "short"):
            inf = prep("GBPJPY" if st == "short" else "GBPUSD", 72, st)
            render_A(inf, os.path.join(OUT, "A_%s.png" % st))
            render_B(inf, os.path.join(OUT, "B_%s.png" % st))
            render_C(inf, os.path.join(OUT, "C_%s.png" % st))
        render_mini(prep("GBPUSD", 72, "ready"), os.path.join(OUT, "mini_ready.png"))
        render_mini(prep("GBPUSD", 72, "long"), os.path.join(OUT, "mini_long.png"))
        render_mini(prep("GBPJPY", 72, "short"), os.path.join(OUT, "mini_short.png"))
    if has_h1:
        sheet([
        (p("A_ready.png"), "Option A \u2014 before the tap", 0.60),
        (p("B_ready.png"), "Option B \u2014 before the tap", 0.60),
        (p("C_ready.png"), "Option C \u2014 before the tap", 0.60),
        (p("A_long.png"), "Option A \u2014 after scan: verdict strip \u2605 pick", 0.60),
        (p("B_long.png"), "Option B \u2014 after scan: agent panel", 0.60),
        (p("C_long.png"), "Option C \u2014 after scan: split card", 0.60),
    ], 3, os.path.join(SHOTS, "preview_pattern_agent_options.png"),
        title="Pattern Agent widget \u2014 3 layout options (4\u00d74 card, live GBP/USD H1 data)")
        sheet([
        (p("A_scan.png"), "Scanning (1\u20133 s)", 0.60),
        (p("A_long.png"), "LONG: W \u00b7 second leg \u2014 72%", 0.60),
        (p("A_short.png"), "SHORT (GBP/JPY): M \u00b7 second leg \u2014 64%", 0.60),
        (p("mini_long.png"), "2\u00d72 mini: LONG 72% (same as 4\u00d74)", 0.80),
        (p("mini_short.png"), "2\u00d72 mini: SHORT 64% (same as 4\u00d74)", 0.80),
        (p("mini_ready.png"), "2\u00d72 mini: before the tap (same as 4\u00d74)", 0.80),
    ], 3, os.path.join(SHOTS, "preview_pattern_agent_states.png"),
        title="Option A (picked) \u2014 states and 2\u00d72 mini cards (the same card, half size)")
    scan_meta = SYMS.get("GBPUSD", {}).get("scanMeta") or SYMS.get("GBPJPY", {}).get("scanMeta")
    if "m15" in SYMS.get("GBPUSD", {}):
        # v3.22: M15 default, blue time frame chip (tap: M15 \u2192 H1 \u2192 H8), real M15 candles.
        for st in ("ready", "long"):
            inf = prep("GBPUSD", 72, st, "M15")
            render_A(inf, p("A_m15_%s.png" % st))
            if st == "ready":
                render_mini(inf, p("mini_m15_ready.png"))
        render_A(prep("GBPJPY", 72, "short", "M15"), p("A_m15_short.png"))
        sheet([
            (p("A_m15_ready.png"), "Before a scan \u00b7 GBP/USD M15 (default)", 0.60),
            (p("A_m15_long.png"), "After a scan \u00b7 LONG 72% \u00b7 forecast next 5 M15", 0.60),
            (p("A_m15_short.png"), "After a scan \u00b7 SHORT 64% \u00b7 GBP/JPY M15", 0.60),
            (p("mini_m15_ready.png"), "2\u00d72 mini \u00b7 M15", 0.80),
        ], 2, os.path.join(SHOTS, "preview_pattern_agent_v322_m15.png"),
            title="Pattern Agent widget v3.22 \u2014 M15 \u25be default (tap: H1, H8)")
    print("done")
