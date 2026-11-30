# VibeGuard

Scanner keamanan untuk aplikasi buatan AI (vibe coding). Dokumen produk dan arsitekturnya ada di [`docs/`](docs/). Rencana implementasi per fase ada di [`docs/superpowers/plans/`](docs/superpowers/plans/2026-11-30-00-roadmap.md).

## Struktur
| Folder | Isi |
| :--- | :--- |
| `apps/web` | Next.js: dashboard, API `/v1`, MCP (dibuat di Fase 4) |
| `apps/worker` | Scan worker (Fase 2) |
| `packages/core` | Skema temuan, aturan, skor, dipakai bersama oleh semua kanal |
| `packages/cli` | CLI `npx vibeguard` (Fase 6) |
| `scripts/` | Skrip dev & CI |
| `dev/` | Konfigurasi layanan dev lokal |

## Prasyarat
- Node **22 LTS** (lihat `.nvmrc`; `engine-strict` aktif)
- pnpm 11 (`corepack enable` atau `npm i -g pnpm`)
- Docker Engine + Docker Compose v2
- Opsional: `gitleaks`, `osv-scanner`, `syft`. Kalau tidak terpasang, skrip otomatis memakai image Docker yang versinya dipin.

## Setup pertama kali
```bash
pnpm install          # juga memasang hook pre-commit (lefthook + gitleaks)
cp .env.example .env  # lalu isi kredensial DEV (lihat di bawah)
pnpm dev:up           # Postgres 16 + object storage S3 lokal
pnpm test
```

| Perintah | Fungsi |
| :--- | :--- |
| `pnpm dev:up` / `dev:down` / `dev:reset` | Menyalakan, mematikan, atau mereset (hapus volume) layanan lokal |
| `pnpm test` / `typecheck` / `lint` | Pemeriksaan kode |
| `pnpm ci:local` | Menjalankan pemeriksaan yang sama dengan CI (termasuk secret, celah dependensi, lisensi) |

Layanan lokal (port bisa diganti lewat env `VG_PG_PORT` / `VG_S3_PORT`):

| Layanan | Alamat | Kredensial dev |
| :--- | :--- | :--- |
| Postgres 16 | `localhost:5432`, DB `vibeguard` | `vibeguard` / `vibeguard` |
| S3 (SeaweedFS) | `http://localhost:9000`, bucket `vibeguard-dev` | `vibeguard` / `vibeguard-dev-secret` |

Image `minio/minio` sudah tidak tersedia publik, jadi object storage dev memakai SeaweedFS (Apache-2.0). Kode aplikasi hanya bergantung pada API S3.

## Kredensial dev
Pakai akun dan key **khusus dev**. Jangan pernah memakai key produksi di mesin lokal.

| Variabel | Cara mendapatkan |
| :--- | :--- |
| `DEEPSEEK_API_KEY` | Buat key di dashboard DeepSeek, lalu set batas biaya. `DEEPSEEK_MONTHLY_BUDGET_USD` dipakai aplikasi sebagai rem tambahan. |
| `RESEND_API_KEY`, `RESEND_FROM` | Buat API key di Resend dan pakai domain uji/sandbox |
| `GOOGLE_CLIENT_ID/SECRET` | Google Cloud Console → OAuth client (Web). Redirect URI: `http://localhost:3000/api/auth/callback/google` |
| `GITHUB_CLIENT_ID/SECRET` | GitHub → Settings → Developer settings → OAuth Apps. Callback: `http://localhost:3000/api/auth/callback/github` |
| `KEK_DEV_BASE64` | `openssl rand -base64 32` (kunci enkripsi token, khusus dev) |

`.env` dan `.env.*` (kecuali `.env.example`) tidak ikut di-commit, dan hook pre-commit menolak commit yang berisi secret.

## Keamanan repo
- **Pre-commit:** `gitleaks git --staged` menolak commit yang berisi secret.
- **Peringatan palsu:** setelah ditinjau, peringatan palsu dicatat di `.gitleaksignore` (fingerprint) atau ditandai `gitleaks:allow` di baris yang bersangkutan.
- **CI:** lisensi AGPL/ELv2 dan dependensi tanpa lisensi yang jelas membuat build gagal (PRD §8).

Uji manual bahwa hook pre-commit aktif:
```bash
printf 'const k = "sk_live_%s";\n' "$(openssl rand -hex 14)" > tmp-secret.ts
git add tmp-secret.ts && git commit -m test   # harus DITOLAK
git rm --cached tmp-secret.ts && rm tmp-secret.ts
```
