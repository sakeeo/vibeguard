# ADR-0011: Integrasi Supabase lewat OAuth Management API
- **Status:** Digantikan oleh ADR-0015 (1 Desember 2026, pivot ke alat pribadi open source)
- **Tanggal:** 30 November 2026

## Keputusan
1. **Cara menghubungkan.** Pengguna menghubungkan proyek Supabase lewat OAuth Supabase Management API, bukan dengan menempelkan connection string Postgres.
2. **Cakupan izin.** VibeGuard meminta cakupan seminimal mungkin. Tujuannya hanya membaca metadata:
   - RLS;
   - policy;
   - grant;
   - advisor/linter.
3. **Penyimpanan token.**
   - Access token dan refresh token disimpan terenkripsi (ADR-0005).
   - Token dicabut saat pengguna memutus integrasi.
4. **Batas akses data.** Sistem tidak menjalankan `SELECT` ke tabel pengguna (FR-12, NFR-05).
5. **Bukti kepemilikan.** Persetujuan OAuth oleh pemilik proyek menjadi bukti kepemilikan untuk pemeriksaan database (FR-20).

## Perlu dicek saat implementasi
Berikut ini berasal dari pengetahuan umum dan belum dicek ke dokumentasi Supabase:
- **Granularitas scope.** Apakah OAuth Management API menyediakan cakupan baca saja yang cukup granular.
- **Endpoint pembacaan.** Endpoint mana yang bisa membaca policy dan grant.

Kalau ternyata hanya tersedia akses tulis atau akses penuh, perlu ada keputusan ulang. Pilihannya: menerima risiko itu dengan kontrol tambahan, atau beralih ke role Postgres baca saja.
