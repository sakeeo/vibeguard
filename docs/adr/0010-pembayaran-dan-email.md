# ADR-0010: Pembayaran DOKU dan email Resend
- **Status:** Digantikan oleh ADR-0012 (1 Desember 2026, pivot ke alat pribadi open source)
- **Tanggal:** 30 November 2026

## Pembayaran: DOKU
**Penggunaan**
- Untuk langganan paket Builder, Pro, dan Agensi, serta add-on.

**Status pembayaran**
- Status ditentukan oleh webhook DOKU.
- Setiap webhook wajib divalidasi tanda tangannya.
- Pemrosesan bersifat idempoten per ID transaksi.

Ini adalah aturan yang sama dengan yang VibeGuard periksa pada aplikasi pelanggan (FR-02), sehingga menjadi bagian dari dogfooding.

**Data kartu**
- Data kartu tidak pernah melewati server VibeGuard; pembayaran memakai halaman atau checkout DOKU.

**Yang belum dicek**
- Dukungan DOKU untuk tagihan berulang (*recurring*).
- Jika *recurring* tidak didukung, perlu skema tagihan manual tiap bulan.

## Email: Resend
**Penggunaan**
- Magic link.
- Notifikasi hasil scan.
- Tagihan.

**Konfigurasi domain**
- Domain pengirim memakai SPF, DKIM, dan DMARC.

**Isi email**
- Email tidak memuat detail temuan atau secret, hanya tautan ke dashboard yang memerlukan login.

## Konsekuensi
- Resend memproses alamat email di luar Indonesia. Ini adalah pengecualian yang tercatat di ADR-0007.
