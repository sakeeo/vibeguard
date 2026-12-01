# ADR-0019: Korpus kasus nyata yang etis
- **Status:** Usulan
- **Implementasi:** perekam `corpus record` dan validator selesai di v0.2. 6 lab S1 lokal tanpa deploy (`labs/s1/`) sudah direkam ke `corpus/s1-*`, labelnya dari desain lab dan menunggu tinjauan pemilik. Belum tercakup: VG-SUPA-001 dan VG-FB-001 (butuh backend Supabase/Firebase sungguhan), 2 lab S2, dan 2 repo S3.
- **Tanggal:** 1 Desember 2026
- **Konteks terkait:** NFR-02/03, FR-12/13, UU ITE

## Konteks
Korpus saat ini berisi 23+ fixture sintetis, seperti `corpus/*/fixture.json` yang memakai domain `app.example.com`. Korpus ini membuktikan bahwa aturan berjalan, tetapi tidak membuktikan tingkat peringatan palsu pada aplikasi sungguhan (NFR-03). "Kasus nyata" tidak boleh berarti memindai aplikasi milik orang lain tanpa izin.

## Keputusan (usulan)
**Sumber kasus nyata yang diizinkan:**

| Sumber | Cara | Status |
| :--- | :--- | :--- |
| **S1. Aplikasi rentan buatan sendiri yang di-deploy sungguhan** | 5–10 aplikasi kecil dibuat dengan Lovable/Bolt/Cursor + Supabase/Firebase **milik sendiri**, di-deploy ke Vercel/Netlify, lalu dipindai. Respons direkam menjadi fixture. | Disarankan sebagai sumber utama |
| **S2. Aplikasi sengaja rentan yang open source** | Contoh: OWASP Juice Shop. Dijalankan **lokal**, lalu dipindai. | Disarankan untuk header, error, dan library. Kecocokannya dengan pola Supabase rendah. |
| **S3. Repo publik** (hanya untuk scan CLI) | Repo template atau starter Next.js+Supabase yang populer, di-clone lalu dipindai secara statis. Secret yang ditemukan **tidak dicoba** dan tidak dipublikasikan. | Boleh, dengan aturan pengungkapan (lihat di bawah) |
| **S4. Aplikasi pihak ketiga yang live** | — | **Dilarang**, kecuali ada izin tertulis dari pemiliknya |

**Format rekaman:**
1. Hasil pemindaian S1 dan S2 direkam ke format fixture yang sudah ada (`page`, `network`, `expect`) dengan perintah baru `vibeguard corpus record <url> --i-own-this`.
2. Saat direkam, domain diganti menjadi `*.corpus.test`, setiap secret diganti token palsu yang formatnya sama, dan body data tabel diganti jumlah baris saja.
3. `expect` diisi manual oleh peninjau. **Kebenaran label ditentukan manusia, bukan oleh hasil scanner.**

**Metadata per kasus:** `source` (S1–S3), `origin` (dibuat dengan alat apa), `recordedAt`, `labelledBy`, dan `notes`.

**Metrik:** CI melaporkan presisi dan tingkat peringatan palsu **secara terpisah** untuk korpus sintetis dan korpus nyata. README hanya mengutip angka dari korpus nyata.

**Pengungkapan:** kalau S3 menemukan secret atau celah sungguhan di repo publik, pemilik repo dihubungi secara privat sesuai SECURITY.md. Repo itu tidak boleh masuk korpus sampai celahnya diperbaiki atau pemiliknya setuju.

## Target v0.2 (usulan)
- Minimal **10 kasus nyata**:
  - 6 dari S1;
  - 2 dari S2;
  - 2 dari S3.
- Kasus-kasus itu mencakup aturan Kritis/Tinggi berikut: SUPA-001, SUPA-005, FB-001, SEC-001, PAY-001, dan AI-002.

## Konsekuensi
- Angka akurasi di README menjadi lebih kredibel untuk portofolio.
- Butuh waktu manual: membuat aplikasi S1 dan meninjau label.
- Proyek Supabase/Firebase milik sendiri harus dihapus atau dikunci setelah direkam, supaya tidak menjadi target nyata.
