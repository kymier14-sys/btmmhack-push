#!/usr/bin/env python3
"""Preview: High Low Alerts widget Option C + 2 bottom chips (CLEAR, THEME).

User request (2026-12-25):
  "we can do option c but there should be a chip at the bottom of the widget to
   toggle this feature on that way the user can use the regular default whole
   colour and if they want they can use the light colour and then there should
   be another chip that switches the color to my monochrome, to a dark theme to
   a light theme, to a matrix looking thing where it's just green and black
   text, to a colorful random theme"

Two drawings, no app or server change, not a phone screenshot:
  shots/preview_high_low_widget_chips.png  - 3 bottom-row layouts (pick A/B/C)
  shots/preview_high_low_widget_themes.png - the 6 themes on the widget

CLEAR chip : ON  = Option C see-through (ARMED clear, FIRED 50 % red/blue,
                   BEYOND solid yellow, black text, card removed)
             OFF = regular default whole colour (solid cells on the card)
THEME chip : DEFAULT -> MONO -> DARK -> LIGHT -> MATRIX -> RANDOM -> DEFAULT

Not financial advice.
"""
import os
import random
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_high_low_widget as M  # noqa: E402
import mock_high_low_widget_clear as C  # noqa: E402

Z = M.Z
A50 = 128
BLACK = (18, 22, 29)
WHT = (244, 248, 252)        # #F4F8FC
YELLOW = (242, 201, 76)      # #F2C94C
RED = (192, 57, 43)          # #C0392B
BLUE = (30, 134, 224)        # #1E86E0

THEME_ORDER = ["DEFAULT", "MONO", "DARK", "LIGHT", "MATRIX", "RANDOM"]


# ------------------------------------------------------------------ palettes
def S(armed, fired_h, fired_l, beyond):
    """Each arg: (solid fill, solid text, clear fill or None, clear text)."""
    return {
        "ARMED": {"s": armed[0:2], "c": armed[2:4]},
        "FIRED_H": {"s": fired_h[0:2], "c": fired_h[2:4]},
        "FIRED_L": {"s": fired_l[0:2], "c": fired_l[2:4]},
        "BEYOND": {"s": beyond[0:2], "c": beyond[2:4]},
    }


def pal_default():
    return dict(
        name="DEFAULT", card=M.W_BG, card_edge=M.W_EDGE,
        arrow=(M.DEEP, WHT), sync=(M.PINK, M.PINK_TX), title=(M.GOLD, M.GOLD_TX),
        logo_tile=(255, 255, 255), logo=((241, 90, 36), (43, 169, 224)),
        live=(M.GREEN, M.GREEN_TX), sw=(M.GREEN, M.FG_SYM),
        head=(M.GOLD, M.GOLD_TX), sym=(M.SYM, M.FG_SYM),
        st=S(
            (M.DEEP, WHT, None, BLACK),
            (M.AMBER, M.GOLD_TX, RED + (A50,), BLACK),
            (M.AMBER, M.GOLD_TX, BLUE + (A50,), BLACK),
            (YELLOW, BLACK, YELLOW, BLACK),
        ),
        chip_on=(M.GREEN, M.FG_SYM), chip_off=(M.GRAY, M.FG_SYM), chip_theme=(M.SYM, M.FG_SYM),
        time_on_card=M.FOOT, time_clear=(42, 59, 78),
    )


def pal_mono():
    g1, g2, g3, g4, g5 = (242, 244, 246), (199, 204, 211), (142, 149, 158), (127, 134, 143), (74, 79, 87)
    return dict(
        name="MONO", card=(22, 24, 28), card_edge=(0, 0, 0),
        arrow=((74, 79, 87), (242, 244, 246)), sync=(g2, BLACK), title=(g3, BLACK),
        logo_tile=(242, 244, 246), logo=((100, 100, 100), (52, 52, 52)),
        live=((17, 19, 23), (242, 244, 246)), sw=(g2, BLACK), head=(g3, BLACK), sym=((58, 63, 70), (242, 244, 246)),
        st=S(
            (g2, BLACK, None, BLACK),
            ((242, 244, 246), BLACK, (242, 244, 246, A50), BLACK),
            ((14, 16, 19), (242, 244, 246), (10, 12, 15, A50), (242, 244, 246)),
            (g4, (242, 244, 246), g4, (242, 244, 246)),
        ),
        chip_on=(g2, BLACK), chip_off=(g5, (242, 244, 246)), chip_theme=(g3, BLACK),
        time_on_card=(242, 244, 246), time_clear=BLACK,
    )


def pal_dark():
    return dict(
        name="DARK", card=(10, 13, 18), card_edge=(27, 33, 41),
        arrow=((26, 34, 45), (230, 237, 245)), sync=((43, 52, 64), (230, 237, 245)),
        title=((32, 42, 54), (230, 237, 245)),
        logo_tile=(235, 238, 242), logo=((241, 90, 36), (43, 169, 224)),
        live=((28, 58, 40), (126, 226, 168)), sw=((31, 77, 51), (126, 226, 168)),
        head=((26, 34, 45), (201, 212, 224)), sym=((26, 44, 64), (140, 196, 255)),
        st=S(
            ((31, 42, 54), (230, 237, 245), None, (230, 237, 245)),
            ((122, 36, 28), (244, 215, 211), (122, 36, 28, A50), (244, 215, 211)),
            ((22, 63, 110), (214, 230, 248), (22, 63, 110, A50), (214, 230, 248)),
            ((176, 143, 44), BLACK, (176, 143, 44), BLACK),
        ),
        chip_on=((31, 77, 51), (126, 226, 168)), chip_off=((43, 52, 64), (159, 176, 196)),
        chip_theme=((26, 44, 64), (140, 196, 255)),
        time_on_card=(143, 162, 184), time_clear=(230, 237, 245),
    )


def pal_light():
    return dict(
        name="LIGHT", card=(238, 242, 246), card_edge=(201, 211, 222),
        arrow=(M.DEEP, WHT), sync=(M.PINK, M.PINK_TX), title=(M.GOLD, M.GOLD_TX),
        logo_tile=(255, 255, 255), logo=((241, 90, 36), (43, 169, 224)),
        live=(M.GREEN, M.GREEN_TX), sw=(M.GREEN, M.FG_SYM),
        head=(M.GOLD, M.GOLD_TX), sym=(M.SYM, M.FG_SYM),
        st=S(
            ((184, 198, 214), BLACK, None, BLACK),
            ((192, 57, 43), WHT, RED + (A50,), BLACK),
            ((30, 134, 224), WHT, BLUE + (A50,), BLACK),
            (YELLOW, BLACK, YELLOW, BLACK),
        ),
        chip_on=(M.GREEN, M.FG_SYM), chip_off=(M.GRAY, M.FG_SYM), chip_theme=(M.SYM, M.FG_SYM),
        time_on_card=(51, 71, 92), time_clear=(42, 59, 78),
    )


def pal_matrix():
    g, g2, g3 = (0, 230, 118), (0, 200, 83), (0, 154, 74)
    gl, lime = (51, 255, 122), (178, 255, 89)
    edge = (0, 200, 83, 255)
    return dict(
        name="MATRIX", card=(0, 0, 0), card_edge=(0, 200, 83), edge_all=edge,
        arrow=((0, 0, 0), gl), sync=(g2, (0, 0, 0)), title=((0, 0, 0), gl),
        logo_tile=(0, 0, 0), logo=(gl, g2),
        live=(g2, (0, 0, 0)), sw=(g2, (0, 0, 0)), head=(g, (0, 0, 0)), sym=((0, 0, 0), gl),
        st=S(
            ((0, 0, 0), gl, None, gl),
            (g, (0, 0, 0), g + (A50,), (0, 0, 0)),
            (g3, (0, 0, 0), g3 + (A50,), (0, 0, 0)),
            (lime, (0, 0, 0), lime, (0, 0, 0)),
        ),
        chip_on=(g, (0, 0, 0)), chip_off=((0, 59, 30), gl), chip_theme=((0, 0, 0), gl),
        time_on_card=gl, time_clear=(0, 40, 20),
    )


def pal_random():
    return dict(
        name="RANDOM", card=(20, 24, 31), card_edge=(43, 52, 64), random=True,
        arrow=((0, 0, 0), BLACK), sync=((0, 0, 0), BLACK), title=((0, 0, 0), BLACK),
        logo_tile=(255, 255, 255), logo=((241, 90, 36), (43, 169, 224)),
        live=((0, 0, 0), BLACK), sw=((0, 0, 0), BLACK), head=((0, 0, 0), BLACK), sym=((0, 0, 0), BLACK),
        st=None,
        chip_on=((0, 0, 0), BLACK), chip_off=((0, 0, 0), BLACK), chip_theme=((0, 0, 0), BLACK),
        time_on_card=(201, 212, 224), time_clear=(42, 59, 78),
    )


PALS = {"default": pal_default, "mono": pal_mono, "dark": pal_dark, "light": pal_light,
        "matrix": pal_matrix, "random": pal_random}

# bright colours for RANDOM; black or white text is chosen by contrast
RAND_COLS = [
    (226, 84, 154), (242, 201, 76), (46, 158, 68), (46, 123, 214), (242, 153, 74),
    (155, 81, 224), (39, 174, 155), (235, 87, 87), (86, 204, 242), (111, 207, 151),
    (187, 107, 217), (242, 242, 242), (31, 90, 168), (122, 46, 142), (22, 107, 74),
]


def rel_lum(c):
    def f(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def text_for(c):
    lum = rel_lum(c)
    return BLACK if (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) else WHT


def pick_random(rnd):
    c = rnd.choice(RAND_COLS)
    return c, text_for(c)


# ------------------------------------------------------------------ drawing
def logo(w, x, y, ww, hh, tile, c1, c2):
    w.rect(x, y, x + ww, y + hh, r=min(ww, hh) * 0.22, fill=tile)
    d = w.d
    lw = max(2, int(round(0.8 * Z)))
    x0, y0, wp, hp = x * Z, y * Z, ww * Z, hh * Z
    d.line([(x0 + wp * 0.25, y0 + hp * 0.55), (x0 + wp * 0.46, y0 + hp * 0.27),
            (x0 + wp * 0.56, y0 + hp * 0.47), (x0 + wp * 0.74, y0 + hp * 0.22)],
           fill=c1, width=lw, joint="curve")
    d.line([(x0 + wp * 0.20, y0 + hp * 0.82), (x0 + wp * 0.42, y0 + hp * 0.56),
            (x0 + wp * 0.54, y0 + hp * 0.78), (x0 + wp * 0.78, y0 + hp * 0.50)],
           fill=c2, width=max(2, lw - 1), joint="curve")


def state_style(pal, st, side, light_on, rnd):
    if pal.get("random"):
        c = rnd.choice(RAND_COLS)
        tx = text_for(c)
        if light_on:
            if st == "ARMED":
                return None, BLACK
            if st == "FIRED":
                return c + (A50,), tx
        return c, tx
    key = st if st in ("ARMED", "BEYOND") else st + "_" + side
    stl = pal["st"][key]
    f, tx = stl["c"] if light_on else stl["s"]
    return f, tx


def draw_widget(pal, light_on, layout="A", seed=5):
    """Full 270 x 320 dp page-1 widget on a transparent layer."""
    w = C.ClearWid()
    E = pal.get("edge_all")
    rnd = random.Random(seed * 1009 + 17)
    rnd_on = bool(pal.get("random"))

    def cell(x0, y0, x1, y1, text, sp, bg, fg):
        if rnd_on and bg is not None:
            bg, fg = pick_random(rnd)
        if bg is not None:
            w.rect(x0, y0, x1, y1, fill=bg, outline=E, width=1.0)
        if text:
            w.text((x0 + x1) / 2.0, (y0 + y1) / 2.0 - 0.15, text, sp, fg, True, "mm")

    if not light_on:
        w.rect(0, 0, M.WID_W, M.WID_H, r=10, fill=pal["card"], outline=pal["card_edge"], width=1)

    # ---- top bar (same weights as widget_dash.xml)
    x0, x1, t0, t1, gap = 5.0, 265.0, 5.0, 36.0, 2.0
    state_w = 46.0
    unit = ((x1 - x0) - state_w - 4 * gap) / (0.68 + 0.9 + 3.0 + 0.68)
    wp, ws, wt, wn = unit * 0.68, unit * 0.9, unit * 3.0, unit * 0.68
    x = x0
    cell(x, t0, x + wp, t1, "\u2039", 14, pal["arrow"][0], pal["arrow"][1])
    x += wp + gap
    cell(x, t0, x + ws, t1, "\u21bb SYNC", 7.8, pal["sync"][0], pal["sync"][1])
    x += ws + gap
    t_bg, t_tx = pal["title"]
    if rnd_on:
        t_bg, t_tx = pick_random(rnd)
    w.rect(x, t0, x + wt, t1, fill=t_bg, outline=E, width=1.0)
    pad = 2.0
    logo_w = (wt - 2 * pad) * 0.45 / 3.45
    logo_h = logo_w * 68.0 / 78.0
    logo(w, x + pad, (t0 + t1) / 2.0 - logo_h / 2.0, logo_w, logo_h,
         pal["logo_tile"], pal["logo"][0], pal["logo"][1])
    tx0, tx1 = x + pad + logo_w, x + wt - pad
    w.text((tx0 + tx1) / 2.0, (t0 + t1) / 2.0 - 0.2, "BTMM \u00b7 HIGH LOW", 9.2, t_tx, True, "mm")
    x += wt + gap
    cell(x, t0, x + wn, t1, "\u203a", 14, pal["arrow"][0], pal["arrow"][1])
    x += wn + gap
    cell(x, t0, x + state_w, t1, "LIVE", 8.5, pal["live"][0], pal["live"][1])

    # ---- switches (all ON so every state shows)
    cw = (260.0 - 4.0) / 3.0
    for i, (_k, lab, _on) in enumerate(M.LV):
        cx0 = x0 + i * (cw + 2.0)
        cell(cx0, 38.0, cx0 + cw, 55.0, lab + "  ON", 7.2, pal["sw"][0], pal["sw"][1])

    # ---- headers
    hy0, hy1 = 57.0, 74.0
    ry0 = 76.0
    ry1 = 286.5 if layout == "B" else 297.5
    unit = ((x1 - x0) - 6 * gap) / 7.25
    sym_w, st_w = unit * 1.25, unit
    hx = x0
    cell(hx, hy0, hx + sym_w, hy1, "SYMBOL", 6.5, pal["head"][0], pal["head"][1])
    hx += sym_w + gap
    grp_w = st_w * 2 + gap
    for _k, lab, _on in M.LV:
        cell(hx, hy0, hx + grp_w, hy1, lab, 6.5, pal["head"][0], pal["head"][1])
        hx += grp_w + gap

    # ---- pair rows
    row_gap = 2.0
    rh = (ry1 - ry0 - 12 * row_gap) / 12.0
    for i, (sym, _price, d) in enumerate(M.PAIRS):
        y = ry0 + i * (rh + row_gap)
        x = x0
        cell(x, y, x + sym_w, y + rh, sym, 7.6, pal["sym"][0], pal["sym"][1])
        x += sym_w + gap
        for key, _lab, _on in M.LV:
            hi, his, _hid, lo, los, _lod = d[key]
            for side, st in (("H", his), ("L", los)):
                fill, tx = state_style(pal, st, side, light_on, rnd)
                if fill is not None or E is not None:
                    w.rect(x, y, x + st_w, y + rh, fill=fill, outline=E, width=1.0)
                w.text(x + st_w / 2.0, (y + y + rh) / 2.0 - 0.15, st, 6.3, tx, True, "mm")
                x += st_w + gap

    draw_bottom(w, pal, light_on, layout, rnd)
    return w


def chip(w, x0, y0, x1, y1, text, pal, on_style, rnd=None):
    bg, fg = on_style
    E = pal.get("edge_all")
    if pal.get("random") and rnd is not None:
        bg, fg = pick_random(rnd)
    w.rect(x0, y0, x1, y1, fill=bg, outline=E, width=1.0)
    w.text((x0 + x1) / 2.0, (y0 + y1) / 2.0 - 0.12, text, 6.8, fg, True, "mm")


def draw_bottom(w, pal, light_on, layout, rnd):
    x0, x1 = 5.0, 265.0
    gap = 2.0
    lab1 = "CLEAR  ON" if light_on else "CLEAR  OFF"
    st1 = pal["chip_on"] if light_on else pal["chip_off"]
    lab2 = "THEME  " + pal["name"]
    st2 = pal["chip_theme"]
    time_tx = pal["time_clear"] if light_on else pal["time_on_card"]
    wc1 = w.tw(lab1, 6.8) + 8.0
    wc2 = w.tw(lab2, 6.8) + 8.0

    if layout == "A":
        y0, y1 = 300.0, 314.0
        chip(w, x0, y0, x0 + wc1, y1, lab1, pal, st1, rnd)
        chip(w, x1 - wc2, y0, x1, y1, lab2, pal, st2, rnd)
        cx = (x0 + wc1 + x1 - wc2) / 2.0
        w.text(cx, (y0 + y1) / 2.0 - 0.1, "Page 1/2 \u00b7 14:32", 7.2, time_tx, False, "mm")
    elif layout == "B":
        y0, y1 = 288.5, 301.5
        mid = (x0 + x1 - gap) / 2.0
        chip(w, x0, y0, mid, y1, lab1, pal, st1, rnd)
        chip(w, mid + gap, y0, x1, y1, lab2, pal, st2, rnd)
        w.text(135.0, 309.5, "Page 1/2 \u00b7 14:32 ET \u00b7 tap = /", 8.0, time_tx, False, "mm")
    else:  # C: footer text left, compact chips right
        y0, y1 = 300.0, 314.0
        w.text(x0 + 2.0, (y0 + y1) / 2.0 - 0.1, "Page 1/2 \u00b7 14:32 ET \u00b7 tap = /", 6.9, time_tx, False, "lm")
        chip(w, x1 - wc2, y0, x1, y1, lab2, pal, st2, rnd)
        chip(w, x1 - wc2 - gap - wc1, y0, x1 - wc2 - gap, y1, lab1, pal, st1, rnd)


# ------------------------------------------------------------------ sheets
def panel_image(layer, wp, wall_m):
    canvas = wp.convert("RGBA")
    canvas.alpha_composite(layer.img, (wall_m, wall_m))
    return canvas.convert("RGB")


def sheet_chips(out_dir):
    light = C.wallpaper(594 + 48, 704 + 48)
    wm = 24
    cols = [
        ("A", "LAYOUT A \u2014 2 chips + page/time in one row",
         "CLEAR ON left  \u00b7  Page 1/2 \u00b7 14:32 in the middle  \u00b7  THEME DEFAULT right  \u00b7  one 14 dp row",
         "The old footer line becomes one row: the CLEAR chip at the left end, the page and time text in the middle, "
         "the THEME chip at the right end. The table keeps almost the full height (rows 16.5 dp)."),
        ("B", "LAYOUT B \u2014 chip bar above the footer text",
         "two equal half-width chips  \u00b7  the old footer line stays below: Page 1/2 \u00b7 14:32 ET \u00b7 tap = /",
         "A full-width chip bar (CLEAR ON | THEME DEFAULT) sits above the normal footer line. You keep the time, the ET "
         "mark and the 'tap = /' hint, but the table loses about 21 dp (rows 15.5 dp)."),
        ("C", "LAYOUT C \u2014 footer text left, 2 compact chips right",
         "Page 1/2 \u00b7 14:32 ET \u00b7 tap = / on the left  \u00b7  CLEAR ON + THEME DEFAULT at the right end",
         "The old footer text stays as it is. The two small chips sit together at the right end of the same row. "
         "The table keeps almost the full height, like layout A."),
    ]
    layers = [draw_widget(pal_default(), True, code) for code in "ABC"]
    panels = [panel_image(l, light, wm) for l in layers]
    wp_w, wp_h = panels[0].size

    margin, gutter, top = 26, 22, 104
    col_w = wp_w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter
    cap_px, cap_lh = 15, 21
    cap_h = [len(M.swwrap(c[3], cap_px, col_w - 28)) * cap_lh for c in cols]
    col_h = 14 + 26 + 20 + 10 + wp_h + 12 + max(cap_h) + 16
    y_cols = top
    y_bottom = y_cols + col_h + 26

    notes = [
        "CLEAR chip: tap = see-through on/off. ON = Option C: ARMED clear, FIRED 50 % red/blue, BEYOND solid yellow, "
        "black text, dark card removed. OFF = regular default whole colour: solid cells on the dark card.",
        "In this picture all 3 layouts show CLEAR ON + DEFAULT theme (your Option C pick) so the chips and the "
        "see-through cells are visible. The saved default is CLEAR OFF (regular default whole colour).",
        "What CLEAR OFF means with the DEFAULT theme: the widget colours as they are today (ARMED deep blue, FIRED "
        "gold, BEYOND red, solid). Say if you want CLEAR OFF to be the solid version of the new colours instead "
        "(deep blue ARMED, solid red/blue FIRED, solid yellow BEYOND). The theme picture shows both.",
        "THEME chip: tap = next theme: DEFAULT \u2192 MONO \u2192 DARK \u2192 LIGHT \u2192 MATRIX \u2192 RANDOM \u2192 DEFAULT. "
        "All 2 Page Dashboard widgets share the theme; the chip shows the current theme name.",
        "CLEAR works in every theme: ON = state cells go clear / 50 % / solid BEYOND and the card is removed; "
        "OFF = solid whole colours. CLEAR chip is green when ON and grey when OFF; THEME chip is blue.",
        "Both settings are saved on the phone and stay until you tap again. Nothing is built yet: pick A, B or C "
        "for the bottom row, and check the theme picture.",
    ]
    n_px, n_lh = 14, 20
    notes_h = M.bullets_height(notes, n_px, W - 2 * margin - 40, n_lh, 8)
    panel_h = 20 + 24 + 14 + notes_h + 20
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)
    d.text((margin, 32), "High Low Alerts widget \u2014 Option C + 2 bottom chips (preview drawing)",
           font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62),
           "Option C fills: ARMED clear \u00b7 FIRED 50 % red/blue \u00b7 BEYOND solid yellow \u00b7 black text  \u00b7  "
           "new chips: CLEAR (see-through on/off) and THEME  \u00b7  pick the bottom row: A, B or C  \u00b7  not a phone screenshot",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    fC, fS, fB = M.sfont(19, True), M.sfont(13, False), M.sfont(cap_px, False)
    for i, (code, head, spec, body) in enumerate(cols):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + 14, y0 + 14), head, font=fC, fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 40), spec, font=fS, fill=(176, 190, 208), anchor="la")
        px0 = x0 + (col_w - wp_w) // 2
        py0 = y0 + 68
        C.rounded_paste(sheet, panels[i], px0, py0, 12, M.COL_BG)
        d.rounded_rectangle([px0, py0, px0 + wp_w - 1, py0 + wp_h - 1], radius=12, outline=M.COL_LINE, width=1)
        yy = py0 + wp_h + 12
        for line in M.swwrap(body, cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh

    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((x0 + 20, y0 + 20), "BOTTOM CHIPS \u2014 HOW THEY WORK", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, x0 + 20, y0 + 20 + 24 + 14, notes, n_px, (214, 226, 240), W - 2 * margin - 40, n_lh, 8)

    foot = ("Preview drawing only. Pick A, B or C for the bottom row, and say if CLEAR OFF should be today's colours or "
            "the solid version of the new colours. Nothing on the phone or server changes until you pick. Not financial advice.")
    d.text((margin, H - 34), foot, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_high_low_widget_chips.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


def sheet_themes(out_dir):
    wm = 18
    wp = C.wallpaper(594 + 2 * wm, 704 + 2 * wm)
    SC = 0.68

    tiles = [
        ("DEFAULT \u2014 CLEAR ON (your pick: Option C)",
         "ARMED clear, FIRED 50 % red/blue, BEYOND solid yellow, black text, no card. The wallpaper shows through.",
         "default", True),
        ("DEFAULT \u2014 CLEAR OFF (regular whole colour)",
         "Regular default as the widget is today: dark card, ARMED deep blue, FIRED gold, BEYOND red, solid cells.",
         "default", False),
        ("MONOCHROME \u2014 CLEAR OFF",
         "Greys only: ARMED light grey, FIRED HIGH white, FIRED LOW black, BEYOND mid grey; grey bars and symbols.",
         "mono", False),
        ("DARK \u2014 CLEAR OFF",
         "Near-black card and cells with light text; FIRED HIGH dark red, FIRED LOW dark blue, BEYOND dark yellow.",
         "dark", False),
        ("LIGHT \u2014 CLEAR OFF",
         "Light grey card with dark text; brand colours stay (gold headers, blue symbols, green switches); solid red/blue "
         "FIRED, yellow BEYOND.",
         "light", False),
        ("MATRIX \u2014 CLEAR OFF",
         "Black card with green lines; green cells with black text, black cells with green text (ARMED, symbols).",
         "matrix", False),
        ("COLOURFUL RANDOM \u2014 CLEAR OFF",
         "Every cell a random bright colour with black or white text. Fixed between redraws; THEME or SYNC gives a new mix.",
         "random", False),
    ]

    imgs = []
    for _t, _b, key, light_on in tiles:
        pal = PALS[key]()
        w = draw_widget(pal, light_on, "A", seed=5)
        full = panel_image(w, wp, wm)
        imgs.append(full.resize((int(round(full.width * SC)), int(round(full.height * SC))), Image.LANCZOS))
    iw, ih = imgs[0].size

    margin, gutter, top = 26, 16, 104
    tile_w = iw + 26
    pad = 13
    cap_px, cap_lh = 13, 18
    cap_h = [24 + len(M.swwrap(t[1], cap_px, tile_w - 24)) * cap_lh for t in tiles]
    tile_h = 12 + ih + 10 + max(cap_h) + 8

    W = 2 * margin + 4 * tile_w + 3 * gutter

    notes = [
        "THEME chip: tap = next theme in this order: DEFAULT \u2192 MONO \u2192 DARK \u2192 LIGHT \u2192 MATRIX \u2192 RANDOM \u2192 "
        "DEFAULT. The name on the chip shows the current theme.",
        "Theme = colours of the whole widget: top bar, switches, headers, symbols, state cells and the chips. It is saved "
        "on the phone; all 2 Page Dashboard widgets use the same theme.",
        "CLEAR chip (see-through) works with every theme: ON = no card, ARMED clear, FIRED 50 %, BEYOND solid; OFF = solid "
        "whole colours. The tiles show CLEAR OFF except tile 1, and the chips are drawn in layout A.",
        "Option C's black state text is for DEFAULT + CLEAR ON. Other themes pick black or white text for contrast (for "
        "example green text on the MATRIX black cells).",
        "DEFAULT + CLEAR OFF uses the widget's regular default colours today (ARMED deep blue, FIRED gold, BEYOND red). "
        "Tell me if you want CLEAR OFF to be the solid version of the new colours instead: deep blue ARMED, solid "
        "red/blue FIRED, solid yellow BEYOND.",
        "RANDOM: the state cells are random too, so read the word (ARMED / FIRED / BEYOND), not the colour. Colours stay "
        "fixed between 30 s redraws; tap THEME again or SYNC for a new mix. The logo stays the company logo in DEFAULT, "
        "DARK, LIGHT and RANDOM; grey in MONO; green in MATRIX.",
        "Nothing is built yet. Pick the bottom row (A, B or C in the other picture) and say if any theme needs a change.",
    ]
    n_px, n_lh = 14, 20
    row2_y = top + tile_h + 16
    y_bottom = row2_y + tile_h + 24
    notes_h = M.bullets_height(notes, n_px, W - 2 * margin - 40, n_lh, 8)
    panel_h = 20 + 24 + 14 + notes_h + 20
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)
    d.text((margin, 32), "High Low Alerts widget \u2014 THEME chip: 6 themes (preview drawing)",
           font=M.sfont(27, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 62),
           "Tap THEME to cycle: DEFAULT \u2192 MONO \u2192 DARK \u2192 LIGHT \u2192 MATRIX \u2192 RANDOM \u2192 DEFAULT  \u00b7  "
           "tiles show CLEAR OFF (whole colour) except tile 1  \u00b7  chips drawn in layout A  \u00b7  not a phone screenshot",
           font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")

    fT, fB = M.sfont(15, True), M.sfont(cap_px, False)
    for i, (title, body, _key, _lo) in enumerate(tiles):
        r, c = divmod(i, 4)
        x0 = margin + c * (tile_w + gutter)
        y0 = top if r == 0 else row2_y
        d.rounded_rectangle([x0, y0, x0 + tile_w, y0 + tile_h], radius=14, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + pad, y0 + 10), title, font=fT, fill=M.SHEET_GOLD, anchor="la")
        px0 = x0 + (tile_w - iw) // 2
        py0 = y0 + 12 + 22
        C.rounded_paste(sheet, imgs[i], px0, py0, 10, M.COL_BG)
        d.rounded_rectangle([px0, py0, px0 + iw - 1, py0 + ih - 1], radius=10, outline=M.COL_LINE, width=1)
        yy = py0 + ih + 10
        for line in M.swwrap(body, cap_px, tile_w - 24):
            d.text((x0 + 12, yy), line, font=fB, fill=(214, 226, 240), anchor="la")
            yy += cap_lh
    # 8th cell of the grid: small key
    x0 = margin + 3 * (tile_w + gutter)
    d.rounded_rectangle([x0, row2_y, x0 + tile_w, row2_y + tile_h], radius=14, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((x0 + pad, row2_y + 10), "THEME ORDER", font=fT, fill=M.SHEET_GOLD, anchor="la")
    ky = row2_y + 40
    for i, name in enumerate(THEME_ORDER):
        d.text((x0 + pad, ky), "%d" % (i + 1), font=M.sfont(13, True), fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + pad + 22, ky), name, font=M.sfont(14, True), fill=(214, 226, 240), anchor="la")
        ky += 26
    for line in M.swwrap("One tap on THEME moves to the next name. After RANDOM it goes back to DEFAULT.", 13,
                         tile_w - 24):
        d.text((x0 + pad, ky + 4), line, font=M.sfont(13, False), fill=M.SHEET_DIM, anchor="la")
        ky += 18

    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((x0 + 20, y0 + 20), "THEMES \u2014 HOW THEY WORK", font=M.sfont(19, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, x0 + 20, y0 + 20 + 24 + 14, notes, n_px, (214, 226, 240), W - 2 * margin - 40, n_lh, 8)

    foot = ("Preview drawing only. Nothing on the phone or server changes until you pick the bottom row (A, B or C) and "
            "confirm the themes. Not financial advice.")
    d.text((margin, H - 34), foot, font=M.sfont(15, False), fill=M.SHEET_DIM, anchor="lm")
    out = os.path.join(out_dir, "preview_high_low_widget_themes.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    sheet_chips(out_dir)
    sheet_themes(out_dir)


if __name__ == "__main__":
    main()
