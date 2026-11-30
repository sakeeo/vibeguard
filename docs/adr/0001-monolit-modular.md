# ADR-0001: Monolit modular + worker terpisah
- **Status:** Usulan
- **Tanggal:** 30 November 2026

## Konteks
Tim kecil harus mengejar target MVP 6 minggu. Beban kerja terbagi dua jenis:
- **Web:** ringan dan perlu cepat merespons.
- **Scan:** berat, lama, dan menjalankan kode pihak ketiga terhadap target yang tidak tepercaya.

## Keputusan
Satu codebase TypeScript (monorepo) dijalankan sebagai dua jenis proses:
1. **Web App** (Next.js), yang juga melayani API `/v1` dan MCP server.
2. **Scan Worker**, yang berjalan di container terisolasi.

Keduanya berbagi paket `core`, yang berisi skema temuan, aturan, dan skor. CLI memakai paket `core` yang sama.

## Konsekuensi
- **Positif:**
  - deploy sederhana;
  - format temuan konsisten di semua kanal;
  - worker bisa diskalakan dan diisolasi terpisah dari web.
- **Negatif:** kalau nanti beban sangat besar, worker perlu dipecah per jenis alat.

## Alternatif yang ditolak
- **Microservice per alat:** terlalu berat untuk tim dan target waktu MVP.
- **Scan langsung di request web:** melanggar isolasi dan menabrak batas waktu request.
