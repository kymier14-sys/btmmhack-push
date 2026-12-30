#!/usr/bin/env python3
"""Preview: AI Desk widget - 3 layout options (PIL drawing only).

User request (2026-12-25 06:16 UTC): "a live AI think and talk while we go
through our analyst process as if almost is trading for us by looking at the
chart going through the buttons all lifetime and learning.. the picture
demonstrates the Gemini widget and I imagine the AI or model would have the
same type of widget as well".

Plan given then (alerts/README.md, 2026-12-25): taps go to the phone server;
the AI gets the candles, levels, alerts, last scans, record and lessons; cells
ASK / SCREEN / CHART / CAMERA / GALLERY / FILE / LIVE; a widget like the
Gemini one; 3 drawn options first, then a spec, then build.

This tool draws 3 layouts of the AI Desk home screen widget (4x3 card,
250 x 140 dp, the same default size as the Pattern Agent widget):
  A  ASK bar + 6 shortcut tiles (Gemini grid style, white card)
  B  gradient sparkle pill + big tiles (Gemini bar style)
  C  dark live desk card (last tap, thinking bubble, recent taps, buttons)
and the 3 live states of Option A (idle / thinking / talking).

Drawing only: no app, server, phone or data change; not a phone screenshot.
Writes shots/preview_ai_desk_widget_options.png and
shots/preview_ai_desk_widget_states.png. Not financial advice.
"""
import math
import os
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFont

RB = "/tmp/Roboto-Bold.ttf"
RR = "/tmp/Roboto-Regular.ttf"
if not (os.path.exists(RB) and os.path.exists(RR)):
    import matplotlib
    _fd = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
    RB = os.path.join(_fd, "DejaVuSans-Bold.ttf")
    RR = os.path.join(_fd, "DejaVuSans.ttf")

Z = 2.2  # px per dp on the widget drawings
WID_W, WID_H = 250.0, 140.0  # dp: 4x3 card

# sheet colours (same family as the other BTMM preview sheets)
SHEET_BG = (9, 16, 28)
COL_BG = (15, 24, 39)
COL_LINE = (34, 52, 78)
SHEET_TEXT = (232, 240, 250)
SHEET_DIM = (150, 166, 188)
SHEET_GOLD = (255, 226, 140)
BODY = (214, 226, 240)

# widget colours
INK = (15, 27, 45)
GREY = (91, 107, 128)
WHITE = (255, 255, 255)
EDGE = (216, 225, 237)
LAV = (247, 245, 255)
LAV_EDGE = (219, 213, 246)
NAVY = (17, 30, 52)
NAVY_2 = (27, 44, 74)
NAVY_3 = (34, 51, 90)
NAVY_INK = (70, 95, 145)
NAVY_TX = (214, 224, 238)
NAVY_DIM = (140, 156, 180)
GREEN = (30, 158, 90)
BLUE = (46, 123, 214)
PURPLE = (98, 82, 232)
PURPLE_TX = (168, 158, 255)
PURPLE_BG = (243, 232, 253)
PURPLE_IC = (98, 78, 210)
BLUE_BG = (232, 240, 254)
GREEN_BG = (230, 246, 238)
GREEN_IC = (30, 150, 88)
AMBER_BG = (254, 243, 220)
AMBER_IC = (190, 130, 16)
ROSE_BG = (253, 232, 241)
ROSE_IC = (200, 70, 130)
ASK_BG = (242, 245, 250)
ASK_EDGE = (219, 228, 239)
GRAD = [(66, 133, 244), (155, 93, 229), (217, 101, 112)]  # blue -> purple -> pink


@lru_cache(maxsize=None)
def sfont(px, bold=False):
    return ImageFont.truetype(RB if bold else RR, px)


def grad_rgb(w, h):
    """Horizontal blue -> purple -> pink gradient (Gemini-like sparkle colour)."""
    w = max(1, int(w))
    h = max(1, int(h))
    g = Image.new("RGB", (w, h))
    px = g.load()
    for x in range(w):
        t = x / max(1, w - 1)
        if t < 0.5:
            u = t / 0.5
            a, b = GRAD[0], GRAD[1]
        else:
            u = (t - 0.5) / 0.5
            a, b = GRAD[1], GRAD[2]
        c = tuple(int(round(a[i] + (b[i] - a[i]) * u)) for i in range(3))
        for y in range(h):
            px[x, y] = c
    return g


def spark_poly(cx, cy, r, sq=0.30):
    pts = []
    for i in range(8):
        a = -math.pi / 2 + i * math.pi / 4
        rr = r if i % 2 == 0 else r * sq
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


class Wid:
    """One 4x3 widget card at Z px per dp, transparent outside the rounded card."""

    def __init__(self, w_dp=WID_W, h_dp=WID_H):
        self.w = int(round(w_dp * Z))
        self.h = int(round(h_dp * Z))
        self.img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    def _b(self, x0, y0, x1, y1):
        return [round(x0 * Z), round(y0 * Z), round(x1 * Z), round(y1 * Z)]

    def rrect(self, x0, y0, x1, y1, r=0.0, fill=None, outline=None, width=1.0):
        self.d.rounded_rectangle(
            self._b(x0, y0, x1, y1), radius=round(r * Z), fill=fill, outline=outline,
            width=(0 if outline is None else max(1, int(round(width * Z)))))

    def circle(self, cx, cy, r, fill=None, outline=None, width=1.0):
        self.d.ellipse(
            [round((cx - r) * Z), round((cy - r) * Z), round((cx + r) * Z), round((cy + r) * Z)],
            fill=fill, outline=outline, width=(0 if outline is None else max(1, int(round(width * Z)))))

    def line(self, pts, fill, width=1.0):
        self.d.line([(round(x * Z), round(y * Z)) for x, y in pts], fill=fill,
                    width=max(1, int(round(width * Z))), joint="curve")

    def grad_rect(self, x0, y0, x1, y1, r=0.0):
        bx = self._b(x0, y0, x1, y1)
        w, h = bx[2] - bx[0], bx[3] - bx[1]
        g = grad_rgb(w, h)
        m = Image.new("L", (w, h), 0)
        ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=round(r * Z), fill=255)
        self.img.paste(g, (bx[0], bx[1]), m)

    def spark(self, cx, cy, r, fill=None):
        x0 = int(round(cx * Z - r * Z)) - 1
        y0 = int(round(cy * Z - r * Z)) - 1
        size = int(round(2 * r * Z)) + 2
        g = grad_rgb(size, size) if fill is None else Image.new("RGB", (size, size), fill)
        m = Image.new("L", (size, size), 0)
        ImageDraw.Draw(m).polygon(spark_poly(cx * Z - x0, cy * Z - y0, r * Z, 0.30), fill=255)
        self.img.paste(g, (x0, y0), m)

    def text(self, x, y, s, sp, fill, bold=False, anchor="lm"):
        f = sfont(max(4, int(round(sp * Z))), bold)
        self.d.text((round(x * Z), round(y * Z)), s, font=f, fill=fill, anchor=anchor)

    def tw(self, s, sp, bold=False):
        f = sfont(max(4, int(round(sp * Z))), bold)
        return f.getlength(s) / Z


# ------------------------------------------------------------------ icons
def ic_mic(w, cx, cy, s, col=WHITE, lw=1.3):
    w.rrect(cx - 0.34 * s, cy - 1.0 * s, cx + 0.34 * s, cy + 0.10 * s, r=0.34 * s, fill=col)
    bb = w._b(cx - 0.78 * s, cy - 0.45 * s, cx + 0.78 * s, cy + 0.48 * s)
    w.d.arc(bb, start=0, end=180, fill=col, width=max(1, int(round(lw * Z))))
    w.line([(cx, cy + 0.48 * s), (cx, cy + 0.82 * s)], col, lw)
    w.line([(cx - 0.55 * s, cy + 0.82 * s), (cx + 0.55 * s, cy + 0.82 * s)], col, lw)


def ic_screen(w, cx, cy, s, col, lw=1.3):
    w.rrect(cx - s, cy - 0.72 * s, cx + s, cy + 0.62 * s, r=0.28 * s, outline=col, width=lw)
    for dx, dy in ((-0.42, -0.22), (0.42, -0.22), (-0.42, 0.22), (0.42, 0.22)):
        w.rrect(cx + dx * s - 0.24 * s, cy + dy * s - 0.13 * s,
                cx + dx * s + 0.24 * s, cy + dy * s + 0.13 * s, r=0.06 * s, fill=col)


def ic_chart(w, cx, cy, s, col, lw=1.2):
    for dx, top, bot, bh in ((-0.62, -0.9, 0.75, 0.52), (0.0, -0.55, 0.95, 0.64), (0.62, -0.95, 0.55, 0.5)):
        x = cx + dx * s
        w.line([(x, cy + top * s), (x, cy + bot * s)], col, lw)
        w.rrect(x - 0.2 * s, cy - bh * s * 0.5, x + 0.2 * s, cy + bh * s * 0.5, r=0.08 * s, fill=col)


def ic_camera(w, cx, cy, s, col, lw=1.3):
    w.rrect(cx - s, cy - 0.6 * s, cx + s, cy + 0.72 * s, r=0.24 * s, outline=col, width=lw)
    w.rrect(cx - 0.34 * s, cy - 0.86 * s, cx + 0.34 * s, cy - 0.62 * s, r=0.08 * s, fill=col)
    w.circle(cx, cy + 0.06 * s, 0.34 * s, outline=col, width=lw)
    w.circle(cx, cy + 0.06 * s, 0.12 * s, fill=col)


def ic_gallery(w, cx, cy, s, col, lw=1.3):
    w.rrect(cx - s, cy - 0.78 * s, cx + s, cy + 0.78 * s, r=0.26 * s, outline=col, width=lw)
    w.circle(cx + 0.45 * s, cy - 0.3 * s, 0.16 * s, fill=col)
    w.line([(cx - 0.78 * s, cy + 0.52 * s), (cx - 0.2 * s, cy - 0.08 * s),
            (cx + 0.24 * s, cy + 0.36 * s), (cx + 0.52 * s, cy + 0.12 * s),
            (cx + 0.78 * s, cy + 0.4 * s)], col, lw)


def ic_file(w, cx, cy, s, col, lw=1.3):
    pts = [(cx - 0.62 * s, cy - s), (cx + 0.22 * s, cy - s), (cx + 0.62 * s, cy - 0.6 * s),
           (cx + 0.62 * s, cy + s), (cx - 0.62 * s, cy + s)]
    w.d.polygon([(round(x * Z), round(y * Z)) for x, y in pts], outline=col,
                width=max(1, int(round(lw * Z))))
    w.line([(cx + 0.22 * s, cy - s), (cx + 0.22 * s, cy - 0.6 * s), (cx + 0.62 * s, cy - 0.6 * s)], col, lw)
    w.line([(cx - 0.32 * s, cy + 0.1 * s), (cx + 0.32 * s, cy + 0.1 * s)], col, lw)
    w.line([(cx - 0.32 * s, cy + 0.46 * s), (cx + 0.32 * s, cy + 0.46 * s)], col, lw)


def ic_live(w, cx, cy, s, col, lw=1.4):
    for i, hgt in enumerate((0.45, 1.0, 0.62, 1.32, 0.7, 0.4)):
        x = cx + (i - 2.5) * 0.36 * s
        w.rrect(x - 0.1 * s, cy - hgt * s * 0.5, x + 0.1 * s, cy + hgt * s * 0.5, r=0.1 * s, fill=col)


# ------------------------------------------------------------------ parts
def chip(w, x0, y0, x1, y1, text, sp, bg, fg, r=4.0, bold=True):
    w.rrect(x0, y0, x1, y1, r=r, fill=bg)
    w.text((x0 + x1) / 2.0, (y0 + y1) / 2.0 - 0.1, text, sp, fg, bold, "mm")


def tile(w, x0, y0, x1, y1, name, sub, icon, bg, ic_col, grad=False,
         name_col=INK, sub_col=GREY, name_sp=7.4, sub_sp=5.9, r=7.0):
    if grad:
        w.grad_rect(x0, y0, x1, y1, r=r)
    else:
        w.rrect(x0, y0, x1, y1, r=r, fill=bg)
    cy = (y0 + y1) / 2.0
    icon(w, x0 + 13.0, cy, 5.6, ic_col)
    tx = x0 + 23.5
    w.text(tx, cy - 4.6, name, name_sp, name_col, True, "lm")
    w.text(tx, cy + 5.2, sub, sub_sp, sub_col, False, "lm")


def strip(w, state):
    """Dark live strip at the bottom of the light cards: watching / thinking / talking."""
    w.rrect(8, 115.5, 242, 135.5, r=7, fill=NAVY)
    if state == "idle":
        w.circle(16.5, 123.0, 1.7, fill=(120, 140, 170))
        w.text(21.5, 123.0, "Watching your taps \u00b7 no taps yet", 6.9, NAVY_TX, True, "lm")
        w.text(21.5, 130.6, "Tap Ask AI Desk or a tile to start", 6.5, NAVY_DIM, False, "lm")
    elif state == "think":
        w.circle(16.5, 123.0, 1.7, fill=PURPLE_TX)
        w.text(21.5, 123.0, "You tapped: Pattern Agent \u00b7 GBP/USD M15", 6.9, NAVY_TX, True, "lm")
        w.text(21.5, 130.6, "Thinking\u2026 reading the scan and the chart", 6.5, PURPLE_TX, False, "lm")
    else:
        w.circle(16.5, 123.0, 1.7, fill=(88, 214, 150))
        w.text(21.5, 123.0, "Watching your taps \u00b7 last: Pattern Agent \u00b7 GBP/USD M15", 6.8, NAVY_TX, True, "lm")
        w.text(21.5, 130.6, "Last answer: no setup on that scan \u00b7 14:32 ET", 6.5, NAVY_DIM, False, "lm")


# ------------------------------------------------------------------ option A
def widget_A(state="talk"):
    """White Gemini-grid style: ASK bar + 6 shortcut tiles + live strip."""
    w = Wid()
    w.rrect(0, 0, WID_W, WID_H, r=18, fill=WHITE, outline=EDGE, width=1.2)
    w.spark(18, 17, 6.2)
    w.text(27.5, 17, "AI Desk", 11.5, INK, True, "lm")
    chip(w, 197, 8.5, 241, 24.5, "LIVE", 7.0, GREEN, WHITE, r=5.0)

    # ASK bar (opens the full-screen AI Desk screen with the keyboard ready)
    w.rrect(8, 30, 242, 54, r=12, fill=ASK_BG, outline=ASK_EDGE, width=1.0)
    w.spark(21, 42, 4.7)
    w.text(31, 42, "Ask AI Desk", 9.0, INK, True, "lm")
    tw = w.tw("Ask AI Desk", 9.0, True)
    w.text(31 + tw + 4.5, 42, "type or talk", 8.0, GREY, False, "lm")
    w.circle(229, 42, 8.4, fill=BLUE)
    ic_mic(w, 229, 42, 4.6, WHITE, 1.2)

    cw = (232.0 - 6.0) / 3.0
    tiles = [
        ("SCREEN", "send screen", ic_screen, BLUE_BG, BLUE),
        ("CHART", "send chart", ic_chart, GREEN_BG, GREEN_IC),
        ("CAMERA", "take photo", ic_camera, PURPLE_BG, PURPLE_IC),
        ("GALLERY", "pick image", ic_gallery, AMBER_BG, AMBER_IC),
        ("FILE", "PDF or image", ic_file, ROSE_BG, ROSE_IC),
        ("LIVE", "voice talk", ic_live, None, WHITE),
    ]
    for i, (nm, sb, ic, bg, col) in enumerate(tiles):
        r, c = divmod(i, 3)
        x0 = 9.0 + c * (cw + 3.0)
        y0 = 58.0 + r * 29.0
        is_live = nm == "LIVE"
        tile(w, x0, y0, x0 + cw, y0 + 26.0, nm, sb, ic, bg, col, grad=is_live,
             sub_col=(235, 238, 255) if is_live else GREY)

    strip(w, state)
    return w


# ------------------------------------------------------------------ option B
def widget_B():
    """Gemini bar style: tall gradient sparkle pill + big tiles + small chips + strip."""
    w = Wid()
    w.rrect(0, 0, WID_W, WID_H, r=18, fill=LAV, outline=LAV_EDGE, width=1.2)

    w.grad_rect(9, 9, 59, 111, r=25)
    w.spark(34, 39, 11.0, fill=WHITE)
    w.text(34, 60, "ASK", 10.5, WHITE, True, "mm")
    w.text(34, 72, "type or talk", 6.2, (238, 240, 255), False, "mm")
    w.circle(34, 92, 8.6, fill=WHITE)
    ic_mic(w, 34, 92, 4.8, PURPLE, 1.2)

    tx0, tw = 65.0, 176.0
    cw = (tw - 4.0) / 2.0
    tiles = [
        ("SCREEN", "send this screen", ic_screen, BLUE_BG, BLUE),
        ("CHART", "send pair chart", ic_chart, GREEN_BG, GREEN_IC),
        ("VOICE", "press to talk", ic_mic, PURPLE_BG, PURPLE_IC),
        ("LIVE", "voice talk", ic_live, None, WHITE),
    ]
    for i, (nm, sb, ic, bg, col) in enumerate(tiles):
        r, c = divmod(i, 2)
        x0 = tx0 + c * (cw + 4.0)
        y0 = 9.0 + r * 42.0
        is_live = nm == "LIVE"
        tile(w, x0, y0, x0 + cw, y0 + 38.0, nm, sb, ic, bg, col, grad=is_live,
             sub_col=(235, 238, 255) if is_live else GREY, name_sp=7.8, sub_sp=6.0)

    cw3 = (176.0 - 6.0) / 3.0
    chips = [
        ("CAMERA", ic_camera, PURPLE_BG, PURPLE_IC),
        ("GALLERY", ic_gallery, AMBER_BG, AMBER_IC),
        ("FILE", ic_file, ROSE_BG, ROSE_IC),
    ]
    for i, (nm, ic, bg, col) in enumerate(chips):
        x0 = tx0 + i * (cw3 + 3.0)
        w.rrect(x0, 95, x0 + cw3, 111, r=6, fill=bg)
        ic(w, x0 + 9.5, 103, 4.0, col)
        w.text(x0 + 16.5, 103, nm, 6.1, INK, True, "lm")

    strip(w, "talk")
    return w


# ------------------------------------------------------------------ option C
def widget_C():
    """Dark navy live desk: last tap, thinking bubble, recent taps, 3 buttons."""
    w = Wid()
    w.rrect(0, 0, WID_W, WID_H, r=18, fill=NAVY, outline=(43, 63, 99), width=1.2)
    w.spark(18, 17, 6.2)
    w.text(27.5, 17, "AI DESK", 10.2, WHITE, True, "lm")
    w.text(190.0, 17, "Auto \u00b7 19/400", 6.4, NAVY_DIM, False, "rm")
    chip(w, 197, 8.5, 241, 24.5, "LIVE", 7.0, GREEN, WHITE, r=5.0)

    w.text(11.5, 38.5, "AI Desk is live", 11.0, WHITE, True, "lm")
    w.text(11.5, 50.5, "last tap: Pattern Agent \u00b7 GBP/USD M15 \u00b7 14:32 ET", 7.0, NAVY_DIM, False, "lm")

    w.rrect(8, 58, 242, 98, r=9, fill=NAVY_2)
    w.spark(20.5, 66.5, 3.4, fill=PURPLE_TX)
    w.text(26.5, 66.5, "AI DESK", 6.6, PURPLE_TX, True, "lm")
    w.text(234, 66.5, "thinking \u00b7 2 s", 6.3, NAVY_DIM, False, "rm")
    w.text(15, 77.5, "No setup on GBP/USD M15. Price 1.26715, 12.5 pips", 8.2, WHITE, False, "lm")
    w.text(15, 88.0, "under last week high 1.26840.", 8.2, WHITE, False, "lm")

    w.text(11.5, 105.5, "recent taps: GBP/USD M15 \u00b7 NSDQ H1 \u00b7 Journal \u00b7 27 today", 6.7, NAVY_DIM, False, "lm")

    w.grad_rect(8, 114, 121, 135, r=9)
    w.spark(20, 124.5, 3.8, fill=WHITE)
    w.text(28, 124.5, "Ask AI Desk", 8.4, WHITE, True, "lm")

    w.rrect(125, 114, 181, 135, r=9, fill=NAVY_3, outline=NAVY_INK, width=1.0)
    ic_mic(w, 136, 124.5, 4.2, WHITE, 1.2)
    w.text(143.5, 124.5, "Talk", 7.6, WHITE, True, "lm")

    w.rrect(185, 114, 241, 135, r=9, fill=NAVY_3, outline=NAVY_INK, width=1.0)
    ic_screen(w, 196, 124.5, 4.2, WHITE, 1.2)
    w.text(203.5, 124.5, "Screen", 7.6, WHITE, True, "lm")
    return w


# ------------------------------------------------------------------ sheet text
def swwrap(text, px, maxw, bold=False):
    f = sfont(px, bold)
    words, lines, cur = text.split(" "), [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if not cur or f.getlength(t) <= maxw:
            cur = t
        else:
            lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    return lines


def bullets_height(items, px, maxw, lh=20, gap=8):
    return sum(len(swwrap(it, px, maxw - 16)) * lh + gap for it in items)


def draw_bullets(d, x, y, items, px, fill, maxw, lh=20, gap=8):
    for it in items:
        d.text((x, y), "\u2022", font=sfont(px, True), fill=SHEET_GOLD, anchor="la")
        for line in swwrap(it, px, maxw - 16):
            d.text((x + 16, y), line, font=sfont(px, False), fill=fill, anchor="la")
            y += lh
        y += gap
    return y


CAPTIONS = {
    "A": ("OPTION A \u2014 ASK bar + 6 tiles (Gemini grid style)",
          "White Gemini-style card: gradient sparkle + AI Desk + LIVE, the ASK bar (type or talk) and 6 tiles: SCREEN, "
          "CHART, CAMERA, GALLERY, FILE, LIVE. The dark strip at the bottom shows what the desk watches: your last tap "
          "and the last answer."),
    "B": ("OPTION B \u2014 sparkle pill + tiles (Gemini bar style)",
          "A tall gradient sparkle pill on the left (ASK, opens type or talk), 4 large tiles on the right (SCREEN, CHART, "
          "VOICE, LIVE), 3 small chips under them (CAMERA, GALLERY, FILE) and the live strip at the bottom."),
    "C": ("OPTION C \u2014 dark live desk (talk card)",
          "Dark navy card that shows the desk at work: 'AI Desk is live', your last tap, a bubble with its last line "
          "(thinking tag on top), a one-line ticker of recent taps, then 3 buttons: Ask AI Desk, Talk (mic), Screen."),
}

RULES = [
    "Gemini-style cells (from your picture): gradient sparkle + ASK bar, shortcut tiles SCREEN, CHART, CAMERA, GALLERY, "
    "FILE, LIVE, and a live strip that says what the desk is doing: idle, thinking or talking.",
    "A widget cannot type, and it cannot use the microphone by itself. Tap the ASK bar, the pill or a tile: the full-screen "
    "AI Desk screen opens over the widgets with the keyboard or press-to-talk mic ready. Back on the home screen, the "
    "widget shows the last answer.",
    "Watches your taps: every tap on a BTMMHACK widget or page is saved on the phone server (time, widget, pair, page, "
    "button, short screen state). The AI reads the last taps as context. Draft cap: last 2,000 taps, older taps roll "
    "into the training file. BTMMHACK taps only, not other apps.",
    "Thinks while you work: the 2-minute server tick adds one short AI line when something changes (level FIRED, new scan, "
    "alert) while the AI Desk switch is on. Counts toward the 400 Gemini calls/day cap; local backup when the quota is "
    "out, same as Pattern Agent.",
    "Cells: SCREEN = what the widget shows now; CHART = the pair chart; CAMERA / GALLERY / FILE = attach a chart picture "
    "or a PDF for the AI to read; LIVE = a voice talk (later; needs a foreground service); MIC = press-to-talk voice in. "
    "Voice out: the phone reads the answer aloud (to build).",
    "Learns over time: taps, questions, answers and graded scans go into the training file, and the weekly coach can read "
    "the tap log. The trained model still starts at 300+ graded scans.",
    "Not a trader: the desk watches, talks and marks set-ups. You decide and place every trade yourself. BTMMHACK places "
    "no orders. Research only, not financial advice.",
    "Refresh: 30 s like the other widgets. Live voice and screen sends use more battery and data. Text scales with the "
    "widget size (4\u00d73 default, 250\u00d7140 dp).",
]

OPEN = [
    "Pick a layout: A, B or C \u2014 or mix (for example A tiles with C's talking bubble).",
    "Tiles: keep all 6 (SCREEN, CHART, CAMERA, GALLERY, FILE, LIVE) + ASK + MIC? Drop CAMERA / FILE if you will not use them.",
    "Tap log: OK to save every BTMMHACK tap for the AI (last 2,000)? Needed for 'watches your taps' and 'learning'.",
    "AI comments on its own: off, on big changes only (level FIRED, new scan, alert), or every 2 minutes?",
    "AI engine: Auto (Gemini first, local backup when quota is out) like Pattern Agent, or Local only?",
    "Voice: press-to-talk first, always-on Live later \u2014 OK?",
    "Name: 'AI Desk' or another name?",
]

FOOT = ("Preview drawing only. Pick A, B or C (or mix). Nothing on the phone or server changes until you pick. "
        "Not financial advice.")


def paste_widget(sheet, wid, px0, py0):
    sheet.paste(wid.img, (int(px0), int(py0)), wid.img)


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    a_talk = widget_A("talk")
    a_idle = widget_A("idle")
    a_think = widget_A("think")
    b_w = widget_B()
    c_w = widget_C()

    # ---------------------------------------------------------- options sheet
    margin, gutter, top = 26, 22, 104
    col_w = a_talk.w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter
    cap_px, cap_lh = 15, 21
    cap_lines = max(len(swwrap(body, cap_px, col_w - 28)) for _t, body in CAPTIONS.values())
    col_h = 68 + a_talk.h + 12 + cap_lines * cap_lh + 18

    y_cols = top
    y_bottom = y_cols + col_h + 26

    pad = 20
    left_w = 1040
    right_w = (W - 2 * margin) - left_w - 20
    rules_px, rules_lh = 14, 20
    open_px, open_lh = 14, 20
    left_h = pad + 24 + 16 + bullets_height(RULES, rules_px, left_w - 2 * pad, rules_lh, 8) + pad - 4
    right_h = pad + 24 + 16 + bullets_height(OPEN, open_px, right_w - 2 * pad, open_lh, 8) + pad - 4
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((margin, 32), "AI Desk widget \u2014 3 layout options (4\u00d73 card, preview drawing, not a phone screenshot)",
           font=sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "Like your Gemini widget: sparkle ASK + shortcut tiles \u00b7 a live AI that thinks, talks and "
                         "watches your taps \u00b7 250\u00d7140 dp \u00b7 design only until you pick",
           font=sfont(15, False), fill=SHEET_DIM, anchor="lm")

    widgets = (("A", a_talk), ("B", b_w), ("C", c_w))
    fC = sfont(20, True)
    fL = sfont(12, True)
    fB = sfont(cap_px, False)
    for i, (key, wid) in enumerate(widgets):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        title, body = CAPTIONS[key]
        d.text((x0 + 14, y0 + 16), title, font=fC, fill=SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 44), "AI DESK WIDGET  \u00b7  4\u00d73 (250\u00d7140 dp)  \u00b7  PREVIEW DRAWING",
               font=fL, fill=SHEET_DIM, anchor="la")
        img = wid.img
        px0 = x0 + (col_w - img.width) // 2
        py0 = y0 + 68
        paste_widget(sheet, wid, px0, py0)
        yy = py0 + img.height + 12
        for line in swwrap(body, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=BODY, anchor="la")
            yy += cap_lh

    # bottom left: rules
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "ALL 3 OPTIONS \u2014 SAME RULES (DRAFT)", font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    draw_bullets(d, lx, y0 + pad + 24 + 16, RULES, rules_px, BODY, left_w - 2 * pad, rules_lh, 8)

    # bottom right: open points
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=sfont(19, True), fill=SHEET_GOLD, anchor="la")
    draw_bullets(d, rx0 + pad, y0 + pad + 24 + 16, OPEN, open_px, BODY, right_w - 2 * pad, open_lh, 8)

    d.text((margin, H - 34), FOOT, font=sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_ai_desk_widget_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)

    # ---------------------------------------------------------- states sheet (Option A)
    states = [
        ("STATE 1 \u2014 IDLE (no taps yet)", a_idle,
         "The strip shows that the desk is watching and waiting. The card stays clean; the ASK bar, the tiles and the "
         "buttons still work."),
        ("STATE 2 \u2014 THINKING (a tap just landed)", a_think,
         "Your last tap shows in the strip ('You tapped: Pattern Agent \u00b7 GBP/USD M15') with a purple 'Thinking\u2026' line. "
         "On the phone the dots move while the AI reads the scan, the chart and your last taps."),
        ("STATE 3 \u2014 TALKING (answer ready)", a_talk,
         "The strip shows the last answer. Tap the ASK bar, the pill or the card: the full-screen AI Desk screen opens "
         "with the full reply, and the phone can read it aloud when voice out is built."),
    ]
    cap2 = max(len(swwrap(b, cap_px, col_w - 28)) for _t, _wd, b in states)
    col_h2 = 68 + a_talk.h + 12 + cap2 * cap_lh + 18
    H2 = int(round(top + col_h2 + 34 + 44))
    sh2 = Image.new("RGB", (W, H2), SHEET_BG)
    d2 = ImageDraw.Draw(sh2)
    d2.text((margin, 32), "AI Desk widget \u2014 Option A, the 3 live states (idle / thinking / talking)",
            font=sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d2.text((margin, 62), "4\u00d73 card (250\u00d7140 dp) \u00b7 preview drawing \u00b7 the dark strip at the bottom changes; "
                          "the rest of the card stays the same",
            font=sfont(15, False), fill=SHEET_DIM, anchor="lm")
    for i, (title, wid, body) in enumerate(states):
        x0 = margin + i * (col_w + gutter)
        y0 = top
        d2.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h2], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d2.text((x0 + 14, y0 + 16), title, font=fC, fill=SHEET_GOLD, anchor="la")
        d2.text((x0 + 14, y0 + 44), "AI DESK WIDGET  \u00b7  OPTION A  \u00b7  4\u00d73 (250\u00d7140 dp)  \u00b7  PREVIEW DRAWING",
                font=fL, fill=SHEET_DIM, anchor="la")
        img = wid.img
        px0 = x0 + (col_w - img.width) // 2
        py0 = y0 + 68
        paste_widget(sh2, wid, px0, py0)
        yy = py0 + img.height + 12
        for line in swwrap(body, cap_px, col_w - 28):
            d2.text((x0 + 14, yy), line, font=fB, fill=BODY, anchor="la")
            yy += cap_lh
    d2.text((margin, H2 - 34), "Preview drawing only. Pick A, B or C first, then say if the live states should work like "
                               "this. Not financial advice.", font=sfont(15, False), fill=SHEET_DIM, anchor="lm")
    out2 = os.path.join(out_dir, "preview_ai_desk_widget_states.png")
    sh2.save(out2)
    print("wrote", out2, sh2.size)


if __name__ == "__main__":
    main()
