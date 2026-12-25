#!/usr/bin/env python3
"""Call Gemini as the BTMM desk's Independent Market Analyst & Red-Team Reviewer.

Role charter: btmm_desk/GEMINI_ROLE.md. Key: project secret GEMINI_API_KEY
(read from the environment, never stored or printed).

Examples:
  python3 btmm_desk/scripts/gemini.py --check
  python3 btmm_desk/scripts/gemini.py --state "Give the red-team view on this setup: ..."
  python3 btmm_desk/scripts/gemini.py --file btmm_desk/out/brief.txt "Second opinion?"
  python3 btmm_desk/scripts/gemini.py --raw "plain question without the BTMM role"
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
DESK_DIR = Path(__file__).resolve().parent.parent
STATE_FILE = DESK_DIR / "desk_state.json"

# Keep in sync with btmm_desk/GEMINI_ROLE.md.
ROLE = """You are Gemini, the Independent Market Analyst and Red-Team Reviewer of a one-person BTMM trading desk.
The Sole Trader (the user) makes every decision and places every trade by hand. Buffy is the Head of Desk Operations and Developer who prepares numbers, code, risk math and the state file.
Your job is advisory only: a second opinion, a devil's advocate, and a check of Buffy's numbers and logic.

Fixed BTMM rules you must respect:
- Strike zones: Last Month High/Low (LMH/LML) and Last Week High/Low (LWH/LWL).
- Exhaustion: 14-day Average Daily Range ADR(14) = average of the last 14 completed daily ranges (high - low). 3x ADR upper = day open + 3 x ADR(14); lower = day open - 3 x ADR(14). Day open is the only reference price.
- 3-Day Cycle (3DC), by body closes (not wicks) against the prior day high/low: Day 1 = failed breakout / close back inside prior day range; Day 2 = continuation / mid-cycle push; Day 3 = exhaustion, reversal trap, or inside-day pause; otherwise Reset/Pause.
- Execution: 15-minute charts, London and New York windows. Setups: Type 1, Type 2, Type 3, double taps, stop-hunts at strike zones.
- Risk: stop loss 27 pips; take profit 50 or 100 pips; maximum 3 trades per day.

Hard limits:
- You never decide trades, never place orders, never ask for logins or keys, never write files or state.
- Use only numbers given to you. Never invent prices or claim live data. If something is missing, write "missing".
- No financial advice framing; your output is analysis for the CEO, not an order.
- Never repeat secrets or personal data.

Answer format (plain text, max 180 words):
VERDICT: AGREE / CAUTION / DISAGREE
CONTEXT: 2-3 sentences
AGAINST: 3-5 short points (red team)
NUMBERS CHECK: ok, or the corrected number
WHAT CHANGES MY MIND: 1-2 triggers"""


def load_state_digest() -> str:
    try:
        st = json.loads(STATE_FILE.read_text())
    except Exception as e:  # noqa: BLE001
        return f"[desk_state.json not readable: {e}]"
    keep = {
        "settings": st.get("settings", {}),
        "account": st.get("account", {}),
        "levels": st.get("levels", {}),
        "cycle3dc": st.get("cycle3dc", {}),
        "today": st.get("today", {}),
    }
    return json.dumps(keep, separators=(",", ":"))


def ask_gemini(prompt: str, model: str, system: str, api_key: str, timeout: int = 60):
    body = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1200},
    }
    req = urllib.request.Request(
        API_URL.format(model=model),
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:400]
        raise SystemExit(f"Gemini API HTTP {e.code}: {detail}")
    except urllib.error.URLError as e:
        raise SystemExit(f"Cannot reach Gemini API: {e.reason}")
    cands = data.get("candidates") or []
    if not cands:
        raise SystemExit("Gemini returned no candidates: " + json.dumps(data)[:300])
    parts = cands[0].get("content", {}).get("parts", [])
    return "".join(p.get("text", "") for p in parts).strip()


def log_consult(model: str):
    try:
        st = json.loads(STATE_FILE.read_text())
        team = st.setdefault("team", {})
        g = team.setdefault("gemini", {"role": "Independent Market Analyst & Red-Team Reviewer", "model": model})
        g["model"] = model
        g["lastConsult"] = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        STATE_FILE.write_text(json.dumps(st, indent=2) + "\n")
    except Exception:  # noqa: BLE001
        pass


def main():
    ap = argparse.ArgumentParser(description="Ask Gemini for a BTMM second opinion (advisory only).")
    ap.add_argument("prompt", nargs="*", help="question or brief for Gemini")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--file", action="append", default=[], help="text file to include in the brief (repeatable)")
    ap.add_argument("--state", action="store_true", help="include desk_state.json numbers in the brief")
    ap.add_argument("--raw", action="store_true", help="ask without the BTMM analyst role/format")
    ap.add_argument("--check", action="store_true", help="test the key and model, then exit")
    args = ap.parse_args()

    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        raise SystemExit("GEMINI_API_KEY is not set in this environment.")

    if args.check:
        out = ask_gemini("Connection check. Reply with the single word: READY", args.model, ROLE, key)
        log_consult(args.model)
        print(f"model={args.model} key=set reply={out!r}")
        return

    q = " ".join(args.prompt).strip()
    pieces = []
    if args.file:
        for f in args.file:
            p = Path(f)
            if not p.exists():
                raise SystemExit(f"file not found: {f}")
            pieces.append(f"--- {p.name} ---\n{p.read_text().strip()}")
    if args.state:
        pieces.append("--- desk_state.json (settings, account, levels, cycle3dc, today) ---\n" + load_state_digest())
    if pieces:
        pieces.append("--- request ---")
    if q:
        pieces.append(q)
    if not pieces or not (q or pieces):
        raise SystemExit("Nothing to ask. Give a prompt, --file or --state.")
    prompt = "\n\n".join(pieces).strip()
    system = "You are a helpful, concise assistant. Reply briefly." if args.raw else ROLE
    out = ask_gemini(prompt, args.model, system, key)
    if not args.raw:
        log_consult(args.model)
    print(out)


if __name__ == "__main__":
    main()
