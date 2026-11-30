# Rencana 0.1 — Monorepo + Lingkungan Dev Lokal

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** developer baru bisa menjalankan `pnpm install && pnpm dev:up && pnpm test` dan mendapat monorepo, Postgres lokal, dan object storage lokal yang siap dipakai.

**Architecture:** pnpm workspace dengan `apps/web`, `apps/worker`, `packages/core`, dan `packages/cli` (ADR-0001). Infrastruktur lokal dijalankan dengan Docker Compose. Rahasia hanya ada di `.env` lokal, dan pre-commit memblokir secret.

**Tech Stack:** Node 24 LTS, pnpm 9+, TypeScript 5 (strict), Vitest, Docker Compose, Postgres 16, MinIO, Gitleaks (pre-commit lewat lefthook).

**Spec:** [BACKLOG](../../BACKLOG.md) E1-1, E1-6, E1-7; [ADR-0001](../../adr/0001-monolit-modular.md); [roadmap](2026-11-30-00-roadmap.md)

## Hasil eksekusi (1 Desember 2026)
Selesai dan terverifikasi. Ada beberapa penyimpangan dari rencana:
- **Node 22 LTS**, bukan 24, karena itu versi yang terpasang di mesin dev. `engines: ">=22.12 <25"`.
- **TypeScript 6**, karena typescript-eslint belum mendukung TS 7.
- **SeaweedFS** (Apache-2.0) menggantikan MinIO, karena image `minio/minio` tidak lagi tersedia publik. Port host tetap 9000, dan env diganti dari `VG_MINIO_PORT` menjadi `VG_S3_PORT`.
- **Gitleaks, OSV-Scanner, dan Syft** dijalankan lewat image Docker yang versinya dipin, kalau binary-nya tidak terpasang (`scripts/gitleaks.sh`, `scripts/ci-local.sh`).
- **Pre-commit** memakai `gitleaks git --staged`, karena `protect` sudah usang di v8.30.

## Global Constraints
- Lihat [roadmap § Global Constraints](2026-11-30-00-roadmap.md#global-constraints).
- `.env*` tidak pernah di-commit, kecuali `.env.example` yang hanya berisi nama variabel tanpa nilai asli.
- Kredensial dev (DeepSeek, Resend, Google, GitHub) terpisah dari produksi. Callback OAuth: `http://localhost:3000/api/auth/callback/<provider>`.

## Review Focus
1. Mesin tanpa Docker berjalan: `pnpm dev:up` harus gagal dengan pesan yang jelas, bukan stack trace. Ditangani di Task 2 (`scripts/dev-check.mjs`).
2. Port 5432/9000 sudah dipakai: port di compose bisa diatur lewat env `VG_PG_PORT`/`VG_MINIO_PORT`. Ditangani di Task 2.
3. Ada developer yang meng-commit `.env`: ditolak oleh pre-commit dan CI (Task 3, dan rencana 0.2).
4. Versi Node salah: `engines` + `.nvmrc`, ditambah `engine-strict=true` di `.npmrc` (Task 1).
5. Path repo mengandung spasi (folder saat ini memang berspasi): semua skrip harus memberi tanda kutip pada path. Diuji di Task 2 dengan menjalankan skrip dari folder saat ini.

---

### Task 1: Kerangka workspace

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.nvmrc` (`24`), `.npmrc` (`engine-strict=true`), `tsconfig.base.json`, `vitest.workspace.ts`
- Create: `packages/core/{package.json,tsconfig.json,src/index.ts}`, `apps/worker/{package.json,tsconfig.json,src/index.ts}`, `packages/cli/{package.json,tsconfig.json,src/index.ts}`, `apps/web/package.json` (Next.js dibuat di Fase 4; untuk sekarang placeholder dengan skrip `test` kosong)
- Test: `packages/core/src/index.test.ts`

**Interfaces:**
- Produces: nama paket `@vibeguard/core`, `@vibeguard/worker`, `@vibeguard/web`, `vibeguard` (CLI); skrip root `pnpm test`, `pnpm typecheck`, `pnpm lint`.

- [x] **Step 1: Tes gagal.** `packages/core/src/index.test.ts`: `expect(CORE_VERSION).toBe("0.1.0")`.
- [x] **Step 2:** `pnpm test` gagal karena `CORE_VERSION` tidak ada.
- [x] **Step 3:** buat workspace. `tsconfig.base.json` memakai `"strict": true`, `"module": "NodeNext"`, `"target": "ES2023"`. Ekspor `export const CORE_VERSION = "0.1.0"`.
- [x] **Step 4:** `pnpm install && pnpm test && pnpm typecheck` lulus.
- [x] **Step 5: Commit** `chore: kerangka monorepo pnpm`.

### Task 2: Infrastruktur lokal (Docker Compose)

**Files:**
- Create: `compose.yaml`, `scripts/dev-check.mjs`, `.env.example`
- Modify: `package.json` (skrip `dev:up`, `dev:down`, `dev:reset`)
- Test: `scripts/dev-check.test.mjs`

**Interfaces:**
- Produces: env `DATABASE_URL=postgres://vibeguard:vibeguard@localhost:${VG_PG_PORT:-5432}/vibeguard`, `S3_ENDPOINT=http://localhost:${VG_MINIO_PORT:-9000}`, `S3_BUCKET=vibeguard-dev`. Dipakai rencana 1.2 dan 1.3.

- [x] **Step 1: Tes gagal.** `dev-check` mengekspor `checkDocker(execFn)`. Kalau `execFn` melempar error, fungsi mengembalikan `{ ok: false, message: "Docker tidak ditemukan. Instal Docker Desktop/Engine lalu jalankan ulang pnpm dev:up." }`.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** buat `compose.yaml` dengan service `postgres:16` (healthcheck `pg_isready`, volume bernama) dan `minio` (bucket `vibeguard-dev` dibuat oleh service init). Skrip `dev:up` = `node scripts/dev-check.mjs && docker compose up -d --wait`.
- [x] **Step 4:** tes lulus, lalu `pnpm dev:up` di folder ini (path berspasi) membuat kedua service berstatus `healthy`.
- [x] **Step 5:** `.env.example` berisi variabel berikut tanpa nilai: `DATABASE_URL`, `S3_*`, `DEEPSEEK_API_KEY`, `DEEPSEEK_MONTHLY_BUDGET_USD`, `RESEND_API_KEY`, `RESEND_FROM`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `APP_URL=http://localhost:3000`, `KEK_DEV_BASE64`.
- [x] **Step 6: Commit** `chore: compose lokal postgres + minio`.

### Task 3: Pengaman secret + README

**Files:**
- Create: `lefthook.yml`, `.gitleaks.toml`, `README.md`
- Modify: `package.json` (devDependency `lefthook`, skrip `prepare`)

- [x] **Step 1: Tes gagal (manual, tercatat di README).** Buat file `tmp.env` berisi `RESEND_API_KEY=re_` + 30 karakter acak, lalu `git add tmp.env && git commit -m test`. Saat ini commit masih **berhasil**.
- [x] **Step 2:** `lefthook.yml` pre-commit menjalankan `gitleaks protect --staged --redact`. `.gitleaks.toml` memakai config bawaan dan allowlist `.env.example`.
- [x] **Step 3:** ulangi Step 1. Commit sekarang **ditolak**. Hapus `tmp.env`.
- [x] **Step 4:** README berisi: prasyarat (Node 24, pnpm, Docker, Gitleaks), langkah setup, cara mendapat kredensial dev (DeepSeek, Resend domain uji, OAuth app Google/GitHub dengan callback localhost), dan aturan "jangan pakai key produksi di lokal".
- [x] **Step 5: Commit** `chore: pre-commit gitleaks + README setup`.
