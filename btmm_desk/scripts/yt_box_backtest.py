#!/usr/bin/env python3
"""yt_box_backtest.py - backtest of the YouTube screenshot box pattern (TEMPORARY params).

Data : btmm_desk/data/1m_6m_NSDQ.json, 1m_6m_BTCUSD.json (E8 1-minute
       candles, 220 days, fetched by fetch_1m_data.py in seconds).
       Every timeframe is built by resampling these 1-minute bars, and every
       open trade is walked forward on the 1-minute bars: the first minute
       that touches stop or target gives the exit (stop first if a single
       minute touches both).

Pattern (from btmm_desk/out/yt/yt_patterns_report.md):
  Box      = high / low of the previous `box_bars` closed bars of the timeframe.
  Mid line = 50 % of the box.
  Setups   (all TEMPORARY, read from the screenshots):
    trap_short : bar sweeps above the box high (high > box high) and closes
                 back inside the box -> SELL at the close.
                 Stop = sweep high + 5 % of box height. Target = box low.
    trap_long  : mirror (sweep below box low, close back inside) -> BUY.
    trap_both  : both sides; a bar that sweeps both edges and closes inside is skipped.
    break_both : close above box high -> BUY / below box low -> SELL.
                 Stop = edge -/+ 25 % of box height; target = edge +/- box height.
    mid_both   : close crosses the 50 % line (box high -> box low direction):
                 BUY above mid, target box high, stop box low; mirror SELL.

TEMPORARY parameters (replace after review): STOP_BUFFER=0.05, BREAK_STOP=0.25,
COST_R=0.02, TIMEOUT_BARS=2, BOX_BARS=[8,16,32,64], SPLIT_UTC=2026-10-01.

Outputs in btmm_desk/out/:
  yt_box_backtest_summary.json, yt_box_backtest_trades.csv,
  yt_box_backtest_report.md

Research only. Not financial advice.
"""
import argparse
import bisect
import json
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out"

# ---------------------------------------------------------------------------
# TEMPORARY parameters - from the YouTube screenshots (keep or change later)
# ---------------------------------------------------------------------------
TEMP_PARAMS = {
    "note": "TEMPORARY - read from the @BTMMHACK YouTube screenshots (yt_patterns_report.md). Replace after review.",
    "symbols": ["NSDQ", "BTCUSD"],
    "timeframes_min": [5, 15, 30, 60, 240, 1440],
    "box_bars": [8, 16, 32, 64],
    "variants": ["trap_short", "trap_long", "trap_both", "break_both", "mid_both"],
    "stop_buffer_box": 0.05,
    "break_stop_box": 0.25,
    "cost_r": 0.02,
    "timeout_bars": 2,
    "split_utc": "2026-10-01",
    "min_bars_full": 20,
    "min_bars_half": 8,
}
# ---------------------------------------------------------------------------

SPLIT_TS = int(datetime(2026, 10, 1, tzinfo=timezone.utc).timestamp())
TF_NAME = {5: "5m", 15: "15m", 30: "30m", 60: "1h", 240: "4h", 1440: "1D"}


def fmt(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%d %H:%M")


def load_1m(sym):
    d = json.loads((DATA / f"1m_6m_{sym}.json").read_text())
    cs = d["candles"]
    return {
        "symbol": sym,
        "ts": [c["t"] for c in cs],
        "o": [c["o"] for c in cs], "h": [c["h"] for c in cs],
        "l": [c["l"] for c in cs], "c": [c["c"] for c in cs],
        "fetchedAt": d.get("fetchedAt"),
    }


def resample(m1, tf_min):
    """1m arrays -> closed bars on the UTC epoch grid (bucket = t - t % step)."""
    step = tf_min * 60
    ts1 = m1["ts"]
    last = ts1[-1]
    need = max(2, tf_min // 2)
    bars = []
    ct = None
    for k in range(len(ts1)):
        t = ts1[k]
        b = t - t % step
        if b != ct:
            if ct is not None:
                bars.append(cur)
            ct = b
            cur = {"t": b, "o": m1["o"][k], "h": m1["h"][k], "l": m1["l"][k], "c": m1["c"][k], "n": 1}
        else:
            if m1["h"][k] > cur["h"]:
                cur["h"] = m1["h"][k]
            if m1["l"][k] < cur["l"]:
                cur["l"] = m1["l"][k]
            cur["c"] = m1["c"][k]
            cur["n"] += 1
    if ct is not None:
        bars.append(cur)
    out = [b for b in bars if b["n"] >= need and b["t"] + step <= last + 60]
    return out


def walk_exit(m1, t_entry, end_time, side, stop, target):
    """Walk the 1-minute bars from t_entry to end_time. Return (exit_price, t_exit, reason)."""
    ts1 = m1["ts"]
    i = bisect.bisect_left(ts1, t_entry)
    n = len(ts1)
    start = i
    h1, l1, c1 = m1["h"], m1["l"], m1["c"]
    while i < n and ts1[i] < end_time:
        hi, lo = h1[i], l1[i]
        if side == "long":
            hit_s = lo <= stop
            hit_t = hi >= target
        else:
            hit_s = hi >= stop
            hit_t = lo <= target
        if hit_s and hit_t:
            return stop, ts1[i], "SL"
        if hit_s:
            return stop, ts1[i], "SL"
        if hit_t:
            return target, ts1[i], "TP"
        i += 1
    if i == start:
        return None, None, "NODATA"
    return c1[i - 1], ts1[i - 1] + 60, "TIME"


def simulate(m1, bars, tf_min, box_bars, variant, p):
    step = tf_min * 60
    n = len(bars)
    T = [b["t"] for b in bars]
    O = [b["o"] for b in bars]
    H = [b["h"] for b in bars]
    L = [b["l"] for b in bars]
    C = [b["c"] for b in bars]
    buf = p["stop_buffer_box"]
    bstop = p["break_stop_box"]
    cost = p["cost_r"]
    timeout = p["timeout_bars"] * box_bars * step
    trades = []
    busy_until = 0
    for i in range(box_bars, n):
        t = T[i]
        if t < busy_until:
            continue
        bh = max(H[i - box_bars:i])
        bl = min(L[i - box_bars:i])
        br = bh - bl
        if br <= 0:
            continue
        o, h, l, c = O[i], H[i], L[i], C[i]
        mid = (bh + bl) / 2.0
        side = None
        stop = target = None
        if variant in ("trap_short", "trap_long", "trap_both"):
            short_sig = h > bh and bl < c < bh
            long_sig = l < bl and bl < c < bh
            if variant == "trap_short" and short_sig:
                side, stop, target = "short", h + buf * br, bl
            elif variant == "trap_long" and long_sig:
                side, stop, target = "long", l - buf * br, bh
            elif variant == "trap_both" and (short_sig != long_sig):
                if short_sig:
                    side, stop, target = "short", h + buf * br, bl
                else:
                    side, stop, target = "long", l - buf * br, bh
        elif variant == "break_both":
            if c > bh:
                side, stop, target = "long", bh - bstop * br, bh + br
            elif c < bl:
                side, stop, target = "short", bl + bstop * br, bl - br
        elif variant == "mid_both":
            pc = C[i - 1]
            if c > mid and pc <= mid:
                side, stop, target = "long", bl, bh
            elif c < mid and pc >= mid:
                side, stop, target = "short", bh, bl
        if side is None:
            continue
        E = c
        if side == "long":
            R = E - stop
            ok = R > 0 and target > E
        else:
            R = stop - E
            ok = R > 0 and target < E
        if not ok:
            continue
        t_entry = t + step
        res = walk_exit(m1, t_entry, t_entry + timeout, side, stop, target)
        xp, tx, reason = res
        if reason == "NODATA":
            continue
        pnl_r = ((xp - E) if side == "long" else (E - xp)) / R - cost
        trades.append({
            "side": side, "t_signal": t, "t_entry": t_entry, "entry": E,
            "stop": stop, "target": target, "t_exit": tx, "exit": xp,
            "reason": reason, "r_price": R, "pnl_r": pnl_r,
            "box_high": bh, "box_low": bl, "box_range": br,
            "dur_min": (tx - t_entry) / 60.0,
        })
        busy_until = tx
    return trades


def metrics(tr):
    n = len(tr)
    if n == 0:
        return {"n": 0, "win_rate": None, "avg_r": None, "sum_r": 0.0, "pf": None,
                "tp": 0, "sl": 0, "time": 0, "long": 0, "short": 0, "max_loss_streak": 0}
    wins = [x["pnl_r"] for x in tr if x["pnl_r"] > 0]
    losses = [x["pnl_r"] for x in tr if x["pnl_r"] <= 0]
    gw = sum(wins)
    gl = -sum(losses)
    streak = mx = 0
    for x in tr:
        if x["pnl_r"] <= 0:
            streak += 1
            mx = max(mx, streak)
        else:
            streak = 0
    return {
        "n": n,
        "win_rate": round(100.0 * len(wins) / n, 1),
        "avg_r": round(sum(x["pnl_r"] for x in tr) / n, 3),
        "sum_r": round(sum(x["pnl_r"] for x in tr), 2),
        "pf": (round(gw / gl, 2) if gl > 0 else None),
        "tp": sum(1 for x in tr if x["reason"] == "TP"),
        "sl": sum(1 for x in tr if x["reason"] == "SL"),
        "time": sum(1 for x in tr if x["reason"] == "TIME"),
        "long": sum(1 for x in tr if x["side"] == "long"),
        "short": sum(1 for x in tr if x["side"] == "short"),
        "max_loss_streak": mx,
    }


def naive_recheck(m1, bars, box_bars, variant, trade, p):
    """Independent bar-by-bar recheck of one trade (signal and exit)."""
    step = trade["t_entry"] - trade["t_signal"]
    idx = [k for k, b in enumerate(bars) if b["t"] == trade["t_signal"]][0]
    bh = max(b["h"] for b in bars[idx - box_bars:idx])
    bl = min(b["l"] for b in bars[idx - box_bars:idx])
    br = bh - bl
    sig = bars[idx]
    if variant.startswith("trap"):
        if trade["side"] == "short":
            assert sig["h"] > bh and bl < sig["c"] < bh, "signal mismatch short"
        else:
            assert sig["l"] < bl and bl < sig["c"] < bh, "signal mismatch long"
    assert abs(sig["c"] - trade["entry"]) < 1e-9
    assert abs(bh - trade["box_high"]) < 1e-9 and abs(bl - trade["box_low"]) < 1e-9
    # walk 1m bars with plain index loop
    ts1 = m1["ts"]; h1 = m1["h"]; l1 = m1["l"]; c1 = m1["c"]
    k = 0
    while k < len(ts1) and ts1[k] < trade["t_entry"]:
        k += 1
    end = trade["t_entry"] + p["timeout_bars"] * box_bars * step
    while k < len(ts1) and ts1[k] < end:
        if trade["side"] == "long":
            if l1[k] <= trade["stop"]:
                return abs(trade["exit"] - trade["stop"]) < 1e-9 and trade["reason"] == "SL"
            if h1[k] >= trade["target"]:
                return abs(trade["exit"] - trade["target"]) < 1e-9 and trade["reason"] == "TP"
        else:
            if h1[k] >= trade["stop"]:
                return abs(trade["exit"] - trade["stop"]) < 1e-9 and trade["reason"] == "SL"
            if l1[k] <= trade["target"]:
                return abs(trade["exit"] - trade["target"]) < 1e-9 and trade["reason"] == "TP"
        k += 1
    return trade["reason"] == "TIME" and abs(trade["exit"] - c1[k - 1]) < 1e-9


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-write", action="store_true")
    args = ap.parse_args(argv)
    p = TEMP_PARAMS
    t0 = time.time()
    data = {}
    for sym in p["symbols"]:
        m = load_1m(sym)
        data[sym] = m
        print(f"{sym}: {len(m['ts'])} 1m bars  {fmt(m['ts'][0])} .. {fmt(m['ts'][-1])}")

    rows = []
    all_trades = []
    for sym in p["symbols"]:
        m1 = data[sym]
        for tf in p["timeframes_min"]:
            bars = resample(m1, tf)
            if len(bars) < 100:
                continue
            for nb in p["box_bars"]:
                for variant in p["variants"]:
                    tr = simulate(m1, bars, tf, nb, variant, p)
                    for x in tr:
                        x.update(symbol=sym, tf=TF_NAME[tf], tf_min=tf, box_bars=nb, variant=variant)
                    all_trades.extend(tr)
                    train = [x for x in tr if x["t_entry"] < SPLIT_TS]
                    test = [x for x in tr if x["t_entry"] >= SPLIT_TS]
                    rows.append({"symbol": sym, "tf": TF_NAME[tf], "tf_min": tf, "box_bars": nb, "variant": variant,
                                 "full": metrics(tr), "train": metrics(train), "test": metrics(test)})
    all_trades.sort(key=lambda x: (x["symbol"], x["tf_min"], x["box_bars"], x["variant"], x["t_signal"]))

    # ---- verification: recheck a sample of trades bar by bar ----
    checked = ok = 0
    samples = []
    for sym in p["symbols"]:
        for tf in (5, 15, 60):
            for variant in ("trap_short", "break_both", "mid_both"):
                cand = [x for x in all_trades if x["symbol"] == sym and x["tf_min"] == tf and x["box_bars"] == 16 and x["variant"] == variant]
                if cand:
                    samples.append(cand[len(cand) // 2])
                    samples.append(cand[-1])
    bars_cache = {}
    for x in samples:
        key = (x["symbol"], x["tf_min"])
        if key not in bars_cache:
            bars_cache[key] = resample(data[x["symbol"]], x["tf_min"])
        checked += 1
        if naive_recheck(data[x["symbol"]], bars_cache[key], x["box_bars"], x["variant"], x, p):
            ok += 1

    # ---- sensitivity of the temporary knobs (trap_short only) ----
    sens = []
    sens_grid = {"stop_buffer_box": [0.0, 0.05, 0.10], "timeout_bars": [1, 2, 4]}
    for sym in p["symbols"]:
        m1 = data[sym]
        for tf in [5, 15, 30, 60, 240]:
            bars = resample(m1, tf)
            for nb in (8, 16):
                for buf in sens_grid["stop_buffer_box"]:
                    for tmo in sens_grid["timeout_bars"]:
                        p2 = dict(p, stop_buffer_box=buf, timeout_bars=tmo)
                        tr = simulate(m1, bars, tf, nb, "trap_short", p2)
                        train = [x for x in tr if x["t_entry"] < SPLIT_TS]
                        test = [x for x in tr if x["t_entry"] >= SPLIT_TS]
                        mf, ma, mb = metrics(tr), metrics(train), metrics(test)
                        sens.append({"symbol": sym, "tf": TF_NAME[tf], "box_bars": nb, "stop_buffer_box": buf, "timeout_bars": tmo,
                                     "full": mf, "train": ma, "test": mb})
    sens_ok = [x for x in sens if x["full"]["n"] >= p["min_bars_full"] and x["train"]["n"] >= p["min_bars_half"] and x["test"]["n"] >= p["min_bars_half"]
               and x["full"]["sum_r"] > 0 and x["train"]["sum_r"] > 0 and x["test"]["sum_r"] > 0]
    sens_pos_full = [x for x in sens if x["full"]["n"] >= p["min_bars_half"] and x["full"]["sum_r"] > 0]

    # ---- robust configs: positive in both halves with enough trades ----
    robust = [r for r in rows
              if r["full"]["n"] >= p["min_bars_full"] and r["train"]["n"] >= p["min_bars_half"] and r["test"]["n"] >= p["min_bars_half"]
              and r["full"]["sum_r"] > 0 and r["train"]["sum_r"] > 0 and r["test"]["sum_r"] > 0]
    robust.sort(key=lambda r: -r["full"]["sum_r"])
    positive_full = [r for r in rows if r["full"]["n"] >= p["min_bars_half"] and r["full"]["sum_r"] > 0]

    def summarise(rows_, keys):
        out = {}
        for r in rows_:
            k = "/".join(str(r[x]) for x in keys)
            m = r["full"]
            o = out.setdefault(k, {"configs": 0, "trades": 0, "sum_r": 0.0, "positive_configs": 0, "n_pos": 0})
            o["configs"] += 1
            o["trades"] += m["n"]
            o["sum_r"] += m["sum_r"]
            if m["sum_r"] > 0:
                o["positive_configs"] += 1
            if r["full"]["n"] >= p["min_bars_half"] and m["sum_r"] > 0:
                o["n_pos"] += 1
        return out

    summary = {
        "generatedAt": int(time.time()),
        "params": p,
        "data": {s: {"bars_1m": len(data[s]["ts"]), "first": fmt(data[s]["ts"][0]), "last": fmt(data[s]["ts"][-1])} for s in p["symbols"]},
        "configs": len(rows),
        "trades": len(all_trades),
        "positiveFull": len(positive_full),
        "robustBothHalves": len(robust),
        "verification": {"samples": checked, "matched": ok},
        "byVariant": summarise(rows, ["variant"]),
        "bySymbolVariant": summarise(rows, ["symbol", "variant"]),
        "byTfVariant": summarise(rows, ["tf", "variant"]),
        "byBoxVariant": summarise(rows, ["box_bars", "variant"]),
        "table": rows,
        "robust": robust,
        "sensitivity": {"grid": sens_grid, "settings": len(sens), "positiveFull": len(sens_pos_full), "robustBothHalves": len(sens_ok), "robustList": sens_ok, "all": sens},
        "elapsedSec": round(time.time() - t0, 1),
    }

    if not args.no_write:
        OUT.mkdir(exist_ok=True)
        (OUT / "yt_box_backtest_summary.json").write_text(json.dumps(summary, indent=1))
        cols = ["symbol", "tf", "tf_min", "box_bars", "variant", "side", "t_signal", "t_entry", "entry", "stop", "target", "t_exit", "exit", "reason", "r_price", "pnl_r", "dur_min", "box_high", "box_low", "box_range"]
        with open(OUT / "yt_box_backtest_trades.csv", "w", newline="") as fh:
            import csv
            w = csv.writer(fh)
            w.writerow(cols + ["t_signal_utc", "t_entry_utc", "t_exit_utc"])
            for x in all_trades:
                w.writerow([x[c] if not isinstance(x[c], float) else round(x[c], 4) for c in cols]
                           + [fmt(x["t_signal"]), fmt(x["t_entry"]), fmt(x["t_exit"])])

    # ---- stdout ----
    print(f"\nconfigs {len(rows)}  trades {len(all_trades)}  positive full {len(positive_full)}  robust both halves {len(robust)}  elapsed {summary['elapsedSec']}s")
    print(f"verification: {ok}/{checked} trades rechecked bar by bar")
    print("\nby variant (full sample, all TFs and box sizes):")
    for k, v in summary["byVariant"].items():
        print(f"  {k:11s} trades={v['trades']:5d} sumR={v['sum_r']:9.1f} configs_pos={v['positive_configs']:3d}/{v['configs']}")
    print("\nby symbol/variant:")
    for k, v in summary["bySymbolVariant"].items():
        print(f"  {k:20s} trades={v['trades']:5d} sumR={v['sum_r']:9.1f} pos={v['positive_configs']:3d}/{v['configs']}")
    print("\nprimary: trap_short, box 16 bars, per symbol/TF (full | train | test):")
    for r in rows:
        if r["variant"] == "trap_short" and r["box_bars"] == 16:
            f, a, b = r["full"], r["train"], r["test"]
            print(f"  {r['symbol']:6s} {r['tf']:3s} n={f['n']:3d} win={str(f['win_rate']):5s} avgR={str(f['avg_r']):6s} sumR={f['sum_r']:7.2f} PF={str(f['pf']):4s} | tr n={a['n']:3d} sumR={a['sum_r']:7.2f} | te n={b['n']:3d} sumR={b['sum_r']:7.2f}")
    print("\nrobust both halves (top 12):")
    for r in robust[:12]:
        f = r["full"]
        print(f"  {r['symbol']:6s} {r['tf']:3s} box={r['box_bars']:2d} {r['variant']:10s} n={f['n']:3d} win={f['win_rate']} avgR={f['avg_r']} sumR={f['sum_r']} PF={f['pf']} | tr {r['train']['sum_r']} te {r['test']['sum_r']}")
    print(f"\nsensitivity (trap_short, box 8/16, stop buffer 0/0.05/0.10, timeout 1/2/4 bars): {len(sens_pos_full)}/{len(sens)} positive full, {len(sens_ok)}/{len(sens)} positive in both halves with n>= {p['min_bars_full']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
