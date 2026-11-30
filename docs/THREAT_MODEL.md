# Threat Model — VibeGuard (MVP)

| | |
| :--- | :--- |
| Status | Draf v1.0 |
| Metode | STRIDE per komponen dan per batas kepercayaan |
| Acuan | [SAD.md](SAD.md), [PRD.md](PRD.md), OWASP Top 10:2025, OWASP LLM Top 10:2025, MCP Security Best Practices |

**Skala risiko:**
- **K** = Kritis
- **T** = Tinggi
- **S** = Sedang
- **R** = Rendah

Nilai risiko adalah penilaian awal (dampak × kemungkinan) sebelum kontrol diterapkan.


> ## ⚠️ Perubahan v2 (1 Desember 2026): alat pribadi local-first
> **Ancaman yang tidak berlaku lagi:**
> - T10 (IDOR antarpengguna), T11 (pengambilalihan akun), T12, T13 (verifikasi), T15 (token MCP), T18 sebagian, T22 (tautan berbagi), T25 dalam bentuk lama, dan T26 (webhook DOKU).
> - T27 diubah: cakupan token ditentukan pengguna. Dokumentasi menyarankan role baca saja.
>
> **Ancaman yang tetap berlaku:** T01–T09, T14, T16, T17, T19–T21, T23, dan T24.
>
> **Ancaman baru:**
>
> | ID | Komponen | STRIDE | Ancaman | Risiko | Kontrol |
> | :--- | :--- | :--- | :--- | :---: | :--- |
> | T28 | API lokal | S/E | Situs jahat di browser yang sama memanggil `http://127.0.0.1:<port>/api` (CSRF) | T | Token lokal (cookie `SameSite=Strict`), cek `Origin`, tanpa CORS, request yang mengubah data wajib header khusus |
> | T29 | API lokal | S | DNS rebinding ke localhost | T | Allowlist header `Host` (`127.0.0.1`, `localhost`) |
> | T30 | Server | I/E | Pengguna menjalankan dengan `--host 0.0.0.0` sehingga dashboard terbuka di jaringan | S | Peringatan keras, token akses wajib, dan default tetap `127.0.0.1` |
> | T31 | Penyimpanan | I | File `~/.vibeguard/` (laporan berisi peta celah) dibaca proses atau pengguna lain | S | Izin folder 0700 dan file 0600, kredensial dienkripsi (ADR-0015) |
> | T32 | Distribusi | T | Pemakai memodifikasi fork untuk menghapus rate limit atau persetujuan, lalu memindai situs orang lain | S | Tidak bisa dicegah secara teknis. Diatasi dengan kebijakan pemakaian di README, User-Agent yang jujur, dan tanggung jawab hukum pada pemakai. |
> | T33 | Rilis | T | Paket npm atau binary alat yang diunduh saat pemasangan dimodifikasi | T | npm provenance, checksum binary alat, versi dipin |

## 1. Aset yang dilindungi
| Aset | Mengapa penting |
| :--- | :--- |
| A1. Token Supabase pengguna | Kalau bocor, penyerang bisa mengakses database pelanggan |
| A2. Hasil scan dan temuan | Isinya peta celah aplikasi pelanggan, sangat sensitif |
| A3. Akun dan data pribadi pengguna (email, tagihan) | Dilindungi UU PDP |
| A4. Infrastruktur worker | Bisa disalahgunakan sebagai alat serang |
| A5. Integritas temuan dan skor | Menentukan kredibilitas produk |
| A6. Paket CLI di npm | Menjadi target serangan rantai pasok |
| A7. Reputasi dan legalitas | Risiko UU ITE kalau scan melanggar batas |

## 2. Batas kepercayaan
```mermaid
flowchart LR
  subgraph TB1[Internet tidak tepercaya]
    USR[Pengguna / penyerang]
    TGT[Situs target]
    AG[Agen AI klien MCP]
  end
  subgraph TB2[Zona publik VibeGuard]
    WEB[Web App + API + MCP]
  end
  subgraph TB3[Zona sandbox]
    WK[Worker + alat]
  end
  subgraph TB4[Zona data]
    DB[(Postgres)]
    KMS[KMS]
  end
  USR --> WEB
  AG --> WEB
  WEB --> DB
  WK --> DB
  WK --> KMS
  WK --> TGT
  TGT -. konten berbahaya .-> WK
  WK --> LLM[LLM eksternal]
```

## 3. Ancaman dan kontrol
| ID | Komponen | STRIDE | Ancaman | Risiko | Kontrol | Acuan |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| T01 | Worker | E/I | SSRF: URL yang dipindai mengarah ke IP internal atau metadata cloud | K | ADR-0004: validasi dan pin IP, cek ulang setiap redirect, egress proxy, tanpa kredensial cloud | A01, CWE-918 |
| T02 | Worker | E | Konten target mengeksploitasi Playwright atau parser alat | T | Container non-root, filesystem read-only, batas sumber daya, image selalu diperbarui, unduhan diblokir | CWE-94 |
| T03 | Worker | D | Target lambat atau sangat besar menghabiskan sumber daya worker | S | Timeout per alat, batas ukuran respons, batas job per akun | A10, CWE-400 |
| T04 | Web/API | D | Scan gratis dipakai massal (abuse atau DDoS ke pihak ketiga) | T | Rate limit per IP dan akun, 1 req/detik per domain, CAPTCHA saat lonjakan, blocklist domain | NFR-04, CWE-770 |
| T05 | Etika | R/I | VibeGuard dipakai untuk memindai situs orang lain secara agresif | T | Default mode pasif, mode aktif belum ada di MVP, ToS, User-Agent dengan kontak, log permintaan | FR-12, UU ITE |
| T06 | Worker | I | Isi data target (baris Supabase/Firebase) tersimpan atau tampil | K | Body respons langsung dibuang, hanya status yang disimpan, ada tes otomatis (kriteria penerimaan) | FR-12 |
| T07 | Worker | E | Secret yang ditemukan dicoba ke layanan penyedianya | T | Tidak ada kode validasi secret, dicek lewat code review dan tes | FR-13 |
| T08 | DB | I | Database VibeGuard bocor dan token Supabase ikut terbaca | K | Envelope encryption, master key di KMS, dekripsi hanya di worker | ADR-0005, A04 |
| T09 | DB/Laporan | I | Secret utuh tersimpan di temuan, log, atau PDF | T | Penyamaran di normalizer sebelum data disimpan, sanitasi log, tes di semua format output | FR-11, CWE-532 |
| T10 | Web/API | S/E | IDOR: pengguna A melihat scan atau laporan milik pengguna B | K | Otorisasi per objek di setiap endpoint, ID acak, tes otorisasi otomatis | A01, CWE-639 |
| T11 | Web | S | Pengambilalihan akun (*credential stuffing*, magic link dicuri) | T | Batas percobaan login, token login sekali pakai dan cepat kedaluwarsa, notifikasi login | A07, CWE-307 |
| T12 | Integrasi | S | Pengguna menghubungkan Supabase milik orang lain | S | Token Supabase sendiri menjadi bukti akses, cakupan baca saja, log audit | FR-20 |
| T13 | Verifikasi | S | File `.well-known` dipalsukan lewat open redirect atau konten unggahan | S | Token acak per proyek, file diambil langsung tanpa mengikuti redirect lintas host, token kedaluwarsa | FR-20 |
| T14 | MCP | T/E | Prompt injection: teks di situs target menyuruh agen AI pengguna berbuat hal lain | T | Output dibungkus sebagai data tidak tepercaya, teks target dibersihkan dan dipotong, hanya tool baca | FR-17, LLM01 |
| T15 | MCP | S/E | Token passthrough, atau token yang tidak diterbitkan untuk MCP ikut diterima | T | Validasi audience dan issuer, tanpa passthrough, tanpa Dynamic Client Registration | FR-15/16 |
| T16 | MCP | E | Agen menjalankan perubahan tanpa izin pengguna | S | `apply_fix` tidak ada di MVP. Di fase 2 wajib konfirmasi. | FR-18, LLM06 |
| T17 | Explainer | T | LLM mengubah, menambah, atau menghapus temuan karena prompt injection dari bukti | S | LLM hanya menerima temuan final yang tersamarkan, output divalidasi skema, severity tidak bisa diubah | ADR-0006, LLM01 |
| T18 | Explainer | I | Data sensitif terkirim ke penyedia LLM | S | Hanya teks tersamarkan yang dikirim, penyedia: DeepSeek API (transfer data ke luar negeri, dicatat di ADR-0007) | NFR-05 |
| T19 | Rule engine | T | Aturan salah menyebabkan peringatan palsu atau celah terlewat, dan kredibilitas turun | T | Korpus uji positif/negatif, target peringatan palsu di bawah 10%, umpan balik "bukan masalah" | NFR-02/03 |
| T20 | Rantai pasok | T | Binary alat atau DB celah yang diunduh sudah dimodifikasi | T | Versi dipin, checksum dan tanda tangan diverifikasi, SBOM | A03, NFR-07 |
| T21 | CLI npm | T | Paket CLI dibajak atau ada typosquatting | T | npm provenance, 2FA untuk akun npm, trusted publishing dari CI | A03 |
| T22 | Laporan | I | Laporan publik atau tautan berbagi bisa ditebak | S | Tautan acak panjang dengan masa berlaku, default privat | A01 |
| T23 | Web | T | XSS dari konten target yang ditampilkan di laporan (judul halaman, path) | T | Escape semua output, CSP ketat, konten target tidak dirender sebagai HTML | A05, CWE-79 |
| T24 | Audit | R | Pengguna menyangkal telah memicu scan atau integrasi | R | `audit_log` bersifat append-only: siapa, kapan, target, cakupan | NFR-06 |
| T26 | Pembayaran | S/T | Webhook DOKU dipalsukan sehingga paket aktif tanpa membayar | T | Validasi tanda tangan, pemrosesan idempoten per ID transaksi, cek status ke API DOKU | ADR-0010, A08 |
| T27 | Integrasi | E | Token OAuth Supabase punya izin lebih luas dari yang diperlukan | T | Minta scope minimal, enkripsi token, tidak pernah menjalankan perintah tulis, log audit | ADR-0011 |
| T25 | Retensi | I | Data scan lama menumpuk melewati masa simpan | R | Job pembersih harian untuk data berumur lebih dari 90 hari | NFR-05 |

## 4. Risiko sisa dan hal terbuka
1. **Penyedia hosting di Indonesia belum dipilih (T08).** Selain itu, DeepSeek dan Resend memproses data di luar negeri (T18). Pengecualian ini perlu konfirmasi pemilik produk.
2. **T05 tidak bisa dihilangkan sepenuhnya secara teknis.** Perlu ToS dan kebijakan pemakaian wajar dari sisi legal.
3. **Mode aktif di fase 2 menambah ancaman baru**, misalnya uji BOLA yang memakai dua akun. Threat model harus diperbarui sebelum fitur itu dibangun.
4. **Belum ada uji penetrasi.** Disarankan sebelum rilis publik, sejalan dengan dogfooding (NFR-09).

## 5. Pemeliharaan
Dokumen ini ditinjau ulang:
- setiap ada komponen atau integrasi baru;
- sebelum mode aktif dan `apply_fix` dibangun;
- minimal setiap rilis besar.
