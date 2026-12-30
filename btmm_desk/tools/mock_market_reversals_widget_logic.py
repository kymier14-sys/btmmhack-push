#!/usr/bin/env python3
"""Preview: Market Reversals dashboard widget (v3.77) - the logic in one picture.

PIL drawing only (not a phone screenshot). Uses the same sample GBP/USD H1
story (61 closed candles) as btmm_desk/tools/mock_market_reversal_options.py
and the rule simulation from that file (same rule as
alerts/reversal_alerts.mjs reversalCell / reversalDashboard).

Sheet:
  1. the rule on the sample chart (trailing rectangle, SHIFT, RE-TEST, mirror)
     plus the 4 events with the exact prices;
  2. what the server returns -> one widget cell per pair and time frame
     (bar 27 UP 3p, bar 28 SHIFT S, bar 31 SHIFT S, bar 35 RE-TEST S, bar 52
     RE-TEST L, bar 60 RE-TEST L, bar 60 with a 7-bar window UP 2.4p, no data);
  3. the widget cards (full 4x4 with a live /api/reversals snapshot from the
     phone server of 29 Dec 2026 21:52 UTC, and the mini card) and the alerts
     page (/) that opens on tap;
  4. the cell colour legend.

Writes shots/market_reversals_widget_logic.png. Research drawing only: no
app, server, phone or data change; not financial advice.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
import mock_market_reversal_options as R  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

# ---- colours (sheet + widget card palette)
PAGE = R.PAGE
COL_BG, COL_LINE = M.COL_BG, M.COL_LINE
SHEET_TEXT, SHEET_DIM, SHEET_GOLD, BODY = M.SHEET_TEXT, M.SHEET_DIM, M.SHEET_GOLD, M.BODY
UP, DOWN = R.UP, R.DOWN
RECT, RECT_FILL = R.RECT, R.RECT_FILL
BLOCK, BLOCK_FILL = R.BLOCK, R.BLOCK_FILL
YELLOW = (242, 201, 76)
YELLOW_INK = (18, 22, 29)
WHITE = (255, 255, 255)
GREEN_TXT = (126, 226, 168)
LONG_BLUE = (96, 170, 255)
SHORT_RED = (255, 112, 112)

# widget card palette (same as the app layouts)
CARD_BG = (18, 14, 38)
CARD_LINE = (48, 40, 78)
CARD_CELL = (42, 36, 64)
AMBER = (245, 166, 35)
AMBER_INK = (13, 11, 24)
PINK = (219, 39, 119)
SYM_BLUE = (46, 123, 214)
SYM_INK = (244, 248, 252)
LIVE_BG, LIVE_FG = (46, 158, 68), GREEN_TXT
STALE_BG, STALE_FG = (201, 148, 26), (255, 216, 77)
OFF_BG, OFF_FG = (192, 57, 43), (242, 246, 251)
CARD_DIM = (142, 134, 172)

# ---- cell palette (Reversals.java: state, dir -> text, bg, fg)
CELLS = {
    ("shift", "SHORT"): ("SHIFT S", (192, 57, 43), WHITE),
    ("shift", "LONG"): ("SHIFT L", (30, 134, 224), WHITE),
    ("retest", "SHORT"): ("RE-TEST S", YELLOW, YELLOW_INK),
    ("retest", "LONG"): ("RE-TEST L", YELLOW, YELLOW_INK),
    ("up", ""): ("UP", (36, 64, 110), (203, 223, 255)),
    ("down", ""): ("DOWN", (90, 38, 52), (255, 205, 214)),
    ("none", ""): ("\u2014", (61, 75, 92), (159, 176, 196)),
}


def fmt_pips(v):
    r = round(v * 10.0) / 10.0
    return str(int(round(r))) if abs(r - round(r)) < 1e-9 else f"{r:.1f}"


def cell_text(state, direction, dist):
    if state in ("shift", "retest"):
        return CELLS[(state, direction)][0]
    if state in ("up", "down"):
        t = state.upper()
        if dist is not None:
            t += " " + fmt_pips(dist) + "p"
        return t
    return "\u2014"


def cell_colors(state, direction):
    if state in ("shift", "retest"):
        return CELLS[(state, direction)][1], CELLS[(state, direction)][2]
    if state == "up":
        return CELLS[("up", "")][1], CELLS[("up", "")][2]
    if state == "down":
        return CELLS[("down", "")][1], CELLS[("down", "")][2]
    return CELLS[("none", "")][1], CELLS[("none", "")][2]


def txt(d, x, y, s, px, fill, bold=False, anchor="la"):
    d.text((x, y), s, font=M.sfont(px, bold), fill=fill, anchor=anchor)


def wrapped(d, x, y, s, px, fill, maxw, lh, bold=False):
    for line in M.swwrap(s, px, maxw, bold):
        d.text((x, y), line, font=M.sfont(px, bold), fill=fill, anchor="la")
        y += lh
    return y


def chip(d, x, y, w, h, text, bg, fg, px, radius=8, bold=True, outline=None):
    d.rounded_rectangle([x, y, x + w, y + h], radius=radius, fill=bg,
                        outline=outline, width=2 if outline else 0)
    d.text((x + w / 2, y + h / 2), text, font=M.sfont(px, bold), fill=fg, anchor="mm")


# ====================================================================== section 1: chart
P_X0, P_X1, P_Y0, P_Y1 = 76, 986, 208, 636
P_MIN, P_MAX = 1.2654, 1.2711
N = len(R.CAND)
DX = (P_X1 - P_X0) / N


def bx(i):
    return P_X0 + (i + 0.5) * DX


def py(p):
    return P_Y0 + (P_MAX - p) / (P_MAX - P_MIN) * (P_Y1 - P_Y0)


def draw_chart(sheet):
    d = ImageDraw.Draw(sheet, "RGBA")
    px0, py0, px1, py1 = 26, 158, 1056, 690
    d.rounded_rectangle([px0, py0, px1, py1], radius=16, fill=COL_BG, outline=COL_LINE, width=2)

    # price grid + right axis labels
    for k in range(0, 6):
        p = 1.2660 + k * 0.0010
        y = py(p)
        d.line([(P_X0, y), (P_X1, y)], fill=(28, 42, 62), width=1)
        txt(d, P_X1 + 8, y, f"{p:.4f}", 12, SHEET_DIM, anchor="lm")

    # time labels (ET)
    for i in range(0, N, 10):
        txt(d, bx(i), P_Y1 + 22, R.et_hhmm(R.T0 + i * 3600), 12, SHEET_DIM, anchor="mm")

    res = R.simulate(R.CAND)

    # faint earlier trailing rectangles
    faint = {(37, 40), (52, 55), (56, 58)}
    for t in R.rect_trail(res["rects"]):
        x0 = bx(t["from"]) - DX / 2
        x1 = bx(t["to"]) + DX / 2
        y0, y1 = py(t["hi"]), py(t["lo"])
        if (t["from"], t["to"]) in faint:
            R.dash_rect(d, x0, y0, x1, y1, (120, 131, 148, 150), 1)
        elif (t["from"], t["to"]) == (44, 46):
            R.dash_rect(d, x0, y0, x1, y1, RECT, 2)
        elif (t["from"], t["to"]) in ((24, 27), (59, 60)):
            d.rectangle([x0, y0, x1, y1], fill=RECT_FILL, outline=RECT, width=2)

    # reversal blocks (orange)
    for b in res["blocks"]:
        x0 = bx(b["from"]) - DX / 2
        x1 = bx(b["to"]) + DX / 2
        y0, y1 = py(b["hi"]), py(b["lo"])
        d.rectangle([x0, y0, x1, y1], fill=BLOCK_FILL, outline=BLOCK, width=2)

    # break close dashed white lines
    for b in res["blocks"]:
        bc = next(a["breakClose"] for a in res["alerts"] if a["kind"] == "shift" and a["dir"] == b["dir"] and a["i"] == b["from"])
        d.line([(bx(b["from"]) - DX / 2, py(bc)), (bx(b["to"]) + DX * 1.2, py(bc))], fill=(235, 240, 250), width=2)

    # candles
    for i, c in enumerate(R.CAND):
        col = UP if c["c"] >= c["o"] else DOWN
        x = bx(i)
        d.line([(x, py(c["h"])), (x, py(c["l"]))], fill=col, width=2)
        top, bot = py(max(c["o"], c["c"])), py(min(c["o"], c["c"]))
        if bot - top < 2:
            bot = top + 2
        d.rectangle([x - 4, top, x + 4, bot], fill=col)

    # event tags: SHIFT / RE-TEST at bars 28, 35 (top) and 47, 52 (bottom);
    # tag centers are shifted sideways so the labels never overlap, with a
    # leader line from the tag to its candle.
    tags_top = [("SHIFT SHORT", 28, 26.0, SHORT_RED), ("RE-TEST SHORT", 35, 35.5, YELLOW)]
    tags_bot = [("SHIFT LONG", 47, 43.0, LONG_BLUE), ("RE-TEST LONG", 52, 53.5, YELLOW)]
    for label, i, pos, col in tags_top:
        cx = bx(pos)
        R.tag(d, cx, 182, label, col, px=13)
        d.line([(cx, 194), (bx(i), py(R.CAND[i]["h"]) - 10)], fill=col, width=2)
        R.tri_down(d, bx(i), py(R.CAND[i]["h"]) - 10, col, size=5)
    for label, i, pos, col in tags_bot:
        cx = bx(pos)
        R.tag(d, cx, 664, label, col, px=13)
        d.line([(cx, 652), (bx(i), py(R.CAND[i]["l"]) + 10)], fill=col, width=2)
        R.tri_up(d, bx(i), py(R.CAND[i]["l"]) + 10, col, size=5)

    # side panel: the 4 events with exact prices
    sx0, sy0, sx1, sy1 = 1076, 158, 1574, 690
    d.rounded_rectangle([sx0, sy0, sx1, sy1], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    x = sx0 + 18
    y = sy0 + 16
    txt(d, x, y, "THE 4 EVENTS ON THIS CHART (H1 closed bars)", 15, SHEET_GOLD, True)
    y += 30
    events = [
        ("BAR 28 \u00b7 SHIFT SHORT", SHORT_RED,
         "Close 1.26990 < rectangle low 1.27014. Zone 1.27014\u20131.27050 = high / low of the last "
         "down candle (bar 24). Block opens. Break close = 1.26990."),
        ("BAR 35 \u00b7 RE-TEST SHORT", YELLOW,
         "Bar 35 trades back into the block (high 1.27020 \u2265 1.27014) and closes at 1.26985 < break "
         "close 1.26990. Re-test fires 0 bars after the re-test bar."),
        ("BAR 47 \u00b7 SHIFT LONG", LONG_BLUE,
         "Close 1.26904 > rectangle high 1.26900. Zone 1.26864\u20131.26900 = high / low of the last "
         "up candle (bar 43). Block opens. Break close = 1.26904."),
        ("BAR 52 \u00b7 RE-TEST LONG", YELLOW,
         "Bar 52 trades back into the block (low 1.26894 \u2264 1.26900) and closes at 1.26922 > break "
         "close 1.26904. Re-test fires."),
    ]
    for label, col, body in events:
        txt(d, x, y, label, 14, col, True)
        y += 21
        y = wrapped(d, x, y, body, 13, BODY, sx1 - sx0 - 36, 18)
        y += 12
    y = wrapped(d, x, sy1 - 48, "The forming candle is ignored. A failed block (close through the far side) or "
                                "an expired block (20 bars) sends no re-test.", 12, SHEET_DIM, sx1 - sx0 - 36, 16)


# ====================================================================== section 2: state -> cell cards
STATE_CARDS = [
    ("bar 27 closed", "up", "", 3.0,
     "No block open: leg up. Pips = close 1.27044 \u2212 rectangle low 1.27014 = 3.0 \u2192 UP 3p."),
    ("bar 28 closed", "shift", "SHORT", None,
     "Open block: zone 1.27014\u20131.27050, break close 1.26990. 0 bars since the shift bar."),
    ("bar 31 closed", "shift", "SHORT", None,
     "Block still open: 3 bars since the shift bar. Still watched for a re-test."),
    ("bar 35 closed", "retest", "SHORT", None,
     "Re-test fired on bar 35: 0 bars since. The cell keeps RE-TEST S for 20 bars."),
    ("bar 52 closed", "retest", "LONG", None,
     "Mirror case: bar 47 SHIFT L (zone 1.26864\u20131.26900, break close 1.26904), then bar 52 RE-TEST L."),
    ("bar 60 closed", "retest", "LONG", None,
     "Newest block re-tested 8 bars ago (bar 52): still inside the 20-bar window \u2192 RE-TEST L."),
    ("bar 60, window 7", "up", "", 2.4,
     "Window passed \u2192 leg up. Trailing rectangle 1.26988\u20131.27010; close 1.27012 \u2212 1.26988 = 2.4 pips."),
    ("no data", "none", "", None,
     "Fewer than 2 closed candles, or no direction yet (doji run) \u2192 grey dash."),
]


def draw_state_cards(sheet):
    d = ImageDraw.Draw(sheet, "RGBA")
    x0, y0 = 26, 890
    gap, cw, ch = 14, 376, 92
    for n, (label, st, direction, dist, note) in enumerate(STATE_CARDS):
        col = n % 4
        row = n // 4
        x = x0 + col * (cw + gap)
        y = y0 + row * (ch + 12)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=12, fill=COL_BG, outline=COL_LINE, width=2)
        bg, fg = cell_colors(st, direction)
        chip(d, x + 12, y + 20, 126, 52, cell_text(st, direction, dist), bg, fg, 18, radius=6)
        txt(d, x + 150, y + 10, label.upper(), 12, SHEET_GOLD, True)
        wrapped(d, x + 150, y + 28, note, 11.5, BODY, cw - 162, 15)


# ====================================================================== section 3: widget cards + page
def draw_full_card(sheet):
    d = ImageDraw.Draw(sheet, "RGBA")
    x, y, w, h = 26, 1216, 540, 500
    d.rounded_rectangle([x, y, x + w, y + h], radius=22, fill=CARD_BG, outline=CARD_LINE, width=2)
    pad = 12
    ix0, iy0, ix1 = x + pad, y + pad, x + w - pad
    inner_w = ix1 - ix0

    # top bar: SYNC | title | state
    top_h = 36
    chip(d, ix0, iy0, 88, top_h, "\u21bb SYNC", PINK, WHITE, 15, radius=9)
    state_w = 76
    tb_x = ix0 + 88 + 4
    tb_w = inner_w - 88 - 4 - 4 - state_w
    d.rounded_rectangle([tb_x, iy0, tb_x + tb_w, iy0 + top_h], radius=9, fill=AMBER)
    # small company logo dot
    d.ellipse([tb_x + 8, iy0 + 9, tb_x + 26, iy0 + 27], fill=AMBER_INK)
    txt(d, tb_x + tb_w / 2 + 8, iy0 + top_h / 2, "BTMM \u00b7 REVERSALS", 20, AMBER_INK, True, "mm")
    chip(d, ix1 - state_w, iy0, state_w, top_h, "LIVE", LIVE_BG, LIVE_FG, 17, radius=9)

    # header row
    hy = iy0 + top_h + 4
    hh = 26
    cg = 4
    unit = (inner_w - 3 * cg) / 5.6
    colw = [1.1 * unit, 1.5 * unit, 1.5 * unit, 1.5 * unit]
    heads = ["SYMBOL", "H1", "M15", "H8"]
    cx = ix0
    hx = []
    for i, t in enumerate(heads):
        chip(d, cx, hy, colw[i], hh, t, AMBER, AMBER_INK, 14, radius=6)
        hx.append(cx)
        cx += colw[i] + cg

    # rows: live snapshot of /api/reversals (phone server v2.7, 2026-12-29 21:52 UTC)
    rows = [
        ("US30", [("down", "", None), ("shift", "SHORT", None), ("retest", "SHORT", None)]),
        ("NAS100", [("up", "", None), ("down", "", 23.1), ("shift", "SHORT", None)]),
        ("SPX", [("retest", "SHORT", 10), ("shift", "SHORT", None), ("retest", "SHORT", None)]),
        ("BTCUSD", [("down", "", 648.8), ("shift", "LONG", None), ("shift", "SHORT", None)]),
    ]
    ry = hy + hh + 4
    foot_h = 26
    ry_end = y + h - pad - foot_h - 2
    rgap = 4
    rh = (ry_end - ry - rgap * (len(rows) - 1)) / len(rows)
    for ri, (sym, cells) in enumerate(rows):
        cy = ry + ri * (rh + rgap)
        chip(d, hx[0], cy, colw[0], rh, sym, SYM_BLUE, SYM_INK, 19, radius=6)
        for ci, (st, dr, dist) in enumerate(cells):
            bg, fg = cell_colors(st, dr)
            chip(d, hx[ci + 1], cy, colw[ci + 1], rh, cell_text(st, dr, dist), bg, fg, 17, radius=6)

    txt(d, x + w / 2, y + h - pad - foot_h / 2, "Last: SPX M15 SHIFT SHORT \u00b7 tap = alerts",
        15, CARD_DIM, False, "mm")


def draw_mini_card(sheet):
    d = ImageDraw.Draw(sheet, "RGBA")
    x, y, w, h = 596, 1216, 220, 220
    d.rounded_rectangle([x, y, x + w, y + h], radius=14, fill=CARD_BG, outline=CARD_LINE, width=2)
    pad = 6
    ix0, iy0, ix1 = x + pad, y + pad, x + w - pad
    inner_w = ix1 - ix0

    # top bar
    top_h = 26
    chip(d, ix0, iy0, 26, top_h, "\u21bb", PINK, WHITE, 13, radius=6)
    sw = 48
    tx = ix0 + 26 + 3
    tw = inner_w - 26 - 3 - 3 - sw
    d.rounded_rectangle([tx, iy0, tx + tw, iy0 + top_h], radius=6, fill=AMBER)
    d.ellipse([tx + 5, iy0 + 8, tx + 15, iy0 + 18], fill=AMBER_INK)
    txt(d, tx + tw / 2 + 5, iy0 + top_h / 2, "REVERSALS", 13, AMBER_INK, True, "mm")
    chip(d, ix1 - sw, iy0, sw, top_h, "LIVE", LIVE_BG, LIVE_FG, 11, radius=6)

    # header
    hy = iy0 + top_h + 3
    hh = 15
    cg = 3
    unit = (inner_w - 2 * cg) / 3.65
    colw = [1.15 * unit, 1.75 * unit, 0.75 * unit]
    heads = ["SYMBOL", "STATE", "TF"]
    cx = ix0
    hx = []
    for i, t in enumerate(heads):
        chip(d, cx, hy, colw[i], hh, t, AMBER, AMBER_INK, 10, radius=4)
        hx.append(cx)
        cx += colw[i] + cg

    # rows: strongest cell per pair (RE-TEST > SHIFT > UP / DOWN; tie -> newest)
    rows = [
        ("US30", ("retest", "SHORT", None), "H8"),
        ("NAS100", ("shift", "SHORT", None), "H8"),
        ("SPX", ("retest", "SHORT", None), "H8"),
    ]
    ry = hy + hh + 3
    foot_h = 16
    ry_end = y + h - pad - foot_h - 2
    rgap = 3
    rh = (ry_end - ry - rgap * (len(rows) - 1)) / len(rows)
    for ri, (sym, (st, dr, dist), tf) in enumerate(rows):
        cy = ry + ri * (rh + rgap)
        chip(d, hx[0], cy, colw[0], rh, sym, SYM_BLUE, SYM_INK, 13, radius=4)
        bg, fg = cell_colors(st, dr)
        chip(d, hx[1], cy, colw[1], rh, cell_text(st, dr, dist), bg, fg, 12, radius=4)
        chip(d, hx[2], cy, colw[2], rh, tf, (61, 75, 92), (159, 176, 196), 11.5, radius=4)

    txt(d, x + w / 2, y + h - pad - foot_h / 2, "Last: SPX M15 SHIFT SHORT", 9.5, CARD_DIM, False, "mm")


def draw_page_mock(sheet, y0):
    d = ImageDraw.Draw(sheet, "RGBA")
    x, w = 1040, 534
    rows = [
        ("BAR 28 \u00b7 SHIFT SHORT", SHORT_RED,
         "GBPUSD Shift SHORT: closed below the zone 1.27014-1.27050. Price 1.26990."),
        ("BAR 35 \u00b7 RE-TEST SHORT", YELLOW,
         "GBPUSD Re-test SHORT: back in the zone 1.27014-1.27050 and closed below 1.26990. Price 1.26985."),
        ("BAR 47 \u00b7 SHIFT LONG", LONG_BLUE,
         "GBPUSD Shift LONG: closed above the zone 1.26864-1.26900. Price 1.26904."),
        ("BAR 52 \u00b7 RE-TEST LONG", YELLOW,
         "GBPUSD Re-test LONG: back in the zone 1.26864-1.26900 and closed above 1.26904. Price 1.26922."),
    ]
    pad = 16
    inner_x = x + pad
    inner_w = w - 2 * pad
    text_w = inner_w - 26
    blocks = []
    for lab, col, text in rows:
        lines = M.swwrap(text, 14, text_w, False)
        blocks.append((lab, col, lines, 12 + 18 + len(lines) * 19 + 10))
    head_h = 42
    H = pad + head_h + sum(b[3] + 8 for b in blocks) + pad - 8
    d.rounded_rectangle([x, y0, x + w, y0 + H], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    txt(d, inner_x, y0 + pad, "ALERTS PAGE (/)  \u00b7  HIGH LOW ALERTS", 15, SHEET_GOLD, True)
    txt(d, inner_x, y0 + pad + 20, "the page the widget opens on tap \u00b7 rev alert rows (pair name + body)",
        12, SHEET_DIM)
    y = y0 + pad + head_h
    for lab, col, lines, bh in blocks:
        d.rounded_rectangle([inner_x, y, inner_x + inner_w, y + bh], radius=10, fill=(22, 30, 46),
                            outline=COL_LINE, width=1)
        d.rounded_rectangle([inner_x + 10, y + 10, inner_x + 14, y + bh - 10], radius=2, fill=col)
        txt(d, inner_x + 24, y + 8, lab, 11, col, True)
        yy = y + 26
        for line in lines:
            txt(d, inner_x + 24, yy, line, 14, BODY)
            yy += 19
        y += bh + 8
    return y0 + H


def draw_section3_notes(sheet, page_bottom):
    d = ImageDraw.Draw(sheet, "RGBA")
    # under the full card
    x = 26
    y = 1216 + 500 + 12
    txt(d, x, y, "FULL CARD (4x4, 270 \u00d7 250 dp)  \u00b7  MARKET REVERSALS WIDGET (v3.77)", 15, SHEET_GOLD, True)
    y += 24
    for s in [
        "Live snapshot from the phone server (GET /api/reversals, v2.7, 29 Dec 2026 21:52 UTC): 4 watch-list pairs. "
        "Cells built by the app from the server states: SHIFT S / L, RE-TEST S / L, UP / DOWN with pips, \u2014.",
        "State cell (top right): LIVE = fresh fetch (\u2264 150 s) and fresh server run (\u2264 900 s); STALE = older; "
        "OFF = kill switch off or all 3 alert switch groups off; ERROR / NO DATA = no good reply yet.",
        "Tap the card = open the alerts page (/). Tap \u21bb SYNC = refresh now. Dark / white theme follows the global theme chip.",
    ]:
        y = wrapped(d, x, y, s, 12.5, BODY, 540, 17) + 5

    # under the mini card
    x = 596
    y = 1216 + 220 + 12
    txt(d, x, y, "MINI CARD (below 220 \u00d7 230 dp)", 15, SHEET_GOLD, True)
    y += 24
    for s in [
        "Up to 3 pairs: SYMBOL | STATE | TF. STATE is the strongest cell of the pair: RE-TEST (4) > SHIFT (3) > "
        "UP / DOWN (2) > \u2014. On a tie the newest signal wins (smaller bar count), else H1, M15, H8.",
        "US30: H1 DOWN, M15 SHIFT S (3 bars), H8 RE-TEST S (0 bars) \u2192 H8 RE-TEST S. "
        "NAS100: UP, DOWN 23.1p, SHIFT S (5 bars) \u2192 H8 SHIFT S. "
        "SPX: H1 RE-TEST S (10 bars), M15 SHIFT S, H8 RE-TEST S (0 bars) \u2192 H8 RE-TEST S (newest).",
        "Footer: newest Market Reversal alert, else the last run time (ET). Same SYNC, tap and theme as the full card.",
    ]:
        y = wrapped(d, x, y, s, 12.5, BODY, 420, 17) + 5

    # under the alerts page mock
    x = 1040
    y = page_bottom + 12
    for s in [
        "The widget has no page of its own. The real alerts (title Market Reversal \u00b7 <pair> <TF>, type rev) are "
        "pushed to the phone as notifications and listed on the alerts page (/).",
        "Page row text = pair name + alert body. Same page that the widget tap opens. SHIFT and RE-TEST are two "
        "separate alerts (option A). POST /api/test-alert {\"tool\":\"rev\"} sends one SHIFT + one RE-TEST test alert.",
    ]:
        y = wrapped(d, x, y, s, 12.5, BODY, 534, 17) + 5


def draw_legend(sheet, y):
    d = ImageDraw.Draw(sheet, "RGBA")
    items = [
        ("SHIFT S", "shift", "SHORT"), ("SHIFT L", "shift", "LONG"),
        ("RE-TEST S", "retest", "SHORT"), ("RE-TEST L", "retest", "LONG"),
        ("UP 12p", "up", ""), ("DOWN 34p", "down", ""), ("\u2014", "none", ""),
    ]
    x = 26
    for label, st, dr in items:
        bg, fg = cell_colors(st, dr)
        wpx = 20 + int(M.sfont(14, True).getlength(label))
        chip(d, x, y, wpx, 32, label, bg, fg, 14, radius=7)
        x += wpx + 8
    x += 14
    for label, bg, fg in [("LIVE", LIVE_BG, LIVE_FG), ("STALE", STALE_BG, STALE_FG), ("OFF", OFF_BG, OFF_FG)]:
        wpx = 26 + int(M.sfont(14, True).getlength(label))
        chip(d, x, y, wpx, 32, label, bg, fg, 14, radius=7)
        x += wpx + 8
    txt(d, 26, y + 46, "ORDER: open block (SHIFT) \u2192 RE-TEST within 20 bars (H1 20 h, M15 5 h, H8 160 h) \u2192 "
                       "current leg with pips to the trailing rectangle break edge \u2192 \u2014. One re-test per block; "
                       "a failed or expired block falls back to the leg.", 13.5, BODY)
    return y + 46 + 22


def main():
    W = 1600
    H = 2076
    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet, "RGBA")

    # header
    txt(d, 26, 24, "Market Reversals dashboard widget (v3.77) \u2014 the logic in one picture", 28, SHEET_TEXT, True, "la")
    txt(d, 26, 60, "Preview drawing, not a phone screenshot \u00b7 sample GBP/USD H1 story (61 closed candles) \u00b7 "
                   "read only, no orders \u00b7 research only, not financial advice", 15, SHEET_DIM)

    # section 1
    txt(d, 26, 100, "1 \u00b7 THE RULE ON ONE SAMPLE CHART (GBP/USD H1, closed candles only, ET times)", 19, SHEET_GOLD, True)
    txt(d, 26, 128, "GREY RECTANGLE = TRAILING STRUCTURE (LAST OPPOSITE-COLOUR CANDLE) \u00b7 ORANGE BLOCK = SHIFTED "
                    "STRUCTURE \u00b7 DASHED WHITE = BREAK CLOSE", 12, SHEET_DIM, True)
    draw_chart(sheet)

    # legend bullets under the chart
    y = 704
    bullets = [
        "RECTANGLE: a new high (high above the highest high of the 5 closed bars before it) on an up leg moves the "
        "support rectangle to the high / low of the last DOWN candle; a new low on a down leg moves the resistance "
        "rectangle to the high / low of the last UP candle. The rectangle trails price.",
        "SHIFT: a close below the support rectangle low = SHIFT SHORT; a close above the resistance rectangle high = "
        "SHIFT LONG. The rectangle becomes the reversal block and the break candle's close is the break close.",
        "RE-TEST: from bar +2 to bar +20 after the shift, price trades back into the block and closes beyond the break "
        "close (SHORT: close < break close; LONG: close > break close). Cancelled if a candle closes through the far "
        "side first (failed) or after 20 bars (expired). One re-test per block.",
    ]
    for b in bullets:
        d.ellipse([28, y + 4, 38, y + 14], fill=YELLOW)
        y = wrapped(d, 48, y, b, 14, BODY, W - 52 - 26, 20) + 6

    # section 2
    y2 = 838
    txt(d, 26, y2, "2 \u00b7 WHAT THE SERVER RETURNS \u2192 ONE WIDGET CELL (state at different closed bars of the same chart)",
        19, SHEET_GOLD, True)
    txt(d, 26, y2 + 28, "GET /api/reversals: one cell per watch-list pair and time frame (H1, M15, H8). No E8 call, no "
                        "state write. The app turns each cell into text and color.", 13, SHEET_DIM)
    draw_state_cards(sheet)

    # section 3
    y3 = 1126
    txt(d, 26, y3, "3 \u00b7 THE WIDGET CARDS AND THE ALERTS PAGE", 19, SHEET_GOLD, True)
    txt(d, 26, y3 + 28, "Full card: all watch-list pairs as SYMBOL | H1 | M15 | H8 \u00b7 mini card: 3 pairs, strongest "
                        "cell \u00b7 tap: alerts page (/)", 13, SHEET_DIM)
    draw_full_card(sheet)
    draw_mini_card(sheet)
    page_bottom = draw_page_mock(sheet, 1216)
    draw_section3_notes(sheet, page_bottom)

    # legend
    y4 = 1952
    txt(d, 26, y4 - 30, "4 \u00b7 CELL AND STATE LEGEND", 19, SHEET_GOLD, True)
    y_end = draw_legend(sheet, y4)

    # footer
    txt(d, 26, y_end + 22, "Preview drawing (not a phone screenshot) \u00b7 rule: alerts/reversal_alerts.mjs (reversalCell + "
                           "reversalDashboard) \u00b7 widget: Reversals.java + ReversalsWidgetProvider.java", 13, SHEET_DIM)
    txt(d, 26, y_end + 42, "Snapshot: phone server v2.7 GET /api/reversals, 29 Dec 2026 21:52 UTC \u00b7 research only, not financial advice",
        13, SHEET_DIM)

    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, "market_reversals_widget_logic.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
