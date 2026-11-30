# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [SemVer](https://semver.org/lang/id/).

## [0.1.0] — belum dirilis
### Ditambahkan
- Dashboard lokal (Next.js, `127.0.0.1:4317`) dengan proteksi Host/token/Origin: scan URL pasif, laporan A–F, detail temuan, salin perbaikan, tandai "bukan masalah", ekspor HTML/JSON/SARIF, contoh laporan.
- Mesin scan pasif: safe fetcher anti-SSRF (GET/HEAD, IP dipin, 1 req/detik), pengumpul Chromium yang seluruh request-nya lewat safe fetcher.
- 23 aturan: web (Supabase/Firebase terbuka, secret di bundle, header/CORS/source map/cookie, library bercelah, stack trace, system prompt), metadata Supabase (RLS, policy, grant, bucket), dan repo (secret, service_role di klien, webhook pembayaran tanpa verifikasi, endpoint AI tanpa login/rate limit, dependensi via OSV).
- Integrasi Supabase milik sendiri: connection string role pembaca, terenkripsi AES-256-GCM, sesi read-only yang hanya membaca katalog.
- CLI `vibeguard` (`scan`, `scan-url`, `mcp`, `rules list`), SARIF 2.1.0, kode keluar CI, `.vibeguardignore`.
- MCP server stdio (tool baca saja, output disaring sebagai data tidak tepercaya).
- Korpus 19 aplikasi uji dengan metrik peringatan palsu per aturan, dan dogfooding di CI.
