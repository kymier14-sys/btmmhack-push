#!/usr/bin/env python3
"""Download E8 Market data for the BTMM desk watchlist (cached in btmm_desk/data/).

M15 candles: touch / stop-hunt signals and trade simulation.
Daily candles (D): weekly levels, ADR(14), 3-day cycle tags. Rolled up from
  the 15-minute candles into UTC days (open = first 15m open, high/low =
  max/min, close = last 15m close). Stub days are dropped (partial Sundays,
  the first half day of the download); the last row is the running day.
  E8's own `resolution D` candles are NOT used: they are incomplete on many
  dates (E8 daily open/high/low cover only part of the UTC day).
Key: project secret E8_API_KEY (read from the environment, never stored).
"""
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "e8_watchlist.json"
MCP = "https://trade.e8markets.com/api/mcp"
SYMBOLS = ["DOW", "NSDQ", "SP", "NIKKEI", "DAX", "BTCUSD", "GBPUSD", "GBPJPY", "GBPCHF"]
M15_DAYS = 180
DAY = 86400


def rollup_daily(m15):
    """UTC-day daily candles from sorted 15m candles. Drops stub days, keeps the running day."""
    by = {}
    for c in m15:
        by.setdefault(c["t"] - c["t"] % DAY, []).append(c)
    raw = []
    for ds in sorted(by):
        b = sorted(by[ds], key=lambda x: x["t"])
        raw.append({"t": ds, "o": b[0]["o"], "h": max(x["h"] for x in b),
                    "l": min(x["l"] for x in b), "c": b[-1]["c"],
                    "n": len(b), "first": b[0]["t"] % DAY})
    if not raw:
        return []
    med = statistics.median(d["n"] for d in raw)
    last_ts = m15[-1]["t"]
    out = []
    for i, d in enumerate(raw):
        complete = d["n"] >= 0.6 * med and d["first"] == 0 and last_ts >= d["t"] + DAY
        if complete or i == len(raw) - 1:
            out.append({k: d[k] for k in ("t", "o", "h", "l", "c")})
    return out


def rpc(key, tool, args, timeout=120):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": args}}).encode()
    req = urllib.request.Request(
        MCP, data=body, method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Authorization": "Bearer " + key},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        d = json.load(r)
    if "error" in d:
        raise RuntimeError(f"{tool}: {d['error']}")
    txt = d["result"]["content"][0]["text"]
    return json.loads(txt)


def fmt(ts):
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M")


def main():
    key = os.environ.get("E8_API_KEY", "").strip()
    if not key:
        print("E8_API_KEY is not set in this environment.", file=sys.stderr)
        return 1
    now = int(time.time())
    out = {"fetchedAt": now, "source": "E8 Markets MCP e8_trade_history", "symbols": {}}
    for sym in SYMBOLS:
        m = rpc(key, "e8_trade_history", {"symbol": sym, "resolution": "15", "from": now - M15_DAYS * 86400, "to": now})
        mc = sorted(m.get("candles", []), key=lambda c: c["timestamp"])
        # keep only the fields we use, rounded timestamps stay ints
        m15 = [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"]} for c in mc]
        dc = rollup_daily(m15)
        out["symbols"][sym] = {"D": dc, "M15": m15}
        rd = f"{fmt(dc[0]['t'])} .. {fmt(dc[-1]['t'])}" if dc else "none"
        rm = f"{fmt(mc[0]['timestamp'])} .. {fmt(mc[-1]['timestamp'])}" if mc else "none"
        print(f"{sym:7s} M15={len(mc):5d} ({rm})  D={len(dc):4d} rolled ({rd})")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"saved {OUT} ({OUT.stat().st_size/1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
