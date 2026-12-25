#!/usr/bin/env python3
"""ADR tracker weekly report and paper forward log export (read-only).

Fetches the live tracker status from the alert Worker (/api/tracker) and writes:
  out/adr_tracker_weekly.md      weekly snapshot, ladders, cycles, forward log
  trades/adr_tracker_events.csv  all tracker events with paper outcomes

No orders, no network calls other than the one GET. No keys are needed: the
status endpoint is public read-only. A browser-like User-Agent is sent because
the Worker edge rejects some Python default agents.

Run: python3 btmm_desk/scripts/adr_tracker_weekly.py
"""
import csv
import json
import math
import statistics
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out"
TRADES = ROOT / "trades"
URL = "https://btmmhack-alerts.btmmhack.workers.dev/api/tracker"
STUDY_JSON = OUT / "adr_peak_study.json"
LADDER_JSON = OUT / "adr_ladder_study.json"


def iso_utc(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def day_utc(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def num(v, dp=2, sign=False):
    if v is None or (isinstance(v, float) and not math.isfinite(v)):
        return "-"
    s = f"{v:+.{dp}f}" if sign else f"{v:.{dp}f}"
    return s


def pct(n, d):
    return "-" if not d else f"{100.0 * n / d:.1f}%"


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.loads(r.read().decode("utf-8"))


def md_table(headers, rows):
    out = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
    for row in rows:
        out.append("| " + " | ".join("" if c is None else str(c) for c in row) + " |")
    return "\n".join(out)


def short_event(e):
    t = e.get("type")
    if t == "adr_touch":
        return f"{e.get('mult')}x ADR {e.get('side')} touch @ {num(e.get('price'), e.get('prec', 2))} (fade {'sell' if e.get('dir') == -1 else 'buy'})"
    if t == "new_peak":
        return f"{e.get('peakLabel')} confirmed, {e.get('cycleDir')} cycle, peak {num(e.get('peakPrice'), e.get('prec', 2))} (paper {'sell' if e.get('dir') == -1 else 'buy'})"
    if t == "cycle_level":
        roman = {1: "I", 2: "II", 3: "III"}.get(e.get("level"), str(e.get("level")))
        return f"Cycle Level {roman} reached, {e.get('cycleDir')} cycle from {e.get('peakLabel')} {num(e.get('peakPrice'), e.get('prec', 2))} (paper {'sell' if e.get('dir') == -1 else 'buy'})"
    if t == "level3_confluence":
        return f"Level III + ADR: 1.5x {e.get('side')} band {num(e.get('band'), e.get('prec', 2))}, cycle {e.get('cycleDir')} at Level III"
    return str(t)


def outcome_text(e):
    parts = []
    def pair(mfe, mae, label, flag):
        if e.get(flag) and (e.get(mfe) is not None or e.get(mae) is not None):
            parts.append(f"{label} MFE {num(e.get(mfe), 2, True)} / MAE {num(e.get(mae), 2, True)} R")
    pair("mfe1hR", "mae1hR", "1h", "done1h")
    pair("mfe2hR", "mae2hR", "2h", "done2h")
    pair("mfeEodR", "maeEodR", "EOD", "doneEod")
    pair("mfe1dR", "mae1dR", "1d", "doneD1")
    pair("mfe3dR", "mae3dR", "3d", "doneD3")
    if e.get("type") == "adr_touch" and e.get("doneEod") and e.get("backToOpen") is not None:
        parts.append("back to open " + ("yes" if e.get("backToOpen") else "no"))
    if e.get("nextLevelMult") is not None:
        parts.append(f"next {e.get('nextLevelMult')}x hit {iso_utc(e.get('nextLevelTs'))[11:16]} UTC")
    return "; ".join(parts) if parts else "outcomes pending"


def baseline_section():
    lines = []
    if not STUDY_JSON.exists():
        return ["- Historical study file not found (out/adr_peak_study.json)."]
    st = json.loads(STUDY_JSON.read_text())
    tot = st.get("total", {})
    meta = st.get("meta", {})
    lines.append(f"- Source: `out/adr_peak_study.md` (generated {meta.get('generatedAt', '?')}); E8 5m data, 6 months, 9 symbols, same causal rules as the live tracker (version 2).")
    lines.append(f"- Evaluated symbol-days: **{tot.get('evalDays')}**; 3x ADR first touches: **{tot.get('touches3x')}**; days with any >=1.5x ADR touch: **{tot.get('touch15Days')}** ({pct(tot.get('touch15Days', 0), tot.get('evalDays', 0))}).")
    lines.append(f"- Level III + ADR days (Level III reached before the day's first >=1.5x touch): **{tot.get('touch15Levels3')}** ({pct(tot.get('touch15Levels3', 0), tot.get('evalDays', 0))} of days, {pct(tot.get('touch15Levels3', 0), tot.get('touch15Days', 0))} of >=1.5x days). Aligned with the cycle direction: **{tot.get('touch15Levels3Aligned')}**.")
    lines.append(f"- 3x ADR touches while at Level III: **{tot.get('touches3xLevels3')}** of {tot.get('touches3x')}.")
    cycles = st.get("cycles", [])
    if cycles:
        l3 = [c for c in cycles if c.get("l3")]
        med_p3 = statistics.median([c["daysPeakTo3"] for c in l3 if c.get("daysPeakTo3") is not None]) if l3 else None
        med_l3next = statistics.median([c["daysL3ToNext"] for c in l3 if c.get("daysL3ToNext") is not None]) if l3 else None
        med_cycle = statistics.median([c["daysToNext"] for c in cycles if c.get("daysToNext") is not None])
        lines.append(f"- 3-day cycles: **{len(cycles)}** confirmed peaks (PFH+PFL) across 9 symbols and about 6 months; median cycle length **{med_cycle:.2f} calendar days**; median peak to Level III **{med_p3:.2f} days**; median Level III to opposite peak **{med_l3next:.2f} days**.")
    asia = st.get("asia", [])
    if asia:
        q4 = asia[-1]
        q1 = asia[0]
        lines.append(f"- Asian range filter (00:00-07:00 UTC range / ADR): days in the top quartile had a >=1.5x ADR touch on **{q4[4]}%** of days vs **{q1[4]}%** in the bottom quartile. This is a description of the sample, not a validated edge.")
    lines.append("- The draft rule without the freshness limit (5-day extreme made within the last 2 days) and the Level III flip limit gave 8,594 peaks (about 6 per symbol-day). The live rule includes both limits. Small sample; no costs, stops or PnL; not financial advice.")
    return lines


def main():
    try:
        d = fetch(URL)
    except Exception as e:
        print(f"ERROR: cannot fetch {URL}: {e}", file=sys.stderr)
        return 1
    if not d.get("ok"):
        print(f"ERROR: tracker not ok: {d}", file=sys.stderr)
        return 1
    generated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    events = d.get("events", [])
    events_sorted = sorted(events, key=lambda e: (e.get("ts", 0), e.get("id", "")))
    events_new = sorted(events, key=lambda e: (e.get("ts", 0), e.get("id", "")), reverse=True)
    live = [e for e in events_sorted if not e.get("boot")]
    week_start = d.get("weekStart", d.get("week", {}).get("start", 0))
    week_live = [e for e in live if e.get("ts", 0) >= week_start]
    s = d.get("summary", {})
    w = d.get("week", {})
    fwd = d.get("forward", {})

    md = []
    md.append("# ADR tracker - weekly report (UTC)")
    md.append("")
    md.append(f"Generated {generated} from `GET /api/tracker`. Service: https://btmmhack-alerts.btmmhack.workers.dev/tracker")
    md.append("")
    md.append("**Research logger only. Paper outcomes, no orders, no stops, no costs. Not financial advice.**")
    md.append("")
    md.append("## Snapshot")
    md.append(f"- Worker last check: **{iso_utc(d.get('lastRun', 0))}** (day {d.get('day')}); tracker booted {iso_utc(d.get('bootAt', 0))}; version {d.get('version')}.")
    md.append(f"- Pairs selected: **{len(d.get('selected', []))}**; tracker pair errors: {len(d.get('errors', []))}; fatal feed error: {d.get('fatal') or 'none'}.")
    md.append(f"- Events stored: **{len(events)}** total: {len(live)} live, {len(events) - len(live)} boot baseline. Boot touches are today's touches logged at first start (no push; not counted in live/week stats).")
    md.append(f"- UTC week start: **{iso_utc(week_start)}**. This week: {s.get('eventsWeek', 0)} live events, {s.get('threeXWeek', 0)} 3x ADR touches, {s.get('twoXWeek', 0)} 2x, {s.get('oneXWeek', 0)} 1x.")
    md.append("")

    md.append("## 1. Current ladders and 3-day cycles")
    rows = []
    for x in d.get("symbols", []):
        if x.get("empty"):
            rows.append([x.get("e8"), "waiting"] + ["-"] * 9)
            continue
        c = x.get("cycle")
        if c:
            cyc = f"{c.get('dir')} cycle, {c.get('peakLabel')}, {c.get('phaseLabel')}"
            peak = f"{num(c.get('peakPrice'), x.get('prec'))} ({num(c.get('ageDays'), 1)}d old, now {num(c.get('fromPeakAdr'), 2, True)}x ADR from peak)"
            nl = c.get("nextLevel")
            nxt = f"Level {nl.get('label')} at {num(nl.get('price'), x.get('prec'))} ({round(nl.get('distPips') or 0)} pips)" if nl else "all levels reached"
        else:
            cyc, peak, nxt = "waiting for peak", "-", "-"
        rows.append([
            x.get("e8"), num(x.get("price"), x.get("prec")), num(x.get("dayOpen"), x.get("prec")),
            num(x.get("adrPips"), 1), f"{num(x.get('highMult'), 2, True)} / {num(x.get('lowMult'), 2, True)}",
            cyc, peak, nxt, x.get("error") or "",
        ])
    md.append(md_table(["Pair", "Price", "Day open", "ADR(14) pips", "Range H/L x ADR", "Cycle", "Peak", "Next level", "Note"], rows))
    md.append("")

    md.append(f"## 2. ADR band touches this week (since {iso_utc(week_start)})")
    bt = w.get("bandTouches", [])
    md.append(md_table(["Band", "UP this week", "DOWN this week", "Total this week", "All live"], [[f"{b.get('m')}x ADR", b.get("up"), b.get("down"), b.get("total"), b.get("allTime")] for b in bt]))
    md.append("")
    tx = w.get("threeXByPair", [])
    md.append("- 3x ADR by pair (week / all live): " + " | ".join(f"{x.get('e8')} {x.get('n')}/{x.get('nAll')}" for x in tx))
    ce = w.get("cycleEvents", {})
    md.append(f"- Cycle events this week: peaks {ce.get('newPeak', 0)} | level reaches {ce.get('cycleLevel', 0)} | Level III + ADR {ce.get('confluence', 0)}.")
    md.append("")

    md.append("## 3. Forward paper log (live events only, all time)")
    md.append("MFE/MAE are average excursions in ADR units after the event entry, in the fade/cycle direction. 1.0 = one ADR(14). No stops, no costs. Each average uses only events where that horizon has ended; n is all live events in the group.")
    md.append("")
    md.append("### By ADR band")
    rows = []
    for r in fwd.get("byBand", []):
        rows.append([f"{r.get('m')}x ADR", r.get("n"), f"{num(r.get('mfe2hR'), 2, True)} / {num(r.get('mae2hR'), 2, True)}", f"{num(r.get('mfeEodR'), 2, True)} / {num(r.get('maeEodR'), 2, True)}", f"{num(r.get('mfe1dR'), 2, True)} / {num(r.get('mae1dR'), 2, True)}", f"{num(r.get('mfe3dR'), 2, True)} / {num(r.get('mae3dR'), 2, True)}", (f"{num(r.get('backToOpenPct'), 1)}%" if r.get('backToOpenPct') is not None else "-")])
    if not rows:
        rows = [["-", 0, "-", "-", "-", "-", "-"]]
    md.append(md_table(["Band", "n", "2h MFE/MAE", "EOD MFE/MAE", "1d MFE/MAE", "3d MFE/MAE", "Back to open"], rows))
    md.append("")
    md.append("### By event type")
    names = {"adr_touch": "ADR touch", "new_peak": "Peak formation", "cycle_level": "Cycle level", "level3_confluence": "Level III + ADR"}
    rows = []
    for r in fwd.get("byType", []):
        rows.append([names.get(r.get("type"), r.get("type")), r.get("n"), f"{num(r.get('mfe2hR'), 2, True)} / {num(r.get('mae2hR'), 2, True)}", f"{num(r.get('mfeEodR'), 2, True)} / {num(r.get('maeEodR'), 2, True)}", f"{num(r.get('mfe1dR'), 2, True)} / {num(r.get('mae1dR'), 2, True)}", f"{num(r.get('mfe3dR'), 2, True)} / {num(r.get('mae3dR'), 2, True)}"])
    if not rows:
        rows = [["-", 0, "-", "-", "-", "-"]]
    md.append(md_table(["Type", "n", "2h MFE/MAE", "EOD MFE/MAE", "1d MFE/MAE", "3d MFE/MAE"], rows))
    md.append("")
    md.append("- Live events past horizon: 1h {0}, 2h {1}, EOD {2}, 1d {3}, 3d {4}. The forward sample is tiny at start; do not read an edge from it.".format(s.get("scored1h", 0), s.get("scored2h", 0), s.get("scoredEod", 0), s.get("scored1d", 0), s.get("scored3d", 0)))
    md.append("")

    md.append("## 4. Events this week (live)")
    if week_live:
        rows = []
        for e in sorted(week_live, key=lambda e: e.get("ts", 0), reverse=True):
            rows.append([f"{e.get('date')} {e.get('time')}", e.get("sym"), short_event(e), outcome_text(e)])
        md.append(md_table(["UTC", "Pair", "Event", "Paper outcome"], rows))
    else:
        md.append("- No live events yet this UTC week. (Boot baseline touches and backfill touches are not counted.)")
    md.append("")

    md.append("## 5. Latest live events (up to 25)")
    if live:
        rows = []
        for e in events_new[:25]:
            flag = "backfill" if e.get("backfill") else "live"
            rows.append([f"{e.get('date')} {e.get('time')}", e.get("sym"), flag, short_event(e), outcome_text(e)])
        md.append(md_table(["UTC", "Pair", "Kind", "Event", "Paper outcome"], rows))
    else:
        md.append("- No live events stored yet. Events are logged live from tracker boot.")
    md.append("")

    md.append("## 6. Boot baseline events (today's touches at first start, no push)")
    boot = [e for e in events_new if e.get("boot")]
    if boot:
        rows = []
        for e in boot:
            rows.append([f"{e.get('date')} {e.get('time')}", e.get("sym"), short_event(e), outcome_text(e)])
        md.append(md_table(["UTC", "Pair", "Event", "Paper outcome"], rows))
    else:
        md.append("- No boot events.")
    md.append("")

    md.append("## 7. Historical baseline (6-month study)")
    md.extend(baseline_section())
    md.append("")

    md.append("## 8. Rules used")
    r = d.get("rules", {})
    md.append(f"- **ADR ladder:** {r.get('adr', '')} {r.get('ladder', '')}")
    md.append(f"- **Peak formation:** {r.get('peak', '')}")
    md.append(f"- **3-day cycle:** {r.get('cycle', '')} {r.get('confluence', '')}")
    md.append(f"- **Paper log:** {r.get('paper', '')} M/W and H&S shapes stay for human review; the page only flags a chop candidate near Level III.")
    md.append("")
    md.append("## Files and how to refresh")
    md.append("- This file: `btmm_desk/out/adr_tracker_weekly.md`.")
    md.append("- Event CSV: `btmm_desk/trades/adr_tracker_events.csv`.")
    md.append("- Refresh any time: `python3 btmm_desk/scripts/adr_tracker_weekly.py` (read-only GET; no keys). There is no automatic weekly scheduler yet; the `/tracker` page shows the live week panel between runs.")
    md.append("- Live page: https://btmmhack-alerts.btmmhack.workers.dev/tracker. Not financial advice.")

    OUT.mkdir(parents=True, exist_ok=True)
    TRADES.mkdir(parents=True, exist_ok=True)
    (OUT / "adr_tracker_weekly.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    cols = [
        "event_id", "ts", "date", "time_utc", "weekday", "session", "hour_utc", "sym",
        "event_type", "mult", "side", "level", "price", "dir", "adr_pips",
        "cycle_dir", "peak_label", "peak_price", "peak_ts_utc", "boot", "backfill",
        "entry_ts", "mfe_1h_R", "mae_1h_R", "mfe_2h_R", "mae_2h_R",
        "mfe_eod_R", "mae_eod_R", "mfe_1d_R", "mae_1d_R", "mfe_3d_R", "mae_3d_R",
        "done_1h", "done_2h", "done_eod", "done_1d", "done_3d",
        "eod_close_R", "back_to_open", "eod_close_inside", "next_level_mult", "next_level_ts_utc",
    ]
    with (TRADES / "adr_tracker_events.csv").open("w", newline="", encoding="utf-8") as f:
        wr = csv.writer(f)
        wr.writerow(cols)
        for e in events_sorted:
            def b(v):
                return "" if v is None else ("1" if v else "0")
            wr.writerow([
                e.get("id", ""), e.get("ts", ""), e.get("date", ""), e.get("time", ""), e.get("weekday", ""), e.get("session", ""),
                e.get("hour", ""), e.get("sym", ""), e.get("type", ""), e.get("mult", ""), e.get("side", ""), e.get("level", ""),
                e.get("price", ""), e.get("dir", ""), e.get("adrPips", ""), e.get("cycleDir", ""), e.get("peakLabel", ""),
                e.get("peakPrice", ""), iso_utc(e["peakTs"]) if e.get("peakTs") else "", b(e.get("boot")), b(e.get("backfill")),
                e.get("entryTs", ""), e.get("mfe1hR", ""), e.get("mae1hR", ""), e.get("mfe2hR", ""), e.get("mae2hR", ""),
                e.get("mfeEodR", ""), e.get("maeEodR", ""), e.get("mfe1dR", ""), e.get("mae1dR", ""), e.get("mfe3dR", ""), e.get("mae3dR", ""),
                b(e.get("done1h")), b(e.get("done2h")), b(e.get("doneEod")), b(e.get("doneD1")), b(e.get("doneD3")),
                e.get("eodCloseR", ""), b(e.get("backToOpen")), b(e.get("eodCloseInside")),
                e.get("nextLevelMult", ""), iso_utc(e["nextLevelTs"]) if e.get("nextLevelTs") else "",
            ])
    print(f"wrote out/adr_tracker_weekly.md and trades/adr_tracker_events.csv (events={len(events)}, live={len(live)}, week_live={len(week_live)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
