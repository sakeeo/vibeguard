# ADR-0016: LLM opsional dengan key milik pengguna (BYOK)
- **Status:** Usulan. Disarankan oleh SA, SE, dan UI/UX, tetapi belum dijawab eksplisit oleh pemilik produk.
- **Tanggal:** 1 Desember 2026
- **Menggantikan:** ADR-0006. Prinsip "LLM hanya penjelas" tetap berlaku.

## Keputusan
1. **Tanpa key.** Kalau pengguna tidak mengisi key, penjelasan memakai template bawaan per aturan dari Rule Catalog, dan aplikasi tetap berfungsi penuh.
2. **Dengan key.** Pengguna mengisi key miliknya sendiri. Adapter yang dipakai kompatibel dengan OpenAI Chat Completions, sehingga bisa diarahkan ke:
   - DeepSeek (default contoh);
   - OpenAI;
   - server lokal seperti Ollama.
3. **Aturan yang tetap berlaku dari ADR-0006:**
   - hanya bukti tersamarkan yang dikirim;
   - LLM tidak bisa mengubah severity atau menambah temuan;
   - output divalidasi terhadap skema.
4. **Transparansi.** Dashboard menampilkan ke mana data dikirim sebelum fitur LLM diaktifkan.
