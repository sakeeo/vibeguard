# ADR-0012: Alat pribadi local-first, satu pengguna
- **Status:** Diterima
- **Tanggal:** 1 Desember 2026
- **Menggantikan:** ADR-0007 (hosting), ADR-0009 (autentikasi), ADR-0010 (pembayaran dan email)

## Konteks
VibeGuard berubah dari SaaS menjadi alat pribadi yang dirilis sebagai portofolio open source. Keputusan pemilik produk:
- tidak ada pendaftaran;
- tidak ada admin;
- tidak ada paket atau tier;
- produk berbentuk **web app dengan dashboard lokal**;
- scan URL publik tetap ada.

## Keputusan
1. **Cara menjalankan.** VibeGuard dijalankan oleh pemakainya sendiri dengan satu perintah, `npx vibeguard ui` (atau `pnpm start` dari clone). Perintah ini menyalakan:
   - server web lokal (Next.js, dashboard + API internal);
   - worker scan di proses yang sama atau proses anak.
2. **Akses jaringan.** Server hanya mendengarkan `127.0.0.1`. Kalau pengguna menjalankan dengan `--host 0.0.0.0`, aplikasi menampilkan peringatan keras dan mewajibkan token akses lokal (lihat poin 3).
3. **Proteksi lokal.**
   - Token acak dibuat saat pertama kali dijalankan dan disimpan di folder data.
   - Token itu dipakai sebagai cookie untuk dashboard, supaya situs lain di browser yang sama tidak bisa memanggil API lokal (CSRF dan DNS rebinding ke localhost).
   - Header `Host` dan `Origin` diperiksa.
   - Ini **bukan** sistem akun.
4. **Hal yang tidak ada:**
   - akun dan login;
   - email;
   - pembayaran dan kuota;
   - admin;
   - hosting oleh VibeGuard.
5. **CLI.** CLI (`vibeguard scan`, `scan-url`) tetap bisa berjalan tanpa server dan tanpa dashboard.
6. **Lokasi data.** Semua data berada di mesin pengguna, di `~/.vibeguard/` (bisa diubah lewat env).

## Konsekuensi
- **Hilang:** hosting, UU PDP untuk data pihak lain, DOKU, Resend, OAuth Google/GitHub, dan sekitar 9 tabel.
- **Risiko baru:**
  - API lokal bisa diserang dari browser (T28–T29);
  - alat dipakai orang lain untuk memindai situs tanpa izin (T05, kini ditanggung pemakai).
- **Kebutuhan baru:**
  - kebijakan pemakaian di README;
  - centang persetujuan di setiap scan URL.
