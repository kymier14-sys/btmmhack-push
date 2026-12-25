#!/usr/bin/env python3
"""ICT Judas swing backtests on 15-minute candles (E8 watchlist, same 4 months).

Models (all entries/exits on 15m candles, worst-case fill SL first, day-end time exit):

  J1_ict_judas_london  Strict ICT Judas swing rule, New York local time (DST aware):
                       Asian range = 20:00-00:00 NY; window = 00:00-05:00 NY (London
                       killzone 02:00-05:00 inside). First 15m candle in the window that
                       trades beyond the Asian high or low is the Judas swing (only the
                       first one counts). A candle must close back inside the range within
                       4 candles (1 hour, sweep candle included); then the first close
                       through the midnight open (00:00 NY) the other way triggers entry
                       at that close. A close beyond the swept side cancels the setup. One
                       setup per day.
  J2_london_judas_mss  Sweep + structure shift, London killzone in UTC: Asian range
                       00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC trading beyond the
                       Asian high/low; the first later candle (by 12:00 UTC) closing beyond
                       the opposite extreme of the sweep candle (below its low after a high
                       sweep = sell; above its high after a low sweep = buy) triggers entry
                       at its close. A close beyond the sweep extreme first cancels it.
                       One per side per day.
  J3_london_judas_reject  Simple Judas rejection in UTC: Asian range 00:00-07:00 UTC; first
                       15m candle 07:00-10:00 UTC that trades beyond the Asian high (or low)
                       and closes back inside the range -> entry at that close. One per side
                       per day.
  J4_ny_judas_mss     New York Judas sweep + structure shift in UTC: London range
                       07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle
                       in the killzone trading beyond the London high (or low); the first
                       later candle (by 17:00 UTC) closing beyond the opposite extreme of
                       the sweep candle triggers entry at its close. One per side per day.

Barriers: house grid passed on the command line (default SL 27, TP 50/100; new SL 40,
TP 100/150). Exit at the last 15m close of the UTC day if no barrier is hit.
Usage: backtest_ict_judas.py [sl_pips] [tp1,tp2] [output_prefix]
Outputs: out/<prefix>_trades.csv, _summary.json, _report.md, _brief.md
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
PREFIX = "ict_judas_default"

DAY = 86400
SL_PIPS = 27.0
TP_LIST = (50.0, 100.0)
EVAL_DAYS = 122
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
FX = ("GBPUSD", "GBPJPY", "GBPCHF")
INDICES = ("DOW", "NSDQ", "SP", "NIKKEI", "DAX")
SYMBOLS = list(PIP.keys())
ASIA_END = 420          # 07:00 UTC
LON_KZ = (420, 600)     # 07:00-10:00 UTC (London killzone)
LON_AM = (420, 720)     # 07:00-12:00 UTC
NY_KZ = (720, 900)      # 12:00-15:00 UTC (NY killzone, winter time)
NY_MSS_END = 1020       # 17:00 UTC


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


def asset_group(sym):
    if sym in FX:
        return "FX"
    if sym in INDICES:
        return "Indices"
    return "Crypto"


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


def make_trade(model, tp_req, sym, side, direction, kind, date_s, entry_ts, entry, sl, tp, exit_ts, exit_px, result):
    pip = PIP[sym]
    pips = direction * (exit_px - entry) / pip
    return {"model": model, "tp": int(tp_req), "sym": sym, "side": side,
            "dir": "long" if direction == 1 else "short", "kind": kind, "asset": asset_group(sym),
            "date": date_s, "entry_ts": entry_ts, "entry_time": ftime(entry_ts),
            "entry": entry, "sl": sl, "tp_price": tp, "exit_time": ftime(exit_ts), "exit": exit_px,
            "result": result, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
            "session": session_of(entry_ts)}


def run():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += 7 * DAY
    EVAL_FROM, EVAL_TO = first_week, now
    trades = []
    funnel = {"days": 0, "sweeps": 0, "close_back": 0, "triggers": 0}

    for sym in SYMBOLS:
        pip = PIP[sym]
        m15 = raw["symbols"][sym]["M15"]
        by_day = {}
        for k, c in enumerate(m15):
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(k)
        last_idx_of_day = {ds: idxs[-1] for ds, idxs in by_day.items()}

        # ---------------- J1: strict ICT Judas rule on New York local time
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
            if w[0]["t"] < EVAL_FROM or w[0]["t"] >= EVAL_TO:
                continue
            a_idxs = asia_c.get(dkey, [])
            if len(a_idxs) < 8 or len(w) < 4:
                continue
            a = [m15[k] for k in a_idxs]
            ah = max(c["h"] for c in a)
            al = min(c["l"] for c in a)
            mo = w[0]["o"]  # midnight open, 00:00 New York time
            funnel["days"] += 1
            sweep = None
            for idx, c in enumerate(w):
                if c["h"] > ah:
                    sweep = ("HIGH", idx, c["h"], c["l"])
                    break
                if c["l"] < al:
                    sweep = ("LOW", idx, c["l"], c["h"])
                    break
            if sweep is None:
                continue
            funnel["sweeps"] += 1
            side, s_idx, s_hi, s_lo = sweep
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
            funnel["close_back"] += 1
            trig = None
            for j in range(cb_idx + 1, len(w)):
                c = w[j]
                if side == "HIGH":
                    if c["c"] > ah:
                        break  # closed beyond the swept side again -> cancelled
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
            funnel["triggers"] += 1
            c = w[trig]
            direction = -1 if side == "HIGH" else 1
            entry = c["c"]
            utc_ds = c["t"] - c["t"] % DAY
            end_idx = last_idx_of_day[utc_ds] + 1
            for tp_req in TP_LIST:
                sl = entry - direction * SL_PIPS * pip
                tp = entry + direction * tp_req * pip
                ets, px, res = walk(m15, w_idxs[trig] + 1, direction, sl, tp, end=end_idx)
                trades.append(make_trade("J1_ict_judas_london", tp_req, sym, side, direction, "judas_mss",
                                         fdate(c["t"]), c["t"], entry, sl, tp, ets, px, res))

        # ---------------- J2 / J3 / J4: fixed UTC windows
        for ds in sorted(by_day):
            if ds < EVAL_FROM or ds >= EVAL_TO:
                continue
            idxs = by_day[ds]
            cs = [m15[k] for k in idxs]

            def add(model, tp_req, side, direction, kind, i, lvl):
                sl = lvl - direction * SL_PIPS * pip
                tp = lvl + direction * tp_req * pip
                ets, px, res = walk(cs, i + 1, direction, sl, tp)
                trades.append(make_trade(model, tp_req, sym, side, direction, kind, fdate(cs[i]["t"]),
                                         cs[i]["t"], lvl, sl, tp, ets, px, res))

            asia = [c for c in cs if mod_minute(c["t"]) < ASIA_END]
            if len(asia) >= 8:
                ah = max(c["h"] for c in asia)
                al = min(c["l"] for c in asia)
                for side, direction in (("HIGH", -1), ("LOW", 1)):
                    # J2: sweep in London killzone + close beyond sweep candle's opposite extreme
                    sweep = None
                    trig = None
                    for i, c in enumerate(cs):
                        mm = mod_minute(c["t"])
                        if sweep is None:
                            if LON_KZ[0] <= mm < LON_KZ[1]:
                                if (side == "HIGH" and c["h"] > ah) or (side == "LOW" and c["l"] < al):
                                    sweep = (i, c["h"], c["l"])
                            continue
                        if mm >= LON_AM[1]:
                            break
                        s_i, s_hi, s_lo = sweep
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
                        for tp_req in TP_LIST:
                            add("J2_london_judas_mss", tp_req, side, direction, "judas_mss", trig, cs[trig]["c"])
                    # J3: first London killzone candle beyond range that closes back inside
                    for i, c in enumerate(cs):
                        mm = mod_minute(c["t"])
                        if not (LON_KZ[0] <= mm < LON_KZ[1]):
                            continue
                        hit = (c["h"] > ah and c["c"] < ah) if side == "HIGH" else (c["l"] < al and c["c"] > al)
                        if hit:
                            for tp_req in TP_LIST:
                                add("J3_london_judas_reject", tp_req, side, direction, "judas_reject", i, c["c"])
                            break
                # J4: NY killzone sweep of the London morning range + close beyond sweep candle's opposite extreme
                lon = [c for c in cs if LON_AM[0] <= mod_minute(c["t"]) < LON_AM[1]]
                if len(lon) >= 8:
                    lh = max(c["h"] for c in lon)
                    ll = min(c["l"] for c in lon)
                    for side, direction in (("HIGH", -1), ("LOW", 1)):
                        sweep = None
                        trig = None
                        for i, c in enumerate(cs):
                            mm = mod_minute(c["t"])
                            if sweep is None:
                                if NY_KZ[0] <= mm < NY_KZ[1]:
                                    if (side == "HIGH" and c["h"] > lh) or (side == "LOW" and c["l"] < ll):
                                        sweep = (i, c["h"], c["l"])
                                continue
                            if mm >= NY_MSS_END:
                                break
                            s_i, s_hi, s_lo = sweep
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
                            for tp_req in TP_LIST:
                                add("J4_ny_judas_mss", tp_req, side, direction, "judas_mss", trig, cs[trig]["c"])

    return raw, now, weeks_in(EVAL_FROM, now), trades, funnel


def weeks_in(start_ts, end_ts):
    w, out = start_ts, []
    while w < end_ts:
        out.append(w)
        w += 7 * DAY
    return out


MODELS = [
    ("J1_ict_judas_london", "Strict ICT Judas swing rule, New York local time (DST aware): Asian range 20:00-00:00 NY; window 00:00-05:00 NY; first 15m candle in the window beyond the Asian high/low (only the first counts); close back inside the range within 4 candles; then first close through the midnight open (00:00 NY) the other way -> entry at close; close beyond swept side cancels; one setup per day"),
    ("J2_london_judas_mss", "Sweep + structure shift, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC beyond the Asian high/low; first later candle (by 12:00 UTC) closing beyond the opposite extreme of the sweep candle (below its low after a high sweep = sell; above its high after a low sweep = buy) -> entry at close; close beyond sweep extreme first cancels; one per side per day"),
    ("J3_london_judas_reject", "Simple Judas rejection, London killzone UTC: Asian range 00:00-07:00 UTC; first 15m candle 07:00-10:00 UTC that trades beyond the Asian high/low and closes back inside the range -> entry at close; one per side per day"),
    ("J4_ny_judas_mss", "New York Judas sweep + structure shift UTC: London morning range 07:00-12:00 UTC high/low; NY killzone 12:00-15:00 UTC; first candle beyond the London high/low; first later candle (by 17:00 UTC) closing beyond the opposite extreme of the sweep candle -> entry at close; one per side per day"),
]


def main():
    raw, now, weeks, trades, funnel = run()
    OUT.mkdir(parents=True, exist_ok=True)
    cols = ["model", "tp", "sym", "asset", "date", "side", "dir", "kind", "entry_time", "entry", "sl", "tp_price", "exit_time", "exit", "result", "pips", "r", "session"]
    with (OUT / f"{PREFIX}_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        wr.writeheader()
        for t in sorted(trades, key=lambda x: (x["model"], x["tp"], x["entry_ts"], x["sym"])):
            wr.writerow(t)

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "slPips": SL_PIPS,
               "tpPips": list(TP_LIST), "window": [fdate(weeks[0]), fdate(weeks[-1])],
               "funnelJ1": funnel, "models": {}, "bySide": {}, "byAsset": {}, "byPair": {}, "monthly": {}, "robust": {}}
    L = []
    L.append(f"# ICT Judas swing backtests on 15m candles: SL {SL_PIPS:g} pips, TP {'/'.join(f'{t:g}' for t in TP_LIST)} pips")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Test period: weeks {fdate(weeks[0])} to {fdate(weeks[-1])} ({len(weeks)} weeks, last partial).")
    L.append(f"- Symbols: {', '.join(SYMBOLS)} (FX: {', '.join(FX)}; Indices: {', '.join(INDICES)}; Crypto: BTCUSD). All entries and exits use 15-minute candles. J1 uses New York local time with daylight saving; J2-J4 use fixed UTC windows (no DST shift, same convention as earlier tests).")
    L.append(f"- Barriers: SL {SL_PIPS:g} pips and TP {' and '.join(f'{t:g}' for t in TP_LIST)} pips fixed from entry. Worst-case fill: stop first if one candle holds both. Exit at the last 15m close of the UTC day (TIME) if no barrier is hit. Gross before costs; net = average pips minus 2 (round-trip cost). Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.")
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
    L.append(f"- J1 setup funnel (symbol-days in the test window): days with Asian range and window = {funnel['days']}, days with a sweep = {funnel['sweeps']}, days with a close back inside within 1 hour = {funnel['close_back']}, days with a full trigger = {funnel['triggers']}.")
    L.append("")
    L.append("## 2. Side split (HIGH = sells, LOW = buys)")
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
    L.append("## 3. Asset group split (avg pips / n)")
    L.append("")
    L.append("| Model | TP | FX | Indices | Crypto |")
    L.append("| --- | --- | --- | --- | --- |")
    for m, _ in MODELS:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            cells = []
            row = {}
            for grp in ("FX", "Indices", "Crypto"):
                s = stats([t for t in base if t["asset"] == grp])
                row[grp] = s
                cells.append(f"{s['avgPips']:+.2f} / {s['n']}")
            summary["byAsset"][f"{m}_TP{int(tp)}"] = row
            L.append(f"| {m} | {int(tp)} | " + " | ".join(cells) + " |")
    L.append("")
    L.append("## 4. Robustness: monthly average pips and leave-one-pair-out (rows with n >= 20)")
    L.append("")
    L.append("| Model | TP | n | Sep | Oct | Nov | Dec | Avg pips | Avg without best pair | Pairs positive |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m, _ in MODELS:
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
    ranked = sorted([(m, tp, summary["models"][f"{m}_TP{int(tp)}"]) for m, _ in MODELS for tp in TP_LIST if summary["models"][f"{m}_TP{int(tp)}"]["n"] >= 20], key=lambda x: -x[2]["avgPips"])
    L.append("## 5. Per pair for the best rows (top 3 with n >= 20)")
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
    L.append("## 6. Notes and limits")
    L.append("")
    L.append("- ICT Judas swing rules are not identical across sources. J1 follows one strict written version (first sweep only, close back inside within 1 hour, close through the midnight open, cancel on a close beyond the swept side). J2-J4 are the common simplified forms: sweep + 15m structure shift (close beyond the sweep candle's opposite extreme) or sweep + rejection close, in fixed UTC killzones (London 07:00-10:00, New York 12:00-15:00, winter time).")
    L.append("- The PDF/ICT structural stop (beyond the swept extreme) and the ICT native target (opposite side of the Asian range, then previous day high/low) are not used here. Both parameter sets use the house fixed-pip grid so results compare with C3. A structural-stop + opposite-liquidity-target test is a separate follow-up.")
    L.append("- Entry is at the close of the confirmation candle, not on an FVG/order-block retrace as some ICT traders do. No spread/slippage beyond the 2-pip cost line, no news filter, no DST adjustment for J2-J4.")
    L.append("- Same 18 weeks, in-sample. Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / f"{PREFIX}_report.md").write_text("\n".join(L))
    (OUT / f"{PREFIX}_summary.json").write_text(json.dumps(summary, indent=2))

    B = [f"ICT Judas swing backtests on 15m, 4 months (E8), 9 watchlist pairs, SL {SL_PIPS:g} pips, TP {'/'.join(f'{t:g}' for t in TP_LIST)} pips, worst-case fill (SL first), gross before costs (net = avg - 2). Window weeks {fdate(weeks[0])} .. {fdate(weeks[-1])} ({len(weeks)} weeks, last partial)."]
    B.append("Models:")
    for m, desc in MODELS:
        B.append(f"- {m}: {desc}")
    B.append("")
    B.append("OVERALL (model TP: n, W/L/T, win%, avg pips, expR, PF, total pips, maxDD, net@2):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            s = summary["models"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: n={s['n']} W/L/T={s['wins']}/{s['losses']}/{s['time']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f} net2={s['netMinus2Pips']:+.2f}")
    B.append(f"J1 funnel: days={funnel['days']} sweeps={funnel['sweeps']} close_back={funnel['close_back']} triggers={funnel['triggers']}.")
    B.append("")
    B.append("SIDE / ASSET split (n, win%, avg pips):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            h = summary["bySide"][f"{m}_TP{int(tp)}"]["HIGH"]
            l = summary["bySide"][f"{m}_TP{int(tp)}"]["LOW"]
            ag = summary["byAsset"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: HIGH n={h['n']} win%={h['winRate']} avg={h['avgPips']:+.2f} | LOW n={l['n']} win%={l['winRate']} avg={l['avgPips']:+.2f} | FX n={ag['FX']['n']} avg={ag['FX']['avgPips']:+.2f} | Indices n={ag['Indices']['n']} avg={ag['Indices']['avgPips']:+.2f} | Crypto n={ag['Crypto']['n']} avg={ag['Crypto']['avgPips']:+.2f}")
    B.append("")
    B.append("ROBUSTNESS (rows n>=20; monthly avg pips Sep/Oct/Nov/Dec; avg without best pair; positive pairs):")
    for m, _ in MODELS:
        for tp in TP_LIST:
            k = f"{m}_TP{int(tp)}"
            if k not in summary["monthly"]:
                continue
            mo = summary["monthly"][k]
            rb = summary["robust"][k]
            B.append(f"- {k}: Sep={mo['2026-09']} Oct={mo['2026-10']} Nov={mo['2026-11']} Dec={mo['2026-12']} | w/o best({rb['bestPair']})={rb['avgWithoutBestPair']:+.2f} | pos pairs={rb['positivePairs']}/{rb['pairsWithTrades']}")
    B.append("")
    B.append("TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) Which ICT Judas variant, if any, shows a credible edge, and under which SL/TP set? (2) Is the edge in the Judas swing itself or in one side/asset group? (3) Weakest parts of how the ICT rules were coded, and what one check or change would you do next? (4) Math/logic errors. Use your role format, max 200 words.")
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
