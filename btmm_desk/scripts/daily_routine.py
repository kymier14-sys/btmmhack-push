#!/usr/bin/env python3
"""Automated daily prep and signal scanner for the BTMM desk (research only).

Steps:
  1. Refresh E8 price history (read-only) when the cache is stale.
  2. Build the session map: yesterday's 3-Day Cycle tag, expected phase today,
     ADR(14), ADR bands, gap from each band to the nearest Large Quarter Point.
  3. Scan today's 15m candles with the tested plans: C3 ADR rejection (core,
     full risk) and Quarter setups Q_OVR / Q_CONT / Q_FAIL (half risk).
  4. Write out/daily_plan_<date>.md + .json and out/daily_plan_latest.md/.json.

No orders. No execution keys. The trader places every trade manually.
"""
import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import quarters_adr_3dc as q  # noqa: E402

DATA = ROOT / "data" / "e8_watchlist.json"
OUT = ROOT / "out"
FETCH = HERE / "fetch_e8_data.py"

# Forward-test plans. Settings are identical to the tested featured rows.
PLANS = [
    {"id": "C3-P", "group": "core", "weight": 1.0, "model": "C3_adr", "filter": "dc_skip2_adrnear",
     "name": "C3 ADR rejection, band near LQP, not Day 2 | SL 50, nearest LQP, exit 3d",
     "cfg": {"model": "C3_adr", "filter": "dc_skip2_adrnear", "side": "both", "sl_mode": "fixed",
             "sl_val": 50.0, "tp_mode": "near", "tp_val": 0.0, "exit": "3d"}},
    {"id": "C3-B", "group": "core", "weight": 1.0, "model": "C3_adr", "filter": "dc_day1",
     "name": "C3 ADR rejection, expected Day 1 | stop extreme+3, TP 100, exit day",
     "cfg": {"model": "C3_adr", "filter": "dc_day1", "side": "both", "sl_mode": "struct",
             "sl_val": 3.0, "tp_mode": "fixed", "tp_val": 100.0, "exit": "day"}},
    {"id": "Q-OVR", "group": "half", "weight": 0.5, "model": "Q_OVR", "filter": "dc_skip2_adrnear",
     "name": "Quarter overshoot rejection, band near LQP, not Day 2 | SL 40, TP 2R, exit 3d",
     "cfg": {"model": "Q_OVR", "filter": "dc_skip2_adrnear", "side": "both", "sl_mode": "fixed",
             "sl_val": 40.0, "tp_mode": "R", "tp_val": 2.0, "exit": "3d"}},
    {"id": "Q-CONT", "group": "half", "weight": 0.5, "model": "Q_CONT", "filter": "dc_align",
     "name": "Quarter transition breakout, expected Day 3 fade | SL 40, quarter target, exit 3d",
     "cfg": {"model": "Q_CONT", "filter": "dc_align", "side": "both", "sl_mode": "fixed",
             "sl_val": 40.0, "tp_mode": "tgt", "tp_val": 0.0, "exit": "3d"}},
    {"id": "Q-FAIL", "group": "half", "weight": 0.5, "model": "Q_FAIL", "filter": "dc_align",
     "name": "Quarter early transition failure, expected Day 3 fade | SL 40, quarter target, exit 3d",
     "cfg": {"model": "Q_FAIL", "filter": "dc_align", "side": "both", "sl_mode": "fixed",
             "sl_val": 40.0, "tp_mode": "tgt", "tp_val": 0.0, "exit": "3d"}},
]
PAPER_MODELS = ["Q_HES", "Q_HALF", "Q_3DAY", "Q_WAVE"]
MAX_TRADES_DAY = 3


def date_ts(d):
    return int(datetime.strptime(d, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())


def pfmt(sym, v):
    if sym in ("GBPUSD", "GBPCHF"):
        return f"{v:.5f}"
    if sym == "GBPJPY":
        return f"{v:.3f}"
    return f"{v:.1f}"


def lq_gap(price, pip):
    u = price / pip
    return min(u - q.lqp_floor_pips(u), q.lqp_ceil_pips(u) - u)


def ensure_data(max_age_min=20.0, force=False, allow=True, quiet=False):
    """Refresh the E8 price cache when stale. Read-only price history only."""
    fetched = None
    if DATA.exists():
        try:
            fetched = json.loads(DATA.read_text()).get("fetchedAt")
        except Exception:
            fetched = None
    age = (time.time() - fetched) / 60.0 if fetched else 1e9
    msg = None
    if (force or age > max_age_min) and allow:
        if os.environ.get("E8_API_KEY", "").strip():
            r = subprocess.run([sys.executable, str(FETCH)], capture_output=True, text=True)
            if r.returncode == 0:
                msg = "E8 price data refreshed (read-only)."
            else:
                msg = "WARN: E8 refresh failed, using cache: " + (r.stderr or r.stdout).strip()[-200:]
        else:
            msg = "WARN: E8_API_KEY is not set. Using cached data."
    fetched = json.loads(DATA.read_text())["fetchedAt"]
    if msg and not quiet:
        print(msg)
    return fetched


def session_day_of(mk, want=None):
    if want:
        ts = date_ts(want)
        has = any(ts in s["day_order"] for s in mk["sym"].values())
        return want, has
    today = q.fdate(mk["now"])
    ts = date_ts(today)
    if any(ts in s["day_order"] for s in mk["sym"].values()):
        return today, True
    last = max(s["dlist"][-1] for s in mk["sym"].values() if s["dlist"])
    return q.fdate(last), False


def build_session_map(mk, session_day):
    ts = date_ts(session_day)
    rows = []
    for sym in q.SYMBOLS:
        s = mk["sym"][sym]
        ctx = q.day_ctx(mk, sym, ts)
        if not ctx or not ctx["adr"]:
            continue
        pip = s["pip"]
        idxs = s["by_day"].get(ts, [])
        hi = max(s["H"][i] for i in idxs) if idxs else None
        lo = min(s["L"][i] for i in idxs) if idxs else None
        gap_hi = lq_gap(ctx["up"], pip)
        gap_lo = lq_gap(ctx["dn"], pip)
        gap = min(gap_hi, gap_lo)
        exp, run = ctx["exp_phase"], ctx["run_dir_prev"]
        if exp == "Day 2":
            note = "Day 2 - skip C3"
        elif exp == "Day 3":
            note = f"Day 3 - fade {'up' if run == 'up' else 'down'} run ({'sells' if run == 'up' else 'buys'} only for Q-CONT/Q-FAIL)"
        else:
            note = "Day 1 - fresh cycle"
        price = s["C"][-1]
        rows.append({
            "sym": sym, "pip": pip, "prevTag": ctx["prev_tag"], "expPhase": exp, "runDirPrev": run,
            "expNote": note, "dayOpen": ctx["day_open"], "adrPips": round(ctx["adr"] / pip, 1),
            "bandLow": ctx["dn"], "bandHigh": ctx["up"], "gapLow": round(gap_lo, 1), "gapHigh": round(gap_hi, 1),
            "gap": round(gap, 1), "confluence": gap <= 25.0, "c3Allowed": exp != "Day 2",
            "lastPrice": price, "lastBar": q.ftime(s["T"][-1]), "barsToday": len(idxs),
            "rangePips": round((hi - lo) / pip, 1) if idxs else 0.0,
            "rangePctAdr": round(100.0 * (hi - lo) / ctx["adr"], 0) if idxs else 0.0,
            "lqpBelow": q.lqp_floor_pips(price / pip) * pip, "lqpAbove": q.lqp_ceil_pips(price / pip) * pip,
        })
    return rows


def collect_signals(mk, evs, session_day, account, risk_pct):
    unit = account * risk_pct / 100.0
    rows, paper = [], []
    for p in PLANS:
        cfg = p["cfg"]
        flt = q.FILTERS[p["filter"]]
        for ev in evs[p["model"]]:
            if ev["date"] != session_day or not flt(ev):
                continue
            sym = ev["sym"]
            pip = mk["sym"][sym]["pip"]
            st = q.sl_tp(ev, cfg, pip)
            if st is None:
                continue
            sl, tp, risk = st
            d = ev["dir"]
            rew = d * (tp - ev["entry"]) / pip
            rows.append({
                "plan": p["id"], "group": p["group"], "weight": p["weight"], "name": p["name"],
                "model": ev["model"], "sym": sym, "side": ev["side"], "dir": "long" if d == 1 else "short",
                "time": q.ftime(ev["ts"]), "entry": ev["entry"], "sl": sl, "tp": tp,
                "riskPips": round(risk, 1), "rewardPips": round(rew, 1), "rr": round(rew / risk, 2),
                "expPhase": ev["feat"]["exp_phase"], "prevTag": ev["feat"]["prev_tag"],
                "adrGap": ev["feat"]["adr_lqp_gap"], "dcAlign": ev["feat"]["dc_align"],
                "riskUsd": round(unit * p["weight"], 2), "setting": q.cfg_label(cfg),
            })
    rows.sort(key=lambda r: (r["time"], r["sym"], r["plan"]))
    seen = {}
    for r in rows:
        seen.setdefault((r["sym"], r["time"], r["side"]), []).append(r["plan"])
    for r in rows:
        r["also"] = [x for x in seen[(r["sym"], r["time"], r["side"])] if x != r["plan"]]
    for m in PAPER_MODELS:
        for ev in evs[m]:
            if ev["date"] != session_day:
                continue
            paper.append({"time": q.ftime(ev["ts"]), "sym": ev["sym"], "model": m, "side": ev["side"],
                          "entry": ev["entry"], "expPhase": ev["feat"]["exp_phase"],
                          "adrGap": ev["feat"]["adr_lqp_gap"]})
    paper.sort(key=lambda r: (r["time"], r["sym"], r["model"]))
    return rows, paper


def render_md(plan):
    L = []
    A = L.append
    acc = plan["account"]
    rp = plan["riskPct"]
    unit = acc * rp / 100.0
    fetched = datetime.fromtimestamp(plan["fetchedAt"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    A(f"# Daily trade plan - {plan['sessionDay']} (UTC)")
    A("")
    A(f"Generated: {plan['generated']}  |  Data fetched: {fetched}")
    A(f"Account model: ${acc:,.0f}  |  Risk per 1R: {rp:.2f}% = ${unit:,.0f}  |  Quarter plans (Q-*) use half risk (${unit * 0.5:,.0f} per 1R)")
    A("")
    A("**Research plan only. No orders are placed by the desk. You place every trade manually.**")
    if plan["warnings"]:
        A("")
        for w in plan["warnings"]:
            A(f"> {w}")
    A("")
    A("## 1. Session map (state known at the open of this UTC day)")
    A("")
    A("| Pair | Yesterday 3DC | Expected today | Prior run | Day open | ADR(14) pips | ADR band low | ADR band high | Gap band<->LQP (pips) | Confluence (<=25) | C3 allowed | Last price | Day range so far |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in plan["sessionMap"]:
        sym = r["sym"]
        rng = f"{r['rangePips']:.0f} pips ({r['rangePctAdr']:.0f}% ADR)" if r["barsToday"] else "-"
        allowed = "YES" if r["c3Allowed"] else "NO (Day 2)"
        conf = f"YES ({r['gap']:.1f})" if r["confluence"] else f"no ({r['gap']:.1f})"
        A(f"| {sym} | {r['prevTag']} | {r['expNote']} | {r['runDirPrev'] or '-'} | {pfmt(sym, r['dayOpen'])} | {r['adrPips']:.1f} | "
          f"{pfmt(sym, r['bandLow'])} | {pfmt(sym, r['bandHigh'])} | low {r['gapLow']:.1f} / high {r['gapHigh']:.1f} | {conf} | {allowed} | "
          f"{pfmt(sym, r['lastPrice'])} | {rng} |")
    A("")
    A("Reading the table:")
    A("- **3DC** = 3-Day Cycle tag of the last completed day. **Expected today** is the phase for today (causal: yesterday only).")
    A("- **Day 2 - skip C3**: no C3 trade today. **Day 3**: Q-CONT / Q-FAIL only, in the fade direction shown. **Day 1**: fresh cycle, C3-B allowed.")
    A("- **Gap band<->LQP**: distance in pips from the nearer ADR band to the nearest Large Quarter Point (level every 250 pips). <= 25 pips = confluence.")
    A("")
    A("## 2. Actionable signals today (15m, since 00:00 UTC)")
    A("")
    if plan["signals"]:
        A("| Time (UTC) | Pair | Plan | Side | Entry | Stop | Target | Risk pips | Reward pips | R:R | 1R $ (weighted) | Phase / gap | Also passes |")
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for s in plan["signals"]:
            sym = s["sym"]
            also = ", ".join(s["also"]) if s["also"] else "-"
            info = f"{s['expPhase']} / {s['adrGap']} pips"
            A(f"| {s['time'][11:]} | {sym} | {s['plan']} | {s['dir']} | {pfmt(sym, s['entry'])} | {pfmt(sym, s['sl'])} | {pfmt(sym, s['tp'])} | "
              f"{s['riskPips']:.1f} | {s['rewardPips']:.1f} | {s['rr']:.2f} | ${s['riskUsd']:,.0f} | {info} | {also} |")
        A("")
        A("Plan key:")
        for p in PLANS:
            A(f"- **{p['id']}** ({'full' if p['weight'] == 1.0 else 'half'} risk): {p['name']}")
        A("")
        A("Rules for these signals:")
        A("- Same pair, same side, same day = one trade. If a signal passes both C3-P and C3-B, take it once (prefer C3-P if both fit).")
        A(f"- Maximum {MAX_TRADES_DAY} new trades per day. Priority: C3-P, C3-B, Q-OVR, Q-CONT, Q-FAIL.")
        A("- Size each trade so that a stop hit loses the 1R $ shown. Set lot size from the stop distance.")
        A("- Exit at target, at the exit rule (day close or 3 trading days), or at stop. Do not open a new 3-day hold right before the weekend.")
        A("- Before you click: check the signal candle on your chart, check the spread, and check that no major news is due in the next 15 minutes.")
    else:
        A("No signal from the tested plans yet for this UTC day.")
        A("")
        A("Watch list: wait for a 15m candle that pokes the ADR band and closes back inside (C3), or the Quarter triggers (Q-OVR / Q-CONT / Q-FAIL) at a Large Quarter Point. Re-run this script after the next 15m close.")
        A("")
        A("Plan key:")
        for p in PLANS:
            A(f"- **{p['id']}** ({'full' if p['weight'] == 1.0 else 'half'} risk): {p['name']}")
    A("")
    A("## 3. Other Quarter signals today (not in the plan - paper only)")
    A("")
    if plan["paper"]:
        A("| Time (UTC) | Pair | Model | Side | Entry | Expected phase | Gap band<->LQP |")
        A("|---|---|---|---|---|---|---|")
        for r in plan["paper"][:25]:
            sym = r["sym"]
            A(f"| {r['time'][11:]} | {sym} | {r['model']} | {r['side']} | {pfmt(sym, r['entry'])} | {r['expPhase']} | {r['adrGap']} |")
        if len(plan["paper"]) > 25:
            A(f"| ... | | | | | | ({len(plan['paper']) - 25} more in JSON) |")
        A("")
        A("These models failed the breadth test or are too rare. Log them on paper only. Do not trade them.")
    else:
        A("None today.")
    A("")
    A("## 4. Manual checklist")
    A("")
    A("- [ ] Read the session map. Mark pairs with Day 2 (C3 off) and Day 3 (Q fade only).")
    A("- [ ] For each signal: open the chart, confirm the 15m candle closed as listed, confirm price/levels match.")
    A("- [ ] Set entry (market at next open), stop and target exactly as shown. Size to the 1R $ shown.")
    A("- [ ] Log the fill in your journal (time, pair, plan, entry, stop, target, lot, risk $).")
    A("- [ ] Run `forward_test.py` at the end of the day to update the paper forward test.")
    A("")
    A("Generated by `btmm_desk/scripts/daily_routine.py`. Not financial advice.")
    return "\n".join(L) + "\n"


def make_plan(account=500000.0, risk_pct=0.30, want_date=None, max_age_min=20.0, force=False, allow_refresh=True, quiet=False):
    fetched = ensure_data(max_age_min, force, allow_refresh, quiet)
    mk = q.load_market()
    session_day, is_today = session_day_of(mk, want_date)
    evs = q.build_all_events(mk)
    smap = build_session_map(mk, session_day)
    signals, paper = collect_signals(mk, evs, session_day, account, risk_pct)
    warnings = []
    if not is_today:
        warnings.append(f"Note: no 15m data for today in this cache. Showing the last session in the data: {session_day}.")
    if evs["C3_adr"]:
        last_any = max(e["ts"] for m in evs for e in evs[m]) if any(evs.values()) else fetched
        info = {"sessionDay": session_day, "isToday": is_today, "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                "fetchedAt": fetched, "account": account, "riskPct": risk_pct, "unitRiskUsd": round(account * risk_pct / 100.0, 2),
                "sessionMap": smap, "signals": signals, "paper": paper, "warnings": warnings}
    else:
        info = {"sessionDay": session_day, "isToday": is_today, "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                "fetchedAt": fetched, "account": account, "riskPct": risk_pct, "unitRiskUsd": round(account * risk_pct / 100.0, 2),
                "sessionMap": smap, "signals": signals, "paper": paper, "warnings": warnings}
    return info


def save_plan(plan):
    OUT.mkdir(parents=True, exist_ok=True)
    md = render_md(plan)
    day = plan["sessionDay"]
    (OUT / f"daily_plan_{day}.md").write_text(md)
    (OUT / f"daily_plan_{day}.json").write_text(json.dumps(plan, indent=1))
    (OUT / "daily_plan_latest.md").write_text(md)
    (OUT / "daily_plan_latest.json").write_text(json.dumps(plan, indent=1))
    return day


def print_brief(plan, full=True):
    print(f"Daily plan {plan['sessionDay']} (UTC) | data {datetime.fromtimestamp(plan['fetchedAt'], timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} | account ${plan['account']:,.0f} | 1R {plan['riskPct']:.2f}% = ${plan['unitRiskUsd']:,.0f}")
    if full:
        allowed = [r["sym"] for r in plan["sessionMap"] if r["c3Allowed"]]
        conf = [f"{r['sym']}({r['gap']:.0f})" for r in plan["sessionMap"] if r["confluence"]]
        print("C3 allowed today:", ", ".join(allowed) if allowed else "none")
        print("Confluence (band within 25 pips of LQP):", ", ".join(conf) if conf else "none")
    print(f"Actionable signals today: {len(plan['signals'])}")
    for s in plan["signals"]:
        print(f"  {s['time'][11:]} {s['sym']} {s['plan']} {s['dir']} entry {pfmt(s['sym'], s['entry'])} SL {pfmt(s['sym'], s['sl'])} TP {pfmt(s['sym'], s['tp'])} risk {s['riskPips']} pips R:R {s['rr']} 1R=${s['riskUsd']:,.0f} [{s['expPhase']}, gap {s['adrGap']}]")
    if full:
        print(f"Paper-only Quarter signals today: {len(plan['paper'])}")
    for w in plan["warnings"]:
        print("NOTE:", w)


def main():
    ap = argparse.ArgumentParser(description="BTMM desk daily plan generator (research only, no orders).")
    ap.add_argument("--date", help="UTC date YYYY-MM-DD (default: latest session in data)")
    ap.add_argument("--refresh", action="store_true", help="force E8 data refresh")
    ap.add_argument("--no-refresh", action="store_true", help="never refresh; use cache")
    ap.add_argument("--max-age", type=float, default=20.0, help="auto-refresh when cache is older than N minutes (default 20)")
    ap.add_argument("--account", type=float, default=500000.0)
    ap.add_argument("--risk-pct", type=float, default=0.30, help="risk per 1R in percent of account (default 0.30)")
    ap.add_argument("--loop", type=float, default=0.0, help="watch mode: re-scan every N minutes until stopped (Ctrl+C)")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    if a.loop and a.loop > 0:
        print(f"Watch mode: re-scan every {a.loop:g} min (Ctrl+C to stop). No orders are placed.")
        while True:
            try:
                plan = make_plan(a.account, a.risk_pct, None, a.max_age, not a.no_refresh, not a.no_refresh, True)
                day = save_plan(plan)
                print("----", datetime.now(timezone.utc).strftime("%H:%M UTC"))
                print_brief(plan, full=False)
                r = subprocess.run([sys.executable, str(HERE / "forward_test.py"), "--no-refresh"], capture_output=True, text=True)
                if r.returncode == 0:
                    line = next((x for x in r.stdout.splitlines() if x.startswith("Closed ")), None)
                    if line:
                        print("Forward test:", line)
                print(f"Saved {OUT / ('daily_plan_' + day + '.md')}", flush=True)
            except KeyboardInterrupt:
                print("Stopped.")
                return 0
            except Exception as e:
                print("WARN loop error:", e, flush=True)
            try:
                time.sleep(a.loop * 60.0)
            except KeyboardInterrupt:
                print("Stopped.")
                return 0
    plan = make_plan(a.account, a.risk_pct, a.date, a.max_age, a.refresh, not a.no_refresh, a.quiet)
    day = save_plan(plan)
    if not a.quiet:
        print_brief(plan, full=True)
        print(f"Saved {OUT / ('daily_plan_' + day + '.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
