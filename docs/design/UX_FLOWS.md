# UX Flows & Wireframe — VibeGuard (v2.0, local-first)

Gaya visual: `DESIGN.md`. v2 mengikuti keputusan: alat pribadi open source (Apache-2.0), **web dashboard lokal** di `127.0.0.1`, SQLite, tanpa pendaftaran/admin/tier, scan URL publik tetap ada (mode pasif + centang izin).

## 1. Pengguna
| Persona | Siapa | Butuh |
| :--- | :--- | :--- |
| **Pemilik repo** (utama) | Developer yang menjalankan VibeGuard di laptopnya | Scan cepat app sendiri, perbaiki, pindai ulang |
| **Pengunjung GitHub** | Recruiter / developer lain yang menilai portofolio | Paham nilai alat dalam 30 detik tanpa instalasi (landing + mode demo) |
| **Agen AI (MCP stdio)** | Cursor / Claude | Hasil terstruktur, bukan UI |

## 2. Peta layar
```mermaid
flowchart LR
  H[Beranda: input URL / folder + riwayat] --> P[Progress scan]
  P --> R[Laporan]
  R --> F[Detail temuan + Salin perbaikan]
  F -->|Pindai ulang| P
  H --> D[Laporan demo]
  H --> S[Pengaturan]
  S --> S1[Kunci LLM opsional]
  S --> S2[Supabase: token lokal]
  S --> S3[Masa simpan data]
```
Dihapus dari v1: login, verifikasi email, dashboard proyek, paket/kuota/DOKU, minta audit, token API, verifikasi `.well-known`.

## 3. Alur utama
**A. Scan URL** — Beranda → tempel URL → centang "Saya pemilik atau punya izin memindai" (wajib, tombol nonaktif sebelum dicentang) → Pindai → progress → laporan.
**B. Scan folder proyek** — Beranda tab "Folder lokal" → path (contoh `~/proyek/toko`) → Pindai. Sama dengan `vibeguard scan <path>` di CLI.
**C. Perbaiki** — Laporan → temuan → *Cara memperbaiki* → Salin prompt/SQL/kode → Pindai ulang → temuan bertanda "Sudah beres", nilai berubah.
**D. Demo** — Beranda kosong menawarkan "Lihat laporan contoh" (data dari korpus aplikasi rentan; diberi pita "Contoh").
**E. Pengaturan** — semua opsional; alat tetap jalan tanpa satu pun diisi.

## 4. Wireframe
### 4.1 Beranda (pertama kali)
```
┌──────────────────────────────────────────────────────────┐
│ ◆ VibeGuard   lokal · 127.0.0.1:4310      Pengaturan  ⚙  │
├──────────────────────────────────────────────────────────┤
│   Pindai aplikasimu                                       │
│   [ URL publik ] [ Folder lokal ]                         │
│  ┌──────────────────────────────────────┬──────────┐      │
│  │ https:// app-kamu.vercel.app         │  Pindai  │      │
│  └──────────────────────────────────────┴──────────┘      │
│  ☐ Saya pemilik aplikasi ini atau punya izin memindainya │
│  Mode pasif · maks 1 request/detik · alamat internal     │
│  diblokir                                                 │
│                                                           │
│  Riwayat                                                  │
│  Belum ada scan.  [Lihat laporan contoh]                  │
└──────────────────────────────────────────────────────────┘
```
### 4.2 Beranda (dengan riwayat)
```
 Riwayat                                   [Hapus semua]
 ┌──────────────────────────┬──────┬────────────┬──────┐
 │ Target                   │ Nilai│ Waktu      │      │
 │ app-kamu.vercel.app      │  D   │ 5 mnt lalu │  ⋯   │
 │ ~/proyek/toko (folder)   │  B ↑ │ kemarin    │  ⋯   │
 └──────────────────────────┴──────┴────────────┴──────┘
 Disimpan di ~/.vibeguard/vibeguard.db · dihapus otomatis setelah 90 hari
```
### 4.3 Progress, 4.4 Laporan, 4.5 Detail temuan
Sama dengan v1 (lihat Figma layar 02–04), dengan perubahan:
- Laporan: tombol "Minta audit manual" dihapus; aksi = **Unduh HTML · Ekspor JSON · Ekspor SARIF**.
- Detail: tab *Apa masalahnya* menampilkan label sumber: "Penjelasan: template" atau "Penjelasan: AI (DeepSeek)".

### 4.6 Pengaturan
```
 Pengaturan
 ┌ Penjelasan AI (opsional) ────────────────────────────┐
 │ Penyedia  [DeepSeek ▾]   Kunci API [••••••••3f9a]    │
 │ Hanya teks temuan tersamar yang dikirim. Tanpa kunci,│
 │ penjelasan memakai template bawaan.     [Uji] [Hapus]│
 └──────────────────────────────────────────────────────┘
 ┌ Supabase (opsional) ─────────────────────────────────┐
 │ Personal access token [••••]  Disimpan di keychain OS│
 └──────────────────────────────────────────────────────┘
 ┌ Data ────────────────────────────────────────────────┐
 │ Masa simpan [90 hari ▾]    [Hapus semua riwayat]     │
 └──────────────────────────────────────────────────────┘
```
Kunci tidak pernah ditampilkan utuh setelah disimpan.

## 5. State wajib
| Layar | Kosong | Memuat | Galat |
| :--- | :--- | :--- | :--- |
| Beranda | "Belum ada scan" + demo | — | path folder tidak ada |
| Scan | — | progress per langkah | URL tak terjangkau; alamat internal diblokir; batas laju; `parsial` |
| Laporan | nilai A + catatan batas | skeleton | laporan terhapus (retensi) |
| Pengaturan | semua kosong = tetap berfungsi | uji kunci | kunci ditolak penyedia |

## 6. Halaman landing (GitHub Pages)
Satu halaman statis, tanpa skrip pelacak:
1. Hero: judul, 1 kalimat, `npx vibeguard ui` dengan tombol Salin, tombol GitHub.
2. GIF/screenshot alur scan → salin prompt → pindai ulang.
3. Apa yang diperiksa (Supabase RLS, Firebase rules, secret di JS, header, library).
4. 3 cara pakai: Dashboard lokal · CLI · MCP.
5. Etika & batas: mode pasif, izin pemilik, bukan jaminan keamanan.
6. Footer: Apache-2.0, SECURITY.md, kontribusi.

## 7. Uji pengguna (disederhanakan)
5 developer, tugas: jalankan dari README sampai laporan pertama (target <5 menit), jelaskan arti nilai, perbaiki 1 temuan. Lulus: 4/5 berhasil tanpa bantuan.

## 8. Serah terima
- Token: `packages/ui/tokens.css` (`--vg-*`).
- Komponen prioritas: Input target (URL/Folder), Centang izin, Progress, Kartu nilai, Badge, Baris temuan, Panel detail, Blok kode+Salin, Tabel riwayat, Kartu pengaturan.
- Server dashboard bind ke `127.0.0.1` saja; header nav menampilkan alamat itu agar pengguna tahu datanya lokal.
