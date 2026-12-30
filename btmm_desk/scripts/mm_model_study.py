#!/usr/bin/env python3
"""Market Maker Model study (type 1 SMR): backtest on BTCUSD and NSDQ, 2026-12-28.

Knowledge source: three YouTube transcripts in btmm_desk/out/mm_model/:
- Steel NQ, "How Market Maker Models Actually Work (In Depth Look at MMXMs)"
  (video -H7kyB-X5HM): MMXM anatomy = original consolidation (accumulation) ->
  manipulation (liquidity raid) -> distribution / displacement -> low-risk ->
  first stage -> second stage -> smart money reversal (SMR: AMD or three-drive)
  -> flip of the curve -> undo or overlap of the delivery (target: original
  consolidation / opposing liquidity). Discount vs premium of the HTF range.
- Traders Reality, "A Citadel Market Maker Explains How Markets Really Work"
  (video 323k5b7Ivas): a real market maker explains inventory: buy the bid side
  on the way down, offer it out into demand; "vector candles", stopping volume,
  stop runs above highs (BTC 66,427 stop run -> 65,630s). Context, not a
  mechanical pattern.
- ETM FX, "Beat The Smart Money Market Maker Model | BTMM + SMC" (video
  B5B8I5HXQnY): BTMM traps (week open/close, day open/close, session open/close);
  weekly MAAW / WVVM; HTF unmitigated order block + inducement/purge; intraday
  cycle: Asian session accumulation -> London purge of the Asian range ->
  return-to-origin / external-to-external change of character -> entry at an
  order block, breaker or fair value gap -> hold to the New York session.
- "Type 1" (SMR type one): the classic reversal through a liquidity grab and a
  break of structure (type two = rotation through a different shift).

Research only. Not financial advice. No bot, no orders.

Rule code (causal, closed 5m bars, resampled from E8 1m data):
Model 1 "SMR type 1, rolling structure" (all day, weekdays, 5m):
  swing high/low = pivot with k bars on both sides, usable k bars later.
  SHORT: a bar wicks above the latest intact swing high and closes back below
  it (liquidity grab) -> within 12 bars a bar closes below the latest intact
  swing low (break of structure) -> entry (bos / fvg / ob) -> SL = sweep high
  + 10 % of the sweep-to-structure height -> TP nR or time exit. LONG mirror.
Model 2 "Asian range trap + London reversal" (BTMM + SMC intraday):
  Asia range 00:00-07:00 UTC (>= 68 five-minute bars).
  SHORT: London bar wicks above the Asia high and closes below it (purge) ->
  a bar closes below the Asia low (external-to-external change of character)
  -> entry (bos = that close, rto = first bar back inside the range, at the
  Asia low) -> SL = purge high + 10 % of the range -> time exit at 13:00 UTC
  (New York open) or 20:00 UTC, optional nR target. LONG mirror.
Costs: spread once per trade in points: BTCUSD 20 (66.9 sensitivity),
NSDQ 1.3. USD per point per 1.00 lot: BTCUSD 1, NSDQ 5.
Window: 2026-06-22..2026-12-22 UTC, train < 2026-10-01, test >= 2026-10-01.
Full data window also shown (from the first bar of the files).

Outputs: out/mm_model/results_tables.md, out/mm_model/summary.json
Run: python3 btmm_desk/scripts/mm_model_study.py
"""
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
OUT = ROOT / "out" / "mm_model"

BAR = 300
DAY = 86400
EPS = 1e-9
SYMS = ("BTCUSD", "NSDQ")
SPREAD = {"BTCUSD": 20.0, "NSDQ": 1.3}
USD_PER_PT_LOT = {"BTCUSD": 1.0, "NSDQ": 5.0}


def ts(y, m, d, h=0):
    return int(datetime(y, m, d, h, tzinfo=timezone.utc).timestamp())


WIN0, WIN1, SPLIT = ts(2026, 6, 22), ts(2026, 12, 22), ts(2026, 10, 1)


# ---------- data ----------

def resample_5m(m1):
    out = []
    cur = None
    for t, o, h, l, c in m1:
        b = t - t % BAR
        if cur is None or cur[0] != b:
            if cur is not None:
                out.append({"t": cur[0], "o": cur[1], "h": cur[2], "l": cur[3], "c": cur[4]})
            cur = [b, o, h, l, c]
        else:
            if h > cur[2]:
                cur[2] = h
            if l < cur[3]:
                cur[3] = l
            cur[4] = c
    if cur is not None:
        out.append({"t": cur[0], "o": cur[1], "h": cur[2], "l": cur[3], "c": cur[4]})
    return out


def load_bars():
    data = {}
    for sym in SYMS:
        d = json.loads((DATA / ("1m_6m_%s.json" % sym)).read_text())
        rows = d.get("candles") if isinstance(d, dict) else d
        m1 = sorted((int(c["t"]), float(c["o"]), float(c["h"]), float(c["l"]), float(c["c"])) for c in rows)
        data[sym] = {"m1": m1, "bars": resample_5m(m1), "first": m1[0][0], "last": m1[-1][0]}
    return data


# ---------- shared simulation ----------

def simulate(bars, ei, fill, sl, tp, side, spread, hold=None, exit_ts=None):
    """Closed-bar walk from the entry bar. Stop before target inside a bar."""
    n = len(bars)
    if exit_ts is not None:
        tidx = None
        for j in range(ei, n):
            if bars[j]["t"] + BAR == exit_ts:
                tidx = j
                break
            if bars[j]["t"] + BAR > exit_ts:
                break
    else:
        tidx = ei + hold
    if tidx is None or tidx >= n or tidx <= ei:
        return None
    res = px = None
    j = ei
    for j in range(ei, tidx + 1):
        b = bars[j]
        if side == "short":
            stop_hit = b["h"] >= sl
            tgt_hit = tp is not None and b["l"] <= tp
        else:
            stop_hit = b["l"] <= sl
            tgt_hit = tp is not None and b["h"] >= tp
        if stop_hit:
            res, px = "sl", sl
            break
        if tgt_hit:
            res, px = "tp", tp
            break
        if j == tidx:
            res, px = "time", b["c"]
            break
    if res is None:
        return None
    risk = abs(sl - fill)
    if risk <= 0:
        return None
    pts = ((fill - px) if side == "short" else (px - fill)) - spread
    return {"res": res, "exit": px, "exit_idx": j, "exit_t": bars[j]["t"] + BAR, "R": pts / risk,
            "pts": pts, "risk": risk}


# ---------- Model 1: SMR type 1, rolling structure ----------

def gen_candidates(bars, side, k=2, mss_window=12):
    n = len(bars)
    piv_hi = [False] * n
    piv_lo = [False] * n
    for j in range(k, n - k):
        h = bars[j]["h"]
        l = bars[j]["l"]
        okh = okl = True
        for m in range(1, k + 1):
            if bars[j - m]["h"] >= h or bars[j + m]["h"] >= h:
                okh = False
            if bars[j - m]["l"] <= l or bars[j + m]["l"] <= l:
                okl = False
            if not okh and not okl:
                break
        piv_hi[j] = okh
        piv_lo[j] = okl
    out = []
    hi_sw = []  # (pivot index, price) intact swing highs (no close above yet)
    lo_sw = []
    state = None
    for i in range(n):
        j = i - k
        if j >= 0:
            if piv_hi[j]:
                hi_sw.append((j, bars[j]["h"]))
            if piv_lo[j]:
                lo_sw.append((j, bars[j]["l"]))
        b = bars[i]
        h, l, c = b["h"], b["l"], b["c"]
        if side == "short":
            if state is None:
                if hi_sw and lo_sw:
                    sh = hi_sw[-1][1]
                    if h > sh + EPS and c < sh:
                        state = {"i0": i, "ext": h, "level": sh, "sl_ref": lo_sw[-1][1]}
            else:
                if c > state["ext"]:
                    state = None
                elif i - state["i0"] > mss_window:
                    state = None
                else:
                    if h > state["ext"]:
                        state["ext"] = h
                    if lo_sw:
                        state["sl_ref"] = lo_sw[-1][1]
                    if c < state["sl_ref"] - EPS:
                        out.append({"side": "short", "m": i, "sweep_i": state["i0"], "ext": state["ext"],
                                    "level": state["level"], "sl_level": state["sl_ref"]})
                        state = None
            hi_sw = [s for s in hi_sw if s[1] > c]
            lo_sw = [s for s in lo_sw if s[1] < c]
        else:
            if state is None:
                if lo_sw and hi_sw:
                    slv = lo_sw[-1][1]
                    if l < slv - EPS and c > slv:
                        state = {"i0": i, "ext": l, "level": slv, "sl_ref": hi_sw[-1][1]}
            else:
                if c < state["ext"]:
                    state = None
                elif i - state["i0"] > mss_window:
                    state = None
                else:
                    if l < state["ext"]:
                        state["ext"] = l
                    if hi_sw:
                        state["sl_ref"] = hi_sw[-1][1]
                    if c > state["sl_ref"] + EPS:
                        out.append({"side": "long", "m": i, "sweep_i": state["i0"], "ext": state["ext"],
                                    "level": state["level"], "sl_level": state["sl_ref"]})
                        state = None
            hi_sw = [s for s in hi_sw if s[1] > c]
            lo_sw = [s for s in lo_sw if s[1] < c]
    return out


def stop_price(cd, buf):
    if cd["side"] == "short":
        return cd["ext"] + buf * (cd["ext"] - cd["sl_level"])
    return cd["ext"] - buf * (cd["sl_level"] - cd["ext"])


def plan_entry(bars, cd, mode, expiry, sl):
    side = cd["side"]
    m = cd["m"]
    i0 = cd["sweep_i"]
    n = len(bars)
    if mode == "bos":
        return m, bars[m]["c"]
    if mode == "fvg":
        zones = []
        for k in range(max(i0, 0), m - 1):
            a, b2, c2 = bars[k], bars[k + 1], bars[k + 2]
            if side == "short" and a["l"] > c2["h"] + EPS:
                zones.append((c2["h"], a["l"], k + 2))          # (bottom, top, formed at)
            elif side == "long" and a["h"] < c2["l"] - EPS:
                zones.append((a["h"], c2["l"], k + 2))
        if not zones:
            return None
        cm = bars[m]["c"]
        if side == "short":
            ok = [z for z in zones if z[0] > cm + EPS]          # zone above the MSS close
            if not ok:
                return None
            z = min(ok, key=lambda x: x[0])                     # nearest zone above price
        else:
            ok = [z for z in zones if z[1] < cm - EPS]          # zone below the MSS close
            if not ok:
                return None
            z = max(ok, key=lambda x: x[1])                     # nearest zone below price
        for r in range(m + 1, min(m + expiry, n - 1) + 1):
            b = bars[r]
            if side == "short":
                if b["h"] >= sl:
                    return None
                if b["h"] >= z[0]:
                    return r, (z[0] if b["o"] <= z[0] else b["o"])
            else:
                if b["l"] <= sl:
                    return None
                if b["l"] <= z[1]:
                    return r, (z[1] if b["o"] >= z[1] else b["o"])
        return None
    if mode == "ob":
        ob = None
        for k in range(m - 1, i0 - 1, -1):
            b = bars[k]
            if (side == "short" and b["c"] > b["o"]) or (side == "long" and b["c"] < b["o"]):
                ob = b
                break
        if ob is None:
            return None
        for r in range(m + 1, min(m + expiry, n - 1) + 1):
            b = bars[r]
            if side == "short":
                if b["h"] >= sl:
                    return None
                if b["h"] >= ob["l"]:
                    return r, (ob["l"] if b["o"] <= ob["l"] else b["o"])
            else:
                if b["l"] <= sl:
                    return None
                if b["l"] <= ob["h"]:
                    return r, (ob["h"] if b["o"] >= ob["h"] else b["o"])
        return None
    raise ValueError(mode)


_CAND_CACHE = {}
_ATR_CACHE = {}
_PD_CACHE = {}


def atr14(bars, sym):
    if sym in _ATR_CACHE:
        return _ATR_CACHE[sym]
    n = len(bars)
    out = [0.0] * n
    s14 = 0.0
    trs = []
    for i in range(1, n):
        b = bars[i]
        pc = bars[i - 1]["c"]
        tr = max(b["h"] - b["l"], abs(b["h"] - pc), abs(b["l"] - pc))
        trs.append(tr)
        s14 += tr
        if len(trs) > 14:
            s14 -= trs[-15]
        if i >= 14:
            out[i] = s14 / 14.0
    _ATR_CACHE[sym] = out
    return out


def prev_day_levels(bars, sym):
    if sym in _PD_CACHE:
        return _PD_CACHE[sym]
    byday = {}
    for b in bars:
        ds = b["t"] // DAY * DAY
        cur = byday.get(ds)
        if cur is None:
            byday[ds] = [b["h"], b["l"]]
        else:
            if b["h"] > cur[0]:
                cur[0] = b["h"]
            if b["l"] < cur[1]:
                cur[1] = b["l"]
    out = {}
    prev = None
    for ds in sorted(byday):
        if prev is not None and ds - prev <= 4 * DAY:
            out[ds] = (byday[prev][0], byday[prev][1])
        prev = ds
    _PD_CACHE[sym] = out
    return out


def run_model1(bars, sym, spread, entry_mode, tp_r, k=2, mss_window=12, expiry=12, hold=24, buf=0.10,
               sides=("short", "long"), sess=None, level_filter=None, min_leg_atr=0.0):
    key = (sym, k, mss_window)
    if key not in _CAND_CACHE:
        cc = []
        for s in ("short", "long"):
            cc += gen_candidates(bars, s, k, mss_window)
        cc.sort(key=lambda c: (c["m"], 0 if c["side"] == "short" else 1))
        _CAND_CACHE[key] = cc
    cands = _CAND_CACHE[key]
    atr = atr14(bars, sym) if min_leg_atr > 0 else None
    pdl = prev_day_levels(bars, sym) if level_filter == "pd" else None
    trades = []
    busy_until = -1
    for cd in cands:
        m = cd["m"]
        if m <= busy_until:
            continue
        side = cd["side"]
        if side not in sides:
            continue
        if sess is not None:
            ts0 = bars[cd["sweep_i"]]["t"]
            tm = bars[m]["t"]
            ds_m = tm // DAY * DAY
            if ts0 // DAY * DAY != ds_m:
                continue
            if not (sess[0] <= ts0 - ds_m < sess[1] and sess[0] <= tm - ds_m < sess[1]):
                continue
        if level_filter == "pd":
            lv = pdl.get(bars[m]["t"] // DAY * DAY)
            if not lv:
                continue
            if side == "short" and not cd["ext"] > lv[0] + EPS:
                continue
            if side == "long" and not cd["ext"] < lv[1] - EPS:
                continue
        if min_leg_atr > 0:
            leg = (cd["ext"] - cd["sl_level"]) if side == "short" else (cd["sl_level"] - cd["ext"])
            a = atr[cd["sweep_i"]]
            if a <= 0 or leg < min_leg_atr * a:
                continue
        sl = stop_price(cd, buf)
        pl = plan_entry(bars, cd, entry_mode, expiry, sl)
        if not pl:
            continue
        ei, fill = pl
        if side == "short":
            if not fill < sl:
                continue
            tp = fill - tp_r * (sl - fill) if tp_r else None
        else:
            if not fill > sl:
                continue
            tp = fill + tp_r * (fill - sl) if tp_r else None
        sim = simulate(bars, ei, fill, sl, tp, side, spread, hold=hold)
        if not sim:
            continue
        trades.append({"sym": sym, "side": side, "entry_mode": entry_mode, "ds": bars[ei]["t"] // DAY * DAY,
                       "t_sig": bars[m]["t"], "t_entry": bars[ei]["t"], "t_exit": sim["exit_t"], "fill": fill,
                       "sl": sl, "tp": tp, "res": sim["res"], "R": sim["R"], "pts": sim["pts"],
                       "risk": sim["risk"], "sweep_i": cd["sweep_i"]})
        busy_until = sim["exit_idx"]
    return trades


# ---------- Model 2: Asian range trap + London reversal ----------

def model2_day(bars, idx0, idx1, ds, entry_mode, exit_mode, tp_r, spread, buf=0.10, expiry=12,
               purge_close_inside=True):
    asia = [bars[i] for i in range(idx0, idx1) if bars[i]["t"] < ds + 7 * 3600]
    if len(asia) < 68:
        return None
    H = max(b["h"] for b in asia)
    L = min(b["l"] for b in asia)
    rng = H - L
    if rng <= 0:
        return None
    end_entry = ds + 12 * 3600 + 1800
    exit_ts = ds + (13 * 3600 if exit_mode == "ny_open" else 20 * 3600)
    plans = []
    for side in ("short", "long"):
        # purge + change of character inside the London window
        p = None
        m = None
        for i in range(idx0, idx1):
            b = bars[i]
            if b["t"] < ds + 7 * 3600:
                continue
            if b["t"] >= end_entry:
                break
            if p is None:
                if side == "short" and b["h"] > H + EPS and (b["c"] < H or not purge_close_inside):
                    p = {"i": i, "ext": b["h"]}
                elif side == "long" and b["l"] < L - EPS and (b["c"] > L or not purge_close_inside):
                    p = {"i": i, "ext": b["l"]}
            if p is not None:
                if (side == "short" and b["c"] < L - EPS) or (side == "long" and b["c"] > H + EPS):
                    m = i
                    break
        if p is None or m is None:
            continue
        sl = (p["ext"] + buf * rng) if side == "short" else (p["ext"] - buf * rng)
        if entry_mode == "bos":
            ei, fill = m, bars[m]["c"]
        elif entry_mode == "rto":
            ei = fill = None
            for r in range(m + 1, min(m + expiry, idx1 - 1) + 1):
                b = bars[r]
                if b["t"] >= end_entry:
                    break
                if side == "short":
                    if b["h"] >= sl:
                        break
                    if b["h"] >= L:
                        ei, fill = r, (L if b["o"] <= L else b["o"])
                        break
                else:
                    if b["l"] <= sl:
                        break
                    if b["l"] <= H:
                        ei, fill = r, (H if b["o"] >= H else b["o"])
                        break
            if ei is None:
                continue
        else:
            raise ValueError(entry_mode)
        if side == "short":
            if not fill < sl:
                continue
            tp = fill - tp_r * (sl - fill) if tp_r else None
        else:
            if not fill > sl:
                continue
            tp = fill + tp_r * (fill - sl) if tp_r else None
        sim = simulate(bars, ei, fill, sl, tp, side, spread, hold=None, exit_ts=exit_ts)
        if not sim:
            continue
        plans.append({"sym": "", "side": side, "entry_mode": entry_mode, "exit_mode": exit_mode, "ds": ds,
                      "t_sig": bars[m]["t"], "t_entry": bars[ei]["t"], "t_exit": sim["exit_t"], "fill": fill,
                      "sl": sl, "tp": tp, "res": sim["res"], "R": sim["R"], "pts": sim["pts"], "risk": sim["risk"],
                      "ei": ei, "H": H, "L": L})
    if not plans:
        return None
    plans.sort(key=lambda x: (x["ei"], 0 if x["side"] == "short" else 1))
    best = plans[0]
    best.pop("ei", None)
    return best


def run_model2(bars, sym, spread, entry_mode, exit_mode, tp_r, buf=0.10, expiry=12, purge_close_inside=True):
    n = len(bars)
    byday = defaultdict(list)
    for i, b in enumerate(bars):
        byday[b["t"] // DAY * DAY].append(i)
    trades = []
    for ds in sorted(byday):
        if datetime.fromtimestamp(ds, timezone.utc).weekday() >= 5:
            continue
        idx = byday[ds]
        idx0, idx1 = idx[0], idx[-1] + 1
        tr = model2_day(bars, idx0, idx1, ds, entry_mode, exit_mode, tp_r, spread, buf, expiry, purge_close_inside)
        if tr:
            tr["sym"] = sym
            trades.append(tr)
    return trades


# ---------- stats and tables ----------

def stats(trades):
    out = {"n": len(trades)}
    if not trades:
        return out
    rs = [t["R"] for t in trades]
    gp = sum(r for r in rs if r > 0)
    gl = -sum(r for r in rs if r < 0)
    ml = mc = 0
    for r in rs:
        if r <= 0:
            mc += 1
            ml = max(ml, mc)
        else:
            mc = 0
    out.update({"win": round(100.0 * sum(1 for r in rs if r > 0) / len(rs), 1),
                "avg": round(sum(rs) / len(rs), 3), "sum": round(sum(rs), 1),
                "pf": round(gp / gl, 2) if gl > 0 else 0.0,
                "tp": sum(1 for t in trades if t["res"] == "tp"), "sl": sum(1 for t in trades if t["res"] == "sl"),
                "time": sum(1 for t in trades if t["res"] == "time"), "maxLoseRun": ml,
                "avgRiskPts": round(sum(t["risk"] for t in trades) / len(trades), 2),
                "avgPts": round(sum(t["pts"] for t in trades) / len(trades), 2)})
    return out


def line(label, s):
    if not s["n"]:
        return "| %s | 0 | - | - | - | - | - | - |" % label
    return "| %s | %d | %.1f%% | %+.3f | %+.1f | %.2f | %d/%d/%d | %d |" % (
        label, s["n"], s["win"], s["avg"], s["sum"], s["pf"], s["tp"], s["sl"], s["time"], s["maxLoseRun"])


HDR = ("| group | n | win | avgR | sumR | PF | TP/SL/time | max losing run |\n"
       "|---|---|---|---|---|---|---|---|")
HDR2 = ("| group | n | win | avgR | sumR | PF | TP/SL/time | max losing run | avg risk pts | avg pts |\n"
        "|---|---|---|---|---|---|---|---|---|---|")


def line2(label, s):
    if not s["n"]:
        return "| %s | 0 | - | - | - | - | - | - | - | - |" % label
    return line(label, s) + " %.2f | %+.2f |" % (s["avgRiskPts"], s["avgPts"])


def in_win(trades, a, b):
    return [t for t in trades if a <= t["ds"] < b]


def month_split(trades):
    bym = defaultdict(list)
    for t in trades:
        bym[datetime.fromtimestamp(t["ds"], timezone.utc).strftime("%Y-%m")].append(t)
    return {k: stats(v) for k, v in sorted(bym.items())}


def full_block(trades, split=True):
    b = {"all": stats(trades),
         "short": stats([t for t in trades if t["side"] == "short"]),
         "long": stats([t for t in trades if t["side"] == "long"]),
         "months": month_split(trades)}
    if split:
        b["train"] = stats([t for t in trades if t["ds"] < SPLIT])
        b["test"] = stats([t for t in trades if t["ds"] >= SPLIT])
    return b


def table_block(trades, split=True):
    L = [HDR, line("**ALL**", stats(trades))]
    if split:
        L.append(line("train (< 2026-10-01)", stats([t for t in trades if t["ds"] < SPLIT])))
        L.append(line("test (>= 2026-10-01)", stats([t for t in trades if t["ds"] >= SPLIT])))
    L.append(line("short only", stats([t for t in trades if t["side"] == "short"])))
    L.append(line("long only", stats([t for t in trades if t["side"] == "long"])))
    return L


def months_table(trades):
    L = [HDR]
    for k, v in month_split(trades).items():
        L.append(line(k, v))
    return L


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = load_bars()
    T = []
    A = T.append
    A("# Market Maker Model (type 1 SMR) backtest tables (auto-generated)")
    A("")
    A("Generated %s UTC by btmm_desk/scripts/mm_model_study.py" % datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
    A("")
    A("Data: E8 1-minute candles resampled to 5m, closed bars only, weekdays.")
    for sym in SYMS:
        d = data[sym]
        A("- %s: %d five-minute bars, %s .. %s UTC (1m: %d bars)" % (
            sym, len(d["bars"]), datetime.fromtimestamp(d["bars"][0]["t"], timezone.utc).strftime("%Y-%m-%d %H:%M"),
            datetime.fromtimestamp(d["bars"][-1]["t"] + BAR, timezone.utc).strftime("%Y-%m-%d %H:%M"), len(d["m1"])))
    A("")
    A("Main window: 2026-06-22..2026-12-22 UTC. Cost: spread once per trade (BTCUSD 20 pts, NSDQ 1.3 pts).")
    A("")
    summary = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "spread": SPREAD,
               "model1": {}, "model2": {}, "sensitivity": {}}

    # ---- Model 1 ----
    A("## Model 1: SMR type 1 (sweep of a swing, break of structure) - 5m, all day")
    A("")
    summary["model1"] = {}
    m1_trades = {}
    for entry_mode in ("bos", "fvg", "ob"):
        for tp_r in (1.0, 2.0):
            key = "%s_tp%g" % (entry_mode, tp_r)
            summary["model1"][key] = {}
            A("### Entry %s, target %gR (stop = sweep extreme + 10%% of the sweep-to-structure leg, time exit 24 bars)" % (
                entry_mode.upper(), tp_r))
            A("")
            for sym in SYMS:
                tr = in_win(run_model1(data[sym]["bars"], sym, SPREAD[sym], entry_mode, tp_r), WIN0, WIN1)
                m1_trades[(key, sym)] = tr
                summary["model1"][key][sym] = full_block(tr)
                A("**%s** - %s" % (sym, line("", stats(tr)).strip("| ").replace("  ", " ")))
                A("")
                A("\n".join(table_block(tr)))
                A("")
    # monthly tables for the primary variants
    for key in ("bos_tp2", "fvg_tp2", "ob_tp2"):
        A("### Months: %s" % key)
        A("")
        for sym in SYMS:
            A("**%s**" % sym)
            A("")
            A("\n".join(months_table(m1_trades[(key, sym)])))
            A("")

    # BTCUSD spread sensitivity (66.9 = 2026-12-28 live quote)
    for key in ("bos_tp2", "fvg_tp2", "ob_tp2"):
        tr = in_win(run_model1(data["BTCUSD"]["bars"], "BTCUSD", 66.9, key.split("_")[0], 2.0), WIN0, WIN1)
        summary["model1"].setdefault(key + "_btc_spread66.9", {})["BTCUSD"] = stats(tr)
        A("BTCUSD %s at spread 66.9: %s" % (key, line("", stats(tr)).strip("| ")))
        A("")

    # full data window
    A("### Full data window (from the first bar of each file to 2026-12-23), tp2")
    A("")
    for key in ("bos_tp2", "fvg_tp2", "ob_tp2"):
        for sym in SYMS:
            d = data[sym]
            tr = [t for t in run_model1(d["bars"], sym, SPREAD[sym], key.split("_")[0], 2.0)]
            summary["model1"].setdefault(key + "_full", {})[sym] = stats(tr)
            A("%s %s: %s" % (sym, key, line("", stats(tr)).strip("| ")))
        A("")

    # filter table for Model 1 (tp 2R, k=2, mss 12, hold 24, expiry 12)
    A("## Model 1 filters (tp 2R, pivot 2, mss window 12, hold 24 bars)")
    A("")
    A("leg = sweep extreme minus the broken structure level; ATR = ATR(14) on 5m at the sweep bar;")
    A("PDH/PDL = previous trading day high / low.")
    A("")
    A("| entry | filter | BTCUSD n / avgR / PF | NSDQ n / avgR / PF |")
    A("|---|---|---|---|")
    filters = [
        ("base (all day)", {}),
        ("signal in London 07:00-12:30", {"sess": (7 * 3600, 12 * 3600 + 1800)}),
        ("signal in NY AM 13:00-17:00", {"sess": (13 * 3600, 17 * 3600)}),
        ("sweep takes PDH/PDL", {"level_filter": "pd"}),
        ("leg >= 1.0 ATR", {"min_leg_atr": 1.0}),
        ("leg >= 2.0 ATR", {"min_leg_atr": 2.0}),
        ("London + sweep takes PDH/PDL", {"sess": (7 * 3600, 12 * 3600 + 1800), "level_filter": "pd"}),
        ("London + leg >= 1.0 ATR", {"sess": (7 * 3600, 12 * 3600 + 1800), "min_leg_atr": 1.0}),
    ]
    summary["sensitivity"] = {}
    for entry_mode in ("bos", "fvg", "ob"):
        for label, kw in filters:
            row = []
            srec = {}
            for sym in SYMS:
                tr = in_win(run_model1(data[sym]["bars"], sym, SPREAD[sym], entry_mode, 2.0, **kw), WIN0, WIN1)
                st_ = stats(tr)
                srec[sym] = st_
                row.append("%d / %+.3f / %.2f" % (st_["n"], st_.get("avg", 0.0), st_.get("pf", 0.0)))
            summary["sensitivity"]["%s_%s" % (entry_mode, label)] = srec
            A("| %s | %s | %s | %s |" % (entry_mode, label, row[0], row[1]))
    A("")
    A("Gross (zero spread) check, base filters, tp 1R and 2R, main window:")
    A("")
    A("| entry | tpR | BTCUSD n / avgR / PF | NSDQ n / avgR / PF |")
    A("|---|---|---|---|")
    gross = {}
    for entry_mode in ("bos", "fvg", "ob"):
        for tp_r in (1.0, 2.0):
            row = []
            g = {}
            for sym in SYMS:
                tr = in_win(run_model1(data[sym]["bars"], sym, 0.0, entry_mode, tp_r), WIN0, WIN1)
                st_ = stats(tr)
                g[sym] = st_
                row.append("%d / %+.3f / %.2f" % (st_["n"], st_.get("avg", 0.0), st_.get("pf", 0.0)))
            gross["%s_tp%g" % (entry_mode, tp_r)] = g
            A("| %s | %g | %s | %s |" % (entry_mode, tp_r, row[0], row[1]))
    summary["gross"] = gross
    A("")
    A("Parameter grid (base filters, tp 2R, main window): entry, pivot k, mss window, hold -> avgR / PF")
    A("")
    A("| entry | k | mss window | hold | BTCUSD n / avgR / PF | NSDQ n / avgR / PF |")
    A("|---|---|---|---|---|---|")
    for entry_mode in ("bos", "fvg", "ob"):
        for k in (2, 3):
            for mw in (6, 12, 18):
                for hold in (12, 24, 48):
                    row = []
                    srec = {}
                    for sym in SYMS:
                        tr = in_win(run_model1(data[sym]["bars"], sym, SPREAD[sym], entry_mode, 2.0, k=k,
                                               mss_window=mw, hold=hold), WIN0, WIN1)
                        st_ = stats(tr)
                        srec[sym] = st_
                        row.append("%d / %+.3f / %.2f" % (st_["n"], st_.get("avg", 0.0), st_.get("pf", 0.0)))
                    summary["sensitivity"]["grid_%s_k%d_w%d_h%d" % (entry_mode, k, mw, hold)] = srec
                    A("| %s | %d | %d | %d | %s | %s |" % (entry_mode, k, mw, hold, row[0], row[1]))
    A("")

    # ---- Model 2 ----
    A("## Model 2: Asian range trap + London reversal (BTMM + SMC intraday)")
    A("")
    A("Asia range 00:00-07:00 UTC (>= 68 bars); purge and change of character in London 07:00-12:30 UTC;")
    A("stop = purge extreme + 10 % of the range; one trade per symbol per day.")
    A("")
    summary["model2"] = {}
    for strict in (True, False):
        for entry_mode in ("bos", "rto"):
            for exit_mode in ("ny_open", "ny_end"):
                for tp_r in (None, 2.0):
                    key = "%s_%s_%s_%s" % (entry_mode, exit_mode, ("tp%g" % tp_r) if tp_r else "noTP",
                                            "strict" if strict else "loose")
                    A("### Entry %s, exit %s, target %s, purge %s" % (
                        entry_mode.upper(), "13:00 UTC (NY open)" if exit_mode == "ny_open" else "20:00 UTC (NY end)",
                        ("%gR" % tp_r) if tp_r else "none (time exit only)",
                        "bar closes back inside the range" if strict else "any touch of the extreme"))
                    A("")
                    summary["model2"][key] = {}
                    for sym in SYMS:
                        tr = in_win(run_model2(data[sym]["bars"], sym, SPREAD[sym], entry_mode, exit_mode, tp_r,
                                               purge_close_inside=strict), WIN0, WIN1)
                        summary["model2"][key][sym] = full_block(tr)
                        A("**%s**" % sym)
                        A("")
                        A("\n".join(table_block(tr)))
                        A("")

    # ---- summary print ----
    # ---- post-hoc lead check: NSDQ shorts only, FVG retrace, 1R ----
    A("## Lead check: NSDQ shorts only, FVG entry, 1R (post-hoc slice)")
    A("")
    A("| test | n / win / avgR / PF / train avgR / test avgR |")
    A("|---|---|")
    lead = {}
    lead_cases = [
        ("base (spread 1.3)", {}, 1.3, WIN0, WIN1, True),
        ("full data window", {}, 1.3, 0, 10 ** 12, True),
        ("cost x2 (spread 2.6)", {}, 2.6, WIN0, WIN1, True),
        ("hold 12", {"hold": 12}, 1.3, WIN0, WIN1, True),
        ("hold 48", {"hold": 48}, 1.3, WIN0, WIN1, True),
        ("pivot k=3", {"k": 3}, 1.3, WIN0, WIN1, True),
        ("tp 1.5R", {"tp_r": 1.5}, 1.3, WIN0, WIN1, False),
        ("tp 2R", {"tp_r": 2.0}, 1.3, WIN0, WIN1, False),
    ]
    for label, kw, sp, lo, hi, is_base in lead_cases:
        if is_base:
            tr = run_model1(data["NSDQ"]["bars"], "NSDQ", sp, "fvg", 1.0, sides=("short",), **kw)
        else:
            tr = run_model1(data["NSDQ"]["bars"], "NSDQ", sp, "fvg", kw["tp_r"], sides=("short",))
        tr = in_win(tr, lo, hi)
        st_ = stats(tr)
        trn = stats([x for x in tr if x["ds"] < SPLIT])
        tst = stats([x for x in tr if x["ds"] >= SPLIT])
        rec = dict(st_)
        rec["train"] = trn
        rec["test"] = tst
        lead[label] = rec
        A("| %s | %d / %.1f%% / %+.3f / %.2f / %+.3f / %+.3f |" % (
            label, st_["n"], st_["win"], st_.get("avg", 0.0), st_.get("pf", 0.0),
            trn.get("avg", 0.0), tst.get("avg", 0.0)))
    summary["lead_nsdq_short_fvg_tp1"] = lead
    tr = in_win(run_model1(data["NSDQ"]["bars"], "NSDQ", 1.3, "fvg", 1.0, sides=("short",)), WIN0, WIN1)
    A("")
    A("\n".join(months_table(tr)))
    A("")

    (OUT / "results_tables.md").write_text("\n".join(T) + "\n")
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")

    def g(d, k):
        return d.get(k) or {}

    print("== MODEL 1 (main window) ==")
    for key, d in summary["model1"].items():
        if key.endswith("_full") or "spread" in key:
            continue
        for sym in SYMS:
            s = g(d, sym).get("all") or {}
            if s.get("n"):
                tr_ = g(g(d, sym), "train")
                te_ = g(g(d, sym), "test")
                print("  %-8s %-7s n=%3d win=%5.1f%% avgR=%+.3f PF=%.2f | train %+.3f (n=%d) test %+.3f (n=%d) | short %+.3f long %+.3f" % (
                    key, sym, s["n"], s["win"], s["avg"], s["pf"], tr_.get("avg", 0.0), tr_.get("n", 0),
                    te_.get("avg", 0.0), te_.get("n", 0), g(g(d, sym), "short").get("avg", 0.0), g(g(d, sym), "long").get("avg", 0.0)))
    print("== MODEL 2 (main window) ==")
    for key, d in summary["model2"].items():
        for sym in SYMS:
            s = g(d, sym).get("all") or {}
            if s.get("n"):
                tr_ = g(g(d, sym), "train")
                te_ = g(g(d, sym), "test")
                print("  %-22s %-6s n=%3d win=%5.1f%% avgR=%+.3f PF=%.2f | train %+.3f (n=%d) test %+.3f (n=%d) | short %+.3f long %+.3f" % (
                    key, sym, s["n"], s["win"], s["avg"], s["pf"], tr_.get("avg", 0.0), tr_.get("n", 0),
                    te_.get("avg", 0.0), te_.get("n", 0), g(g(d, sym), "short").get("avg", 0.0), g(g(d, sym), "long").get("avg", 0.0)))
    print("wrote out/mm_model/results_tables.md and summary.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
