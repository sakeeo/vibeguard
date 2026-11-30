# ADR-0002: Antrian job di Postgres
- **Status:** Digantikan oleh ADR-0013 (1 Desember 2026, pivot ke alat pribadi open source)

## Konteks
Volume awal kecil, ditargetkan sekitar 300 scan dalam 60 hari. Postgres sudah dipakai untuk data utama.

## Keputusan
Antrian job memakai tabel Postgres dengan `SELECT … FOR UPDATE SKIP LOCKED`, misalnya lewat library pg-boss atau Graphile Worker. Library mana yang dipakai diputuskan saat implementasi. Fitur yang diperlukan:
- retry dengan batas;
- timeout per job;
- dead-letter.

## Konsekuensi
- Tidak perlu Redis atau broker terpisah, jadi ada lebih sedikit komponen yang harus diamankan.
- Kalau beban sudah melewati ribuan job per jam, sistem perlu pindah ke broker khusus.

## Alternatif
- Redis/BullMQ: menambah layanan yang harus dikelola.
- Antrian terkelola milik cloud: mengunci sistem ke satu vendor sebelum hosting diputuskan.
