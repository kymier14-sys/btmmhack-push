#!/usr/bin/env python3
"""PDF entry-pattern backtest on 15-minute candles (MMM / Steve Mauro notes).

Patterns coded from the PDF (all signals and exits use 15m candles only; daily
candles supply only day open, previous day high/low, ADR(14) and the 3DC tag):

  P1 pin_stophunt      Pin / spike candle at a new day extreme (single-leg stop hunt,
                       Half-Batman family): candle makes a new day high, upper wick is
                       >= 50% of its range and it closes below the old day high -> sell
                       at the close. Mirror at a new day low -> buy.
  P2 mw_2nd_leg        M/W 2nd leg in the Asian-range trading zone (FX only): Asian range
                       <= 50 pips; 1st leg 25-50 pips beyond the range; 2nd leg less
                       extreme 2-6 bars (30-90 min) later; candle closes back through the
                       trough/crest between the legs -> entry at close. 06:00-12:00 UTC.
  P3 33_trade          33 trade: 3DC tag Day 3 of a 3-day rise (or fall) plus 3 intraday
                       pushes to new day extremes; first opposite-colour candle in the
                       trade window -> entry at close. 07:00-17:00 UTC.
  P4 straightaway      Straightaway: with the trend (EMA50 vs EMA200 and EMA5 vs EMA13),
                       pullback to EMA13 that closes back with the trend. 07:00-12:00 UTC.
  P5 ema200_mw         Reversal on EMA200 (Hold the Mayo): pullback candle touches EMA200
                       and closes back on the same side. 07:00-20:00 UTC, one at a time,
                       max hold 24h.
  P6 cross_5_13        5/13 EMA cross with close above EMA50+EMA200 (long) or below both
                       (short). 07:00-17:00 UTC, one at a time, max hold 24h.
  P7 shark_fin         RSI(14) crosses back below 70 (short) / above 30 (long).
                       07:00-20:00 UTC, one at a time, max hold 24h.
  P8 nyc_reversal      NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new
                       day extreme candle closes back inside the old extreme -> entry at
                       close.

Contract / fixed barriers: SL and TP come from the house rule set passed on the command
line (default 27 pips SL, TP 50/100; new set 40 pips SL, TP 100/150). The PDF's own
structural stops (7-10 pips beyond the leg extreme) are not used, so both parameter sets
compare the same money management. Worst case intrabar fill: stop is taken first if one
candle holds both barriers. Day models exit at the last 15m close of the day; indicator
models exit after 24h (96 bars) if no barrier is hit. One signal per side per day.

Usage: backtest_patterns.py [sl_pips] [tp1,tp2] [output_prefix]
Outputs: out/<prefix>_trades.csv, _summary.json, _report.md, _brief.md
"""
import csv
import json
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "e8_watchlist.json"
OUT = ROOT / "out"
PREFIX = "patterns_default"

DAY = 86400
SL_PIPS = 27.0
TP_LIST = (50.0, 100.0)
EVAL_DAYS = 122
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
FX = ("GBPUSD", "GBPJPY", "GBPCHF")
SYMBOLS = list(PIP.keys())
LONNY = (420, 1200)       # 07:00-20:00 UTC
LONNY_AM = (420, 720)     # 07:00-12:00 UTC
PATTERN_WIN = (360, 720)  # 06:00-12:00 UTC: last Asian hour + London morning
TRADE_WIN = (420, 1020)   # 07:00-17:00 UTC
NYC = (780, 960)          # 13:00-16:00 UTC
ASIA_END = 420            # 07:00 UTC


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


def ema_series(vals, n):
    k = 2.0 / (n + 1)
    out, prev = [], None
    for v in vals:
        prev = v if prev is None else v * k + prev * (1 - k)
        out.append(prev)
    return out


def rsi_series(closes, n=14):
    out = [None] * len(closes)
    if len(closes) <= n:
        return out
    g = l = 0.0
    for i in range(1, n + 1):
        ch = closes[i] - closes[i - 1]
        g += max(ch, 0.0)
        l += max(-ch, 0.0)
    ag, al = g / n, l / n
    out[n] = 100.0 if al == 0 else 100.0 - 100.0 / (1.0 + ag / al)
    for i in range(n + 1, len(closes)):
        ch = closes[i] - closes[i - 1]
        ag = (ag * (n - 1) + max(ch, 0.0)) / n
        al = (al * (n - 1) + max(-ch, 0.0)) / n
        out[i] = 100.0 if al == 0 else 100.0 - 100.0 / (1.0 + ag / al)
    return out


def walk(cs, start, direction, sl, tp, end=None):
    """Check barriers from local index start. Both in one candle -> SL first."""
    end = len(cs) if end is None else min(end, len(cs))
    for j in range(start, end):
        c = cs[j]
        hsl = c["l"] <= sl if direction == 1 else c["h"] >= sl
        htp = c["h"] >= tp if direction == 1 else c["l"] <= tp
        if hsl:
            return c["t"], sl, "SL"
        if htp:
            return c["t"], tp, "TP"
    last = cs[end - 1]
    return last["t"], last["c"], "TIME"


def classify_3dc_dir(days):
    """3DC tag by body close + run direction. Returns list of (tag, direction)."""
    out, run_dir, run_count = [], None, 0
    for i, d in enumerate(days):
        if i == 0:
            out.append(("Reset/Pause", None))
            continue
        p = days[i - 1]
        direction = None
        if d["c"] > p["h"]:
            run_count = min(run_count + 1, 3) if run_dir == "up" else 1
            run_dir, tag, direction = "up", f"Day {run_count}", "up"
        elif d["c"] < p["l"]:
            run_count = min(run_count + 1, 3) if run_dir == "down" else 1
            run_dir, tag, direction = "down", f"Day {run_count}", "down"
        else:
            failed = d["h"] > p["h"] or d["l"] < p["l"]
            tag = "Day 3" if run_count >= 2 else ("Day 1" if failed else "Reset/Pause")
            run_dir, run_count = None, 0
        if tag == "Day 3":
            out.append(("Day 3", direction or run_dir))
            run_dir, run_count = None, 0
        else:
            out.append((tag, direction))
    return out


def stats(ts):
    n = len(ts)
    if n == 0:
        return {"n": 0, "wins": 0, "losses": 0, "time": 0, "winRate": 0.0, "avgPips": 0.0,
                "expectancyR": 0.0, "profitFactor": 0.0, "totalPips": 0.0, "maxDD": 0.0, "netMinus2Pips": 0.0}
    pips = [t["pips"] for t in ts]
    w = [p for p in pips if p > 0]
    l = [p for p in pips if p < 0]
    wins = sum(1 for t in ts if t["result"] == "TP")
    losses = sum(1 for t in ts if t["result"] == "SL")
    timex = sum(1 for t in ts if t["result"] == "TIME")
    ordered = sorted(ts, key=lambda t: (t["exit_time"], t["sym"]))
    cum = peak = dd = 0.0
    for t in ordered:
        cum += t["pips"]
        peak = max(peak, cum)
        dd = min(dd, cum - peak)
    pf = (sum(w) / abs(sum(l))) if l and sum(l) != 0 else (999.0 if w else 0.0)
    return {"n": n, "wins": wins, "losses": losses, "time": timex, "winRate": round(100.0 * wins / n, 1),
            "avgPips": round(statistics.mean(pips), 2), "expectancyR": round(statistics.mean(pips) / SL_PIPS, 3),
            "profitFactor": round(pf, 2), "totalPips": round(sum(pips), 1), "maxDD": round(dd, 1),
            "netMinus2Pips": round(statistics.mean(pips) - 2.0, 2)}


def run():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += 7 * DAY
    EVAL_FROM, EVAL_TO = first_week, now
    trades = []

    for sym in SYMBOLS:
        pip = PIP[sym]
        dlist = sorted(raw["symbols"][sym]["D"], key=lambda d: d["t"])
        daily = {d["t"]: d for d in dlist}
        adr = {}
        for k, d in enumerate(dlist):
            if k >= 14:
                adr[d["t"]] = sum(dlist[j]["h"] - dlist[j]["l"] for j in range(k - 14, k)) / 14.0
        tags = classify_3dc_dir(dlist)
        tag_map = {dlist[k]["t"]: tags[k] for k in range(len(dlist))}
        m15 = raw["symbols"][sym]["M15"]
        closes = [c["c"] for c in m15]
        e5, e13, e50, e200 = ema_series(closes, 5), ema_series(closes, 13), ema_series(closes, 50), ema_series(closes, 200)
        rsi = rsi_series(closes, 14)
        by_day = {}
        for k, c in enumerate(m15):
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(k)

        for ds in sorted(by_day):
            if ds < EVAL_FROM or ds >= EVAL_TO:
                continue
            idxs = by_day[ds]
            cs = [m15[k] for k in idxs]
            d = daily.get(ds)
            a14 = adr.get(ds) if d else None
            if a14 is None or a14 <= 0:
                continue

            def add(model, tp_req, side, direction, kind, i, lvl):
                sl = lvl - direction * SL_PIPS * pip
                tp = lvl + direction * tp_req * pip
                ets, px, res = walk(cs, i + 1, direction, sl, tp)
                pips = direction * (px - lvl) / pip
                trades.append({"model": model, "tp": int(tp_req), "sym": sym, "side": side,
                               "dir": "long" if direction == 1 else "short", "kind": kind,
                               "date": fdate(cs[i]["t"]), "entry_ts": cs[i]["t"], "entry_time": ftime(cs[i]["t"]),
                               "entry": lvl, "sl": sl, "tp_price": tp, "exit_time": ftime(ets), "exit": px,
                               "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                               "session": session_of(cs[i]["t"]), "tp_ts": tp_req})

            # P1 pin / spike stop-hunt candle at a new day extreme
            run_hi = run_lo = None
            done = set()
            for i, c in enumerate(cs):
                if i == 0:
                    run_hi, run_lo = c["h"], c["l"]
                    continue
                prev_hi, prev_lo = run_hi, run_lo
                run_hi = max(run_hi, c["h"])
                run_lo = min(run_lo, c["l"])
                if not (TRADE_WIN[0] <= mod_minute(c["t"]) < TRADE_WIN[1]):
                    continue
                rng = c["h"] - c["l"]
                if rng < 3 * pip:
                    continue
                up_wick = (c["h"] - max(c["o"], c["c"])) / rng
                lo_wick = (min(c["o"], c["c"]) - c["l"]) / rng
                if "HIGH" not in done and c["h"] > prev_hi and up_wick >= 0.5 and c["c"] < prev_hi:
                    for tp_req in TP_LIST:
                        add("P1_pin_stophunt", tp_req, "HIGH", -1, "pin", i, c["c"])
                    done.add("HIGH")
                if "LOW" not in done and c["l"] < prev_lo and lo_wick >= 0.5 and c["c"] > prev_lo:
                    for tp_req in TP_LIST:
                        add("P1_pin_stophunt", tp_req, "LOW", 1, "pin", i, c["c"])
                    done.add("LOW")

            # P2 M/W 2nd leg in the Asian-range trading zone (FX only)
            if sym in FX:
                asia = [c for c in cs if c["t"] < ds + ASIA_END * 60]
                if len(asia) >= 8:
                    ah = max(c["h"] for c in asia)
                    al = min(c["l"] for c in asia)
                    if (ah - al) <= 50 * pip:
                        for side, direction in (("HIGH", -1), ("LOW", 1)):
                            if side == "HIGH":
                                lo_z, hi_z = ah + 25 * pip, ah + 50 * pip
                            else:
                                lo_z, hi_z = al - 50 * pip, al - 25 * pip
                            l1 = None
                            sig = None
                            for i, c in enumerate(cs):
                                if not (PATTERN_WIN[0] <= mod_minute(c["t"]) < PATTERN_WIN[1]):
                                    continue
                                ext = c["h"] if side == "HIGH" else c["l"]
                                if l1 is None:
                                    if lo_z <= ext <= hi_z:
                                        l1 = (i, ext)
                                    continue
                                i0, e0 = l1
                                gap = i - i0
                                if gap > 6:
                                    l1 = (i, ext) if lo_z <= ext <= hi_z else None
                                    continue
                                mid = cs[i - 1]
                                if side == "HIGH":
                                    if c["h"] >= e0:  # took out 1st leg high -> extended stop hunt
                                        l1 = None
                                        continue
                                    trough = min(x["l"] for x in cs[i0:i])
                                    if gap >= 2 and c["h"] < e0 and c["h"] > mid["h"] and c["c"] < trough:
                                        sig = i
                                        break
                                else:
                                    if c["l"] <= e0:
                                        l1 = None
                                        continue
                                    crest = max(x["h"] for x in cs[i0:i])
                                    if gap >= 2 and c["l"] > e0 and c["l"] < mid["l"] and c["c"] > crest:
                                        sig = i
                                        break
                            if sig is not None:
                                for tp_req in TP_LIST:
                                    add("P2_mw_2nd_leg", tp_req, side, direction, "mw2", sig, cs[sig]["c"])

            # P3 33 trade: 3DC Day 3 + 3 intraday pushes to new day extremes + reversal candle
            tag3, dir3 = tag_map.get(ds, ("Reset/Pause", None))
            if tag3 == "Day 3" and dir3 in ("up", "down"):
                run_hi = run_lo = None
                pushes_hi = pushes_lo = 0
                for i, c in enumerate(cs):
                    if i == 0:
                        run_hi, run_lo = c["h"], c["l"]
                        continue
                    if c["h"] > run_hi:
                        pushes_hi += 1
                        run_hi = c["h"]
                    if c["l"] < run_lo:
                        pushes_lo += 1
                        run_lo = c["l"]
                    if not (TRADE_WIN[0] <= mod_minute(c["t"]) < TRADE_WIN[1]):
                        continue
                    if dir3 == "up" and pushes_hi >= 3 and c["c"] < c["o"]:
                        for tp_req in TP_LIST:
                            add("P3_33_trade", tp_req, "HIGH", -1, "33", i, c["c"])
                        break
                    if dir3 == "down" and pushes_lo >= 3 and c["c"] > c["o"]:
                        for tp_req in TP_LIST:
                            add("P3_33_trade", tp_req, "LOW", 1, "33", i, c["c"])
                        break

            # P4 straightaway: trend pullback to EMA13 that closes back with the trend
            done = set()
            for i, c in enumerate(cs):
                if not (LONNY_AM[0] <= mod_minute(c["t"]) < LONNY_AM[1]):
                    continue
                g = idxs[i]
                if "LOW" not in done and e50[g] > e200[g] and c["c"] > e50[g] and e5[g] > e13[g] \
                        and c["l"] <= e13[g] and c["c"] > e13[g] and c["c"] > c["o"]:
                    for tp_req in TP_LIST:
                        add("P4_straightaway", tp_req, "LOW", 1, "straight", i, c["c"])
                    done.add("LOW")
                if "HIGH" not in done and e50[g] < e200[g] and c["c"] < e50[g] and e5[g] < e13[g] \
                        and c["h"] >= e13[g] and c["c"] < e13[g] and c["c"] < c["o"]:
                    for tp_req in TP_LIST:
                        add("P4_straightaway", tp_req, "HIGH", -1, "straight", i, c["c"])
                    done.add("HIGH")

            # P8 NYC reversal after ADR(14) reached
            run_hi = run_lo = None
            done = set()
            for i, c in enumerate(cs):
                if i == 0:
                    run_hi, run_lo = c["h"], c["l"]
                    continue
                prev_hi, prev_lo = run_hi, run_lo
                run_hi = max(run_hi, c["h"])
                run_lo = min(run_lo, c["l"])
                if not (NYC[0] <= mod_minute(c["t"]) < NYC[1]):
                    continue
                if (run_hi - run_lo) < a14:
                    continue
                if "HIGH" not in done and c["h"] > prev_hi and c["c"] < prev_hi:
                    for tp_req in TP_LIST:
                        add("P8_nyc_reversal", tp_req, "HIGH", -1, "reject", i, c["c"])
                    done.add("HIGH")
                if "LOW" not in done and c["l"] < prev_lo and c["c"] > prev_lo:
                    for tp_req in TP_LIST:
                        add("P8_nyc_reversal", tp_req, "LOW", 1, "reject", i, c["c"])
                    done.add("LOW")

        # P5 / P6 / P7: sequential 15m indicator patterns over the whole series
        n = len(m15)
        for tp_req in TP_LIST:
            # P5 reversal on EMA200 (Hold the Mayo)
            next_free = 0
            for i in range(210, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO or c["t"] < next_free:
                    continue
                if not (LONNY[0] <= mod_minute(c["t"]) < LONNY[1]):
                    continue
                long_sig = m15[i - 1]["c"] > e200[i - 1] and c["l"] <= e200[i] and c["c"] > e200[i]
                short_sig = m15[i - 1]["c"] < e200[i - 1] and c["h"] >= e200[i] and c["c"] < e200[i]
                if not (long_sig or short_sig):
                    continue
                direction = 1 if long_sig else -1
                lvl = c["c"]
                sl, tp = lvl - direction * SL_PIPS * pip, lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                pips = direction * (px - lvl) / pip
                trades.append({"model": "P5_ema200_mw", "tp": int(tp_req), "sym": sym,
                               "side": "LOW" if direction == 1 else "HIGH", "dir": "long" if direction == 1 else "short",
                               "kind": "bounce", "date": fdate(c["t"]), "entry_ts": c["t"], "entry_time": ftime(c["t"]),
                               "entry": lvl, "sl": sl, "tp_price": tp, "exit_time": ftime(ets), "exit": px,
                               "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                               "session": session_of(c["t"]), "tp_ts": tp_req})
                next_free = ets

            # P6 5/13 EMA crossover with EMA50/200 trend filter
            next_free = 0
            for i in range(210, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO or c["t"] < next_free:
                    continue
                if not (TRADE_WIN[0] <= mod_minute(c["t"]) < TRADE_WIN[1]):
                    continue
                long_sig = e5[i] > e13[i] and e5[i - 1] <= e13[i - 1] and c["c"] > e50[i] and c["c"] > e200[i]
                short_sig = e5[i] < e13[i] and e5[i - 1] >= e13[i - 1] and c["c"] < e50[i] and c["c"] < e200[i]
                if not (long_sig or short_sig):
                    continue
                direction = 1 if long_sig else -1
                lvl = c["c"]
                sl, tp = lvl - direction * SL_PIPS * pip, lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                pips = direction * (px - lvl) / pip
                trades.append({"model": "P6_cross_5_13", "tp": int(tp_req), "sym": sym,
                               "side": "LOW" if direction == 1 else "HIGH", "dir": "long" if direction == 1 else "short",
                               "kind": "cross", "date": fdate(c["t"]), "entry_ts": c["t"], "entry_time": ftime(c["t"]),
                               "entry": lvl, "sl": sl, "tp_price": tp, "exit_time": ftime(ets), "exit": px,
                               "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                               "session": session_of(c["t"]), "tp_ts": tp_req})
                next_free = ets

            # P7 RSI(14) shark fin
            next_free = 0
            for i in range(30, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO or c["t"] < next_free:
                    continue
                if not (LONNY[0] <= mod_minute(c["t"]) < LONNY[1]):
                    continue
                if rsi[i] is None or rsi[i - 1] is None:
                    continue
                short_sig = rsi[i - 1] > 70 and rsi[i] <= 70
                long_sig = rsi[i - 1] < 30 and rsi[i] >= 30
                if not (short_sig or long_sig):
                    continue
                direction = -1 if short_sig else 1
                lvl = c["c"]
                sl, tp = lvl - direction * SL_PIPS * pip, lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                pips = direction * (px - lvl) / pip
                trades.append({"model": "P7_shark_fin", "tp": int(tp_req), "sym": sym,
                               "side": "HIGH" if direction == -1 else "LOW", "dir": "long" if direction == 1 else "short",
                               "kind": "rsi", "date": fdate(c["t"]), "entry_ts": c["t"], "entry_time": ftime(c["t"]),
                               "entry": lvl, "sl": sl, "tp_price": tp, "exit_time": ftime(ets), "exit": px,
                               "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                               "session": session_of(c["t"]), "tp_ts": tp_req})
                next_free = ets

    return raw, now, weeks_in(EVAL_FROM, now), trades


def weeks_in(start_ts, end_ts):
    w, out = start_ts, []
    while w < end_ts:
        out.append(w)
        w += 7 * DAY
    return out


PATTERNS = [
    ("P1_pin_stophunt", "Pin / spike stop-hunt candle at a new day extreme (Single-leg stop hunt, Half-Batman family): new day high, upper wick >= 50% of range, close below old day high -> sell at close (mirror at new day low -> buy), 07:00-17:00 UTC, one per side per day"),
    ("P2_mw_2nd_leg", "M/W 2nd leg in the Asian-range trading zone (FX only): Asian range <= 50 pips; 1st leg 25-50 pips beyond the range; 2nd leg less extreme 2-6 bars (30-90 min) later; close back through the trough/crest between the legs -> entry at close; 06:00-12:00 UTC; one per side per day"),
    ("P3_33_trade", "33 trade: 3DC Day 3 of a 3-day rise/fall + 3 intraday pushes to new day extremes + first opposite-colour candle -> entry at close; 07:00-17:00 UTC; one per day"),
    ("P4_straightaway", "Straightaway: with the trend (EMA50 above/below EMA200, EMA5 vs EMA13), pullback to EMA13 that closes back with the trend -> entry at close; 07:00-12:00 UTC; one per side per day"),
    ("P5_ema200_mw", "Reversal on EMA200 (Hold the Mayo): pullback candle touches EMA200 and closes back on the same side -> entry at close; 07:00-20:00 UTC; one trade at a time; max hold 24h"),
    ("P6_cross_5_13", "5/13 EMA cross with close above EMA50+EMA200 (long) or below both (short); 07:00-17:00 UTC; one trade at a time; max hold 24h"),
    ("P7_shark_fin", "RSI(14) crosses back below 70 (short) / above 30 (long); 07:00-20:00 UTC; one trade at a time; max hold 24h"),
    ("P8_nyc_reversal", "NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme -> entry at close; one per side per day"),
]


def main():
    raw, now, weeks, trades = run()
    OUT.mkdir(parents=True, exist_ok=True)
    cols = ["model", "tp", "sym", "date", "side", "dir", "kind", "entry_time", "entry", "sl", "tp_price", "exit_time", "exit", "result", "pips", "r", "session"]
    with (OUT / f"{PREFIX}_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        wr.writeheader()
        for t in sorted(trades, key=lambda x: (x["model"], x["tp"], x["entry_ts"], x["sym"])):
            wr.writerow(t)

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "slPips": SL_PIPS,
               "tpPips": list(TP_LIST), "window": [fdate(weeks[0]), fdate(weeks[-1])],
               "models": {}, "byPair": {}, "bySide": {}, "monthly": {}, "robust": {}}
    L = []
    L.append(f"# PDF entry-pattern backtests on 15m candles: SL {SL_PIPS:g} pips, TP {'/'.join(f'{t:g}' for t in TP_LIST)} pips")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Test period: weeks {fdate(weeks[0])} to {fdate(weeks[-1])} ({len(weeks)} weeks, last partial).")
    L.append(f"- Symbols: {', '.join(SYMBOLS)} (M/W 2nd-leg model is FX-only: {', '.join(FX)}). All signals and exits use 15-minute candles; daily candles supply only the day open, previous day high/low, ADR(14) and the 3DC tag.")
    L.append(f"- Barriers: SL {SL_PIPS:g} pips and TP {' and '.join(f'{t:g}' for t in TP_LIST)} pips, fixed from entry. The PDF structural stops (7-10 pips beyond the 1st-leg extreme) are not used, so both house parameter sets compare the same way. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.")
    L.append("- Fills: entry at the close of the signal candle. In any candle after entry that holds both stop and target, the stop is taken first (worst case). Day models close at the last 15m close of the day (TIME); EMA/RSI models close after 24h (96 x 15 min) if no barrier is hit. Gross numbers before costs; net = average pips minus 2 (round-trip cost). Sessions are fixed UTC (no DST).")
    L.append("- 3DC tag: deterministic body-close classifier (Day 1/2/3 of a run, body close beyond the previous day high/low).")
    L.append("")
    L.append("## Patterns (coded from the PDF)")
    L.append("")
    for m, desc in PATTERNS:
        L.append(f"- **{m}**: {desc}")
    L.append("")
    L.append("## 1. Overall results")
    L.append("")
    L.append("| Pattern | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m, _ in PATTERNS:
        for tp in TP_LIST:
            s = stats([t for t in trades if t["model"] == m and t["tp"] == tp])
            summary["models"][f"{m}_TP{int(tp)}"] = s
            L.append(f"| {m} | {int(tp)} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} | {s['netMinus2Pips']:+.2f} |")
    L.append("")
    L.append("## 2. Side split (HIGH = sells, LOW = buys)")
    L.append("")
    L.append("| Pattern | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |")
    L.append("| --- | --- | --- | --- |")
    for m, _ in PATTERNS:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            h = stats([t for t in base if t["side"] == "HIGH"])
            l = stats([t for t in base if t["side"] == "LOW"])
            summary["bySide"][f"{m}_TP{int(tp)}"] = {"HIGH": h, "LOW": l}
            L.append(f"| {m} | {int(tp)} | {h['n']} / {h['winRate']}% / {h['avgPips']:+.2f} | {l['n']} / {l['winRate']}% / {l['avgPips']:+.2f} |")
    L.append("")
    L.append("## 3. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)")
    L.append("")
    L.append("| Pattern | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m, _ in PATTERNS:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            if len(base) < 20:
                continue
            mon = {}
            for mo in ("2026-09", "2026-10", "2026-11", "2026-12"):
                sub = [t for t in base if t["date"].startswith(mo)]
                mon[mo] = round(statistics.mean([t["pips"] for t in sub]), 2) if sub else None
            byp = {}
            for sym in SYMBOLS:
                sub = [t["pips"] for t in base if t["sym"] == sym]
                if sub:
                    byp[sym] = statistics.mean(sub)
            best = max(byp, key=byp.get) if byp else None
            without_best = statistics.mean([t["pips"] for t in base if t["sym"] != best]) if len(byp) > 1 else 0.0
            pos_pairs = sum(1 for v in byp.values() if v > 0)
            summary["monthly"][f"{m}_TP{int(tp)}"] = mon
            summary["robust"][f"{m}_TP{int(tp)}"] = {"avgWithoutBestPair": round(without_best, 2), "positivePairs": pos_pairs, "pairsWithTrades": len(byp), "bestPair": best}
            L.append(f"| {m} | {int(tp)} | {len(base)} | {mon['2026-09']} | {mon['2026-10']} | {mon['2026-11']} | {mon['2026-12']} | {round(statistics.mean([t['pips'] for t in base]), 2):+.2f} | {without_best:+.2f} | {pos_pairs}/{len(byp)} |")
    L.append("")
    ranked = sorted([(m, tp, summary["models"][f"{m}_TP{int(tp)}"]) for m, _ in PATTERNS for tp in TP_LIST if summary["models"][f"{m}_TP{int(tp)}"]["n"] >= 20], key=lambda x: -x[2]["avgPips"])
    L.append("## 4. Per pair for the best rows (top 3 with n >= 20)")
    L.append("")
    for m, tp, s in ranked[:3]:
        L.append(f"### {m} TP{int(tp)} (all pairs: n={s['n']}, win {s['winRate']}%, avg {s['avgPips']:+.2f} pips, PF {s['profitFactor']})")
        L.append("")
        L.append("| Pair | Trades | Win rate | Avg pips | Total pips |")
        L.append("| --- | --- | --- | --- | --- |")
        pt = {}
        for sym in SYMBOLS:
            ps = stats([t for t in trades if t["model"] == m and t["tp"] == tp and t["sym"] == sym])
            pt[sym] = ps
            if ps["n"]:
                L.append(f"| {sym} | {ps['n']} | {ps['winRate']}% | {ps['avgPips']:+.2f} | {ps['totalPips']:+.1f} |")
        summary["byPair"][f"{m}_TP{int(tp)}"] = pt
        L.append("")
    L.append("## 5. Notes and limits")
    L.append("")
    L.append("- These are rule approximations of discretionary PDF patterns. Every rule needs a numeric cutoff (wick >= 50%, 2-6 bar gap, 25-50 pip zone, 3 pushes); different cutoffs change the trades.")
    L.append("- PDF entries not coded: Divergence, TDI signal line, Pivot level holds/projects (previous-day high/low rejection was tested as B1/B2 in backtest_mmm.py), Hourly close. Half-Batman (single leg, no 2nd leg) is represented by the P1 pin/spike candle. Swing trade needs multi-day stop management and is not in this test.")
    L.append("- The parameter grid is the same for every pattern (SL/TP from the house set), not the PDF structural stop. Both SL/TP sets are in-sample on the same 18 weeks; compare them as a sensitivity check, not as validation.")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / f"{PREFIX}_report.md").write_text("\n".join(L))
    (OUT / f"{PREFIX}_summary.json").write_text(json.dumps(summary, indent=2))

    B = [f"PDF entry-pattern backtests on 15m, 4 months (E8), 9 watchlist pairs, SL {SL_PIPS:g} pips, TP {'/'.join(f'{t:g}' for t in TP_LIST)} pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks {fdate(weeks[0])} .. {fdate(weeks[-1])} ({len(weeks)} weeks, last partial)."]
    B.append("Pattern definitions:")
    for m, desc in PATTERNS:
        B.append(f"- {m}: {desc}")
    B.append("")
    B.append("OVERALL (pattern TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):")
    for m, _ in PATTERNS:
        for tp in TP_LIST:
            s = summary["models"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: n={s['n']} W/L/T={s['wins']}/{s['losses']}/{s['time']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f} net2={s['netMinus2Pips']:+.2f}")
    B.append("")
    B.append("ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):")
    for m, _ in PATTERNS:
        for tp in TP_LIST:
            k = f"{m}_TP{int(tp)}"
            if k not in summary["monthly"]:
                continue
            mo = summary["monthly"][k]
            rb = summary["robust"][k]
            B.append(f"- {k}: Sep={mo['2026-09']} Oct={mo['2026-10']} Nov={mo['2026-11']} Dec={mo['2026-12']} | w/o best({rb['bestPair']})={rb['avgWithoutBestPair']:+.2f} | pos pairs={rb['positivePairs']}/{rb['pairsWithTrades']}")
    B.append("")
    B.append("TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): compare this parameter set (SL/TP given above) with the default set (SL 27, TP 50/100) where both appear; which PDF entry patterns, if any, show a credible edge with the wider stop and higher targets; which coding choices are weakest; and what to test forward. Use your role format, max 200 words.")
    (OUT / f"{PREFIX}_brief.md").write_text("\n".join(B))

    print("\n".join(L[:90]))
    print(f"\n--- written out/{PREFIX}_trades.csv, {PREFIX}_summary.json, {PREFIX}_report.md, {PREFIX}_brief.md")
    return 0


if __name__ == "__main__":
    if len(sys.argv) > 1:
        SL_PIPS = float(sys.argv[1])
    if len(sys.argv) > 2:
        TP_LIST = tuple(float(x) for x in sys.argv[2].split(","))
    if len(sys.argv) > 3:
        PREFIX = sys.argv[3]
    sys.exit(main())
