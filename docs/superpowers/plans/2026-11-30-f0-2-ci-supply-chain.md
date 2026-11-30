# Rencana 0.2 — CI + Rantai Pasok

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** setiap push dan PR menjalankan lint, typecheck, tes, scan secret, scan dependensi, cek lisensi terlarang, dan SBOM. Build gagal kalau ada pelanggaran.

**Architecture:** GitHub Actions dengan satu workflow `ci.yml`. Pemeriksaan lisensi memakai skrip kecil di repo, supaya daftar larangannya eksplisit dan bisa dites.

**Tech Stack:** GitHub Actions, pnpm, Gitleaks, OSV-Scanner, `license-checker-rseidelsohn` (atau `pnpm licenses list --json`), Syft (SBOM CycloneDX).

**Spec:** BACKLOG E1-4; PRD §8 (lisensi terlarang), NFR-07; ADR-0003

## Hasil eksekusi (1 Desember 2026)
Selesai dan terverifikasi. Ada beberapa penyimpangan dari rencana:
- **Node 22 LTS**, bukan 24, karena itu versi yang terpasang di mesin dev. `engines: ">=22.12 <25"`.
- **TypeScript 6**, karena typescript-eslint belum mendukung TS 7.
- **SeaweedFS** (Apache-2.0) menggantikan MinIO, karena image `minio/minio` tidak lagi tersedia publik. Port host tetap 9000, dan env diganti dari `VG_MINIO_PORT` menjadi `VG_S3_PORT`.
- **Gitleaks, OSV-Scanner, dan Syft** dijalankan lewat image Docker yang versinya dipin, kalau binary-nya tidak terpasang (`scripts/gitleaks.sh`, `scripts/ci-local.sh`).
- **Pre-commit** memakai `gitleaks git --staged`, karena `protect` sudah usang di v8.30.
- **Pemeriksa lisensi** memakai parser SPDX kecil buatan sendiri, bukan `spdx-expression-parse`. Alasannya, parser itu menolak ID huruf kecil (`agpl-3.0-or-later`), padahal ID seperti itu harus terdeteksi. Cakupannya **semua** dependensi, termasuk dev, bukan hanya `--prod`, karena `--prod` kosong di root workspace. SSPL ikut dilarang karena sejenis dengan ELv2.

## Global Constraints
- Lisensi terlarang: `AGPL-*`, `Elastic-2.0` (ELv2). Kumpulan aturan Semgrep tidak boleh ada di repo.
- Dependensi tanpa lisensi yang jelas juga membuat build gagal (`UNKNOWN`/`UNLICENSED`), kecuali paket internal `@vibeguard/*`.
- Belum ada remote GitHub. Workflow tetap ditulis sekarang, tapi baru berjalan setelah repo di-push. Sampai saat itu, `pnpm ci:local` menjalankan pemeriksaan yang sama.

## Review Focus
1. Lisensi ganda `(MIT OR AGPL-3.0)`: diizinkan karena kita boleh memilih MIT. Lisensi `(MIT AND AGPL-3.0)` ditolak. Ditangani di Task 1.
2. Lisensi ditulis dengan huruf kecil atau varian `AGPL-3.0-only`/`AGPL-3.0-or-later`: tetap ditolak (Task 1).
3. Secret di riwayat commit lama, bukan di diff: Gitleaks di CI memindai seluruh riwayat (Task 2).
4. Tes yang gagal tidak boleh tertutup oleh langkah yang diberi `continue-on-error`: dilarang di workflow (Task 2).
5. Fork PR tanpa secret: workflow tidak butuh secret untuk lulus (Task 2).

---

### Task 1: Pemeriksa lisensi

**Files:**
- Create: `scripts/license-check.mjs`
- Test: `scripts/license-check.test.mjs`

**Interfaces:**
- Produces: `evaluateLicense(spdx: string): "allowed" | "forbidden" | "unknown"` dan CLI `node scripts/license-check.mjs` dengan kode keluar 1 kalau ada `forbidden`/`unknown`.

- [x] **Step 1: Tes gagal** dengan tabel kasus:
  - `MIT` → allowed;
  - `Apache-2.0` → allowed;
  - `AGPL-3.0-only` → forbidden;
  - `agpl-3.0-or-later` → forbidden;
  - `Elastic-2.0` → forbidden;
  - `(MIT OR AGPL-3.0)` → allowed;
  - `(MIT AND AGPL-3.0)` → forbidden;
  - `UNKNOWN` → unknown;
  - `""` → unknown.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi. Parse ekspresi SPDX dengan paket `spdx-expression-parse`. Untuk `OR`, hasilnya allowed kalau salah satu cabang allowed. Untuk `AND`, semua cabang wajib allowed. CLI membaca `pnpm licenses list --json --prod`.
- [x] **Step 4:** tes lulus, dan `node scripts/license-check.mjs` keluar dengan kode 0 di repo saat ini.
- [x] **Step 5: Commit** `ci: pemeriksa lisensi terlarang`.

### Task 2: Workflow CI + `ci:local`

**Files:**
- Create: `.github/workflows/ci.yml`, `scripts/ci-local.sh`
- Modify: `package.json` (skrip `ci:local`)

- [x] **Step 1:** `ci.yml` berisi job `checks` (ubuntu-latest, Node dari `.nvmrc`, pnpm cache) dengan langkah berurutan:
  1. `pnpm install --frozen-lockfile`;
  2. `pnpm lint`;
  3. `pnpm typecheck`;
  4. `pnpm test`;
  5. `gitleaks detect --redact` (seluruh riwayat);
  6. `osv-scanner --lockfile=pnpm-lock.yaml`;
  7. `node scripts/license-check.mjs`;
  8. `syft . -o cyclonedx-json=sbom.json`, lalu unggah sebagai artifact.

  Tidak ada `continue-on-error`. `permissions: contents: read`.
- [x] **Step 2:** `scripts/ci-local.sh` menjalankan langkah 1–7 secara lokal dengan `set -euo pipefail`.
- [x] **Step 3: Verifikasi.** `pnpm ci:local` keluar dengan kode 0. Tambahkan sementara dependensi berlisensi AGPL, lalu `pnpm ci:local` harus gagal di langkah lisensi. Setelah itu hapus kembali dependensi tersebut.
- [x] **Step 4: Commit** `ci: workflow checks + ci:local`.
