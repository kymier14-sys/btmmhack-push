#!/usr/bin/env python3
"""Build the NSDQ 90-minute box + round-100 breakout illustration PDF (3 pages).

Needs matplotlib and reportlab (not in the system Python; run with a venv that has them):
    /tmp/pdfvenv/bin/python btmm_desk/scripts/make_nsdq_box_pdf.py

Inputs : data/nsdq_5m.json, out/nsdq_5m_box_trades.csv, out/nsdq_5m_box_summary.json
Outputs: out/figs/nsdq_box_example.png, out/figs/nsdq_box_equity.png, out/figs/nsdq_box_monthly.png
         out/nsdq_box_strategy_illustration.pdf
"""
import csv
import json
import statistics
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch, Rectangle
from matplotlib.ticker import FuncFormatter

from PIL import Image
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as pdfcanvas

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data" / "nsdq_5m.json"
TRADES = ROOT / "out" / "nsdq_5m_box_trades.csv"
SUMMARY = ROOT / "out" / "nsdq_5m_box_summary.json"
FIGS = ROOT / "out" / "figs"
PDF = ROOT / "out" / "nsdq_box_strategy_illustration.pdf"

# ---------------------------------------------------------------- fonts / colors
FDIR = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
pdfmetrics.registerFont(TTFont("DJV", str(FDIR / "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("DJV-B", str(FDIR / "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFont(TTFont("DJV-O", str(FDIR / "DejaVuSans-Oblique.ttf")))

NAVY = HexColor("#0B2545")
INK = HexColor("#1B2A3A")
MUTED = HexColor("#5A6B7C")
TEAL = HexColor("#0E8F9A")
TEAL_D = HexColor("#0A6B74")
RED = HexColor("#C93B4B")
GREEN_D = HexColor("#1E8E4A")
AMBER = HexColor("#B9770E")
AMBER_BG = HexColor("#FFF6E2")
AMBER_EDGE = HexColor("#E9C77B")
CARD = HexColor("#FFFFFF")
BORDER = HexColor("#D6DFE9")
BG = HexColor("#F3F6FA")
PALE_TEAL = HexColor("#E7F4F5")
PALE_BLUE = HexColor("#EAF1FA")
WHITE_SOFT = HexColor("#D7E3F4")

M_UP = "#0E8F9A"
M_DOWN = "#D64550"
M_ORANGE = "#D98A00"
M_GREY = "#9AA7B8"
M_TP = "#1E9E4A"
M_SL = "#C93B4B"
M_NAVY = "#0B2545"


def ts_utc(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


def load_trades():
    rows = []
    with open(TRADES, newline="") as f:
        for r in csv.DictReader(f):
            for k in ("boxHigh", "boxLow", "level", "entry", "sl", "tp", "riskPts", "netPts", "R"):
                r[k] = float(r[k])
            rows.append(r)
    return rows


def sample_stats(rows):
    n = len(rows)
    nets = [r["netPts"] for r in rows]
    wins = [x for x in nets if x > 0]
    losses = [x for x in nets if x <= 0]
    gw = sum(wins)
    gl = sum(x for x in nets if x < 0)
    return {"n": n, "win": 100.0 * len(wins) / n if n else 0.0, "avg": statistics.mean(nets) if n else 0.0,
            "tot": sum(nets), "pf": (gw / abs(gl)) if gl else 0.0,
            "tp": sum(1 for r in rows if r["result"] == "TP"), "sl": sum(1 for r in rows if r["result"] == "SL"),
            "time": sum(1 for r in rows if r["result"] == "TIME")}


def last_loss_streak(rows):
    st = mx = 0
    for r in rows:
        st = st + 1 if r["netPts"] <= 0 else 0
        mx = max(mx, st)
    return mx


# ---------------------------------------------------------------- charts
def make_box_chart(out_png, date_str="2026-12-16"):
    raw = json.loads(DATA.read_text())
    C = sorted(raw["candles"], key=lambda c: c["t"])
    ts0 = ts_utc(date_str + " 12:00")
    ts1 = ts_utc(date_str + " 21:00")
    bars = [c for c in C if ts0 <= c["t"] < ts1]
    trades = [r for r in load_trades() if r["date"] == date_str]
    boxes = []
    for s in range(0, len(bars) - 17, 18):
        seg = bars[s:s + 18]
        boxes.append({"x0": s, "x1": s + 17, "H": max(b["h"] for b in seg), "L": min(b["l"] for b in seg)})

    fig, ax = plt.subplots(figsize=(7.6, 4.55), dpi=220)
    ymin = min(b["l"] for b in bars)
    ymax = max(b["h"] for b in bars)
    lo100 = int((ymin - 30) // 100 * 100)
    hi100 = int(((ymax + 30) // 100 + 1) * 100)
    y_lo, y_hi = lo100 - 14.0, hi100 + 14.0
    ax.set_xlim(-1.0, 114.5)
    ax.set_ylim(y_lo, y_hi)
    ax.set_facecolor("white")

    # session shading 13:30-20:00 UTC (bars 18..95)
    ax.axvspan(17.5, 95.5, color="#FFF4D8", zorder=0)
    ax.text(56.5, y_hi - 38, "New York session 13:30-20:00 UTC", ha="center", va="center",
            fontsize=7.6, color="#8C6200", fontweight="bold", zorder=2)

    # boxes
    for bx in boxes:
        ax.add_patch(Rectangle((bx["x0"] - 0.5, y_lo), 18, y_hi - y_lo,
                               facecolor="#DCE8F7", edgecolor="none", alpha=0.62, zorder=1))
        ax.axvline(bx["x0"] - 0.5, color="#7C8BA1", ls=(0, (2, 3)), lw=0.9, zorder=2)
    ax.axvline(107.5, color="#7C8BA1", ls=(0, (2, 3)), lw=0.9, zorder=2)

    # round-100 levels across the NY window
    for lv in range(lo100, hi100 + 1, 100):
        ax.plot([17.5, 107.5], [lv, lv], color=M_ORANGE, ls=(0, (1.5, 2.6)), lw=1.05, zorder=2.4)
        ax.text(108.2, lv, f"{lv:,}", fontsize=6.8, color="#A56600", va="center", ha="left", fontweight="bold")

    # reference box High/Low lines through the next box
    last_x1 = boxes[-1]["x1"]
    for i in range(1, len(boxes)):
        prev, cur = boxes[i - 1], boxes[i]
        for lvl, tag in ((prev["H"], "H"), (prev["L"], "L")):
            near = min(lvl % 100.0, 100.0 - lvl % 100.0) <= 10.0
            col = M_UP if near else M_GREY
            ax.plot([cur["x0"] - 0.5, cur["x1"] + 0.5], [lvl, lvl], color=col, lw=2.0 if near else 1.15,
                    zorder=3.2, solid_capstyle="butt")
            if near:
                txt = f"Box {tag} {lvl:,.1f} - near {int(round(lvl / 100.0) * 100):,}"
                bb = dict(boxstyle="round,pad=0.14", fc="white", ec="none", alpha=0.72)
                if cur["x1"] == last_x1:
                    ax.text(cur["x1"] - 4.0, lvl + 4.0, txt, fontsize=5.9, color="#0A6B74", ha="right", va="bottom",
                            fontweight="bold", zorder=8, bbox=bb)
                elif cur["x0"] == 72 and tag == "H":
                    ax.text(cur["x0"] + 0.6, lvl - 4.0, txt, fontsize=5.9, color="#0A6B74", ha="left", va="top",
                            fontweight="bold", zorder=8, bbox=bb)
                else:
                    ax.text(cur["x0"] + 0.6, lvl + 4.0, txt, fontsize=5.9, color="#0A6B74", ha="left", va="bottom",
                            fontweight="bold", zorder=8, bbox=bb)

    # candles
    for i, b in enumerate(bars):
        up = b["c"] >= b["o"]
        col = M_UP if up else M_DOWN
        ax.plot([i, i], [b["l"], b["h"]], color=col, lw=0.8, zorder=4)
        lo, hi = min(b["o"], b["c"]), max(b["o"], b["c"])
        hgt = max(hi - lo, (ymax - ymin) * 0.0016)
        ax.add_patch(Rectangle((i - 0.34, lo), 0.68, hgt, facecolor=col, edgecolor=col, lw=0.3, zorder=5))

    # trades
    offs = {"14:45": (-90, -24), "16:00": (10, -26), "18:35": (-70, 44)}
    roffs = {"14:45": (12, 2), "16:00": (12, 14), "18:35": (-12, 16)}
    for r in trades:
        i0 = (ts_utc(r["entry_time"]) - ts0) // 300
        i1 = (ts_utc(r["exit_time"]) - ts0) // 300
        entry, sl, tp, net = r["entry"], r["sl"], r["tp"], r["netPts"]
        long = r["dir"] == "long"
        col = M_UP if long else M_DOWN
        hhmm = r["entry_time"][11:]
        ax.plot(i0, entry, marker="^" if long else "v", ms=9.5, color=col, mec="white", mew=0.9, zorder=9.5)
        dx, dy = offs.get(hhmm, (9, 14 if long else -22))
        ax.annotate(("BUY " if long else "SELL ") + f"{entry:,.2f}", xy=(i0, entry), xytext=(dx, dy),
                    textcoords="offset points", fontsize=7.3, fontweight="bold", color=col, zorder=10,
                    bbox=dict(boxstyle="round,pad=0.26", fc="white", ec=col, lw=0.7, alpha=0.92))
        ax.plot([i0, i1], [entry, entry], color="#3B6EA5", lw=1.0, zorder=6)
        i_ext = min(i1 + 8, 107.5)
        ax.plot([i0, i_ext], [tp, tp], color=M_TP, lw=1.7, ls=(0, (4, 2)), zorder=7)
        ax.plot([i0, i_ext], [sl, sl], color=M_SL, lw=1.7, ls=(0, (4, 2)), zorder=7)
        res = r["result"]
        ex = tp if res == "TP" else sl if res == "SL" else entry + (1 if long else -1) * (net + 2.0)
        ax.plot(i1, ex, marker="o", ms=5.0, color="white", mec=col, mew=1.4, zorder=9.6)
        rdx, rdy = roffs.get(hhmm, (10, 10))
        ax.annotate(f"{res} {net:+.0f} pts", xy=(i1, ex), xytext=(rdx, rdy), textcoords="offset points",
                    ha="right" if hhmm == "18:35" else "left", fontsize=6.9, fontweight="bold", color="#1E8E4A" if net > 0 else "#A3283A", zorder=10,
                    bbox=dict(boxstyle="round,pad=0.24", fc="#EAF7EE" if net > 0 else "#FDECEE", ec="#9ED3AE" if net > 0 else "#E7A3AD", lw=0.5, alpha=0.96))

    # axes
    ax.set_xticks([0, 18, 36, 54, 72, 90, 108])
    ax.set_xticklabels(["12:00", "13:30", "15:00", "16:30", "18:00", "19:30", "21:00"], fontsize=7.4, color="#32465A")
    ax.set_xlabel("UTC time - 5-minute candles, 16 Dec 2026", fontsize=7.8, color="#32465A", labelpad=3)
    ax.yaxis.set_major_formatter(FuncFormatter(lambda v, p: f"{v:,.0f}"))
    ax.tick_params(axis="y", labelsize=7.2, colors="#32465A")
    ax.tick_params(axis="x", length=0)
    ax.set_ylabel("NSDQ points", fontsize=7.8, color="#32465A", labelpad=3)
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8, zorder=0)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")

    handles = [
        Patch(facecolor="#DCE8F7", edgecolor="#9FB3C8", label="90-minute box"),
        Line2D([0], [0], color=M_UP, lw=2.0, label="Box edge near whole 100"),
        Line2D([0], [0], color=M_GREY, lw=1.3, label="Box edge not near 100"),
        Line2D([0], [0], color=M_ORANGE, lw=1.3, ls=(0, (1.5, 2.4)), label="Round 100 level"),
        Line2D([0], [0], color=M_SL, lw=1.6, ls=(0, (4, 2)), label="Stop 80 pts"),
        Line2D([0], [0], color=M_TP, lw=1.6, ls=(0, (4, 2)), label="Target 20 pts"),
    ]
    fig.legend(handles=handles, loc="lower center", bbox_to_anchor=(0.5, -0.005), ncol=6, frameon=False,
               fontsize=7.0, handlelength=1.7, columnspacing=1.05)
    fig.tight_layout(rect=(0, 0.055, 1, 1))
    fig.savefig(out_png, facecolor="white", bbox_inches="tight", pad_inches=0.03)
    plt.close(fig)


def make_equity_chart(out_png, rows):
    fig, ax = plt.subplots(figsize=(7.0, 3.05), dpi=220)
    nets = [r["netPts"] for r in rows]
    cum = [0.0]
    for x in nets:
        cum.append(cum[-1] + x)
    xs = list(range(1, len(rows) + 1))
    peak = 0.0
    runmax = []
    for v in cum[1:]:
        peak = max(peak, v)
        runmax.append(peak)
    ax.fill_between(xs, cum[1:], runmax, color="#D64550", alpha=0.16, lw=0, label="Drawdown from peak")
    ax.plot(xs, cum[1:], color=M_NAVY, lw=2.0, zorder=3, label="Cumulative net points")
    split = sum(1 for r in rows if r["date"] < "2026-11-01")
    ax.axvline(split + 0.5, color="#7C8BA1", ls=(0, (3, 3)), lw=1.0, zorder=2)
    top = max(cum) * 1.17
    ax.text(split / 2.0, top, "TRAIN  Aug - Oct", ha="center", va="top", fontsize=7.6, color="#32465A", fontweight="bold")
    ax.text(split + (len(rows) - split) / 2.0, top, "TEST  Nov - Dec", ha="center", va="top", fontsize=7.6, color="#32465A", fontweight="bold")
    ax.plot(xs[-1], cum[-1], marker="o", ms=5, color=M_UP, mec="white", mew=1.0, zorder=5)
    ax.annotate(f"+{cum[-1]:.0f} pts", xy=(xs[-1], cum[-1]), xytext=(-3, -14), textcoords="offset points",
                ha="right", va="top", fontsize=8.4, fontweight="bold", color="#0A6B74")
    for i, r in enumerate(rows):
        if r["netPts"] < 0:
            ax.plot(xs[i], cum[i + 1], marker="o", ms=3.1, color=M_DOWN, mec="none", zorder=4)
    ax.axhline(0, color="#9FB0C2", lw=0.8)
    ax.set_xlim(0, len(rows) + 1)
    ax.set_ylim(min(cum) - 18, max(cum) * 1.30)
    ax.set_xlabel("Trade number (in entry order)", fontsize=7.6, color="#32465A")
    ax.set_ylabel("Net points", fontsize=7.6, color="#32465A")
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8)
    ax.tick_params(labelsize=7.0, colors="#32465A")
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")
    ax.legend(loc="lower right", frameon=False, fontsize=6.8, handlelength=1.6)
    fig.tight_layout(pad=0.3)
    fig.savefig(out_png, facecolor="white", bbox_inches="tight", pad_inches=0.03)
    plt.close(fig)


def make_monthly_chart(out_png, rows):
    months = defaultdict(float)
    for r in rows:
        months[r["date"][:7]] += r["netPts"]
    keys = sorted(months)
    names = {"2026-08": "Aug", "2026-09": "Sep", "2026-10": "Oct", "2026-11": "Nov", "2026-12": "Dec"}
    vals = [months[k] for k in keys]
    fig, ax = plt.subplots(figsize=(3.4, 2.05), dpi=220)
    cols = [M_UP if v >= 0 else M_DOWN for v in vals]
    bars = ax.bar([names.get(k, k) for k in keys], vals, color=cols, width=0.62, zorder=3)
    for b, v in zip(bars, vals):
        ax.text(b.get_x() + b.get_width() / 2, v + (8 if v >= 0 else -8), f"{v:+.0f}", ha="center",
                va="bottom" if v >= 0 else "top", fontsize=6.9, color="#1B2A3A", fontweight="bold")
    ax.axhline(0, color="#9FB0C2", lw=0.8)
    ax.set_ylim(min(vals) - 40, max(vals) + 40)
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8, zorder=0)
    ax.tick_params(labelsize=7.0, colors="#32465A")
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")
    ax.set_ylabel("Net points", fontsize=7.0, color="#32465A")
    fig.tight_layout(pad=0.3)
    fig.savefig(out_png, facecolor="white", bbox_inches="tight", pad_inches=0.03)
    plt.close(fig)


# ---------------------------------------------------------------- reportlab helpers
def wrap(text, font, size, maxw):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def para(c, x, y, w, text, font="DJV", size=9.0, lead=12.0, color=INK, align="left"):
    c.setFont(font, size)
    c.setFillColor(color)
    for ln in wrap(text, font, size, w):
        if align == "center":
            c.drawCentredString(x + w / 2.0, y, ln)
        elif align == "right":
            c.drawRightString(x + w, y, ln)
        else:
            c.drawString(x, y, ln)
        y -= lead
    return y


def card(c, x, y, w, h, fill=CARD, stroke=BORDER, r=7, lw=0.8):
    c.setFillColor(fill)
    c.setStrokeColor(stroke)
    c.setLineWidth(lw)
    c.roundRect(x, y, w, h, r, stroke=1, fill=1)


def heading(c, x, y, text, size=10.5, color=TEAL, font="DJV-B"):
    c.setFont(font, size)
    c.setFillColor(color)
    c.drawString(x, y, text.upper())


def header(c, W, H, title, subtitle, tag1="EXPERIMENTAL STRATEGY ILLUSTRATION", tag2="NSDQ 5-MINUTE CHART  |  DEC 2026"):
    c.setFillColor(NAVY)
    c.rect(0, H - 76, W, 76, stroke=0, fill=1)
    c.setFillColor(TEAL)
    c.rect(0, H - 79, W, 3, stroke=0, fill=1)
    c.setFillColor(white)
    c.setFont("DJV-B", 21)
    c.drawString(32, H - 37, title)
    c.setFillColor(WHITE_SOFT)
    c.setFont("DJV", 9.8)
    c.drawString(32, H - 57, subtitle)
    c.setFont("DJV-B", 7.8)
    c.setFillColor(HexColor("#7FD4DA"))
    c.drawRightString(W - 32, H - 30, tag1)
    c.setFont("DJV", 7.8)
    c.setFillColor(WHITE_SOFT)
    c.drawRightString(W - 32, H - 45, tag2)


def footer(c, W, page, total=3):
    c.setStrokeColor(BORDER)
    c.setLineWidth(0.6)
    c.line(32, 30, W - 32, 30)
    c.setFont("DJV", 7.2)
    c.setFillColor(MUTED)
    c.drawString(32, 19, "BTMM desk research  |  simulated in-sample results  |  not financial advice  |  no orders are placed by this desk")
    c.drawRightString(W - 32, 19, f"Page {page} of {total}")


def draw_image_fit(c, path, x, y, w, h):
    """Draw the image inside the box (x, y, w, h), keeping its aspect ratio, centered."""
    iw, ih = Image.open(path).size
    ar = iw / ih
    if w / h > ar:
        dw, dh = h * ar, h
    else:
        dw, dh = w, w / ar
    c.drawImage(str(path), x + (w - dw) / 2.0, y + (h - dh) / 2.0, dw, dh, mask="auto")


def step(c, x, y, w, num, title, text, num_color=TEAL, title_size=9.6, text_size=8.6, lead=11.3, gap=9.0):
    c.setFillColor(num_color)
    c.circle(x + 8, y - 3.2, 8.2, stroke=0, fill=1)
    c.setFillColor(white)
    c.setFont("DJV-B", 8.6)
    c.drawCentredString(x + 8, y - 6.1, str(num))
    c.setFont("DJV-B", title_size)
    c.setFillColor(INK)
    c.drawString(x + 23, y - 6.5, title)
    yy = y - 6.5 - title_size - 3.6
    yy = para(c, x + 23, yy, w - 23, text, font="DJV", size=text_size, lead=lead, color=INK)
    return yy - gap


def swatch(c, x, y, kind, color):
    if kind == "rect":
        c.setFillColor(color)
        c.rect(x, y - 4, 16, 9, stroke=0, fill=1)
    elif kind == "line":
        c.setStrokeColor(color)
        c.setLineWidth(2.0)
        c.line(x, y, x + 16, y)
    elif kind == "dash":
        c.setStrokeColor(color)
        c.setLineWidth(1.7)
        c.setDash(4, 2)
        c.line(x, y, x + 16, y)
        c.setDash()
    elif kind == "dot":
        c.setStrokeColor(color)
        c.setLineWidth(1.4)
        c.setDash(1.5, 2.4)
        c.line(x, y, x + 16, y)
        c.setDash(1.5, 2.4)
        c.setDash()


# ---------------------------------------------------------------- pages
def page1(c, W, H, rows, s_all, figs):
    c.setFillColor(BG)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    header(c, W, H, "NSDQ 90-Minute Box + Round-100 Breakout",
           "A 5-minute NASDAQ strategy: 90-minute boxes, psychological round numbers, a thin but tested edge")

    # ---- left column: the rules
    x, w = 32, 262
    heading(c, x, 492, "The setup in 6 steps")
    y = 474
    y = step(c, x, y, w, 1, "Draw the 90-minute boxes",
             "Use the UTC midnight grid: 00:00-01:30, 01:30-03:00, ... 16 boxes a day. A clean box has 18 five-minute candles.")
    y = step(c, x, y, w, 2, "Mark the box High and Low",
             "When a box closes, draw horizontal lines at its High and Low. These two levels are the trigger lines for the NEXT box.")
    y = step(c, x, y, w, 3, "Use psychological numbers",
             "Round numbers are whole 100s (26,000, 26,100, ...). Only trade a box edge that sits within 10 points of one.")
    y = step(c, x, y, w, 4, "Wait for the New York window",
             "Signals are valid only between 13:30 and 20:00 UTC. Skip every other hour.")
    y = step(c, x, y, w, 5, "Trade the first breakout close",
             "First 5m candle to close above the Box High = BUY. First 5m close below the Box Low = SELL. One trade per box.")
    y = step(c, x, y, w, 6, "Manage the trade by numbers",
             "Stop 80 points, target 20 points. If neither is hit, exit at the close of the same box. Test cost: 2 points.")

    # example card
    ex_y = 54
    card(c, x, ex_y, w, 92, fill=PALE_TEAL, stroke=HexColor("#BFE3E6"))
    c.setFont("DJV-B", 7.6)
    c.setFillColor(TEAL_D)
    c.drawString(x + 10, ex_y + 78, "EXAMPLE - 16 DEC 2026, 18:35 UTC (BUY)")
    para(c, x + 10, ex_y + 64, w - 20,
         "Box High 26,095.67 sits 4.3 points from 26,100. A 5-minute candle closes at 26,122.57. Buy. Stop 26,042.57, target 26,142.57. Target hits 10 minutes later: +18 points after the 2-point cost.",
         size=7.7, lead=9.9, color=INK)

    # ---- right: chart
    cx, cy, cw, ch = 312, 198, 500, 296
    card(c, cx - 8, cy - 8, cw + 16, ch + 16, fill=CARD, stroke=BORDER)
    draw_image_fit(c, figs["box"], cx, cy, cw, ch)
    c.setFont("DJV-O", 7.8)
    c.setFillColor(MUTED)
    c.drawString(cx, cy - 20, "Real data: 16 Dec 2026, 12:00-21:00 UTC. Three signals, three targets hit (+18 points each after cost).")

    # KPI strip under the chart
    kx, ky, kw, kh = 304, 54, 127, 84
    kpis = [("TRADES", "77", "4 Aug - 22 Dec 2026"),
            ("WIN RATE", "80.5%", "62 wins, 15 losses"),
            ("AVG NET / TRADE", "+3.69", "points after 2 pts cost"),
            ("PROFIT FACTOR", "1.35", "gross wins / gross losses")]
    for i, (lab, val, sub) in enumerate(kpis):
        xx = kx + i * (kw + 7)
        card(c, xx, ky, kw, kh, fill=CARD, stroke=BORDER)
        c.setFont("DJV-B", 6.8)
        c.setFillColor(MUTED)
        c.drawString(xx + 9, ky + kh - 15, lab)
        c.setFont("DJV-B", 19)
        c.setFillColor(NAVY)
        c.drawString(xx + 9, ky + kh - 41, val)
        para(c, xx + 9, ky + 22, kw - 16, sub, size=6.6, lead=8.2, color=MUTED)
    footer(c, W, 1)


def page2(c, W, H, rows, s_all, figs):
    c.setFillColor(BG)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    header(c, W, H, "What the backtest showed",
           "NSDQ 5m | 4 Aug - 22 Dec 2026 | 1,451 clean 90-minute boxes | 77 trades | entry at signal close, stop first, 2 pts cost")

    s_tr = sample_stats([r for r in rows if r["date"] < "2026-11-01"])
    s_te = sample_stats([r for r in rows if r["date"] >= "2026-11-01"])
    mx_streak = last_loss_streak(rows)

    # KPI cards
    cards = [("TRADES", f"{s_all['n']}", "61 targets, 7 stops, 9 box exits"),
             ("WIN RATE", f"{s_all['win']:.1f}%", "share of net-positive trades"),
             ("AVG NET / TRADE", f"+{s_all['avg']:.2f} pts", "about +0.046R at an 80-pt stop"),
             ("PROFIT FACTOR", f"{s_all['pf']:.2f}", "gross wins / gross losses"),
             ("MAX LOSSES IN A ROW", f"{mx_streak}", "worst run in the sample"),
             ("BREAK-EVEN WIN RATE", "82.0%", "at 80 stop / 20 target")]
    x0, y0, gap = 32, 440, 9
    cw = (W - 64 - 5 * gap) / 6.0
    for i, (lab, val, sub) in enumerate(cards):
        xx = x0 + i * (cw + gap)
        card(c, xx, y0, cw, 62, fill=CARD, stroke=BORDER)
        c.setFont("DJV-B", 6.4)
        c.setFillColor(MUTED)
        c.drawString(xx + 9, y0 + 47, lab)
        c.setFont("DJV-B", 16.5)
        c.setFillColor(NAVY)
        c.drawString(xx + 9, y0 + 24, val)
        para(c, xx + 9, y0 + 12, cw - 16, sub, size=6.2, lead=7.4, color=MUTED)

    # left: equity curve
    heading(c, 32, 424, "Equity curve - 77 trades, +284 net points")
    card(c, 24, 150, 510, 262, fill=CARD, stroke=BORDER)
    draw_image_fit(c, figs["equity"], 34, 157, 490, 246)
    c.setFont("DJV-O", 7.4)
    c.setFillColor(MUTED)
    c.drawString(34, 133, f"Red area = drawdown from the running peak. Dots = losing trades. Train: n={s_tr['n']}, +{s_tr['tot']:.1f} pts. Test: n={s_te['n']}, +{s_te['tot']:.1f} pts.")

    # right: train/test table card
    heading(c, 548, 424, "Train vs test")
    card(c, 540, 312, 270, 100, fill=CARD, stroke=BORDER)
    cols = [552, 660, 700, 744, 786]
    heads = ["SAMPLE", "N", "WIN %", "AVG PTS", "PF"]
    c.setFont("DJV-B", 6.8)
    c.setFillColor(MUTED)
    for cx, hd in zip(cols, heads):
        c.drawString(cx, 396, hd)
    c.setStrokeColor(BORDER)
    c.setLineWidth(0.6)
    c.line(548, 390, 802, 390)
    trows = [("Train (before 1 Nov)", s_tr), ("Test (from 1 Nov)", s_te), ("All trades", s_all)]
    yy = 374
    for i, (name, s) in enumerate(trows):
        c.setFont("DJV-B" if i == 2 else "DJV", 7.9)
        c.setFillColor(INK)
        c.drawString(cols[0], yy, name)
        c.drawString(cols[1], yy, str(s["n"]))
        c.drawString(cols[2], yy, f"{s['win']:.1f}%")
        c.drawString(cols[3], yy, f"+{s['avg']:.2f}")
        c.drawString(cols[4], yy, f"{s['pf']:.2f}")
        if i < 2:
            c.setStrokeColor(HexColor("#E8EDF3"))
            c.line(548, yy - 6, 802, yy - 6)
        yy -= 20
    c.setFont("DJV", 6.8)
    c.setFillColor(MUTED)
    c.drawString(552, 321, "Long 34 / short 43. TP hits: 74.5% train, 86.7% test.")

    # right: monthly chart
    heading(c, 548, 300, "Points by month")
    card(c, 540, 136, 270, 154, fill=CARD, stroke=BORDER)
    draw_image_fit(c, figs["monthly"], 548, 142, 254, 142)

    # bottom-left: how the test was done
    card(c, 24, 36, 510, 92, fill=CARD, stroke=BORDER)
    heading(c, 36, 114, "How the test was done", size=8.2)
    para(c, 36, 100, 484,
         "NSDQ 5-minute candles (27,649 bars). Clean 90-minute boxes only (18 bars). Entry at the close of the signal candle; stop counted before target on the same bar; 2 points cost per trade; time exit at box close. Grid: 16,128 settings. 121 had a 75%+ win rate in both halves; 14 also had positive net points in both halves (13 with PF > 1 in both). Wider 15-point version: 115 trades, 78.3% wins, +2.21 pts/trade.",
         size=7.5, lead=9.3, color=INK)

    # bottom-right: limits
    card(c, 544, 36, 266, 92, fill=AMBER_BG, stroke=AMBER_EDGE)
    c.setFont("DJV-B", 8.2)
    c.setFillColor(AMBER)
    c.drawString(556, 114, "READ THIS FIRST")
    para(c, 556, 100, 242,
         "At an 80-point stop and 20-point target, after 2 points cost, you need 82.0% wins to break even. The sample is 80.5%. The edge is thin (about +3.7 points per trade), the sample is small (77 trades), and 16,128 settings were searched - so the best cell is probably flattered. In-sample only. Forward-test on demo first. Not financial advice.",
         size=7.0, lead=8.7, color=INK)
    footer(c, W, 2)


def page3(c, W, H):
    c.setFillColor(BG)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    header(c, W, H, "Using the TradingView indicator",
           "Pine Script v5: nsdq_box_breakout.pine | visualization and alerts only - the indicator places no orders")

    # left: steps
    x, w = 32, 382
    heading(c, x, 492, "Add it to your chart in 5 steps")
    y = 474
    y = step(c, x, y, w, 1, "Open the 5-minute chart",
             "In TradingView open your NASDAQ CFD (NAS100 / US100) on the 5-minute timeframe. Leave the chart timezone as it is: boxes and session are computed in UTC.")
    y = step(c, x, y, w, 2, "Paste the Pine script",
             "Open Pine Editor (bottom panel), click New indicator, delete the template, paste the full content of nsdq_box_breakout.pine, click Save, then Add to chart.")
    y = step(c, x, y, w, 3, "Read the visuals",
             "Shaded 90-minute boxes, dotted vertical lines, Box High/Low lines for the next box (teal = within 10 pts of a whole 100, gray = not), orange dotted round-100 levels, BUY/SELL arrows, stop and target lines, result labels, and the info table top right.")
    y = step(c, x, y, w, 4, "Set alerts",
             "Alert dialog (Alt+A). Condition: NSDQ 90m Box + Round-100 Breakout, then pick NSDQ Box Breakout LONG or SHORT. Trigger: Once per bar close. Choose notifications. Check the chart by hand before you enter.")
    y = step(c, x, y, w, 5, "Keep the default settings",
             "90-min box, 100-pt step, 10-pt proximity, 80-pt stop, 20-pt target, 2-pt cost, 13:30-20:00 UTC session. Change a setting only after a new backtest.")

    # example note
    card(c, x, 56, w, 78, fill=PALE_TEAL, stroke=HexColor("#BFE3E6"))
    c.setFont("DJV-B", 7.6)
    c.setFillColor(TEAL_D)
    c.drawString(x + 10, 120, "WHAT THE INDICATOR SHOWED ON 16 DEC 2026")
    para(c, x + 10, 106, w - 20,
         "Box 18:00-19:30 UTC. Box High 26,095.67 is 4.3 points from 26,100 (teal line). At 18:35 a 5-minute candle closes at 26,122.57 -> BUY arrow, stop line 26,042.57, target line 26,142.57. The target line is tagged at 18:45: TP +18 points.",
         size=7.6, lead=9.6, color=INK)

    # right: legend card
    rx, rw = 436, 374
    heading(c, rx, 492, "What the colors mean")
    card(c, rx - 8, 398, rw + 16, 88, fill=CARD, stroke=BORDER)
    items = [("rect", HexColor("#DCE8F7"), "90-minute box (UTC 00:00 grid)"),
             ("line", TEAL, "Edge within 10 pts of whole 100 = valid"),
             ("line", HexColor("#9AA7B8"), "Box edge not near a whole 100 - ignore"),
             ("dot", HexColor("#D98A00"), "Psychological number: whole 100s"),
             ("dash", RED, "Stop 80 pts"),
             ("dash", GREEN_D, "Target 20 pts")]
    for i, (kind, col, lab) in enumerate(items):
        colx = rx + (i % 2) * 186
        yy = 472 - (i // 2) * 15
        swatch(c, colx + 2, yy - 1, kind, col)
        c.setFont("DJV", 7.3)
        c.setFillColor(INK)
        c.drawString(colx + 24, yy - 4, lab)
    c.setFont("DJV-B", 7.3)
    c.setFillColor(TEAL_D)
    c.drawString(rx + 2, 410, "Teal triangle = BUY / red triangle = SELL; white label = simulated result (net of 2 pts)")

    # right: checklist card
    heading(c, rx, 386, "One trade, step by step")
    card(c, rx - 8, 138, rw + 16, 238, fill=CARD, stroke=BORDER)
    checks = [
        "A box closes on a 90-minute UTC line. Write down its High and Low.",
        "Check the edge: within 10 points of a whole 100 (the line turns teal).",
        "Wait for 13:30-20:00 UTC. No signals outside the New York window.",
        "First 5m close above High = BUY. First close below Low = SELL. One trade per box.",
        "Stop 80 points. Target 20 points.",
        "Size the lot so a stop = 1R. Example: 0.30% of $500,000 = $1,500 = $18.75 per point.",
        "Exit at target, at stop, or at the box close - whichever comes first.",
        "No chasing. No second signal. Never move the stop.",
    ]
    yy = 356
    for i, t in enumerate(checks):
        c.setStrokeColor(TEAL)
        c.setLineWidth(0.9)
        c.rect(rx + 4, yy - 2, 7, 7, stroke=1, fill=0)
        c.setFont("DJV-B", 7.6)
        c.setFillColor(TEAL_D)
        c.drawString(rx + 16, yy, f"{i + 1}.")
        yy = para(c, rx + 28, yy, rw - 40, t, size=8.0, lead=10.0, color=INK) - 5.0

    # right-bottom: limits card
    card(c, rx - 8, 56, rw + 16, 70, fill=AMBER_BG, stroke=AMBER_EDGE)
    c.setFont("DJV-B", 7.8)
    c.setFillColor(AMBER)
    c.drawString(rx + 2, 114, "LIMITS OF THE INDICATOR")
    para(c, rx + 2, 101, rw - 4,
         "Marks signals at the close of closed 5-minute candles and simulates the result on the chart. It is not a TradingView strategy and places no orders. TradingView data may differ slightly from the E8 candles used in the test. One symbol, 20 weeks, in-sample, thin edge: forward-test on demo first. Research only.",
         size=7.1, lead=8.8, color=INK)
    footer(c, W, 3)


def main():
    FIGS.mkdir(parents=True, exist_ok=True)
    rows = load_trades()
    s_all = sample_stats(rows)
    s_tr = sample_stats([r for r in rows if r["date"] < "2026-11-01"])
    s_te = sample_stats([r for r in rows if r["date"] >= "2026-11-01"])
    figs = {"box": FIGS / "nsdq_box_example.png", "equity": FIGS / "nsdq_box_equity.png", "monthly": FIGS / "nsdq_box_monthly.png"}
    make_box_chart(figs["box"], "2026-12-16")
    make_equity_chart(figs["equity"], rows)
    make_monthly_chart(figs["monthly"], rows)
    print("stats all:", s_all)
    print("stats train:", s_tr, "| test:", s_te)
    c = pdfcanvas.Canvas(str(PDF), pagesize=landscape(A4))
    c.setTitle("NSDQ 90-Minute Box + Round-100 Breakout - strategy illustration")
    c.setAuthor("BTMM desk research")
    c.setSubject("Experimental 5-minute NASDAQ box + psychological round number strategy (in-sample illustration)")
    W, H = landscape(A4)
    page1(c, W, H, rows, s_all, figs)
    c.showPage()
    page2(c, W, H, rows, s_all, figs)
    c.showPage()
    page3(c, W, H)
    c.showPage()
    c.save()
    print("saved", PDF, PDF.stat().st_size, "bytes")


if __name__ == "__main__":
    sys.exit(main())
