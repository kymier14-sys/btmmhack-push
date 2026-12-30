#!/usr/bin/env python3
"""Preview: AI Desk Build 2 - SCREEN, CAMERA, GALLERY, FILE, VOICE, LIVE (drawing only).

Build 1 of the AI Desk overlay button (2026-12-25) left six tiles and chips
dimmed with a small "soon" tag: SCREEN, VOICE, LIVE, CAMERA, GALLERY, FILE.
This sheet draws how they switch on:
  1. The AI Desk panel with all tiles active (same look, no "soon").
  2. SCREEN: Android screen prompt -> preview card -> thinking -> answer card.
  3. CAMERA / GALLERY / FILE: system picker -> same preview card -> same answer.
  4. VOICE: phone speech screen -> "You said" card -> answer card.
  5. LIVE: Option A talk loop with the phone voice (speech + text-to-speech)
     or Option B Gemini Live real-time voice (needs a cost check).

Drawing only: no app, server, phone or data change. Writes
shots/preview_ai_desk_build2.png. Example data. Not financial advice.
"""
import os
from functools import lru_cache

import matplotlib
from PIL import Image, ImageDraw, ImageFont

FD = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
Z = 1.3
W = 393.0
CAP_DP = 450.0

# sheet colours
SHEET_BG = (8, 7, 15)
COL_BG = (15, 13, 27)
COL_LINE = (44, 38, 72)
S_TXT = (241, 238, 255)
S_DIM = (162, 155, 190)
S_SOFT = (203, 197, 224)
S_GOLD = (255, 226, 140)

# AI Desk colours (same as AiDeskOverlay.java)
LAV = (247, 245, 255)
LAV_EDGE = (219, 213, 246)
LAV_2 = (238, 234, 251)
INK = (15, 27, 45)
GREY = (91, 107, 128)
NAVY = (17, 30, 52)
NAVY2 = (27, 44, 74)
NAVY3 = (34, 51, 90)
NAVY_TX = (214, 224, 238)
NAVY_DIM = (140, 156, 180)
GREEN = (30, 158, 90)
GREEN_TX = (110, 231, 183)
BLUE = (46, 123, 214)
BLUE_BG = (232, 240, 254)
GREEN_BG = (230, 246, 238)
GREEN_IC = (30, 150, 88)
PURPLE = (98, 82, 232)
PURPLE_BG = (243, 232, 253)
PURPLE_IC = (98, 78, 210)
AMBER_BG = (254, 243, 220)
AMBER_IC = (190, 130, 16)
ROSE_BG = (253, 232, 241)
ROSE_IC = (200, 70, 130)
SOON_BG = (128, 136, 156)
GRAD = [(66, 133, 244), (155, 93, 229), (217, 101, 112)]

# fake app below the overlay (dark chart app)
APP_BG = (13, 20, 33)
APP_BAR = (18, 27, 43)
APP_LINE = (31, 44, 64)
APP_TX = (226, 235, 246)
APP_DIM = (138, 154, 178)
UP = (38, 186, 148)
DOWN = (232, 86, 86)


def _font_file(bold):
    for pth in (("/tmp/Roboto-Bold.ttf" if bold else "/tmp/Roboto-Regular.ttf"),
                os.path.join(FD, "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")):
        if os.path.exists(pth):
            return pth
    raise SystemExit("no TTF font found")


@lru_cache(maxsize=None)
def _font(px, bold):
    return ImageFont.truetype(_font_file(bold), px)


def dp_px(size_dp, bold=False):
    return _font(max(5, int(round(size_dp * Z))), bold)


def sfont(px, bold=False):
    return _font(px, bold)


def mix(c1, c2, t):
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(3))


@lru_cache(maxsize=None)
def _grad_img(w, h):
    g = Image.new("RGB", (max(1, w), max(1, h)))
    px = g.load()
    for x in range(g.width):
        t = x / max(1, g.width - 1)
        if t < 0.5:
            u, a, b = t / 0.5, GRAD[0], GRAD[1]
        else:
            u, a, b = (t - 0.5) / 0.5, GRAD[1], GRAD[2]
        c = tuple(int(round(a[i] + (b[i] - a[i]) * u)) for i in range(3))
        for y in range(g.height):
            px[x, y] = c
    return g


class P:
    def __init__(self, hdp=CAP_DP):
        self.hdp = hdp
        self.img = Image.new("RGB", (int(round(W * Z)), int(round(hdp * Z))), APP_BG)
        self.d = ImageDraw.Draw(self.img)

    def tw(self, s, size, bold=False):
        return dp_px(size, bold).getlength(s) / Z

    def text(self, x, y, s, size, fill, bold=False, anchor="lm"):
        f = dp_px(size, bold)
        wpx = f.getlength(s)
        if anchor in ("mm", "cm"):
            cx = x * Z - wpx / 2.0
        elif anchor == "rm":
            cx = x * Z - wpx
        else:
            cx = x * Z
        self.d.text((cx, y * Z), s, font=f, fill=fill, anchor="lm")

    def rect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(
            [round(x0 * Z), round(y0 * Z), round(x1 * Z), round(y1 * Z)],
            radius=round(r * Z), fill=fill, outline=outline,
            width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def circle(self, cx, cy, r, fill=None, outline=None, width=1.0):
        self.d.ellipse(
            [round((cx - r) * Z), round((cy - r) * Z), round((cx + r) * Z), round((cy + r) * Z)],
            fill=fill, outline=outline, width=(0 if outline is None else max(1, int(round(width * Z)))),
        )

    def hline(self, x0, x1, y, color, width=1.0):
        self.d.line([(round(x0 * Z), round(y * Z)), (round(x1 * Z), round(y * Z))],
                    fill=color, width=max(1, int(round(width * Z))))

    def line(self, pts, color, width=1.0):
        self.d.line([(round(px * Z), round(py * Z)) for px, py in pts], fill=color,
                    width=max(1, int(round(width * Z))), joint="curve")

    def poly(self, pts, fill, outline=None):
        scaled = [(round(px * Z), round(py * Z)) for px, py in pts]
        self.d.polygon(scaled, fill=fill, outline=outline)

    def grad_rect(self, x0, y0, x1, y1, r):
        w, h = max(1, int(round((x1 - x0) * Z))), max(1, int(round((y1 - y0) * Z)))
        g = _grad_img(w, h)
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=round(r * Z), fill=255)
        self.img.paste(g, (int(round(x0 * Z)), int(round(y0 * Z))), mask)
        self.d = ImageDraw.Draw(self.img)

    def dim(self, alpha=102):
        ov = Image.new("RGBA", self.img.size, (4, 7, 14, alpha))
        base = self.img.convert("RGBA")
        base.alpha_composite(ov)
        self.img = base.convert("RGB")
        self.d = ImageDraw.Draw(self.img)

    def elide(self, s, size, bold, maxw):
        if self.tw(s, size, bold) <= maxw:
            return s
        while len(s) > 1 and self.tw(s + "\u2026", size, bold) > maxw:
            s = s[:-1]
        return s.rstrip() + "\u2026"

    def out(self):
        return self.img.crop((0, 0, self.img.width, int(round(self.hdp * Z))))


def wrap_dp(p, text, size, bold, maxw):
    words, out, cur = text.split(" "), [], ""
    for wd in words:
        cand = wd if not cur else cur + " " + wd
        if not cur or p.tw(cand, size, bold) <= maxw:
            cur = cand
        else:
            out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def para(p, x, y, text, size, bold, col, maxw, lh):
    for ln in wrap_dp(p, text, size, bold, maxw):
        p.text(x, y, ln, size, col, bold)
        y += lh
    return y


# ---------------------------------------------------------------- tiny icons
def ic_spark(p, cx, cy, r, col):
    k = 0.26
    p.poly([(cx, cy - r), (cx + r * k, cy - r * k), (cx + r, cy), (cx + r * k, cy + r * k),
            (cx, cy + r), (cx - r * k, cy + r * k), (cx - r, cy), (cx - r * k, cy - r * k)], col)


def ic_mic(p, cx, cy, s, col):
    p.rect(cx - s * 0.17, cy - s * 0.55, cx + s * 0.17, cy + s * 0.12, r=s * 0.17, fill=col)
    p.line([(cx - s * 0.32, cy + s * 0.02), (cx - s * 0.32, cy + s * 0.2), (cx - s * 0.16, cy + s * 0.42),
            (cx, cy + s * 0.5), (cx + s * 0.16, cy + s * 0.42), (cx + s * 0.32, cy + s * 0.2),
            (cx + s * 0.32, cy + s * 0.02)], col, max(1.2, s * 0.09))
    p.line([(cx, cy + s * 0.5), (cx, cy + s * 0.75)], col, max(1.2, s * 0.09))


def ic_speaker(p, cx, cy, s, col):
    p.poly([(cx - s * 0.55, cy - s * 0.2), (cx - s * 0.22, cy - s * 0.2), (cx + s * 0.1, cy - s * 0.52),
            (cx + s * 0.1, cy + s * 0.52), (cx - s * 0.22, cy + s * 0.2), (cx - s * 0.55, cy + s * 0.2)], col)
    p.line([(cx + s * 0.32, cy - s * 0.24), (cx + s * 0.5, cy), (cx + s * 0.32, cy + s * 0.24)], col, max(1.2, s * 0.1))
    p.line([(cx + s * 0.52, cy - s * 0.4), (cx + s * 0.76, cy), (cx + s * 0.52, cy + s * 0.4)], col, max(1.2, s * 0.1))


def ic_screen(p, cx, cy, s, col):
    p.rect(cx - s * 0.6, cy - s * 0.46, cx + s * 0.6, cy + s * 0.3, r=s * 0.14, outline=col, width=max(1.2, s * 0.1))
    p.line([(cx - s * 0.3, cy + s * 0.54), (cx + s * 0.3, cy + s * 0.54)], col, max(1.2, s * 0.1))


def ic_chart(p, cx, cy, s, col):
    for dx, top, bot in ((-0.38, -0.4, 0.3), (0.0, -0.6, 0.5), (0.38, -0.2, 0.46)):
        p.line([(cx + dx * s, cy + top * s), (cx + dx * s, cy + bot * s)], col, max(1.0, s * 0.08))
        p.rect(cx + dx * s - s * 0.13, cy - s * 0.12 - dx * s * 0.4, cx + dx * s + s * 0.13, cy + s * 0.18, r=s * 0.05, fill=col)


def ic_live(p, cx, cy, s, col):
    for dx, hh in ((-0.42, 0.34), (-0.14, 0.62), (0.14, 0.46), (0.42, 0.78)):
        p.rect(cx + dx * s - s * 0.07, cy - s * hh * 0.5, cx + dx * s + s * 0.07, cy + s * hh * 0.5, r=s * 0.07, fill=col)


def ic_cam(p, cx, cy, s, col):
    p.rect(cx - s * 0.55, cy - s * 0.32, cx + s * 0.55, cy + s * 0.42, r=s * 0.16, outline=col, width=max(1.1, s * 0.1))
    p.circle(cx, cy + s * 0.05, s * 0.2, outline=col, width=max(1.1, s * 0.1))


def ic_gal(p, cx, cy, s, col):
    p.rect(cx - s * 0.56, cy - s * 0.44, cx + s * 0.56, cy + s * 0.46, r=s * 0.14, outline=col, width=max(1.1, s * 0.1))
    p.poly([(cx - s * 0.36, cy + s * 0.3), (cx - s * 0.06, cy - s * 0.08), (cx + s * 0.16, cy + s * 0.3)], col)
    p.circle(cx + s * 0.24, cy - s * 0.16, s * 0.1, fill=col)


def ic_file(p, cx, cy, s, col):
    p.rect(cx - s * 0.4, cy - s * 0.54, cx + s * 0.4, cy + s * 0.54, r=s * 0.12, outline=col, width=max(1.1, s * 0.1))
    p.line([(cx - s * 0.2, cy - s * 0.14), (cx + s * 0.2, cy - s * 0.14)], col, max(1.1, s * 0.1))
    p.line([(cx - s * 0.2, cy + s * 0.14), (cx + s * 0.2, cy + s * 0.14)], col, max(1.1, s * 0.1))


def ic_chev(p, cx, cy, s, col, left=False):
    k = -1 if left else 1
    p.line([(cx - k * s * 0.22, cy - s * 0.42), (cx + k * s * 0.22, cy), (cx - k * s * 0.22, cy + s * 0.42)], col, max(1.1, s * 0.12))


# ---------------------------------------------------------------- fake app below the overlay
def app_chart(p, title="EURUSD \u00b7 H1", right="H1 \u25be"):
    p.rect(0, 0, W, p.hdp, fill=APP_BG)
    p.text(12, 11, "14:32", 8.2, APP_TX, True)
    p.text(W - 12, 11, "5G", 8.0, APP_TX, True, "rm")
    p.rect(W - 30, 8, W - 12, 15, r=2, fill=APP_TX)
    p.rect(0, 22, W, 54, fill=APP_BAR)
    ic_chev(p, 16, 38, 7, APP_TX, left=True)
    p.text(28, 38, title, 11.5, APP_TX, True)
    p.rect(W - 54, 28, W - 12, 48, r=10, fill=NAVY2, outline=APP_LINE, width=0.8)
    p.text(W - 33, 38, right, 7.8, APP_TX, True, "mm")
    for gy in range(78, 444, 42):
        p.hline(10, W - 10, gy, APP_LINE, 0.7)
    closes = [300, 292, 286, 294, 280, 274, 282, 268, 272, 262, 256, 266, 258, 248, 254, 240, 246, 236, 242, 232]
    prev = closes[0]
    for i, c in enumerate(closes):
        x = 24 + i * 17.6
        col = UP if c <= prev else DOWN
        hi = min(prev, c) - 6 - (i % 3) * 2
        lo = max(prev, c) + 6 + (i % 2) * 3
        p.line([(x, hi), (x, lo)], col, 1.0)
        p.rect(x - 4.2, min(prev, c), x + 4.2, max(prev, c) + 1.0, r=1.2, fill=col)
        prev = c
    p.hline(10, W - 10, 255, (86, 116, 170), 0.9)
    p.rect(W - 62, 248, W - 10, 262, r=5, fill=(30, 70, 130))
    p.text(W - 36, 255, "1.26842", 6.8, (220, 236, 255), True, "mm")
    p.text(12, 428, "01:00    05:00    09:00", 6.6, APP_DIM, False)


# ---------------------------------------------------------------- AI Desk panel (Option B light card)
def panel_ai(p, x, y, soon=False):
    w = 250.0
    p.rect(x, y, x + w, y + 200, r=18, fill=LAV, outline=LAV_EDGE, width=1.1)
    # top row
    p.rect(x + 12, y + 8, x + 54, y + 26, r=9, fill=LAV_2, outline=LAV_EDGE, width=0.8)
    ic_chev(p, x + 20, y + 17, 5, GREY, left=True)
    p.text(x + 27, y + 16.6, "BACK", 6.4, GREY, True)
    ic_spark(p, x + 66, y + 17, 6.5, (112, 96, 232))
    p.text(x + 77, y + 16.6, "AI DESK", 10.6, INK, True)

    y0 = y + 34
    # ASK pill
    p.grad_rect(x + 12, y0, x + 59, y0 + 108, 23)
    ic_spark(p, x + 35.5, y0 + 22, 8, (255, 255, 255))
    p.text(x + 35.5, y0 + 46, "ASK", 10.2, (255, 255, 255), True, "mm")
    p.text(x + 35.5, y0 + 60, "type or talk", 6.2, (238, 240, 255), False, "mm")
    p.circle(x + 35.5, y0 + 86, 9, fill=(255, 255, 255))
    ic_mic(p, x + 35.5, y0 + 86, 9, PURPLE)

    xr = x + 64
    rw = 174.0
    tw = (rw - 4) / 2.0

    def tile(tx, ty, name, sub, bg, ic, iccol, gradient=False, is_soon=False):
        if gradient:
            if is_soon:
                p.grad_rect(tx, ty, tx + tw, ty + 37, 8)
                p.rect(tx, ty, tx + tw, ty + 37, r=8, fill=mix((190, 190, 200), LAV, 0.45))
            else:
                p.grad_rect(tx, ty, tx + tw, ty + 37, 8)
        else:
            fill = mix(bg, LAV, 0.5) if is_soon else bg
            p.rect(tx, ty, tx + tw, ty + 37, r=8, fill=fill)
        ic_col = mix(iccol, LAV, 0.45) if is_soon else iccol
        ic(p, tx + 14, ty + 18.5, 12, ic_col)
        p.text(tx + 26, ty + 13.5, name, 8.4, (255, 255, 255) if gradient else INK, True)
        p.text(tx + 26, ty + 25.0, sub, 5.7, (232, 236, 255) if gradient else GREY, False)
        if is_soon:
            p.rect(tx + tw - 22, ty + 3, tx + tw - 4, ty + 12, r=4, fill=SOON_BG)
            p.text(tx + tw - 13, ty + 7.2, "soon", 5.4, (255, 255, 255), True, "mm")

    tile(xr, y0, "SCREEN", "send this screen", BLUE_BG, ic_screen, BLUE, False, soon)
    tile(xr + tw + 4, y0, "CHART", "send pair chart", GREEN_BG, ic_chart, GREEN_IC)
    tile(xr, y0 + 41, "VOICE", "press to talk", PURPLE_BG, ic_mic, PURPLE_IC, False, soon)
    tile(xr + tw + 4, y0 + 41, "LIVE", "voice talk", (0, 0, 0), ic_live, (255, 255, 255), True, soon)

    cw = (rw - 6) / 3.0
    for i, (name, bg, ic, col) in enumerate((("CAMERA", PURPLE_BG, ic_cam, PURPLE_IC),
                                             ("GALLERY", AMBER_BG, ic_gal, AMBER_IC),
                                             ("FILE", ROSE_BG, ic_file, ROSE_IC))):
        cx = xr + i * (cw + 3)
        p.rect(cx, y0 + 84, cx + cw, y0 + 104, r=6, fill=mix(bg, LAV, 0.5) if soon else bg)
        ic_col = mix(col, LAV, 0.45) if soon else col
        ic(p, cx + 9, y0 + 94, 8, ic_col)
        p.text(cx + 15.5, y0 + 93.6, name, 5.9, INK if not soon else mix(INK, LAV, 0.45), True)
        if soon:
            p.rect(cx + cw - 17, y0 + 86, cx + cw - 2, y0 + 94, r=3.5, fill=SOON_BG)
            p.text(cx + cw - 9.5, y0 + 89.7, "soon", 4.6, (255, 255, 255), True, "mm")

    ys = y0 + 114
    p.rect(x + 12, ys, x + 238, ys + 32, r=10, fill=NAVY)
    p.circle(x + 22, ys + 11, 2.8, fill=GREEN_TX)
    p.text(x + 29, ys + 11, "Watching your taps \u00b7 last: AI Desk menu \u00b7 AI DESK", 6.8, (240, 244, 255), True)
    p.text(x + 29, ys + 22, "Last answer: no line yet", 6.3, NAVY_DIM, False)
    p.text(x + 14, y0 + 158, "not financial advice", 6.2, (138, 138, 168), False)


# ---------------------------------------------------------------- overlay cards (lavender)
CARD_W = 250.0


def card_frame(p, x, y, h, title, chip):
    p.rect(x, y, x + CARD_W, y + h, r=18, fill=LAV, outline=LAV_EDGE, width=1.1)
    ic_spark(p, x + 20, y + 16, 6, (112, 96, 232))
    p.text(x + 30, y + 15.6, title, 8.8, INK, True)
    cw = p.tw(chip, 5.6, True) + 13
    p.rect(x + CARD_W - 12 - cw, y + 8, x + CARD_W - 12, y + 22, r=7, fill=NAVY)
    p.text(x + CARD_W - 12 - cw / 2, y + 14.6, chip, 5.6, (255, 255, 255), True, "mm")


def btn_ghost(p, x, y, w, h, label):
    p.rect(x, y, x + w, y + h, r=h / 2, fill=LAV_2, outline=LAV_EDGE, width=0.9)
    p.text(x + w / 2, y + h / 2 - 0.2, label, 7.4, GREY, True, "mm")


def btn_grad(p, x, y, w, h, label):
    p.grad_rect(x, y, x + w, y + h, h / 2)
    p.text(x + w / 2, y + h / 2 - 0.2, label, 7.4, (255, 255, 255), True, "mm")


def btn_row(p, x, y, left, right):
    btn_ghost(p, x + 12, y, 80, 25, left)
    btn_grad(p, x + 98, y, 140, 25, right)


def thumb_box(p, x, y, w, h, kind):
    """Small picture placeholder: a mini chart (screen / photo) or a file row."""
    if kind == "file":
        p.rect(x, y, x + w, y + h, r=11, fill=ROSE_BG, outline=LAV_EDGE, width=0.8)
        p.rect(x + 12, y + h / 2 - 15, x + 42, y + h / 2 + 15, r=8, fill=(255, 255, 255))
        ic_file(p, x + 27, y + h / 2, 15, ROSE_IC)
        p.text(x + 50, y + h / 2 - 6, "trade-log.csv", 8.6, INK, True)
        p.text(x + 50, y + h / 2 + 7, "CSV file \u00b7 12 KB \u00b7 34 rows", 6.2, GREY)
        return
    p.rect(x, y, x + w, y + h, r=11, fill=mix(BLUE_BG, LAV, 0.25), outline=LAV_EDGE, width=0.8)
    p.rect(x + 5, y + 5, x + w - 5, y + h - 5, r=8, fill=(13, 20, 33))
    p.text(x + 12, y + 13, "EURUSD \u00b7 H1", 5.4, (226, 235, 246), True)
    p.text(x + w - 12, y + 13, "photo" if kind == "photo" else "screen", 5.0, (138, 154, 178), False, "rm")
    closes = [46, 42, 39, 43, 36, 34, 38, 31, 33, 28, 26, 30, 25, 21, 23, 19, 21] if h < 52 else \
             [46, 42, 39, 43, 36, 34, 38, 31, 33, 28, 26, 30, 25, 21, 23, 19, 21, 17, 19, 15, 17, 13]
    prev = closes[0]
    for i, c in enumerate(closes):
        xx = x + 12 + i * ((w - 30) / float(len(closes)))
        col = UP if c <= prev else DOWN
        p.line([(xx, y + 19 + min(prev, c) - 4), (xx, y + 19 + max(prev, c) + 4)], col, 0.8)
        p.rect(xx - 2.2, y + 19 + min(prev, c), xx + 2.2, y + 19 + max(prev, c), r=0.8, fill=col)
        prev = c


def preview_card(p, x, y, title, chip, kind, caption, question):
    h = 190 if kind == "file" else 204
    card_frame(p, x, y, h, title, chip)
    if kind == "file":
        thumb_box(p, x + 12, y + 31, 226, 46, "file")
    else:
        thumb_box(p, x + 12, y + 31, 226, 64, kind)
    p.text(x + 14, y + (84 if kind == "file" else 102), caption, 6.2, GREY)
    qy = y + (92 if kind == "file" else 110)
    p.rect(x + 12, qy, x + 238, qy + 36, r=10, fill=LAV_2, outline=LAV_EDGE, width=0.8)
    para(p, x + 19, qy + 11.5, question, 7.0, False, INK, 176, 11.0)
    p.rect(x + 200, qy + 11, x + 233, qy + 25, r=7, fill=LAV, outline=LAV_EDGE, width=0.8)
    p.text(x + 216.5, qy + 17.6, "Change", 5.8, PURPLE_IC, True, "mm")
    p.text(x + 14, qy + 46, "Picture goes to Gemini \u00b7 not saved on the server", 6.2, GREY)
    btn_row(p, x, qy + 56, "CANCEL", "SEND")


def thinking_card(p, x, y, title, chip, src_line):
    h = 178
    card_frame(p, x, y, h, title, chip)
    p.rect(x + 12, y + 31, x + 238, y + 86, r=11, fill=mix(BLUE_BG, LAV, 0.35), outline=LAV_EDGE, width=0.8)
    ic_screen(p, x + 30, y + 58, 16, BLUE)
    p.text(x + 48, y + 52, src_line, 8.0, INK, True)
    p.text(x + 48, y + 65, "Preview sent", 6.2, GREY)
    p.text(x + 14, y + 100, "Thinking\u2026 reading your screen", 8.2, INK, True)
    for i, ww in enumerate((210, 168, 120)):
        p.rect(x + 14, y + 111 + i * 9, x + 14 + ww, y + 116 + i * 9, r=2.5, fill=mix(LAV_2, LAV_EDGE, 0.5))
    p.text(x + 14, y + 143, "5-15 seconds. Close this card and the answer still saves to the desk.", 6.0, GREY)
    btn_ghost(p, x + 12, y + 152, 226, 22, "CLOSE")


def answer_card(p, x, y, title, chip, q, lines, saved, open_label="OPEN DESK"):
    qs = para_lines(p, q, 6.6, False, 226)
    wrapped = []
    for ln in lines:
        wrapped += wrap_dp(p, ln, 7.9, False, 226)
    qh = len(qs) * 9.6
    ah = len(wrapped) * 11.4
    h = 32 + qh + 6 + ah + 18 + 10 + 27 + 8
    card_frame(p, x, y, h, title, chip)
    yy = y + 32
    for ln in qs:
        p.text(x + 12, yy + 4, ln, 6.6, GREY, False)
        yy += 9.6
    yy += 6
    for ln in wrapped:
        p.text(x + 12, yy + 4, ln, 7.9, INK, False)
        yy += 11.4
    yy += 2
    p.text(x + 12, yy + 5, saved, 5.9, GREY, False)
    btn_ghost(p, x + 12, y + h - 35, 66, 25, "DONE")
    btn_grad(p, x + 84, y + h - 35, 154, 25, open_label)
    return h


def para_lines(p, text, size, bold, maxw):
    out = []
    for chunk in str(text).split("\n"):
        out += wrap_dp(p, chunk, size, bold, maxw)
    return out


def said_card(p, x, y, said):
    h = 164
    card_frame(p, x, y, h, "AI DESK \u00b7 VOICE", "PHONE SPEECH")
    p.text(x + 14, y + 39, "You said", 6.5, GREY, True)
    p.rect(x + 12, y + 47, x + 238, y + 86, r=11, fill=LAV_2, outline=LAV_EDGE, width=0.8)
    ic_mic(p, x + 28, y + 66, 11, PURPLE_IC)
    para(p, x + 40, y + 61, said, 8.4, True, INK, 188, 11.0)
    p.text(x + 14, y + 99, "From the phone speech screen. Use ASK if you want to type instead.", 6.0, GREY)
    btn_row(p, x, y + 120, "CANCEL", "SEND")


def live_card(p, x, y, state):
    """Dark LIVE card, Option A talk loop: state = ready | answer."""
    h = 170 if state == "ready" else 210
    p.rect(x, y, x + CARD_W, y + h, r=16, fill=NAVY, outline=NAVY3, width=1.2)
    ic_spark(p, x + 20, y + 17, 6.5, (168, 158, 255))
    p.text(x + 31, y + 16.6, "AI DESK \u00b7 LIVE", 8.8, (255, 255, 255), True)
    p.rect(x + CARD_W - 44, y + 8, x + CARD_W - 12, y + 24, r=8, fill=NAVY2, outline=NAVY3, width=0.8)
    p.circle(x + CARD_W - 35, y + 16, 2.4, fill=GREEN_TX)
    p.text(x + CARD_W - 29, y + 15.8, "ON", 5.6, NAVY_TX, True)
    if state == "ready":
        cx, cy = x + CARD_W / 2, y + 72
        p.grad_rect(cx - 27, cy - 27, cx + 27, cy + 27, 27)
        ic_mic(p, cx, cy, 24, (255, 255, 255))
        p.text(cx, y + 116, "Tap to talk", 10.0, (255, 255, 255), True, "mm")
        t = "The desk answers out loud. Tap again to ask more."
        tl = wrap_dp(p, t, 6.6, False, 190)
        for i, ln in enumerate(tl):
            p.text(cx, y + 130 + i * 9, ln, 6.6, NAVY_DIM, False, "mm")
        p.rect(x + CARD_W - 54, y + h - 22, x + CARD_W - 12, y + h - 8, r=7, fill=NAVY2, outline=NAVY3, width=0.8)
        p.text(x + CARD_W - 33, y + h - 15.2, "END", 5.6, NAVY_TX, True, "mm")
        p.text(x + 14, y + h - 15, "not financial advice", 5.8, NAVY_DIM)
    else:
        p.text(x + 14, y + 38, "You: what changed in the last hour?", 6.5, NAVY_DIM)
        lines = ["No new Pair Chart alert in the last hour.", "One new Pattern Agent scan: NSDQ M15 LONG.",
                 "Asia report today: EURUSD SELL, score 6.", "Watch last week high 1.26890 on EURUSD."]
        yy = y + 51
        for ln in lines:
            for part in wrap_dp(p, ln, 7.4, False, 226):
                p.text(x + 14, yy + 4, part, 7.4, NAVY_TX)
                yy += 10.6
        p.rect(x + 12, y + 102, x + 238, y + 124, r=11, fill=NAVY2, outline=NAVY3, width=0.8)
        ic_speaker(p, x + 26, y + 113, 10, GREEN_TX)
        p.text(x + 38, y + 112.6, "Reading aloud\u2026", 7.2, GREEN_TX, True)
        p.rect(x + 190, y + 105, x + 232, y + 121, r=8, fill=NAVY3)
        p.text(x + 211, y + 112.8, "STOP", 5.8, (255, 255, 255), True, "mm")
        p.grad_rect(x + 12, y + 132, x + 238, y + 158, 13)
        p.text(x + 125, y + 144.6, "TAP TO TALK AGAIN", 7.2, (255, 255, 255), True, "mm")
        p.rect(x + CARD_W - 54, y + h - 22, x + CARD_W - 12, y + h - 8, r=7, fill=NAVY2, outline=NAVY3, width=0.8)
        p.text(x + CARD_W - 33, y + h - 15.2, "END", 5.6, NAVY_TX, True, "mm")
        p.text(x + 14, y + h - 15, "not financial advice", 5.8, NAVY_DIM)


# ---------------------------------------------------------------- phone screens
SCREEN_Q = "Read this screen. What stands out and what would I watch next?"
PIC_Q = "Read this picture. What stands out and what would I watch next?"
FILE_Q = "Read this file. What stands out and what would I watch next?"

SCREEN_ANS = ["Price is 18 pips under last week high 1.26890.",
              "Asia range is 42 pips; price is near the mid.",
              "No new Pattern Agent signal on EURUSD H1.",
              "Watch 1.26890: a touch fires the High Low alert."]
VOICE_ANS = ["No new Pair Chart alert in the last hour.",
             "One new Pattern Agent scan: NSDQ M15 LONG.",
             "Asia report today: EURUSD SELL, score 6.",
             "Watch last week high 1.26890 on EURUSD."]


def s_panel(soon):
    p = P()
    app_chart(p)
    p.dim(104)
    panel_ai(p, 71.5, 122, soon)
    return p.out()


def s_prompt():
    p = P()
    app_chart(p)
    p.dim(156)
    x0, x1, y0, y1 = 44, W - 44, 128, 306
    p.rect(x0, y0, x1, y1, r=16, fill=(30, 34, 44), outline=(70, 78, 96), width=1)
    p.text(x0 + 16, y0 + 22, "Start recording or casting", 8.8, (255, 255, 255), True)
    p.text(x0 + 16, y0 + 35, "with BTMM 3x ADR?", 8.8, (255, 255, 255), True)
    para(p, x0 + 16, y0 + 56, "Android will show everything on your screen to this app. Tap Start now to pick this screen.",
         7.2, False, NAVY_TX, x1 - x0 - 32, 11.0)
    p.text(x0 + 16, y1 - 22, "Android asks every time. Your OK is needed.", 6.2, NAVY_DIM)
    p.text(x1 - 86, y1 - 22, "CANCEL", 7.0, (150, 180, 250), True)
    p.text(x1 - 16, y1 - 22, "START NOW", 7.0, (150, 180, 250), True, "rm")
    return p.out()


def s_screen_preview():
    p = P()
    app_chart(p)
    p.dim(104)
    preview_card(p, 71.5, 112, "AI DESK \u00b7 SCREEN", "SEND PICTURE", "screen",
                 "This screen \u00b7 shrunk to 1280 px JPEG", SCREEN_Q)
    return p.out()


def s_screen_thinking():
    p = P()
    app_chart(p)
    p.dim(104)
    thinking_card(p, 71.5, 126, "AI DESK \u00b7 SCREEN", "GEMINI", "This screen \u00b7 1080 \u00d7 2400")
    return p.out()


def s_screen_answer():
    p = P()
    app_chart(p)
    p.dim(104)
    answer_card(p, 71.5, 112, "AI DESK \u00b7 SCREEN", "GEMINI", "You: " + SCREEN_Q, SCREEN_ANS,
                "Saved to desk feed \u00b7 picture not saved \u00b7 not financial advice")
    return p.out()


def s_camera():
    p = P(450)
    p.rect(0, 0, W, 450, fill=(0, 0, 0))
    p.text(16, 24, "Photo", 10.5, (255, 255, 255), True)
    p.rect(W - 92, 13, W - 46, 35, r=11, fill=(38, 40, 46))
    p.text(W - 69, 24, "Auto \u25be", 7.2, (255, 255, 255), True, "mm")
    p.circle(W - 26, 24, 10, fill=(38, 40, 46))
    ic_live(p, W - 26, 24, 9, (255, 255, 255))
    # viewfinder: a photo of a chart on paper
    p.rect(14, 52, W - 14, 372, r=14, fill=(22, 25, 32), outline=(52, 56, 68), width=1)
    p.rect(52, 86, W - 52, 338, r=6, fill=(236, 239, 244))
    p.text(66, 104, "EURUSD \u00b7 H1", 7.6, (30, 40, 56), True)
    for gy in range(126, 322, 34):
        p.hline(64, W - 64, gy, (206, 212, 222), 0.8)
    closes = [280, 268, 262, 272, 250, 240, 252, 228, 236, 216, 204, 220, 208, 190, 200, 178, 186, 166]
    prev = closes[0]
    for i, c in enumerate(closes):
        xx = 80 + i * 13.2
        col = (26, 150, 110) if c <= prev else (210, 62, 62)
        p.line([(xx, min(prev, c) - 6), (xx, max(prev, c) + 6)], col, 1.0)
        p.rect(xx - 3.4, min(prev, c), xx + 3.4, max(prev, c), r=1.0, fill=col)
        prev = c
    # shutter row
    p.circle(W / 2, 406, 25, outline=(255, 255, 255), width=2.6)
    p.circle(W / 2, 406, 19, fill=(255, 255, 255))
    p.rect(22, 392, 54, 424, r=8, fill=(60, 62, 70), outline=(110, 114, 126), width=0.8)
    ic_gal(p, 38, 408, 12, (220, 224, 232))
    p.rect(W - 78, 394, W - 22, 420, r=13, fill=(34, 36, 42))
    p.text(W - 50, 406.6, "Gallery", 7.2, (255, 255, 255), True, "mm")
    return p.out()


def s_gallery():
    p = P(450)
    p.rect(0, 0, W, 450, fill=(17, 19, 25))
    p.text(14, 22, "Photos", 12.0, (255, 255, 255), True)
    p.text(W - 14, 22, "Cancel", 8.2, (150, 180, 250), True, "rm")
    p.text(14, 42, "Recent \u00b7 tap a photo", 7.0, (150, 160, 178))
    gx, gy0 = 14, 54
    gap = 5
    cw = (W - 28 - 2 * gap) / 3.0
    ch = 78
    cols = [(52, 78, 120), (60, 92, 84), (112, 78, 64), (70, 72, 110), (30, 92, 128), (104, 84, 58)]
    for i in range(9):
        r, c = divmod(i, 3)
        x = gx + c * (cw + gap)
        y = gy0 + r * (ch + gap)
        on = i == 4
        p.rect(x, y, x + cw, y + ch, r=9, fill=(28, 34, 46), outline=(150, 180, 250) if on else (44, 50, 64), width=2.2 if on else 0.8)
        if i == 4 or i == 1:
            p.rect(x + 5, y + 5, x + cw - 5, y + ch - 5, r=6, fill=(236, 239, 244))
            prev = 50
            for k, c2 in enumerate([48, 44, 46, 38, 41, 32, 36, 28]):
                xx = x + 12 + k * ((cw - 24) / 8.0)
                col = (26, 150, 110) if c2 <= prev else (210, 62, 62)
                p.rect(xx - 2.2, y + 12 + min(prev, c2), xx + 2.2, y + 12 + max(prev, c2), r=0.8, fill=col)
                prev = c2
        else:
            a, b, c3 = cols[i % len(cols)]
            p.rect(x + 6, y + 6, x + cw - 6, y + ch - 22, r=6, fill=mix((18, 24, 38), (a, b, c3), 0.65))
            p.rect(x + 12, y + ch - 17, x + cw * 0.6, y + ch - 12, r=2.5, fill=(70, 80, 100))
        if on:
            p.circle(x + cw - 14, y + 14, 8, fill=(66, 133, 244))
            p.line([(x + cw - 17.5, y + 14), (x + cw - 14.8, y + 16.8), (x + cw - 10.2, y + 11.4)], (255, 255, 255), 1.2)
    btn_grad(p, 14, 330, W - 28, 30, "USE THIS PHOTO")
    p.text(W / 2, 380, "Photo \u2192 same preview card as SCREEN", 7.2, (150, 160, 178), False, "mm")
    p.text(W / 2, 398, "The picture stays in the app until you tap SEND", 7.0, (130, 140, 158), False, "mm")
    return p.out()


def s_file_preview():
    p = P()
    app_chart(p)
    p.dim(104)
    preview_card(p, 71.5, 122, "AI DESK \u00b7 FILE", "SEND FILE", "file",
                 "CSV file \u00b7 12 KB \u00b7 34 rows", FILE_Q)
    return p.out()


def s_voice_input():
    p = P()
    app_chart(p)
    p.dim(130)
    p.rect(0, 238, W, 450, r=22, fill=(32, 33, 37), outline=(62, 64, 72), width=1)
    p.rect(W / 2 - 18, 248, W / 2 + 18, 252, r=2, fill=(96, 98, 108))
    p.text(W / 2, 274, "Speak now", 12.5, (255, 255, 255), True, "mm")
    cx, cy = W / 2, 330
    p.grad_rect(cx - 26, cy - 26, cx + 26, cy + 26, 26)
    ic_mic(p, cx, cy, 22, (255, 255, 255))
    for dx, hh in ((-54, 10), (-42, 20), (-30, 14), (30, 14), (42, 20), (54, 10)):
        p.rect(cx + dx - 1.6, cy - hh / 2, cx + dx + 1.6, cy + hh / 2, r=1.6, fill=(150, 156, 172))
    p.text(W / 2, 384, "Try saying: what changed in the last hour?", 7.2, (168, 176, 192), False, "mm")
    p.text(18, 428, "CANCEL", 7.4, (168, 176, 192), True)
    p.text(W - 18, 428, "speech by the Google app", 6.4, (120, 128, 144), False, "rm")
    return p.out()


def s_voice_said():
    p = P()
    app_chart(p)
    p.dim(104)
    said_card(p, 71.5, 136, "what changed in the last hour?")
    return p.out()


def s_voice_answer():
    p = P()
    app_chart(p)
    p.dim(104)
    answer_card(p, 71.5, 112, "AI DESK \u00b7 VOICE", "GEMINI", "You said: what changed in the last hour?", VOICE_ANS,
                "Saved to desk feed \u00b7 not financial advice")
    return p.out()


def s_live_ready():
    p = P()
    app_chart(p)
    p.dim(104)
    live_card(p, 71.5, 136, "ready")
    return p.out()


def s_live_answer():
    p = P()
    app_chart(p)
    p.dim(104)
    live_card(p, 71.5, 118, "answer")
    return p.out()


# ---------------------------------------------------------------- sheet helpers
def sw(d, text, px, maxw, bold=False):
    f = sfont(px, bold)
    words, out, cur = text.split(" "), [], ""
    for wd in words:
        cand = wd if not cur else cur + " " + wd
        if not cur or d.textlength(cand, font=f) <= maxw:
            cur = cand
        else:
            out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def bullets_height(d, items, px, maxw, lh=19.0, gap=4):
    f = sfont(px, False)
    h = 0
    for it in items:
        h += len(sw(d, it, px, maxw - 14)) * lh + gap
    return h


def draw_bullets(d, x, y, items, px, fill, maxw, lh=19.0, gap=4):
    f = sfont(px, False)
    for it in items:
        lines = sw(d, it, px, maxw - 14)
        d.ellipse([x, y + 6, x + 5, y + 11], fill=S_GOLD)
        for ln in lines:
            d.text((x + 12, y), ln, font=f, fill=fill, anchor="la")
            y += lh
        y += gap
    return y


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    imgs = {
        "panel_now": s_panel(True), "panel_new": s_panel(False),
        "prompt": s_prompt(), "scr_prev": s_screen_preview(), "scr_ans": s_screen_answer(),
        "camera": s_camera(), "gallery": s_gallery(), "file_prev": s_file_preview(),
        "voice_in": s_voice_input(), "voice_said": s_voice_said(), "voice_ans": s_voice_answer(),
        "live_ready": s_live_ready(), "live_ans": s_live_answer(),
    }
    for k, im in imgs.items():
        print("phone", k, im.size)

    M, G = 40, 16
    PW = int(round(W * Z))
    PH = int(round(CAP_DP * Z))
    SW = 2 * M + 3 * PW + 2 * G
    TOP = 126
    ROW_GAP = 24

    PANEL_NOTES = [
        "No new menu. The panel keeps the same look, the same spot and the live strip.",
        "SCREEN, VOICE, LIVE, CAMERA, GALLERY, FILE lose the dim look and the \u201csoon\u201d tag.",
        "Every tap is logged (screen, voice, camera, gallery, file) and shows in the live strip.",
        "Pictures and voice use the same desk and the same limits as text ASK: 15 an hour, 60 a day, one at a time.",
    ]
    LIVE_NOTES = [
        "Natural back-and-forth audio; you can cut in mid-sentence. More like a phone call.",
        "Needs a paid Gemini Live API key and a new audio relay on the phone server. Cost per minute: a cost check comes first.",
        "More work to build. I do not suggest it now.",
        "Option A uses the same text desk, the same answers and the same limits. No new API. No extra cost.",
    ]
    ROWS = [
        ("1 \u00b7 THE PANEL \u2014 all six tiles switch on", [
            ("NOW (v3.54)", "panel_now", ["Six tiles and chips are dimmed with a \u201csoon\u201d tag. A tap shows the toast \u201cNext build\u201d."]),
            ("BUILD 2", "panel_new", ["SCREEN, VOICE, LIVE, CAMERA, GALLERY, FILE are live. Same lavender card, same live strip."]),
        ], ("WHAT CHANGES", PANEL_NOTES)),
        ("2 \u00b7 SCREEN \u2014 Android asks first, then a preview card, then the answer", [
            ("1 \u00b7 ANDROID ASKS", "prompt", ["Android\u2019s own screen prompt. No picture can be taken without your OK. It asks every time."]),
            ("2 \u00b7 PREVIEW + QUESTION", "scr_prev", ["Your screen as a small picture. The default question is filled in; tap Change to type your own. CANCEL or SEND."]),
            ("3 \u00b7 ANSWER CARD", "scr_ans", ["A \u201cThinking\u2026\u201d card shows first (5-15 s). Then the answer opens over the app. Saved to the desk feed; the picture is not saved."]),
        ], None),
        ("3 \u00b7 CAMERA, GALLERY, FILE \u2014 same preview card, same answer card", [
            ("CAMERA", "camera", ["The phone camera opens. Take a photo of a chart or a screen; it goes to the same preview card."]),
            ("GALLERY", "gallery", ["Pick one photo. Then the same preview card and answer card as SCREEN."]),
            ("FILE", "file_prev", ["Pick a picture, PDF or text/CSV file up to 6 MB. The default question is filled in; tap Change to type your own."]),
        ], None),
        ("4 \u00b7 VOICE \u2014 press to talk (no typing)", [
            ("PHONE SPEECH", "voice_in", ["Tap VOICE: the phone speech screen opens (Google app). Speak your question."]),
            ("YOU SAID", "voice_said", ["The words come back on a small card. Check them, then SEND or CANCEL."]),
            ("ANSWER CARD", "voice_ans", ["Same answer card as SCREEN, saved to the desk feed. Prefer typing? Use ASK."]),
        ], None),
        ("5 \u00b7 LIVE \u2014 two-way voice talk (pick A or B)", [
            ("OPTION A \u00b7 READY (my pick)", "live_ready", ["Tap LIVE: a dark card with a big mic. Tap to talk; the desk answers out loud."]),
            ("OPTION A \u00b7 ANSWERING", "live_ans", ["The phone voice reads the answer aloud (Google TTS is on your phone). Tap to talk again; END closes it."]),
        ], ("OPTION B \u00b7 GEMINI LIVE API (real-time voice)", LIVE_NOTES)),
    ]

    STAY = [
        "One desk, one engine: Gemini reads pictures. The local backup stays for text ASK only. If Gemini is out or capped, the card says so and no picture is sent.",
        "Same limits: 15 ASK an hour, 60 desk calls a day, 400 Gemini calls a day shared with Pattern Agent; one ask at a time.",
        "Pictures and files are not saved on the phone server. The feed keeps only the question and the answer text.",
        "Pictures shrink on the phone (max 1280 px JPEG). Files up to 6 MB (picture, PDF, text or CSV).",
        "No orders, no push alerts, no settings changed. Research only, not financial advice.",
        "Next app v3.55 (code 77) + phone server update. Screen capture needs an Android prompt each time.",
    ]
    OPEN = [
        "1. LIVE: A = talk loop with the phone voice (my pick) or B = Gemini Live real-time voice (cost check first).",
        "2. Where the answer shows: A = answer card over the app (my pick) or B = open the /desk page in the browser.",
        "3. Your own question: A = default question, tap Change to type your own (my pick) or B = default question only.",
        "4. Order: SCREEN, CAMERA, GALLERY, FILE -> VOICE -> LIVE (my pick). Say if you want all of it in one build.",
        "If this sounds right, say go. Then I write the spec and build.",
    ]
    FOOT = ("Preview drawing only (not a phone screenshot). Example data. Nothing changes on the phone or server until you pick. "
            "Not financial advice.")

    measure = ImageDraw.Draw(Image.new("RGB", (10, 10)))

    def row_h(item_row):
        heading, items, extra = item_row
        cap_w = PW - 4
        ch = 0
        for _, _, caps in items:
            n = len(sw(measure, " ".join(caps), 13.5, cap_w))
            ch = max(ch, n * 18 + 2)
        h = 30 + 22 + PH + 8 + ch
        if extra:
            eh = 44 + bullets_height(measure, extra[1], 14, PW - 28, 19.5, 4) + 12
            h = max(h, 30 + eh)
        return h

    heights = [row_h(r) for r in ROWS]
    notes_w = (SW - 2 * M - 40) / 2.0
    notes_h = (18 + 28 + max(bullets_height(measure, STAY, 14.5, notes_w, 20.5, 5),
                             bullets_height(measure, OPEN, 14.5, notes_w, 20.5, 5)) + 18)
    TOTAL_H = int(TOP + sum(heights) + ROW_GAP * len(ROWS) + notes_h + 54 + 44)

    sheet = Image.new("RGB", (SW, TOTAL_H), SHEET_BG)
    d = ImageDraw.Draw(sheet)
    d.text((M, 24), "AI Desk Build 2 \u2014 SCREEN, CAMERA, GALLERY, FILE, VOICE, LIVE (preview drawing)",
           font=sfont(30, True), fill=S_TXT, anchor="la")
    d.text((M, 66), "The six tiles that are dimmed with \u201csoon\u201d in the AI Desk panel switch on. "
                    "Pictures, files and voice all use the same desk and answer card over the app. Phone width 393 dp. Drawing only.",
           font=sfont(15, False), fill=S_DIM, anchor="la")
    d.text((SW - M, 26), "EXAMPLE DATA", font=sfont(12, True), fill=S_DIM, anchor="ra")

    def paste_phone(img, x, y, radius=20):
        x, y = int(round(x)), int(round(y))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
        sheet.paste(img, (x, y), mask)
        d.rounded_rectangle([x, y, x + img.width - 1, y + img.height - 1], radius=radius, outline=COL_LINE, width=2)

    y = TOP
    for (heading, items, extra), rh in zip(ROWS, heights):
        d.text((M, y), heading, font=sfont(20, True), fill=S_GOLD, anchor="la")
        yy = y + 30
        for i, (lab, key, caps) in enumerate(items):
            x = M + i * (PW + G)
            d.text((x + 2, yy), lab, font=sfont(12.5, True), fill=S_DIM, anchor="la")
            paste_phone(imgs[key], x, yy + 22)
            cy = yy + 22 + PH + 8
            for ln in sw(d, " ".join(caps), 13.5, PW - 4):
                d.text((x + 2, cy), ln, font=sfont(13.5, False), fill=S_SOFT, anchor="la")
                cy += 18
        if extra:
            etitle, eitems = extra
            ex = M + 2 * (PW + G)
            eh = 44 + bullets_height(d, eitems, 14, PW - 28, 19.5, 4) + 12
            d.rounded_rectangle([ex, yy, ex + PW, yy + eh], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
            d.text((ex + 16, yy + 14), etitle, font=sfont(14.5, True), fill=S_GOLD, anchor="la")
            draw_bullets(d, ex + 16, yy + 42, eitems, 14, S_SOFT, PW - 30, 19.5, 4)
        y += rh + ROW_GAP

    # notes panel
    nx0, ny0 = M, y
    nx1 = SW - M
    d.rounded_rectangle([nx0, ny0, nx1, ny0 + notes_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((nx0 + 18, ny0 + 14), "WHAT STAYS THE SAME", font=sfont(17, True), fill=S_GOLD, anchor="la")
    draw_bullets(d, nx0 + 18, ny0 + 44, STAY, 14.5, S_SOFT, notes_w, 20.5, 5)
    ox = nx0 + 20 + notes_w
    d.line([(ox, ny0 + 14), (ox, ny0 + notes_h - 14)], fill=COL_LINE, width=1)
    d.text((ox + 20, ny0 + 14), "OPEN POINTS FOR YOU", font=sfont(17, True), fill=S_GOLD, anchor="la")
    draw_bullets(d, ox + 20, ny0 + 44, OPEN, 14.5, S_SOFT, notes_w, 20.5, 5)

    d.line([(M, TOTAL_H - 42), (SW - M, TOTAL_H - 42)], fill=COL_LINE, width=1)
    d.text((M, TOTAL_H - 22), FOOT, font=sfont(13.5, False), fill=S_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_ai_desk_build2.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
