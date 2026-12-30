#!/usr/bin/env python3
"""Preview: AI Desk (Option B) as an overlay button + dashboard sub-menus.

User pick (2026-12-25 19:51 UTC): "item four can go with option b so maybe it
could be an overlay screen button instead of a widget ... maybe it can be a
overlay screen button that when you tap it it opens up sub menus of the
dashboard options".

This tool draws 3 menu layouts for the overlay button:
  1  tab panel (floating card): Option B panel with 2 tabs AI DESK / DASHBOARDS
  2  category menu, then the list: AI DESK and DASHBOARDS rows, then the list
  3  bottom sheet: AI Desk part, then DASHBOARDS rows in the same sheet
plus a small "the button" band (resting pill on an example screen).

Drawing only: no app, server, phone or data change; not a phone screenshot.
Writes shots/preview_ai_desk_overlay_options.png. Not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

M.Z = 1.75  # px per dp for this sheet
Z = 1.75
CROP_W, CROP_H = 270.0, 250.0  # dp screen crop

INK, GREY, WHITE = M.INK, M.GREY, M.WHITE
LAV, LAV_EDGE = M.LAV, M.LAV_EDGE
NAVY, NAVY_TX, NAVY_DIM = M.NAVY, M.NAVY_TX, M.NAVY_DIM
GREEN, BLUE, PURPLE = M.GREEN, M.BLUE, M.PURPLE
PURPLE_DK = (70, 56, 190)
PURPLE_BG, PURPLE_IC = M.PURPLE_BG, M.PURPLE_IC
BLUE_BG, GREEN_BG, GREEN_IC = M.BLUE_BG, M.GREEN_BG, M.GREEN_IC
AMBER_BG, AMBER_IC, ROSE_BG, ROSE_IC = M.AMBER_BG, M.AMBER_IC, M.ROSE_BG, M.ROSE_IC
ASK_BG, ASK_EDGE = M.ASK_BG, M.ASK_EDGE

# the 7 dashboard pages (same order as the sheet)
DASH = [
    ("High Low Alerts", (46, 123, 214), "/"),
    ("Peak Formations", (30, 150, 88), "/tracker"),
    ("Pattern Agent", (98, 82, 232), "/pattern"),
    ("Trade Plan", (190, 130, 16), "/trade-plan"),
    ("News Releases", (200, 70, 130), "/news"),
    ("Asia Report", (20, 140, 150), "/asia"),
    ("Box Record", (90, 110, 140), "/box"),
]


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
    """Option B gradient sparkle pill, small: the overlay button at rest."""
    wd, ht = 32.0 * sc, 58.0 * sc
    w.rrect(x0 - 2.0, y0 - 2.0, x0 + wd + 2.0, y0 + ht + 2.0, r=17 * sc, fill=(48, 42, 96))
    w.grad_rect(x0, y0, x0 + wd, y0 + ht, r=16 * sc)
    cx = x0 + wd / 2.0
    w.spark(cx, y0 + 18.0 * sc, 7.0 * sc, fill=WHITE)
    w.text(cx, y0 + 36.0 * sc, "AI", 6.0 * sc, WHITE, True, "mm")
    w.text(cx, y0 + 44.5 * sc, "desk", 4.8 * sc, (238, 240, 255), False, "mm")


def tab(w, x0, y0, x1, y1, label, active, spark=False, chev=False):
    if active:
        w.grad_rect(x0, y0, x1, y1, r=6.0)
        fg = WHITE
    else:
        w.rrect(x0, y0, x1, y1, r=6.0, fill=(236, 232, 251), outline=(213, 205, 245), width=0.8)
        fg = PURPLE_DK
    cy = (y0 + y1) / 2.0 - 0.1
    if spark:
        w.spark(x0 + 8.0, cy, 3.2, fill=fg)
        w.text(x0 + 13.0, cy, label, 6.1, fg, True, "lm")
    elif chev:
        w.text((x0 + x1) / 2.0 - 3.0, cy, label, 6.1, fg, True, "mm")
        chevron(w, x1 - 8.0, cy, 2.1, fg, True, 1.2)
    else:
        w.text((x0 + x1) / 2.0, cy, label, 6.1, fg, True, "mm")


def mini_tile(w, x0, y0, x1, y1, name, sub, icon, bg, col, grad=False,
              name_sp=7.0, sub_sp=5.4, name_col=INK, sub_col=GREY, r=6.5, icon_s=5.0):
    if grad:
        w.grad_rect(x0, y0, x1, y1, r=r)
    else:
        w.rrect(x0, y0, x1, y1, r=r, fill=bg)
    cy = (y0 + y1) / 2.0
    icon(w, x0 + 12.0, cy, icon_s, col)
    tx = x0 + 21.5
    w.text(tx, cy - 4.2, name, name_sp, name_col, True, "lm")
    if sub:
        w.text(tx, cy + 4.8, sub, sub_sp, sub_col, False, "lm")


def ask_pill(w, x0, y0, x1, y1):
    w.grad_rect(x0, y0, x1, y1, r=(x1 - x0) / 2.0)
    cx = (x0 + x1) / 2.0
    h = y1 - y0
    w.spark(cx, y0 + h * 0.24, 9.0, fill=WHITE)
    w.text(cx, y0 + h * 0.45, "ASK", 8.8, WHITE, True, "mm")
    w.text(cx, y0 + h * 0.56, "type or talk", 5.3, (238, 240, 255), False, "mm")
    w.circle(cx, y0 + h * 0.80, 7.2, fill=WHITE)
    M.ic_mic(w, cx, y0 + h * 0.80, 3.9, PURPLE, 1.1)


def live_strip(w, x0, y0, x1, y1):
    w.rrect(x0, y0, x1, y1, r=6, fill=NAVY)
    h = y1 - y0
    cy1 = y0 + h * 0.33 - 0.2
    cy2 = y0 + h * 0.70
    w.circle(x0 + 6.5, cy1 - 0.2, 1.5, fill=(88, 214, 150))
    w.text(x0 + 11.0, cy1, "Watching your taps \u00b7 last: Pattern Agent \u00b7 GBP/USD M15", 6.2, NAVY_TX, True, "lm")
    w.text(x0 + 11.0, cy2, "Last answer: no setup on that scan \u00b7 14:32 ET", 5.9, NAVY_DIM, False, "lm")


def dash_rows(w, x0, y0, x1, step=16.0, rh=14.6, name_sp=6.4, path_sp=5.3):
    for i, (name, col, path_s) in enumerate(DASH):
        ya = y0 + i * step
        w.rrect(x0, ya, x1, ya + rh, r=4.6, fill=WHITE, outline=(226, 220, 246), width=0.7)
        w.rrect(x0 + 5.0, ya + (rh - 8.4) / 2.0, x0 + 13.4, ya + (rh + 8.4) / 2.0, r=2.2, fill=col)
        w.text(x0 + 18.5, ya + rh / 2.0 - 0.1, name, name_sp, INK, True, "lm")
        w.text(x1 - 12.0, ya + rh / 2.0 - 0.1, path_s, path_sp, GREY, False, "rm")
        chevron(w, x1 - 5.5, ya + rh / 2.0, 2.2, PURPLE_DK, True, 1.2)


# ------------------------------------------------------------------ option 1
def opt1_ai():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    w.rrect(10, 14, 262, 187, r=13, fill=LAV, outline=LAV_EDGE, width=1.1)
    tab(w, 16, 20, 106, 35, "AI DESK", active=True, spark=True)
    tab(w, 110, 20, 256, 35, "DASHBOARDS", active=False, chev=True)

    ask_pill(w, 16, 41, 63, 149)
    cw = (189.0 - 4.0) / 2.0
    tx0 = 67.0
    tiles = [
        ("SCREEN", "send this screen", M.ic_screen, BLUE_BG, BLUE),
        ("CHART", "send pair chart", M.ic_chart, GREEN_BG, GREEN_IC),
        ("VOICE", "press to talk", M.ic_mic, PURPLE_BG, PURPLE_IC),
        ("LIVE", "voice talk", M.ic_live, None, WHITE),
    ]
    for i, (nm, sb, ic, bg, col) in enumerate(tiles):
        r, c = divmod(i, 2)
        x0 = tx0 + c * (cw + 4.0)
        y0 = 41.0 + r * 41.0
        is_live = nm == "LIVE"
        mini_tile(w, x0, y0, x0 + cw, y0 + 37.0, nm, sb, ic, bg, col, grad=is_live,
                  sub_col=(235, 238, 255) if is_live else GREY)

    cwc = (189.0 - 6.0) / 3.0
    chips = [
        ("CAMERA", M.ic_camera, PURPLE_BG, PURPLE_IC),
        ("GALLERY", M.ic_gallery, AMBER_BG, AMBER_IC),
        ("FILE", M.ic_file, ROSE_BG, ROSE_IC),
    ]
    for i, (nm, ic, bg, col) in enumerate(chips):
        x0 = tx0 + i * (cwc + 3.0)
        w.rrect(x0, 123, x0 + cwc, 138, r=5.5, fill=bg)
        ic(w, x0 + 7.5, 130.5, 3.5, col)
        w.text(x0 + 13.5, 130.5, nm, 5.6, INK, True, "lm")

    live_strip(w, 16, 153, 256, 175)
    return w


def opt1_dash():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    w.rrect(10, 14, 262, 187, r=13, fill=LAV, outline=LAV_EDGE, width=1.1)
    tab(w, 16, 20, 106, 35, "AI DESK", active=False, spark=True)
    tab(w, 110, 20, 256, 35, "DASHBOARDS", active=True, chev=True)
    dash_rows(w, 16, 41, 256, step=15.5, rh=14.1, name_sp=6.4, path_sp=5.4)
    live_strip(w, 16, 153, 256, 175)
    return w


# ------------------------------------------------------------------ option 2
def opt2_menu():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    float_pill(w, CROP_W - 6 - 32, 112)
    w.rrect(120, 86, 224, 170, r=11, fill=LAV, outline=LAV_EDGE, width=1.1)

    w.rrect(125, 91, 219, 125, r=7, fill=WHITE, outline=(228, 222, 247), width=0.7)
    w.grad_rect(130, 99, 148, 117, r=4.5)
    w.spark(139, 108, 4.8, fill=WHITE)
    w.text(153, 104, "AI DESK", 6.6, INK, True, "lm")
    w.text(153, 114.5, "ASK \u00b7 tiles", 5.2, GREY, False, "lm")
    chevron(w, 211, 108, 2.6, PURPLE_DK, True, 1.3)

    w.rrect(125, 129, 219, 163, r=7, fill=WHITE, outline=(228, 222, 247), width=0.7)
    w.rrect(130, 137, 148, 155, r=4.5, fill=PURPLE)
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
        qx, qy = 134.2 + dx * 4.9, 141.2 + dy * 4.9
        w.rrect(qx, qy, qx + 3.6, qy + 3.6, r=0.8, fill=WHITE)
    w.text(153, 142, "DASHBOARDS", 6.4, INK, True, "lm")
    w.text(153, 152.5, "7 pages", 5.2, GREY, False, "lm")
    chevron(w, 211, 146, 2.6, PURPLE_DK, True, 1.3)
    return w


def opt2_list():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w)
    float_pill(w, CROP_W - 6 - 32, 54)
    w.rrect(8, 44, 228, 208, r=12, fill=LAV, outline=LAV_EDGE, width=1.1)
    w.rrect(14, 51, 62, 66, r=6, fill=PURPLE)
    chevron(w, 21, 58.5, 2.4, WHITE, False, 1.3)
    w.text(26.5, 58.4, "BACK", 5.6, WHITE, True, "lm")
    w.text(68, 58.5, "DASHBOARDS", 7.0, INK, True, "lm")
    dash_rows(w, 14, 73, 222, step=17.6, rh=16.2, name_sp=6.2, path_sp=5.2)
    return w


# ------------------------------------------------------------------ option 3
def opt3_ai():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=True)
    w.rrect(4, 84, 266, 250, r=14, fill=LAV, outline=LAV_EDGE, width=1.1)
    w.rrect(119, 90, 151, 93.5, r=1.7, fill=(196, 189, 228))
    w.spark(17.5, 102, 4.2)
    w.text(24.5, 102, "AI DESK", 7.4, INK, True, "lm")
    w.text(252, 102, "option B", 5.4, (150, 145, 180), False, "rm")

    w.rrect(10, 109, 260, 129, r=10, fill=ASK_BG, outline=ASK_EDGE, width=0.8)
    w.spark(21, 119, 4.2)
    w.text(29, 119, "Ask AI Desk", 7.6, INK, True, "lm")
    tw = w.tw("Ask AI Desk", 7.6, True)
    w.text(29 + tw + 3.5, 119, "type or talk", 6.4, GREY, False, "lm")
    w.circle(249, 119, 6.8, fill=BLUE)
    M.ic_mic(w, 249, 119, 3.7, WHITE, 1.1)

    cw = (250.0 - 3 * 4.0) / 4.0
    tiles = [
        ("SCREEN", M.ic_screen, BLUE_BG, BLUE),
        ("CHART", M.ic_chart, GREEN_BG, GREEN_IC),
        ("VOICE", M.ic_mic, PURPLE_BG, PURPLE_IC),
        ("LIVE", M.ic_live, None, WHITE),
    ]
    for i, (nm, ic, bg, col) in enumerate(tiles):
        x0 = 10.0 + i * (cw + 4.0)
        is_live = nm == "LIVE"
        if is_live:
            w.grad_rect(x0, 133, x0 + cw, 161, r=7)
        else:
            w.rrect(x0, 133, x0 + cw, 161, r=7, fill=bg)
        ic(w, x0 + 11.5, 147, 4.6, col)
        w.text(x0 + 18.5, 147, nm, 5.8, WHITE if is_live else INK, True, "lm")

    cwc = (250.0 - 6.0) / 3.0
    chips = [
        ("CAMERA", M.ic_camera, PURPLE_BG, PURPLE_IC),
        ("GALLERY", M.ic_gallery, AMBER_BG, AMBER_IC),
        ("FILE", M.ic_file, ROSE_BG, ROSE_IC),
    ]
    for i, (nm, ic, bg, col) in enumerate(chips):
        x0 = 10.0 + i * (cwc + 3.0)
        w.rrect(x0, 165, x0 + cwc, 179, r=5.5, fill=bg)
        ic(w, x0 + 8.0, 172, 3.5, col)
        w.text(x0 + 14.5, 172, nm, 5.7, INK, True, "lm")

    w.rrect(10, 184, 260, 204, r=7, fill=NAVY)
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
        qx, qy = 15.5 + dx * 4.6, 189.2 + dy * 4.6
        w.rrect(qx, qy, qx + 3.4, qy + 3.4, r=0.8, fill=WHITE)
    w.text(29, 194, "DASHBOARDS", 6.8, WHITE, True, "lm")
    w.text(245, 194, "7 pages", 5.8, NAVY_TX, False, "rm")
    chevron(w, 253, 194, 2.4, NAVY_TX, True, 1.2)

    live_strip(w, 10, 209, 260, 231)
    return w


def opt3_dash():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=True)
    w.rrect(4, 78, 266, 250, r=14, fill=LAV, outline=LAV_EDGE, width=1.1)
    w.rrect(119, 84, 151, 87.5, r=1.7, fill=(196, 189, 228))
    w.rrect(14, 94, 62, 109, r=6, fill=PURPLE)
    chevron(w, 21, 101.5, 2.4, WHITE, False, 1.3)
    w.text(26.5, 101.4, "BACK", 5.6, WHITE, True, "lm")
    w.text(68, 101.5, "DASHBOARDS", 7.2, INK, True, "lm")
    dash_rows(w, 12, 116, 258, step=17.6, rh=16.2, name_sp=6.4, path_sp=5.4)
    return w


def band_crop():
    """Small crop: the button at rest on an example screen."""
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
    float_pill(w, 250 - 5 - 32 * 0.88, 8, sc=0.88)
    return w


# ------------------------------------------------------------------ text
CAPS = [
    ("OPTION 1 \u2014 tab panel (floating card)",
     "After the tap: the Option B panel opens as a floating card with 2 tabs. AI DESK (shown): ASK pill, SCREEN, "
     "CHART, VOICE, LIVE, chips CAMERA / GALLERY / FILE and the live strip. Tap outside = close.",
     "DASHBOARDS tab: the same card turns into the list of the 7 dashboard pages. Tap a row = open that page in the "
     "browser; tap AI DESK = back to the tiles."),
    ("OPTION 2 \u2014 category menu, then the list",
     "After the tap: a small menu opens next to the button: AI DESK and DASHBOARDS. Tap AI DESK = the Option B tiles "
     "card; tap DASHBOARDS = the list (2nd drawing). One more tap than option 1; cleaner first menu.",
     "After tapping DASHBOARDS: the list panel opens next to the button, with BACK to the 2 rows. The button stays "
     "docked at the right edge."),
    ("OPTION 3 \u2014 bottom sheet",
     "After the tap: a bottom sheet rises over the dimmed screen. AI Desk on top: ASK bar, SCREEN, CHART, VOICE, "
     "LIVE, chips CAMERA / GALLERY / FILE, live strip, then the DASHBOARDS button (7 pages).",
     "DASHBOARDS in the same sheet: the 7 pages as rows. Tap a row = open the page in the browser; BACK = the AI "
     "Desk part; swipe down or tap outside = close."),
]

RULES = [
    "Same button and same 7-page list in all 3 options; only the menu layout changes. Tap = open; tap outside = close; "
    "option 3 also closes with a swipe down.",
    "Option B look: lavender card; gradient sparkle pill = ASK (opens the AI Desk chat page with the keyboard ready); "
    "tiles SCREEN / CHART / VOICE / LIVE; chips CAMERA / GALLERY / FILE; dark live strip (watching / thinking / last "
    "answer).",
    "Dashboards list = the 7 pages we already have: High Low Alerts (/), Peak Formations (/tracker), Pattern Agent "
    "(/pattern), Trade Plan (/trade-plan), News Releases (/news), Asia Report (/asia), Box Record (/box). Each opens "
    "in the browser, same as the widgets today.",
    "Tap log (draft, same as the widget sheet): the button sends what you tap (button, tab, page opened) to the phone "
    "server; cap 2,000 taps; the AI reads the last taps as context.",
    "The 2-minute tick can add a short AI line on big changes (level FIRED, new scan, alert) under the 400 Gemini "
    "calls/day cap with the local backup; the strip shows it.",
    "Typing: a widget cannot type, and an overlay needs a focused window for the keyboard. So ASK opens the chat page "
    "(keyboard ready) and VOICE opens press-to-talk (to build).",
    "Overlay limits: the button needs the 'Display over other apps' permission and a small foreground service (one "
    "fixed notification shows while the button is on). The button sleeps when the screen is off.",
    "Research only: no orders; the desk answers are notes, not financial advice. One button only; its position and "
    "the hide flag are saved.",
]

OPEN = [
    "Pick menu option 1, 2 or 3 (or mix).",
    "List: all 7 pages? Add Charts (Pair Chart, High Low Break) or keep pages only?",
    "Overlay over other apps (needs the permission) or only over the BTMMHACK app?",
    "Button: docked at the right edge by default? Free drag?",
    "Keep the dark live strip in the overlay (watching / thinking / last answer)?",
    "Still open from the widget sheet: tap log OK, comment timing, AI engine, voice, name.",
]

FOOT = ("Preview drawing only. Pick menu option 1, 2 or 3 (or mix). Nothing on the phone or server changes until you "
        "pick. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    crops = [
        (opt1_ai(), opt1_dash()),
        (opt2_menu(), opt2_list()),
        (opt3_ai(), opt3_dash()),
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

    d.text((margin, 32), "AI Desk (Option B) as an overlay button + dashboard sub-menus \u2014 3 menu options (preview "
                         "drawing)", font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "A floating gradient sparkle button over any screen \u00b7 tap = sub-menus of the dashboard "
                         "options \u00b7 270\u00d7250 dp screen crops \u00b7 design only until you pick",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    # ---- band: the button
    d.rounded_rectangle([margin, y_band, W - margin, y_band + h_band], radius=16, fill=M.COL_BG,
                        outline=M.COL_LINE, width=2)
    bx0 = margin + 14
    by0 = y_band + (h_band - bcrop.h) // 2
    sheet.paste(bcrop.img, (bx0, by0), bcrop.img)
    tx = bx0 + bcrop.w + 22
    tw_max = W - margin - 14 - tx
    d.text((tx, y_band + 16), "THE BUTTON \u2014 same in all 3 options", font=M.sfont(16, True),
           fill=M.SHEET_GOLD, anchor="la")
    t1 = ("Option B gradient sparkle pill, about 30\u00d756 dp, docked at the right edge, over any app. Long-press + "
          "drag: it snaps to the nearest edge; after 3 s it turns see-through; a small X hides it until the app is "
          "opened.")
    t2 = ("Needs 'Display over other apps' (Settings - Apps - Special access - Display over other apps - BTMM 3x ADR). "
          "Without it the button shows only over the BTMMHACK app. Overlay, not a widget. Tap = menu; tap outside = "
          "close.")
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
    d.text((lx, y0 + pad), "THE BUTTON + SAME RULES (DRAFT)", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 16, RULES, rules_px, M.BODY, left_w - 2 * pad, rules_lh, 8)

    # ---- bottom right: open points
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 16, OPEN, rules_px, M.BODY, right_w - 2 * pad, rules_lh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_ai_desk_overlay_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
