#!/usr/bin/env python3
"""Focused stress test of the best MMM segment from backtest_mmm.py:
C3 ADR exhaustion rejection.

Setup: ADR(14) = mean of the last 14 completed daily ranges. Band = day open
+/- 1 x ADR(14). A 15m candle pokes beyond the upper band and closes back
below it -> sell at the candle close (or pokes below the lower band and closes
back above it -> buy at the close). SL 27 pips, TP 50 / 100, day-end time exit.

Adds tags (session, 3DC day, EMA200(15m) side, poke depth) and tests filters
and combinations on the same 4-month sample, plus the 3-trades-per-day cap.
Outputs: out/adr_focus_trades.csv, adr_focus_summary.json, adr_focus_report.md, adr_focus_brief.md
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
PREFIX = "adr_focus"
DAY = 86400
SL_PIPS = 27.0
TP_LIST = (50.0, 100.0)
EVAL_DAYS = 122
PIP = {"DOW": 1.0, "NSDQ": 1.0, "SP": 1.0, "NIKKEI": 1.0, "DAX": 1.0, "BTCUSD": 1.0,
       "GBPUSD": 0.0001, "GBPJPY": 0.01, "GBPCHF": 0.0001}
SYMBOLS = list(PIP.keys())


def week_start(ts):
    d = ts - ts % DAY
    return d - ((d // DAY + 4) % 7) * DAY


def fdate(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def ftime(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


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


def classify_3dc(days):
    tags, run_dir, run_count = [], None, 0
    for i, d in enumerate(days):
        if i == 0:
            tags.append("Reset/Pause")
            continue
        p = days[i - 1]
        if d["c"] > p["h"]:
            run_count = min(run_count + 1, 3) if run_dir == "up" else 1
            run_dir, tag = "up", None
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
        tags.append(tag)
    return tags


def main():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += 7 * DAY
    rows = []
    for sym in SYMBOLS:
        pip = PIP[sym]
        days = sorted(raw["symbols"][sym]["D"], key=lambda d: d["t"])
        m15 = raw["symbols"][sym]["M15"]
        tags = classify_3dc(days)
        dindex = {d["t"]: k for k, d in enumerate(days)}
        adr = {}
        for k, d in enumerate(days):
            if k >= 14:
                adr[d["t"]] = sum(days[j]["h"] - days[j]["l"] for j in range(k - 14, k)) / 14.0
        closes = [c["c"] for c in m15]
        e200 = ema_series(closes, 200)
        gidx = {c["t"]: i for i, c in enumerate(m15)}
        by_day = {}
        for c in m15:
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(c)

        for ds in sorted(by_day):
            if ds < first_week or ds >= now:
                continue
            d = days[dindex.get(ds, -1)] if ds in dindex else None
            if d is None or ds not in adr:
                continue
            a14 = adr[ds]
            dopen = d["o"]
            up, dn = dopen + a14, dopen - a14
            cs = by_day[ds]
            tag3 = tags[dindex[ds]]
            for side in ("HIGH", "LOW"):
                sig = None
                for i, c in enumerate(cs):
                    if side == "HIGH":
                        if c["h"] > up and c["c"] < up:
                            sig = i
                            break
                    else:
                        if c["l"] < dn and c["c"] > dn:
                            sig = i
                            break
                if sig is None:
                    continue
                c = cs[sig]
                direction = -1 if side == "HIGH" else 1
                entry = c["c"]
                poke = ((c["h"] - up) if side == "HIGH" else (dn - c["l"])) / pip
                back = ((up - c["c"]) if side == "HIGH" else (c["c"] - dn)) / pip
                g = gidx[c["t"]]
                ema_align = (entry < e200[g]) if side == "HIGH" else (entry > e200[g])
                for tp_req in TP_LIST:
                    sl = entry + (SL_PIPS * pip if direction == -1 else -SL_PIPS * pip)
                    tp = entry + (-tp_req * pip if direction == -1 else tp_req * pip)
                    res, ex_ts, ex_px = None, None, None
                    for j in range(sig + 1, len(cs)):
                        x = cs[j]
                        hsl = x["l"] <= sl if direction == 1 else x["h"] >= sl
                        htp = x["h"] >= tp if direction == 1 else x["l"] <= tp
                        if hsl:
                            res, ex_ts, ex_px = "SL", x["t"], sl
                            break
                        if htp:
                            res, ex_ts, ex_px = "TP", x["t"], tp
                            break
                    if res is None:
                        res, ex_ts, ex_px = "TIME", cs[-1]["t"], cs[-1]["c"]
                    pips = direction * (ex_px - entry) / pip
                    rows.append({
                        "sym": sym, "tp": int(tp_req), "date": fdate(ds), "side": side,
                        "dir": "long" if direction == 1 else "short", "entry_time": ftime(c["t"]),
                        "entry": entry, "sl": sl, "tp_price": tp, "exit_time": ftime(ex_ts), "exit": ex_px,
                        "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                        "session": session_of(c["t"]), "tag_3dc": tag3, "ema_align": ema_align,
                        "poke_pips": round(poke, 1), "back_pips": round(back, 1),
                        "hour_utc": datetime.fromtimestamp(c["t"], timezone.utc).hour,
                    })
    return rows, first_week, now


VARIANTS = [
    ("V0_all", "C3 on all 9 pairs, all hours", lambda t: True),
    ("V1_london_ny", "C3, London + New York hours only (07:00-20:00 UTC)", lambda t: t["session"] in ("London", "New York")),
    ("V2_core_pairs", "C3 without NIKKEI and BTCUSD (the two losing pairs)", lambda t: t["sym"] not in ("NIKKEI", "BTCUSD")),
    ("V3_core_session", "C3 without NIKKEI/BTCUSD + London/NY hours", lambda t: t["sym"] not in ("NIKKEI", "BTCUSD") and t["session"] in ("London", "New York")),
    ("V4_ema200_align", "C3 only when price is on the EMA200 side of the trade (sell below EMA200, buy above it)", lambda t: t["ema_align"]),
    ("V5_3dc_not_day2", "C3 with 3DC tag Day 1 or Day 3 (skip Day 2 continuation)", lambda t: t["tag_3dc"] in ("Day 1", "Day 3")),
]


def stats(ts):
    n = len(ts)
    if n == 0:
        return {"n": 0, "wins": 0, "losses": 0, "time": 0, "winRate": 0.0, "avgPips": 0.0, "expectancyR": 0.0, "profitFactor": 0.0, "totalPips": 0.0, "maxDD": 0.0, "netMinus2Pips": 0.0}
    pips = [t["pips"] for t in ts]
    w = [p for p in pips if p > 0]
    l = [p for p in pips if p < 0]
    ordered = sorted(ts, key=lambda t: (t["exit_time"], t["sym"]))
    cum = peak = dd = 0.0
    for t in ordered:
        cum += t["pips"]
        peak = max(peak, cum)
        dd = min(dd, cum - peak)
    pf = (sum(w) / abs(sum(l))) if l and sum(l) != 0 else (999.0 if w else 0.0)
    return {"n": n, "wins": sum(1 for t in ts if t["result"] == "TP"), "losses": sum(1 for t in ts if t["result"] == "SL"),
            "time": sum(1 for t in ts if t["result"] == "TIME"), "winRate": round(100.0 * sum(1 for t in ts if t["result"] == "TP") / n, 1),
            "avgPips": round(statistics.mean(pips), 2), "expectancyR": round(statistics.mean(pips) / SL_PIPS, 3),
            "profitFactor": round(pf, 2), "totalPips": round(sum(pips), 1), "maxDD": round(dd, 1), "netMinus2Pips": round(statistics.mean(pips) - 2.0, 2)}


def cap_day(ts, cap=3):
    cnt, out = {}, []
    for t in sorted(ts, key=lambda x: (x["entry_time"], x["sym"])):
        d = t["date"]
        if cnt.get(d, 0) < cap:
            out.append(t)
            cnt[d] = cnt.get(d, 0) + 1
    return out


def main():
    rows, first_week, now = main_run()
    OUT.mkdir(parents=True, exist_ok=True)
    cols = ["sym", "tp", "date", "side", "dir", "entry_time", "entry", "sl", "tp_price", "exit_time", "exit", "result", "pips", "r", "session", "tag_3dc", "ema_align", "poke_pips", "back_pips", "hour_utc"]
    with (OUT / f"{PREFIX}_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        wr.writeheader()
        for t in rows:
            wr.writerow(t)

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "variants": {}}
    L = []
    L.append(f"# C3 ADR exhaustion rejection: focused stress test (4 months, E8 15m data, SL {SL_PIPS:g}, TP {'/'.join(f'{t:g}' for t in TP_LIST)})")
    L.append("")
    L.append(f"- Generated {summary['generatedAt']} UTC. Test period starts week of {fdate(first_week)}; data ends {ftime(now)}.")
    L.append(f"- Setup: ADR(14) = mean of the last 14 completed daily ranges (high-low). Band = day open +/- 1x ADR(14). Sell when a 15m candle trades above the upper band and closes back below it; buy when a candle trades below the lower band and closes back above it. Entry at that candle close, SL {SL_PIPS:g} pips, TP {' or '.join(f'{t:g}' for t in TP_LIST)} pips, time exit at the last 15m close of the day. First signal per side per day per pair.")
    L.append("- Gross before costs; net = average pips minus 2 (round-trip cost). Worst case intrabar: stop counts first if one candle holds both barriers after entry.")
    L.append("")
    L.append("## 1. Base model and filter variants")
    L.append("")
    L.append("| Variant | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD | Net after 2 pips |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for key, desc, pred in VARIANTS:
        for tp in TP_LIST:
            ts = [t for t in rows if t["tp"] == tp and pred(t)]
            s = stats(ts)
            summary["variants"][f"{key}_TP{int(tp)}"] = s
            L.append(f"| {key} | {int(tp)} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} | {s['netMinus2Pips']:+.2f} |")
    L.append("")
    L.append("Variant descriptions:")
    for key, desc, _ in VARIANTS:
        L.append(f"- **{key}**: {desc}")
    L.append("")
    L.append("## 2. 3-trades-per-day cap portfolio (time order, UTC day)")
    L.append("")
    L.append("| Variant | TP | Signals | Kept | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for key, desc, pred in VARIANTS[:4]:
        for tp in TP_LIST:
            base = [t for t in rows if t["tp"] == tp and pred(t)]
            kept = cap_day(base, 3)
            s = stats(kept)
            summary["variants"][f"{key}_TP{int(tp)}_cap3"] = {"signals": len(base), **s}
            L.append(f"| {key} | {int(tp)} | {len(base)} | {s['n']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} |")
    L.append("")
    L.append("## 3. Base C3 breakdowns (TP 100)")
    L.append("")
    base = [t for t in rows if t["tp"] == 100]
    def group(title, keyfn, order):
        L.append(f"**{title}**")
        L.append("")
        L.append("| Group | Trades | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |")
        L.append("| --- | --- | --- | --- | --- | --- | --- |")
        for k in order:
            s = stats([t for t in base if keyfn(t) == k])
            if s["n"] == 0:
                continue
            summary["variants"].setdefault("breakdown", {}).setdefault(title, {})[k] = s
            L.append(f"| {k} | {s['n']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} |")
        L.append("")
    group("By pair", lambda t: t["sym"], SYMBOLS)
    group("By side", lambda t: "HIGH (sell at upper band)" if t["side"] == "HIGH" else "LOW (buy at lower band)", ["HIGH (sell at upper band)", "LOW (buy at lower band)"])
    group("By session (UTC)", lambda t: t["session"], ["London", "New York", "Asia/Other"])
    group("By 3DC tag", lambda t: t["tag_3dc"], ["Day 1", "Day 2", "Day 3", "Reset/Pause"])
    group("By month", lambda t: t["date"][:7], sorted({t["date"][:7] for t in base}))
    group("By EMA200 alignment", lambda t: "with EMA200" if t["ema_align"] else "against EMA200", ["with EMA200", "against EMA200"])
    # poke depth buckets
    def poke_bucket(t):
        p = t["poke_pips"]
        if p < 5: return "<5 pips beyond band"
        if p < 15: return "5-15 pips beyond band"
        if p < 30: return "15-30 pips beyond band"
        return ">=30 pips beyond band"
    group("By poke depth beyond band", poke_bucket, ["<5 pips beyond band", "5-15 pips beyond band", "15-30 pips beyond band", ">=30 pips beyond band"])
    L.append("## 4. Notes")
    L.append("")
    L.append("- Filters V1-V5 are in-sample refinements on the same 18 weeks. They can be overfit. Use V0 (all pairs, all hours) as the baseline finding; the filters show where the edge is concentrated, not a guarantee.")
    L.append("- NIKKEI and BTCUSD were negative for C3 in this period; DOW was flat at TP100. FX pairs, NSDQ, SP and DAX were positive at both targets.")
    L.append("- Session hours are fixed UTC (no DST). The 3DC tag is the deterministic body-close classifier from backtest_lwhl.py.")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / f"{PREFIX}_report.md").write_text("\n".join(L))
    (OUT / f"{PREFIX}_summary.json").write_text(json.dumps(summary, indent=2))

    B = [f"C3 ADR exhaustion rejection stress test (same 4-month sample, E8 15m, SL {SL_PIPS:g}, TP {'/'.join(f'{t:g}' for t in TP_LIST)}, worst-case fill, gross before costs).",
         "Setup: ADR(14) band = day open +/- 1x ADR(14); 15m candle pokes beyond band and closes back inside -> entry at close; first signal per side per day per pair; day-end time exit."]
    for key, desc, pred in VARIANTS:
        for tp in TP_LIST:
            s = summary["variants"][f"{key}_TP{int(tp)}"]
            B.append(f"- {key} TP{int(tp)}: n={s['n']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f} net2={s['netMinus2Pips']:+.2f}")
    for key, desc, pred in VARIANTS[:4]:
        for tp in TP_LIST:
            s = summary["variants"][f"{key}_TP{int(tp)}_cap3"]
            B.append(f"- {key} TP{int(tp)} cap3: signals={s['signals']} kept={s['n']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f}")
    for gname in ("By pair", "By session (UTC)", "By 3DC tag", "By month", "By EMA200 alignment", "By poke depth beyond band"):
        tbl = summary["variants"].get("breakdown", {}).get(gname, {})
        B.append(f"{gname} TP100: " + " | ".join(f"{k}: n={v['n']} win%={v['winRate']} avg={v['avgPips']:+.2f}" for k, v in tbl.items()))
    B.append("TASK FOR GEMINI: review C3 (and the earlier mmm models if helpful). Is C3 a credible edge or 4-month data mining? What is the biggest risk in how it is defined/measured? Which filter(s) would you keep or drop, and what one forward test would confirm it? Use your role format, max 200 words.")
    (OUT / f"{PREFIX}_brief.md").write_text("\n".join(B))
    print("\n".join(L[:70]))
    print(f"\n--- written out/{PREFIX}_trades.csv, {PREFIX}_summary.json, {PREFIX}_report.md, {PREFIX}_brief.md")
    return 0


def main_run():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += 7 * DAY
    rows = []
    for sym in SYMBOLS:
        pip = PIP[sym]
        days = sorted(raw["symbols"][sym]["D"], key=lambda d: d["t"])
        m15 = raw["symbols"][sym]["M15"]
        tags = classify_3dc(days)
        dindex = {d["t"]: k for k, d in enumerate(days)}
        adr = {}
        for k, d in enumerate(days):
            if k >= 14:
                adr[d["t"]] = sum(days[j]["h"] - days[j]["l"] for j in range(k - 14, k)) / 14.0
        closes = [c["c"] for c in m15]
        e200 = ema_series(closes, 200)
        gidx = {c["t"]: i for i, c in enumerate(m15)}
        by_day = {}
        for c in m15:
            by_day.setdefault(c["t"] - c["t"] % DAY, []).append(c)
        for ds in sorted(by_day):
            if ds < first_week or ds >= now:
                continue
            if ds not in dindex or ds not in adr:
                continue
            d = days[dindex[ds]]
            a14 = adr[ds]
            dopen = d["o"]
            up, dn = dopen + a14, dopen - a14
            cs = by_day[ds]
            tag3 = tags[dindex[ds]]
            for side in ("HIGH", "LOW"):
                sig = None
                for i, c in enumerate(cs):
                    if side == "HIGH":
                        if c["h"] > up and c["c"] < up:
                            sig = i
                            break
                    else:
                        if c["l"] < dn and c["c"] > dn:
                            sig = i
                            break
                if sig is None:
                    continue
                c = cs[sig]
                direction = -1 if side == "HIGH" else 1
                entry = c["c"]
                poke = ((c["h"] - up) if side == "HIGH" else (dn - c["l"])) / pip
                back = ((up - c["c"]) if side == "HIGH" else (c["c"] - dn)) / pip
                g = gidx[c["t"]]
                ema_align = (entry < e200[g]) if side == "HIGH" else (entry > e200[g])
                for tp_req in TP_LIST:
                    sl = entry + (SL_PIPS * pip if direction == -1 else -SL_PIPS * pip)
                    tp = entry + (-tp_req * pip if direction == -1 else tp_req * pip)
                    res = None
                    ex_ts = ex_px = None
                    for j in range(sig + 1, len(cs)):
                        x = cs[j]
                        hsl = x["l"] <= sl if direction == 1 else x["h"] >= sl
                        htp = x["h"] >= tp if direction == 1 else x["l"] <= tp
                        if hsl:
                            res, ex_ts, ex_px = "SL", x["t"], sl
                            break
                        if htp:
                            res, ex_ts, ex_px = "TP", x["t"], tp
                            break
                    if res is None:
                        res, ex_ts, ex_px = "TIME", cs[-1]["t"], cs[-1]["c"]
                    pips = direction * (ex_px - entry) / pip
                    rows.append({
                        "sym": sym, "tp": int(tp_req), "date": fdate(ds), "side": side,
                        "dir": "long" if direction == 1 else "short", "entry_time": ftime(c["t"]),
                        "entry": entry, "sl": sl, "tp_price": tp, "exit_time": ftime(ex_ts), "exit": ex_px,
                        "result": res, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
                        "session": session_of(c["t"]), "tag_3dc": tag3, "ema_align": ema_align,
                        "poke_pips": round(poke, 1), "back_pips": round(back, 1),
                        "hour_utc": datetime.fromtimestamp(c["t"], timezone.utc).hour,
                    })
    return rows, first_week, now


if __name__ == "__main__":
    if len(sys.argv) > 1:
        SL_PIPS = float(sys.argv[1])
    if len(sys.argv) > 2:
        TP_LIST = tuple(float(x) for x in sys.argv[2].split(","))
    if len(sys.argv) > 3:
        PREFIX = sys.argv[3]
    sys.exit(main())
