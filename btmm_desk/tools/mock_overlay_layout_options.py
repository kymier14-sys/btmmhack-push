#!/usr/bin/env python3
"""Preview: overlay DASHBOARDS panel - layout examples (drawing only).

User request (2026-12-26 ~12:45 UTC): "and then the layout needs to be well
better organized please demonstrate some examples on what you can do" with a
phone screenshot of the dark DASHBOARDS panel (v3.47: BACK + DASHBOARDS +
"7 pages + app", 8 rows of 46 dp with a dot + name + path + chevron, live
strip, about 250 x 500 dp card).

This tool draws 4 screen crops (drawing only, not a phone screenshot):
  NOW     the panel as built in v3.47 (one tall list, 8 rows, 46 dp each)
  A       2-column tile grid (colored code badge + name, no paths)
  B       grouped tiles (TRADING / BRIEFING / RECORDS & TOOLS labels)
  C       LAST OPENED quick row + 3-column tile grid
plus "what changes in all 3 options", open points and the same rules.

Writes shots/preview_overlay_dashboard_layouts.png. No app, server, phone or
data change; not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

M.Z = 1.6  # px per dp for this sheet
Z = 1.6
CROP_W = 300.0  # dp wide screen crop (panel at left, pill docked right)
PX0, PY0, PW, PAD = 8.0, 18.0, 250.0, 8.0

INK, GREY, WHITE = M.INK, M.GREY, M.WHITE
NAVY, NAVY_2 = M.NAVY, M.NAVY_2
NAVY_LINE = (38, 58, 96)
NAVY_TX, NAVY_DIM = M.NAVY_TX, M.NAVY_DIM
TITLE = (230, 237, 246)
SEC = (116, 138, 170)
GREEN_DOT = (88, 214, 150)
PURPLE = (98, 82, 232)
SHEET_BG, COL_BG, COL_LINE = M.SHEET_BG, M.COL_BG, M.COL_LINE
SHEET_TEXT, SHEET_DIM, SHEET_GOLD, BODY = M.SHEET_TEXT, M.SHEET_DIM, M.SHEET_GOLD, M.BODY

# The 7 web pages + Overlay widgets (same order and colours as AiDesk.java).
PAGES = [
    ("High Low Alerts", "HL", (46, 123, 214)),
    ("Peak Formations", "PF", (30, 150, 88)),
    ("Pattern Agent", "PA", (98, 82, 232)),
    ("Trade Plan", "TP", (190, 130, 16)),
    ("News Releases", "NR", (200, 70, 130)),
    ("Asia Report", "AR", (20, 140, 150)),
    ("Box Record", "BR", (90, 110, 140)),
    ("Overlay widgets", None, (15, 118, 110)),  # None -> 4-square app icon
]
PATHS = ["/", "/tracker", "/pattern", "/trade-plan", "/news", "/asia", "/box", "app"]


# ------------------------------------------------------------------ small parts
def chevron(w, cx, cy, s, col, right=True, lw=1.3):
    d = -1.0 if right else 1.0
    w.line([(cx - d * s * 0.45, cy - s), (cx + d * s * 0.45, cy), (cx - d * s * 0.45, cy + s)], col, lw)


def fit(w, s, sp, bold, maxw):
    """Shorten s with an ellipsis when it is wider than maxw dp."""
    if w.tw(s, sp, bold) <= maxw:
        return s
    while len(s) > 1 and w.tw(s + "\u2026", sp, bold) > maxw:
        s = s[:-1]
    return s.rstrip() + "\u2026"


def screen_bg(w, cw, ch):
    """Dim phone screen behind the panel: dark page bar + faint candles."""
    w.rrect(0, 0, cw, ch, r=13, fill=(11, 18, 31), outline=(34, 51, 78), width=1.1)
    w.rrect(10, 9, 132, 21, r=5, fill=(20, 31, 50))
    w.rrect(16, 13, 62, 17, r=2, fill=(50, 68, 96))
    w.rrect(70, 13, 96, 17, r=2, fill=(38, 54, 78))
    w.rrect(224, 9, 260, 21, r=5, fill=(20, 31, 50))
    for gy in (46, 74, 102, 130, 158, 186, 214, 242, 270, 298, 326, 354, 382, 410, 438, 466, 494, 522, 550):
        if gy < ch - 6:
            w.line([(12, gy), (cw - 12, gy)], (20, 32, 52), 0.5)
    path = [188, 182, 186, 176, 168, 172, 160, 164, 150, 142, 148, 136, 128, 132, 122, 116, 118, 110]
    for i in range(len(path) - 1):
        o, cc2 = path[i], path[i + 1]
        x = 20 + i * 13.2
        yb = 60 + (i % 3) * 6
        cc = (24, 54, 92) if cc2 < o else (86, 38, 48)
        w.line([(x, yb + min(o, cc2) - 7), (x, yb + max(o, cc2) + 7)], cc, 1.0)
        w.rrect(x - 3.1, yb + min(o, cc2), x + 3.1, yb + max(o, cc2), r=0.8, fill=cc)
    w.rrect(10, ch - 8, 60, ch - 4, r=2, fill=(24, 36, 56))
    w.rrect(68, ch - 8, 138, ch - 4, r=2, fill=(20, 31, 50))


def pill(w, x0, y0):
    """The floating button (v3.43): gradient pill, white BTMM logo text, breathing dot."""
    w.rrect(x0 - 2.0, y0 - 2.0, x0 + 34.0, y0 + 58.0, r=17, fill=(48, 42, 96))
    w.grad_rect(x0, y0, x0 + 32.0, y0 + 56.0, r=16)
    w.circle(x0 + 8.5, y0 + 9.5, 2.5, outline=(255, 255, 255), width=0.5)
    w.circle(x0 + 8.5, y0 + 9.5, 1.4, fill=WHITE)
    w.text(x0 + 16.0, y0 + 36.0, "BTMM", 8.0, WHITE, True, "mm")
    w.text(x0 + 16.0, y0 + 45.0, "Desk", 6.2, (238, 240, 255), False, "mm")


def badge(w, x, y, size, col, code):
    """Colored rounded square with a 2-letter code (or a 4-square app icon)."""
    w.rrect(x, y, x + size, y + size, r=size * 0.28, fill=col)
    if code is None:
        g = size * 0.21
        gap = size * 0.10
        tot = 2 * g + gap
        sx = x + (size - tot) / 2.0
        sy = y + (size - tot) / 2.0
        for i in range(2):
            for j in range(2):
                w.rrect(sx + j * (g + gap), sy + i * (g + gap),
                        sx + j * (g + gap) + g, sy + i * (g + gap) + g, r=g * 0.25, fill=WHITE)
    else:
        w.text(x + size / 2.0, y + size / 2.0 - 0.1, code, size * 0.34, WHITE, True, "mm")


def back_pill(w, x, y):
    tw = w.tw("BACK", 8.5, True)
    wd = 6 + 6 + 2 + tw + 8
    w.rrect(x, y, x + wd, y + 20, r=8, fill=PURPLE)
    chevron(w, x + 9.0, y + 10.0, 2.7, WHITE, False, 1.4)
    w.text(x + 14.0, y + 9.8, "BACK", 8.5, WHITE, True, "lm")
    return wd


def header(w, y, right):
    bw = back_pill(w, PX0 + PAD, y + 4)
    w.text(PX0 + PAD + bw + 8, y + 14.0, "DASHBOARDS", 13.5, TITLE, True, "lm")
    if right:
        w.text(PX0 + PW - PAD, y + 14.5, right, 9.2, NAVY_DIM, False, "rm")


def strip_and_foot(w, y):
    x0 = PX0 + PAD
    w.circle(x0 + 3.0, y + 9.2, 1.7, fill=GREEN_DOT)
    l1 = fit(w, "Watching your taps \u00b7 last: AI Desk menu \u00b7 DASHBOARDS", 8.8, True, PW - 2 * PAD - 9)
    w.text(x0 + 9.0, y + 8.5, l1, 8.8, NAVY_TX, True, "lm")
    l2 = fit(w, "Last answer: no setup on that scan \u00b7 14:32 ET", 8.0, False, PW - 2 * PAD - 9)
    w.text(x0 + 9.0, y + 21.0, l2, 8.0, NAVY_DIM, False, "lm")
    w.text(x0 + 2.0, y + 33 + 8.5, "not financial advice", 7.0, NAVY_DIM, False, "lm")


def tile_v(w, x0, y0, x1, y1, i, name_sp, badge_sz, side=8.0):
    name, code, col = PAGES[i]
    w.rrect(x0, y0, x1, y1, r=10, fill=NAVY_2, outline=NAVY_LINE, width=0.7)
    cx = (x0 + x1) / 2.0
    badge(w, cx - badge_sz / 2.0, y0 + 7.0, badge_sz, col, code)
    cy = (y0 + 7.0 + badge_sz + y1) / 2.0 + 0.5
    nm = fit(w, name, name_sp, True, (x1 - x0) - side)
    w.text(cx, cy, nm, name_sp, TITLE, True, "mm")


# ------------------------------------------------------------------ NOW (v3.47)
NOW_H = 499.0


def panel_now():
    ch = NOW_H + 36
    w = M.Wid(CROP_W, ch)
    screen_bg(w, CROP_W, ch)
    pill(w, CROP_W - 32, PY0 + NOW_H * 0.5 - 28)
    w.rrect(PX0, PY0, PX0 + PW, PY0 + NOW_H, r=16, fill=NAVY, outline=NAVY_LINE, width=1.0)
    x0, x1 = PX0 + PAD, PX0 + PW - PAD
    y = PY0 + PAD
    header(w, y, "7 pages + app")
    y += 28 + 4
    for i in range(8):
        ry = y + i * 50
        w.rrect(x0, ry, x1, ry + 46, r=10, fill=NAVY_2, outline=NAVY_LINE, width=0.7)
        w.circle(x0 + 14.0, ry + 23.0, 5.0, fill=PAGES[i][2])
        w.text(x0 + 28.0, ry + 22.5, PAGES[i][0], 12.5, TITLE, True, "lm")
        w.text(x1 - 21.0, ry + 23.0, PATHS[i], 9.5, NAVY_DIM, False, "rm")
        chevron(w, x1 - 13.5, ry + 23.0, 2.8, NAVY_TX, True, 1.4)
    y += 8 * 50 - 4 + 8
    strip_and_foot(w, y)
    return w


# ------------------------------------------------------------------ A: 2-column tile grid
A_H = 8 + 28 + 6 + 4 * 54 + 3 * 6 + 8 + 33 + 4 + 10 + 8


def panel_a():
    ch = A_H + 36
    w = M.Wid(CROP_W, ch)
    screen_bg(w, CROP_W, ch)
    pill(w, CROP_W - 32, PY0 + A_H * 0.5 - 28)
    w.rrect(PX0, PY0, PX0 + PW, PY0 + A_H, r=16, fill=NAVY, outline=NAVY_LINE, width=1.0)
    x0 = PX0 + PAD
    y = PY0 + PAD
    header(w, y, "8 tools")
    y += 28 + 6
    tw = (234.0 - 6.0) / 2.0
    for i in range(8):
        r_, c_ = divmod(i, 2)
        tx = x0 + c_ * (tw + 6.0)
        ty = y + r_ * (54.0 + 6.0)
        tile_v(w, tx, ty, tx + tw, ty + 54.0, i, 10.0, 24.0)
    y += 4 * 54 + 3 * 6 + 8
    strip_and_foot(w, y)
    return w


# ------------------------------------------------------------------ B: grouped tiles
B_H = 8 + 28 + 2 + (14 + 4 + 114) + 8 + (14 + 4 + 54) + 8 + (14 + 4 + 54) + 8 + 33 + 4 + 10 + 8
GROUPS = [
    ("TRADING", [0, 1, 2, 3]),
    ("BRIEFING", [4, 5]),
    ("RECORDS & TOOLS", [6, 7]),
]


def panel_b():
    ch = B_H + 36
    w = M.Wid(CROP_W, ch)
    screen_bg(w, CROP_W, ch)
    pill(w, CROP_W - 32, PY0 + B_H * 0.5 - 28)
    w.rrect(PX0, PY0, PX0 + PW, PY0 + B_H, r=16, fill=NAVY, outline=NAVY_LINE, width=1.0)
    x0 = PX0 + PAD
    y = PY0 + PAD
    header(w, y, "8 tools")
    y += 28 + 2
    tw = (234.0 - 6.0) / 2.0
    for gi, (label, idx) in enumerate(GROUPS):
        w.text(x0 + 1.0, y + 7.0, label, 8.2, SEC, True, "lm")
        y += 14 + 4
        for k, i in enumerate(idx):
            r_, c_ = divmod(k, 2)
            tx = x0 + c_ * (tw + 6.0)
            ty = y + r_ * (54.0 + 6.0)
            tile_v(w, tx, ty, tx + tw, ty + 54.0, i, 10.0, 24.0)
        y += ((len(idx) + 1) // 2) * 54.0 + (((len(idx) + 1) // 2) - 1) * 6.0
        if gi < len(GROUPS) - 1:
            y += 8
    y += 8
    strip_and_foot(w, y)
    return w


# ------------------------------------------------------------------ C: LAST OPENED + 3-column grid
C_H = 8 + 28 + 2 + (14 + 4 + 40) + 8 + (3 * 58 + 2 * 6) + 8 + 33 + 4 + 10 + 8


def panel_c():
    ch = C_H + 36
    w = M.Wid(CROP_W, ch)
    screen_bg(w, CROP_W, ch)
    pill(w, CROP_W - 32, PY0 + C_H * 0.5 - 28)
    w.rrect(PX0, PY0, PX0 + PW, PY0 + C_H, r=16, fill=NAVY, outline=NAVY_LINE, width=1.0)
    x0, x1 = PX0 + PAD, PX0 + PW - PAD
    y = PY0 + PAD
    header(w, y, "8 tools")
    y += 28 + 2
    # LAST OPENED row (last web page opened; hidden until a page is opened once)
    w.text(x0 + 1.0, y + 7.0, "LAST OPENED", 8.2, SEC, True, "lm")
    y += 14 + 4
    w.rrect(x0, y, x1, y + 40.0, r=10, fill=NAVY_2, outline=NAVY_LINE, width=0.7)
    badge(w, x0 + 8.0, y + 8.0, 24.0, PAGES[2][2], PAGES[2][1])
    w.text(x0 + 40.0, y + 19.5, "Pattern Agent", 10.5, TITLE, True, "lm")
    w.text(x1 - 21.0, y + 20.0, "OPEN", 8.2, GREEN_DOT, True, "rm")
    chevron(w, x1 - 13.0, y + 20.0, 2.8, GREEN_DOT, True, 1.4)
    y += 40 + 8
    # 3 x 3 grid (8 tiles)
    tw = (234.0 - 12.0) / 3.0
    for i in range(8):
        r_, c_ = divmod(i, 3)
        tx = x0 + c_ * (tw + 6.0)
        ty = y + r_ * (58.0 + 6.0)
        tile_v(w, tx, ty, tx + tw, ty + 58.0, i, 8.8, 24.0, 4.0)
    y += 3 * 58 + 2 * 6 + 8
    strip_and_foot(w, y)
    return w


# ------------------------------------------------------------------ text
CAPS = [
    ("NOW \u2014 one tall list (v3.47, today)",
     "250\u00d7499 dp card  \u00b7  8 rows of 46 dp  \u00b7  56% of an 891 dp screen",
     "Today: 8 rows, each with a colored dot, the name, a path (/tracker, /pattern \u2026) and a chevron. "
     "The card is about 500 dp tall and hides most of the screen behind it. The dots have no meaning and "
     "the paths are technical text."),
    ("OPTION A \u2014 2-column tile grid",
     "250\u00d7339 dp card  \u00b7  4 rows of 2 tiles  \u00b7  38% of the screen",
     "Option A: 2 columns \u00d7 4 tile rows. Each tile: a colored badge with a 2-letter code (HL, PF, PA, TP, "
     "NR, AR, BR; a 4-square icon for Overlay widgets) + the name. No paths. Same order as today. "
     "Large tile = easy thumb tap; 160 dp shorter than today."),
    ("OPTION B \u2014 grouped tiles",
     "250\u00d7393 dp card  \u00b7  3 groups  \u00b7  44% of the screen",
     "Option B: the same tiles, split by job: TRADING (High Low Alerts, Peak Formations, Pattern Agent, "
     "Trade Plan), BRIEFING (News Releases, Asia Report), RECORDS & TOOLS (Box Record, Overlay widgets). "
     "Small section labels make the list easy to scan."),
    ("OPTION C \u2014 LAST OPENED + 3-column grid",
     "250\u00d7353 dp card  \u00b7  3 rows of 3 tiles  \u00b7  40% of the screen",
     "Option C: a wide LAST OPENED row opens your last page in one tap (shown: Pattern Agent). Below it all "
     "8 tiles in 3 columns, 8.8 sp names. The row hides itself until you open a page once. 146 dp shorter "
     "than today."),
]

RULES = [
    "Same 8 destinations in all 3 options: the 7 web pages open in the private tabs folder (v3.47), and "
    "Overlay widgets opens the app screen. Tap a tile = open; BACK = the AI DESK / DASHBOARDS menu; tap outside = close.",
    "Badges: a colored rounded square with a 2-letter code (HL, PF, PA, TP, NR, AR, BR). Overlay widgets "
    "gets a 4-square icon. The code tells you the page even without the color.",
    "Paths like /tracker or /pattern go away: they are technical text. Card height drops from 499 dp to "
    "339\u2013393 dp, so the app behind stays visible.",
    "Same dark navy style, same live strip, same 'not financial advice' note; the button, the 2-row "
    "category menu and the AI Desk panel do not change.",
    "Option C saves the last opened page in the app settings (desk_last_page). The LAST OPENED row stays "
    "hidden until you open a page once.",
    "App change only: no server change. Built with plain Android layouts (LinearLayout + TextView), so no "
    "new library. Tile order is the same as today (High Low Alerts first).",
]

OPEN = [
    "Pick A, B, C, or a mix (for example A tiles + B group labels + C 'last opened' row).",
    "Keep the 250 dp card width (same as today)?",
    "Badges: 2-letter codes OK, or do you want small drawn icons for each page?",
    "B labels: TRADING / BRIEFING / RECORDS & TOOLS OK?",
    "C: keep the LAST OPENED row?",
]

FOOT = ("Preview drawing only (not a phone screenshot). Pick A, B, C or a mix. Nothing on the phone or server "
        "changes until you pick. Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    crops = [panel_now(), panel_a(), panel_b(), panel_c()]
    cw = crops[0].w
    chs = [c.h for c in crops]

    margin, gutter = 26, 22
    col_w = cw + 28
    W = 2 * margin + 2 * col_w + gutter
    title_y, sub_y = 32, 62
    y_rows = 96
    cap_px, cap_lh = 15, 21
    cap_f = M.sfont(cap_px, False)
    fC = M.sfont(20, True)
    fS = M.sfont(12, True)

    row_crop_h = [max(chs[0], chs[1]), max(chs[2], chs[3])]
    caps = [M.swwrap(c[2], cap_px, col_w - 28) for c in CAPS]
    row_cap_lines = [max(len(caps[0]), len(caps[1])), max(len(caps[2]), len(caps[3]))]

    def cell_h(r_):
        return 14 + 26 + 18 + 10 + row_crop_h[r_] + 10 + row_cap_lines[r_] * cap_lh + 12

    y_row1 = y_rows
    y_row2 = y_row1 + cell_h(0) + 20
    y_bottom = y_row2 + cell_h(1) + 26

    pad = 20
    left_w = 650
    right_w = (W - 2 * margin) - left_w - 20
    rules_px, rules_lh = 14, 20
    left_h = pad + 24 + 16 + M.bullets_height(RULES, rules_px, left_w - 2 * pad, rules_lh, 8) + pad - 4
    right_h = pad + 24 + 16 + M.bullets_height(OPEN, rules_px, right_w - 2 * pad, rules_lh, 8) + pad - 4
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((margin, title_y), "Overlay DASHBOARDS panel \u2014 layout examples (preview drawing)",
           font=M.sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d.text((margin, sub_y), "The button and the 2-row category menu stay the same \u00b7 today's panel is "
                            "250\u00d7499 dp \u00b7 300 dp wide screen crops \u00b7 design only until you pick",
           font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    # ---- 2 x 2 cells: NOW + A (top row), B + C (bottom row)
    for idx, (title, sub, cap) in enumerate(CAPS):
        r_, c_ = divmod(idx, 2)
        x0 = margin + c_ * (col_w + gutter)
        y0 = y_row1 if r_ == 0 else y_row2
        hcell = cell_h(r_)
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + hcell], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d.text((x0 + 14, y0 + 12), title, font=fC, fill=SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 42), sub.upper(), font=fS, fill=SHEET_DIM, anchor="la")
        px0 = x0 + (col_w - cw) // 2
        py0 = y0 + 68
        sheet.paste(crops[idx].img, (px0, py0), crops[idx].img)
        yy = py0 + row_crop_h[r_] + 10
        for line in caps[idx]:
            d.text((x0 + 14, yy), line, font=cap_f, fill=BODY, anchor="la")
            yy += cap_lh

    # ---- bottom left: what changes
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "WHAT CHANGES IN ALL 3 OPTIONS", font=M.sfont(19, True), fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 16, RULES, rules_px, BODY, left_w - 2 * pad, rules_lh, 8)

    # ---- bottom right: open points
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=M.sfont(19, True), fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 16, OPEN, rules_px, BODY, right_w - 2 * pad, rules_lh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_overlay_dashboard_layouts.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
