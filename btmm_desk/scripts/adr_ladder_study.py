#!/usr/bin/env python3
"""ADR ladder study (6-month E8 5m data, 9 symbols).

Question: how often does price reach the 1x, 1.5x, 2x, 2.5x and 3x ADR(14)
bands from the day open, and what happens after the first touch?

Rules (self-consistent, causal):
- Day = UTC calendar day built from the 5m candles (open = first bar open,
  high/low = day extremes, close = last bar close).
- Only "complete" days are used: bar count >= 0.6 x median bar count of the
  symbol, the day is not the still-running last day, and the first bar starts
  at 00:00 UTC. Partial Sunday FX days are therefore dropped.
- ADR(14) = mean (high - low) of the previous 14 complete days.
- Bands: day open +/- m x ADR(14), m = 0.5, 1.0, 1.5, 2.0, 2.5, 3.0.
- First touch = first 5m bar whose high >= upper band (or low <= lower band).
  A touch is only a touch: no order, no P&L, no stop loss.
- Outcome after first touch: entry = close of the touch bar, fade direction
  (upper touch = sell toward the day open, lower touch = buy toward the day
  open). MFE = max favourable move, MAE = max adverse move over the next
  30m / 1h / 2h / rest of the UTC day, in pips and in ADR units (1.0 = one
  ADR(14)). "Back to open" = price traded at or through the day open after
  the touch, by day end.
- Section 0 also compares E8 daily (D) candles from e8_watchlist.json with the
  5m-rolled UTC days.

Outputs: out/adr_ladder_study.md, out/adr_ladder_study.json,
out/adr_ladder_events.csv. Read-only: no network, no orders.
"""
import csv
import json
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "out"
DAY = 86400
MULTS = (0.5, 1.0, 1.5, 2.0, 2.5, 3.0)
HORIZONS = (("30m", 6), ("1h", 12), ("2h", 24), ("EOD", None))
FILES = {
    "DOW": "5m6m_DOW.json",
    "NSDQ": "nsdq_5m_6m.json",
    "SP": "5m6m_SP.json",
    "NIKKEI": "5m6m_NIKKEI.json",
    "DAX": "5m6m_DAX.json",
    "BTCUSD": "5m6m_BTCUSD.json",
    "GBPUSD": "5m6m_GBPUSD.json",
    "GBPJPY": "5m6m_GBPJPY.json",
    "GBPCHF": "5m6m_GBPCHF.json",
}
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
SYMBOLS = list(FILES)


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def fday(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%a")


def fmtime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%H:%M")


def session_of(ts):
    h = datetime.fromtimestamp(ts, timezone.utc).hour
    if 7 <= h < 13:
        return "London"
    if 13 <= h < 21:
        return "New York"
    return "Asia/Other"


def mean(xs):
    xs = [x for x in xs if x is not None]
    return statistics.mean(xs) if xs else None


def median(xs):
    xs = [x for x in xs if x is not None]
    return statistics.median(xs) if xs else None


def r2(x):
    return None if x is None else round(x, 2)


def r3(x):
    return None if x is None else round(x, 3)


def pct(vals, cond):
    xs = [v for v in vals if v is not None]
    if not xs:
        return None
    return r2(100.0 * mean(1.0 if cond(v) else 0.0 for v in xs))


def build_days(cs):
    """Group 5m candles into UTC days and mark complete days."""
    by = defaultdict(list)
    for c in cs:
        by[c["t"] - c["t"] % DAY].append(c)
    raw = []
    for ds in sorted(by):
        b = sorted(by[ds], key=lambda x: x["t"])
        raw.append({"t": ds, "o": b[0]["o"], "h": max(x["h"] for x in b), "l": min(x["l"] for x in b),
                    "c": b[-1]["c"], "n": len(b), "bars": b,
                    "first": b[0]["t"] % DAY, "last": (b[-1]["t"] % DAY)})
    med = statistics.median(d["n"] for d in raw)
    last_ts = cs[-1]["t"]
    for d in raw:
        d["complete"] = bool(d["n"] >= 0.6 * med and d["first"] == 0 and d["t"] + DAY - 300 <= last_ts)
    return raw, med


def touch_scan(bars, level, side):
    """First bar index touching level. side 'UP': high >= level; 'DOWN': low <= level."""
    for i, c in enumerate(bars):
        if side == "UP" and c["h"] >= level:
            return i
        if side == "DOWN" and c["l"] <= level:
            return i
    return None


def outcome(bars, i, entry, direction, pip, horizon):
    """MFE/MAE in pips for bars after the touch bar i."""
    last = len(bars) - 1
    if i >= last:
        return None
    end = last if horizon is None else min(i + horizon, last)
    seq = bars[i + 1:end + 1]
    if not seq:
        return None
    if direction == -1:  # sell (upper band): profit = entry - low, risk = high - entry
        mfe = max(entry - c["l"] for c in seq) / pip
        mae = max(c["h"] - entry for c in seq) / pip
    else:  # buy (lower band): profit = high - entry, risk = entry - low
        mfe = max(c["h"] - entry for c in seq) / pip
        mae = max(entry - c["l"] for c in seq) / pip
    return {"mfe": mfe, "mae": mae, "bars": len(seq)}


def main():
    days_meta = {}
    events = []
    daily_rows = []
    bars_cache = {}
    adr_cache = {}
    comp_cache = {}
    for sym in SYMBOLS:
        pip = PIP[sym]
        raw = json.loads((DATA / FILES[sym]).read_text())
        cs = sorted(raw["candles"], key=lambda c: c["t"])
        days, med_bars = build_days(cs)
        comp = [d for d in days if d["complete"]]
        adr = {}
        for k in range(14, len(comp)):
            adr[comp[k]["t"]] = mean(comp[j]["h"] - comp[j]["l"] for j in range(k - 14, k))
        bars_cache[sym] = {d["t"]: d["bars"] for d in comp}
        adr_cache[sym] = adr
        comp_cache[sym] = comp
        days_meta[sym] = {"file": FILES[sym], "bars": len(cs), "first": fdate(cs[0]["t"]), "last": fdate(cs[-1]["t"]),
                          "raw_days": len(days), "complete_days": len(comp), "dropped_partial": len(days) - len(comp),
                          "median_bars_per_day": med_bars, "eval_days": 0, "adr_median_pips": None,
                          "adr_first_day": fdate(comp[14]["t"]) if len(comp) > 14 else None,
                          "adr_last_day": fdate(comp[-1]["t"]) if len(comp) > 14 else None,
                          "touch_up": {}, "touch_dn": {}, "up_pct": {}, "dn_pct": {}, "either_pct": {}}
        adr_series = [adr[comp[k]["t"]] / pip for k in range(14, len(comp))]
        for k in range(14, len(comp)):
            d = comp[k]
            a14 = adr[d["t"]]
            adr_pips = a14 / pip
            bars = d["bars"]
            o = d["o"]
            day = {"sym": sym, "date": fdate(d["t"]), "ts": d["t"], "weekday": fday(d["t"]),
                   "day_open": o, "adr_pips": round(adr_pips, 2), "day_high": d["h"], "day_low": d["l"],
                   "day_close": d["c"], "up_mult_max": round((d["h"] - o) / a14, 3),
                   "dn_mult_max": round((o - d["l"]) / a14, 3)}
            for m in MULTS:
                up = o + m * a14
                dn = o - m * a14
                for side, level, col in (("UP", up, "up"), ("DOWN", dn, "dn")):
                    i = touch_scan(bars, level, side)
                    day[f"t_{col}_{m}"] = fmtime(bars[i]["t"]) if i is not None else None
                    if i is None:
                        continue
                    direction = -1 if side == "UP" else 1
                    entry = bars[i]["c"]
                    ev = {"sym": sym, "date": fdate(d["t"]), "ts": d["t"], "weekday": fday(d["t"]),
                          "mult": m, "side": side, "touch_time": fmtime(bars[i]["t"]),
                          "touch_hour": datetime.fromtimestamp(bars[i]["t"], timezone.utc).hour,
                          "session": session_of(bars[i]["t"]), "adr_pips": adr_pips,
                          "band": round(level, 6), "entry": entry, "bar_index": i,
                          "overshoot_eod_pips": round(((d["h"] - level) if side == "UP" else (level - d["l"])) / pip, 2),
                          "overshoot_eod_r": round((((d["h"] - level) if side == "UP" else (level - d["l"])) / pip) / adr_pips, 3),
                          "back_to_open_eod": None, "eod_close_inside": None}
                    for hname, hbars in HORIZONS:
                        res = outcome(bars, i, entry, direction, pip, hbars)
                        if res is None:
                            ev[f"mfe_{hname}"] = ev[f"mae_{hname}"] = None
                            ev[f"mfe_{hname}_r"] = ev[f"mae_{hname}_r"] = None
                            continue
                        ev[f"mfe_{hname}"] = round(res["mfe"], 2)
                        ev[f"mae_{hname}"] = round(res["mae"], 2)
                        ev[f"mfe_{hname}_r"] = round(res["mfe"] / adr_pips, 3)
                        ev[f"mae_{hname}_r"] = round(res["mae"] / adr_pips, 3)
                    rest = bars[i + 1:]
                    if rest:
                        if side == "UP":
                            ev["back_to_open_eod"] = bool(min(c["l"] for c in rest) <= o)
                            ev["eod_close_inside"] = bool(d["c"] < level)
                        else:
                            ev["back_to_open_eod"] = bool(max(c["h"] for c in rest) >= o)
                            ev["eod_close_inside"] = bool(d["c"] > level)
                        if i == len(bars) - 1:
                            ev["back_to_open_eod"] = False
                    events.append(ev)
            daily_rows.append(day)
        meta = days_meta[sym]
        meta["eval_days"] = len(comp) - 14
        meta["adr_median_pips"] = r2(median(adr_series))
        ev_sym = [e for e in events if e["sym"] == sym]
        n = meta["eval_days"]
        for m in MULTS:
            up = sum(1 for e in ev_sym if e["mult"] == m and e["side"] == "UP")
            dn = sum(1 for e in ev_sym if e["mult"] == m and e["side"] == "DOWN")
            days_either = sum(1 for d in daily_rows if d["sym"] == sym and
                              (d.get(f"t_up_{m}") is not None or d.get(f"t_dn_{m}") is not None))
            meta["touch_up"][str(m)] = up
            meta["touch_dn"][str(m)] = dn
            meta["up_pct"][str(m)] = r2(100.0 * up / n) if n else None
            meta["dn_pct"][str(m)] = r2(100.0 * dn / n) if n else None
            meta["either_pct"][str(m)] = r2(100.0 * days_either / n) if n else None
        print(f"{sym:7s} eval_days={meta['eval_days']:3d}  ADR_med={meta['adr_median_pips']}  "
              f"up% 1x/2x/3x={meta['up_pct']['1.0']}/{meta['up_pct']['2.0']}/{meta['up_pct']['3.0']}  "
              f"dn% 1x/2x/3x={meta['dn_pct']['1.0']}/{meta['dn_pct']['2.0']}/{meta['dn_pct']['3.0']}")

    events.sort(key=lambda e: (e["ts"], e["sym"], e["mult"], e["side"]))
    daily_rows.sort(key=lambda d: (d["ts"], d["sym"]))
    tot_days = sum(days_meta[s]["eval_days"] for s in SYMBOLS)

    # ---------------- section 0: E8 daily candles vs 5m-rolled days
    wl_path = DATA / "e8_watchlist.json"
    data_check = None
    if wl_path.exists():
        wl = json.loads(wl_path.read_text())
        dc_rows = []
        old_up = old_dn = old_days = 0
        for sym in SYMBOLS:
            pip = PIP[sym]
            if sym not in wl.get("symbols", {}):
                continue
            ddays = sorted(wl["symbols"][sym]["D"], key=lambda d: d["t"])
            dmap = {d["t"]: d for d in ddays}
            dadr = {}
            for k in range(14, len(ddays)):
                dadr[ddays[k]["t"]] = mean(ddays[j]["h"] - ddays[j]["l"] for j in range(k - 14, k))
            comp = comp_cache[sym]
            adr = adr_cache[sym]
            bars = bars_cache[sym]
            both = [d["t"] for d in comp if d["t"] in dmap]
            in_eval = [d for d in comp if d["t"] in adr and d["t"] in dmap and d["t"] in dadr]
            exact = 0
            for t in both:
                bh = max(c["h"] for c in bars[t])
                bl = min(c["l"] for c in bars[t])
                if abs(bh - dmap[t]["h"]) < 1e-9 and abs(bl - dmap[t]["l"]) < 1e-9:
                    exact += 1
            dr = [(dmap[t]["h"] - dmap[t]["l"]) / pip for t in both]
            mr = [(max(c["h"] for c in bars[t]) - min(c["l"] for c in bars[t])) / pip for t in both]
            da = [dadr[d["t"]] / pip for d in in_eval]
            ma = [adr[d["t"]] / pip for d in in_eval]
            # old definition: 3 x D-candle ADR(14) bands on the same 5m day open
            for d in in_eval:
                t = d["t"]
                o = d["o"]
                a = dadr[t]
                b = bars[t]
                old_days += 1
                if any(c["h"] >= o + 3 * a for c in b):
                    old_up += 1
                if any(c["l"] <= o - 3 * a for c in b):
                    old_dn += 1
            dc_rows.append({"sym": sym, "compared_days": len(both), "exact_hl_match_pct": r2(100.0 * exact / len(both)) if both else None,
                            "d_range_median_pips": r2(median(dr)), "m5_range_median_pips": r2(median(mr)),
                            "d_adr14_median_pips": r2(median(da)), "m5_adr14_median_pips": r2(median(ma)),
                            "adr_ratio": r3(median(da) / median(ma)) if ma and median(ma) else None,
                            "d_adr_lt_80pct_pct": r2(100.0 * mean(1.0 if a < 0.8 * m else 0.0 for a, m in zip(da, ma))) if ma else None,
                            "implied_old_mult": r3(3.0 * median(da) / median(ma)) if ma and median(ma) else None,
                            "old3x_touch_up_days": sum(1 for d in in_eval if any(c["h"] >= d["o"] + 3 * dadr[d["t"]] for c in bars[d["t"]])),
                            "old3x_touch_down_days": sum(1 for d in in_eval if any(c["l"] <= d["o"] - 3 * dadr[d["t"]] for c in bars[d["t"]]))})
        data_check = {"rows": dc_rows, "old_total_days": old_days, "old_up_touch_days": old_up, "old_down_touch_days": old_dn}

    # ---------------- aggregations
    def band_summary(m):
        ev = [e for e in events if e["mult"] == m]
        out = {"mult": m, "touches": len(ev), "up": sum(1 for e in ev if e["side"] == "UP"),
               "down": sum(1 for e in ev if e["side"] == "DOWN"), "sides": {}}
        for side in ("UP", "DOWN"):
            es = [e for e in ev if e["side"] == side]
            d = {"n": len(es)}
            for hname, _ in HORIZONS:
                d[f"mfe_{hname}_pips_mean"] = r2(mean(e[f"mfe_{hname}"] for e in es))
                d[f"mae_{hname}_pips_mean"] = r2(mean(e[f"mae_{hname}"] for e in es))
                d[f"mfe_{hname}_r_mean"] = r3(mean(e[f"mfe_{hname}_r"] for e in es))
                d[f"mfe_{hname}_r_median"] = r3(median(e[f"mfe_{hname}_r"] for e in es))
                d[f"mae_{hname}_r_mean"] = r3(mean(e[f"mae_{hname}_r"] for e in es))
                d[f"mae_{hname}_r_median"] = r3(median(e[f"mae_{hname}_r"] for e in es))
            d["n_outcome"] = len([e for e in es if e["mfe_2h"] is not None])
            d["back_to_open_eod"] = pct([e["back_to_open_eod"] for e in es], lambda v: v)
            d["eod_close_inside_pct"] = pct([e["eod_close_inside"] for e in es], lambda v: v)
            d["mfe_2h_ge_0_25r_pct"] = pct([e["mfe_2h_r"] for e in es], lambda v: v is not None and v >= 0.25)
            d["mfe_2h_ge_0_5r_pct"] = pct([e["mfe_2h_r"] for e in es], lambda v: v is not None and v >= 0.5)
            d["overshoot_eod_r_mean"] = r3(mean(e["overshoot_eod_r"] for e in es))
            d["overshoot_eod_r_median"] = r3(median(e["overshoot_eod_r"] for e in es))
            d["overshoot_ge_5pips_pct"] = pct([e["overshoot_eod_pips"] for e in es], lambda v: v >= 5)
            out["sides"][side] = d
        both = defaultdict(set)
        for e in ev:
            both[(e["sym"], e["date"])].add(e["side"])
        out["both_sides_same_day"] = sum(1 for v in both.values() if len(v) == 2)
        return out

    band_stats = {str(m): band_summary(m) for m in MULTS}

    cascade = {}
    for side, key in (("UP", "up_mult_max"), ("DOWN", "dn_mult_max")):
        c = {}
        for a, b in ((1.0, 1.5), (1.0, 2.0), (2.0, 2.5), (2.0, 3.0), (1.5, 2.0)):
            reached_a = [d for d in daily_rows if d[key] >= a]
            reached_b = [d for d in reached_a if d[key] >= b]
            c[f"P({b}x|{a}x)"] = {"n_a": len(reached_a), "n_both": len(reached_b),
                                   "pct": r2(100.0 * len(reached_b) / len(reached_a)) if reached_a else None}
        cascade[side] = c

    def pair_rows(ev):
        rows = []
        for sym in SYMBOLS:
            es = [e for e in ev if e["sym"] == sym]
            row = {"sym": sym, "n": len(es), "n_up": sum(1 for e in es if e["side"] == "UP"),
                   "n_down": sum(1 for e in es if e["side"] == "DOWN")}
            for side in ("UP", "DOWN"):
                xs = [e for e in es if e["side"] == side]
                row[f"{side}_mfe_2h_pips"] = r2(mean(e["mfe_2h"] for e in xs))
                row[f"{side}_mae_2h_pips"] = r2(mean(e["mae_2h"] for e in xs))
                row[f"{side}_back_open_pct"] = pct([e["back_to_open_eod"] for e in xs], lambda v: v)
                row[f"{side}_overshoot_pips"] = r2(mean(e["overshoot_eod_pips"] for e in xs))
            rows.append(row)
        return rows

    e3 = [e for e in events if e["mult"] == 3.0]
    e2 = [e for e in events if e["mult"] == 2.0]
    by_pair3, by_pair2 = pair_rows(e3), pair_rows(e2)

    by_session3 = {}
    for sess in ("Asia/Other", "London", "New York"):
        es = [e for e in e3 if e["session"] == sess]
        d = {"n": len(es), "up": sum(1 for e in es if e["side"] == "UP"), "down": sum(1 for e in es if e["side"] == "DOWN")}
        for side in ("UP", "DOWN"):
            xs = [e for e in es if e["side"] == side]
            d[f"{side}_mfe_2h_r_mean"] = r3(mean(e["mfe_2h_r"] for e in xs))
            d[f"{side}_mae_2h_r_mean"] = r3(mean(e["mae_2h_r"] for e in xs))
            d[f"{side}_back_open_pct"] = pct([e["back_to_open_eod"] for e in xs], lambda v: v)
        by_session3[sess] = d

    by_hour3 = {str(h): {"n": sum(1 for e in e3 if e["touch_hour"] == h),
                         "up": sum(1 for e in e3 if e["touch_hour"] == h and e["side"] == "UP"),
                         "down": sum(1 for e in e3 if e["touch_hour"] == h and e["side"] == "DOWN")}
                for h in range(24)}
    by_weekday3 = {}
    for wd in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"):
        es = [e for e in e3 if e["weekday"] == wd]
        by_weekday3[wd] = {"n": len(es), "up": sum(1 for e in es if e["side"] == "UP"),
                           "down": sum(1 for e in es if e["side"] == "DOWN")}

    ev_list3 = [{"date": e["date"], "sym": e["sym"], "side": e["side"], "touch_time": e["touch_time"],
                 "session": e["session"], "adr_pips": r2(e["adr_pips"]),
                 "mfe_1h_r": e["mfe_1h_r"], "mae_1h_r": e["mae_1h_r"], "mfe_2h_r": e["mfe_2h_r"], "mae_2h_r": e["mae_2h_r"],
                 "mfe_EOD_r": e["mfe_EOD_r"], "mae_EOD_r": e["mae_EOD_r"],
                 "back_to_open_eod": e["back_to_open_eod"], "overshoot_eod_r": e["overshoot_eod_r"]}
                for e in e3]

    summary = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "data": "E8 5m candles, 6 months, 9 symbols; UTC day built from the same 5m series",
        "rules": {"day": "UTC day, complete days only (bar count >= 60% of median, first bar 00:00 UTC, not the running last day)",
                  "adr": "ADR(14) = mean high-low of the previous 14 complete days",
                  "band": "day open +/- m x ADR(14)",
                  "touch": "first 5m bar with high >= upper band or low <= lower band",
                  "entry": "close of the touch bar; fade direction (upper touch = sell, lower touch = buy)",
                  "mfe_mae": "MFE/MAE after the touch bar over 30m, 1h, 2h, rest of UTC day, in pips and ADR units (1.0 = ADR(14)). No costs, no stops.",
                  "back_to_open": "price traded at/through the day open after the touch, by day end"},
        "symbols": days_meta,
        "dataCheckE8DailyVs5m": data_check,
        "bands": band_stats,
        "cascade": cascade,
        "three_x": {"n": len(e3), "up": sum(1 for e in e3 if e["side"] == "UP"), "down": sum(1 for e in e3 if e["side"] == "DOWN"),
                     "by_pair": by_pair3, "by_session": by_session3, "by_hour_utc": by_hour3, "by_weekday": by_weekday3,
                     "events": ev_list3},
        "two_x": {"n": len(e2), "by_pair": by_pair2},
        "caveats": [
            "E8 daily (D) candles from e8_watchlist.json disagree with UTC-day OHLC built from the 5m feed on many days (see section 0). A countBack=190 D pull on 2026-12-22 for GBPUSD/DOW/NSDQ matched only 55-58 of 135 days and showed a median daily range about half of the 5m-rolled range. This study uses the 5m series only, so numbers differ from earlier 15m + D-candle tests (C2 n=29).",
            "Partial Sunday FX days are dropped from ADR(14) here; E8 daily lists include short Sunday candles, which lowers a D-candle ADR(14) further.",
            "Pooled pip averages mix symbols with very different pip values (ADR median ranges from 51 pips GBPCHF to 2,243 points BTCUSD). Pooled results are therefore shown in ADR units; pips are shown per pair.",
            "No costs, no stops, no trade simulation: this is touch frequency and excursion measurement only.",
            "Excursions use 5m bar highs/lows from the touch bar close onward; MFE and MAE can both be large (no path order).",
        ],
    }
    (OUT / "adr_ladder_study.json").write_text(json.dumps(summary, indent=1) + "\n")

    ev_cols = ["sym", "date", "weekday", "mult", "side", "session", "touch_time", "touch_hour", "adr_pips", "band", "entry",
               "overshoot_eod_pips", "overshoot_eod_r", "day_high_mult", "day_low_mult", "back_to_open_eod", "eod_close_inside"]
    for hname, _ in HORIZONS:
        ev_cols += [f"mfe_{hname}", f"mae_{hname}", f"mfe_{hname}_r", f"mae_{hname}_r"]
    with (OUT / "adr_ladder_events.csv").open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=ev_cols, extrasaction="ignore")
        w.writeheader()
        for e in events:
            if e["mult"] >= 2.0:
                w.writerow(e)

    # ---------------- markdown report
    L = []
    A = L.append
    A("# ADR ladder study: 1x to 3x ADR(14) band touches and what follows")
    A("")
    A(f"Generated {summary['generated']}. Data: E8 5-minute candles, 6 months "
      f"({days_meta['GBPUSD']['first']} .. {days_meta['NSDQ']['last']}), 9 symbols. Read-only study. No orders, no costs, no stops.")
    A("")
    A("## Rules used")
    A("- Day = UTC day built from the same 5m series. Complete days only (bar count >= 60% of the median, first bar at 00:00 UTC, not the running last day). Partial Sunday FX days are dropped.")
    A("- ADR(14) = mean (high - low) of the previous 14 complete days. Bands = day open +/- m x ADR(14).")
    A("- First touch = first 5m bar that trades at the band. Entry for the outcome test = close of that bar, fade direction (upper band = sell, lower band = buy). MFE/MAE = best/worst move after the touch bar. \"Back to open\" = price returned to the day open after the touch, by day end. 1.0 R = one ADR(14).")
    A("- This is a measurement, not a strategy test. No trade, no stop, no target, no spread.")
    A("")
    A("## 0. Data check: E8 daily candles vs 5m-rolled UTC days")
    A("")
    if data_check:
        A("E8 daily (D) candles in `data/e8_watchlist.json` cover only part of the day on many dates for 8 of 9 symbols. The same 5m series rolled into UTC days is used for this whole study, so day open, day range and ADR(14) all agree with the touch scan.")
        A("")
        A("| Pair | Days compared | Exact high AND low match | D range median (pips) | 5m-rolled range median (pips) | D ADR(14) median | 5m ADR(14) median | Ratio D/5m | 3 x D-ADR as multiple of true ADR | Old 3x touch days UP / DOWN |")
        A("|---|---:|---:|---:|---:|---:|---:|---:|---:|---|")
        for r in data_check["rows"]:
            A(f"| {r['sym']} | {r['compared_days']} | {r['exact_hl_match_pct']}% | {r['d_range_median_pips']} | {r['m5_range_median_pips']} | {r['d_adr14_median_pips']} | {r['m5_adr14_median_pips']} | {r['adr_ratio']} | {r['implied_old_mult']}x | {r['old3x_touch_up_days']} / {r['old3x_touch_down_days']} |")
        A("")
        A(f"Old definition on the same 5m days (3 x D-candle ADR(14) bands from day open): **{data_check['old_up_touch_days']} UP-touch days and {data_check['old_down_touch_days']} DOWN-touch days** in {data_check['old_total_days']} symbol-days. "
          f"True definition (3 x 5m-rolled ADR(14)): **{len(e3)} touches** in {tot_days} symbol-days. "
          "So the earlier C2 \"3x ADR fade\" sample (n=29) was measuring roughly 1.3x-1.5x of the true ADR(14), not 3x.")
        A("")
        A("Extra check on 2026-12-22 (read-only E8 call, resolution D, countBack 190): GBPUSD 55/135 exact high+low matches (D range median 31.8 vs 64.8 pips), DOW 58/135 (267.6 vs 575.4), NSDQ 55/135 (284.4 vs 572.1). BTCUSD matches 100% (trades 24/7). The 15m feed is fine: GBPUSD 9,609 of 9,689 M15 bars match the 5m-rolled 15m bars exactly.")
    else:
        A("No e8_watchlist.json found; data check skipped.")
    A("")
    A("## Sample")
    A("")
    A("| Pair | Eval days | First ADR day | Last day | ADR(14) median (pips) | Bars/day median | Dropped partial days |")
    A("|---|---:|---|---|---:|---:|---:|")
    for sym in SYMBOLS:
        m = days_meta[sym]
        A(f"| {sym} | {m['eval_days']} | {m['adr_first_day']} | {m['adr_last_day']} | {m['adr_median_pips']} | {m['median_bars_per_day']:.0f} | {m['dropped_partial']} |")
    A(f"| **Total** | **{tot_days}** | | | | | |")
    A("")
    A("## 1. How often is each band touched? (first touch, % of evaluated days)")
    A("")
    A("| Band | Days touched UP | Days touched DOWN | Days touched either side | Touches UP | Touches DOWN | All touches | % of symbol-days |")
    A("|---|---:|---:|---:|---:|---:|---:|---:|")
    for m in MULTS:
        b = band_stats[str(m)]
        up_pct = r2(100.0 * b["up"] / tot_days)
        dn_pct = r2(100.0 * b["down"] / tot_days)
        ei = sum(1 for d in daily_rows if d.get(f"t_up_{m}") is not None or d.get(f"t_dn_{m}") is not None)
        A(f"| {m}x ADR | {up_pct}% | {dn_pct}% | {r2(100.0 * ei / tot_days)}% | {b['up']} | {b['down']} | {b['touches']} | {r2(100.0 * b['touches'] / tot_days)}% |")
    A("")
    A("## 2. Per pair: band reach rate (% of evaluated days)")
    A("")
    A("| Pair | Eval days | 3x UP days | 3x DOWN days | 3x either | 2x either | 1x UP | 1x DOWN |")
    A("|---|---:|---:|---:|---:|---:|---:|---:|")
    for sym in SYMBOLS:
        m = days_meta[sym]
        A(f"| {sym} | {m['eval_days']} | {m['touch_up']['3.0']} | {m['touch_dn']['3.0']} | {m['either_pct']['3.0']}% | {m['either_pct']['2.0']}% | {m['up_pct']['1.0']}% | {m['dn_pct']['1.0']}% |")
    A("")
    A("## 3. Cascade: if a band is reached, how often is the next one reached?")
    A("")
    A("| Side | Step | Days at first level | Days reaching next | % |")
    A("|---|---|---:|---:|---:|")
    for side in ("UP", "DOWN"):
        for k, v in cascade[side].items():
            A(f"| {side} | {k} | {v['n_a']} | {v['n_both']} | {v['pct']}% |")
    A("")
    A("## 4. What happens after the first touch? Pooled, by band, in ADR units")
    A("")
    A("Fade direction: upper touch = sell toward the day open, lower touch = buy toward the day open. Values are fractions of ADR(14): mean (median). 1.0 = full ADR move. Pips are not pooled here because symbols differ in scale.")
    A("")
    A("| Band | Side | n | MFE 1h | MAE 1h | MFE 2h | MAE 2h | MFE EOD | MAE EOD | Back to open by EOD | EOD close back inside |")
    A("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for m in MULTS:
        for side in ("UP", "DOWN"):
            d = band_stats[str(m)]["sides"][side]
            if not d["n"]:
                continue
            A(f"| {m}x | {side} | {d['n']} | {d['mfe_1h_r_mean']} ({d['mfe_1h_r_median']}) | {d['mae_1h_r_mean']} ({d['mae_1h_r_median']}) | "
              f"{d['mfe_2h_r_mean']} ({d['mfe_2h_r_median']}) | {d['mae_2h_r_mean']} ({d['mae_2h_r_median']}) | "
              f"{d['mfe_EOD_r_mean']} ({d['mfe_EOD_r_median']}) | {d['mae_EOD_r_mean']} ({d['mae_EOD_r_median']}) | "
              f"{d['back_to_open_eod']}% | {d['eod_close_inside_pct']}% |")
    A("")
    A("### 3x and 2x ADR touches: hit rates in ADR units")
    A("")
    A("| Band | Side | n | n with outcome | Overshoot beyond band by EOD (ADR units) mean (median) | Overshoot >= 5 pips | MFE 2h >= 0.25 R | MFE 2h >= 0.5 R | MFE 30m mean R | MAE 30m mean R |")
    A("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for m in (2.0, 3.0):
        for side in ("UP", "DOWN"):
            d = band_stats[str(m)]["sides"][side]
            A(f"| {m}x | {side} | {d['n']} | {d['n_outcome']} | {d['overshoot_eod_r_mean']} ({d['overshoot_eod_r_median']}) | {d['overshoot_ge_5pips_pct']}% | {d['mfe_2h_ge_0_25r_pct']}% | {d['mfe_2h_ge_0_5r_pct']}% | {d['mfe_30m_r_mean']} | {d['mae_30m_r_mean']} |")
    A("")
    A(f"Touches on both sides in the same day: 3x = {band_stats['3.0']['both_sides_same_day']} days, 2x = {band_stats['2.0']['both_sides_same_day']} days.")
    A("")
    A("## 5. All 3x ADR touches (every event)")
    A("")
    A("| Date | Pair | Side | Touch UTC | Session | ADR(14) pips | MFE 1h R | MAE 1h R | MFE 2h R | MAE 2h R | MFE EOD R | MAE EOD R | Overshoot EOD R | Back to open |")
    A("|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|")
    for e in ev_list3:
        A(f"| {e['date']} | {e['sym']} | {e['side']} | {e['touch_time']} | {e['session']} | {e['adr_pips']} | {e['mfe_1h_r']} | {e['mae_1h_r']} | {e['mfe_2h_r']} | {e['mae_2h_r']} | {e['mfe_EOD_r']} | {e['mae_EOD_r']} | {e['overshoot_eod_r']} | {e['back_to_open_eod']} |")
    A("")
    A("## 6. 3x ADR touches by pair (pips)")
    A("")
    A("| Pair | n | n UP | n DOWN | UP MFE 2h | UP MAE 2h | UP back to open | UP overshoot | DOWN MFE 2h | DOWN MAE 2h | DOWN back to open | DOWN overshoot |")
    A("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in by_pair3:
        A(f"| {r['sym']} | {r['n']} | {r['n_up']} | {r['n_down']} | {r['UP_mfe_2h_pips']} | {r['UP_mae_2h_pips']} | {r['UP_back_open_pct']}% | {r['UP_overshoot_pips']} | "
          f"{r['DOWN_mfe_2h_pips']} | {r['DOWN_mae_2h_pips']} | {r['DOWN_back_open_pct']}% | {r['DOWN_overshoot_pips']} |")
    A("")
    A("## 7. 3x ADR touches by session of touch (UTC) and weekday")
    A("")
    A("Sessions: Asia/Other = 21:00-07:00 UTC, London = 07:00-13:00 UTC, New York = 13:00-21:00 UTC. Moves in ADR units (mean).")
    A("")
    A("| Session | n | UP | DOWN | UP MFE 2h R | UP MAE 2h R | UP back to open | DOWN MFE 2h R | DOWN MAE 2h R | DOWN back to open |")
    A("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for sess in ("Asia/Other", "London", "New York"):
        d = by_session3[sess]
        A(f"| {sess} | {d['n']} | {d['up']} | {d['down']} | {d['UP_mfe_2h_r_mean']} | {d['UP_mae_2h_r_mean']} | {d['UP_back_open_pct']}% | {d['DOWN_mfe_2h_r_mean']} | {d['DOWN_mae_2h_r_mean']} | {d['DOWN_back_open_pct']}% |")
    A("")
    A("| Weekday | n | UP | DOWN |")
    A("|---|---:|---:|---:|")
    for wd in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"):
        d = by_weekday3[wd]
        A(f"| {wd} | {d['n']} | {d['up']} | {d['down']} |")
    A("")
    A("Hour (UTC) of 3x touch: " + ", ".join(f"{h:02d}h={by_hour3[str(h)]['n']}" for h in range(24) if by_hour3[str(h)]["n"]))
    A("")
    A("## 8. 2x ADR touches by pair (pips, for sample-size context)")
    A("")
    A("| Pair | n | n UP | n DOWN | UP MFE 2h | UP MAE 2h | UP back to open | DOWN MFE 2h | DOWN MAE 2h | DOWN back to open |")
    A("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in by_pair2:
        A(f"| {r['sym']} | {r['n']} | {r['n_up']} | {r['n_down']} | {r['UP_mfe_2h_pips']} | {r['UP_mae_2h_pips']} | {r['UP_back_open_pct']}% | {r['DOWN_mfe_2h_pips']} | {r['DOWN_mae_2h_pips']} | {r['DOWN_back_open_pct']}% |")
    A("")
    A("## 9. Caveats")
    for c in summary["caveats"]:
        A(f"- {c}")
    A("")
    A("Not financial advice. Past moves do not promise future moves.")
    (OUT / "adr_ladder_study.md").write_text("\n".join(L) + "\n")
    print("wrote out/adr_ladder_study.md/.json, out/adr_ladder_events.csv; events>=2x:", sum(1 for e in events if e["mult"] >= 2.0))
    print("touches 0.5x/1x/1.5x/2x/2.5x/3x:", [band_stats[str(m)]["touches"] for m in MULTS])
    for m in (2.0, 3.0):
        for side in ("UP", "DOWN"):
            d = band_stats[str(m)]["sides"][side]
            print(f"{m}x {side}: n={d['n']} MFE2hR={d['mfe_2h_r_mean']} MAE2hR={d['mae_2h_r_mean']} MFE_EOD_R={d['mfe_EOD_r_mean']} MAE_EOD_R={d['mae_EOD_r_mean']} back_open={d['back_to_open_eod']}% overshootR={d['overshoot_eod_r_mean']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
