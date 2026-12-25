#!/usr/bin/env python3
"""yt_image_features.py - pixel features for the @BTMMHACK YouTube images.

Reads  btmm_desk/out/yt/posts.json and the image files in out/yt/images/.
Writes btmm_desk/out/yt/image_features.json: one entry per image file name.

Needs Pillow and numpy (pip install pillow numpy; on this VM they live in
/tmp/pylibs, run with PYTHONPATH=/tmp/pylibs).

What it measures (no OCR, only colour and geometry):
  kind      chart_dark_tv  dark TradingView chart (slate background)
            chart_dark     other dark chart / dark UI
            chart_light    light MT4/MT5 chart with candles
            diagram        light card with heavy black drawing (box rules)
            light_other    white phone / dashboard / promo screenshot
            other          anything else
  theme     dark / light
  box       for dark TV charts: the gray shaded rectangle (the "box"):
            box_frac (box area / frame), box_y0, box_y1, box_x1 (fractions)
  state     where the newest candles sit against the box:
            above / inside / below / "" (no box)
  up_frac   share of teal (up) candle pixels of all candle pixels
  level_pos for light MT4 charts with black markup: position of the thick
            black level line inside the box (0 = top border, 1 = bottom);
            a line that runs right of the box is the trade "level line"
  break_dir for light charts: last-ink side against the box (up / down / "")
  lines     number of thick horizontal black bands (light markup charts)

Heuristics only. They mark candidates for review; they do not trade.
"""
import argparse
import json
import os
import sys

try:
    import numpy as np
    from PIL import Image
except Exception as exc:  # pragma: no cover
    print("need Pillow and numpy:", exc)
    sys.exit(2)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DEFAULT_DIR = os.path.join(ROOT, "btmm_desk", "out", "yt")


def bands(mask1d, frac, minlen=3, gap=1):
    """Row or column bands where the 1-D fraction stays above frac."""
    idx = np.where(mask1d > frac)[0]
    out = []
    if len(idx) == 0:
        return out
    s = prev = idx[0]
    for i in idx[1:]:
        if i > prev + gap:
            if prev - s + 1 >= minlen:
                out.append((int(s), int(prev)))
            s = i
        prev = i
    if prev - s + 1 >= minlen:
        out.append((int(s), int(prev)))
    return out


def features(path):
    try:
        im = Image.open(path).convert("RGB")
    except Exception as exc:
        return {"kind": "other", "error": str(exc)[:80]}
    w, h = im.size
    if max(w, h) > 1400:
        im.thumbnail((1400, 1400))
    a = np.asarray(im).astype(np.int16)
    H, W, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(2)
    mn = a.min(2)
    sat = mx - mn
    f = {"w": w, "h": h}

    slate = (r < 88) & (g < 92) & (b < 110) & (b - r >= 0) & (b >= 40)
    bright = mx > 225
    dark = mx < 60
    black = mx < 45
    teal = (g - r > 25) & (g > 140) & (b > 90)
    red = (r - g > 45) & (r > 170)

    slate_frac = float(slate.mean())
    bright_frac = float(bright.mean())
    black_frac = float(black.mean())
    sat_frac = float((sat > 70).mean())
    candle_frac = float((teal | red).mean())

    # ---- kind ----
    if slate_frac >= 0.30:
        kind = "chart_dark_tv"
        theme = "dark"
    elif bright_frac >= 0.30 and candle_frac >= 0.006 and black_frac < 0.22 and sat_frac < 0.30:
        kind = "chart_light"
        theme = "light"
    elif bright_frac >= 0.45 and black_frac >= 0.03 and sat_frac < 0.02:
        kind = "diagram"
        theme = "light"
    elif bright_frac >= 0.45:
        kind = "light_other"
        theme = "light"
    elif dark.mean() >= 0.30:
        kind = "chart_dark"
        theme = "dark"
    else:
        kind = "other"
        theme = "light" if bright_frac > dark.mean() else "dark"
    f["kind"] = kind
    f["theme"] = theme

    # ---- dark TV chart: gray box + candles ----
    if kind == "chart_dark_tv":
        gray = (sat < 16) & (mx > 90) & (mx < 135)
        if gray.mean() > 0.005:
            rows = gray.mean(1)
            cols = gray.mean(0)
            rb = bands(rows, rows.max() * 0.45, minlen=8, gap=3)
            cb = bands(cols, cols.max() * 0.45, minlen=8, gap=3)
            if rb and cb:
                y0, y1 = max(rb, key=lambda t: t[1] - t[0])
                x0, x1 = max(cb, key=lambda t: t[1] - t[0])
                if (y1 - y0) >= 0.04 * H and (x1 - x0) >= 0.08 * W:
                    f["box_y0"] = round(y0 / H, 3)
                    f["box_y1"] = round(y1 / H, 3)
                    f["box_x1"] = round(x1 / W, 3)
                    f["box_h"] = round((y1 - y0) / H, 3)
                    f["box_frac"] = round(float(gray[y0:y1 + 1, x0:x1 + 1].mean()) * (y1 - y0) * (x1 - x0) / (H * W), 3)
                    c = teal | red
                    ys, xs = np.where(c)
                    if len(xs):
                        xmax = xs.max()
                        last = ys[xs >= xmax - max(3, W // 120)]
                        ly = float(np.median(last))
                        if ly < y0:
                            f["state"] = "above"
                        elif ly > y1:
                            f["state"] = "below"
                        else:
                            f["state"] = "inside"
                        f["last_y"] = round(ly / H, 3)
        nc = int(teal.sum() + red.sum())
        if nc:
            f["up_frac"] = round(float(teal.sum()) / nc, 2)
            f["candles"] = nc

    # ---- light chart with black markup (box trade cards) ----
    # Markup used by the author on MT4 charts:
    #   frame  = thick black rectangle (the box = the range)
    #   mid    = thick black line inside the box that stops at the right border (50 %)
    #   level  = thick black line that restarts at the right border and runs right
    #            (at the box high, the box low, or an inner level = the trigger line)
    if kind in ("chart_light", "diagram", "light_other", "other") and black_frac >= 0.01:
        blk = black
        rb = bands(blk.mean(1), 0.145, minlen=4)
        lines = []
        for (y0, y1) in rb:
            xs = np.where(blk[y0:y1 + 1].any(0))[0]
            if len(xs) < 0.10 * W:
                continue
            lines.append({"y0": y0, "y1": y1, "x0": int(xs.min()), "x1": int(xs.max()), "thick": y1 - y0 + 1})
        f["lines"] = len([l for l in lines if l["thick"] >= 5])
        f["hline_thick"] = max([l["thick"] for l in lines], default=0)
        cb = bands(blk.mean(0), 0.12, minlen=3)
        vcols = []
        for (x0, x1) in cb:
            ys = np.where(blk[:, x0:x1 + 1].any(1))[0]
            if len(ys) and (ys.max() - ys.min()) >= 0.10 * H:
                vcols.append((x0, x1, int(ys.min()), int(ys.max())))
        vcols = [c for c in vcols if c[1] - c[0] + 1 >= 3]
        box = None
        if len(vcols) >= 2:
            left = vcols[0]
            right = max(vcols[1:], key=lambda c: c[1])
            if right[1] - left[0] >= 0.12 * W:
                box = (left[0], right[1], min(left[2], right[2]), max(left[3], right[3]))
        if box:
            xa, xb, vy0, vy1 = box
            # frame lines: cover the box width (a border may also run right of the box)
            frame = [l for l in lines if l["x0"] <= xa + 14 and l["x1"] >= xb - 14 and l["thick"] >= 5]
            if len(frame) >= 2:
                top, bot = frame[0], frame[-1]
                if bot["y1"] - top["y0"] >= 0.04 * H:
                    ytop, ybot = top["y0"], bot["y1"]
                    f["box_h"] = round((ybot - ytop) / H, 3)
                    f["box_x_frac"] = round((xb - xa) / W, 3)
                    mids = [l for l in frame[1:-1] if 0.38 <= (l["y0"] - ytop) / max(1, ybot - ytop) <= 0.62]
                    inner = [l for l in frame[1:-1] if l not in mids]
                    f["has_mid_line"] = bool(mids)
                    if mids:
                        f["mid_pos"] = round(((mids[0]["y0"] + mids[0]["y1"]) / 2.0 - ytop) / max(1, ybot - ytop), 2)
                    f["inner_lines"] = len(inner)
                    # level lines: thick bands that start at/inside the box and run right of it
                    levels = [l for l in lines if l["x1"] > xb + max(18, 0.10 * (xb - xa)) and l["x0"] <= xb and l["thick"] >= 5
                              and l["y0"] >= ytop - 6 and l["y1"] <= ybot + 30]
                    lv = []
                    for l in levels:
                        lc = (l["y0"] + l["y1"]) / 2.0
                        rel = round((lc - ytop) / max(1, ybot - ytop), 2)
                        side = "top" if rel < 0.15 else ("bottom" if rel > 0.85 else "inside")
                        lv.append({"pos": rel, "side": side, "y": int(lc)})
                    lv.sort(key=lambda d: d["y"])
                    f["level_lines"] = lv
                    if lv:
                        f["has_level_line"] = True
                        f["level_pos"] = lv[0]["pos"]
                        f["level_side"] = lv[0]["side"]
                    else:
                        f["has_level_line"] = False
    return f


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=DEFAULT_DIR)
    args = ap.parse_args(argv)
    d = args.dir
    posts = json.load(open(os.path.join(d, "posts.json"), encoding="utf-8"))["posts"]
    feats = {}
    for p in posts:
        for im in p.get("local_images") or []:
            base = os.path.basename(im)
            fp = os.path.join(d, "images", base)
            if base in feats or not os.path.exists(fp):
                continue
            feats[base] = features(fp)
    json.dump(feats, open(os.path.join(d, "image_features.json"), "w", encoding="utf-8"), indent=1)
    from collections import Counter
    c = Counter(v.get("kind") for v in feats.values())
    print("images:", len(feats), dict(c.most_common()))
    tv = [v for v in feats.values() if v.get("kind") == "chart_dark_tv"]
    print("dark TV: with box", sum(1 for v in tv if "box_h" in v), "| states", dict(Counter(v.get("state", "") for v in tv if "box_h" in v)))
    print("light charts:", sum(1 for v in feats.values() if v.get("kind") == "chart_light"),
          "| with level line:", sum(1 for v in feats.values() if v.get("has_level_line")),
          "| level side:", dict(Counter(v.get("level_side", "") for v in feats.values() if v.get("level_side"))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
