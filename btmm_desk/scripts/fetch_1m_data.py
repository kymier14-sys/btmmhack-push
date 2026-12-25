#!/usr/bin/env python3
"""fetch_1m_data.py - download E8 1-minute candles for the YouTube box backtest.

Saves one file per symbol: btmm_desk/data/1m_6m_<SYMBOL>.json
{"fetchedAt":..., "symbol":..., "resolution":"1", "days":220,
 "candles":[{"t":..., "o":..., "h":..., "l":..., "c":...}, ...]}

E8 Markets MCP returns the full 220 days of 1-minute bars in one call
(NSDQ ~216k bars in ~5 s, BTCUSD ~316k bars in ~10 s; 2026-12-23).
Key: project secret E8_API_KEY from the environment (never stored).

Usage: python3 btmm_desk/scripts/fetch_1m_data.py [--days=220] [SYMBOL ...]
"""
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
DAYS = 220
SYMBOLS = ["NSDQ", "BTCUSD"]


def fmt(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def main():
    key = os.environ.get("E8_API_KEY", "").strip()
    if not key:
        print("E8_API_KEY is not set in this environment.", file=sys.stderr)
        return 1
    days = DAYS
    only = []
    for a in sys.argv[1:]:
        if a.startswith("--days="):
            days = int(a.split("=", 1)[1])
        elif not a.startswith("-"):
            only.append(a)
    syms = only or SYMBOLS
    sys.path.insert(0, str(HERE))
    import fetch_e8_data as fe
    now = int(time.time())
    DATA.mkdir(exist_ok=True)
    for sym in syms:
        t0 = time.time()
        try:
            d = fe.rpc(key, "e8_trade_history", {"symbol": sym, "resolution": "1", "from": now - days * 86400, "to": now}, timeout=240)
            cs = sorted(d.get("candles", []), key=lambda c: c["timestamp"])
        except Exception as e:
            print(f"{sym:7s} ERROR {type(e).__name__}: {e}")
            continue
        if not cs:
            print(f"{sym:7s} no candles returned")
            continue
        out = {"fetchedAt": now, "symbol": sym, "resolution": "1", "days": days,
               "candles": [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"]} for c in cs]}
        path = DATA / f"1m_6m_{sym}.json"
        path.write_text(json.dumps(out, separators=(",", ":")))
        print(f"{sym:7s} bars={len(cs):6d}  {fmt(cs[0]['timestamp'])} .. {fmt(cs[-1]['timestamp'])}  fetch {time.time()-t0:.1f}s  {path.stat().st_size/1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
