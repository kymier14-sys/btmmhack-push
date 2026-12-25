#!/usr/bin/env python3
"""Experimental NSDQ 5m: 90-minute box + psychological round numbers.

Rules tested (no look-ahead):
- 90-minute boxes aligned to UTC 00:00 (00:00-01:30, 01:30-03:00, ... 16 boxes/day).
- A clean box has all 18 five-minute bars. The PRIOR clean box gives the box High
  and Low. Those two levels are known when the next box starts.
- Psychological numbers = whole hundreds (..., 27500, 27600, ...). A setup can
  require the box edge (the level being traded) to sit within N points of a
  whole hundred.
- Setups in the next box, entry at the close of the signal 5m candle:
    reject     = wick pokes the prior box edge, close back inside the box
    falsebreak = one close beyond the edge, next close back inside
    breakout   = close beyond the edge
- Exits stay inside the current box (no overlapping trades):
    box = box close; 12 = 12 bars (60 min); 6 = 6 bars (30 min); capped at box end.
- Stop-first fill (worst case), cost 2 points per trade. One trade per box.
- Train: entries before 2026-11-01. Test: entries from 2026-11-01.

Research only. No orders.
"""
import argparse
import bisect
import csv
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data" / "nsdq_5m.json"
OUT = ROOT / "out"
FETCH = HERE / "fetch_e8_data.py"
DAY = 86400
BOX = 5400
COST = 2.0
TRAIN_END = "2026-11-01"

TRIGGERS = ["reject", "falsebreak", "breakout"]
FILTERS = {"all": None, "near100_10": 10.0, "near100_15": 15.0, "near100_25": 25.0}
SESSIONS = {"all": None, "ln": (7 * 60, 21 * 60), "ny": (13 * 60 + 30, 20 * 60), "eu": (7 * 60, 11 * 60 + 30)}
STOPS = ["fix20", "fix30", "fix40", "fix50", "fix60", "fix80", "ext5", "lvl5"]
TPS = ["fix10", "fix15", "fix20", "fix25", "fix30", "fix40", "fix50", "fix75",
       "R0.25", "R0.33", "R0.5", "R1.0", "mid", "opp"]
EXITS = ["box", "12", "6"]

TRIG_TXT = {
    "reject": "Rejection at box edge (wick pokes edge, 5m close back inside)",
    "falsebreak": "False break (5m close beyond edge, next 5m close back inside)",
    "breakout": "Breakout (5m close beyond box edge)",
}
STOP_TXT = {"ext5": "signal bar extreme + 5", "lvl5": "box edge + 5"}
TP_TXT = {"mid": "prior box midpoint", "opp": "opposite edge of prior box"}
EXIT_TXT = {"box": "current box close", "12": "12 bars / 60 min (max box close)", "6": "6 bars / 30 min (max box close)"}
SESS_TXT = {"all": "any time", "ln": "07:00-21:00 UTC", "ny": "13:30-20:00 UTC", "eu": "07:00-11:30 UTC"}


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def gap100(v):
    return min(v % 100.0, 100.0 - v % 100.0)


def refresh_5m(days=140):
    """Read-only NSDQ 5m candle fetch from the E8 price feed, saved to data/nsdq_5m.json."""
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
    DATA.write_text(json.dumps(out, separators=(",", ":")))
    return True


def ensure_data(force=False):
    need = force or not DATA.exists()
    if not need:
        raw = json.loads(DATA.read_text())
        need = (time.time() - raw["fetchedAt"]) / 60.0 > 240.0
    if need and not refresh_5m():
        print("WARN: 5m refresh unavailable, using cache.")
    return json.loads(DATA.read_text())


def load_bars(raw):
    cs = sorted(raw["candles"], key=lambda c: c["t"])
    return [{"t": c["t"], "o": c["o"], "h": c["h"], "l": c["l"], "c": c["c"]} for c in cs]


def clean_boxes(C):
    boxes = {}
    for idx, c in enumerate(C):
        boxes.setdefault(c["t"] // BOX, []).append(idx)
    clean = {}
    for b, idxs in boxes.items():
        if len(idxs) != 18:
            continue
        if C[idxs[0]]["t"] % BOX != 0:
            continue
        if any(C[idxs[k + 1]]["t"] - C[idxs[k]]["t"] != 300 for k in range(17)):
            continue
        clean[b] = idxs
    return clean


def gen_events(C, clean, trigger, tol, sess=None):
    evs = []
    for b in sorted(clean):
        if (b - 1) not in clean:
            continue
        prev, cur = clean[b - 1], clean[b]
        pH = max(C[j]["h"] for j in prev)
        pL = min(C[j]["l"] for j in prev)
        okH = tol is None or gap100(pH) <= tol
        okL = tol is None or gap100(pL) <= tol
        for i, j in enumerate(cur):
            c = C[j]
            if sess is not None:
                mod = (c["t"] % DAY) // 60
                if not (sess[0] <= mod < sess[1]):
                    continue
            h, l, cl = c["h"], c["l"], c["c"]
            if trigger == "reject":
                hi = h > pH and cl < pH
                lo = l < pL and cl > pL
            elif trigger == "breakout":
                hi = cl > pH
                lo = cl < pL
            else:
                if i == 0:
                    hi = lo = False
                else:
                    pc = C[cur[i - 1]]["c"]
                    hi = pc > pH and cl < pH
                    lo = pc < pL and cl > pL
            cands = []
            if trigger == "breakout":
                if hi and okH:
                    cands.append(("HIGH", 1, pH))
                if lo and okL:
                    cands.append(("LOW", -1, pL))
            else:
                if hi and okH:
                    cands.append(("HIGH", -1, pH))
                if lo and okL:
                    cands.append(("LOW", 1, pL))
            if len(cands) == 2:
                break
            if len(cands) == 1:
                side, d, level = cands[0]
                m_max = 17 - i
                if m_max < 1:
                    break
                evs.append({"box": b, "i": i, "g": j, "ts": c["t"], "date": fdate(c["t"]), "side": side, "dir": d,
                            "level": level, "pH": pH, "pL": pL, "entry": cl, "ext": (h if d == -1 else l),
                            "mid": (pH + pL) / 2.0, "m_max": m_max})
                break
    return evs


def prep(ev, C):
    g, m = ev["g"], ev["m_max"]
    pmax, pmin, cs = [], [], []
    mx, mn = -1e18, 1e18
    for j in range(1, m + 1):
        c = C[g + j]
        mx = max(mx, c["h"])
        mn = min(mn, c["l"])
        pmax.append(mx)
        pmin.append(mn)
        cs.append(c["c"])
    ev["pmax"] = pmax
    ev["neg_pmin"] = [-x for x in pmin]
    ev["closes"] = cs
    return ev


def stop_price(ev, stop):
    d, entry = ev["dir"], ev["entry"]
    if stop.startswith("fix"):
        return entry - d * float(stop[3:])
    if stop == "ext5":
        return ev["ext"] + 5.0 if d == -1 else ev["ext"] - 5.0
    return ev["level"] + 5.0 if d == -1 else ev["level"] - 5.0


def tp_price(ev, tp, risk):
    d, entry = ev["dir"], ev["entry"]
    if tp.startswith("fix"):
        return entry + d * float(tp[3:])
    if tp.startswith("R"):
        return entry + d * float(tp[1:]) * risk
    if tp == "mid":
        return ev["mid"]
    return ev["pL"] if d == -1 else ev["pH"]


def outcome(ev, sl, tp, m):
    d = ev["dir"]
    if d == 1:
        p_sl = bisect.bisect_left(ev["neg_pmin"], -sl)
        p_tp = bisect.bisect_left(ev["pmax"], tp)
    else:
        p_sl = bisect.bisect_left(ev["pmax"], sl)
        p_tp = bisect.bisect_left(ev["neg_pmin"], -tp)
    j_sl = p_sl + 1 if p_sl < m else None
    j_tp = p_tp + 1 if p_tp < m else None
    if j_sl is not None and (j_tp is None or j_sl <= j_tp):
        return "SL", sl, j_sl
    if j_tp is not None:
        return "TP", tp, j_tp
    return "TIME", ev["closes"][m - 1], m


def exit_bars(ev, exit_name):
    if exit_name == "box":
        return ev["m_max"]
    return min(int(exit_name), ev["m_max"])


def evaluate(evs, stop, tpname, exit_name, detail=False):
    """Return metrics (train/test/full) and optional trade rows for one combo."""
    agg = {k: {"n": 0, "win": 0, "tp": 0, "net": 0.0, "gw": 0.0, "gl": 0.0, "risk": 0.0} for k in ("tr", "te")}
    trades = []
    for ev in evs:
        d, entry = ev["dir"], ev["entry"]
        sl = stop_price(ev, stop)
        risk = abs(entry - sl)
        if risk < 3.0:
            continue
        tp = tp_price(ev, tpname, risk)
        if d * (tp - entry) < 3.0:
            continue
        m = exit_bars(ev, exit_name)
        if m < 1:
            continue
        res, ex, j = outcome(ev, sl, tp, m)
        net = d * (ex - entry) - COST
        row = {"date": ev["date"], "entry_time": ftime(ev["ts"]), "exit_time": ftime(ev["ts"] + 300 * j),
               "side": ev["side"], "dir": "long" if d == 1 else "short", "boxHigh": ev["pH"], "boxLow": ev["pL"],
               "level": ev["level"], "entry": round(entry, 2), "sl": round(sl, 2), "tp": round(tp, 2),
               "riskPts": round(risk, 1), "result": res, "netPts": round(net, 2), "R": round(net / risk, 3)}
        if detail:
            trades.append(row)
        a = agg["tr"] if ev["date"] < TRAIN_END else agg["te"]
        a["n"] += 1
        a["net"] += net
        a["risk"] += risk
        if net > 0:
            a["win"] += 1
            a["gw"] += net
        elif net < 0:
            a["gl"] += net
        if res == "TP":
            a["tp"] += 1
    res = {}
    for k in ("tr", "te"):
        a = agg[k]
        a["winPct"] = round(100.0 * a["win"] / a["n"], 1) if a["n"] else 0.0
        a["tpPct"] = round(100.0 * a["tp"] / a["n"], 1) if a["n"] else 0.0
        a["avg"] = round(a["net"] / a["n"], 2) if a["n"] else 0.0
        a["pf"] = round(a["gw"] / abs(a["gl"]), 2) if a["gl"] else (999.0 if a["gw"] else 0.0)
        a["avgRisk"] = round(a["risk"] / a["n"], 1) if a["n"] else 0.0
        res[k] = a
    full = {k: res["tr"][k] + res["te"][k] for k in ("n", "win", "tp", "net", "gw", "gl", "risk")}
    full["winPct"] = round(100.0 * full["win"] / full["n"], 1) if full["n"] else 0.0
    full["tpPct"] = round(100.0 * full["tp"] / full["n"], 1) if full["n"] else 0.0
    full["avg"] = round(full["net"] / full["n"], 2) if full["n"] else 0.0
    full["pf"] = round(full["gw"] / abs(full["gl"]), 2) if full["gl"] else (999.0 if full["gw"] else 0.0)
    full["avgRisk"] = round(full["risk"] / full["n"], 1) if full["n"] else 0.0
    res["full"] = full
    return (res, trades) if detail else res


def rule_text(trig, fname, stop, tpname, exit_name, sname="all"):
    f = "any box edge" if fname == "all" else f"box edge within {int(FILTERS[fname])} pts of a whole 100"
    s = STOP_TXT.get(stop, f"fixed {stop[3:]} pts")
    t = TP_TXT.get(tpname, f"fixed {tpname[3:]} pts" if tpname.startswith("fix") else f"{tpname[1:]}R")
    e = EXIT_TXT[exit_name]
    return f"{TRIG_TXT[trig]} | {f} | signal {SESS_TXT[sname]} | stop {s} | target {t} | exit {e}"


def sweep(C, clean):
    results = []
    for trig in TRIGGERS:
        for fname, tol in FILTERS.items():
            for sname, sess in SESSIONS.items():
                raw_ev = gen_events(C, clean, trig, tol, sess)
                evs = [prep(dict(e), C) for e in raw_ev]
                if not evs:
                    continue
                for exit_name in EXITS:
                    for stop in STOPS:
                        for tpname in TPS:
                            m = evaluate(evs, stop, tpname, exit_name)
                            tr, te, fu = m["tr"], m["te"], m["full"]
                            results.append({
                                "trigger": trig, "filter": fname, "session": sname, "stop": stop, "tgt": tpname, "exit": exit_name,
                            "n_tr": tr["n"], "n_te": te["n"], "n": fu["n"],
                            "win_tr": tr["winPct"], "win_te": te["winPct"], "win": fu["winPct"],
                            "tp_tr": tr["tpPct"], "tp_te": te["tpPct"], "tp_full": fu["tpPct"],
                            "avg_tr": tr["avg"], "avg_te": te["avg"], "avg": fu["avg"],
                            "net_tr": round(tr["net"], 1), "net_te": round(te["net"], 1), "net": round(fu["net"], 1),
                            "pf_tr": tr["pf"], "pf_te": te["pf"], "pf": fu["pf"],
                        })
    return results


def write_csv(path, trades, rule):
    cols = ["date", "entry_time", "exit_time", "side", "dir", "boxHigh", "boxLow", "level", "entry", "sl", "tp",
            "riskPts", "result", "netPts", "R"]
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols + ["rule"], extrasaction="ignore")
        w.writeheader()
        for t in trades:
            t2 = dict(t)
            t2["rule"] = rule
            w.writerow(t2)


def main():
    ap = argparse.ArgumentParser(description="NSDQ 5m 90-min box + psychological numbers experiment (research only).")
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    raw = ensure_data(a.refresh)
    C = load_bars(raw)
    clean = clean_boxes(C)
    boxes = sorted(clean)
    # box statistics
    ranges = []
    for b in boxes:
        cs = [C[j] for j in clean[b]]
        ranges.append(max(c["h"] for c in cs) - min(c["l"] for c in cs))
    ranges.sort()
    q = lambda p: ranges[int(len(ranges) * p)]
    n_near15 = n_near25 = 0
    for b in boxes:
        cs = [C[j] for j in clean[b]]
        if gap100(max(c["h"] for c in cs)) <= 15 or gap100(min(c["l"] for c in cs)) <= 15:
            n_near15 += 1
        if gap100(max(c["h"] for c in cs)) <= 25 or gap100(min(c["l"] for c in cs)) <= 25:
            n_near25 += 1
    res = sweep(C, clean)
    print(f"boxes clean: {len(boxes)} | range p25/p50/p75: {q(0.25):.0f}/{q(0.5):.0f}/{q(0.75):.0f} pts | combos: {len(res)}")

    def sized(r):
        return r["n_tr"] >= 30 and r["n_te"] >= 15 and r["n_tr"] > 0 and r["n_te"] > 0

    sized_all = [r for r in res if sized(r)]
    win75_both = [r for r in sized_all if r["win_tr"] >= 75 and r["win_te"] >= 75]
    pos_both = [r for r in sized_all if r["avg_tr"] > 0 and r["avg_te"] > 0]
    rob75 = [r for r in win75_both if r["avg_tr"] > 0 and r["avg_te"] > 0]
    rob75_pf = [r for r in rob75 if r["pf_tr"] > 1 and r["pf_te"] > 1]
    rob = [r for r in pos_both if r["pf_tr"] > 1 and r["pf_te"] > 1]

    def key_minavg(r):
        return min(r["avg_tr"], r["avg_te"])

    def key_avg(r):
        return r["avg"]

    pos_both.sort(key=key_minavg, reverse=True)
    rob75.sort(key=key_avg, reverse=True)
    win75_both.sort(key=key_avg, reverse=True)

    # featured: robust 75% winner with best full average; else best robust positive; else best full avg
    if rob75:
        feat = max(rob75, key=lambda r: (min(r["avg_tr"], r["avg_te"]), r["win"]))
        feat_note = "robust 75% winner (>=75% win rate and positive net in train and test)"
    elif rob:
        feat = max(rob, key=lambda r: (min(r["avg_tr"], r["avg_te"]), r["win"]))
        feat_note = "best robust positive-expectancy combo (did not reach 75% win rate in both halves)"
    else:
        feat = max(pos_both or res, key=key_minavg)
        feat_note = "best available combo (not robust in both halves)"
    raw_ev = gen_events(C, clean, feat["trigger"], FILTERS[feat["filter"]], SESSIONS[feat["session"]])
    evs = [prep(dict(e), C) for e in raw_ev]
    fm, trades = evaluate(evs, feat["stop"], feat["tgt"], feat["exit"], detail=True)
    rule = rule_text(feat["trigger"], feat["filter"], feat["stop"], feat["tgt"], feat["exit"], feat["session"])
    write_csv(OUT / "nsdq_5m_box_trades.csv", trades, rule)

    def row(r):
        return (f"| {r['trigger']} | {r['filter'].replace('near100_', 'near ')} | {r['session']} | {r['stop']} | {r['tgt']} | {r['exit']} | "
                f"{r['n_tr']} / {r['n_te']} | {r['win_tr']:.1f} / {r['win_te']:.1f} | {r['avg_tr']:+.2f} / {r['avg_te']:+.2f} | "
                f"{r['pf_tr']:.2f} / {r['pf_te']:.2f} | {r['avg']:+.2f} |")

    L = []
    A = L.append
    fetched = datetime.fromtimestamp(raw["fetchedAt"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    A("# NSDQ 5-minute experiment: 90-minute box + psychological round numbers")
    A("")
    A(f"Data: NSDQ 5m from E8, {ftime(C[0]['t'])} .. {ftime(C[-1]['t'])} ({len(C)} bars, fetched {fetched})")
    A(f"Train: entries before {TRAIN_END}. Test: entries from {TRAIN_END}. Cost 2 points per trade, stop-first fill, one trade per box.")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. Strategy definition")
    A("")
    A("- **Vertical lines (90-minute breaks):** boxes aligned to UTC 00:00: 00:00-01:30, 01:30-03:00, 03:00-04:30, ... (16 boxes per day). A clean box has all 18 five-minute bars.")
    A("- **The box:** the prior clean box gives the box High and box Low. Both levels are fixed before the next box starts (no look-ahead).")
    A("- **Psychological numbers:** whole hundreds (27,500, 27,600, ...). The filter checks that the box edge being traded is within 15 or 25 points of a whole hundred.")
    A("- **Setups (in the box after the reference box, 5m chart, entry at the signal candle close):**")
    A("  - `reject`: wick pokes the prior box High/Low, close back inside the box (short at High, long at Low).")
    A("  - `falsebreak`: a 5m close beyond the box edge, then the next 5m close back inside (short at High, long at Low).")
    A("  - `breakout`: 5m close beyond the box edge (long above High, short below Low).")
    A("- **Stops:** fixed 20/30/40/50/60/80 points, signal bar extreme + 5 (`ext5`), or box edge + 5 (`lvl5`).")
    A("- **Targets:** fixed 10/15/20/25/30/40/50/75 points, 0.25R / 0.33R / 0.5R / 1R, prior box midpoint (`mid`), opposite box edge (`opp`).")
    A("- **Exit:** current box close (`box`), 12 bars / 60 min (`12`), 6 bars / 30 min (`6`), capped at box close. One trade per box; no overlap.")
    A("")
    A("## 2. Box statistics")
    A("")
    A(f"- Clean 90-minute boxes: {len(boxes)}. Box range: p25 {q(0.25):.0f}, median {q(0.5):.0f}, p75 {q(0.75):.0f} points.")
    A(f"- Boxes with a High or Low within 15 pts of a whole hundred: {100*n_near15/len(boxes):.1f}%; within 25 pts: {100*n_near25/len(boxes):.1f}%.")
    A(f"- Grid size: {len(res)} settings. Sized settings (train n>=30, test n>=15): {len(sized_all)}.")
    A("")
    A("## 3. Grid overview (answer to the 75% request)")
    A("")
    A(f"- Settings with win rate >= 75% in BOTH train and test: **{len(win75_both)}** (of {len(sized_all)} sized).")
    A(f"- Settings with positive average net points in BOTH train and test: **{len(pos_both)}**; with PF > 1 in both: **{len(rob)}**.")
    A(f"- Settings with win rate >= 75% in BOTH halves AND positive net in BOTH halves: **{len(rob75)}**; with PF > 1 in both: **{len(rob75_pf)}**.")
    A("- Win rate here = share of closed trades with net points > 0 after the 2-point cost.")
    A("")
    A("## 4. 75% win-rate settings with positive net in both halves")
    A("")
    if rob75:
        A("| Trigger | Psych filter | Session | Stop | Target | Exit | n train / test | Win % train / test | Avg net pts train / test | PF train / test | Avg net pts full |")
        A("|---|---|---|---|---|---|---|---|---|---|---|")
        for r in rob75[:12]:
            A(row(r))
    else:
        A("None. No sized setting reached 75% win rate in both train and test AND positive net points in both halves.")
        A("")
        A("Highest win-rate settings (train and test both >= 75%), for reference (not profitable in both halves):")
        A("")
        if win75_both:
            A("| Trigger | Psych filter | Session | Stop | Target | Exit | n train / test | Win % train / test | Avg net pts train / test | PF train / test | Avg net pts full |")
            A("|---|---|---|---|---|---|---|---|---|---|---|")
            for r in win75_both[:10]:
                A(row(r))
        else:
            A("None reached 75% in both halves with enough trades.")
    A("")
    A("## 5. Best positive-expectancy settings (train and test both positive)")
    A("")
    if pos_both:
        A("| Trigger | Psych filter | Session | Stop | Target | Exit | n train / test | Win % train / test | Avg net pts train / test | PF train / test | Avg net pts full |")
        A("|---|---|---|---|---|---|---|---|---|---|---|")
        for r in pos_both[:12]:
            A(row(r))
    else:
        A("None.")
    A("")
    A("## 6. Featured setting")
    A("")
    A(f"**{rule}**")
    A("")
    A(f"Pick rule: {feat_note}.")
    A("")
    A("| Sample | Trades | Win % | TP hit % | Avg net pts | Total net pts | PF | Avg risk pts |")
    A("|---|---|---|---|---|---|---|---|")
    for k, label in (("tr", "Train"), ("te", "Test"), ("full", "Train + test")):
        m = fm[k]
        A(f"| {label} | {m['n']} | {m['winPct']:.1f} | {m['tpPct']:.1f} | {m['avg']:+.2f} | {m['net']:+.1f} | {m['pf']:.2f} | {m.get('avgRisk', 0):.1f} |")
    A("")
    A(f"Trades file: `out/nsdq_5m_box_trades.csv` ({len(trades)} rows).")
    A("")
    A("## 7. Honest notes")
    A("")
    A("- A high win rate alone is not profit. With a small target and a wide stop, many settings win 75-95% of trades and still lose money after costs. Check avg net points and PF.")
    A("- The grid tests thousands of settings on one symbol and one 20-week window. The best cell is likely optimistic (multiple-testing bias). Train/test split and the min-n filter reduce this, but do not remove it.")
    A("- Box High/Low comes from the prior completed box only. Entries are at the 5m close of the signal candle. Stop-first fill is the worst case; the real fill can differ.")
    A("- Costs: 2 points per trade assumed. NSDQ spread and slippage vary by session.")
    A("- If no robust 75% setting exists, the honest answer is that this data does not support a 75% win-rate strategy with positive expectancy from this recipe.")
    A("")
    A("Generated by `btmm_desk/scripts/nsdq_5m_box.py`.")
    md = "\n".join(L) + "\n"
    OUT.mkdir(exist_ok=True)
    (OUT / "nsdq_5m_box_report.md").write_text(md)
    summary = {
        "data": {"bars": len(C), "from": ftime(C[0]["t"]), "to": ftime(C[-1]["t"]), "cleanBoxes": len(boxes), "boxRangeMedian": q(0.5)},
        "grid": {"combos": len(res), "sized": len(sized_all), "win75Both": len(win75_both), "posBoth": len(pos_both),
                 "robustPos": len(rob), "robust75": len(rob75), "robust75Pf": len(rob75_pf)},
        "featured": {"rule": rule, "pickNote": feat_note, **feat},
        "topRobust75": rob75[:15], "topPosBoth": pos_both[:15], "topWin75": win75_both[:10],
    }
    (OUT / "nsdq_5m_box_summary.json").write_text(json.dumps(summary, indent=1))
    print(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
