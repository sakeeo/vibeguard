# ADR-0017: Dashboard dibundel ke paket npm
- **Status:** Usulan
- **Implementasi:** selesai di kode v0.2 (satu paket, tarball 6 MB); belum dirilis.
- **Tanggal:** 1 Desember 2026
- **Konteks terkait:** ADR-0012, FR-24/26, NFR-17

## Konteks
Saat ini `npx @muhammadlim/vibeguard ui` belum bisa dipakai, karena dashboard Next.js hanya berjalan dari clone repo. Ada tiga kendala:
- paket workspace di-transpile dari sumber TypeScript;
- `better-sqlite3` adalah modul native;
- `playwright-core` butuh Chromium.

## Opsi
| Opsi | Ukuran paket | Kompleksitas | Catatan |
| :--- | :--- | :--- | :--- |
| A. **Next.js `output: "standalone"` disalin ke `packages/cli/dist/web`**, lalu dijalankan dengan `node server.js` | Sedang (±30–60 MB, perkiraan, belum diukur) | Rendah, karena mode standalone sudah dipakai untuk Docker | Modul native harus tetap jadi dependensi CLI, bukan dibundel |
| B. Paket terpisah `@muhammadlim/vibeguard-ui`, diunduh saat `ui` pertama kali dijalankan | CLI tetap kecil | Sedang | Ada dua paket yang harus dirilis dan dijaga versinya tetap sama |
| C. Dashboard ditulis ulang tanpa Next.js (SPA statis + API Node) | Kecil | Tinggi | Pekerjaan ulang besar. Tidak sepadan untuk v0.2. |

## Keputusan (usulan)
**Opsi A.**
1. **Build.** Rilis menjalankan `VIBEGUARD_STANDALONE=1 next build`. Folder `.next/standalone` dan `.next/static` disalin ke `packages/cli/dist/web/`.
2. **Dependensi native.** `better-sqlite3` dan `playwright-core` tetap ada di `dependencies` CLI dan tidak di-trace ke bundel. Lewat `outputFileTracingExcludes`, server standalone memakai salinan yang diresolve dari `node_modules` milik CLI.
3. **Menjalankan dashboard.** `vibeguard ui` menjalankan `dist/web/server.js` sebagai proses anak dengan env berikut:
   - `HOSTNAME=127.0.0.1`
   - `PORT=4317`
   - `VIBEGUARD_DATA_DIR`
   - token lokal

   Setelah itu, browser dibuka ke URL yang berisi token. Kontrol localhost dari ADR-0012 tetap berlaku.
4. **Chromium.** Chromium tidak dibundel. Kalau tidak ditemukan, `ui` dan `scan-url` menampilkan perintah `npx playwright install chromium`. Scan repo tetap bisa jalan tanpa Chromium.
5. **Batas ukuran.** CI gagal kalau tarball npm lebih dari 80 MB. Angka ini usulan dan perlu diukur dulu.
6. **Uji rilis.** Di CI, `npm pack`, pasang tarball itu di folder kosong, jalankan `vibeguard ui --no-open`, lalu pastikan `GET /api/v1/health` mengembalikan 200 dan request dengan `Origin` asing ditolak 403.

## Konsekuensi
- Satu paket dan satu versi. Pengguna cukup menjalankan `npx`.
- Ukuran paket naik, dan waktu `npx` pertama lebih lama.
- `better-sqlite3` butuh prebuilt binary untuk OS/Node pengguna. Kalau tidak tersedia, pemasangan perlu toolchain C++. Dukungan Windows native masih belum dicek (NFR-18).
