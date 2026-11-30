# ADR-0008: CLI memindai lokal, kode tidak diunggah
- **Status:** Usulan

## Keputusan
**Cara kerja**
- `npx vibeguard` menjalankan pemindaian di mesin pengguna.
- Binary alat diunduh dari rilis resmi dengan checksum terverifikasi.

**Data yang keluar dari mesin**
- Default: tidak ada yang dikirim ke server.
- Dengan `--upload` (paket Pro), hanya temuan tersamarkan yang diunggah.

**Output**
- Ekspor JSON dan SARIF 2.1.0 (FR-09).
- Kode keluar non-nol kalau ada temuan pada atau di atas ambang tertentu, untuk dipakai di CI.

**Rilis**
- Dirilis ke npm dengan provenance (NFR-07).

## Konsekuensi
- Kode sumber pengguna tidak keluar dari mesinnya, jadi risiko privasinya kecil.
- Konsekuensinya, aturan dan versi alat di CLI harus diperbarui lewat rilis npm atau unduhan aturan yang ditandatangani.
