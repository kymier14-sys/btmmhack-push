#!/usr/bin/env python3
"""ADR + 3-Day Cycle + Quarters Theory combined research engine (built 2026-12-22).

What is coded (all on E8 watchlist data: 9 pairs, 15m candles, 18 weeks):
  ADR(14) exhaustion rejection (C3): band = day open +/- 1x ADR(14); a 15m candle
      pokes beyond the band and closes back inside -> entry at the close.
  BTMM 3-Day Cycle (3DC), CAUSAL: daily body-close classifier (Day 1 failed
      breakout / initiation, Day 2 continuation, Day 3 exhaustion / reversal
      trap / inside day, Reset/Pause). Intraday trades use only the state known
      at the day open: prev_tag (yesterday's tag), exp_phase (expected phase
      today: Day 1 -> Day 2, Day 2 -> Day 3, Day 3/Reset -> Day 1), run_dir_prev
      (direction of the 2-day run when exp_phase == Day 3 = exhaustion fade).
      (Older focus_adr.py used today's final tag, which leaks the day close.)
  Quarters Theory (Chapters 1-3), pip grid: 1000-pip range = 4 Large Quarters
      of 250 pips; Large Quarter Points (LQP) every 250 pips; overshoot /
      undershoot area = 25 pips beyond/below a LQP; End of Hesitation Zone =
      75 pips into the new Large Quarter; Half Point = 125 pips; whole numbers
      every 100 pips. Grid is anchored at zero in pip units.
      Q_OVR   overshoot/undershoot rejection at a LQP (failed Large Quarter
              transition): 15m candle trades 0-25 pips beyond a LQP and closes
              back inside -> target = the LQP on the other side of the Large
              Quarter (LQP -/+ 250 pips), stop = candle extreme + buffer.
      Q_HES   hesitation-zone failure: candle reaches past LQP +/- 75 pips into
              the new Large Quarter and closes back inside the hesitation zone
              -> target = preceding LQP, stop = candle extreme + buffer.
      Q_HALF  half-point failure: candle reaches past LQP +/- 125 pips and
              closes back toward the LQP -> target = preceding LQP.
      Q_3DAY  Three-Day Rule failure: a transition starts when a 15m close
              enters a new Large Quarter (crosses an LQP); completion = price
              comes within 25 pips of the targeted LQP inside 3 trading days;
              if not completed and not invalidated by the end of the 3rd
              trading day -> enter back toward the preceding LQP at the last
              15m close of day 3; stop = 3-day excursion extreme + buffer.
      Q_FAIL  early transition failure: after a transition starts, the first
              15m close back across the starting LQP before the target zone is
              reached -> enter toward the far LQP of the old Large Quarter
              (LQP -/+ 250 pips); stop = excursion extreme + buffer.
      Q_CONT  Large Quarter transition breakout (Chapter 2): first 15m close
              into a new Large Quarter (crossing an LQP) -> continuation target
              = next LQP (+/- 250 pips); structural stop behind the LQP.
      Q_WAVE  Trend Wave Failure / Reversal-Trigger Wave (Chapter 3): zigzag
              swings with a 75-pip threshold. Uptrend: new swing high below
              the prior swing high (with a higher low) = trend wave failure;
              first 15m close below the correction low -> short, stop = failed
              high + buffer, target = 100% extension of the prior wave. Mirror
              for downtrends. (The 61.8% / 161.8% / 200% rules are not coded.)
  Filters (all causal at entry):
      fx_only, dc_skip2 (exp_phase != Day 2), dc_day3, dc_day1,
      dc_align (expected Day 3 and signal fades the prior 2-day run),
      prev_day3 (yesterday was Day 3), adr_near (event LQP/band within 25 pips
      of today's day open +/- ADR(14) band), adr_range (day range so far >= 1x
      ADR), lqp_poke (signal candle extreme is in the 25-pip overshoot zone of
      a LQP), dc_skip2_adrnear, dc_align_adrnear.
  Params (own grid, not the desk grid): SL fixed 27/40/50/60 or structural
      extreme +3/+5/+10; TP fixed 50/75/100/150, 1R/2R, native quarter target
      ("tgt") or nearest LQP ("near"); exits: day (last 15m close of the signal
      UTC day), 24h, 3d (last 15m close of the 3rd trading day counting the
      signal day).
  Evaluation: cost 2 pips net; worst-case fill (SL first if one candle holds
      both); TRAIN = entries before 2026-11-01, TEST = from 2026-11-01.
      Rank by net R = net pips / stop pips. Robust = train and test positive.
      Breadth-qualified = also >=6/9 pairs positive in netR, >=4/5 months
      positive in netR, positive without best pair, n >= 40.
  Work split: Buffy owns Family A (ADR x 3DC x Quarters) and Family Q
      (Quarters-native). Gemini designs its own picks from the menu in
      out/quarters_adr_3dc_brief_train.md; the same engine runs them verbatim
      as Family G when out/gemini_picks_quarters.json exists.
Outputs: out/quarters_adr_3dc_report.md, quarters_adr_3dc_summary.json,
         quarters_adr_3dc_trades.csv, quarters_adr_3dc_features.json,
         quarters_adr_3dc_brief_train.md
"""
import argparse
import csv
import json
import math
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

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
FX = ("GBPUSD", "GBPJPY", "GBPCHF")
EPS = 0.05                     # pip tolerance
Q_NEAR = 250.0                 # Large Quarter size in pips
SMALL = 25.0                   # small quarter / overshoot zone in pips
HES = 75.0                     # End of Hesitation Zone in pips
HALF = 125.0                   # Half Point of a Large Quarter in pips
WAVE_THR = 75.0                # zigzag threshold for Q_WAVE in pips
MONTHS = ("2026-08", "2026-09", "2026-10", "2026-11", "2026-12")


def week_start(ts):
    day = ts - ts % DAY
    return day - ((day // DAY + 4) % 7) * DAY


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def mod_minute(ts):
    return (ts % DAY) // 60


def session_of(ts):
    h = datetime.fromtimestamp(ts, timezone.utc).hour
    if 7 <= h < 13:
        return "London"
    if 13 <= h < 21:
        return "New York"
    return "Asia/Other"


def lqp_floor_pips(u):
    return Q_NEAR * math.floor(u / Q_NEAR + 1e-7)


def lqp_ceil_pips(u):
    return Q_NEAR * math.ceil(u / Q_NEAR - 1e-7)


# ------------------------------------------------------------------ market prep
def classify_3dc_causal(days):
    """Same tags as focus_adr.classify_3dc, plus the state after each day."""
    out = []
    run_dir, run_count = None, 0
    for i, d in enumerate(days):
        pre_dir, pre_count = run_dir, run_count
        if i == 0:
            out.append({"tag": "Reset/Pause", "run_dir": None, "run_count": 0,
                        "pre_dir": None, "pre_count": 0})
            continue
        p = days[i - 1]
        if d["c"] > p["h"]:
            run_count = min(run_count + 1, 3) if run_dir == "up" else 1
            run_dir = "up"
            tag = f"Day {run_count}"
        elif d["c"] < p["l"]:
            run_count = min(run_count + 1, 3) if run_dir == "down" else 1
            run_dir = "down"
            tag = f"Day {run_count}"
        else:
            failed = d["h"] > p["h"] or d["l"] < p["l"]
            tag = "Day 3" if run_count >= 2 else ("Day 1" if failed else "Reset/Pause")
            run_dir, run_count = None, 0
        if tag == "Day 3":
            run_dir, run_count = None, 0
        out.append({"tag": tag, "run_dir": run_dir, "run_count": run_count,
                    "pre_dir": pre_dir, "pre_count": pre_count})
    return out


def load_market():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    ev_from = week_start(eval_start)
    if ev_from < eval_start:
        ev_from += 7 * DAY
    mk = {"now": now, "ev_from": ev_from, "ev_to": now, "sym": {}}
    for sym in SYMBOLS:
        days = sorted(raw["symbols"][sym]["D"], key=lambda x: x["t"])
        m15 = raw["symbols"][sym]["M15"]
        states = classify_3dc_causal(days)
        dindex = {d["t"]: k for k, d in enumerate(days)}
        adr = {}
        for k, d in enumerate(days):
            if k >= 14:
                adr[d["t"]] = sum(days[j]["h"] - days[j]["l"] for j in range(k - 14, k)) / 14.0
        by_day = {}
        for i, c in enumerate(m15):
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(i)
        dlist = sorted(by_day)
        mk["sym"][sym] = {"pip": PIP[sym], "days": days, "dindex": dindex, "states": states, "adr": adr,
                          "by_day": by_day, "dlist": dlist, "day_order": {ds: i for i, ds in enumerate(dlist)},
                          "T": [c["t"] for c in m15], "H": [c["h"] for c in m15], "L": [c["l"] for c in m15],
                          "C": [c["c"] for c in m15], "n": len(m15)}
    return mk


def day_ctx(mk, sym, ds):
    """Causal state known at the open of UTC day ds."""
    s = mk["sym"][sym]
    k = s["dindex"].get(ds)
    if k is None or k == 0:
        return None
    st = s["states"][k - 1]
    prev_tag = st["tag"]
    if prev_tag == "Day 1":
        exp = "Day 2"
    elif prev_tag == "Day 2":
        exp = "Day 3"
    else:
        exp = "Day 1"
    run_dir = st["run_dir"] if exp == "Day 3" else None
    d = s["days"][k]
    a14 = s["adr"].get(ds)
    return {"d": d, "adr": a14, "prev_tag": prev_tag, "exp_phase": exp, "run_dir_prev": run_dir,
            "day_open": d["o"], "up": (d["o"] + a14) if a14 else None, "dn": (d["o"] - a14) if a14 else None}


def near_lqp_target(entry, pip, direction):
    u = entry / pip
    if direction == 1:
        t = lqp_ceil_pips(u) * pip
        if (t - entry) / pip < 5.0:
            t += Q_NEAR * pip
    else:
        t = lqp_floor_pips(u) * pip
        if (entry - t) / pip < 5.0:
            t -= Q_NEAR * pip
    return t


def make_feat(mk, sym, ds, g, side, entry, ref_price, lqp_price=None):
    s = mk["sym"][sym]
    pip = s["pip"]
    H, L = s["H"], s["L"]
    ctx = day_ctx(mk, sym, ds)
    idxs = s["by_day"][ds]
    hi_sofar = max(H[idxs[0]:g + 1])
    lo_sofar = min(L[idxs[0]:g + 1])
    a14 = ctx["adr"] if ctx else None
    range_frac = ((hi_sofar - lo_sofar) / a14) if a14 else None
    up_p = entry / pip
    dist_floor = (entry - lqp_floor_pips(up_p) * pip) / pip
    dist_ceil = (lqp_ceil_pips(up_p) * pip - entry) / pip
    qpos = (dist_floor / Q_NEAR)
    adr_gap = None
    if ctx and ctx["adr"]:
        if lqp_price is None:
            # C3 event: distance from the ADR band (ref_price) to the nearest LQP
            ref = ref_price if ref_price is not None else entry
            u = ref / pip
            adr_gap = min(u - lqp_floor_pips(u), lqp_ceil_pips(u) - u)
        else:
            # Quarters event: distance from the event LQP to the nearest ADR band
            adr_gap = min(abs(lqp_price - ctx["up"]), abs(lqp_price - ctx["dn"])) / pip
    h_p = H[g] / pip
    l_p = L[g] / pip
    dh = h_p - lqp_floor_pips(h_p)
    dl = lqp_ceil_pips(l_p) - l_p
    sig_poke = bool((side == "HIGH" and EPS < dh <= SMALL + 1e-6) or
                    (side == "LOW" and EPS < dl <= SMALL + 1e-6))
    dc_align = bool(ctx and ctx["exp_phase"] == "Day 3" and
                    ((side == "HIGH" and ctx["run_dir_prev"] == "up") or
                     (side == "LOW" and ctx["run_dir_prev"] == "down")))
    t = s["T"][g]
    return {"prev_tag": ctx["prev_tag"] if ctx else None,
            "exp_phase": ctx["exp_phase"] if ctx else None,
            "run_dir_prev": ctx["run_dir_prev"] if ctx else None,
            "dc_align": dc_align,
            "adr": round(a14 / pip, 1) if a14 else None,
            "range_frac": round(range_frac, 3) if range_frac is not None else None,
            "adr_lqp_gap": round(adr_gap, 1) if adr_gap is not None else None,
            "dist_lqp_floor": round(dist_floor, 1), "dist_lqp_ceil": round(dist_ceil, 1),
            "qpos": round(qpos, 3), "sig_lqp_poke": sig_poke,
            "session": session_of(t),
            "hour_utc": datetime.fromtimestamp(t, timezone.utc).hour}


def add_event(evs, mk, model, sym, g, direction, entry, ext, tgt, lqp_price, ref_price=None, extra=None):
    s = mk["sym"][sym]
    pip = s["pip"]
    t = s["T"][g]
    ds = t - t % DAY
    side = "LOW" if direction == 1 else "HIGH"
    ev = {"model": model, "sym": sym, "g": g, "ts": t, "date": fdate(t), "dir": direction, "side": side,
          "entry": entry, "ext": ext, "tgt": tgt, "near": near_lqp_target(entry, pip, direction),
          "lqp": lqp_price,
          "feat": make_feat(mk, sym, ds, g, side, entry, ref_price if ref_price is not None else lqp_price, lqp_price)}
    if extra:
        ev.update(extra)
    evs.append(ev)


# ------------------------------------------------------------------ event builders
def build_c3_events(mk):
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        for ds in s["dlist"]:
            if ds + DAY <= mk["ev_from"] or ds >= mk["ev_to"]:
                continue
            ctx = day_ctx(mk, sym, ds)
            if not ctx or not ctx["adr"]:
                continue
            up, dn = ctx["up"], ctx["dn"]
            for side in ("HIGH", "LOW"):
                for i in s["by_day"][ds]:
                    t = T[i]
                    if t < mk["ev_from"] or t >= mk["ev_to"]:
                        continue
                    if side == "HIGH":
                        if H[i] > up and C[i] < up:
                            ev = {"model": "C3_adr", "sym": sym, "g": i, "ts": t, "date": fdate(t), "dir": -1,
                                  "side": "HIGH", "entry": C[i], "ext": H[i],
                                  "tgt": near_lqp_target(C[i], pip, -1),
                                  "near": near_lqp_target(C[i], pip, -1), "lqp": None,
                                  "feat": make_feat(mk, sym, ds, i, "HIGH", C[i], up, None)}
                            evs.append(ev)
                            break
                    else:
                        if L[i] < dn and C[i] > dn:
                            ev = {"model": "C3_adr", "sym": sym, "g": i, "ts": t, "date": fdate(t), "dir": 1,
                                  "side": "LOW", "entry": C[i], "ext": L[i],
                                  "tgt": near_lqp_target(C[i], pip, 1),
                                  "near": near_lqp_target(C[i], pip, 1), "lqp": None,
                                  "feat": make_feat(mk, sym, ds, i, "LOW", C[i], dn, None)}
                            evs.append(ev)
                            break
    return evs


def build_q_ovr(mk):
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        for g in range(s["n"]):
            t = T[g]
            if t < mk["ev_from"] or t >= mk["ev_to"]:
                continue
            hp, lp, cp = H[g] / pip, L[g] / pip, C[g] / pip
            lf = lqp_floor_pips(hp)
            if EPS < hp - lf <= SMALL + 1e-6 and cp < lf - EPS:
                add_event(evs, mk, "Q_OVR", sym, g, -1, C[g], H[g], (lf - Q_NEAR) * pip, lf * pip, lf * pip)
            lc = lqp_ceil_pips(lp)
            if EPS < lc - lp <= SMALL + 1e-6 and cp > lc + EPS:
                add_event(evs, mk, "Q_OVR", sym, g, 1, C[g], L[g], (lc + Q_NEAR) * pip, lc * pip, lc * pip)
    return evs


def build_q_hes(mk):
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        for g in range(s["n"]):
            t = T[g]
            if t < mk["ev_from"] or t >= mk["ev_to"]:
                continue
            hp, lp, cp = H[g] / pip, L[g] / pip, C[g] / pip
            lf = lqp_floor_pips(hp)
            if hp - lf > HES + EPS and lf + EPS < cp < lf + HES:
                add_event(evs, mk, "Q_HES", sym, g, -1, C[g], H[g], lf * pip, lf * pip, lf * pip)
            lc = lqp_ceil_pips(lp)
            if lc - lp > HES + EPS and lc - HES < cp < lc - EPS:
                add_event(evs, mk, "Q_HES", sym, g, 1, C[g], L[g], lc * pip, lc * pip, lc * pip)
    return evs


def build_q_half(mk):
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        for g in range(s["n"]):
            t = T[g]
            if t < mk["ev_from"] or t >= mk["ev_to"]:
                continue
            hp, lp, cp = H[g] / pip, L[g] / pip, C[g] / pip
            lf = lqp_floor_pips(hp)
            if hp - lf > HALF + EPS and lf + EPS < cp < lf + HALF:
                add_event(evs, mk, "Q_HALF", sym, g, -1, C[g], H[g], lf * pip, lf * pip, lf * pip)
            lc = lqp_ceil_pips(lp)
            if lc - lp > HALF + EPS and lc - HALF < cp < lc - EPS:
                add_event(evs, mk, "Q_HALF", sym, g, 1, C[g], L[g], lc * pip, lc * pip, lc * pip)
    return evs


def build_q_3day(mk, evs_3day, evs_fail):
    """Three-Day Rule state machine (Chapters 1-2)."""
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        act = None
        for di, ds in enumerate(s["dlist"]):
            idxs = s["by_day"][ds]
            for i in idxs:
                t = T[i]
                if t >= mk["ev_to"]:
                    break
                hp, lp, cp = H[i] / pip, L[i] / pip, C[i] / pip
                pcp = C[i - 1] / pip if i > 0 else cp
                if act is None:
                    lf = lqp_floor_pips(cp)
                    lc = lqp_ceil_pips(cp)
                    if cp > lf + EPS and pcp <= lf + EPS:
                        act = {"dir": 1, "lqp": lf, "tgt": lf + Q_NEAR, "day1": di,
                               "ext_hi": hp, "ext_lo": lp, "start_g": i}
                    elif cp < lc - EPS and pcp >= lc - EPS:
                        act = {"dir": -1, "lqp": lc, "tgt": lc - Q_NEAR, "day1": di,
                               "ext_hi": hp, "ext_lo": lp, "start_g": i}
                if act is not None and i > act["start_g"]:
                    act["ext_hi"] = max(act["ext_hi"], hp)
                    act["ext_lo"] = min(act["ext_lo"], lp)
                    if act["dir"] == 1:
                        if hp >= act["tgt"] - SMALL - EPS:
                            act = None
                            continue
                        if cp < act["lqp"] - EPS:
                            if mk["ev_from"] <= t < mk["ev_to"]:
                                add_event(evs_fail, mk, "Q_FAIL", sym, i, -1, C[i], act["ext_hi"] * pip,
                                          (act["lqp"] - Q_NEAR) * pip, act["lqp"] * pip, act["lqp"] * pip,
                                          {"days_used": di - act["day1"] + 1})
                            act = None
                            continue
                    else:
                        if lp <= act["tgt"] + SMALL + EPS:
                            act = None
                            continue
                        if cp > act["lqp"] + EPS:
                            if mk["ev_from"] <= t < mk["ev_to"]:
                                add_event(evs_fail, mk, "Q_FAIL", sym, i, 1, C[i], act["ext_lo"] * pip,
                                          (act["lqp"] + Q_NEAR) * pip, act["lqp"] * pip, act["lqp"] * pip,
                                          {"days_used": di - act["day1"] + 1})
                            act = None
                            continue
                if act is not None and i == idxs[-1] and t < mk["ev_to"]:
                    day_n = di - act["day1"] + 1
                    if day_n >= 3:
                        if mk["ev_from"] <= t < mk["ev_to"]:
                            if act["dir"] == 1:
                                add_event(evs_3day, mk, "Q_3DAY", sym, i, -1, C[i], act["ext_hi"] * pip,
                                          act["lqp"] * pip, act["lqp"] * pip, act["lqp"] * pip, {"days_used": 3})
                            else:
                                add_event(evs_3day, mk, "Q_3DAY", sym, i, 1, C[i], act["ext_lo"] * pip,
                                          act["lqp"] * pip, act["lqp"] * pip, act["lqp"] * pip, {"days_used": 3})
                        act = None


def build_q_cont(mk):
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        C, T = s["C"], s["T"]
        for g in range(1, s["n"]):
            t = T[g]
            if t < mk["ev_from"] or t >= mk["ev_to"]:
                continue
            cp, pcp = C[g] / pip, C[g - 1] / pip
            lf = lqp_floor_pips(cp)
            if cp > lf + EPS and pcp <= lf + EPS:
                add_event(evs, mk, "Q_CONT", sym, g, 1, C[g], lf * pip, (lf + Q_NEAR) * pip, lf * pip, lf * pip)
            lc = lqp_ceil_pips(cp)
            if cp < lc - EPS and pcp >= lc - EPS:
                add_event(evs, mk, "Q_CONT", sym, g, -1, C[g], lc * pip, (lc - Q_NEAR) * pip, lc * pip, lc * pip)
    return evs


def build_q_wave(mk, thr_pips=WAVE_THR):
    """Trend Wave Failure + Reversal-Trigger Wave on 75-pip zigzag swings (Chapter 3)."""
    evs = []
    for sym in SYMBOLS:
        s = mk["sym"][sym]
        pip = s["pip"]
        H, L, C, T = s["H"], s["L"], s["C"], s["T"]
        n = s["n"]
        thr = thr_pips * pip
        pivots = []
        direction = 0
        hi = lo = None
        hi_i = lo_i = None
        pend = None
        for i in range(n):
            t = T[i]
            ch, cl, cc = H[i], L[i], C[i]
            newp = None
            if direction == 0:
                if hi is None:
                    hi, lo, hi_i, lo_i = ch, cl, i, i
                else:
                    if ch > hi:
                        hi, hi_i = ch, i
                    if cl < lo:
                        lo, lo_i = cl, i
                    if hi - lo >= thr:
                        if lo_i < hi_i:
                            newp = {"i": lo_i, "price": lo, "kind": "L"}
                            direction, hi, hi_i, lo = 1, ch, i, None
                        else:
                            newp = {"i": hi_i, "price": hi, "kind": "H"}
                            direction, lo, lo_i, hi = -1, cl, i, None
            elif direction == 1:
                if ch > hi:
                    hi, hi_i = ch, i
                if hi - cl >= thr:
                    newp = {"i": hi_i, "price": hi, "kind": "H"}
                    direction, lo, lo_i = -1, cl, i
            else:
                if cl < lo:
                    lo, lo_i = cl, i
                if ch - lo >= thr:
                    newp = {"i": lo_i, "price": lo, "kind": "L"}
                    direction, hi, hi_i = 1, ch, i
            if newp is not None:
                pivots.append(newp)
                pivots = pivots[-8:]
                pend = None
                if len(pivots) >= 4:
                    p4, p3, p2, p1 = pivots[-4], pivots[-3], pivots[-2], pivots[-1]
                    if p1["kind"] == "H" and p4["kind"] == "L" and p3["kind"] == "H" and p2["kind"] == "L":
                        if p1["price"] < p3["price"] and p2["price"] > p4["price"]:
                            pend = {"side": -1, "trig": p2["price"], "ext": p1["price"],
                                    "tgt": p2["price"] - (p3["price"] - p2["price"])}
                    elif p1["kind"] == "L" and p4["kind"] == "H" and p3["kind"] == "L" and p2["kind"] == "H":
                        if p1["price"] > p3["price"] and p2["price"] < p4["price"]:
                            pend = {"side": 1, "trig": p2["price"], "ext": p1["price"],
                                    "tgt": p2["price"] + (p2["price"] - p3["price"])}
            if pend is not None:
                if pend["side"] == -1:
                    if ch > pend["ext"] + EPS * pip:
                        pend = None
                    elif cc < pend["trig"] - EPS * pip:
                        if mk["ev_from"] <= t < mk["ev_to"]:
                            add_event(evs, mk, "Q_WAVE", sym, i, -1, cc, pend["ext"], pend["tgt"], None, pend["ext"])
                        pend = None
                else:
                    if cl < pend["ext"] - EPS * pip:
                        pend = None
                    elif cc > pend["trig"] + EPS * pip:
                        if mk["ev_from"] <= t < mk["ev_to"]:
                            add_event(evs, mk, "Q_WAVE", sym, i, 1, cc, pend["ext"], pend["tgt"], None, pend["ext"])
                        pend = None
    return evs


def build_all_events(mk):
    evs3, evsf = [], []
    build_q_3day(mk, evs3, evsf)
    ev = {
        "C3_adr": build_c3_events(mk),
        "Q_OVR": build_q_ovr(mk),
        "Q_HES": build_q_hes(mk),
        "Q_HALF": build_q_half(mk),
        "Q_3DAY": evs3,
        "Q_FAIL": evsf,
        "Q_CONT": build_q_cont(mk),
        "Q_WAVE": build_q_wave(mk),
    }
    for m in ev:
        ev[m] = first_per_side_day(ev[m])
    return ev


def first_per_side_day(evs):
    """Keep the first signal per pair, side and UTC day (practical one-per-side rule)."""
    seen = set()
    out = []
    for e in sorted(evs, key=lambda e: (e["ts"], e["sym"])):
        key = (e["sym"], e["side"], e["date"])
        if key in seen:
            continue
        seen.add(key)
        out.append(e)
    return out


# ------------------------------------------------------------------ filters
FILTERS = {
    "all": lambda e: True,
    "fx_only": lambda e: e["sym"] in FX,
    "dc_skip2": lambda e: e["feat"]["exp_phase"] != "Day 2",
    "dc_day3": lambda e: e["feat"]["exp_phase"] == "Day 3",
    "dc_day1": lambda e: e["feat"]["exp_phase"] == "Day 1",
    "dc_align": lambda e: bool(e["feat"]["dc_align"]),
    "prev_day3": lambda e: e["feat"]["prev_tag"] == "Day 3",
    "adr_near": lambda e: e["feat"]["adr_lqp_gap"] is not None and e["feat"]["adr_lqp_gap"] <= 25.0,
    "adr_range": lambda e: e["feat"]["range_frac"] is not None and e["feat"]["range_frac"] >= 1.0,
    "lqp_poke": lambda e: bool(e["feat"]["sig_lqp_poke"]),
    "dc_skip2_adrnear": lambda e: e["feat"]["exp_phase"] != "Day 2" and e["feat"]["adr_lqp_gap"] is not None and e["feat"]["adr_lqp_gap"] <= 25.0,
    "dc_align_adrnear": lambda e: bool(e["feat"]["dc_align"]) and e["feat"]["adr_lqp_gap"] is not None and e["feat"]["adr_lqp_gap"] <= 25.0,
}

FILTER_SETS = {
    "C3_adr": ["all", "fx_only", "dc_skip2", "dc_day3", "dc_day1", "dc_align", "prev_day3", "adr_near", "lqp_poke", "dc_skip2_adrnear", "dc_align_adrnear"],
    "Q_OVR": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_HES": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_HALF": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_3DAY": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_FAIL": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_CONT": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
    "Q_WAVE": ["all", "fx_only", "dc_skip2", "dc_align", "adr_near", "dc_skip2_adrnear"],
}

SL_GRID_A = [("fixed", 27.0), ("fixed", 40.0), ("fixed", 50.0), ("fixed", 60.0),
             ("struct", 3.0), ("struct", 5.0), ("struct", 10.0)]
TP_GRID_A = [("fixed", 50.0), ("fixed", 75.0), ("fixed", 100.0), ("fixed", 150.0),
             ("R", 1.0), ("R", 2.0), ("near", 0.0)]
EXITS_A = ["day", "3d"]

SL_GRID_Q = [("fixed", 27.0), ("fixed", 40.0), ("struct", 5.0), ("struct", 10.0)]
TP_GRID_Q = [("fixed", 50.0), ("fixed", 100.0), ("fixed", 150.0), ("R", 1.0), ("R", 2.0), ("tgt", 0.0)]


def exits_for(model):
    return ["24h", "3d"] if model in ("Q_3DAY", "Q_WAVE") else ["day", "3d"]


# ------------------------------------------------------------------ evaluation
def sl_tp(ev, cfg, pip):
    direction = ev["dir"]
    entry = ev["entry"]
    if cfg["sl_mode"] == "fixed":
        risk = cfg["sl_val"]
        sl = entry - direction * risk * pip
    else:
        b = cfg["sl_val"]
        if direction == 1:
            risk = (entry - ev["ext"]) / pip + b
        else:
            risk = (ev["ext"] - entry) / pip + b
        if risk < 3.0:
            return None
        sl = entry - direction * risk * pip
    if cfg["tp_mode"] == "fixed":
        tp = entry + direction * cfg["tp_val"] * pip
    elif cfg["tp_mode"] == "R":
        tp = entry + direction * cfg["tp_val"] * risk * pip
    elif cfg["tp_mode"] == "tgt":
        tp = ev["tgt"]
        if direction * (tp - entry) / pip < 3.0:
            return None
    elif cfg["tp_mode"] == "near":
        tp = ev["near"]
        if direction * (tp - entry) / pip < 3.0:
            return None
    else:
        return None
    return sl, tp, risk


def horizon_end(s, ds, g, horizon):
    if horizon == "day":
        return s["by_day"][ds][-1]
    if horizon == "24h":
        return min(g + 96, s["n"] - 1)
    if horizon == "3d":
        di = s["day_order"][ds]
        tgt_di = min(di + 2, len(s["dlist"]) - 1)
        return s["by_day"][s["dlist"][tgt_di]][-1]
    return s["by_day"][ds][-1]


def metrics(recs):
    n = len(recs)
    if n == 0:
        return {"n": 0, "avgNet": 0.0, "avgNetR": 0.0, "pfNet": 0.0, "winRate": 0.0, "totalNet": 0.0, "avgRisk": 0.0}
    net = [r["netPips"] for r in recs]
    R = [r["R"] for r in recs]
    risk = [r["riskPips"] for r in recs]
    w = [x for x in net if x > 0]
    l = [x for x in net if x < 0]
    pf = (sum(w) / abs(sum(l))) if l and sum(l) != 0 else (999.0 if w else 0.0)
    wins = sum(1 for r in recs if r["result"] == "TP")
    return {"n": n, "avgNet": round(statistics.mean(net), 2), "avgNetR": round(statistics.mean(R), 3),
            "pfNet": round(pf, 2), "winRate": round(100.0 * wins / n, 1),
            "totalNet": round(sum(net), 1), "avgRisk": round(statistics.mean(risk), 1)}


def evaluate(mk, events, cfg, collect=False):
    tr, te, trades = [], [], []
    for ev in events:
        if cfg.get("side", "both") != "both" and ev["side"] != cfg["side"]:
            continue
        sym = ev["sym"]
        s = mk["sym"][sym]
        pip = s["pip"]
        st = sl_tp(ev, cfg, pip)
        if st is None:
            continue
        sl, tp, risk = st
        g = ev["g"]
        ds = ev["ts"] - ev["ts"] % DAY
        end_g = horizon_end(s, ds, g, cfg["exit"])
        if end_g <= g:
            continue
        H, L, C = s["H"], s["L"], s["C"]
        d = ev["dir"]
        res, ex = "TIME", C[end_g]
        for j in range(g + 1, end_g + 1):
            if d == 1:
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
        pips = d * (ex - ev["entry"]) / pip
        net = pips - COST
        r = net / risk if risk else 0.0
        rec = {"model": ev["model"], "sym": sym, "side": ev["side"], "dir": "long" if d == 1 else "short",
               "date": ev["date"], "entry_time": ftime(ev["ts"]), "entry": ev["entry"],
               "sl": sl, "tp": tp, "riskPips": round(risk, 2), "result": res,
               "pips": round(pips, 2), "netPips": round(net, 2), "R": round(r, 3),
               "prev_tag": ev["feat"]["prev_tag"], "exp_phase": ev["feat"]["exp_phase"],
               "dc_align": ev["feat"]["dc_align"], "adr_lqp_gap": ev["feat"]["adr_lqp_gap"],
               "qpos": ev["feat"]["qpos"]}
        if ev["date"] < TRAIN_END:
            tr.append(rec)
        else:
            te.append(rec)
        if collect:
            trades.append(rec)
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


def tag(txt):
    return {"fixed": "", "struct": "+", "R": "R", "tgt": "", "near": ""}.get(txt, "")


def cfg_label(cfg):
    sl = f"SL{cfg['sl_val']:g}" if cfg["sl_mode"] == "fixed" else f"SL=ext+{cfg['sl_val']:g}"
    if cfg["tp_mode"] == "R":
        tp = f"TP{cfg['tp_val']:g}R"
    elif cfg["tp_mode"] == "fixed":
        tp = f"TP{cfg['tp_val']:g}"
    elif cfg["tp_mode"] == "tgt":
        tp = "TP=qtarget"
    else:
        tp = "TP=nearestLQP"
    side = "" if cfg.get("side", "both") == "both" else f" / side:{cfg['side']}"
    flt = cfg.get("filter")
    fpart = f" / filter:{flt}" if flt else ""
    return f"{cfg['model']}{fpart}{side} / {sl} / {tp} / exit:{cfg['exit']}"


def run_sweep(mk, model, events, filters, sl_modes, tp_modes, exits):
    allres = []
    for fname in filters:
        fn = FILTERS[fname]
        fevs = [e for e in events if fn(e)]
        if not fevs:
            continue
        for slm, slv in sl_modes:
            for tpm, tpv in tp_modes:
                for ex in exits:
                    cfg = {"model": model, "filter": fname, "side": "both", "sl_mode": slm, "sl_val": slv,
                           "tp_mode": tpm, "tp_val": tpv, "exit": ex}
                    r = evaluate(mk, fevs, cfg)
                    if r["full"]["n"] == 0:
                        continue
                    r["cfg"] = cfg
                    r["label"] = cfg_label(cfg)
                    allres.append(r)
    elig = [r for r in allres if r["train"]["n"] >= 15 and r["test"]["n"] >= 8]
    if len(elig) < 5:
        elig = [r for r in allres if r["train"]["n"] >= 5 and r["test"]["n"] >= 3]
    both = [r for r in elig if r["train"]["avgNetR"] > 0 and r["test"]["avgNetR"] > 0]
    corr = pearson([r["train"]["avgNetR"] for r in elig], [r["test"]["avgNetR"] for r in elig]) if len(elig) >= 3 else 0.0
    by_train = sorted(elig, key=lambda r: -r["train"]["avgNetR"])
    by_robust = sorted(elig, key=lambda r: -min(r["train"]["avgNetR"], r["test"]["avgNetR"]))
    summ = {"grid": len(allres), "eligible": len(elig),
            "posTrain": sum(1 for r in elig if r["train"]["avgNetR"] > 0),
            "posTest": sum(1 for r in elig if r["test"]["avgNetR"] > 0),
            "posBoth": len(both), "corr": corr,
            "nEvents": len(events),
            "filterCounts": {f: sum(1 for e in events if FILTERS[f](e)) for f in filters}}
    return summ, allres, by_train, by_robust


def feature(mk, events, cfg):
    evs = [e for e in events if FILTERS[cfg["filter"]](e)]
    r = evaluate(mk, evs, cfg, collect=True)
    trades = r["trades"]
    months_net, months_R = {}, {}
    for mo in MONTHS:
        sub = [t for t in trades if t["date"].startswith(mo)]
        months_net[mo] = round(statistics.mean(t["netPips"] for t in sub), 2) if sub else None
        months_R[mo] = round(statistics.mean(t["R"] for t in sub), 3) if sub else None
    bypair_net, bypair_R = {}, {}
    for sym in SYMBOLS:
        sub = [t for t in trades if t["sym"] == sym]
        if sub:
            bypair_net[sym] = round(statistics.mean(t["netPips"] for t in sub), 2)
            bypair_R[sym] = round(statistics.mean(t["R"] for t in sub), 3)
    months_vals = [v for v in months_R.values() if v is not None]
    bestR = max(bypair_R, key=bypair_R.get) if bypair_R else None
    woR = round(statistics.mean([t["R"] for t in trades if t["sym"] != bestR]), 3) if bestR and len(bypair_R) > 1 else 0.0
    result_mix = {}
    for res in ("TP", "SL", "TIME"):
        sub = [t for t in trades if t["result"] == res]
        if sub:
            result_mix[res] = {"n": len(sub), "avgNetPips": round(statistics.mean(t["netPips"] for t in sub), 2),
                               "avgNetR": round(statistics.mean(t["R"] for t in sub), 3)}
    byside = {}
    for s in ("HIGH", "LOW"):
        sub = [t for t in trades if t["side"] == s]
        if sub:
            byside[s] = {"n": len(sub), "avgNet": round(statistics.mean(t["netPips"] for t in sub), 2),
                         "avgNetR": round(statistics.mean(t["R"] for t in sub), 3)}
    return {"label": cfg_label(cfg), "cfg": {k: v for k, v in cfg.items() if k != "pick_name"},
            "train": r["train"], "test": r["test"], "full": r["full"],
            "monthsNet": months_net, "monthsNetR": months_R,
            "monthsPositive": sum(1 for v in months_vals if v > 0), "monthsTotal": len(months_vals),
            "byPairNet": bypair_net, "byPairNetR": bypair_R,
            "positivePairsR": sum(1 for v in bypair_R.values() if v > 0), "pairsWithTrades": len(bypair_R),
            "bestPairR": bestR, "avgWithoutBestPairR": woR,
            "medianRisk": round(statistics.median(t["riskPips"] for t in trades), 1) if trades else 0.0,
            "totalNetPips": round(sum(t["netPips"] for t in trades), 1),
            "resultMix": result_mix, "bySide": byside, "trades": trades}


def pick_featured(mk, model, events, by_robust, pos_both):
    first = None
    for r in by_robust:
        if r["train"]["avgNetR"] <= 0 or r["test"]["avgNetR"] <= 0:
            break
        feat = feature(mk, events, r["cfg"])
        if first is None:
            first = feat
        if (feat["positivePairsR"] >= 6 and feat["monthsPositive"] >= 4 and
                feat["avgWithoutBestPairR"] > 0 and feat["full"]["n"] >= 40):
            feat["breadthQualified"] = True
            feat["robustExists"] = True
            return feat
    if first is not None:
        first["breadthQualified"] = False
        first["robustExists"] = pos_both > 0
        return first
    if by_robust:
        feat = feature(mk, events, by_robust[0]["cfg"])
        feat["breadthQualified"] = False
        feat["robustExists"] = False
        return feat
    return None


def slim(r):
    return {"label": r["label"], "cfg": r["cfg"], "train": r["train"], "test": r["test"], "full": r["full"]}


# ------------------------------------------------------------------ picks (Gemini half)
def parse_picks(path):
    if not path or not Path(path).exists():
        return []
    raw = json.loads(Path(path).read_text())
    picks = []
    for p in raw:
        try:
            sl_mode, sl_val = p["sl_mode"], float(p["sl_val"])
            tp_mode, tp_val = p["tp_mode"], float(p.get("tp_val", 0.0))
            cfg = {"model": p["model"], "filter": p["filter"], "side": p.get("side", "both"),
                   "sl_mode": sl_mode, "sl_val": sl_val, "tp_mode": tp_mode, "tp_val": tp_val,
                   "exit": p["exit"], "pick_name": p.get("name", p["model"])}
            picks.append(cfg)
        except Exception as e:  # noqa: BLE001
            print(f"[pick skipped: {p} -> {e}]")
    return picks


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", action="store_true", help="only build events and print counts")
    ap.add_argument("--picks", default=str(OUT / "gemini_picks_quarters.json"), help="JSON with Gemini pick configs")
    ap.add_argument("--quick", action="store_true", help="smaller grid for a fast smoke run")
    args = ap.parse_args()

    mk = load_market()
    EVAL_FROM, EVAL_TO = mk["ev_from"], mk["ev_to"]
    events = build_all_events(mk)
    if args.count:
        print(f"window {fdate(EVAL_FROM)} .. {fdate(EVAL_TO)}")
        for m, evs in events.items():
            print(f"{m:8s} events={len(evs)}  by_side=" +
                  str({s: sum(1 for e in evs if e['side'] == s) for s in ('HIGH', 'LOW')}) +
                  "  by_phase=" + str({p: sum(1 for e in evs if e['feat']['exp_phase'] == p) for p in ('Day 1', 'Day 2', 'Day 3', None)}))
        return 0

    sl_a, tp_a, sl_q, tp_q = SL_GRID_A, TP_GRID_A, SL_GRID_Q, TP_GRID_Q
    if args.quick:
        sl_a, tp_a = SL_GRID_A[:3], [("fixed", 100.0), ("R", 1.0), ("near", 0.0)]
        sl_q, tp_q = SL_GRID_Q[:2] + [("struct", 5.0)], [("fixed", 100.0), ("R", 1.0), ("tgt", 0.0)]

    all_models = ["C3_adr", "Q_OVR", "Q_HES", "Q_HALF", "Q_3DAY", "Q_FAIL", "Q_CONT", "Q_WAVE"]
    cache = {}
    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "window": [fdate(EVAL_FROM), fdate(EVAL_TO)], "trainEnd": TRAIN_END, "costPips": COST,
               "families": {}, "featured": {}, "geminiPicks": [], "eventCounts": {m: len(ev) for m, ev in events.items()}}
    for model in all_models:
        evs = events[model]
        if model == "C3_adr":
            summ, allres, by_train, by_robust = run_sweep(mk, model, evs, FILTER_SETS[model], sl_a, tp_a, EXITS_A)
        else:
            summ, allres, by_train, by_robust = run_sweep(mk, model, evs, FILTER_SETS[model], sl_q, tp_q, exits_for(model))
        feat = pick_featured(mk, model, evs, by_robust, summ["posBoth"])
        cache[model] = {"summary": summ, "all": allres, "byTrain": by_train, "byRobust": by_robust, "featured": feat, "events": evs}
        summary["families"][model] = {**summ, "featuredQualified": bool(feat and feat["breadthQualified"]),
                                      "featuredLabel": feat["label"] if feat else None,
                                      "topRobust": [slim(r) for r in by_robust[:10]],
                                      "topTrain": [slim(r) for r in by_train[:8]]}
        if feat:
            summary["featured"][model] = {k: v for k, v in feat.items() if k != "trades"}

    # ---- baselines: classic C3 (all filters) at the desk settings for continuity
    c3_events = events["C3_adr"]
    baselines = []
    for slm, slv, tpm, tpv, ex in [("fixed", 27.0, "fixed", 50.0, "day"), ("fixed", 27.0, "fixed", 100.0, "day"),
                                   ("fixed", 40.0, "fixed", 100.0, "day"), ("fixed", 40.0, "fixed", 150.0, "day"),
                                   ("fixed", 40.0, "fixed", 100.0, "3d")]:
        cfg = {"model": "C3_adr", "filter": "all", "side": "both", "sl_mode": slm, "sl_val": slv,
               "tp_mode": tpm, "tp_val": tpv, "exit": ex}
        r = evaluate(mk, c3_events, cfg)
        baselines.append({"label": cfg_label(cfg), "train": r["train"], "test": r["test"], "full": r["full"]})
    summary["c3Baselines"] = baselines

    # ---- Gemini picks
    picks = parse_picks(args.picks)
    gp = []
    for cfg in picks:
        model = cfg["model"]
        if model not in events:
            print(f"[pick skipped: unknown model {model}]")
            continue
        feat = feature(mk, events[model], cfg)
        feat["pick_name"] = cfg.get("pick_name")
        feat["robustExists"] = feat["train"]["avgNetR"] > 0 and feat["test"]["avgNetR"] > 0
        feat["breadthQualified"] = bool(feat["robustExists"] and feat["positivePairsR"] >= 6 and
                                         feat["monthsPositive"] >= 4 and feat["avgWithoutBestPairR"] > 0 and
                                         feat["full"]["n"] >= 40)
        gp.append(feat)
        st = {k: v for k, v in feat.items() if k != "trades"}
        summary["geminiPicks"].append(st)
    summary["geminiPicksQualified"] = bool(gp) and all(f["breadthQualified"] if "breadthQualified" in f else False for f in gp)

    # ---- feature tables (train-only for the Gemini brief; all for the report)
    def c3_breakdown(evs, pred):
        out = {}
        for name in ("Day 1", "Day 2", "Day 3"):
            sub = [e for e in evs if e["feat"]["exp_phase"] == name and pred(e)]
            out[name] = len(sub)
        return out

    features_out = {}
    for model, evs in events.items():
        features_out[model] = {
            "n": len(evs),
            "train": sum(1 for e in evs if e["date"] < TRAIN_END),
            "byPhase": {p: sum(1 for e in evs if e["feat"]["exp_phase"] == p) for p in ("Day 1", "Day 2", "Day 3", None)},
            "byPrevTag": {p: sum(1 for e in evs if e["feat"]["prev_tag"] == p) for p in ("Day 1", "Day 2", "Day 3", "Reset/Pause", None)},
            "dcAlign": sum(1 for e in evs if e["feat"]["dc_align"]),
            "adrNear": sum(1 for e in evs if e["feat"]["adr_lqp_gap"] is not None and e["feat"]["adr_lqp_gap"] <= 25.0),
            "lqpPoke": sum(1 for e in evs if e["feat"]["sig_lqp_poke"]),
            "bySide": {s: sum(1 for e in evs if e["side"] == s) for s in ("HIGH", "LOW")},
            "byPair": {sym: sum(1 for e in evs if e["sym"] == sym) for sym in SYMBOLS},
            "filterCounts": {f: sum(1 for e in evs if FILTERS[f](e)) for f in FILTER_SETS[model]},
        }
    features_out["C3_baselines"] = baselines

    # ---- report
    L = []
    L.append("# ADR + 3-Day Cycle + Quarters Theory: combined backtest (Buffy half + Gemini half)")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Data: E8 15m candles, 9 watchlist pairs, window {fdate(EVAL_FROM)} .. {fdate(EVAL_TO)} (18 weeks).")
    L.append(f"- Walk-forward: TRAIN = entries before {TRAIN_END}; TEST = entries from {TRAIN_END}. Cost 2 pips net. Worst-case fill: SL first if one candle holds both barriers. All signals and exits on 15m candles.")
    L.append("- Ranking: net R = (gross pips - 2) / stop distance in pips. Robust = train and test both positive. Breadth-qualified = also >=6/9 pairs positive in netR, >=4/5 months positive in netR, positive without the best pair, n >= 40.")
    L.append("")
    L.append("## 0. How each theory is coded")
    L.append("")
    L.append("- **ADR(14) exhaustion (C3):** ADR(14) = mean range of the last 14 completed daily candles. Band = day open +/- 1x ADR(14). A 15m candle pokes beyond the band and closes back inside -> entry at that candle close (first signal per side per day per pair).")
    L.append("- **BTMM 3-Day Cycle (causal):** daily body-close classifier: Day 1 = failed breakout / first close beyond the prior day range; Day 2 = continuation; Day 3 = exhaustion / reversal trap / inside day after a 2-day run; else Reset/Pause. Intraday trades use only what is known at the day open: `prev_tag` (yesterday's tag), `exp_phase` (expected day today: Day 1 -> Day 2, Day 2 -> Day 3, Day 3/Reset -> Day 1), `dc_align` (expected Day 3 and the trade fades the 2-day run). The older `focus_adr.py` breakdown by today's final tag had look-ahead bias; that is fixed here.")
    L.append("- **Quarters Theory grid:** 1000-pip range = 4 Large Quarters of 250 pips; Large Quarter Points (LQP) every 250 pips, anchored at zero in pip units (FX 0.0001, GBPJPY 0.01, indices/BTC 1 point = 1 pip). Overshoot / undershoot area = 25 pips beyond/below a LQP; End of Hesitation Zone = 75 pips; Half Point = 125 pips; whole numbers every 100 pips.")
    L.append("- **Quarters models:** " + "; ".join([
        "Q_OVR = 15m candle trades 0-25 pips beyond a LQP and closes back inside (failed transition); target = LQP on the other side of the Large Quarter (-/+250 pips)",
        "Q_HES = candle reaches past LQP +/- 75 pips and closes back inside the hesitation zone; target = preceding LQP",
        "Q_HALF = candle reaches past LQP +/- 125 pips and closes back toward the LQP; target = preceding LQP",
        "Q_3DAY = transition starts on a 15m close into a new Large Quarter; if the target LQP is not reached within 25 pips by the end of the 3rd trading day, enter back toward the preceding LQP at the last close of day 3",
        "Q_FAIL = first 15m close back across the starting LQP before completion; target = far LQP of the old Large Quarter",
        "Q_CONT = first 15m close into a new Large Quarter; target = next LQP; structural stop behind the LQP",
        "Q_WAVE = 75-pip zigzag; uptrend swing high below prior swing high then close below correction low (mirror for downtrend); target = 100% wave extension"]))
    L.append("- **Filters:** " + "; ".join([f"{k} = {v}" for k, v in {
        "fx_only": "FX pairs only (the Theory was written for currencies)",
        "dc_skip2": "expected phase today is not Day 2",
        "dc_day3": "expected Day 3 (yesterday was Day 2)",
        "dc_day1": "expected Day 1 (fresh cycle)",
        "dc_align": "expected Day 3 and trade fades the prior 2-day run",
        "prev_day3": "yesterday's tagged phase was Day 3",
        "adr_near": "event LQP / band within 25 pips of today's day open +/- ADR(14) band",
        "adr_range": "day range so far >= 1x ADR(14)",
        "lqp_poke": "signal candle extreme is in the 25-pip overshoot zone of a LQP",
        "dc_skip2_adrnear": "dc_skip2 + adr_near",
        "dc_align_adrnear": "dc_align + adr_near"}.items()]))
    L.append("- **Parameters:** SL fixed 27/40/50/60 or structural extreme +3/+5/+10; TP fixed 50/75/100/150, 1R/2R, native quarter target (`qtarget`) or nearest LQP (`nearestLQP`); exits: day (last 15m close of signal UTC day), 24h, 3d (last 15m close of the 3rd trading day counting the signal day).")
    L.append("")

    # Section 1: C3 baselines
    L.append("## 1. Classic C3 ADR rejection (all filters, day models)")
    L.append("")
    L.append("| Setting | Train n / netR / net pips / PF | Test n / netR / net pips / PF | Full n / netR / net pips / PF |")
    L.append("| --- | --- | --- | --- |")
    for b in baselines:
        tr, te, fu = b["train"], b["test"], b["full"]
        L.append(f"| {b['label']} | {tr['n']} / {tr['avgNetR']:+.3f} / {tr['avgNet']:+.2f} / {tr['pfNet']:.2f} | {te['n']} / {te['avgNetR']:+.3f} / {te['avgNet']:+.2f} / {te['pfNet']:.2f} | {fu['n']} / {fu['avgNetR']:+.3f} / {fu['avgNet']:+.2f} / {fu['pfNet']:.2f} |")
    L.append("")
    L.append("C3 events: " + json.dumps(features_out["C3_adr"]["filterCounts"]))
    L.append("")

    # Section 2: Family A and Q
    sec = 2
    L.append(f"## {sec}. Family A: ADR x 3DC x Quarters (C3_adr)")
    L.append("")
    def model_block(model, topn):
        fam = cache[model]
        summ = fam["summary"]
        feat = fam["featured"]
        L.append(f"### {model}: events={summ['nEvents']}, settings={summ['grid']}, eligible={summ['eligible']}, positive train={summ['posTrain']}, test={summ['posTest']}, both={summ['posBoth']}, corr={summ['corr']}")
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
            if shown >= topn:
                break
        if shown == 0:
            L.append("| (no robust setting: none positive in both halves) | | | | | | | | | | | | |")
        L.append("")
        if feat:
            state = "breadth-qualified" if feat["breadthQualified"] else ("best robust (both halves positive), not breadth-qualified" if feat.get("robustExists") else "NO robust setting exists; best row by weaker half shown for information only")
            L.append(f"**Featured ({state}):** `{feat['label']}`")
            L.append("")
            tr, te, fu = feat["train"], feat["test"], feat["full"]
            L.append(f"- Train: n={tr['n']}, netR {tr['avgNetR']:+.3f}, net pips {tr['avgNet']:+.2f}, PF {tr['pfNet']:.2f}, win {tr['winRate']:.1f}%")
            L.append(f"- Test: n={te['n']}, netR {te['avgNetR']:+.3f}, net pips {te['avgNet']:+.2f}, PF {te['pfNet']:.2f}, win {te['winRate']:.1f}%")
            L.append(f"- Full: n={fu['n']}, netR {fu['avgNetR']:+.3f}, net pips {fu['avgNet']:+.2f}, PF {fu['pfNet']:.2f}, win {fu['winRate']:.1f}%, avg risk {fu['avgRisk']:.0f} pips (median {feat['medianRisk']:.0f}), total net {feat['totalNetPips']:+.1f} pips")
            L.append(f"- Months positive (netR): {feat['monthsPositive']}/{feat['monthsTotal']} -> " + ", ".join(f"{k}: {v:+.3f}" for k, v in feat["monthsNetR"].items() if v is not None))
            L.append(f"- Pairs positive (netR): {feat['positivePairsR']}/{feat['pairsWithTrades']} -> " + ", ".join(f"{k}: {v:+.2f}R" for k, v in feat["byPairNetR"].items()))
            L.append(f"- Without best pair ({feat['bestPairR']}): {feat['avgWithoutBestPairR']:+.3f}R")
            L.append("- Sides: " + "; ".join(f"{k}: n={v['n']} avg {v['avgNet']:+.2f} pips ({v['avgNetR']:+.3f}R)" for k, v in feat["bySide"].items()))
            L.append("- Result mix: " + "; ".join(f"{k}: n={v['n']} avgNet {v['avgNetPips']:+.2f} pips ({v['avgNetR']:+.3f}R)" for k, v in feat["resultMix"].items()))
            L.append("")
    model_block("C3_adr", 12)
    sec += 1
    L.append(f"## {sec}. Family Q: Quarters Theory native models (with 3DC / ADR filters)")
    L.append("")
    for model in ["Q_OVR", "Q_HES", "Q_HALF", "Q_3DAY", "Q_FAIL", "Q_CONT", "Q_WAVE"]:
        model_block(model, 6)
    sec += 1

    # Section: Gemini picks
    L.append(f"## {sec}. Family G: Gemini's own picks (from the train-half brief)")
    L.append("")
    reply_path = OUT / "gemini_picks_quarters_reply.md"
    if reply_path.exists():
        L.append("Gemini train-half reply (verbatim; test results were hidden from Gemini when it chose the picks):")
        L.append("")
        L.append("```")
        L.append(reply_path.read_text().strip())
        L.append("```")
        L.append("")
    if not gp:
        L.append("No picks file yet (`out/gemini_picks_quarters.json`). Gemini picks are run by this same engine once the brief is answered.")
    else:
        L.append("| Pick | Model | Filter | Side | SL | TP | Exit | Train n | Train netR | Test n | Test netR | Full n | Full netR | Full net pips | Full PF | Months + | Pairs + | Without best R | Breadth-qualified |")
        L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
        for f in gp:
            tr, te, fu = f["train"], f["test"], f["full"]
            c = f["cfg"]
            L.append(f"| {f.get('pick_name','')} | {c['model']} | {c['filter']} | {c.get('side','both')} | {c['sl_mode']}{c['sl_val']:g} | {c['tp_mode']}{c['tp_val']:g} | {c['exit']} | {tr['n']} | {tr['avgNetR']:+.3f} | {te['n']} | {te['avgNetR']:+.3f} | {fu['n']} | {fu['avgNetR']:+.3f} | {fu['avgNet']:+.2f} | {fu['pfNet']:.2f} | {f['monthsPositive']}/{f['monthsTotal']} | {f['positivePairsR']}/{f['pairsWithTrades']} | {f['avgWithoutBestPairR']:+.3f} | {'YES' if f['breadthQualified'] else 'no'} |")
        L.append("")
        for f in gp:
            L.append(f"- **{f.get('pick_name','')}** `{f['label']}`: months netR " + ", ".join(f"{k}: {v:+.3f}" for k, v in f["monthsNetR"].items() if v is not None) + "; pairs netR " + ", ".join(f"{k}: {v:+.2f}R" for k, v in f["byPairNetR"].items()))
        L.append("")
    rev_path = OUT / "gemini_review_quarters.md"
    if rev_path.exists():
        L.append("### Gemini final red-team review of the merged results (verbatim)")
        L.append("")
        L.append("```")
        L.append(rev_path.read_text().strip())
        L.append("```")
        L.append("")
    sec += 1

    # comparison table
    L.append(f"## {sec}. All models at a glance (featured settings)")
    L.append("")
    L.append("| Model | Setting | Train n / netR | Test n / netR | Full n / netR / net pips / PF | Months + | Pairs + | Without best R | Qualified |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for model in all_models:
        feat = cache[model]["featured"]
        if not feat:
            continue
        tr, te, fu = feat["train"], feat["test"], feat["full"]
        L.append(f"| {model} | {feat['label']} | {tr['n']} / {tr['avgNetR']:+.3f} | {te['n']} / {te['avgNetR']:+.3f} | {fu['n']} / {fu['avgNetR']:+.3f} / {fu['avgNet']:+.2f} / {fu['pfNet']:.2f} | {feat['monthsPositive']}/{feat['monthsTotal']} | {feat['positivePairsR']}/{feat['pairsWithTrades']} | {feat['avgWithoutBestPairR']:+.3f} | {'YES' if feat['breadthQualified'] else 'no'} |")
    for f in gp:
        tr, te, fu = f["train"], f["test"], f["full"]
        L.append(f"| Gemini pick {f.get('pick_name','')} | {f['label']} | {tr['n']} / {tr['avgNetR']:+.3f} | {te['n']} / {te['avgNetR']:+.3f} | {fu['n']} / {fu['avgNetR']:+.3f} / {fu['avgNet']:+.2f} / {fu['pfNet']:.2f} | {f['monthsPositive']}/{f['monthsTotal']} | {f['positivePairsR']}/{f['pairsWithTrades']} | {f['avgWithoutBestPairR']:+.3f} | {'YES' if f['breadthQualified'] else 'no'} |")
    L.append("")
    L.append(f"## {sec + 1}. Notes and limits")
    L.append("")
    L.append("- Rule approximations: the Quarters Theory text is written for discretionary FX trading and mentions whole numbers, hesitation zones, half points and waves without exact entry/exit mechanics. The coded models are one mechanical reading; other readings are possible.")
    L.append("- Parameter search over many settings on 18 weeks: even robust rows can be luck. Breadth checks (pairs, months, without best pair) are shown to judge this. Treat the featured rows as forward-test candidates only.")
    L.append("- All models keep the first signal per pair, side and UTC day (one signal per side per day per pair). Signals across pairs can overlap in time; no portfolio cap is applied.")
    L.append("- Q_WAVE is a simplified Trend Wave Failure / Reversal-Trigger Wave (75-pip zigzag, 100% extension target). The 61.8% correction warning, 161.8%/200% extensions, Conclusive/Consecutive wave counts and the combination rules on pages 129-146 are not coded (pages not provided).")
    L.append("- Intraday entries use the causal 3DC state (yesterday's completed tag and the expected phase today), not today's final tag.")
    L.append("- Costs beyond 2 pips (slippage, spread widening, gaps, swap) are not modeled. Fixed stops on index/BTC CFDs are sensitive to real spread. Net R assumes equal money risk per trade across pairs.")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / "quarters_adr_3dc_report.md").write_text("\n".join(L))
    (OUT / "quarters_adr_3dc_summary.json").write_text(json.dumps(summary, indent=2))
    (OUT / "quarters_adr_3dc_features.json").write_text(json.dumps(features_out, indent=2))

    # featured trades CSV
    fcols = ["group", "model", "setting", "sym", "side", "dir", "date", "entry_time", "entry", "sl", "tp", "riskPips",
             "result", "pips", "netPips", "R", "prev_tag", "exp_phase", "dc_align", "adr_lqp_gap", "qpos"]
    with (OUT / "quarters_adr_3dc_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=fcols, extrasaction="ignore")
        wr.writeheader()
        for model in all_models:
            feat = cache[model]["featured"]
            if not feat:
                continue
            for t in feat["trades"]:
                row = dict(t)
                row["group"] = "Buffy"
                row["setting"] = feat["label"]
                wr.writerow(row)
        for feat in gp:
            for t in feat["trades"]:
                row = dict(t)
                row["group"] = "Gemini"
                row["setting"] = feat["label"]
                wr.writerow(row)

    # Gemini train-half brief (file)
    B = []
    B.append("# Brief for Gemini: ADR + 3-Day Cycle + Quarters Theory (TRAIN HALF ONLY)")
    B.append("")
    B.append(f"Window {fdate(EVAL_FROM)} .. {fdate(EVAL_TO)} (18 weeks, E8 15m, 9 pairs). TRAIN = entries before {TRAIN_END}; TEST = entries from {TRAIN_END} (test results are NOT shown to you; you design from train numbers only). Cost 2 pips, worst-case fill (SL first). Rank by net R = net pips / stop pips.")
    B.append("")
    B.append("## Mechanical definitions (my coding of the three sources)")
    B.append("- ADR exhaustion C3: day open +/- 1x ADR(14) band; 15m candle pokes beyond band and closes back inside -> entry at close (first per side per day per pair).")
    B.append("- BTMM 3DC (causal): prev_tag = yesterday's completed tag (Day 1 failed breakout/initiation, Day 2 continuation, Day 3 exhaustion/trap, Reset/Pause); exp_phase = expected phase today (Day 1 -> Day 2, Day 2 -> Day 3, Day 3/Reset -> Day 1); dc_align = expected Day 3 and signal fades the prior 2-day run; dc_skip2 = skip expected Day 2 days.")
    B.append("- Quarters grid (pips): 250-pip Large Quarter Points (LQP), overshoot/undershoot 25 pips, End of Hesitation 75 pips, Half Point 125 pips, whole numbers every 100 pips.")
    B.append("- Models: " + "; ".join([
        "C3_adr = ADR rejection (above)",
        "Q_OVR = 15m candle trades 0-25 pips beyond a LQP and closes back inside; target LQP on other side of the Large Quarter (-/+250 pips)",
        "Q_HES = candle reaches past LQP+/-75 pips and closes back inside hesitation zone; target preceding LQP",
        "Q_HALF = candle reaches past LQP+/-125 pips and closes back toward LQP; target preceding LQP",
        "Q_3DAY = transition starts on 15m close into new Large Quarter; if target LQP not reached within 25 pips by end of 3rd trading day -> enter back toward preceding LQP at last close of day 3",
        "Q_FAIL = first 15m close back across starting LQP before completion; target far LQP of old Large Quarter",
        "Q_CONT = first 15m close into new Large Quarter; target next LQP; stop behind LQP",
        "Q_WAVE = 75-pip zigzag; trend wave failure (new swing high below prior high with higher low) then close below correction low; target 100% wave extension"]))
    B.append("- Filters: all, fx_only, dc_skip2, dc_day3, dc_day1, dc_align, prev_day3, adr_near (event LQP/band within 25 pips of ADR band), adr_range (day range so far >= ADR), lqp_poke (signal candle extreme in 25-pip overshoot zone of a LQP), dc_skip2_adrnear, dc_align_adrnear.")
    B.append("- Parameter menu: SL = fixed27 | fixed40 | fixed50 | fixed60 | struct3 | struct5 | struct10 (struct = beyond the event extreme + 3/5/10 pips); TP = fixed50 | fixed75 | fixed100 | fixed150 | R1 | R2 | tgt (native quarter target) | near (nearest LQP in trade direction); exit = day | 24h | 3d; side = both | HIGH (sells) | LOW (buys).")
    B.append("")
    B.append("## Event counts by model (all / train) and filter counts")
    for model in all_models:
        fo = features_out[model]
        B.append(f"- {model}: events={fo['n']} train={fo['train']} side={fo['bySide']} phase={fo['byPhase']} dcAlign={fo['dcAlign']} adrNear={fo['adrNear']} lqpPoke={fo['lqpPoke']} filters={fo['filterCounts']}")
    B.append("")
    B.append("## My TRAIN-HALF findings (Buffy's half, ranked by TRAIN net R, n_train >= 15)")
    for model in all_models:
        fam = cache[model]
        B.append(f"### {model} (events train~{features_out[model]['train']})")
        rows = [r for r in fam["byTrain"] if r["train"]["n"] >= 15][:6]
        if not rows:
            B.append("- no eligible settings")
        for r in rows:
            tr = r["train"]
            B.append(f"- {r['label']}: TRAIN n={tr['n']} avgNetR={tr['avgNetR']:+.3f} avgNet={tr['avgNet']:+.2f} PF={tr['pfNet']:.2f} win={tr['winRate']:.1f}% risk={tr['avgRisk']:.0f}")
    B.append("")
    B.append("## What I need from you (your half of the work)")
    B.append("1) Your own findings from the TRAIN numbers: which model(s), filters, sides and settings you trust, and why. Name any logic or look-ahead risk you see in my coding.")
    B.append("2) Choose 2 to 4 of your own picks (you may pick any model from the list, any filter, side, SL, TP and exit from the menu above). Give each as one exact line:")
    B.append("PICK 1: name=<short name> | model=<C3_adr|Q_OVR|Q_HES|Q_HALF|Q_3DAY|Q_FAIL|Q_CONT|Q_WAVE> | filter=<filter id> | side=<both|HIGH|LOW> | sl=<fixed27|fixed40|fixed50|fixed60|struct3|struct5|struct10> | tp=<fixed50|fixed75|fixed100|fixed150|R1|R2|tgt|near> | exit=<day|24h|3d>")
    B.append("3) One sentence: what result on TEST would change your mind.")
    B.append("Keep the answer under 350 words. Your picks will be run verbatim by the same engine as Family G and shown next to my models.")
    (OUT / "quarters_adr_3dc_brief_train.md").write_text("\n".join(B))

    # console summary
    for model in all_models:
        fam = cache[model]
        s = fam["summary"]
        feat = fam["featured"]
        print(f"\n=== {model}: events={s['nEvents']} grid={s['grid']} eligible={s['eligible']} posTrain={s['posTrain']} posTest={s['posTest']} both={s['posBoth']} corr={s['corr']}")
        if feat:
            tr, te, fu = feat["train"], feat["test"], feat["full"]
            print(f"FEATURED ({'QUALIFIED' if feat['breadthQualified'] else 'not breadth-qualified'}): {feat['label']}")
            print(f"  TR n={tr['n']} R={tr['avgNetR']:+.3f} pips={tr['avgNet']:+.2f} PF={tr['pfNet']:.2f} | TE n={te['n']} R={te['avgNetR']:+.3f} pips={te['avgNet']:+.2f} PF={te['pfNet']:.2f} | FULL n={fu['n']} R={fu['avgNetR']:+.3f} pips={fu['avgNet']:+.2f} PF={fu['pfNet']:.2f} | months {feat['monthsPositive']}/{feat['monthsTotal']} pairs {feat['positivePairsR']}/{feat['pairsWithTrades']} woBestR={feat['avgWithoutBestPairR']:+.3f} risk={fu['avgRisk']:.0f}")
    for b in baselines:
        tr, te, fu = b["train"], b["test"], b["full"]
        print(f"  C3 baseline {b['label']}: TR n={tr['n']} R={tr['avgNetR']:+.3f} | TE n={te['n']} R={te['avgNetR']:+.3f} | FULL n={fu['n']} R={fu['avgNetR']:+.3f} pips={fu['avgNet']:+.2f} PF={fu['pfNet']:.2f}")
    for f in gp:
        tr, te, fu = f["train"], f["test"], f["full"]
        print(f"  GEMINI PICK {f.get('pick_name','')} {f['label']}: TR n={tr['n']} R={tr['avgNetR']:+.3f} | TE n={te['n']} R={te['avgNetR']:+.3f} | FULL n={fu['n']} R={fu['avgNetR']:+.3f} pips={fu['avgNet']:+.2f} PF={fu['pfNet']:.2f} qualified={f['breadthQualified']}")
    print("\nwritten out/quarters_adr_3dc_report.md, quarters_adr_3dc_summary.json, quarters_adr_3dc_trades.csv, quarters_adr_3dc_features.json, quarters_adr_3dc_brief_train.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
