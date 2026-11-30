# ADR-0006: LLM hanya sebagai penjelas — DeepSeek API
- **Status:** Digantikan oleh ADR-0016 (1 Desember 2026, pivot ke alat pribadi open source)
- **Tanggal:** 30 November 2026
- **Penyedia:** DeepSeek API, dipilih oleh pemilik produk

## Keputusan
1. **Pembuat temuan.** Temuan dibuat oleh Rule Engine. LLM hanya menerima temuan final, lalu menulis:
   - penjelasan awam;
   - penjelasan teknis;
   - prompt perbaikan.
2. **Input ke LLM.** Hanya metadata aturan dan bukti yang sudah disamarkan. Yang tidak pernah dikirim:
   - isi halaman target;
   - secret utuh;
   - URL atau domain pelanggan;
   - data pribadi pengguna.
3. **Batas output.** Output LLM divalidasi terhadap skema dan tidak boleh:
   - mengubah severity atau status temuan;
   - menambah temuan baru.
4. **Kalau LLM gagal**, sistem memakai teks template per aturan.
5. **Adapter netral penyedia.** Pemanggilan LLM lewat satu adapter, supaya penyedia bisa diganti tanpa mengubah kode lain.

## Konsekuensi dan risiko
- **Transfer data ke luar negeri (UU PDP).** Server DeepSeek API tidak berada di Indonesia; berdasarkan pengetahuan umum, lokasinya di Tiongkok, tetapi ini *belum dicek*. Artinya, pemrosesan teks penjelasan menjadi transfer data ke luar negeri, yang bertentangan dengan pilihan "data di Indonesia". Mitigasinya ada dua:
  - hanya teks tersamarkan tanpa data pribadi yang dikirim (poin 2);
  - transfer ini disebut di kebijakan privasi.
- **Perlu konfirmasi pemilik produk** bahwa pengecualian ini dapat diterima.
- **Biaya.** Bisa ditekan dengan cache per `ruleId` + konteks.
