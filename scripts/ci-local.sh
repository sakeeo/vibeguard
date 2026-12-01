#!/usr/bin/env bash
# Pemeriksaan yang sama dengan .github/workflows/ci.yml, dijalankan lokal.
# Alat yang tidak terpasang dijalankan lewat image Docker dengan versi yang dipin.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

OSV_IMAGE="ghcr.io/google/osv-scanner:v2.7.1"
SYFT_IMAGE="anchore/syft:v1.57.2"

step() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }

step "1/8 install (frozen lockfile)"
pnpm install --frozen-lockfile

step "2/8 lint"
pnpm lint

step "3/8 typecheck"
pnpm typecheck

step "4/8 test + build dashboard"
pnpm test
VIBEGUARD_DATA_DIR=/tmp/vg-ci VIBEGUARD_NO_WORKER=1 pnpm build
pnpm --filter @muhammadlim/vibeguard build
node packages/cli/bin/vibeguard.mjs scan . --fail-on high

step "5/8 secret scan (seluruh riwayat)"
bash scripts/gitleaks.sh git --redact --no-banner .

step "6/8 celah dependensi (OSV)"
if command -v osv-scanner >/dev/null 2>&1; then
  osv-scanner scan --lockfile=pnpm-lock.yaml
else
  docker run --rm -v "$PWD":/repo:ro "$OSV_IMAGE" scan --lockfile=/repo/pnpm-lock.yaml
fi

step "7/8 lisensi"
node scripts/license-check.mjs

step "8/8 SBOM (CycloneDX)"
if command -v syft >/dev/null 2>&1; then
  syft dir:. -q -o cyclonedx-json=sbom.json
else
  docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/repo -w /repo "$SYFT_IMAGE" dir:/repo -q -o cyclonedx-json=/repo/sbom.json
fi
printf '\n\033[32m✔ ci:local lulus. SBOM: sbom.json\033[0m\n'
