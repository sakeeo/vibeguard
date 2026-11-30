#!/usr/bin/env bash
# Jalankan Gitleaks: pakai binary lokal kalau ada, kalau tidak lewat image Docker yang dipin.
set -euo pipefail
GITLEAKS_IMAGE="zricethezav/gitleaks:v8.30.1"
ROOT="$(git rev-parse --show-toplevel)"

if command -v gitleaks >/dev/null 2>&1; then
  exec gitleaks "$@" --config "$ROOT/.gitleaks.toml"
fi

exec docker run --rm \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp \
  -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' \
  -v "$ROOT":/repo -w /repo \
  "$GITLEAKS_IMAGE" "$@" --config /repo/.gitleaks.toml
