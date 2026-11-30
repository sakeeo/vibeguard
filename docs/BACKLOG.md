# Backlog MVP 6 Minggu — VibeGuard

| | |
| :--- | :--- |
| Status | Draf v1.0 |
| Lingkungan dev | Server lokal, DeepSeek API, Resend, login Google/GitHub dan magic link (sementara untuk dev) |
| Prioritas | **M** = wajib MVP, **S** = sebaiknya, **C** = jika sempat |
| Estimasi | Poin relatif (1, 2, 3, 5, 8). Belum dikalibrasi dengan kecepatan tim. |

Kriteria penerimaan umum (*Definition of Done*) untuk setiap story:
- tes otomatis lulus;
- review kode selesai;
- tidak ada secret di log;
- teks UI memakai kunci i18n.

## Peta minggu
| Minggu | Fokus | Epic |
| :--- | :--- | :--- |
| 1 | Fondasi dan mesin | E1, E2 (awal) |
| 2 | Aturan web pasif | E2, E3 |
| 3 | Supabase, skor, LLM | E3, E4, E5 |
| 4 | Web app, akun, laporan | E6, E7 |
| 5 | CLI, MCP, paket | E8, E9, E10 |
| 6 | Korpus, keamanan, rilis | E11, E12 |


> ## ⚠️ Perubahan v2 (1 Desember 2026)
> Software Engineering akan menyusun ulang roadmap dan rencana. Ini dampaknya ke backlog.
>
> **Dihapus:**
> - E6-2 dan E6-3 (email dan login);
> - E6-5 (verifikasi `.well-known`);
> - E7-3 (logo agensi);
> - E8-4 (upload);
> - E9-3 (token MCP);
> - seluruh E10 (paket dan DOKU);
> - E12-5 diubah menjadi dokumen open source.
>
> **Diubah:**
> - E1-3 dan E1-5: migrasi ke SQLite dan runner di dalam proses (ADR-0013). Kode Postgres dan pg-boss Fase 1 diganti.
> - E4-1 dan E4-2: kredensial Supabase lokal (ADR-0015), tanpa OAuth.
> - E5-2: LLM opsional dengan key milik pengguna, dan template jadi default.
> - E6-1: beranda lokal tanpa rate limit per IP.
> - E6-4: kelola target dan riwayat, tanpa tes IDOR.
>
> **Baru:**
>
> | ID | Story | Prio | Poin |
> | :--- | :--- | :---: | :---: |
> | V2-1 | Sebagai pengguna, saya menjalankan `npx vibeguard ui` dan dashboard terbuka di `127.0.0.1` | M | 3 |
> | V2-2 | Sebagai sistem, API lokal menolak `Origin`/`Host` asing dan request tanpa token lokal (T28–T30) | M | 3 |
> | V2-3 | Sebagai pengguna, saya wajib mencentang persetujuan sebelum scan URL, dan persetujuan itu tercatat di audit log (FR-23) | M | 2 |
> | V2-4 | Sebagai pengunjung repo, saya membuka mode demo tanpa kredensial (FR-25) | M | 3 |
> | V2-5 | Sebagai pengguna, saya mengatur kredensial, LLM, retensi, dan "hapus semua data" di halaman Pengaturan | M | 3 |
> | V2-6 | Sebagai sistem, kredensial disimpan di keychain atau file terenkripsi (ADR-0015) | M | 3 |
> | V2-7 | Sebagai maintainer, repo memuat LICENSE (Apache-2.0), NOTICE, THIRD_PARTY, CONTRIBUTING (DCO), SECURITY, CODE_OF_CONDUCT, dan template issue | M | 2 |
> | V2-8 | Sebagai pengunjung, README berisi demo GIF, cara pasang, arsitektur, dan kebijakan pemakaian yang sah | M | 2 |
> | V2-9 | Sebagai sistem, binary alat diunduh saat pemasangan dengan checksum terverifikasi | M | 3 |
>
> **Perkiraan total:** sekitar 150 poin, turun dari sekitar 200. Angka ini belum dikalibrasi dengan kapasitas tim.

---

## E1. Fondasi (minggu 1)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E1-1 | Sebagai dev, saya punya monorepo (`apps/web`, `apps/worker`, `packages/core`, `packages/cli`) yang berjalan di server lokal | M | 3 | `pnpm dev` menjalankan web, worker, dan Postgres lokal |
| E1-2 | Sebagai dev, saya punya skema `Finding`/`ScanResult` sebagai JSON Schema dan tipe TypeScript hasil generate | M | 3 | Validasi skema dipakai di worker dan API |
| E1-3 | Sebagai dev, saya punya migrasi DB sesuai DATA_MODEL | M | 3 | Semua tabel terbentuk, dan `audit_log` tidak bisa di-update atau dihapus |
| E1-4 | Sebagai dev, saya punya CI: lint, tes, scan dependensi, cek lisensi terlarang, SBOM | M | 3 | Build gagal kalau ada lisensi AGPL/ELv2 (ADR-0003) |
| E1-5 | Sebagai dev, saya punya antrian job Postgres dengan retry dan timeout | M | 3 | Job gagal 3× masuk dead-letter (ADR-0002) |
| E1-6 | Sebagai dev, lingkungan lokal saya bisa disiapkan dengan satu perintah: `docker compose` untuk Postgres dan object storage kompatibel S3 (misalnya MinIO), Supabase CLI (`supabase start`), dan Firebase Emulator untuk korpus | M | 3 | `README` berisi langkah setup. `.env.example` lengkap tanpa nilai asli, `.env*` masuk `.gitignore`, dan secret scan di pre-commit. |
| E1-7 | Sebagai dev, kredensial dev (DeepSeek, Resend, OAuth Google/GitHub) terpisah dari produksi | M | 1 | Callback OAuth ke `http://localhost:3000`. Resend memakai domain uji/sandbox. Batas biaya DeepSeek di-set. Key produksi tidak pernah dipakai di lokal. |
| E1-8 | Sebagai dev, worker lokal tetap lewat egress proxy anti-SSRF (bukan hanya di produksi) | M | 2 | Tes E2-2 berjalan di lokal dan CI dengan konfigurasi yang sama |

## E2. Mesin pemindai dan isolasi (minggu 1–2)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E2-1 | Sebagai sistem, setiap alat dijalankan lewat adapter dengan versi dipin, timeout, dan status | M | 5 | Kalau satu alat gagal, scan tetap selesai dengan status `partial` (NFR-14) |
| E2-2 | Sebagai sistem, URL divalidasi anti-SSRF (resolve dan pin IP, blok IP privat, cek ulang setiap redirect) | M | 5 | Tes: `127.0.0.1`, `169.254.169.254`, `[::1]`, DNS rebinding, dan redirect ke IP privat semuanya ditolak (ADR-0004) |
| E2-3 | Sebagai sistem, worker berjalan di container non-root dengan filesystem read-only dan batas sumber daya | M | 3 | Konfigurasi container terdokumentasi dan diuji |
| E2-4 | Sebagai sistem, batas laju 1 req/detik per domain dan User-Agent VibeGuard dipakai | M | 2 | NFR-04 terukur di tes |
| E2-5 | Sebagai sistem, normalizer memetakan output alat ke `Finding`, menyamarkan bukti, dan menghitung fingerprint | M | 5 | Tes: secret tidak pernah tersimpan utuh (FR-11) |
| E2-6 | Sebagai sistem, Playwright memuat halaman dan mengumpulkan JS, header, dan cookie | M | 3 | Unduhan dan request non-GET diblokir |

## E3. Aturan (minggu 2–3)
Satu story per aturan. Setiap story wajib menyertakan kasus uji positif dan negatif (RULE_CATALOG).

| ID | Story | Prio | Poin |
| :--- | :--- | :---: | :---: |
| E3-1 | VG-SUPA-001 tabel terbaca anonim (tanpa menyimpan isi) | M | 5 |
| E3-2 | VG-SUPA-005 `service_role` di klien | M | 2 |
| E3-3 | VG-FB-001/002 Firebase terbuka | M | 5 |
| E3-4 | VG-SEC-001/003 dan VG-AI-002 secret di web, file sensitif | M | 5 |
| E3-5 | VG-HDR-001..004 header, CORS, source map, cookie | M | 3 |
| E3-6 | VG-DEP-001 retire.js, ditambah pengayaan CVSS/EPSS/KEV | M | 3 |
| E3-7 | VG-ERR-001 stack trace | M | 2 |
| E3-8 | VG-AI-003 system prompt terekspos | S | 2 |
| E3-9 | VG-SEC-002, VG-DEP-002 untuk CLI (Gitleaks, OSV-Scanner) | M | 3 |
| E3-10 | VG-PAY-001/002 webhook DOKU/Midtrans/Xendit (Opengrep) | M | 5 |
| E3-11 | VG-AI-001 endpoint AI tanpa batas | M | 3 |
| E3-12 | Tes otomatis: mode pasif tidak menyimpan isi data target, dan HTTP client hanya mengirim GET/HEAD | M | 3 |
| E3-13 | **Spike:** uji `HEAD` + `Prefer: count=exact` PostgREST dan akses anon ke OpenAPI di proyek Supabase lokal (RULE_CATALOG VG-SUPA-001) | M | 1 |
| E3-14 | Aturan usulan VG-SEC-004, VG-AI-004, VG-ERR-002 (status `experimental`) | C | 3 |

## E4. Integrasi Supabase (minggu 3)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E4-1 | Sebagai pengguna Pro, saya menghubungkan Supabase lewat OAuth | M | 5 | `state` sekali pakai, PKCE, token terenkripsi (ADR-0005/0011) |
| E4-2 | Sebagai pengguna, saya bisa mencabut integrasi kapan saja | M | 2 | Token dihapus dan di-*revoke*, tercatat di audit log |
| E4-3 | Sebagai sistem, VG-SUPA-002/003/004/006 dijalankan dari metadata, ditambah splinter | M | 5 | Tidak ada `SELECT` ke tabel pengguna |
| E4-4 | **Spike:** cek scope baca-saja di OAuth Supabase | M | 2 | Hasilnya diputuskan di ADR-0011 |

## E5. Skor dan penjelasan (minggu 3)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E5-1 | Sebagai sistem, nilai A–F dihitung sesuai SCORING_SPEC 1.0 | M | 3 | Tes untuk semua contoh di §5 dan vektor uji §7 |
| E5-2 | Sebagai pengguna, saya mendapat penjelasan awam/teknis dan prompt perbaikan dari DeepSeek | M | 5 | Hanya data tersamarkan yang dikirim. Kalau DeepSeek gagal, teks template dipakai. Severity tidak bisa diubah (ADR-0006). |
| E5-3 | Sebagai sistem, penjelasan di-cache per aturan dan konteks | S | 2 | Biaya per scan tercatat |

## E6. Web app dan akun (minggu 4)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E6-1 | Sebagai pengunjung, saya memasukkan URL dan melihat skor serta 3 temuan teratas tanpa daftar | M | 5 | Ada batas laju per IP. Hasil muncul kurang dari 60 detik (p90, NFR-10). |
| E6-2 | Sebagai pengunjung, saya memasukkan email untuk membuka laporan lengkap | M | 3 | Magic link lewat Resend |
| E6-3 | Sebagai pengguna, saya login dengan magic link, Google, atau GitHub | M | 5 | ADR-0009. Akun digabung hanya untuk email terverifikasi. |
| E6-4 | Sebagai pengguna, saya mengelola proyek dan riwayat scan | M | 3 | Otorisasi per objek (tes IDOR, T10) |
| E6-5 | Sebagai pengguna, saya memverifikasi kepemilikan lewat `.well-known` | M | 3 | FR-20 |
| E6-6 | Sebagai pengguna, saya menandai temuan "bukan masalah"/"risiko diterima" beserta alasannya | M | 2 | FR-08. Tanda tetap berlaku saat scan ulang. |

## E7. Laporan (minggu 4)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E7-1 | Sebagai founder, saya melihat laporan web versi awam dan teknis dalam Bahasa Indonesia | M | 5 | Konten target di-escape, CSP ketat (T23) |
| E7-2 | Sebagai founder, saya mengunduh laporan PDF | M | 3 | Secret tersamarkan |
| E7-3 | Sebagai agensi, laporan memakai logo saya | C | 3 | Paket Agensi |

## E8. CLI (minggu 5)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E8-1 | Sebagai developer, saya menjalankan `npx vibeguard scan` dan melihat hasil `pretty` | M | 5 | Repo kurang dari 50 ribu baris selesai dalam 2 menit (NFR-11) |
| E8-2 | Sebagai developer, saya mengekspor `--format json\|sarif` | M | 3 | SARIF lolos validator. Upload ke GitHub tanpa peringatan ganda. |
| E8-3 | Sebagai developer, saya memakai `--fail-on` di CI | M | 1 | Kode keluar sesuai kontrak |
| E8-4 | Sebagai developer, saya `login` dan `--upload` hasil ke proyek | S | 3 | Hanya temuan tersamarkan yang diunggah (ADR-0008) |
| E8-5 | Sebagai maintainer, CLI dirilis ke npm dengan provenance | M | 2 | NFR-07 |

## E9. MCP (minggu 5)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E9-1 | Sebagai developer, agen AI saya memanggil `scan_url`, `get_scan`, dan `get_finding` | M | 5 | Semua tool hanya baca |
| E9-2 | Sebagai sistem, output MCP dibungkus sebagai data tidak tepercaya | M | 2 | Lolos tes prompt injection dari halaman target (FR-17) |
| E9-3 | Sebagai sistem, MCP hanya menerima token beraudience `vibeguard-mcp` | M | 3 | Tanpa *passthrough* (FR-15) |

## E10. Paket dan pembayaran (minggu 5)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E10-1 | Sebagai sistem, kuota dan fitur dibatasi per paket | M | 3 | Sesuai PRD FR-22 |
| E10-2 | Sebagai pengguna, saya berlangganan lewat DOKU | S | 5 | Webhook divalidasi tanda tangannya dan diproses idempoten (T26) |
| E10-3 | **Spike:** cek dukungan tagihan berulang DOKU | M | 1 | Hasilnya diputuskan di ADR-0010 |
| E10-4 | Sebagai pengguna, saya bisa menekan "Minta audit" | S | 1 | Email ke tim internal |

## E11. Kualitas dan korpus (minggu 2–6, berjalan terus)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E11-1 | Sebagai tim, kami punya korpus sekitar 20 aplikasi rentan dan aplikasi bersih, masing-masing dengan `expected.json` | M | 8 | Data dummy saja |
| E11-2 | Sebagai tim, CI melaporkan presisi, recall, dan tingkat peringatan palsu per aturan | M | 3 | Merge aturan Kritis/Tinggi diblokir kalau peringatan palsu di atas 10% |
| E11-3 | Sebagai tim, DB celah dan template diperbarui harian | M | 2 | NFR-12 |

## E12. Keamanan dan rilis (minggu 6)
| ID | Story | Prio | Poin | Kriteria penerimaan |
| :--- | :--- | :---: | :---: | :--- |
| E12-1 | Sebagai publik, saya menemukan `/.well-known/security.txt` dan kebijakan pengungkapan celah | M | 1 | FR-14 |
| E12-2 | Sebagai tim, job retensi 90 hari menghapus data scan dan berkas | M | 2 | Tes penghapusan berjalan |
| E12-3 | Sebagai tim, VibeGuard memindai dirinya sendiri (dogfooding) | M | 2 | NFR-09 |
| E12-4 | Sebagai tim, kontrol threat model T01–T27 dicek satu per satu | M | 3 | Checklist ditandatangani |
| E12-5 | Sebagai tim, halaman ToS, kebijakan privasi (termasuk transfer data luar negeri), dan kebijakan scan tersedia | M | 2 | Isi dari pihak legal (di luar tim dev) |

---

## Ringkasan beban
- **Total:** sekitar 200 poin (M ≈ 175), ditambah sekitar 11 poin story engineering (E1-6..8, E3-13..14).
- Kapasitas tim belum diketahui, jadi kelayakan 6 minggu **belum bisa dipastikan**. Hitung ulang setelah sprint pertama.
- **Kandidat yang ditunda kalau waktu kurang:**
  - E3-8;
  - E5-3;
  - E7-3;
  - E8-4;
  - E10-2 (pembayaran manual dulu);
  - E10-4.
