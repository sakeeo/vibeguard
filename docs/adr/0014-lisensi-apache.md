# ADR-0014: Lisensi Apache-2.0
- **Status:** Diterima
- **Tanggal:** 1 Desember 2026

## Keputusan
1. **Lisensi.** Kode VibeGuard dirilis dengan Apache-2.0. Repo memuat file `LICENSE` dan `NOTICE`.
2. **Alat pihak ketiga.**
   - Alat tetap dijalankan sebagai proses terpisah (ADR-0003).
   - Binary alat tidak dibundel ke repo. Binary diunduh saat pemasangan, dengan checksum diverifikasi.
   - Lisensi tiap alat dicantumkan di `THIRD_PARTY.md`.
3. **Cek lisensi di CI.** Tetap melarang AGPL dan ELv2.
4. **Kontribusi.** Memakai DCO (`Signed-off-by`), bukan CLA. Ini usulan dan bisa diubah.

## Konsekuensi
- Kompatibel dengan alat yang dipakai: MIT, Apache-2.0, dan LGPL yang dijalankan sebagai proses terpisah.
- Lisensi ini memberi perlindungan paten yang eksplisit.
