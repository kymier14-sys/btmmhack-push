#!/usr/bin/env python3
"""BTMM / MMM segment backtests (Steve Mauro notes), watchlist pairs, same 4 months.

Segments tested (each alone; SL 27 pips; TP 50 and 100; worst-case intrabar fill):
  A1 Asia-zone fade       FX only, Asian range <= 50 pips, sell/buy 25 pips beyond the
                          range during the London window (07:00-13:00 UTC)
  A2 Asia-zone rejection  FX only, 15m candle pokes past the Asian range (<= 50 pips beyond)
                          and closes back inside, London window, entry at the close
  B1 Prev-day H/L touch   first touch of yesterday's high/low in 07:00-20:00 UTC, fade at level
  B2 Prev-day H/L reject  candle pokes past yesterday's high/low and closes back, entry at close
  C1 ADR(14) fade          first touch of day open +/- 1x ADR(14), fade at the level
  C2 3x ADR fade           first touch of day open +/- 3x ADR(14), fade at the level
  C3 ADR rejection         candle pokes beyond day open +/- 1x ADR(14) and closes back inside
  D  NYC reversal          NY window 13:00-16:00 UTC, day range already >= ADR(14),
                           new day extreme candle that closes back inside the old extreme
  E1 EMA 5/13 cross        cross with close above EMA50 and EMA200 (long) or below both (short),
                           London/NY window, one trade at a time, max hold 24h
  E2 EMA 200 bounce        pullback to EMA200 that closes back on the same side, one at a time
  F  RSI shark fin         RSI(14) closes back below 70 (short) or above 30 (long), London/NY,
                           one at a time, max hold 24h

Outputs: btmm_desk/out/mmm_trades.csv, mmm_summary.json, mmm_report.md, mmm_brief.md
"""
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
PREFIX = "mmm"

DAY = 86400
SL_PIPS = 27.0
TP_LIST = (50.0, 100.0)
EVAL_DAYS = 122
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
FX = ("GBPUSD", "GBPJPY", "GBPCHF")
SYMBOLS = list(PIP.keys())
LONDON = (420, 780)      # 07:00-13:00 UTC, minutes of day
NY = (780, 1200)         # 13:00-20:00 UTC
NYC = (780, 960)         # 13:00-16:00 UTC (first 3 hours of New York)
LONNY = (420, 1200)      # 07:00-20:00 UTC
TRADE_WIN = (420, 1020)  # 07:00-17:00 UTC for the EMA cross / RSI models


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
    out = []
    prev = None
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


def touch_entry(cs, i, direction, level, sl, tp, end=None):
    """Entry at the level inside candle i. In candle i only the stop counts."""
    c = cs[i]
    if (direction == 1 and c["l"] <= sl) or (direction == -1 and c["h"] >= sl):
        return c["t"], sl, "SL"
    return walk(cs, i + 1, direction, sl, tp, end)


def make_trade(model, tp_req, sym, side, direction, kind, cs, entry_i, entry, sl, tp, exit_ts, exit_px, result):
    pip = PIP[sym]
    pips = direction * (exit_px - entry) / pip
    return {
        "model": model, "tp": int(tp_req), "sym": sym, "side": side,
        "dir": "long" if direction == 1 else "short", "kind": kind,
        "date": fdate(cs[entry_i]["t"]), "entry_ts": cs[entry_i]["t"], "entry_time": ftime(cs[entry_i]["t"]),
        "entry": entry, "sl": sl, "tp_price": tp, "exit_time": ftime(exit_ts), "exit": exit_px,
        "result": result, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
        "session": session_of(cs[entry_i]["t"]),
    }


def run():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += DAY * 7 - ((first_week + DAY * 7 - eval_start))
        first_week = week_start(eval_start) + 7 * DAY if week_start(eval_start) < eval_start else week_start(eval_start)
    EVAL_FROM = first_week
    EVAL_TO = now
    trades = []

    for sym in SYMBOLS:
        pip = PIP[sym]
        days = raw["symbols"][sym]["D"]
        m15 = raw["symbols"][sym]["M15"]
        close_by_t = {d["t"]: d["c"] for d in days}
        daily = {d["t"]: d for d in days}
        dlist = sorted(days, key=lambda d: d["t"])
        dindex = {d["t"]: k for k, d in enumerate(dlist)}
        # ADR(14) per day = mean range of the previous 14 completed daily candles
        adr = {}
        for k, d in enumerate(dlist):
            if k >= 14:
                adr[d["t"]] = sum(dlist[j]["h"] - dlist[j]["l"] for j in range(k - 14, k)) / 14.0
        prev_day = {dlist[k]["t"]: dlist[k - 1] for k in range(1, len(dlist))}

        # ---- 15m series, indicators
        closes = [c["c"] for c in m15]
        e5, e13, e50, e200 = ema_series(closes, 5), ema_series(closes, 13), ema_series(closes, 50), ema_series(closes, 200)
        rsi = rsi_series(closes, 14)
        gidx = {c["t"]: i for i, c in enumerate(m15)}

        # group 15m indices by UTC day
        by_day = {}
        for i, c in enumerate(m15):
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(i)

        def day_trades(model, tp_req, side, direction, kind, cs, i, entry, sl, tp, touch=False):
            if touch:
                ets, px, res = touch_entry(cs, i, direction, entry, sl, tp)
            else:
                ets, px, res = walk(cs, i + 1, direction, sl, tp)
            tr = make_trade(model, tp_req, sym, side, direction, kind, cs, i, entry, sl, tp, ets, px, res)
            trades.append(tr)

        for ds in sorted(by_day.keys()):
            if ds < EVAL_FROM or ds >= EVAL_TO + DAY:
                continue
            idxs = by_day[ds]
            cs = [m15[k] for k in idxs]
            d = daily.get(ds)
            a14 = adr.get(ds) if d else None
            if a14 is None or a14 <= 0:
                continue

            # ---------- A: Asian range models (FX only)
            if sym in FX:
                asia = [c for c in cs if c["t"] < ds + 7 * 3600]
                if len(asia) >= 8:
                    ah = max(c["h"] for c in asia)
                    al = min(c["l"] for c in asia)
                    if (ah - al) <= 50.0 * pip:
                        for tp_req in TP_LIST:
                            for side in ("HIGH", "LOW"):
                                if side == "HIGH":
                                    # A1 sell at asia high + 25 pips in London window
                                    for i, c in enumerate(cs):
                                        if LONDON[0] <= mod_minute(c["t"]) < LONDON[1] and c["h"] >= ah + 25 * pip:
                                            lvl = ah + 25 * pip
                                            sl, tp = lvl + SL_PIPS * pip, lvl - tp_req * pip
                                            day_trades("A1_asia_zone_fade", tp_req, "HIGH", -1, "zone", cs, i, lvl, sl, tp, touch=True)
                                            break
                                    # A2 sell at close of a rejection candle poking past asia high (<= 50 pips beyond)
                                    for i, c in enumerate(cs):
                                        if LONDON[0] <= mod_minute(c["t"]) < LONDON[1] and c["h"] > ah and c["c"] < ah and (c["h"] - ah) <= 50 * pip:
                                            lvl = c["c"]
                                            sl, tp = lvl + SL_PIPS * pip, lvl - tp_req * pip
                                            day_trades("A2_asia_zone_reject", tp_req, "HIGH", -1, "reject", cs, i, lvl, sl, tp)
                                            break
                                else:
                                    for i, c in enumerate(cs):
                                        if LONDON[0] <= mod_minute(c["t"]) < LONDON[1] and c["l"] <= al - 25 * pip:
                                            lvl = al - 25 * pip
                                            sl, tp = lvl - SL_PIPS * pip, lvl + tp_req * pip
                                            day_trades("A1_asia_zone_fade", tp_req, "LOW", 1, "zone", cs, i, lvl, sl, tp, touch=True)
                                            break
                                    for i, c in enumerate(cs):
                                        if LONDON[0] <= mod_minute(c["t"]) < LONDON[1] and c["l"] < al and c["c"] > al and (al - c["l"]) <= 50 * pip:
                                            lvl = c["c"]
                                            sl, tp = lvl - SL_PIPS * pip, lvl + tp_req * pip
                                            day_trades("A2_asia_zone_reject", tp_req, "LOW", 1, "reject", cs, i, lvl, sl, tp)
                                            break

            # ---------- B: previous day high / low (needs previous daily candle)
            pd = prev_day.get(ds) if d else None
            if pd:
                pdh, pdl = pd["h"], pd["l"]
                for tp_req in TP_LIST:
                    for side in ("HIGH", "LOW"):
                        level = pdh if side == "HIGH" else pdl
                        direction = -1 if side == "HIGH" else 1
                        sl = level + (SL_PIPS * pip if direction == -1 else -SL_PIPS * pip)
                        tp = level + (-tp_req * pip if direction == -1 else tp_req * pip)
                        # B1 first touch in London/NY window
                        for i, c in enumerate(cs):
                            if LONNY[0] <= mod_minute(c["t"]) < LONNY[1]:
                                hit = c["h"] >= pdh if side == "HIGH" else c["l"] <= pdl
                                if hit:
                                    day_trades("B1_prev_day_touch_fade", tp_req, side, direction, "touch", cs, i, level, sl, tp, touch=True)
                                    break
                        # B2 poke and close back in the same window
                        for i, c in enumerate(cs):
                            if LONNY[0] <= mod_minute(c["t"]) < LONNY[1]:
                                rej = (c["h"] > pdh and c["c"] < pdh) if side == "HIGH" else (c["l"] < pdl and c["c"] > pdl)
                                if rej:
                                    lvl = c["c"]
                                    sl2 = lvl + (SL_PIPS * pip if direction == -1 else -SL_PIPS * pip)
                                    tp2 = lvl + (-tp_req * pip if direction == -1 else tp_req * pip)
                                    day_trades("B2_prev_day_reject", tp_req, side, direction, "reject", cs, i, lvl, sl2, tp2)
                                    break

            # ---------- C: ADR(14) and 3x ADR targets from day open
            if d:
                day_open = d["o"]
                for tp_req in TP_LIST:
                    for mult, mname in ((1.0, "C1_adr_fade"), (3.0, "C2_3x_adr_fade")):
                        up = day_open + mult * a14
                        dn = day_open - mult * a14
                        for i, c in enumerate(cs):
                            if c["h"] >= up:
                                lvl = up
                                sl, tp = lvl + SL_PIPS * pip, lvl - tp_req * pip
                                day_trades(mname, tp_req, "HIGH", -1, "fade", cs, i, lvl, sl, tp, touch=True)
                                break
                        for i, c in enumerate(cs):
                            if c["l"] <= dn:
                                lvl = dn
                                sl, tp = lvl - SL_PIPS * pip, lvl + tp_req * pip
                                day_trades(mname, tp_req, "LOW", 1, "fade", cs, i, lvl, sl, tp, touch=True)
                                break
                    # C3 rejection around the 1x ADR band
                    up = day_open + a14
                    dn = day_open - a14
                    for i, c in enumerate(cs):
                        if c["h"] > up and c["c"] < up:
                            lvl = c["c"]
                            sl, tp = lvl + SL_PIPS * pip, lvl - tp_req * pip
                            day_trades("C3_adr_rejection", tp_req, "HIGH", -1, "reject", cs, i, lvl, sl, tp)
                            break
                    for i, c in enumerate(cs):
                        if c["l"] < dn and c["c"] > dn:
                            lvl = c["c"]
                            sl, tp = lvl - SL_PIPS * pip, lvl + tp_req * pip
                            day_trades("C3_adr_rejection", tp_req, "LOW", 1, "reject", cs, i, lvl, sl, tp)
                            break

            # ---------- D: NYC reversal after ADR(14) reached
            for tp_req in TP_LIST:
                run_hi, run_lo = None, None
                done = set()
                for i, c in enumerate(cs):
                    mm = mod_minute(c["t"])
                    if i == 0:
                        run_hi, run_lo = c["h"], c["l"]
                        continue
                    prev_hi, prev_lo = run_hi, run_lo
                    run_hi = max(run_hi, c["h"])
                    run_lo = min(run_lo, c["l"])
                    if not (NYC[0] <= mm < NYC[1]):
                        continue
                    rng = run_hi - run_lo
                    if rng < a14:
                        continue
                    if "HIGH" not in done and c["h"] > prev_hi and c["c"] < prev_hi:
                        lvl = c["c"]
                        sl, tp = lvl + SL_PIPS * pip, lvl - tp_req * pip
                        day_trades("D_nyc_reversal", tp_req, "HIGH", -1, "reject", cs, i, lvl, sl, tp)
                        done.add("HIGH")
                    if "LOW" not in done and c["l"] < prev_lo and c["c"] > prev_lo:
                        lvl = c["c"]
                        sl, tp = lvl - SL_PIPS * pip, lvl + tp_req * pip
                        day_trades("D_nyc_reversal", tp_req, "LOW", 1, "reject", cs, i, lvl, sl, tp)
                        done.add("LOW")

        # ---------- E/F: sequential 15m indicator models over the whole series
        n = len(m15)
        next_free = 0
        for tp_req in TP_LIST:
            # E1 EMA 5/13 cross with EMA50/200 trend filter
            next_free = 0
            for i in range(210, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO:
                    continue
                mm = mod_minute(c["t"])
                if not (TRADE_WIN[0] <= mm < TRADE_WIN[1]):
                    continue
                if c["t"] < next_free:
                    continue
                long_sig = e5[i] > e13[i] and e5[i - 1] <= e13[i - 1] and c["c"] > e50[i] and c["c"] > e200[i]
                short_sig = e5[i] < e13[i] and e5[i - 1] >= e13[i - 1] and c["c"] < e50[i] and c["c"] < e200[i]
                if not (long_sig or short_sig):
                    continue
                direction = 1 if long_sig else -1
                lvl = c["c"]
                sl = lvl - direction * SL_PIPS * pip
                tp = lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                tr = make_trade("E1_ema_cross_trend", tp_req, sym, "LOW" if direction == 1 else "HIGH", direction, "cross", m15, i, lvl, sl, tp, ets, px, res)
                trades.append(tr)
                next_free = ets

            # E2 EMA 200 bounce
            next_free = 0
            for i in range(210, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO:
                    continue
                if not (LONNY[0] <= mod_minute(c["t"]) < LONNY[1]) or c["t"] < next_free:
                    continue
                prev_above = m15[i - 1]["c"] > e200[i - 1]
                prev_below = m15[i - 1]["c"] < e200[i - 1]
                long_sig = prev_above and c["l"] <= e200[i] and c["c"] > e200[i]
                short_sig = prev_below and c["h"] >= e200[i] and c["c"] < e200[i]
                if not (long_sig or short_sig):
                    continue
                direction = 1 if long_sig else -1
                lvl = c["c"]
                sl = lvl - direction * SL_PIPS * pip
                tp = lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                tr = make_trade("E2_ema200_bounce", tp_req, sym, "LOW" if direction == 1 else "HIGH", direction, "bounce", m15, i, lvl, sl, tp, ets, px, res)
                trades.append(tr)
                next_free = ets

            # F RSI(14) shark fin: cross back from >70 (short) / <30 (long)
            next_free = 0
            for i in range(30, n - 1):
                c = m15[i]
                if c["t"] < EVAL_FROM or c["t"] >= EVAL_TO:
                    continue
                if not (LONNY[0] <= mod_minute(c["t"]) < LONNY[1]) or c["t"] < next_free:
                    continue
                if rsi[i] is None or rsi[i - 1] is None:
                    continue
                short_sig = rsi[i - 1] > 70 and rsi[i] <= 70
                long_sig = rsi[i - 1] < 30 and rsi[i] >= 30
                if not (short_sig or long_sig):
                    continue
                direction = -1 if short_sig else 1
                lvl = c["c"]
                sl = lvl - direction * SL_PIPS * pip
                tp = lvl + direction * tp_req * pip
                ets, px, res = walk(m15, i + 1, direction, sl, tp, end=i + 1 + 96)
                tr = make_trade("F_rsi_sharkfin", tp_req, sym, "HIGH" if direction == -1 else "LOW", direction, "rsi", m15, i, lvl, sl, tp, ets, px, res)
                trades.append(tr)
                next_free = ets

    return raw, now, weeks_in(EVAL_FROM, now), trades


def weeks_in(start_ts, end_ts):
    w = start_ts
    out = []
    while w < end_ts:
        out.append(w)
        w += 7 * DAY
    return out


def stats(ts):
    n = len(ts)
    if n == 0:
        return {"n": 0, "wins": 0, "losses": 0, "time": 0, "winRate": 0.0, "avgPips": 0.0, "expectancyR": 0.0,
                "profitFactor": 0.0, "totalPips": 0.0, "maxDD": 0.0, "netMinus2Pips": 0.0}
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


MODELS = [
    ("A1_asia_zone_fade", "Asia stop hunt: FX only, Asian range <=50 pips, sell at range high +25 pips / buy at range low -25 pips in London window (07:00-13:00 UTC), limit-at-level entry"),
    ("A2_asia_zone_reject", "Asia stop hunt with confirmation: FX only, London candle pokes past the Asian range (<=50 pips) and closes back inside, entry at close"),
    ("B1_prev_day_touch_fade", "High/Low test: first touch of yesterday's high/low in 07:00-20:00 UTC, fade at the level"),
    ("B2_prev_day_reject", "High/Low test with confirmation: candle pokes past yesterday's high/low and closes back, entry at close"),
    ("C1_adr_fade", "ADR exhaustion: first touch of day open +/- 1x ADR(14), fade at the level"),
    ("C2_3x_adr_fade", "3x ADR target: first touch of day open +/- 3x ADR(14), fade at the level"),
    ("C3_adr_rejection", "ADR exhaustion with confirmation: candle pokes past day open +/- ADR(14) and closes back inside, entry at close"),
    ("D_nyc_reversal", "NYC reversal: 13:00-16:00 UTC, day range already >= ADR(14), new day extreme candle closes back inside the old extreme"),
    ("E1_ema_cross_trend", "EMA 5/13 cross with close above EMA50+EMA200 (long) or below both (short), 07:00-17:00 UTC, one trade at a time, max hold 24h"),
    ("E2_ema200_bounce", "EMA200 bounce: pullback to EMA200 that closes back on the same side, 07:00-20:00 UTC, one trade at a time, max hold 24h"),
    ("F_rsi_sharkfin", "RSI(14) cross back below 70 (short) / above 30 (long), 07:00-20:00 UTC, one trade at a time, max hold 24h"),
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

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "window": [fdate(weeks[0]), fdate(weeks[-1])], "models": {}, "byPair": {}, "bySide": {}, "monthly": {}, "robust": {}}
    L = []
    L.append("# BTMM / MMM segment backtests (4 months, watchlist, E8 15m data)")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Test period: weeks {fdate(weeks[0])} to {fdate(weeks[-1])} ({len(weeks)} weeks, last partial).")
    L.append(f"- Symbols: {', '.join(SYMBOLS)} (FX-only models: {', '.join(FX)}). E8 daily candles for levels/ADR(14); 15-minute candles for signals.")
    L.append(f"- Fixed rules: SL {SL_PIPS:g} pips, TP {' and '.join(f'{t:g}' for t in TP_LIST)} pips, both simulated. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.")
    L.append("- Fills: touch models enter at the level; confirmation models enter at the close of the signal candle. In any candle after entry holding both stop and target, the stop is taken first (worst case); in the entry candle of touch models only the stop counts. Day models close at the last 15m close of the day (TIME); EMA/RSI models close after 24h (TIME) if no barrier is hit. Gross numbers before costs; a 2-pip round-trip cost is shown as net.")
    L.append("- Sessions are fixed UTC windows (no DST shift): London 07:00-13:00, New York 13:00-20:00, NYC reversal 13:00-16:00.")
    L.append("")
    L.append("## Models")
    L.append("")
    for m, desc in MODELS:
        L.append(f"- **{m}**: {desc}")
    L.append("")
    L.append("## 1. Overall results")
    L.append("")
    L.append("| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips | Net after 2 pips |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m, _ in MODELS:
        for tp in TP_LIST:
            s = stats([t for t in trades if t["model"] == m and t["tp"] == tp])
            summary["models"][f"{m}_TP{int(tp)}"] = s
            L.append(f"| {m} | {int(tp)} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} | {s['netMinus2Pips']:+.2f} |")
    L.append("")

    # side breakdown (compact)
    L.append("## 2. Side split (HIGH side = sells, LOW side = buys)")
    L.append("")
    L.append("| Model | TP | HIGH n / win% / avg pips | LOW n / win% / avg pips |")
    L.append("| --- | --- | --- | --- |")
    for m, _ in MODELS:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            h = stats([t for t in base if t["side"] == "HIGH"])
            l = stats([t for t in base if t["side"] == "LOW"])
            summary["bySide"][f"{m}_TP{int(tp)}"] = {"HIGH": h, "LOW": l}
            L.append(f"| {m} | {int(tp)} | {h['n']} / {h['winRate']}% / {h['avgPips']:+.2f} | {l['n']} / {l['winRate']}% / {l['avgPips']:+.2f} |")
    L.append("")

    # per pair for models that show any positive expectancy (avg > 0) or top 3 by avg
    ranked = sorted([(m, tp, summary["models"][f"{m}_TP{int(tp)}"]) for m, _ in MODELS for tp in TP_LIST if summary["models"][f"{m}_TP{int(tp)}"]["n"] >= 30], key=lambda x: -x[2]["avgPips"])
    top = ranked[:4]
    L.append("## 3. Per pair for the best 4 model/TP rows (with at least 30 trades)")
    L.append("")
    for m, tp, s in top:
        L.append(f"### {m} TP{int(tp)} (all pairs: n={s['n']}, win {s['winRate']}%, avg {s['avgPips']:+.2f} pips, PF {s['profitFactor']})")
        L.append("")
        L.append("| Pair | Trades | Win rate | Avg pips | Expectancy R | Total pips |")
        L.append("| --- | --- | --- | --- | --- | --- |")
        pt = {}
        for sym in SYMBOLS:
            ps = stats([t for t in trades if t["model"] == m and t["tp"] == tp and t["sym"] == sym])
            pt[sym] = ps
            L.append(f"| {sym} | {ps['n']} | {ps['winRate']}% | {ps['avgPips']:+.2f} | {ps['expectancyR']:+.3f} | {ps['totalPips']:+.1f} |")
        summary["byPair"][f"{m}_TP{int(tp)}"] = pt
        L.append("")

    # monthly + leave-one-pair-out for all rows with n>=30
    L.append("## 4. Robustness: monthly average pips and leave-one-pair-out average")
    L.append("")
    L.append("| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs with positive avg |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m, _ in MODELS:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            if len(base) < 30:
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
    L.append("## 5. Notes and limits")
    L.append("")
    L.append("- We test 11 models x 2 targets = 22 rows on ~18 weeks. Some rows will look good by chance; read section 4 (monthly consistency, leave-one-pair-out) and prefer rows that stay positive without their best pair.")
    L.append("- Asian range models are FX-only because the 50-pip range and 25-50 pip trading zone in the MMM notes are FX pip sizes; indices and BTCUSD ranges are far larger than 50 points.")
    L.append("- No news filter, no M/W pattern shape test, no pivot/TDI confluence, no scaling. Session times are fixed UTC, not DST-adjusted.")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / f"{PREFIX}_report.md").write_text("\n".join(L))
    (OUT / f"{PREFIX}_summary.json").write_text(json.dumps(summary, indent=2))

    B = ["BTMM / MMM segment backtests, 4 months (E8 daily + 15m), 9 watchlist pairs, SL %g pips, TP %s pips. Window weeks %s .. %s (%d weeks, last partial)." % (SL_PIPS, "/".join("%g" % t for t in TP_LIST), fdate(weeks[0]), fdate(weeks[-1]), len(weeks)),
         "Worst-case intrabar fill (SL first if both hit in one candle); gross before costs; net = avg pips - 2.",
         "Previous test: raw first-touch fade at last week high/low (M1) and breakout (M5) lost; wick-reject at LWH/LWL was near break-even at TP50 and slightly positive at TP100."]
    B.append("")
    B.append("NEW MODELS TESTED (all standalone; see report for definitions):")
    for m, desc in MODELS:
        B.append(f"- {m}: {desc}")
    B.append("")
    B.append("OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            s = summary["models"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: n={s['n']} W/L/T={s['wins']}/{s['losses']}/{s['time']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f} net2={s['netMinus2Pips']:+.2f}")
    B.append("")
    B.append("SIDE SPLIT (HIGH sells | LOW buys: n, win%, avg):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            if summary["models"][f"{m}_TP{int(tp)}"]["n"] < 20:
                continue
            h = summary["bySide"][f"{m}_TP{int(tp)}"]["HIGH"]
            l = summary["bySide"][f"{m}_TP{int(tp)}"]["LOW"]
            B.append(f"- {m} TP{int(tp)}: HIGH n={h['n']} win%={h['winRate']} avg={h['avgPips']:+.2f} | LOW n={l['n']} win%={l['winRate']} avg={l['avgPips']:+.2f}")
    B.append("")
    B.append("ROBUSTNESS (rows with n>=30; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            k = f"{m}_TP{int(tp)}"
            if k not in summary["monthly"]:
                continue
            mo = summary["monthly"][k]
            rb = summary["robust"][k]
            B.append(f"- {k}: Sep={mo['2026-09']} Oct={mo['2026-10']} Nov={mo['2026-11']} Dec={mo['2026-12']} | w/o best({rb['bestPair']})={rb['avgWithoutBestPair']:+.2f} | pos pairs={rb['positivePairs']}/{rb['pairsWithTrades']}")
    B.append("")
    B.append("TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) which of these MMM segments, if any, shows a credible edge rather than 4-month noise; (2) biggest weaknesses/data-mining risks in these 11 models; (3) which 2 models to combine or refine and how; (4) math/logic errors. Use your role format, max 200 words.")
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
