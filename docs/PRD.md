# PRD — VibeGuard (MVP)

| | |
| :--- | :--- |
| Status | Draf v1.0, menunggu persetujuan |
| Penyetuju | Pemilik produk (stakeholder tunggal) |
| Tanggal | 30 November 2026 |
| Target rilis MVP | 6 minggu sejak PRD disetujui |

Kode kebutuhan: **FR** = fungsional, **NFR** = non-fungsional. **[standar]** berarti berasal dari standar global. **[rancangan]** berarti keputusan desain produk.

---

## 1. Latar belakang dan masalah
Aplikasi buatan AI (Lovable, Bolt, Cursor, VibeCoder) cepat jadi, tetapi sering bocor tanpa disadari pembuatnya. Pola yang paling sering muncul:
- Tabel Supabase terbuka. Sekitar 57% aplikasi berbasis Supabase yang dipindai bisa dibaca tanpa login.
- Secret ada di frontend. Ditemukan pada sekitar 1 dari 23 aplikasi.
- Webhook pembayaran tidak divalidasi.

*Angka statistik di atas berasal dari riset sebelumnya. Sumber primernya perlu dilampirkan sebelum dipakai untuk pemasaran.*

## 2. Tujuan produk
VibeGuard memindai aplikasi buatan AI dan memberikan:
- satu skor keamanan A–F yang mencakup frontend, database, dan webhook;
- laporan dalam bahasa awam Indonesia;
- saran perbaikan yang siap ditempel, termasuk prompt untuk builder AI.

### Pembeda
| Kemampuan | VibeGuard | Snyk/Semgrep/ZAP | Supabase Advisor |
| :--- | :---: | :---: | :---: |
| Frontend + DB + webhook dalam satu skor | ✓ | — | — |
| Bahasa awam Indonesia | ✓ | — | — |
| Pemeriksaan Midtrans/Xendit/DOKU | ✓ | — | — |
| Prompt perbaikan untuk builder AI | ✓ | — | — |
| MCP untuk agen AI | ✓ | — | — |
| Opsi audit oleh manusia | ✓ | — | — |

## 3. Pengguna
| Persona | Profil | Kanal |
| :--- | :--- | :--- |
| P1 (utama) | Founder non-teknis dengan MVP buatan AI yang sudah punya pengguna | Web scanner, laporan awam, prompt perbaikan |
| P2 | Developer yang memakai Cursor/Claude Code | CLI, MCP |
| Sekunder | Startup awal yang butuh laporan untuk investor; agensi/software house yang menyerahkan aplikasi ke klien | Paket Agensi, add-on |

Bukan target MVP: tim keamanan enterprise.

**Pasar:** Indonesia dulu, dengan laporan berbahasa Indonesia dan acuan UU PDP/ITE. Sistem dibangun siap i18n sejak awal. Laporan berbahasa Inggris menyusul di fase 2.

## 4. Cakupan

### 4.1 Kanal, sesuai urutan prioritas
1. Web scanner (URL), sebagai pintu masuk gratis.
2. CLI (`npx vibeguard`).
3. MCP server, hanya untuk scan dan saran perbaikan.
4. Integrasi Supabase memakai token baca untuk pemeriksaan RLS dan grant.

### 4.2 Di luar MVP (fase 2)
- GitHub App/Action (SARIF diunggah otomatis). Ekspor SARIF dari CLI tetap masuk MVP.
- Integrasi Cloudflare.
- Mode aktif: OWASP ZAP, uji IDOR/BOLA, uji login/reset password.
- `apply_fix` lewat MCP.
- Integrasi token Firebase.
- Verifikasi kepemilikan lewat DNS TXT dan token GitHub.
- Laporan berbahasa Inggris.

## 5. Standar acuan
| Standar | Versi | Dipakai untuk |
| :--- | :--- | :--- |
| OWASP Top 10 | 2025 | Kategori temuan web |
| OWASP ASVS | 5.0.0 | Checklist audit (L1), baseline VibeGuard sendiri (L2) |
| OWASP Top 10 untuk LLM | 2025 | Temuan endpoint AI dan keamanan MCP |
| CWE | — | ID kelemahan per temuan |
| CVSS 4.0, EPSS, CISA KEV | — | Prioritas celah library |
| SARIF | 2.1.0 | Format laporan CI |
| Supabase RLS docs | Terbaru | Aturan Supabase |
| MCP Security Best Practices | 2025-11-25 | Keamanan MCP server |
| RFC 9116 | — | security.txt milik VibeGuard |
| NIST SSDF, ISO/IEC 29147 | — | Proses pengembangan aman dan pengungkapan celah (belum dicek ke sumber) |

## 6. Kebutuhan fungsional

### 6.1 Taksonomi temuan
**FR-01 [standar]:** setiap temuan wajib memuat:
- ID aturan;
- kategori OWASP Top 10:2025;
- CWE;
- tingkat risiko;
- bukti berupa lokasi dan potongan kode/data yang sudah disamarkan;
- langkah perbaikan.

**FR-02 [rancangan]:** cakupan pemeriksaan.

| Pemeriksaan | OWASP | Contoh CWE | Kanal | MVP |
| :--- | :--- | :--- | :--- | :---: |
| Tabel Supabase tanpa RLS, atau policy `using (true)` | A01 | 284/639 | Web (pasif), integrasi Supabase | ✓ |
| Aturan Firestore/Storage Firebase terbuka | A01 | 284 | Web (pasif) | ✓ |
| Header keamanan, CORS `*`, source map terbit | A02 | 16/942/540 | Web, CLI | ✓ |
| Library bercelah | A03 | Sesuai CVE | Web (JS), CLI | ✓ |
| Secret di frontend atau repo | A04/A02 | 798 | Web, CLI | ✓ |
| Webhook pembayaran (Midtrans/Xendit/DOKU) tanpa validasi tanda tangan | A08 | 345 | CLI | ✓ |
| Endpoint AI tanpa batas request | LLM10 | 770 | CLI | ✓ |
| System prompt atau key AI terekspos | LLM07/LLM02 | 200 | Web, CLI | ✓ |
| Stack trace bocor di pesan error | A10 | 209 | Web, CLI | ✓ |
| IDOR/BOLA (pengguna A membaca data pengguna B) | A01 | 639 | Mode aktif | — |
| Login/reset password lemah, tanpa batas percobaan | A07 | 307 | Mode aktif | — |

*Pemetaan CWE adalah contoh, bukan daftar resmi.*

**FR-03 [standar: Supabase]:** aturan Supabase memeriksa empat hal:
1. RLS aktif di semua tabel pada skema yang diekspos API.
2. Policy tidak terlalu longgar.
3. Grant untuk `anon`/`authenticated` sudah dicabut di tabel yang tidak memerlukannya. Menambah policy tidak mencabut grant.
4. `service_role` tidak pernah muncul di kode klien.

**FR-04 [rancangan]:** audit manual adalah jasa manusia, bukan fitur otomatis. Di produk, ini muncul sebagai:
- tombol "Minta audit";
- checklist ASVS 5.0 L1 sebagai template kerja internal.

Paket "siap investor" memakai ASVS L2.

### 6.2 Penilaian risiko
**FR-05 [standar]:** prioritas celah library:
- tingkat keparahan memakai CVSS 4.0;
- peluang eksploitasi memakai EPSS;
- celah yang masuk CISA KEV otomatis naik ke prioritas tertinggi.

**FR-06 [rancangan]:** temuan konfigurasi dinilai dengan matriks dampak × kemudahan eksploitasi, menghasilkan Kritis, Tinggi, Sedang, Rendah, atau Info. Contoh: tabel berisi data pribadi yang bisa dibaca anonim dinilai **Kritis**.

**FR-07 [rancangan]:** skor A–F dihitung dari temuan terberat lebih dulu. Satu temuan Kritis membuat skor maksimal D. Rumus skor dipublikasikan.

**FR-08 [rancangan]:** pengguna bisa menandai temuan sebagai "bukan masalah" atau "risiko diterima", dengan alasan. Tanda ini dipakai untuk memperbaiki aturan.

### 6.3 Output dan laporan
**FR-09 [standar: GitHub]:** CLI bisa mengekspor SARIF 2.1.0 dengan ketentuan:
- `$schema` wajib ada;
- ID aturan unik;
- fingerprint per temuan;
- ukuran maksimal 10 MB;
- lolos Microsoft SARIF validator.

**FR-10 [rancangan]:** format lain yang didukung:
- JSON untuk API dan MCP;
- laporan web dan PDF berbahasa Indonesia, dalam versi awam dan versi teknis.

**FR-11 [rancangan]:** secret selalu disamarkan. Hanya 4 karakter awal dan akhir yang tampil, dan nilai utuhnya tidak pernah disimpan.

**FR-19 [rancangan]:** setiap temuan punya saran perbaikan siap tempel: SQL policy, potongan kode, dan prompt untuk builder AI.

### 6.4 Etika pemindaian
**FR-12 [rancangan, dasar UU ITE]:**
- **Mode pasif:** hanya membaca yang memang publik (HTML, JS, header). Untuk Supabase/Firebase, sistem hanya memeriksa apakah respons berhasil, tanpa menyimpan atau menampilkan isi datanya. Tidak ada login dan tidak ada request yang mengubah data.
- **Mode aktif:** hanya boleh berjalan setelah kepemilikan terverifikasi dan pengguna menyetujui cakupannya. Mode ini masuk fase 2.

**FR-13 [rancangan]:** secret yang ditemukan tidak pernah dicoba ke layanan penyedianya.

**FR-14 [standar: RFC 9116]:** VibeGuard menerbitkan `/.well-known/security.txt` dan kebijakan pengungkapan celah. Temuan pada aplikasi orang lain dikirim secara privat.

**FR-20 [rancangan]:** verifikasi kepemilikan di MVP:
- file `.well-known` untuk URL;
- token Supabase dengan cakupan baca untuk pemeriksaan database.

### 6.5 MCP server
**FR-15 [standar]:** MCP server tidak menerima token yang tidak diterbitkan untuk dirinya, dan tidak meneruskan token ke API lain (*token passthrough*).

**FR-16 [standar]:** kalau MCP bertindak sebagai proxy OAuth, wajib ada:
- persetujuan per klien;
- pencocokan `redirect_uri` yang persis;
- `state` sekali pakai.

Dynamic Client Registration tidak dipakai.

**FR-17 [rancangan, LLM01]:** isi halaman yang dipindai diperlakukan sebagai data tidak tepercaya. Isi itu dibungkus dan dibersihkan sebelum dikirim ke agen.

**FR-18 [rancangan, LLM06]:** MVP hanya menyediakan alat `scan` yang bersifat baca. Kalau `apply_fix` ditambahkan di fase 2, alat itu wajib meminta konfirmasi pengguna dan tidak pernah menjalankan SQL ke database produksi tanpa persetujuan eksplisit.

### 6.6 Akun dan paket
**FR-21 [rancangan]:** akses per jenis fitur:
- **Scan pasif tanpa daftar:** menampilkan skor dan 3 temuan teratas, dengan batas laju per IP.
- **Laporan lengkap:** butuh email.
- **CLI, MCP, dan integrasi Supabase:** butuh akun.

**FR-22 [rancangan]:** paket dan harga (estimasi, perlu diuji ke pasar):

| Paket | Isi | Harga |
| :--- | :--- | :--- |
| Gratis | Scan URL pasif, skor A–F, 3 temuan teratas | Rp0 |
| Builder | Laporan lengkap, saran perbaikan, 3 proyek, scan ulang | Rp99–149 rb/bulan |
| Pro | Isi Builder, ditambah CLI, MCP, integrasi Supabase, 10 proyek, pemantauan mingguan | Rp299–499 rb/bulan |
| Agensi | Proyek tanpa batas, laporan berlogo sendiri | Rp1–2 jt/bulan |
| Add-on audit manual | Audit oleh manusia | Rp2–7 jt |
| Add-on "siap investor" | Audit, dokumen kebijakan, dan checklist UU PDP | Rp5–15 jt |

## 7. Kebutuhan non-fungsional
Semua angka target di bagian ini adalah **target awal**. Angka-angka ini dikalibrasi setelah uji korpus dan beta.

| Kode | Kebutuhan | Target |
| :--- | :--- | :--- |
| NFR-01 | Keputusan "ada celah" dibuat oleh aturan deterministik (regex, AST, parser SQL, uji HTTP). LLM hanya menulis penjelasan. | Wajib |
| NFR-02 | Setiap aturan punya kasus uji positif dan negatif, diuji pada korpus sekitar 20 aplikasi rentan buatan sendiri | Wajib |
| NFR-03 | Tingkat peringatan palsu untuk temuan Kritis/Tinggi | Di bawah 10% |
| NFR-04 | Batas laju mode pasif; User-Agent mencantumkan nama dan URL kontak | 1 request/detik per domain |
| NFR-05 | Token pengguna dienkripsi, berizin minimal, dan bisa dicabut. Isi data target tidak disimpan. | Hasil scan disimpan 90 hari |
| NFR-06 | Log audit untuk akses berbasis token dan scan aktif: siapa, kapan, target, cakupan | Wajib |
| NFR-07 | Pengembangan aman: review kode, scan dependensi, SBOM, rilis CLI dengan npm provenance | Wajib |
| NFR-08 | Aplikasi VibeGuard sendiri memenuhi ASVS 5.0 | Level 2 |
| NFR-09 | Dogfooding: VibeGuard memindai dirinya sendiri | Setiap rilis |
| NFR-10 | Durasi scan pasif URL | Di bawah 60 detik (p90) |
| NFR-11 | Durasi scan CLI untuk repo di bawah 50 ribu baris | Di bawah 2 menit |
| NFR-12 | Pembaruan database celah dan template | Harian |
| NFR-13 | Ketersediaan web scanner | 99,5% |
| NFR-14 | Kalau salah satu alat gagal, scan tetap menghasilkan hasil parsial berlabel jelas | Wajib |
| NFR-15 | Seluruh teks antarmuka dan laporan siap i18n | Wajib |

## 8. Kendala teknis
| Kelompok | Alat |
| :--- | :--- |
| Mesin pemindai MVP | Gitleaks, Nuclei + templates, Trivy, OSV-Scanner, retire.js, Supabase splinter, Opengrep (dijalankan sebagai proses terpisah) |
| Fase 2 | OWASP ZAP, hanya untuk mode aktif terverifikasi |
| Dilarang | Kumpulan aturan Semgrep, TruffleHog (AGPL), Bearer (ELv2), karena lisensinya |
| Aplikasi | Next.js (dashboard), worker Node + Playwright, Postgres, LLM hanya untuk penjelasan |

Rincian seperti antrian, penyimpanan token, dan versi alat dicatat di ADR.

## 9. Alur utama
```mermaid
flowchart LR
  A[Masukkan URL] --> B[Scan pasif]
  B --> C[Skor A-F + 3 temuan teratas]
  C -->|isi email| D[Laporan lengkap + saran perbaikan]
  D -->|berlangganan| E[Proyek, scan ulang, CLI/MCP]
  E -->|verifikasi .well-known / token Supabase| F[Pemeriksaan RLS & grant]
  D -->|Minta audit| G[Audit manual]
```

## 10. Metrik sukses (60 hari setelah rilis)
- 300 scan gratis.
- 30 akun terdaftar.
- 10 pelanggan berbayar atau 2 audit manual.
- Metrik pendukung:
  - persentase temuan Kritis yang diperbaiki lalu dipindai ulang;
  - retensi bulanan pelanggan berbayar.

Kalau target tidak tercapai, VibeGuard diposisikan sebagai pintu masuk ke jasa audit, bukan produk utama.

## 11. Kriteria penerimaan MVP
- Semua aturan Kritis/Tinggi lolos korpus uji, dengan peringatan palsu di bawah 10%.
- SARIF dari CLI lolos validator dan tampil di GitHub code scanning tanpa peringatan ganda.
- Tes otomatis membuktikan mode pasif tidak menyimpan isi data target.
- Pemeriksaan berbasis token Supabase tidak bisa berjalan tanpa verifikasi.
- MCP lolos uji prompt injection dari halaman target.
- Secret tersamarkan di semua format output.

## 12. Jadwal (6 minggu)
| Minggu | Pekerjaan |
| :--- | :--- |
| 1–3 | Mesin pemindai yang mengintegrasikan alat open-source; aturan Supabase/Firebase/secret/header |
| 4–5 | Laporan web/PDF, skor, CLI + SARIF, MCP, integrasi Supabase |
| 6 | Uji korpus, kalibrasi aturan, dogfooding, rilis |

## 13. Risiko dan hal terbuka
- **Risiko hukum (UU ITE):** dimitigasi dengan mode pasif yang ketat, FR-12, dan FR-13.
- **Asumsi yang belum diuji:** harga paket dan target metrik.
- **Belum diketahui:** cara resmi menaruh CVSS/EPSS di SARIF untuk GitHub. Perlu diuji langsung.
- **Belum dicek ke sumber:** NIST SSDF, ISO/IEC 29147, CISA KEV, npm provenance.
- **Sumber belum dilampirkan:** statistik 57% dan 1 dari 23 aplikasi.
