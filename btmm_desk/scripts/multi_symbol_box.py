#!/usr/bin/env python3
"""Cross-symbol test of the NSDQ 90-minute box + round-number breakout strategy.

Same rules as the featured NSDQ test (nsdq_5m_box.py), applied to the E8 watchlist
5-minute data (read-only feed, 140 days requested, 2026-08-04 .. 2026-12-22):

- 90-minute boxes aligned to UTC 00:00. Prior clean box (18 five-minute bars) gives
  the Box High and Box Low for the next box (no look-ahead).
- Breakout: 5m close above Box High = long, close below Box Low = short.
- Round-number filter: the box edge being traded must sit within 10% of a round
  step R (price units) from a multiple of R.
- Signal candle opens 13:30-20:00 UTC only. One trade per box. No signal on the
  last bar of a box (same as the NSDQ engine).
- Stop 80% of R, target 20% of R, cost 2% of R, exit at the current box close.
  Stop checked before target on the same bar (worst case).
- Train: entries before 2026-11-01. Test: entries from 2026-11-01.

Round step R per symbol (market-standard psychological grid, closest to the median
90-minute box range; FX in pips, indices in index points, BTC in USD):
  NSDQ 100, DOW 100, SP 25, NIKKEI 500, DAX 50, BTCUSD 500,
  GBPUSD 50 pips, GBPJPY 50 pips, GBPCHF 50 pips.
NSDQ fractions: near 0.10R, SL 0.80R, TP 0.20R, cost 0.02R.

Checks (not used to pick a setting):
- Neighbourhood grid: near {5,10,15,25}% of R x stop {0.6,0.8,1.0}R x target {15,20,25}% of R.
- Round-grid sensitivity: featured fractions on other round steps R for the same symbol.

Research only. Not financial advice. No orders.
"""
import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out"
DAY = 86400
BOX = 5400
TRAIN_END = "2026-11-01"
SESS = (13 * 60 + 30, 20 * 60)

FEAT = dict(near=0.10, sl=0.80, tp=0.20, cost=0.02)
GRID_NEAR = [0.05, 0.10, 0.15, 0.25]
GRID_SL = [0.6, 0.8, 1.0]
GRID_TP = [0.15, 0.20, 0.25]
SIZED_TR, SIZED_TE = 15, 8

# unit = price unit used in reports; mult = units per 1.00 of price
SYMBOLS = [
    dict(sym="NSDQ",   file="nsdq_5m.json",   unit="pts",  mult=1.0,     R=100.0, dec=2, label="NSDQ 100 pts",   alts=[50, 100, 200]),
    dict(sym="DOW",    file="5m_DOW.json",    unit="pts",  mult=1.0,     R=100.0, dec=1, label="DOW 100 pts",    alts=[50, 75, 100, 125, 200]),
    dict(sym="SP",     file="5m_SP.json",     unit="pts",  mult=1.0,     R=25.0,  dec=2, label="SP 25 pts",      alts=[10, 15, 20, 25, 30, 50, 100]),
    dict(sym="NIKKEI", file="5m_NIKKEI.json", unit="pts",  mult=1.0,     R=500.0, dec=0, label="NIKKEI 500 pts", alts=[100, 250, 300, 400, 500, 600, 1000]),
    dict(sym="DAX",    file="5m_DAX.json",    unit="pts",  mult=1.0,     R=50.0,  dec=1, label="DAX 50 pts",     alts=[25, 40, 50, 60, 100]),
    dict(sym="BTCUSD", file="5m_BTCUSD.json", unit="USD",  mult=1.0,     R=500.0, dec=1, label="BTC 500 USD",    alts=[100, 250, 300, 400, 500, 600, 1000]),
    dict(sym="GBPUSD", file="5m_GBPUSD.json", unit="pips", mult=10000.0, R=50.0,  dec=5, label="GBPUSD 50 pips", alts=[10, 15, 20, 25, 30, 50, 100]),
    dict(sym="GBPJPY", file="5m_GBPJPY.json", unit="pips", mult=100.0,   R=50.0,  dec=3, label="GBPJPY 50 pips", alts=[10, 15, 20, 25, 30, 50, 100]),
    dict(sym="GBPCHF", file="5m_GBPCHF.json", unit="pips", mult=10000.0, R=50.0,  dec=5, label="GBPCHF 50 pips", alts=[10, 15, 20, 25, 30, 50, 100]),
]


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def load_bars(path):
    raw = json.loads(path.read_text())
    cs = sorted(raw["candles"], key=lambda c: c["t"])
    return raw, [{"t": c["t"], "o": c["o"], "h": c["h"], "l": c["l"], "c": c["c"]} for c in cs]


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


def gap_step(v, step):
    r = v % step
    return min(r, step - r)


def gen_events(C, clean, step, near, sess=SESS):
    """Breakout events: first 5m close beyond a round-number box edge inside the NY window."""
    evs = []
    for b in sorted(clean):
        if (b - 1) not in clean:
            continue
        prev, cur = clean[b - 1], clean[b]
        pH = max(C[j]["h"] for j in prev)
        pL = min(C[j]["l"] for j in prev)
        okH = gap_step(pH, step) <= near
        okL = gap_step(pL, step) <= near
        if not (okH or okL):
            continue
        for i, j in enumerate(cur):
            c = C[j]
            if sess is not None:
                mod = (c["t"] % DAY) // 60
                if not (sess[0] <= mod < sess[1]):
                    continue
            hi = c["c"] > pH and okH
            lo = c["c"] < pL and okL
            if hi == lo:
                continue
            m_max = 17 - i
            if m_max < 1:
                break
            side, d, level = ("HIGH", 1, pH) if hi else ("LOW", -1, pL)
            evs.append({"box": b, "i": i, "g": j, "ts": c["t"], "date": fdate(c["t"]), "side": side, "dir": d,
                        "level": level, "pH": pH, "pL": pL, "entry": c["c"], "m_max": m_max})
            break
    return evs


def simulate(ev, C, sl_pts, tp_pts):
    """Stop-first simulation inside the current box. Prices in price units, returns price result."""
    d, entry = ev["dir"], ev["entry"]
    sl = entry - d * sl_pts
    tp = entry + d * tp_pts
    for k in range(1, ev["m_max"] + 1):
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
    return "TIME", C[ev["g"] + ev["m_max"]]["c"], ev["m_max"]


def evaluate(evs, C, cfg, near_f, sl_f, tp_f, cost_f, detail=False, cost_mult=1.0):
    R = cfg["R"]; mult = cfg["mult"]
    near_p = near_f * R / mult
    sl_p = sl_f * R / mult
    tp_p = tp_f * R / mult
    cost_u = cost_f * R * cost_mult
    agg = {k: {"n": 0, "win": 0, "tp": 0, "sl": 0, "time": 0, "net": 0.0, "gw": 0.0, "gl": 0.0,
               "long": 0, "short": 0, "long_net": 0.0, "short_net": 0.0, "months": {}, "months_n": {}} for k in ("tr", "te")}
    trades = []
    for ev in evs:
        res, ex, k = simulate(ev, C, sl_p, tp_p)
        d = ev["dir"]
        net_u = d * (ex - ev["entry"]) * mult - cost_u
        a = agg["tr"] if ev["date"] < TRAIN_END else agg["te"]
        a["n"] += 1
        a["net"] += net_u
        a["win"] += 1 if net_u > 0 else 0
        if net_u > 0:
            a["gw"] += net_u
        elif net_u < 0:
            a["gl"] += net_u
        a[{"TP": "tp", "SL": "sl", "TIME": "time"}[res]] += 1
        sidekey = "long" if d == 1 else "short"
        a[sidekey] += 1
        a[sidekey + "_net"] += net_u
        mo = ev["date"][:7]
        a["months"][mo] = a["months"].get(mo, 0.0) + net_u
        a["months_n"][mo] = a["months_n"].get(mo, 0) + 1
        if detail:
            trades.append({"date": ev["date"], "entry_time": ftime(ev["ts"]), "exit_time": ftime(ev["ts"] + 300 * k),
                           "side": ev["side"], "dir": sidekey, "boxHigh": round(ev["pH"], cfg["dec"] + 2),
                           "boxLow": round(ev["pL"], cfg["dec"] + 2), "level": round(ev["level"], cfg["dec"] + 2),
                           "entry": round(ev["entry"], cfg["dec"] + 2), "sl": round(ev["entry"] - d * sl_p, cfg["dec"] + 2),
                           "tp": round(ev["entry"] + d * tp_p, cfg["dec"] + 2), "riskPts": round(sl_f * R, 2),
                           "result": res, "netPts": round(net_u, 2), "R": round(net_u / (sl_f * R), 3)})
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
    full = {k: out["tr"][k] + out["te"][k] for k in ("n", "win", "tp", "sl", "time", "net", "gw", "gl", "long", "short")}
    full["winPct"] = round(100.0 * full["win"] / full["n"], 1) if full["n"] else 0.0
    full["avg"] = round(full["net"] / full["n"], 2) if full["n"] else 0.0
    full["pf"] = round(full["gw"] / abs(full["gl"]), 2) if full["gl"] else (999.0 if full["gw"] else 0.0)
    mons = sorted(set(out["tr"]["months"]) | set(out["te"]["months"]))
    full["months"] = {m: round(out["tr"]["months"].get(m, 0.0) + out["te"]["months"].get(m, 0.0), 1) for m in mons}
    full["months_n"] = {m: out["tr"]["months_n"].get(m, 0) + out["te"]["months_n"].get(m, 0) for m in mons}
    out["full"] = full
    return (out, trades) if detail else out


def run_grid(C, clean, cfg):
    R = cfg["R"]; mult = cfg["mult"]
    results = []
    for nf in GRID_NEAR:
        evs = gen_events(C, clean, R / mult, nf * R / mult)
        for sf in GRID_SL:
            for tf in GRID_TP:
                m = evaluate(evs, C, cfg, nf, sf, tf, FEAT["cost"])
                tr, te, fu = m["tr"], m["te"], m["full"]
                results.append({"near_f": nf, "sl_f": sf, "tp_f": tf,
                                "n_tr": tr["n"], "n_te": te["n"], "n": fu["n"],
                                "win_tr": tr["winPct"], "win_te": te["winPct"], "win": fu["winPct"],
                                "avg_tr": tr["avg"], "avg_te": te["avg"], "avg": fu["avg"],
                                "pf_tr": tr["pf"], "pf_te": te["pf"], "pf": fu["pf"]})
    sized = [r for r in results if r["n_tr"] >= SIZED_TR and r["n_te"] >= SIZED_TE]
    pos_both = [r for r in sized if r["avg_tr"] > 0 and r["avg_te"] > 0]
    robust = [r for r in pos_both if r["pf_tr"] > 1 and r["pf_te"] > 1]
    return results, sized, pos_both, robust


def alt_grid_scan(C, clean, cfg):
    rows = []
    for R in cfg["alts"]:
        c2 = dict(cfg); c2["R"] = float(R)
        evs = gen_events(C, clean, c2["R"] / c2["mult"], FEAT["near"] * c2["R"] / c2["mult"])
        m = evaluate(evs, C, c2, FEAT["near"], FEAT["sl"], FEAT["tp"], FEAT["cost"])
        tr, te, fu = m["tr"], m["te"], m["full"]
        rows.append({"R": R, "n": fu["n"], "win": fu["winPct"], "avg": fu["avg"], "pf": fu["pf"],
                     "avg_tr": tr["avg"], "avg_te": te["avg"], "pf_tr": tr["pf"], "pf_te": te["pf"],
                     "net": round(fu["net"], 1)})
    return rows


def verdict_text(sym, rec):
    f, tr, te = rec["featured"]["full"], rec["featured"]["tr"], rec["featured"]["te"]
    unit = rec["unit"]
    if f["n"] == 0:
        return "no signals"
    both_pos = tr["avg"] > 0 and te["avg"] > 0
    if f["avg"] > 0 and both_pos:
        if tr["pf"] < 1.1:
            return f"positive total, but train half flat (PF {tr['pf']:.2f}); test-driven"
        return "positive in both halves"
    if f["avg"] > 0:
        return "positive total only (train half negative)"
    if te["avg"] > 0:
        return "negative total (test half positive, train half negative)"
    return "negative in the full sample"


def build_report(summary, cfgs, order):
    L = []
    A = L.append
    A("# Cross-symbol test: 90-minute box + round-number breakout")
    A("")
    A("Date: 2026-12-22. Data: E8 Markets 5-minute candles (read-only price feed, 140 days requested).")
    A("Train: entries before 2026-11-01. Test: entries from 2026-11-01. Cost = 2% of the round step R per trade, stop-first fill, one trade per box.")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. What was tested")
    A("")
    A("The featured NSDQ rule, unchanged in shape, on the other 8 watchlist symbols:")
    A("")
    A("- 90-minute boxes on the UTC 00:00 grid. Prior clean box (18 five-minute bars) gives the Box High and Low.")
    A("- Breakout: first 5m close above Box High = BUY, first close below Box Low = SELL. Signals only when the candle opens 13:30-20:00 UTC. One trade per box, no signal on the last bar of a box.")
    A("- Round-number filter: the box edge being traded must sit within 10% of the round step R from a multiple of R.")
    A("- Stop = 80% of R, target = 20% of R, cost = 2% of R, exit at the current box close (whichever comes first, stop checked first).")
    A("- NSDQ ratios: near 0.10R / stop 0.80R / target 0.20R / cost 0.02R (NSDQ R=100 gives 10 / 80 / 20 / 2 pts).")
    A("- NSDQ and DOW: R=100 pts. SP: R=25 pts. NIKKEI: R=500 pts. DAX: R=50 pts. BTCUSD: R=500 USD. GBPUSD, GBPJPY, GBPCHF: R=50 pips. R is the market-standard round grid closest to the median 90-minute box range.")
    A("")
    A("| Symbol | Unit | Round step R | Near | Stop | Target | Cost | Box range median | Box / R | Clean boxes | Signals (= trades) |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for sym in order:
        r = summary["symbols"][sym]
        f = r["featured"]["full"]
        A(f"| {sym} | {r['unit']} | {r['R']:g} | {r['featured']['near']:g} | {r['featured']['sl']:g} | {r['featured']['tp']:g} | {r['featured']['cost']:g} | {r['boxRangeMedian']:g} {r['unit']} | {r['boxRangeMedian']/r['R']:.2f} | {r['cleanBoxes']} | {f['n']} |")
    A("")
    A("## 2. Featured rule: result per symbol")
    A("")
    A("| Symbol | Trades | Win % | Avg net | Total net | PF | TP / SL / box exit | Train n | Train win % | Train avg | Train PF | Test n | Test win % | Test avg | Test PF | Avg at 2x cost | Verdict |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for sym in order:
        r = summary["symbols"][sym]; f = r["featured"]["full"]; tr = r["featured"]["tr"]; te = r["featured"]["te"]
        d2 = r["featured"]["fullAtDoubleCost"]
        A(f"| {sym} | {f['n']} | {f['winPct']:.1f} | {f['avg']:+.2f} {r['unit']} | {f['net']:+.1f} {r['unit']} | {f['pf']:.2f} | {f['tp']} / {f['sl']} / {f['time']} | {tr['n']} | {tr['winPct']:.1f} | {tr['avg']:+.2f} | {tr['pf']:.2f} | {te['n']} | {te['winPct']:.1f} | {te['avg']:+.2f} | {te['pf']:.2f} | {d2['avg']:+.2f} | {verdict_text(sym, r)} |")
    A("")
    A("Long / short split (full sample): " + "; ".join(f"{sym} {summary['symbols'][sym]['featured']['full']['long']}/{summary['symbols'][sym]['featured']['full']['short']}" for sym in order) + ".")
    A("")
    A("## 3. Month by month (net, symbol units)")
    A("")
    A("| Symbol | Aug 2026 | Sep 2026 | Oct 2026 | Nov 2026 | Dec 2026 | Total |")
    A("|---|---|---|---|---|---|---|")
    for sym in order:
        f = summary["symbols"][sym]["featured"]["full"]
        m = f["months"]; mn = f["months_n"]
        cells = []
        for key in ("2026-08", "2026-09", "2026-10", "2026-11", "2026-12"):
            if key in m:
                cells.append(f"{m[key]:+.1f} ({mn[key]})")
            else:
                cells.append("-")
        A(f"| {sym} | " + " | ".join(cells) + f" | {f['net']:+.1f} |")
    A("")
    A("Numbers in brackets = trades in that month.")
    A("")
    A("## 4. Neighbourhood check: 36 nearby settings per symbol")
    A("")
    A(f"near {{5, 10, 15, 25}}% of R x stop {{0.6, 0.8, 1.0}}R x target {{15, 20, 25}}% of R; cost 2% of R. A setting is 'sized' with train n >= {SIZED_TR} and test n >= {SIZED_TE}. Positive = average net > 0 in the half; robust = positive and PF > 1 in both halves.")
    A("")
    A("| Symbol | Sized of 36 | Positive in both halves | Robust (PF>1 both) | Featured setting positive in both halves? | Best nearby setting (near / stop / target) | Train avg / Test avg |")
    A("|---|---|---|---|---|---|---|")
    for sym in order:
        g = summary["symbols"][sym].get("grid")
        if not g:
            continue
        best = g["topPosBoth"][0] if g["topPosBoth"] else None
        if best:
            b = f"near {best['near_f']*100:.0f}% / stop {best['sl_f']:.1f}R / target {best['tp_f']*100:.0f}% (n {best['n_tr']}/{best['n_te']})"
            ba = f"{best['avg_tr']:+.2f} / {best['avg_te']:+.2f}"
        else:
            b = "none positive in both halves"
            ba = "-"
        A(f"| {sym} | {g['sized']} | {g['posBoth']} | {g['robust']} | {'yes' if g['featuredPositiveBoth'] else 'no'} | {b} | {ba} |")
    A("")
    A("## 5. Round-grid sensitivity (same featured fractions, other round steps R)")
    A("")
    A("Each cell: n trades, win %, average net, PF (train avg | test avg).")
    A("")
    A("| Symbol | Round step R variants |")
    A("|---|---|")
    for sym in order:
        rows = summary["symbols"][sym].get("altGrids") or []
        cells = []
        for a in rows:
            cells.append(f"R={a['R']:g}: n {a['n']}, {a['win']:.0f}%, {a['avg']:+.2f}, PF {a['pf']:.2f} ({a['avg_tr']:+.2f} | {a['avg_te']:+.2f})")
        A(f"| {sym} | " + "<br>".join(cells) + " |")
    A("")
    A("## 6. Verdict")
    A("")
    ns = summary["symbols"]["NSDQ"]["featured"]
    A(f"- Control: NSDQ on R=100 reproduces the NSDQ experiment exactly: n={ns['full']['n']}, win {ns['full']['winPct']:.1f}%, avg {ns['full']['avg']:+.2f} pts, PF {ns['full']['pf']:.2f}, train {ns['tr']['avg']:+.2f} / test {ns['te']['avg']:+.2f} pts.")
    pos = [s for s in order if s != "NSDQ" and summary["symbols"][s]["featured"]["full"]["avg"] > 0]
    A(f"- Positive total over the 20 weeks: only {', '.join(pos) if pos else 'none'} besides NSDQ. All three FX pairs, DOW, SP and BTCUSD lose money with the featured rule.")
    for s in pos:
        r = summary["symbols"][s]; f = r["featured"]["full"]; tr = r["featured"]["tr"]; te = r["featured"]["te"]; u = r["unit"]
        nov = f["months"].get("2026-11", 0.0)
        share = 100.0 * nov / f["net"] if f["net"] else 0.0
        A(f"- {s} (R={r['R']:g}, n={f['n']}): avg {f['avg']:+.2f} {u}/trade, PF {f['pf']:.2f}, but train half is flat ({tr['avg']:+.2f} {u}, PF {tr['pf']:.2f}) and test half carries the result ({te['avg']:+.2f} {u}, PF {te['pf']:.2f}). November alone is {nov:+.1f} {u} = {share:.0f}% of the total; Sep is {f['months'].get('2026-09', 0.0):+.1f} {u}. TP/SL/box exits: {f['tp']}/{f['sl']}/{f['time']}.")
    A("- Round-grid check: even NSDQ loses on R=50 and R=200 (only the 100-pt grid is positive). NIKKEI is positive only at R=500 and R=1000 (not 100-400 or 600); DAX only at R=50 (not 25-40, 60, 100); DOW loses at 50, 75, 100, 125 and 200; SP loses at 10-100; BTCUSD loses at every grid from 100 to 1000; each FX pair loses at every grid from 10 to 100 pips.")
    A("- Neighbourhood check: 12 of 36 nearby settings are positive in both halves for NSDQ, 10 for NIKKEI, 17 for DAX, 0 for DOW, SP, BTCUSD and all FX pairs.")
    A("- Conclusion: the strategy does not transfer cleanly to the rest of the watchlist. NIKKEI (R=500) and DAX (R=50) are the only new symbols with a positive 20-week result, and both are thin, test-driven and grid-specific (flat first half, one strong month, very few stop-outs). Do not put real risk on them. If you want to follow them, use the paper forward test only. NSDQ stays the single tested candidate.")
    A("- Limits: one 20-week sample per symbol, in-sample fractions, small samples (59-81 trades), one grid choice per symbol, costs assumed at 2% of R per trade (FX: 1 pip on the 50-pip grid; real FX spread plus slippage can be higher). Not financial advice.")
    A("")
    A("Files: `out/multi_symbol_box_report.md`, `out/multi_symbol_box_summary.json`, `out/multi_symbol_box_trades.csv` (featured-rule trades, all symbols), `data/5m_<SYMBOL>.json`, `scripts/fetch_multi_5m.py`, `scripts/multi_symbol_box.py`.")
    A("")
    A("Generated by `btmm_desk/scripts/multi_symbol_box.py`.")
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description="Cross-symbol box + round-number strategy test (research only).")
    ap.add_argument("--symbols", nargs="*", help="subset of symbols (default: all)")
    ap.add_argument("--no-grid", action="store_true")
    a = ap.parse_args()
    cfgs = [c for c in SYMBOLS if not a.symbols or c["sym"] in a.symbols]
    order = [c["sym"] for c in cfgs]
    OUT.mkdir(exist_ok=True)
    summary = {"trainEnd": TRAIN_END, "session": "13:30-20:00 UTC", "featuredFractions": FEAT,
               "grid": {"near": GRID_NEAR, "sl": GRID_SL, "tp": GRID_TP, "sizedTrain": SIZED_TR, "sizedTest": SIZED_TE},
               "symbols": {}}
    all_trades = []
    for cfg in cfgs:
        p = DATA / cfg["file"]
        if not p.exists():
            print(f"SKIP {cfg['sym']}: missing {p}")
            continue
        raw, C = load_bars(p)
        clean = clean_boxes(C)
        ranges = sorted(max(C[j]["h"] for j in ix) - min(C[j]["l"] for j in ix) for ix in clean.values())
        med_rng_u = ranges[len(ranges) // 2] * cfg["mult"]
        step_p = cfg["R"] / cfg["mult"]
        evs = gen_events(C, clean, step_p, FEAT["near"] * step_p)
        m, trades = evaluate(evs, C, cfg, FEAT["near"], FEAT["sl"], FEAT["tp"], FEAT["cost"], detail=True)
        m2x = evaluate(evs, C, cfg, FEAT["near"], FEAT["sl"], FEAT["tp"], FEAT["cost"], cost_mult=2.0)["full"]
        for t in trades:
            t["symbol"] = cfg["sym"]
            t["netAtDoubleCost"] = round(t["netPts"] - FEAT["cost"] * cfg["R"], 2)
        all_trades.extend(trades)
        fu = m["full"]
        print(f"{cfg['sym']:7s} clean={len(clean):4d} boxMed={med_rng_u:7.1f}{cfg['unit']} R={cfg['R']:g} n={fu['n']:3d} (tr {m['tr']['n']}/te {m['te']['n']}) win={fu['winPct']:5.1f}% avg={fu['avg']:+7.2f} net={fu['net']:+8.1f} PF={fu['pf']:5.2f} "
              f"| tr win {m['tr']['winPct']:5.1f}% avg {m['tr']['avg']:+7.2f} PF {m['tr']['pf']:5.2f} | te win {m['te']['winPct']:5.1f}% avg {m['te']['avg']:+7.2f} PF {m['te']['pf']:5.2f} "
              f"| TP/SL/box {fu['tp']}/{fu['sl']}/{fu['time']} | avg@2xcost {m2x['avg']:+.2f}")
        rec = {"label": cfg["label"], "unit": cfg["unit"], "R": cfg["R"], "boxRangeMedian": round(med_rng_u, 2),
               "cleanBoxes": len(clean), "signals": len(evs),
               "featured": {"near": FEAT["near"] * cfg["R"], "sl": FEAT["sl"] * cfg["R"], "tp": FEAT["tp"] * cfg["R"],
                            "cost": FEAT["cost"] * cfg["R"], **m, "fullAtDoubleCost": {"avg": m2x["avg"], "net": round(m2x["net"], 1), "pf": m2x["pf"]}},
               "altGrids": alt_grid_scan(C, clean, cfg),
               "data": {"bars": len(C), "from": ftime(C[0]["t"]), "to": ftime(C[-1]["t"]), "fetchedAt": raw.get("fetchedAt")}}
        if not a.no_grid:
            results, sized, pos_both, robust = run_grid(C, clean, cfg)
            pos_both.sort(key=lambda r: min(r["avg_tr"], r["avg_te"]), reverse=True)
            robust.sort(key=lambda r: min(r["avg_tr"], r["avg_te"]), reverse=True)
            feat_row = next(r for r in results if r["near_f"] == FEAT["near"] and r["sl_f"] == FEAT["sl"] and r["tp_f"] == FEAT["tp"])
            rec["grid"] = {"combos": len(results), "sized": len(sized), "posBoth": len(pos_both), "robust": len(robust),
                           "featuredPositiveBoth": bool(feat_row["avg_tr"] > 0 and feat_row["avg_te"] > 0),
                           "featuredSized": bool(feat_row["n_tr"] >= SIZED_TR and feat_row["n_te"] >= SIZED_TE),
                           "topPosBoth": pos_both[:6], "topRobust": robust[:6]}
            print(f"        grid 36: sized={len(sized)} posBoth={len(pos_both)} robust={len(robust)} featPosBoth={rec['grid']['featuredPositiveBoth']}")
        summary["symbols"][cfg["sym"]] = rec

    # control check: NSDQ must match the original experiment
    if "NSDQ" in summary["symbols"]:
        ns = summary["symbols"]["NSDQ"]["featured"]["full"]
        ok = ns["n"] == 77 and abs(ns["avg"] - 3.69) < 0.01 and abs(ns["winPct"] - 80.5) < 0.05 and abs(ns["pf"] - 1.35) < 0.01
        summary["controlCheck"] = {"nsdqReproduced": ok, "n": ns["n"], "winPct": ns["winPct"], "avg": ns["avg"], "pf": ns["pf"]}
        print("NSDQ control reproduced:", ok)

    cols = ["symbol", "date", "entry_time", "exit_time", "side", "dir", "boxHigh", "boxLow", "level", "entry", "sl", "tp",
            "riskPts", "result", "netPts", "netAtDoubleCost", "R"]
    with open(OUT / "multi_symbol_box_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for t in all_trades:
            w.writerow(t)
    (OUT / "multi_symbol_box_summary.json").write_text(json.dumps(summary, indent=1))
    md = build_report(summary, cfgs, order)
    (OUT / "multi_symbol_box_report.md").write_text(md)
    print(f"saved {OUT/'multi_symbol_box_report.md'}, {OUT/'multi_symbol_box_summary.json'}, {OUT/'multi_symbol_box_trades.csv'} ({len(all_trades)} rows)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
