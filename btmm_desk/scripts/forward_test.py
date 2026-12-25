#!/usr/bin/env python3
"""Automated paper forward test for the BTMM ADR + 3DC + Quarters plan.

- Refreshes E8 price history (read-only) when stale.
- Takes every plan signal from the forward-test start date to now.
- Simulates the tested exits on 15m candles: worst-case fill (stop first), 2 pips cost.
  Trades whose horizon is not finished and no barrier is hit stay OPEN (mark-to-market).
- Writes trades/forward_test.csv, trades/forward_test_state.json and
  out/forward_test_report.md.
- Tracks the prop-account goal: +$70,000 (+14%) target, $33,000 (6.6%) drawdown.

No orders. No execution keys. The trader places every trade manually.
"""
import argparse
import csv
import json
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import quarters_adr_3dc as q  # noqa: E402
import daily_routine as dr  # noqa: E402

OUT = ROOT / "out"
TRADES = ROOT / "trades"
STATE = TRADES / "forward_test_state.json"
CSVF = TRADES / "forward_test.csv"
REPORT = OUT / "forward_test_report.md"
TARGET_USD = 70000.0
DD_USD = 33000.0


def load_state(args):
    TRADES.mkdir(parents=True, exist_ok=True)
    st = {}
    if STATE.exists():
        st = json.loads(STATE.read_text())
    mk = q.load_market()
    today = q.fdate(mk["now"])
    st.setdefault("start", today)
    st.setdefault("account", 500000.0)
    st.setdefault("riskPct", 0.30)
    if args.start:
        st["start"] = args.start
    if args.account is not None:
        st["account"] = args.account
    if args.risk_pct is not None:
        st["riskPct"] = args.risk_pct
    st["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return st


def simulate(mk, ev, cfg):
    """Return trade outcome. OPEN when the exit horizon has not finished and no barrier hit."""
    sym = ev["sym"]
    s = mk["sym"][sym]
    pip = s["pip"]
    st = q.sl_tp(ev, cfg, pip)
    if st is None:
        return None
    sl, tp, risk = st
    g, d, n = ev["g"], ev["dir"], s["n"]
    ds = ev["ts"] - ev["ts"] % q.DAY
    di = s["day_order"][ds]
    last_di = len(s["dlist"]) - 1
    H, L, C, T = s["H"], s["L"], s["C"], s["T"]
    if cfg["exit"] == "day":
        end_di = di
        if end_di < last_di:
            closed, end_g = True, s["by_day"][s["dlist"][end_di]][-1]
        else:
            closed, end_g = False, n - 1
    elif cfg["exit"] == "3d":
        end_di = di + 2
        if end_di < last_di:
            closed, end_g = True, s["by_day"][s["dlist"][end_di]][-1]
        else:
            closed, end_g = False, n - 1
    else:  # 24h = 96 bars
        end_g = min(g + 96, n - 1)
        closed = g + 96 <= n - 1
    res, ex, ex_g = None, None, end_g
    for j in range(g + 1, end_g + 1):
        if d == 1:
            if L[j] <= sl:
                res, ex, ex_g = "SL", sl, j
                break
            if H[j] >= tp:
                res, ex, ex_g = "TP", tp, j
                break
        else:
            if H[j] >= sl:
                res, ex, ex_g = "SL", sl, j
                break
            if L[j] <= tp:
                res, ex, ex_g = "TP", tp, j
                break
    if res is None:
        if closed:
            res, ex = "TIME", C[end_g]
        else:
            res, ex = "OPEN", C[end_g]
    pips = d * (ex - ev["entry"]) / pip
    net = pips - q.COST
    r = net / risk if risk else 0.0
    return {"status": res, "exit": ex, "exit_time": q.ftime(T[ex_g]), "pips": round(pips, 2),
            "netPips": round(net, 2), "R": round(r, 3), "sl": sl, "tp": tp, "riskPips": round(risk, 2)}


def collect(mk, start):
    evs = q.build_all_events(mk)
    rows, seen = [], set()
    for p in dr.PLANS:
        cfg = p["cfg"]
        flt = q.FILTERS[p["filter"]]
        for ev in evs[p["model"]]:
            if ev["date"] < start or not flt(ev):
                continue
            sym = ev["sym"]
            k = (sym, ev["ts"], ev["side"])
            if k in seen:
                continue
            sim = simulate(mk, ev, cfg)
            if sim is None:
                continue
            seen.add(k)
            d = ev["dir"]
            rew = d * (sim["tp"] - ev["entry"]) / mk["sym"][sym]["pip"]
            rows.append({
                "plan": p["id"], "weight": p["weight"], "model": ev["model"], "sym": sym,
                "side": ev["side"], "dir": "long" if d == 1 else "short", "date": ev["date"],
                "entry_time": q.ftime(ev["ts"]), "entry": ev["entry"], "sl": sim["sl"], "tp": sim["tp"],
                "riskPips": sim["riskPips"], "rewardPips": round(rew, 1), "rr": round(rew / sim["riskPips"], 2),
                "status": sim["status"], "exit_time": sim["exit_time"], "netPips": sim["netPips"],
                "R": sim["R"], "wR": round(sim["R"] * p["weight"], 3),
                "expPhase": ev["feat"]["exp_phase"], "adrGap": ev["feat"]["adr_lqp_gap"],
                "dcAlign": ev["feat"]["dc_align"], "setting": q.cfg_label(cfg),
            })
    rows.sort(key=lambda r: (r["entry_time"], r["sym"], r["plan"]))
    return rows, evs


def stats(rows):
    closed = [r for r in rows if r["status"] != "OPEN"]
    op = [r for r in rows if r["status"] == "OPEN"]
    n = len(closed)
    R = [r["R"] for r in closed]
    wR = [r["wR"] for r in closed]
    wins = [r for r in closed if r["netPips"] > 0]
    gw = sum(r["netPips"] for r in wins)
    gl = sum(r["netPips"] for r in closed if r["netPips"] < 0)
    pf = (gw / abs(gl)) if gl else (999.0 if gw else 0.0)
    cum = peak = dd = 0.0
    streak = ms = 0
    for r in wR:
        cum += r
        peak = max(peak, cum)
        dd = min(dd, cum - peak)
        streak = streak + 1 if r < 0 else 0
        ms = max(ms, streak)
    return {"n": n, "open": len(op), "win": (100.0 * len(wins) / n) if n else 0.0,
            "avgR": statistics.mean(R) if R else 0.0, "sumR": sum(R), "sumW": sum(wR),
            "pf": pf, "dd": dd, "streak": ms, "openW": sum(r["wR"] for r in op)}


def write_csv(rows):
    cols = ["plan", "weight", "model", "sym", "side", "dir", "date", "entry_time", "entry", "sl", "tp",
            "riskPips", "rewardPips", "rr", "status", "exit_time", "netPips", "R", "wR", "expPhase",
            "adrGap", "dcAlign", "setting"]
    with open(CSVF, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow(r)


def fmt_px(sym, v):
    return dr.pfmt(sym, v)


def render_md(rows, evs, st, mk):
    unit = st["account"] * st["riskPct"] / 100.0
    targetR = TARGET_USD / unit
    limitR = DD_USD / unit
    closed = [r for r in rows if r["status"] != "OPEN"]
    tot = stats(rows)
    fetched = datetime.fromtimestamp(mk["now"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    L = []
    A = L.append
    A("# Forward test - BTMM ADR + 3DC + Quarters plan (paper)")
    A("")
    A(f"Start date: {st['start']}  |  Data: {fetched}  |  Updated: {st['updated']}")
    A(f"Account model: ${st['account']:,.0f}  |  Risk per 1R: {st['riskPct']:.2f}% = ${unit:,.0f}  |  Quarter plans use half risk")
    A("")
    A("Paper test only. No orders are placed. The trader places every trade manually.")
    A("")
    A("## Goal tracker")
    A("")
    A(f"- Profit target: +${TARGET_USD:,.0f} (+14.0% of account) = **{targetR:.1f}R** weighted")
    A(f"- Drawdown limit: -${DD_USD:,.0f} (-6.6% of account) = **{limitR:.1f}R** weighted")
    A(f"- Closed weighted R so far: **{tot['sumW']:+.2f}R** = ${tot['sumW'] * unit:+,.0f}")
    A(f"- Open trades: {tot['open']} (mark-to-market {tot['openW']:+.2f}R)")
    A(f"- Distance to target: {max(0.0, targetR - tot['sumW']):.1f}R  |  Room to drawdown limit: {limitR + min(0.0, tot['sumW']):.1f}R")
    A("")
    A("## Summary by plan")
    A("")
    A("| Plan | Closed | Open | Win % | Avg R | Sum R (raw) | Sum R (weighted) | PF | Max DD (weighted R) | Max loss streak |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    for p in dr.PLANS:
        s = stats([r for r in rows if r["plan"] == p["id"]])
        A(f"| {p['id']} | {s['n']} | {s['open']} | {s['win']:.1f} | {s['avgR']:+.3f} | {s['sumR']:+.2f} | {s['sumW']:+.2f} | {s['pf']:.2f} | {s['dd']:+.2f} | {s['streak']} |")
    A(f"| **TOTAL** | {tot['n']} | {tot['open']} | {tot['win']:.1f} | {tot['avgR']:+.3f} | {tot['sumR']:+.2f} | {tot['sumW']:+.2f} | {tot['pf']:.2f} | {tot['dd']:+.2f} | {tot['streak']} |")
    A("")
    A("PF = profit factor on closed net pips (gross wins / gross losses). Max DD is in weighted R by entry time.")
    A("## Forward trades")
    A("")
    if rows:
        A("| Entry (UTC) | Pair | Plan | Side | Entry | Stop | Target | Risk pips | Status | Exit (UTC) | Net pips | R | Weighted R | Phase |")
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for r in rows:
            sym = r["sym"]
            A(f"| {r['entry_time']} | {sym} | {r['plan']} | {r['dir']} | {fmt_px(sym, r['entry'])} | {fmt_px(sym, r['sl'])} | {fmt_px(sym, r['tp'])} | "
              f"{r['riskPips']:.1f} | {r['status']} | {r['exit_time'][5:]} | {r['netPips']:+.1f} | {r['R']:+.3f} | {r['wR']:+.3f} | {r['expPhase']} |")
    else:
        A("No plan signals since the start date yet.")
    A("")
    A("## How outcomes are measured")
    A("- Entry at the close of the signal 15m candle. Stop-first fill (worst case). Cost 2 pips per trade.")
    A("- OPEN = the exit horizon (day close or 3 trading days) is not finished and no stop/target hit yet; shown at the last 15m close.")
    A("- Signals come from the same engine as the backtest (`quarters_adr_3dc.py`): causal 3DC state (yesterday only), first signal per pair/side/day, one trade per signal (if a signal passes two plans, the first plan in order is used).")
    A("- Limits: in-sample settings, small samples, 3-day holds carry weekend gap risk. A positive forward test is evidence, not a guarantee.")
    A("")
    A("Generated by `btmm_desk/scripts/forward_test.py`. Not financial advice.")
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description="BTMM paper forward test (no orders).")
    ap.add_argument("--start", help="forward-test start date YYYY-MM-DD (saved in state on first run)")
    ap.add_argument("--account", type=float, default=None)
    ap.add_argument("--risk-pct", type=float, default=None)
    ap.add_argument("--refresh", action="store_true")
    ap.add_argument("--no-refresh", action="store_true")
    ap.add_argument("--max-age", type=float, default=20.0)
    a = ap.parse_args()
    dr.ensure_data(a.max_age, a.refresh, not a.no_refresh)
    mk = q.load_market()
    st = load_state(a)
    STATE.write_text(json.dumps(st, indent=1))
    rows, evs = collect(mk, st["start"])
    OUT.mkdir(exist_ok=True)
    write_csv(rows)
    (OUT / "forward_test_report.md").write_text(render_md(rows, evs, st, mk))
    tot = stats(rows)
    unit = st["account"] * st["riskPct"] / 100.0
    print(f"Forward test {st['start']} .. {q.fdate(mk['now'])} | account ${st['account']:,.0f} | risk {st['riskPct']:.2f}%/1R = ${unit:,.0f}")
    print(f"Closed {tot['n']} | Open {tot['open']} | Win {tot['win']:.1f}% | Avg R {tot['avgR']:+.3f} | Weighted R {tot['sumW']:+.2f} (${tot['sumW'] * unit:+,.0f}) | PF {tot['pf']:.2f} | Max DD {tot['dd']:+.2f}R | Max loss streak {tot['streak']}")
    for p in dr.PLANS:
        s = stats([r for r in rows if r["plan"] == p["id"]])
        print(f"  {p['id']:6s} closed {s['n']:3d} open {s['open']:2d} win {s['win']:5.1f}% avgR {s['avgR']:+.3f} weightedR {s['sumW']:+.2f} PF {s['pf']:.2f} maxDD {s['dd']:+.2f}R")
        for r in [x for x in rows if x["plan"] == p["id"]]:
            print(f"     {r['entry_time'][5:]} {r['sym']} {r['dir']} entry {fmt_px(r['sym'], r['entry'])} SL {fmt_px(r['sym'], r['sl'])} TP {fmt_px(r['sym'], r['tp'])} {r['status']} {r['R']:+.3f}R")
    targetR = TARGET_USD / unit
    limitR = DD_USD / unit
    print(f"Goal: target {targetR:.1f}R (+$70,000) | drawdown limit {limitR:.1f}R (-$33,000) | closed so far {tot['sumW']:+.2f}R")
    print(f"Saved {CSVF} and {REPORT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
