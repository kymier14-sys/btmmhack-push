#!/usr/bin/env python3
"""NSDQ 5m: 90-minute box with WHOLE-100 edges (re-adjusted round-number rule), 6 months.

Change requested by the trader: the whole-100 numbers always act as the box High
and Low. No lines are drawn at actual price highs/lows. After each 90-minute
period, take the range it created and snap it to whole 100s:
    Box Low  = floor(90-min low  / 100) * 100   (whole 100 below the range)
    Box High = ceil (90-min high / 100) * 100   (whole 100 above the range)
Draw the box on those two whole-100 levels for the next 90-minute period.

Rules (same shape as the NSDQ featured test):
- 90-minute boxes on the UTC 00:00 grid. Clean reference box = 18 five-minute bars;
  the previous box must be clean and adjacent (no look-ahead).
- Breakout: first 5m close above the whole-100 Box High = BUY; first 5m close
  below the whole-100 Box Low = SELL. Signal candle must open 13:30-20:00 UTC.
- One trade per box; no signal on the last bar of the box (same as the old engine).
- Stop 80 pts, target 20 pts, cost 2 pts, exit at the current box close.
  Stop checked before target on the same bar (worst case).
- Window: 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (exactly 6 months).
  Train: entries before 2026-10-01. Test: entries from 2026-10-01.

Checks: other snapping definitions (nearest whole 100, 100-bins) and the old rule
(actual box High/Low + within-10-pts filter) on the same 6 months; SL/TP/exit grid.

Research only. Not financial advice. No orders.
"""
import argparse
import csv
import json
import math
import os
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out"
FIGS = OUT / "figs"
DATA_FILE = DATA / "nsdq_5m_6m.json"
DAY = 86400
BOX = 5400
STEP = 100.0
SESS = (13 * 60 + 30, 20 * 60)
WIN_START = "2026-06-22 00:00"
WIN_END = "2026-12-22 00:00"
TRAIN_END = "2026-10-01"
SL_DEF, TP_DEF, COST_DEF = 80.0, 20.0, 2.0

GRID_SL = [40.0, 60.0, 80.0, 100.0, 120.0]
GRID_TP = [10.0, 15.0, 20.0, 25.0, 30.0, 40.0]
GRID_EXITS = ["box", "12", "6"]
SIZED_TR, SIZED_TE = 20, 15


def ts_utc(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def refresh_6m(days=220):
    """Read-only E8 NSDQ 5m fetch -> data/nsdq_5m_6m.json."""
    key = os.environ.get("E8_API_KEY", "").strip()
    if not key:
        return False
    import fetch_e8_data as fe
    now = int(time.time())
    d = fe.rpc(key, "e8_trade_history", {"symbol": "NSDQ", "resolution": "5", "from": now - days * 86400, "to": now})
    cs = sorted(d.get("candles", []), key=lambda c: c["timestamp"])
    if not cs:
        return False
    out = {"fetchedAt": now, "symbol": "NSDQ", "resolution": "5",
           "candles": [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"]} for c in cs]}
    DATA_FILE.write_text(json.dumps(out, separators=(",", ":")))
    return True


def load_bars():
    raw = json.loads(DATA_FILE.read_text())
    cs = sorted(raw["candles"], key=lambda c: c["t"])
    t0, t1 = ts_utc(WIN_START), ts_utc(WIN_END)
    C = [{"t": c["t"], "o": c["o"], "h": c["h"], "l": c["l"], "c": c["c"]} for c in cs if t0 <= c["t"] < t1]
    return raw, C


def clean_boxes(C):
    boxes = {}
    for i, c in enumerate(C):
        boxes.setdefault(c["t"] // BOX, []).append(i)
    clean = {}
    for b, ix in boxes.items():
        if len(ix) != 18:
            continue
        if C[ix[0]]["t"] % BOX != 0:
            continue
        if any(C[ix[k + 1]]["t"] - C[ix[k]]["t"] != 300 for k in range(17)):
            continue
        clean[b] = ix
    return clean


def half_up_100(v):
    return math.floor(v / STEP + 0.5) * STEP


def box_table(C, clean):
    bt = {}
    for b, ix in clean.items():
        hi = max(C[j]["h"] for j in ix)
        lo = min(C[j]["l"] for j in ix)
        bt[b] = {"H": hi, "L": lo,
                 "wlo": math.floor(lo / STEP) * STEP, "whi": math.ceil(hi / STEP) * STEP,   # enclosing whole-100 box
                 "nlo": half_up_100(lo), "nhi": half_up_100(hi),                             # nearest whole 100
                 "blo": math.floor(lo / STEP) * STEP, "bhi": math.floor(hi / STEP) * STEP}   # 100-bins touched
    return bt


def gen_events(C, clean, bt, mode="whole", sess=SESS, near_tol=10.0):
    """Breakout events for a box definition.

    mode:
      whole      : box Low/High = whole 100 below low / above high (primary new rule)
      nearest    : box Low/High = nearest whole 100 to low / high (skip if width <= 0)
      touched    : box Low/High = whole 100 levels the range traded through: ceil(low) / floor(high) (skip if width <= 0)
      bins       : box Low/High = 100-bin of low / 100-bin of high (skip if width <= 0)
      old_near10 : old rule: actual prior box High/Low, edge within 10 pts of a whole 100
      old_plain  : actual prior box High/Low, no round filter
    """
    evs = []
    for b in sorted(clean):
        if (b - 1) not in clean:
            continue
        prev, cur = bt[b - 1], clean[b]
        if mode == "whole":
            HI, LO, okH, okL = prev["whi"], prev["wlo"], True, True
        elif mode == "nearest":
            HI, LO, okH, okL = prev["nhi"], prev["nlo"], True, True
        elif mode == "touched":
            HI, LO = math.floor(prev["H"] / STEP) * STEP, math.ceil(prev["L"] / STEP) * STEP
            okH = okL = True
        elif mode == "bins":
            HI, LO, okH, okL = prev["bhi"], prev["blo"], True, True
        elif mode == "old_near10":
            HI, LO = prev["H"], prev["L"]
            gap = lambda v: min(v % STEP, STEP - v % STEP)
            okH, okL = gap(HI) <= near_tol, gap(LO) <= near_tol
        elif mode == "old_plain":
            HI, LO, okH, okL = prev["H"], prev["L"], True, True
        else:
            raise ValueError(mode)
        if HI <= LO:
            continue
        if not (okH or okL):
            continue
        for i, j in enumerate(cur):
            c = C[j]
            mod = (c["t"] % DAY) // 60
            if sess and not (sess[0] <= mod < sess[1]):
                continue
            hi = c["c"] > HI and okH
            lo = c["c"] < LO and okL
            if hi == lo:
                continue
            m_max = 17 - i
            if m_max < 1:
                break
            side, d, level = ("HIGH", 1, HI) if hi else ("LOW", -1, LO)
            evs.append({"box": b, "i": i, "g": j, "ts": c["t"], "date": fdate(c["t"]), "side": side, "dir": d,
                        "level": level, "pH": HI, "pL": LO, "entry": c["c"], "m_max": m_max})
            break
    return evs


def simulate(ev, C, sl_pts, tp_pts, exit_name):
    d, entry = ev["dir"], ev["entry"]
    sl = entry - d * sl_pts
    tp = entry + d * tp_pts
    m = ev["m_max"] if exit_name == "box" else min(ev["m_max"], int(exit_name))
    for k in range(1, m + 1):
        c = C[ev["g"] + k]
        if d == 1:
            if c["l"] <= sl:
                return "SL", sl, k
            if c["h"] >= tp:
                return "TP", tp, k
        else:
            if c["h"] >= sl:
                return "SL", sl, k
            if c["l"] <= tp:
                return "TP", tp, k
    return "TIME", C[ev["g"] + m]["c"], m


def evaluate(evs, C, sl_pts=SL_DEF, tp_pts=TP_DEF, exit_name="box", cost=COST_DEF, detail=False):
    agg = {k: {"n": 0, "win": 0, "tp": 0, "sl": 0, "time": 0, "net": 0.0, "gw": 0.0, "gl": 0.0,
               "long": 0, "short": 0, "long_net": 0.0, "short_net": 0.0, "months": {}, "months_n": {}} for k in ("tr", "te")}
    trades = []
    for ev in evs:
        res, ex, k = simulate(ev, C, sl_pts, tp_pts, exit_name)
        d = ev["dir"]
        net = d * (ex - ev["entry"]) - cost
        a = agg["tr"] if ev["date"] < TRAIN_END else agg["te"]
        a["n"] += 1
        a["net"] += net
        a["win"] += 1 if net > 0 else 0
        if net > 0:
            a["gw"] += net
        elif net < 0:
            a["gl"] += net
        a[{"TP": "tp", "SL": "sl", "TIME": "time"}[res]] += 1
        sidekey = "long" if d == 1 else "short"
        a[sidekey] += 1
        a[sidekey + "_net"] += net
        mo = ev["date"][:7]
        a["months"][mo] = a["months"].get(mo, 0.0) + net
        a["months_n"][mo] = a["months_n"].get(mo, 0) + 1
        if detail:
            trades.append({"date": ev["date"], "entry_time": ftime(ev["ts"]), "exit_time": ftime(ev["ts"] + 300 * k),
                           "side": ev["side"], "dir": sidekey, "boxHigh": round(ev["pH"], 2), "boxLow": round(ev["pL"], 2),
                           "level": round(ev["level"], 2), "entry": round(ev["entry"], 2), "sl": round(ev["entry"] - d * sl_pts, 2),
                           "tp": round(ev["entry"] + d * tp_pts, 2), "riskPts": sl_pts, "result": res,
                           "netPts": round(net, 2), "R": round(net / sl_pts, 3)})
    out = {}
    for key in ("tr", "te"):
        a = agg[key]
        f = {k: a[k] for k in ("n", "win", "tp", "sl", "time", "net", "gw", "gl", "long", "short", "long_net", "short_net")}
        f["winPct"] = round(100.0 * a["win"] / a["n"], 1) if a["n"] else 0.0
        f["avg"] = round(a["net"] / a["n"], 2) if a["n"] else 0.0
        f["pf"] = round(a["gw"] / abs(a["gl"]), 2) if a["gl"] else (999.0 if a["gw"] else 0.0)
        f["months"] = {m: round(v, 1) for m, v in sorted(a["months"].items())}
        f["months_n"] = {m: a["months_n"][m] for m in sorted(a["months_n"])}
        out[key] = f
    full = {k: out["tr"][k] + out["te"][k] for k in ("n", "win", "tp", "sl", "time", "net", "gw", "gl", "long", "short", "long_net", "short_net")}
    full["winPct"] = round(100.0 * full["win"] / full["n"], 1) if full["n"] else 0.0
    full["avg"] = round(full["net"] / full["n"], 2) if full["n"] else 0.0
    full["pf"] = round(full["gw"] / abs(full["gl"]), 2) if full["gl"] else (999.0 if full["gw"] else 0.0)
    mons = sorted(set(out["tr"]["months"]) | set(out["te"]["months"]))
    full["months"] = {m: round(out["tr"]["months"].get(m, 0.0) + out["te"]["months"].get(m, 0.0), 1) for m in mons}
    full["months_n"] = {m: out["tr"]["months_n"].get(m, 0) + out["te"]["months_n"].get(m, 0) for m in mons}
    out["full"] = full
    if detail:
        st = mx = 0
        for t in trades:
            st = st + 1 if t["netPts"] <= 0 else 0
            mx = max(mx, st)
        out["maxLossStreak"] = mx
        return out, trades
    return out


def make_chart(path, res, trades):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception as e:
        print("chart skipped:", e)
        return False
    plt.rcParams["font.family"] = "DejaVu Sans"
    fig = plt.figure(figsize=(10.5, 5.6), dpi=170)
    gs = fig.add_gridspec(2, 1, height_ratios=[1.55, 1.0], hspace=0.42)
    ax = fig.add_subplot(gs[0])
    cum, xs = [0.0], [0]
    for i, t in enumerate(trades, 1):
        cum.append(cum[-1] + t["netPts"])
        xs.append(i)
    split_n = sum(1 for t in trades if t["date"] < TRAIN_END)
    ax.plot(xs, cum, color="#0E8F9A", lw=2.0, zorder=3)
    ax.fill_between(xs, 0, cum, color="#0E8F9A", alpha=0.10, zorder=1)
    ax.axhline(0, color="#9FB0C2", lw=0.8)
    if split_n:
        ax.axvline(split_n, color="#7C8BA1", ls=(0, (3, 3)), lw=1.0)
    ymin, ymax = min(cum + [0]), max(cum + [0])
    pad = max(20.0, (ymax - ymin) * 0.12)
    ax.set_ylim(ymin - pad, ymax + pad * 1.35)
    ax.text((split_n / 2.0) if split_n else 1, ymax + pad * 0.82, "TRAIN 22 Jun - 30 Sep (before 1 Oct)", ha="center", va="center", fontsize=8.4, color="#32465A", fontweight="bold")
    ax.text(split_n + (len(trades) - split_n) / 2.0, ymax + pad * 0.82, "TEST 1 Oct - 22 Dec", ha="center", va="center", fontsize=8.4, color="#32465A", fontweight="bold")
    ax.annotate(f"{cum[-1]:+.1f} pts", xy=(xs[-1], cum[-1]), xytext=(-4, -13), textcoords="offset points", ha="right", va="top", fontsize=9.2, color="#0A6B74", fontweight="bold")
    # loss dots
    lx = [i for i, t in enumerate(trades, 1) if t["netPts"] <= 0]
    ly = [cum[i] for i in lx]
    ax.scatter(lx, ly, s=16, color="#C93B4B", zorder=4, label="losing trade")
    ax.set_title(f"NSDQ whole-100 box strategy - 6 months (22 Jun - 22 Dec 2026) | {len(trades)} trades, {res['full']['winPct']:.1f}% win, {res['full']['avg']:+.2f} pts/trade, PF {res['full']['pf']:.2f}", fontsize=10.4, color="#0B2545", fontweight="bold", loc="left", pad=10)
    ax.set_ylabel("Cumulative net points", fontsize=8.6, color="#32465A")
    ax.set_xlabel("Trade number (entry order)", fontsize=8.6, color="#32465A")
    ax.tick_params(labelsize=8, colors="#32465A")
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")

    ax2 = fig.add_subplot(gs[1])
    mons = sorted(res["full"]["months"])
    labels = [datetime.strptime(m, "%Y-%m").strftime("%b") for m in mons]
    vals = [res["full"]["months"][m] for m in mons]
    cols = ["#0E8F9A" if v >= 0 else "#C93B4B" for v in vals]
    bars = ax2.bar(labels, vals, color=cols, width=0.58, zorder=3)
    for b, v in zip(bars, vals):
        ax2.text(b.get_x() + b.get_width() / 2, v + (8 if v >= 0 else -16), f"{v:+.0f}", ha="center", va="bottom" if v >= 0 else "top", fontsize=8.2, color="#1B2A3A", fontweight="bold")
    ax2.axhline(0, color="#9FB0C2", lw=0.8)
    ax2.set_title("Net points by month", fontsize=9.6, color="#0B2545", fontweight="bold", loc="left", pad=6)
    ax2.set_ylabel("Net points", fontsize=8.4, color="#32465A")
    ax2.tick_params(labelsize=8, colors="#32465A")
    ax2.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8)
    for s in ("top", "right"):
        ax2.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax2.spines[s].set_color("#9FB0C2")
    lo, hi = min(vals + [0]), max(vals + [0])
    ax2.set_ylim(lo - max(18.0, (hi - lo) * 0.22), hi + max(18.0, (hi - lo) * 0.22))
    fig.savefig(path, facecolor="white", bbox_inches="tight", pad_inches=0.06)
    plt.close(fig)
    return True


def main():
    ap = argparse.ArgumentParser(description="NSDQ whole-100 box 6-month test (research only).")
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    need = a.refresh or not DATA_FILE.exists() or (time.time() - DATA_FILE.stat().st_mtime) / 3600.0 > 24.0
    if need and not refresh_6m():
        print("WARN: 5m refresh unavailable, using cache.")
    raw, C = load_bars()
    clean = clean_boxes(C)
    bt = box_table(C, clean)
    print(f"window {WIN_START} .. {WIN_END} UTC | bars {len(C)} ({ftime(C[0]['t'])} .. {ftime(C[-1]['t'])}) | clean boxes {len(clean)}")

    # box statistics
    widths = {}
    for b, x in bt.items():
        w = int(x["whi"] - x["wlo"])
        widths[w] = widths.get(w, 0) + 1
    nat_ranges = sorted(x["H"] - x["L"] for x in bt.values())

    # primary new rule
    evs = gen_events(C, clean, bt, "whole")
    res, trades = evaluate(evs, C, SL_DEF, TP_DEF, "box", COST_DEF, detail=True)
    fu, tr, te = res["full"], res["tr"], res["te"]
    print(f"WHOLE-100 BOX: n={fu['n']} (tr {tr['n']}/te {te['n']}) win={fu['winPct']:.1f}% avg={fu['avg']:+.2f} net={fu['net']:+.1f} PF={fu['pf']:.2f} | tr {tr['winPct']:.1f}% {tr['avg']:+.2f} PF {tr['pf']:.2f} | te {te['winPct']:.1f}% {te['avg']:+.2f} PF {te['pf']:.2f} | TP/SL/box {fu['tp']}/{fu['sl']}/{fu['time']} | maxLossStreak {res['maxLossStreak']}")
    print("  months:", fu["months"])

    # other definitions on the same 6 months (same 80/20/box/cost)
    variants = {}
    for mode, label in (("whole", "Whole-100 box: low rounded down, high rounded up"),
                        ("nearest", "Whole-100 box: nearest whole 100 to low / high"),
                        ("touched", "Whole-100 levels the 90-min range traded through: ceil(low) to floor(high)"),
                        ("bins", "100-bins touched: floor(low) to floor(high)"),
                        ("old_near10", "Old rule: actual box High/Low, within 10 pts of whole 100"),
                        ("old_plain", "Old box, no round filter")):
        if mode == "whole":
            m = res
        else:
            e = gen_events(C, clean, bt, mode)
            m = evaluate(e, C, SL_DEF, TP_DEF, "box", COST_DEF)
        variants[mode] = {"label": label, "events": len(gen_events(C, clean, bt, mode)), **m}
        v = m["full"]
        print(f"  {mode:11s} evs={variants[mode]['events']:3d} n={v['n']:3d} win={v['winPct']:5.1f}% avg={v['avg']:+7.2f} net={v['net']:+8.1f} PF={v['pf']:5.2f} | tr {m['tr']['avg']:+6.2f} PF {m['tr']['pf']:.2f} | te {m['te']['avg']:+6.2f} PF {m['te']['pf']:.2f}")

    # sensitivity grid for the new rule: SL x TP x exit
    grid = []
    evs_plain = evs
    for sl in GRID_SL:
        for tp in GRID_TP:
            for ex in GRID_EXITS:
                m = evaluate(evs_plain, C, sl, tp, ex, COST_DEF)
                t1, t2, tf = m["tr"], m["te"], m["full"]
                grid.append({"sl": sl, "tp": tp, "exit": ex, "n_tr": t1["n"], "n_te": t2["n"], "n": tf["n"],
                             "win": tf["winPct"], "win_tr": t1["winPct"], "win_te": t2["winPct"],
                             "avg": tf["avg"], "avg_tr": t1["avg"], "avg_te": t2["avg"], "net": round(tf["net"], 1),
                             "pf": tf["pf"], "pf_tr": t1["pf"], "pf_te": t2["pf"]})
    sized = [g for g in grid if g["n_tr"] >= SIZED_TR and g["n_te"] >= SIZED_TE]
    pos_both = [g for g in sized if g["avg_tr"] > 0 and g["avg_te"] > 0]
    robust = [g for g in pos_both if g["pf_tr"] > 1 and g["pf_te"] > 1]
    pos_both.sort(key=lambda g: min(g["avg_tr"], g["avg_te"]), reverse=True)
    feat_row = next(g for g in grid if g["sl"] == SL_DEF and g["tp"] == TP_DEF and g["exit"] == "box")
    print(f"GRID {len(grid)}: sized={len(sized)} posBoth={len(pos_both)} robust={len(robust)} | featured 80/20/box pos both={feat_row['avg_tr']>0 and feat_row['avg_te']>0}")

    # outputs
    OUT.mkdir(exist_ok=True); FIGS.mkdir(parents=True, exist_ok=True)
    cols = ["date", "entry_time", "exit_time", "side", "dir", "boxHigh", "boxLow", "level", "entry", "sl", "tp",
            "riskPts", "result", "netPts", "R"]
    with open(OUT / "nsdq_whole_box_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for t in trades:
            w.writerow(t)
    chart_ok = make_chart(FIGS / "nsdq_whole_box_6m.png", res, trades)

    summary = {
        "date": "2026-12-22", "symbol": "NSDQ", "resolution": "5m", "window": {"from": WIN_START, "to": WIN_END, "bars": len(C), "first_bar": ftime(C[0]["t"]), "last_bar": ftime(C[-1]["t"]), "fetchedAt": raw.get("fetchedAt")},
        "trainEnd": TRAIN_END,
        "rule": "90-min UTC boxes; prior clean 18-bar box snapped to whole 100s: Box Low = floor(low/100)*100, Box High = ceil(high/100)*100; first 5m close above Box High = BUY / below Box Low = SELL; signal opens 13:30-20:00 UTC; one trade per box; no last-bar signal; SL 80, TP 20, cost 2, exit at box close; stop first",
        "boxes": {"clean": len(clean), "rangeMedian": round(nat_ranges[len(nat_ranges) // 2], 1),
                  "wholeBoxWidths": {str(k): v for k, v in sorted(widths.items())}},
        "featured": {"sl": SL_DEF, "tp": TP_DEF, "exit": "box", "cost": COST_DEF, "maxLossStreak": res["maxLossStreak"], **res},
        "variants": {k: {"label": v["label"], "events": v["events"], "tr": v["tr"], "te": v["te"], "full": v["full"]} for k, v in variants.items()},
        "grid": {"sl": GRID_SL, "tp": GRID_TP, "exits": GRID_EXITS, "combos": len(grid), "sized": len(sized), "posBoth": len(pos_both), "robust": len(robust),
                 "sizedRule": {"train": SIZED_TR, "test": SIZED_TE}, "featuredPositiveBoth": bool(feat_row["avg_tr"] > 0 and feat_row["avg_te"] > 0),
                 "topPosBoth": pos_both[:8]},
        "chart": "btmm_desk/out/figs/nsdq_whole_box_6m.png" if chart_ok else None,
    }
    (OUT / "nsdq_whole_box_summary.json").write_text(json.dumps(summary, indent=1))

    # ---- report ----
    L = []
    A = L.append
    A("# NSDQ 5-minute: 90-minute box with whole-100 edges (re-adjusted rule), 6-month test")
    A("")
    A(f"Data: E8 NSDQ 5-minute candles (read-only feed), window {WIN_START} .. {WIN_END} UTC (6 months, {len(C)} bars, fetched {datetime.fromtimestamp(raw['fetchedAt'], timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}).")
    A(f"Train: entries before {TRAIN_END}. Test: entries from {TRAIN_END}. Cost 2 pts per trade, stop-first fill, one trade per box.")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. Rule (what changed)")
    A("")
    A("- Same 90-minute boxes on the UTC 00:00 grid. Clean box = 18 five-minute bars; the prior clean box is the reference box.")
    A("- **No lines on actual price.** After each 90 minutes, the range is turned into a whole-100 box:")
    A("  - Box Low = the whole 100 below the 90-minute low: floor(low / 100) x 100")
    A("  - Box High = the whole 100 above the 90-minute high: ceil(high / 100) x 100")
    A("  - The box High and Low are always whole 100 numbers (27,500, 27,600, ...).")
    A("- In the next box: first 5m close above the whole-100 Box High = BUY. First 5m close below the whole-100 Box Low = SELL. Signals only when the candle opens 13:30-20:00 UTC. One trade per box. No signal on the last bar of a box.")
    A("- Stop 80 pts, target 20 pts, cost 2 pts, exit at the current box close (whichever comes first, stop checked first). The near-100 filter is gone: the box edges are whole 100s by construction.")
    A("")
    A("## 2. Box statistics (6 months)")
    A("")
    A(f"- Clean 90-minute boxes: {len(clean)}. Actual box range: median {nat_ranges[len(nat_ranges)//2]:.0f} pts (p25 {nat_ranges[len(nat_ranges)//4]:.0f}, p75 {nat_ranges[int(len(nat_ranges)*0.75)]:.0f}).")
    wd = ", ".join(f"{k} pts: {v} boxes ({100.0*v/len(bt):.1f}%)" for k, v in sorted(widths.items()))
    A(f"- Whole-100 box width after snapping: {wd}.")
    A("")
    A("## 3. Result: whole-100 box rule (SL 80, TP 20, exit at box close, cost 2)")
    A("")
    A("| Sample | Trades | Win % | TP / SL / box exit | Avg net pts | Total net pts | PF |")
    A("|---|---|---|---|---|---|---|")
    for key, label in (("tr", "Train (22 Jun - 30 Sep)"), ("te", "Test (1 Oct - 22 Dec)"), ("full", "Full 6 months")):
        m = res[key]
        extra = f" | max losing streak {res['maxLossStreak']}" if key == "full" else ""
        A(f"| {label} | {m['n']} | {m['winPct']:.1f} | {m['tp']} / {m['sl']} / {m['time']} | {m['avg']:+.2f} | {m['net']:+.1f} | {m['pf']:.2f} |")
    A("")
    A(f"- Full sample: long {fu['long']} trades / short {fu['short']} trades; long net {res['full'].get('long_net', 0.0):+.1f} pts, short net {res['full'].get('short_net', 0.0):+.1f} pts. Max losing streak: {res['maxLossStreak']}.")
    A("")
    A("### Month by month")
    A("")
    A("| Month | Trades | Net pts |")
    A("|---|---|---|")
    for mo in sorted(fu["months"]):
        A(f"| {mo} | {fu['months_n'][mo]} | {fu['months'][mo]:+.1f} |")
    A("")
    A("## 4. Other box definitions and the old rule on the same 6 months (same 80/20/box/cost)")
    A("")
    A("| Box definition | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | Train PF | Test PF |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    for mode in ("whole", "nearest", "touched", "bins", "old_near10", "old_plain"):
        v = variants[mode]
        f, t1, t2 = v["full"], v["tr"], v["te"]
        star = " **(new rule)**" if mode == "whole" else ""
        A(f"| {v['label']}{star} | {f['n']} | {f['winPct']:.1f} | {f['avg']:+.2f} | {f['net']:+.1f} | {f['pf']:.2f} | {t1['avg']:+.2f} | {t2['avg']:+.2f} | {t1['pf']:.2f} | {t2['pf']:.2f} |")
    A("")
    A("Definitions: *whole* = whole 100 below the 90-minute low to whole 100 above the 90-minute high (skipped if High <= Low); *nearest* = whole 100 nearest to the 90-minute low and high (skipped if High <= Low); *touched* = lowest whole 100 at/above the low to highest whole 100 at/below the high (only boxes whose 90-minute range traded through two or more whole 100s, skipped if High <= Low); *bins* = 100-bin of the low to 100-bin of the high (skipped if High <= Low); *old_near10* = the earlier featured NSDQ rule (actual prior box High/Low, edge within 10 pts of a whole 100); *old_plain* = actual prior box High/Low with no round filter.")
    A("")
    A("## 5. Sensitivity: stop x target x exit (whole-100 box rule)")
    A("")
    A(f"Grid: stop {', '.join(str(int(x)) for x in GRID_SL)} pts x target {', '.join(str(int(x)) for x in GRID_TP)} pts x exit {{box close, 12 bars, 6 bars}} = {len(grid)} settings. Sized = train n >= {SIZED_TR} and test n >= {SIZED_TE}.")
    A("")
    A(f"- Sized settings: {len(sized)}. Positive in both halves: **{len(pos_both)}** (PF > 1 in both: {len(robust)}).")
    A(f"- The featured setting (SL 80 / TP 20 / box exit) is {'positive' if summary['grid']['featuredPositiveBoth'] else 'not positive'} in both halves.")
    A("")
    if pos_both:
        A("| Stop | Target | Exit | n train / test | Win % train / test | Avg net train / test | PF train / test | Avg full |")
        A("|---|---|---|---|---|---|---|---|")
        for g in pos_both[:10]:
            A(f"| {g['sl']:.0f} | {g['tp']:.0f} | {g['exit']} | {g['n_tr']} / {g['n_te']} | {g['win_tr']:.1f} / {g['win_te']:.1f} | {g['avg_tr']:+.2f} / {g['avg_te']:+.2f} | {g['pf_tr']:.2f} / {g['pf_te']:.2f} | {g['avg']:+.2f} |")
    A("")
    # verdict
    A("## 6. Verdict")
    A("")
    ok_tr = tr["avg"] > 0 and tr["pf"] > 1
    ok_te = te["avg"] > 0 and te["pf"] > 1
    A(f"- New whole-100 box rule over 6 months: {fu['n']} trades, win rate {fu['winPct']:.1f}%, average {fu['avg']:+.2f} pts per trade after 2 pts cost, total {fu['net']:+.1f} pts, PF {fu['pf']:.2f}.")
    A(f"- Train half: {tr['n']} trades, win {tr['winPct']:.1f}%, avg {tr['avg']:+.2f} pts, PF {tr['pf']:.2f}. Test half: {te['n']} trades, win {te['winPct']:.1f}%, avg {te['avg']:+.2f} pts, PF {te['pf']:.2f}.")
    ov = variants["old_near10"]["full"]
    A(f"- Same window, old rule (actual box High/Low + within 10 pts of 100): {ov['n']} trades, win {ov['winPct']:.1f}%, avg {ov['avg']:+.2f} pts, total {ov['net']:+.1f} pts, PF {ov['pf']:.2f}.")
    A("- Honest limits: one symbol, one 6-month sample, in-sample rule choice, small trade count, 80/20 stop/target chosen earlier on NSDQ; costs assumed 2 pts round trip; stop-first worst-case fill. Not financial advice. Forward-test only.")
    A("")
    A("Files: `out/nsdq_whole_box_report.md`, `out/nsdq_whole_box_summary.json`, `out/nsdq_whole_box_trades.csv`, `out/figs/nsdq_whole_box_6m.png`, `data/nsdq_5m_6m.json`, `scripts/nsdq_whole_box.py`.")
    A("")
    A("Generated by `btmm_desk/scripts/nsdq_whole_box.py`.")
    (OUT / "nsdq_whole_box_report.md").write_text("\n".join(L) + "\n")
    print(f"saved report + summary + trades ({len(trades)}) | chart: {chart_ok}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
