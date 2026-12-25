#!/usr/bin/env python3
"""Preview: High Low Alerts widget Option 1 with corrected state colours.

User request (2026-12-25):
  "I like option one with all the levels but the colors are messed up for the
   buttons beyond should be yellow fired should be red if it's last week's high
   or it should be blue if it's at last month low same thing for last week if
   you know what I'm trying to say just the buttons colors are messed up and
   then armed should be stagnant or matter of fact let it the armed buttons or
   column I should say be opaque but the text black"

Rules used here (widget page 1, option 1 layout: all 3 levels at once):
  BEYOND        yellow, black text (HIGH and LOW cells)
  FIRED HIGH    red, white text (last week, last month, Asia 15m)
  FIRED LOW     blue, white text (last week, last month, Asia 15m)
  ARMED         opaque light cell, black text -> 3 background choices A, B, C
  switch OFF    cells stay dim grey (not shown here: all 3 switches ON)
Web badges (Option 3) will use the same colours when built.

Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_high_low_widget_colors.png. Not financial advice.
"""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_high_low_widget as M  # noqa: E402

# new state colours
YELLOW = (242, 201, 76)   # #F2C94C
YELLOW_TX = (18, 22, 29)  # #12161D black
RED_NEW = (192, 57, 43)   # #C0392B
BLUE_NEW = (30, 134, 224)  # #1E86E0
WHITE = (242, 246, 251)   # #F2F6FB

ARMED_CHOICES = [
    ("A", "light grey", (199, 208, 218)),      # #C7D0DA
    ("B", "white", (242, 245, 248)),           # #F2F5F8
    ("C", "light blue-grey", (169, 193, 218)),  # #A9C1DA
]


def state_cell_colors(st, side, armed_bg):
    """side: 'H' (HIGH cell) or 'L' (LOW cell)."""
    if st == "BEYOND":
        return YELLOW, YELLOW_TX
    if st == "FIRED":
        return (RED_NEW, WHITE) if side == "H" else (BLUE_NEW, WHITE)
    if st == "ARMED":
        return armed_bg, YELLOW_TX  # black text
    return M.SLATE, M.OFF


def draw_widget(armed_bg):
    """Option 1 layout (3 switches + 6 state cells per pair), all switches ON."""
    w = M.Wid()
    w.rect(0, 0, M.WID_W, M.WID_H, r=10, fill=M.W_BG, outline=M.W_EDGE, width=1)
    M.draw_topbar(w, "BTMM \u00b7 HIGH LOW")
    x0, x1 = 5.0, 265.0
    gap = 2.0

    # toggle strip: all ON so every state colour is visible
    cw = (260.0 - 4.0) / 3.0
    for i, (_k, lab, _on) in enumerate(M.LV):
        cx0 = x0 + i * (cw + 2.0)
        M.cell(w, cx0, 38.0, cx0 + cw, 55.0, lab + "  ON", 7.2, M.GREEN, M.FG_SYM)

    # header: SYMBOL | LAST WEEK | LAST MONTH | ASIA 15M
    hy0, hy1 = 57.0, 74.0
    unit = ((x1 - x0) - 6 * gap) / 7.25
    sym_w, st_w = unit * 1.25, unit
    hx = x0
    M.cell(w, hx, hy0, hx + sym_w, hy1, "SYMBOL", 6.5, M.GOLD, M.GOLD_TX)
    hx += sym_w + gap
    grp_w = st_w * 2 + gap
    for _k, lab, _on in M.LV:
        M.cell(w, hx, hy0, hx + grp_w, hy1, lab, 6.5, M.GOLD, M.GOLD_TX)
        hx += grp_w + gap

    # 12 pair rows
    ry0, ry1 = 76.0, 299.0
    row_gap = 2.0
    rh = (ry1 - ry0 - 12 * row_gap) / 12.0
    for i, (sym, _price, d) in enumerate(M.PAIRS):
        y = ry0 + i * (rh + row_gap)
        x = x0
        M.cell(w, x, y, x + sym_w, y + rh, sym, 7.6, M.SYM, M.FG_SYM)
        x += sym_w + gap
        for key, _lab, _on in M.LV:
            hi, his, _hid, lo, los, _lod = d[key]
            for side, st in (("H", his), ("L", los)):
                bgc, fgc = state_cell_colors(st, side, armed_bg)
                M.cell(w, x, y, x + st_w, y + rh, st, 6.3, bgc, fgc)
                x += st_w + gap

    M.draw_footer(w, "Page 1/2 \u00b7 14:32 ET \u00b7 tap = /")
    return w


def draw_chip(d, x, y, label, bg, fg, px=14, height=34, pad=14):
    f = M.sfont(px, True)
    wd = int(f.getlength(label) + 2 * pad)
    d.rounded_rectangle([x, y, x + wd, y + height], radius=6, fill=bg)
    d.text((x + wd / 2.0, y + height / 2.0), label, font=f, fill=fg, anchor="mm")
    return wd


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    widgets = [draw_widget(bg) for _c, _n, bg in ARMED_CHOICES]

    margin, gutter, top = 26, 22, 104
    col_w = widgets[0].w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter

    caption = ("All 3 switches ON here so every colour is visible. FIRED high cell = red, FIRED low cell = blue, "
               "BEYOND = yellow with black text, ARMED = opaque with black text (this picture: option %s).")
    cap_px, cap_lh = 15, 21
    cap_lines = max(len(M.swwrap(caption % c, cap_px, col_w - 28)) for c, _n, _b in ARMED_CHOICES)
    col_h = 16 + 26 + 20 + 10 + widgets[0].h + 12 + cap_lines * cap_lh + 18

    y_cols = top
    y_bottom = y_cols + col_h + 26

    notes = [
        "BEYOND: yellow on HIGH and LOW cells, black text (was red).",
        "FIRED on any HIGH cell (last week, last month, Asia 15m): red, white text (was gold).",
        "FIRED on any LOW cell (last week, last month, Asia 15m): blue, white text (was gold).",
        "ARMED: solid light cell with black text (was deep blue with white text). Pick A (light grey), B (white) or C (light blue-grey).",
        "Switch OFF: that level's cells stay dim grey, like before (not shown here; all 3 switches are ON).",
        "Green switch = alerts ON; grey switch = alerts OFF. The web badges (Option 3) will get the same colours when built, unless you say no.",
    ]
    n_px, n_lh = 14, 20
    notes_h = sum(len(M.swwrap(t, n_px, W - 2 * margin - 2 * 20)) * n_lh + 8 for t in notes)
    panel_h = 20 + 24 + 16 + 42 + 14 + notes_h + 20
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)

    # title
    d.text((margin, 32), "High Low Alerts widget \u2014 Option 1 with corrected state colours (preview drawing)",
           font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "BEYOND = yellow (black text)  \u00b7  FIRED high = red  \u00b7  FIRED low = blue  \u00b7  "
                         "ARMED = opaque with black text  \u00b7  pick A, B or C for the ARMED colour  \u00b7  not a phone screenshot",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    fC = M.sfont(20, True)
    fL = M.sfont(12, True)
    fB = M.sfont(cap_px, False)
    for i, (code, cname, bg) in enumerate(ARMED_CHOICES):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + 14, y0 + 16), "COLOUR %s \u2014 ARMED %s" % (code, cname), font=fC, fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 46), "ARMED #%02X%02X%02X + black text  \u00b7  HIGH FIRED red  \u00b7  LOW FIRED blue  \u00b7  BEYOND yellow" % bg,
               font=fL, fill=M.SHEET_DIM, anchor="la")
        img = widgets[i].img
        px0 = x0 + (col_w - img.width) // 2
        py0 = y0 + 72
        sheet.paste(img, (px0, py0))
        yy = py0 + img.height + 12
        for line in M.swwrap(caption % code, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh

    # bottom panel
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    lx = x0 + 20
    d.text((lx, y0 + 20), "STATE COLOURS \u2014 WHAT I CHANGED", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")

    # colour legend chips
    cy = y0 + 20 + 24 + 16
    cx = lx
    chips = [
        ("ARMED A", ARMED_CHOICES[0][2], YELLOW_TX),
        ("ARMED B", ARMED_CHOICES[1][2], YELLOW_TX),
        ("ARMED C", ARMED_CHOICES[2][2], YELLOW_TX),
        ("FIRED HIGH \u00b7 red", RED_NEW, WHITE),
        ("FIRED LOW \u00b7 blue", BLUE_NEW, WHITE),
        ("BEYOND \u00b7 yellow", YELLOW, YELLOW_TX),
    ]
    for label, bgc, fgc in chips:
        cwidth = draw_chip(d, cx, cy, label, bgc, fgc)
        cx += cwidth + 10

    yy = cy + 42 + 14
    for t in notes:
        d.text((lx, yy), "\u2022", font=M.sfont(14, True), fill=M.SHEET_GOLD, anchor="la")
        for line in M.swwrap(t, n_px, W - 2 * margin - 2 * 20 - 16):
            d.text((lx + 16, yy), line, font=M.sfont(n_px, False), fill=(214, 226, 240), anchor="la")
            yy += n_lh
        yy += 8

    foot = ("Preview drawing only. Pick A, B or C for the ARMED colour (or name another colour), and say if any other cell colour is still wrong. "
            "Nothing on the phone or server changes until you pick. Not financial advice.")
    d.text((margin, H - 34), foot, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_high_low_widget_colors.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
