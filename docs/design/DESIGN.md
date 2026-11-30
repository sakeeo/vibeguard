# DESIGN.md — VibeGuard (v2.0, local-first)

Sumber gaya: **Vercel / Geist** dari [awesome-design-md](https://github.com/voltagent/awesome-design-md) (`getdesign.md/vercel/design-md`), disesuaikan untuk produk keamanan.

## 0. Kenapa Vercel
| Kandidat | Cocok | Alasan |
| :--- | :--- | :--- |
| **Vercel** (dipilih) | ✓ | Target scan banyak dibangun di Next.js/Vercel; gaya ini terasa "rumah sendiri". Netral hitam-putih, jadi warna keparahan (merah/oranye) menonjol tanpa bersaing dengan warna merek. Geist gratis (OFL) dan resmi di `next/font`. |
| Sentry | — | Padat data, bagus untuk dashboard, tapi gelap dan terlalu teknis untuk pengguna awam vibe-coder. Polanya dipinjam untuk daftar temuan. |
| Supabase | — | Hijau emerald bentrok dengan arti "aman" di skor; bisa dikira produk Supabase resmi. |
| Linear / Resend | — | Indah tapi minim; aksen ungu tidak membawa makna keamanan. |

Pinjaman dari Sentry: baris temuan padat dengan badge keparahan di kiri, filter cepat di atas.

## 1. Prinsip
1. **Skor dulu, detail kemudian.** Orang awam harus paham dalam 5 detik: nilai, artinya, 1 tindakan berikutnya.
2. **Setiap temuan berakhir di tombol Salin.** SQL, kode, atau prompt untuk builder AI (FR-19).
3. **Tenang, tidak menakut-nakuti.** Merah hanya untuk Kritis. Tidak ada animasi alarm.
4. **Jujur soal batas.** Catatan "bukan jaminan keamanan penuh" dan label `dugaan`/`parsial` selalu terlihat.
5. **Rahasia tetap rahasia.** Secret selalu tampil tersamar `sk_l••••••••3f9a` (FR-11), tanpa tombol "tampilkan".

## 2. Token warna (mode terang = default)
| Token | Hex | Pakai |
| :--- | :--- | :--- |
| `ink` | `#171717` | Teks judul, tombol utama, border fokus |
| `body` | `#4d4d4d` | Teks isi (8.9:1 di canvas) |
| `mute` | `#6b6b6b` | Teks sekunder. **Diganti** dari `#8f8f8f` Vercel (3.2:1, gagal AA) |
| `hairline` | `#ebebeb` | Border kartu, pemisah |
| `canvas` | `#fafafa` | Latar halaman |
| `surface` | `#ffffff` | Kartu |
| `link` | `#0761d1` | Tautan (5.6:1). `#0070f3` hanya untuk elemen besar |

### Warna keparahan dan nilai
Warna **tidak pernah** jadi satu-satunya penanda: selalu ada ikon + teks.

| Tingkat / Nilai | Teks (≥4.5:1) | Latar badge | Ikon |
| :--- | :--- | :--- | :--- |
| Kritis · D–F | `#c50000` | `#ffe5e5` | segi delapan ✕ |
| Tinggi · C | `#ab570a` | `#ffefcf` | segitiga ! |
| Sedang | `#7a5c00` | `#fff6d6` | lingkaran ! |
| Rendah · B | `#0761d1` | `#d3e5ff` | lingkaran i |
| Aman · A | `#0b7a4b` | `#dcf5e9` | centang |
| Dugaan (`tentative`) | warna tingkatnya + border putus-putus + label "dugaan" | | |

Mode gelap (fase 2): `canvas #0a0a0a`, `surface #111`, `ink #ededed`; warna keparahan dinaikkan 1 tingkat terang dan dicek ulang kontrasnya.

## 3. Tipografi
Geist (UI) dan Geist Mono (kode, URL, rule ID, secret tersamar). Skala dari Vercel:

| Token | Ukuran/tinggi | Berat | Pakai |
| :--- | :--- | :--- | :--- |
| `display-xl` | 48/48, -2.4px | 600 | Huruf nilai A–F, judul landing |
| `heading-lg` | 32/40 | 600 | Judul halaman |
| `heading-md` | 20/28 | 600 | Judul kartu |
| `body-lg` | 16/24 | 400 | Isi utama (minimum di mobile) |
| `body-md` | 14/20 | 400 | Tabel, daftar temuan |
| `mono-eyebrow` | 12/16 | 500 | Label rule ID, OWASP/CWE |
| `code` | 14/20 mono | 400 | Blok perbaikan |

Bahasa Indonesia ~20–30% lebih panjang dari Inggris: jangan potong teks tombol, biarkan membungkus (NFR-15).

## 4. Spasi, radius, bayangan
- Spasi kelipatan 4: 4, 8, 12, 16, 24, 32, 40, 64, 96.
- Radius: `sm 6px` tombol/input, `md 12px` kartu, `pill 100px` badge.
- Bayangan: hampir tidak ada; kedalaman dari border `hairline` 1px. Modal saja: `0 8px 30px rgba(0,0,0,.12)`.
- Lebar konten: 1080px (laporan), 640px (form). Breakpoint: 640 / 1024.

## 5. Komponen inti
| Komponen | Spesifikasi |
| :--- | :--- |
| **Tombol** | Utama: latar `ink`, teks putih, tinggi 40px (44px di mobile). Sekunder: putih, border `hairline`. Bahaya: teks `#c50000`. Fokus: ring 2px `#0761d1` offset 2px. |
| **Input URL** | Tinggi 48px, prefix `https://` mono, tombol "Pindai" menempel di kanan. Error di bawah input, ditautkan `aria-describedby`. |
| **Kartu Nilai** | Huruf 96px di kotak berwarna nilai, kalimat awam (SCORING_SPEC §6), catatan batas, waktu scan, label `parsial` bila ada. |
| **Badge Keparahan** | Pill: ikon + teks ("Kritis"). Tidak pernah ikon saja. |
| **Baris Temuan** | Badge · judul awam · lokasi mono · rule ID · chevron. Klik membuka panel detail. |
| **Panel Detail Temuan** | Tab: *Apa masalahnya* (penjelasan LLM) · *Cara memperbaiki* (SQL / Kode / Prompt AI, masing-masing tombol **Salin**) · *Teknis* (OWASP, CWE, CVSS/EPSS, bukti tersamar). Aksi: Tandai "bukan masalah" / "risiko diterima" + alasan wajib (FR-08). |
| **Blok Kode** | Latar `#f2f2f2`, mono 14px, tombol Salin kanan atas; setelah salin: "Tersalin ✓" diumumkan via `aria-live="polite"`. |
| **Progress Scan** | Daftar langkah (Header → Secret JS → Supabase → Firebase → Library), tiap langkah status teks; bukan spinner saja. |
| **Banner** | Info / peringatan / galat, ikon + teks, bisa ditutup kecuali soal batas hukum. |
| **Kosong** | Ilustrasi garis sederhana + 1 kalimat + 1 tombol. |

## 6. Suara dan teks
- Bahasa sehari-hari, "Anda". Istilah teknis diberi arti singkat: "RLS (aturan akses per baris) mati di tabel `orders`".
- Pola judul temuan: **apa yang bocor + dampaknya**. Contoh: "Siapa pun bisa membaca tabel `orders`".
- Hindari: "HACKED", "BAHAYA!!!", emoji peringatan berlebihan.
- Semua teks lewat file i18n (`id` dulu, `en` fase 2).

## 7. Aksesibilitas (wajib, WCAG 2.2 AA)
- Kontras teks ≥4.5:1, elemen UI ≥3:1 (sudah dicek di token di atas; cek ulang otomatis di CI dengan axe).
- Semua aksi bisa dengan keyboard; urutan tab mengikuti visual; tautan "Lompat ke konten".
- Target sentuh ≥44×44px di mobile (2.5.8 mensyaratkan ≥24px; kita pakai 44).
- Status scan diumumkan via `aria-live`; nilai dibacakan "Nilai D, ada celah kritis".
- Hormati `prefers-reduced-motion`; tidak ada konten berkedip.
- Diagram/grafik selalu punya tabel teks alternatif.
- Form: label terlihat (bukan placeholder saja), galat dijelaskan dengan teks.

## 8. Implementasi
- Next.js + Tailwind; token di atas jadi `tailwind.config` / CSS variables `--vg-*`.
- Font: `geist` npm package (`GeistSans`, `GeistMono`).
- Ikon: Lucide (ISC).
- Komponen dasar boleh shadcn/ui (Radix, aksesibel), dibungkus token ini.
- Jangan pakai logo, nama, atau gradien khas Vercel; kita hanya meminjam gaya, bukan identitas merek.

## 9. Perubahan v2 (local-first)
- Nav menampilkan `lokal · 127.0.0.1:<port>`; tidak ada tombol Masuk/Akun.
- Komponen dihapus: kuota, paket, tombol audit. Komponen baru: tab Target (URL/Folder), Tabel riwayat, Kartu pengaturan, pita "Contoh" untuk laporan demo, label sumber penjelasan (template/AI).
- Landing GitHub Pages memakai token yang sama.
