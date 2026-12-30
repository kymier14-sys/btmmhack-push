#!/usr/bin/env python3
"""Add the BTMMHACK company logo (same vector paths as
res/drawable/ic_company_logo.xml) to a wallpaper corner.

Usage: python3 btmm_desk/tools/make_wallpaper_logo.py [src] [dst] [corner] [width_px]
Corner: tr (default), tl, br, bl. The center is never touched.
"""
import math
import sys

from PIL import Image, ImageDraw, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else "wallpapers/btmm-ribbon-light.jpg"
DST = sys.argv[2] if len(sys.argv) > 2 else "wallpapers/btmm-ribbon-light-logo.jpg"
CORNER = sys.argv[3] if len(sys.argv) > 3 else "tr"
LOGO_W = int(sys.argv[4]) if len(sys.argv) > 4 else 62

ORANGE = (241, 90, 36, 255)   # #F15A24
BLUE = (43, 169, 224, 255)    # #2BA9E0
NAVY = (14, 44, 94, 255)      # #0E2C5E
WHITE = (255, 255, 255, 255)

# Vector paths, viewport 78 x 68 (ic_company_logo.xml).
ORANGE_LINE = [(27.5, 34.5), (49.5, 12.0), (56.0, 31.0), (67.0, 11.5)]
ORANGE_ARROW = [(70.5, 5.2), (70.7, 13.6), (63.3, 9.4)]
BLUE_LINE = [(21.5, 58.5), (46.5, 28.5), (56.0, 52.0), (69.0, 27.5)]
BLUE_ARROW = [(72.5, 21.0), (72.5, 29.4), (65.5, 25.6)]
BARS = [
    (NAVY, [(5.8, 35.0), (13.8, 35.0), (12.2, 50.3), (4.2, 50.3)]),
    (ORANGE, [(14.4, 22.9), (18.8, 22.9), (18.6, 30.2), (14.1, 30.2)]),
    (BLUE, [(17.8, 31.4), (22.4, 31.4), (21.4, 40.3), (16.8, 40.3)]),
    (ORANGE, [(25.5, 24.5), (34.5, 24.5), (33.0, 39.0), (24.0, 39.0)]),
    (NAVY, [(18.0, 44.5), (29.0, 44.5), (25.8, 64.0), (15.2, 64.0)]),
]


def stroke_polyline(draw, pts, width, fill, unit):
    """Stroke a polyline with butt caps and miter joins (like the Android vector)."""
    p = [(x * unit, y * unit) for x, y in pts]
    half = width * unit / 2.0
    normals = []
    for i in range(len(p) - 1):
        dx, dy = p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]
        length = math.hypot(dx, dy)
        nx, ny = -dy / length, dx / length
        normals.append((nx, ny))
        a, b = p[i], p[i + 1]
        draw.polygon([
            (a[0] + nx * half, a[1] + ny * half),
            (b[0] + nx * half, b[1] + ny * half),
            (b[0] - nx * half, b[1] - ny * half),
            (a[0] - nx * half, a[1] - ny * half),
        ], fill=fill)
    for i in range(1, len(p) - 1):
        n1, n2 = normals[i - 1], normals[i]
        dot = n1[0] * n2[0] + n1[1] * n2[1]
        k = half / (1.0 + dot)
        vx, vy = p[i]
        mx, my = vx + (n1[0] + n2[0]) * k, vy + (n1[1] + n2[1]) * k
        draw.polygon([
            (vx + n1[0] * half, vy + n1[1] * half),
            (mx, my),
            (vx + n2[0] * half, vy + n2[1] * half),
        ], fill=fill)


def render_logo(target_w):
    """Render the logo badge at target_w pixels wide, 8x supersampled."""
    sup = 8
    unit = target_w * sup / 78.0
    size = (int(round(78 * unit)), int(round(68 * unit)))
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # White rounded badge, radius 11.
    d.rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=11 * unit, fill=WHITE)
    stroke_polyline(d, ORANGE_LINE, 6.2, ORANGE, unit)
    d.polygon([(x * unit, y * unit) for x, y in ORANGE_ARROW], fill=ORANGE)
    stroke_polyline(d, BLUE_LINE, 5.4, BLUE, unit)
    d.polygon([(x * unit, y * unit) for x, y in BLUE_ARROW], fill=BLUE)
    for color, quad in BARS:
        d.polygon([(x * unit, y * unit) for x, y in quad], fill=color)
    final = (target_w, int(round(target_w * 68 / 78)))
    return layer.resize(final, Image.LANCZOS)


def main():
    bg = Image.open(SRC).convert("RGB")
    W, H = bg.size
    logo = render_logo(LOGO_W)
    lw, lh = logo.size
    mx, my = 26, 88  # edge margins; top margin clears the phone status bar
    x = mx if CORNER in ("tl", "bl") else W - mx - lw
    y = my if CORNER in ("tl", "tr") else H - my - lh

    # Soft drop shadow so the white badge reads on the light wallpaper.
    pad = 14
    shadow = Image.new("RGBA", (lw + 2 * pad, lh + 2 * pad), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((pad + 1, pad + 3, pad + lw - 2, pad + lh - 1),
                         radius=12, fill=(40, 30, 80, 70))
    shadow = shadow.filter(ImageFilter.GaussianBlur(5))

    patch = bg.crop((x - pad, y - pad, x + lw + pad, y + lh + pad)).convert("RGBA")
    patch = Image.alpha_composite(patch, shadow)
    patch.alpha_composite(logo, (pad, pad))
    out = bg.copy()
    out.paste(patch.convert("RGB"), (x - pad, y - pad))
    out.save(DST, "JPEG", quality=95, subsampling=0, optimize=True)
    print(f"{DST}: {out.size[0]}x{out.size[1]}, logo {lw}x{lh} at ({x},{y}) corner={CORNER}")


if __name__ == "__main__":
    main()
