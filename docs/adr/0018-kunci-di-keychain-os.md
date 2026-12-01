# ADR-0018: Kunci enkripsi lokal di keychain OS
- **Status:** Usulan
- **Implementasi:** selesai di kode v0.2 (keychain, migrasi, fallback, `doctor`); matriks CI ditambahkan, belum pernah hijau.
- **Tanggal:** 1 Desember 2026
- **Melengkapi:** ADR-0015, yang sudah mencantumkan keychain sebagai prioritas pertama tetapi belum diimplementasikan.

## Konteks
Saat ini kunci AES-256 disimpan di file `~/.vibeguard/secret.key` (izin 0600), atau dibaca dari env `VIBEGUARD_SECRET_KEY` (`packages/supabase/src/crypto.ts`).

Masalahnya, kunci itu disimpan di folder yang sama dengan data yang dienkripsinya. Akibatnya, siapa pun yang bisa menyalin folder `~/.vibeguard/`, misalnya lewat backup atau sinkronisasi cloud, ikut mendapatkan kuncinya.

## Keputusan (usulan)
1. **Yang disimpan di keychain.** Kunci data dibuat sekali (32 byte acak), lalu disimpan di keychain OS:
   - macOS: Keychain;
   - Windows: Credential Manager;
   - Linux: Secret Service (GNOME Keyring/KWallet) lewat D-Bus.

   Nama service-nya `vibeguard`, akunnya `data-key`.

   Isi kredensial tetap disimpan terenkripsi di SQLite atau file seperti sekarang. Keychain hanya menyimpan **kunci**, sehingga format data tidak berubah.
2. **Urutan sumber kunci** (`loadLocalKey`):
   1. `VIBEGUARD_SECRET_KEY` (env, untuk CI atau server tanpa desktop);
   2. keychain OS;
   3. file `secret.key`, sebagai fallback **dengan peringatan** di Pengaturan dan CLI ("kunci disimpan di file, bukan keychain").
3. **Migrasi otomatis.** Kalau `secret.key` ada dan keychain tersedia:
   1. salin kunci ke keychain;
   2. verifikasi dengan mendekripsi satu kredensial;
   3. hapus file dengan menimpanya lalu `unlink`;
   4. catat `key.migrated` di `audit_log`.

   Kalau verifikasi gagal, file tidak dihapus.
4. **Library.** Kandidat utama adalah `@napi-rs/keyring`, karena menyediakan prebuilt binary dan tidak bergantung pada `keytar` yang sudah diarsipkan. Lisensi, platform yang didukung, dan status pemeliharaannya **belum dicek** dan harus diverifikasi sebelum dipakai (cek lisensi di CI tetap berlaku).
5. **Kalau keychain tidak tersedia**, misalnya Linux headless tanpa Secret Service, WSL, atau container: sistem memakai fallback file tanpa error, dan statusnya ditampilkan di `vibeguard doctor` (perintah baru) dan di halaman Pengaturan.
6. **Kunci hilang** (keychain direset): kredensial lama tidak bisa didekripsi. Pengguna diminta memasukkan ulang kredensial. Data scan tidak terdampak, karena tidak terenkripsi.

## Konsekuensi
- Kunci terpisah dari data, sehingga menutup risiko T31 untuk kasus backup atau sinkronisasi folder.
- Bertambah satu dependensi native beserta variasi perilakunya di tiap OS. Perlu matriks tes CI untuk Linux, macOS, dan Windows.
- Ancaman yang tersisa: proses lain dengan user OS yang sama tetap bisa meminta kunci dari keychain (terutama di Linux). Ini batas wajar untuk alat lokal.
