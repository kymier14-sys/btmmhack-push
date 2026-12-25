#!/usr/bin/env python3
"""yt_box_walkforward.py - walk-forward / robustness study of the live box sweep rule.

Live rule (alerts/box_alert.mjs, alert only):
  box = high / low of the previous `box_bars` closed 5-minute bars
  alert = a closed 5m bar with high > box high and box low < close < box high
  cooldown = 2 * box_bars + 1 bars from the last signal (17 bars for box 8)

The alert sends no orders. This study measures the rule as a hypothetical short
trade (the same TEMP exit as btmm_desk/scripts/yt_box_backtest.py):
  entry = signal bar close, stop = sweep high + 5 % of box height,
  target = box low, timeout = 2 * box_bars bars, stop wins inside one bar.
  R = entry - stop (price); cost is subtracted in R units. No real orders.

Data: btmm_desk/data/1m_6m_<SYM>.json (E8 1-minute candles, 220 days), one
file per live watchlist pair (12): GBPAUD, GBPCAD, GBPCHF, GBPJPY, GBPNZD,
GBPUSD, DAX, DOW, NSDQ, SP, WTI, BTCUSD. Every 5-minute bar is built from the
1-minute bars (grid 300 s, first 1m open, max high, min low, last 1m close) and
every open trade is walked minute by minute (stop first inside one minute).

Why not the 5m6m_<SYM>.json files: they were pulled from E8 on 2026-12-22
(resolution 5) and their CLOSE differs from the same E8 1-minute candles for
about 99 % of the June-July bars and 87 % of June bars (0 % in Sep-Dec). The
data_check section of the summary records this. The study therefore uses only
the 1-minute files. A 5m-bar walk on the same resampled bars is reported as a
bias check.

What is reported (Part A = 12 pairs pooled, all pairs separate):
  - fixed box 6 / 8 / 10: in-sample (first 60 % of the window) vs
    out-of-sample (last 40 %);
  - rolling walk-forward: 45-day train window picks the box size (6/8/10) with
    the best sum R, the next 20 days are the test window (step 20 days);
  - costs 2 % / 4 % / 8 % of R and the break-even cost;
  - session filter: Asia 00:00-07:00 UTC, London 07:00-12:00, New York
    12:00-21:00, late 21:00-24:00;
  - 25-pip filter on the sweep depth (bar high - box high):
    FX = 25 pips or more; indices / WTI / BTCUSD = 25 % of the box range or
    more, at least 25 pips (pip = 1 for DAX, DOW, NSDQ, SP, WTI, BTCUSD).

Outputs: btmm_desk/out/yt_box_walkforward_summary.json
Research only. Not financial advice.
"""
import json
import math
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out"
sys.path.insert(0, str(HERE))
import yt_box_backtest as yb  # read-only import: load_1m, resample, walk_exit, simulate, metrics

M5 = 300
DAY = 86400

PARAMS = {
    "box_grid": [6, 8, 10],
    "timeout_bars_mult": 2,
    "stop_buffer_box": 0.05,
    "cost_r": 0.02,
    "cost_grid": [0.02, 0.04, 0.08],
    "is_frac": 0.6,
    "roll_train_days": 45,
    "roll_test_days": 20,
    "roll_step_days": 20,
    "min_train_trades": 10,
    "sweep_pips_min": 25,
    "nonfx_sweep_box_frac": 0.25,
}

PIP = {
    "GBPAUD": 0.0001, "GBPCAD": 0.0001, "GBPCHF": 0.0001, "GBPJPY": 0.01,
    "GBPNZD": 0.0001, "GBPUSD": 0.0001,
    "DAX": 1.0, "DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "WTI": 1.0, "BTCUSD": 1.0,
}
FX = {"GBPAUD", "GBPCAD", "GBPCHF", "GBPJPY", "GBPNZD", "GBPUSD"}
SYMBOLS = ["GBPAUD", "GBPCAD", "GBPCHF", "GBPJPY", "GBPNZD", "GBPUSD", "DAX", "DOW", "NSDQ", "SP", "WTI", "BTCUSD"]


def fmt(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%d %H:%M")


def day(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%d")


def month(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m")


def session_of(t):
    h = (int(t) % DAY) // 3600
    if h < 7:
        return "asia"
    if h < 12:
        return "london"
    if h < 21:
        return "ny"
    return "late"


def build_trade(sym, sig_t, entry, stop, target, t_entry, t_exit, exit_px, reason, bh, bl, sweep_high, params):
    pip = PIP[sym]
    br = bh - bl
    depth = sweep_high - bh
    sweep_pips = depth / pip
    box_pips = br / pip
    min_pips = params["sweep_pips_min"] if sym in FX else max(params["sweep_pips_min"], params["nonfx_sweep_box_frac"] * box_pips)
    r_price = stop - entry
    gross_r = (entry - exit_px) / r_price
    return {
        "symbol": sym,
        "t_signal": int(sig_t),
        "t_entry": int(t_entry),
        "t_exit": int(t_exit),
        "entry": entry,
        "stop": stop,
        "target": target,
        "exit": exit_px,
        "reason": reason,
        "gross_r": gross_r,
        "cost_r": params["cost_r"],
        "r_price": r_price,
        "r_pips": r_price / pip,
        "box_high": bh,
        "box_low": bl,
        "box_range": br,
        "box_pips": box_pips,
        "sweep_depth": depth,
        "sweep_pips": sweep_pips,
        "min_sweep_pips": min_pips,
        "filt25": sweep_pips >= min_pips,
        "session": session_of(sig_t),
        "day": day(sig_t),
        "dur_min": (t_exit - t_entry) / 60.0,
    }


def simulate_1m(m1, bars, box_bars, sym, params):
    """Live rule (cooldown 2*box+1 bars) with a minute-by-minute exit walk."""
    buf = params["stop_buffer_box"]
    timeout_bars = params["timeout_bars_mult"] * box_bars
    cooldown = 2 * box_bars + 1
    T = [b["t"] for b in bars]
    H = [b["h"] for b in bars]
    L = [b["l"] for b in bars]
    C = [b["c"] for b in bars]
    n = len(bars)
    out = []
    next_ok = 0
    for i in range(box_bars, n):
        if i < next_ok:
            continue
        bh = max(H[i - box_bars:i])
        bl = min(L[i - box_bars:i])
        br = bh - bl
        if br <= 0:
            continue
        h, l, c = H[i], L[i], C[i]
        if not (h > bh and bl < c < bh):
            continue
        entry = c
        stop = h + buf * br
        target = bl
        if not (stop > entry and target < entry):
            continue
        t_entry = T[i] + M5
        xp, tx, reason = yb.walk_exit(m1, t_entry, t_entry + timeout_bars * M5, "short", stop, target)
        if reason == "NODATA":
            continue
        out.append(build_trade(sym, T[i], entry, stop, target, t_entry, tx, xp, reason, bh, bl, h, params))
        next_ok = i + cooldown
    return out


def simulate_5m(bars, box_bars, sym, params):
    """Same rule, exit walked on the 5-minute bars (stop first). Bias check only."""
    buf = params["stop_buffer_box"]
    timeout_bars = params["timeout_bars_mult"] * box_bars
    cooldown = 2 * box_bars + 1
    T = [b["t"] for b in bars]
    H = [b["h"] for b in bars]
    L = [b["l"] for b in bars]
    C = [b["c"] for b in bars]
    n = len(bars)
    out = []
    next_ok = 0
    for i in range(box_bars, n - 1):
        if i < next_ok:
            continue
        bh = max(H[i - box_bars:i])
        bl = min(L[i - box_bars:i])
        br = bh - bl
        if br <= 0:
            continue
        h, l, c = H[i], L[i], C[i]
        if not (h > bh and bl < c < bh):
            continue
        entry = c
        stop = h + buf * br
        target = bl
        if not (stop > entry and target < entry):
            continue
        last_j = min(n - 1, i + timeout_bars)
        xp = tx = reason = None
        for j in range(i + 1, last_j + 1):
            if H[j] >= stop:
                xp, tx, reason = stop, T[j] + M5, "SL"
                break
            if L[j] <= target:
                xp, tx, reason = target, T[j] + M5, "TP"
                break
        if reason is None:
            xp, tx, reason = C[last_j], T[last_j] + M5, "TIME"
        out.append(build_trade(sym, T[i], entry, stop, target, T[i] + M5, tx, xp, reason, bh, bl, h, params))
        next_ok = i + cooldown
    return out


def mstats(tr, cost=None):
    n = len(tr)
    if n == 0:
        return {"n": 0, "win_rate": None, "avg_r": None, "sum_r": 0.0, "max_loss_streak": 0,
                "tp": 0, "sl": 0, "time": 0, "avg_r_pips": None, "avg_gross_r": None}
    pn = [x["gross_r"] - (x["cost_r"] if cost is None else cost) for x in tr]
    wins = [p for p in pn if p > 0]
    streak = mx = 0
    for p in pn:
        if p <= 0:
            streak += 1
            mx = max(mx, streak)
        else:
            streak = 0
    return {
        "n": n,
        "win_rate": round(100.0 * len(wins) / n, 1),
        "avg_r": round(sum(pn) / n, 4),
        "sum_r": round(sum(pn), 2),
        "max_loss_streak": mx,
        "tp": sum(1 for x in tr if x["reason"] == "TP"),
        "sl": sum(1 for x in tr if x["reason"] == "SL"),
        "time": sum(1 for x in tr if x["reason"] == "TIME"),
        "avg_r_pips": round(sum(x["r_pips"] for x in tr) / n, 3),
        "avg_gross_r": round(sum(x["gross_r"] for x in tr) / n, 4),
    }


def isoos(trades, cut):
    return [x for x in trades if x["t_signal"] < cut], [x for x in trades if x["t_signal"] >= cut]


def rolling_wf(by_box, ts0, ts1, params, cost=None):
    """45-day train picks box (6/8/10) with the best sum R; next 20 days = test."""
    tr_days = params["roll_train_days"]
    te_days = params["roll_test_days"]
    st_days = params["roll_step_days"]
    boxes = params["box_grid"]
    windows = []
    pool = []
    start = ts0
    while start + (tr_days + te_days) * DAY <= ts1 + DAY:
        tr_end = start + tr_days * DAY
        te_end = tr_end + te_days * DAY
        picks = {}
        chosen = 8
        best_sum = None
        for b in boxes:
            tr = [x for x in by_box[b] if start <= x["t_signal"] < tr_end]
            st = mstats(tr, cost)
            picks[str(b)] = st
            if st["n"] >= params["min_train_trades"] and (best_sum is None or st["sum_r"] > best_sum):
                best_sum = st["sum_r"]
                chosen = b
        tst = [x for x in by_box[chosen] if tr_end <= x["t_signal"] < te_end]
        row = {"train_from": day(start), "train_to": day(tr_end), "test_to": day(te_end), "chosen": chosen,
               "picks": picks, "test": mstats(tst, cost)}
        windows.append(row)
        pool.extend(tst)
        start += st_days * DAY
    return {"windows": windows, "pooled": mstats(pool, cost), "trades": pool}


def analyse(name, trades_by_box, ts0, ts1, params):
    cut = ts0 + params["is_frac"] * (ts1 - ts0)
    res = {"name": name, "window": [fmt(ts0), fmt(ts1)], "cut": fmt(cut), "cut_ts": int(cut), "configs": {}, "symbols": {}}
    for b in params["box_grid"]:
        trn, tst = isoos(trades_by_box[b], cut)
        res["configs"][str(b)] = {"full": mstats(trades_by_box[b]), "is": mstats(trn), "oos": mstats(tst)}
    wf = rolling_wf(trades_by_box, ts0, ts1, params)
    res["walkforward"] = {
        "train_days": params["roll_train_days"], "test_days": params["roll_test_days"], "step_days": params["roll_step_days"],
        "windows": [{k: v for k, v in w.items() if k != "picks"} for w in wf["windows"]],
        "pooled": wf["pooled"],
        "picks": {str(b): sum(1 for w in wf["windows"] if w["chosen"] == b) for b in params["box_grid"]},
    }
    b8 = trades_by_box[8]
    is8, oos8 = isoos(b8, cut)
    by_sym_oos8 = {}
    for s in sorted(set(x["symbol"] for x in b8)):
        by_sym_oos8[s] = [x for x in oos8 if x["symbol"] == s]
    wf_costs = {}
    for c in params["cost_grid"]:
        wf_costs["cost_%d" % round(c * 100)] = rolling_wf(trades_by_box, ts0, ts1, params, c)["pooled"]
    res["oos_box8"] = {
        "sessions": {s: mstats([x for x in oos8 if x["session"] == s]) for s in ("asia", "london", "ny", "late")},
        "sessions_full": {s: mstats([x for x in b8 if x["session"] == s]) for s in ("asia", "london", "ny", "late")},
        "filter25": {
            "oos_all": mstats(oos8),
            "oos_pass": mstats([x for x in oos8 if x["filt25"]]),
            "oos_fail": mstats([x for x in oos8 if not x["filt25"]]),
            "full_all": mstats(b8),
            "full_pass": mstats([x for x in b8 if x["filt25"]]),
            "full_fail": mstats([x for x in b8 if not x["filt25"]]),
        },
        "costs_oos": {("cost_%d" % round(c * 100)): mstats(oos8, c) for c in params["cost_grid"]},
        "costs_wf": wf_costs,
        "costs_full": {("cost_%d" % round(c * 100)): mstats(b8, c) for c in params["cost_grid"]},
        "breakeven_cost_r_oos": mstats(oos8)["avg_gross_r"],
        "breakeven_cost_r_full": mstats(b8)["avg_gross_r"],
    }
    for s in sorted(set(x["symbol"] for x in b8)):
        res["symbols"][s] = {
            "is": mstats([x for x in is8 if x["symbol"] == s]),
            "oos": mstats(by_sym_oos8[s]),
            "full": mstats([x for x in b8 if x["symbol"] == s]),
            "full_pass25": mstats([x for x in b8 if x["symbol"] == s and x["filt25"]]),
            "oos_pass25": mstats([x for x in oos8 if x["symbol"] == s and x["filt25"]]),
        }
    return res


def data_check(symbols):
    """Compare the old native 5m files (5m6m_*.json, fetched 2026-12-22) with the
    1m-resampled 5m bars. Returns mismatch share by month for each symbol."""
    out = {}
    for sym in symbols:
        p = DATA / f"5m6m_{sym}.json"
        if not p.exists():
            out[sym] = {"file": None}
            continue
        m1 = yb.load_1m(sym)
        r5 = {b["t"]: b for b in yb.resample(m1, 5)}
        F = {int(c["t"]): c for c in json.loads(p.read_text())["candles"]}
        common = sorted(set(r5) & set(F))
        mm = [t for t in common if not (abs(r5[t]["h"] - F[t]["h"]) < 1e-6 and abs(r5[t]["l"] - F[t]["l"]) < 1e-6 and abs(r5[t]["c"] - F[t]["c"]) < 1e-6)]
        c = Counter(month(t) for t in mm)
        tot = Counter(month(t) for t in common)
        out[sym] = {
            "file": p.name, "common": len(common), "mismatch": len(mm),
            "mismatch_pct": round(100.0 * len(mm) / len(common), 1) if common else None,
            "by_month_pct": {m: round(100.0 * c.get(m, 0) / tot[m], 1) for m in sorted(tot)},
        }
    return out


def main():
    t0 = time.time()
    p = PARAMS
    out = {"generatedAt": int(time.time()), "params": p, "pip": PIP, "fx": sorted(FX), "symbols": SYMBOLS}

    # 1) same data, same rule as the original backtest (busy-until-exit, box 8, 5m): sanity check
    orig = {}
    for sym in ["NSDQ", "BTCUSD"]:
        m1 = yb.load_1m(sym)
        bars = yb.resample(m1, 5)
        f = yb.metrics(yb.simulate(m1, bars, 5, 8, "trap_short", yb.TEMP_PARAMS))
        orig[sym] = {"n": f["n"], "win_rate": f["win_rate"], "avg_r": f["avg_r"], "sum_r": f["sum_r"]}
    out["original_backtest_box8_check"] = orig
    print("original backtest check (busy-until-exit rule, box 8, 5m):", json.dumps(orig))

    # 2) data check: old native 5m files vs 1m-resampled bars
    out["data_check_5m6m_vs_1m"] = data_check(SYMBOLS)
    for sym, v in out["data_check_5m6m_vs_1m"].items():
        if v.get("file"):
            print(f"data check {sym:7s}: mismatch {v['mismatch']}/{v['common']} ({v['mismatch_pct']}%)  by month {v['by_month_pct']}")

    # 3) Part A: 1-minute walk, live cooldown rule, 12 watchlist pairs
    A = {b: [] for b in p["box_grid"]}
    ts0 = ts1 = None
    info = {}
    bias = {}
    for sym in SYMBOLS:
        m1 = yb.load_1m(sym)
        bars = yb.resample(m1, 5)
        if not bars:
            continue
        ts0 = bars[0]["t"] if ts0 is None else min(ts0, bars[0]["t"])
        ts1 = bars[-1]["t"] if ts1 is None else max(ts1, bars[-1]["t"])
        info[sym] = {"bars_1m": len(m1["ts"]), "bars_5m": len(bars), "from": fmt(m1["ts"][0]), "to": fmt(m1["ts"][-1])}
        for b in p["box_grid"]:
            A[b].extend(simulate_1m(m1, bars, b, sym, p))
        a8 = [x for x in A[8] if x["symbol"] == sym]
        b8 = simulate_5m(bars, 8, sym, p)
        bias[sym] = {"1m_walk": mstats(a8), "5m_bar_walk": mstats(b8)}
        print(f"{sym:7s} 5m bars {len(bars):6d}  box8 1m-walk n={len(a8):5d} sumR={mstats(a8)['sum_r']:8.2f} | 5m-bar-walk n={len(b8):5d} sumR={mstats(b8)['sum_r']:8.2f}")
    out["partA_1m_walk"] = analyse("A: 1m walk, 12 watchlist pairs, live cooldown rule", A, ts0, ts1, p)
    out["partA_1m_walk"]["data"] = info
    out["partA_1m_walk"]["bar_walk_bias_box8"] = bias
    out["elapsedSec"] = round(time.time() - t0, 1)

    OUT.mkdir(exist_ok=True)
    path = OUT / "yt_box_walkforward_summary.json"
    path.write_text(json.dumps(out, indent=1))

    r = out["partA_1m_walk"]
    print("\n== " + r["name"] + " ==")
    print(f"window {r['window'][0]} .. {r['window'][1]}  cut {r['cut']}")
    for b, c in r["configs"].items():
        f, i, o = c["full"], c["is"], c["oos"]
        print(f"  box {b:>2}: full n={f['n']:5d} win={f['win_rate']} avgR={f['avg_r']} sumR={f['sum_r']:8.2f} | IS n={i['n']:5d} win={i['win_rate']} avgR={i['avg_r']} sumR={i['sum_r']:8.2f} | OOS n={o['n']:5d} win={o['win_rate']} avgR={o['avg_r']} sumR={o['sum_r']:8.2f} maxLossStreak={o['max_loss_streak']}")
    wf = r["walkforward"]
    print(f"  walk-forward: {len(wf['windows'])} windows, picks {wf['picks']}, pooled OOS n={wf['pooled']['n']} win={wf['pooled']['win_rate']} avgR={wf['pooled']['avg_r']} sumR={wf['pooled']['sum_r']} maxLossStreak={wf['pooled']['max_loss_streak']}")
    for w in wf["windows"]:
        print(f"    train {w['train_from']}..{w['train_to']} -> box {w['chosen']} | test to {w['test_to']} n={w['test']['n']} sumR={w['test']['sum_r']} avgR={w['test']['avg_r']}")
    o8 = r["oos_box8"]
    print("  OOS box 8 costs:", {k: (v["avg_r"], v["sum_r"]) for k, v in o8["costs_oos"].items()})
    print("  WF costs:", {k: (v["avg_r"], v["sum_r"]) for k, v in o8["costs_wf"].items()})
    print("  full box 8 costs:", {k: (v["avg_r"], v["sum_r"]) for k, v in o8["costs_full"].items()})
    print("  breakeven cost_r: OOS", o8["breakeven_cost_r_oos"], "full", o8["breakeven_cost_r_full"])
    print("  OOS box 8 sessions:", {k: (v["n"], v["sum_r"], v["avg_r"], v["win_rate"]) for k, v in o8["sessions"].items()})
    print("  full box 8 sessions:", {k: (v["n"], v["sum_r"], v["avg_r"], v["win_rate"]) for k, v in o8["sessions_full"].items()})
    fl = o8["filter25"]
    print("  box 8 filter25 OOS all/pass/fail:", [(fl[k]["n"], fl[k]["sum_r"], fl[k]["avg_r"], fl[k]["win_rate"]) for k in ("oos_all", "oos_pass", "oos_fail")])
    print("  box 8 filter25 full all/pass/fail:", [(fl[k]["n"], fl[k]["sum_r"], fl[k]["avg_r"], fl[k]["win_rate"]) for k in ("full_all", "full_pass", "full_fail")])
    print("  per symbol (box 8):")
    for s, v in r["symbols"].items():
        print(f"    {s:7s} IS n={v['is']['n']:4d} sumR={v['is']['sum_r']:8.2f} avgR={v['is']['avg_r']:7} | OOS n={v['oos']['n']:4d} win={v['oos']['win_rate']} avgR={v['oos']['avg_r']:7} sumR={v['oos']['sum_r']:8.2f} | pass25 full n={v['full_pass25']['n']:4d} sumR={v['full_pass25']['sum_r']:8.2f} avgR={v['full_pass25']['avg_r']}")
    print(f"\nwrote {path}  elapsed {out['elapsedSec']}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
