# Komponen pihak ketiga

VibeGuard dirilis dengan Apache-2.0 (lihat `LICENSE` dan `NOTICE`). Komponen utama berikut dipakai sebagai dependensi dan tetap memakai lisensinya masing-masing. Daftar lengkap dependensi diperiksa otomatis di CI (`scripts/license-check.mjs`), dan SBOM CycloneDX dibuat di setiap CI.

| Komponen | Versi | Lisensi | Dipakai untuk |
| :--- | :--- | :--- | :--- |
| undici | 8.14.0 | MIT | HTTP client (safe fetcher) |
| playwright-core (+ Chromium headless, diunduh saat instalasi) | 1.65.1 | Apache-2.0 | Membuka halaman target |
| better-sqlite3 | 13.2.0 | MIT | Database lokal |
| postgres | 3.4.7 | Unlicense | Membaca katalog Supabase |
| Next.js / React | 16.4.6 / 19.3.1 | MIT | Dashboard lokal |
| Geist (font) | 1.9.2 | SIL Open Font License 1.1 | Tipografi dashboard |
| @modelcontextprotocol/sdk | 1.32.2 | MIT | MCP server |
| zod | 4.6.7 | MIT | Validasi input MCP |
| esbuild (hanya saat build) | 0.28.2 | MIT | Bundle CLI |

## Data
| Sumber | Lisensi/ketentuan | Dipakai untuk |
| :--- | :--- | :--- |
| [retire.js jsrepository](https://github.com/RetireJS/retire.js) | Apache-2.0 | Library JS bercelah (VG-DEP-001). Diunduh harian dan di-cache lokal. Cuplikan di `corpus/_data/` untuk tes. |
| [OSV.dev API](https://osv.dev) | Ketentuan layanan OSV dan lisensi tiap sumber advisory | Dependensi bercelah (VG-DEP-002). Yang dikirim hanya nama dan versi paket. |

Alat pemindai eksternal (Gitleaks, Nuclei, Trivy, OSV-Scanner, Opengrep, splinter) **tidak dibundel**. Kalau dipakai, alat tersebut dijalankan sebagai proses terpisah dengan lisensinya sendiri (ADR-0003).
