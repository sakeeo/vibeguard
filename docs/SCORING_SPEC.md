# Scoring Spec — VibeGuard (versi rumus 1.0)

| | |
| :--- | :--- |
| Status | Draf. Rumus ini dipublikasikan sesuai FR-07. |
| Acuan | FR-05, FR-06, FR-07 |

Semua angka di dokumen ini adalah **target awal**. Angka-angka itu dikalibrasi setelah uji korpus dan beta. Setiap perubahan menaikkan `formulaVersion`.

## 1. Tingkat keparahan temuan

### 1.1 Temuan konfigurasi dan kode (FR-06)
Tingkat keparahan ditentukan dari matriks **dampak × kemudahan eksploitasi**.

| Dampak ↓ / Kemudahan → | Mudah (anonim, tanpa alat khusus) | Sedang (butuh akun atau pengetahuan) | Sulit (butuh kondisi khusus) |
| :--- | :--- | :--- | :--- |
| **Tinggi**: data pribadi/keuangan terbaca atau berubah, akses admin, kerugian uang | Kritis | Tinggi | Sedang |
| **Sedang**: data non-pribadi, penyalahgunaan biaya, pengambilalihan sebagian | Tinggi | Sedang | Rendah |
| **Rendah**: kebocoran informasi teknis | Sedang | Rendah | Info |

Setiap aturan di Rule Catalog memiliki tingkat keparahan default. Aturan hanya boleh menaikkan tingkat itu jika ada bukti dampak yang lebih tinggi. Contoh: tabel bernama `users` atau `payments` yang bisa dibaca anonim dinaikkan menjadi Kritis.

### 1.2 Celah library (FR-05)
| Kondisi | Tingkat |
| :--- | :--- |
| Masuk CISA KEV | **Kritis** (otomatis) |
| CVSS 4.0 ≥ 9.0 | Kritis |
| CVSS 7.0–8.9 | Tinggi. Naik ke Kritis jika EPSS ≥ 0,5. |
| CVSS 4.0–6.9 | Sedang. Naik ke Tinggi jika EPSS ≥ 0,5. |
| CVSS < 4.0 | Rendah |
| Hanya ada di devDependencies atau tidak dimuat di produksi | Turun satu tingkat (minimal Info) |

Jika skor CVSS 4.0 tidak tersedia, sistem memakai skor CVSS 3.x dan menandai sumber skornya.

## 2. Temuan yang dihitung
- Temuan berstatus `open` dihitung.
- Temuan berstatus `not_an_issue` dan `accepted_risk` **tidak dihitung**. Laporan tetap menampilkannya beserta alasannya.
- Temuan dengan `confidence = tentative` tidak memengaruhi batas nilai (§3 langkah 1). Temuan ini hanya mengurangi poin sebesar 50%.
- Temuan yang identik (fingerprint sama) dihitung satu kali.

## 3. Rumus nilai A–F
Langkah 1 menentukan nilai maksimal dari temuan terberat. Langkah 2 mengurangi poin dalam batas itu.

**Langkah 1. Batas nilai berdasarkan temuan terberat**

| Temuan terberat yang `open` | Nilai maksimal |
| :--- | :--- |
| ≥ 1 Kritis | D (≥ 3 Kritis → F) |
| ≥ 1 Tinggi | C |
| ≥ 1 Sedang | B |
| Hanya Rendah/Info, atau tidak ada temuan | A |

**Langkah 2. Poin**
```
points = 100 − Σ penalti   (minimum 0)
penalti: Kritis 40, Tinggi 15, Sedang 5, Rendah 1, Info 0
         penalti per aturan dibatasi 2× nilai penalti tunggalnya
```

Batas penalti per aturan mencegah satu masalah berulang (misalnya 50 tabel tanpa RLS) mendominasi skor. Tingkat keparahan tetap terlihat di jumlah temuan.

**Langkah 3. Poin ke nilai**

| Poin | Nilai |
| :--- | :--- |
| 90–100 | A |
| 75–89 | B |
| 60–74 | C |
| 40–59 | D |
| 20–39 | E |
| 0–19 | F |

**Nilai akhir** = nilai yang lebih buruk antara hasil langkah 1 dan hasil langkah 3.

**Scan parsial**
- Jika ada alat yang gagal, nilai tetap dihitung.
- Status scan ditampilkan sebagai `partial`, dengan label "Penilaian belum lengkap".
- Nilai tidak ditampilkan sebagai A jika alat untuk kategori A01 atau A04/A02 gagal.

## 4. Urutan temuan (untuk "3 temuan teratas")
Temuan diurutkan dengan kunci berikut, berurutan:
1. Tingkat keparahan.
2. KEV.
3. EPSS (menurun).
4. `confidence`.
5. Kategori OWASP (A01 lebih dulu).
6. `ruleId`.

## 5. Contoh
| Kasus | Langkah 1 | Poin | Nilai |
| :--- | :--- | :--- | :--- |
| 1 tabel tanpa RLS (Kritis) dan 2 header hilang (Rendah) | D | 100 − 40 − 2 = 58 → D | **D** |
| 2 Tinggi dan 3 Sedang | C | 100 − 30 − 10 (batas per aturan, jika aturannya sama) = 60 → C | **C** |
| Hanya 4 Rendah | A | 96 → A | **A** |
| 3 Kritis dari aturan berbeda | F | 100 − 120 → 0 | **F** |

## 6. Tampilan untuk awam
| Nilai | Kalimat |
| :--- | :--- |
| A | Aman untuk pemeriksaan dasar |
| B | Cukup aman, ada perbaikan kecil |
| C | Ada celah serius, perbaiki sebelum promosi |
| D | Ada celah kritis, data pengguna berisiko |
| E/F | Sangat berisiko, perbaiki segera |

Setiap nilai disertai catatan: "Skor ini mencakup pemeriksaan otomatis mode pasif, bukan jaminan keamanan penuh."

## 7. Vektor uji (wajib jadi unit test `packages/scoring`)
Vektor ini dihitung dari rumus §2–3 di atas. Kalau rumus berubah, vektor diperbarui bersama `formulaVersion`.

| # | Temuan | Poin | Langkah 3 | Langkah 1 | **Nilai** |
| :--- | :--- | ---: | :--- | :--- | :--- |
| 1 | Tidak ada | 100 | A | A | **A** |
| 2 | 1 Rendah + 1 Info | 99 | A | A | **A** |
| 3 | 1 Tinggi | 85 | B | C | **C** |
| 4 | 1 Kritis | 60 | C | D | **D** |
| 5 | 10× VG-SUPA-001 Kritis (satu aturan, batas 2× = 80) | 20 | E | D | **E** |
| 6 | 2 Kritis dari aturan berbeda | 20 | E | D | **E** |
| 7 | 3 Kritis dari aturan berbeda | 0 | F | F | **F** |
| 8 | 1 VG-PAY-001 Kritis, `tentative` (penalti 50% = 20, tidak memengaruhi batas) | 80 | B | A | **B** |
| 9 | 1 Tinggi berstatus `accepted_risk` (tidak dihitung) | 100 | A | A | **A** |
| 10 | Tidak ada temuan, tetapi alat A01 gagal (`partial`) | 100 | A | bukan A | **B, "Penilaian belum lengkap"** |
| 11 | Tidak ada temuan, hanya alat DEP yang gagal (`partial`) | 100 | A | A | **A, berlabel parsial** |
| 12 | 2 Tinggi (aturan sama) + 3 Sedang (aturan sama) | 100 − 30 − 10 = 60 | C | C | **C** |

**Catatan engineering:**
- Vektor 10: aturan "bukan A" diimplementasikan sebagai "maksimal B".
- Vektor 8: satu temuan Kritis yang masih `tentative` menghasilkan B. Perlu dikonfirmasi bahwa hasil ini memang yang diinginkan secara produk.
- Langkah 1 memakai temuan berstatus `open` yang `confidence`-nya bukan `tentative`.
