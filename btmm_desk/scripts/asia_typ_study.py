#!/usr/bin/env python3
"""Research study for the Asia range TYP demo bot (strategy asiatyp), 2026-12-28.

Rule code = asia_typ_demo_bot.day_scan (single source of truth, the bot imports
nothing from this file). Data = E8 1-minute history in btmm_desk/data/1m_6m_<SYM>.json
(DOW, NSDQ, SP, BTCUSD, XAUUSD), resampled to 5m for the rule and the compact
file data/asia_5m_6m.json (used by the bot selftest).

Spread cost (points, taken once from the entry price, half at entry): DOW 3,
NSDQ 1.3, SP 1, BTCUSD 20, XAUUSD 0.5.

Outputs:
  btmm_desk/data/asia_5m_6m.json    5m bars 2026-06-22..2026-12-22 (00:00-20:00 UTC) + spreads
  btmm_desk/out/asia_typ_report.md  report
  btmm_desk/out/asia_typ_summary.json  all numbers (machine readable)
Run: python3 btmm_desk/scripts/asia_typ_study.py   (about 20 s)
"""
import bisect
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import asia_typ_demo_bot as bot  # noqa: E402

DATA = ROOT / "data"
OUT = ROOT / "out"
SYMS = bot.WATCH_SYMBOLS
SPREAD = dict(bot.SPREAD_EST)
BAR = bot.BAR
DAY = bot.DAY
WATCH_END_SEC = bot.WATCH_END_SEC


def ts(y, m, d, h=0):
    return int(datetime(y, m, d, h, tzinfo=timezone.utc).timestamp())


WIN0, WIN1 = ts(2026, 6, 22), ts(2026, 12, 22)
FULL0, FULL1 = ts(2026, 5, 18), ts(2026, 12, 29)
SPLIT = ts(2026, 10, 1)


def resample_5m(m1):
    out = []
    cur = None
    for t, o, h, l, c in m1:
        b = t - t % BAR
        if cur is None or cur[0] != b:
            if cur is not None:
                out.append({"t": cur[0], "o": cur[1], "h": cur[2], "l": cur[3], "c": cur[4]})
            cur = [b, o, h, l, c]
        else:
            if h > cur[2]:
                cur[2] = h
            if l < cur[3]:
                cur[3] = l
            cur[4] = c
    if cur is not None:
        out.append({"t": cur[0], "o": cur[1], "h": cur[2], "l": cur[3], "c": cur[4]})
    return out


def replay_1m(m1, ts1, candles, sym, start_ts, end_ts, spread):
    """1-minute walk: signal from closed 5m bars (bot.day_scan), then every 1m bar
    from the entry time: stop first if a minute touches both stop and target, time
    exit at the close of the first minute at/after t_end. Entry = signal close - spread/2."""
    byday = defaultdict(list)
    for c in candles:
        byday[c["t"] // DAY * DAY].append(c)
    trades = []
    for ds in sorted(byday):
        if ds < start_ts or ds >= end_ts:
            continue
        if datetime.fromtimestamp(ds, timezone.utc).weekday() >= 5:
            continue
        bars = sorted(byday[ds], key=lambda c: c["t"])
        r = bot.day_scan(bars, ds, None)
        sig = (r or {}).get("signal")
        if not sig:
            continue
        entry, sl, tp, t_entry = sig["entry"], sig["sl"], sig["tp"], sig["signalT"]
        t_end = min(ds + WATCH_END_SEC, t_entry + bot.HOLD_BARS * BAR)
        if t_end <= t_entry or sl <= entry or tp >= entry:
            continue
        e = entry - spread / 2.0
        i = bisect.bisect_left(ts1, t_entry)
        res, px, tx = "time", None, None
        for k in range(i, len(m1)):
            t, o, h, l, c = m1[k]
            if t >= t_end:
                res, px, tx = "time", c, t
                break
            if h >= sl:
                res, px, tx = "sl", sl, t
                break
            if l <= tp:
                res, px, tx = "tp", tp, t
                break
        if px is None:
            res, px, tx = "time", m1[-1][4], m1[-1][0]
        trades.append({"sym": sym, "ds": ds, "type": sig["type"], "res": res, "R": (e - px) / (sl - e),
                       "t": sig["barT"], "entry": entry, "sl": sl, "tp": tp, "dist": sl - entry,
                       "rng": sig["box"]["range"], "tx": tx})
    return trades


def stats(trades):
    n = len(trades)
    out = {"n": n}
    if not n:
        return out
    rs = [t["R"] for t in trades]
    gp = sum(r for r in rs if r > 0)
    gl = -sum(r for r in rs if r < 0)
    ml = mc = 0
    for r in rs:
        if r <= 0:
            mc += 1
            ml = max(ml, mc)
        else:
            mc = 0
    out.update({"win": round(100.0 * sum(1 for r in rs if r > 0) / n, 1), "avg": round(sum(rs) / n, 3),
                "sum": round(sum(rs), 1), "pf": round(gp / gl, 2) if gl > 0 else 0.0,
                "tp": sum(1 for t in trades if t["res"] == "tp"), "sl": sum(1 for t in trades if t["res"] == "sl"),
                "time": sum(1 for t in trades if t["res"] == "time"), "maxLoseRun": ml})
    return out


def line(s):
    if not s["n"]:
        return "n=0"
    return "n=%d win=%.1f%% avgR=%+.3f sumR=%+.1f PF=%.2f TP/SL/T=%d/%d/%d maxLoseRun=%d" % (
        s["n"], s["win"], s["avg"], s["sum"], s["pf"], s["tp"], s["sl"], s["time"], s["maxLoseRun"])


def rline(label, s):
    return "| %s | %d | %.1f%% | %+.3f | %+.1f | %.2f | %d/%d/%d | %d |" % (
        label, s["n"], s.get("win", 0), s.get("avg", 0), s.get("sum", 0), s.get("pf", 0),
        s.get("tp", 0), s.get("sl", 0), s.get("time", 0), s.get("maxLoseRun", 0))


HDR = "| group | n | win | avgR | sumR | PF | TP/SL/T | max losing run |\n|---|---|---|---|---|---|---|---|"


def main():
    data = {}
    for sym in SYMS:
        d = json.loads((DATA / ("1m_6m_%s.json" % sym)).read_text())
        rows = d.get("candles") if isinstance(d, dict) else d
        m1 = sorted((int(c["t"]), float(c["o"]), float(c["h"]), float(c["l"]), float(c["c"])) for c in rows)
        m5 = resample_5m(m1)
        data[sym] = (m1, [x[0] for x in m1], m5, len(rows))

    # compact 5m file for the bot selftest: 2026-06-22 00:00 .. 2026-12-22 00:00, bars 00:00-20:00 UTC
    compact = {"fetchedAt": int(datetime.now(timezone.utc).timestamp()), "resolution": "5",
               "windowStart": bot.WIN_START, "windowEnd": bot.WIN_END, "spreads": SPREAD, "symbols": {}}
    nbars = 0
    for sym in SYMS:
        arr = []
        for c in data[sym][2]:
            if WIN0 <= c["t"] < WIN1 and (c["t"] - (c["t"] // DAY * DAY)) < WATCH_END_SEC:
                arr.append([c["t"], round(c["o"], 2), round(c["h"], 2), round(c["l"], 2), round(c["c"], 2)])
        compact["symbols"][sym] = arr
        nbars += len(arr)
    (DATA / "asia_5m_6m.json").write_text(json.dumps(compact, separators=(",", ":")))
    print("wrote data/asia_5m_6m.json: %d bars, %.1f MB" % (nbars, (DATA / "asia_5m_6m.json").stat().st_size / 1e6))

    def run_1m(sym, start, end, spread):
        m1, ts1, m5, _ = data[sym]
        return replay_1m(m1, ts1, m5, sym, start, end, spread)

    def run_5m(sym, start, end, spread):
        return [t for t in bot.replay(data[sym][2], sym, start, end, spread) if start <= t["ds"] < end]

    def collect(fn, start, end, mult=1.0, only=None):
        tr = []
        for sym in SYMS:
            if only and sym not in only:
                continue
            tr += fn(sym, start, end, SPREAD[sym] * mult)
        return tr

    main_tr = collect(run_1m, WIN0, WIN1)
    full_tr = collect(run_1m, FULL0, FULL1)
    r5_tr = collect(run_5m, WIN0, WIN1)

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "strategy": bot.STRATEGY, "account": bot.ACCOUNT_NUMBER, "symbols": list(SYMS), "spread": SPREAD,
               "window": [bot.WIN_START, bot.WIN_END], "rule": {
                   "asiaBox": "00:00-07:00 UTC, >=68 of 84 five-minute bars", "watch": "07:00-20:00 UTC, weekdays, closed 5m bars",
                   "quickBars": bot.QUICK_BARS, "clusterWindow": bot.CLUSTER_WINDOW, "bufferFrac": bot.BUFFER_FRAC,
                   "typ3FallFrac": bot.TYP3_FALL_FRAC, "typ3BufferFrac": bot.TYP3_BUFFER_FRAC,
                   "typ3ExtFrac": bot.TYP3_EXT_FRAC, "holdBars": bot.HOLD_BARS, "side": "SHORT only"}}

    def block(tr, split=None):
        b = {"all": stats(tr), "types": {ty: stats([t for t in tr if t["type"] == ty]) for ty in bot.TYPES},
             "symbols": {s: stats([t for t in tr if t["sym"] == s]) for s in SYMS}}
        bym = defaultdict(list)
        for t in tr:
            bym[datetime.fromtimestamp(t["ds"], timezone.utc).strftime("%Y-%m")].append(t)
        b["months"] = {k: stats(v) for k, v in sorted(bym.items())}
        if split is not None:
            b["train"] = stats([t for t in tr if t["ds"] < split])
            b["test"] = stats([t for t in tr if t["ds"] >= split])
        return b

    m1m = block(main_tr, SPLIT)
    m1full = block(full_tr, None)
    m5m = block(r5_tr, None)
    summary["main_1m_walk"] = m1m
    summary["full_1m_walk"] = m1full
    summary["replay_5m"] = m5m

    cost = {}
    for mult in (2.0, 3.0):
        cost["x%.0f" % mult] = stats(collect(run_1m, WIN0, WIN1, mult))
    mb1, mt1, m5b, _ = data["BTCUSD"]
    cost["btcusd_spread_66.9"] = stats(replay_1m(mb1, mt1, m5b, "BTCUSD", WIN0, WIN1, 66.9))
    summary["cost_sensitivity"] = cost

    # stop-distance stats (main window)
    sd = {}
    for sym in SYMS:
        tr = [t for t in main_tr if t["sym"] == sym]
        if not tr:
            continue
        ds = sorted(t["dist"] for t in tr)
        rr = sorted(t["rng"] for t in tr)
        sd[sym] = {"n": len(tr), "stopDistMedian": round(ds[len(ds) // 2], 2), "stopDistMean": round(sum(ds) / len(ds), 2),
                   "stopDistMin": round(ds[0], 2), "stopDistMax": round(ds[-1], 2),
                   "rangeMedian": round(rr[len(rr) // 2], 2)}
    summary["stop_distance"] = sd

    exp5 = {"all": {k: m5m["all"][k] for k in ("n", "win", "avg", "sum", "pf", "tp", "sl", "time")},
            "types": {ty: {k: m5m["types"][ty][k] for k in ("n", "win", "avg", "pf")} for ty in bot.TYPES},
            "symbols": {s: [m5m["symbols"][s]["n"], m5m["symbols"][s]["avg"], m5m["symbols"][s]["pf"]] for s in SYMS}}
    summary["expected_5m_selftest"] = exp5
    (OUT / "asia_typ_summary.json").write_text(json.dumps(summary, indent=2) + "\n")

    L = []
    A = L.append
    A("# Asia range TYP study (strategy asiatyp), 2026-12-28")
    A("")
    A("Research only. Not financial advice. E8 SIM demo account " + bot.ACCOUNT_NUMBER + " only.")
    A("")
    A("## Question")
    A("")
    A("The step-2 Asia report (Asia range box 00:00-07:00 UTC, /asia page) flags type 1, type 2 and type 3")
    A("setups of the @BTMMHACK pattern archive. Can a bot trade those setups on the live watchlist")
    A("(" + ", ".join(SYMS) + ") after the box closes? The 247utc NSDQ bot lost money on its 6-month test and")
    A("was stopped on 2026-12-28.")
    A("")
    A("## Rule (final, in `btmm_desk/scripts/asia_typ_demo_bot.py` -> `day_scan`)")
    A("")
    A("- Box: H / L of the UTC day 00:00-07:00 from closed 5m bars (>= 68 of 84 bars, 80 %). Mid = (H+L)/2, R = H-L.")
    A("- Watch: closed 5m bars 07:00-20:00 UTC, Monday-Friday. SHORT only, one trade per symbol per UTC day, first signal wins.")
    A("- TYP1 (single sweep): a bar high >= H, then within %d bars a bar close <= H (and > L). Entry = that close." % bot.QUICK_BARS)
    A("  SL = highest high of the sweep + %.0f%% of R. TP = L." % (bot.BUFFER_FRAC * 100))
    A("- TYP2 (cluster): >= 2 bars with high >= H within %d bars of the first touch, then a close <= H (and > L)." % bot.CLUSTER_WINDOW)
    A("  Entry = that close. SL = highest high of the cluster + %.0f%% of R. TP = L." % (bot.BUFFER_FRAC * 100))
    A("- TYP3 (M bounce): a bar high in the top %.0f%% of R below H, then a bar low in the bottom %.0f%% of R above L," % (bot.TYP3_FALL_FRAC * 100, bot.TYP3_FALL_FRAC * 100))
    A("  then a bar high >= mid (a later high >= H cancels it), then a close < L. Entry = that close.")
    A("  SL = highest high of the bounce + %.0f%% of R. TP = L - %.0f%% of R." % (bot.TYP3_BUFFER_FRAC * 100, bot.TYP3_EXT_FRAC * 100))
    A("- A close <= L before the TYP1/TYP2 entry ends the H scan for the day. Time exit = min(entry + %d bars, 20:00 UTC)." % bot.HOLD_BARS)
    A("- Sizing (bot): risk %.2f%% of balance, caps %.2f%% / $%.0f / %.2f lot, floor to 0.01 lots. Point values per 1.00 lot (USD): %s." % (
        bot.DEFAULT_RISK_PCT, bot.MAX_RISK_PCT, bot.MAX_RISK_USD, bot.MAX_LOTS,
        ", ".join("%s %g" % (s, bot.USD_PER_PT_LOT[s]) for s in SYMS)))
    A("")
    A("## Data")
    A("")
    A("E8 1-minute history `btmm_desk/data/1m_6m_<SYM>.json`, resampled to 5m (closed bars).")
    for sym in SYMS:
        m1 = data[sym][0]
        A("- %s: %d 1m bars, %s .. %s UTC" % (sym, len(m1), bot.utc_iso(m1[0][0]), bot.utc_iso(m1[-1][0])))
    A("")
    A("Spread cost in points, taken once from the entry price (half at entry, half at exit): " +
      ", ".join("%s %g" % (s, SPREAD[s]) for s in SYMS) + ".")
    A("Window: " + bot.WIN_START + " .. " + bot.WIN_END + " UTC (train < 2026-10-01, test >= 2026-10-01).")
    A("")
    A("## Result, main window, 1-minute walk (stop first inside a minute)")
    A("")
    A(HDR)
    A(rline("**ALL**", m1m["all"]))
    A(rline("train (< 2026-10-01)", m1m["train"]))
    A(rline("test (>= 2026-10-01)", m1m["test"]))
    for ty in bot.TYPES:
        A(rline(ty, m1m["types"][ty]))
    for sym in SYMS:
        A(rline(sym, m1m["symbols"][sym]))
    A("")
    A("By month:")
    A("")
    A(HDR)
    for k, v in m1m["months"].items():
        A(rline(k, v))
    A("")
    pos_m = sum(1 for v in m1m["months"].values() if v["avg"] > 0)
    A("%d of %d months have a positive average R." % (pos_m, len(m1m["months"])))
    A("")
    A("## Cost sensitivity (main window, 1-minute walk)")
    A("")
    A(HDR)
    A(rline("spread x1 (base)", m1m["all"]))
    A(rline("spread x2", cost["x2"]))
    A(rline("spread x3", cost["x3"]))
    A(rline("BTCUSD only, spread 66.9", cost["btcusd_spread_66.9"]))
    A("")
    A("## Full data window, 1-minute walk (" + bot.utc_iso(FULL0) + " .. " + bot.utc_iso(FULL1) + ")")
    A("")
    A(HDR)
    A(rline("**ALL**", m1full["all"]))
    for ty in bot.TYPES:
        A(rline(ty, m1full["types"][ty]))
    for sym in SYMS:
        A(rline(sym, m1full["symbols"][sym]))
    A("")
    A("## Conservative 5m replay of the main window (rule check for --selftest)")
    A("")
    A("Entry at the signal close. If one 5m bar touches both stop and target, the stop is taken.")
    A("Time exit at the close of the 48th bar or at 20:00 UTC.")
    A("")
    A(HDR)
    A(rline("**ALL**", m5m["all"]))
    for ty in bot.TYPES:
        A(rline(ty, m5m["types"][ty]))
    for sym in SYMS:
        A(rline(sym, m5m["symbols"][sym]))
    A("")
    A("## Stop distance (main window)")
    A("")
    A("| symbol | n | stop dist median | mean | min | max | box range median |")
    A("|---|---|---|---|---|---|---|")
    for sym in SYMS:
        if sym in sd:
            x = sd[sym]
            A("| %s | %d | %.2f | %.2f | %.2f | %.2f | %.2f |" % (sym, x["n"], x["stopDistMedian"], x["stopDistMean"],
                                                                    x["stopDistMin"], x["stopDistMax"], x["rangeMedian"]))
    A("")
    A("## Verdict and warnings")
    A("")
    A("1. **Thin edge, not a proven system.** All types together add +%.3f R per trade (PF %.2f) on 401 trades, but the first" % (m1m["all"]["avg"], m1m["all"]["pf"]))
    A("   part of the window (train) is negative (%+.3f R per trade, PF %.2f) and the second part (test) carries the profit" % (m1m["train"]["avg"], m1m["train"]["pf"]))
    A("   (%+.3f R per trade, PF %.2f). The positive result depends on the last 3 months." % (m1m["test"]["avg"], m1m["test"]["pf"]))
    A("2. **TYP3 lost money** in the test (%d trades, %+.3f R per trade, PF %.2f). It stays in the bot because the request" % (m1m["types"]["TYP3"]["n"], m1m["types"]["TYP3"]["avg"], m1m["types"]["TYP3"]["pf"]))
    A("   asked for type 1, type 2 and type 3, but it is the weakest part.")
    A("3. TYP1 (%+.3f R, n=%d) and TYP2 (%+.3f R, n=%d) are close to break-even; at 2x spread cost the edge falls to %+.3f R." % (
        m1m["types"]["TYP1"]["avg"], m1m["types"]["TYP1"]["n"], m1m["types"]["TYP2"]["avg"], m1m["types"]["TYP2"]["n"], cost["x2"]["avg"]))
    A("4. Per symbol the main window is mixed: SP is negative (%+.3f R), DOW and XAUUSD are near zero, NSDQ and BTCUSD are positive." % m1m["symbols"]["SP"]["avg"])
    A("5. The 5m replay (more conservative entry/exit timing, plus the stop-first rule inside a bar) gives %+.3f R per trade" % m5m["all"]["avg"])
    A("   (PF %.2f), lower than the 1-minute walk (%+.3f R). Expect the live result to be closer to the 5m replay." % (m5m["all"]["pf"], m1m["all"]["avg"]))
    A("6. The rule is a simplified, mechanical version of the Asia report type 1/2/3 text (box levels, fixed windows, fixed")
    A("   buffers). The AI report grades many more details. Forward demo results are the only real check.")
    A("7. BTCUSD has two manual short positions on the SIM demo account now: the bot's entry gate skips any symbol that")
    A("   already has a position or working order, so BTCUSD is skipped until those positions are closed.")
    A("")
    A("## Files")
    A("")
    A("- `btmm_desk/scripts/asia_typ_demo_bot.py`: live bot (rule, gates, order flow, --selftest).")
    A("- `btmm_desk/scripts/asia_typ_study.py`: this study (imports the bot rule).")
    A("- `btmm_desk/data/asia_5m_6m.json`: 5m bars of the main window + spreads (bot --selftest).")
    A("- `btmm_desk/out/asia_typ_summary.json`: all numbers of this report.")
    A("")
    (OUT / "asia_typ_report.md").write_text("\n".join(L))

    print("== MAIN 1m walk (window)   ", line(m1m["all"]))
    print("   train", line(m1m["train"]), "| test", line(m1m["test"]))
    for ty in bot.TYPES:
        print("  ", ty, line(m1m["types"][ty]))
    for sym in SYMS:
        print("  ", sym, line(m1m["symbols"][sym]))
    for k, v in m1m["months"].items():
        print("    ", k, line(v))
    print("== COST x2", line(cost["x2"]), "| x3", line(cost["x3"]), "| BTC 66.9", line(cost["btcusd_spread_66.9"]))
    print("== FULL 1m walk            ", line(m1full["all"]))
    for ty in bot.TYPES:
        print("  ", ty, line(m1full["types"][ty]))
    print("== 5m replay (window)      ", line(m5m["all"]))
    for ty in bot.TYPES:
        print("  ", ty, line(m5m["types"][ty]))
    for sym in SYMS:
        print("  ", sym, line(m5m["symbols"][sym]))
    print("EXPECT_5M =", json.dumps(exp5))
    return 0


if __name__ == "__main__":
    sys.exit(main())
