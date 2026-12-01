#!/usr/bin/env bash
# Uji paket npm seperti pengguna: pasang tarball di folder kosong, lalu cek CLI dan dashboard (ADR-0017).
# Pakai: scripts/smoke-tarball.sh packages/cli/muhammadlim-vibeguard-X.Y.Z.tgz [versi-yang-diharapkan]
set -euo pipefail
TGZ=$(realpath "$1")
EXPECT_VERSION=${2:-}
MAX_MB=${VIBEGUARD_MAX_TARBALL_MB:-80}
PORT=${VIBEGUARD_SMOKE_PORT:-4317}

size_mb=$(( $(stat -c %s "$TGZ") / 1024 / 1024 ))
echo "Ukuran tarball: ${size_mb} MB (batas ${MAX_MB} MB)"
[ "$size_mb" -le "$MAX_MB" ] || { echo "✖ tarball melebihi batas"; exit 1; }

WORK=$(mktemp -d)
export VIBEGUARD_DATA_DIR="$WORK/data"
# `npx` membungkus proses: matikan juga anak-cucunya (ui → next-server) supaya port tidak tertinggal.
cleanup() { [ -n "${UI_PID:-}" ] && kill -- -"$UI_PID" 2>/dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --no-audit --no-fund "$TGZ" >/dev/null

out=$(npx vibeguard version)
echo "$out"
[ -z "$EXPECT_VERSION" ] || echo "$out" | grep -qF "vibeguard $EXPECT_VERSION " || { echo "✖ versi bukan $EXPECT_VERSION"; exit 1; }
npx vibeguard scan . --offline --fail-on none >/dev/null

# Dashboard dari paket npm (tanpa clone repo).
# Satu grup proses: Ctrl+C di sini juga mematikan next-server, bukan hanya pembungkus npx.
setsid npx vibeguard ui --port "$PORT" >"$WORK/ui.log" 2>&1 &
UI_PID=$!
for _ in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 1; done
TOKEN=$(cat "$VIBEGUARD_DATA_DIR/local-token")
B="http://127.0.0.1:$PORT"
check() { [ "$2" = "$3" ] || { echo "✖ $1: dapat $2, harap $3"; cat "$WORK/ui.log"; exit 1; }; echo "✔ $1 ($2)"; }
check "tanpa token" "$(curl -s -o /dev/null -w '%{http_code}' "$B/")" 401
check "Host asing (DNS rebinding)" "$(curl -s -o /dev/null -w '%{http_code}' -H "Host: evil.example:$PORT" "$B/?token=$TOKEN")" 421
check "dengan token" "$(curl -s -c "$WORK/ck" -L -o /dev/null -w '%{http_code}' "$B/?token=$TOKEN")" 200
check "contoh laporan" "$(curl -s -b "$WORK/ck" -o /dev/null -w '%{http_code}' "$B/demo")" 200
check "Origin asing (CSRF)" "$(curl -s -b "$WORK/ck" -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -H 'Origin: https://evil.example' -d '{"url":"https://example.com","consent":true}' "$B/api/scans")" 403
check "URL internal (SSRF)" "$(curl -s -b "$WORK/ck" -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -H "Origin: $B" -d '{"url":"http://169.254.169.254/","consent":true}' "$B/api/scans")" 400
perm=$(stat -c %a "$VIBEGUARD_DATA_DIR/vibeguard.db")
check "izin database" "$perm" 600
echo "✔ paket npm lolos uji asap"
