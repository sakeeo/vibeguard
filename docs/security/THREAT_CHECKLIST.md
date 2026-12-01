# Checklist Threat Model — VibeGuard local-first (Fase 8)

| | |
| :--- | :--- |
| Tanggal | 1 Desember 2026 |
| Acuan | [THREAT_MODEL.md](../THREAT_MODEL.md) (T01–T27 dari versi SaaS, T28–T33 local-first), ADR-0012 |
| Status | ✅ terkendali, dengan bukti otomatis · ⚠️ sebagian, sisa risiko dijelaskan · ➖ tidak berlaku setelah pivot local-first |

Bukti merujuk ke file tes yang dijalankan CI di setiap push. Uji manual dicatat bila ada.

| ID | Ancaman | Status | Kontrol yang ada | Bukti |
| :--- | :--- | :---: | :--- | :--- |
| T01 | SSRF ke jaringan internal/metadata cloud | ✅ | Validasi URL, IP dipin lewat `lookup`, cek ulang setiap redirect, blok IPv4/IPv6 privat/mapped/NAT64/6to4. **Semua** request Chromium lewat safe fetcher, jadi tidak butuh egress proxy | `packages/net/src/policy.test.ts`, `fetch.test.ts` ("DNS rebinding", "redirect ke IP metadata"), `packages/collector/src/collect.test.ts` ("memblokir … alamat internal"); manual: API dashboard dan container menolak `169.254.169.254` |
| T02 | Konten target mengeksploitasi browser/parser | ⚠️ | Unduhan, websocket, dan service worker diblokir; hanya document/script/xhr/fetch; batas ukuran. Sandbox Chromium dipakai bila tersedia; Docker: non-root dan FS read-only | `collect.test.ts` ("launchBrowser (T02 sandbox)"). **Sisa risiko:** di sistem yang membatasi user namespace (mis. Ubuntu 24.04+), Chromium jalan tanpa sandbox; status tampil di Pengaturan |
| T03 | Target lambat/besar menghabiskan sumber daya | ✅ | Timeout fetch 15 detik, body maks 5 MB, skrip maks 2 MB × 50, maks 100 request/halaman, timeout job 120 detik, timeout alat | `fetch.test.ts` ("body melebihi batas", "timeout"), `packages/queue/src/queue.test.ts`, `packages/scanner/src/tools.test.ts` |
| T04 | Dipakai massal / DDoS ke pihak ketiga | ✅ | Bukan layanan publik (satu pengguna lokal). 1 req/detik per domain | `packages/net/src/rate-limit.test.ts` |
| T05 | Dipakai memindai situs orang lain | ⚠️ | Mode pasif, centang izin (FR-23) / `--i-own-this` / `i_own_this`, User-Agent jujur dengan URL proyek, log audit, kebijakan di README & SECURITY.md | `apps/worker/src/pipeline.test.ts` ("tanpa persetujuan … ditolak"), `packages/cli/src/cli.test.ts`, `mcp.test.ts`. **Sisa risiko:** fork bisa menghapus kontrol (lihat T32) |
| T06 | Isi data target tersimpan/tampil | ✅ | HEAD + `count=exact` untuk Supabase; body dibuang setelah dihitung; tes etika korpus | `packages/rules/src/corpus.test.ts` (uji etika di setiap aplikasi), `pipeline.test.ts`, `packages/supabase/src/supabase.test.ts` ("tidak pernah membaca isi tabel"), `apps/worker/src/supabase-scan.test.ts` |
| T07 | Secret dicoba ke penyedianya | ✅ | Tidak ada kode yang memanggil API penyedia secret; deteksi murni pola | Tinjauan kode; `packages/rules/src/rules/secrets.ts` hanya memakai regex dan entropi |
| T08 | Database bocor → kredensial Supabase terbaca | ⚠️ | AES-256-GCM; kunci di `VIBEGUARD_SECRET_KEY` atau `secret.key` 0600; cabut menghapus ciphertext | `packages/supabase/src/crypto.test.ts`, `integrations.test.ts`. **Sisa risiko:** kunci dan database ada di folder yang sama (belum keychain OS, ADR-0015) |
| T09 | Secret utuh di temuan/log/ekspor | ✅ | `maskSecret` di normalizer sebelum disimpan; pesan galat disaring | `packages/core/src/mask.test.ts`, `packages/scanner/src/normalize.test.ts`, `pipeline.test.ts` ("secret mentah tidak pernah masuk database"), `packages/cli/src/repo.test.ts` |
| T10 | IDOR antarpengguna | ➖ | Satu pengguna; semua akses butuh token lokal (T28) | `apps/web/lib/guard.test.ts` |
| T11 | Pengambilalihan akun | ➖ | Tidak ada akun | — |
| T12 | Menghubungkan Supabase orang lain | ✅ | Kepemilikan kredensial = bukti akses; sesi read-only; log audit; peringatan role superuser | `integrations.test.ts`, `supabase.test.ts` |
| T13 | `.well-known` dipalsukan | ➖ | Verifikasi `.well-known` diganti centang izin | — |
| T14 | Prompt injection lewat MCP | ✅ | Output `{notice, data}`, string dari target dipotong ≤200 dan dibersihkan dari karakter kontrol/markup, hanya tool baca | `packages/cli/src/mcp.test.ts` ("nama file berisi instruksi disaring") |
| T15 | Token passthrough MCP | ➖ | MCP lewat stdio lokal, tanpa token/OAuth | — |
| T16 | Agen melakukan perubahan | ✅ | Tidak ada `apply_fix`; semua tool `readOnlyHint` | `mcp.test.ts` ("daftar tool: semua readOnlyHint") |
| T17 | LLM mengubah temuan | ✅ | Temuan dan skor final sebelum penjelas dipanggil; LLM hanya mengisi teks awam | `apps/worker/src/explain.ts` (tidak menyentuh severity/status), `explain.test.ts` |
| T18 | Data sensitif terkirim ke LLM | ✅ | Opsional (pakai key sendiri); payload hanya data aturan generik | `explain.test.ts` ("payload ke LLM tidak memuat URL target, bukti, nama tabel") |
| T19 | Aturan salah (peringatan palsu/celah terlewat) | ⚠️ | Korpus 37 aplikasi; setiap aturan web ≥ 2 positif + negatif menjebak; FP Kritis/Tinggi diukur (< 10%); tanda "bukan masalah" | `corpus.test.ts`, `packages/rules/src/rules.test.ts`. **Sisa risiko:** korpus masih sintetis; aturan PAY/AI-001 heuristik (ditandai "dugaan") |
| T20 | Rantai pasok (alat/DB celah dimodifikasi) | ⚠️ | Lockfile beku, kebijakan `minimumReleaseAge` pnpm (sudah terbukti menolak paket baru sehari), cek lisensi, SBOM, OSV di CI, alat eksternal tidak dibundel | `scripts/license-check.test.mjs`, `.github/workflows/ci.yml`. **Sisa risiko:** data retire.js/KEV/EPSS diunduh via HTTPS tanpa tanda tangan; dipakai hanya untuk prioritas |
| T21 | Paket npm dibajak/typosquatting | ⚠️ | Provenance + Trusted Publishing (OIDC), rilis hanya dari tag, uji tarball di folder kosong | `.github/workflows/release.yml`. **Butuh pemilik:** 2FA akun npm dan konfigurasi Trusted Publisher |
| T22 | Tautan laporan bisa ditebak | ➖ | Tidak ada tautan berbagi; ID acak 20 karakter | `packages/core/src/ids.test.ts` |
| T23 | XSS dari konten target | ✅ | React meng-escape; ekspor HTML di-escape + CSP tanpa skrip | `apps/web/lib/present.test.ts` (payload XSS) |
| T24 | Penyangkalan aksi | ✅ | `audit_log` append-only (trigger) untuk scan, integrasi, tanda, hapus data | `packages/db/src/db.test.ts` ("audit_log append-only"), `supabase-scan.test.ts` (urutan audit) |
| T25 | Data melewati masa simpan | ✅ | `purgeExpired` saat start dan harian (90 hari) | `db.test.ts` ("purgeExpired") |
| T26 | Webhook pembayaran dipalsukan | ➖ | Pembayaran dihapus (tanpa tier) | — |
| T27 | Izin token Supabase terlalu luas | ✅ | Diganti role pembaca tanpa hak tabel + sesi read-only; SQL role disediakan di UI | `supabase.test.ts` ("sesi read-only", tanpa query tulis) |
| T28 | CSRF ke API lokal | ✅ | Token lokal di cookie HttpOnly SameSite=Strict + cek `Origin` untuk aksi | `guard.test.ts` ("POST wajib Origin yang sama"); manual: 403 di server dan container |
| T29 | DNS rebinding ke localhost | ✅ | Allowlist `Host` (127.0.0.1/localhost/[::1] + port) | `guard.test.ts`; manual: 421 di server dan container |
| T30 | Dashboard terbuka di jaringan (`--host 0.0.0.0`) | ✅ | Peringatan keras, token tetap wajib, default 127.0.0.1; Docker dipetakan ke 127.0.0.1 | `apps/web/scripts/start.mjs`; manual: log container |
| T31 | File `~/.vibeguard/` dibaca pengguna lain | ✅ | Folder 0700; database/WAL/SHM dan token 0600; launcher `umask 077`; kunci AES di keychain OS, bukan di folder data (ADR-0018). File `secret.key` hanya fallback dengan peringatan | `db.test.ts` ("berizin 0600 (T31) walau umask longgar"); `crypto.test.ts` (keychain, migrasi, fallback); manual: `stat` pada folder data dan `vibeguard doctor` |
| T34 | Perekam korpus membocorkan nilai asli ke repo | ⚠️ | Domain diganti `*.corpus.test`, secret/email disamarkan, `corpus validate` menolak sisa nilai sensitif, Gitleaks pre-commit. **Sisa risiko:** penyamaran bergantung pada pola yang dikenal | `corpus.test.ts`; `vibeguard corpus validate` di CI |
| T32 | Fork menghapus kontrol etika | ⚠️ | Tidak bisa dicegah secara teknis; kebijakan di README/SECURITY, User-Agent jujur | Dokumen |
| T33 | Paket/binary dimodifikasi saat instalasi | ⚠️ | Provenance di workflow rilis; Chromium diunduh oleh Playwright resmi | `release.yml`. **Sisa risiko:** belum ada rilis npm pertama untuk diverifikasi |

## Ringkasan
- ✅ 19 · ⚠️ 8 · ➖ 6 (dari 33 ancaman).
- **Prioritas sisa risiko:**
  1. Sandbox Chromium di sistem dengan pembatasan user namespace (T02) → sarankan Docker atau `VIBEGUARD_CHROMIUM_SANDBOX=1` bila didukung.
  2. Kunci enkripsi di keychain OS (T08).
  3. Korpus kasus nyata (T19).
  4. Tanda tangan data celah (T20).
  5. Aktifkan 2FA npm dan Trusted Publisher sebelum rilis (T21/T33).
