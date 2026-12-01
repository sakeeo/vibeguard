# VibeGuard

[![CI](https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml/badge.svg)](https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml) [![Lisensi: Apache-2.0](https://img.shields.io/badge/lisensi-Apache--2.0-blue.svg)](LICENSE) · [Halaman proyek](https://sakeeo.github.io/vibeguard/)

Scanner keamanan **lokal** untuk aplikasi buatan AI (vibe coding: Lovable, Bolt, Cursor, dll.). VibeGuard berjalan di mesin Anda sendiri sebagai web dashboard lokal, tanpa pendaftaran, akun, atau paket berbayar.

![Demo: memindai URL, membaca laporan, menyalin perbaikan](docs/assets/demo.gif)

> Status: **v0.1.2 tersedia di npm** sebagai [`@muhammadlim/vibeguard`](https://www.npmjs.com/package/@muhammadlim/vibeguard) (CLI, SARIF, MCP; build dengan provenance). Dashboard lokal dijalankan dari clone repo. 23 aturan (web, Supabase, repo). Rencana per fase ada di [`docs/superpowers/plans/`](docs/superpowers/plans/2026-11-30-00-roadmap.md).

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
| `packages/cli` | CLI `npx @muhammadlim/vibeguard` |

## Menjalankan dashboard lokal
```bash
pnpm install
pnpm --filter @vibeguard/collector exec playwright-core install chromium-headless-shell   # sekali saja
pnpm dev                                                       # atau: pnpm build && pnpm start
```
Terminal mencetak tautan `http://127.0.0.1:4317/?token=…`. Buka tautan itu, karena dashboard hanya menerima akses dari mesin ini dengan token lokal tersebut (perlindungan CSRF/DNS rebinding, bukan sistem akun). Data tersimpan di `~/.vibeguard/` (atur lewat `VIBEGUARD_DATA_DIR`).

Belum punya aplikasi untuk dipindai? Buka **Contoh laporan**: aturan asli dijalankan pada korpus aplikasi rentan buatan sendiri.

## CLI
```bash
npx @muhammadlim/vibeguard scan .                  # dari npm, tanpa clone
# atau dari clone repo:
pnpm --filter @muhammadlim/vibeguard build                       # bundle sekali → packages/cli/dist
node packages/cli/bin/vibeguard.mjs scan .           # pindai folder proyek (kode tidak diunggah)
node packages/cli/bin/vibeguard.mjs scan . --format sarif --output hasil   # untuk GitHub Code Scanning
node packages/cli/bin/vibeguard.mjs scan-url https://app-anda.vercel.app --i-own-this
```
| Opsi | Arti |
| :--- | :--- |
| `--format pretty\|json\|sarif` | Bisa diulang; beberapa format butuh `--output` |
| `--fail-on critical\|high\|medium\|low\|none` | Ambang kode keluar (default `high`) |
| `--offline` | Lewati cek dependensi OSV (tanpa jaringan) |

Kode keluar: `0` aman · `1` ada temuan ≥ ambang · `2` parsial · `3` salah pemakaian · `4` galat internal.
Temuan yang bukan masalah: tambahkan fingerprint-nya ke `.vibeguardignore`.

Pemeriksaan repo: secret di kode, kunci `service_role` di file klien, webhook Midtrans/Xendit/DOKU tanpa validasi tanda tangan, status bayar dari parameter URL, endpoint AI tanpa login/rate limit, dan dependensi bercelah (OSV, hanya nama+versi paket yang dikirim).

## MCP (Cursor, Claude, dll.)
```json
{ "mcpServers": { "vibeguard": { "command": "node", "args": ["/path/ke/vibeguard/packages/cli/bin/vibeguard.mjs", "mcp"] } } }
```
Tool (semua hanya baca): `scan_path`, `scan_url` (wajib `i_own_this: true`), `list_rules`. Output dibungkus sebagai data tidak tepercaya; teks dari target disaring (anti prompt injection).

## Supabase milik sendiri
Di dashboard: **Pengaturan → Supabase**, tempel connection string role pembaca (SQL pembuatannya disediakan). VibeGuard hanya membaca katalog Postgres (RLS, policy, grant, bucket) dalam sesi read-only — isi tabel tidak pernah dibaca. Kredensial dienkripsi AES-256-GCM di `~/.vibeguard/`.

## Docker (opsional)
```bash
docker build -t vibeguard .
docker run --rm -p 127.0.0.1:4317:4317 -v vibeguard-data:/data --read-only --tmpfs /tmp vibeguard
```
Buka tautan ber-token yang dicetak di log (`docker logs <container>`). Container berjalan sebagai user non-root dengan filesystem read-only; petakan port **hanya** ke `127.0.0.1` dan tetap di **4317:4317** (pelindung Host hanya menerima port itu).

Image memakai mode *standalone* Next.js (≈1,3 GB, sebagian besar Chromium dan pustaka sistemnya). Di dalam container sandbox Chromium umumnya tidak tersedia; isolasi datang dari container itu sendiri (non-root, read-only, tanpa kredensial).

Kalau `docker build` menggantung di `apt-get update`, jaringan bridge Docker di mesin Anda bermasalah: ulangi dengan `docker build --network host -t vibeguard .`.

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

Data lokal (database SQLite dan laporan) disimpan di `VIBEGUARD_DATA_DIR`, default `~/.vibeguard`. Masa simpannya 90 hari. Untuk membuat cadangan, cukup salin foldernya.

### Opsional: penjelasan AI (pakai key sendiri)
Isi `LLM_BASE_URL`, `LLM_API_KEY`, dan `LLM_MODEL` dengan endpoint yang kompatibel OpenAI, misalnya DeepSeek, OpenAI, atau Ollama lokal. Tanpa key, VibeGuard memakai teks penjelasan bawaan. Yang dikirim ke LLM hanya teks temuan yang sudah disamarkan, tidak pernah secret atau isi data.

## Keamanan: sandbox Chromium
VibeGuard mencoba menjalankan Chromium dengan sandbox. Di sebagian sistem (mis. Ubuntu 24.04+ yang membatasi *user namespace* lewat AppArmor) sandbox tidak tersedia, sehingga VibeGuard berjalan tanpa sandbox dan menampilkan peringatan; status terlihat di **Pengaturan**. Semua request browser tetap lewat filter anti-SSRF dan hanya GET/HEAD. Paksa sandbox dengan `VIBEGUARD_CHROMIUM_SANDBOX=1`, atau jalankan lewat Docker (non-root, filesystem read-only) untuk isolasi tambahan.

## Keamanan repo
- Hook pre-commit `gitleaks` menolak commit yang berisi secret. Peringatan palsu yang sudah ditinjau dicatat di `.gitleaksignore`.
- CI gagal kalau ada dependensi berlisensi AGPL/ELv2/SSPL atau tanpa lisensi yang jelas.
- Celah keamanan di VibeGuard sendiri: laporkan secara privat (lihat [`SECURITY.md`](SECURITY.md)).

## Kontribusi
Lihat [`CONTRIBUTING.md`](CONTRIBUTING.md) (DCO, aturan main mode pasif, korpus uji) dan [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Riwayat perubahan: [`CHANGELOG.md`](CHANGELOG.md).

## Lisensi
[Apache License 2.0](LICENSE). Komponen dan data pihak ketiga tercantum di [`THIRD_PARTY.md`](THIRD_PARTY.md) dan [`NOTICE`](NOTICE).
