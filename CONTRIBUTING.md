# Berkontribusi ke VibeGuard

Terima kasih! Kontribusi berupa aturan deteksi, kasus uji korpus, perbaikan peringatan palsu, dokumentasi, dan terjemahan sangat membantu.

## Persiapan
```bash
pnpm install
pnpm --filter @vibeguard/collector exec playwright-core install chromium-headless-shell
pnpm test && pnpm lint && pnpm typecheck
```
Docker dibutuhkan untuk tes integrasi Supabase (Postgres 16 dijalankan otomatis oleh tes).

## Aturan main
1. **Deterministik.** Keputusan "ada celah" hanya dari pola, parser, atau uji HTTP. LLM tidak boleh memutuskan temuan (NFR-01).
2. **Mode pasif.** Request ke target hanya GET/HEAD lewat safe fetcher (anti-SSRF, rate limit). Isi data target tidak boleh disimpan atau dicatat (FR-12). Secret selalu disamarkan (FR-11).
3. **Setiap aturan baru wajib punya kasus uji positif dan negatif.** Tambahkan aplikasi ke `corpus/<nama>/fixture.json`. Secret dummy ditulis sebagai placeholder (`{{STRIPE_SECRET}}` dll.) dan dirakit saat tes, supaya tidak ada pola secret di repo.
4. **Tidak ada dependensi berlisensi AGPL/ELv2/SSPL** dan tidak memakai kumpulan aturan Semgrep. CI akan gagal.
5. Teks untuk pengguna ditulis dalam Bahasa Indonesia yang awam.

## Alur PR
- Buat branch dari `main`, PR kecil dan fokus.
- Pastikan `pnpm test`, `pnpm lint`, `pnpm typecheck`, dan `pnpm build` lulus. Hook pre-commit menjalankan Gitleaks.
- Isi template PR, termasuk dampak ke peringatan palsu.

## Developer Certificate of Origin (DCO)
Kami memakai [DCO](https://developercertificate.org/), bukan CLA (ADR-0014). Tandatangani setiap commit:
```bash
git commit -s -m "feat(rules): ..."
```
Ini menambahkan `Signed-off-by: Nama <email>` yang menyatakan Anda berhak mengirim kontribusi tersebut di bawah Apache-2.0.

## Struktur repo
Lihat tabel di README dan dokumen arsitektur di [`docs/`](docs/). Katalog aturan: [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md). Rumus skor: [`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md).

Dengan berpartisipasi, Anda setuju mengikuti [Code of Conduct](CODE_OF_CONDUCT.md).
