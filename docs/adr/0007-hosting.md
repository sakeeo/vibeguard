# ADR-0007: Hosting dan lokasi data di Indonesia
- **Status:** Digantikan oleh ADR-0012 (1 Desember 2026, pivot ke alat pribadi open source)
- **Tanggal:** 30 November 2026

## Keputusan
Data utama VibeGuard disimpan dan diproses di Indonesia. Ini mencakup:
- Postgres;
- object storage;
- KMS/secret manager;
- worker;
- Web App.

## Kebutuhan penyedia
- Container worker dengan kontrol egress (ADR-0004).
- Postgres terkelola.
- KMS atau secret manager.
- Object storage.
- Target ketersediaan 99,5%.

## Masih terbuka
Penyedia hosting belum dipilih. Kandidatnya adalah cloud yang punya region Jakarta atau penyedia cloud lokal. Perbandingan biaya dan fitur (terutama KMS dan egress) belum dilakukan.

## Pengecualian (layanan pihak ketiga di luar Indonesia)
| Layanan | Data yang keluar | Lokasi |
| :--- | :--- | :--- |
| DeepSeek API (ADR-0006) | Teks temuan tersamarkan | Luar negeri, belum dicek |
| Resend (ADR-0010) | Alamat email dan isi email transaksional | Luar negeri, belum dicek |
| Google/GitHub OAuth (ADR-0009) | Proses login | Luar negeri |

Pengecualian ini perlu dicantumkan di kebijakan privasi sebagai transfer data ke luar negeri sesuai UU PDP.
