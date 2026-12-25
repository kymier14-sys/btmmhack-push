#!/usr/bin/env python3
"""Preview: High Low Alerts widget Option 1 with see-through state cells.

User rule update (2026-12-25):
  "opaque as in see-through clear to where I can see my phone background and
   what it does say fire it should be 50% colored in"

  ARMED        no fill (0 %): the phone wallpaper shows, black text
  FIRED HIGH   red at 50 % alpha, black text
  FIRED LOW    blue at 50 % alpha, black text
  BEYOND       yellow: 50 % in options A and B, solid in option C, black text
  card         the dark background is removed, so the wallpaper shows in the
               clear cells and in the gaps between cells

3 picks: A = no outline, B = thin light outline on the state cells,
C = same as A but BEYOND stays solid yellow.

Drawing only: no app or server change, not a phone screenshot.
Writes shots/preview_high_low_widget_clear.png. Not financial advice.
"""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_high_low_widget as M  # noqa: E402

Z = M.Z
A50 = 128  # 50 % alpha of 255

YELLOW = (242, 201, 76)   # #F2C94C
RED = (192, 57, 43)       # #C0392B
BLUE = (30, 134, 224)     # #1E86E0
BLACK = (18, 22, 29)      # #12161D
EDGE = (232, 238, 245, 204)  # option B: light 1 dp outline
FOOT_DARK = (30, 44, 62)

WALL_M = 24  # px of wallpaper shown around the widget (about 11 dp)

OPTS = [
    dict(code="A", solid_beyond=False, outline=False, heading="OPTION A \u2014 all see-through, no outline",
         spec="ARMED 0 % \u00b7 FIRED high 50 % red \u00b7 FIRED low 50 % blue \u00b7 BEYOND 50 % yellow",
         body="State cells let the phone wallpaper show through: ARMED has no fill at all; FIRED high is half red "
              "and FIRED low is half blue; BEYOND is half yellow. All state text is black. No outline: the wallpaper "
              "grid is the only edge."),
    dict(code="B", solid_beyond=False, outline=True, heading="OPTION B \u2014 see-through + thin cell outline",
         spec="same fills as A \u00b7 1 dp light outline on the 6 state cells of each row",
         body="Same clear and 50 % fills as option A, plus a thin 1 dp light outline around every state cell. "
              "The outline keeps the table readable on busy or dark wallpapers. The solid cells (top bar, switches, "
              "headers, symbols) do not change."),
    dict(code="C", solid_beyond=True, outline=False, heading="OPTION C \u2014 clear ARMED, solid yellow BEYOND",
         spec="ARMED 0 % \u00b7 FIRED high/low 50 % \u00b7 BEYOND 100 % yellow",
         body="ARMED is clear and FIRED is 50 % as in option A, but BEYOND stays solid yellow with black text, "
              "so a level that price has gone past is the strongest cell on the screen. No outline."),
]


# ---------------------------------------------------------------- widget layer
class ClearWid(M.Wid):
    """Same drawing helpers as the other mocks, but on a transparent layer."""

    def __init__(self, w_dp=M.WID_W, h_dp=M.WID_H):
        self.w = int(round(w_dp * Z))
        self.h = int(round(h_dp * Z))
        self.img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    def text(self, x, y, s, sp, fill, bold=True, anchor="mm"):
        if len(fill) == 3:
            fill = tuple(fill) + (255,)
        M.Wid.text(self, x, y, s, sp, fill, bold, anchor)


def fill_for(st, side, solid_beyond):
    """RGBA fill of a state cell; None = no fill at all (ARMED)."""
    if st == "FIRED":
        return (RED if side == "H" else BLUE) + (A50,)
    if st == "BEYOND":
        return YELLOW + ((255 if solid_beyond else A50),)
    return None


def draw_widget(opt):
    w = ClearWid()
    # no dark card: the wallpaper shows in the gaps and in the clear cells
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
                f = fill_for(st, side, opt["solid_beyond"])
                w.rect(x, y, x + st_w, y + rh, fill=f, outline=(EDGE if opt["outline"] else None), width=1.0)
                if st:
                    w.text(x + st_w / 2.0, (y + y + rh) / 2.0 - 0.15, st, 6.3, BLACK, True, "mm")
                x += st_w + gap

    # dark footer text: it sits on the wallpaper too
    w.text(135.0, 308.0, "Page 1/2 \u00b7 14:32 ET \u00b7 tap = /", 8.0, FOOT_DARK, False, "mm")
    return w


# ---------------------------------------------------------------- wallpapers
def wallpaper(w, h):
    """Light grid-paper wallpaper (like the Gemini widget picture) + colour washes."""
    img = Image.new("RGB", (w, h), (243, 241, 234))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([int(w * 0.58), int(-h * 0.18), int(w * 1.32), int(h * 0.50)], fill=(255, 186, 130, 165))
    d.ellipse([int(-w * 0.30), int(h * 0.42), int(w * 0.50), int(h * 1.25)], fill=(116, 178, 224, 150))
    d.ellipse([int(w * 0.25), int(h * 0.70), int(w * 1.05), int(h * 1.40)], fill=(158, 208, 150, 130))
    d.ellipse([int(w * 0.70), int(h * 0.40), int(w * 0.95), int(h * 0.58)], fill=(250, 140, 190, 150))
    step = 30
    for k, x in enumerate(range(0, w + step, step)):
        strong = k % 3 == 0
        d.line([(x, 0), (x, h)], fill=(86, 150, 140, 175 if strong else 120), width=3 if strong else 2)
    for k, y in enumerate(range(0, h + step, step)):
        strong = k % 3 == 0
        d.line([(0, y), (w, y)], fill=(86, 150, 140, 175 if strong else 120), width=3 if strong else 2)
    return img


def dark_wallpaper(w, h):
    """Typical dark phone home screen, to test readability."""
    img = Image.new("RGB", (w, h), (19, 26, 37))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([int(-w * 0.10), int(-h * 0.60), int(w * 0.55), int(h * 0.90)], fill=(40, 84, 124, 170))
    d.ellipse([int(w * 0.55), int(h * 0.30), int(w * 1.25), int(h * 1.80)], fill=(94, 52, 112, 140))
    return img


# ---------------------------------------------------------------- small pieces
def sample_strip(cells, wp):
    """Row of state cells with the given RGBA fills over a piece of wallpaper."""
    cw = int(round(60 * Z))
    ch = int(round(19 * Z))
    gap = int(round(2 * Z))
    w = len(cells) * cw + (len(cells) - 1) * gap
    h = ch
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x = 0
    f = M.font_for(8.0, True, False)
    for label, fill in cells:
        if fill is not None:
            d.rectangle([x, 0, x + cw - 1, h - 1], fill=fill)
        d.text((x + cw / 2.0, h / 2.0 - 1), label, font=f, fill=BLACK + (255,), anchor="mm")
        x += cw + gap
    bg = wp.crop((0, 0, w, h)).convert("RGBA")
    bg.alpha_composite(layer)
    return bg.convert("RGB")


def rounded_paste(sheet, img, x, y, r, bg):
    w, h = img.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    back = Image.new("RGB", (w, h), bg)
    back.paste(img, (0, 0))
    sheet.paste(back, (x, y), mask)


NOTES = [
    "ARMED = no fill at all (#00000000): the phone wallpaper shows through and the text is black, as you said.",
    "FIRED high = red at 50 % (#80C0392B). FIRED low = blue at 50 % (#801E86E0). BEYOND = yellow at 50 % (#80F2C94C) "
    "in A and B; solid #F2C94C in C. 50 % = alpha 128 of 255.",
    "To see the phone wallpaper, the dark card background (#18232F) is removed on page 1. Clear cells and the 2 dp "
    "gaps show the wallpaper; the top bar, switches, headers and symbol cells stay solid.",
    "Text on every state cell is black (#12161D). Check the wallpaper test on the right: on a dark home screen the "
    "black text on 50 % red or blue is dim. A soft light glow behind the text can fix this if you want it.",
    "Option B adds a thin 1 dp light edge (#E8EEF5) around each state cell; the fills are the same as A.",
    "All 3 switches are ON here. Switch OFF cells stay dim grey, as now. The web page (Option 3) gets the same state "
    "colours when built.",
]


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    layers = [draw_widget(o) for o in OPTS]
    wp_w = layers[0].w + 2 * WALL_M
    wp_h = layers[0].h + 2 * WALL_M
    light = wallpaper(wp_w, wp_h)
    dark = dark_wallpaper(wp_w, wp_h)

    panels = []
    for lay in layers:
        canvas = light.convert("RGBA")
        canvas.alpha_composite(lay.img, (WALL_M, WALL_M))
        panels.append(canvas.convert("RGB"))

    margin, gutter, top = 26, 22, 104
    col_w = wp_w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter

    cap_px, cap_lh = 15, 21
    cap_h = [len(M.swwrap(o["body"], cap_px, col_w - 28)) * cap_lh for o in OPTS]
    col_h = 14 + 26 + 20 + 10 + wp_h + 12 + max(cap_h) + 16

    y_cols = top
    y_bottom = y_cols + col_h + 26

    # ---- bottom panel metrics
    pad = 20
    notes_px, notes_lh = 14, 20
    notes_w = 1170
    notes_h = M.bullets_height(NOTES, notes_px, notes_w, notes_lh, 8)
    left_h = pad + 24 + 14 + notes_h + pad

    right_h = pad + 26 + 20 + 50 + 50 + 50 + 22 + 4 + 2 * 18 + pad

    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)

    # title
    d.text((margin, 32), "High Low Alerts widget \u2014 see-through state cells (preview drawing)",
           font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62),
           "ARMED = clear, the phone wallpaper shows, black text  \u00b7  FIRED high = 50 % red  \u00b7  FIRED low = 50 % blue  "
           "\u00b7  BEYOND = 50 % yellow (or solid, option C)  \u00b7  dark card removed  \u00b7  not a phone screenshot",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    # columns
    fC = M.sfont(19, True)
    fS = M.sfont(13, False)
    fB = M.sfont(cap_px, False)
    for i, o in enumerate(OPTS):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + 14, y0 + 14), o["heading"], font=fC, fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 40), o["spec"], font=fS, fill=(176, 190, 208), anchor="la")
        px0 = x0 + (col_w - wp_w) // 2
        py0 = y0 + 68
        rounded_paste(sheet, panels[i], px0, py0, 12, M.COL_BG)
        d.rounded_rectangle([px0, py0, px0 + wp_w - 1, py0 + wp_h - 1], radius=12, outline=M.COL_LINE, width=1)
        yy = py0 + wp_h + 12
        for line in M.swwrap(o["body"], cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh

    # ---- bottom panel
    x0, y0 = margin, y_bottom
    panel_w = W - 2 * margin
    d.rounded_rectangle([x0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "SEE-THROUGH RULES \u2014 WHAT CHANGED", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 14, NOTES, notes_px, (214, 226, 240), notes_w, notes_lh, 8)

    # wallpaper test (right side)
    rx = lx + notes_w + 30
    ry = y0 + pad
    d.text((rx, ry), "WALLPAPER TEST \u2014 option A fills, black text", font=M.sfont(16, True), fill=M.SHEET_GOLD, anchor="la")
    ry += 26
    d.text((rx, ry), "light = the grid wallpaper in the pictures  \u00b7  dark = many phone home screens",
           font=M.sfont(13, False), fill=M.SHEET_DIM, anchor="la")
    ry += 20
    fL = M.sfont(14, True)
    light_cells = [("ARMED", None), ("FIRED HIGH", RED + (A50,)), ("FIRED LOW", BLUE + (A50,)), ("BEYOND", YELLOW + (A50,))]
    solid_cell = [("BEYOND", YELLOW + (255,))]
    rows = [
        ("on light wallpaper", sample_strip(light_cells, light)),
        ("on dark wallpaper", sample_strip(light_cells, dark)),
        ("BEYOND solid (option C)", sample_strip(solid_cell, light)),
    ]
    for label, strip in rows:
        d.text((rx, ry + strip.height / 2.0), label, font=fL, fill=(214, 226, 240), anchor="lm")
        sx = rx + 190
        sheet.paste(strip, (sx, ry))
        d.rectangle([sx - 1, ry - 1, sx + strip.width, ry + strip.height], outline=M.COL_LINE)
        ry += strip.height + 8
    ry += 8
    for line in M.swwrap("On the dark sample the black text on 50 % red and blue is dim. Tell me if you want a soft "
                         "light glow behind the text; the text stays black.", 13, panel_w - pad - notes_w - 30 - 190):
        d.text((rx, ry), line, font=M.sfont(13, False), fill=(176, 190, 208), anchor="la")
        ry += 18

    foot = ("Preview drawing only. Pick A, B or C for the state cells (or mix: for example B's outline with C's solid "
            "BEYOND). Nothing on the phone or server changes until you pick. Not financial advice.")
    d.text((margin, H - 34), foot, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_high_low_widget_clear.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
