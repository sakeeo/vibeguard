# ADR-0013: SQLite sebagai penyimpanan lokal
- **Status:** Diterima
- **Tanggal:** 1 Desember 2026
- **Menggantikan:** ADR-0002 (antrian Postgres). Postgres di SAD juga digantikan.

## Keputusan
1. **Penyimpanan.** Satu file SQLite di `~/.vibeguard/vibeguard.db`, dengan mode WAL dan `foreign_keys = ON`. Library akses dipilih saat implementasi (kandidat: `better-sqlite3`, atau `node:sqlite` bawaan Node), lalu dicatat di rencana implementasi.
2. **Antrian.** Antrian diganti dengan tabel `scans` (status `queued`/`running`) dan runner di dalam proses. Aturannya:
   - maksimal 1–2 scan berjalan bersamaan;
   - timeout per scan;
   - scan yang masih `running` saat aplikasi dinyalakan ulang ditandai `failed`.
   pg-boss dan dead-letter tidak dipakai lagi.
3. **Berkas laporan.** PDF dan SARIF disimpan di `~/.vibeguard/reports/`. Object storage S3 tidak dipakai lagi.
4. **Docker.** Docker tidak wajib bagi pemakai. Docker hanya dipakai untuk korpus uji dan sebagai opsi sandbox.

## Konsekuensi
- Migrasi Postgres dan `@vibeguard/queue` dari Fase 1 diganti. Logika validasi payload, retry, dan timeout bisa dipakai ulang.
- `audit_log` yang append-only sekarang dijamin lewat trigger SQLite, bukan lewat hak akses role.
- Satu pengguna dan satu proses, jadi kebutuhan konkurensi kecil.
