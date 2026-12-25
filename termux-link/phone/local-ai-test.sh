#!/data/data/com.termux/files/usr/bin/sh
# BTMMHACK: on-device small language model test (Termux, no root).
# Test only: changes nothing in the server, the widgets or the pages. Not financial advice.
#
# 1. Install llama.cpp: the Termux package llama-cpp gives llama-server; if the
#    package is missing, build llama-server from source (10-30 min).
# 2. Download a small 4-bit GGUF model and check sha256: Qwen3.5-2B Q4_K_M
#    (1.28 GB) or Qwen3-1.7B Q4_K_M (1.11 GB). When free RAM is below 2.6 GB
#    the 1.7B model is tried first (safer on the phone: the server, the widgets
#    and Termux also live in the same 7 GB). A model that does not load, e.g.
#    unknown model type in an older llama.cpp, is skipped for the other one.
#    Smaller models in the list: Qwen3.5-0.8B Q4_K_M (0.53 GB), Qwen3-0.6B
#    Q4_K_M (0.40 GB), SmolLM2-360M Q4_K_M (0.27 GB).
#    Usage: sh ~/local-ai/local-ai-test.sh [model]
#      model = qwen3.5-0.8b | qwen3-0.6b | smollm2-360m | qwen3-1.7b |
#              qwen3.5-2b | all   (no argument: 2B or 1.7B by free RAM)
# 3. Start llama-server on 127.0.0.1:8089 (CPU only, nproc threads max 4, 2048
#    token context, thinking off) and measure:
#      - free RAM before load, after load, after stop (MemAvailable) and the
#        server process RSS (VmRSS); --load-mode none (no mmap) only when free
#        RAM is 2.8 GB or more, else the default mmap load;
#      - test 1: tiny JSON answer ({"ok":true});
#      - test 2: a BTMM-style brief with a JSON answer (bias, setup, prob, tp, sl);
#      - test 3: long prompt (~1,800 tokens, 40 candle lines) + tiny JSON answer (read speed).
# 4. Stop the server, write the key numbers to ~/local-ai/test-result.txt.
#
# Run on the phone in the background:
#   nohup sh ~/local-ai/local-ai-test.sh > ~/local-ai/run.log 2>&1 < /dev/null &
# Full log: ~/local-ai/test.log; llama-server log: ~/local-ai/server-<model>.log.
set -u

BASE="$HOME/local-ai"
MODELS="$BASE/models"
LOG="$BASE/test.log"
RES="$BASE/test-result.txt"
PORT=8089
THREADS=$(nproc 2>/dev/null || echo 4)
[ "$THREADS" -gt 4 ] 2>/dev/null && THREADS=4
CTX=2048
mkdir -p "$MODELS"
: > "$LOG"
: > "$RES"

log() { printf '%s\n' "$*" | tee -a "$LOG"; }
res() { printf '%s\n' "$*" >> "$RES"; printf '%s\n' "$*" >> "$LOG"; }
now() { date +%s; }
mem_mb() { awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0; }

T0=$(now)
log "== BTMMHACK local AI test $(date -u +%Y-%m-%dT%H:%M:%SZ) =="
CORES=$(nproc 2>/dev/null || echo "?")
MEM_TOTAL=$(awk '/^MemTotal:/{printf "%.0f", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)
DISK_GB=$(df -k "$HOME" 2>/dev/null | awk 'NR==2{printf "%.1f", $4/1048576}')
res "when_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
res "arch=$(uname -m) cores=$CORES ram_total_mb=$MEM_TOTAL disk_free_home_gb=$DISK_GB node=$(node -v 2>/dev/null || echo none)"
res "ram_free_before_mb=$(mem_mb)"
log "arch=$(uname -m) cores=$CORES ram_total=${MEM_TOTAL}MB disk_free_home=${DISK_GB}GB"

# The test port must be free (stop a server left from an older run).
if curl -fsS -m 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
  log "port $PORT is busy: stopping the old llama-server"
  pkill -f "llama-server.*--port $PORT" 2>/dev/null
  sleep 2
fi

# ---- 1. tools and llama.cpp ----
NEED=""
command -v curl >/dev/null 2>&1 || NEED="$NEED curl"
command -v sha256sum >/dev/null 2>&1 || NEED="$NEED coreutils"
if [ -n "$NEED" ]; then
  log "installing:$NEED"
  pkg update -y < /dev/null >> "$LOG" 2>&1
  pkg install -y $NEED < /dev/null >> "$LOG" 2>&1
fi

LLAMA=""
if command -v llama-server >/dev/null 2>&1; then LLAMA=$(command -v llama-server); fi
if [ -z "$LLAMA" ]; then
  log "installing the Termux package llama-cpp (gives llama-server + llama-cli)"
  pkg update -y < /dev/null >> "$LOG" 2>&1
  pkg install -y llama-cpp < /dev/null >> "$LOG" 2>&1
  if command -v llama-server >/dev/null 2>&1; then LLAMA=$(command -v llama-server); fi
fi
if [ -z "$LLAMA" ]; then
  log "no llama-cpp package: building llama-server from source (10-30 min)"
  pkg install -y git cmake ninja clang libandroid-spawn < /dev/null >> "$LOG" 2>&1
  if [ ! -d "$BASE/llama.cpp/.git" ]; then
    git clone --depth 1 https://github.com/ggml-org/llama.cpp "$BASE/llama.cpp" >> "$LOG" 2>&1
  fi
  if [ -d "$BASE/llama.cpp" ]; then
    ( cd "$BASE/llama.cpp" && cmake -B build -DCMAKE_BUILD_TYPE=Release -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DGGML_OPENMP=OFF >> "$LOG" 2>&1 \
        && cmake --build build -j 4 --target llama-server >> "$LOG" 2>&1 )
    [ -x "$BASE/llama.cpp/build/bin/llama-server" ] && LLAMA="$BASE/llama.cpp/build/bin/llama-server"
  fi
fi
if [ -z "$LLAMA" ]; then
  res "result=FAILED no llama-server (see $LOG)"
  log "FAILED: no llama-server"
  exit 1
fi
LVER=$("$LLAMA" --version 2>&1 | head -1)
res "llama_server=$LLAMA"
res "llama_version=$LVER"
log "llama-server: $LLAMA ($LVER)"

# Thinking off (Qwen3 / Qwen3.5) and RAM measurement flags, by what this build knows.
# llama.cpp v1.2.0 (build 13710): --reasoning off / --reasoning-budget 0, --load-mode none.
# Older builds: --no-mmap, no --reasoning off.
HELP=$("$LLAMA" --help 2>&1)
EXTRA=""
printf '%s\n' "$HELP" | grep -q -- '--reasoning-budget' && EXTRA="$EXTRA --reasoning-budget 0"
printf '%s\n' "$HELP" | grep -q -- '--reasoning \[' && EXTRA="$EXTRA --reasoning off"
# No mmap gives the true RAM cost, but needs headroom: use it only with 2.8 GB+ free.
LOADF=""
if [ "$(mem_mb)" -ge 2800 ]; then
  if printf '%s\n' "$HELP" | grep -q -- '--load-mode'; then LOADF="--load-mode none"
    elif printf '%s\n' "$HELP" | grep -q -- '--no-mmap'; then LOADF="--no-mmap"; fi
fi
log "extra flags: ${EXTRA:-none}; load: ${LOADF:-mmap (default)}"

# ---- helpers: response summary + request bodies ----
cat > "$BASE/summ.js" <<'EOF'
const fs = require('fs');
const file = process.argv[2], wall = process.argv[3] || '?';
let line = 'parse_error';
try {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d.error) throw new Error(typeof d.error === 'string' ? d.error : JSON.stringify(d.error));
  const ch = (d.choices && d.choices[0]) || {};
  const msg = ch.message || {};
  const c = String(msg.content || '');
  const rc = String(msg.reasoning_content || '');
  const u = d.usage || {};
  const t = d.timings || {};
  const parts = [];
  parts.push('wall_s=' + wall);
  parts.push('finish=' + (ch.finish_reason || '?'));
  parts.push('prompt_tokens=' + (u.prompt_tokens != null ? u.prompt_tokens : '?'));
  parts.push('answer_tokens=' + (u.completion_tokens != null ? u.completion_tokens : '?'));
  if (t.prompt_n != null) parts.push('prompt_tok_s=' + Number(t.prompt_per_second || 0).toFixed(1));
  if (t.predicted_n != null) parts.push('answer_tok_s=' + Number(t.predicted_per_second || 0).toFixed(1));
  if (t.cache_n) parts.push('cache_tokens=' + t.cache_n);
  if (rc) parts.push('reasoning_chars=' + rc.length);
  let jsonOk = false, bias = '';
  try {
    const a = c.indexOf('{'), b = c.lastIndexOf('}');
    if (a >= 0 && b > a) { const j = JSON.parse(c.slice(a, b + 1)); jsonOk = true; if (j.bias) bias = String(j.bias); }
  } catch (e) {}
  parts.push('json_ok=' + (jsonOk ? 'yes' : 'no'));
  if (bias) parts.push('bias=' + bias);
  parts.push('reply=' + JSON.stringify(c.replace(/\s+/g, ' ').trim().slice(0, 220)));
  line = parts.join(' ');
} catch (e) {
  line = 'error=' + String((e && e.message) || e) + ' wall_s=' + wall;
}
console.log(line);
EOF

cat > "$BASE/make-bodies.js" <<'EOF'
const fs = require('fs');
const dir = process.argv[2];
const sys = 'Answer with one JSON object only and nothing else.';
const opt = { chat_template_kwargs: { enable_thinking: false } };
const t1 = {
  model: 'local',
  messages: [
    { role: 'system', content: sys },
    { role: 'user', content: 'Reply with the JSON object {"ok":true}. No other text.' },
  ],
  max_tokens: 48, temperature: 0, stream: false, ...opt,
};
const t2 = {
  model: 'local',
  messages: [
    { role: 'system', content: 'You are a BTMM pattern analyst. Answer with one JSON object only: {"bias":"LONG" or "SHORT" or "NONE","setup":"short text","prob":number 0-100,"tp":number,"sl":number}. tp and sl are prices relative to live (the price now).' },
    { role: 'user', content: 'GBPUSD M15. Live 1.08500. Last week high 1.08700, last week low 1.08200. Last month high 1.09100, last month low 1.07900. Asia range (00:00-07:00 UTC) high 1.08600, low 1.08400. Price made a fakeout below the Asia low and came back above it 3 bars ago. ADR(14) is 60 pips. LONG needs tp > live and sl < live. SHORT needs tp < live and sl > live. Give your call.' },
  ],
  max_tokens: 300, temperature: 0.2, stream: false, ...opt,
};
const lines = [];
// 40 lines = about 1,800 tokens on the Qwen tokenizer (160 lines were 7,145 tokens: over a 2,048 context).
for (let i = 0; i < 40; i++) lines.push('bar ' + i + ': open 1.0850 high 1.0855 low 1.0848 close 1.0852 volume ' + (1000 + i));
const t3 = {
  model: 'local',
  messages: [
    { role: 'system', content: sys },
    { role: 'user', content: 'M15 candle data for GBPUSD (test filler): ' + lines.join('; ') + '. Ignore the data. Reply with the JSON object {"ok":true} only.' },
  ],
  max_tokens: 48, temperature: 0, stream: false, ...opt,
};
fs.writeFileSync(dir + '/t1.json', JSON.stringify(t1));
fs.writeFileSync(dir + '/t2.json', JSON.stringify(t2));
fs.writeFileSync(dir + '/t3.json', JSON.stringify(t3));
console.log('bodies written');
EOF

ask() { # $1=label $2=body file $3=timeout seconds
  A1=$(now)
  curl -sS -m "$3" -H 'Content-Type: application/json' --data-binary @"$2" "http://127.0.0.1:$PORT/v1/chat/completions" -o "$BASE/resp.json" 2>> "$LOG"
  RC=$?
  A2=$(now)
  WALL=$((A2 - A1))
  if [ "$RC" != "0" ]; then
    res "$1: curl_rc=$RC wall_s=$WALL (timeout or server error, see server log)"
    return
  fi
  res "$1: $(node "$BASE/summ.js" "$BASE/resp.json" "$WALL" 2>&1)"
}

# ---- 2./3. model + server + tests ----
# name|url|bytes|sha256
M_360="smollm2-360m|https://huggingface.co/unsloth/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf|270590560|16c7f1667fea34bacad196a57b548effcb37614db4ab5677a20c8c7b823b9e63"
M_06B="qwen3-0.6b|https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf|396705472|ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a"
M_08B="qwen3.5-0.8b|https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf|532517120|bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517"
M_2B="qwen3.5-2b|https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf|1280835840|aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223"
M_17B="qwen3-1.7b|https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf|1107409472|b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897"
# Optional argument: one model name, or "all". Without it: 2B or 1.7B by free RAM.
PICK="${1:-}"
case "$PICK" in
  qwen3.5-0.8b) MODEL_LIST="$M_08B" ;;
  qwen3-0.6b) MODEL_LIST="$M_06B" ;;
  smollm2-360m) MODEL_LIST="$M_360" ;;
  qwen3-1.7b) MODEL_LIST="$M_17B" ;;
  qwen3.5-2b) MODEL_LIST="$M_2B" ;;
  all) MODEL_LIST="$M_360
$M_06B
$M_08B
$M_17B
$M_2B" ;;
  "")
    if [ "$(mem_mb)" -lt 2600 ]; then MODEL_LIST="$M_17B
$M_2B"; else MODEL_LIST="$M_2B
$M_17B"; fi ;;
  *) echo "unknown model: $PICK (qwen3.5-0.8b, qwen3-0.6b, smollm2-360m, qwen3-1.7b, qwen3.5-2b, all)"; exit 2 ;;
esac

OK=0
STOPFIRST=1
[ "$PICK" = "all" ] && STOPFIRST=0
for ENTRY in $MODEL_LIST; do
  [ "$STOPFIRST" = "1" ] && [ "$OK" = "1" ] && break
  NAME=${ENTRY%%|*}; R=${ENTRY#*|}
  URL=${R%%|*}; R=${R#*|}
  BYTES=${R%%|*}; SHA=${R#*|}
  MF="$MODELS/$NAME-Q4_K_M.gguf"
  GOOD=0
  if [ -f "$MF" ] && [ "$(stat -c %s "$MF" 2>/dev/null || echo 0)" = "$BYTES" ] && [ "$(sha256sum "$MF" | awk '{print $1}')" = "$SHA" ]; then
    GOOD=1
    log "model $NAME already on disk (sha256 ok)"
  fi
  if [ "$GOOD" != "1" ]; then
    # Resume only a smaller partial file; a complete but bad file (or a bigger
    # one, e.g. an error page) is removed first so -C - cannot corrupt it.
    GOT0=$(stat -c %s "$MF" 2>/dev/null || echo 0)
    if [ "$GOT0" -ge "$BYTES" ]; then rm -f "$MF"; GOT0=0; fi
    log "downloading $NAME ($BYTES bytes, have $GOT0) from $URL"
    if [ "$GOT0" -gt 0 ]; then
      curl -L --fail --retry 3 -C - -o "$MF" "$URL" >> "$LOG" 2>&1
    else
      curl -L --fail --retry 3 -o "$MF" "$URL" >> "$LOG" 2>&1
    fi
    GOT=$(stat -c %s "$MF" 2>/dev/null || echo 0)
    SUM=$(sha256sum "$MF" 2>/dev/null | awk '{print $1}')
    if [ "$GOT" = "$BYTES" ] && [ "$SUM" = "$SHA" ]; then
      GOOD=1
      log "download ok: $NAME size=$GOT sha256=$SUM"
    else
      log "BAD download $NAME size=$GOT sha256=$SUM"
    fi
  fi
  if [ "$GOOD" != "1" ]; then res "model_$NAME=download_failed"; continue; fi

  log "starting llama-server with $MF (CPU, $THREADS threads, ctx $CTX, ${LOADF:-mmap})"
  "$LLAMA" -m "$MF" -t "$THREADS" --ctx-size "$CTX" --host 127.0.0.1 --port "$PORT" --parallel 1 -ngl 0 $LOADF $EXTRA > "$BASE/server.log" 2>&1 &
  SPID=$!
  UP=0; I=0
  while [ "$I" -lt 120 ]; do
    kill -0 "$SPID" 2>/dev/null || break
    if curl -fsS -m 2 "http://127.0.0.1:$PORT/health" 2>/dev/null | grep -q '"ok"'; then UP=1; break; fi
    I=$((I + 1))
    sleep 2
  done
  if [ "$UP" != "1" ]; then
    log "server did not load $NAME; last server log lines:"
    tail -4 "$BASE/server.log" >> "$LOG"
    res "model_$NAME=load_failed"
    kill "$SPID" 2>/dev/null; wait "$SPID" 2>/dev/null
    cp "$BASE/server.log" "$BASE/server-$NAME.log" 2>/dev/null
    continue
  fi

  OK=1
  res "model=$NAME file_bytes=$BYTES load=${LOADF:-mmap}"
  res "server_load_s=$((I * 2))"
  res "ram_free_after_load_mb=$(mem_mb)"
  RSS=$(awk '/^VmRSS:/{print int($2/1024)}' "/proc/$SPID/status" 2>/dev/null || echo "?")
  res "server_rss_mb=$RSS"
  node "$BASE/make-bodies.js" "$BASE" >> "$LOG" 2>&1
  ask "test1_small_json" "$BASE/t1.json" 300
  ask "test2_btmm_json" "$BASE/t2.json" 600
  ask "test3_long_prompt" "$BASE/t3.json" 900
  cp "$BASE/server.log" "$BASE/server-$NAME.log" 2>/dev/null
  kill "$SPID" 2>/dev/null; wait "$SPID" 2>/dev/null
  sleep 2
  res "ram_free_after_stop_mb=$(mem_mb)"
done

if [ "$OK" = "1" ]; then res "result=OK"; else res "result=FAILED (see $LOG)"; fi
res "total_s=$(( $(now) - T0 ))"
log "done: see $RES"
