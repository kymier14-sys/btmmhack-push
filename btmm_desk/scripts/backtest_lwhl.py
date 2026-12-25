#!/usr/bin/env python3
"""BTMM backtest: trades at last week's high / low (LWH / LWL) for the watchlist.

Reads btmm_desk/data/e8_watchlist.json (run fetch_e8_data.py first).
Outputs in btmm_desk/out/:
  backtest_trades.csv   every simulated trade
  backtest_summary.json machine-readable results
  backtest_report.md    tables and notes
  backtest_brief.md     compact brief for Gemini's red-team review

Rules anchored to the MMM notes (Steve Mauro) and the desk rules:
  * Levels: last week high/low from E8 daily candles, week = Sunday 00:00 UTC.
  * Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.
  * Stop loss 27 pips, take profit 50 or 100 pips, both simulated.
  * Max 3 trades per day checked with a portfolio cap.
  * ADR(14) = mean of the last 14 completed daily ranges; 3x ADR = day open +/- 3*ADR(14).
  * 3DC tag by body close against the prior day high/low (rule in classify_3dc).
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

WEEK = 604800
DAY = 86400
SL_PIPS = 27.0
TP_LIST = (50.0, 100.0)
EVAL_DAYS = 122  # ~4 months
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


def session_of(ts):
    h = datetime.fromtimestamp(ts, timezone.utc).hour
    if 7 <= h < 13:
        return "London"
    if 13 <= h < 21:
        return "New York"
    return "Asia/Other"


def classify_3dc(days):
    """Deterministic 3-Day Cycle tag per daily candle, from body closes only.

    Day 1 / Day 2 / Day 3 = 1st / 2nd / 3rd day of a run of closes beyond the
    prior day's high (up run) or low (down run).
    Failed breakout: price traded beyond the prior day's high or low but the
    body closed back inside the prior day's range.
      - after a 2-3 day run -> Day 3 (exhaustion / reversal trap)
      - otherwise -> Day 1 (failed breakout starts the count)
    Inside day (no break of prior day range):
      - after a 2-3 day run -> Day 3 (inside-day pause)
      - otherwise -> Reset/Pause
    Any Day 3 closes the count.
    """
    tags = []
    run_dir, run_count = None, 0
    for i, d in enumerate(days):
        if i == 0:
            tags.append("Reset/Pause")
            continue
        p = days[i - 1]
        close, high, low = d["c"], d["h"], d["l"]
        if close > p["h"]:
            run_count = min(run_count + 1, 3) if run_dir == "up" else 1
            run_dir = "up"
            tag = f"Day {run_count}"
        elif close < p["l"]:
            run_count = min(run_count + 1, 3) if run_dir == "down" else 1
            run_dir = "down"
            tag = f"Day {run_count}"
        else:
            failed = high > p["h"] or low < p["l"]
            if failed:
                tag = "Day 3" if run_count >= 2 else "Day 1"
            else:
                tag = "Day 3" if run_count >= 2 else "Reset/Pause"
            run_dir, run_count = None, 0
        if tag == "Day 3":
            run_dir, run_count = None, 0
        tags.append(tag)
    return tags


def simulate_after_entry(cs, start_idx, direction, entry, sl, tp):
    """Walk candles from start_idx. Both barriers in one candle -> SL (worst case)."""
    for j in range(start_idx, len(cs)):
        c = cs[j]
        if direction == 1:
            hit_sl, hit_tp = c["l"] <= sl, c["h"] >= tp
        else:
            hit_sl, hit_tp = c["h"] >= sl, c["l"] <= tp
        if hit_sl:
            return j, sl, "SL"
        if hit_tp:
            return j, tp, "TP"
    last = cs[-1]
    return len(cs) - 1, last["c"], "TIME"


def simulate_touch(cs, i, direction, level, sl, tp):
    """Entry at the level inside candle i. In candle i only the stop can count
    (worst case); targets are checked from the next candle."""
    c = cs[i]
    if (direction == 1 and c["l"] <= sl) or (direction == -1 and c["h"] >= sl):
        return i, sl, "SL"
    j, px, res = simulate_after_entry(cs, i + 1, direction, level, sl, tp)
    return j, px, res


def first_touch_idx(cs, level, side):
    for i, c in enumerate(cs):
        if side == "HIGH" and c["h"] >= level:
            return i
        if side == "LOW" and c["l"] <= level:
            return i
    return None


def alert_rule_entries(cs, level, side, cut_pips, pip):
    """Entries per the alerts state machine: first touch, then new touch only
    after price went more than cut pips beyond the level."""
    cut = cut_pips * pip
    state, out = "ARMED", []
    for i, c in enumerate(cs):
        touch = c["l"] <= level <= c["h"]
        beyond = c["h"] > level + cut if side == "HIGH" else c["l"] < level - cut
        if state == "ARMED":
            if touch:
                out.append((i, "touch"))
                state = "FIRED"
            if beyond:
                state = "BEYOND"
        elif state == "FIRED":
            if beyond:
                state = "BEYOND"
        else:  # BEYOND
            if touch:
                out.append((i, "retest"))
                state = "FIRED"
            if beyond:
                state = "BEYOND"
    return out


def wick_reject_idx(cs, level, side):
    """First candle that pokes beyond the level but closes back on the inside."""
    for i, c in enumerate(cs):
        if side == "HIGH" and c["h"] > level and c["c"] < level:
            return i
        if side == "LOW" and c["l"] < level and c["c"] > level:
            return i
    return None


def mk_trade(model, tp_req, sym, side, direction, kind, week_ts, cs, entry_i, entry, sl, tp, exit_i, exit_px, result, tags):
    pip = PIP[sym]
    pips = direction * (exit_px - entry) / pip
    return {
        "model": model, "tp": int(tp_req), "sym": sym, "side": side,
        "dir": "long" if direction == 1 else "short", "kind": kind,
        "week": fdate(week_ts), "entry_ts": cs[entry_i]["t"], "entry_time": ftime(cs[entry_i]["t"]),
        "entry": entry, "sl": sl, "tp_price": tp,
        "exit_ts": cs[exit_i]["t"], "exit_time": ftime(cs[exit_i]["t"]), "exit": exit_px,
        "result": result, "pips": round(pips, 1), "r": round(pips / SL_PIPS, 3),
        "tag_3dc": tags.get("3dc", "?"), "session": session_of(cs[entry_i]["t"]),
        "hour_utc": datetime.fromtimestamp(cs[entry_i]["t"], timezone.utc).hour,
        "adr_ratio": round(tags.get("adr_ratio", 0.0), 2),
        "adr_reached": bool(tags.get("adr_ratio", 0.0) >= 1.0),
    }


def run():
    raw = json.loads(DATA.read_text())
    now = raw["fetchedAt"]
    eval_start = now - EVAL_DAYS * DAY
    first_week = week_start(eval_start)
    if first_week < eval_start:
        first_week += WEEK
    weeks = []
    w = first_week
    while w < now:
        weeks.append(w)
        w += WEEK

    trades = []
    touch_rows = []  # per symbol-level-week: touched or not
    level_weeks = 0

    for sym in SYMBOLS:
        days = raw["symbols"][sym]["D"]
        m15 = raw["symbols"][sym]["M15"]
        pip = PIP[sym]
        day_by_t = {d["t"]: i for i, d in enumerate(days)}
        tags = classify_3dc(days)
        adr = {}
        for i, d in enumerate(days):
            if i >= 14:
                adr[d["t"]] = sum(days[j]["h"] - days[j]["l"] for j in range(i - 14, i)) / 14.0
        wk = {}
        for d in days:
            ws = week_start(d["t"])
            a = wk.setdefault(ws, {"h": d["h"], "l": d["l"], "n": 0})
            a["h"] = max(a["h"], d["h"])
            a["l"] = min(a["l"], d["l"])
            a["n"] += 1

        for w in weeks:
            prev = wk.get(w - WEEK)
            if not prev or prev["n"] < 3:
                continue
            cs = [c for c in m15 if w <= c["t"] < w + WEEK]
            if not cs:
                continue
            lwh, lwl = prev["h"], prev["l"]

            def day_tags(entry_ts, entry_i):
                ds = entry_ts - entry_ts % DAY
                di = day_by_t.get(ds)
                t3 = tags[di] if di is not None else "?"
                a14 = adr.get(ds)
                rng = 0.0
                if a14:
                    day_c = [c for c in cs[: entry_i + 1] if c["t"] - c["t"] % DAY == ds]
                    if day_c:
                        rng = max(c["h"] for c in day_c) - min(c["l"] for c in day_c)
                return {"3dc": t3, "adr_ratio": (rng / a14) if a14 else 0.0}

            for side, level in (("HIGH", lwh), ("LOW", lwl)):
                level_weeks += 1
                fade = -1 if side == "HIGH" else 1
                touched = first_touch_idx(cs, level, side) is not None
                touch_rows.append({"sym": sym, "week": fdate(w), "side": side, "level": level, "touched": touched})
                if not touched:
                    continue

                for tp_req in TP_LIST:
                    # --- M1: first touch fade, entry at level
                    i = first_touch_idx(cs, level, side)
                    sl = level + fade * -1 * SL_PIPS * pip if fade == -1 else level - SL_PIPS * pip
                    sl = level + (SL_PIPS * pip if fade == -1 else -SL_PIPS * pip)
                    tp = level + (-tp_req * pip if fade == -1 else tp_req * pip)
                    j, px, res = simulate_touch(cs, i, fade, level, sl, tp)
                    trades.append(mk_trade("M1_touch_fade", tp_req, sym, side, fade, "touch", w, cs, i, level, sl, tp, j, px, res, day_tags(cs[i]["t"], i)))

                    # --- M2: alert-rule entries (first touch + retest after >25 pips beyond)
                    for ei, kind in alert_rule_entries(cs, level, side, 25.0, pip):
                        sl2 = level + (SL_PIPS * pip if fade == -1 else -SL_PIPS * pip)
                        tp2 = level + (-tp_req * pip if fade == -1 else tp_req * pip)
                        j, px, res = simulate_touch(cs, ei, fade, level, sl2, tp2)
                        trades.append(mk_trade("M2_alert_rule", tp_req, sym, side, fade, kind, w, cs, ei, level, sl2, tp2, j, px, res, day_tags(cs[ei]["t"], ei)))

                    # --- M3: stop-hunt confirmation (wick rejection candle), entry at its close
                    ri = wick_reject_idx(cs, level, side)
                    if ri is not None and ri + 1 < len(cs):
                        entry = cs[ri]["c"]
                        sl3 = entry + (SL_PIPS * pip if fade == -1 else -SL_PIPS * pip)
                        tp3 = entry + (-tp_req * pip if fade == -1 else tp_req * pip)
                        j, px, res = simulate_after_entry(cs, ri + 1, fade, entry, sl3, tp3)
                        tr = mk_trade("M3_wick_reject", tp_req, sym, side, fade, "reject", w, cs, ri, entry, sl3, tp3, j, px, res, day_tags(cs[ri]["t"], ri))
                        trades.append(tr)
                        # --- M4: M3 with London/NY window (07:00-20:00 UTC) and not a Day 2 continuation
                        h = tr["hour_utc"]
                        if 7 <= h < 20 and tr["tag_3dc"] in ("Day 1", "Day 3"):
                            tr4 = dict(tr)
                            tr4["model"] = "M4_reject_session_3dc"
                            trades.append(tr4)

                    # --- M5: breakout at first touch (opposite of M1)
                    fd = -fade
                    sl5 = level + (SL_PIPS * pip if fd == -1 else -SL_PIPS * pip)
                    tp5 = level + (-tp_req * pip if fd == -1 else tp_req * pip)
                    j, px, res = simulate_touch(cs, i, fd, level, sl5, tp5)
                    trades.append(mk_trade("M5_touch_breakout", tp_req, sym, side, fd, "touch", w, cs, i, level, sl5, tp5, j, px, res, day_tags(cs[i]["t"], i)))

    return raw, now, weeks, trades, touch_rows, level_weeks


def stats(ts):
    n = len(ts)
    if n == 0:
        return {"n": 0, "wins": 0, "losses": 0, "time": 0, "winRate": 0.0, "avgPips": 0.0, "medianPips": 0.0,
                "expectancyR": 0.0, "profitFactor": 0.0, "totalPips": 0.0, "maxDD": 0.0, "avgWin": 0.0, "avgLoss": 0.0}
    pips = [t["pips"] for t in ts]
    w = [p for p in pips if p > 0]
    l = [p for p in pips if p < 0]
    wins = sum(1 for t in ts if t["result"] == "TP")
    losses = sum(1 for t in ts if t["result"] == "SL")
    timex = sum(1 for t in ts if t["result"] == "TIME")
    ordered = sorted(ts, key=lambda t: (t["exit_ts"], t["sym"]))
    cum = peak = dd = 0.0
    for t in ordered:
        cum += t["pips"]
        peak = max(peak, cum)
        dd = min(dd, cum - peak)
    pf = (sum(w) / abs(sum(l))) if l and sum(l) != 0 else (999.0 if w else 0.0)
    return {
        "n": n, "wins": wins, "losses": losses, "time": timex,
        "winRate": round(100.0 * wins / n, 1),
        "avgPips": round(statistics.mean(pips), 2),
        "medianPips": round(statistics.median(pips), 1),
        "expectancyR": round(statistics.mean(pips) / SL_PIPS, 3),
        "profitFactor": round(pf, 2),
        "totalPips": round(sum(pips), 1),
        "maxDD": round(dd, 1),
        "avgWin": round(statistics.mean(w), 1) if w else 0.0,
        "avgLoss": round(statistics.mean(l), 1) if l else 0.0,
        "netMinus2Pips": round(statistics.mean(pips) - 2.0, 2),
    }


def daily_cap(ts, cap=3):
    """Portfolio view: keep signals in time order, max 3 per UTC day."""
    cnt, out = {}, []
    for t in sorted(ts, key=lambda x: x["entry_ts"]):
        d = fdate(t["entry_ts"])
        if cnt.get(d, 0) < cap:
            out.append(t)
            cnt[d] = cnt.get(d, 0) + 1
    return out


MODEL_NAMES = ["M1_touch_fade", "M2_alert_rule", "M3_wick_reject", "M4_reject_session_3dc", "M5_touch_breakout"]
MODEL_DESC = {
    "M1_touch_fade": "First touch of the level in the week, fade at the level (sell LWH, buy LWL), all hours",
    "M2_alert_rule": "Same as M1 plus re-entry on a touch after price went more than 25 pips beyond the level (the alerts rule)",
    "M3_wick_reject": "Stop-hunt confirmation: first 15m candle that pokes beyond the level and closes back inside, entry at that close, all hours",
    "M4_reject_session_3dc": "M3 with London/NY window (07:00-20:00 UTC) and 3DC tag Day 1 or Day 3 (no Day 2 continuation)",
    "M5_touch_breakout": "Opposite of M1: first touch traded as a breakout (buy LWH, sell LWL)",
}
GROUPS = {
    "side": lambda t: t["side"],
    "session": lambda t: t["session"],
    "3dc": lambda t: t["tag_3dc"],
    "adr": lambda t: "ADR(14) reached" if t["adr_reached"] else "ADR(14) not reached",
}


def group_table(ts, keyfn, order):
    out = {}
    for k in order:
        sub = [t for t in ts if keyfn(t) == k]
        out[k] = stats(sub)
    return out


def fmt_stats_row(label, s):
    return f"| {label} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} |"


def main():
    raw, now, weeks, trades, touch_rows, level_weeks = run()
    OUT.mkdir(parents=True, exist_ok=True)

    # CSV
    cols = ["model", "tp", "sym", "side", "dir", "kind", "week", "entry_time", "entry", "sl", "tp_price", "exit_time", "exit", "result", "pips", "r", "tag_3dc", "session", "adr_ratio", "adr_reached"]
    with (OUT / "backtest_trades.csv").open("w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        wr.writeheader()
        for t in sorted(trades, key=lambda x: (x["model"], x["tp"], x["entry_ts"], x["sym"])):
            wr.writerow(t)

    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "evalStart": fdate(weeks[0] if weeks else now),
               "evalEnd": ftime(now), "weeks": [fdate(w) for w in weeks], "symbols": SYMBOLS, "models": {}, "byPair": {}, "byGroup": {}, "portfolioCap3": {}}

    L = []
    L.append("# BTMM backtest: Last Week High / Low strike zones (watchlist, ~4 months)")
    L.append("")
    L.append(f"- Generated: {summary['generatedAt']} (UTC)")
    L.append(f"- Data: E8 Markets MCP `e8_trade_history`; daily candles for levels/ADR(14)/3DC, 15-minute candles for signals.")
    L.append(f"- Test weeks (Sunday 00:00 UTC): {fdate(weeks[0])} to {fdate(weeks[-1])} = {len(weeks)} weekly cycles (the last week is partial, data ends {ftime(now)}).")
    L.append(f"- Symbols: {', '.join(SYMBOLS)}. Pip: FX 0.0001 (GBPJPY 0.01), indices and BTCUSD 1 point = 1 pip.")
    L.append(f"- Fixed rules: SL {SL_PIPS:.0f} pips; TP tested at 50 and 100 pips; max 3 trades/day (portfolio cap variant).")
    L.append("- Entry/exit assumptions: 15-minute candles; entry at the level for touch models (M1, M2, M5) and at the close of the rejection candle for M3/M4. If a candle after entry contains both the stop and the target, the stop is taken first (worst case). In the entry candle of touch models only the stop can count. A trade still open at the end of the week closes at the last 15m close of the week (TIME). Costs: none in gross numbers; a 2-pip round-trip cost is shown as net.")
    L.append("- No M/W pattern recognition, no news filter, no EMA/TDI/pivot confluence, no scaling: this tests the core LWH/LWL strike-zone idea with the fixed 27/50/100 rules.")
    L.append("")
    L.append("## Models")
    L.append("")
    for m in MODEL_NAMES:
        L.append(f"- **{m}**: {MODEL_DESC[m]}")
    L.append("")

    # overall
    L.append("## 1. Overall results")
    L.append("")
    L.append("| Model | TP | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m in MODEL_NAMES:
        for tp in TP_LIST:
            ts = [t for t in trades if t["model"] == m and t["tp"] == tp]
            s = stats(ts)
            summary["models"][f"{m}_TP{int(tp)}"] = s
            L.append(f"| {m} | {int(tp)} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} |")
    L.append("")
    L.append("Win rate = TP hit / all trades (TIME exits count as not won). W/L/TIME = TP / SL / week-end time exit. Expectancy R = average pips / 27.")
    L.append("")

    # per pair
    L.append("## 2. Per pair (TP 50, TP 100 for the two main models)")
    L.append("")
    for m in ("M1_touch_fade", "M3_wick_reject", "M4_reject_session_3dc", "M5_touch_breakout"):
        for tp in TP_LIST:
            L.append(f"### {m} - TP {int(tp)}")
            L.append("")
            L.append("| Pair | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips |")
            L.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
            pair_tbl = {}
            for sym in SYMBOLS:
                ts = [t for t in trades if t["model"] == m and t["tp"] == tp and t["sym"] == sym]
                s = stats(ts)
                pair_tbl[sym] = s
                L.append(f"| {sym} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} |")
            summary["byPair"][f"{m}_TP{int(tp)}"] = pair_tbl
            L.append("")

    # breakdowns
    L.append("## 3. Breakdowns for M1 (touch fade) and M3 (wick rejection), TP 50 and TP 100")
    L.append("")
    for m in ("M1_touch_fade", "M3_wick_reject"):
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            for gname, keyfn in GROUPS.items():
                order = ["HIGH", "LOW"] if gname == "side" else (["London", "New York", "Asia/Other"] if gname == "session" else (["Day 1", "Day 2", "Day 3", "Reset/Pause"] if gname == "3dc" else ["ADR(14) reached", "ADR(14) not reached"]))
                tbl = group_table(base, keyfn, order)
                summary["byGroup"][f"{m}_TP{int(tp)}_{gname}"] = tbl
                L.append(f"**{m} TP{int(tp)} by {gname}**")
                L.append("")
                L.append("| Group | Trades | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |")
                L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
                for k in order:
                    L.append(fmt_stats_row(k, tbl[k]))
                L.append("")

    # portfolio cap
    L.append("## 4. Portfolio view with the 3-trades-per-day cap (signals in time order, UTC day)")
    L.append("")
    L.append("| Model | TP | Signals | Trades kept | W/L/TIME | Win rate | Avg pips | Expectancy R | Profit factor | Total pips | Max DD pips |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for m in MODEL_NAMES:
        for tp in TP_LIST:
            base = [t for t in trades if t["model"] == m and t["tp"] == tp]
            kept = daily_cap(base, 3)
            s = stats(kept)
            summary["portfolioCap3"][f"{m}_TP{int(tp)}"] = {"signals": len(base), **s}
            L.append(f"| {m} | {int(tp)} | {len(base)} | {s['n']} | {s['wins']}/{s['losses']}/{s['time']} | {s['winRate']}% | {s['avgPips']:+.2f} | {s['expectancyR']:+.3f} | {s['profitFactor']} | {s['totalPips']:+.1f} | {s['maxDD']:.1f} |")
    L.append("")

    # touch statistics
    L.append("## 5. Predictability: did the week touch the level, and did it respect or break it?")
    L.append("")
    L.append("| Pair | Level-weeks | Touched | Touch rate | Fade win rate M1 TP50 | Breakout win rate M5 TP50 | Fade avg pips M1 TP50 |")
    L.append("| --- | --- | --- | --- | --- | --- | --- |")
    tt = {"byPair": {}}
    for sym in SYMBOLS:
        rows = [r for r in touch_rows if r["sym"] == sym]
        tch = sum(1 for r in rows if r["touched"])
        m1 = [t for t in trades if t["model"] == "M1_touch_fade" and t["tp"] == 50 and t["sym"] == sym]
        m5 = [t for t in trades if t["model"] == "M5_touch_breakout" and t["tp"] == 50 and t["sym"] == sym]
        s1, s5 = stats(m1), stats(m5)
        tt["byPair"][sym] = {"levelWeeks": len(rows), "touched": tch, "touchRate": round(100.0 * tch / len(rows), 1) if rows else 0, "m1WinRate": s1["winRate"], "m5WinRate": s5["winRate"], "m1AvgPips": s1["avgPips"]}
        L.append(f"| {sym} | {len(rows)} | {tch} | {tt['byPair'][sym]['touchRate']}% | {s1['winRate']}% | {s5['winRate']}% | {s1['avgPips']:+.2f} |")
    tch_all = sum(1 for r in touch_rows if r["touched"])
    m1a = [t for t in trades if t["model"] == "M1_touch_fade" and t["tp"] == 50]
    m5a = [t for t in trades if t["model"] == "M5_touch_breakout" and t["tp"] == 50]
    s1a, s5a = stats(m1a), stats(m5a)
    tt["overall"] = {"levelWeeks": level_weeks, "touched": tch_all, "touchRate": round(100.0 * tch_all / level_weeks, 1), "m1WinRate": s1a["winRate"], "m5WinRate": s5a["winRate"], "m1AvgPips": s1a["avgPips"], "m5AvgPips": s5a["avgPips"]}
    summary["touchStats"] = tt
    L.append("")
    L.append(f"Overall: {tch_all} of {level_weeks} level-weeks touched ({tt['overall']['touchRate']}%). At a first touch, the fade (fade side TP50 before 27 pips adverse) won {s1a['winRate']}% (avg {s1a['avgPips']:+.2f} pips) and the breakout side won {s5a['winRate']}% (avg {s5a['avgPips']:+.2f} pips).")
    L.append("")
    L.append("## 6. Notes and limits")
    L.append("")
    L.append("- Sample: 18 weekly cycles, 9 pairs -> up to ~324 level-weeks. That is a small sample per pair (~30-40 level events); treat per-pair differences as noise until more months are added.")
    L.append("- The CSV has every trade; the 3DC tag is a deterministic reading of the MMM 3-Day Cycle using body closes only (see `classify_3dc` in `scripts/backtest_lwhl.py`). It is not a discretionary count.")
    L.append("- M3/M4 entry is the close of the rejection candle; real fills can differ. No spread, slippage, swap or commission in gross numbers; subtract ~2 pips per trade for costs (see net in the summary JSON).")
    L.append("- M2 can hold two trades on the same level at the same time (first touch + retest); the CSV flags them by kind (touch/retest).")
    L.append("- Research only, not financial advice. The sole trader decides every trade.")
    L.append("")
    (OUT / "backtest_report.md").write_text("\n".join(L))
    (OUT / "backtest_summary.json").write_text(json.dumps(summary, indent=2))

    # compact brief for Gemini
    B = ["BTMM LWH/LWL backtest, 4 months (E8 15m + daily data), 9 watchlist pairs, SL 27 pips, TP 50/100 pips.",
         f"Window: {fdate(weeks[0])} .. {fdate(weeks[-1])}, {len(weeks)} weeks, level-weeks={level_weeks}, touched={tch_all} ({tt['overall']['touchRate']}%).",
         "Models: M1 first-touch fade at level (all hours); M2 M1 + re-entry on touch after >25 pips beyond; M3 stop-hunt confirmation (15m candle pokes beyond level and closes back inside, entry at close); M4 M3 + 07:00-20:00 UTC + 3DC Day 1 or Day 3; M5 breakout at first touch (opposite of M1).",
         "Conservative intrabar rule: both barriers in one candle -> SL first; no costs (net = gross - 2 pips/trade); TIME exit at week end.",
         "", "OVERALL RESULTS (model, TP, n, W/L/TIME, win%, avg pips, expectancy R, PF, total pips, maxDD):"]
    for m in MODEL_NAMES:
        for tp in TP_LIST:
            s = summary["models"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: n={s['n']} W/L/T={s['wins']}/{s['losses']}/{s['time']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']} tot={s['totalPips']:+.1f} DD={s['maxDD']:.1f}")
    B.append("")
    B.append("PORTFOLIO CAP 3/DAY (signals -> kept, win%, avg pips, expR, PF):")
    for m in ("M1_touch_fade", "M3_wick_reject", "M4_reject_session_3dc"):
        for tp in TP_LIST:
            s = summary["portfolioCap3"][f"{m}_TP{int(tp)}"]
            B.append(f"- {m} TP{int(tp)}: signals={s['signals']} kept={s['n']} win%={s['winRate']} avg={s['avgPips']:+.2f} expR={s['expectancyR']:+.3f} PF={s['profitFactor']}")
    B.append("")
    B.append("PER PAIR (M1 TP50 | M3 TP50): n, win%, avg pips")
    for sym in SYMBOLS:
        a = summary["byPair"]["M1_touch_fade_TP50"][sym]
        b = summary["byPair"]["M3_wick_reject_TP50"][sym]
        B.append(f"- {sym}: M1 n={a['n']} win%={a['winRate']} avg={a['avgPips']:+.2f} | M3 n={b['n']} win%={b['winRate']} avg={b['avgPips']:+.2f}")
    B.append("")
    for m in ("M1_touch_fade", "M3_wick_reject"):
        for g in ("side", "session", "3dc", "adr"):
            tbl = summary["byGroup"][f"{m}_TP50_{g}"]
            parts = [f"{k}: n={v['n']} win%={v['winRate']} avg={v['avgPips']:+.2f} expR={v['expectancyR']:+.3f}" for k, v in tbl.items() if v["n"]]
            B.append(f"{m} TP50 by {g}: " + " | ".join(parts))
    B.append("")
    B.append("TASK FOR GEMINI (Independent Market Analyst & Red-Team Reviewer): (1) verdict on whether this 4-month test shows a real edge or noise; (2) the 3-5 biggest weaknesses of the models or their assumptions; (3) which model/filter combination deserves to go forward and what to test next; (4) any math or logic error you see. Keep it in your role format.")
    (OUT / "backtest_brief.md").write_text("\n".join(B))

    print("\n".join(L[:90]))
    print("\n--- written: out/backtest_trades.csv, out/backtest_summary.json, out/backtest_report.md, out/backtest_brief.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
