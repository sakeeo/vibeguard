# ADR-0015: Kredensial pihak ketiga disimpan lokal
- **Status:** Diterima
- **Tanggal:** 1 Desember 2026
- **Menggantikan:** ADR-0005 (enkripsi dengan KMS) dan ADR-0011 (OAuth Supabase)

## Keputusan
1. **Supabase.** Pengguna memasukkan sendiri salah satu dari:
   - Personal Access Token Supabase;
   - connection string Postgres dengan role baca saja (lebih disarankan).
   OAuth app tidak dipakai lagi.
2. **Tempat penyimpanan**, berurutan sesuai prioritas:
   - keychain OS, kalau tersedia;
   - variabel env;
   - file `~/.vibeguard/credentials`, dienkripsi AES-256-GCM dengan key di keychain atau env `VIBEGUARD_SECRET`, dan diberi izin file 0600.
3. **Batas penyebaran.** Kredensial tidak pernah masuk ke database, log, laporan, atau LLM.
4. **Batas akses data.** Tetap tidak boleh ada `SELECT` ke tabel pengguna. Yang dibaca hanya metadata (FR-03/12).
5. **Dashboard.** Kredensial bisa dihapus kapan saja dari halaman Pengaturan.

## Konsekuensi
- KMS tidak diperlukan.
- Bukti kepemilikan Supabase sekarang adalah kredensial itu sendiri.
- Cakupan izin bergantung pada token yang dibuat pengguna. Dokumentasi menyarankan role baca saja.
