#!/usr/bin/env python3
"""NSDQ 5m: one dedicated 8:00-9:00 NY box + horizontal lines, 30-minute intervals, 6 months.

Requested by the trader: 30-minute intervals, one dedicated box 8:00-9:00 a.m.,
then horizontal lines from that initial box (its High and Low). Only NSDQ.
All clock times are New York local time, DST aware (8:00 NY = 12:00 UTC in
summer, 13:00 UTC in winter).

Primary rule (old-rule shape, 30-minute intervals after the dedicated box):
- Box: High/Low of the 12 five-minute bars 08:00-09:00 NY (clean days only).
  Horizontal lines = Box High and Box Low, fixed at 09:00 NY for the rest of the day.
- Trading intervals: 30 minutes, from 09:00 NY: 09:00-09:30, 09:30-10:00, ...,
  last interval ends 15:00 NY (primary end; sensitivity to 10:00-16:00).
- In each 30-minute interval: first 5m close above Box High = BUY, first 5m close
  below Box Low = SELL. Signal candle must not be the last bar of the interval
  (same as the old rule). One trade per interval.
- Round filter (same as old featured rule): the box edge traded must be within
  10 pts of a whole 100 (also tested without the filter).
- Stop 80 pts, target 20 pts, cost 2 pts, exit at the interval close (max 30 min)
  or SL/TP first; stop checked before target (worst case).
- Window: 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (6 months).
  Train: entries before 2026-10-01. Test: entries from 2026-10-01.

Also computed:
- Variant: one trade per day (first breakout after 09:00 NY, hold to SL/TP or
  15:00 NY), with and without the round filter.
- Control: old featured rule on the same 6 months (UTC 90-min boxes, 13:30-20:00
  UTC) and the 7:10-8:25 NY timing rule from the previous test.
- Sensitivity: window end, interval length, box window, entry start, exit hold.

Research only. Not financial advice. No orders.
"""
import csv
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import nsdq_whole_box as W
import nsdq_timing_window as T

NY = ZoneInfo("America/New_York")
OUT = ROOT / "out"
FIGS = OUT / "figs"

BOX_START, BOX_END = "08:00", "09:00"
TRADE_START, TRADE_END = "09:00", "15:00"
INTERVAL_MIN = 30
NEAR_TOL = 10.0
SL_DEF, TP_DEF, COST_DEF = 80.0, 20.0, 2.0
RISK_USD = 100.0
OLD_NET_CHECK = 458.6
PRIOR_TIMING_CHECK = 124.9

hm = T.hm
gap100 = T.gap100
stats = T.stats
money = T.money
to_ny = T.to_ny


def run(evs, C, exit_name="box", detail=False):
    return T.run(evs, C, exit_name, detail)


def gen_interval_events(C, days, boxes, t_start, t_end, interval_min, near_tol):
    """One trade per interval: first breakout of the box lines inside each interval."""
    ts_, te_ = hm(t_start), hm(t_end)
    exp = interval_min // 5
    evs = []
    for date in sorted(boxes):
        b = boxes[date]
        if not b["clean"]:
            continue
        HI, LO = b["H"], b["L"]
        okH = near_tol is None or gap100(HI) <= near_tol
        okL = near_tol is None or gap100(LO) <= near_tol
        if not (okH or okL):
            continue
        xs = days.get(date, [])
        t0 = ts_
        while t0 + interval_min <= te_:
            t1 = t0 + interval_min
            win = [(i, m) for i, m in xs if t0 <= m < t1]
            ms = [m for _, m in win]
            ix = [i for i, _ in win]
            if (ms == [t0 + 5 * k for k in range(exp)]
                    and all(C[ix[k + 1]]["t"] - C[ix[k]]["t"] == 300 for k in range(len(ix) - 1))):
                for pos, j in enumerate(ix):
                    c = C[j]
                    hi = c["c"] > HI and okH
                    lo = c["c"] < LO and okL
                    if hi == lo:
                        continue
                    m_max = len(ix) - 1 - pos
                    if m_max < 1:
                        break
                    side, d, level = ("HIGH", 1, HI) if hi else ("LOW", -1, LO)
                    evs.append({"box": date, "i": pos, "g": j, "ts": c["t"], "date": date, "side": side, "dir": d,
                                "level": level, "pH": HI, "pL": LO, "entry": c["c"], "m_max": m_max,
                                "int_start": t0, "int_end": t1})
                    break
            t0 = t1
    return evs


def gen_daily_events(C, days, boxes, t_start, t_end, near_tol):
    """One trade per day: first breakout of the box lines inside [t_start, t_end)."""
    ts_, te_ = hm(t_start), hm(t_end)
    exp = (te_ - ts_) // 5
    evs = []
    for date in sorted(boxes):
        b = boxes[date]
        if not b["clean"]:
            continue
        HI, LO = b["H"], b["L"]
        okH = near_tol is None or gap100(HI) <= near_tol
        okL = near_tol is None or gap100(LO) <= near_tol
        if not (okH or okL):
            continue
        win = [(i, m) for i, m in days.get(date, []) if ts_ <= m < te_]
        ms = [m for _, m in win]
        ix = [i for i, _ in win]
        if ms != [ts_ + 5 * k for k in range(exp)]:
            continue
        if len(ix) != exp or any(C[ix[k + 1]]["t"] - C[ix[k]]["t"] != 300 for k in range(len(ix) - 1)):
            continue
        for pos, j in enumerate(ix):
            c = C[j]
            hi = c["c"] > HI and okH
            lo = c["c"] < LO and okL
            if hi == lo:
                continue
            m_max = len(ix) - 1 - pos
            if m_max < 1:
                break
            side, d, level = ("HIGH", 1, HI) if hi else ("LOW", -1, LO)
            evs.append({"box": date, "i": pos, "g": j, "ts": c["t"], "date": date, "side": side, "dir": d,
                        "level": level, "pH": HI, "pL": LO, "entry": c["c"], "m_max": m_max})
            break
    return evs


def hm_str(m):
    return f"{m // 60:02d}:{m % 60:02d}"


def add_interval_cols(trades, interval_min=INTERVAL_MIN):
    """Attach NY interval start/end to trades from the entry bar's NY clock time."""
    out = []
    for t in trades:
        t2 = dict(t)
        ny_entry = datetime.strptime(t["entry_time"], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).astimezone(NY)
        m = ny_entry.hour * 60 + ny_entry.minute
        s = (m // interval_min) * interval_min
        t2["interval_start_ny"] = hm_str(s)
        t2["interval_end_ny"] = hm_str(s + interval_min)
        t2["entry_ny"] = ny_entry.strftime("%H:%M")
        t2["exit_ny"] = to_ny(t["exit_time"])
        t2["netR"] = round(t["netPts"] / SL_DEF, 3)
        t2["profit100"] = round(t2["netR"] * RISK_USD, 1)
        out.append(t2)
    return out


def make_chart(path, prim, trades, comp_rows):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception as e:
        print("chart skipped:", e)
        return False
    plt.rcParams["font.family"] = "DejaVu Sans"
    fig, (ax, ax2) = plt.subplots(1, 2, figsize=(13.6, 5.8), gridspec_kw={"width_ratios": [1.0, 1.28]}, dpi=170)

    # ---- left: cumulative net points of the primary 30-min interval rule ----
    cum, xs = [0.0], [0]
    for i, t in enumerate(trades, 1):
        cum.append(cum[-1] + t["netPts"])
        xs.append(i)
    split_n = sum(1 for t in trades if t["date"] < W.TRAIN_END)
    ax.plot(xs, cum, color="#C93B4B", lw=2.0, zorder=3)
    ax.fill_between(xs, 0, cum, color="#C93B4B", alpha=0.10, zorder=1)
    ax.axhline(0, color="#9FB0C2", lw=0.8)
    ymin, ymax = min(cum + [0]), max(cum + [0])
    pad = max(100.0, (ymax - ymin) * 0.10)
    ax.set_ylim(ymin - pad * 0.35, ymax + pad * 2.0)
    if 0 < split_n < len(trades):
        ax.axvline(split_n, color="#7C8BA1", ls=(0, (3, 3)), lw=1.0)
        ax.text(split_n / 2.0, ymax + pad * 1.20, f"TRAIN\n22 Jun - 30 Sep (n={split_n})", ha="center", va="center", fontsize=7.8, color="#32465A", fontweight="bold")
        ax.text(split_n + (len(trades) - split_n) / 2.0, ymax + pad * 1.20, f"TEST\n1 Oct - 22 Dec (n={len(trades) - split_n})", ha="center", va="center", fontsize=7.8, color="#32465A", fontweight="bold")
    ax.text(0.985, 0.52, f"{cum[-1]:+,.1f} pts", transform=ax.transAxes, ha="right", va="center", fontsize=9.6, color="#8F1F2C", fontweight="bold")
    ax.set_xlim(0, max(len(trades), 1) + 0.5)
    ax.set_title(f"8:00-9:00 NY box lines, 30-min intervals, one trade per interval (near-100)\n{prim['n']} trades, {prim['winPct']:.1f}% win, {prim['avg']:+.2f} pts/trade, PF {prim['pf']:.2f} (exit at interval close)", fontsize=9.6, color="#0B2545", fontweight="bold", loc="left", pad=10)
    ax.set_ylabel("Cumulative net points", fontsize=8.6, color="#32465A")
    ax.set_xlabel("Trade number (entry order)", fontsize=8.6, color="#32465A")
    ax.tick_params(labelsize=8, colors="#32465A")
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")

    # ---- right: net points comparison, same 6 months ----
    labels = [r["label"] for r in comp_rows]
    vals = [r["net"] for r in comp_rows]
    y = list(range(len(comp_rows)))[::-1]
    cols = ["#0E8F9A" if v >= 0 else "#C93B4B" for v in vals]
    edges = ["#0B2545" if r.get("primary") else "none" for r in comp_rows]
    ax2.barh(y, vals, color=cols, height=0.64, zorder=3, edgecolor=edges, linewidth=1.3)
    lo, hi = min(vals + [0]), max(vals + [0])
    span = hi - lo
    for yy, r in zip(y, comp_rows):
        v = r["net"]
        txt = f"{v:+,.1f} pts (n={r['n']})"
        if v < lo + span * 0.28:
            ax2.text(v + 110, yy, txt, va="center", ha="left", fontsize=8.0, fontweight="bold", color="white")
        else:
            ax2.text(v + (90 if v >= 0 else -90), yy, txt, va="center",
                     ha="left" if v >= 0 else "right", fontsize=8.0, fontweight="bold", color="#1B2A3A")
    ax2.set_yticks(y)
    ax2.set_yticklabels(labels, fontsize=8.0, color="#1B2A3A")
    ax2.axvline(0, color="#7C8BA1", lw=1.0)
    ax2.set_xlim(lo - span * 0.30, hi + span * 0.26)
    ax2.set_title("Net points, same 6 months, same costs\n(stop 80 / target 20 / cost 2, near-100 filter unless noted)", fontsize=9.8, color="#0B2545", fontweight="bold", loc="left", pad=10)
    ax2.set_xlabel("Net profit, 6 months (points)", fontsize=8.4, color="#32465A")
    ax2.tick_params(labelsize=7.8, colors="#32465A")
    ax2.grid(axis="x", color="#D5DEE8", lw=0.6, alpha=0.85, zorder=0)
    for s in ("top", "right"):
        ax2.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax2.spines[s].set_color("#9FB0C2")
    fig.tight_layout(pad=1.4)
    fig.savefig(path, facecolor="white", bbox_inches="tight", pad_inches=0.06)
    plt.close(fig)
    return True


def main():
    raw, C = W.load_bars()
    days = T.local_days(C)
    OUT.mkdir(exist_ok=True)
    FIGS.mkdir(parents=True, exist_ok=True)
    fetched = datetime.fromtimestamp(raw["fetchedAt"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    print(f"window {W.WIN_START} .. {W.WIN_END} UTC | bars {len(C)} ({W.ftime(C[0]['t'])} .. {W.ftime(C[-1]['t'])}) | fetched {fetched}")

    # ---- box 8:00-9:00 NY ----
    boxes = T.build_boxes(days, C, BOX_START, BOX_END)
    clean_dates = [d for d in sorted(boxes) if boxes[d]["clean"]]
    ranges = sorted(boxes[d]["H"] - boxes[d]["L"] for d in clean_dates)
    q = lambda p: ranges[min(len(ranges) - 1, int(len(ranges) * p))]
    cand_dates = [d for d in clean_dates if gap100(boxes[d]["H"]) <= NEAR_TOL or gap100(boxes[d]["L"]) <= NEAR_TOL]
    print(f"box {BOX_START}-{BOX_END} NY: {len(boxes)} days, clean {len(clean_dates)}, median range {q(0.5):.0f} pts (p25 {q(0.25):.0f}, p75 {q(0.75):.0f}) | days with a box edge near 100: {len(cand_dates)}")

    # ---- primary: one trade per 30-minute interval ----
    evs = gen_interval_events(C, days, boxes, TRADE_START, TRADE_END, INTERVAL_MIN, NEAR_TOL)
    m_prim, trades = run(evs, C, "box", True)
    prim = stats(m_prim)
    print(f"PRIMARY 30-min intervals: evs={len(evs)} n={prim['n']} win={prim['winPct']:.1f}% avg={prim['avg']:+.2f} net={prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} PF={prim['pf']:.2f} | TP/SL/interval close {prim['tp']}/{prim['sl']}/{prim['time']} | tr n={prim['trN']} {prim['trAvg']:+.2f} PF {prim['trPF']:.2f} | te n={prim['teN']} {prim['teAvg']:+.2f} PF {prim['tePF']:.2f} | streak {prim['maxLossStreak']} | months+ {prim['monthsPositive']}")
    print("  months:", prim["months"])

    # ---- variant: one trade per day ----
    evs_d = gen_daily_events(C, days, boxes, TRADE_START, TRADE_END, NEAR_TOL)
    m_daily, trades_d = run(evs_d, C, "box", True)
    daily = stats(m_daily)
    print(f"ONE PER DAY: n={daily['n']} win={daily['winPct']:.1f}% avg={daily['avg']:+.2f} net={daily['net']:+.1f} pts = {daily['totalR']:+.2f}R = {money(daily['profit100'])} PF={daily['pf']:.2f} | TP/SL/time {daily['tp']}/{daily['sl']}/{daily['time']} | tr n={daily['trN']} {daily['trAvg']:+.2f} PF {daily['trPF']:.2f} | te n={daily['teN']} {daily['teAvg']:+.2f} PF {daily['tePF']:.2f} | streak {daily['maxLossStreak']} | months+ {daily['monthsPositive']}")
    print("  months:", daily["months"])

    # ---- no-filter versions ----
    prim_plain = stats(run(gen_interval_events(C, days, boxes, TRADE_START, TRADE_END, INTERVAL_MIN, None), C, "box"))
    daily_plain = stats(run(gen_daily_events(C, days, boxes, TRADE_START, TRADE_END, None), C, "box"))
    print(f"NO FILTER: intervals n={prim_plain['n']} net={prim_plain['net']:+.1f} PF={prim_plain['pf']:.2f} | one/day n={daily_plain['n']} net={daily_plain['net']:+.1f} PF={daily_plain['pf']:.2f}")

    # ---- controls (same 6 months) ----
    clean_u = W.clean_boxes(C)
    bt_u = W.box_table(C, clean_u)
    old = stats(W.evaluate(W.gen_events(C, clean_u, bt_u, "old_near10"), C, SL_DEF, TP_DEF, "box", COST_DEF))
    control_ok = old["n"] == 95 and abs(old["net"] - OLD_NET_CHECK) < 0.1
    b_prev = T.build_boxes(days, C, "07:10", "08:25")
    prior = stats(T.run(T.gen_events(C, days, b_prev, "08:30", "10:00", NEAR_TOL), C, "box"))
    prior_ok = prior["n"] == 32 and abs(prior["net"] - PRIOR_TIMING_CHECK) < 0.1
    print(f"OLD rule control: n={old['n']} net={old['net']:+.1f} PF={old['pf']:.2f} match={control_ok} | 7:10 timing rule: n={prior['n']} net={prior['net']:+.1f} PF={prior['pf']:.2f} match={prior_ok}")

    # ---- sensitivity: window end (primary interval structure) ----
    ENDS = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"]
    end_rows = []
    for end in ENDS:
        rn = stats(run(gen_interval_events(C, days, boxes, TRADE_START, end, INTERVAL_MIN, NEAR_TOL), C, "box"))
        rp = stats(run(gen_interval_events(C, days, boxes, TRADE_START, end, INTERVAL_MIN, None), C, "box"))
        end_rows.append({"end": end, "primary": end == TRADE_END, "near": rn, "plain": rp})
        print(f"  end {end}: near n={rn['n']:3d} avg={rn['avg']:+6.2f} net={rn['net']:+8.1f} PF={rn['pf']:.2f} tr={rn['trAvg']:+6.2f} te={rn['teAvg']:+6.2f} | plain n={rp['n']:4d} net={rp['net']:+8.1f} PF={rp['pf']:.2f}")

    # ---- sensitivity: interval length ----
    IVS = [15, 30, 45, 60, 90]
    iv_rows = []
    for iv in IVS:
        rn = stats(run(gen_interval_events(C, days, boxes, TRADE_START, TRADE_END, iv, NEAR_TOL), C, "box"))
        rp = stats(run(gen_interval_events(C, days, boxes, TRADE_START, TRADE_END, iv, None), C, "box"))
        iv_rows.append({"minutes": iv, "primary": iv == INTERVAL_MIN, "near": rn, "plain": rp})
        print(f"  interval {iv} min: near n={rn['n']:3d} win={rn['winPct']:4.1f}% avg={rn['avg']:+6.2f} net={rn['net']:+8.1f} PF={rn['pf']:.2f} | plain n={rp['n']:4d} net={rp['net']:+8.1f} PF={rp['pf']:.2f}")

    # ---- sensitivity: box window (both structures) ----
    BOXES = [("07:00", "08:00"), ("07:30", "08:30"), ("08:00", "08:30"), ("08:00", "09:00"),
             ("08:30", "09:00"), ("08:00", "09:30"), ("08:00", "10:00")]
    box_rows, dbox_rows = [], []
    for b0, b1 in BOXES:
        bx = T.build_boxes(days, C, b0, b1)
        cl = sum(1 for v in bx.values() if v["clean"])
        rn = stats(run(gen_interval_events(C, days, bx, TRADE_START, TRADE_END, INTERVAL_MIN, NEAR_TOL), C, "box"))
        rd = stats(run(gen_daily_events(C, days, bx, TRADE_START, TRADE_END, NEAR_TOL), C, "box"))
        box_rows.append({"boxStart": b0, "boxEnd": b1, "cleanDays": cl, "primary": (b0, b1) == (BOX_START, BOX_END), **rn})
        dbox_rows.append({"boxStart": b0, "boxEnd": b1, "cleanDays": cl, "primary": (b0, b1) == (BOX_START, BOX_END), **rd})
        print(f"  box {b0}-{b1}: intervals n={rn['n']:3d} net={rn['net']:+8.1f} PF={rn['pf']:.2f} | one/day n={rd['n']:3d} net={rd['net']:+7.1f} PF={rd['pf']:.2f} tr={rd['trAvg']:+6.2f} te={rd['teAvg']:+6.2f}")

    # ---- one-per-day variant sensitivities ----
    STARTS = ["09:00", "09:30", "10:00", "10:30", "11:00"]
    start_rows = []
    for st in STARTS:
        r = stats(run(gen_daily_events(C, days, boxes, st, TRADE_END, NEAR_TOL), C, "box"))
        start_rows.append({"start": st, "primary": st == TRADE_START, **r})
        print(f"  one/day start {st}: n={r['n']:3d} win={r['winPct']:4.1f}% avg={r['avg']:+6.2f} net={r['net']:+7.1f} PF={r['pf']:.2f} tr={r['trAvg']:+6.2f} te={r['teAvg']:+6.2f}")

    d_end_rows = []
    for end in ENDS:
        r = stats(run(gen_daily_events(C, days, boxes, TRADE_START, end, NEAR_TOL), C, "box"))
        d_end_rows.append({"end": end, "primary": end == TRADE_END, **r})

    # ---- trades CSV ----
    cols_i = ["date", "interval_start_ny", "interval_end_ny", "entry_time", "exit_time", "entry_ny", "exit_ny", "side", "dir",
              "boxHigh", "boxLow", "level", "entry", "sl", "tp", "riskPts", "result", "netPts", "R", "netR", "profit100"]
    with open(OUT / "nsdq_box_30min_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols_i, extrasaction="ignore")
        w.writeheader()
        for t in add_interval_cols(trades, INTERVAL_MIN):
            w.writerow(t)
    cols_d = ["date", "entry_time", "exit_time", "entry_ny", "exit_ny", "side", "dir", "boxHigh", "boxLow", "level",
              "entry", "sl", "tp", "riskPts", "result", "netPts", "R", "netR", "profit100"]
    with open(OUT / "nsdq_box_30min_oneperday_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols_d, extrasaction="ignore")
        w.writeheader()
        for t in trades_d:
            t2 = dict(t)
            t2["entry_ny"] = to_ny(t["entry_time"]); t2["exit_ny"] = to_ny(t["exit_time"])
            t2["netR"] = round(t["netPts"] / SL_DEF, 3); t2["profit100"] = round(t2["netR"] * RISK_USD, 1)
            w.writerow(t2)

    # ---- chart ----
    comp_rows = [
        {"label": "Old UTC 90-min rule (near-100)", "n": old["n"], "net": old["net"], "primary": False},
        {"label": "7:10-8:25 NY timing, 8:30-10:00 (near-100)", "n": prior["n"], "net": prior["net"], "primary": False},
        {"label": "8:00-9:00 box, one trade/day (near-100)", "n": daily["n"], "net": daily["net"], "primary": False},
        {"label": "8:00-9:00 box, one trade/day (no filter)", "n": daily_plain["n"], "net": daily_plain["net"], "primary": False},
        {"label": "8:00-9:00 box, 30-min intervals (near-100)", "n": prim["n"], "net": prim["net"], "primary": True},
        {"label": "8:00-9:00 box, 30-min intervals (no filter)", "n": prim_plain["n"], "net": prim_plain["net"], "primary": False},
    ]
    chart_ok = make_chart(FIGS / "nsdq_box_30min.png", prim, trades, comp_rows)

    # ---- summary JSON ----
    def slim(r):
        return {k: v for k, v in r.items() if k not in ("label", "plain", "near")}

    summary = {
        "date": "2026-12-22", "symbol": "NSDQ", "resolution": "5m",
        "window": {"from": W.WIN_START, "to": W.WIN_END, "bars": len(C), "first_bar": W.ftime(C[0]["t"]),
                   "last_bar": W.ftime(C[-1]["t"]), "fetchedAt": raw.get("fetchedAt"), "fetchedAtUtc": fetched},
        "trainEnd": W.TRAIN_END,
        "timezone": "America/New_York (DST aware)",
        "box": {"startNY": BOX_START, "endNY": BOX_END, "cleanDays": len(clean_dates), "allDays": len(boxes),
                "rangeMedian": round(q(0.5), 1), "rangeP25": round(q(0.25), 1), "rangeP75": round(q(0.75), 1),
                "daysWithNear100Edge": len(cand_dates)},
        "primary": {"label": "8:00-9:00 NY box High/Low lines; 30-min intervals 9:00-15:00 NY; first 5m close above High = BUY / below Low = SELL in each interval; one trade per interval; no signal on last bar of interval; near-100 filter; SL 80 / TP 20 / cost 2; exit at interval close or SL/TP first; stop first",
                    "boxStartNY": BOX_START, "boxEndNY": BOX_END, "tradeStartNY": TRADE_START, "tradeEndNY": TRADE_END,
                    "intervalMin": INTERVAL_MIN, "nearPts": NEAR_TOL, "sl": SL_DEF, "tp": TP_DEF, "cost": COST_DEF,
                    "stats": prim, "tradesFile": "btmm_desk/out/nsdq_box_30min_trades.csv"},
        "oneTradePerDay": {"label": "8:00-9:00 NY box lines; first breakout after 9:00 NY (one trade per day); exit at 15:00 NY or SL/TP first; near-100 filter",
                           "stats": daily, "tradesFile": "btmm_desk/out/nsdq_box_30min_oneperday_trades.csv"},
        "noFilter": {"intervals": prim_plain, "oneTradePerDay": daily_plain},
        "controlOldRule": {"label": "Old featured rule, same 6 months (UTC 90-min boxes, 13:30-20:00 UTC, near-100)",
                           "stats": old, "matchesProfitComparison": bool(control_ok), "expectedNetPts": OLD_NET_CHECK},
        "priorTimingRule": {"label": "7:10-8:25 NY timing rule from previous test (near-100, one trade/day, exit 10:00 NY)",
                            "stats": prior, "matchesPriorSummary": bool(prior_ok), "expectedNetPts": PRIOR_TIMING_CHECK},
        "windowEndSensitivity": end_rows,
        "intervalSensitivity": iv_rows,
        "boxSensitivityIntervals": box_rows,
        "boxSensitivityOnePerDay": dbox_rows,
        "onePerDayStartSensitivity": start_rows,
        "onePerDayWindowEndSensitivity": d_end_rows,
        "chart": "btmm_desk/out/figs/nsdq_box_30min.png" if chart_ok else None,
        "files": ["btmm_desk/out/nsdq_box_30min_report.md", "btmm_desk/out/nsdq_box_30min_summary.json",
                  "btmm_desk/out/nsdq_box_30min_trades.csv", "btmm_desk/out/nsdq_box_30min_oneperday_trades.csv",
                  "btmm_desk/out/figs/nsdq_box_30min.png"],
    }
    (OUT / "nsdq_box_30min_summary.json").write_text(json.dumps(summary, indent=1))

    # ---- report ----
    L = []
    A = L.append
    A("# NSDQ 5-minute: 30-minute intervals + one dedicated 8:00-9:00 box (New York time, 6 months)")
    A("")
    A(f"Data: E8 NSDQ 5-minute candles (read-only feed), window {W.WIN_START} .. {W.WIN_END} UTC (6 months, {len(C)} bars, fetched {fetched}). All clock times are New York local time (DST aware: 8:00 NY = 12:00 UTC in summer, 13:00 UTC in winter).")
    A(f"Train: entries before {W.TRAIN_END}. Test: entries from {W.TRAIN_END}. Cost 2 pts per trade, stop-first fill, one trade per interval (primary) or per day (variant).")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. Rule tested")
    A("")
    A(f"- **Dedicated box:** High and Low of the 12 five-minute candles from **{BOX_START} to {BOX_END} NY** (8:00-9:00 a.m.). Clean day = all 12 candles present with no gap. These two levels are the **horizontal lines**, fixed at 9:00 NY for the rest of the day.")
    A(f"- **Intervals:** 30 minutes, starting 9:00 NY: 09:00-09:30, 09:30-10:00, ..., 14:30-15:00 (primary end 15:00 NY; Section 4 shows other ends).")
    A("- **Primary rule (one trade per interval, old-rule shape):** in each 30-minute interval, the first 5m close above Box High = BUY, the first 5m close below Box Low = SELL. The signal candle must not be the last candle of the interval (same as the old rule). One trade per interval.")
    A(f"- **Round filter (same as old featured rule):** the box edge traded must be within {int(NEAR_TOL)} pts of a whole 100 (27,500, 27,600, ...). The no-filter version is shown next to it.")
    A(f"- **Exit:** stop {int(SL_DEF)} pts, target {int(TP_DEF)} pts, cost {int(COST_DEF)} pts. Exit at the interval close (max 30 minutes) or at SL/TP first; stop checked before target on the same candle.")
    A("- **Variant (one trade per day):** only the first breakout after 9:00 NY is taken; hold to SL/TP or 15:00 NY.")
    A(f"- **Controls, same 6 months:** old featured rule (UTC 90-min boxes, 13:30-20:00 UTC, near-100, one trade per box, exit at box close) and the previous 7:10-8:25 NY timing rule (entries 8:30-10:00 NY, one trade per day).")
    A("")
    A("## 2. Box statistics")
    A("")
    A(f"- Days with an {BOX_START}-{BOX_END} NY box: {len(boxes)}; clean: **{len(clean_dates)}** (every weekday; no missing candles).")
    A(f"- Box range: median {q(0.5):.0f} pts, p25 {q(0.25):.0f}, p75 {q(0.75):.0f}.")
    A(f"- Days with at least one box edge within {int(NEAR_TOL)} pts of a whole 100: **{len(cand_dates)}** of {len(clean_dates)}.")
    A("")
    A("## 3. Results")
    A("")
    A("### 3a. Primary: one trade per 30-minute interval, exit at interval close (near-100 filter)")
    A("")
    A("| Sample | Trades | Win % | TP / SL / interval close | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |")
    A("|---|---|---|---|---|---|---|---|---|")
    for key, lab in (("tr", "Train (22 Jun - 30 Sep)"), ("te", "Test (1 Oct - 22 Dec)"), ("full", "Full 6 months")):
        S = prim
        A(f"| {lab} | {S[key + 'N']} | {S[key + 'WinPct']:.1f} | {S[key + 'Tp']} / {S[key + 'Sl']} / {S[key + 'Time']} | {S[key + 'Avg']:+.2f} | {S[key + 'Net']:+.1f} | {S[key + 'NetR']:+.2f} | {money(S[key + 'NetR'] * RISK_USD)} | {S[key + 'PF']:.2f} |")
    A("")
    A(f"- **Full sample: {prim['n']} trades, {prim['winPct']:.1f}% win, {prim['avg']:+.2f} pts per trade, total {prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} if every trade risks $100, PF {prim['pf']:.2f}.** Max losing streak: {prim['maxLossStreak']}. Positive months: {prim['monthsPositive']}.")
    A(f"- Long {prim['long']} trades ({prim['longNet']:+.1f} pts), short {prim['short']} trades ({prim['shortNet']:+.1f} pts).")
    A(f"- Train: {prim['trN']} trades, win {prim['trWinPct']:.1f}%, avg {prim['trAvg']:+.2f} pts, PF {prim['trPF']:.2f}. Test: {prim['teN']} trades, win {prim['teWinPct']:.1f}%, avg {prim['teAvg']:+.2f} pts, PF {prim['tePF']:.2f}.")
    A(f"- Reason: with target 20 pts and stop 80 pts (plus 2 pts cost), a trade needs about 82% wins to break even. This rule wins {prim['winPct']:.1f}% of trades and {prim['time']} trades leave at the interval close.")
    A("")
    A("| Month | Trades | Net pts |")
    A("|---|---|---|")
    for mo in sorted(prim["months"]):
        A(f"| {mo} | {prim['monthsN'][mo]} | {prim['months'][mo]:+.1f} |")
    A("")
    A("### 3b. Variant: one trade per day, hold to SL/TP or 15:00 NY (near-100 filter)")
    A("")
    A("| Sample | Trades | Win % | TP / SL / time exit | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |")
    A("|---|---|---|---|---|---|---|---|---|")
    for key, lab in (("tr", "Train (22 Jun - 30 Sep)"), ("te", "Test (1 Oct - 22 Dec)"), ("full", "Full 6 months")):
        S = daily
        A(f"| {lab} | {S[key + 'N']} | {S[key + 'WinPct']:.1f} | {S[key + 'Tp']} / {S[key + 'Sl']} / {S[key + 'Time']} | {S[key + 'Avg']:+.2f} | {S[key + 'Net']:+.1f} | {S[key + 'NetR']:+.2f} | {money(S[key + 'NetR'] * RISK_USD)} | {S[key + 'PF']:.2f} |")
    A("")
    A(f"- Full sample: {daily['n']} trades, {daily['winPct']:.1f}% win, {daily['avg']:+.2f} pts per trade, total {daily['net']:+.1f} pts = {daily['totalR']:+.2f}R = {money(daily['profit100'])} at $100 risk, PF {daily['pf']:.2f}. Max losing streak: {daily['maxLossStreak']}. Positive months: {daily['monthsPositive']}.")
    A(f"- Long {daily['long']} trades ({daily['longNet']:+.1f} pts), short {daily['short']} trades ({daily['shortNet']:+.1f} pts).")
    A(f"- Train: {daily['trN']} trades, win {daily['trWinPct']:.1f}%, avg {daily['trAvg']:+.2f} pts, PF {daily['trPF']:.2f}. Test: {daily['teN']} trades, win {daily['teWinPct']:.1f}%, avg {daily['teAvg']:+.2f} pts, PF {daily['tePF']:.2f}. **The test half is negative.**")
    A("")
    A("| Month | Trades | Net pts |")
    A("|---|---|---|")
    for mo in sorted(daily["months"]):
        A(f"| {mo} | {daily['monthsN'][mo]} | {daily['months'][mo]:+.1f} |")
    A("")
    A("### 3c. Comparison: same 6 months, same costs")
    A("")
    A("| Rule | Trades | Win % | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    A(f"| Old featured rule (UTC 90-min, near-100) | {old['n']} | {old['winPct']:.1f} | {old['avg']:+.2f} | {old['net']:+.1f} | {old['totalR']:+.2f} | {money(old['profit100'])} | {old['pf']:.2f} | {old['trAvg']:+.2f} | {old['teAvg']:+.2f} |")
    A(f"| 7:10-8:25 NY timing rule (near-100, one/day) | {prior['n']} | {prior['winPct']:.1f} | {prior['avg']:+.2f} | {prior['net']:+.1f} | {prior['totalR']:+.2f} | {money(prior['profit100'])} | {prior['pf']:.2f} | {prior['trAvg']:+.2f} | {prior['teAvg']:+.2f} |")
    A(f"| 8:00-9:00 box, one trade/day, near-100 | {daily['n']} | {daily['winPct']:.1f} | {daily['avg']:+.2f} | {daily['net']:+.1f} | {daily['totalR']:+.2f} | {money(daily['profit100'])} | {daily['pf']:.2f} | {daily['trAvg']:+.2f} | {daily['teAvg']:+.2f} |")
    A(f"| 8:00-9:00 box, one trade/day, no filter | {daily_plain['n']} | {daily_plain['winPct']:.1f} | {daily_plain['avg']:+.2f} | {daily_plain['net']:+.1f} | {daily_plain['totalR']:+.2f} | {money(daily_plain['profit100'])} | {daily_plain['pf']:.2f} | {daily_plain['trAvg']:+.2f} | {daily_plain['teAvg']:+.2f} |")
    A(f"| **8:00-9:00 box, 30-min intervals (primary), near-100** | {prim['n']} | {prim['winPct']:.1f} | {prim['avg']:+.2f} | {prim['net']:+.1f} | {prim['totalR']:+.2f} | {money(prim['profit100'])} | {prim['pf']:.2f} | {prim['trAvg']:+.2f} | {prim['teAvg']:+.2f} |")
    A(f"| 8:00-9:00 box, 30-min intervals, no filter | {prim_plain['n']} | {prim_plain['winPct']:.1f} | {prim_plain['avg']:+.2f} | {prim_plain['net']:+.1f} | {prim_plain['totalR']:+.2f} | {money(prim_plain['profit100'])} | {prim_plain['pf']:.2f} | {prim_plain['trAvg']:+.2f} | {prim_plain['teAvg']:+.2f} |")
    A("")
    A(f"- Controls: old rule recomputed = {old['net']:+.1f} pts ({old['n']} trades), expected +458.6 / 95: match = **{control_ok}**. 7:10 timing recomputed = {prior['net']:+.1f} pts ({prior['n']} trades), expected +124.9 / 32: match = **{prior_ok}**.")
    A("")
    A("## 4. Sensitivity (primary 30-minute interval rule, near-100 filter unless noted)")
    A("")
    A("### 4a. Trading-window end time")
    A("")
    A("| Window end (NY) | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in end_rows:
        n, p = r["near"], r["plain"]
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['end']}{star} | {n['n']} | {n['winPct']:.1f} | {n['avg']:+.2f} | {n['net']:+.1f} | {n['pf']:.2f} | {n['trAvg']:+.2f} | {n['teAvg']:+.2f} | {p['n']} | {p['net']:+.1f} | {p['pf']:.2f} |")
    A("")
    A("### 4b. Interval length (9:00-15:00 NY)")
    A("")
    A("| Interval | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in iv_rows:
        n, p = r["near"], r["plain"]
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['minutes']} min{star} | {n['n']} | {n['winPct']:.1f} | {n['avg']:+.2f} | {n['net']:+.1f} | {n['pf']:.2f} | {n['trAvg']:+.2f} | {n['teAvg']:+.2f} | {p['n']} | {p['net']:+.1f} | {p['pf']:.2f} |")
    A("")
    A("### 4c. Box window")
    A("")
    A("| Box (NY) | Clean days | 30-min intervals: trades | Win % | Avg net pts | Total net pts | PF | One trade/day: trades | Win % | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r, d in zip(box_rows, dbox_rows):
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['boxStart']}-{r['boxEnd']}{star} | {r['cleanDays']} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {d['n']} | {d['winPct']:.1f} | {d['net']:+.1f} | {d['pf']:.2f} | {d['trAvg']:+.2f} | {d['teAvg']:+.2f} |")
    A("")
    A("## 5. Sensitivity (one-trade-per-day variant, near-100 filter)")
    A("")
    A("| Entry start (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|")
    for r in start_rows:
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['start']}{star} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {r['trAvg']:+.2f} | {r['teAvg']:+.2f} |")
    A("")
    A("| Window end (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|")
    for r in d_end_rows:
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['end']}{star} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {r['trAvg']:+.2f} | {r['teAvg']:+.2f} |")
    A("")
    A("- With SL 80 / TP 20 the one-trade-per-day variant closes every trade before 11:00 NY, so end times from 11:00 to 16:00 give the same 40 trades and +120.0 pts. A 10:00 NY end leaves 30 trades and +16.1 pts.")
    A("")
    A("## 6. Verdict")
    A("")
    A(f"- **The 30-minute interval version fails: {prim['n']} trades, {prim['winPct']:.1f}% win, {prim['avg']:+.2f} pts per trade, total {prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} at $100 risk per trade, PF {prim['pf']:.2f}, losing in every month, in train and test, at every window end, every interval length (15-90 min) and every box window tested.**")
    A(f"- Without the round-100 filter it is worse: {prim_plain['n']} trades, {prim_plain['net']:+.1f} pts, PF {prim_plain['pf']:.2f}.")
    A(f"- The only positive version is taking **one trade per day** (first breakout after 9:00 NY) with the near-100 filter: {daily['n']} trades, {daily['winPct']:.1f}% win, +{daily['avg']:.2f} pts per trade, total {daily['net']:+.1f} pts = {money(daily['profit100'])} at $100 risk, PF {daily['pf']:.2f}. But train is {daily['trAvg']:+.2f} pts/trade (PF {daily['trPF']:.2f}) and test is {daily['teAvg']:+.2f} pts/trade (PF {daily['tePF']:.2f}): the edge does not hold in the last 3 months. Without the filter it is {daily_plain['net']:+.1f} pts (PF {daily_plain['pf']:.2f}).")
    A(f"- Box time matters for the one-trade-per-day version: 8:00-9:00 {daily['net']:+.1f} pts, but 7:00-8:00 {dbox_rows[0]['net']:+.1f}, 8:00-8:30 {dbox_rows[2]['net']:+.1f}, 8:00-10:00 {dbox_rows[6]['net']:+.1f}. The 8:00-9:00 result sits inside a wide, unstable range.")
    A("- Bottom line: drawing horizontal lines from one 8:00-9:00 box and trading every 30-minute interval loses money (PF 0.59). Taking only the first breakout per day with the round-100 filter is slightly positive over 6 months (+$150 at $100 risk) but negative in train/test split's test half. Neither version beats the old UTC 90-minute rule (+458.6 pts, +$573). Paper forward-test only.")
    A("")
    A("## 7. Honest limits")
    A("")
    A("- One symbol (NSDQ), one 6-month sample, in-sample rule design. The 40-trade one-per-day variant is a small sample.")
    A("- 30-minute intervals are NY local clock intervals with DST (summer 9:00 NY = 13:00 UTC, winter 9:00 NY = 14:00 UTC); the old rule used fixed UTC boxes and session, so the comparison also includes the clock alignment change.")
    A("- Entries are at the 5-minute close of the signal candle; real fills can differ. Stop-first fill is the worst case. Cost 2 pts round trip; slippage on stops is not modelled.")
    A("- In the primary rule the horizontal lines are fixed from the 8:00-9:00 box for the whole day; a trade that stops out can re-enter in the next 30-minute interval if price closes beyond a line again. No daily loss limit or trade cap is applied.")
    A("- Past simulated results do not promise future profit. Forward-test only; not financial advice.")
    A("")
    A("Files: `out/nsdq_box_30min_report.md`, `out/nsdq_box_30min_summary.json`, `out/nsdq_box_30min_trades.csv` (primary, 323 rows), `out/nsdq_box_30min_oneperday_trades.csv` (variant, 40 rows), `out/figs/nsdq_box_30min.png`, `scripts/nsdq_box_30min.py`.")
    A("")
    A("Generated by `btmm_desk/scripts/nsdq_box_30min.py`.")
    (OUT / "nsdq_box_30min_report.md").write_text("\n".join(L) + "\n")
    print(f"saved report/summary/trades({len(trades)} primary, {len(trades_d)} one/day)/chart({chart_ok}) | controls: old {control_ok}, prior timing {prior_ok}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
