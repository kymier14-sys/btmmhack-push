#!/usr/bin/env bash
# Build the BTMM Bot Status Android widget APK without Gradle.
# Needs JDK 17 and Android SDK platform 34 + build-tools 34.0.0.
# Default toolchain folder: /tmp/btmm-toolchain (jdk/, android-sdk/). Override
# with BTMM_TOOLCHAIN=/path if needed.
# Output: dist/BTMMBotWidget.apk (signed). Signing key: btmm-bot-widget.jks
# (kept so later versions can update the installed app; keep it private).
# The flatten command key is read from alerts/flatten-key.txt (override with
# FLATTEN_KEY_FILE=/path). It is compiled into a generated class; it is never
# printed. That key can only queue a close-only flatten command.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
TC="${BTMM_TOOLCHAIN:-/tmp/btmm-toolchain}"
SDK="$TC/android-sdk"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
export JAVA_HOME="$TC/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
OUT="$HERE/build"
DIST="$HERE/dist"
VERSION_CODE="${VERSION_CODE:-5}"
VERSION_NAME="${VERSION_NAME:-1.4}"

for f in "$BT/aapt2" "$BT/d8" "$BT/apksigner" "$BT/zipalign" "$ANDROID_JAR" "$JAVA_HOME/bin/javac"; do
  if [ ! -e "$f" ]; then echo "missing build tool: $f"; exit 1; fi
done

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"

echo "== 1. resources (aapt2 compile + link)"
"$BT/aapt2" compile --dir "$HERE/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$HERE/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  --java "$OUT/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay

echo "== 1b. flatten key (generated class, never printed)"
KEY_FILE="${FLATTEN_KEY_FILE:-$HERE/../../alerts/flatten-key.txt}"
if [ ! -s "$KEY_FILE" ]; then echo "missing flatten key file: $KEY_FILE"; exit 1; fi
mkdir -p "$OUT/gen/com/btmmhack/botwidget"
python3 - "$KEY_FILE" "$OUT/gen/com/btmmhack/botwidget/FlattenKey.java" <<'PY'
import sys
key = open(sys.argv[1], encoding="utf-8").read().strip()
if not key:
    raise SystemExit("flatten key file is empty")
out = (
    "package com.btmmhack.botwidget;\n\n"
    "/** Generated at build time from alerts/flatten-key.txt. Do not edit. */\n"
    "final class FlattenKey {\n"
    "    static final String VALUE = \"" + key.replace("\\", "\\\\").replace('"', '\\"') + "\";\n"
    "    private FlattenKey() {}\n"
    "}\n"
)
open(sys.argv[2], "w", encoding="utf-8").write(out)
PY

echo "== 2. java (javac)"
find "$HERE/src" "$OUT/gen" -name '*.java' | sort > "$OUT/sources.txt"
javac -source 11 -target 11 -encoding UTF-8 -Xlint:-options \
  -classpath "$ANDROID_JAR" -d "$OUT/classes" @"$OUT/sources.txt"

echo "== 3. dex (d8)"
find "$OUT/classes" -name '*.class' | sort > "$OUT/classes.txt"
"$BT/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$OUT/dex" @"$OUT/classes.txt"

echo "== 4. add dex, align"
(cd "$OUT/dex" && zip -q -u "$OUT/base.apk" classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "== 5. sign (apksigner)"
KS="$HERE/btmm-bot-widget.jks"
KSP="$HERE/keystore.pass"
if [ ! -f "$KS" ]; then
  if [ ! -s "$KSP" ]; then
    head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$KSP"
    chmod 600 "$KSP"
  fi
  keytool -genkeypair -keystore "$KS" -alias btmm -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$(cat "$KSP")" -keypass "$(cat "$KSP")" \
    -dname "CN=BTMMHACK, O=BTMMHACK, C=US" >/dev/null 2>&1
  chmod 600 "$KS"
fi
export BTMM_KS_PASS="$(cat "$KSP")"
"$BT/apksigner" sign \
  --ks "$KS" --ks-key-alias btmm \
  --ks-pass env:BTMM_KS_PASS --key-pass env:BTMM_KS_PASS \
  --out "$DIST/BTMMBotWidget.apk" "$OUT/aligned.apk"
unset BTMM_KS_PASS
"$BT/apksigner" verify --verbose "$DIST/BTMMBotWidget.apk" | head -8

echo "== 6. badging"
"$BT/aapt2" dump badging "$DIST/BTMMBotWidget.apk" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label:|launchable-activity)" || true
ls -l "$DIST/BTMMBotWidget.apk"
sha256sum "$DIST/BTMMBotWidget.apk"
