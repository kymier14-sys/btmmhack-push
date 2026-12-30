#!/usr/bin/env python3
"""Preview: floating widget overlay that hides to the screen edge (3 options).

User ask (2026-12-25 21:5x UTC): "also you should be able to do this for
widgets as well be able to slide them over to the side of the edge panel but
from my understanding you can't do that to widgets so maybe we can create a
custom overlay for the widget as well ... that way you can quickly hide the
widget from your screen cuz a lot of people don't want to customize their
home screen to be like that".

Home-screen widgets cannot slide to the edge: the launcher owns the home
screen grid. This tool draws 3 ways to float a widget card over other apps
(overlay, like the AI Desk button) and hide it at the screen edge:
  1  edge tab + slide-out card (edge panel style)
  2  floating card that docks to the edge
  3  mini bubble that opens the card

Drawing only: no app, server, phone or data change; not a phone screenshot.
Writes shots/preview_widget_overlay_options.png. Not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

M.Z = 1.75  # px per dp for this sheet
CROP_W, CROP_H = 270.0, 250.0  # dp screen crop

INK, GREY, WHITE, EDGE = M.INK, M.GREY, M.WHITE, M.EDGE
BLUE, GREEN = M.BLUE, M.GREEN
ROSE_IC, AMBER_BG, AMBER_IC = M.ROSE_IC, M.AMBER_BG, M.AMBER_IC
NAVY, NAVY_TX, NAVY_DIM = M.NAVY, M.NAVY_TX, M.NAVY_DIM
SHADOW = (6, 12, 22)


# ------------------------------------------------------------------ small parts
def chevron(w, cx, cy, s, col, right=True, lw=1.3):
    d = -1.0 if right else 1.0
    w.line([(cx - d * s * 0.45, cy - s), (cx + d * s * 0.45, cy), (cx - d * s * 0.45, cy + s)], col, lw)


def backdrop(w, dim=False):
    """Fake phone screen (any app): dark page bar + faint candles."""
    f = 0.55 if dim else 1.0
    c = lambda col: tuple(int(round(v * f)) for v in col)
    w.rrect(0, 0, CROP_W, CROP_H, r=13, fill=c((14, 22, 37)), outline=c((36, 55, 82)), width=1.1)
    w.rrect(10, 9, 132, 21, r=5, fill=c((22, 34, 55)))
    w.rrect(16, 13, 62, 17, r=2, fill=c((58, 78, 108)))
    w.rrect(70, 13, 96, 17, r=2, fill=c((44, 62, 88)))
    w.rrect(224, 9, 260, 21, r=5, fill=c((22, 34, 55)))
    for gy in (46, 74, 102, 130, 158, 186, 214, 236):
        w.line([(12, gy), (258, gy)], c((22, 35, 57)), 0.5)
    path = [188, 182, 186, 176, 168, 172, 160, 164, 150, 142, 148, 136, 128, 132, 122, 116, 118, 110]
    for i in range(len(path) - 1):
        o, cc2 = path[i], path[i + 1]
        x = 20 + i * 13.2
        cc = c((28, 66, 112) if cc2 < o else (110, 48, 58))
        w.line([(x, min(o, cc2) - 7), (x, max(o, cc2) + 7)], cc, 1.0)
        w.rrect(x - 3.1, min(o, cc2), x + 3.1, max(o, cc2), r=0.8, fill=cc)
    w.rrect(10, 236, 60, 240, r=2, fill=c((30, 44, 68)))
    w.rrect(68, 236, 138, 240, r=2, fill=c((24, 37, 58)))


def float_pill(w, x0, y0, sc=1.0):
    """Option B gradient sparkle pill: the AI Desk button at rest (same edge)."""
    wd, ht = 32.0 * sc, 58.0 * sc
    w.rrect(x0 - 2.0, y0 - 2.0, x0 + wd + 2.0, y0 + ht + 2.0, r=17 * sc, fill=(48, 42, 96))
    w.grad_rect(x0, y0, x0 + wd, y0 + ht, r=16 * sc)
    cx = x0 + wd / 2.0
    w.spark(cx, y0 + 18.0 * sc, 7.0 * sc, fill=WHITE)
    w.text(cx, y0 + 36.0 * sc, "AI", 6.0 * sc, WHITE, True, "mm")
    w.text(cx, y0 + 44.5 * sc, "desk", 4.8 * sc, (238, 240, 255), False, "mm")


def chip(w, x, y, label, sp, bg, fg):
    cw = w.tw(label, sp, True) + 6.0
    w.rrect(x, y - 4.6, x + cw, y + 4.6, r=3.4, fill=bg)
    w.text(x + cw / 2.0, y - 0.1, label, sp, fg, True, "mm")
    return cw


def widget_card(w, x0, y0, wd, ht, title="BTC/USD", tf="H1", grip=False):
    """A floating copy of the Pair Chart widget card (white card, chips, candles, footer)."""
    w.rrect(x0 + 1.5, y0 + 2.5, x0 + wd + 1.5, y0 + ht + 2.5, r=10, fill=SHADOW)
    w.rrect(x0, y0, x0 + wd, y0 + ht, r=10, fill=WHITE, outline=EDGE, width=0.8)
    # header row: optional drag grip, pair name, H1, LIVE, SYNC
    x = x0 + 8.0
    if grip:
        for gx in (x, x + 2.4, x + 4.8):
            w.circle(gx, y0 + 10.2, 0.75, fill=GREY)
        x += 8.5
    w.text(x, y0 + 10.2, title, 7.2, INK, True, "lm")
    x += w.tw(title, 7.2, True) + 5.0
    x += chip(w, x, y0 + 10.1, tf, 4.9, BLUE, WHITE) + 3.0
    chip(w, x, y0 + 10.1, "LIVE", 4.9, ROSE_IC, WHITE)
    sw = w.tw("SYNC", 4.9, True) + 6.0
    w.rrect(x0 + wd - 8.0 - sw, y0 + 5.5, x0 + wd - 8.0, y0 + 14.7, r=3.4, fill=(233, 30, 99))
    w.text(x0 + wd - 8.0 - sw / 2.0, y0 + 10.0, "SYNC", 4.9, WHITE, True, "mm")
    # chart: pale plot, gold last-week box, candles, blue live dot
    cx0, cy0, cx1, cy1 = x0 + 7.0, y0 + 20.0, x0 + wd - 7.0, y0 + ht - 18.0
    w.rrect(cx0, cy0, cx1, cy1, r=4, fill=(250, 251, 253), outline=(228, 234, 243), width=0.6)
    bx0 = cx0 + (cx1 - cx0) * 0.42
    bx1 = cx1 - 7.0
    by0 = cy0 + (cy1 - cy0) * 0.24
    by1 = cy0 + (cy1 - cy0) * 0.78
    w.rrect(bx0, by0, bx1, by1, r=1.5, fill=AMBER_BG, outline=AMBER_IC, width=0.7)
    path = [56, 50, 54, 46, 42, 46, 38, 40, 34, 28, 32, 26, 30, 22, 26, 34, 30, 36, 32, 38]
    n = len(path) - 1
    span = (cy1 - cy0 - 10.0)
    for i in range(n):
        o, c2 = path[i], path[i + 1]
        fx = cx0 + 5.0 + i * ((cx1 - cx0 - 16.0) / (n - 1))
        top = cy1 - 5.0 - (max(o, c2) / 60.0) * span
        bot = cy1 - 5.0 - (min(o, c2) / 60.0) * span
        col = (28, 100, 180) if c2 < o else (176, 66, 78)
        w.line([(fx, top - 3.2), (fx, bot + 3.2)], col, 0.8)
        w.rrect(fx - 2.3, top, fx + 2.3, bot, r=0.6, fill=col)
    w.circle(cx1 - 3.8, cy1 - 5.0 - (34.0 / 60.0) * span, 1.7, fill=BLUE)
    # footer
    w.text(x0 + 8.0, y0 + ht - 8.4, "Last week 13-18 Dec ET \u00b7 H 49720 \u00b7 L 48210 \u00b7 84 pips",
           4.7, GREY, False, "lm")


def edge_tab(w, y, h=56.0, wd=25.0, label="BTC", sub="H1", chev=True):
    """Closed handle: slim white tab flush on the right screen edge (round inside, square at the edge)."""
    x1 = CROP_W
    x0 = x1 - wd
    w.rrect(x0 + 1.2, y + 1.8, x1 + 12, y + h + 1.8, r=9.5, fill=SHADOW)
    w.rrect(x0, y, x1 + 12, y + h, r=9.5, fill=WHITE, outline=EDGE, width=0.8)
    w.rrect(x1 - 10.0, y + 0.8, x1 - 0.8, y + h - 0.8, r=0.0, fill=WHITE)  # square at the edge
    w.circle(x0 + 7.0, y + h * 0.26, 1.4, fill=GREEN)
    w.text(x0 + 10.0, y + h * 0.26, label, 4.9, INK, True, "lm")
    w.text(x0 + 4.4, y + h * 0.55, sub, 4.8, GREY, False, "lm")
    if chev:
        chevron(w, x0 + 7.2, y + h * 0.80, 1.9, GREY, False, 1.2)


def tall_dock(w, y, h=176.0, wd=26.0):
    """Docked card: only the card's edge shows (a tall slim white strip with the pair name)."""
    x1 = CROP_W
    x0 = x1 - wd
    w.rrect(x0 + 1.2, y + 1.8, x1 + 12, y + h + 1.8, r=9.5, fill=SHADOW)
    w.rrect(x0, y, x1 + 12, y + h, r=9.5, fill=WHITE, outline=EDGE, width=0.8)
    w.rrect(x1 - 10.0, y + 0.8, x1 - 0.8, y + h - 0.8, r=0.0, fill=WHITE)
    cx = x0 + wd / 2.0
    w.circle(cx, y + 16.0, 1.5, fill=GREEN)
    w.text(cx, y + 30.0, "BT", 5.2, INK, True, "mm")
    w.text(cx, y + 37.5, "C", 5.2, INK, True, "mm")
    w.text(cx, y + 52.0, "H1", 4.8, GREY, False, "mm")
    chevron(w, cx, y + 68.0, 1.9, GREY, False, 1.2)


def bubble(w, cx, cy, r=21.0):
    """Mini bubble on the edge: pair + live price."""
    w.circle(cx + 1.2, cy + 1.8, r + 1.5, fill=SHADOW)
    w.circle(cx, cy, r, fill=(20, 34, 58), outline=(128, 158, 204), width=1.0)
    w.text(cx, cy - 5.0, "BTC", 6.3, WHITE, True, "mm")
    w.text(cx, cy + 2.4, "49.4k", 4.7, (168, 240, 200), True, "mm")
    w.circle(cx, cy + 10.6, 1.4, fill=(88, 214, 150))


def pill_at_rest(w):
    float_pill(w, CROP_W - 3.0 - 32.0 * 0.80, 12.0, sc=0.80)


CARD_W, CARD_H = 198.0, 180.0


# ------------------------------------------------------------------ option crops
def o1_closed():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    edge_tab(w, 92.0)
    w.text(12, 34, "any app behind", 5.4, (96, 116, 146), True, "lm")
    return w


def o1_open():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    widget_card(w, CROP_W - CARD_W - 8.0, 34.0, CARD_W, CARD_H)
    return w


def o2_open():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    widget_card(w, 36.0, 36.0, CARD_W, CARD_H, grip=True)
    return w


def o2_docked():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    tall_dock(w, 86.0)
    w.text(12, 34, "any app behind", 5.4, (96, 116, 146), True, "lm")
    return w


def o3_bubble():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    bubble(w, CROP_W - 12.0 - 21.0, 132.0)
    w.text(12, 34, "any app behind", 5.4, (96, 116, 146), True, "lm")
    return w


def o3_open():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    pill_at_rest(w)
    bubble(w, CROP_W - 12.0 - 21.0, 132.0)
    widget_card(w, 34.0, 34.0, CARD_W, CARD_H)
    return w


def band_crop():
    """Small crop: the overlay widget's edge tab next to the AI Desk button."""
    w = M.Wid(250.0, 70.0)
    w.rrect(0, 0, 250, 70, r=12, fill=(14, 22, 37), outline=(36, 55, 82), width=1.1)
    w.text(9, 9, "EXAMPLE SCREEN \u00b7 any app", 5.2, (96, 116, 146), True, "lm")
    for gy in (26, 42, 58):
        w.line([(8, gy), (242, gy)], (22, 35, 57), 0.5)
    path = [44, 40, 43, 36, 30, 33, 26, 28, 20, 16, 19, 12, 16, 22, 18, 14]
    for i in range(len(path) - 1):
        o, c2 = path[i], path[i + 1]
        x = 16 + i * 11.6
        cc = (28, 66, 112) if c2 < o else (110, 48, 58)
        w.line([(x, min(o, c2) - 4), (x, max(o, c2) + 4)], cc, 0.9)
        w.rrect(x - 2.6, min(o, c2), x + 2.6, max(o, c2), r=0.7, fill=cc)
    float_pill(w, 250 - 3 - 32 * 0.80, 6, sc=0.80)
    return w


# ------------------------------------------------------------------ text
CAPS = [
    ("OPTION 1 \u2014 edge tab, slide-out card (edge panel style)",
     "Closed: only a slim tab sits on the screen edge (pair + time frame), next to the AI Desk button. Nothing "
     "else is on the screen.",
     "Tap or pull the tab: the widget card slides out from the edge over the current app. Tap outside, Back, or "
     "slide it back = the card goes into the edge again."),
    ("OPTION 2 \u2014 floating card, docks to the edge",
     "Open: the widget card floats over apps where you put it. Drag the title row to move it; the chips still tap "
     "as today.",
     "Drag it to the left or right edge: the card slides into the edge and only a tall handle shows. Tap or pull "
     "the handle = the card comes back out."),
    ("OPTION 3 \u2014 mini bubble",
     "Closed: a small bubble on the edge (pair + live price) next to the AI Desk button.",
     "Tap the bubble: the widget card opens over the app; tap outside or Back = back to the bubble."),
]

RULES = [
    "Same widget cards as the home screen (same look, same taps, same data): Pair Chart, High/Low Break, Pattern "
    "Agent, News Releases, Trade Plan. The home-screen widgets stay as they are; the overlay is an extra way to "
    "use a widget with no home-screen space.",
    "Not a home-screen widget: it floats over other apps (the \u201cDisplay over other apps\u201d permission is already on "
    "for the AI Desk button) and needs no home-screen customization.",
    "Build 1 = one floating widget at a time. The new \u201cFloating widget\u201d card in the app picks the type and the "
    "pair (pair widgets) and shows it / hides it.",
    "Data: the card updates like the home-screen widget (phone server data, about every 30 s); the pair of the "
    "floating widget is added to the pairs the phone server watches, the same as a widget pair.",
    "Drag: press and drag the title row at once, like the AI Desk button. The chips and the chart area still tap "
    "as today (pages open in the browser).",
    "Handle: sits on the edge like the AI Desk button. Drag it up or down along the edge, or across to the other "
    "edge. Hide it with the app switch; it sleeps when the screen is off.",
]

OPEN = [
    "Pick 1, 2 or 3 (or mix).",
    "Which widgets: all 5 (Pair Chart, High/Low Break, Pattern Agent, News Releases, Trade Plan) or start with "
    "Pair Chart only?",
    "One floating widget at a time, or two (one handle on each edge)?",
    "Handle side: same right edge under the AI Desk button, left edge, or drag it to either side?",
    "Card size: full widget size (4\u00d74 cells) or a mini card (about 2\u00d72 cells) when pulled out?",
]

FOOT = ("Preview drawing only. Pick 1, 2 or 3 (or mix). Nothing on the phone or server changes until you pick. "
        "Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    crops = [
        (o1_closed(), o1_open()),
        (o2_open(), o2_docked()),
        (o3_bubble(), o3_open()),
    ]
    bcrop = band_crop()
    crop_w, crop_h = crops[0][0].w, crops[0][0].h

    margin, gutter = 26, 22
    col_w = crop_w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter
    y_band, h_band = 96, 166
    y_cols = y_band + h_band + 24

    cap_px, cap_lh = 15, 21
    cap_lines = max(max(len(M.swwrap(c[1], cap_px, col_w - 28)), len(M.swwrap(c[2], cap_px, col_w - 28)))
                    for c in CAPS)
    col_h = 62 + crop_h + 10 + cap_lines * cap_lh + 12 + crop_h + 10 + cap_lines * cap_lh + 16
    y_bottom = y_cols + col_h + 26

    pad = 20
    left_w = 980
    right_w = (W - 2 * margin) - left_w - 20
    rules_px, rules_lh = 14, 20
    left_h = pad + 24 + 16 + M.bullets_height(RULES, rules_px, left_w - 2 * pad, rules_lh, 8) + pad - 4
    right_h = pad + 24 + 16 + M.bullets_height(OPEN, rules_px, right_w - 2 * pad, rules_lh, 8) + pad - 4
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((margin, 32), "Floating widget overlay that hides to the screen edge \u2014 3 options (preview drawing)",
           font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "The widget card floats over other apps (like the AI Desk button) \u00b7 slide it to the edge "
                         "to hide it \u00b7 270\u00d7250 dp screen crops \u00b7 design only until you pick",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    # ---- band: the overlay widget at rest
    d.rounded_rectangle([margin, y_band, W - margin, y_band + h_band], radius=16, fill=M.COL_BG,
                        outline=M.COL_LINE, width=2)
    bx0 = margin + 14
    by0 = y_band + (h_band - bcrop.h) // 2
    sheet.paste(bcrop.img, (bx0, by0), bcrop.img)
    tx = bx0 + bcrop.w + 22
    tw_max = W - margin - 14 - tx
    d.text((tx, y_band + 16), "THE FLOATING WIDGET \u2014 same widget cards, over any app", font=M.sfont(16, True),
           fill=M.SHEET_GOLD, anchor="la")
    t1 = ("A home-screen widget cannot move: the launcher owns the home screen, so no widget can slide to the edge. "
          "The overlay is the same widget card drawn in a small floating window, with the AI Desk button's "
          "permission.")
    t2 = ("The AI Desk button (gradient pill, right edge) stays as it is. Example card: Pair Chart BTC/USD H1. "
          "Drawn smaller than life (the real card is about 4\u00d74 cells).")
    yy = y_band + 44
    for t in (t1, t2):
        for line in M.swwrap(t, 14, tw_max):
            d.text((tx, yy), line, font=M.sfont(14, False), fill=M.BODY, anchor="la")
            yy += 20
        yy += 8

    # ---- 3 option columns
    fC = M.sfont(20, True)
    fL = M.sfont(12, True)
    fB = M.sfont(cap_px, False)
    for i, (title, cap1, cap2) in enumerate(CAPS):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + 14, y0 + 14), title, font=fC, fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 44), "270\u00d7250 dp SCREEN CROP  \u00b7  PREVIEW DRAWING", font=fL,
               fill=M.SHEET_DIM, anchor="la")
        px0 = x0 + (col_w - crop_w) // 2
        py0 = y0 + 62
        img1, img2 = crops[i]
        sheet.paste(img1.img, (px0, py0), img1.img)
        yy = py0 + crop_h + 8
        for line in M.swwrap(cap1, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=M.BODY, anchor="la")
            yy += cap_lh
        py1 = yy + 8
        sheet.paste(img2.img, (px0, py1), img2.img)
        yy = py1 + crop_h + 8
        for line in M.swwrap(cap2, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=M.BODY, anchor="la")
            yy += cap_lh

    # ---- bottom left: rules
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "THE FLOATING WIDGET + RULES (DRAFT)", font=M.sfont(19, True), fill=M.SHEET_GOLD,
           anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 16, RULES, rules_px, M.BODY, left_w - 2 * pad, rules_lh, 8)

    # ---- bottom right: open points
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 16, OPEN, rules_px, M.BODY, right_w - 2 * pad, rules_lh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_widget_overlay_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
