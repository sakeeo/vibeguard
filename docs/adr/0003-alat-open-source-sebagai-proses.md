# ADR-0003: Alat open-source dijalankan sebagai proses terpisah
- **Status:** Diterima (berasal dari PRD §8)

## Konteks
Mesin pemindai memakai alat open-source:
- Gitleaks
- Nuclei
- Trivy
- OSV-Scanner
- retire.js
- splinter
- Opengrep (berlisensi LGPL)

Ada dua kendala:
- **Lisensi:** kumpulan aturan Semgrep, TruffleHog (AGPL), dan Bearer (ELv2) tidak boleh dipakai.
- **Ketahanan:** kegagalan satu alat tidak boleh menggagalkan seluruh scan (NFR-14).

## Keputusan
1. Setiap alat dipanggil sebagai **proses terpisah (binary)**, tidak di-link ke kode VibeGuard.
2. Setiap alat punya adapter yang mengatur:
   - versi yang dipin;
   - batas waktu dan memori;
   - parsing output JSON ke skema temuan;
   - status `ok`, `failed`, atau `timeout`.
3. Versi alat dan template dicatat di setiap hasil scan supaya hasilnya bisa direproduksi.
4. Pemeriksaan lisensi dependensi berjalan otomatis di CI. Build gagal kalau ada lisensi yang dilarang.

## Konsekuensi
- Kewajiban lisensi LGPL tetap aman.
- Alat bisa diganti tanpa mengubah format temuan.
- Ukuran image worker menjadi besar.
