#!/usr/bin/env python3
"""yt_patterns.py - label extraction from the @BTMMHACK YouTube post archive.

Reads  btmm_desk/out/yt/posts.json  (200 posts, 219 images) and writes
       btmm_desk/out/yt/labels.csv  and  btmm_desk/out/yt/labels.json
plus a short stats summary on stdout.

For every post the script extracts, by rules over the caption text (and an
optional image_features.json from yt_image_features.py):
  kind        trade_result / trade_plan / lesson / promo / account / bot / other
  symbols     canonical symbols (XAUUSD, US30, NAS100, RUSSELL2000, ...)
  timeframes  M1, M5, M15, M30, H1, H4, D1, W1, MN
  setups      typ1, typ2, typ3, style22, brinks, peak_formation, box_trade,
              half_bat, wolf_wave, ats_wave, id50, 3dc, weekly_template
  cycle       M (monthly), W (weekly), D (daily) when the caption names it
  level       LV1 / LV2 / LV3 when named
  direction   sell / buy / mixed / none
  target_pips, target_usd
  claim       the outcome words found (tp_hit, winner, booked, taken, ...)
  image_kind  image class from yt_image_features.py when present

Pure standard library. Deterministic. Not financial advice: these are the
author's own post claims, not audited results.
"""
import argparse
import csv
import json
import os
import re
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DEFAULT_DIR = os.path.join(ROOT, "btmm_desk", "out", "yt")

# --- symbol rules: (regex, canonical). Order matters: longer names first. ---
SYMBOL_RULES = [
    (r"\bXAU(?:\s*-?\s*USD|\s*futures)?\b|\bGOLD\b", "XAUUSD"),
    (r"\bUS\s*30\b|\bUS30\b|\bDOW\b", "US30"),
    (r"\bNAS(?:DAQ)?\s*[- ]?\s*100\b|\bNAS\s*15M\b|\bNAS\b|\bNSDQ\b", "NAS100"),
    (r"\bRUSS(?:ELL)?\s*2000\b|\bRUS(?:S)?\s*2000\b|\bRUSS200\b|\bUS\s*2000\b", "RUSSELL2000"),
    (r"\bUS\s*-?\s*500\b", "US500"),
    (r"\b(?:US\s*-?\s*)?OI?L\b(?!\w)|\bWTI\b", "USOIL"),
    (r"\bNATURAL\s*GAS\b|\bNATGAS\b", "NATGAS"),
    (r"\bUS\s*DIESEL\b|\bUS\s*HO\b", "USHEATOIL"),
    (r"\bPLATINUM\b", "XPTUSD"),
    (r"\bSILVER\b", "XAGUSD"),
    (r"\bETH\s*BTC\b|\bETHBTC\b", "ETHBTC"),
    (r"\bETH(?:\s*-?\s*USD)?\b|\bETHEREUM\b", "ETHUSD"),
    (r"\bBTC(?:\s*-?\s*USD)?\b|\bBITCOIN\b", "BTCUSD"),
    (r"\bXRP\s*-?\s*USD\b|\bXRPUSD\b|\bXRP\b", "XRPUSD"),
    (r"\bZCASH\b|\bZEC\b", "ZECUSD"),
    (r"\bGBP\s*/?\s*USD\b|\bGU\b|\bCABLE\b", "GBPUSD"),
    (r"\bGBP\s*/?\s*CHF\b|\bGBPCHF\b", "GBPCHF"),
    (r"\bGBP\s*/?\s*JPY\b|\bGJ\b", "GBPJPY"),
    (r"\bGBP\s*/?\s*CAD\b|\bGBPCAD\b", "GBPCAD"),
    (r"\bEUR\s*/?\s*USD\b|\bEU\b|\bEURUSD\b", "EURUSD"),
    (r"\bEUR\s*/?\s*JPY\b|\bEURJPY\b", "EURJPY"),
    (r"\bEUR\s*/?\s*GBP\b|\bEURGBP\b", "EURGBP"),
    (r"\bEUR\s*/?\s*NZD\b|\bEURNZD\b", "EURNZD"),
    (r"\bNZD\s*/?\s*JPY\b|\bNZDJPY\b", "NZDJPY"),
    (r"\bNZD\s*/?\s*CHF\b|\bNZDCHF\b", "NZDCHF"),
    (r"\bNZD\s*/?\s*CAD\b|\bNZDCAD\b", "NZDCAD"),
    (r"\bAUD\s*/?\s*USD\b|\bAUDUSD\b", "AUDUSD"),
    (r"\bAUD\s*/?\s*JPY\b|\bAUDJPY\b", "AUDJPY"),
    (r"\bAUD\s*/?\s*CHF\b|\bAUDCHF\b", "AUDCHF"),
    (r"\bUSD\s*/?\s*JPY\b|\bUSDJPY\b", "USDJPY"),
    (r"\bUSD\s*/?\s*MXN\b|\bUSDMXN\b", "USDMXN"),
    (r"\bUSD\s*/?\s*ZAR\b|\bUSDZAR\b", "USDZAR"),
    (r"\bUSD\s*/?\s*NOK\b|\bUSDNOK\b", "USDNOK"),
    (r"\bDAX\s*40\b|\bDAX\b|\bDE40\b|\bGER40\b", "DAX40"),
    (r"\bFR40\b|\bF40\b", "FR40"),
    (r"\bUK\s*100\b|\bUK100\b", "UK100"),
    (r"\bSTOXX\s*50\b|\bSTOXX50\b", "STOXX50"),
    (r"\bJPN\s*225\b|\bJPN225\b", "JPN225"),
    (r"\bJPM\b|\bJPM\s*STOCK\b", "JPM"),
]

TF_RULES = [
    (r"\b1\s*-?\s*min(?:ute)?\b|\bM1\b|\b1M\b", "M1"),
    (r"\b5\s*-?\s*min(?:ute)?\b|\bM5\b|\b5M\b", "M5"),
    (r"\b15\s*-?\s*min(?:ute)?\b|\bM15\b|\b15M\b|\b15m\b", "M15"),
    (r"\b30\s*-?\s*min(?:ute)?\b|\bM30\b|\b30M\b|\b30m\b", "M30"),
    (r"\b1\s*-?\s*(?:hour|hr)\b|\bH1\b|\b1H\b", "H1"),
    (r"\b4\s*-?\s*(?:hour|hr)\b|\bH4\b|\b4H\b|\b4h\b", "H4"),
    (r"\bD1\b|\bDAILY\b", "D1"),
    (r"\bW1\b|\bWEEKLY\b|\bWKLY\b|\bWKL\b", "W1"),
    (r"\bMONTHLY\b", "MN"),
]

SETUP_RULES = [
    ("typ1", r"\bTYP\s*1\b|\bTYPE\s*(?:ONE|1)\b|\bTP1\s+M\b"),
    ("typ2", r"\bTYP\s*2\b|\bTYPE\s*(?:TWO|2)\b|\bTP2\s+M\b"),
    ("typ3", r"\bTYP\s*3\b|\bTYPE\s*(?:THREE|3)\b|\bTP3\s+M\b"),
    ("style22", r"\b22\s*(?:SET\s*UP|SETUP|STYLE|STYLY)\b|\bTYP\s*[123]?\s*-\s*22\b|\bTYPE\s*3M\s*22\b"),
    ("brinks", r"\bBRINKS?\b"),
    ("peak_formation", r"\bPEAK\s*FORMATION\b|\bPEAK\s*IS\s*SET\b|\bPEAK\s*LOCKED\b|\bPEAK\s*DASHBOARD\b"),
    ("box_trade", r"\bBOX\s*TRADE\b|\bBOX\s*TRAP\b|\bWEEKLY\s*BOX\b"),
    ("half_bat", r"\bHALF\s*BAT\b"),
    ("wolf_wave", r"\bWOLF\s*WAVE"),
    ("ats_wave", r"\bATS\s*(?:WAVE|TYP|TYPE)|\bATS\s+TYP|\bATS\b"),
    ("id50", r"\biD\s*-?\s*50\b|\bID\s*-?\s*50\b"),
    ("3dc", r"\b3[\s-]?DAY\s*CYCLE\b|\bTHREE\s*DAY\s*CYCLE\b|\b3DC\b"),
    ("weekly_template", r"\bWKLY\s*SELL\s*TEMPLATE\b|\bWEEK\s*SELL\s*TEMPLATE\b|\bSELL\s*TEMPLATE\b"),
    ("wvvm", r"\bW-V-V-M\b"),
    ("wyckoff_wolf", r"\bWOLF\s*WAVE|\bW\s*-\s*V\s*-\s*V\s*-\s*M\b"),
    ("hs_pattern", r"\bHEAD\s*(?:AND|&)\s*SHOULDERS\b|\bH\s*&\s*S\b|\bH&S\b"),
    ("double_top", r"\bDOUBLE\s*TOP\b|\b3X\s*TOP\b|\bTRIPLE\s*TOP\b|\bQUADRUPLE\s*TRAP\b|\bQUAD\s*TOP\b"),
    ("trap", r"\bTRAP\b"),
    ("stop_hunt", r"\bSTOP\s*HUNT\b|\bST\s*HUNT\b|\bST\s+ON\s+(?:BUYERS|SELLERS)\b|\bSTOP\s*HUNTING\b"),
    ("end_of_month", r"\bEND\s*OF\s*MONTH\b|\bEND\s*OF\s*THE\s*MONTH\b|\bEOM\b"),
    ("end_of_day", r"\bEND\s*OF\s*(?:DAY|THE\s*DAY)\b|\bEOD\b"),
    ("ny_open", r"\bNY\s*(?:OPEN|REV|REVERSAL|TRAP)\b|\bNEW\s*YORK\s*OPEN\b|\bNY\s+REV\b"),
    ("asia", r"\bASIA\s*(?:OPEN|CLOSE|LOW|HIGH|SELL|OFF|BOX|TOP|RANGE)\b|\bPRE\s*LONDON\b"),
    ("london", r"\bLONDON\b"),
    ("reversal", r"\bREVERSAL\b|\bREV\b"),
    ("false_break", r"\bFALSE\s*BREAK\b"),
    ("manipulation", r"\bMANIPULATION\b|\bINDUCEMENT\b"),
    ("breakout", r"\bBREAKOUT\b|\bBREAK\s*OUT\b"),
    ("consolidation", r"\bCONSOLIDATION\b"),
]

CYCLE_SUFFIX = [
    ("M", r"\bTYP\s*[123]?\s*-?\s*(?:M\b|MONTHLY\b)|\bTYPE\s*(?:ONE|TWO|THREE|[123])\s*(?:-|–)?\s*M\b|\bLV\d\b.*\bMONTH\b|\bMONTH\s*PEAK\b"),
    ("W", r"\bTYP\s*[123]?\s*-?\s*W\b|\bTYPE\s*(?:ONE|TWO|THREE|[123])\s*W\b|\bWKLY\s*TYP|\bTYP1\s+W\b"),
]

LEVEL_RULES = [
    ("LV1", r"\b(?:LV|LEV|LEVEL)\.?\s*1\b"),
    ("LV2", r"\b(?:LV|LEV|LEVEL)\.?\s*2\b|\bTO\s+LV2\b"),
    ("LV3", r"\b(?:LV|LEV|LEVEL)\.?\s*3\b|\bLV3\b"),
]

CLAIM_RULES = [
    ("tp_hit", r"\bTP\s*HIT\b|\bTP\s*@|\bHIT\s+TP\b|\bTARGET\s+HIT\b"),
    ("winner", r"\bWINNER\b|\bWIN\b|\bWINS\b"),
    ("booked", r"\bBOOKED\b|\bTAKEN\b|\bWAS\s+GIVEN\b|\bGIVEN\b"),
    ("gain", r"\$\s*\d+(?:[.,]\d+)?\s*K\b|\bGAIN\b"),
    ("payout", r"\bPAYOUT\b|\bWITHDRAW"),
    ("taken", r"\bI\s+TOOK\s+THIS\s+TRADE\b|\bI\s+TOOK\b|\bTOOK\s+IT\b"),
    ("account", r"\$600K\s*ACC|\bACCOUNT\b|\bFUNDED\b|\bEVALUATION\b|\bPROP\s*ACC\b"),
    ("lesson", r"\bCLASS\s*NOTES\b|\bOVERVIEW\b|\bINCASE\s+YOU\s+FORGOT\b|\bRULES\b|\bTEMPLATE\s+AVAILABLE\b"),
    ("promo", r"\bDISCORD\b|\bSIGNALS?\b|\bLINK\s+BELOW\b|\bPROMO\s*CODE\b|\bJOIN\b|\bFREE\s+\$\d+|\bGIVEAWAY\b|\bGIFT\b"),
    ("bot", r"\bBOT\b|\bAGENT\b|\bAI\s+MENTOR\b|\bTRADING\s+SYSTEM\b"),
]

KEYWORD_CATEGORY = [
    ("promo", r"\bDISCORD\b|\bSIGNALS?\s+(?:OPEN|COMING|GROUP|PRIVATE)\b|\bLINK\s+BELOW\b|\bPROMO\b|\bJOIN\b|\bFREE\s+\$\d+|\bGIFT\b|\bSTEP[12]-\d\b|\bCODE\s*:\s*\w+"),
    ("lesson", r"\bCLASS\s*NOTES\b|\bINCASE\s+YOU\s+FORGOT\b|\bOVERVIEW\b.*\bENTAILS\b|\bRULES\b|\bTEMPLATE\s+AVAILABLE\b|\bCHECKDOWN\s+LIST\b|\bDAILY\s+TRADE\s+TIMES\b"),
    ("bot", r"\bBOT\b|\bAGENT\b|\bAI\s+MENTOR\b|\bTECHNICAL\s+ANALYSIS\s+BOT\b"),
    ("account", r"\$600K\s*ACC|\bPAYOUT\b|\bCONTEST\b|\bWINNER\b.*\bBINARY\b|\bACHIEVEMENT\b|\bACCOUNT\s+PERFORMANCE\b|\bPROFIT\s+TARGET\b|\bFUNDING\s+ACCOUNT\b"),
]


def _clean(text):
    t = text or ""
    t = re.sub(r"#\w+", " ", t)            # hashtags out (they repeat the same tags)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def extract(text):
    t = _clean(text)
    up = t.upper()
    out = {}
    syms = []
    for rx, name in SYMBOL_RULES:
        if re.search(rx, up) and name not in syms:
            syms.append(name)
    out["symbols"] = syms
    out["timeframes"] = [name for rx, name in TF_RULES if re.search(rx, up)]
    setups = [name for name, rx in SETUP_RULES if re.search(rx, up)]
    out["setups"] = setups
    cycles = [name for name, rx in CYCLE_SUFFIX if re.search(rx, up)]
    if cycles:
        out["cycle"] = cycles[0]
    elif "typ1" in setups or "typ2" in setups or "typ3" in setups:
        out["cycle"] = ""
    else:
        out["cycle"] = ""
    lv = [name for name, rx in LEVEL_RULES if re.search(rx, up)]
    out["level"] = lv[0] if lv else ""
    out["levels_all"] = lv

    sell = len(re.findall(r"\bSELL\w*\b|\bSHORT\w*\b|\bBEAR\w*\b|\bDUMP\b|\bSELL[\s-]?OFF\b", up))
    buy = len(re.findall(r"\bBUY\w*\b|\bLONG\w*\b|\bBULL\w*\b", up))
    if sell and buy:
        out["direction"] = "sell" if sell >= 2 * buy else ("buy" if buy >= 2 * sell else "mixed")
    elif sell:
        out["direction"] = "sell"
    elif buy:
        out["direction"] = "buy"
    else:
        out["direction"] = "none"
    out["sell_words"], out["buy_words"] = sell, buy

    pips = [int(x) for x in re.findall(r"(\d{2,4})\+?\s*(?:PIP|PIPS|pipp|TP\b|pip\s+TP)", t)]
    out["target_pips"] = pips[-1] if pips else ""
    usd = []
    for m in re.finditer(r"\$\s*(\d[\d,]*(?:\.\d+)?)\s*([Kk])?\s*(GAIN|TARGET)?", t):
        v = float(m.group(1).replace(",", "")) * (1000 if m.group(2) else 1)
        usd.append(int(v))
    out["target_usd"] = max(usd) if usd else ""

    claims = [name for name, rx in CLAIM_RULES if re.search(rx, up)]
    out["claim_flags"] = claims

    # category: first matching group in KEYWORD_CATEGORY, else trade_plan / trade_result / other
    cat = ""
    for name, rx in KEYWORD_CATEGORY:
        if re.search(rx, up):
            cat = name
            break
    if not cat:
        if any(c in claims for c in ("winner", "booked", "tp_hit", "taken")) or re.search(r"\bI\s+TOOK\b", up):
            cat = "trade_result"
        elif syms or "typ1" in setups or "typ2" in setups or "typ3" in setups or re.search(r"\bSET\s*UP\b|\bSETUP\b|\bTRADE\b", up):
            cat = "trade_plan"
        else:
            cat = "other"
    out["kind"] = cat
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=DEFAULT_DIR)
    ap.add_argument("--features", default="", help="image_features.json from yt_image_features.py")
    args = ap.parse_args(argv)
    d = args.dir
    data = json.load(open(os.path.join(d, "posts.json"), encoding="utf-8"))["posts"]
    feats = {}
    fpath = args.features or os.path.join(d, "image_features.json")
    if os.path.exists(fpath):
        feats = json.load(open(fpath, encoding="utf-8"))

    rows = []
    for i, p in enumerate(data):
        ex = extract(p["text"])
        imgs = p.get("local_images") or []
        if imgs:
            for k, im in enumerate(imgs):
                base = os.path.basename(im)
                f = feats.get(base, {})
                row = dict(index=i, image_index=k, postId=p["postId"], published=p["published"], url=p["url"],
                           image=base, image_kind=f.get("kind", ""), image_theme=f.get("theme", ""),
                           **{kk: ex[kk] for kk in ("kind", "symbols", "timeframes", "setups", "cycle", "level", "direction", "target_pips", "target_usd", "claim_flags")})
                for fk in ("box_h", "mid_pos", "has_mid_line", "inner_lines", "level_pos", "level_side", "state", "up_frac", "lines", "box_frac"):
                    if fk in f:
                        row[fk] = f[fk]
                rows.append(row)
        else:
            row = dict(index=i, image_index=-1, postId=p["postId"], published=p["published"], url=p["url"],
                       image="", image_kind="", image_theme="",
                       **{kk: ex[kk] for kk in ("kind", "symbols", "timeframes", "setups", "cycle", "level", "direction", "target_pips", "target_usd", "claim_flags")})
            rows.append(row)

    cols = ["index", "image_index", "postId", "published", "url", "image", "image_kind", "image_theme",
            "kind", "symbols", "timeframes", "setups", "cycle", "level", "direction",
            "target_pips", "target_usd", "claim_flags", "box_h", "mid_pos", "has_mid_line", "inner_lines", "level_pos", "level_side", "state", "up_frac", "lines", "box_frac"]
    with open(os.path.join(d, "labels.csv"), "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(cols)
        for r in rows:
            w.writerow([";".join(r[c]) if isinstance(r.get(c), list) else r.get(c, "") for c in cols])
    json.dump(rows, open(os.path.join(d, "labels.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ---- stats ----
    def posts_with(pred):
        return sorted({r["index"] for r in rows if pred(r)})

    print(f"rows: {len(rows)} (posts {len(data)}, image rows {sum(1 for r in rows if r['image_index'] >= 0)})")
    print("\ncaption kind:", dict(Counter(r["kind"] for r in rows if r["image_index"] in (-1, 0)).most_common()))
    print("\nsetups (image rows):")
    c = Counter(s for r in rows if r["image_index"] >= 0 for s in r["setups"])
    for k, v in c.most_common():
        print(f"  {k:16s} {v:3d}")
    print("\nsymbols (image rows, top 20):")
    c = Counter(s for r in rows if r["image_index"] >= 0 for s in r["symbols"])
    print("  " + ", ".join(f"{k}:{v}" for k, v in c.most_common(20)))
    print("\ntimeframes (image rows):")
    c = Counter(s for r in rows if r["image_index"] >= 0 for s in r["timeframes"])
    print("  " + ", ".join(f"{k}:{v}" for k, v in c.most_common()))
    print("\ndirection (image rows):", dict(Counter(r["direction"] for r in rows if r["image_index"] >= 0)))
    print("level (image rows):", dict(Counter(r["level"] for r in rows if r["image_index"] >= 0)))
    print("cycle (image rows):", dict(Counter(r["cycle"] for r in rows if r["image_index"] >= 0)))
    print("image kind:", dict(Counter(r["image_kind"] or "(no features)" for r in rows if r["image_index"] >= 0).most_common()))
    if feats:
        print("chart themes:", dict(Counter(r["image_theme"] for r in rows if r["image_index"] >= 0 and r["image_kind"].startswith("chart")).most_common()))
    print("\ntarget_pips present (posts):", len(posts_with(lambda r: r["target_pips"] != "")))
    print("target_usd present (posts):", len(posts_with(lambda r: r["target_usd"] != "")))
    print("\nposts with symbol+setup:", len(posts_with(lambda r: r["symbols"] and r["setups"])))
    print("posts with no image:", [r["index"] for r in rows if r["image_index"] == -1])
    return 0


if __name__ == "__main__":
    sys.exit(main())
