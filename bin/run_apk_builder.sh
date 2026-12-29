#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

DEFAULT_SERVER_URL="https://siab.man1rokanhulu.cloud/"
KIOSK_DIR="$ROOT/android-kiosk"
SIGNING_ENV_FILE="${SIAB1_RELEASE_ENV_FILE:-$HOME/.android/siab1-release.env}"

prepend_path_if_dir() {
    local dir="${1:-}"
    if [ -n "$dir" ] && [ -d "$dir" ]; then
        case ":${PATH:-}:" in
            *":$dir:"*) ;;
            *) export PATH="$dir${PATH:+:$PATH}" ;;
        esac
    fi
}

read_sdk_from_local_properties() {
    local props="$KIOSK_DIR/local.properties"
    [ -f "$props" ] || return 1
    local raw_line line key val
    while IFS= read -r raw_line || [ -n "$raw_line" ]; do
        line="${raw_line%$'\r'}"
        line="${line#"${line%%[![:space:]]*}"}"
        [ -z "$line" ] && continue
        case "$line" in
            \#*|!*) continue ;;
            *=*) ;;
            *) continue ;;
        esac
        key="${line%%=*}"
        key="${key%"${key##*[![:space:]]}"}"
        if [ "$key" = "sdk.dir" ]; then
            val="${line#*=}"
            val="${val#"${val%%[![:space:]]*}"}"
            val="${val%"${val##*[![:space:]]}"}"
            val="${val//\\ / }"
            val="${val//\\:/:}"
            val="${val//\\\\/\\}"
            if [[ "$val" == "~/"* ]]; then
                val="$HOME/${val#\~/}"
            fi
            if [ -n "$val" ] && [ -d "$val" ]; then
                printf '%s\n' "$val"
                return 0
            fi
        fi
    done < "$props"
    return 1
}

resolve_android_sdk() {
    local sdk=""
    if [ -n "${ANDROID_HOME:-}" ] && [ -d "$ANDROID_HOME" ]; then
        sdk="$ANDROID_HOME"
    elif [ -n "${ANDROID_SDK_ROOT:-}" ] && [ -d "$ANDROID_SDK_ROOT" ]; then
        sdk="$ANDROID_SDK_ROOT"
    else
        sdk="$(read_sdk_from_local_properties || true)"
        if [ -z "$sdk" ]; then
            local cand
            for cand in "$HOME/tools/android-sdk" "$HOME/Android/Sdk" "/opt/android-sdk"; do
                if [ -d "$cand" ]; then
                    sdk="$cand"
                    break
                fi
            done
        fi
    fi

    if [ -n "$sdk" ] && [ -d "$sdk" ]; then
        export ANDROID_HOME="$sdk"
        export ANDROID_SDK_ROOT="$sdk"
        prepend_path_if_dir "$ANDROID_HOME/platform-tools"
        prepend_path_if_dir "$ANDROID_HOME/cmdline-tools/latest/bin"
    fi
}

resolve_java_home() {
    local jhome=""
    if [ -n "${JAVA_HOME:-}" ] && [ -d "$JAVA_HOME" ] && [ -x "$JAVA_HOME/bin/java" ]; then
        jhome="$JAVA_HOME"
    else
        local cand
        shopt -s nullglob
        for cand in \
            /usr/lib/jvm/java-17* \
            /usr/lib/jvm/jdk-17* \
            /usr/lib/jvm/java-21* \
            /usr/lib/jvm/jdk-21* \
            /usr/lib/jvm/default-java
        do
            if [ -d "$cand" ] && [ -x "$cand/bin/java" ]; then
                jhome="$cand"
                break
            fi
        done
        shopt -u nullglob

        if [ -z "$jhome" ] && command -v java >/dev/null 2>&1; then
            local java_bin
            java_bin="$(readlink -f "$(command -v java)" || true)"
            if [ -n "$java_bin" ]; then
                cand="$(dirname "$(dirname "$java_bin")")"
                if [ -d "$cand" ] && [ -x "$cand/bin/java" ]; then
                    jhome="$cand"
                fi
            fi
        fi
    fi

    if [ -n "$jhome" ] && [ -d "$jhome" ] && [ -x "$jhome/bin/java" ]; then
        export JAVA_HOME="$jhome"
        prepend_path_if_dir "$JAVA_HOME/bin"
    fi
}

load_release_env_safely() {
    SIGNING_ENV_FILE_STATUS="MISSING"
    [ -f "$SIGNING_ENV_FILE" ] || return 0
    SIGNING_ENV_FILE_STATUS="OK"

    local raw_line line key val
    while IFS= read -r raw_line || [ -n "$raw_line" ]; do
        line="${raw_line%$'\r'}"
        line="${line#"${line%%[![:space:]]*}"}"
        [ -z "$line" ] && continue
        case "$line" in
            \#*) continue ;;
        esac
        if [[ "$line" == export[[:space:]]* ]]; then
            line="${line#export}"
            line="${line#"${line%%[![:space:]]*}"}"
        fi
        case "$line" in
            *=*) ;;
            *) continue ;;
        esac
        key="${line%%=*}"
        key="${key%"${key##*[![:space:]]}"}"
        if [[ ! "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
            continue
        fi
        val="${line#*=}"
        val="${val#"${val%%[![:space:]]*}"}"
        if [[ "$val" =~ ^\"(.*)\"[[:space:]]*$ ]]; then
            val="${BASH_REMATCH[1]}"
        elif [[ "$val" =~ ^\'(.*)\'[[:space:]]*$ ]]; then
            val="${BASH_REMATCH[1]}"
        else
            val="${val%"${val##*[![:space:]]}"}"
        fi
        if [ "$key" = "SIAB1_RELEASE_KEYSTORE" ] && [[ "$val" == "~/"* ]]; then
            val="$HOME/${val#\~/}"
        fi
        if [ -z "${!key:-}" ]; then
            export "$key=$val"
        fi
    done < "$SIGNING_ENV_FILE"
}

resolve_python_and_pytest() {
    PYTHON_CMD=""
    PYTHON_TK_CMD=""
    local cand resolved
    local candidates=(
        "${SIAB1_PYTHON:-}"
        "$ROOT/.venv/bin/python"
        "$(command -v python3 2>/dev/null || true)"
        "$(command -v python 2>/dev/null || true)"
        "$ROOT/.tmp/ui-final/venv/bin/python"
    )

    for cand in "${candidates[@]}"; do
        [ -n "$cand" ] || continue
        if [ -x "$cand" ]; then
            resolved="$cand"
        else
            resolved="$(command -v "$cand" 2>/dev/null || true)"
        fi
        [ -n "$resolved" ] && [ -x "$resolved" ] || continue
        if [ -z "$PYTHON_CMD" ]; then
            PYTHON_CMD="$resolved"
        fi
        if "$resolved" -c "import tkinter" >/dev/null 2>&1; then
            PYTHON_TK_CMD="$resolved"
            PYTHON_CMD="$resolved"
            break
        fi
    done

    local pytest_cand pytest_resolved=""
    local pytest_candidates=(
        "${SIAB1_PYTEST_BIN:-}"
        "$ROOT/.venv/bin/pytest"
        "$ROOT/.tmp/ui-final/venv/bin/pytest"
        "$(command -v pytest 2>/dev/null || true)"
    )
    for pytest_cand in "${pytest_candidates[@]}"; do
        [ -n "$pytest_cand" ] || continue
        if [ -x "$pytest_cand" ]; then
            pytest_resolved="$pytest_cand"
            break
        fi
        resolved="$(command -v "$pytest_cand" 2>/dev/null || true)"
        if [ -n "$resolved" ] && [ -x "$resolved" ]; then
            pytest_resolved="$resolved"
            break
        fi
    done
    if [ -n "$pytest_resolved" ]; then
        export SIAB1_PYTEST_BIN="$pytest_resolved"
    fi
}

sync_local_properties() {
    [ -n "${ANDROID_HOME:-}" ] || return 0
    if [ -n "${PYTHON_CMD:-}" ]; then
        "$PYTHON_CMD" -c '
import os, sys
from pathlib import Path
sys.path.insert(0, str(Path("tools").resolve()))
from apk_builder_core.environment import sync_android_local_properties
sync_android_local_properties(Path("android-kiosk"), os.environ["ANDROID_HOME"])
'
    else
        printf 'sdk.dir=%s\n' "$ANDROID_HOME" > "$KIOSK_DIR/local.properties"
    fi
}

run_contract_tests() {
    if [ -n "${SIAB1_PYTEST_BIN:-}" ] && [ -x "$SIAB1_PYTEST_BIN" ]; then
        "$SIAB1_PYTEST_BIN" -q tests/test_native_kiosk_contract.py
    elif [ -n "${PYTHON_CMD:-}" ] && "$PYTHON_CMD" -m pytest --version >/dev/null 2>&1; then
        "$PYTHON_CMD" -m pytest -q tests/test_native_kiosk_contract.py
    else
        echo "ERROR: pytest tidak ditemukan." >&2
        return 1
    fi
}

validate_server_url_for_release() {
    if [ -z "${SIAB1_SERVER_URL:-}" ]; then
        export SIAB1_SERVER_URL="$DEFAULT_SERVER_URL"
    fi
    if [ -n "${PYTHON_CMD:-}" ]; then
        "$PYTHON_CMD" -c '
import os, sys
from urllib.parse import urlparse
url = os.environ.get("SIAB1_SERVER_URL", "").strip()
parsed = urlparse(url)
host = (parsed.hostname or "").lower()
ok = (
    parsed.scheme.lower() == "https"
    and bool(host)
    and host != "siab1.invalid"
    and not host.endswith(".siab1.invalid")
    and parsed.username is None
    and parsed.password is None
    and not parsed.query
    and not parsed.fragment
)
if not ok:
    sys.stderr.write("ERROR: SIAB1_SERVER_URL harus HTTPS valid dan bukan placeholder siab1.invalid.\n")
    sys.exit(1)
'
    else
        case "$SIAB1_SERVER_URL" in
            https://*) ;;
            *)
                echo "ERROR: SIAB1_SERVER_URL harus HTTPS valid." >&2
                exit 1
                ;;
        esac
    fi
}

signing_ready_check() {
    local missing=()
    local var
    for var in \
        SIAB1_RELEASE_KEYSTORE \
        SIAB1_RELEASE_STORE_PASSWORD \
        SIAB1_RELEASE_KEY_ALIAS \
        SIAB1_RELEASE_KEY_PASSWORD
    do
        if [ -z "${!var:-}" ]; then
            missing+=("$var")
        fi
    done
    if [ ${#missing[@]} -gt 0 ]; then
        echo "ERROR: Signing env belum lengkap (${missing[*]})." >&2
        return 1
    fi
    if [ ! -f "$SIAB1_RELEASE_KEYSTORE" ]; then
        echo "ERROR: File keystore untuk SIAB1_RELEASE_KEYSTORE tidak ditemukan." >&2
        return 1
    fi
    return 0
}

show_help() {
    cat <<'EOF'
Usage: bin/run_apk_builder.sh [OPTION]

Options:
  (none), --gui      Jalankan SIAB1 APK Builder GUI (memerlukan tkinter & display)
  --check            Cek kesiapan environment (tanpa mencetak rahasia) + tes kontrak
  --preflight        Alias untuk --check
  --build-release    Validasi env, tes kontrak, build release signed APK ke apk_builds/<versionName>/
  --build-debug      Build APK debug android-kiosk (:app:assembleDebug)
  -h, --help         Tampilkan bantuan ini

Environment overrides:
  SIAB1_PYTHON             Path interpreter Python (prioritas utama)
  SIAB1_PYTEST_BIN         Path binary pytest
  SIAB1_SERVER_URL         URL server HTTPS untuk build (default: https://siab.man1rokanhulu.cloud/)
  SIAB1_RELEASE_ENV_FILE   Path file signing env (default: ~/.android/siab1-release.env)
EOF
}

cmd_check() {
    local tk_status="MISSING"
    local pil_status="MISSING"
    local pytest_status="MISSING"
    local java_status="MISSING"
    local sdk_status="MISSING"
    local server_status="DEFAULT ($DEFAULT_SERVER_URL)"
    local version_name="unknown"
    local version_code="unknown"
    local exit_code=0

    if [ -n "$PYTHON_CMD" ]; then
        echo "Python            : OK ($PYTHON_CMD)"
        if "$PYTHON_CMD" -c "import tkinter" >/dev/null 2>&1; then
            tk_status="OK"
        fi
        if "$PYTHON_CMD" -c "import PIL" >/dev/null 2>&1; then
            pil_status="OK"
        fi
        if [ -n "${SIAB1_PYTEST_BIN:-}" ]; then
            pytest_status="OK ($SIAB1_PYTEST_BIN)"
        elif "$PYTHON_CMD" -m pytest --version >/dev/null 2>&1; then
            pytest_status="OK ($PYTHON_CMD -m pytest)"
        fi
    else
        echo "Python            : MISSING"
        exit_code=1
    fi

    echo "tkinter           : $tk_status"
    echo "Pillow            : $pil_status"
    echo "pytest            : $pytest_status"

    if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then
        local java_ver
        java_ver="$("$JAVA_HOME/bin/java" -version 2>&1 | head -n 1 || true)"
        java_status="OK ($JAVA_HOME${java_ver:+ | $java_ver})"
    fi
    echo "Java              : $java_status"

    if [ -n "${ANDROID_HOME:-}" ] && [ -d "$ANDROID_HOME" ]; then
        sdk_status="OK ($ANDROID_HOME)"
    fi
    echo "ANDROID_HOME      : $sdk_status"

    if [ -f "$KIOSK_DIR/app/build.gradle.kts" ]; then
        version_name="$(sed -n 's/.*versionName[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$KIOSK_DIR/app/build.gradle.kts" | head -n 1)"
        version_code="$(sed -n 's/.*versionCode[[:space:]]*=[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$KIOSK_DIR/app/build.gradle.kts" | head -n 1)"
    fi
    echo "android-kiosk     : versionName=${version_name:-unknown}, versionCode=${version_code:-unknown}"

    if [ -n "${SIAB1_SERVER_URL:-}" ]; then
        if [[ "${SIAB1_SERVER_URL,,}" == *"siab1.invalid"* ]]; then
            server_status="SET (placeholder)"
        else
            server_status="SET"
        fi
    fi
    echo "SIAB1_SERVER_URL  : $server_status"

    echo "Signing env file  : $SIGNING_ENV_FILE_STATUS ($SIGNING_ENV_FILE)"
    local var ks_status
    for var in \
        SIAB1_RELEASE_KEYSTORE \
        SIAB1_RELEASE_STORE_PASSWORD \
        SIAB1_RELEASE_KEY_ALIAS \
        SIAB1_RELEASE_KEY_PASSWORD
    do
        if [ -n "${!var:-}" ]; then
            if [ "$var" = "SIAB1_RELEASE_KEYSTORE" ]; then
                if [ -f "${!var}" ]; then
                    ks_status="OK (file exists)"
                else
                    ks_status="MISSING (file not found)"
                fi
                echo "  $var : $ks_status"
            else
                echo "  $var : OK"
            fi
        else
            echo "  $var : MISSING"
        fi
    done

    echo "Contract tests    : running tests/test_native_kiosk_contract.py..."
    if ! run_contract_tests; then
        exit_code=1
    fi
    return "$exit_code"
}

cmd_gui() {
    if [ -z "$PYTHON_TK_CMD" ]; then
        echo "ERROR: Python dengan dukungan tkinter tidak ditemukan." >&2
        echo "Sudah memeriksa: SIAB1_PYTHON, .venv/bin/python, python3, python, .tmp/ui-final/venv/bin/python" >&2
        echo "Pasang python3-tk atau set SIAB1_PYTHON ke interpreter yang memiliki tkinter." >&2
        exit 1
    fi
    if [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
        echo "ERROR: Tidak ada display GUI (DISPLAY dan WAYLAND_DISPLAY kosong)." >&2
        echo "Gunakan --check, --build-release, atau --build-debug untuk mode CLI." >&2
        exit 1
    fi
    exec "$PYTHON_TK_CMD" tools/apk_builder_gui.py
}

read_kiosk_version_name() {
    local gradle_file="$KIOSK_DIR/app/build.gradle.kts"
    if [ -f "$gradle_file" ]; then
        sed -n 's/.*versionName[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$gradle_file" | head -n 1
    fi
}

read_kiosk_build_token() {
    local config_kt="$KIOSK_DIR/app/src/main/java/id/siab1/kiosk/AppConfig.kt"
    if [ -f "$config_kt" ]; then
        sed -n 's/.*const[[:space:]]\{1,\}val[[:space:]]\{1,\}buildToken[[:space:]]*:[[:space:]]*String[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$config_kt" | head -n 1
    fi
}

find_apksigner() {
    if command -v apksigner >/dev/null 2>&1; then
        command -v apksigner
        return 0
    fi
    if [ -n "${ANDROID_HOME:-}" ] && [ -d "$ANDROID_HOME/build-tools" ]; then
        local best="" cand
        shopt -s nullglob
        local candidates=("$ANDROID_HOME"/build-tools/*/apksigner)
        shopt -u nullglob
        if [ ${#candidates[@]} -gt 0 ]; then
            while IFS= read -r cand; do
                [ -x "$cand" ] && best="$cand"
            done < <(printf '%s\n' "${candidates[@]}" | sort -V)
        fi
        if [ -n "$best" ] && [ -x "$best" ]; then
            printf '%s\n' "$best"
            return 0
        fi
    fi
    return 1
}

extract_apk_signature_sha256() {
    local apk_path="$1"
    local apksigner_bin sig=""
    apksigner_bin="$(find_apksigner || true)"
    if [ -n "$apksigner_bin" ]; then
        sig="$("$apksigner_bin" verify --print-certs "$apk_path" 2>/dev/null | sed -n 's/.*Signer #1 certificate SHA-256 digest:[[:space:]]*\([0-9a-fA-F]\{64\}\).*/\1/p' | head -n 1 | tr '[:upper:]' '[:lower:]')"
    fi
    if [ -z "$sig" ] && command -v keytool >/dev/null 2>&1; then
        sig="$(keytool -printcert -jarfile "$apk_path" 2>/dev/null | sed -n 's/.*SHA256:[[:space:]]*\([0-9a-fA-F:]\{1,\}\).*/\1/p' | head -n 1 | tr -d ':' | tr '[:upper:]' '[:lower:]')"
    fi
    printf '%s\n' "$sig"
}

cmd_build_release() {
    if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/java" ]; then
        echo "ERROR: JAVA_HOME valid tidak ditemukan." >&2
        exit 1
    fi
    if [ -z "${ANDROID_HOME:-}" ] || [ ! -d "$ANDROID_HOME" ]; then
        echo "ERROR: ANDROID_HOME valid tidak ditemukan." >&2
        exit 1
    fi

    validate_server_url_for_release
    signing_ready_check

    local version_name build_token
    version_name="$(read_kiosk_version_name)"
    if [ -z "$version_name" ] || [[ ! "$version_name" =~ ^[0-9A-Za-z._-]+$ ]]; then
        echo "ERROR: versionName tidak valid atau tidak ditemukan di $KIOSK_DIR/app/build.gradle.kts." >&2
        exit 1
    fi
    build_token="$(read_kiosk_build_token)"

    echo "Running contract tests..."
    run_contract_tests

    echo "Syncing android-kiosk/local.properties..."
    sync_local_properties

    echo "Building signed release APK..."
    bash tools/build_native_kiosk_apk.sh

    local built_apk="$KIOSK_DIR/app/build/outputs/apk/release/app-release.apk"
    if [ ! -f "$built_apk" ]; then
        echo "ERROR: APK hasil build tidak ditemukan: $built_apk" >&2
        exit 1
    fi

    local out_dir="$ROOT/apk_builds/$version_name"
    mkdir -p "$out_dir"
    local ts out_apk out_sha checksum size_bytes size_human apk_sig_sha256
    ts="$(date +"%Y%m%d_%H%M%S")"
    out_apk="$out_dir/siab1_kiosk_${ts}.apk"
    out_sha="${out_apk}.sha256"

    cp -f "$built_apk" "$out_apk"
    checksum="$(sha256sum "$out_apk" | awk '{print $1}')"
    printf '%s  %s\n' "$checksum" "$(basename "$out_apk")" > "$out_sha"
    size_bytes="$(wc -c < "$out_apk" | tr -d '[:space:]')"
    size_human="$(du -h "$out_apk" | awk '{print $1}')"
    apk_sig_sha256="$(extract_apk_signature_sha256 "$out_apk")"

    echo "Release APK          : $out_apk"
    echo "SHA-256 File         : $out_sha"
    echo "Size                 : $size_human ($size_bytes bytes)"
    echo "SHA-256              : $checksum"
    echo "Version              : $version_name"
    echo "Build Token          : ${build_token:-unknown}"
    echo "APK Signature SHA-256: ${apk_sig_sha256:-unknown}"
}

cmd_build_debug() {
    if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/java" ]; then
        echo "ERROR: JAVA_HOME valid tidak ditemukan." >&2
        exit 1
    fi
    if [ -z "${ANDROID_HOME:-}" ] || [ ! -d "$ANDROID_HOME" ]; then
        echo "ERROR: ANDROID_HOME valid tidak ditemukan." >&2
        exit 1
    fi

    if [ -z "${SIAB1_SERVER_URL:-}" ]; then
        export SIAB1_SERVER_URL="$DEFAULT_SERVER_URL"
    fi
    sync_local_properties

    echo "Building debug APK..."
    (cd "$KIOSK_DIR" && ./gradlew :app:assembleDebug --no-daemon)

    local debug_apk="$KIOSK_DIR/app/build/outputs/apk/debug/app-debug.apk"
    if [ ! -f "$debug_apk" ]; then
        echo "ERROR: Debug APK tidak ditemukan: $debug_apk" >&2
        exit 1
    fi
    echo "Debug APK: $debug_apk"
}

resolve_android_sdk
resolve_java_home
load_release_env_safely
resolve_python_and_pytest

mode="${1:---gui}"
if [ $# -gt 1 ]; then
    echo "ERROR: Terlalu banyak argumen." >&2
    show_help >&2
    exit 2
fi

case "$mode" in
    --gui)
        cmd_gui
        ;;
    --check|--preflight)
        cmd_check
        ;;
    --build-release)
        cmd_build_release
        ;;
    --build-debug)
        cmd_build_debug
        ;;
    -h|--help)
        show_help
        ;;
    *)
        echo "ERROR: Argumen tidak dikenal: $mode" >&2
        show_help >&2
        exit 2
        ;;
esac
