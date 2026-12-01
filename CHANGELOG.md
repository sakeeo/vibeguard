# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [SemVer](https://semver.org/lang/id/).

## [Belum dirilis]
### Ditambahkan
- Korpus nyata tahap awal: 6 lab S1 lokal tanpa deploy (`labs/s1/`) direkam ke `corpus/s1-*` lewat perekam korpus yang sama. Label `expect` berasal dari desain lab dan menunggu tinjauan pemilik (`status: needs-label`). Rekam ulang: `VG_RECORD_LABS=1 pnpm vitest run packages/cli/src/labs.record.test.ts`.

### Diperbaiki
- `corpus record`: kunci jaringan fixture kini ikut disamarkan (sebelumnya domain asli tersimpan), path acak VG-ERR-001 direkam sebagai pola `re:`, respons Supabase/Firebase direkam sebagai jumlah saja, ref Supabase netral tetap 20 karakter agar VG-SUPA-001 bisa diputar ulang, `projectId` Firebase disamarkan, nilai `.env` dan remote `.git/config` yang terbuka disamarkan.
- `vibeguard doctor` mengenali chromium-headless-shell yang dipasang `install-browser`.

## [0.2.0] — 2026-12-01
### Ditambahkan
- `npx @muhammadlim/vibeguard ui` menyalakan dashboard langsung dari paket npm (Next standalone dibundel, 6 MB, batas 80 MB). Uji asap tarball di CI memeriksa token, Host, Origin, SSRF, dan contoh laporan.
- `vibeguard install-browser` mengunduh Chromium dengan versi playwright-core yang sama; `ui` tetap menyala dan scan URL memberi pesan jelas bila Chromium belum ada.
- `vibeguard doctor`: sumber kunci (env/keychain/file), ketersediaan keychain, Chromium, versi, dan izin folder data.
- `vibeguard corpus record` + `vibeguard corpus validate`: perekam kasus nyata dengan penyamaran domain, secret, dan email, plus metadata wajib (ADR-0019).

### Keamanan
- Kunci AES-256 disimpan di keychain OS (macOS Keychain, Windows Credential Manager, Linux Secret Service) lewat `@napi-rs/keyring`. Kunci lama di `secret.key` dimigrasi otomatis, diverifikasi dengan membacanya kembali, lalu file dihapus dan dicatat sebagai `key.migrated` di `audit_log`. Tanpa keychain, alat tetap jalan dengan fallback file + peringatan di Pengaturan dan `doctor`.

## [0.1.3] — 2026-12-01
### Keamanan
- Rilis kini diterbitkan lewat npm Trusted Publishing (OIDC dari GitHub Actions), tanpa token npm tersimpan.

## [0.1.2] — 2026-12-01
### Diperbaiki
- `vibeguard version` dan SARIF `toolVersion` kini membaca versi dari `package.json` (0.1.1 masih mencetak 0.1.0). Workflow rilis memeriksa kecocokannya.

## [0.1.1] — 2026-12-01
Rilis pertama di npm sebagai **`@muhammadlim/vibeguard`** (nama `vibeguard` ditolak npm karena terlalu mirip `vibe-guard`). Perintah CLI tetap `vibeguard`. Tag `v0.1.0` tidak pernah terbit di npm.

### Keamanan (Fase 8)
- File database/WAL/SHM berizin 0600 dan launcher `umask 077` (T31).
- Sandbox Chromium mode auto, status di Pengaturan, `VIBEGUARD_CHROMIUM_SANDBOX` (T02).
- Prioritas celah library dengan CISA KEV dan EPSS (FR-05).
- Checklist threat model T01–T33 dengan bukti tes (`docs/security/THREAT_CHECKLIST.md`).

### Ditambahkan
- Dashboard lokal (Next.js, `127.0.0.1:4317`) dengan proteksi Host/token/Origin: scan URL pasif, laporan A–F, detail temuan, salin perbaikan, tandai "bukan masalah", ekspor HTML/JSON/SARIF, contoh laporan.
- Mesin scan pasif: safe fetcher anti-SSRF (GET/HEAD, IP dipin, 1 req/detik), pengumpul Chromium yang seluruh request-nya lewat safe fetcher.
- 23 aturan: web (Supabase/Firebase terbuka, secret di bundle, header/CORS/source map/cookie, library bercelah, stack trace, system prompt), metadata Supabase (RLS, policy, grant, bucket), dan repo (secret, service_role di klien, webhook pembayaran tanpa verifikasi, endpoint AI tanpa login/rate limit, dependensi via OSV).
- Integrasi Supabase milik sendiri: connection string role pembaca, terenkripsi AES-256-GCM, sesi read-only yang hanya membaca katalog.
- CLI `vibeguard` (`scan`, `scan-url`, `mcp`, `rules list`), SARIF 2.1.0, kode keluar CI, `.vibeguardignore`.
- MCP server stdio (tool baca saja, output disaring sebagai data tidak tepercaya).
- Korpus 19 aplikasi uji dengan metrik peringatan palsu per aturan, dan dogfooding di CI.
