#!/usr/bin/env python3
"""Build the Pattern Agent pattern library from the @BTMMHACK archive.

Reads the labelled screenshots (btmm_desk/out/yt/labels.json: 219 marked
images, 146 rows with setup tags), the decoded markup report
(out/yt/yt_patterns_report.md) and the box back-test studies, and writes:
  - btmm_desk/data/pattern_library.json  (full desk record)
  - alerts/pattern_library.mjs           (compact copy for the phone server)

The screenshots teach pattern SHAPES only: the archive has no reliable dates,
entry or exit prices, so the captions are the author's claims, not verified
results. Research only. Not financial advice.
"""
import json
import os
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
LABELS = os.path.join(ROOT, "btmm_desk", "out", "yt", "labels.json")
OUT_JSON = os.path.join(ROOT, "btmm_desk", "data", "pattern_library.json")
OUT_JS = os.path.join(ROOT, "alerts", "pattern_library.mjs")

# One entry per setup the author names in the @BTMMHACK captions. Counts are
# filled from labels.json below. "rule" is the short text the Pattern Agent
# reads in its brief; it uses only what the archive shows (yt_patterns_report.md).
SETUPS = [
    {
        "id": "typ1",
        "name": "TYP1 (Type One)",
        "dir": "SHORT (buy mirror rare)",
        "what": "Price sweeps up out of the box high, marks the high, then one large candle falls back through the whole box, breaks the box low, makes a small retest at the box low and continues down.",
        "markup": "Box = earlier range; trigger line at the box high; cyan dashes at box high and box low; target = box low; stop just above the sweep high.",
        "rule": "sweep above the box high, big fall back through the box and box low, small retest at the box low -> short; target box low, stop above the sweep high.",
    },
    {
        "id": "typ2",
        "name": "TYP2 (Type Two)",
        "dir": "SHORT",
        "what": "Price runs to the box high and prints a cluster of highs there, then falls back through the mid and the box low, retests the box low and continues down.",
        "markup": "Box = earlier range; trigger at the box high (cluster of highs); mid at 50 %; target = box low.",
        "rule": "cluster of highs at the box high, fall through the 50 % mid and the box low, retest at the box low -> short; target the box low.",
    },
    {
        "id": "typ3",
        "name": "TYP3 (Type Three)",
        "dir": "SHORT",
        "what": "Price falls from the box high through the box to the box low, makes an M bounce at the box mid, then breaks the box low and expands down.",
        "markup": "Box = earlier range; M bounce at the 50 % mid; trigger = break of the box low.",
        "rule": "fall through the box, M bounce at the 50 % mid, then break of the box low -> short.",
    },
    {
        "id": "style22",
        "name": "22 setup (style 22)",
        "dir": "SHORT (retest leg)",
        "what": "The retest leg after the break: after TYP1 / TYP2 breaks the box low, price comes back to the broken box low and sells again.",
        "markup": "Trigger = retest of the broken box low; target = extension below the box.",
        "rule": "retest of the broken box low after a TYP1 / TYP2 break -> short the retest; the wick above the retest level is the stop.",
    },
    {
        "id": "box_trade",
        "name": "Box trade (box trap)",
        "dir": "SHORT at the box high (mirror at the box low)",
        "what": "A trade on the range box itself: price sweeps the box high and closes back inside the box, then trades to the box low.",
        "markup": "Box high / low + 50 % mid; trigger at the box edge; target = other side of the box.",
        "rule": "sweep of the box high and close back inside -> short; target the box low, stop above the sweep high. The desk's box-sweep back-test on 1-minute data found a thin positive edge out of sample on 10 of 12 pairs (box 8 = default); inside the box against the sweep is not confirmed.",
    },
    {
        "id": "trap",
        "name": "Trap",
        "dir": "SHORT at highs (mirror at lows)",
        "what": "Generic name the author uses for a sweep of a level or box edge that fails and returns inside (classic Type 1 trap, end-of-month trap, NY trap, quadruple trap top).",
        "markup": "Level or box edge swept, then a close back inside; target = the other side of the range.",
        "rule": "sweep of a clear high / box edge that closes back inside the range -> reversal trade toward the other side of the range.",
    },
    {
        "id": "stop_hunt",
        "name": "Stop hunt",
        "dir": "SHORT after a high sweep (mirror for lows)",
        "what": "A run through a swing high or low to take stops, then a fast return; the author marks it as a stop hunt on buyers (or sellers).",
        "markup": "Sweep extreme = stop; target = the range or the opposite level.",
        "rule": "wick through a swing high / equal highs and a close back below -> short with the stop above the sweep wick.",
    },
    {
        "id": "peak_formation",
        "name": "Peak formation (1 PFH)",
        "dir": "SHORT",
        "what": "A weekly / last-week extreme acts as a ceiling (peak formation high, 1 PFH); a peak is set or locked at the level and price turns down.",
        "markup": "1 PFH line at the peak formation high; target = the range below.",
        "rule": "price fails at the peak formation high (weekly extreme) and closes back below it -> short.",
    },
    {
        "id": "weekly_template",
        "name": "Weekly sell template",
        "dir": "SHORT",
        "what": "The author's weekly sell template (levels LV1 / LV2 / LV3 against the 3x ADR ladder), activated at the weekly level.",
        "markup": "Weekly level + 3x ADR bands (LV1, LV2, LV3).",
        "rule": "weekly level with an LV1 / LV2 / LV3 3x ADR band as the target -> short at the level.",
    },
    {
        "id": "half_bat",
        "name": "Half bat",
        "dir": "SHORT",
        "what": "Sell model the author calls HALF BAT; a harmonic-style pattern at the end of a run, marked at a box edge or weekly level.",
        "markup": "Box edge / level line; target = last week level or the box low.",
        "rule": "exhaustion run into a box edge / weekly level that fails -> short; target the box low or last week level.",
    },
    {
        "id": "wvvm",
        "name": "W-V-V-M (wolf wave)",
        "dir": "SHORT at the M top (mirror: W bottom)",
        "what": "Market-maker cycle drawn as W-V-V-M / wolf wave; the author marks the cycle legs and sells at the end of the M.",
        "markup": "Cycle legs W, V, V, M; entry at the M top, target the cycle start.",
        "rule": "three drives (W, V, V) into a final M top above a level -> short toward the cycle start.",
    },
    {
        "id": "ats_wave",
        "name": "ATS wave",
        "dir": "SHORT at waves 1-2 (mirror for buys)",
        "what": "ATS wave 1 / ATS type 1 / wave 2 / 3 vector to high: the author's wave count into a high, sold after the wave completes.",
        "markup": "Wave count into a high; target the start of the wave.",
        "rule": "completed ATS wave 1 or 2 into a high -> short; target the wave start.",
    },
    {
        "id": "id50",
        "name": "iD50 move",
        "dir": "SHORT",
        "what": "iD 50 move / peak formation template: a 50 % move rejection (box trade rejection) from a level.",
        "markup": "Peak formation template, box rejection at the level.",
        "rule": "rejection at the 50 % level / box edge (iD50 move) -> short; target the box low.",
    },
    {
        "id": "3dc",
        "name": "3-day cycle (3DC)",
        "dir": "SHORT on a bearish cycle",
        "what": "The 3-day cycle completes (Day 1, Day 2, Day 3, reset); a bearish cycle in trance or a 3-day cycle reverse at a high.",
        "markup": "Cycle day count by body closes; entry at the cycle high.",
        "rule": "Day 2 / Day 3 high of the 3-day cycle fails -> short; Day 3 reset is the time stop.",
    },
    {
        "id": "double_top",
        "name": "Double / triple top",
        "dir": "SHORT",
        "what": "2x, 3x or 4x top (quadruple trap top) at a level: repeated failed pushes at the same high.",
        "markup": "Repeated highs at the level; trigger = close back below the level; target = the range low.",
        "rule": "second or third failed push at the same high and a close back below -> short, stop above the highs.",
    },
    {
        "id": "hs_pattern",
        "name": "Head and shoulders (H&S)",
        "dir": "SHORT",
        "what": "Head and shoulders pattern; the author marks a failed H&S at a high (also at the Asia close).",
        "markup": "Neckline; trigger = close below the neckline.",
        "rule": "failed head and shoulders at a high -> short on the neckline break or the retest.",
    },
    {
        "id": "brinks",
        "name": "Brinks trade",
        "dir": "SHORT (exact rule not in the archive)",
        "what": "The author's 'brinks trade' / 'brinks truck' setup (8 posts, e.g. GBPCHF, RUSSELL 15m 3am 3-day cycle reverse, NATGAS TYP2, XAU 1H TYP1).",
        "markup": "Marked on the same range box; the archive gives no separate rule.",
        "rule": "caption name only: use the box / trap read at the right edge; no separate rule in the archive.",
    },
    {
        "id": "reversal",
        "name": "Reversal",
        "dir": "SHORT at highs (mirror at lows)",
        "what": "Generic reversal mark: price turns at a level or box edge.",
        "markup": "Level / box edge; trigger = close back inside.",
        "rule": "turn at a clear level / box edge with a close back inside -> trade the reversal.",
    },
]
# Session / event labels in labels.json are not setups (asia, ny_open, london,
# end_of_day, end_of_month, consolidation, breakout, manipulation, false_break).
NON_SETUP = {"asia", "ny_open", "london", "end_of_day", "end_of_month", "consolidation", "breakout", "manipulation", "false_break", "wyckoff_wolf", "wolf_wave"}


def main():
    labels = json.load(open(LABELS, encoding="utf-8"))
    counts = {}
    for row in labels:
        for s in row.get("setups") or []:
            counts[s] = counts.get(s, 0) + 1
    # wyckoff_wolf / wolf_wave are counted with wvvm; false_break with trap.
    counts["wvvm"] = counts.get("wvvm", 0) + counts.get("wyckoff_wolf", 0) + counts.get("wolf_wave", 0)
    setups = []
    for s in SETUPS:
        e = dict(s)
        e["shots"] = counts.get(s["id"], 0)
        setups.append(e)
    # Any leftover setup tag not in the table (keep the record complete).
    known = {s["id"] for s in SETUPS} | {"wyckoff_wolf", "wolf_wave"}
    for k, n in sorted(counts.items(), key=lambda kv: -kv[1]):
        if k not in known and k not in NON_SETUP:
            setups.append({
                "id": k, "name": k, "dir": "unknown", "shots": n,
                "what": "Named in the captions; no rule text in the archive yet.",
                "markup": "", "rule": "caption name only: use the box / trap read at the right edge.",
            })
    total_tagged = sum(1 for row in labels if row.get("setups"))
    out = {
        "v": 1,
        "builtAt": int(time.time()),
        "source": {
            "archive": "btmm_desk/out/yt/ (200 posts, 219 images; labels.json 224 rows, " + str(total_tagged) + " with setup tags)",
            "report": "btmm_desk/out/yt/yt_patterns_report.md",
            "backtests": "btmm_desk/out/yt_box_walkforward_report.md (box-sweep short rule: thin positive edge out of sample on 10 of 12 pairs; box 8 default)",
            "limits": "No reliable dates, entry or exit prices in the screenshots: captions are the author's claims, not verified results. Shapes only.",
        },
        "markup": {
            "box": "range box over an earlier consolidation",
            "mid": "50 % line of the box",
            "trigger": "level line at the box edge (top 19 of 29 measured cards, inside 8, bottom 2)",
            "target": "box low (sell) / box high (buy), cyan dashes",
            "bias": "the author's stated bias is sell-side",
        },
        "setups": setups,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
        f.write("\n")
    # Compact module for the phone server (same rules, short text).
    js = ["// Pattern library for the Pattern Agent widget (generated by",
          "// btmm_desk/scripts/build_pattern_library.py from the @BTMMHACK archive;",
          "// do not edit by hand). Shapes from 219 marked screenshots; not verified",
          "// results. Research only. Not financial advice.", "",
          "export const PATTERN_LIBRARY = ["]
    for s in setups:
        js.append("  " + json.dumps({"id": s["id"], "name": s["name"], "dir": s["dir"], "shots": s["shots"], "rule": s["rule"]}, ensure_ascii=False) + ",")
    js.append("];")
    js.append("")
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("\n".join(js))
    print("library: %d setups, %d labelled rows -> %s, %s" % (len(setups), total_tagged, OUT_JSON, OUT_JS))
    for s in setups:
        print("  %-16s %3d" % (s["id"], s["shots"]))


if __name__ == "__main__":
    main()
