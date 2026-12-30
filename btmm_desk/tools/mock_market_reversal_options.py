#!/usr/bin/env python3
"""Preview: Market Reversal Alerts - rule example + 3 options for what the
phone sends (PIL drawing only, not a phone screenshot).

TODO item 15: the MQL5 "Market Reversal Alerts" indicator (product 46295).
It draws a rectangle on the last opposite-colour candle, trails it along with
price, and alerts when price closes back through the rectangle (market
structure shift). A second alert fires when price returns to re-test the
reversal zone and pushes away again.

This preview shows:
  1. the rule on one sample H1 chart (GBP/USD style): trailing support
     rectangle, SHIFT SHORT, back-in-the-zone RE-TEST SHORT, then the mirror
     case: resistance rectangle, SHIFT LONG, RE-TEST LONG;
  2. three options for the phone alerts:
       A  SHIFT + RE-TEST  (both, like the product) - recommended
       B  SHIFT only
       C  RE-TEST only
     with the phone notification mock and the home page alert row for each;
  3. what changes in all options + the open points.

The rule simulation here is the same rule the server would use (closed
candles only). Writes shots/preview_market_reversal_options.png.
No app, server, phone or data change; not financial advice.
"""
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mock_ai_desk_widget as M  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

# ---- colours (same family as the widgets / other preview sheets)
PAGE = (9, 16, 28)
COL_BG, COL_LINE = M.COL_BG, M.COL_LINE
SHEET_TEXT, SHEET_DIM, SHEET_GOLD, BODY = M.SHEET_TEXT, M.SHEET_DIM, M.SHEET_GOLD, M.BODY
WHITE = (255, 255, 255)
UP = (47, 127, 224)            # candle up (blue, same as the widgets)
DOWN = (229, 72, 77)           # candle down (red)
RECT = (130, 142, 160)         # grey trailing rectangle #788394 lightened a bit on dark
RECT_FILL = (120, 131, 148, 44)
BLOCK = (245, 124, 0)          # orange #F57C00 (solid block after the shift)
BLOCK_FILL = (245, 124, 0, 56)
LONGT = (96, 214, 140)         # tag green for LONG
SHORTT = (255, 112, 112)       # tag red for SHORT
GREEN = (47, 158, 104)
RED = (229, 72, 77)
PH_BG = (16, 22, 32)           # phone notification mock
PH_LINE = (52, 66, 88)
GRID = (28, 42, 62)
LEG_TXT = (196, 208, 224)
DIM2 = (150, 165, 185)

# ---- rule constants (the server rule, proposed)
LOOKBACK = 5      # new high = high above the highest high of the 5 bars before
PAUSE = 1         # bars to wait after the shift bar before a re-test can fire
MAX_BARS = 20     # bars a broken block stays watched for a re-test
EPS = 1e-9
ET_OFF = 5 * 3600  # December: ET = UTC - 5 h

# ---- sample candles: GBP/USD H1 story (o, h, l, c), 5 decimals, 1 pip = 0.0001
# 0-27  up leg with small pullbacks: the support rectangle trails every new high
# 28    break: close below the rectangle low -> SHIFT SHORT
# 29-34 down leg, 34-35 pullback into the block, 35 close below the break close -> RE-TEST SHORT
# 36-46 down leg, 47 close above the resistance rectangle high -> SHIFT LONG
# 48-51 pullback into the block, 52 close above the break close -> RE-TEST LONG
CANDLES = [
    (1.26600, 1.26645, 1.26582, 1.26628),  # 0
    (1.26628, 1.26662, 1.26610, 1.26618),  # 1  down
    (1.26618, 1.26640, 1.26596, 1.26630),  # 2
    (1.26630, 1.26670, 1.26622, 1.26658),  # 3
    (1.26658, 1.26702, 1.26650, 1.26684),  # 4
    (1.26684, 1.26708, 1.26662, 1.26670),  # 5  down
    (1.26670, 1.26720, 1.26668, 1.26712),  # 6
    (1.26712, 1.26746, 1.26702, 1.26740),  # 7
    (1.26740, 1.26755, 1.26710, 1.26718),  # 8  down
    (1.26718, 1.26762, 1.26714, 1.26754),  # 9
    (1.26754, 1.26795, 1.26746, 1.26786),  # 10
    (1.26786, 1.26820, 1.26778, 1.26812),  # 11
    (1.26812, 1.26830, 1.26792, 1.26798),  # 12 down
    (1.26798, 1.26852, 1.26796, 1.26844),  # 13
    (1.26844, 1.26874, 1.26836, 1.26868),  # 14
    (1.26868, 1.26882, 1.26848, 1.26855),  # 15 down
    (1.26855, 1.26902, 1.26852, 1.26896),  # 16
    (1.26896, 1.26934, 1.26890, 1.26928),  # 17
    (1.26928, 1.26942, 1.26905, 1.26910),  # 18 down
    (1.26910, 1.26968, 1.26908, 1.26960),  # 19
    (1.26960, 1.26992, 1.26952, 1.26986),  # 20
    (1.26986, 1.27002, 1.26968, 1.26976),  # 21 down
    (1.26976, 1.27024, 1.26974, 1.27018),  # 22
    (1.27018, 1.27040, 1.27010, 1.27032),  # 23
    (1.27032, 1.27050, 1.27014, 1.27020),  # 24 down
    (1.27020, 1.27058, 1.27016, 1.27050),  # 25
    (1.27050, 1.27070, 1.27044, 1.27064),  # 26
    (1.27064, 1.27066, 1.27040, 1.27044),  # 27 down
    (1.27044, 1.27048, 1.27005, 1.26990),  # 28 break: SHIFT SHORT
    (1.26990, 1.26998, 1.26952, 1.26958),  # 29
    (1.26958, 1.26966, 1.26936, 1.26942),  # 30
    (1.26942, 1.26950, 1.26928, 1.26936),  # 31
    (1.26936, 1.26982, 1.26934, 1.26974),  # 32 up: pullback starts
    (1.26974, 1.27008, 1.26970, 1.27002),  # 33 up: into the block
    (1.27002, 1.27024, 1.26998, 1.27016),  # 34 up: in the block
    (1.27016, 1.27020, 1.26978, 1.26985),  # 35 re-test SHORT
    (1.26985, 1.26990, 1.26944, 1.26950),  # 36
    (1.26950, 1.26958, 1.26920, 1.26926),  # 37
    (1.26926, 1.26934, 1.26908, 1.26914),  # 38
    (1.26914, 1.26946, 1.26910, 1.26940),  # 39 up
    (1.26940, 1.26944, 1.26908, 1.26912),  # 40
    (1.26912, 1.26918, 1.26880, 1.26886),  # 41
    (1.26886, 1.26894, 1.26862, 1.26868),  # 42
    (1.26868, 1.26900, 1.26864, 1.26894),  # 43 up
    (1.26894, 1.26898, 1.26860, 1.26866),  # 44
    (1.26866, 1.26872, 1.26842, 1.26848),  # 45
    (1.26848, 1.26892, 1.26844, 1.26886),  # 46 up
    (1.26886, 1.26910, 1.26882, 1.26904),  # 47 SHIFT LONG
    (1.26904, 1.26924, 1.26900, 1.26918),  # 48 up
    (1.26918, 1.26922, 1.26886, 1.26892),  # 49 pullback
    (1.26892, 1.26898, 1.26870, 1.26878),  # 50
    (1.26878, 1.26902, 1.26874, 1.26898),  # 51 up: into the block
    (1.26898, 1.26930, 1.26894, 1.26922),  # 52 re-test LONG
    (1.26922, 1.26940, 1.26918, 1.26936),  # 53
    (1.26936, 1.26952, 1.26930, 1.26946),  # 54
    (1.26946, 1.26964, 1.26940, 1.26958),  # 55
    (1.26958, 1.26970, 1.26944, 1.26950),  # 56 down
    (1.26950, 1.26988, 1.26948, 1.26982),  # 57
    (1.26982, 1.27004, 1.26976, 1.26996),  # 58
    (1.26996, 1.27010, 1.26988, 1.26992),  # 59 down
    (1.26992, 1.27018, 1.26988, 1.27012),  # 60
]
T0 = int(datetime.datetime(2026, 12, 24, 11, 0, tzinfo=datetime.timezone.utc).timestamp())
TF_SEC = 3600


def candles_from_tuples(rows, t0=T0, step=TF_SEC):
    out = []
    for i, (o, h, l, c) in enumerate(rows):
        out.append({"t": t0 + i * step, "o": o, "h": h, "l": l, "c": c})
    return out


def simulate(cands, lookback=LOOKBACK, pause=PAUSE, max_bars=MAX_BARS):
    """Walk the closed candles with the Market Reversal rule.

    Returns {alerts, rects, blocks, dirAtEnd} where
      alerts: [{i, kind: "shift"|"retest", dir: "LONG"|"SHORT", zoneHi, zoneLo,
                breakClose, candle, blockIdx}]
      rects : [{i, hi, lo, j}]  trailing rectangle active at bar i
      blocks: [{dir, hi, lo, j, from (break bar), to (last bar watched), end}]
    """
    n = len(cands)
    hs = [c["h"] for c in cands]
    ls = [c["l"] for c in cands]
    alerts = []
    rects = []
    blocks = []
    direction = None
    rect = None
    pending = None
    for i in range(n):
        c = cands[i]
        o, h, l, cl = c["o"], c["h"], c["l"], c["c"]
        new_high = i >= lookback and h > max(hs[i - lookback:i])
        new_low = i >= lookback and l < min(ls[i - lookback:i])

        # re-test watch on an earlier reversal block
        if pending is not None:
            p = pending
            age = i - p["breakBar"]
            blk = blocks[p["blockIdx"]]
            blk["to"] = i
            failed = (p["dir"] == "LONG" and cl < p["lo"] - EPS) or (p["dir"] == "SHORT" and cl > p["hi"] + EPS)
            if failed or age > max_bars:
                blk["end"] = "failed" if failed else "expired"
                pending = None
            elif age >= 1 + pause:
                if p["dir"] == "SHORT":
                    if h >= p["lo"] - EPS:
                        p["touched"] = True
                    if p["touched"] and cl < p["breakClose"] - EPS:
                        alerts.append({"i": i, "kind": "retest", "dir": "SHORT", "zoneHi": p["hi"], "zoneLo": p["lo"],
                                       "breakClose": p["breakClose"], "candle": c, "blockIdx": p["blockIdx"]})
                        blk["end"] = "retest"
                        blk["retestBar"] = i
                        pending = None
                else:
                    if l <= p["hi"] + EPS:
                        p["touched"] = True
                    if p["touched"] and cl > p["breakClose"] + EPS:
                        alerts.append({"i": i, "kind": "retest", "dir": "LONG", "zoneHi": p["hi"], "zoneLo": p["lo"],
                                       "breakClose": p["breakClose"], "candle": c, "blockIdx": p["blockIdx"]})
                        blk["end"] = "retest"
                        blk["retestBar"] = i
                        pending = None

        if direction is None:
            if cl > o:
                direction = "up"
            elif cl < o:
                direction = "down"
            continue

        if direction == "up":
            shifted = False
            if new_high:
                j = i
                while j >= 0 and not cands[j]["c"] < cands[j]["o"]:
                    j -= 1
                if j >= 0:
                    rect = {"hi": hs[j], "lo": ls[j], "j": j, "i": i}
            if rect is not None and cl < rect["lo"] - EPS:
                blocks.append({"dir": "SHORT", "hi": rect["hi"], "lo": rect["lo"], "from": i, "to": i, "j": rect["j"], "end": ""})
                pending = {"dir": "SHORT", "hi": rect["hi"], "lo": rect["lo"], "breakClose": cl, "breakBar": i, "touched": False, "blockIdx": len(blocks) - 1}
                alerts.append({"i": i, "kind": "shift", "dir": "SHORT", "zoneHi": rect["hi"], "zoneLo": rect["lo"], "breakClose": cl, "candle": c, "blockIdx": len(blocks) - 1})
                rect = None
                direction = "down"
                shifted = True
            if not shifted and rect is not None:
                rects.append({"i": i, "hi": rect["hi"], "lo": rect["lo"], "j": rect["j"]})
        else:
            shifted = False
            if new_low:
                j = i
                while j >= 0 and not cands[j]["c"] > cands[j]["o"]:
                    j -= 1
                if j >= 0:
                    rect = {"hi": hs[j], "lo": ls[j], "j": j, "i": i}
            if rect is not None and cl > rect["hi"] + EPS:
                blocks.append({"dir": "LONG", "hi": rect["hi"], "lo": rect["lo"], "from": i, "to": i, "j": rect["j"], "end": ""})
                pending = {"dir": "LONG", "hi": rect["hi"], "lo": rect["lo"], "breakClose": cl, "breakBar": i, "touched": False, "blockIdx": len(blocks) - 1}
                alerts.append({"i": i, "kind": "shift", "dir": "LONG", "zoneHi": rect["hi"], "zoneLo": rect["lo"], "breakClose": cl, "candle": c, "blockIdx": len(blocks) - 1})
                rect = None
                direction = "up"
                shifted = True
            if not shifted and rect is not None:
                rects.append({"i": i, "hi": rect["hi"], "lo": rect["lo"], "j": rect["j"]})
    return {"alerts": alerts, "rects": rects, "blocks": blocks, "dirAtEnd": direction}


def rect_trail(rects):
    """Group the rectangle trail events into runs [{hi, lo, j, from, to}]."""
    out = []
    for x in rects:
        if not out or (out[-1]["hi"], out[-1]["lo"], out[-1]["j"]) != (x["hi"], x["lo"], x["j"]):
            out.append({"hi": x["hi"], "lo": x["lo"], "j": x["j"], "from": x["i"], "to": x["i"]})
        out[-1]["to"] = x["i"]
    return out


# ------------------------------------------------------------------ text helpers
def fmt5(v):
    return f"{v:.5f}"


def et_hhmm(ts):
    d = datetime.datetime.fromtimestamp(ts - ET_OFF, tz=datetime.timezone.utc)
    return d.strftime("%H:%M")


def wrap(text, px, maxw, bold=False):
    return M.swwrap(text, px, maxw, bold)


def draw_wrapped(d, x, y, text, px, fill, maxw, lh, bold=False):
    f = M.sfont(px, bold)
    for l in wrap(text, px, maxw, bold):
        d.text((x, y), l, font=f, fill=fill, anchor="la")
        y += lh
    return y


def alert_title(name="GBPUSD", tf="H1"):
    return "Market Reversal \u00b7 " + name + " " + tf


def alert_body(a):
    lo, hi, bc, px = fmt5(a["zoneLo"]), fmt5(a["zoneHi"]), fmt5(a["breakClose"]), fmt5(a["candle"]["c"])
    if a["kind"] == "shift":
        side = "below" if a["dir"] == "SHORT" else "above"
        return "Shift " + a["dir"] + ": closed " + side + " the zone " + lo + "-" + hi + ". Price " + px + "."
    side = "below" if a["dir"] == "SHORT" else "above"
    return "Re-test " + a["dir"] + ": back in the zone " + lo + "-" + hi + " and closed " + side + " " + bc + ". Price " + px + "."


# ------------------------------------------------------------------ chart panel
CX0, CW = 26, 1300
PANEL_TOP, PANEL_BOT = 160, 682
PLOT_X0, PLOT_X1 = 92, 1314
PLOT_Y0, PLOT_Y1 = 236, 630


def price_y(p):
    return PLOT_Y0 + (P_MAX - p) / (P_MAX - P_MIN) * (PLOT_Y1 - PLOT_Y0)


CAND = candles_from_tuples(CANDLES)
P_MAX, P_MIN = 1.2710, 1.2654
DX = (PLOT_X1 - PLOT_X0) / len(CAND)


def bar_x(i):
    return PLOT_X0 + (i + 0.5) * DX


def dash_h(d, x0, x1, y, col, width=1, dl=5, gl=4):
    x = x0
    while x < x1:
        d.line([(x, y), (min(x + dl, x1), y)], fill=col, width=width)
        x += dl + gl


def dash_v(d, x, y0, y1, col, width=1, dl=5, gl=4):
    y = y0
    while y < y1:
        d.line([(x, y), (x, min(y + dl, y1))], fill=col, width=width)
        y += dl + gl


def dash_rect(d, x0, y0, x1, y1, col, width=1):
    dash_h(d, x0, x1, y0, col, width)
    dash_h(d, x0, x1, y1, col, width)
    dash_v(d, x0, y0, y1, col, width)
    dash_v(d, x1, y0, y1, col, width)


def tri_down(d, cx, y, col, size=7):
    d.polygon([(cx - size, y), (cx + size, y), (cx, y + 2 * size - 2)], fill=col)


def tri_up(d, cx, y, col, size=7):
    d.polygon([(cx - size, y), (cx + size, y), (cx, y - 2 * size + 2)], fill=col)


def tag(d, cx, cy, text, col, px=13.5):
    f = M.sfont(px, True)
    w = f.getlength(text) + 20
    h = 24
    d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], radius=8, fill=(13, 24, 40), outline=col, width=2)
    d.text((cx, cy), text, font=f, fill=col, anchor="mm")
    return w


def draw_chart(sheet):
    d = ImageDraw.Draw(sheet, "RGBA")
    r = simulate(CAND)
    trail = rect_trail(r["rects"])
    blocks = r["blocks"]
    alerts = r["alerts"]

    # panel
    d.rounded_rectangle([CX0, PANEL_TOP, CX0 + CW, PANEL_BOT], radius=16, fill=COL_BG, outline=COL_LINE, width=2)

    # grid + price labels
    fg = M.sfont(11, True)
    p = 1.2660
    while p <= 1.27101:
        y = price_y(p)
        d.line([(PLOT_X0, y), (PLOT_X1, y)], fill=GRID, width=1)
        d.text((PLOT_X0 - 10, y), f"{p:.4f}", font=fg, fill=DIM2, anchor="rm")
        p += 0.0010
    # time labels (every 10 bars, ET)
    ft = M.sfont(11, False)
    for i in range(0, len(CAND), 10):
        d.text((bar_x(i), PLOT_Y1 + 9), et_hhmm(CAND[i]["t"]), font=ft, fill=DIM2, anchor="mt")

    # ghost trailing rectangles (earlier places) + active trailing rectangles + blocks
    def rect_box(x0i, x1i, hi, lo):
        return [bar_x(x0i) - DX * 0.42, price_y(hi), bar_x(x1i) + DX * 0.42, price_y(lo)]

    ghosts = [t for t in trail if t["to"] - t["from"] >= 2][:4]
    # show the two last ghosts before the SHORT block and the two before the LONG block
    short_ghosts = [t for t in ghosts if t["hi"] > 1.2690 and t["lo"] > 1.2680]
    long_ghosts = [t for t in ghosts if t["lo"] < 1.2690]
    for t in short_ghosts[-2:]:
        b = rect_box(t["from"] - 0.5, t["to"] + 0.5, t["hi"], t["lo"])
        dash_rect(d, *[int(v) for v in b], (130, 142, 160, 130), 1)
    for t in long_ghosts[-1:]:
        b = rect_box(t["from"] - 0.5, t["to"] + 0.5, t["hi"], t["lo"])
        dash_rect(d, *[int(v) for v in b], (130, 142, 160, 130), 1)

    for b in blocks:
        sho = b["dir"] == "SHORT"
        rc = b.get("retestBar", b["to"])
        x0, y0, x1, y1 = rect_box(b["j"], rc, b["hi"], b["lo"])
        d.rounded_rectangle([x0, y0, x1, y1], radius=3, fill=BLOCK_FILL, outline=BLOCK, width=2)
    for t in trail:
        # active trailing rectangle: the last trail run before each shift
        pass
    for b in blocks:
        # the trailing rectangle of the same box before the break (grey border, inside the block left part)
        sho = b["dir"] == "SHORT"
        x0, y0, x1, y1 = rect_box(b["j"], b["from"], b["hi"], b["lo"])
        d.rounded_rectangle([x0, y0, x1, y1], radius=3, fill=RECT_FILL, outline=RECT, width=2)

    # candles
    for i, c in enumerate(CAND):
        x = bar_x(i)
        col = UP if c["c"] >= c["o"] else DOWN
        dt = M.sfont(1, True)  # unused
        d.line([(x, price_y(c["h"])), (x, price_y(c["l"]))], fill=col, width=2)
        yt, yb = price_y(max(c["o"], c["c"])), price_y(min(c["o"], c["c"]))
        if yb - yt < 2:
            yb = yt + 2
        d.rectangle([x - 4.5, yt, x + 4.5, yb], fill=col)

    # break-close dashed lines (break bar to re-test bar)
    for a in alerts:
        if a["kind"] != "shift":
            continue
        blk = blocks[a["blockIdx"]]
        rc = blk.get("retestBar", blk["to"])
        y = price_y(a["breakClose"])
        col = (255, 255, 255, 120) if a["dir"] == "SHORT" else (255, 255, 255, 120)
        dash_h(d, bar_x(a["i"]), bar_x(rc), y, col, 1, 5, 4)

    # top-lane captions
    fcap = M.sfont(12.5, True)
    d.text((PLOT_X0 + 4, 196), "1  NEW HIGH = BOX ON THE LAST DOWN CANDLE", font=fcap, fill=LEG_TXT, anchor="lm")
    d.text((PLOT_X0 + 4, 216), "2  EACH NEW HIGH TRAILS THE BOX UP", font=fcap, fill=DIM2, anchor="lm")
    fcap2 = M.sfont(12.5, True)
    d.text((PLOT_X1 - 4, 196), "5  MIRROR: NEW LOW = BOX ON THE LAST UP CANDLE", font=fcap2, fill=LEG_TXT, anchor="rm")
    d.text((PLOT_X1 - 4, 216), "CLOSE ABOVE ITS HIGH = SHIFT LONG", font=fcap2, fill=DIM2, anchor="rm")

    # SHORT tags (top lane) with a small down triangle above the bar
    for a in alerts:
        x = bar_x(a["i"])
        if a["dir"] == "SHORT":
            label = "SHIFT SHORT" if a["kind"] == "shift" else "RE-TEST SHORT"
            tag(d, x, 186, label, SHORTT)
            tri_down(d, x, 200, SHORTT)
            # arrow down to just above the candle high
            d.line([(x, 214), (x, price_y(a["candle"]["h"]) - 8)], fill=SHORTT, width=2)
        else:
            label = "SHIFT LONG" if a["kind"] == "shift" else "RE-TEST LONG"
            tx = x - 8 if a["kind"] == "retest" else x - 6
            tag(d, tx, 438, label, LONGT)
            tri_up(d, tx, 424, LONGT)
            d.line([(tx, 412), (tx, price_y(a["candle"]["l"]) + 8)], fill=LONGT, width=2)

    # small captions next to the two boxes
    fsm = M.sfont(12, True)
    d.text((bar_x(28) + 10, price_y(1.27045) - 14), "block", font=fsm, fill=BLOCK, anchor="lm")
    d.text((bar_x(36) + 10, price_y(1.26872) - 12), "block", font=fsm, fill=BLOCK, anchor="lm")
    return r


# ------------------------------------------------------------------ option cards
def body_of(a):
    return alert_body(a)


def draw_notify(d, x, y, w, title, body, colour):
    pad = 12
    lines = wrap(body, 14, w - 2 * pad - 8, False)
    h = pad + 15 + 6 + 19 + 6 + len(lines) * 18 + pad - 4
    d.rounded_rectangle([x, y, x + w, y + h], radius=16, fill=PH_BG, outline=PH_LINE, width=2)
    d.rounded_rectangle([x + 1, y + 12, x + 4, y + h - 12], radius=2, fill=colour)
    d.ellipse([x + pad + 2, y + pad + 2, x + pad + 13, y + pad + 13], fill=(236, 72, 153))
    d.text((x + pad + 19, y + pad + 8), "BTMMHACK  \u00b7  now", font=M.sfont(11, True), fill=DIM2, anchor="lm")
    d.text((x + pad, y + pad + 21), title, font=M.sfont(15, True), fill=WHITE, anchor="la")
    yy = y + pad + 21 + 23
    fb = M.sfont(14, False)
    for l in lines:
        d.text((x + pad, yy), l, font=fb, fill=(216, 225, 238), anchor="la")
        yy += 18
    return y + h


def notify_h(w, body):
    lines = wrap(body, 14, w - 24 - 8, False)
    return 12 + 15 + 6 + 19 + 6 + len(lines) * 18 + 12 - 4


def draw_pagerow(d, x, y, w, tm, text, colour):
    lines = wrap(text, 12.5, w - 74, False)
    h = 10 + len(lines) * 16 + 4
    d.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=(20, 28, 42))
    d.rectangle([x, y + 4, x + 3, y + h - 4], fill=colour)
    d.text((x + 10, y + 7), tm, font=M.sfont(11, True), fill=DIM2, anchor="la")
    yy = y + 6
    f = M.sfont(12.5, False)
    for l in lines:
        d.text((x + 58, yy), l, font=f, fill=(222, 230, 242), anchor="la")
        yy += 16
    return y + h


def pagerow_h(w, text):
    return 10 + len(wrap(text, 12.5, w - 74, False)) * 16 + 4


OPTIONS = [
    {
        "key": "A",
        "title": "OPTION A \u2014 SHIFT + RE-TEST (recommended)",
        "sub": "Both alerts, like the product: 2 phone notifications per reversal.",
        "items": [
            ("Alert 1 of 2 \u2014 SHIFT (the structure break)", "shift"),
            ("Alert 2 of 2 \u2014 RE-TEST (the return to the block)", "retest"),
        ],
        "caption": "Recommended. The SHIFT says the structure broke; the RE-TEST says price came back to the block and "
                   "pushed away again (the stronger signal). One reversal = 2 alerts. LONG reversals read the same with "
                   "LONG (green).",
    },
    {
        "key": "B",
        "title": "OPTION B \u2014 SHIFT only",
        "sub": "One alert per structure break: 1 phone notification.",
        "items": [
            ("The only alert \u2014 SHIFT (the structure break)", "shift"),
        ],
        "caption": "Only the structure break: the earliest warning, one alert per reversal. No re-test alert; fewer "
                   "phone notifications.",
    },
    {
        "key": "C",
        "title": "OPTION C \u2014 RE-TEST only",
        "sub": "Only the confirmed alert: 1 phone notification, sent later.",
        "items": [
            ("The only alert \u2014 RE-TEST (the return to the block)", "retest"),
        ],
        "caption": "Only the confirmed alert: one alert per reversal, sent later (after price is back at the block and "
                   "pushes away). The break itself sends nothing; fewest alerts.",
    },
]


def option_alert(opt, kind):
    r = simulate(CAND)
    for a in r["alerts"]:
        if a["kind"] == kind and a["dir"] == "SHORT":
            return a
    raise SystemExit("no alert " + kind)


def page_text(a):
    return "GBPUSD  " + alert_body(a)


CAP_PX, CAP_LH = 13.8, 19


def item_label_h():
    return 22


def option_card_h(opt, w):
    inner = w - 28
    h = 14 + 26 + 8
    h += len(wrap(opt["sub"], 12.5, inner, False)) * 16 + 6
    for label, kind in opt["items"]:
        a = option_alert(opt, kind)
        h += 22 + notify_h(inner, body_of(a)) + 10
    h += 20 + 8  # "On the / page" label
    for label, kind in opt["items"]:
        a = option_alert(opt, kind)
        h += pagerow_h(inner, page_text(a)) + 6
    h += 10 + len(wrap(opt["caption"], CAP_PX, inner, False)) * CAP_LH + 14
    return h


def draw_option_card(d, sheet, opt, x0, y0, w, h):
    inner = w - 28
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    x = x0 + 14
    y = y0 + 14
    d.text((x, y), opt["title"], font=M.sfont(18, True), fill=SHEET_GOLD, anchor="la")
    y += 26 + 8
    y = draw_wrapped(d, x, y, opt["sub"], 12.5, DIM2, inner, 16) + 6
    for label, kind in opt["items"]:
        a = option_alert(opt, kind)
        col = SHORTT if a["dir"] == "SHORT" else LONGT
        d.text((x, y), label, font=M.sfont(12.5, True), fill=col, anchor="la")
        y += 22
        y = draw_notify(d, x, y, inner, alert_title(), body_of(a), RED if a["dir"] == "SHORT" else GREEN) + 10
    d.text((x, y), "On the / page \u2014 Recent alerts:", font=M.sfont(12.5, True), fill=DIM2, anchor="la")
    y += 20 + 8
    for label, kind in opt["items"]:
        a = option_alert(opt, kind)
        tm = et_hhmm(CAND[a["i"]]["t"] + 120) + " ET"
        col = RED if a["dir"] == "SHORT" else (59, 130, 246)
        y = draw_pagerow(d, x, y, inner, tm, page_text(a), col) + 6
    y += 10
    draw_wrapped(d, x, y, opt["caption"], CAP_PX, BODY, inner, CAP_LH)


# ------------------------------------------------------------------ bottom bullets
RULES = [
    "New alerts/reversal_alerts.mjs (phone server): a pure rule over the closed chart candles (no extra E8 call). "
    "New high = high above the highest high of the 5 closed bars before: support rectangle = high and low of the last "
    "down candle; each new high replaces it (the rectangle trails price). A close below its low = SHIFT SHORT. "
    "Mirror: new low = resistance rectangle on the last up candle; a close above its high = SHIFT LONG.",
    "Re-test: after the shift, price trades back into the block (touch), then closes beyond the break candle's close "
    "(below it for SHORT, above it for LONG). No re-test if price closes through the far side of the block first "
    "(failed shift) or after 20 closed bars. 1-bar pause after the shift bar.",
    "Watched: the watch-list pairs (st.selected, same list as /api/charts, max 12) on H1, M15 and H8 (no M1), every "
    "2-minute tick after the charts refresh. First run marks the newest closed bar (no burst of old alerts); candles "
    "that closed more than 30 minutes ago do not alert. State st.revAlerts: the newest closed bar per pair + TF.",
    "Alert type rev, title \u201cMarket Reversal \u00b7 GBPUSD H1\u201d. Same path as the Pair Chart alerts: phone "
    "notification (termux-client accepts rev), home page Recent alerts (red SHORT, blue LONG), AI Desk feed. Test "
    "route: POST /api/test-alert {\"tool\":\"rev\"} (UI key) adds a test alert for the phone check.",
    "Muted (recorded, no phone notification) while alerts are OFF (the 3 Pair Chart switches all OFF) or the kill "
    "switch is OFF; the 3 single switches do not stop reversal alerts. No orders, no chart drawing on the cards in "
    "this build, no app change (only the phone copy of termux-client.mjs is updated and restarted).",
]
OPEN = [
    "Pick the option: A (recommended), B or C.",
    "Time frames: H1 + M15 + H8 \u2014 OK? (or H1 + M15 only; H8 gives fewer, slower alerts.)",
    "Lookback 5 bars for a new high / new low \u2014 OK? Smaller = the box trails more (more alerts); larger = fewer.",
    "The 3 Pair Chart switches (last week / last month / Asia) do not stop reversal alerts (master alerts ON/OFF and "
    "the kill switch do) \u2014 OK, or add a 4th switch on the / page?",
    "Chart drawing on the Pair Chart cards (the rectangles) is not in this build; say if you want it and I draw 3 "
    "card looks first.",
]
LEGEND = [
    ("1", "New high: the grey rectangle is the high and low of the last DOWN candle.", LEG_TXT),
    ("2", "Each new high trails the rectangle to the newest down candle (dashed = an earlier place).", LEG_TXT),
    ("3", "A close below the rectangle low = SHIFT SHORT: the rectangle becomes a solid orange block and the phone alerts.", SHORTT),
    ("4", "Price back in the block, then a close below the break close (dashed line) = RE-TEST SHORT.", SHORTT),
    ("5", "Mirror for a LONG: new low = resistance rectangle on the last UP candle; a close above its high = SHIFT LONG; "
          "a return into the block and a close above the break close = RE-TEST LONG.", LONGT),
]
LEG_PX, LEG_LH = 14, 20
FOOT = "Preview drawing only \u2014 no app, server or phone change yet \u00b7 sample data \u00b7 not a phone screenshot \u00b7 research only, not financial advice"


def main():
    out_dir = os.environ.get("BTMM_SHOTS", "shots")
    os.makedirs(out_dir, exist_ok=True)

    margin, gutter = 26, 20
    col_w = 420
    cols = 3
    W = 2 * margin + cols * col_w + (cols - 1) * gutter  # 1352

    fT = M.sfont(27, True)
    fC = M.sfont(19, True)
    fS = M.sfont(12, True)
    fTxt = M.sfont(15, False)

    # measure
    leg_lines = [wrap(t, LEG_PX, CW - 60, False) for _, t, _ in LEGEND]
    leg_h = sum(len(l) * LEG_LH + 5 for l in leg_lines)
    y_sec2 = PANEL_BOT + 16 + leg_h + 26
    card_h = max(option_card_h(o, col_w) for o in OPTIONS)
    y_bottom = y_sec2 + 56 + card_h + 24

    pad = 20
    colw_left = 700
    colw_right = (W - 2 * margin) - colw_left - 20
    tpx, tlh = 14, 20
    left_h = pad + 24 + 14 + M.bullets_height(RULES, tpx, colw_left - 2 * pad, tlh, 8) + pad
    right_h = pad + 24 + 14 + M.bullets_height(OPEN, tpx, colw_right - 2 * pad, tlh, 8) + pad
    panel_h = max(left_h, right_h)
    H = int(round(y_bottom + panel_h + 34 + 44))

    sheet = Image.new("RGB", (W, H), M.SHEET_BG)
    d = ImageDraw.Draw(sheet, "RGBA")

    d.text((margin, 34), "Market Reversal Alerts (item 15) \u2014 the rule + 3 options for the phone alerts",
           font=fT, fill=SHEET_TEXT, anchor="lm")
    d.text((margin, 66), "Preview drawing \u00b7 watch-list pairs \u00b7 H1 + M15 + H8 \u00b7 closed candles only \u00b7 sample "
                         "GBP/USD H1 story \u00b7 design only until you pick",
           font=fTxt, fill=SHEET_DIM, anchor="lm")

    # ---- section 1: chart
    d.text((margin, 100), "1 \u00b7 THE RULE ON ONE SAMPLE CHART (GBP/USD H1, 61 closed candles, ET times)", font=fC, fill=SHEET_GOLD, anchor="la")
    d.text((margin, 128), "GREY RECTANGLE = TRAILING STRUCTURE (LAST OPPOSITE-COLOUR CANDLE) \u00b7 ORANGE BLOCK = SHIFTED "
                          "STRUCTURE \u00b7 DASHED WHITE = BREAK CLOSE",
           font=fS, fill=SHEET_DIM, anchor="la")
    draw_chart(sheet)
    d = ImageDraw.Draw(sheet, "RGBA")

    # legend under the chart
    y = PANEL_BOT + 16
    for (num, text, col), lines in zip(LEGEND, leg_lines):
        d.ellipse([margin + 2, y - 1, margin + 22, y + 19], outline=col, width=2)
        d.text((margin + 12, y + 9), num, font=M.sfont(11, True), fill=col, anchor="mm")
        yy = y
        f = M.sfont(LEG_PX, False)
        for l in lines:
            d.text((margin + 32, yy), l, font=f, fill=BODY if col == LEG_TXT else col, anchor="la")
            yy += LEG_LH
        y += len(lines) * LEG_LH + 5

    # ---- section 2: options
    d.text((margin, y_sec2), "2 \u00b7 THREE OPTIONS \u2014 WHAT THE PHONE SENDS FOR EACH REVERSAL (same rule in all 3)", font=fC, fill=SHEET_GOLD, anchor="la")
    d.text((margin, y_sec2 + 28), "PHONE NOTIFICATION + HOME PAGE ROW FOR THE SAME EXAMPLE (GBP/USD H1) \u00b7 LONG ALERTS "
                                  "READ THE SAME WITH LONG",
           font=fS, fill=SHEET_DIM, anchor="la")
    for i, opt in enumerate(OPTIONS):
        x0 = margin + i * (col_w + gutter)
        y0 = y_sec2 + 56
        draw_option_card(d, sheet, opt, x0, y0, col_w, card_h)

    # ---- bottom left: what changes
    x0, y0 = margin, y_bottom
    d.rounded_rectangle([x0, y0, x0 + colw_left, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    lx = x0 + pad
    d.text((lx, y0 + pad), "WHAT CHANGES IN ALL OPTIONS (PHONE SERVER)", font=fC, fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, lx, y0 + pad + 24 + 14, RULES, tpx, BODY, colw_left - 2 * pad, tlh, 8)

    # ---- bottom right: open points
    rx0 = margin + colw_left + 20
    d.rounded_rectangle([rx0, y0, W - margin, y0 + panel_h], radius=16, fill=COL_BG, outline=COL_LINE, width=2)
    d.text((rx0 + pad, y0 + pad), "OPEN POINTS FOR YOU", font=fC, fill=SHEET_GOLD, anchor="la")
    M.draw_bullets(d, rx0 + pad, y0 + pad + 24 + 14, OPEN, tpx, BODY, colw_right - 2 * pad, tlh, 8)

    d.text((margin, H - 34), FOOT, font=M.sfont(15, False), fill=SHEET_DIM, anchor="lm")

    out = os.path.join(out_dir, "preview_market_reversal_options.png")
    sheet.save(out)
    print("wrote", out, sheet.size)


def debug():
    r = simulate(CAND)
    for a in r["alerts"]:
        print("ALERT", a["i"], a["kind"], a["dir"], "zone", a["zoneLo"], "-", a["zoneHi"], "breakClose", a["breakClose"], "c", a["candle"]["c"])
        print("   ", alert_body(a))
    for b in r["blocks"]:
        print("BLOCK", b["dir"], "j", b["j"], "from", b["from"], "to", b["to"], "hi", b["hi"], "lo", b["lo"], "end", b["end"], b.get("retestBar"))
    for t in rect_trail(r["rects"]):
        print("TRAIL j", t["j"], "hi", t["hi"], "lo", t["lo"], "i", t["from"], "..", t["to"])


if __name__ == "__main__":
    if "--debug" in sys.argv:
        debug()
    else:
        main()
