#!/usr/bin/env python3
"""Account plan math for a $500,000 account: $70,000 target (+14%) in 2 months,
$33,000 drawdown limit (-6.6%).

Uses the tested plan (C3-P, C3-B full risk; Q-OVR, Q-CONT, Q-FAIL half risk) on the
cached E8 data. Runs a bootstrap (Monte Carlo) of 2-month paths with the historical
R distribution and trade rate. Writes out/account_plan_500k.md.

Research only. Not financial advice. No orders.
"""
import json
import random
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
ACCOUNT = 500000.0
TARGET = 0.14
DD_LIMIT = 0.066
MONTHS = 3.98
TEST_START = "2026-11-01"


def stats(trades, months=MONTHS, weighted=True):
    """trades: list of dicts with R, w (weight). Ordered by entry_time."""
    tr = sorted(trades, key=lambda t: (t["entry_time"], t["sym"]))
    R = [t["R"] * (t.get("w", 1.0) if weighted else 1.0) for t in tr]
    n = len(tr)
    if not n:
        return {"n": 0, "tot": 0.0, "Rmo": 0.0, "nmo": 0.0, "avg": 0.0, "dd": 0.0, "streak": 0, "win": 0.0}
    cum = peak = dd = 0.0
    streak = ms = 0
    for r in R:
        cum += r
        peak = max(peak, cum)
        dd = min(dd, cum - peak)
        streak = streak + 1 if r < 0 else 0
        ms = max(ms, streak)
    wins = sum(1 for t in tr if t["netPips"] > 0)
    return {"n": n, "tot": sum(R), "Rmo": sum(R) / months, "nmo": n / months, "avg": statistics.mean(R),
            "dd": dd, "streak": ms, "win": 100.0 * wins / n}


def mc(Rs, per_month, f, months=2.0, n=20000, seed=7, shrink=0.0):
    """Bootstrap 2-month paths. Risk f of equity per 1R. Stop at +14% (hit) or -6.6% (breach)."""
    rnd = random.Random(seed)
    nt = round(per_month * months)
    mu = statistics.mean(Rs) if Rs else 0.0
    pool = [r - mu * shrink for r in Rs]
    hit = br = 0
    finals = []
    for _ in range(n):
        eq = 1.0
        res = None
        for _ in range(nt):
            eq *= 1.0 + f * rnd.choice(pool)
            if eq >= 1.0 + TARGET:
                res = "hit"
                break
            if eq <= 1.0 - DD_LIMIT:
                res = "br"
                break
        if res == "hit":
            hit += 1
        elif res == "br":
            br += 1
        finals.append(eq)
    return {"hit": 100.0 * hit / n, "br": 100.0 * br / n, "neither": 100.0 * (n - hit - br) / n,
            "med": 100.0 * (statistics.median(finals) - 1.0), "nt": nt}


def build_portfolio(mk, evs):
    feats = {}
    for p in dr.PLANS:
        feats[p["id"]] = q.feature(mk, evs[p["model"]], p["cfg"])["trades"]
    seen, port = set(), []
    for p in dr.PLANS:
        for t in sorted(feats[p["id"]], key=lambda x: (x["entry_time"], x["sym"])):
            k = (t["sym"], t["entry_time"], t["side"])
            if k in seen:
                continue
            seen.add(k)
            tt = dict(t)
            tt["w"] = p["weight"]
            tt["plan"] = p["id"]
            port.append(tt)
    return feats, port


def main():
    mk = q.load_market()
    evs = q.build_all_events(mk)
    feats, port = build_portfolio(mk, evs)
    s_all = stats(port)
    port_tr = [t for t in port if t["date"] < TEST_START]
    port_te = [t for t in port if t["date"] >= TEST_START]
    s_tr = stats(port_tr, months=2.26)
    s_te = stats(port_te, months=1.69)
    R_all = [t["R"] * t["w"] for t in sorted(port, key=lambda t: (t["entry_time"], t["sym"]))]
    R_te = [t["R"] * t["w"] for t in sorted(port_te, key=lambda t: (t["entry_time"], t["sym"]))]
    unit = ACCOUNT * 0.003  # reference at 0.30%
    targetR = TARGET * 100.0 / 0.30
    limitR = DD_LIMIT * 100.0 / 0.30
    req = TARGET / (2.0 * s_all["Rmo"]) * 100.0
    req_te = TARGET / (2.0 * s_te["Rmo"]) * 100.0

    L = []
    A = L.append
    fetched = datetime.fromtimestamp(mk["now"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    A("# $500,000 account plan - $70,000 target in 2 months, $33,000 drawdown")
    A("")
    A(f"Data: {fetched}  |  Window: 2026-08-23 .. 2026-12-22 (3.98 months)  |  Train < {TEST_START}, test from {TEST_START}")
    A("")
    A("Research only. Not financial advice. No orders are placed by the desk.")
    A("")
    A("## 1. Goal math")
    A("")
    A(f"- Profit target: $70,000 = **+14.0%** of $500,000 in 2 months (~42 trading days) = ~7.0% per month.")
    A(f"- Drawdown limit: $33,000 = **-6.6%** of $500,000.")
    A("- One R (risk unit) = your money risk per trade. Example: 0.30% risk per 1R = $1,500; 0.40% = $2,000.")
    A(f"- At 0.30% risk per 1R: target = {targetR:.1f}R in 2 months; drawdown limit = {limitR:.1f}R.")
    A("")
    A("## 2. Tested plan")
    A("")
    A("Full risk: C3-P and C3-B. Half risk: Q-OVR, Q-CONT, Q-FAIL. If one signal passes two plans, it is counted once (first plan in order).")
    A("")
    A("| Plan | Weight | Trades (full) | Trades/mo | Net R/mo | Avg R (weighted) | Win % | Max DD (R) | Max loss streak | Test avg R |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    for p in dr.PLANS:
        tr = feats[p["id"]]
        te = [t for t in tr if t["date"] >= TEST_START]
        raw = stats(tr, weighted=False)
        wtr = [dict(t, w=p["weight"]) for t in tr]
        sw = stats(wtr)
        A(f"| {p['id']} | {p['weight']:.1f} | {raw['n']} | {raw['nmo']:.1f} | {sw['Rmo']:+.2f} | {sw['avg']:+.3f} | {raw['win']:.1f} | {sw['dd']:+.1f} | {sw['streak']} | {statistics.mean([t['R'] for t in te]) if te else 0:+.3f} |")
    A("")
    A("Portfolio (weighted, de-duplicated):")
    A("")
    A("| Sample | Trades | Trades/mo | Net R/mo (weighted) | Avg weighted R | Win % | Max DD (weighted R) | Max loss streak |")
    A("|---|---|---|---|---|---|---|---|")
    A(f"| Train + test (in-sample) | {s_all['n']} | {s_all['nmo']:.1f} | {s_all['Rmo']:+.2f} | {s_all['avg']:+.3f} | {s_all['n']*0+s_all['win']:.1f} | {s_all['dd']:+.1f} | {s_all['streak']} |")
    A(f"| Train only | {s_tr['n']} | {s_tr['nmo']:.1f} | {s_tr['Rmo']:+.2f} | {s_tr['avg']:+.3f} | {s_tr['win']:.1f} | {s_tr['dd']:+.1f} | {s_tr['streak']} |")
    A(f"| Test only ({TEST_START} ..) | {s_te['n']} | {s_te['nmo']:.1f} | {s_te['Rmo']:+.2f} | {s_te['avg']:+.3f} | {s_te['win']:.1f} | {s_te['dd']:+.1f} | {s_te['streak']} |")
    A("")
    A("These are in-sample results from the settings that scored best in a large search. Treat them as the optimistic case.")
    A("")
    A("## 3. Risk needed to reach the target by expectation")
    A("")
    A(f"- At the in-sample rate ({s_all['Rmo']:+.2f} weighted R/month = {2 * s_all['Rmo']:.1f}R in 2 months): risk **{req:.2f}% per 1R** gives expected +14.0%.")
    A(f"- At the test-only rate ({s_te['Rmo']:+.2f} weighted R/month = {2 * s_te['Rmo']:.1f}R in 2 months): risk **{req_te:.2f}% per 1R** gives expected +14.0%.")
    A(f"- Historical max drawdown of the portfolio: {s_all['dd']:+.1f}R (in-sample), {s_te['dd']:+.1f}R (test only). At {req:.2f}% risk that is ${s_all['dd'] * req / 100 * ACCOUNT:+,.0f} (in-sample) and ${s_te['dd'] * req / 100 * ACCOUNT:+,.0f} (test only).")
    A("")
    A("## 4. Two-month outcome odds (bootstrap, 20,000 paths)")
    A("")
    A("Method: resample the plan's weighted R values with replacement, take the historical number of trades in 2 months, compound at risk f per 1R. Stop when equity reaches +14% (target hit) or -6.6% (drawdown breach). No stop = neither. This assumes trades are independent and the historical distribution repeats. Real markets are worse: correlated pairs, news gaps, regime change.")
    A("")
    A("| Scenario | Risk per 1R | Trades in 2 mo | P(hit +14% first) | P(hit -6.6% first) | P(neither) | Median end |")
    A("|---|---|---|---|---|---|---|")
    scenarios = [("In-sample edge", R_all, s_all["nmo"], 0.0), ("Test-only edge", R_te, s_te["nmo"], 0.0),
                 ("Edge halved", R_all, s_all["nmo"], 0.5), ("Edge zero (no edge)", R_all, s_all["nmo"], 1.0)]
    for label, Rs, pm, shrink in scenarios:
        for f in (0.003, 0.004, 0.005, 0.0075):
            m = mc(Rs, pm, f, shrink=shrink)
            A(f"| {label} | {f * 100:.2f}% (${f * ACCOUNT:,.0f}) | {m['nt']} | {m['hit']:.1f}% | {m['br']:.1f}% | {m['neither']:.1f}% | {m['med']:+.2f}% |")
    A("")
    A("## 5. What this means and the rules for the $500,000 account")
    A("")
    A("1. **No one can promise the $70,000 in 2 months.** The plan has a positive tested edge, but the samples are small (portfolio n=%d, top setup n=46) and the test-only window is only 1.7 months." % s_all["n"])
    A("2. **Start at 0.30% risk per 1R ($1,500; Quarter plans $750).** This is the tested forward-test size in `daily_routine.py`. If the forward test confirms the edge (30+ trades, positive), you can move to 0.35-0.40%. Never above 0.50% ($2,500).")
    A("3. **If the real edge is half of the backtest, the target becomes close to a coin flip at 0.40%** and the drawdown breach risk rises to about 5.6%. At 0.50% with no edge, the chance of breaching -6.6% first is about 54%. Small risk keeps you alive long enough for the edge to show.")
    A("4. **Daily limits:** maximum 3 new trades per day; one trade per pair, side and day; stop trading for the day after 2 losses; no new 3-day hold before the weekend.")
    A("5. **Pause rule:** stop and review if the forward test shows 30+ closed trades with weighted net R <= 0, or the account is -4.0% ($20,000) from the start.")
    A("6. **Do not chase the target.** If you are behind pace, do not raise risk. If you hit $70,000 early, reduce size to 0.20% or stop.")
    A("7. **Forward test first.** Run `forward_test.py` daily and mirror it on the demo. 0.30% risk on the demo is the same exercise as the live plan.")
    A("")
    A("## Limits")
    A("")
    A("- Settings were picked as the best of a large search (overfitting risk).")
    A("- Portfolio includes 3-day holds: weekend and news gaps can exceed the stop.")
    A("- Cost model is 2 pips per trade; slippage on indices/BTC can be larger.")
    A("- Quarter plans (Q-OVR, Q-CONT, Q-FAIL) had weak breadth in earlier checks (3/5 to 4/5 months, 4/9 to 7/8 pairs) and are set at half risk.")
    A("- Monte Carlo assumes independent trades and a stable edge.")
    A("")
    A("Generated by `btmm_desk/scripts/account_plan.py`.")
    md = "\n".join(L) + "\n"
    OUT.mkdir(exist_ok=True)
    (OUT / "account_plan_500k.md").write_text(md)
    (OUT / "account_plan_500k.json").write_text(json.dumps({
        "dataFetchedAt": fetched, "windowMonths": MONTHS, "portfolio": {"insample": s_all, "train": s_tr, "test": s_te},
        "riskNeededPctPerR": {"insample": req, "test": req_te}, "targetR_at_0.30pct": targetR, "ddR_at_0.30pct": limitR,
        "referenceRisk": {"account": ACCOUNT, "target": TARGET, "ddLimit": DD_LIMIT},
    }, indent=1))
    print(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
