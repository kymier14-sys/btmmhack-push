#!/usr/bin/env python3
"""NSDQ 5m demo bot (E8 SIM demo only), rebuilt 2026-12-28: strategy 247utc.

The 2026-12-28 CEO ask: no 9:00 NY timing window, no round-100 filter, trade
24/7 with fewer restrictions. The NSDQ demo bot was cancelled on 2026-12-23
and its code deleted; this file is the rebuilt bot with one strategy:

Rule 247utc (research + E8 SIM demo only, not financial advice):
- 90-minute boxes aligned to 00:00 UTC (00:00-01:30, 01:30-03:00, ... 16/day).
- A clean box has all 18 aligned five-minute bars with no gaps. The PRIOR
  clean box gives Box High and Box Low for the next box (known before it).
- Next box, closed 5m bars only: first close above Box High = BUY; first close
  below Box Low = SELL. No session filter. No round-100 filter.
  The signal bar must close at least 5 min before the box ends (not the last
  bar). One trade per box. Entry after the signal bar close (market order).
- Stop 80 pts, target 20 pts (attached to the entry order). Time exit at box
  close via e8_position_close if SL / TP did not hit first. Cost 2 pts in
  tests.

6-month test 2026-06-22..2026-12-22 (NSDQ 5m, data/nsdq_5m_6m.json):
- Tested rule (current box clean): 1,352 trades, 70.7% win, -3.35 pts/trade,
  -4,532.3 pts, PF 0.79, TP/SL/box 926/192/234; train -3.72 (n=758, PF 0.77),
  test -2.89 (n=594, PF 0.82); 0/7 months positive. IT LOST MONEY.
- Live rule (prior box clean, aligned from box start so far): 1,372 trades,
  70.2% win, -3.65 pts/trade, -5,006.7 pts, PF 0.77, TP/SL/box 933/198/241;
  train -3.81 (n=761, PF 0.76), test -3.44 (n=611, PF 0.79); 20 extra trades
  from boxes that later had a gap. The bot trades THIS rule live.

Account: E8 SIM demo SIM-MXVC10Y1F1FC (UUID hard-coded). No other account.
Safety: 0.10% of balance risk per trade (max 0.25% / $500 / 1.00 lot), max 12
trades per UTC day, no entry if an NSDQ position or working order is open,
daily room < 2.0 pp, total room < 3.0 pp, custom daily loss <= -1.0%, market
closed, limit breach; trip wire: 3 losing trades in a row disables the bot
(manual --reset-trip); orphan NSDQ position / order disables the bot; one
E8 write per action, never retried; --arm is required for demo orders.

Usage:
  python3 nsdq_demo_bot.py --selftest          offline rule + fake-E8 tests
  python3 nsdq_demo_bot.py --check             read-only E8 link + account
  python3 nsdq_demo_bot.py --strategy 247utc   dry run (no orders)
  python3 nsdq_demo_bot.py --strategy 247utc --arm   SIM demo orders
  python3 nsdq_demo_bot.py --status            state files
  python3 nsdq_demo_bot.py --reset-trip        clear disabled + losses
  python3 nsdq_demo_bot.py --canary --arm      one 0.01-lot test trade
Design: docs/superpowers/specs/2026-12-28-nsdq-bot-247-design.md
"""
import argparse
import csv
import fcntl
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

MCP = "https://trade.e8markets.com/api/mcp"
ACCOUNT_ID = "2c8a3632-0d75-4c71-a952-797a3054561d"
ACCOUNT_NUMBER = "SIM-MXVC10Y1F1FC"
SYMBOL = "NSDQ"
STRATEGY = "247utc"

BOX = 5400            # 90-minute box, seconds
BAR = 300             # 5-minute bar, seconds
BOX_BARS = 18
DAY = 86400
SL_PTS = 80.0
TP_PTS = 20.0
COST_PTS = 2.0
USD_PER_PT_LOT = 5.0  # E8 NSDQ: 5 USD per point per lot (old canary + position payload)

DEFAULT_RISK_PCT = 0.10
MAX_RISK_PCT = 0.25
MAX_RISK_USD = 500.0
MAX_LOTS = 1.00
LOT_STEP = 0.01
MAX_TRADES_PER_DAY = 12
MAX_CONSECUTIVE_LOSSES = 3
DAILY_LOSS_CAP_PCT = 1.0
MIN_DAILY_ROOM_PP = 2.0
MIN_TOTAL_ROOM_PP = 3.0

HTTP_TIMEOUT_SEC = 40
WAIT_MARGIN_SEC = 3.0     # wake this long after a 5m close
ENTRY_GRACE_SEC = 30.0    # a signal bar older than this is skipped (stale)
IN_TRADE_POLL_SEC = 8.0
DISABLED_SLEEP_SEC = 5.0
EXIT_GRACE_SEC = 2.0      # wait this long after box close before the close call
CLOSED_RESULT_WAIT_SEC = 60.0
EXIT_CONFIRM_WAIT_SEC = 30.0

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_FILE = ROOT / "data" / "nsdq_5m_6m.json"
TRADES_DIR = ROOT / "trades"
OUT_DIR = ROOT / "out"
LOG_FILE = OUT_DIR / "nsdq_bot.log"
STATE_FILE = TRADES_DIR / ("nsdq_bot_" + STRATEGY + "_dryrun_state.json")
CSV_FILE = TRADES_DIR / ("nsdq_bot_" + STRATEGY + "_dryrun_trades.csv")
CSV_HEADER = ["closed_at_utc", "mode", "strategy", "box_start_utc", "side", "lots", "signal_close",
              "fill_price", "sl", "tp", "exit_price", "result", "pnl_usd", "net_pts",
              "client_order_id", "order_id", "opened_at_utc"]

_ARM = False
_KEY = ""
LOG_TO_FILE = True

# Expected 6-month numbers (data/nsdq_5m_6m.json, 2026-06-22..2026-12-22).
EXPECT_TESTED = {"n": 1352, "win": 70.7, "avg": -3.35, "net": -4532.3, "pf": 0.79, "tp": 926, "sl": 192, "time": 234,
                 "tr": (758, -3.72, 0.77), "te": (594, -2.89, 0.82)}
EXPECT_LIVE = {"n": 1372, "win": 70.2, "avg": -3.65, "net": -5006.7, "pf": 0.77, "tp": 933, "sl": 198, "time": 241,
               "tr": (761, -3.81, 0.76), "te": (611, -3.44, 0.79)}
WIN_START = "2026-06-22 00:00"
WIN_END = "2026-12-22 00:00"


# ---------- small helpers ----------

def utc_iso(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def utc_date(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%d")


def iso_to_ts(s):
    if not s or not isinstance(s, str):
        return None
    try:
        return int(datetime.strptime(s.replace("Z", "+00:00")[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp())
    except Exception:
        return None


def num(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(v) else None
    if isinstance(v, str) and v.strip() != "":
        try:
            x = float(v.strip())
            return x if math.isfinite(x) else None
        except ValueError:
            return None
    return None


def first_num(d, keys):
    for k in keys:
        if isinstance(d, dict) and d.get(k) is not None:
            n = num(d.get(k))
            if n is not None:
                return n
    return None


def upper(v):
    return "" if v is None else str(v).strip().upper()


def list_orders(payload):
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if not isinstance(payload, dict):
        return []
    for k in ("orders", "items", "rows", "result"):
        v = payload.get(k)
        if isinstance(v, list):
            return [r for r in v if isinstance(r, dict)]
    d = payload.get("data")
    if isinstance(d, list):
        return [r for r in d if isinstance(r, dict)]
    if isinstance(d, dict):
        for k in ("orders", "items", "rows"):
            if isinstance(d.get(k), list):
                return [r for r in d[k] if isinstance(r, dict)]
    return []


def list_positions(payload):
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if not isinstance(payload, dict):
        return []
    for k in ("positions", "items", "rows"):
        v = payload.get(k)
        if isinstance(v, list):
            return [r for r in v if isinstance(r, dict)]
    d = payload.get("data")
    if isinstance(d, dict) and isinstance(d.get("positions"), list):
        return [r for r in d["positions"] if isinstance(r, dict)]
    return []


def use_mode(arm):
    """Pick the state / CSV files for armed (no suffix) or dry run (_dryrun)."""
    global STATE_FILE, CSV_FILE
    suffix = "" if arm else "_dryrun"
    STATE_FILE = TRADES_DIR / ("nsdq_bot_" + STRATEGY + suffix + "_state.json")
    CSV_FILE = TRADES_DIR / ("nsdq_bot_" + STRATEGY + suffix + "_trades.csv")


def log(msg):
    line = utc_iso(time.time()) + " " + msg
    print(line, flush=True)
    if LOG_TO_FILE:
        try:
            OUT_DIR.mkdir(parents=True, exist_ok=True)
            with open(LOG_FILE, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except Exception:
            pass


# ---------- E8 access ----------

class E8Error(RuntimeError):
    pass


def rpc(key, tool, args, timeout=HTTP_TIMEOUT_SEC):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                       "params": {"name": tool, "arguments": args}}).encode()
    req = urllib.request.Request(
        MCP, data=body, method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
                 "Authorization": "Bearer " + key},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        txt = ""
        try:
            txt = e.read().decode("utf-8", "replace")[:200]
        except Exception:
            pass
        raise E8Error(tool + ": HTTP " + str(e.code) + " " + txt.strip())
    except Exception as e:
        raise E8Error(tool + ": " + str(e))
    if not isinstance(d, dict):
        raise E8Error(tool + ": bad reply")
    if "error" in d:
        er = d.get("error")
        raise E8Error(tool + ": " + str(er.get("message") if isinstance(er, dict) else er)[:300])
    try:
        txt = d["result"]["content"][0]["text"]
        return json.loads(txt)
    except Exception as e:
        raise E8Error(tool + ": bad reply (" + str(e)[:100] + ")")


def e8_call(tool, args, timeout=HTTP_TIMEOUT_SEC):
    """One E8 MCP call with the loaded key. Replaced by a fake in --selftest."""
    return rpc(_KEY, tool, args, timeout=timeout)


def load_key():
    """E8 API key: env E8_API_KEY, then ~/btmmhack-bot/e8_api_key, then ~/btmmhack-server/env."""
    k = os.environ.get("E8_API_KEY", "").strip()
    if k:
        return k
    home = Path.home()
    for p in (home / "btmmhack-bot" / "e8_api_key",):
        try:
            if p.exists():
                t = p.read_text().strip()
                if t:
                    if t.startswith("E8_API_KEY="):
                        t = t.split("=", 1)[1].strip()
                    if t:
                        return t
        except Exception:
            pass
    try:
        p = home / "btmmhack-server" / "env"
        if p.exists():
            for line in p.read_text().splitlines():
                if line.strip().startswith("E8_API_KEY="):
                    t = line.split("=", 1)[1].strip()
                    if t:
                        return t
    except Exception:
        pass
    return ""


REJECT_WORDS = ("reject", "insufficient", "invalid", "not allowed", "market closed", "market is closed",
                "closed", "no such", "unknown symbol", "amount", "size", "breach", "minimum", "maximum",
                "expired", "not enough", "forbidden", "unauthorized", "disabled")


def classify_error(msg):
    low = str(msg or "").lower()
    for w in REJECT_WORDS:
        if w in low:
            return "rejected"
    return "unknown"


def clean_e8_msg(msg):
    s = str(msg or "").strip()
    if ": " in s and s.split(": ", 1)[0].startswith("e8_"):
        s = s.split(": ", 1)[1]
    return " ".join(s.split())[:240]


def alert_client_id_passes(cid):
    """Same rules as the TRADE panel: btmm-... (lowercase, digits, dashes, 8..40 after btmm-)."""
    import re
    if not re.match(r"^btmm-[a-z0-9-]{8,40}$", cid or ""):
        return False
    for p in ("liq-", "tourn-", "tilt-", "dp-", "auto-close-", "tp-", "sl-"):
        if cid.lower().startswith("btmm-" + p):
            return False
    return True


def client_id(box):
    return "btmm-" + STRATEGY + "-" + str(box_start(box))


# ---------- state, lock, CSV ----------

def default_state():
    return {"v": 2, "strategy": STRATEGY, "mode": "dryrun", "startedAt": 0, "updatedAt": 0,
            "day": "", "tradesToday": 0, "lastBarT": 0, "lastScanBox": None, "doneBoxes": [],
            "open": None, "consecutiveLosses": 0, "disabled": None, "lastSkip": "", "lastExit": None,
            "totalTrades": 0, "totalPnlUsd": 0.0}


def load_state():
    st = default_state()
    try:
        if STATE_FILE.exists():
            raw = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                st.update(raw)
    except Exception:
        pass
    if not isinstance(st.get("doneBoxes"), list):
        st["doneBoxes"] = []
    if not isinstance(st.get("tradesToday"), int):
        st["tradesToday"] = 0
    return st


def save_state(st):
    st["updatedAt"] = int(time.time())
    TRADES_DIR.mkdir(parents=True, exist_ok=True)
    tmp = STATE_FILE.with_name(STATE_FILE.name + ".tmp")
    tmp.write_text(json.dumps(st, indent=1), encoding="utf-8")
    os.replace(tmp, STATE_FILE)


def acquire_lock():
    """One bot instance at a time (armed or dry run). Returns the lock file or None."""
    TRADES_DIR.mkdir(parents=True, exist_ok=True)
    f = open(TRADES_DIR / "nsdq_bot.lock", "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    f.write(str(os.getpid()))
    f.flush()
    return f


def mark_box_done(st, b):
    lst = st.get("doneBoxes") or []
    if b not in lst:
        lst.append(b)
    st["doneBoxes"] = sorted(lst)[-64:]


def roll_day(st, now):
    d = utc_date(now)
    if st.get("day") != d:
        st["day"] = d
        st["tradesToday"] = 0


def disable(st, reason, now):
    """Disable the bot (no more trades until --reset-trip). Logs only on the change."""
    if st.get("disabled"):
        return
    st["disabled"] = {"reason": str(reason)[:240], "at": int(now)}
    save_state(st)
    log("bot disabled: " + str(reason)[:240] + " (no trades; run --reset-trip to clear)")


def append_csv(o, info, now, mode):
    TRADES_DIR.mkdir(parents=True, exist_ok=True)
    new = (not CSV_FILE.exists()) or CSV_FILE.stat().st_size == 0
    with open(CSV_FILE, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if new:
            w.writerow(CSV_HEADER)
        w.writerow([
            utc_iso(now), mode, STRATEGY, utc_iso(box_start(o["box"])), o["side"], "%.2f" % o["lots"],
            "%.2f" % o["signalClose"],
            ("%.2f" % o["fillPrice"]) if o.get("fillPrice") is not None else "",
            "%.2f" % o["sl"], "%.2f" % o["tp"],
            ("%.2f" % info["exitPrice"]) if info.get("exitPrice") is not None else "",
            info["result"], "%.2f" % info["pnlUsd"], "%.2f" % info["netPts"],
            o["clientOrderId"], o.get("orderId") or "",
            utc_iso(o.get("placedAt") or now),
        ])

# ---------- rule 247utc (shared by live loop and --selftest) ----------

def box_id(t):
    return int(t) // BOX


def box_start(b):
    return int(b) * BOX


def clean_boxes(candles):
    """{box: {"H": high, "L": low}} for clean boxes: 18 aligned 5m bars, no gaps."""
    by = {}
    for c in candles:
        by.setdefault(box_id(c["t"]), []).append(c)
    out = {}
    for b, rows in by.items():
        if len(rows) != BOX_BARS:
            continue
        rows.sort(key=lambda r: r["t"])
        if rows[0]["t"] != box_start(b):
            continue
        if any(rows[k + 1]["t"] - rows[k]["t"] != BAR for k in range(BOX_BARS - 1)):
            continue
        out[b] = {"H": max(r["h"] for r in rows), "L": min(r["l"] for r in rows)}
    return out


def reference_levels(candles, b):
    """(Box High, Box Low) of the prior clean box b-1, or None when that box is not clean."""
    prev = [c for c in candles if box_id(c["t"]) == b - 1]
    if len(prev) != BOX_BARS:
        return None
    prev.sort(key=lambda r: r["t"])
    if prev[0]["t"] != box_start(b - 1):
        return None
    if any(prev[k + 1]["t"] - prev[k]["t"] != BAR for k in range(BOX_BARS - 1)):
        return None
    return max(r["h"] for r in prev), min(r["l"] for r in prev)


def box_slots(candles, b):
    """{slot: candle} for the 5m bars of box b (slot 0..17, aligned to the box start)."""
    slots = {}
    start = box_start(b)
    for c in candles:
        t = c["t"]
        if start <= t < start + BOX and t % BAR == 0:
            slots[(t - start) // BAR] = c
    return slots


def first_signal(slots, H, L):
    """First bar in slots 0..16 that closes above H (BUY) or below L (SELL).
    A missing slot stops the scan (the box must be aligned from its start).
    Returns (side, slot, candle) or None. Slot 17 (last bar) never signals."""
    for i in range(0, BOX_BARS - 1):
        c = slots.get(i)
        if c is None:
            return None
        if c["c"] > H:
            return "BUY", i, c
        if c["c"] < L:
            return "SELL", i, c
    return None


def simulate_slots(slots, i, d, sl, tp):
    """Walk the bars after signal slot i inside the same box: stop first, then target,
    else exit at the last present bar of the box (the box-close time exit)."""
    for k in range(i + 1, BOX_BARS):
        c = slots.get(k)
        if c is None:
            continue
        if d == 1:
            if c["l"] <= sl:
                return "SL", sl
            if c["h"] >= tp:
                return "TP", tp
        else:
            if c["h"] >= sl:
                return "SL", sl
            if c["l"] <= tp:
                return "TP", tp
    last = slots.get(BOX_BARS - 1)
    if last is None:
        have = [k for k in slots if k > i]
        last = slots[max(have)] if have else slots[i]
    return "TIME", float(last["c"])


def bar_decision(candles, bar_t):
    """Rule check for one closed bar (live): None, {"kind": "skip", ...} when the first
    signal of the box was on an earlier bar the bot missed, or {"kind": "signal", "sig": ...}."""
    b = box_id(bar_t)
    lv = reference_levels(candles, b)
    if lv is None:
        return None
    H, L = lv
    slots = box_slots(candles, b)
    last_i = (int(bar_t) - box_start(b)) // BAR
    if last_i < 0 or last_i > BOX_BARS - 2:
        return None
    first = first_signal(slots, H, L)
    if first is None:
        return None
    side, i, c = first
    if i < last_i:
        return {"kind": "skip", "reason": "first signal of this box was at an earlier bar (" + utc_iso(c["t"]) + ")"}
    if int(c["t"]) != int(bar_t):
        return None
    close = float(c["c"])
    d = 1 if side == "BUY" else -1
    return {"kind": "signal", "sig": {"side": side, "box": b, "i": i, "t": int(bar_t), "close": close,
            "refH": H, "refL": L, "sl": round(close - d * SL_PTS, 2), "tp": round(close + d * TP_PTS, 2)}}


def replay(candles, live=True):
    """Backtest of the rule on a closed 5m candle list. live=False is the tested rule (current
    box must be clean too); live=True is the live rule (prior box clean, aligned so far)."""
    clean = clean_boxes(candles)
    by = {}
    for c in candles:
        if c["t"] % BAR == 0:
            by.setdefault(box_id(c["t"]), {})[(c["t"] % BOX) // BAR] = c
    trades = []
    for b in sorted(by):
        if (b - 1) not in clean:
            continue
        if not live and b not in clean:
            continue
        H, L = clean[b - 1]["H"], clean[b - 1]["L"]
        slots = by[b]
        sig = first_signal(slots, H, L)
        if sig is None:
            continue
        side, i, c = sig
        d = 1 if side == "BUY" else -1
        entry = float(c["c"])
        sl = round(entry - d * SL_PTS, 2)
        tp = round(entry + d * TP_PTS, 2)
        res, ex = simulate_slots(slots, i, d, sl, tp)
        net = d * (ex - entry) - COST_PTS
        trades.append({"side": side, "entry": entry, "res": res, "net": net, "date": utc_date(c["t"]),
                       "ts": int(c["t"]), "box": b})
    return trades


def trade_stats(trades, train_end="2026-10-01"):
    n = len(trades)
    if not n:
        return {"n": 0}
    wins = sum(1 for t in trades if t["net"] > 0)
    net = sum(t["net"] for t in trades)
    gw = sum(t["net"] for t in trades if t["net"] > 0)
    gl = sum(t["net"] for t in trades if t["net"] < 0)
    tr = [t for t in trades if t["date"] < train_end]
    te = [t for t in trades if t["date"] >= train_end]

    def sub(a):
        if not a:
            return (0, 0.0, 0.0)
        sx = sum(t["net"] for t in a)
        wx = sum(t["net"] for t in a if t["net"] > 0)
        lx = sum(t["net"] for t in a if t["net"] < 0)
        return (len(a), round(sx / len(a), 2), round(wx / abs(lx), 2) if lx else 0.0)

    months = {}
    for t in trades:
        m = t["date"][:7]
        months[m] = round(months.get(m, 0.0) + t["net"], 1)
    return {"n": n, "win": round(100.0 * wins / n, 1), "avg": round(net / n, 2), "net": round(net, 1),
            "pf": round(gw / abs(gl), 2) if gl else 0.0,
            "tp": sum(1 for t in trades if t["res"] == "TP"), "sl": sum(1 for t in trades if t["res"] == "SL"),
            "time": sum(1 for t in trades if t["res"] == "TIME"), "tr": sub(tr), "te": sub(te), "months": months}


# ---------- sizing, parsers, gates ----------

def entry_lots(balance):
    """0.10% of balance per trade, hard caps 0.25% / $500 / 1.00 lot, floor to 0.01 lots."""
    if balance is None or balance <= 0:
        return 0.0
    risk_usd = min(balance * DEFAULT_RISK_PCT / 100.0, balance * MAX_RISK_PCT / 100.0, MAX_RISK_USD)
    raw = risk_usd / (SL_PTS * USD_PER_PT_LOT)
    lots = math.floor(raw / LOT_STEP + 1e-9) * LOT_STEP
    lots = min(lots, MAX_LOTS)
    return round(lots, 2)


def parse_limits(payload):
    x = payload if isinstance(payload, dict) else {}
    if isinstance(x.get("data"), dict) and "room" not in x and "limits" not in x:
        x = x["data"]
    room = x.get("room") if isinstance(x.get("room"), dict) else {}
    br = x.get("breached") if isinstance(x.get("breached"), dict) else {}
    return {"status": upper(x.get("status")), "balance": num(x.get("balance")), "equity": num(x.get("equity")),
            "dailyStartBalance": num(x.get("dailyStartBalance")), "dailyRoomPct": num(room.get("dailyPct")),
            "totalRoomPct": num(room.get("totalPct")), "breached": any(bool(v) for v in br.values()),
            "positionsCount": int(num(x.get("positionsCount")) or 0)}


def parse_asset(payload):
    x = payload if isinstance(payload, dict) else {}
    if isinstance(x.get("asset"), dict):
        x = x["asset"]
    elif isinstance(x.get("data"), dict) and "isMarketOpen" not in x:
        x = x["data"]
    return {"symbol": upper(x.get("symbol")), "marketOpen": x.get("isMarketOpen") is True,
            "lastPrice": num(x.get("lastPrice")), "nextOpenLabel": x.get("nextOpenLabel")}


def _sym(r):
    return upper(r.get("symbol") or r.get("instrument") or r.get("ticker"))


def nsdq_positions():
    p = e8_call("e8_positions_list", {"accountId": ACCOUNT_ID}, timeout=20)
    return [r for r in list_positions(p) if _sym(r) == SYMBOL]


def working_orders_nsdq():
    out = []
    for status in ("PENDING", "VALIDATED"):
        p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "status": status,
                                       "page": 1, "pageSize": 50}, timeout=20)
        for r in list_orders(p):
            if upper(r.get("status")) in ("PENDING", "VALIDATED") and _sym(r) in (SYMBOL, ""):
                out.append(r)
    return out


def entry_gate(st, now):
    """All entry guards (armed). Returns {"ok": True, "lots": n} or {"ok": False, "reason": s}."""
    if st.get("disabled"):
        return {"ok": False, "reason": "bot is disabled"}
    if st.get("tradesToday", 0) >= MAX_TRADES_PER_DAY:
        return {"ok": False, "reason": "max " + str(MAX_TRADES_PER_DAY) + " trades today reached"}
    try:
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}, timeout=20))
    except E8Error as e:
        return {"ok": False, "reason": "limits check failed: " + clean_e8_msg(str(e))}
    if lim["status"] != "ACTIVE":
        return {"ok": False, "reason": "account is not ACTIVE (" + (lim["status"] or "?") + ")"}
    if lim["breached"]:
        return {"ok": False, "reason": "account limits breached"}
    if lim["dailyRoomPct"] is None or lim["dailyRoomPct"] < MIN_DAILY_ROOM_PP:
        return {"ok": False, "reason": "daily room %.2f pp < %.2f pp" % (lim["dailyRoomPct"] or 0.0, MIN_DAILY_ROOM_PP)}
    if lim["totalRoomPct"] is None or lim["totalRoomPct"] < MIN_TOTAL_ROOM_PP:
        return {"ok": False, "reason": "total room %.2f pp < %.2f pp" % (lim["totalRoomPct"] or 0.0, MIN_TOTAL_ROOM_PP)}
    if lim["equity"] is not None and lim["dailyStartBalance"]:
        dloss = (lim["equity"] - lim["dailyStartBalance"]) / lim["dailyStartBalance"] * 100.0
        if dloss <= -DAILY_LOSS_CAP_PCT:
            return {"ok": False, "reason": "custom daily loss cap hit (%.2f%%, cap -%.1f%%)" % (dloss, DAILY_LOSS_CAP_PCT)}
    try:
        asset = parse_asset(e8_call("e8_trade_asset_get", {"symbol": SYMBOL}, timeout=15))
    except E8Error as e:
        return {"ok": False, "reason": "market check failed: " + clean_e8_msg(str(e))}
    if not asset["marketOpen"]:
        return {"ok": False, "reason": "market closed" + (": " + str(asset["nextOpenLabel"]) if asset["nextOpenLabel"] else "")}
    try:
        pos = nsdq_positions()
        if pos:
            return {"ok": False, "reason": "NSDQ position already open (%d)" % len(pos)}
        wo = working_orders_nsdq()
        if wo:
            return {"ok": False, "reason": "NSDQ working order already open (%d)" % len(wo)}
    except E8Error as e:
        return {"ok": False, "reason": "position check failed: " + clean_e8_msg(str(e))}
    lots = entry_lots(lim["balance"])
    if lots < 0.01:
        return {"ok": False, "reason": "risk too small for 0.01 lots (balance %s)" % lim["balance"]}
    return {"ok": True, "lots": lots}


def dry_gate(st, now):
    if st.get("tradesToday", 0) >= MAX_TRADES_PER_DAY:
        return {"ok": False, "reason": "max " + str(MAX_TRADES_PER_DAY) + " trades today reached"}
    try:
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}, timeout=20))
        bal = lim["balance"] if lim["balance"] is not None else 200000.0
    except E8Error:
        bal = 200000.0
    lots = entry_lots(bal)
    if lots < 0.01:
        return {"ok": False, "reason": "risk too small for 0.01 lots"}
    return {"ok": True, "lots": lots}


def fetch_closed_candles(now):
    """Closed 5m NSDQ candles of the last 6 hours, oldest first (the forming bar is dropped)."""
    p = e8_call("e8_trade_history", {"symbol": SYMBOL, "resolution": "5",
                                      "from": int(now) - 6 * 3600, "to": int(now)}, timeout=25)
    out = []
    for c in (p.get("candles") if isinstance(p, dict) else None) or []:
        try:
            t = int(c["timestamp"])
            if t + BAR <= now:
                out.append({"t": t, "o": float(c["open"]), "h": float(c["high"]),
                            "l": float(c["low"]), "c": float(c["close"])})
        except Exception:
            continue
    out.sort(key=lambda r: r["t"])
    return out


# ---------- orders: place, confirm, monitor, close ----------

def ordr_from_row(r):
    r = r if isinstance(r, dict) else {}
    return {"id": str(r.get("id") or r.get("orderId") or ""), "clientOrderId": str(r.get("clientOrderId") or ""),
            "status": upper(r.get("status") or r.get("orderStatus") or r.get("state")),
            "fillPrice": first_num(r, ("executedPrice", "fillPrice", "avgFillPrice", "averageFillPrice", "price")),
            "msg": str(r.get("statusReason") or r.get("reason") or r.get("error") or "")[:200]}


def extract_order(payload):
    if not isinstance(payload, dict):
        return None
    cands = []
    if isinstance(payload.get("order"), dict):
        cands.append(payload["order"])
    if isinstance(payload.get("data"), dict):
        d = payload["data"]
        if isinstance(d.get("order"), dict):
            cands.append(d["order"])
        elif "id" in d or "status" in d:
            cands.append(d)
    for k in ("orders", "items", "rows", "result"):
        v = payload.get(k)
        if isinstance(v, list) and v and isinstance(v[0], dict):
            cands.append(v[0])
    if "id" in payload or "orderId" in payload or "status" in payload:
        cands.append(payload)
    for c in cands:
        o = ordr_from_row(c)
        if o["id"] or o["clientOrderId"] or o["status"]:
            return o
    return None


def lookup_cid(cid):
    """Read-only lookup by clientOrderId (recent orders + FILLED page 1).
    Returns (row or None, err or None); err is set only when every call failed."""
    err = None
    seen = False
    for args in ({"accountId": ACCOUNT_ID, "symbol": SYMBOL, "page": 1, "pageSize": 50},
                 {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "status": "FILLED", "page": 1, "pageSize": 50}):
        try:
            p = e8_call("e8_orders_list", args, timeout=15)
            seen = True
            for r in list_orders(p):
                if r.get("clientOrderId") == cid:
                    return r, None
        except E8Error as e:
            err = clean_e8_msg(str(e))
    if seen:
        return None, None
    return None, err


def apply_order_result(o, ordr, now):
    """Apply one order row to the open trade. Returns open | rejected | placing."""
    stt = ordr.get("status") or ""
    if ordr.get("id"):
        o["orderId"] = ordr["id"]
    if stt == "FILLED":
        o["status"] = "open"
        o["fillPrice"] = ordr["fillPrice"] if ordr.get("fillPrice") is not None else o["signalClose"]
        log("bot entry filled: %s %.2f lot(s) NSDQ @ %.2f (signal %.2f) SL %.2f TP %.2f order %s client %s" % (
            o["side"], o["lots"], o["fillPrice"], o["signalClose"], o["sl"], o["tp"], o["orderId"][:8], o["clientOrderId"]))
        return "open"
    if stt in ("REJECTED", "CANCELLED", "EXPIRED"):
        log("bot entry rejected by E8: " + (ordr.get("msg") or stt))
        return "rejected"
    log("bot entry sent: order %s status %s (waiting for fill) client %s" % ((o.get("orderId") or "?")[:8], stt or "?", o["clientOrderId"]))
    return "placing"


def try_enter(st, sig, now):
    """Rule signal -> gates -> one market order with SL / TP attached (no retry, ever)."""
    b = sig["box"]
    if b in (st.get("doneBoxes") or []):
        return "skipped"
    mark_box_done(st, b)
    gate = entry_gate(st, now) if _ARM else dry_gate(st, now)
    if not gate.get("ok"):
        st["lastSkip"] = str(gate.get("reason"))[:200]
        save_state(st)
        log("skip box %s %s @ %.2f: %s" % (utc_iso(box_start(b)), sig["side"], sig["close"], st["lastSkip"]))
        return "skipped"
    lots = gate["lots"]
    cid = client_id(b)
    o = {"box": b, "side": sig["side"], "clientOrderId": cid, "lots": lots, "signalClose": sig["close"],
         "sl": sig["sl"], "tp": sig["tp"], "i": sig["i"], "signalT": sig["t"], "placedAt": int(now),
         "status": "placing", "orderId": "", "fillPrice": None, "closeSent": False, "closedSeenAt": 0, "exitSentAt": 0}
    if not _ARM:
        o["status"] = "dry_open"
        st["tradesToday"] = int(st.get("tradesToday") or 0) + 1
        st["open"] = o
        save_state(st)
        log("bot DRY entry: %s %.2f lot(s) NSDQ @ %.2f SL %.2f TP %.2f box %s client %s" % (
            o["side"], lots, o["signalClose"], o["sl"], o["tp"], utc_iso(box_start(b)), cid))
        return "dry"
    row0, err0 = lookup_cid(cid)
    if err0:
        st["open"] = None
        st["lastSkip"] = "order history check failed: " + err0
        save_state(st)
        log("skip box %s: order history check failed: %s" % (utc_iso(box_start(b)), err0))
        return "skipped"
    if row0 is not None:
        st["lastSkip"] = "E8 already has an order with client " + cid
        save_state(st)
        log("skip box %s: E8 already has an order with client %s (status %s); check E8" % (
            utc_iso(box_start(b)), cid, upper(row0.get("status"))))
        return "skipped"
    st["tradesToday"] = int(st.get("tradesToday") or 0) + 1
    st["open"] = o
    save_state(st)  # save BEFORE the E8 write
    log("bot entry: %s %.2f lot(s) NSDQ @ signal close %.2f SL %.2f TP %.2f client %s -> placing" % (
        o["side"], lots, o["signalClose"], o["sl"], o["tp"], cid))
    args = {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "side": sig["side"].lower(), "type": "market",
            "amount": lots, "clientOrderId": cid, "stopLoss": sig["sl"], "takeProfit": sig["tp"]}
    try:
        res = e8_call("e8_order_place", args, timeout=45)
    except E8Error as e:
        msg = str(e)
        if classify_error(clean_e8_msg(msg)) == "rejected":
            st["open"] = None
            save_state(st)
            log("bot entry rejected: " + clean_e8_msg(msg))
            return "rejected"
        row2, err2 = lookup_cid(cid)
        if row2 is not None:
            out = apply_order_result(o, ordr_from_row(row2), now)
            if out == "rejected":
                st["open"] = None
            save_state(st)
            return out
        if err2:
            disable(st, "order status unknown after place; lookup failed: " + err2, now)
            return "unknown"
        st["open"] = None
        save_state(st)
        disable(st, "order status unknown after place (client " + cid + " not found in E8); check E8", now)
        return "unknown"
    ordr = extract_order(res)
    if ordr and ordr["id"]:
        o["orderId"] = ordr["id"]
        try:
            got = extract_order(e8_call("e8_order_get", {"orderId": o["orderId"]}, timeout=15))
            if got and (got["id"] or got["status"]):
                if not got["id"]:
                    got["id"] = o["orderId"]
                if got["fillPrice"] is None:
                    got["fillPrice"] = ordr["fillPrice"]
                if not got["status"]:
                    got["status"] = ordr["status"]
                if not got["msg"]:
                    got["msg"] = ordr["msg"]
                ordr = got
        except E8Error:
            pass
        out = apply_order_result(o, ordr, now)
        if out == "rejected":
            st["open"] = None
        save_state(st)
        return out
    row2, err2 = lookup_cid(cid)
    if row2 is not None:
        out = apply_order_result(o, ordr_from_row(row2), now)
        if out == "rejected":
            st["open"] = None
        save_state(st)
        return out
    if err2:
        disable(st, "E8 place reply had no order id and lookup failed: " + err2, now)
        return "unknown"
    st["open"] = None
    save_state(st)
    disable(st, "E8 place reply had no order id (client " + cid + " not found in E8); check E8", now)
    return "unknown"


def flat_scan(st, now):
    """Flat safety scan: any NSDQ position or working order while flat is an orphan -> disable."""
    try:
        pos = nsdq_positions()
        wo = working_orders_nsdq()
    except E8Error as e:
        log("flat scan skipped (E8 error): " + clean_e8_msg(str(e)))
        return True
    if pos:
        disable(st, "orphan NSDQ position found while bot is flat (%d); check E8" % len(pos), now)
        return False
    if wo:
        disable(st, "orphan NSDQ working order(s) found while bot is flat (%d); check E8" % len(wo), now)
        return False
    return True


def resolve_exit(o, now):
    """After the position is gone: read E8 FILLED rows for the closing realizedPnl and the
    filled stop/target order. Returns info dict or None when no closing row is there yet."""
    p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "status": "FILLED",
                                   "page": 1, "pageSize": 50}, timeout=20)
    closes = []
    tp_filled = sl_filled = False
    oid = o.get("orderId") or ""
    for r in list_orders(p):
        cid = str(r.get("clientOrderId") or "")
        if oid:
            if cid.startswith("tp-") and cid.endswith(":" + oid):
                tp_filled = True
            if cid.startswith("sl-") and cid.endswith(":" + oid):
                sl_filled = True
        pnl = num(r.get("realizedPnl"))
        if pnl is None:
            continue
        ts = iso_to_ts(r.get("matchedAt") or r.get("createdAt"))
        if ts is None or ts < int(o.get("placedAt") or 0) - 5:
            continue
        if upper(r.get("side")) == o["side"]:
            continue
        amt = num(r.get("amount"))
        if amt is not None and abs(amt - o["lots"]) > 0.005:
            continue
        closes.append((ts, pnl, first_num(r, ("executedPrice", "fillPrice"))))
    if not closes:
        return None
    closes.sort(key=lambda x: x[0])
    ts, pnl, px = closes[0]
    entry = o.get("fillPrice") if o.get("fillPrice") is not None else o.get("signalClose")
    d = 1 if o["side"] == "BUY" else -1
    if px is not None:
        net_pts = round(d * (px - entry) - COST_PTS, 2)
    else:
        net_pts = round(pnl / (USD_PER_PT_LOT * o["lots"]) - COST_PTS, 2) if o["lots"] else 0.0
    if o.get("closeSent"):
        result = "TIME"
    elif tp_filled:
        result = "TP"
    elif sl_filled:
        result = "SL"
    elif px is not None:
        result = "TP" if abs(px - o["tp"]) < abs(px - o["sl"]) else "SL"
    else:
        result = "TP" if pnl > 0 else "SL"
    return {"pnlUsd": round(pnl, 2), "exitPrice": px, "result": result, "exitAt": int(ts), "netPts": net_pts}


def close_trade(st, o, info, now, mode):
    """Book one closed trade: losses in a row, totals, CSV, log, trip wire, clear open."""
    pnl = info["pnlUsd"]
    if pnl < 0:
        st["consecutiveLosses"] = int(st.get("consecutiveLosses") or 0) + 1
    else:
        st["consecutiveLosses"] = 0
    st["lastExit"] = {"box": o["box"], "side": o["side"], "lots": o["lots"], "result": info["result"],
                      "pnlUsd": pnl, "netPts": info["netPts"], "exitPrice": info["exitPrice"], "at": int(now),
                      "mode": mode}
    st["totalTrades"] = int(st.get("totalTrades") or 0) + 1
    st["totalPnlUsd"] = round(float(st.get("totalPnlUsd") or 0.0) + pnl, 2)
    append_csv(o, info, now, mode)
    log("bot %sexit: %s %.2f lot(s) NSDQ result=%s entry=%.2f exit=%s net=%+.2f pts pnl=%+.2f USD box=%s client=%s order=%s losses=%d" % (
        "DRY " if mode == "dryrun" else "", o["side"], o["lots"], info["result"],
        (o.get("fillPrice") if o.get("fillPrice") is not None else o["signalClose"]),
        ("%.2f" % info["exitPrice"]) if info.get("exitPrice") is not None else "n/a",
        info["netPts"], pnl, utc_iso(box_start(o["box"])), o["clientOrderId"], (o.get("orderId") or "-")[:8],
        st["consecutiveLosses"]))
    st["open"] = None
    if st["consecutiveLosses"] >= MAX_CONSECUTIVE_LOSSES:
        disable(st, "trip wire: %d losing trades in a row" % st["consecutiveLosses"], now)
    save_state(st)


def finish_closed(st, now):
    """Position is gone: resolve the E8 close result, cancel leftover protectives, book it."""
    o = st.get("open")
    if not o:
        return
    try:
        info = resolve_exit(o, now)
    except E8Error as e:
        log("close result read failed: " + clean_e8_msg(str(e)))
        info = None
    if info is None:
        if now - (o.get("closedSeenAt") or now) > CLOSED_RESULT_WAIT_SEC:
            disable(st, "position closed but no E8 close result found after 60 s; check E8", now)
        return
    cancelled = leftover = 0
    try:
        for r in working_orders_nsdq():
            cid = str(r.get("clientOrderId") or "")
            oid = str(r.get("id") or "")
            if cid.startswith("sl-") or cid.startswith("tp-"):
                if oid:
                    try:
                        e8_call("e8_order_cancel", {"orderId": oid}, timeout=15)
                        cancelled += 1
                    except E8Error as e:
                        log("protective order cancel failed: " + clean_e8_msg(str(e)))
            else:
                leftover += 1
    except E8Error as e:
        log("protective order check failed: " + clean_e8_msg(str(e)))
    if cancelled:
        log("protective orders cancelled: " + str(cancelled))
    mode = "armed" if _ARM else "dryrun"
    close_trade(st, o, info, now, mode)
    if leftover and not st.get("disabled"):
        disable(st, "orphan NSDQ working order(s) left after close (%d); check E8" % leftover, now)


def dry_finish(st, o, result, exit_px, exit_t, now):
    d = 1 if o["side"] == "BUY" else -1
    net = round(d * (exit_px - o["signalClose"]) - COST_PTS, 2)
    pnl = round(net * USD_PER_PT_LOT * o["lots"], 2)
    o["fillPrice"] = o["signalClose"]
    close_trade(st, o, {"pnlUsd": pnl, "exitPrice": float(exit_px), "result": result, "exitAt": int(exit_t),
                        "netPts": net}, now, "dryrun")


def monitor_dry(st, now):
    o = st.get("open")
    if not o or o.get("status") != "dry_open":
        return
    b = o["box"]
    box_end = box_start(b) + BOX
    try:
        candles = fetch_closed_candles(now)
    except E8Error as e:
        log("dry poll failed: " + clean_e8_msg(str(e)))
        return
    slots = box_slots(candles, b)
    d = 1 if o["side"] == "BUY" else -1
    for k in range(int(o.get("i") or 0) + 1, BOX_BARS):
        c = slots.get(k)
        if c is None:
            continue
        if c["t"] + BAR > now:
            break
        if d == 1:
            if c["l"] <= o["sl"]:
                dry_finish(st, o, "SL", o["sl"], c["t"] + BAR, now)
                return
            if c["h"] >= o["tp"]:
                dry_finish(st, o, "TP", o["tp"], c["t"] + BAR, now)
                return
        else:
            if c["h"] >= o["sl"]:
                dry_finish(st, o, "SL", o["sl"], c["t"] + BAR, now)
                return
            if c["l"] <= o["tp"]:
                dry_finish(st, o, "TP", o["tp"], c["t"] + BAR, now)
                return
        if k == BOX_BARS - 1:
            dry_finish(st, o, "TIME", float(c["c"]), c["t"] + BAR, now)
            return
    if now >= box_end:
        have = [slots[k] for k in sorted(slots) if slots[k]["t"] + BAR <= now]
        if have:
            last = have[-1]
            dry_finish(st, o, "TIME", float(last["c"]), last["t"] + BAR, now)


def monitor_open(st, now):
    """In-trade management: fill confirm, SL / TP detection, one time-exit close at box end."""
    o = st.get("open")
    if not o:
        return
    if o["status"] == "dry_open" or not _ARM:
        monitor_dry(st, now)
        return
    if o["status"] == "placing":
        row = None
        try:
            if o.get("orderId"):
                row = extract_order(e8_call("e8_order_get", {"orderId": o["orderId"]}, timeout=15))
            else:
                r0, _e = lookup_cid(o["clientOrderId"])
                row = ordr_from_row(r0) if r0 is not None else None
        except E8Error as e:
            log("placing poll failed: " + clean_e8_msg(str(e)))
            return
        if row is None:
            if now - o["placedAt"] > CLOSED_RESULT_WAIT_SEC:
                disable(st, "entry order not found after 60 s (client " + o["clientOrderId"] + "); check E8", now)
            return
        out = apply_order_result(o, row, now)
        if out == "rejected":
            st["open"] = None
        save_state(st)
        return
    if o["status"] == "exiting":
        try:
            pos = nsdq_positions()
        except E8Error as e:
            log("exit poll failed: " + clean_e8_msg(str(e)))
            return
        if not pos:
            o["status"] = "closing"
            o["closedSeenAt"] = o.get("closedSeenAt") or int(now)
            save_state(st)
            finish_closed(st, now)
        elif now - (o.get("exitSentAt") or now) > EXIT_CONFIRM_WAIT_SEC:
            disable(st, "time exit close not confirmed after 30 s; check E8 and close manually", now)
        return
    if o["status"] == "closing":
        finish_closed(st, now)
        return
    if o["status"] != "open":
        return
    try:
        pos = nsdq_positions()
    except E8Error as e:
        log("position poll failed: " + clean_e8_msg(str(e)))
        return
    box_end = box_start(o["box"]) + BOX
    if pos:
        if now >= box_end + EXIT_GRACE_SEC:
            o["closeSent"] = True
            o["exitSentAt"] = int(now)
            save_state(st)
            log("bot time exit: box close %s -> closing NSDQ position ..." % utc_iso(box_end))
            err = None
            try:
                e8_call("e8_position_close", {"accountId": ACCOUNT_ID, "symbol": SYMBOL}, timeout=45)
            except E8Error as e:
                err = clean_e8_msg(str(e))
            try:
                pos2 = nsdq_positions()
            except E8Error as e:
                log("exit verify failed: " + clean_e8_msg(str(e)))
                o["status"] = "exiting"
                save_state(st)
                return
            if not pos2:
                if err:
                    log("time exit close call error (position is flat now): " + err)
                o["status"] = "closing"
                o["closedSeenAt"] = int(now)
                save_state(st)
                finish_closed(st, now)
            elif err:
                disable(st, "time exit close failed: " + err + "; NSDQ position still open; close manually", now)
            else:
                o["status"] = "exiting"
                save_state(st)
        return
    o["status"] = "closing"
    o["closedSeenAt"] = o.get("closedSeenAt") or int(now)
    save_state(st)
    finish_closed(st, now)


def startup_reconcile(st, now):
    """Startup: adopt or resolve an open trade from the state file; flat -> orphan scan."""
    if not _ARM:
        return
    o = st.get("open")
    if o:
        log("reconcile: open trade in state: %s %.2f lot(s) box %s status %s order %s" % (
            o.get("side"), o.get("lots") or 0, utc_iso(box_start(o.get("box") or 0)), o.get("status"), (o.get("orderId") or "-")[:8]))
        if o.get("status") == "placing" and not o.get("orderId"):
            r0, err = lookup_cid(o["clientOrderId"])
            if r0 is not None:
                out = apply_order_result(o, ordr_from_row(r0), now)
                if out == "rejected":
                    st["open"] = None
                save_state(st)
            elif err:
                disable(st, "placing order not found at startup (lookup failed: " + err + "); check E8", now)
            else:
                log("reconcile: placing order " + o["clientOrderId"] + " not found in E8; no order was placed; clearing")
                st["open"] = None
                save_state(st)
        elif o.get("status") == "exiting":
            o["status"] = "open"
            save_state(st)
        return
    flat_scan(st, now)

# ---------- live loop ----------

def run_loop(arm):
    global _ARM, _KEY
    _ARM = bool(arm)
    use_mode(_ARM)
    key = load_key()
    if not key:
        print("E8_API_KEY is not set (environment, ~/btmmhack-bot/e8_api_key or ~/btmmhack-server/env).")
        return 1
    _KEY = key
    lock = acquire_lock()
    if lock is None:
        print("Another NSDQ bot instance is running (lock file busy).")
        return 1
    try:
        st = load_state()
        st["mode"] = "armed" if _ARM else "dryrun"
        now = time.time()
        if not st.get("startedAt"):
            st["startedAt"] = int(now)
        roll_day(st, int(now))
        save_state(st)
        log("BOT START strategy=%s mode=%s account=%s (%s) risk=%.2f%% sl=%.0f tp=%.0f boxes=90m UTC no window no 100 filter" % (
            STRATEGY, "ARMED DEMO" if _ARM else "DRY RUN", ACCOUNT_NUMBER, ACCOUNT_ID[:8], DEFAULT_RISK_PCT, SL_PTS, TP_PTS))
        startup_reconcile(st, now)
        while True:
            now = time.time()
            st = load_state()
            roll_day(st, int(now))
            if st.get("disabled"):
                time.sleep(DISABLED_SLEEP_SEC)
                continue
            if st.get("open"):
                monitor_open(st, now)
                time.sleep(IN_TRADE_POLL_SEC)
                continue
            # flat: process the last closed 5m bar, 3 s after its close
            bar_t = int(now // BAR) * BAR - BAR
            b_cur = box_id(bar_t)
            if int(bar_t) <= int(st.get("lastBarT") or 0):
                nxt = (int(now) // BAR + 1) * BAR + WAIT_MARGIN_SEC
                time.sleep(min(max(nxt - now, 0.25), 15.0))
                continue
            if now < bar_t + BAR + WAIT_MARGIN_SEC:
                time.sleep(min(max(bar_t + BAR + WAIT_MARGIN_SEC - now, 0.25), 15.0))
                continue
            if _ARM and st.get("lastScanBox") != b_cur:
                st["lastScanBox"] = b_cur
                save_state(st)
                if not flat_scan(st, int(now)):
                    continue
                st = load_state()
                if st.get("disabled"):
                    continue
            if int(bar_t) <= int(st.get("lastBarT") or 0):
                nxt2 = (int(now) // BAR + 1) * BAR + WAIT_MARGIN_SEC
                time.sleep(min(max(nxt2 - time.time(), 0.25), 15.0))
                continue
            try:
                candles = fetch_closed_candles(now)
            except E8Error as e:
                log("candles fetch failed: " + clean_e8_msg(str(e)))
                time.sleep(3.0)
                continue
            if not any(c["t"] == bar_t for c in candles):
                if now - (bar_t + BAR) <= ENTRY_GRACE_SEC:
                    time.sleep(1.5)
                    continue
                st["lastBarT"] = bar_t
                save_state(st)
                log("bar %s: no candle from E8; skipped" % utc_iso(bar_t))
                continue
            st["lastBarT"] = bar_t
            save_state(st)
            dec = bar_decision(candles, bar_t)
            if dec is None:
                time.sleep(0.2)
                continue
            if dec["kind"] == "skip":
                mark_box_done(st, b_cur)
                st["lastSkip"] = dec["reason"]
                save_state(st)
                log("bar %s: %s" % (utc_iso(bar_t), dec["reason"]))
                continue
            if b_cur in (st.get("doneBoxes") or []):
                continue
            if now - (bar_t + BAR) > ENTRY_GRACE_SEC:
                mark_box_done(st, b_cur)
                st["lastSkip"] = "stale signal bar"
                save_state(st)
                log("bar %s: skip signal, bar closed %.0f s ago (stale)" % (utc_iso(bar_t), now - (bar_t + BAR)))
                continue
            try_enter(st, dec["sig"], now)
    finally:
        try:
            lock.close()
        except Exception:
            pass


# ---------- commands ----------

def cmd_check():
    global _KEY
    key = load_key()
    if not key:
        print("E8_API_KEY is not set.")
        return 1
    _KEY = key
    try:
        accs = e8_call("e8_accounts_list", {})
        rows = accs.get("accounts") if isinstance(accs, dict) else None
        print("time: %s" % utc_iso(time.time()))
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}))
        print("account: %s (%s) status %s balance %s equity %s dailyStartBalance %s" % (
            ACCOUNT_NUMBER, str(ACCOUNT_ID)[:8], lim["status"], lim["balance"], lim["equity"], lim["dailyStartBalance"]))
        print("room: daily %s pp (need >= %.1f) total %s pp (need >= %.1f) breached %s positionsCount %s" % (
            lim["dailyRoomPct"], MIN_DAILY_ROOM_PP, lim["totalRoomPct"], MIN_TOTAL_ROOM_PP, lim["breached"], lim["positionsCount"]))
        asset = e8_call("e8_trade_asset_get", {"symbol": SYMBOL})
        a = parse_asset(asset)
        print("NSDQ: marketOpen %s last %s minSize %s sizePrecision %s tickSize %s" % (
            a["marketOpen"], a["lastPrice"], asset.get("minSize"), asset.get("sizePrecision"), asset.get("tickSize")))
        pos = nsdq_positions()
        wo = working_orders_nsdq()
        print("NSDQ open: %d position(s), %d working order(s)" % (len(pos), len(wo)))
        lots = entry_lots(lim["balance"])
        print("size now: %.2f lots (risk %.2f USD at %.0f pts, %.2f%% of balance, caps 0.25%% / $500 / 1.00 lot)" % (
            lots, lots * SL_PTS * USD_PER_PT_LOT, SL_PTS, DEFAULT_RISK_PCT))
        found = False
        for r in rows or []:
            if isinstance(r, dict) and (r.get("accountId") == ACCOUNT_ID or r.get("accountNumber") == ACCOUNT_NUMBER):
                found = (r.get("accountId") == ACCOUNT_ID and r.get("accountNumber") == ACCOUNT_NUMBER and upper(r.get("status")) == "ACTIVE")
                break
        if not found:
            print("FAIL: hard-coded SIM demo account not found ACTIVE in e8_accounts_list")
            return 1
        print("CHECK OK")
        return 0
    except E8Error as e:
        print("FAIL: " + str(e))
        return 1


def cmd_status():
    for arm, label in ((True, "armed"), (False, "dryrun")):
        use_mode(arm)
        if not STATE_FILE.exists():
            print("%s: no state file (%s)" % (label, STATE_FILE.name))
            continue
        st = load_state()
        print("%s: %s" % (label, STATE_FILE.name))
        print("  strategy=%s mode=%s day=%s tradesToday=%s totalTrades=%s totalPnlUsd=%.2f consecutiveLosses=%s" % (
            st.get("strategy"), st.get("mode"), st.get("day"), st.get("tradesToday"), st.get("totalTrades"),
            float(st.get("totalPnlUsd") or 0.0), st.get("consecutiveLosses")))
        o = st.get("open")
        if not o:
            print("  open=none")
        else:
            print("  open=%s %.2f lots box %s status %s order %s cid %s fill %s sl %s tp %s closeSent %s" % (
                o.get("side"), float(o.get("lots") or 0), utc_iso(box_start(o.get("box") or 0)), o.get("status"),
                (o.get("orderId") or "-")[:8], o.get("clientOrderId"), o.get("fillPrice"), o.get("sl"), o.get("tp"), o.get("closeSent")))
        dis = st.get("disabled")
        print("  disabled=%s" % ("none" if not dis else ("%s (at %s)" % (dis.get("reason"), utc_iso(dis.get("at") or 0)))))
        print("  lastBarT=%s lastScanBox=%s lastSkip=%s" % (
            utc_iso(st.get("lastBarT") or 0) if st.get("lastBarT") else "-", st.get("lastScanBox"), st.get("lastSkip") or "-"))
        le = st.get("lastExit")
        print("  lastExit=%s" % ("none" if not le else ("%s %s lots=%s result=%s pnl=%+.2f USD net=%+.2f pts at %s" % (
            le.get("side"), le.get("mode"), le.get("lots"), le.get("result"), float(le.get("pnlUsd") or 0.0),
            float(le.get("netPts") or 0.0), utc_iso(le.get("at") or 0)))))
        print("  updated=%s" % (utc_iso(st.get("updatedAt") or 0) if st.get("updatedAt") else "-"))
    return 0


def cmd_reset_trip():
    changed = 0
    for arm in (True, False):
        use_mode(arm)
        if not STATE_FILE.exists():
            continue
        st = load_state()
        was_dis = bool(st.get("disabled"))
        was_loss = int(st.get("consecutiveLosses") or 0)
        st["disabled"] = None
        st["consecutiveLosses"] = 0
        st["lastSkip"] = ""
        save_state(st)
        changed += 1
        print("%s: cleared (disabled=%s, consecutiveLosses=%d)" % ("armed" if arm else "dryrun", "yes" if was_dis else "no", was_loss))
    if not changed:
        print("no state files found")
    return 0


def cmd_canary(arm):
    """One 0.01-lot BUY with brackets on the SIM demo account, closed at once (needs --arm)."""
    global _ARM, _KEY
    if not arm:
        print("--canary needs --arm (it sends one 0.01-lot SIM demo order and closes it at once).")
        return 2
    _ARM = True
    key = load_key()
    if not key:
        print("E8_API_KEY is not set.")
        return 1
    _KEY = key
    try:
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}))
        if lim["status"] != "ACTIVE":
            print("canary: account is not ACTIVE (" + lim["status"] + ")")
            return 1
        asset = parse_asset(e8_call("e8_trade_asset_get", {"symbol": SYMBOL}))
        if not asset["marketOpen"] or asset["lastPrice"] is None:
            print("canary: NSDQ market closed or no price")
            return 1
        if nsdq_positions() or working_orders_nsdq():
            print("canary: NSDQ position or working order already open; not sending")
            return 1
        ref = asset["lastPrice"]
        sl = round(ref - SL_PTS, 2)
        tp = round(ref + TP_PTS, 2)
        cid = "btmm-canary-" + time.strftime("%Y%m%d-%H%M%S", time.gmtime())
        log("canary: BUY 0.01 NSDQ market SL %.2f TP %.2f client %s -> placing" % (sl, tp, cid))
        res = e8_call("e8_order_place", {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "side": "buy", "type": "market",
                                          "amount": 0.01, "clientOrderId": cid, "stopLoss": sl, "takeProfit": tp}, timeout=45)
        o = extract_order(res) or {}
        oid = o.get("id") or ""
        fill = o.get("fillPrice")
        if oid:
            try:
                g = extract_order(e8_call("e8_order_get", {"orderId": oid}, timeout=15))
                if g and g.get("fillPrice") is not None:
                    fill = g["fillPrice"]
            except E8Error:
                pass
        log("canary: entry order %s status %s fill %s" % (oid[:8] or "?", o.get("status") or "?", ("%.2f" % fill) if fill is not None else "?"))
        if not oid:
            print("canary: no order id in the place reply; check E8 by hand")
            return 1
        time.sleep(1.0)
        cerr = None
        try:
            e8_call("e8_position_close", {"accountId": ACCOUNT_ID, "symbol": SYMBOL}, timeout=45)
        except E8Error as e:
            cerr = clean_e8_msg(str(e))
        time.sleep(1.0)
        pos = nsdq_positions()
        cancelled = 0
        for r in working_orders_nsdq():
            if str(r.get("clientOrderId") or "").startswith(("sl-", "tp-")):
                try:
                    e8_call("e8_order_cancel", {"orderId": str(r.get("id") or "")}, timeout=15)
                    cancelled += 1
                except E8Error:
                    pass
        pnl = None
        try:
            p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": SYMBOL, "status": "FILLED", "page": 1, "pageSize": 20}, timeout=20)
            for r in list_orders(p):
                v = num(r.get("realizedPnl"))
                ts = iso_to_ts(r.get("matchedAt") or r.get("createdAt") or "")
                if v is not None and ts is not None and ts >= int(time.time()) - 300:
                    pnl = v
                    break
        except E8Error:
            pass
        flat = len(pos) == 0
        log("canary: flat=%s closeErr=%s protectiveCancelled=%d pnl=%s" % (flat, cerr or "-", cancelled, ("%+.4f USD" % pnl) if pnl is not None else "?"))
        print("CANARY OK" if flat else "CANARY FAILED: NSDQ position still open, close it by hand")
        return 0 if flat else 1
    except E8Error as e:
        print("canary failed: " + clean_e8_msg(str(e)))
        return 1

# ---------- selftest (offline: rule replay + fake E8 order flow) ----------

class FakeE8:
    def __init__(self):
        self.calls = []
        self.limits = {"status": "ACTIVE", "balance": 199408.41, "equity": 199443.70, "dailyStartBalance": 199124.78,
                       "room": {"dailyPct": 4.0, "totalPct": 5.7219},
                       "breached": {"daily": False, "total": False, "margin": False}, "positionsCount": 0}
        self.asset = {"symbol": "NSDQ", "isMarketOpen": True, "lastPrice": 1000.0, "pricePrecision": 2,
                      "sizePrecision": 2, "minSize": 0.01, "tickSize": 0.01}
        self.positions = []
        self.orders = []
        self.candles = []
        self.fail = set()
        self.place_error = None
        self.place_no_order = False
        self.place_timeout_after = False
        self.reject_protectives_on_close = True
        self.close_pnl = -1.5
        self.close_price = None
        self.clock = None
        self.next_id = 1

    def now_iso(self):
        return utc_iso(self.clock if self.clock is not None else time.time())

    def count(self, tool):
        return sum(1 for t, a in self.calls if t == tool)

    def placed(self):
        return [a for t, a in self.calls if t == "e8_order_place"]

    def _entry(self):
        for r in self.orders:
            if str(r.get("clientOrderId") or "").startswith("btmm-") and r.get("orderType") == "MARKET":
                return r
        return None

    def _close_row(self, entry, px, pnl, tag="close"):
        side = (entry or {}).get("side") or "BUY"
        amt = (entry or {}).get("amount") or "0.49"
        opp = "SELL" if side == "BUY" else "BUY"
        nowi = self.now_iso()
        rid = "o-%s-%04d" % (tag, self.next_id)
        self.next_id += 1
        self.orders.append({"id": rid, "symbol": SYMBOL, "side": opp, "orderType": "MARKET", "amount": str(amt),
                            "executedPrice": "%.2f" % px, "realizedPnl": str(pnl), "status": "FILLED",
                            "createdAt": nowi, "matchedAt": nowi})

    def hit(self, which="tp", px=None, pnl=3.5):
        """Simulate the stop or target filling: protective row FILLED, other one REJECTED, flat."""
        entry = self._entry()
        self.positions = []
        nowi = self.now_iso()
        for r in self.orders:
            cid = str(r.get("clientOrderId") or "")
            if r.get("status") != "VALIDATED":
                continue
            if cid.startswith(which + "-"):
                r["status"] = "FILLED"
                r["executedPrice"] = "%.2f" % px
                r["realizedPnl"] = str(pnl)
                r["matchedAt"] = nowi
            elif cid.startswith("sl-") or cid.startswith("tp-"):
                r["status"] = "REJECTED"
                r["statusReason"] = "Position closed"

    def dispatch(self, tool, args, timeout=HTTP_TIMEOUT_SEC):
        self.calls.append((tool, json.loads(json.dumps(args))))
        if tool in self.fail:
            raise E8Error(tool + ": simulated network error")
        if tool == "e8_account_limits":
            return json.loads(json.dumps(self.limits))
        if tool == "e8_trade_asset_get":
            return json.loads(json.dumps(self.asset))
        if tool == "e8_positions_list":
            return {"positions": json.loads(json.dumps(self.positions))}
        if tool == "e8_trade_history":
            return {"candles": [{"timestamp": c["t"], "open": c["o"], "high": c["h"], "low": c["l"], "close": c["c"], "volume": 0}
                                for c in self.candles]}
        if tool == "e8_orders_list":
            rows = []
            for r in self.orders:
                if args.get("symbol") and r.get("symbol") != args.get("symbol"):
                    continue
                if args.get("status") and r.get("status") != args.get("status"):
                    continue
                rows.append(json.loads(json.dumps(r)))
            return {"orders": rows, "pagination": {"page": 1, "pageSize": args.get("pageSize", 20), "total": len(rows), "totalPages": 1 if rows else 0}}
        if tool == "e8_order_get":
            for r in self.orders:
                if r.get("id") == args.get("orderId"):
                    return {"order": json.loads(json.dumps(r))}
            raise E8Error("e8_order_get: order not found")
        if tool == "e8_order_place":
            if self.place_error:
                raise E8Error("e8_order_place: " + self.place_error)
            oid = "ord-%04d" % self.next_id
            self.next_id += 1
            side = str(args.get("side", "")).upper()
            nowi = self.now_iso()
            row = {"id": oid, "clientOrderId": args.get("clientOrderId"), "accountId": args.get("accountId"),
                   "symbol": args.get("symbol"), "side": side, "orderType": "MARKET", "amount": str(args.get("amount")),
                   "executedPrice": "%.2f" % (self.asset["lastPrice"] + (0.5 if side == "BUY" else -0.5)),
                   "status": "FILLED", "createdAt": nowi, "matchedAt": nowi}
            if not self.place_no_order:
                self.orders.append(row)
                self.positions.append({"symbol": args["symbol"], "side": "short" if side == "BUY" else "long", "size": args["amount"]})
                opp = "SELL" if side == "BUY" else "BUY"
                self.orders.append({"id": "o-sl-" + oid, "clientOrderId": "sl-%s-%s:%s" % (ACCOUNT_ID, args["symbol"], oid),
                                    "symbol": args["symbol"], "side": opp, "orderType": "STOP", "amount": str(args["amount"]),
                                    "limitPrice": str(args.get("stopLoss")), "status": "VALIDATED"})
                self.orders.append({"id": "o-tp-" + oid, "clientOrderId": "tp-%s-%s:%s" % (ACCOUNT_ID, args["symbol"], oid),
                                    "symbol": args["symbol"], "side": opp, "orderType": "LIMIT", "amount": str(args["amount"]),
                                    "limitPrice": str(args.get("takeProfit")), "status": "VALIDATED"})
            if self.place_timeout_after:
                raise E8Error("e8_order_place: request timed out")
            return {"order": json.loads(json.dumps(row))}
        if tool == "e8_position_close":
            if self.positions:
                self.positions = []
                px = self.close_price if self.close_price is not None else self.asset["lastPrice"]
                self._close_row(self._entry(), px, self.close_pnl)
                if self.reject_protectives_on_close:
                    for r in self.orders:
                        cid = str(r.get("clientOrderId") or "")
                        if (cid.startswith("sl-") or cid.startswith("tp-")) and r.get("status") == "VALIDATED":
                            r["status"] = "REJECTED"
                            r["statusReason"] = "Position closed manually"
            return {"ok": True}
        if tool == "e8_order_cancel":
            for r in self.orders:
                if r.get("id") == args.get("orderId"):
                    r["status"] = "CANCELLED"
                    return {"ok": True}
            raise E8Error("e8_order_cancel: order not found")
        raise E8Error(tool + ": unexpected call in the fake")


def _bars(box_n, H=1000.0, L=990.0):
    return [{"t": box_start(box_n) + i * BAR, "o": 995.0, "h": H, "l": L, "c": 995.0} for i in range(BOX_BARS)]


def _signal_fixture(b, slot=5, side="BUY"):
    """Prior clean box H=1000 / L=990 + box b with one signal bar at slot (other bars stay inside 993..997)."""
    cur = [{"t": box_start(b) + i * BAR, "o": 995.0, "h": 997.0, "l": 993.0, "c": 995.0} for i in range(BOX_BARS)]
    if side == "BUY":
        cur[slot] = {"t": box_start(b) + slot * BAR, "o": 999.0, "h": 1001.5, "l": 999.0, "c": 1001.0}
    else:
        cur[slot] = {"t": box_start(b) + slot * BAR, "o": 991.0, "h": 991.0, "l": 988.5, "c": 989.0}
    return _bars(b - 1) + cur


def selftest():
    global LOG_TO_FILE, _ARM, _KEY, TRADES_DIR, OUT_DIR, LOG_FILE, STATE_FILE, CSV_FILE, e8_call
    import tempfile
    fails = []
    nok = [0]

    def check(cond, name):
        if cond:
            nok[0] += 1
        else:
            fails.append(name)
            print("FAIL:", name)

    # 1) rule replay on the 6-month data
    if not DATA_FILE.exists():
        print("FAIL: missing " + str(DATA_FILE))
        return 1
    raw = json.loads(DATA_FILE.read_text())
    C = []
    for c in sorted(raw.get("candles") or [], key=lambda r: r.get("t") if "t" in r else r.get("timestamp")):
        if "t" in c:
            C.append({"t": int(c["t"]), "o": float(c["o"]), "h": float(c["h"]), "l": float(c["l"]), "c": float(c["c"])})
        else:
            C.append({"t": int(c["timestamp"]), "o": float(c["open"]), "h": float(c["high"]), "l": float(c["low"]), "c": float(c["close"])})
    def _win_ts(s):
        return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())
    t0, t1 = _win_ts(WIN_START), _win_ts(WIN_END)
    C = [c for c in C if t0 <= c["t"] < t1]
    print("data: %d bars %s..%s (window %s .. %s UTC)" % (len(C), utc_iso(C[0]["t"]), utc_iso(C[-1]["t"]), WIN_START, WIN_END))
    for label, live, exp in (("tested", False, EXPECT_TESTED), ("live", True, EXPECT_LIVE)):
        s = trade_stats(replay(C, live=live))
        print("%s rule: n=%d win=%.1f%% avg=%+.2f net=%+.1f PF=%.2f TP/SL/box=%d/%d/%d train=%s test=%s" % (
            label, s.get("n", 0), s.get("win", 0), s.get("avg", 0), s.get("net", 0), s.get("pf", 0),
            s.get("tp", 0), s.get("sl", 0), s.get("time", 0), s.get("tr"), s.get("te")))
        for k in ("n", "win", "avg", "net", "pf", "tp", "sl", "time", "tr", "te"):
            check(s.get(k) == exp[k], "%s rule %s got %r want %r" % (label, k, s.get(k), exp[k]))
        check(all(v < 0 for v in s.get("months", {}).values()), label + " rule: every month negative")

    # 2) rule + sizing unit checks
    b = 333000
    prev = _bars(b - 1)
    check(reference_levels(prev, b) == (1000.0, 990.0), "reference levels clean box")
    check(reference_levels(prev[:-1], b) is None, "reference levels 17 bars -> None")
    gaps = [c for c in prev if c["t"] != box_start(b - 1) + 5 * BAR]
    check(reference_levels(gaps, b) is None, "reference levels gap -> None")
    check(clean_boxes(prev) == {b - 1: {"H": 1000.0, "L": 990.0}}, "clean_boxes")
    fx = _signal_fixture(b, 3, "BUY")
    d = bar_decision(fx, box_start(b) + 3 * BAR)
    check(bool(d) and d["kind"] == "signal" and d["sig"]["side"] == "BUY" and d["sig"]["sl"] == 921.0
          and d["sig"]["tp"] == 1021.0 and d["sig"]["i"] == 3, "bar_decision BUY signal sl/tp/i")
    check(bar_decision(fx, box_start(b) + 2 * BAR) is None, "bar_decision inside bar -> None")
    d4 = bar_decision(fx, box_start(b) + 4 * BAR)
    check(bool(d4) and d4["kind"] == "skip", "bar_decision later bar after missed signal -> skip")
    fx_s = _signal_fixture(b, 5, "SELL")
    ds = bar_decision(fx_s, box_start(b) + 5 * BAR)
    check(bool(ds) and ds["kind"] == "signal" and ds["sig"]["side"] == "SELL" and ds["sig"]["sl"] == 1069.0
          and ds["sig"]["tp"] == 969.0, "bar_decision SELL signal sl/tp")
    check(bar_decision(_signal_fixture(b, 17, "BUY"), box_start(b) + 17 * BAR) is None, "bar_decision last bar (slot 17) -> None")
    fx_gap = [c for c in _signal_fixture(b, 5, "BUY") if c["t"] != box_start(b) + 2 * BAR]
    check(bar_decision(fx_gap, box_start(b) + 5 * BAR) is None, "bar_decision missing slot before signal -> None")
    check(entry_lots(199408.41) == 0.49, "entry_lots 199408.41 -> 0.49")
    check(entry_lots(50000.0) == 0.12, "entry_lots 50000 -> 0.12")
    check(entry_lots(10000000.0) == 1.0, "entry_lots 10M -> cap 1.00")
    check(entry_lots(1000.0) == 0.0, "entry_lots 1000 -> 0.0")
    cid = client_id(b)
    check(alert_client_id_passes(cid) and cid == "btmm-247utc-" + str(box_start(b)), "client id format + panel regex")
    slots = box_slots(_signal_fixture(b, 5, "BUY"), b)
    check(simulate_slots(slots, 5, 1, 921.0, 1021.0) == ("TIME", 995.0), "simulate TIME at box close")
    slots_tp = dict(slots)
    slots_tp[9] = {"t": box_start(b) + 9 * BAR, "o": 1010.0, "h": 1022.0, "l": 1005.0, "c": 1015.0}
    check(simulate_slots(slots_tp, 5, 1, 921.0, 1021.0) == ("TP", 1021.0), "simulate TP")
    slots_both = dict(slots)
    slots_both[9] = {"t": box_start(b) + 9 * BAR, "o": 1000.0, "h": 1030.0, "l": 920.0, "c": 1000.0}
    check(simulate_slots(slots_both, 5, 1, 921.0, 1021.0) == ("SL", 921.0), "simulate stop before target in same bar")

    # 3) fake-E8 order-flow scenarios
    saved = (TRADES_DIR, OUT_DIR, LOG_FILE, STATE_FILE, CSV_FILE, LOG_TO_FILE, _ARM, _KEY, e8_call)
    tmp = tempfile.TemporaryDirectory()
    try:
        TRADES_DIR = Path(tmp.name) / "trades"
        OUT_DIR = Path(tmp.name) / "out"
        LOG_FILE = OUT_DIR / "nsdq_bot.log"
        LOG_TO_FILE = False
        _ARM = True
        _KEY = "test-key"

        def fresh(arm=True):
            use_mode(arm)
            if STATE_FILE.exists():
                STATE_FILE.unlink()
            if CSV_FILE.exists():
                CSV_FILE.unlink()
            st = default_state()
            st["mode"] = "armed" if arm else "dryrun"
            return st

        def new_fake(now):
            f = FakeE8()
            f.clock = now
            return f

        # A) clean BUY entry
        now = box_start(b) + 6 * BAR + 3
        sig = bar_decision(_signal_fixture(b, 5, "BUY"), box_start(b) + 5 * BAR)["sig"]
        st = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        out = try_enter(st, sig, now)
        check(out == "open", "A try_enter -> open")
        p = fake.placed()
        check(len(p) == 1, "A exactly one place call")
        a = p[0] if p else {}
        check(a.get("accountId") == ACCOUNT_ID and a.get("symbol") == "NSDQ" and a.get("side") == "buy"
              and a.get("type") == "market" and abs(float(a.get("amount") or 0) - 0.49) < 1e-9, "A place args account/side/type/amount 0.49")
        check(a.get("clientOrderId") == client_id(b) and a.get("stopLoss") == 921.0 and a.get("takeProfit") == 1021.0,
              "A place args cid + stopLoss 921 + takeProfit 1021")
        o = st.get("open") or {}
        check(o.get("status") == "open" and o.get("fillPrice") == 1000.5 and o.get("orderId") == "ord-0001", "A state open filled")
        check(b in st["doneBoxes"] and st["tradesToday"] == 1, "A box done + tradesToday 1")
        check(len(fake.positions) == 1 and len([r for r in fake.orders if r.get("status") == "VALIDATED"]) == 2, "A bracket orders attached")
        check(STATE_FILE.exists() and json.loads(STATE_FILE.read_text()).get("open", {}).get("clientOrderId") == client_id(b), "A state saved")

        # B) same box again -> no second place
        n0 = fake.count("e8_order_place")
        out = try_enter(st, sig, now)
        check(out == "skipped" and fake.count("e8_order_place") == n0, "B same box -> skipped, no place")

        # B2) fresh state, E8 already has the client order id -> no place
        st2 = fresh()
        fake2 = new_fake(now)
        fake2.orders = json.loads(json.dumps([r for r in fake.orders if r.get("clientOrderId") == client_id(b)]))
        e8_call = fake2.dispatch
        out = try_enter(st2, sig, now)
        check(out == "skipped" and fake2.count("e8_order_place") == 0 and "already has an order" in (st2.get("lastSkip") or "")
              and not st2.get("disabled") and st2.get("open") is None, "B2 existing cid in E8 -> skipped, no place, not disabled")

        # C) place timeout, order not in E8 -> disabled, no retry
        st = fresh()
        fake3 = new_fake(now)
        fake3.place_error = "timed out"
        fake3.place_no_order = True
        e8_call = fake3.dispatch
        out = try_enter(st, sig, now)
        check(out == "unknown" and fake3.count("e8_order_place") == 1 and st.get("open") is None
              and bool(st.get("disabled")) and "unknown" in st["disabled"]["reason"], "C timeout + not found -> disabled, one place")

        # D) place timeout, order IS in E8 -> adopted, not disabled, no retry
        st = fresh()
        fake4 = new_fake(now)
        fake4.place_timeout_after = True
        e8_call = fake4.dispatch
        out = try_enter(st, sig, now)
        o = st.get("open") or {}
        check(out == "open" and fake4.count("e8_order_place") == 1 and o.get("status") == "open"
              and o.get("orderId") == "ord-0001" and not st.get("disabled"), "D timeout + found -> adopted, no retry")

        # E) place rejected (market closed) -> open cleared, no retry, not disabled
        st = fresh()
        fake5 = new_fake(now)
        fake5.place_error = "market closed"
        e8_call = fake5.dispatch
        out = try_enter(st, sig, now)
        check(out == "rejected" and fake5.count("e8_order_place") == 1 and st.get("open") is None
              and not st.get("disabled") and b in st["doneBoxes"], "E rejected -> open cleared, no retry")

        # F) take profit hit -> booked TP, CSV written, losses reset
        st = fresh()
        fake6 = new_fake(now)
        e8_call = fake6.dispatch
        try_enter(st, sig, now)
        fake6.hit("tp", px=1021.0, pnl=8.75)
        fake6.clock = now + 5
        monitor_open(st, now + 5)
        le = st.get("lastExit") or {}
        check(st.get("open") is None and le.get("result") == "TP" and le.get("pnlUsd") == 8.75, "F TP hit -> closed TP +8.75")
        check(st.get("consecutiveLosses") == 0 and st.get("totalTrades") == 1 and st.get("totalPnlUsd") == 8.75, "F win keeps losses 0, totals")
        lines = CSV_FILE.read_text().strip().splitlines() if CSV_FILE.exists() else []
        check(len(lines) == 2 and ",TP," in lines[1] and client_id(b) in lines[1], "F CSV row written")

        # G) time exit at box close: one close call, protectives auto-rejected, result TIME, loss counted
        st = fresh()
        fake7 = new_fake(now)
        fake7.close_pnl = -1.6
        fake7.close_price = 999.0
        e8_call = fake7.dispatch
        try_enter(st, sig, now)
        t_exit = box_start(b) + BOX + 3
        fake7.clock = t_exit
        monitor_open(st, t_exit)
        le = st.get("lastExit") or {}
        check(fake7.count("e8_position_close") == 1, "G exactly one e8_position_close call")
        check(st.get("open") is None and le.get("result") == "TIME" and le.get("pnlUsd") == -1.6, "G TIME exit booked -1.6")
        check(st.get("consecutiveLosses") == 1 and not st.get("disabled"), "G loss counted, not disabled after 1")
        check(not any(r.get("status") == "VALIDATED" for r in fake7.orders if str(r.get("clientOrderId") or "").startswith(("sl-", "tp-"))),
              "G no protective order left working")

        # G2) protectives still VALIDATED after close -> bot cancels them (one cancel each)
        st = fresh()
        fake8 = new_fake(now)
        fake8.reject_protectives_on_close = False
        fake8.close_pnl = -1.6
        e8_call = fake8.dispatch
        try_enter(st, sig, now)
        fake8.clock = box_start(b) + BOX + 3
        monitor_open(st, box_start(b) + BOX + 3)
        check(fake8.count("e8_order_cancel") == 2 and st.get("open") is None and not st.get("disabled"),
              "G2 leftover protectives cancelled (2), trade closed")

        # H) trip wire: 3 losing trades in a row -> disabled
        st = fresh()
        fake9 = new_fake(now)
        fake9.close_pnl = -1.5
        e8_call = fake9.dispatch
        for k in range(3):
            bx = b + k
            nx = box_start(bx) + 6 * BAR + 3
            txt = utc_iso(nx)
            fake9.clock = nx
            sg = bar_decision(_signal_fixture(bx, 5, "BUY"), box_start(bx) + 5 * BAR)["sig"]
            out = try_enter(st, sg, nx)
            fake9.clock = box_start(bx) + BOX + 3
            monitor_open(st, box_start(bx) + BOX + 3)
            if k < 2:
                check(not st.get("disabled") and st.get("consecutiveLosses") == k + 1, "H loss %d counted, not disabled" % (k + 1))
        check(bool(st.get("disabled")) and "trip wire" in st["disabled"]["reason"] and st.get("open") is None,
              "H 3 losses in a row -> disabled (trip wire)")
        n0 = fake9.count("e8_order_place")
        sg = bar_decision(_signal_fixture(b + 5, 5, "BUY"), box_start(b + 5) + 5 * BAR)["sig"]
        out = try_enter(st, sg, box_start(b + 5) + 6 * BAR + 3)
        check(out == "skipped" and fake9.count("e8_order_place") == n0, "H disabled -> no new order")

        # I) guards: each one blocks the entry and sends no order
        def guard_case(name, tweak, word):
            global e8_call
            s = fresh()
            f = new_fake(now)
            tweak(f)
            e8_call = f.dispatch
            r = try_enter(s, sig, now)
            check(r == "skipped" and f.count("e8_order_place") == 0 and s.get("open") is None
                  and word in (s.get("lastSkip") or "") and not s.get("disabled"), "I guard: " + name)

        def _t12(f):
            pass
        st12 = fresh()
        st12["tradesToday"] = MAX_TRADES_PER_DAY
        f12 = new_fake(now)
        e8_call = f12.dispatch
        r12 = try_enter(st12, sig, now)
        check(r12 == "skipped" and f12.count("e8_order_place") == 0 and "max 12" in (st12.get("lastSkip") or ""), "I guard: 12 trades today")
        guard_case("daily room 1.5 pp", lambda f: f.limits["room"].update({"dailyPct": 1.5}), "daily room")
        guard_case("total room 2.5 pp", lambda f: f.limits["room"].update({"totalPct": 2.5}), "total room")
        guard_case("breached", lambda f: f.limits["breached"].update({"daily": True}), "breached")
        guard_case("status not ACTIVE", lambda f: f.limits.update({"status": "SUSPENDED"}), "not ACTIVE")
        guard_case("market closed", lambda f: f.asset.update({"isMarketOpen": False}), "market closed")
        guard_case("daily loss -1.05%", lambda f: f.limits.update({"equity": 197900.0, "dailyStartBalance": 200000.0}), "custom daily loss")
        guard_case("NSDQ position open", lambda f: f.positions.append({"symbol": "NSDQ", "side": "short", "size": 1.0}), "NSDQ position already open")
        guard_case("NSDQ working order open", lambda f: f.orders.append({"id": "x1", "clientOrderId": "btmm-old-12345678", "symbol": "NSDQ", "status": "PENDING", "side": "BUY", "amount": "0.1"}), "NSDQ working order already open")
        guard_case("limits call fails", lambda f: f.fail.add("e8_account_limits"), "limits check failed")

        # J) flat scan: orphan NSDQ position / order -> disable; clean -> ok
        st = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        check(flat_scan(st, now) is True and not st.get("disabled"), "J flat scan clean -> ok")
        fake.positions.append({"symbol": "NSDQ", "side": "long", "size": 0.1})
        check(flat_scan(st, now) is False and "orphan NSDQ position" in (st.get("disabled") or {}).get("reason", ""), "J orphan position -> disabled")
        st = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.orders.append({"id": "x2", "clientOrderId": "btmm-other-12345678", "symbol": "NSDQ", "status": "VALIDATED", "side": "SELL", "amount": "0.1"})
        check(flat_scan(st, now) is False and "orphan NSDQ working order" in (st.get("disabled") or {}).get("reason", ""), "J orphan working order -> disabled")

        # K) startup reconcile: placing order without id, not in E8 -> cleared; lookup fails -> disabled
        st = fresh()
        st["open"] = {"box": b, "side": "BUY", "clientOrderId": client_id(b), "lots": 0.49, "signalClose": 1001.0,
                      "sl": 921.0, "tp": 1021.0, "i": 5, "signalT": box_start(b) + 5 * BAR, "placedAt": int(now),
                      "status": "placing", "orderId": "", "fillPrice": None}
        fake = new_fake(now)
        e8_call = fake.dispatch
        startup_reconcile(st, now)
        check(st.get("open") is None and not st.get("disabled") and fake.count("e8_order_place") == 0, "K placing not found -> cleared, no place")
        st = fresh()
        st["open"] = {"box": b, "side": "BUY", "clientOrderId": client_id(b), "lots": 0.49, "signalClose": 1001.0,
                      "sl": 921.0, "tp": 1021.0, "i": 5, "signalT": box_start(b) + 5 * BAR, "placedAt": int(now),
                      "status": "placing", "orderId": "", "fillPrice": None}
        fake = new_fake(now)
        fake.fail.add("e8_orders_list")
        e8_call = fake.dispatch
        startup_reconcile(st, now)
        check(bool(st.get("disabled")) and fake.count("e8_order_place") == 0, "K placing lookup fails -> disabled, no place")

        # L) dry run: no E8 writes, simulated fill / TP / TIME, _dryrun files
        st = fresh(arm=False)
        use_mode(False)
        fake = new_fake(now)
        e8_call = fake.dispatch
        dg = dry_gate(st, now)
        check(dg.get("ok") and dg.get("lots") == 0.49, "L dry gate ok, lots 0.49")
        real_arm = _ARM
        _ARM = False
        try:
            out = try_enter(st, sig, now)
            check(out == "dry" and fake.count("e8_order_place") == 0 and st.get("open", {}).get("status") == "dry_open", "L dry enter, no place")
            fake.candles = _signal_fixture(b, 5, "BUY")
            t_sl = box_start(b) + BOX + 3
            monitor_open(st, t_sl)
            le = st.get("lastExit") or {}
            check(st.get("open") is None and le.get("result") == "TIME" and le.get("netPts") == -8.0 and le.get("pnlUsd") == -19.6, "L dry TIME: net -8.0 pts, pnl -19.6 USD")
            check("_dryrun_trades.csv" in str(CSV_FILE) and CSV_FILE.exists() and fake.count("e8_order_place") == 0, "L dry CSV file, no E8 writes")
        finally:
            _ARM = real_arm
    finally:
        TRADES_DIR, OUT_DIR, LOG_FILE, STATE_FILE, CSV_FILE, LOG_TO_FILE, _ARM, _KEY, e8_call = saved
        tmp.cleanup()

    print("selftest: %d checks passed, %d failed" % (nok[0], len(fails)))
    if fails:
        for f in fails:
            print("  FAILED: " + f)
        return 1
    print("SELFTEST PASS")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="NSDQ 5m demo bot (E8 SIM demo only), strategy 247utc.")
    ap.add_argument("--strategy", default=STRATEGY, help="strategy name (only 247utc)")
    ap.add_argument("--arm", action="store_true", help="send orders to the E8 SIM demo account (default: dry run)")
    ap.add_argument("--check", action="store_true", help="read-only E8 link + account check")
    ap.add_argument("--selftest", action="store_true", help="offline rule + fake-E8 order-flow tests")
    ap.add_argument("--status", action="store_true", help="print the bot state files")
    ap.add_argument("--reset-trip", action="store_true", help="clear disabled + consecutive losses")
    ap.add_argument("--canary", action="store_true", help="one 0.01-lot test order, closes at once (needs --arm)")
    a = ap.parse_args(argv)
    if a.strategy != STRATEGY:
        print("unknown strategy: " + a.strategy + " (only " + STRATEGY + " exists)")
        return 2
    if a.selftest:
        return selftest()
    if a.check:
        return cmd_check()
    if a.status:
        return cmd_status()
    if a.reset_trip:
        return cmd_reset_trip()
    if a.canary:
        return cmd_canary(a.arm)
    return run_loop(a.arm)


if __name__ == "__main__":
    sys.exit(main())
