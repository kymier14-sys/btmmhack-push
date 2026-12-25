#!/usr/bin/env python3
"""Parameter optimizer for:
  A. The handwritten "Easy Street" / BTMM notes strategy:
       N1: Asia box (20:00-23:00 New York time) -> vector out -> first leg -> W/M
           second leg (less extreme, 30-120 min after leg 1) -> close through the
           trough/crest between the legs. Entries 03:00-06:00 NY (London).
       N2: London morning range (03:00-06:00 NY) -> vector out -> same W/M second-leg
           entry in the NY morning (09:00-12:00 NY).
     Detection variants: std (gap 2-8 bars), tight (gap 2-6 bars = 30-90 min),
     retest (second leg must reach back to the box boundary), poke5 (needs 5 pips
     beyond the box).
  B. ICT Judas swing (4 models from backtest_ict_judas.py): J1 strict NY-time rule,
     J2 London sweep + MSS, J3 London sweep rejection, J4 NY sweep + MSS.

Own parameter sweep (not the user's fixed SL 27/40, TP 50/100/150 grid):
  SL: fixed 10/15/20/27/40/60 pips, or structural beyond the leg/sweep extreme
      (+3/+5/+10 pips)
  TP: R multiples 1R/1.5R/2R/3R, fixed 30/50/75/100/150 pips, or the opposite
      side of the box/range (liquidity target)
  Side: both / sells only / buys only
  Exit time: notes: London end (06:00 NY), NY noon (12:00 NY), NY close (17:00 NY);
      ICT: last 15m close of the UTC day.
Walk-forward: train = entries before 2026-11-01, test = entries from 2026-11-01.
Cost: 2 pips per trade deducted (net). Worst-case fill: SL first.
Ranking measure: net R = (gross pips - 2) / stop distance in pips. This is fair across
pairs because structural stops differ a lot in pips (indices and BTC have wide stops).

Outputs: out/optimize_notes_ict_report.md, optimize_notes_ict_summary.json,
         optimize_featured_trades.csv
"""
import csv
import json
import statistics
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    NY = ZoneInfo("America/New_York")
except Exception:  # pragma: no cover
    NY = timezone(timedelta(hours=-5))

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "e8_watchlist.json"
OUT = ROOT / "out"

DAY = 86400
EVAL_DAYS = 122
TRAIN_END = "2026-11-01"
COST = 2.0
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
SYMBOLS = list(PIP.keys())


def week_start(ts):
    day = ts - ts % DAY
    return day - ((day // DAY + 4) % 7) * DAY


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def mod_minute(ts):
    return (ts % DAY) // 60


# ------------------------------------------------------------------ notes detection
def detect(m15, win, side, trig_lvl, gap_min, gap_max, e_from, e_to, box_back=None):
    """win: [(global_idx, rel_min)] from 23:00 (=-60) to 06:00 (=360).
    Returns (global_idx, leg1_extreme, leg2_extreme, trough/crest, rel_min) or None."""
    phase, leg1, trough, leg2 = 0, None, None, None
    for pos, (g, rm) in enumerate(win):
        c = m15[g]
        if side == "HIGH":
            if phase == 0:
                if c["h"] >= trig_lvl:
                    phase = 1
                    leg1 = (pos, c["h"])
                    trough = (pos, c["l"])
                    leg2 = None
                continue
            if c["h"] >= leg1[1]:
                leg1 = (pos, c["h"])
                trough = (pos, c["l"])
                leg2 = None
                continue
            if leg2 is not None and c["c"] < trough[1] and gap_min <= leg2[0] - leg1[0] <= gap_max and e_from <= rm < e_to:
                if box_back is None or leg2[1] >= box_back[0]:
                    return g, leg1[1], leg2[1], trough[1], rm
            if c["l"] < trough[1]:
                trough = (pos, c["l"])
                leg2 = None
            elif pos > trough[0] and (leg2 is None or c["h"] > leg2[1]) and c["h"] < leg1[1]:
                leg2 = (pos, c["h"])
        else:
            if phase == 0:
                if c["l"] <= trig_lvl:
                    phase = 1
                    leg1 = (pos, c["l"])
                    trough = (pos, c["h"])
                    leg2 = None
                continue
            if c["l"] <= leg1[1]:
                leg1 = (pos, c["l"])
                trough = (pos, c["h"])
                leg2 = None
                continue
            if leg2 is not None and c["c"] > trough[1] and gap_min <= leg2[0] - leg1[0] <= gap_max and e_from <= rm < e_to:
                if box_back is None or leg2[1] <= box_back[1]:
                    return g, leg1[1], leg2[1], trough[1], rm
            if c["h"] > trough[1]:
                trough = (pos, c["h"])
                leg2 = None
            elif pos > trough[0] and (leg2 is None or c["l"] < leg2[1]) and c["l"] > leg1[1]:
                leg2 = (pos, c["l"])
    return None


NOTES_DETS = [("std", 0.0, 2, 8, False), ("tight", 0.0, 2, 6, False),
              ("retest", 0.0, 2, 8, True), ("poke5", 5.0, 2, 8, False)]


def build_notes_events(raw, EVAL_FROM, EVAL_TO):
    events = []
    for sym, pip in PIP.items():
        m15 = raw["symbols"][sym]["M15"]
        by_local = {}
        for k, c in enumerate(m15):
            loc = datetime.fromtimestamp(c["t"], NY)
            by_local.setdefault(loc.date(), []).append((k, loc.hour * 60 + loc.minute))
        for D in sorted(by_local):
            day = by_local[D]
            prev = by_local.get(D - timedelta(days=1), [])
            ends = {}
            for hname, lim in (("london_end", 360), ("ny_noon", 720), ("ny_close", 1020)):
                cand = [k for k, lm in day if lm < lim]
                if cand:
                    ends[hname] = cand[-1]
            # --- N1: Asia box 20:00-23:00 NY -> window 23:00-06:00 NY, entries 03:00-06:00 NY
            box = [k for k, lm in prev if 1200 <= lm < 1380]
            win = [(k, lm - 1440) for k, lm in prev if lm >= 1380] + [(k, lm) for k, lm in day if lm < 360]
            if len(box) >= 8 and len(win) >= 8:
                bh = max(m15[k]["h"] for k in box)
                bl = min(m15[k]["l"] for k in box)
                for det, poke, gmin, gmax, rb in NOTES_DETS:
                    for side in ("HIGH", "LOW"):
                        lvl = (bh + poke * pip) if side == "HIGH" else (bl - poke * pip)
                        r = detect(m15, win, side, lvl, gmin, gmax, 180, 360, (bh, bl) if rb else None)
                        if r:
                            g, ext, leg2, trough, rm = r
                            t = m15[g]["t"]
                            if EVAL_FROM <= t < EVAL_TO:
                                events.append({"model": "N1_notes_london", "det": det, "sym": sym, "side": side,
                                               "g": g, "ts": t, "date": fdate(t), "entry": m15[g]["c"],
                                               "ext": ext, "leg2": leg2, "trough": trough,
                                               "boxHi": bh, "boxLo": bl,
                                               "opp": (bl if side == "HIGH" else bh), "ends": dict(ends)})
            # --- N2: London range 03:00-06:00 NY -> window 06:00-12:00 NY, entries 09:00-12:00 NY
            box = [k for k, lm in day if 180 <= lm < 360]
            win = [(k, lm) for k, lm in day if 360 <= lm < 720]
            if len(box) >= 8 and len(win) >= 8:
                bh = max(m15[k]["h"] for k in box)
                bl = min(m15[k]["l"] for k in box)
                for det, poke, gmin, gmax, rb in NOTES_DETS:
                    for side in ("HIGH", "LOW"):
                        lvl = (bh + poke * pip) if side == "HIGH" else (bl - poke * pip)
                        r = detect(m15, win, side, lvl, gmin, gmax, 540, 720, (bh, bl) if rb else None)
                        if r:
                            g, ext, leg2, trough, rm = r
                            t = m15[g]["t"]
                            if EVAL_FROM <= t < EVAL_TO:
                                events.append({"model": "N2_notes_ny", "det": det, "sym": sym, "side": side,
                                               "g": g, "ts": t, "date": fdate(t), "entry": m15[g]["c"],
                                               "ext": ext, "leg2": leg2, "trough": trough,
                                               "boxHi": bh, "boxLo": bl,
                                               "opp": (bl if side == "HIGH" else bh),
                                               "ends": {k: v for k, v in ends.items() if k != "london_end"}})
    return events


# ------------------------------------------------------------------ ICT event builder
def build_ict_events(raw, EVAL_FROM, EVAL_TO):
    events = []
    for sym, pip in PIP.items():
        m15 = raw["symbols"][sym]["M15"]
        by_day = {}
        for k, c in enumerate(m15):
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(k)
        last_idx_of_day = {ds: idxs[-1] for ds, idxs in by_day.items()}

        # J1 strict ICT rule, New York local time
        asia_c, win_c = {}, {}
        for k, c in enumerate(m15):
            loc = datetime.fromtimestamp(c["t"], NY)
            if loc.hour >= 20:
                asia_c.setdefault(loc.date() + timedelta(days=1), []).append(k)
            elif loc.hour < 5:
                win_c.setdefault(loc.date(), []).append(k)
        for dkey in sorted(win_c):
            w_idxs = win_c[dkey]
            w = [m15[k] for k in w_idxs]
            if w[0]["t"] < EVAL_FROM or w[0]["t"] >= EVAL_TO or len(w) < 4:
                continue
            a = [m15[k] for k in asia_c.get(dkey, [])]
            if len(a) < 8:
                continue
            ah = max(c["h"] for c in a)
            al = min(c["l"] for c in a)
            mo = w[0]["o"]
            side = s_idx = None
            for idx, c in enumerate(w):
                if c["h"] > ah:
                    side, s_idx = "HIGH", idx
                    break
                if c["l"] < al:
                    side, s_idx = "LOW", idx
                    break
            if side is None:
                continue
            cb_idx = None
            for j in range(s_idx, min(s_idx + 4, len(w))):
                if side == "HIGH" and w[j]["c"] < ah:
                    cb_idx = j
                    break
                if side == "LOW" and w[j]["c"] > al:
                    cb_idx = j
                    break
            if cb_idx is None:
                continue
            trig = None
            for j in range(cb_idx + 1, len(w)):
                c = w[j]
                if side == "HIGH":
                    if c["c"] > ah:
                        break
                    if c["c"] < mo:
                        trig = j
                        break
                else:
                    if c["c"] < al:
                        break
                    if c["c"] > mo:
                        trig = j
                        break
            if trig is None:
                continue
            c = w[trig]
            ext = max(w[t]["h"] for t in range(s_idx, trig + 1)) if side == "HIGH" else min(w[t]["l"] for t in range(s_idx, trig + 1))
            utc_ds = c["t"] - c["t"] % DAY
            events.append({"model": "J1_ict_judas_london", "sym": sym, "side": side, "g": w_idxs[trig],
                           "ts": c["t"], "date": fdate(c["t"]), "entry": c["c"], "ext": ext,
                           "opp": (al if side == "HIGH" else ah), "end_g": last_idx_of_day[utc_ds]})

        # J2 / J3 / J4 fixed UTC windows
        for ds in sorted(by_day):
            if ds < EVAL_FROM or ds >= EVAL_TO:
                continue
            idxs = by_day[ds]
            cs = [m15[k] for k in idxs]
            end_g = idxs[-1]
            asia = [c for c in cs if mod_minute(c["t"]) < 420]
            if len(asia) >= 8:
                ah = max(c["h"] for c in asia)
                al = min(c["l"] for c in asia)
                for side in ("HIGH", "LOW"):
                    # J2 sweep + MSS
                    s_i = s_hi = s_lo = None
                    ext_hi = ext_lo = None
                    trig = None
                    for i, c in enumerate(cs):
                        mm = mod_minute(c["t"])
                        if s_i is None:
                            if 420 <= mm < 600:
                                if side == "HIGH" and c["h"] > ah:
                                    s_i, s_hi, s_lo = i, c["h"], c["l"]
                                    ext_hi, ext_lo = c["h"], c["l"]
                                elif side == "LOW" and c["l"] < al:
                                    s_i, s_hi, s_lo = i, c["h"], c["l"]
                                    ext_hi, ext_lo = c["h"], c["l"]
                            continue
                        if mm >= 720:
                            break
                        ext_hi = max(ext_hi, c["h"])
                        ext_lo = min(ext_lo, c["l"])
                        if side == "HIGH":
                            if c["c"] > s_hi:
                                break
                            if c["c"] < s_lo:
                                trig = i
                                break
                        else:
                            if c["c"] < s_lo:
                                break
                            if c["c"] > s_hi:
                                trig = i
                                break
                    if trig is not None:
                        c = cs[trig]
                        events.append({"model": "J2_london_judas_mss", "sym": sym, "side": side, "g": idxs[trig],
                                       "ts": c["t"], "date": fdate(c["t"]), "entry": c["c"],
                                       "ext": (ext_hi if side == "HIGH" else ext_lo),
                                       "opp": (al if side == "HIGH" else ah), "end_g": end_g})
                    # J3 sweep rejection close
                    for i, c in enumerate(cs):
                        mm = mod_minute(c["t"])
                        if not (420 <= mm < 600):
                            continue
                        hit = (c["h"] > ah and c["c"] < ah) if side == "HIGH" else (c["l"] < al and c["c"] > al)
                        if hit:
                            events.append({"model": "J3_london_judas_reject", "sym": sym, "side": side, "g": idxs[i],
                                           "ts": c["t"], "date": fdate(c["t"]), "entry": c["c"],
                                           "ext": (c["h"] if side == "HIGH" else c["l"]),
                                           "opp": (al if side == "HIGH" else ah), "end_g": end_g})
                            break
            # J4 NY killzone sweep of London morning range
            lon = [c for c in cs if 420 <= mod_minute(c["t"]) < 720]
            if len(lon) >= 8:
                lh = max(c["h"] for c in lon)
                ll = min(c["l"] for c in lon)
                for side in ("HIGH", "LOW"):
                    s_i = s_hi = s_lo = None
                    ext_hi = ext_lo = None
                    trig = None
                    for i, c in enumerate(cs):
                        mm = mod_minute(c["t"])
                        if s_i is None:
                            if 720 <= mm < 900:
                                if side == "HIGH" and c["h"] > lh:
                                    s_i, s_hi, s_lo = i, c["h"], c["l"]
                                    ext_hi, ext_lo = c["h"], c["l"]
                                elif side == "LOW" and c["l"] < ll:
                                    s_i, s_hi, s_lo = i, c["h"], c["l"]
                                    ext_hi, ext_lo = c["h"], c["l"]
                            continue
                        if mm >= 1020:
                            break
                        ext_hi = max(ext_hi, c["h"])
                        ext_lo = min(ext_lo, c["l"])
                        if side == "HIGH":
                            if c["c"] > s_hi:
                                break
                            if c["c"] < s_lo:
                                trig = i
                                break
                        else:
                            if c["c"] < s_lo:
                                break
                            if c["c"] > s_hi:
                                trig = i
                                break
                    if trig is not None:
                        c = cs[trig]
                        events.append({"model": "J4_ny_judas_mss", "sym": sym, "side": side, "g": idxs[trig],
                                       "ts": c["t"], "date": fdate(c["t"]), "entry": c["c"],
                                       "ext": (ext_hi if side == "HIGH" else ext_lo),
                                       "opp": (ll if side == "HIGH" else lh), "end_g": end_g})
    return events


# ------------------------------------------------------------------ evaluation
SL_MODES = [("fixed", p) for p in (10.0, 15.0, 20.0, 27.0, 40.0, 60.0)] + \
           [("struct", b) for b in (3.0, 5.0, 10.0)]
TP_MODES = [("R", r) for r in (1.0, 1.5, 2.0, 3.0)] + \
           [("fixed", p) for p in (30.0, 50.0, 75.0, 100.0, 150.0)] + [("range", 0.0)]
SIDES = ["both", "HIGH", "LOW"]
NOTES_HORIZONS = {"N1_notes_london": ["london_end", "ny_noon", "ny_close"],
                  "N2_notes_ny": ["ny_noon", "ny_close"]}


def cfg_label(model, det, sl_mode, sl_val, tp_mode, tp_val, horizon, side):
    sl = f"SL{sl_val:g}" if sl_mode == "fixed" else f"SL=ext+{sl_val:g}"
    if tp_mode == "R":
        tp = f"TP{tp_val:g}R"
    elif tp_mode == "fixed":
        tp = f"TP{tp_val:g}"
    else:
        tp = "TP=range"
    parts = [model]
    if det:
        parts.append(f"det:{det}")
    parts += [sl, tp, f"exit:{horizon}", f"side:{side}"]
    return " / ".join(parts)


def metrics(lst):
    n = len(lst)
    if n == 0:
        return {"n": 0, "avgNet": 0.0, "avgNetR": 0.0, "pfNet": 0.0, "winRate": 0.0, "totalNet": 0.0, "avgRisk": 0.0}
    net = [p - COST for p, _, _ in lst]
    netR = [(p - COST) / rk for p, _, rk in lst]
    w = [x for x in net if x > 0]
    l = [x for x in net if x < 0]
    pf = (sum(w) / abs(sum(l))) if l and sum(l) != 0 else (999.0 if w else 0.0)
    wins = sum(1 for _, r, _ in lst if r == "TP")
    return {"n": n, "avgNet": round(statistics.mean(net), 2), "avgNetR": round(statistics.mean(netR), 3),
            "pfNet": round(pf, 2), "winRate": round(100.0 * wins / n, 1), "totalNet": round(sum(net), 1),
            "avgRisk": round(statistics.mean(rk for _, _, rk in lst), 1)}


def evaluate(events, cfg, bars, collect=False):
    """events already filtered for det and side. Returns dict with train/test/full metrics."""
    horizon = cfg["horizon"]
    tr, te = [], []
    trades = []
    for ev in events:
        sym = ev["sym"]
        pip = PIP[sym]
        direction = 1 if ev["side"] == "LOW" else -1
        entry = ev["entry"]
        if cfg["sl_mode"] == "fixed":
            risk = cfg["sl_val"]
            sl = entry - direction * risk * pip
        else:
            if direction == -1:
                dist = ev["ext"] + cfg["sl_val"] * pip - entry
            else:
                dist = entry - (ev["ext"] - cfg["sl_val"] * pip)
            risk = dist / pip
            if risk < 3.0:
                continue
            sl = entry - direction * risk * pip
        if cfg["tp_mode"] == "R":
            tp = entry + direction * cfg["tp_val"] * risk * pip
        elif cfg["tp_mode"] == "fixed":
            tp = entry + direction * cfg["tp_val"] * pip
        else:
            tp = ev["opp"]
            if direction * (tp - entry) / pip < 3.0:
                continue
        end_g = ev["end_g"] if horizon == "utc_day" else ev["ends"].get(horizon, -1)
        if end_g < 0:
            continue
        H = bars[sym]["H"]
        L = bars[sym]["L"]
        C = bars[sym]["C"]
        g = ev["g"]
        res, ex = "TIME", (C[end_g] if end_g > g else C[g])
        for j in range(g + 1, end_g + 1):
            if direction == 1:
                if L[j] <= sl:
                    res, ex = "SL", sl
                    break
                if H[j] >= tp:
                    res, ex = "TP", tp
                    break
            else:
                if H[j] >= sl:
                    res, ex = "SL", sl
                    break
                if L[j] <= tp:
                    res, ex = "TP", tp
                    break
        pips = direction * (ex - entry) / pip
        if ev["date"] < TRAIN_END:
            tr.append((pips, res, risk))
        else:
            te.append((pips, res, risk))
        if collect:
            trades.append({"sym": sym, "side": ev["side"], "dir": "long" if direction == 1 else "short",
                           "date": ev["date"], "entry_time": ftime(ev["ts"]), "entry": entry,
                           "sl": round(sl, 6), "tp": round(tp, 6), "result": res,
                           "pips": round(pips, 2), "netPips": round(pips - COST, 2),
                           "riskPips": round(risk, 2), "R": round((pips - COST) / risk, 3) if risk else 0.0})
    return {"train": metrics(tr), "test": metrics(te), "full": metrics(tr + te), "trades": trades}


def pearson(xs, ys):
    n = len(xs)
    if n < 3:
        return 0.0
    mx, my = statistics.mean(xs), statistics.mean(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    dx = sum((x - mx) ** 2 for x in xs) ** 0.5
    dy = sum((y - my) ** 2 for y in ys) ** 0.5
    return round(num / (dx * dy), 3) if dx and dy else 0.0


def filter_events(evs, det, side):
    return [e for e in evs if (det is None or e.get("det") == det) and (side == "both" or e["side"] == side)]


def sweep_family(model, base_events, bars, dets=None, horizons=None):
    """Runs the grid; returns (summary, by_train, by_robust). Ranking is by net R."""
    dets = dets if dets is not None else [None]
    horizons = horizons if horizons is not None else ["utc_day"]
    results = []
    for det in dets:
        for horizon in horizons:
            for side in SIDES:
                evs = filter_events(base_events, det, side)
                if not evs:
                    continue
                for sl_mode, sl_val in SL_MODES:
                    for tp_mode, tp_val in TP_MODES:
                        cfg = {"model": model, "det": det, "sl_mode": sl_mode, "sl_val": sl_val,
                               "tp_mode": tp_mode, "tp_val": tp_val, "horizon": horizon, "side": side}
                        r = evaluate(evs, cfg, bars)
                        if r["full"]["n"] == 0:
                            continue
                        r["cfg"] = cfg
                        r["label"] = cfg_label(model, det, sl_mode, sl_val, tp_mode, tp_val, horizon, side)
                        results.append(r)
    elig = [r for r in results if r["train"]["n"] >= 20 and r["test"]["n"] >= 10]
    both_pos = [r for r in elig if r["train"]["avgNetR"] > 0 and r["test"]["avgNetR"] > 0]
    corr = pearson([r["train"]["avgNetR"] for r in elig], [r["test"]["avgNetR"] for r in elig]) if elig else 0.0
    by_train = sorted(elig, key=lambda r: -r["train"]["avgNetR"])
    by_robust = sorted(elig, key=lambda r: -min(r["train"]["avgNetR"], r["test"]["avgNetR"]))
    summary = {"gridConfigs": len(results), "eligible": len(elig),
               "positiveTrain": sum(1 for r in elig if r["train"]["avgNetR"] > 0),
               "positiveTest": sum(1 for r in elig if r["test"]["avgNetR"] > 0),
               "positiveBoth": len(both_pos), "trainTestCorr": corr}
    return summary, by_train, by_robust


def feature(model, cfg, events, bars):
    evs = filter_events(events, cfg["det"], cfg["side"])
    r = evaluate(evs, cfg, bars, collect=True)
    trades = r["trades"]
    months_net, months_R = {}, {}
    for mo in ("2026-08", "2026-09", "2026-10", "2026-11", "2026-12"):
        sub = [t for t in trades if t["date"].startswith(mo)]
        months_net[mo] = round(statistics.mean(t["netPips"] for t in sub), 2) if sub else None
        months_R[mo] = round(statistics.mean(t["netPips"] / t["riskPips"] for t in sub), 3) if sub else None
    bypair_net, bypair_R = {}, {}
    for sym in SYMBOLS:
        sub = [t for t in trades if t["sym"] == sym]
        if sub:
            bypair_net[sym] = round(statistics.mean(t["netPips"] for t in sub), 2)
            bypair_R[sym] = round(statistics.mean(t["netPips"] / t["riskPips"] for t in sub), 3)
    bestR = max(bypair_R, key=bypair_R.get) if bypair_R else None
    woR = round(statistics.mean([t["netPips"] / t["riskPips"] for t in trades if t["sym"] != bestR]), 3) if bestR and len(bypair_R) > 1 else 0.0
    bestP = max(bypair_net, key=bypair_net.get) if bypair_net else None
    woPips = round(statistics.mean([t["netPips"] for t in trades if t["sym"] != bestP]), 2) if bestP and len(bypair_net) > 1 else 0.0
    result_mix = {}
    for res in ("TP", "SL", "TIME"):
        sub = [t for t in trades if t["result"] == res]
        if sub:
            result_mix[res] = {"n": len(sub), "avgNetPips": round(statistics.mean(t["netPips"] for t in sub), 2),
                               "avgNetR": round(statistics.mean(t["netPips"] / t["riskPips"] for t in sub), 3)}
    byside = {}
    for s in ("HIGH", "LOW"):
        sub = [t for t in trades if t["side"] == s]
        if sub:
            byside[s] = {"n": len(sub), "avgNet": round(statistics.mean(t["netPips"] for t in sub), 2),
                         "avgNetR": round(statistics.mean(t["netPips"] / t["riskPips"] for t in sub), 3)}
    months_vals = [v for v in months_R.values() if v is not None]
    return {"label": cfg_label(model, cfg["det"], cfg["sl_mode"], cfg["sl_val"], cfg["tp_mode"], cfg["tp_val"], cfg["horizon"], cfg["side"]),
            "cfg": {k: v for k, v in cfg.items() if k != "model"},
            "train": r["train"], "test": r["test"], "full": r["full"],
            "monthsNet": months_net, "monthsNetR": months_R,
            "monthsPositive": sum(1 for v in months_vals if v > 0), "monthsTotal": len(months_vals),
            "byPairNet": bypair_net, "byPairNetR": bypair_R,
            "avgWithoutBestPairPips": woPips, "avgWithoutBestPairR": woR,
            "positivePairsR": sum(1 for v in bypair_R.values() if v > 0),
            "positivePairs": sum(1 for v in bypair_net.values() if v > 0),
            "pairsWithTrades": len(bypair_R), "bestPairR": bestR, "bestPairPips": bestP,
            "medianRisk": round(statistics.median(t["riskPips"] for t in trades), 1) if trades else 0.0,
            "totalNetPips": round(sum(t["netPips"] for t in trades), 1),
            "bySide": byside, "resultMix": result_mix, "trades": trades}


def pick_featured(model, evs, by_robust, bars):
    """Pick the best robust config that also has breadth. Returns (feature, qualified)."""
    first_robust = None
    for r in by_robust:
        if r["train"]["avgNetR"] <= 0 or r["test"]["avgNetR"] <= 0:
            break
        feat = feature(model, r["cfg"], evs, bars)
        if first_robust is None:
            first_robust = feat
        if (feat["positivePairsR"] >= 7 and feat["monthsPositive"] >= 4 and
                feat["avgWithoutBestPairR"] > 0 and feat["full"]["n"] >= 60):
            feat["breadthQualified"] = True
            return feat, True
    if first_robust is not None:
        first_robust["breadthQualified"] = False
        return first_robust, False
    if by_robust:
        feat = feature(model, by_robust[0]["cfg"], evs, bars)
        feat["breadthQualified"] = False
        return feat, False
    return None, False


MODEL_DESC = {
    "N1_notes_london": "Notes 'Second Leg sell/buy' in London: Asia box 20:00-23:00 NY -> price vectors out -> first leg extreme -> W/M second leg (less extreme, 30-120 min after leg 1) -> entry at 15m close through the trough/crest; entries 03:00-06:00 NY.",
    "N2_notes_ny": "Notes 'Type 22 LON/NY': London morning range 03:00-06:00 NY -> vector out -> W/M second leg -> entry at 15m close through the trough/crest; entries 09:00-12:00 NY.",
    "J1_ict_judas_london": "ICT Judas strict rule (New York time, DST aware): Asian range 20:00-00:00 NY; first sweep in 00:00-05:00 NY; close back inside within 1 hour; close through midnight open -> entry; one setup per day.",
    "J2_london_judas_mss": "ICT Judas London: Asian range 00:00-07:00 UTC; sweep of high/low in 07:00-10:00 UTC; later close beyond the sweep candle's opposite extreme -> entry; one per side per day.",
    "J3_london_judas_reject": "ICT Judas London simple: sweep of Asian high/low and close back inside in 07:00-10:00 UTC -> entry at that close; one per side per day.",
    "J4_ny_judas_mss": "ICT Judas NY: London morning range 07:00-12:00 UTC; sweep in 12:00-15:00 UTC; later close beyond the sweep candle's opposite extreme -> entry; one per side per day.",
}


def slim(r):
    return {"label": r["label"], "cfg": r["cfg"], "train": r["train"], "test": r["test"], "full": r["full"]}


def main():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += 7 * DAY
    EVAL_FROM, EVAL_TO = first_week, now
    bars = {}
    for sym in SYMBOLS:
        m15 = raw["symbols"][sym]["M15"]
        bars[sym] = {"T": [c["t"] for c in m15], "H": [c["h"] for c in m15],
                     "L": [c["l"] for c in m15], "C": [c["c"] for c in m15]}

    notes_ev = build_notes_events(raw, EVAL_FROM, EVAL_TO)
    ict_ev = build_ict_events(raw, EVAL_FROM, EVAL_TO)

    fam_defs = [
        ("N1_notes_london", [e for e in notes_ev if e["model"] == "N1_notes_london"], [d[0] for d in NOTES_DETS], NOTES_HORIZONS["N1_notes_london"], "A1"),
        ("N2_notes_ny", [e for e in notes_ev if e["model"] == "N2_notes_ny"], [d[0] for d in NOTES_DETS], NOTES_HORIZONS["N2_notes_ny"], "A2"),
        ("J1_ict_judas_london", [e for e in ict_ev if e["model"] == "J1_ict_judas_london"], [None], ["utc_day"], "B1"),
        ("J2_london_judas_mss", [e for e in ict_ev if e["model"] == "J2_london_judas_mss"], [None], ["utc_day"], "B2"),
        ("J3_london_judas_reject", [e for e in ict_ev if e["model"] == "J3_london_judas_reject"], [None], ["utc_day"], "B3"),
        ("J4_ny_judas_mss", [e for e in ict_ev if e["model"] == "J4_ny_judas_mss"], [None], ["utc_day"], "B4"),
    ]

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "window": [fdate(EVAL_FROM), fdate(EVAL_TO)], "trainEnd": TRAIN_END, "costPips": COST,
               "families": {}, "baselines": {}, "featured": {}}
    family_cache = {}
    for model, evs, dets, horizons, tag in fam_defs:
        summ, by_train, by_robust = sweep_family(model, evs, bars, dets=dets, horizons=horizons)
        feat, qual = pick_featured(model, evs, by_robust, bars)
        family_cache[model] = {"tag": tag, "summary": summ, "byTrain": by_train, "byRobust": by_robust, "featured": feat, "qualified": qual, "events": evs}
        summary["families"][model] = {"tag": tag, **summ, "featuredQualified": qual,
                                      "topRobust": [slim(r) for r in by_robust[:10]],
                                      "topTrain": [slim(r) for r in by_train[:5]]}
        if feat:
            ft = {k: v for k, v in feat.items() if k != "trades"}
            ft["breadthQualified"] = qual
            summary["featured"][model] = ft

    def base(model, evs, bars, det, sl_mode, sl_val, tp_mode, tp_val, horizon, side="both"):
        cfg = {"model": model, "det": det, "sl_mode": sl_mode, "sl_val": sl_val,
               "tp_mode": tp_mode, "tp_val": tp_val, "horizon": horizon, "side": side}
        r = evaluate(filter_events(evs, det, side), cfg, bars)
        return {"label": cfg_label(model, det, sl_mode, sl_val, tp_mode, tp_val, horizon, side),
                "train": r["train"], "test": r["test"], "full": r["full"]}

    eN1 = next(f["events"] for f in family_cache.values() if f["tag"] == "A1")
    eN2 = next(f["events"] for f in family_cache.values() if f["tag"] == "A2")
    summary["baselines"]["N1_notes_london"] = [
        base("N1_notes_london", eN1, bars, "std", "struct", 5.0, "R", 2.0, "london_end"),
        base("N1_notes_london", eN1, bars, "std", "struct", 5.0, "R", 2.0, "ny_noon"),
        base("N1_notes_london", eN1, bars, "std", "fixed", 27.0, "fixed", 50.0, "ny_noon"),
        base("N1_notes_london", eN1, bars, "std", "fixed", 40.0, "fixed", 100.0, "ny_noon")]
    summary["baselines"]["N2_notes_ny"] = [
        base("N2_notes_ny", eN2, bars, "std", "struct", 5.0, "R", 2.0, "ny_noon"),
        base("N2_notes_ny", eN2, bars, "std", "struct", 5.0, "R", 2.0, "ny_close"),
        base("N2_notes_ny", eN2, bars, "std", "fixed", 27.0, "fixed", 50.0, "ny_noon"),
        base("N2_notes_ny", eN2, bars, "std", "fixed", 40.0, "fixed", 100.0, "ny_noon")]
    for model, evs, dets, horizons, tag in fam_defs[2:]:
        summary["baselines"][model] = [
            base(model, evs, bars, None, "fixed", 27.0, "fixed", 50.0, "utc_day"),
            base(model, evs, bars, None, "fixed", 40.0, "fixed", 100.0, "utc_day"),
            base(model, evs, bars, None, "struct", 5.0, "R", 2.0, "utc_day"),
            base(model, evs, bars, None, "struct", 5.0, "range", 0.0, "utc_day")]

    # ---------------- report
    L = []
    L.append("# Profitability check and own-parameter optimization: handwritten notes strategy and ICT Judas swing")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Data: E8 15m candles, 9 watchlist pairs, window {fdate(EVAL_FROM)} .. {fdate(EVAL_TO)} (18 weeks).")
    L.append(f"- Walk-forward split: TRAIN = entries before {TRAIN_END} (Aug 23 - Oct 31); TEST = entries from {TRAIN_END} (Nov 1 - Dec 20). Cost: 2 pips per trade deducted (net). Worst-case fill: stop first if a candle holds both barriers. All signals/exits on 15m candles; notes sessions in New York local time (DST aware); ICT J2-J4 use fixed UTC windows.")
    L.append("- **Own settings, not the user grid.** SL: fixed 10/15/20/27/40/60 pips, or structural beyond the leg/sweep extreme +3/+5/+10 pips. TP: 1R/1.5R/2R/3R, fixed 30/50/75/100/150 pips, or the opposite side of the box/range. Side: both / sells only / buys only. Exit time: notes: London end (06:00 NY), NY noon (12:00 NY), NY close (17:00 NY); ICT: UTC day close.")
    L.append("- **Ranking measure: net R** = (gross pips - 2) / stop distance in pips. It is fair across pairs because structural stops differ a lot in pips (indices and BTC give wide stops). Net pips per trade is also shown. A setting is called robust when train and test are both positive; it is called breadth-qualified when also 7+ of 9 pairs, 4+ of 5 months, positive without the best pair, and n >= 60.")
    L.append("")
    L.append("## 1. Strategy A: handwritten notes (Easy Street / BTMM)")
    L.append("")
    L.append("- **N1_notes_london (Second Leg sell/buy, London):** Asia box = 20:00-23:00 NY; price vectors out of the box; first leg makes the extreme; second leg (30-120 min after leg 1, less extreme) fails; entry at the 15m close through the trough/crest between the two legs; entries 03:00-06:00 NY. Mirrors 'Second Leg Sell' / 'Type 2 LON Sell' and the 'Market Maker spread' page.")
    L.append("- **N2_notes_ny (Type 22 LON/NY):** London morning range = 03:00-06:00 NY; vector out; same second-leg W/M entry in the NY morning, 09:00-12:00 NY. Mirrors 'Type 22 LON/NY' and the 9:15-9:45am second-leg window.")
    L.append("- **Detection variants:** std (leg gap 2-8 bars = 30-120 min), tight (2-6 bars = 30-90 min), retest (second leg must reach back to the box boundary), poke5 (must trade 5 pips beyond the box).")
    L.append("- **Not coded from the notes:** 45-degree trend line break on D1 (needs a chart-scale angle; discretionary), Sweet Spots zone 00-100 under 3 days (zone size not numeric), pivots/T.D.I. (indicator not defined numerically), Type 1/2/3 sketch patterns and 'fake outs' (no numeric rules), 200 EMA safety trade and EMA crosses (already tested as P5/P6: negative).")
    L.append("")
    for model, evs, dets, horizons, tag in fam_defs:
        fam = family_cache[model]
        summ = fam["summary"]
        L.append(f"### {tag}. {model}")
        L.append("")
        L.append(MODEL_DESC[model])
        L.append("")
        L.append("**Baselines (before optimization)**")
        L.append("")
        L.append("| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |")
        L.append("| --- | --- | --- | --- |")
        for b in summary["baselines"][model]:
            tr, te, fu = b["train"], b["test"], b["full"]
            L.append(f"| {b['label']} | {tr['n']} / {tr['avgNetR']:+.3f} / {tr['avgNet']:+.2f} / {tr['pfNet']:.2f} | {te['n']} / {te['avgNetR']:+.3f} / {te['avgNet']:+.2f} / {te['pfNet']:.2f} | {fu['n']} / {fu['avgNetR']:+.3f} / {fu['avgNet']:+.2f} / {fu['pfNet']:.2f} |")
        L.append("")
        L.append(f"**Sweep:** {summ['gridConfigs']} settings tested; {summ['eligible']} with >=20 train and >=10 test trades; positive netR in train: {summ['positiveTrain']}; in test: {summ['positiveTest']}; in both: {summ['positiveBoth']}; train/test correlation: {summ['trainTestCorr']}.")
        L.append("")
        L.append("**Top robust settings (both train and test positive, sorted by the weaker half)**")
        L.append("")
        L.append("| Setting | Train n | Train netR | Train net pips | Train PF | Test n | Test netR | Test net pips | Test PF | Full n | Full netR | Full net pips | Full PF |")
        L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
        shown = 0
        for r in fam["byRobust"]:
            if r["train"]["avgNetR"] <= 0 or r["test"]["avgNetR"] <= 0:
                break
            tr, te, fu = r["train"], r["test"], r["full"]
            L.append(f"| {r['label']} | {tr['n']} | {tr['avgNetR']:+.3f} | {tr['avgNet']:+.2f} | {tr['pfNet']:.2f} | {te['n']} | {te['avgNetR']:+.3f} | {te['avgNet']:+.2f} | {te['pfNet']:.2f} | {fu['n']} | {fu['avgNetR']:+.3f} | {fu['avgNet']:+.2f} | {fu['pfNet']:.2f} |")
            shown += 1
            if shown >= 10:
                break
        if shown == 0:
            L.append("| (none: no setting was positive in both train and test) | | | | | | | | | | | | |")
        L.append("")
        feat = fam["featured"]
        if feat:
            if feat["breadthQualified"]:
                ftxt = "breadth-qualified"
            elif summ["positiveBoth"] > 0:
                ftxt = "best robust by net R, NOT breadth-qualified"
            else:
                ftxt = "NO robust setting exists (no row is positive in both train and test); best row by weaker half shown for information only"
            L.append(f"**Featured setting ({ftxt}):** `{feat['label']}`")
            L.append("")
            tr, te, fu = feat["train"], feat["test"], feat["full"]
            L.append(f"- Train: n={tr['n']}, netR {tr['avgNetR']:+.3f}, net pips {tr['avgNet']:+.2f}, PF {tr['pfNet']:.2f}, win rate {tr['winRate']:.1f}%")
            L.append(f"- Test: n={te['n']}, netR {te['avgNetR']:+.3f}, net pips {te['avgNet']:+.2f}, PF {te['pfNet']:.2f}, win rate {te['winRate']:.1f}%")
            L.append(f"- Full: n={fu['n']}, netR {fu['avgNetR']:+.3f}, net pips {fu['avgNet']:+.2f}, PF {fu['pfNet']:.2f}, win rate {fu['winRate']:.1f}%, average risk {fu['avgRisk']:.0f} pips (median {feat['medianRisk']:.0f}), total net {feat['totalNetPips']:+.1f} pips")
            L.append(f"- Months positive (netR): {feat['monthsPositive']}/{feat['monthsTotal']} -> " + ", ".join(f"{k}: {v:+.3f}" for k, v in feat["monthsNetR"].items() if v is not None))
            L.append(f"- Monthly net pips: " + ", ".join(f"{k}: {v:+.2f}" for k, v in feat["monthsNet"].items() if v is not None))
            L.append(f"- Pairs positive (netR): {feat['positivePairsR']}/{feat['pairsWithTrades']} -> " + ", ".join(f"{k}: {v:+.2f}R" for k, v in feat["byPairNetR"].items()))
            L.append(f"- Without best pair ({feat['bestPairR']}): {feat['avgWithoutBestPairR']:+.3f}R / {feat['avgWithoutBestPairPips']:+.2f} pips per trade")
            L.append("- Result mix: " + "; ".join(f"{k}: n={v['n']} avgNet {v['avgNetPips']:+.2f} pips ({v['avgNetR']:+.3f}R)" for k, v in feat["resultMix"].items()))
            L.append("")

    L.append("## 2. Notes and limits")
    L.append("")
    L.append("- These are rule approximations of discretionary notes. Small changes in the coded cutoffs (box time, leg gap, poke, retest condition) change the trades.")
    L.append("- The parameter sweep tests thousands of settings on the same 18 weeks. Even with a train/test split, the best rows can be luck; train/test correlation and breadth (pairs, months, without best pair) are shown to judge this. Treat featured settings as candidates for forward testing only.")
    L.append("- Net R assumes position size is set so that the stop distance equals the same risk per trade. Pips are the desk convention: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.")
    L.append("- Costs beyond the 2-pip line (slippage, spread widening, gaps, swap) are not modeled. Entries are at the 15m close of the confirmation candle. A fixed 15-pip stop (N1 featured) is tight on index and BTC CFDs where the spread and slippage can be several points, so the real cost there is likely higher than 2 pips.")
    L.append("- Net R and net pips per trade assume the risk per trade is equalized across pairs (stop distance = same money risk). With fixed lot sizes, large-stop pairs (indices, BTC) dominate the pip result; for N2 the monthly pip result can differ from the monthly net R sign.")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / f"optimize_notes_ict_report.md").write_text("\n".join(L))
    (OUT / "optimize_notes_ict_summary.json").write_text(json.dumps(summary, indent=2))

    # featured trades CSV
    fcols = ["model", "setting", "sym", "side", "dir", "date", "entry_time", "entry", "sl", "tp", "riskPips", "result", "pips", "netPips", "R"]
    with (OUT / "optimize_featured_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=fcols, extrasaction="ignore")
        wr.writeheader()
        for model, evs, dets, horizons, tag in fam_defs:
            feat = family_cache[model]["featured"]
            if not feat:
                continue
            for t in feat["trades"]:
                row = dict(t)
                row["model"] = model
                row["setting"] = feat["label"]
                wr.writerow(row)

    # console summary
    for model, evs, dets, horizons, tag in fam_defs:
        fam = family_cache[model]
        summ = fam["summary"]
        feat = fam["featured"]
        print(f"\n=== {tag} {model}: settings={summ['gridConfigs']} eligible={summ['eligible']} posTrain={summ['positiveTrain']} posTest={summ['positiveTest']} posBoth={summ['positiveBoth']} corr={summ['trainTestCorr']}")
        if feat:
            tr, te, fu = feat["train"], feat["test"], feat["full"]
            print(f"FEATURED ({'QUALIFIED' if feat['breadthQualified'] else 'not breadth-qualified'}): {feat['label']}")
            print(f"  TR n={tr['n']} R={tr['avgNetR']:+.3f} pips={tr['avgNet']:+.2f} PF={tr['pfNet']:.2f} | TE n={te['n']} R={te['avgNetR']:+.3f} pips={te['avgNet']:+.2f} PF={te['pfNet']:.2f} | FULL n={fu['n']} R={fu['avgNetR']:+.3f} pips={fu['avgNet']:+.2f} PF={fu['pfNet']:.2f} | months {feat['monthsPositive']}/{feat['monthsTotal']} pairs {feat['positivePairsR']}/{feat['pairsWithTrades']} woBestR={feat['avgWithoutBestPairR']:+.3f} risk={fu['avgRisk']:.0f}")
        for b in summary["baselines"].get(model, []):
            tr, te, fu = b["train"], b["test"], b["full"]
            print(f"  baseline {b['label']}: TR n={tr['n']} R={tr['avgNetR']:+.3f} pips={tr['avgNet']:+.2f} PF={tr['pfNet']:.2f} | TE n={te['n']} R={te['avgNetR']:+.3f} | FULL n={fu['n']} R={fu['avgNetR']:+.3f} pips={fu['avgNet']:+.2f} PF={fu['pfNet']:.2f}")
    print("\nwritten out/optimize_notes_ict_report.md, optimize_notes_ict_summary.json, optimize_featured_trades.csv")
    return 0


if __name__ == "__main__":
    sys.exit(main())
