# ADR-0005: Enkripsi token pengguna
- **Status:** Digantikan oleh ADR-0015 (1 Desember 2026, pivot ke alat pribadi open source)

## Konteks
Integrasi Supabase menyimpan token milik pengguna (NFR-05, UU PDP). Kalau database VibeGuard bocor, token itu tidak boleh ikut bocor dalam bentuk yang bisa dipakai.

## Keputusan
**Enkripsi**
- Token dienkripsi dengan *envelope encryption*:
  - setiap token dienkripsi oleh data key (AES-256-GCM);
  - data key dibungkus oleh master key di KMS/secret manager.
- Master key tidak pernah disimpan di database.

**Akses**
- Token hanya didekripsi di worker, tepat saat job berjalan.
- Token tidak pernah dikirim ke browser, ke LLM, atau ke log.

**Izin**
- Cakupan izin yang diminta adalah yang paling minimal, yaitu baca saja.

**Siklus hidup**
- Tombol "Cabut" menghapus token dan menandai integrasi sebagai nonaktif.
- Setiap pemakaian token dicatat di `audit_log`.

## Konsekuensi
Sistem bergantung pada layanan KMS. Penyedia KMS mengikuti hosting yang dipilih (ADR-0007).
