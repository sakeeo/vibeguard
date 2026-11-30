# VibeGuard

Scanner keamanan **lokal** untuk aplikasi buatan AI (vibe coding: Lovable, Bolt, Cursor, dll.). VibeGuard berjalan di mesin Anda sendiri sebagai web dashboard lokal, tanpa pendaftaran, akun, atau paket berbayar.

> 🚧 Status: dalam pengembangan (fondasi + inti data selesai). Rencana per fase ada di [`docs/superpowers/plans/`](docs/superpowers/plans/2026-11-30-00-roadmap.md).

## Apa yang diperiksa
- Tabel Supabase / Firebase yang bisa dibaca tanpa login
- Secret (key Stripe, Midtrans, Xendit, OpenAI, `service_role` Supabase, …) yang bocor di frontend atau repo
- Header keamanan, CORS, source map, library bercelah
- Webhook pembayaran tanpa validasi tanda tangan, endpoint AI tanpa batas request

Hasilnya berupa nilai **A–F**, laporan dalam Bahasa Indonesia, dan saran perbaikan siap tempel (SQL, kode, prompt untuk builder AI). Aturan dan rumus skor dipublikasikan di [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md) dan [`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md).

## Etika pemakaian
Pindai **hanya aplikasi milik Anda atau yang Anda punya izin tertulis untuk memindainya.** Mode pasif hanya membaca hal yang memang publik, yaitu HTML, JS, dan header. Batas lajunya 1 request/detik per domain, isi data target tidak disimpan, dan secret yang ditemukan tidak pernah dicoba. Memindai sistem orang lain tanpa izin bisa melanggar hukum (di Indonesia, antara lain UU ITE).

## Struktur
| Folder | Isi |
| :--- | :--- |
| `apps/web` | Dashboard lokal (Next.js) |
| `apps/worker` | Mesin scan |
| `packages/core` | Skema temuan, penyamaran secret, fingerprint, skor A–F |
| `packages/db` | Database lokal SQLite + migrasi |
| `packages/queue` | Antrian job lokal (SQLite) |
| `packages/cli` | CLI `npx vibeguard` |

## Mulai (developer)
Prasyarat:
- Node **22 LTS** (lihat `.nvmrc`)
- pnpm 11

Docker **tidak** diperlukan.

```bash
pnpm install          # juga memasang hook pre-commit (gitleaks)
cp .env.example .env  # opsional, semua variabel punya default
pnpm test
```

| Perintah | Fungsi |
| :--- | :--- |
| `pnpm test` / `typecheck` / `lint` | Pemeriksaan kode |
| `pnpm ci:local` | Pemeriksaan yang sama dengan CI: secret, celah dependensi (OSV), lisensi, SBOM. Kalau binary alatnya tidak ada, dipakai image Docker. |

Data lokal (database SQLite dan laporan) disimpan di `VIBEGUARD_DATA_DIR`, default `./.vibeguard`. Masa simpannya 90 hari. Untuk membuat cadangan, cukup salin foldernya.

### Opsional: penjelasan AI (pakai key sendiri)
Isi `LLM_BASE_URL`, `LLM_API_KEY`, dan `LLM_MODEL` dengan endpoint yang kompatibel OpenAI, misalnya DeepSeek, OpenAI, atau Ollama lokal. Tanpa key, VibeGuard memakai teks penjelasan bawaan. Yang dikirim ke LLM hanya teks temuan yang sudah disamarkan, tidak pernah secret atau isi data.

## Keamanan repo
- Hook pre-commit `gitleaks` menolak commit yang berisi secret. Peringatan palsu yang sudah ditinjau dicatat di `.gitleaksignore`.
- CI gagal kalau ada dependensi berlisensi AGPL/ELv2/SSPL atau tanpa lisensi yang jelas.
- Celah keamanan di VibeGuard sendiri: laporkan secara privat (lihat `SECURITY.md`, segera menyusul).

## Lisensi
[Apache License 2.0](LICENSE). Alat pihak ketiga (Gitleaks, Nuclei, Trivy, OSV-Scanner, retire.js, splinter, Opengrep) dijalankan sebagai proses terpisah dan tetap memakai lisensinya masing-masing (lihat [`NOTICE`](NOTICE)).
