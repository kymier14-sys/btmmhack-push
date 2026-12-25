#!/usr/bin/env python3
"""Read-only E8 5-minute candle fetch for the watchlist (box strategy cross-symbol test).

Saves one file per symbol: btmm_desk/data/5m_<SYMBOL>.json
Key: project secret E8_API_KEY (from the environment, never stored).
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
DAYS = 140
SYMBOLS = ["DOW", "SP", "NIKKEI", "DAX", "BTCUSD", "GBPUSD", "GBPJPY", "GBPCHF", "NSDQ"]


def fmt(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def main():
    key = os.environ.get("E8_API_KEY", "").strip()
    if not key:
        print("E8_API_KEY is not set in this environment.", file=sys.stderr)
        return 1
    days = DAYS
    prefix = "5m_"
    only = []
    for a in sys.argv[1:]:
        if a.startswith("--days="):
            days = int(a.split("=", 1)[1])
        elif a.startswith("--prefix="):
            prefix = a.split("=", 1)[1]
        elif not a.startswith("-"):
            only.append(a)
    syms = only or SYMBOLS
    import fetch_e8_data as fe
    now = int(time.time())
    DATA.mkdir(exist_ok=True)
    for sym in syms:
        path = DATA / f"{prefix}{sym}.json"
        try:
            d = fe.rpc(key, "e8_trade_history", {"symbol": sym, "resolution": "5", "from": now - days * 86400, "to": now})
            cs = sorted(d.get("candles", []), key=lambda c: c["timestamp"])
        except Exception as e:  # keep going: one bad symbol must not stop the rest
            print(f"{sym:7s} ERROR {type(e).__name__}: {e}")
            continue
        if not cs:
            print(f"{sym:7s} no candles returned")
            continue
        out = {"fetchedAt": now, "symbol": sym, "resolution": "5",
               "candles": [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"]} for c in cs]}
        path.write_text(json.dumps(out, separators=(",", ":")))
        gaps = sum(1 for a, b in zip(cs, cs[1:]) if b["timestamp"] - a["timestamp"] < 300)
        print(f"{sym:7s} bars={len(cs):6d}  {fmt(cs[0]['timestamp'])} .. {fmt(cs[-1]['timestamp'])}  last_close={cs[-1]['close']}  neg_gaps={gaps}  {path.stat().st_size/1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
