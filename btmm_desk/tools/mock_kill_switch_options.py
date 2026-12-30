#!/usr/bin/env python3
"""Preview: OFF / ON kill-switch home screen widget - 3 look options.

User request (2026-12-25 ~19:00 UTC, TODO item 14): "a off button widget to
kill everything and then another button next to the off button to push
everything back on". Reference product: "Close All Positions Pro" (MQL5
utility; dark trade control panel with HALT EAs / RESUME EAs buttons), copy
of the screenshot in shots/ref_close_all_positions_pro.png.

This tool draws 3 looks for one home screen widget with two large buttons:
  A  dark control bar (4x1, 250x76 dp)   - like the reference panel
  B  white status card (4x2, 250x132 dp) - also lists what is on / off
  C  two big round buttons (2x2, 164x164 dp) - square pad
Each option is shown twice on a fake home screen: everything ON, and after
tapping OFF. Bottom: the draft list of what OFF stops, and open points.

Drawing only: no app, server, phone or data change; not a phone screenshot.
Writes shots/preview_kill_switch_widget_options.png. Not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

M.Z = 1.75  # px per dp for this sheet
Z = M.Z
CROP_W, CROP_H = 270.0, 224.0  # dp: fake home screen crop

# sheet colours (same family as the other BTMM preview sheets)
SHEET_BG, COL_BG, COL_LINE = M.SHEET_BG, M.COL_BG, M.COL_LINE
SHEET_TEXT, SHEET_DIM, SHEET_GOLD, BODY = M.SHEET_TEXT, M.SHEET_DIM, M.SHEET_GOLD, M.BODY

# widget colours
INK, GREY, WHITE, EDGE, BLUE = M.INK, M.GREY, M.WHITE, M.EDGE, M.BLUE
GOLD = (255, 226, 140)
CARD_DK = (15, 26, 45)
CARD_DK_EDGE = (62, 86, 126)
RED = (211, 50, 60)
RED_EDGE = (150, 30, 40)
GREEN = (28, 156, 86)
GREEN_EDGE = (16, 108, 58)
RED_DK = (128, 34, 44)       # current-state fill for OFF on the dark cards
RED_SOFT = (252, 230, 233)
RED_TX = (186, 38, 50)
GREEN_SOFT = (226, 245, 235)
GREEN_TX = (18, 122, 67)
PANEL_LT = (245, 248, 252)
PANEL_LT_EDGE = (221, 230, 241)
SHADOW = (4, 8, 16)
OFF_TIME = "09:41 ET"        # example time shown on the OFF cards


# ------------------------------------------------------------------ icons
def power_ic(w, cx, cy, s, col, lw=1.5):
    """Power symbol: open ring with a bar at the top."""
    w.d.arc(w._b(cx - s, cy - s * 0.96, cx + s, cy + s * 1.04), start=-60, end=240,
            fill=col, width=max(1, int(round(lw * Z))))
    w.line([(cx, cy - s * 1.0), (cx, cy + s * 0.08)], col, lw)


def check_ic(w, cx, cy, s, col, lw=1.6):
    w.line([(cx - s * 0.9, cy + s * 0.05), (cx - s * 0.2, cy + s * 0.72),
            (cx + s * 0.95, cy - s * 0.66)], col, lw)


# ------------------------------------------------------------------ small parts
def pill_w(w, label, sp, dot=False, pad=5.0):
    return w.tw(label, sp, True) + 2 * pad + (7.4 if dot else 4.0)


def stat_pill(w, x0, cy, label, sp, bg, fg, dot=None, h=13.0, pad=5.0):
    wd = pill_w(w, label, sp, dot is not None, pad)
    w.rrect(x0, cy - h / 2.0, x0 + wd, cy + h / 2.0, r=h / 2.0, fill=bg)
    tx = x0 + pad
    if dot is not None:
        w.circle(tx + 1.7, cy, 1.7, fill=dot)
        tx += 7.4
    w.text(tx, cy - 0.15, label, sp, fg, True, "lm")
    return wd


def big_btn(w, x0, y0, x1, y1, label, sub, fill, edge, active,
            lsp=14.5, ssp=6.4, r=11.0, ic_s=5.0):
    """Big rectangle button: bottom edge, optional white ring + check when it is the state now."""
    w.rrect(x0, y0 + 1.2, x1, y1 + 1.2, r=r, fill=edge)
    w.rrect(x0, y0, x1, y1, r=r, fill=fill)
    if active:
        w.rrect(x0 + 1.1, y0 + 1.1, x1 - 1.1, y1 - 1.1, r=r - 0.9, outline=WHITE, width=1.35)
    cx = (x0 + x1) / 2.0
    chk_w = ic_s * 1.55 if active else 0.0
    ic_d = ic_s * 2.15
    tw_lab = w.tw(label, lsp, True)
    cw = chk_w + ic_d + 2.4 + tw_lab
    tx = cx - cw / 2.0
    ly = y0 + (y1 - y0) * (0.38 if sub else 0.5)
    if active:
        check_ic(w, tx + ic_s * 0.68, ly + 0.2, ic_s * 0.62, WHITE, 1.8)
        tx += chk_w
    power_ic(w, tx + ic_d / 2.0, ly + 0.2, ic_s, WHITE, 1.75)
    tx += ic_d + 2.4
    w.text(tx, ly, label, lsp, WHITE, True, "lm")
    if sub:
        w.text(cx, y0 + (y1 - y0) * 0.745, sub, ssp, (245, 248, 255), False, "mm")


def round_btn(w, cx, cy, r, label, fill, edge, active, chk_tx, lsp=11.0, ic_s=7.2):
    """Big round power button for option C; white ring + small check badge when active."""
    w.circle(cx, cy + 1.3, r + 0.7, fill=edge)
    w.circle(cx, cy, r, fill=fill)
    if active:
        w.circle(cx, cy, r - 1.9, outline=WHITE, width=1.7)
    power_ic(w, cx, cy - r * 0.30, ic_s, WHITE, 2.2)
    w.text(cx, cy + r * 0.36, label, lsp, WHITE, True, "mm")
    if active:
        bx, by = cx + r * 0.76, cy - r * 0.76
        w.circle(bx, by, 6.4, fill=WHITE, outline=chk_tx, width=1.1)
        check_ic(w, bx, by + 0.1, 3.2, chk_tx, 1.9)


# ------------------------------------------------------------------ option A
def widget_A(state):
    """Dark control bar, 4x1 (250x76 dp): header pill + two big buttons."""
    on = state == "on"
    w = M.Wid(250.0, 76.0)
    w.rrect(0.6, 0.6, 249.4, 75.4, r=15, fill=CARD_DK, outline=CARD_DK_EDGE, width=1.1)
    power_ic(w, 14.5, 13.0, 3.9, GOLD, 1.35)
    w.text(22.5, 13.0, "BTMM \u00b7 KILL SWITCH", 8.0, GOLD, True, "lm")
    lab = "ON \u00b7 ALL ACTIVE" if on else "OFF \u00b7 ALL STOPPED"
    bg = (22, 66, 46) if on else (94, 28, 36)
    fg = (146, 238, 182) if on else (255, 180, 188)
    dot = (86, 216, 150) if on else (255, 112, 122)
    wd = pill_w(w, lab, 6.7, True)
    stat_pill(w, 241.0 - wd, 13.0, lab, 6.7, bg, fg, dot)
    # buttons: OFF left (red), ON right (green). White ring + check = the state now.
    big_btn(w, 8.0, 25.0, 122.5, 69.0, "OFF", ("all stopped" if not on else "stop alerts + AI"),
            (RED_DK if not on else RED), RED_EDGE, active=not on)
    big_btn(w, 127.5, 25.0, 242.0, 69.0, "ON", ("all on now" if on else "turn back on"),
            GREEN, GREEN_EDGE, active=on)
    return w


# ------------------------------------------------------------------ option B
def widget_B(state):
    """White status card, 4x2 (250x132 dp): badge, status rows, two buttons."""
    on = state == "on"
    w = M.Wid(250.0, 132.0)
    w.rrect(0.6, 0.6, 249.4, 131.4, r=16, fill=WHITE, outline=EDGE, width=1.1)
    # header
    w.rrect(8.5, 7.5, 22.5, 21.5, r=4.4, fill=BLUE)
    power_ic(w, 15.5, 14.6, 3.2, WHITE, 1.2)
    w.text(27.0, 14.5, "KILL SWITCH", 8.2, INK, True, "lm")
    lab = "ON" if on else "OFF"
    bgp = GREEN_SOFT if on else RED_SOFT
    fgp = GREEN_TX if on else RED_TX
    dotp = (34, 158, 90) if on else (212, 54, 66)
    wd = pill_w(w, lab, 7.4, True, pad=6.0)
    stat_pill(w, 241.5 - wd, 14.5, lab, 7.4, bgp, fgp, dotp, h=14.0, pad=6.0)
    # status block: round badge + title + line
    sc = GREEN if on else RED
    ssoft = GREEN_SOFT if on else RED_SOFT
    stx = GREEN_TX if on else RED_TX
    w.circle(27.0, 42.5, 14.6, fill=ssoft)
    w.circle(27.0, 42.5, 14.6, outline=sc, width=1.5)
    power_ic(w, 27.0, 42.8, 5.6, sc, 1.9)
    w.text(48.5, 37.0, "Everything ON" if on else "Everything OFF", 11.0, stx, True, "lm")
    w.text(48.5, 49.3, ("Alerts + Pattern scans running" if on else "OFF since " + OFF_TIME + " \u00b7 tap ON"),
           6.7, GREY, False, "lm")
    # status rows
    w.rrect(8.0, 62.0, 242.0, 90.0, r=8.0, fill=PANEL_LT, outline=PANEL_LT_EDGE, width=0.8)
    if on:
        rows = [("ALERTS", "3/3 ON", GREEN_TX), ("PATTERN AUTOS", "ON", GREEN_TX), ("LOCAL AI", "idle", GREY)]
    else:
        rows = [("ALERTS", "OFF", RED_TX), ("PATTERN AUTOS", "PAUSED", RED_TX), ("LOCAL AI", "stopped", RED_TX)]
    for i, (name, val, vcol) in enumerate(rows):
        x = 17.0 + i * 78.0
        w.text(x, 69.3, name, 5.7, GREY, True, "lm")
        w.text(x, 80.3, val, 7.4, vcol, True, "lm")
    for sx in (86.0, 164.0):
        w.line([(sx, 65.8), (sx, 86.2)], PANEL_LT_EDGE, 0.8)
    # buttons
    big_btn(w, 8.0, 96.0, 122.5, 126.0, "OFF", None, RED, RED_EDGE, active=not on,
            lsp=11.6, r=9.0, ic_s=4.3)
    big_btn(w, 127.5, 96.0, 242.0, 126.0, "ON", None, GREEN, GREEN_EDGE, active=on,
            lsp=11.6, r=9.0, ic_s=4.3)
    return w


# ------------------------------------------------------------------ option C
def widget_C(state):
    """Dark square pad, 2x2 (164x164 dp): two big round power buttons."""
    on = state == "on"
    w = M.Wid(164.0, 164.0)
    w.rrect(0.6, 0.6, 163.4, 163.4, r=18, fill=CARD_DK, outline=CARD_DK_EDGE, width=1.1)
    power_ic(w, 15.5, 15.0, 4.0, GOLD, 1.35)
    w.text(23.5, 15.0, "KILL SWITCH", 8.2, GOLD, True, "lm")
    lab = "ON" if on else "OFF"
    bg = (22, 66, 46) if on else (94, 28, 36)
    fg = (146, 238, 182) if on else (255, 180, 188)
    dot = (86, 216, 150) if on else (255, 112, 122)
    wd = pill_w(w, lab, 6.9, True)
    stat_pill(w, 154.0 - wd, 15.0, lab, 6.9, bg, fg, dot)
    round_btn(w, 47.0, 74.0, 30.5, "OFF", (RED_DK if not on else RED), RED_EDGE, active=not on, chk_tx=RED_EDGE)
    round_btn(w, 117.0, 74.0, 30.5, "ON", GREEN, GREEN_EDGE, active=on, chk_tx=GREEN_EDGE)
    if on:
        stat, sub = "Everything ON", "Alerts + scans running"
        scol, sdot = (140, 236, 180), (86, 216, 150)
    else:
        stat, sub = "Everything OFF", "since " + OFF_TIME + " \u00b7 tap ON to bring it back"
        scol, sdot = (255, 176, 184), (255, 112, 122)
    sw_ = w.tw(stat, 8.2, True)
    sx = 82.0 - (7.6 + sw_) / 2.0
    w.circle(sx + 2.0, 122.0, 2.0, fill=sdot)
    w.text(sx + 7.6, 121.8, stat, 8.2, scol, True, "lm")
    w.text(82.0, 136.5, sub, 6.5, (150, 166, 190), False, "mm")
    return w


# ------------------------------------------------------------------ fake home screen
def home_crop(wid, y0):
    """A fake phone home screen (270x224 dp crop) with the widget pasted at y0."""
    w = M.Wid(CROP_W, CROP_H)
    ww, hh = w.w, w.h
    base = Image.new("RGB", (ww, hh))
    px = base.load()
    for y in range(hh):
        ty = y / (hh - 1)
        r0 = int(22 + (10 - 22) * ty)
        g0 = int(31 + (15 - 31) * ty)
        b0 = int(60 + (30 - 60) * ty)
        for x in range(ww):
            tx = x / (ww - 1)
            d1 = ((tx - 0.15) ** 2 + (ty - 0.04) ** 2) ** 0.5
            d2 = ((tx - 0.9) ** 2 + (ty - 1.02) ** 2) ** 0.5
            g1 = max(0.0, 1.0 - d1 / 0.62) ** 2
            g2 = max(0.0, 1.0 - d2 / 0.72) ** 2
            rr = r0 + int(52 * g1 + 12 * g2)
            gg = g0 + int(30 * g1 + 34 * g2)
            bb = b0 + int(98 * g1 + 62 * g2)
            px[x, y] = (min(255, rr), min(255, gg), min(255, bb))
    mask = Image.new("L", (ww, hh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ww - 1, hh - 1], radius=round(14 * Z), fill=255)
    w.img.paste(base.convert("RGBA"), (0, 0), mask)
    w.rrect(0.6, 0.6, CROP_W - 0.6, CROP_H - 0.6, r=14, outline=(64, 86, 126), width=1.1)
    # status bar
    w.text(14.0, 11.5, "09:41", 6.4, (232, 238, 250), True, "lm")
    w.text(CROP_W - 36.0, 11.5, "5G", 5.8, (200, 210, 228), True, "rm")
    w.rrect(CROP_W - 31.0, 8.4, CROP_W - 14.0, 14.8, r=1.8, outline=(200, 210, 228), width=0.9)
    w.rrect(CROP_W - 29.6, 9.7, CROP_W - 19.5, 13.5, r=0.8, fill=(150, 226, 176))
    w.rrect(CROP_W - 13.4, 10.5, CROP_W - 12.0, 12.7, r=0.5, fill=(200, 210, 228))
    # dim app icons row (wallpaper context only, no real apps)
    icons = [(42.0, (44, 82, 150), "ring"), (104.0, (88, 66, 146), "bars"),
             (166.0, (128, 96, 52), "lines"), (228.0, (36, 104, 108), "play")]
    gcol = (204, 214, 234)
    for cx, col, gl in icons:
        w.rrect(cx - 11.0, 22.0, cx + 11.0, 44.0, r=6.0, fill=col)
        if gl == "ring":
            w.circle(cx, 33.0, 4.2, outline=gcol, width=1.2)
            w.line([(cx, 33.0), (cx + 2.6, 30.5)], gcol, 1.2)
        elif gl == "bars":
            for i, hgt in enumerate((5.0, 8.4, 6.2)):
                bx = cx - 4.8 + i * 4.0
                w.rrect(bx, 33.0 - hgt / 2.0 + 0.4, bx + 2.4, 33.0 + hgt / 2.0 + 0.4, r=0.7, fill=gcol)
        elif gl == "lines":
            w.rrect(cx - 6.4, 27.6, cx + 6.4, 38.4, r=2.6, outline=gcol, width=1.1)
            w.line([(cx - 3.6, 31.6), (cx + 3.6, 31.6)], gcol, 1.0)
            w.line([(cx - 3.6, 34.6), (cx + 1.4, 34.6)], gcol, 1.0)
        else:
            w.d.polygon([(round((cx - 2.8) * Z), round(28.4 * Z)), (round((cx + 4.2) * Z), round(33.0 * Z)),
                         (round((cx - 2.8) * Z), round(37.6 * Z))], fill=gcol)
    # shadow then the widget
    wwd, whd = wid.w / Z, wid.h / Z
    wx = (CROP_W - wwd) / 2.0
    w.rrect(wx + 0.6, y0 + 1.6, wx + wwd + 0.6, y0 + whd + 1.6, r=15, fill=SHADOW)
    w.img.alpha_composite(wid.img, (int(round(wx * Z)), int(round(y0 * Z))))
    # page dots
    for i, cx in enumerate((125.0, 135.0, 145.0)):
        w.circle(cx, CROP_H - 6.0, 1.5 if i == 1 else 1.2,
                 fill=(236, 240, 250) if i == 1 else (120, 134, 160))
    return w


# ------------------------------------------------------------------ sheet text
CAPS = [
    dict(code="A", title="OPTION A \u2014 dark control bar (4\u00d71)",
         meta="250\u00d776 dp \u00b7 dark panel \u00b7 4\u00d71 home screen cells \u00b7 preview drawing",
         body="A dark strip like your reference panel. Two big buttons side by side: OFF red, ON green. "
              "The top pill says what is on now.",
         l1="EVERYTHING ON",
         c1="ON: the top pill is green and says ALL ACTIVE. The ON button has the white ring and \u2713 (it is the state now).",
         l2="AFTER YOU TAP OFF \u2014 EVERYTHING OFF",
         c2="OFF: the top pill turns red and says ALL STOPPED. OFF gets the white ring and \u2713; the ON button stays bright to bring it all back."),
    dict(code="B", title="OPTION B \u2014 white status card (4\u00d72)",
         meta="250\u00d7132 dp \u00b7 white card \u00b7 4\u00d72 home screen cells \u00b7 preview drawing",
         body="A taller white card in the same look as your other widgets. It also lists what is on and what is off: "
              "alerts, Pattern auto scans, local AI.",
         l1="EVERYTHING ON",
         c1="ON: green badge, 'Everything ON', rows show ALERTS 3/3 ON, PATTERN AUTOS ON, LOCAL AI idle.",
         l2="AFTER YOU TAP OFF \u2014 EVERYTHING OFF",
         c2="OFF: red badge, 'Everything OFF \u00b7 since 09:41 ET', rows show ALERTS OFF, PATTERN AUTOS PAUSED, LOCAL AI stopped."),
    dict(code="C", title="OPTION C \u2014 two big round buttons (2\u00d72)",
         meta="164\u00d7164 dp \u00b7 dark square pad \u00b7 2\u00d72 home screen cells \u00b7 preview drawing",
         body="A square pad: two big round power buttons side by side. ON green, OFF red. "
              "The current state has a white ring and a \u2713 badge.",
         l1="EVERYTHING ON",
         c1="ON: the ON circle has the ring and badge; the status line says 'Everything ON \u00b7 Alerts + scans running'.",
         l2="AFTER YOU TAP OFF \u2014 EVERYTHING OFF",
         c2="OFF: the OFF circle has the ring and badge; the status line says 'Everything OFF \u00b7 since 09:41 ET \u00b7 tap ON to bring it back'."),
]

RULES = [
    "Phone alerts: all 3 alert switches go OFF (last week, last month, Asia 15m). New alerts are still saved, but "
    "the phone stays quiet. The 2-minute check keeps running.",
    "Pattern Agent: automatic scans pause, and slow local auto turns off. Pairs, time frames, side and the local "
    "filter stay saved.",
    "Local AI: a local job that is running now stops (llama-server is stopped).",
    "Nothing is deleted: widgets, pairs, scans, trades, journal and settings stay as they are.",
    "One shared state: a tap goes to the phone server (loopback, like the other widget buttons). Every copy of the "
    "widget and the web pages show the same state; widgets refresh about every 30 s.",
    "OFF cannot trade: BTMMHACK places no orders (the E8 API is read-only here), so OFF cannot close or open "
    "trades. It stops this app's alerts and AI work only.",
    "ON = push everything back on: the draft puts back what was on before OFF; turning all on is your pick below.",
]

OPEN = [
    "Pick the look: A, B or C, or mix (for example A's dark bar with B's status rows).",
    "ON: put back what was on before OFF (suggested: if the Asia alert was off before, it stays off), or turn "
    "everything on?",
    "OFF confirm: one tap turns OFF at once, or the widget asks for a second tap on OFF within 5 s (suggested: two "
    "taps, so an accidental touch does not stop your alerts)?",
    "Is the OFF list right? Add or remove: phone alerts, Pattern auto scans, slow local auto, a running local job. "
    "Also pause the AI Desk 2-minute line and the weekly coach review while OFF (suggested: yes)?",
    "Manual taps while OFF: ANALYZE, ASK and 'Scan enabled now' still work (suggested: yes, only your own tap), or "
    "block them too?",
    "Where: home screen widget only (suggested), or also a button in the app and on the pages?",
]

FLOW = [
    ("TAP OFF", (150, 36, 46), " on the widget"),
    ("PHONE SERVER", (34, 82, 150), " saves one state: OFF"),
    ("ALL COPIES", (30, 110, 70), " widgets + pages show OFF"),
]

BAND_TEXT = ("OFF stops the work BTMMHACK does by itself: phone alerts, Pattern Agent auto scans, slow local auto and "
             "a running local AI job. ON puts it back on. BTMMHACK places no orders (the E8 API is read-only), so OFF "
             "cannot close or open trades. It does not delete widgets, pairs, scans, trades or settings. Examples use "
             "your phone today: alerts 3/3 on, Pattern pairs NSDQ + BTCUSD, slow local auto off.")

FOOT = ("Preview drawing only. Pick A, B or C (or mix) and answer the open points. Nothing on the phone or server "
        "changes until you pick. Not financial advice.")


def arrow(d, x0, x1, cy, col):
    d.line([(x0, cy), (x1, cy)], col, 2)
    d.polygon([(x1, cy), (x1 - 9, cy - 5), (x1 - 9, cy + 5)], fill=col)


def flow_box(d, x, y, chip, chip_bg, text):
    f_chip, f_txt = M.sfont(12, True), M.sfont(13, False)
    cw = f_chip.getlength(chip) + 18
    tw = f_txt.getlength(text)
    wd = 10 + cw + 6 + tw + 14
    d.rounded_rectangle([x, y, x + wd, y + 42], radius=10, fill=(22, 34, 56), outline=COL_LINE, width=2)
    d.rounded_rectangle([x + 10, y + 11, x + 10 + cw, y + 31], radius=6, fill=chip_bg)
    d.text((x + 10 + cw / 2.0, y + 21), chip, font=f_chip, fill=WHITE, anchor="mm")
    d.text((x + 10 + cw + 6, y + 21), text, font=f_txt, fill=BODY, anchor="lm")
    return x + wd


def state_lbl(d, x, y, text, col):
    d.ellipse([x, y + 5, x + 9, y + 14], fill=col)
    d.text((x + 16, y), text, font=M.sfont(12, True), fill=col, anchor="la")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    crops = [
        (home_crop(widget_A("on"), 90.0), home_crop(widget_A("off"), 90.0)),
        (home_crop(widget_B("on"), 62.0), home_crop(widget_B("off"), 62.0)),
        (home_crop(widget_C("on"), 46.0), home_crop(widget_C("off"), 46.0)),
    ]
    crop_w, crop_h = crops[0][0].w, crops[0][0].h
    caption_green = (116, 228, 164)
    caption_red = (255, 154, 164)

    margin, gutter = 26, 22
    col_w = crop_w + 30
    W = 2 * margin + 3 * col_w + 2 * gutter
    cap_px, cap_lh = 14, 19
    lbl_h = 19

    def measure_col(c):
        n_body = len(M.swwrap(c["body"], cap_px, col_w - 28))
        n1 = len(M.swwrap(c["c1"], cap_px, col_w - 28))
        n2 = len(M.swwrap(c["c2"], cap_px, col_w - 28))
        return 62 + n_body * cap_lh + 10 + lbl_h + crop_h + 6 + n1 * cap_lh + 14 + lbl_h + crop_h + 6 + n2 * cap_lh + 16

    col_h = max(measure_col(c) for c in CAPS)
    y_band, h_band = 96, 158
    y_cols = y_band + h_band + 24
    y_bottom = y_cols + col_h + 26

    pad = 20
    left_w = 990
    right_w = (W - 2 * margin) - left_w - 20
    rules_px, rules_lh = 14, 20
    left_h = pad + 24 + 16 + M.bullets_height(RULES, rules_px, left_w - 2 * pad, rules_lh, 8) + pad - 4
    right_h = pad + 24 + 16 + M.bullets_height(OPEN, rules_px, right_w - 2 * pad, rules_lh, 8) + pad - 4
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), SHEET_BG)
    d = ImageDraw.Draw(sheet)

    d.text((margin, 32), "OFF / ON kill-switch widget \u2014 3 look options (preview drawing)",
           font=M.sfont(27, True), fill=SHEET_TEXT, anchor="lm")
    d.text((margin, 62), "Two buttons on your home screen: OFF stops alerts + AI work \u00b7 ON puts it back on \u00b7 "
                         "fake home screen crops 270\u00d7224 dp \u00b7 design only until you pick",
           font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    # ---- band: one widget, two buttons + what OFF can and cannot do
    d.rounded_rectangle([margin, y_band, W - margin, y_band + h_band], radius=16, fill=COL_BG,
                        outline=COL_LINE, width=2)
    bx = margin + 16
    d.text((bx, y_band + 16), "ONE WIDGET, TWO BUTTONS \u2014 HOW A TAP TRAVELS", font=M.sfont(16, True),
           fill=SHEET_GOLD, anchor="la")
    fx, fy = bx, y_band + 46
    for i, (chip, chip_bg, text) in enumerate(FLOW):
        ex = flow_box(d, fx, fy, chip, chip_bg, text)
        if i < len(FLOW) - 1:
            arrow(d, ex + 8, ex + 34, fy + 21, (196, 172, 108))
        fx = ex + 42
    d.text((bx, y_band + 108), "Tap ON: the same road back. One state is shared by every copy of the widget and by "
                               "both buttons.", font=M.sfont(13, False), fill=SHEET_DIM, anchor="la")

    rx = margin + 16 + 880 + 26
    rw = W - margin - 16 - rx
    d.text((rx, y_band + 16), "WHAT OFF DOES \u2014 AND WHAT IT CANNOT DO", font=M.sfont(16, True),
           fill=SHEET_GOLD, anchor="la")
    yy = y_band + 46
    for line in M.swwrap(BAND_TEXT, 14, rw):
        d.text((rx, yy), line, font=M.sfont(14, False), fill=BODY, anchor="la")
        yy += 20

    # ---- 3 option columns
    fC, fL, fB = M.sfont(20, True), M.sfont(12, True), M.sfont(cap_px, False)
    for i, c in enumerate(CAPS):
        x0 = margin + i * (col_w + gutter)
        y0 = y_cols
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
        d.text((x0 + 14, y0 + 14), c["title"], font=fC, fill=SHEET_GOLD, anchor="la")
        d.text((x0 + 14, y0 + 42), c["meta"], font=fL, fill=SHEET_DIM, anchor="la")
        yy = y0 + 62
        for line in M.swwrap(c["body"], cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=BODY, anchor="la")
            yy += cap_lh
        yy += 10
        px0 = x0 + (col_w - crop_w) // 2
        img1, img2 = crops[i]
        state_lbl(d, x0 + 14, yy, c["l1"], caption_green)
        yy += lbl_h
        sheet.paste(img1.img, (px0, yy), img1.img)
        yy += crop_h + 6
        for line in M.swwrap(c["c1"], cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=BODY, anchor="la")
            yy += cap_lh
        yy += 14
        state_lbl(d, x0 + 14, yy, c["l2"], caption_red)
        yy += lbl_h
        sheet.paste(img2.img, (px0, yy), img2.img)
        yy += crop_h + 6
        for line in M.swwrap(c["c2"], cap_px, col_w - 28):
            d.text((x0 + 14, yy), line, font=fB, fill=BODY, anchor="la")
            yy += cap_lh

    # ---- bottom left: what OFF stops (draft)
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "OFF = WHAT STOPS (DRAFT)", font=M.sfont(19, True), fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 16, RULES, rules_px, BODY, left_w - 2 * pad, rules_lh, 8)

    # ---- bottom right: open points
    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=M.sfont(19, True), fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 16, OPEN, rules_px, BODY, right_w - 2 * pad, rules_lh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_kill_switch_widget_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
