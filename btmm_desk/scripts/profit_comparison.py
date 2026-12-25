#!/usr/bin/env python3
"""Overall profit comparison - same 6-month window for every rule and symbol.

Window: 2026-06-22 00:00 .. 2026-12-22 00:00 UTC. Train: entries before 2026-10-01.
Test: entries from 2026-10-01. Costs: 2% of round step R per trade (NSDQ 2 pts).
Stop-first fill, one trade per box.

Two comparisons in one place:
1. NSDQ: the old featured rule vs the whole-100 box rule (and other snap variants).
2. Featured old rule (actual box High/Low, edge within 10% of R of a whole R) on
   all 9 watchlist symbols over the same 6 months.

All profits are shown in native units (pts / pips / USD), in R (risk units:
1R = one stop loss) and in dollars if every trade risks $100 (1R = $100).

Research only. Not financial advice. No orders.
"""
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import multi_symbol_box as M
import nsdq_whole_box as W

ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out"
FIGS = OUT / "figs"
WIN_START = "2026-06-22 00:00"
WIN_END = "2026-12-22 00:00"
TRAIN_END = "2026-10-01"
RISK_USD = 100.0


def ts_utc(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


def load_window(path):
    raw = json.loads(path.read_text())
    cs = sorted(raw["candles"], key=lambda c: c["t"])
    t0, t1 = ts_utc(WIN_START), ts_utc(WIN_END)
    C = [{"t": c["t"], "o": c["o"], "h": c["h"], "l": c["l"], "c": c["c"]} for c in cs if t0 <= c["t"] < t1]
    return raw, C


def money(v):
    return ("+$" if v >= 0 else "-$") + f"{abs(v):,.0f}"


def loss_streak(trades):
    st = mx = 0
    for t in trades:
        st = st + 1 if t["netPts"] <= 0 else 0
        mx = max(mx, st)
    return mx


def main():
    M.TRAIN_END = TRAIN_END
    W.TRAIN_END = TRAIN_END
    OUT.mkdir(exist_ok=True)
    FIGS.mkdir(parents=True, exist_ok=True)

    # ---------- 1. NSDQ rule versions (whole-100 box family) ----------
    raw_ns, C_ns = W.load_bars()
    clean_ns = W.clean_boxes(C_ns)
    bt_ns = W.box_table(C_ns, clean_ns)
    modes = [
        ("old_near10", "Old rule: actual box High/Low, edge within 10 pts of a whole 100"),
        ("whole", "New rule: whole-100 box, low rounded down to 100, high rounded up to 100"),
        ("nearest", "Whole-100 box: nearest whole 100 to low / high"),
        ("touched", "Whole-100 levels the range traded through: ceil(low) to floor(high)"),
        ("bins", "100-bins touched: floor(low) to floor(high)"),
        ("old_plain", "Old box, no round filter"),
    ]
    nsdq_rows = []
    for mode, label in modes:
        res, trades = W.evaluate(W.gen_events(C_ns, clean_ns, bt_ns, mode), C_ns, 80.0, 20.0, "box", 2.0, detail=True)
        fu, tr, te = res["full"], res["tr"], res["te"]
        total_r = fu["net"] / 80.0
        nsdq_rows.append({"mode": mode, "label": label, "n": fu["n"], "winPct": fu["winPct"], "avg": fu["avg"], "net": round(fu["net"], 1),
                          "totalR": round(total_r, 2), "avgR": round(fu["avg"] / 80.0, 3), "pf": fu["pf"],
                          "tp": fu["tp"], "sl": fu["sl"], "time": fu["time"],
                          "tr_n": tr["n"], "tr_avg": tr["avg"], "tr_pf": tr["pf"], "tr_netR": round(tr["net"] / 80.0, 2),
                          "te_n": te["n"], "te_avg": te["avg"], "te_pf": te["pf"], "te_netR": round(te["net"] / 80.0, 2),
                          "profit100": round(total_r * RISK_USD, 1), "maxLossStreak": res["maxLossStreak"]})
    old_w = next(r for r in nsdq_rows if r["mode"] == "old_near10")
    print(f"NSDQ old rule: n={old_w['n']} net={old_w['net']:+.1f} pts = {old_w['totalR']:+.2f}R = ${old_w['profit100']:+.0f} at $100 risk")
    for r in nsdq_rows:
        print(f"  {r['mode']:10s} n={r['n']:3d} win={r['winPct']:5.1f}% avg={r['avg']:+7.2f} net={r['net']:+8.1f} pts totalR={r['totalR']:+7.2f} PF={r['pf']:.2f} profit@100={r['profit100']:+8.0f}")

    # ---------- 2. Featured old rule on all 9 symbols, same 6 months ----------
    sym_rows = []
    all_trades = []
    for cfg in M.SYMBOLS:
        sym = cfg["sym"]
        if sym == "NSDQ":
            C, clean, raw = C_ns, clean_ns, raw_ns
        else:
            raw, C = load_window(DATA / f"5m6m_{sym}.json")
            clean = M.clean_boxes(C)
        step_p = cfg["R"] / cfg["mult"]
        near_p = 0.10 * step_p
        evs = M.gen_events(C, clean, step_p, near_p, M.SESS)
        m, trades = M.evaluate(evs, C, cfg, 0.10, 0.80, 0.20, 0.02, detail=True)
        fu, tr, te = m["full"], m["tr"], m["te"]
        sl_u = 0.80 * cfg["R"]
        total_r = fu["net"] / sl_u
        months = fu["months"]
        mpos = sum(1 for v in months.values() if v > 0)
        row = {"sym": sym, "label": cfg["label"], "unit": cfg["unit"], "R": cfg["R"], "slUnits": sl_u,
               "n": fu["n"], "win": fu["win"], "winPct": fu["winPct"], "avg": fu["avg"], "net": round(fu["net"], 1),
               "pf": fu["pf"], "tp": fu["tp"], "sl": fu["sl"], "time": fu["time"], "long": fu["long"], "short": fu["short"],
               "totalR": round(total_r, 2), "avgR": round(fu["avg"] / sl_u, 3), "profit100": round(total_r * RISK_USD, 1),
               "tr_n": tr["n"], "tr_avg": tr["avg"], "tr_netR": round(tr["net"] / sl_u, 2), "tr_pf": tr["pf"],
               "te_n": te["n"], "te_avg": te["avg"], "te_netR": round(te["net"] / sl_u, 2), "te_pf": te["pf"],
               "months": months, "monthsPositive": f"{mpos}/{len(months)}", "maxLossStreak": loss_streak(trades),
               "data": {"bars": len(C), "from": W.ftime(C[0]["t"]), "to": W.ftime(C[-1]["t"]), "cleanBoxes": len(clean)}}
        sym_rows.append(row)
        for t in trades:
            t["symbol"] = sym
            t["netR"] = t["R"]
            all_trades.append(t)
        print(f"  {sym:7s} n={fu['n']:3d} win={fu['winPct']:5.1f}% avg={fu['avg']:+7.2f}{cfg['unit']} net={fu['net']:+8.1f} totalR={total_r:+6.2f} PF={fu['pf']:.2f} profit@100=${total_r*100:+7.0f} | tr {tr['net']/sl_u:+.2f}R te {te['net']/sl_u:+.2f}R | months+ {mpos}/{len(months)}")

    # control: NSDQ old rule computed two ways must match
    ns_row = next(r for r in sym_rows if r["sym"] == "NSDQ")
    match = ns_row["n"] == old_w["n"] and abs(ns_row["net"] - old_w["net"]) < 0.05 and abs(ns_row["winPct"] - old_w["winPct"]) < 0.05
    print("NSDQ old rule both engines match:", match)

    tot_n = sum(r["n"] for r in sym_rows)
    tot_R = sum(r["totalR"] for r in sym_rows)
    tor_n = sum(r["n"] for r in sym_rows if r["sym"] != "NSDQ")
    tor_R = sum(r["totalR"] for r in sym_rows if r["sym"] != "NSDQ")
    wins = sum(r["win"] for r in sym_rows)
    portfolio = {"n": tot_n, "winPct": round(100.0 * wins / tot_n, 1) if tot_n else 0.0, "totalR": round(tot_R, 2),
                 "avgR": round(tot_R / tot_n, 3) if tot_n else 0.0, "profit100": round(tot_R * RISK_USD, 1),
                 "tradesPerSymbol": len(sym_rows),
                 "excludingNsdq": {"n": tor_n, "totalR": round(tor_R, 2), "profit100": round(tor_R * RISK_USD, 1)},
                 "positiveSymbols": [r["sym"] for r in sym_rows if r["net"] > 0],
                 "nsdqOldControlMatch": bool(match)}

    # ---------- chart ----------
    chart_ok = False
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        plt.rcParams["font.family"] = "DejaVu Sans"
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 5.6), gridspec_kw={"width_ratios": [1.12, 1.0]}, dpi=170)

        def short(s):
            return {"old_near10": "Old rule\n(near 100)", "whole": "New whole-100\nbox rule", "nearest": "Whole-100\nnearest",
                    "touched": "Whole-100s\ntraded through", "bins": "100-bins\ntouched", "old_plain": "Old box,\nno filter"}[s]

        order = sorted(nsdq_rows, key=lambda r: r["profit100"], reverse=True)
        y = list(range(len(order)))[::-1]
        vals = [r["profit100"] for r in order]
        cols = ["#0E8F9A" if v >= 0 else "#C93B4B" for v in vals]
        ax1.barh(y, vals, color=cols, height=0.62, zorder=3)
        for yy, v, r in zip(y, vals, order):
            ax1.text(v + (35 if v >= 0 else -35), yy, money(v), va="center", ha="left" if v >= 0 else "right", fontsize=8.6, fontweight="bold", color="#1B2A3A")
        ax1.set_yticks(y)
        ax1.set_yticklabels([short(r["mode"]) for r in order], fontsize=8.3, color="#1B2A3A")
        ax1.axvline(0, color="#7C8BA1", lw=1.0)
        lo, hi = min(vals + [0]), max(vals + [0])
        span = hi - lo
        ax1.set_xlim(lo - span * 0.22, hi + span * 0.22)
        ax1.set_title("NSDQ, 6 months: profit by rule version\n(USD if every trade risks $100)", fontsize=10.2, color="#0B2545", fontweight="bold", loc="left", pad=10)
        ax1.set_xlabel("Net profit, 6 months (USD at $100 risk per trade)", fontsize=8.4, color="#32465A")
        ax1.tick_params(labelsize=7.8, colors="#32465A")
        ax1.grid(axis="x", color="#D5DEE8", lw=0.6, alpha=0.85, zorder=0)
        for s in ("top", "right"):
            ax1.spines[s].set_visible(False)
        for s in ("left", "bottom"):
            ax1.spines[s].set_color("#9FB0C2")

        order2 = sorted(sym_rows, key=lambda r: r["profit100"], reverse=True)
        y2 = list(range(len(order2)))[::-1]
        vals2 = [r["profit100"] for r in order2]
        cols2 = ["#0E8F9A" if v >= 0 else "#C93B4B" for v in vals2]
        ax2.barh(y2, vals2, color=cols2, height=0.62, zorder=3)
        for yy, v in zip(y2, vals2):
            ax2.text(v + (14 if v >= 0 else -14), yy, money(v), va="center", ha="left" if v >= 0 else "right", fontsize=8.4, fontweight="bold", color="#1B2A3A")
        ax2.set_yticks(y2)
        ax2.set_yticklabels([r["sym"] for r in order2], fontsize=8.3)
        ax2.axvline(0, color="#7C8BA1", lw=1.0)
        lo, hi = min(vals2 + [0]), max(vals2 + [0])
        span = hi - lo
        ax2.set_xlim(lo - span * 0.26, hi + span * 0.26)
        ax2.set_title("Featured old rule, 6 months: profit by symbol\n(USD if every trade risks $100)", fontsize=10.2, color="#0B2545", fontweight="bold", loc="left", pad=10)
        ax2.set_xlabel("Net profit, 6 months (USD at $100 risk per trade)", fontsize=8.4, color="#32465A")
        ax2.tick_params(labelsize=7.8, colors="#32465A")
        ax2.grid(axis="x", color="#D5DEE8", lw=0.6, alpha=0.85, zorder=0)
        for s in ("top", "right"):
            ax2.spines[s].set_visible(False)
        for s in ("left", "bottom"):
            ax2.spines[s].set_color("#9FB0C2")
        fig.tight_layout(pad=1.4)
        fig.savefig(FIGS / "profit_comparison.png", facecolor="white", bbox_inches="tight", pad_inches=0.06)
        plt.close(fig)
        chart_ok = True
    except Exception as e:
        print("chart skipped:", e)

    # ---------- outputs ----------
    cols = ["symbol", "date", "entry_time", "exit_time", "side", "dir", "boxHigh", "boxLow", "level", "entry", "sl", "tp",
            "riskPts", "result", "netPts", "netR"]
    with open(OUT / "profit_comparison_trades.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for t in all_trades:
            w.writerow(t)

    summary = {"date": "2026-12-22", "window": {"from": WIN_START, "to": WIN_END, "trainEnd": TRAIN_END},
               "riskNormalisation": "1R = one full stop loss; USD profit assumes $100 risked per trade; cost 2% of round step R per trade; stop-first; one trade per box",
               "nsdqRuleVersions": nsdq_rows, "featuredOldRuleBySymbol": sym_rows, "portfolio": portfolio,
               "data": {"nsdqBars": len(C_ns), "nsdqFrom": W.ftime(C_ns[0]["t"]), "nsdqTo": W.ftime(C_ns[-1]["t"])},
               "chart": "btmm_desk/out/figs/profit_comparison.png" if chart_ok else None}
    (OUT / "profit_comparison_summary.json").write_text(json.dumps(summary, indent=1))

    # ---------- report ----------
    L = []
    A = L.append
    A("# Profit comparison - NSDQ box rules and watchlist symbols (6 months, 22 Jun - 22 Dec 2026)")
    A("")
    A("All numbers use the same 6-month window (2026-06-22 00:00 .. 2026-12-22 00:00 UTC), same split (train before 2026-10-01, test from 2026-10-01), same cost (2% of the round step R per trade, NSDQ 2 pts), stop-first fill, exit at box close, one trade per box.")
    A("")
    A("Profit is shown in native units (pts / pips / USD), in **R** (risk units: 1R = one stop loss) and in **USD if every trade risks $100** (1R = $100). This makes symbols with different point sizes comparable.")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. NSDQ: old rule vs whole-100 box rule (same 6 months, SL 80 / TP 20 / cost 2)")
    A("")
    A("| Rule version | Trades | Win % | Avg pts | Total pts | Total R | Profit if $100 risked | PF | Train avg pts | Test avg pts | TP / SL / box |")
    A("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in sorted(nsdq_rows, key=lambda x: x["profit100"], reverse=True):
        A(f"| {r['label']} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} | {r['net']:+.1f} | {r['totalR']:+.2f} | {money(r['profit100'])} | {r['pf']:.2f} | {r['tr_avg']:+.2f} | {r['te_avg']:+.2f} | {r['tp']} / {r['sl']} / {r['time']} |")
    A("")
    A(f"- Old rule: {old_w['n']} trades, {old_w['winPct']:.1f}% win, {old_w['avg']:+.2f} pts/trade, total {old_w['net']:+.1f} pts = {old_w['totalR']:+.2f}R = {money(old_w['profit100'])} if $100 risked per trade. Train {old_w['tr_avg']:+.2f} pts/trade, test {old_w['te_avg']:+.2f} pts/trade, max losing streak {old_w['maxLossStreak']}.")
    new_w = next(r for r in nsdq_rows if r["mode"] == "whole")
    A(f"- New whole-100 box rule: {new_w['n']} trades, {new_w['winPct']:.1f}% win, {new_w['avg']:+.2f} pts/trade, total {new_w['net']:+.1f} pts = {new_w['totalR']:+.2f}R = {money(new_w['profit100'])}. The swing from the old rule to the new rule is {old_w['net'] - new_w['net']:,.1f} pts over the same 6 months.")
    A("")
    A("## 2. Featured old rule on all 9 watchlist symbols (same 6 months)")
    A("")
    A("Rule: 90-min UTC boxes, prior clean box actual High/Low, edge within 10% of R of a whole R, breakout 13:30-20:00 UTC, SL 0.80R, TP 0.20R, cost 0.02R, exit at box close. Round step R: NSDQ/DOW 100 pts, SP 25 pts, NIKKEI 500 pts, DAX 50 pts, BTCUSD 500 USD, FX 50 pips.")
    A("")
    A("| Symbol | Round step R | Trades | Win % | Avg per trade | Avg R | Total profit | Total R | Profit if $100 risked | PF | Train net R | Test net R | Positive months | Max loss streak |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in sorted(sym_rows, key=lambda x: x["profit100"], reverse=True):
        A(f"| {r['sym']} | {r['label']} | {r['n']} | {r['winPct']:.1f} | {r['avg']:+.2f} {r['unit']} | {r['avgR']:+.3f} | {r['net']:+.1f} {r['unit']} | {r['totalR']:+.2f} | {money(r['profit100'])} | {r['pf']:.2f} | {r['tr_netR']:+.2f} | {r['te_netR']:+.2f} | {r['monthsPositive']} | {r['maxLossStreak']} |")
    A("")
    A(f"**Overall basket (all 9 symbols, every trade risks $100):** {portfolio['n']} trades, win rate {portfolio['winPct']:.1f}%, total {portfolio['totalR']:+.2f}R = **{money(portfolio['profit100'])}** (average {portfolio['avgR']:+.3f}R per trade).")
    A("")
    A(f"**Without NSDQ (the 8 other symbols, every trade risks $100):** {portfolio['excludingNsdq']['n']} trades, total {portfolio['excludingNsdq']['totalR']:+.2f}R = **{money(portfolio['excludingNsdq']['profit100'])}**.")
    A("")
    A(f"**NSDQ old rule alone:** {old_w['n']} trades = {old_w['totalR']:+.2f}R = **{money(old_w['profit100'])}**.")
    A("")
    pos = [r["sym"] for r in sym_rows if r["net"] > 0]
    A(f"Positive symbols over the 6 months: {', '.join(pos) if pos else 'none'}. All other symbols lost money.")
    A("")
    A("## 3. Month by month (net points / pips / USD, native units)")
    A("")
    months_all = sorted(set(m for r in [old_w] for m in []))  # placeholder (NSDQ versions use W months)
    # monthly for featured symbols
    allm = sorted(set(m for r in sym_rows for m in r["months"]))
    A("| Symbol | " + " | ".join(allm) + " | Total |")
    A("|---|" + "---|" * (len(allm) + 1))
    for r in sorted(sym_rows, key=lambda x: x["profit100"], reverse=True):
        cells = [f"{r['months'].get(m, 0.0):+.1f}" if m in r["months"] else "-" for m in allm]
        A(f"| {r['sym']} ({r['unit']}) | " + " | ".join(cells) + f" | {r['net']:+.1f} {r['unit']} |")
    A("")
    A("## 4. What the comparison says")
    A("")
    A(f"- In money terms (same $100 risk per trade, same 6 months): NSDQ old rule **{money(old_w['profit100'])}**; new whole-100 box rule **{money(new_w['profit100'])}**; all 9 symbols with the old rule **{money(portfolio['profit100'])}**; the 8 non-NSDQ symbols **{money(portfolio['excludingNsdq']['profit100'])}**.")
    A(f"- Only {len(pos)} of 9 symbols made money with the old rule over this 6-month window. The rest lost. The whole-100 box variants all lost on NSDQ.")
    A("- Earlier cross-symbol numbers covered 4 Aug - 22 Dec (4.6 months); this report reruns every symbol on the same 6 months (22 Jun - 22 Dec), so the two reports can differ a little.")
    A("- Limits: in-sample rule choices on one 20+ week sample, small trade counts, one chosen round step per symbol, assumed costs (2% of R), stop-first worst-case fills, no slippage on stops. Past simulated results do not promise future profit. Forward-test only; not financial advice.")
    A("")
    A("Files: `out/profit_comparison_report.md`, `out/profit_comparison_summary.json`, `out/profit_comparison_trades.csv`, `out/figs/profit_comparison.png`, `data/5m6m_<SYMBOL>.json`.")
    A("")
    A("Generated by `btmm_desk/scripts/profit_comparison.py`.")
    (OUT / "profit_comparison_report.md").write_text("\n".join(L) + "\n")
    print(f"saved report/summary/trades({len(all_trades)})/chart({chart_ok}) | portfolio: n={tot_n} totalR={tot_R:+.2f} = ${tot_R*100:+,.0f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
