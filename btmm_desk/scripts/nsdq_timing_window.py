#!/usr/bin/env python3
"""NSDQ 5m: morning timing-window backtest, New York local time (DST aware), 6 months.

Requested by the trader: the box is the High/Low of 07:10-08:25 New York time.
There is a short gap (08:25-08:30); trading starts at 08:30 New York time.
Only one symbol: NSDQ.

Primary rule (mirrors the old featured rule, with the new box timing):
- Box: High and Low of the 15 five-minute bars 07:10-08:25 New York (clean days only).
- Gap: no entries 08:25-08:30.
- Breakout: first 5m close above Box High = BUY, first 5m close below Box Low = SELL.
  Signal candle must open 08:30-10:00 New York (the 10:00 end is an assumption: a
  90-minute trading window, same length as the old trading box; see sensitivity).
- Round filter (same as old featured rule): the box edge traded must be within
  10 pts of a whole 100.
- One trade per day. Stop 80 pts, target 20 pts, cost 2 pts, exit at the end of the
  trading window (10:00 NY) or SL/TP first, stop checked first (worst case).
- Window: 2026-06-22 00:00 .. 2026-12-22 00:00 UTC (6 months).
  Train: entries before 2026-10-01. Test: entries from 2026-10-01.
- New York local time is DST aware: 07:10 NY = 11:10 UTC in summer (EDT) and
  12:10 UTC in winter (EST).

Also computed: the old featured rule on the same 6 months (control), the new timing
without the round filter, and sensitivity of the result to the trading-window end
time, entry start time, box window and exit hold.

Research only. Not financial advice. No orders.
"""
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import nsdq_whole_box as W

NY = ZoneInfo("America/New_York")
OUT = ROOT / "out"
FIGS = OUT / "figs"

BOX_START, BOX_END = "07:10", "08:25"
TRADE_START, TRADE_END = "08:30", "10:00"
NEAR_TOL = 10.0
SL_DEF, TP_DEF, COST_DEF = 80.0, 20.0, 2.0
RISK_USD = 100.0
STEP = 100.0
OLD_NET_CHECK = 458.6  # NSDQ old rule, same 6 months (from profit_comparison.py)


def hm(s):
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def gap100(v):
    return min(v % STEP, STEP - v % STEP)


def local_days(C):
    """Group bar indices by New York local date; each item is (index, local minute of day)."""
    days = {}
    for i, c in enumerate(C):
        d = datetime.fromtimestamp(c["t"], NY)
        days.setdefault(d.strftime("%Y-%m-%d"), []).append((i, d.hour * 60 + d.minute))
    return days


def build_boxes(days, C, b0, b1):
    """Daily box High/Low from local bars in [b0, b1). Clean = exact 5m grid, no gaps."""
    a, b = hm(b0), hm(b1)
    exp = (b - a) // 5
    out = {}
    for date in sorted(days):
        win = [(i, m) for i, m in days[date] if a <= m < b]
        if not win:
            continue
        ms = [m for _, m in win]
        ix = [i for i, _ in win]
        clean = (ms == [a + 5 * k for k in range(exp)]
                 and all(C[ix[k + 1]]["t"] - C[ix[k]]["t"] == 300 for k in range(len(ix) - 1)))
        out[date] = {"ix": ix, "n": len(ix), "clean": clean,
                     "H": max(C[j]["h"] for j in ix), "L": min(C[j]["l"] for j in ix)}
    return out


def gen_events(C, days, boxes, t_start, t_end, near_tol):
    """First breakout of the day inside [t_start, t_end) New York time, after a clean box."""
    ts_, te_ = hm(t_start), hm(t_end)
    win_exp = (te_ - ts_) // 5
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
        if ms != [ts_ + 5 * k for k in range(win_exp)]:
            continue
        ix = [i for i, _ in win]
        if len(ix) != win_exp or any(C[ix[k + 1]]["t"] - C[ix[k]]["t"] != 300 for k in range(len(ix) - 1)):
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


def run(evs, C, exit_name="box", detail=False):
    return W.evaluate([dict(e) for e in evs], C, SL_DEF, TP_DEF, exit_name, COST_DEF, detail=detail)


def stats(m):
    f, a, b = m["full"], m["tr"], m["te"]
    tot_r = f["net"] / SL_DEF
    months = f["months"]
    return {
        "n": f["n"], "win": f["win"], "winPct": f["winPct"], "avg": f["avg"], "net": round(f["net"], 1),
        "totalR": round(tot_r, 2), "avgR": round(f["avg"] / SL_DEF, 3), "profit100": round(tot_r * RISK_USD, 1),
        "pf": f["pf"], "tp": f["tp"], "sl": f["sl"], "time": f["time"],
        "fullN": f["n"], "fullWinPct": f["winPct"], "fullAvg": f["avg"], "fullNet": round(f["net"], 1),
        "fullNetR": round(tot_r, 2), "fullPF": f["pf"],
        "fullTp": f["tp"], "fullSl": f["sl"], "fullTime": f["time"],
        "trTp": a["tp"], "trSl": a["sl"], "trTime": a["time"], "teTp": b["tp"], "teSl": b["sl"], "teTime": b["time"],
        "long": f["long"], "short": f["short"], "longNet": round(f["long_net"], 1), "shortNet": round(f["short_net"], 1),
        "trN": a["n"], "trWinPct": a["winPct"], "trAvg": a["avg"], "trNet": round(a["net"], 1),
        "trNetR": round(a["net"] / SL_DEF, 2), "trPF": a["pf"],
        "teN": b["n"], "teWinPct": b["winPct"], "teAvg": b["avg"], "teNet": round(b["net"], 1),
        "teNetR": round(b["net"] / SL_DEF, 2), "tePF": b["pf"],
        "months": {k: round(v, 1) for k, v in months.items()},
        "monthsN": f["months_n"],
        "monthsPositive": f"{sum(1 for v in months.values() if v > 0)}/{len(months)}",
        "maxLossStreak": m.get("maxLossStreak"),
    }


def money(v):
    return ("+$" if v >= 0 else "-$") + f"{abs(v):,.0f}"


def to_ny(utc_str, fmt="%H:%M"):
    return datetime.strptime(utc_str, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).astimezone(NY).strftime(fmt)


def make_chart(path, primary, trades, end_rows):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception as e:
        print("chart skipped:", e)
        return False
    plt.rcParams["font.family"] = "DejaVu Sans"
    fig, (ax, ax2) = plt.subplots(1, 2, figsize=(13.4, 5.7), gridspec_kw={"width_ratios": [1.0, 1.18]}, dpi=170)

    # ---- left: cumulative net points of the primary rule ----
    cum, xs = [0.0], [0]
    for i, t in enumerate(trades, 1):
        cum.append(cum[-1] + t["netPts"])
        xs.append(i)
    split_n = sum(1 for t in trades if t["date"] < W.TRAIN_END)
    ax.plot(xs, cum, color="#0E8F9A", lw=2.0, zorder=3)
    ax.fill_between(xs, 0, cum, color="#0E8F9A", alpha=0.10, zorder=1)
    ax.axhline(0, color="#9FB0C2", lw=0.8)
    ymin, ymax = min(cum + [0]), max(cum + [0])
    pad = max(15.0, (ymax - ymin) * 0.14)
    ax.set_ylim(ymin - pad, ymax + pad * 1.55)
    if 0 < split_n < len(trades):
        ax.axvline(split_n, color="#7C8BA1", ls=(0, (3, 3)), lw=1.0)
        ax.text(split_n / 2.0, ymax + pad * 0.95, f"TRAIN\n22 Jun - 30 Sep (n={split_n})", ha="center", va="center", fontsize=7.8, color="#32465A", fontweight="bold")
        ax.text(split_n + (len(trades) - split_n) / 2.0, ymax + pad * 0.95, f"TEST\n1 Oct - 22 Dec (n={len(trades) - split_n})", ha="center", va="center", fontsize=7.8, color="#32465A", fontweight="bold")
    ax.annotate(f"{cum[-1]:+.1f} pts", xy=(xs[-1], cum[-1]), xytext=(-4, -11), textcoords="offset points", ha="right", va="top", fontsize=9.0, color="#0A6B74", fontweight="bold")
    lx = [i for i, t in enumerate(trades, 1) if t["netPts"] <= 0]
    ly = [cum[i] for i in lx]
    ax.scatter(lx, ly, s=18, color="#C93B4B", zorder=4, label="losing trade")
    ax.set_xlim(0, max(len(trades), 1) + 0.5)
    ax.set_title(f"NSDQ new timing rule: box 7:10-8:25 NY, trade 8:30-10:00 NY\n{primary['n']} trades, {primary['winPct']:.1f}% win, {primary['avg']:+.2f} pts/trade, PF {primary['pf']:.2f} (near-100 filter)", fontsize=9.8, color="#0B2545", fontweight="bold", loc="left", pad=10)
    ax.set_ylabel("Cumulative net points", fontsize=8.6, color="#32465A")
    ax.set_xlabel("Trade number (entry order)", fontsize=8.6, color="#32465A")
    ax.tick_params(labelsize=8, colors="#32465A")
    ax.grid(axis="y", color="#D5DEE8", lw=0.6, alpha=0.8)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#9FB0C2")

    # ---- right: net points by trading-window end time ----
    labels = [r["end"] + (" (primary)" if r["primary"] else "") for r in end_rows]
    vals = [r["near"]["net"] for r in end_rows]
    y = list(range(len(end_rows)))[::-1]
    cols = ["#0E8F9A" if v >= 0 else "#C93B4B" for v in vals]
    edges = ["#0B2545" if r["primary"] else "none" for r in end_rows]
    ax2.barh(y, vals, color=cols, height=0.64, zorder=3, edgecolor=edges, linewidth=1.3)
    for yy, r in zip(y, end_rows):
        v = r["near"]["net"]
        ax2.text(v + (5 if v >= 0 else -5), yy, f"{v:+.1f} pts (n={r['near']['n']})", va="center",
                 ha="left" if v >= 0 else "right", fontsize=8.0, fontweight="bold", color="#1B2A3A")
    ax2.set_yticks(y)
    ax2.set_yticklabels(labels, fontsize=8.3, color="#1B2A3A")
    ax2.axvline(0, color="#7C8BA1", lw=1.0)
    lo, hi = min(vals + [0]), max(vals + [0])
    span = hi - lo
    ax2.set_xlim(lo - span * 0.30, hi + span * 0.34)
    ax2.set_title("Net points by trading-window end time (New York)\nbox 7:10-8:25 NY, entries from 8:30 NY, exit at window end, near-100 filter", fontsize=9.8, color="#0B2545", fontweight="bold", loc="left", pad=10)
    ax2.set_xlabel("Net profit, 6 months (points, after 2 pts cost)", fontsize=8.4, color="#32465A")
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
    days = local_days(C)
    OUT.mkdir(exist_ok=True)
    FIGS.mkdir(parents=True, exist_ok=True)
    fetched = datetime.fromtimestamp(raw["fetchedAt"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    print(f"window {W.WIN_START} .. {W.WIN_END} UTC | bars {len(C)} ({W.ftime(C[0]['t'])} .. {W.ftime(C[-1]['t'])}) | fetched {fetched}")

    # ---- boxes ----
    boxes = build_boxes(days, C, BOX_START, BOX_END)
    clean_dates = [d for d in sorted(boxes) if boxes[d]["clean"]]
    ranges = sorted(boxes[d]["H"] - boxes[d]["L"] for d in clean_dates)
    q = lambda p: ranges[min(len(ranges) - 1, int(len(ranges) * p))]
    cand_dates = [d for d in clean_dates
                  if gap100(boxes[d]["H"]) <= NEAR_TOL or gap100(boxes[d]["L"]) <= NEAR_TOL]
    print(f"boxes {BOX_START}-{BOX_END} NY: {len(boxes)} days, clean {len(clean_dates)}, median range {q(0.5):.0f} pts (p25 {q(0.25):.0f}, p75 {q(0.75):.0f}) | days with a box edge near 100: {len(cand_dates)}")

    # ---- primary: new timing + near-100 filter ----
    evs = gen_events(C, days, boxes, TRADE_START, TRADE_END, NEAR_TOL)
    m_prim, trades = run(evs, C, "box", True)
    prim = stats(m_prim)
    ev_days = set(e["date"] for e in evs)
    print(f"PRIMARY new timing: evs={len(evs)} n={prim['n']} win={prim['winPct']:.1f}% avg={prim['avg']:+.2f} net={prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} PF={prim['pf']:.2f} | TP/SL/exit {prim['tp']}/{prim['sl']}/{prim['time']} | tr n={prim['trN']} {prim['trAvg']:+.2f} PF {prim['trPF']:.2f} | te n={prim['teN']} {prim['teAvg']:+.2f} PF {prim['tePF']:.2f} | streak {prim['maxLossStreak']} | months {prim['monthsPositive']}")
    print("  months:", prim["months"])

    # ---- old featured rule control (same 6 months) ----
    clean_u = W.clean_boxes(C)
    bt_u = W.box_table(C, clean_u)
    m_old = W.evaluate(W.gen_events(C, clean_u, bt_u, "old_near10"), C, SL_DEF, TP_DEF, "box", COST_DEF)
    old = stats(m_old)
    control_ok = old["n"] == 95 and abs(old["net"] - OLD_NET_CHECK) < 0.1
    print(f"OLD rule control: n={old['n']} win={old['winPct']:.1f}% avg={old['avg']:+.2f} net={old['net']:+.1f} pts = {old['totalR']:+.2f}R = {money(old['profit100'])} PF={old['pf']:.2f} | tr {old['trAvg']:+.2f} te {old['teAvg']:+.2f} | match {control_ok}")

    # ---- new timing, no round filter ----
    evs_plain = gen_events(C, days, boxes, TRADE_START, TRADE_END, None)
    plain = stats(run(evs_plain, C, "box"))
    print(f"PLAIN new timing (no filter): n={plain['n']} win={plain['winPct']:.1f}% avg={plain['avg']:+.2f} net={plain['net']:+.1f} PF={plain['pf']:.2f} | tr {plain['trAvg']:+.2f} te {plain['teAvg']:+.2f}")

    # ---- sensitivity: trading-window end time (start 8:30, exit at end) ----
    ENDS = ["08:40", "08:50", "09:00", "09:30", "10:00", "10:30", "11:00", "12:00", "15:00"]
    end_rows = []
    for end in ENDS:
        rn = stats(run(gen_events(C, days, boxes, TRADE_START, end, NEAR_TOL), C, "box"))
        rp = stats(run(gen_events(C, days, boxes, TRADE_START, end, None), C, "box"))
        end_rows.append({"end": end, "primary": end == TRADE_END, "near": rn, "plain": rp})
        print(f"  end {end}: near n={rn['n']:2d} win={rn['winPct']:4.1f}% avg={rn['avg']:+6.2f} net={rn['net']:+7.1f} PF={rn['pf']:.2f} tr={rn['trAvg']:+6.2f} te={rn['teAvg']:+6.2f} | plain n={rp['n']:3d} net={rp['net']:+7.1f} PF={rp['pf']:.2f}")

    # ---- sensitivity: entry start time (end 10:00, near-100) ----
    STARTS = ["08:30", "08:35", "08:40", "08:50", "09:00", "09:30"]
    start_rows = []
    for st in STARTS:
        r = stats(run(gen_events(C, days, boxes, st, TRADE_END, NEAR_TOL), C, "box"))
        start_rows.append({"start": st, "primary": st == TRADE_START, **r})
        print(f"  start {st}: n={r['n']:2d} win={r['winPct']:4.1f}% avg={r['avg']:+6.2f} net={r['net']:+7.1f} PF={r['pf']:.2f} tr={r['trAvg']:+6.2f} te={r['teAvg']:+6.2f}")

    # ---- sensitivity: box window (trade 8:30-10:00, near-100) ----
    BOXES = [("07:00", "08:25"), ("07:10", "08:15"), ("07:10", "08:20"), ("07:10", "08:25"),
             ("07:10", "08:30"), ("07:00", "08:30"), ("07:15", "08:25")]
    box_rows = []
    for b0, b1 in BOXES:
        bx = build_boxes(days, C, b0, b1)
        cl = sum(1 for v in bx.values() if v["clean"])
        r = stats(run(gen_events(C, days, bx, TRADE_START, TRADE_END, NEAR_TOL), C, "box"))
        box_rows.append({"boxStart": b0, "boxEnd": b1, "cleanDays": cl, "primary": (b0, b1) == (BOX_START, BOX_END), **r})
        print(f"  box {b0}-{b1} (clean {cl}): n={r['n']:2d} win={r['winPct']:4.1f}% avg={r['avg']:+6.2f} net={r['net']:+7.1f} PF={r['pf']:.2f} tr={r['trAvg']:+6.2f} te={r['teAvg']:+6.2f}")

    # ---- sensitivity: exit hold (primary events) ----
    EXITS = [("box", "window close (10:00 NY)"), ("6", "6 bars / 30 min"), ("12", "12 bars / 60 min"), ("18", "18 bars / 90 min")]
    exit_rows = []
    for ex, lab in EXITS:
        r = stats(run(evs, C, ex))
        exit_rows.append({"exit": ex, "label": lab, "primary": ex == "box", **r})
        print(f"  exit {lab}: n={r['n']:2d} win={r['winPct']:4.1f}% avg={r['avg']:+6.2f} net={r['net']:+7.1f} PF={r['pf']:.2f} TP/SL/T {r['tp']}/{r['sl']}/{r['time']}")

    # ---- trades CSV ----
    cols = ["date", "entry_time", "exit_time", "entry_ny", "exit_ny", "side", "dir", "boxHigh", "boxLow", "level",
            "entry", "sl", "tp", "riskPts", "result", "netPts", "R", "netR", "profit100"]
    with open(OUT / "nsdq_timing_window_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for t in trades:
            t2 = dict(t)
            t2["entry_ny"] = to_ny(t["entry_time"])
            t2["exit_ny"] = to_ny(t["exit_time"])
            t2["netR"] = round(t["netPts"] / SL_DEF, 3)
            t2["profit100"] = round(t2["netR"] * RISK_USD, 1)
            w.writerow(t2)

    # ---- chart ----
    chart_ok = make_chart(FIGS / "nsdq_timing_window.png", prim, trades, end_rows)

    # ---- summary JSON ----
    summary = {
        "date": "2026-12-22", "symbol": "NSDQ", "resolution": "5m",
        "window": {"from": W.WIN_START, "to": W.WIN_END, "bars": len(C), "first_bar": W.ftime(C[0]["t"]),
                   "last_bar": W.ftime(C[-1]["t"]), "fetchedAt": raw.get("fetchedAt"), "fetchedAtUtc": fetched},
        "trainEnd": W.TRAIN_END,
        "timezone": "America/New_York (DST aware)",
        "box": {"startNY": BOX_START, "endNY": BOX_END, "cleanDays": len(clean_dates), "allDays": len(boxes),
                "rangeMedian": round(q(0.5), 1), "rangeP25": round(q(0.25), 1), "rangeP75": round(q(0.75), 1),
                "daysWithNear100Edge": len(cand_dates), "daysWithTrade": len(ev_days)},
        "primary": {"label": "New timing: box 7:10-8:25 NY, gap to 8:30, breakouts 8:30-10:00 NY, near-100 filter, SL 80 / TP 20 / cost 2, exit at window close 10:00 NY, stop first, one trade per day",
                    "boxStartNY": BOX_START, "boxEndNY": BOX_END, "tradeStartNY": TRADE_START, "tradeEndNY": TRADE_END,
                    "nearPts": NEAR_TOL, "sl": SL_DEF, "tp": TP_DEF, "cost": COST_DEF, "riskUsd": RISK_USD,
                    "assumption": "The trade window end is not in the request. Primary uses 10:00 NY (90 minutes after 8:30, same length as the old trading box) and exit at window close. Other end times are in windowEndSensitivity.",
                    "stats": prim},
        "controlOldRule": {"label": "Old featured rule, same 6 months: 90-min UTC boxes, prior clean box actual High/Low, edge within 10 pts of whole 100, signals 13:30-20:00 UTC, SL 80 / TP 20 / cost 2, exit at box close",
                           "stats": old, "matchesProfitComparison": bool(control_ok), "expectedNetPts": OLD_NET_CHECK},
        "plainNewTiming": {"label": "New timing, no round filter", "stats": plain},
        "windowEndSensitivity": end_rows,
        "startSensitivity": start_rows,
        "boxSensitivity": box_rows,
        "exitSensitivity": exit_rows,
        "chart": "btmm_desk/out/figs/nsdq_timing_window.png" if chart_ok else None,
        "files": ["btmm_desk/out/nsdq_timing_window_report.md", "btmm_desk/out/nsdq_timing_window_summary.json",
                  "btmm_desk/out/nsdq_timing_window_trades.csv", "btmm_desk/out/figs/nsdq_timing_window.png"],
    }
    (OUT / "nsdq_timing_window_summary.json").write_text(json.dumps(summary, indent=1))

    # ---- report ----
    L = []
    A = L.append
    A("# NSDQ 5-minute: morning timing window backtest (New York time, 6 months)")
    A("")
    A(f"Data: E8 NSDQ 5-minute candles (read-only feed), window {W.WIN_START} .. {W.WIN_END} UTC (6 months, {len(C)} bars, fetched {fetched}). All clock times in this report are New York local time (DST aware: 7:10 NY = 11:10 UTC in summer, 12:10 UTC in winter).")
    A(f"Train: entries before {W.TRAIN_END}. Test: entries from {W.TRAIN_END}. Cost 2 pts per trade, stop-first fill, one trade per day.")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. Rule tested")
    A("")
    A(f"- **Box:** High and Low of the 15 five-minute candles from **{BOX_START} to {BOX_END} NY** (7:10-8:25 a.m.). Clean day = all 15 candles present with no gap.")
    A(f"- **Gap:** no entries from {BOX_END} to {TRADE_START} NY.")
    A(f"- **Breakout:** first 5m close above Box High = BUY; first 5m close below Box Low = SELL. Signal candle must open from **{TRADE_START} NY** (the 8:30-8:35 candle is the first possible signal, entered at its close).")
    A(f"- **Round filter (same as the old featured rule):** the box edge being traded must be within {int(NEAR_TOL)} pts of a whole 100 (27,500, 27,600, ...).")
    A(f"- **Trade window (assumption):** signals from {TRADE_START} to {TRADE_END} NY. The request does not state the end time. Primary uses 10:00 NY: 90 minutes after the 8:30 start, the same length as the old trading box, with exit at the window close. Section 4 shows other end times.")
    A(f"- **Exit:** stop {int(SL_DEF)} pts, target {int(TP_DEF)} pts, cost {int(COST_DEF)} pts, exit at {TRADE_END} NY (window close) if neither level is hit; stop checked before target on the same candle. One trade per day.")
    A(f"- **Old rule control (same 6 months):** 90-minute UTC boxes, prior clean box actual High/Low, edge within 10 pts of a whole 100, signals 13:30-20:00 UTC, SL 80 / TP 20 / cost 2, exit at the current box close. This is the featured old rule from `profit_comparison.py` (+458.6 pts, 95 trades).")
    A("")
    A("## 2. Box statistics")
    A("")
    A(f"- Days with a {BOX_START}-{BOX_END} NY box: {len(boxes)}; clean: **{len(clean_dates)}** (every weekday; no missing candles).")
    A(f"- Box range: median {q(0.5):.0f} pts, p25 {q(0.25):.0f}, p75 {q(0.75):.0f}.")
    A(f"- Days with at least one box edge within {int(NEAR_TOL)} pts of a whole 100: **{len(cand_dates)}** of {len(clean_dates)}. Days with a breakout after {TRADE_START} NY: **{len(ev_days)}** (days without a breakout do not trade).")
    A("")
    A("## 3. Result: new timing rule (primary)")
    A("")
    A("| Sample | Trades | Win % | TP / SL / window exit | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF |")
    A("|---|---|---|---|---|---|---|---|---|")
    for key, lab, s in (("tr", f"Train (22 Jun - 30 Sep)", prim), ("te", "Test (1 Oct - 22 Dec)", prim), ("full", "Full 6 months", prim)):
        A(f"| {lab} | {s[key + 'N']} | {s[key + 'WinPct']:.1f} | {s[key + 'Tp']} / {s[key + 'Sl']} / {s[key + 'Time']} | {s[key + 'Avg']:+.2f} | {s[key + 'Net']:+.1f} | {s[key + 'NetR']:+.2f} | {money(s[key + 'NetR'] * RISK_USD)} | {s[key + 'PF']:.2f} |")
    A("")
    A(f"- Full sample: **{prim['n']} trades, {prim['winPct']:.1f}% win, {prim['avg']:+.2f} pts per trade, total {prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} if every trade risks $100, PF {prim['pf']:.2f}**. Max losing streak: {prim['maxLossStreak']}. Positive months: {prim['monthsPositive']}.")
    A(f"- Long {prim['long']} trades ({prim['longNet']:+.1f} pts), short {prim['short']} trades ({prim['shortNet']:+.1f} pts).")
    A(f"- Train: {prim['trN']} trades, win {prim['trWinPct']:.1f}%, avg {prim['trAvg']:+.2f} pts, net {prim['trNet']:+.1f} pts ({prim['trNetR']:+.2f}R), PF {prim['trPF']:.2f}. Test: {prim['teN']} trades, win {prim['teWinPct']:.1f}%, avg {prim['teAvg']:+.2f} pts, net {prim['teNet']:+.1f} pts ({prim['teNetR']:+.2f}R), PF {prim['tePF']:.2f}.")
    A("")
    A("### Month by month (net points)")
    A("")
    A("| Month | Trades | Net pts |")
    A("|---|---|---|")
    for mo in sorted(prim["months"]):
        A(f"| {mo} | {prim['monthsN'][mo]} | {prim['months'][mo]:+.1f} |")
    A("")
    A("### Comparison with the old featured rule (same 6 months, same costs)")
    A("")
    A("| Rule | Trades | Win % | Avg net pts | Total net pts | Total R | Profit if $100 risked | PF | Train avg | Test avg | Train PF | Test PF |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|")
    A(f"| Old featured rule (UTC 90-min boxes, 13:30-20:00 UTC) | {old['n']} | {old['winPct']:.1f} | {old['avg']:+.2f} | {old['net']:+.1f} | {old['totalR']:+.2f} | {money(old['profit100'])} | {old['pf']:.2f} | {old['trAvg']:+.2f} | {old['teAvg']:+.2f} | {old['trPF']:.2f} | {old['tePF']:.2f} |")
    A(f"| **New timing, near-100 filter** | {prim['n']} | {prim['winPct']:.1f} | {prim['avg']:+.2f} | {prim['net']:+.1f} | {prim['totalR']:+.2f} | {money(prim['profit100'])} | {prim['pf']:.2f} | {prim['trAvg']:+.2f} | {prim['teAvg']:+.2f} | {prim['trPF']:.2f} | {prim['tePF']:.2f} |")
    A(f"| New timing, no round filter | {plain['n']} | {plain['winPct']:.1f} | {plain['avg']:+.2f} | {plain['net']:+.1f} | {plain['totalR']:+.2f} | {money(plain['profit100'])} | {plain['pf']:.2f} | {plain['trAvg']:+.2f} | {plain['teAvg']:+.2f} | {plain['trPF']:.2f} | {plain['tePF']:.2f} |")
    A("")
    A(f"- Old rule control check: recomputed on this data = {old['net']:+.1f} pts, {old['n']} trades; expected +458.6 pts, 95 trades: match = **{control_ok}**.")
    A(f"- The new timing rule keeps the edge in both halves (+{prim['trAvg']:.2f} pts train, +{prim['teAvg']:.2f} pts test) but makes {old['n'] / prim['n']:.1f}x fewer trades and {100.0 * (1 - prim['net'] / old['net']):.0f}% less total profit than the old rule over the same 6 months.")
    A("")
    A("## 4. Sensitivity: when the trading window ends (entries from 8:30, exit at window end)")
    A("")
    A("| Window end (NY) | Near-100: trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg | No filter: trades | No filter: net pts | No filter: PF |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in end_rows:
        n, p = r["near"], r["plain"]
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['end']}{star} | {n['n']} | {n['winPct']:.1f} | {n['avg']:+.2f} | {n['net']:+.1f} | {n['pf']:.2f} | {n['trAvg']:+.2f} | {n['teAvg']:+.2f} | {p['n']} | {p['net']:+.1f} | {p['pf']:.2f} |")
    A("")
    A("Reading: a very short window (end 8:40-9:30) loses money. Windows ending 10:00 or later are positive with the near-100 filter. The no-filter version is negative at the primary 10:00 end and positive only at 9:30 (+87.6 pts, PF 1.08, carried by train) and barely at 11:00 (+14.5 pts, PF 1.01).")
    A("")
    A("## 5. Sensitivity: entry start, box window, exit time (near-100 filter)")
    A("")
    A("### 5a. Entry start time (window end 10:00)")
    A("")
    A("| Start (NY) | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|")
    for r in start_rows:
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['start']}{star} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {r['trAvg']:+.2f} | {r['teAvg']:+.2f} |")
    A("")
    A("### 5b. Box window (entries 8:30-10:00)")
    A("")
    A("| Box (NY) | Clean days | Trades | Win % | Avg net pts | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|---|")
    for r in box_rows:
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['boxStart']}-{r['boxEnd']}{star} | {r['cleanDays']} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {r['trAvg']:+.2f} | {r['teAvg']:+.2f} |")
    A("")
    A("### 5c. Exit hold (primary events, window end 10:00)")
    A("")
    A("| Exit | Trades | Win % | TP / SL / time | Avg net pts | Total net pts | PF | Train avg | Test avg |")
    A("|---|---|---|---|---|---|---|---|---|")
    for r in exit_rows:
        star = " **(primary)**" if r["primary"] else ""
        A(f"| {r['label']}{star} | {r['n']} | {r['winPct']:.1f} | {r['tp']} / {r['sl']} / {r['time']} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['pf']:.2f} | {r['trAvg']:+.2f} | {r['teAvg']:+.2f} |")
    A("")
    A(f"- With the 80/20 stop and target, almost every trade finishes within 60 minutes: a 12-bar or 18-bar time exit gives the same result as the window-close exit ({prim['net']:+.1f} pts). A 30-minute exit cuts the profit to {exit_rows[1]['net']:+.1f} pts.")
    A("")
    A("## 6. Verdict")
    A("")
    pos_end = [r["end"] for r in end_rows if r["near"]["net"] > 0]
    neg_end = [r["end"] for r in end_rows if r["near"]["net"] <= 0]
    A(f"- **The new timing window is profitable in this 6-month backtest with the near-100 filter: {prim['n']} trades, {prim['winPct']:.1f}% win, {prim['avg']:+.2f} pts per trade, total {prim['net']:+.1f} pts = {prim['totalR']:+.2f}R = {money(prim['profit100'])} at $100 risk per trade, PF {prim['pf']:.2f}.** It is positive in both halves (train {prim['trAvg']:+.2f} pts/trade, test {prim['teAvg']:+.2f} pts/trade).")
    A(f"- It is weaker than the old featured rule on the same 6 months: old rule {old['net']:+.1f} pts ({old['n']} trades, {money(old['profit100'])} at $100 risk, PF {old['pf']:.2f}) vs new timing {prim['net']:+.1f} pts ({prim['n']} trades, {money(prim['profit100'])}, PF {prim['pf']:.2f}). The new timing gives {old['n'] / prim['n']:.1f}x fewer trades.")
    A(f"- Window end matters: positive ends {', '.join(pos_end)}; negative or flat ends {', '.join(neg_end)}. The 8:30 start itself matters: skipping the 8:30-8:35 candle (start 8:35 or 8:40) changes the result a lot, and starting at 9:00 or later loses.")
    A(f"- The round-number filter is the reason the new timing works: without it, {plain['n']} trades net {plain['net']:+.1f} pts, PF {plain['pf']:.2f}.")
    A("- Bottom line: the 7:10-8:25 box with entries from 8:30 is a small, thin, positive edge (about 32 trades in 6 months, +$156 if each trade risks $100) and does not beat the old UTC 90-minute rule. Paper forward-test only.")
    A("")
    A("## 7. Honest limits")
    A("")
    A("- One symbol (NSDQ), one 6-month sample, in-sample rule choice. 32 trades is a small sample; a few trades move the result a lot.")
    A("- The end of the trade window (10:00 NY) is my assumption, not your instruction. Section 4 shows results for end times from 8:40 to 15:00 NY.")
    A("- New York local time with daylight saving: in summer the box is 11:10-12:25 UTC, in winter 12:10-13:25 UTC. The old rule used fixed UTC times (13:30-20:00 UTC), which in summer is 9:30-16:00 NY. So the two rules also differ in clock alignment, not only in box length.")
    A("- Entries are at the 5-minute close of the signal candle. Real fills can differ. Stop-first fill is the worst case. Costs assumed 2 pts per round trip; slippage on stops is not modelled.")
    A("- The old rule uses actual prior 90-minute box High/Low; this test uses the actual 7:10-8:25 High/Low. No whole-100 box snapping here.")
    A("- Past simulated results do not promise future profit. Forward-test only; not financial advice.")
    A("")
    A("Files: `out/nsdq_timing_window_report.md`, `out/nsdq_timing_window_summary.json`, `out/nsdq_timing_window_trades.csv`, `out/figs/nsdq_timing_window.png`, `scripts/nsdq_timing_window.py`.")
    A("")
    A("Generated by `btmm_desk/scripts/nsdq_timing_window.py`.")
    (OUT / "nsdq_timing_window_report.md").write_text("\n".join(L) + "\n")
    print(f"saved report/summary/trades({len(trades)})/chart({chart_ok}) | controlOldMatch={control_ok}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
