# PRD — VibeGuard

| | |
| :--- | :--- |
| Status | Draf **v2.0**: pivot dari SaaS menjadi alat pribadi open source. Versi v1.0 tersimpan di riwayat git. |
| Penyetuju | Pemilik produk |
| Tanggal | 1 Desember 2026 |
| Lisensi | Apache-2.0 (ADR-0014) |
| Bentuk | Web app dengan dashboard lokal, ditambah CLI dan MCP lokal (ADR-0012) |

Kode kebutuhan: **FR** = fungsional, **NFR** = non-fungsional. Label **[dihapus v2]** menandai kebutuhan dari v1.0 yang sudah tidak berlaku. Nomornya tidak dipakai ulang.

---

## 1. Latar belakang
Aplikasi buatan AI (Lovable, Bolt, Cursor) cepat jadi, tetapi sering bocor tanpa disadari pembuatnya. Pola yang paling sering muncul:
- tabel Supabase terbuka;
- secret ada di frontend;
- webhook pembayaran tidak divalidasi.

*Angka statistik dari riset v1 (57%, 1 dari 23) belum ada sumbernya. Jangan dicantumkan di README sebelum sumbernya ditemukan.*

## 2. Tujuan
VibeGuard adalah alat **pribadi, local-first, dan open source** untuk memindai aplikasi buatan AI. Alat ini memberikan:
- skor A–F;
- laporan berbahasa Indonesia, dalam versi awam dan teknis;
- saran perbaikan siap tempel, termasuk prompt untuk builder AI.

Selain itu, proyek ini menjadi **portofolio**. Kualitas arsitektur, keamanan, dan akurasi aturan harus terlihat dan bisa diperiksa orang lain.

### Bukan tujuan (v2)
- Akun, pendaftaran, login, admin, paket/tier, dan pembayaran.
- Layanan hosting milik VibeGuard. Setiap pemakai menjalankan alat ini sendiri.
- Audit manual sebagai jasa.

## 3. Pengguna
| Pengguna | Kebutuhan |
| :--- | :--- |
| Pemilik repo (pengguna utama) | Memindai aplikasinya sendiri lewat dashboard lokal atau CLI |
| Developer yang meng-clone repo | Bisa menjalankan alat ini dalam ≤ 5 menit dan mencoba mode demo tanpa setup |
| Pengunjung GitHub atau perekrut | Memahami nilai proyek dari README, demo, dan dokumentasi arsitektur |

## 4. Cakupan

### 4.1 Kanal
1. **Web app lokal:** `vibeguard ui` membuka dashboard di `http://127.0.0.1:<port>`. Kanal utama.
2. **CLI:** `vibeguard scan <path>` dan `vibeguard scan-url <url>`. Berjalan tanpa server.
3. **MCP lokal:** transport stdio, hanya tool baca.
4. **Integrasi Supabase:** memakai kredensial milik pengguna yang disimpan lokal (ADR-0015).

### 4.2 Scan URL publik
Fitur ini **tetap ada**. Karena alat ini bisa dipakai siapa saja, kontrolnya ada di FR-12, FR-23, NFR-04, dan anti-SSRF (ADR-0004).

### 4.3 Fase berikutnya
Fitur berikut belum dikerjakan sekarang:
- GitHub Action (SARIF);
- mode aktif;
- `apply_fix`;
- laporan bahasa Inggris.

## 5. Kebutuhan fungsional
Kebutuhan berikut tetap berlaku seperti di v1.0. Detailnya ada di RULE_CATALOG, SCORING_SPEC, dan INTERFACE_CONTRACT.

| Kode | Ringkasan | Catatan v2 |
| :--- | :--- | :--- |
| FR-01 | Setiap temuan memuat ID aturan, OWASP, CWE, risiko, bukti tersamar, dan perbaikan | Tetap |
| FR-02 | Cakupan pemeriksaan: Supabase, Firebase, secret, header, library, webhook pembayaran, AI, error | Tetap. Firebase dan webhook Midtrans/Xendit/DOKU belum diputuskan untuk dipangkas, jadi tetap masuk. |
| FR-03 | Empat pemeriksaan Supabase | Tetap |
| FR-04 | Audit manual ASVS | **[dihapus v2]** |
| FR-05–07 | CVSS/EPSS/KEV, matriks risiko, skor A–F | Tetap |
| FR-08 | Tandai "bukan masalah" atau "risiko diterima" | Tetap, disimpan lokal |
| FR-09–11 | SARIF, JSON/HTML/PDF, penyamaran secret | Tetap |
| FR-12 | Mode pasif saja; isi data target tidak disimpan | Tetap |
| FR-13 | Secret yang ditemukan tidak dicoba | Tetap |
| FR-14 | Kanal pelaporan celah | Diubah menjadi `SECURITY.md` dan GitHub Security Advisories |
| FR-15–16 | Token dan OAuth MCP | **[dihapus v2]**. MCP memakai stdio lokal tanpa token. |
| FR-17 | Output MCP diperlakukan sebagai data tidak tepercaya | Tetap |
| FR-18 | Pemisahan `scan` dan `apply_fix` | Tetap. `apply_fix` belum ada. |
| FR-19 | Saran perbaikan siap tempel | Tetap |
| FR-20 | Verifikasi kepemilikan `.well-known` | **[dihapus v2]**. Diganti FR-23. |
| FR-21–22 | Akun, login, paket, harga | **[dihapus v2]** |

### Kebutuhan baru di v2
- **FR-23 [rancangan]:** setiap scan URL meminta persetujuan eksplisit "Saya pemilik aplikasi ini atau punya izin tertulis".
  - Persetujuan dicatat di `audit_log` lokal.
  - CLI memerlukan flag `--i-own-this` atau prompt interaktif.
- **FR-24 [rancangan]:** dashboard lokal memiliki halaman berikut:
  - **Beranda:** input URL, path repo, dan riwayat scan;
  - **Progres;**
  - **Laporan;**
  - **Detail temuan;**
  - **Pengaturan:** kredensial Supabase, key LLM (opsional), masa simpan data, dan hapus semua data.
- **FR-25 [rancangan]:** **mode demo**. Laporan contoh dari korpus aplikasi rentan bisa dibuka tanpa scan dan tanpa kredensial.
- **FR-26 [rancangan]:** **pemasangan satu perintah**: `npx vibeguard ui`, atau `pnpm install && pnpm start` dari clone. Docker tidak wajib.
- **FR-27 [usulan, ADR-0016]:** LLM bersifat opsional dan memakai key milik pengguna. Tanpa key, penjelasan diambil dari template aturan.

## 6. Kebutuhan non-fungsional
| Kode | Kebutuhan | Target | Catatan v2 |
| :--- | :--- | :--- | :--- |
| NFR-01–03 | Aturan deterministik, korpus uji, peringatan palsu di bawah 10% | Tetap | |
| NFR-04 | Batas laju 1 request/detik per domain, User-Agent dengan URL repo | Tetap | Wajib dan tidak bisa dimatikan lewat konfigurasi |
| NFR-05 | Kredensial dienkripsi lokal, isi data target tidak disimpan, retensi scan | Default 90 hari, bisa diatur | ADR-0015 |
| NFR-06 | Log audit lokal untuk setiap scan dan pemakaian kredensial | Tetap | |
| NFR-07 | Review, scan dependensi, SBOM, npm provenance | Tetap | |
| NFR-08 | ASVS 5.0 L2 | Diubah ke **L1** untuk aplikasi lokal tanpa akun, ditambah kontrol khusus localhost | Usulan |
| NFR-09 | Dogfooding | Tetap | |
| NFR-10–12 | Durasi scan dan pembaruan DB celah | Tetap | |
| NFR-13 | Ketersediaan 99,5% | **[dihapus v2]** | Tidak ada layanan hosting |
| NFR-14 | Hasil parsial kalau satu alat gagal | Tetap | |
| NFR-15 | Siap i18n | Tetap | |
| NFR-16 | Server lokal hanya mendengarkan `127.0.0.1` secara default; ada proteksi CSRF dan DNS rebinding | Wajib | ADR-0012 |
| NFR-17 | Waktu dari clone sampai scan pertama (dengan mode demo) | ≤ 5 menit | Usulan |
| NFR-18 | Berjalan di Linux, macOS, dan Windows (WSL) | Node 22 LTS | Usulan. Windows native belum dicek. |

## 7. Teknologi
| Kelompok | Pilihan |
| :--- | :--- |
| Aplikasi | Next.js (dashboard + API lokal), runner scan Node + Playwright |
| Penyimpanan | **SQLite** (ADR-0013), berkas laporan di `~/.vibeguard/` |
| Mesin pemindai | Gitleaks, Nuclei, Trivy, OSV-Scanner, retire.js, splinter, Opengrep (proses terpisah, ADR-0003) |
| Dilarang | Aturan Semgrep, TruffleHog, Bearer |
| Dihapus | Postgres, pg-boss, object storage S3, DOKU, Resend, OAuth Google/GitHub |

## 8. Kelengkapan open source
- `LICENSE` (Apache-2.0), `NOTICE`, dan `THIRD_PARTY.md`.
- `README` berisi demo GIF, cara memasang, diagram arsitektur, dan **kebijakan pemakaian yang sah** (UU ITE).
- `CONTRIBUTING.md` (DCO), `SECURITY.md`, `CODE_OF_CONDUCT.md`, dan template issue/PR.
- CI publik dengan badge, serta rilis npm dengan provenance.

## 9. Kriteria penerimaan
- Semua aturan Kritis/Tinggi lolos korpus, dengan peringatan palsu di bawah 10%.
- SARIF lolos validator.
- Tes otomatis membuktikan isi data target tidak disimpan.
- Scan URL tidak bisa berjalan tanpa persetujuan (FR-23).
- API lokal menolak request dengan `Origin`/`Host` asing (NFR-16).
- MCP lolos uji prompt injection.
- Mode demo bisa dibuka setelah clone tanpa kredensial apa pun.

## 10. Metrik keberhasilan (portofolio)
*Usulan, belum diputuskan:*
- 23 aturan tercakup korpus, dengan presisi tercatat di README.
- CI hijau dan cakupan tes inti ≥ 80%.
- Waktu dari clone sampai scan pertama ≤ 5 menit.

## 11. Hal terbuka
1. **ADR-0016 (LLM opsional BYOK)** belum dijawab eksplisit oleh pemilik produk.
2. **Firebase dan webhook pembayaran:** dipertahankan atau dipangkas.
3. **Tenggat baru:** tenggat 6 minggu dari v1 belum dikonfirmasi ulang.
4. **Metrik portofolio** di §10.
5. **Statistik riset dan standar yang belum dicek** (lihat v1 §13) masih berlaku.
