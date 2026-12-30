#!/usr/bin/env python3
"""Asia range TYP demo bot (E8 SIM demo only), built 2026-12-28: strategy asiatyp.

The 2026-12-28 ask: scrap the 247utc NSDQ bot (its 6-month test lost money) and
build a bot on the step-2 Asia report section (the Asia range box) that
captures the TYP1 / TYP2 / TYP3 setups of the @BTMMHACK pattern archive.

Rule asiatyp (research + E8 SIM demo only, not financial advice):
- Asia box = High / Low of the UTC day 00:00-07:00 (same box as the step-2
  Asia report; at least 68 of the 84 five-minute bars, 80 %). Mid = 50 %.
  Its size is R = H - L. All trades are SHORT (the archive is sell-side).
- Watch window: closed 5-minute bars of the same UTC day, Monday-Friday, from
  07:00 UTC to 20:00 UTC. One trade per symbol per UTC day (first signal wins).
  Entry = close of the trigger bar (market order). Stop and target are attached
  to the entry order. Time exit = 4 hours (48 bars) after entry, at the latest
  at 20:00 UTC, via e8_position_close.
- TYP1 (single sweep): a 5m bar trades at or above the Asia high H, then a
  later 5m bar closes at or below H (and above L) within 8 bars (40 min).
  Stop = highest high of the sweep + 10 % of R. Target = Asia low L.
- TYP2 (cluster): two or more 5m bars touch or exceed H within 12 bars of the
  first touch, then a 5m bar closes at or below H (and above L). Same stop
  (highest high of the cluster + 10 % of R) and target (L).
- TYP3 (M bounce): price trades from the high zone (within 10 % of R below H)
  down to the low zone (within 10 % of R above L), bounces to the mid M or
  above (a bar high at or above H cancels it), then a 5m bar closes below L.
  Stop = highest high of the bounce + 10 % of R. Target = L - 50 % of R.
- A close at or below L before the TYP1/TYP2 entry ends their scan for the day
  (no late entry). Stale signal bars (older than 30 s) are skipped.

6-month test 2026-06-22..2026-12-22 (DOW, NSDQ, SP, BTCUSD, XAUUSD; 1m E8
candles walked minute by minute, spread cost: DOW 3, NSDQ 1.3, SP 1, BTCUSD
20, XAUUSD 0.5 pts):
- All types: 401 trades, 34.9 % win, +0.062 R/trade, +24.7 R, PF 1.10,
  TP/SL/time 61/241/99; train (to 2026-10-01) 223 trades, -0.032 R/trade,
  PF 0.95; test 178 trades, +0.179 R/trade, PF 1.31; 4 of 7 months positive.
- TYP1: 235 trades, +0.091 R/trade, PF 1.13. TYP2: 153 trades, +0.034 R/trade,
  PF 1.06. TYP3: 13 trades, -0.134 R/trade, PF 0.57.
- Per symbol: DOW +0.034, NSDQ +0.195, SP -0.079, BTCUSD +0.188, XAUUSD +0.008.
- Cost x2: +0.025 R/trade, PF 1.04; cost x3: -0.008 R/trade, PF 0.99.
- Full data 2026-05-18..2026-12-28: 484 trades, +0.104 R/trade, PF 1.17.
- 5m-bar replay (used by --selftest on data/asia_5m_6m.json): 401 trades,
  34.2 % win, +0.047 R/trade, PF 1.08.
IT IS A THIN EDGE, and TYP3 lost money on the test. Research only.

Account: E8 SIM demo SIM-MXVC10Y1F1FC (UUID hard-coded). No other account.
Safety: 0.10 % of balance risk per trade (caps 0.25 % / $500 / 1.00 lot),
max 5 trades per UTC day (one per symbol), no entry when the symbol already
has a position or working order (the account's two open BTCUSD positions are
left alone, so BTCUSD is skipped while they are open), daily room < 2.0 pp,
total room < 3.0 pp, custom daily loss <= -1.0 %, market closed, account not
ACTIVE / breached; trip wire: 3 losing trades in a row disables the bot
(manual --reset-trip); one E8 write per action, never retried; --arm is
required for demo orders; a time-exit close runs only when the symbol has
exactly one position and it is the bot's short (otherwise the bot disables and
asks for a manual close). Point values per 1.00 lot (E8 contract sizes): DOW 5,
NSDQ 5, SP 20, BTCUSD 1, XAUUSD 100 USD per 1 price unit.

Usage:
  python3 asia_typ_demo_bot.py --selftest        offline rule + fake-E8 tests
  python3 asia_typ_demo_bot.py --check           read-only E8 link + account
  python3 asia_typ_demo_bot.py                   dry run (no orders)
  python3 asia_typ_demo_bot.py --arm             SIM demo orders
  python3 asia_typ_demo_bot.py --status          state files
  python3 asia_typ_demo_bot.py --reset-trip      clear disabled + losses
  python3 asia_typ_demo_bot.py --canary --arm    one 0.01-lot test trade
Design: docs/superpowers/specs/2026-12-28-asia-typ-bot-design.md
"""
import argparse
import csv
import fcntl
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

MCP = "https://trade.e8markets.com/api/mcp"
ACCOUNT_ID = "2c8a3632-0d75-4c71-a952-797a3054561d"
ACCOUNT_NUMBER = "SIM-MXVC10Y1F1FC"
STRATEGY = "asiatyp"
WATCH_SYMBOLS = ("DOW", "NSDQ", "SP", "BTCUSD", "XAUUSD")
# USD per 1.00 price unit per 1.00 lot (E8 contract sizes: DOW/NAS100 5, SP500 20,
# BTCUSD 1, XAUUSD 100). NSDQ also matched the old 247utc bot canary.
USD_PER_PT_LOT = {"DOW": 5.0, "NSDQ": 5.0, "SP": 20.0, "BTCUSD": 1.0, "XAUUSD": 100.0}
TYPES = ("TYP1", "TYP2", "TYP3")
SPREAD_EST = {"DOW": 3.0, "NSDQ": 1.3, "SP": 1.0, "BTCUSD": 20.0, "XAUUSD": 0.5}  # dry-run cost

BAR = 300
DAY = 86400
ASIA_END_SEC = 7 * 3600       # Asia range = 00:00-07:00 UTC
WATCH_END_SEC = 20 * 3600     # last watch time (20:00 UTC)
ASIA_MIN_BARS = 68            # 80 % of the 84 five-minute bars of the box
QUICK_BARS = 8                # TYP1: return inside within 8 bars (40 min)
CLUSTER_WINDOW = 12           # TYP2: touches of H within 12 bars
BUFFER_FRAC = 0.10            # stop buffer = 10 % of the box range
TYP3_FALL_FRAC = 0.10         # TYP3: high zone / low zone = 10 % of the range
TYP3_BUFFER_FRAC = 0.10
TYP3_EXT_FRAC = 0.50          # TYP3 target = L - 50 % of the range
HOLD_BARS = 48                # time exit = 48 bars (4 hours) after entry
EPS = 1e-9

DEFAULT_RISK_PCT = 0.10
MAX_RISK_PCT = 0.25
MAX_RISK_USD = 500.0
MAX_LOTS = 1.00
LOT_STEP = 0.01
MAX_TRADES_PER_DAY = 5
MAX_CONSECUTIVE_LOSSES = 3
DAILY_LOSS_CAP_PCT = 1.0
MIN_DAILY_ROOM_PP = 2.0
MIN_TOTAL_ROOM_PP = 3.0

HTTP_TIMEOUT_SEC = 40
WAIT_MARGIN_SEC = 3.0     # wake this long after a 5m close
ENTRY_GRACE_SEC = 30.0    # a signal bar older than this is skipped (stale)
IN_TRADE_POLL_SEC = 15.0
DISABLED_SLEEP_SEC = 5.0
EXIT_GRACE_SEC = 2.0      # wait this long after the time-exit time before the close call
CLOSED_RESULT_WAIT_SEC = 60.0
EXIT_CONFIRM_WAIT_SEC = 30.0

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_FILE = ROOT / "data" / "asia_5m_6m.json"
TRADES_DIR = ROOT / "trades"
OUT_DIR = ROOT / "out"
LOG_FILE = OUT_DIR / "asia_bot.log"
STATE_FILE = TRADES_DIR / "asia_bot_dryrun_state.json"
CSV_FILE = TRADES_DIR / "asia_bot_dryrun_trades.csv"
CSV_HEADER = ["closed_at_utc", "mode", "strategy", "type", "sym", "day_utc", "signal_bar_utc", "lots",
              "signal_close", "fill_price", "sl", "tp", "exit_price", "result", "pnl_usd", "r_mult",
              "risk_usd", "client_order_id", "order_id", "opened_at_utc"]

_ARM = False
_KEY = ""
LOG_TO_FILE = True

# 5m-bar replay of the rule on data/asia_5m_6m.json (window 2026-06-22..2026-12-22).
EXPECT_5M = {
    "all": {"n": 401, "win": 34.2, "avg": 0.047, "sum": 18.9, "pf": 1.08, "tp": 61, "sl": 241, "time": 99},
    "TYP1": {"n": 235, "win": 28.5, "avg": 0.066, "pf": 1.10},
    "TYP2": {"n": 153, "win": 41.2, "avg": 0.032, "pf": 1.06},
    "TYP3": {"n": 13, "win": 53.8, "avg": -0.127, "pf": 0.58},
    "symbols": {"DOW": (99, 0.034, 1.05), "NSDQ": (76, 0.187, 1.33), "SP": (92, -0.078, 0.89),
                "BTCUSD": (71, 0.122, 1.22), "XAUUSD": (63, -0.003, 0.99)},
}
WIN_START = "2026-06-22 00:00"
WIN_END = "2026-12-22 00:00"


# ---------- small helpers ----------

def utc_iso(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def utc_date(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%d")


def iso_to_ts(s):
    if not s:
        return None
    t = str(s).strip().replace("Z", "+00:00")
    try:
        d = datetime.fromisoformat(t)
    except Exception:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return int(d.timestamp())


def day_start_of(ts):
    return int(ts) // DAY * DAY


def num(v):
    if v is None or isinstance(v, bool):
        return None
    try:
        x = float(v)
    except Exception:
        return None
    return x if math.isfinite(x) else None


def first_num(d, keys):
    if not isinstance(d, dict):
        return None
    for k in keys:
        x = num(d.get(k))
        if x is not None:
            return x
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
    STATE_FILE = TRADES_DIR / ("asia_bot" + suffix + "_state.json")
    CSV_FILE = TRADES_DIR / ("asia_bot" + suffix + "_trades.csv")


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
    if not re.match(r"^btmm-[a-z0-9-]{8,40}$", cid or ""):
        return False
    for p in ("liq-", "tourn-", "tilt-", "dp-", "auto-close-", "tp-", "sl-"):
        if cid.lower().startswith("btmm-" + p):
            return False
    return True


def client_id(sym, day_start):
    return "btmm-asia-" + str(sym).lower() + "-" + str(int(day_start))


# ---------- state, lock, CSV ----------

def default_state():
    return {"v": 1, "strategy": STRATEGY, "mode": "dryrun", "startedAt": 0, "updatedAt": 0,
            "day": "", "tradesToday": 0, "lastBarT": 0, "done": {}, "open": {},
            "consecutiveLosses": 0, "disabled": None, "lastSkip": "", "lastExit": None,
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
    if not isinstance(st.get("done"), dict):
        st["done"] = {}
    if not isinstance(st.get("open"), dict):
        st["open"] = {}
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
    f = open(TRADES_DIR / "asia_bot.lock", "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    f.write(str(os.getpid()))
    f.flush()
    return f


def roll_day(st, now):
    d = utc_date(now)
    if st.get("day") != d:
        st["day"] = d
        st["tradesToday"] = 0
        st["done"] = {}
        if st.get("open") and not _ARM:
            st["open"] = {}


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
            utc_iso(now), mode, STRATEGY, o.get("type") or "", o["sym"], utc_date(o["dayStart"]),
            utc_iso(o["barT"]), "%.2f" % o["lots"], "%.2f" % o["signalClose"],
            ("%.2f" % o["fillPrice"]) if o.get("fillPrice") is not None else "",
            "%.2f" % o["sl"], "%.2f" % o["tp"],
            ("%.2f" % info["exitPrice"]) if info.get("exitPrice") is not None else "",
            info["result"], "%.2f" % info["pnlUsd"], "%.2f" % info.get("rMult", 0.0),
            "%.2f" % info.get("riskUsd", 0.0), o["clientOrderId"], o.get("orderId") or "",
            utc_iso(o.get("placedAt") or now),
        ])


# ---------- rule asiatyp (shared by the live loop, replay and --selftest) ----------

def asia_box(candles, day_start):
    """Asia box of one UTC day: {'H','L','mid','range','n'} or None (needs >= 68 bars of 00:00-07:00)."""
    bars = [c for c in candles if day_start <= c["t"] < day_start + ASIA_END_SEC]
    if len(bars) < ASIA_MIN_BARS:
        return None
    H = max(c["h"] for c in bars)
    L = min(c["l"] for c in bars)
    if not (H > L):
        return None
    rng = H - L
    return {"H": H, "L": L, "mid": (H + L) / 2.0, "range": rng, "n": len(bars),
            "thr": max(0.25, round(0.25 * rng, 1))}


def _sig(kind, c, day_start, hi, sl, tp, box, bars):
    return {"type": kind, "barT": int(c["t"]), "signalT": int(c["t"]) + BAR, "entry": float(c["c"]),
            "sl": round(float(sl), 2), "tp": round(float(tp), 2), "box": box, "sweepHigh": float(hi),
            "bars": int(bars), "dayStart": int(day_start)}


def day_scan(candles, day_start, now=None):
    """Scan one UTC day for the first TYP1 / TYP2 / TYP3 short signal.
    candles = closed 5m bars of the day. Returns None (no Asia box) or
    {'signal': sig or None, 'done': bool} ('done' True = no more signals today)."""
    box = asia_box(candles, day_start)
    if box is None:
        return None
    H, L, mid, rng = box["H"], box["L"], box["mid"], box["range"]
    post = [c for c in candles if day_start + ASIA_END_SEC <= c["t"] < day_start + WATCH_END_SEC
            and (now is None or c["t"] + BAR <= now)]
    post.sort(key=lambda c: c["t"])
    hf = 0            # 0 idle, 1 armed at H, 2 dead (no TYP1/TYP2 today)
    i1 = None
    hi = None
    touches = 0
    t3 = 0            # 0 seek high zone, 1 seek low zone, 2 seek bounce, 3 bounced, 4 dead
    bhi = None
    for i, c in enumerate(post):
        t, h, l, cl = c["t"], c["h"], c["l"], c["c"]
        # TYP1 / TYP2: sweep or cluster at H, then a close back at/below H (above L)
        if hf in (0, 1):
            touch = h >= H - EPS
            if hf == 0:
                if touch:
                    hf = 1
                    i1 = i
                    hi = h
                    touches = 1
            else:
                if h > hi:
                    hi = h
                if touch:
                    touches += 1
            if hf == 1 and cl <= H + EPS:
                if cl <= L + EPS:
                    hf = 2
                elif touches == 1:
                    if i - i1 <= QUICK_BARS:
                        sl = hi + BUFFER_FRAC * rng
                        sig = _sig("TYP1", c, day_start, hi, sl, L, box, i - i1)
                        if sig["sl"] <= sig["entry"] or sig["tp"] >= sig["entry"]:
                            return {"signal": None, "done": True}
                        return {"signal": sig, "done": True}
                    hf = 2
                else:
                    if i - i1 <= CLUSTER_WINDOW:
                        sl = hi + BUFFER_FRAC * rng
                        sig = _sig("TYP2", c, day_start, hi, sl, L, box, i - i1)
                        if sig["sl"] <= sig["entry"] or sig["tp"] >= sig["entry"]:
                            return {"signal": None, "done": True}
                        return {"signal": sig, "done": True}
                    hf = 2
        # TYP3: fall from the high zone to the low zone, M bounce at the mid, break of L
        if t3 == 0:
            if h >= H - TYP3_FALL_FRAC * rng:
                t3 = 1
        if t3 == 1:
            if l <= L + TYP3_FALL_FRAC * rng:
                t3 = 2
                continue
        if t3 == 2:
            if h >= mid:
                t3 = 3
                bhi = h
                continue
        if t3 == 3:
            if h > bhi:
                bhi = h
            if h >= H:
                t3 = 4
            elif cl < L - EPS:
                sl = bhi + TYP3_BUFFER_FRAC * rng
                tp = L - TYP3_EXT_FRAC * rng
                sig = _sig("TYP3", c, day_start, bhi, sl, tp, box, 0)
                if sig["sl"] <= sig["entry"] or sig["tp"] >= sig["entry"]:
                    return {"signal": None, "done": True}
                return {"signal": sig, "done": True}
    return {"signal": None, "done": bool(hf == 2 and t3 == 4)}


def replay(candles, sym, start_ts, end_ts, spread):
    """Conservative 5m replay of rule asiatyp on closed 5m candles of one symbol
    (entry = signal close, SL first if a bar touches both stop and target, time
    exit at the close of the 48th bar or at 20:00 UTC). Spread cost is taken
    once from the entry price. Returns the trade list."""
    byday = {}
    for c in candles:
        byday.setdefault(day_start_of(c["t"]), []).append(c)
    trades = []
    for ds in sorted(byday):
        if ds < start_ts or ds >= end_ts:
            continue
        if datetime.fromtimestamp(ds, timezone.utc).weekday() >= 5:
            continue
        bars = sorted(byday[ds], key=lambda c: c["t"])
        r = day_scan(bars, ds, None)
        if not r or not r.get("signal"):
            continue
        sig = r["signal"]
        entry, sl, tp = sig["entry"], sig["sl"], sig["tp"]
        t_entry = sig["signalT"]
        t_end = min(ds + WATCH_END_SEC, t_entry + HOLD_BARS * BAR)
        if t_end <= t_entry or sl <= entry or tp >= entry:
            continue
        e = entry - spread / 2.0
        res = "time"
        px = None
        for c in bars:
            if c["t"] < t_entry:
                continue
            if c["t"] >= t_end:
                break
            if c["h"] >= sl:
                res, px = "sl", sl
                break
            if c["l"] <= tp:
                res, px = "tp", tp
                break
            if c["t"] + BAR >= t_end:
                res, px = "time", c["c"]
                break
        if px is None:
            have = [c for c in bars if t_entry <= c["t"] < t_end]
            if not have:
                continue
            px = have[-1]["c"]
        trades.append({"sym": sym, "ds": ds, "type": sig["type"], "res": res, "R": (e - px) / (sl - e),
                       "t": sig["barT"], "entry": entry, "sl": sl, "tp": tp})
    return trades


def replay_stats(trades):
    out = {"n": len(trades)}
    if not trades:
        return out
    rs = [t["R"] for t in trades]
    gp = sum(r for r in rs if r > 0)
    gl = -sum(r for r in rs if r < 0)
    out.update({
        "win": round(100.0 * sum(1 for r in rs if r > 0) / len(rs), 1),
        "avg": round(sum(rs) / len(rs), 3),
        "sum": round(sum(rs), 1),
        "pf": round(gp / gl, 2) if gl > 0 else 0.0,
        "tp": sum(1 for t in trades if t["res"] == "tp"),
        "sl": sum(1 for t in trades if t["res"] == "sl"),
        "time": sum(1 for t in trades if t["res"] == "time"),
    })
    return out


# ---------- sizing, parsers, gates ----------

def entry_lots(balance, stop_dist, sym):
    """0.10% of balance risk per trade, hard caps 0.25% / $500 / 1.00 lot, floor to 0.01 lots.
    stop_dist = stop - entry in price units; sym sets USD per price unit per lot."""
    upl = USD_PER_PT_LOT.get(sym)
    if balance is None or balance <= 0 or upl is None or stop_dist is None or stop_dist <= 0:
        return 0.0
    risk_usd = min(balance * DEFAULT_RISK_PCT / 100.0, balance * MAX_RISK_PCT / 100.0, MAX_RISK_USD)
    raw = risk_usd / (stop_dist * upl)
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


def _pos_side(r):
    return upper(r.get("side") or r.get("direction") or "")


def _pos_size(r):
    x = num(r.get("size"))
    if x is None:
        x = num(r.get("amount"))
    if x is None:
        x = num(r.get("volume"))
    return x


def all_positions():
    p = e8_call("e8_positions_list", {"accountId": ACCOUNT_ID}, timeout=20)
    return list_positions(p)


def working_orders_sym(sym):
    out = []
    for status in ("PENDING", "VALIDATED"):
        p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": sym, "status": status,
                                       "page": 1, "pageSize": 50}, timeout=20)
        for r in list_orders(p):
            if upper(r.get("status")) in ("PENDING", "VALIDATED") and _sym(r) in (sym, ""):
                out.append(r)
    return out


def ours_positions(o, pos_sym):
    """Positions of one symbol that match our trade (short side + the same size)."""
    out = []
    for p in pos_sym:
        if _pos_side(p) not in ("SHORT", "SELL"):
            continue
        sz = _pos_size(p)
        if sz is not None and abs(sz - o["lots"]) <= 0.005:
            out.append(p)
    return out


def entry_gate(st, sym, sig, now):
    """All entry guards (armed). Returns {'ok': True, 'lots': n} or {'ok': False, 'reason': s}."""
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
        asset = parse_asset(e8_call("e8_trade_asset_get", {"symbol": sym}, timeout=15))
    except E8Error as e:
        return {"ok": False, "reason": "market check failed: " + clean_e8_msg(str(e))}
    if not asset["marketOpen"]:
        return {"ok": False, "reason": "market closed" + (": " + str(asset["nextOpenLabel"]) if asset["nextOpenLabel"] else "")}
    try:
        pos = [p for p in all_positions() if _sym(p) == sym]
        if pos:
            return {"ok": False, "reason": "%s position already open (%d)" % (sym, len(pos))}
        wo = working_orders_sym(sym)
        if wo:
            return {"ok": False, "reason": "%s working order already open (%d)" % (sym, len(wo))}
    except E8Error as e:
        return {"ok": False, "reason": "position check failed: " + clean_e8_msg(str(e))}
    stop_dist = float(sig["sl"]) - float(sig["entry"])
    lots = entry_lots(lim["balance"], stop_dist, sym)
    if lots < 0.01:
        return {"ok": False, "reason": "risk too small for 0.01 lots (balance %s, stop %.2f)" % (lim["balance"], stop_dist)}
    return {"ok": True, "lots": lots, "riskUsd": round(stop_dist * lots * USD_PER_PT_LOT[sym], 2)}


def dry_gate(st, sym, sig, now):
    if st.get("tradesToday", 0) >= MAX_TRADES_PER_DAY:
        return {"ok": False, "reason": "max " + str(MAX_TRADES_PER_DAY) + " trades today reached"}
    try:
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}, timeout=20))
        bal = lim["balance"] if lim["balance"] is not None else 200000.0
    except E8Error:
        bal = 200000.0
    stop_dist = float(sig["sl"]) - float(sig["entry"])
    lots = entry_lots(bal, stop_dist, sym)
    if lots < 0.01:
        return {"ok": False, "reason": "risk too small for 0.01 lots"}
    return {"ok": True, "lots": lots, "riskUsd": round(stop_dist * lots * USD_PER_PT_LOT[sym], 2)}


def fetch_closed_candles(sym, day_start, now):
    """Closed 5m candles of one symbol for the UTC day, oldest first (the forming bar is dropped)."""
    p = e8_call("e8_trade_history", {"symbol": sym, "resolution": "5",
                                      "from": int(day_start), "to": int(now)}, timeout=25)
    out = {}
    for c in (p.get("candles") if isinstance(p, dict) else None) or []:
        try:
            t = int(c["timestamp"])
            o = float(c["open"])
            h = float(c["high"])
            l = float(c["low"])
            cl = float(c["close"])
        except Exception:
            continue
        if t % BAR != 0:
            continue
        if t + BAR > now or t < day_start or t >= day_start + DAY:
            continue
        if not all(math.isfinite(x) for x in (o, h, l, cl)):
            continue
        out[t] = {"t": t, "o": o, "h": h, "l": l, "c": cl}
    return [out[k] for k in sorted(out)]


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


def lookup_cid(sym, cid):
    """Read-only lookup by clientOrderId (recent orders + FILLED page 1) of one symbol.
    Returns (row or None, err or None); err is set only when every call failed."""
    err = None
    seen = False
    for args in ({"accountId": ACCOUNT_ID, "symbol": sym, "page": 1, "pageSize": 50},
                 {"accountId": ACCOUNT_ID, "symbol": sym, "status": "FILLED", "page": 1, "pageSize": 50}):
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
    """Apply one order row to an open trade. Returns open | rejected | placing."""
    stt = ordr.get("status") or ""
    if ordr.get("id"):
        o["orderId"] = ordr["id"]
    if stt == "FILLED":
        o["status"] = "open"
        o["fillPrice"] = ordr["fillPrice"] if ordr.get("fillPrice") is not None else o["signalClose"]
        log("bot entry filled: %s %s %.2f lot(s) %s @ %.2f (signal %.2f) SL %.2f TP %.2f order %s client %s" % (
            o["type"], o["sym"], o["lots"], "SELL", o["fillPrice"], o["signalClose"], o["sl"], o["tp"],
            o["orderId"][:8], o["clientOrderId"]))
        return "open"
    if stt in ("REJECTED", "CANCELLED", "EXPIRED"):
        log("bot entry rejected by E8 (%s): %s" % (o["sym"], ordr.get("msg") or stt))
        return "rejected"
    log("bot entry sent: %s %s order %s status %s (waiting for fill) client %s" % (
        o["type"], o["sym"], (o.get("orderId") or "?")[:8], stt or "?", o["clientOrderId"]))
    return "placing"


def try_enter(st, sym, sig, now):
    """Rule signal -> gates -> one market SHORT with SL / TP attached (no retry, ever)."""
    ds = int(sig.get("dayStart") or day_start_of(sig["barT"]))
    if st.get("done", {}).get(sym) == ds:
        return "skipped"
    st.setdefault("done", {})[sym] = ds
    t_entry = int(sig["signalT"])
    t_end = min(ds + WATCH_END_SEC, t_entry + HOLD_BARS * BAR)
    if t_end <= t_entry:
        st["lastSkip"] = sym + ": no time left for the trade today"
        save_state(st)
        return "skipped"
    if sym in (st.get("open") or {}):
        st["lastSkip"] = sym + ": trade already open"
        save_state(st)
        return "skipped"
    gate = entry_gate(st, sym, sig, now) if _ARM else dry_gate(st, sym, sig, now)
    if not gate.get("ok"):
        st["lastSkip"] = str(gate.get("reason"))[:200]
        save_state(st)
        log("skip %s %s @ %.2f: %s" % (sym, sig["type"], sig["entry"], st["lastSkip"]))
        return "skipped"
    lots = gate["lots"]
    cid = client_id(sym, ds)
    o = {"sym": sym, "side": "SELL", "type": sig["type"], "dayStart": ds, "clientOrderId": cid, "lots": lots,
         "signalClose": float(sig["entry"]), "sl": float(sig["sl"]), "tp": float(sig["tp"]),
         "box": {k: sig["box"][k] for k in ("H", "L", "mid", "range")}, "sweepHigh": sig.get("sweepHigh"),
         "bars": sig.get("bars"), "barT": int(sig["barT"]), "signalT": t_entry, "timeExitT": t_end,
         "riskUsd": gate.get("riskUsd"), "placedAt": int(now), "status": "placing", "orderId": "",
         "fillPrice": None, "closeSent": False, "closedSeenAt": 0, "exitSentAt": 0}
    if not _ARM:
        o["status"] = "dry_open"
        st["tradesToday"] = int(st.get("tradesToday") or 0) + 1
        st.setdefault("open", {})[sym] = o
        save_state(st)
        log("bot DRY entry: %s %s %.2f lot(s) @ %.2f SL %.2f TP %.2f box H %.2f L %.2f client %s" % (
            sig["type"], sym, lots, o["signalClose"], o["sl"], o["tp"], o["box"]["H"], o["box"]["L"], cid))
        return "dry"
    row0, err0 = lookup_cid(sym, cid)
    if err0:
        st["lastSkip"] = "order history check failed: " + err0
        save_state(st)
        log("skip %s %s: order history check failed: %s" % (sym, sig["type"], err0))
        return "skipped"
    if row0 is not None:
        st["lastSkip"] = "E8 already has an order with client " + cid
        save_state(st)
        log("skip %s: E8 already has an order with client %s (status %s); check E8" % (
            sym, cid, upper(row0.get("status"))))
        return "skipped"
    st["tradesToday"] = int(st.get("tradesToday") or 0) + 1
    st.setdefault("open", {})[sym] = o
    save_state(st)  # save BEFORE the E8 write
    log("bot entry: %s %s %.2f lot(s) SELL @ signal close %.2f SL %.2f TP %.2f (box H %.2f L %.2f, sweep high %.2f) client %s -> placing" % (
        sig["type"], sym, lots, o["signalClose"], o["sl"], o["tp"], o["box"]["H"], o["box"]["L"],
        float(sig.get("sweepHigh") or 0.0), cid))
    args = {"accountId": ACCOUNT_ID, "symbol": sym, "side": "sell", "type": "market",
            "amount": lots, "clientOrderId": cid, "stopLoss": o["sl"], "takeProfit": o["tp"]}
    try:
        res = e8_call("e8_order_place", args, timeout=45)
    except E8Error as e:
        msg = str(e)
        if classify_error(clean_e8_msg(msg)) == "rejected":
            st["open"].pop(sym, None)
            save_state(st)
            log("bot entry rejected (%s): %s" % (sym, clean_e8_msg(msg)))
            return "rejected"
        row2, err2 = lookup_cid(sym, cid)
        if row2 is not None:
            out = apply_order_result(o, ordr_from_row(row2), now)
            if out == "rejected":
                st["open"].pop(sym, None)
            save_state(st)
            return out
        if err2:
            disable(st, "order status unknown after place (%s); lookup failed: %s" % (sym, err2), now)
            return "unknown"
        st["open"].pop(sym, None)
        save_state(st)
        disable(st, "order status unknown after place (%s, client %s not found in E8); check E8" % (sym, cid), now)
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
            st["open"].pop(sym, None)
        save_state(st)
        return out
    row2, err2 = lookup_cid(sym, cid)
    if row2 is not None:
        out = apply_order_result(o, ordr_from_row(row2), now)
        if out == "rejected":
            st["open"].pop(sym, None)
        save_state(st)
        return out
    if err2:
        disable(st, "E8 place reply had no order id and lookup failed (%s): %s" % (sym, err2), now)
        return "unknown"
    st["open"].pop(sym, None)
    save_state(st)
    disable(st, "E8 place reply had no order id (%s, client %s not found in E8); check E8" % (sym, cid), now)
    return "unknown"


def resolve_exit(o, now):
    """After the position is gone: read E8 FILLED rows of the symbol for the closing realizedPnl
    and the filled stop/target order. Returns the info dict or None when no closing row is there yet."""
    sym = o["sym"]
    p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": sym, "status": "FILLED",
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
    upl = USD_PER_PT_LOT[sym]
    entry = o.get("fillPrice") if o.get("fillPrice") is not None else o.get("signalClose")
    net_pts = round(pnl / (upl * o["lots"]), 2) if o["lots"] else 0.0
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
    risk_usd = float(o.get("riskUsd") or 0.0)
    if risk_usd <= 0 and entry is not None:
        risk_usd = (float(o["sl"]) - float(o["signalClose"])) * o["lots"] * upl
    return {"pnlUsd": round(pnl, 2), "exitPrice": px, "result": result, "exitAt": int(ts),
            "netPts": net_pts, "rMult": round(pnl / risk_usd, 3) if risk_usd else 0.0,
            "riskUsd": round(risk_usd, 2)}


def close_trade(st, sym, o, info, now, mode):
    """Book one closed trade: losses in a row, totals, CSV, log, trip wire, clear the open slot."""
    pnl = info["pnlUsd"]
    if pnl < 0:
        st["consecutiveLosses"] = int(st.get("consecutiveLosses") or 0) + 1
    else:
        st["consecutiveLosses"] = 0
    st["lastExit"] = {"type": o.get("type"), "sym": sym, "lots": o["lots"], "result": info["result"],
                      "pnlUsd": pnl, "netPts": info["netPts"], "rMult": info.get("rMult", 0.0),
                      "exitPrice": info["exitPrice"], "at": int(now), "mode": mode}
    st["totalTrades"] = int(st.get("totalTrades") or 0) + 1
    st["totalPnlUsd"] = round(float(st.get("totalPnlUsd") or 0.0) + pnl, 2)
    append_csv(o, info, now, mode)
    log("bot %sexit: %s %s %.2f lot(s) result=%s entry=%.2f exit=%s pnl=%+.2f USD R=%+.2f client=%s order=%s losses=%d" % (
        "DRY " if mode == "dryrun" else "", o.get("type") or "", sym, o["lots"], info["result"],
        (o.get("fillPrice") if o.get("fillPrice") is not None else o["signalClose"]),
        ("%.2f" % info["exitPrice"]) if info.get("exitPrice") is not None else "n/a",
        pnl, info.get("rMult", 0.0), o["clientOrderId"], (o.get("orderId") or "-")[:8],
        st["consecutiveLosses"]))
    st.get("open", {}).pop(sym, None)
    if st["consecutiveLosses"] >= MAX_CONSECUTIVE_LOSSES:
        disable(st, "trip wire: %d losing trades in a row" % st["consecutiveLosses"], now)
    save_state(st)


def finish_closed(st, sym, now):
    """Position is gone: resolve the E8 close result, cancel leftover protectives, book it."""
    o = (st.get("open") or {}).get(sym)
    if not o:
        return
    try:
        info = resolve_exit(o, now)
    except E8Error as e:
        log("close result read failed (%s): %s" % (sym, clean_e8_msg(str(e))))
        info = None
    if info is None:
        if now - (o.get("closedSeenAt") or now) > CLOSED_RESULT_WAIT_SEC:
            disable(st, "position closed but no E8 close result found after 60 s (%s); check E8" % sym, now)
        return
    cancelled = leftover = 0
    try:
        left = [p for p in all_positions() if _sym(p) == sym]
    except E8Error as e:
        log("leftover position check failed (%s): %s" % (sym, clean_e8_msg(str(e))))
        left = None
    if left is not None and not left:
        try:
            for r in working_orders_sym(sym):
                cid = str(r.get("clientOrderId") or "")
                oid = str(r.get("id") or "")
                if cid.startswith("sl-") or cid.startswith("tp-"):
                    if oid:
                        try:
                            e8_call("e8_order_cancel", {"orderId": oid}, timeout=15)
                            cancelled += 1
                        except E8Error as e:
                            log("protective order cancel failed (%s): %s" % (sym, clean_e8_msg(str(e))))
                else:
                    leftover += 1
        except E8Error as e:
            log("protective order check failed (%s): %s" % (sym, clean_e8_msg(str(e))))
    elif left:
        log("%s: other position(s) open on the symbol; protective orders left as they are" % sym)
    if cancelled:
        log("protective orders cancelled (%s): %d" % (sym, cancelled))
    mode = "armed" if _ARM else "dryrun"
    close_trade(st, sym, o, info, now, mode)
    if leftover and not st.get("disabled"):
        disable(st, "orphan %s working order(s) left after close (%d); check E8" % (sym, leftover), now)


def dry_finish(st, sym, o, result, exit_px, now):
    upl = USD_PER_PT_LOT[sym]
    spread = SPREAD_EST.get(sym, 0.0)
    net = round((o["signalClose"] - exit_px) - spread, 2)
    pnl = round(net * upl * o["lots"], 2)
    o["fillPrice"] = o["signalClose"]
    risk_usd = (o["sl"] - o["signalClose"]) * o["lots"] * upl
    close_trade(st, sym, o, {"pnlUsd": pnl, "exitPrice": float(exit_px), "result": result, "exitAt": int(now),
                             "netPts": net, "rMult": round(pnl / risk_usd, 3) if risk_usd else 0.0,
                             "riskUsd": round(risk_usd, 2)}, now, "dryrun")


def monitor_dry(st, now):
    """Dry run: walk the closed 5m bars of each dry trade (conservative: stop first) and book it."""
    for sym in list((st.get("open") or {}).keys()):
        o = st["open"].get(sym)
        if not o or o.get("status") != "dry_open":
            continue
        ds = int(o["dayStart"])
        try:
            candles = fetch_closed_candles(sym, ds, now)
        except E8Error as e:
            log("dry poll failed (%s): %s" % (sym, clean_e8_msg(str(e))))
            continue
        t_entry = int(o["signalT"])
        t_end = int(o["timeExitT"])
        done = False
        for c in candles:
            if c["t"] < t_entry:
                continue
            if c["t"] >= t_end:
                break
            if c["h"] >= o["sl"]:
                dry_finish(st, sym, o, "SL", o["sl"], now)
                done = True
                break
            if c["l"] <= o["tp"]:
                dry_finish(st, sym, o, "TP", o["tp"], now)
                done = True
                break
            if c["t"] + BAR >= t_end:
                dry_finish(st, sym, o, "TIME", float(c["c"]), now)
                done = True
                break
        if done:
            continue
        if now >= t_end + EXIT_GRACE_SEC:
            have = [c for c in candles if t_entry <= c["t"] < t_end]
            if have:
                dry_finish(st, sym, o, "TIME", float(have[-1]["c"]), now)


def monitor_open(st, now):
    """In-trade management for all open trades: fill confirm, SL/TP detection, one time-exit close."""
    op = st.get("open") or {}
    if not op:
        return
    if not _ARM:
        monitor_dry(st, now)
        return
    # 1) trades whose entry order is not confirmed yet
    for sym in list(op.keys()):
        o = op.get(sym)
        if not o or o["status"] != "placing":
            continue
        row = None
        try:
            if o.get("orderId"):
                row = extract_order(e8_call("e8_order_get", {"orderId": o["orderId"]}, timeout=15))
            else:
                r0, _e = lookup_cid(sym, o["clientOrderId"])
                row = ordr_from_row(r0) if r0 is not None else None
        except E8Error as e:
            log("placing poll failed (%s): %s" % (sym, clean_e8_msg(str(e))))
            continue
        if row is None:
            if now - o["placedAt"] > CLOSED_RESULT_WAIT_SEC:
                disable(st, "entry order not found after 60 s (%s client %s); check E8" % (sym, o["clientOrderId"]), now)
            continue
        out = apply_order_result(o, row, now)
        if out == "rejected":
            st["open"].pop(sym, None)
        save_state(st)
    # 2) positions (one read-only call for all symbols)
    live = [o for o in op.values() if o and o["status"] in ("open", "exiting", "closing")]
    positions = None
    if live:
        try:
            positions = all_positions()
        except E8Error as e:
            log("position poll failed: " + clean_e8_msg(str(e)))
    for sym in list(op.keys()):
        o = op.get(sym)
        if not o:
            continue
        if o["status"] == "exiting":
            if positions is None:
                if now - (o.get("exitSentAt") or now) > EXIT_CONFIRM_WAIT_SEC:
                    disable(st, "time exit close not confirmed after 30 s (%s); check E8 and close manually" % sym, now)
                continue
            pos_sym = [p for p in positions if _sym(p) == sym]
            if not pos_sym:
                o["status"] = "closing"
                o["closedSeenAt"] = o.get("closedSeenAt") or int(now)
                save_state(st)
                finish_closed(st, sym, now)
            elif now - (o.get("exitSentAt") or now) > EXIT_CONFIRM_WAIT_SEC:
                disable(st, "time exit close not confirmed after 30 s (%s); check E8 and close manually" % sym, now)
            continue
        if o["status"] == "closing":
            finish_closed(st, sym, now)
            continue
        if o["status"] != "open" or positions is None:
            continue
        pos_sym = [p for p in positions if _sym(p) == sym]
        if pos_sym:
            if now >= int(o.get("timeExitT") or 0) + EXIT_GRACE_SEC:
                ours = ours_positions(o, pos_sym)
                if len(pos_sym) != 1 or len(ours) != 1:
                    disable(st, "cannot time-exit %s: %d position(s) on the symbol (manual or extra); close manually" % (
                        sym, len(pos_sym)), now)
                    continue
                o["closeSent"] = True
                o["exitSentAt"] = int(now)
                save_state(st)
                log("bot time exit: %s %s %.2f lot(s) after %s -> closing position ..." % (
                    sym, o.get("type") or "", o["lots"], utc_iso(int(o["timeExitT"]))))
                err = None
                try:
                    e8_call("e8_position_close", {"accountId": ACCOUNT_ID, "symbol": sym}, timeout=45)
                except E8Error as e:
                    err = clean_e8_msg(str(e))
                try:
                    pos2 = [p for p in all_positions() if _sym(p) == sym]
                except E8Error as e:
                    log("exit verify failed (%s): %s" % (sym, clean_e8_msg(str(e))))
                    o["status"] = "exiting"
                    save_state(st)
                    continue
                if not pos2:
                    if err:
                        log("time exit close call error (position is flat now): " + err)
                    o["status"] = "closing"
                    o["closedSeenAt"] = int(now)
                    save_state(st)
                    finish_closed(st, sym, now)
                elif err:
                    disable(st, "time exit close failed (%s): %s; position still open; close manually" % (sym, err), now)
                else:
                    o["status"] = "exiting"
                    save_state(st)
            continue
        # no position rows for the symbol -> the trade closed (stop, target or manual)
        o["status"] = "closing"
        o["closedSeenAt"] = o.get("closedSeenAt") or int(now)
        save_state(st)
        finish_closed(st, sym, now)


def startup_reconcile(st, now):
    """Startup: adopt or resolve the open trades of the state file. Other E8 positions are
    never touched (the account also holds manual trades)."""
    if not _ARM:
        return
    op = st.get("open") or {}
    if not op:
        return
    for sym in list(op.keys()):
        o = op.get(sym)
        if not o:
            continue
        log("reconcile: open trade in state: %s %s %.2f lot(s) status %s order %s" % (
            o.get("type") or "", sym, float(o.get("lots") or 0), o.get("status"), (o.get("orderId") or "-")[:8]))
        if o.get("status") == "placing" and not o.get("orderId"):
            try:
                r0, err = lookup_cid(sym, o["clientOrderId"])
            except E8Error as e:
                r0, err = None, clean_e8_msg(str(e))
            if r0 is not None:
                out = apply_order_result(o, ordr_from_row(r0), now)
                if out == "rejected":
                    st["open"].pop(sym, None)
                save_state(st)
            elif err:
                disable(st, "placing order not found at startup (%s; lookup failed: %s); check E8" % (sym, err), now)
            else:
                log("reconcile: placing order %s not found in E8 (%s); no order was placed; clearing" % (o["clientOrderId"], sym))
                st["open"].pop(sym, None)
                save_state(st)
        elif o.get("status") == "exiting":
            o["status"] = "open"
            save_state(st)


# ---------- live loop ----------

def handle_bar(st, bar_t, now):
    """Process the 5m bar that closed at bar_t + BAR. Returns True when this bar is finished
    (advance lastBarT), False to retry it (candle fetch error, within the grace time)."""
    ds = day_start_of(bar_t)
    if datetime.fromtimestamp(bar_t, timezone.utc).weekday() >= 5:
        return True
    if bar_t < ds + ASIA_END_SEC or bar_t >= ds + WATCH_END_SEC:
        return True
    for sym in WATCH_SYMBOLS:
        if st.get("done", {}).get(sym) == ds:
            continue
        if sym in (st.get("open") or {}):
            continue
        try:
            candles = fetch_closed_candles(sym, ds, now)
        except E8Error as e:
            log("candles fetch failed (%s): %s" % (sym, clean_e8_msg(str(e))))
            return False
        r = day_scan(candles, ds, now)
        if r is None:
            continue
        sig = r.get("signal")
        if not sig:
            if r.get("done"):
                st["done"][sym] = ds
                st["lastSkip"] = sym + ": no setup today (scan finished)"
                save_state(st)
                log("%s: no setup today (scan finished)" % sym)
            continue
        if int(sig["barT"]) != int(bar_t):
            st["done"][sym] = ds
            st["lastSkip"] = sym + ": first setup of the day was at an earlier bar"
            save_state(st)
            log("%s: first setup of the day was at %s (missed bar %s); skip" % (
                sym, utc_iso(sig["barT"]), utc_iso(bar_t)))
            continue
        if now - (bar_t + BAR) > ENTRY_GRACE_SEC:
            st["done"][sym] = ds
            st["lastSkip"] = sym + ": stale signal bar"
            save_state(st)
            log("%s: skip %s signal, bar closed %.0f s ago (stale)" % (sym, sig["type"], now - (bar_t + BAR)))
            continue
        sig["sym"] = sym
        try_enter(st, sym, sig, now)
    st["lastBarT"] = bar_t
    save_state(st)
    return True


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
        print("Another Asia TYP bot instance is running (lock file busy).")
        return 1
    try:
        st = load_state()
        st["mode"] = "armed" if _ARM else "dryrun"
        now = time.time()
        if not st.get("startedAt"):
            st["startedAt"] = int(now)
        roll_day(st, int(now))
        save_state(st)
        log("BOT START strategy=%s mode=%s account=%s (%s) symbols=%s risk=%.2f%% box=Asia 00:00-07:00 UTC watch 07:00-20:00 UTC types=TYP1/TYP2/TYP3 hold=48 bars" % (
            STRATEGY, "ARMED DEMO" if _ARM else "DRY RUN", ACCOUNT_NUMBER, ACCOUNT_ID[:8], ",".join(WATCH_SYMBOLS), DEFAULT_RISK_PCT))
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
                st = load_state()
            # last closed 5m bar
            bar_close = int(now // BAR) * BAR
            bar_t = bar_close - BAR
            if now >= bar_close + WAIT_MARGIN_SEC and int(bar_t) > int(st.get("lastBarT") or 0):
                ok = handle_bar(st, bar_t, now)
                if not ok and now - bar_close > ENTRY_GRACE_SEC:
                    st["lastBarT"] = bar_t
                    save_state(st)
                    log("bar %s: candle fetch failed; bar skipped" % utc_iso(bar_t))
                st = load_state()
            now2 = time.time()
            nxt_bar = (int(now2 // BAR) + 1) * BAR + WAIT_MARGIN_SEC
            if st.get("open"):
                time.sleep(min(IN_TRADE_POLL_SEC, max(0.25, nxt_bar - now2)))
            else:
                time.sleep(min(15.0, max(0.25, nxt_bar - now2)))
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
        now = time.time()
        print("time: %s" % utc_iso(now))
        lim = parse_limits(e8_call("e8_account_limits", {"accountId": ACCOUNT_ID}))
        print("account: %s (%s) status %s balance %s equity %s dailyStartBalance %s" % (
            ACCOUNT_NUMBER, str(ACCOUNT_ID)[:8], lim["status"], lim["balance"], lim["equity"], lim["dailyStartBalance"]))
        print("room: daily %s pp (need >= %.1f) total %s pp (need >= %.1f) breached %s positionsCount %s" % (
            lim["dailyRoomPct"], MIN_DAILY_ROOM_PP, lim["totalRoomPct"], MIN_TOTAL_ROOM_PP, lim["breached"], lim["positionsCount"]))
        for sym in WATCH_SYMBOLS:
            asset = e8_call("e8_trade_asset_get", {"symbol": sym})
            a = parse_asset(asset)
            pos = [p for p in all_positions() if _sym(p) == sym]
            wo = working_orders_sym(sym)
            ds = day_start_of(int(now))
            box_txt = "box n/a"
            try:
                candles = fetch_closed_candles(sym, ds, now)
                b = asia_box(candles, ds)
                if b:
                    r = day_scan(candles, ds, now)
                    sg = (r or {}).get("signal")
                    box_txt = "Asia box H %.2f L %.2f (%d bars) signal %s" % (
                        b["H"], b["L"], b["n"], (sg["type"] + " @ " + ("%.2f" % sg["entry"])) if sg else "none yet")
                else:
                    box_txt = "Asia box not complete (%d of 84 bars)" % len([c for c in candles if c["t"] < ds + ASIA_END_SEC])
            except E8Error as e:
                box_txt = "box n/a (" + clean_e8_msg(str(e))[:80] + ")"
            print("%s: marketOpen %s last %s minSize %s usdPerPtLot %s openPositions %d workingOrders %d | %s" % (
                sym, a["marketOpen"], a["lastPrice"], asset.get("minSize"), USD_PER_PT_LOT.get(sym), len(pos), len(wo), box_txt))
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
        op = st.get("open") or {}
        if not op:
            print("  open=none")
        for sym, o in op.items():
            print("  open %s %s %.2f lots status %s order %s cid %s fill %s sl %s tp %s timeExit %s closeSent %s" % (
                sym, o.get("type"), float(o.get("lots") or 0), o.get("status"), (o.get("orderId") or "-")[:8],
                o.get("clientOrderId"), o.get("fillPrice"), o.get("sl"), o.get("tp"),
                utc_iso(o.get("timeExitT") or 0), o.get("closeSent")))
        dis = st.get("disabled")
        print("  disabled=%s" % ("none" if not dis else ("%s (at %s)" % (dis.get("reason"), utc_iso(dis.get("at") or 0)))))
        done = st.get("done") or {}
        print("  lastBarT=%s doneToday=%s lastSkip=%s" % (
            utc_iso(st.get("lastBarT") or 0) if st.get("lastBarT") else "-",
            ",".join(sorted(k for k, v in done.items() if v == day_start_of(st.get("lastBarT") or time.time()))) or "-",
            st.get("lastSkip") or "-"))
        le = st.get("lastExit")
        print("  lastExit=%s" % ("none" if not le else ("%s %s %s lots=%s result=%s pnl=%+.2f USD R=%+.2f at %s" % (
            le.get("type"), le.get("sym"), le.get("mode"), le.get("lots"), le.get("result"),
            float(le.get("pnlUsd") or 0.0), float(le.get("rMult") or 0.0), utc_iso(le.get("at") or 0)))))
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
    """One 0.01-lot BUY with brackets on a free SIM demo symbol, closed at once (needs --arm)."""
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
        sym = None
        asset = None
        for s in WATCH_SYMBOLS:
            a = parse_asset(e8_call("e8_trade_asset_get", {"symbol": s}))
            if not a["marketOpen"] or a["lastPrice"] is None:
                continue
            if [p for p in all_positions() if _sym(p) == s] or working_orders_sym(s):
                continue
            sym, asset = s, a
            break
        if not sym:
            print("canary: every watch symbol is closed or has a position / working order; not sending")
            return 1
        ref = asset["lastPrice"]
        sl = round(ref * 0.998, 2)
        tp = round(ref * 1.001, 2)
        cid = "btmm-canary-" + time.strftime("%Y%m%d-%H%M%S", time.gmtime())
        log("canary: BUY 0.01 %s market SL %.2f TP %.2f client %s -> placing" % (sym, sl, tp, cid))
        res = e8_call("e8_order_place", {"accountId": ACCOUNT_ID, "symbol": sym, "side": "buy", "type": "market",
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
            e8_call("e8_position_close", {"accountId": ACCOUNT_ID, "symbol": sym}, timeout=45)
        except E8Error as e:
            cerr = clean_e8_msg(str(e))
        time.sleep(1.0)
        pos = [p for p in all_positions() if _sym(p) == sym]
        cancelled = 0
        for r in working_orders_sym(sym):
            if str(r.get("clientOrderId") or "").startswith(("sl-", "tp-")):
                try:
                    e8_call("e8_order_cancel", {"orderId": str(r.get("id") or "")}, timeout=15)
                    cancelled += 1
                except E8Error:
                    pass
        pnl = None
        try:
            p = e8_call("e8_orders_list", {"accountId": ACCOUNT_ID, "symbol": sym, "status": "FILLED", "page": 1, "pageSize": 20}, timeout=20)
            for r in list_orders(p):
                v = num(r.get("realizedPnl"))
                ts = iso_to_ts(r.get("matchedAt") or r.get("createdAt") or "")
                if v is not None and ts is not None and ts >= int(time.time()) - 300:
                    pnl = v
                    break
        except E8Error:
            pass
        flat = len(pos) == 0
        log("canary: %s flat=%s closeErr=%s protectiveCancelled=%d pnl=%s" % (
            sym, flat, cerr or "-", cancelled, ("%+.4f USD" % pnl) if pnl is not None else "?"))
        print("CANARY OK" if flat else "CANARY FAILED: %s position still open, close it by hand" % sym)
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
        self.assets = {s: {"symbol": s, "isMarketOpen": True, "lastPrice": 1000.0, "pricePrecision": 2,
                           "sizePrecision": 2, "minSize": 0.01, "tickSize": 0.01} for s in WATCH_SYMBOLS}
        self.assets.update({"DOW": {"symbol": "DOW", "isMarketOpen": True, "lastPrice": 50000.0, "pricePrecision": 2,
                                    "sizePrecision": 2, "minSize": 0.01, "tickSize": 0.01},
                            "XAUUSD": {"symbol": "XAUUSD", "isMarketOpen": True, "lastPrice": 3000.0, "pricePrecision": 2,
                                       "sizePrecision": 2, "minSize": 0.01, "tickSize": 0.01}})
        self.positions = []
        self.orders = []
        self.candles = {}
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

    def _entry(self, sym):
        for r in self.orders:
            if r.get("symbol") == sym and str(r.get("clientOrderId") or "").startswith("btmm-") and r.get("orderType") == "MARKET":
                return r
        return None

    def _close_row(self, sym, px, pnl, tag="close"):
        entry = self._entry(sym) or {}
        side = entry.get("side") or "SELL"
        amt = entry.get("amount") or "0.50"
        opp = "SELL" if side == "BUY" else "BUY"
        nowi = self.now_iso()
        rid = "o-%s-%s-%04d" % (tag, sym, self.next_id)
        self.next_id += 1
        self.orders.append({"id": rid, "symbol": sym, "side": opp, "orderType": "MARKET", "amount": str(amt),
                            "executedPrice": "%.2f" % px, "realizedPnl": str(pnl), "status": "FILLED",
                            "createdAt": nowi, "matchedAt": nowi})

    def hit(self, sym, which="tp", px=None, pnl=3.5):
        """Simulate the stop or target filling on one symbol: protective row FILLED, the other REJECTED, position gone."""
        entry = self._entry(sym)
        self.positions = [p for p in self.positions if p.get("symbol") != sym]
        nowi = self.now_iso()
        for r in self.orders:
            if r.get("symbol") != sym:
                continue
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
            return json.loads(json.dumps(self.assets.get(args.get("symbol")) or {"symbol": args.get("symbol"), "isMarketOpen": False}))
        if tool == "e8_positions_list":
            return {"positions": json.loads(json.dumps(self.positions))}
        if tool == "e8_trade_history":
            rows = []
            for c in self.candles.get(args.get("symbol"), []):
                if args.get("from") is not None and c["t"] < args["from"]:
                    continue
                if args.get("to") is not None and c["t"] > args["to"] + BAR:
                    continue
                rows.append({"timestamp": c["t"], "open": c["o"], "high": c["h"], "low": c["l"], "close": c["c"], "volume": 0})
            return {"candles": rows}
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
            sym = args.get("symbol")
            nowi = self.now_iso()
            ref = (self.assets.get(sym) or {}).get("lastPrice", 1000.0)
            row = {"id": oid, "clientOrderId": args.get("clientOrderId"), "accountId": args.get("accountId"),
                   "symbol": sym, "side": side, "orderType": "MARKET", "amount": str(args.get("amount")),
                   "executedPrice": "%.2f" % (ref + (0.5 if side == "BUY" else -0.5)),
                   "status": "FILLED", "createdAt": nowi, "matchedAt": nowi}
            if not self.place_no_order:
                self.orders.append(row)
                self.positions.append({"symbol": sym, "side": "short" if side == "SELL" else "long",
                                       "size": float(args.get("amount")), "contractSize": 1})
                opp = "SELL" if side == "BUY" else "BUY"
                self.orders.append({"id": "o-sl-" + oid, "clientOrderId": "sl-%s-%s:%s" % (ACCOUNT_ID, sym, oid),
                                    "symbol": sym, "side": opp, "orderType": "STOP", "amount": str(args.get("amount")),
                                    "limitPrice": str(args.get("stopLoss")), "status": "VALIDATED"})
                self.orders.append({"id": "o-tp-" + oid, "clientOrderId": "tp-%s-%s:%s" % (ACCOUNT_ID, sym, oid),
                                    "symbol": sym, "side": opp, "orderType": "LIMIT", "amount": str(args.get("amount")),
                                    "limitPrice": str(args.get("takeProfit")), "status": "VALIDATED"})
            if self.place_timeout_after:
                raise E8Error("e8_order_place: request timed out")
            return {"order": json.loads(json.dumps(row))}
        if tool == "e8_position_close":
            sym = args.get("symbol")
            had = [p for p in self.positions if p.get("symbol") == sym]
            if had:
                self.positions = [p for p in self.positions if p.get("symbol") != sym]
                px = self.close_price if self.close_price is not None else (self.assets.get(sym) or {}).get("lastPrice", 1000.0)
                self._close_row(sym, px, self.close_pnl)
                if self.reject_protectives_on_close:
                    for r in self.orders:
                        if r.get("symbol") != sym:
                            continue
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


def _asia_bars(day_start, n=84, H=1000.0, L=990.0):
    bars = []
    for i in range(n):
        hi = H if i == 30 else H - 1.0
        lo = L if i == 50 else L + 1.0
        bars.append({"t": day_start + i * BAR, "o": 995.0, "h": hi, "l": lo, "c": 995.0})
    return bars


def _post(day_start, rows):
    t0 = day_start + ASIA_END_SEC
    return [{"t": t0 + i * BAR, "o": r[2], "h": r[0], "l": r[1], "c": r[2]} for i, r in enumerate(rows)]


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

    # 1) rule replay on the 6-month 5m data
    if not DATA_FILE.exists():
        print("FAIL: missing " + str(DATA_FILE))
        return 1
    raw = json.loads(DATA_FILE.read_text())
    spreads = raw.get("spreads") or SPREAD_EST
    t0 = int(datetime.strptime(WIN_START, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())
    t1 = int(datetime.strptime(WIN_END, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())
    all_tr = []
    for sym in WATCH_SYMBOLS:
        rows = (raw.get("symbols") or {}).get(sym) or []
        C = [{"t": int(r[0]), "o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4])} for r in rows]
        C = sorted(C, key=lambda c: c["t"])
        tr = replay(C, sym, t0, t1, float(spreads[sym]))
        all_tr += tr
        s = replay_stats(tr)
        exp = EXPECT_5M["symbols"][sym]
        print("%s: n=%d avg=%+.3f PF=%.2f" % (sym, s["n"], s["avg"], s["pf"]))
        check((s["n"], round(s["avg"], 3), s["pf"]) == exp, "%s replay got %r want %r" % (sym, (s["n"], round(s["avg"], 3), s["pf"]), exp))
    sa = replay_stats(all_tr)
    print("ALL: n=%d win=%.1f%% avg=%+.3f sum=%+.1f PF=%.2f TP/SL/T=%d/%d/%d" % (
        sa["n"], sa["win"], sa["avg"], sa["sum"], sa["pf"], sa["tp"], sa["sl"], sa["time"]))
    for k in ("n", "win", "avg", "sum", "pf", "tp", "sl", "time"):
        check(sa.get(k) == EXPECT_5M["all"][k], "all replay %s got %r want %r" % (k, sa.get(k), EXPECT_5M["all"][k]))
    for ty in TYPES:
        st_ = replay_stats([t for t in all_tr if t["type"] == ty])
        exp = EXPECT_5M[ty]
        print("%s: n=%d win=%.1f%% avg=%+.3f PF=%.2f" % (ty, st_["n"], st_["win"], st_["avg"], st_["pf"]))
        for k in ("n", "win", "avg", "pf"):
            check(st_.get(k) == exp[k], "%s replay %s got %r want %r" % (ty, k, st_.get(k), exp[k]))

    # 2) rule fixtures
    ds = 1782086400  # 2026-06-22 00:00 UTC (Monday)
    box = _asia_bars(ds)
    check(asia_box(box, ds) == {"H": 1000.0, "L": 990.0, "mid": 995.0, "range": 10.0, "n": 84, "thr": 2.5}, "asia_box 84 bars")
    check(asia_box(_asia_bars(ds, 67), ds) is None, "asia_box 67 bars -> None")
    r1 = day_scan(box + _post(ds, [(1001.0, 992.0, 997.0)]), ds)
    s1 = r1["signal"] if r1 else None
    check(s1 and s1["type"] == "TYP1" and s1["entry"] == 997.0 and s1["sl"] == 1002.0 and s1["tp"] == 990.0
          and s1["barT"] == ds + ASIA_END_SEC and s1["signalT"] == ds + ASIA_END_SEC + BAR and s1["bars"] == 0
          and r1["done"] is True, "TYP1 single-bar sweep")
    r2 = day_scan(box + _post(ds, [(1001.0, 999.5, 1000.5), (999.5, 993.0, 998.0)]), ds)
    s2 = r2["signal"] if r2 else None
    check(s2 and s2["type"] == "TYP1" and s2["entry"] == 998.0 and s2["sl"] == 1002.0 and s2["tp"] == 990.0
          and s2["bars"] == 1, "TYP1 sweep then close back inside")
    r3 = day_scan(box + _post(ds, [(1001.0, 999.5, 1000.5), (1000.6, 999.8, 1000.2), (999.8, 993.0, 997.5)]), ds)
    s3 = r3["signal"] if r3 else None
    check(s3 and s3["type"] == "TYP2" and s3["entry"] == 997.5 and s3["sl"] == 1002.0 and s3["tp"] == 990.0
          and s3["bars"] == 2, "TYP2 cluster at H")
    r4 = day_scan(box + _post(ds, [(999.5, 996.0, 999.0), (993.0, 990.8, 991.0), (995.5, 991.0, 995.0), (996.0, 988.0, 989.0)]), ds)
    s4 = r4["signal"] if r4 else None
    check(s4 and s4["type"] == "TYP3" and s4["entry"] == 989.0 and s4["sl"] == 997.0 and s4["tp"] == 985.0
          and s4["barT"] == ds + ASIA_END_SEC + 3 * BAR, "TYP3 fall + M bounce at mid + break of L")
    r5 = day_scan(box + _post(ds, [(999.5, 996.0, 999.0), (993.0, 990.8, 991.0), (995.5, 991.0, 995.0), (996.0, 984.0, 984.5)]), ds)
    check(r5 == {"signal": None, "done": True}, "TYP3 break already through target -> skipped")
    r6 = day_scan(box + _post(ds, [(1001.0, 992.0, 997.0), (999.5, 996.0, 999.0), (993.0, 990.8, 991.0), (995.5, 991.0, 995.0), (996.0, 988.0, 989.0)]), ds)
    check(r6 and r6["signal"] and r6["signal"]["type"] == "TYP1", "first signal of the day wins")
    r7 = day_scan(box + _post(ds, [(1001.0, 988.0, 988.5)]), ds)
    check(r7 == {"signal": None, "done": False}, "close below L before entry: H-fail dead, TYP3 alive")
    r8 = day_scan(box + _post(ds, [(1001.0, 988.0, 988.5), (995.5, 991.0, 995.0), (1000.5, 995.0, 999.0)]), ds)
    check(r8 == {"signal": None, "done": True}, "TYP3 cancelled by new high + H-fail dead -> done")
    r9 = day_scan(box + _post(ds, [(999.5, 996.0, 999.0)]), ds, now=ds + ASIA_END_SEC + BAR)  # bar not closed yet at now
    check(r9 == {"signal": None, "done": False}, "forming bar is not scanned (now filter)")
    check(day_scan(_asia_bars(ds, 67) + _post(ds, [(1001.0, 992.0, 997.0)]), ds) is None, "no box -> None")

    # 3) sizing, client id, parsers
    check(entry_lots(199408.41, 50.0, "DOW") == 0.79, "entry_lots DOW 50 pts -> 0.79")
    check(entry_lots(199408.41, 10.0, "XAUUSD") == 0.19, "entry_lots XAUUSD 10 pts -> 0.19")
    check(entry_lots(199408.41, 300.0, "BTCUSD") == 0.66, "entry_lots BTCUSD 300 pts -> 0.66")
    check(entry_lots(199408.41, 6.0, "SP") == 1.0, "entry_lots SP 6 pts -> cap 1.00")
    check(entry_lots(1000.0, 10.0, "XAUUSD") == 0.0, "entry_lots 1000 -> 0.0")
    check(entry_lots(199408.41, 50.0, "NOPE") == 0.0, "entry_lots unknown symbol -> 0.0")
    cid = client_id("DOW", ds)
    check(cid == "btmm-asia-dow-%d" % ds and alert_client_id_passes(cid), "client id format + panel regex")
    check(alert_client_id_passes(client_id("XAUUSD", ds)), "client id XAUUSD passes")
    pl = parse_limits({"status": "ACTIVE", "balance": "199408.41", "equity": "199443.70", "dailyStartBalance": "199124.78",
                       "room": {"dailyPct": 4.0, "totalPct": 5.72}, "breached": {"daily": False, "total": False}, "positionsCount": 2})
    check(pl["balance"] == 199408.41 and pl["dailyRoomPct"] == 4.0 and pl["breached"] is False and pl["positionsCount"] == 2, "parse_limits")
    pa = parse_asset({"symbol": "DOW", "isMarketOpen": True, "lastPrice": 50488.29, "minSize": 0.01})
    check(pa["marketOpen"] is True and pa["lastPrice"] == 50488.29, "parse_asset")

    # 4) fake-E8 order flow scenarios
    saved = (TRADES_DIR, OUT_DIR, LOG_FILE, STATE_FILE, CSV_FILE, LOG_TO_FILE, _ARM, _KEY, e8_call)
    tmp = tempfile.TemporaryDirectory()
    try:
        TRADES_DIR = Path(tmp.name) / "trades"
        OUT_DIR = Path(tmp.name) / "out"
        LOG_FILE = OUT_DIR / "asia_bot.log"
        LOG_TO_FILE = False
        _ARM = True
        _KEY = "test-key"

        def fresh(arm=True):
            use_mode(arm)
            globals()["_ARM"] = bool(arm)
            if STATE_FILE.exists():
                STATE_FILE.unlink()
            if CSV_FILE.exists():
                CSV_FILE.unlink()
            st_ = default_state()
            st_["mode"] = "armed" if arm else "dryrun"
            return st_

        def new_fake(now):
            f = FakeE8()
            f.clock = now
            return f

        def sig_of(rows, day_ds=None, now=None):
            d0 = day_ds or ds
            r = day_scan(_asia_bars(d0) + _post(d0, rows), d0, now)
            return (r or {}).get("signal") or {}

        now = ds + ASIA_END_SEC + BAR + 3
        sig1 = sig_of([(1001.0, 992.0, 997.0)])  # TYP1 DOW: entry 997, sl 1002, tp 990
        sig1["sym"] = "DOW"
        sig1["dayStart"] = ds
        check(sig1.get("type") == "TYP1" and sig1.get("sl") == 1002.0, "fixture signal TYP1")

        # A) clean SELL entry on DOW
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        out = try_enter(st_, "DOW", sig1, now)
        o = (st_.get("open") or {}).get("DOW") or {}
        check(out == "open" and o.get("status") == "open" and o.get("orderId") == "ord-0001" and o.get("fillPrice") == 49999.5,
              "A try_enter DOW -> open filled 49999.5")
        p = fake.placed()
        a = p[0] if p else {}
        check(len(p) == 1 and a.get("accountId") == ACCOUNT_ID and a.get("symbol") == "DOW" and a.get("side") == "sell"
              and a.get("type") == "market" and a.get("clientOrderId") == cid and a.get("stopLoss") == 1002.0
              and a.get("takeProfit") == 990.0 and 0.30 < float(a.get("amount") or 0) <= 1.0, "A place args DOW SELL market SL/TP/cid")
        check(o.get("lots") == 1.0 and o.get("timeExitT") == ds + ASIA_END_SEC + BAR + HOLD_BARS * BAR,
              "A lots 1.00 (stop 5 pts -> cap 1.00) + time exit 48 bars")
        check(st_["tradesToday"] == 1 and st_["done"].get("DOW") == ds and len(fake.positions) == 1
              and len([r for r in fake.orders if r.get("status") == "VALIDATED"]) == 2, "A state done + bracket orders attached")
        check(STATE_FILE.exists() and json.loads(STATE_FILE.read_text()).get("open", {}).get("DOW", {}).get("clientOrderId") == cid, "A state saved before/after place")

        # B) same symbol + day again -> skipped, no second place
        n0 = fake.count("e8_order_place")
        out = try_enter(st_, "DOW", sig1, now)
        check(out == "skipped" and fake.count("e8_order_place") == n0, "B same day again -> skipped")

        # B2) fresh state, E8 already has the client order id -> skipped, no place
        st2 = fresh()
        fake2 = new_fake(now)
        fake2.orders = json.loads(json.dumps([r for r in fake.orders if r.get("symbol") == "DOW" and r.get("clientOrderId") == cid]))
        fake2.positions = []
        e8_call = fake2.dispatch
        out = try_enter(st2, "DOW", sig1, now)
        check(out == "skipped" and fake2.count("e8_order_place") == 0 and "already has an order" in (st2.get("lastSkip") or "")
              and not st2.get("disabled") and not st2.get("open"), "B2 existing cid in E8 -> skipped, no place")

        # C) second symbol on the same day (SP) works; concurrency allowed
        sigsp = sig_of([(1001.0, 992.0, 997.0)])
        sigsp["sym"] = "SP"
        sigsp["dayStart"] = ds
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        out = try_enter(st_, "SP", sigsp, now)
        check(out == "open" and set(st_["open"].keys()) == {"DOW", "SP"} and st_["tradesToday"] == 2
              and fake.count("e8_order_place") == 2, "C second symbol enters while DOW is open")

        # D) existing position on BTCUSD (manual) -> BTCUSD entry skipped, other symbols fine; no disable
        st_ = fresh()
        fake = new_fake(now)
        fake.positions = [{"symbol": "BTCUSD", "side": "short", "size": 1.0}, {"symbol": "BTCUSD", "side": "short", "size": 1.0}]
        e8_call = fake.dispatch
        sigb = sig_of([(1001.0, 992.0, 997.0)])
        sigb["sym"] = "BTCUSD"
        sigb["dayStart"] = ds
        out = try_enter(st_, "BTCUSD", sigb, now)
        check(out == "skipped" and fake.count("e8_order_place") == 0 and "BTCUSD position already open (2)" in (st_.get("lastSkip") or "")
              and not st_.get("disabled"), "D manual BTCUSD positions -> BTCUSD skipped, no disable")
        out = try_enter(st_, "DOW", sig1, now)
        check(out == "open" and fake.count("e8_order_place") == 1, "D other symbol DOW enters with manual BTCUSD positions present")

        # E) place timeout, order not in E8 -> disabled, one place
        st_ = fresh()
        fake = new_fake(now)
        fake.place_error = "timed out"
        fake.place_no_order = True
        e8_call = fake.dispatch
        out = try_enter(st_, "DOW", sig1, now)
        check(out == "unknown" and fake.count("e8_order_place") == 1 and not st_.get("open")
              and bool(st_.get("disabled")) and "unknown" in st_["disabled"]["reason"], "E timeout + not found -> disabled, one place")

        # F) place timeout, order IS in E8 -> adopted, not disabled, no retry
        st_ = fresh()
        fake = new_fake(now)
        fake.place_timeout_after = True
        e8_call = fake.dispatch
        out = try_enter(st_, "DOW", sig1, now)
        o = (st_.get("open") or {}).get("DOW") or {}
        check(out == "open" and fake.count("e8_order_place") == 1 and o.get("orderId") == "ord-0001" and not st_.get("disabled"),
              "F timeout + found -> adopted, no retry")

        # G) place rejected -> open cleared, done kept, no retry, not disabled
        st_ = fresh()
        fake = new_fake(now)
        fake.place_error = "market closed"
        e8_call = fake.dispatch
        out = try_enter(st_, "DOW", sig1, now)
        check(out == "rejected" and fake.count("e8_order_place") == 1 and not st_.get("open") and not st_.get("disabled")
              and st_["done"].get("DOW") == ds, "G rejected -> open cleared, no retry")

        # H) take profit hit -> booked TP, CSV written, losses reset
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        fake.hit("DOW", "tp", px=990.0, pnl=12.34)
        fake.clock = now + 5
        monitor_open(st_, now + 5)
        le = st_.get("lastExit") or {}
        check(not st_.get("open") and le.get("result") == "TP" and le.get("pnlUsd") == 12.34 and le.get("sym") == "DOW"
              and le.get("type") == "TYP1", "H TP hit -> closed TP +12.34")
        check(st_.get("consecutiveLosses") == 0 and st_.get("totalTrades") == 1 and st_.get("totalPnlUsd") == 12.34, "H win keeps losses 0, totals")
        lines = CSV_FILE.read_text().strip().splitlines() if CSV_FILE.exists() else []
        check(len(lines) == 2 and ",TP," in lines[1] and cid in lines[1] and ",DOW," in lines[1], "H CSV row written")

        # I) stop loss hit -> loss counted, consecutiveLosses 1
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        fake.hit("DOW", "sl", px=1002.0, pnl=-9.75)
        fake.clock = now + 5
        monitor_open(st_, now + 5)
        le = st_.get("lastExit") or {}
        check(not st_.get("open") and le.get("result") == "SL" and le.get("pnlUsd") == -9.75 and st_.get("consecutiveLosses") == 1,
              "I SL hit -> closed SL -9.75, losses 1")

        # J) trip wire after 3 losses -> disabled; --reset-trip clears (state file)
        st_ = fresh()
        save_state(st_)
        st_["consecutiveLosses"] = 2
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        fake.hit("DOW", "sl", px=1002.0, pnl=-9.75)
        fake.clock = now + 5
        monitor_open(st_, now + 5)
        check(bool(st_.get("disabled")) and "trip wire" in st_["disabled"]["reason"] and st_.get("consecutiveLosses") == 3,
              "J trip wire 3 losses -> disabled")
        out = try_enter(st_, "SP", sigsp, now + 5)
        check(out == "skipped" and fake.count("e8_order_place") == 1, "J disabled -> no further entry")

        # K) time exit: single matching position -> one e8_position_close, TIME booked, protectives cleaned
        st_ = fresh()
        fake = new_fake(now)
        fake.close_pnl = -5.5
        fake.reject_protectives_on_close = False
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        o = st_["open"]["DOW"]
        fake.clock = o["timeExitT"] + 3
        monitor_open(st_, o["timeExitT"] + 3)
        cl = [c for c in fake.calls if c[0] == "e8_position_close"]
        le = st_.get("lastExit") or {}
        check(len(cl) == 1 and cl[0][1] == {"accountId": ACCOUNT_ID, "symbol": "DOW"}, "K one e8_position_close DOW")
        check(not st_.get("open") and le.get("result") == "TIME" and le.get("pnlUsd") == -5.5 and st_.get("consecutiveLosses") == 1,
              "K TIME booked -5.5, losses 1")
        check(fake.count("e8_order_cancel") == 2 and len([r for r in fake.orders if r.get("status") == "VALIDATED"]) == 0,
              "K leftover protectives cancelled (2)")

        # L) time exit blocked when a second position sits on the same symbol -> no close call, disabled
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        fake.positions.append({"symbol": "DOW", "side": "short", "size": 0.25, "contractSize": 1})
        o = st_["open"]["DOW"]
        fake.clock = o["timeExitT"] + 3
        monitor_open(st_, o["timeExitT"] + 3)
        check(fake.count("e8_position_close") == 0 and bool(st_.get("disabled")) and "cannot time-exit DOW" in st_["disabled"]["reason"]
              and "DOW" in st_["open"], "L extra DOW position -> no close call, disabled, trade left open")

        # M) manual position on another symbol does not disturb the open DOW trade (no time exit yet)
        st_ = fresh()
        fake = new_fake(now)
        fake.positions = [{"symbol": "BTCUSD", "side": "short", "size": 1.0}, {"symbol": "BTCUSD", "side": "short", "size": 1.0}]
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        fake.clock = now + 60
        monitor_open(st_, now + 60)
        check(bool(st_.get("open", {}).get("DOW")) and not st_.get("disabled") and fake.count("e8_position_close") == 0
              and len(fake.positions) == 3, "M manual BTCUSD positions untouched, DOW trade stays open")

        # N) gate checks: working order on symbol, low room, market closed, daily loss cap, not ACTIVE
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.orders = [{"id": "x1", "symbol": "DOW", "clientOrderId": "other-1", "status": "PENDING", "side": "BUY", "orderType": "LIMIT", "amount": "0.1"}]
        g = entry_gate(st_, "DOW", sig1, now)
        check(g == {"ok": False, "reason": "DOW working order already open (1)"}, "N working order -> blocked")
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.limits["room"]["dailyPct"] = 1.5
        g = entry_gate(st_, "DOW", sig1, now)
        check(not g["ok"] and "daily room" in g["reason"], "N daily room < 2 -> blocked")
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.assets["DOW"]["isMarketOpen"] = False
        g = entry_gate(st_, "DOW", sig1, now)
        check(not g["ok"] and "market closed" in g["reason"], "N market closed -> blocked")
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.limits["equity"] = 199124.78 * 0.985
        g = entry_gate(st_, "DOW", sig1, now)
        check(not g["ok"] and "custom daily loss cap" in g["reason"], "N daily loss cap -1.5% -> blocked")
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.limits["status"] = "BREACHED"
        g = entry_gate(st_, "DOW", sig1, now)
        check(not g["ok"] and "not ACTIVE" in g["reason"], "N account BREACHED -> blocked")

        # O) time exit close error -> disabled with message, position still open
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        try_enter(st_, "DOW", sig1, now)
        o = st_["open"]["DOW"]
        orig = fake.dispatch

        def disp_err(tool, args, timeout=HTTP_TIMEOUT_SEC):
            if tool == "e8_position_close":
                fake.calls.append((tool, json.loads(json.dumps(args))))
                raise E8Error("e8_position_close: Market closed")
            return orig(tool, args, timeout)

        e8_call = disp_err
        fake.clock = o["timeExitT"] + 3
        monitor_open(st_, o["timeExitT"] + 3)
        check(bool(st_.get("disabled")) and "time exit close failed (DOW)" in st_["disabled"]["reason"]
              and "DOW" in st_.get("open", {}), "O time exit close error -> disabled, trade still open")

        # P) dry run: enter without orders, monitor books TP from candles
        st_ = fresh(False)
        fake = new_fake(now)
        e8_call = fake.dispatch
        out = try_enter(st_, "DOW", sig1, now)
        o = (st_.get("open") or {}).get("DOW") or {}
        check(out == "dry" and o.get("status") == "dry_open" and fake.count("e8_order_place") == 0 and st_.get("tradesToday") == 1,
              "P dry entry without E8 order")
        fake.candles["DOW"] = _asia_bars(ds) + _post(ds, [(1001.0, 992.0, 997.0), (998.0, 989.5, 990.0)])
        monitor_dry(st_, ds + ASIA_END_SEC + 2 * BAR + 5)
        le = st_.get("lastExit") or {}
        check(not st_.get("open") and le.get("result") == "TP" and le.get("mode") == "dryrun", "P dry TP from candles")

        # Q) handle_bar: signal acted once; earlier signal bar -> skipped; weekend -> no fetch
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        fake.candles["DOW"] = _asia_bars(ds) + _post(ds, [(1001.0, 992.0, 997.0)])
        bar_t = ds + ASIA_END_SEC
        ok_ = handle_bar(st_, bar_t, now)
        check(ok_ is True and st_.get("open", {}).get("DOW", {}).get("type") == "TYP1" and fake.count("e8_order_place") == 1
              and st_.get("lastBarT") == bar_t, "Q handle_bar enters TYP1 on DOW")
        st2 = fresh()
        fake2 = new_fake(now + BAR)
        e8_call = fake2.dispatch
        fake2.candles["DOW"] = _asia_bars(ds) + _post(ds, [(1001.0, 992.0, 997.0)])
        ok2 = handle_bar(st2, bar_t + BAR, now + BAR + 5)
        check(ok2 is True and not st2.get("open") and fake2.count("e8_order_place") == 0 and st2["done"].get("DOW") == ds
              and "earlier bar" in (st2.get("lastSkip") or ""), "Q missed earlier bar -> day marked done, no entry")
        st3 = fresh()
        fake3 = new_fake(now)
        e8_call = fake3.dispatch
        sat = ds + 5 * DAY  # 2026-06-27 Saturday
        ok3 = handle_bar(st3, sat + ASIA_END_SEC, now)
        check(ok3 is True and fake3.count("e8_trade_history") == 0, "Q weekend bar -> no candle fetch")

        # R) startup_reconcile: placing without order id not found -> cleared; exiting -> open again
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        st_["open"] = {"DOW": {"sym": "DOW", "status": "placing", "clientOrderId": "btmm-asia-dow-1", "lots": 0.5, "placedAt": int(now)}}
        startup_reconcile(st_, now)
        check(not st_.get("open") and not st_.get("disabled"), "R reconcile placing not found -> cleared")
        st_ = fresh()
        fake = new_fake(now)
        e8_call = fake.dispatch
        st_["open"] = {"DOW": {"sym": "DOW", "status": "exiting", "clientOrderId": "btmm-asia-dow-1", "lots": 0.5, "placedAt": int(now)}}
        startup_reconcile(st_, now)
        check(st_["open"]["DOW"]["status"] == "open", "R reconcile exiting -> open")
    finally:
        TRADES_DIR, OUT_DIR, LOG_FILE, STATE_FILE, CSV_FILE, LOG_TO_FILE, _ARM, _KEY, e8_call = saved

    print("SELFTEST %s: %d checks passed, %d failed" % ("PASS" if not fails else "FAIL", nok[0], len(fails)))
    return 0 if not fails else 1


def main(argv=None):
    ap = argparse.ArgumentParser(description="Asia range TYP demo bot (E8 SIM demo only, not financial advice)")
    ap.add_argument("--selftest", action="store_true", help="offline rule + fake-E8 tests")
    ap.add_argument("--check", action="store_true", help="read-only E8 link + account check")
    ap.add_argument("--arm", action="store_true", help="send SIM demo orders (default: dry run)")
    ap.add_argument("--status", action="store_true", help="show state files")
    ap.add_argument("--reset-trip", action="store_true", help="clear disabled + losing streak")
    ap.add_argument("--canary", action="store_true", help="one 0.01-lot test trade (needs --arm)")
    a = ap.parse_args(argv)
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
