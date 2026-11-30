# ADR-0009: Autentikasi pengguna
- **Status:** Digantikan oleh ADR-0012 (1 Desember 2026, pivot ke alat pribadi open source)
- **Tanggal:** 30 November 2026

## Keputusan
**Metode login**
- Email magic link, dikirim lewat Resend.
- OAuth Google.
- OAuth GitHub.

**Penggabungan akun**
- Satu akun bisa punya beberapa metode login.
- Akun digabung otomatis hanya kalau email dari penyedia OAuth berstatus terverifikasi.

**Aturan magic link**
- Token sekali pakai dan kedaluwarsa dalam 15 menit (usulan).
- Ada batas percobaan per email dan per IP (T11).

**Aturan OAuth**
- Memakai PKCE.
- Nilai `state` sekali pakai.
- `redirect_uri` harus cocok persis.

**Sesi**
- Cookie `HttpOnly`, `Secure`, dan `SameSite=Lax`.
- Sesi bisa dicabut.

**Pelaksanaan**
- Diimplementasikan dengan library auth yang sudah matang. Pilihan library diputuskan saat implementasi.

## Konsekuensi
- Tidak ada password yang perlu disimpan.
- Login bergantung pada pengiriman email dari Resend dan ketersediaan Google/GitHub.
