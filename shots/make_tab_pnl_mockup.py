#!/usr/bin/env python3
"""Mockup of the v3.74 floating screen tab with open trade P/L (proposal)."""
from PIL import Image, ImageDraw, ImageFont

W, H = 1600, 1200
BG = (13, 11, 24)
INK = (241, 238, 255)
DIM = (167, 159, 200)
FAINT = (142, 134, 172)
CARD = (24, 20, 43)
LINE = (44, 37, 71)
GREEN = (5, 150, 105)
RED = (220, 38, 38)
TAB_BG = (253, 253, 255)
TAB_LINE = (213, 219, 230)
TAB_INK = (15, 27, 45)
TAB_DIM = (91, 107, 128)
DOT = (30, 163, 90)


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except Exception:
        return ImageFont.load_default()


def draw_tab(img, x, y, s, pair="DOW", tf="M15", pnl=None, pnl_color=RED, side="R"):
    """Draw one edge tab at scale s (1 sp/dp = s px). side R = docked on the right screen edge."""
    d = ImageDraw.Draw(img)
    w, h = 28 * s, 56 * s
    rad = 12 * s
    corners = (True, False, False, True) if side == "R" else (False, True, True, False)
    d.rounded_rectangle([x, y, x + w - 1, y + h - 1], radius=rad, corners=corners, fill=TAB_BG,
                        outline=TAB_LINE, width=max(1, int(round(0.8 * s))))
    cx = x + w / 2
    r = 2.1 * s
    d.ellipse([cx - r, y + 10.5 * s - r, cx + r, y + 10.5 * s + r], fill=DOT)
    if pnl is None:
        d.text((cx, y + 27 * s), pair, font=font(round(7.4 * s)), fill=TAB_INK, anchor="ms")
        if tf:
            d.text((cx, y + 38 * s), tf, font=font(round(6.2 * s)), fill=TAB_DIM, anchor="ms")
        return
    # Three lines: pair, time frame, colored P/L (auto-fit to the tab width).
    d.text((cx, y + 22 * s), pair, font=font(round(7.2 * s)), fill=TAB_INK, anchor="ms")
    d.text((cx, y + 32.5 * s), tf, font=font(round(5.6 * s)), fill=TAB_DIM, anchor="ms")
    size = 6.4 * s
    maxw = 23.5 * s
    while size > 3.8 * s:
        f = font(max(6, round(size)))
        if d.textlength(pnl, font=f) <= maxw:
            break
        size -= 0.25 * s
    d.text((cx, y + 45 * s), pnl, font=font(max(6, round(size))), fill=pnl_color, anchor="ms")


def wrap(d, text, f, maxw):
    out, cur = [], ""
    for word in text.split():
        cand = (cur + " " + word).strip()
        if d.textlength(cand, font=f) <= maxw:
            cur = cand
        else:
            if cur:
                out.append(cur)
            cur = word
    if cur:
        out.append(cur)
    return out


def main():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    d.text((56, 40), "Floating screen tab  ·  open trade P/L", font=font(42), fill=INK)
    d.text((56, 104), "The small edge tab of a pair shows the live profit or loss of the open trade on that pair. Every pair works the same.",
           font=font(23), fill=DIM)

    # ---------------- Left: phone screen edge (right edge), scale 5 ----------------
    sx, sy, sw, sh = 56, 168, 520, 700
    d.rounded_rectangle([sx, sy, sx + sw, sy + sh], radius=26, fill=(18, 15, 34), outline=LINE, width=2)
    grid = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for gx in range(0, sw, 52):
        gd.line([(gx, 0), (gx, sh)], fill=(34, 211, 238, 42), width=3)
    for gy in range(0, sh, 52):
        gd.line([(0, gy), (sw, gy)], fill=(34, 211, 238, 42), width=3)
    gd.line([(sw - 142, 0), (sw - 142, sh)], fill=(34, 211, 238, 110), width=5)
    gd.line([(0, sh - 165), (sw, sh - 165)], fill=(34, 211, 238, 110), width=5)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw - 1, sh - 1], radius=26, fill=255)
    img.paste(grid, (sx, sy), Image.composite(grid.split()[3], Image.new("L", (sw, sh), 0), mask))
    s = 5
    tw = 28 * s
    draw_tab(img, sx + sw - tw, sy + 96, s, pair="BTC", tf="M1", pnl=None, side="R")
    draw_tab(img, sx + sw - tw, sy + 392, s, pair="DOW", tf="M15", pnl="-$660.30", pnl_color=RED, side="R")
    d.text((sx, sy + sh + 22), "On the phone screen (right edge)", font=font(22), fill=INK)
    d.text((sx, sy + sh + 54), "BTC tab (no trade) keeps the time frame.", font=font(20), fill=DIM)
    d.text((sx, sy + sh + 82), "DOW tab adds the colored P/L line.", font=font(20), fill=DIM)

    # ---------------- Right: zoomed tab states, scale 7 ----------------
    zs = 7
    tw = 28 * zs
    zy = 150
    gap = 74
    x0 = 640
    states = [
        ("BTC", "M1", None, None, "No open trade", "Same as now: pair and time frame."),
        ("DOW", "M15", "-$660.30", RED, "Open trade, loss", "DOW SELL 2 lots. Live P/L in red."),
        ("DOW", "M15", "+$125.40", GREEN, "Open trade, profit", "Live P/L in green."),
    ]
    for i, (pair, tf, pnl, col, title, sub) in enumerate(states):
        x = x0 + i * (tw + gap)
        draw_tab(img, x, zy, zs, pair=pair, tf=tf, pnl=pnl, pnl_color=col if col else RED, side="R")
        cy = zy + 56 * zs + 28
        d.text((x, cy), title, font=font(24), fill=INK)
        lines = wrap(d, sub, font(19), tw + 44)
        for k, ln in enumerate(lines[:2]):
            d.text((x, cy + 34 + k * 25), ln, font=font(19), fill=DIM)

    # ---------------- Notes card ----------------
    nx, ny, nw, nh = 628, 696, W - 52 - 628, 404
    d.rounded_rectangle([nx, ny, nx + nw, ny + nh], radius=20, fill=CARD, outline=LINE, width=2)
    d.text((nx + 28, ny + 24), "How it works", font=font(26), fill=INK)
    notes = [
        "When the E8 SIM account has an open position on the tab's pair, the P/L shows on that tab (Pair Chart and MM Cycle Guide tabs).",
        "Green = profit, red = loss, grey = flat. The tab stays 28 x 56 dp and looks the same in every other way.",
        "The card behind the tab does not change. Tabs without an open trade, NEWS and PLAN tabs stay exactly as they are now.",
        "The value is the live E8 profit or loss (same as the trade panel POSITIONS list, read only, no order). It updates about every 30 s.",
        "The P/L line goes under the time frame. It shrinks to fit the tab width, for example -$660.30 or +$12.40.",
    ]
    yy = ny + 70
    for n in notes:
        lines = wrap(d, n, font(20), nw - 84)
        for k, ln in enumerate(lines):
            if k == 0:
                d.text((nx + 28, yy), "-", font=font(20), fill=DIM)
            d.text((nx + 50, yy), ln, font=font(20), fill=DIM)
            yy += 27
        yy += 7

    d.text((56, H - 46), "Proposal for app v3.74  ·  tab size stays 28 x 56 dp  ·  not built yet", font=font(20), fill=FAINT)

    out = "/workspace/chats/b2141b6a7fc12018f2c5b1eb/shots/tab_pnl_mockup.png"
    img.save(out)
    print("saved", out, img.size)


if __name__ == "__main__":
    main()
