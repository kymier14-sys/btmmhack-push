#!/usr/bin/env python3
"""Preview: AI Desk overlay TRADE panel, compact floating style (rev 2).

Design preview only, drawn from docs/superpowers/specs/2026-12-27-ai-desk-trade-panel-design.md.
Style pick (2026-12-27): compact and minimized, like the Trade Manager 4 Pro order
window: opaque mini controls with transparent gaps, no outer card, no dim behind
the ticket. 176 dp wide pod, about 127 dp tall at rest.

Five crops of a 250 x 410 dp screen:
  1  AI Desk category menu with the third row TRADE
  2  compact ticket on a chart (no dim, no card)
  3  order details pod + keypad (only while editing)
  4  compact confirm sheet
  5  compact result sheet

Example data only (not live). No app, server, phone or order change.
Writes shots/preview_trade_panel_overlay.png. Not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

M.Z = 1.6
Z = 1.6
CROP_W, CROP_H = 250.0, 410.0

WHITE = M.WHITE
NAVY = (17, 30, 52)
NAVY_2 = (27, 44, 74)
NAVY_3 = (13, 24, 43)
NAVY_LINE = (40, 64, 104)
TX = (232, 239, 248)
DIM = (138, 160, 189)
DIM2 = (104, 126, 156)
PURPLE = (98, 82, 232)
PURPLE_LT = (168, 158, 255)
GREEN = (32, 154, 92)
GREEN_TX = (116, 232, 174)
GREEN_BG = (20, 62, 46)
GREEN_EDGE = (36, 112, 80)
ROSE = (198, 62, 96)
ROSE_TX = (255, 172, 192)
ROSE_BG = (72, 24, 40)
ROSE_EDGE = (128, 48, 74)
AMBER_TX = (242, 194, 104)
AMBER_BG = (56, 44, 24)
AMBER_EDGE = (116, 88, 34)
BLUE = (48, 122, 212)
BLUE_EDGE = (86, 158, 236)


def backdrop(w, dim=False):
    """Example chart screen behind the overlay. No dim for the trade panels."""
    f = 0.5 if dim else 1.0
    c = lambda col: tuple(int(round(v * f)) for v in col)
    w.rrect(0, 0, CROP_W, CROP_H, r=12, fill=c((13, 25, 44)), outline=c((36, 58, 92)), width=1.0)
    w.rrect(8, 7, 112, 19, r=4, fill=c((20, 36, 62)))
    w.rrect(13, 10, 52, 15, r=2, fill=c((54, 82, 120)))
    w.rrect(58, 10, 84, 15, r=2, fill=c((40, 64, 98)))
    for gy in range(36, 400, 22):
        w.line([(6, gy), (244, gy)], c((20, 36, 60)), 0.5)
    for gx in range(30, 244, 44):
        w.line([(gx, 24), (gx, 396)], c((18, 32, 54)), 0.5)
    path = [250, 242, 248, 232, 222, 228, 214, 218, 200, 190, 198, 182, 172, 178, 162, 150, 156, 142,
            148, 132, 138, 124, 130, 118, 126, 112, 120, 108]
    for i in range(len(path) - 1):
        o, c2 = path[i], path[i + 1]
        x = 14 + i * 8.1
        up = c2 < o
        cc = c((34, 96, 142)) if up else c((132, 58, 76))
        w.line([(x, min(o, c2) - 9), (x, max(o, c2) + 9)], cc, 0.9)
        w.rrect(x - 2.4, min(o, c2), x + 2.4, max(o, c2), r=0.7, fill=cc)
    w.rrect(8, 398, 70, 402, r=2, fill=c((28, 46, 74)))


def float_pill(w, x0, y0, sc=1.0):
    wd, ht = 32.0 * sc, 56.0 * sc
    w.rrect(x0 - 2.0, y0 - 2.0, x0 + wd + 2.0, y0 + ht + 2.0, r=17 * sc, fill=(44, 40, 92))
    w.grad_rect(x0, y0, x0 + wd, y0 + ht, r=16 * sc)
    cx = x0 + wd / 2.0
    w.spark(cx, y0 + 15.0 * sc, 5.6 * sc, fill=WHITE)
    w.text(cx, y0 + 30.0 * sc, "BTMM", 5.4 * sc, WHITE, True, "mm")
    w.text(cx, y0 + 38.5 * sc, "Desk", 5.2 * sc, (238, 240, 255), False, "mm")
    w.circle(cx, y0 + 48.0 * sc, 1.5 * sc, fill=(88, 214, 150))


def chevron(w, cx, cy, s, col, right=True, lw=1.2):
    d = -1.0 if right else 1.0
    w.line([(cx - d * s * 0.45, cy - s), (cx + d * s * 0.45, cy), (cx - d * s * 0.45, cy + s)], col, lw)


def ch(w, cx, cy, s, col, up=True, lw=1.3):
    d = -1.0 if up else 1.0
    w.line([(cx - s, cy - d * s * 0.45), (cx, cy + d * s * 0.45), (cx + s, cy - d * s * 0.45)], col, lw)


def chip(w, x0, y0, x1, y1, text, bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=5.0, bold=True, r=6.0):
    w.rrect(x0, y0, x1, y1, r=r, fill=bg, outline=edge, width=0.8 if edge else 0)
    w.text((x0 + x1) / 2.0, (y0 + y1) / 2.0 - 0.2, text, sp, fg, bold, "mm")


def label_chip(w, x0, y0, x1, y1, text, sp=4.3):
    chip(w, x0, y0, x1, y1, text, bg=NAVY_2, fg=DIM, edge=NAVY_LINE, sp=sp, bold=True)


def value_field(w, x0, y0, x1, y1, value, focus=False, placeholder=False, sp=6.2):
    w.rrect(x0, y0, x1, y1, r=6, fill=NAVY_3, outline=PURPLE if focus else (48, 74, 116),
            width=1.6 if focus else 0.8)
    cy = (y0 + y1) / 2.0
    col = DIM2 if placeholder else (240, 245, 252)
    w.text(x0 + 6.0, cy - 0.2, value, sp, col, True, "lm")
    if focus:
        w.line([(x1 - 6.0, y0 + 5), (x1 - 6.0, y1 - 5)], PURPLE_LT, 1.1)


def clear_chip(w, x0, y0, x1, y1, on=True):
    chip(w, x0, y0, x1, y1, "\u00d7", bg=NAVY_2, fg=TX if on else DIM2, edge=NAVY_LINE, sp=6.6, r=6.0)


def divider(w, x0, x1, y):
    w.line([(x0, y), (x1, y)], (40, 64, 104), 0.7)


def trade_icon(w, cx, cy, s=4.6, col=WHITE, lw=1.25):
    ax = cx - s * 0.55
    bx = cx + s * 0.55
    w.line([(ax, cy + s * 0.95), (ax, cy - s * 0.95)], col, lw)
    w.line([(ax - s * 0.5, cy - s * 0.35), (ax, cy - s * 0.95), (ax + s * 0.5, cy - s * 0.35)], col, lw)
    w.line([(bx, cy - s * 0.95), (bx, cy + s * 0.95)], col, lw)
    w.line([(bx - s * 0.5, cy + s * 0.35), (bx, cy + s * 0.95), (bx + s * 0.5, cy + s * 0.35)], col, lw)


def grid_icon(w, cx, cy, col=WHITE):
    for dx, dy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        qx, qy = cx + dx * 2.6 - 1.9, cy + dy * 2.6 - 1.9
        w.rrect(qx, qy, qx + 3.8, qy + 3.8, r=0.8, fill=col)


# ------------------------------------------------------------------ 1 menu
def panel_menu():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=True)
    float_pill(w, 212, 150)
    x0, y0, x1 = 8.0, 116.0, 208.0
    w.rrect(x0, y0, x1, y0 + 226, r=15, fill=NAVY, outline=NAVY_LINE, width=1.0)
    w.rrect((x0 + x1) / 2.0 - 14, y0 + 9, (x0 + x1) / 2.0 + 14, y0 + 12, r=1.5, fill=(86, 108, 142))
    w.rrect(x1 - 32, y0 + 6, x1 - 10, y0 + 26, r=8, fill=(42, 63, 102), outline=(60, 86, 132), width=1.0)
    w.text(x1 - 21, y0 + 15.2, "\u00d7", 8.5, WHITE, True, "mm")
    rows = [("AI DESK", "ask \u00b7 tiles", 0), ("DASHBOARDS", "7 pages", 1), ("TRADE", "market order \u00b7 SIM", 2)]
    ry = y0 + 34
    for title, sub, kind in rows:
        rx0, rx1 = x0 + 6, x1 - 6
        w.rrect(rx0, ry, rx1, ry + 56, r=12, fill=NAVY_2, outline=NAVY_LINE, width=0.9)
        tx, ty = rx0 + 6, ry + 9
        if kind == 0:
            w.grad_rect(tx, ty, tx + 38, ty + 38, r=10)
            w.spark(tx + 19, ty + 19, 7.5, fill=WHITE)
        else:
            w.rrect(tx, ty, tx + 38, ty + 38, r=10, fill=PURPLE)
            if kind == 1:
                grid_icon(w, tx + 19, ty + 19)
            else:
                trade_icon(w, tx + 19, ty + 19, s=6.6)
        w.text(tx + 47, ry + 21, title, 7.0, (230, 237, 246), True, "lm")
        w.text(tx + 47, ry + 36, sub, 5.2, DIM, False, "lm")
        chevron(w, rx1 - 11, ry + 28, 2.2, (230, 237, 246), True, 1.3)
        ry += 60
    return w


# ------------------------------------------------------------------ pod parts
def pod_header(w, y, state="on"):
    x0, x1 = 10.0, 186.0
    w.rrect(x0, y, x0 + 76, y + 22, r=25, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    w.text(x0 + 8, y + 10.8, "BTCUSD", 5.8, TX, True, "lm")
    ch(w, x0 + 66, y + 10.4, 2.0, DIM, up=False, lw=1.2)
    w.rrect(x0 + 79, y, x0 + 111, y + 22, r=25, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    w.circle(x0 + 87, y + 11, 1.7, fill=(88, 214, 150))
    w.text(x0 + 92, y + 10.8, "SIM", 4.6, DIM, True, "lm")
    if state == "on":
        bg, edge, fg, txt = GREEN_BG, GREEN_EDGE, GREEN_TX, "ON"
    elif state == "kill":
        bg, edge, fg, txt = ROSE_BG, ROSE_EDGE, ROSE_TX, "KILL"
    else:
        bg, edge, fg, txt = AMBER_BG, AMBER_EDGE, AMBER_TX, "OFF"
    w.rrect(x1 - 57, y, x1 - 23, y + 22, r=25, fill=bg, outline=edge, width=0.8)
    w.text(x1 - 40, y + 10.8, txt, 5.0, fg, True, "mm")
    w.rrect(x1 - 20, y, x1, y + 22, r=6, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    w.text(x1 - 10, y + 10.2, "\u00d7", 7.4, TX, True, "mm")


def quote_block(w, x0, y, label, value):
    w.rrect(x0, y, x0 + 56, y + 25, r=6, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    w.text(x0 + 5, y + 7.4, label, 4.2, DIM2, True, "lm")
    w.text(x0 + 5, y + 17.2, value, 6.2, TX, True, "lm")


def action_button(w, x0, y, label, color):
    w.rrect(x0, y, x0 + 56, y + 29, r=7, fill=color, outline=tuple(min(255, v + 26) for v in color), width=0.7)
    w.text(x0 + 28, y + 14.2, label, 7.4, WHITE, True, "mm")


def draw_board(w, y):
    quote_block(w, 10, y, "BID", "49,946.82")
    quote_block(w, 130, y, "ASK", "49,951.20")
    action_button(w, 10, y + 27, "SELL", ROSE)
    action_button(w, 130, y + 27, "BUY", GREEN)
    w.rrect(69, y, 127, y + 56, r=8, fill=BLUE, outline=BLUE_EDGE, width=0.9)
    w.text(98, y + 21, "4.38", 8.4, WHITE, True, "mm")
    w.text(98, y + 35.5, "SPREAD", 4.5, (222, 236, 255), True, "mm")
    w.text(98, y + 45.5, "pips", 4.0, (190, 214, 246), False, "mm")


def draw_chips(w, y, lots="0.10", sl="OFF", tp="OFF"):
    chip(w, 10, y, 71, y + 22, "LOTS " + lots, bg=NAVY_2, fg=TX, sp=4.7)
    sl_set = sl != "OFF"
    tp_set = tp != "OFF"
    chip(w, 74, y, 116, y + 22, "SL " + sl, bg=NAVY_2, fg=TX if sl_set else AMBER_TX, sp=4.5)
    chip(w, 119, y, 161, y + 22, "TP " + tp, bg=NAVY_2, fg=TX if tp_set else AMBER_TX, sp=4.5)
    w.rrect(164, y, 186, y + 22, r=6, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    ch(w, 175, y + 10.6, 2.2, TX, up=False, lw=1.3)


def draw_footer(w, y):
    w.text(11, y, "SIM-MXVC10Y1F1FC \u00b7 OPEN \u00b7 17:12 ET", 4.4, DIM, False, "lm")
    w.text(11, y + 10, "Room 4.00% \u00b7 Not financial advice.", 4.4, DIM2, False, "lm")


def draw_pod(w, y0, state="on", lots="0.10", sl="OFF", tp="OFF"):
    pod_header(w, y0, state)
    draw_board(w, y0 + 25)
    draw_chips(w, y0 + 84, lots, sl, tp)
    draw_footer(w, y0 + 113)
    return y0 + 127


# ------------------------------------------------------------------ 2 ticket
def panel_pod():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=False)
    float_pill(w, 212, 140)
    # small callout: no card behind, no dim
    draw_pod(w, 112, state="on")
    w.text(11, 254, "176 \u00d7 127 dp \u00b7 opaque controls, transparent gaps", 4.2, (120, 146, 178), False, "lm")
    return w


# ------------------------------------------------------------------ 3 order details + keypad
def panel_order():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=False)
    float_pill(w, 212, 286)
    # order details pod
    chip(w, 10, 8, 58, 28, "ORDER", bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=4.8)
    w.rrect(134, 8, 186, 28, r=6, fill=NAVY_2, outline=NAVY_LINE, width=0.8)
    w.text(153, 17.8, "HIDE", 4.6, DIM, True, "lm")
    ch(w, 176, 18.4, 2.0, DIM, up=True, lw=1.2)
    # lots row
    label_chip(w, 10, 31, 56, 55, "LOTS")
    chip(w, 59, 31, 85, 55, "\u2212", bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=7.0)
    value_field(w, 88, 31, 156, 55, "0.10", sp=6.8)
    chip(w, 159, 31, 185, 55, "+", bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=7.0)
    # take profit row (focused)
    label_chip(w, 10, 58, 56, 82, "TAKE PROFIT", sp=4.0)
    value_field(w, 59, 58, 157, 82, "50951.2", focus=True, sp=6.0)
    clear_chip(w, 160, 58, 186, 82)
    # stop loss row
    label_chip(w, 10, 85, 56, 109, "STOP LOSS", sp=4.1)
    value_field(w, 59, 85, 157, 109, "49451.20", sp=6.0)
    clear_chip(w, 160, 85, 186, 109)
    w.text(98, 115.2, "Stop 500 pips \u00b7 Target 1000 pips \u00b7 R:R 1:2", 4.3, PURPLE_LT, True, "mm")
    # keypad
    keys = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], [".", "0", "DEL"]]
    for r, row in enumerate(keys):
        ky = 126 + r * 27
        for c, key in enumerate(row):
            kx = 10 + c * 60
            chip(w, kx, ky, kx + 56, ky + 24, key, bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=6.6 if key != "DEL" else 4.8)
    chip(w, 10, 235, 186, 259, "DONE", bg=PURPLE, fg=WHITE, edge=PURPLE, sp=6.0)
    # compact ticket below (same place, buttons do not move)
    draw_pod(w, 268, state="on", lots="0.10", sl="49451.20", tp="50951.2")
    return w


# ------------------------------------------------------------------ 4 confirm
CONFIRM_ROWS = [
    ("Account", "SIM-MXVC10Y1F1FC (demo)", True),
    ("Type", "Market \u00b7 price at fill can change", False),
    ("Quote", "49,946.82 / 49,951.20 \u00b7 17:12 ET", False),
    ("Stop", "49,451.20  (-500 pips)", False),
    ("Target", "50,951.20  (+1000 pips)", False),
    ("R:R", "1:2", True),
]


def panel_confirm():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=False)
    float_pill(w, 212, 74)
    x0, y0, x1, y1 = 10.0, 36.0, 206.0, 258.0
    w.rrect(x0, y0, x1, y1, r=10, fill=NAVY, outline=NAVY_LINE, width=1.0)
    w.text(19, 50.6, "CONFIRM ORDER", 6.2, TX, True, "lm")
    chip(w, 176, 42, 197, 60, "\u00d7", bg=NAVY_2, fg=TX, edge=NAVY_LINE, sp=7.0)
    chip(w, 19, 68, 60, 90, "BUY", bg=GREEN_BG, fg=GREEN_TX, edge=GREEN_EDGE, sp=6.8, r=6.0)
    w.text(67, 79.2, "0.10 BTCUSD", 8.4, TX, True, "lm")
    divider(w, 19, 197, 97)
    ry = 105
    for name, val, bold in CONFIRM_ROWS:
        w.text(19, ry, name, 4.6, DIM2, True, "lm")
        w.text(62, ry, val, 5.2, PURPLE_LT if name == "R:R" else TX, bold, "lm")
        ry += 14.2
    w.rrect(19, 188, 197, 212, r=6, fill=AMBER_BG, outline=AMBER_EDGE, width=0.8)
    w.text(108, 197, "This sends a real order to your E8 SIM account.", 5.0, AMBER_TX, True, "mm")
    w.text(108, 205.6, "Market \u00b7 one order \u00b7 no auto-retry", 4.3, AMBER_TX, False, "mm")
    chip(w, 19, 219, 104, 243, "CANCEL", bg=NAVY_2, fg=TX, edge=(60, 88, 134), sp=5.8)
    chip(w, 112, 219, 197, 243, "CONFIRM BUY", bg=GREEN, fg=WHITE, edge=GREEN, sp=5.8)
    w.text(108, 250.6, "Example data \u00b7 not live", 4.2, DIM2, False, "mm")
    return w


# ------------------------------------------------------------------ 5 result
RESULT_ROWS = [
    ("Order", "864b9223"),
    ("Filled at", "49,951.20"),
    ("Stop", "49,451.20"),
    ("Target", "50,951.20"),
    ("Status", "FILLED \u00b7 17:12 ET"),
]

OTHER = [
    ("FILLED", GREEN_TX, (88, 214, 150), "bid/ask + order id + fill price"),
    ("ACCEPTED", (140, 190, 255), (86, 154, 236), "E8 status MATCHING; check E8"),
    ("NOT PLACED", ROSE_TX, ROSE, "E8 refused; no order left open"),
    ("UNKNOWN", AMBER_TX, (204, 156, 60), "CHECK ORDER; never auto-retry"),
]


def panel_result():
    w = M.Wid(CROP_W, CROP_H)
    backdrop(w, dim=False)
    float_pill(w, 212, 62)
    x0, y0, x1, y1 = 10.0, 40.0, 206.0, 214.0
    w.rrect(x0, y0, x1, y1, r=10, fill=NAVY, outline=NAVY_LINE, width=1.0)
    w.text(19, 53.6, "ORDER RESULT", 6.2, TX, True, "lm")
    w.text(197, 53.6, "E8 SIM", 4.4, DIM2, False, "rm")
    w.circle(31, 81, 11, fill=GREEN_BG, outline=GREEN_EDGE, width=1.0)
    w.line([(25.5, 81.4), (29.6, 85.4), (36.8, 76.8)], GREEN_TX, 1.8)
    w.text(48, 73.6, "ORDER FILLED", 8.2, GREEN_TX, True, "lm")
    w.text(48, 87.2, "BUY 0.10 BTCUSD", 6.0, TX, True, "lm")
    divider(w, 19, 197, 99)
    ry = 109
    for name, val in RESULT_ROWS:
        w.text(19, ry, name, 4.8, DIM2, True, "lm")
        w.text(62, ry, val, 5.5, TX, name == "Order", "lm")
        ry += 14.0
    w.text(19, 176, "clientOrderId btmm-m4z1ab-7f3c \u00b7 SIM account", 4.1, DIM2, False, "lm")
    chip(w, 19, 183, 197, 207, "DONE", bg=PURPLE, fg=WHITE, edge=PURPLE, sp=6.0)
    # legend of the other result states
    w.rrect(x0, 228, x1, 334, r=10, fill=NAVY, outline=NAVY_LINE, width=1.0)
    w.text(19, 241, "OTHER RESULTS (same compact sheet)", 4.6, DIM2, True, "lm")
    ly = 257
    for name, col, dot, note in OTHER:
        w.circle(23, ly, 1.9, fill=dot)
        w.text(28, ly, name, 4.6, col, True, "lm")
        w.text(74, ly, note, 4.3, DIM, False, "lm")
        ly += 17.5
    return w


CAPS = [
    ("1 \u00b7 AI DESK MENU \u2014 THIRD ROW",
     "The same floating button menu gets a third row: AI DESK, DASHBOARDS, TRADE (this menu keeps its dim). "
     "Tap TRADE: the menu closes and the compact trade pod opens at the button, with no dim and no outer card."),
    ("2 \u00b7 TICKET \u2014 176 \u00d7 127 DP, NO CARD",
     "Opaque mini controls, transparent gaps: pair, SIM, trading ON / OFF / KILL, \u00d7; BID, spread in pips, ASK; "
     "SELL and BUY; LOTS, SL, TP chips; account, state and room. The chart stays visible. BUY and SELL stay "
     "dimmed until trading is ON and all checks pass. Market only in build 1: no Pending tab yet."),
    ("3 \u00b7 ORDER DETAILS + KEYPAD \u2014 WHILE EDITING",
     "Tap LOTS, SL or TP: the details open above the quote / button block, so the buttons stay in place. Tap a "
     "value: the built-in keypad opens (no system keyboard). DONE closes the keypad; HIDE closes the details. "
     "Values stay on the chips. Pips and R:R update as you type."),
    ("4 \u00b7 CONFIRM \u2014 SMALL DIALOG",
     "SELL or BUY opens a small 196 dp dialog with every detail, the SIM account and the warning that it sends a "
     "real order to E8 SIM. Only CONFIRM sends it. CANCEL or an outside tap goes back. The server checks every "
     "gate again before it calls E8 once."),
    ("5 \u00b7 RESULT \u2014 REAL E8 STATUS",
     "Small sheet with the real E8 reply: FILLED, ACCEPTED, NOT PLACED or UNKNOWN. UNKNOWN shows CHECK ORDER "
     "(looks up the same clientOrderId); it never sends a second order. DONE returns to the compact ticket."),
]

FLOW = [
    "Style pick (rev 2): compact floating controls, like the Trade Manager 4 Pro order window. Opaque mini "
    "controls with transparent gaps; no outer card and no dim behind the ticket. 176 dp wide, about 127 dp tall "
    "at rest. The Order details pod and the keypad open only while you edit and sit above the quote block, so SELL "
    "and BUY do not move.",
    "Menu: tap the BTMM Desk button, then TRADE. The AI Desk tap log gets one line (AI Desk menu \u00b7 TRADE); "
    "order fields and order taps are not logged there. No new edge tab, no new widget kind.",
    "Ticket: watch-list pairs only (up to 12). The server view gives bid/ask from fresh phone ticks, OPEN / CLOSED "
    "from E8 asset info, the active SIM account, daily room and the trading switch. The blue centre box shows "
    "ask \u2212 bid in pips. No fresh quote or closed market = BUY / SELL dimmed; the reason shows in a thin "
    "amber strip above the chips.",
    "Arm: the trading switch is OFF by default and lives on the phone server (KV trade_panel). Tap OFF, confirm "
    "once. The Kill Switch (home screen widget) always wins: if it is OFF the chip shows KILL, the panel disarms "
    "and orders are refused.",
    "Confirm: SELL or BUY opens the small dialog with a new id btmm-<ms>-<hex>. Only CONFIRM posts the order. "
    "The body carries the account name shown on the sheet; if the Trade Plan account changed, the server refuses "
    "and the ticket shows the message.",
    "Server gates (all must pass): loopback call only; trading switch ON; kill switch ON; active Trade Plan "
    "account; SIM- account only; E8 status ACTIVE; no daily / total / margin breach; daily loss room at least "
    "2.00 percentage points; watch-list pair (Classic Markets, not HL_); lots 0.01 to 5.00 step 0.01; optional "
    "SL/TP on the correct side of a fresh quote; market open; no duplicate clientOrderId in the local log or in "
    "E8 order history.",
    "Send: the server saves the attempt as 'placing' before it calls e8_order_place once (type market, amount in "
    "lots, accountId explicit, no leverage or slippage override). A clear refusal is NOT PLACED. A timeout or "
    "network error is UNKNOWN, then one lookup in e8_orders_list by client id. Never a second place call.",
    "After: DONE returns to a fresh compact ticket. No close, no cancel, no pending orders, no auto-retry, no web "
    "page and no new browser tab for trading.",
]

SAFETY = [
    "Picks: AI Desk menu \u00b7 market orders only (build 1) \u00b7 manual ticket \u00b7 compact floating style (rev 2).",
    "SIM only: the active account in Trade Plan, and its number must start with SIM-. Live accounts are refused.",
    "Limits: max 5.00 lots per order (step 0.01); SL optional; TP optional; stop loss and take profit typed as "
    "prices and checked against the fresh bid/ask. Lots and prices use the panel's own keypad, never the system "
    "keyboard.",
    "Daily room: order refused when E8 room.dailyPct is under 2.00 percentage points or missing.",
    "No auto-retry, no duplicate order, no order without the confirm tap. One order at a time.",
    "Server: GET and POST /api/trade-panel, loopback only (x-btmm-local: 1; no UI key path, no page). E8 key "
    "stays in the phone server.",
    "Overlay limit: the window is still full-screen (Android overlay). In trade mode the dim is removed, so the "
    "chart stays visible; one tap outside closes the panel and does not reach the app below. Back goes one level "
    "at a time (keypad, details, ticket, menu).",
    "Not in build 1: the Pending tab and pending orders, order list, cancel, close, close all, trailing, "
    "break-even, leverage or slippage input, live-money accounts.",
    "Checks planned: alerts/trade-panel-test.mjs (gates, idempotency, timeout, reconcile, routes) and "
    "TradePanelJvmTest (keypad input, stepper, spread, pips, R:R, order JSON, late-reply guard). App v3.52 "
    "(code 74).",
    "Not seen yet: the phone screen, the compact pod over another app, the keypad in the overlay window, a real "
    "SIM fill. The first small order test is yours to make when the market is open. Not financial advice.",
]

FOOT = ("Design preview only \u00b7 example data, not live \u00b7 no app, server or order changes until you approve "
        "with \u201cgo\u201d \u00b7 Not financial advice.")


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    crops = [panel_menu(), panel_pod(), panel_order(), panel_confirm(), panel_result()]
    cw, chh = crops[0].w, crops[0].h

    margin, gutter = 26, 18
    col_w = cw + 24
    W = 2 * margin + 5 * col_w + 4 * gutter
    cap_px, cap_lh = 13, 19
    cap_lines = max(len(M.swwrap(body, cap_px, col_w - 24)) for _t, body in CAPS)
    y_top = 98
    col_h = 66 + chh + 8 + cap_lines * cap_lh + 12
    y_bottom = y_top + col_h + 24

    pad = 20
    left_w = 1120
    right_w = (W - 2 * margin) - left_w - 20
    px, lh, gap = 13, 19, 7
    left_h = pad + 24 + 14 + M.bullets_height(FLOW, px, left_w - 2 * pad, lh, gap) + pad - 4
    right_h = pad + 24 + 14 + M.bullets_height(SAFETY, px, right_w - 2 * pad, lh, gap) + pad - 4
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 30 + 42))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet)
    d.text((margin, 32), "AI Desk overlay TRADE panel \u2014 compact floating style (rev 2, design preview)",
           font=M.sfont(26, True), fill=M.SHEET_TEXT, anchor="lm")
    d.text((margin, 61), "176 dp pod \u00b7 opaque chips and buttons, transparent gaps \u00b7 no outer card, no dim "
                          "\u00b7 250\u00d7410 dp crops \u00b7 example data, not live \u00b7 design only until you approve",
           font=M.sfont(14, False), fill=M.SHEET_DIM, anchor="lm")

    fC, fL, fB = M.sfont(15, True), M.sfont(11, True), M.sfont(cap_px, False)
    for i, (crop, (title, body)) in enumerate(zip(crops, CAPS)):
        x0 = margin + i * (col_w + gutter)
        y0 = y_top
        d.rounded_rectangle([x0, y0, x0 + col_w, y0 + col_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
        d.text((x0 + 12, y0 + 12), title, font=fC, fill=M.SHEET_GOLD, anchor="la")
        d.text((x0 + 12, y0 + 35), "250\u00d7410 dp CROP  \u00b7  PREVIEW DRAWING", font=fL, fill=M.SHEET_DIM, anchor="la")
        px0 = x0 + (col_w - cw) // 2
        py0 = y0 + 54
        sheet.paste(crop.img, (int(px0), int(py0)), crop.img)
        yy = py0 + chh + 7
        for line in M.swwrap(body, cap_px, col_w - 24):
            d.text((x0 + 12, yy), line, font=fB, fill=M.BODY, anchor="la")
            yy += cap_lh

    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + left_w, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((x0 + pad, y0 + pad), "HOW IT WORKS (PLANNED)", font=M.sfont(18, True), fill=M.SHEET_GOLD, anchor="la")
    M.draw_bullets(d, x0 + pad, y0 + pad + 24 + 14, FLOW, px, M.BODY, left_w - 2 * pad, lh, gap)

    rx0 = margin + left_w + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=M.COL_BG, outline=M.COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "SAFETY, LIMITS + WHAT IS NEXT", font=M.sfont(18, True), fill=M.SHEET_GOLD,
           anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 14, SAFETY, px, M.BODY, right_w - 2 * pad, lh, gap)

    d.text((margin, H - 32), FOOT, font=M.sfont(14, False), fill=M.SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_trade_panel_overlay.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
