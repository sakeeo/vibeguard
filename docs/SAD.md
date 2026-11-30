# Software Architecture Document — VibeGuard (MVP)

| | |
| :--- | :--- |
| Status | Draf v1.0 |
| Acuan | [PRD.md](PRD.md), [adr/](adr/), [THREAT_MODEL.md](THREAT_MODEL.md) |
| Tanggal | 30 November 2026 |

Keputusan berstatus **Usulan** di ADR belum disetujui pemilik produk.


> ## ⚠️ Perubahan v2 (1 Desember 2026): alat pribadi local-first
> Bagian ini **mengalahkan** isi v1 di bawahnya. Keputusannya ada di ADR-0012 sampai ADR-0016.
>
> | Aspek | v1 (SaaS) | **v2 (berlaku)** |
> | :--- | :--- | :--- |
> | Bentuk | Web publik + worker yang di-host | **Web app lokal** (`vibeguard ui`, `127.0.0.1`) + CLI + MCP stdio |
> | Pengguna | Banyak akun dan paket | **Satu pengguna**, tanpa login, admin, atau tier |
> | Penyimpanan | Postgres + pg-boss + S3 | **SQLite** + runner di dalam proses + folder `~/.vibeguard/` |
> | Kredensial | KMS, OAuth Supabase | Keychain OS / file terenkripsi, PAT atau role baca Supabase |
> | LLM | DeepSeek wajib | Opsional, key milik pengguna (ADR-0016, usulan) |
> | Hosting / DOKU / Resend / OAuth Google-GitHub | Ada | **Dihapus** |
> | Anti-SSRF, sandbox, mode pasif, rate limit | Ada | **Tetap wajib**. Alat ini bisa dipakai siapa saja. |
>
> **Container v2:**
> ```mermaid
> flowchart LR
>   B[Browser pengguna] -->|127.0.0.1 + token lokal + cek Origin/Host| W[Next.js: dashboard + API lokal]
>   C[CLI] --> CORE
>   M[Agen AI] -->|stdio| MCP[MCP lokal] --> CORE
>   W --> CORE[core: runner scan, aturan, skor]
>   CORE --> DB[(SQLite)]
>   CORE --> FS[(~/.vibeguard/reports)]
>   CORE --> KC[Keychain / file kredensial terenkripsi]
>   CORE -->|proses anak, timeout| TOOLS[Gitleaks · Nuclei · Trivy · OSV · retire.js · splinter · Opengrep]
>   CORE -->|GET pasif, anti-SSRF, 1 req/detik| T[Aplikasi target]
>   CORE -. opsional .-> LLM[LLM milik pengguna]
> ```
>
> **Komponen yang tidak berlaku lagi di §2–§10 v1:** CDN/WAF, egress proxy terkelola, object storage, KMS, antrian Postgres, payment gateway, layanan email, dan tabel keputusan hosting.
>
> **Pengganti egress proxy:** validasi anti-SSRF di kode (resolve, pin IP, cek ulang setiap redirect) tetap wajib. Docker sandbox menjadi opsi (`--sandbox docker`).

---

## 1. Tujuan arsitektur
Arsitektur ini disusun untuk mencapai lima hal berikut, sesuai urutan prioritas:
1. **Aman dan legal.** Mode pasif tidak menyimpan isi data target (FR-12). Worker tidak bisa dipakai untuk menyerang jaringan internal (SSRF).
2. **Akurat.** Temuan diputuskan oleh aturan deterministik. LLM hanya menulis penjelasan (NFR-01).
3. **Tahan gagal.** Kalau satu alat gagal, scan tetap menghasilkan hasil parsial (NFR-14).
4. **Satu format temuan** untuk web, CLI, MCP, JSON, SARIF, dan PDF.
5. **Ukuran pas.** Tim kecil dengan target 6 minggu, jadi arsitektur memakai monolit modular, bukan microservice (ADR-0001).

## 2. Konteks sistem
```mermaid
flowchart LR
  U1[Founder non-teknis] -->|browser| VG[(VibeGuard)]
  U2[Developer] -->|CLI npx vibeguard| VG
  U3[Agen AI Cursor/Claude] -->|MCP| VG
  VG -->|HTTP GET pasif| T[Aplikasi target]
  VG -->|token baca| SB[Supabase Management API / Postgres pengguna]
  VG -->|unduh DB celah harian| OSV[OSV / Trivy DB / Nuclei templates]
  VG -->|teks temuan tersamarkan| LLM[Penyedia LLM]
  VG -->|email| EM[Layanan email]
  VG -->|tagihan| PAY[Payment gateway]
```

| Pihak eksternal | Arah data | Catatan |
| :--- | :--- | :--- |
| Aplikasi target | VibeGuard hanya membaca | Data **tidak tepercaya**. Tanpa login dan tanpa request yang mengubah data. |
| Supabase pengguna | VibeGuard membaca metadata | Hanya metadata skema, policy, dan grant. Isi baris tabel tidak dibaca. |
| Penyedia LLM | VibeGuard mengirim keluar | Hanya temuan tersamarkan, tanpa secret dan tanpa isi data. |
| Payment gateway (DOKU) | Dua arah | Status pembayaran hanya dari webhook yang tanda tangannya valid (ADR-0010). |

## 3. Komponen (container)
```mermaid
flowchart TB
  subgraph Publik
    WEB[Web App Next.js<br/>dashboard + laporan + API /v1]
    MCP[MCP Server<br/>tool: scan, get_report]
  end
  subgraph Internal
    DB[(Postgres<br/>data + antrian job)]
    OBJ[(Object storage<br/>PDF, SARIF)]
    KMS[Kunci enkripsi<br/>envelope encryption]
  end
  subgraph Sandbox["Worker sandbox (egress terbatas)"]
    W[Scan Worker Node<br/>orkestrator]
    PW[Playwright]
    TOOLS[Gitleaks · Nuclei · Trivy · OSV-Scanner<br/>retire.js · splinter · Opengrep]
    RE[Rule Engine + Normalizer]
  end
  CLI[CLI npx vibeguard<br/>jalan di mesin pengguna]
  WEB --> DB
  MCP --> WEB
  W --> DB
  W --> PW & TOOLS --> RE
  RE --> DB
  WEB --> OBJ
  WEB --> KMS
  W --> KMS
  CLI -->|opsional unggah hasil| WEB
  W -->|egress filter| INTERNET((Internet))
```

| Komponen | Tanggung jawab | Teknologi |
| :--- | :--- | :--- |
| **Web App** | UI, autentikasi, paket dan kuota, API `/v1`, render laporan, ekspor PDF | Next.js |
| **MCP Server** | Membungkus API `/v1` menjadi tool `scan` dan `get_report`. Hanya tool baca (FR-18). | Node, MCP SDK |
| **Scan Worker** | Mengambil job dari antrian, menjalankan alat dengan batas waktu, menormalkan hasil, menghitung skor | Node + Playwright |
| **Rule Engine** | Menjalankan aturan VibeGuard sendiri (Supabase, Firebase, webhook, AI endpoint) dan memetakan output alat ke format temuan | TypeScript |
| **Explainer** | Mengubah temuan menjadi teks awam dan prompt perbaikan. Berjalan setelah temuan final. | LLM (ADR-0006) |
| **CLI** | Menjalankan pemindaian repo secara lokal. Kode tidak dikirim ke server. Ekspor JSON/SARIF. | Node, dirilis ke npm dengan provenance |
| **Postgres** | Akun, proyek, scan, temuan, token terenkripsi, log audit, antrian | Postgres |
| **Object storage** | File PDF dan SARIF, dengan masa simpan 90 hari | Kompatibel S3 |

## 4. Model temuan (kontrak inti)
Semua kanal memakai satu skema temuan. Rinciannya akan ditulis di Interface Contract.

```json
{
  "id": "fnd_…",
  "ruleId": "VG-SUPA-001",
  "owasp": "A01:2025",
  "cwe": ["CWE-284"],
  "severity": "critical",
  "source": "rule-engine | gitleaks | trivy | …",
  "location": { "url": "…", "file": "…", "line": 12 },
  "evidence": "sk_l…a9f2",
  "fingerprint": "sha256(ruleId + lokasi ternormalisasi)",
  "remediation": { "sql": "…", "code": "…", "aiPrompt": "…" },
  "explanation": { "lay": "…", "technical": "…" },
  "status": "open | not_an_issue | accepted_risk"
}
```

Ada dua aturan untuk setiap temuan:
- Kolom `evidence` selalu disamarkan sebelum disimpan (FR-11).
- Isi respons dari target tidak pernah masuk ke kolom mana pun (FR-12).

## 5. Alur utama

### 5.1 Scan pasif URL
```mermaid
sequenceDiagram
  participant U as Pengguna
  participant W as Web App
  participant Q as Antrian (Postgres)
  participant K as Worker
  participant T as Target
  U->>W: POST /v1/scans {url}
  W->>W: validasi URL, cek kuota & rate limit IP
  W->>Q: enqueue job
  K->>Q: ambil job
  K->>K: resolve DNS, tolak IP privat (anti-SSRF)
  K->>T: GET halaman + aset JS (≤1 req/detik)
  K->>K: Playwright, retire.js, Nuclei (template pasif), aturan secret
  K->>T: cek Supabase/Firebase: hanya status respons, body dibuang
  K->>K: normalisasi, samarkan, skor A–F
  K->>Q: simpan temuan (status partial bila alat gagal)
  W-->>U: skor + 3 temuan teratas
```

### 5.2 Integrasi Supabase
1. Pengguna menghubungkan Supabase dengan token baca. Token dienkripsi sebelum disimpan (ADR-0005).
2. Worker membaca metadata `pg_class`, `pg_policies`, dan grant, lalu menjalankan splinter dan aturan FR-03.
3. Sistem tidak pernah menjalankan `SELECT` ke tabel milik pengguna.
4. Setiap akses dicatat di log audit (NFR-06).

### 5.3 CLI
1. `npx vibeguard` memindai repo di mesin pengguna dengan Gitleaks, OSV-Scanner/Trivy, Opengrep, dan aturan webhook/AI endpoint.
2. Hasilnya ditulis ke JSON/SARIF.
3. Hasil bisa diunggah ke akun (Pro) hanya kalau pengguna meminta. Yang diunggah hanya temuan tersamarkan, tanpa kode sumber.

### 5.4 MCP
1. Agen memanggil `scan(url | projectId)` dan `get_report(scanId)`.
2. Output dibungkus sebagai data tidak tepercaya dan dibersihkan (FR-17).
3. Token MCP diterbitkan oleh VibeGuard untuk audience MCP. Token lain tidak diterima dan tidak diteruskan (*passthrough*) ke API lain (FR-15).

## 6. Deployment
```mermaid
flowchart LR
  Internet --> CDN[CDN/WAF] --> WEBC[Web App + MCP]
  WEBC --> PG[(Postgres terkelola)]
  WEBC --> S3[(Object storage)]
  WK[Worker container<br/>non-root, read-only FS,<br/>CPU/mem/timeout limit] --> PG
  WK --> EG[Egress proxy<br/>blok IP privat & metadata cloud] --> Internet
```

- Web App dan Worker berjalan di proses atau container terpisah. Worker tidak punya akses masuk dari publik.
- Penyedia hosting belum dipilih (ADR-0007, status Usulan).

## 7. Pemetaan NFR
| NFR | Bagaimana arsitektur memenuhinya |
| :--- | :--- |
| NFR-01 | Hanya Rule Engine yang membuat temuan. Explainer tidak bisa membuat atau menghapus temuan. |
| NFR-04 | Rate limiter per domain di worker. User-Agent `VibeGuard/1.0 (+https://<domain>/scanner)`. |
| NFR-05 | Envelope encryption untuk token, retensi 90 hari lewat job pembersih harian, dan body respons tidak pernah dipersistenkan |
| NFR-06 | Tabel `audit_log` bersifat append-only |
| NFR-10 | Worker paralel, batas waktu per alat, dan template Nuclei dibatasi ke template pasif |
| NFR-12 | Job harian memperbarui DB OSV/Trivy dan template Nuclei, dengan versi yang dipin |
| NFR-13 | Web App stateless dan bisa diskalakan horizontal. Postgres terkelola. |
| NFR-14 | Setiap alat dibungkus adapter dengan timeout. Kegagalan dicatat sebagai `toolStatus: failed` dan scan diberi label `partial`. |
| NFR-15 | Semua teks memakai kunci i18n, dengan locale `id` sebagai default |

## 8. Keamanan (ringkas)
Rincian ada di [THREAT_MODEL.md](THREAT_MODEL.md). Kontrol utamanya:
- anti-SSRF;
- sandbox worker;
- enkripsi token;
- penyamaran secret;
- isolasi output MCP;
- batas laju;
- log audit;
- target ASVS 5.0 L2 (NFR-08).

## 9. Daftar ADR
| ADR | Judul | Status |
| :--- | :--- | :--- |
| [0001](adr/0001-monolit-modular.md) | Monolit modular + worker terpisah | Usulan |
| [0002](adr/0002-antrian-postgres.md) | Antrian job di Postgres | Usulan |
| [0003](adr/0003-alat-open-source-sebagai-proses.md) | Alat open-source dijalankan sebagai proses terpisah | Diterima (dari PRD) |
| [0004](adr/0004-isolasi-worker-anti-ssrf.md) | Isolasi worker dan anti-SSRF | Usulan |
| [0005](adr/0005-enkripsi-token.md) | Enkripsi token pengguna | Usulan |
| [0006](adr/0006-llm-hanya-penjelas.md) | LLM hanya penjelas — DeepSeek API | Diterima |
| [0007](adr/0007-hosting.md) | Hosting & data di Indonesia | Diterima (lokasi); penyedia terbuka |
| [0008](adr/0008-cli-lokal.md) | CLI memindai lokal, kode tidak diunggah | Usulan |
| [0009](adr/0009-autentikasi.md) | Autentikasi: magic link + Google/GitHub | Diterima |
| [0010](adr/0010-pembayaran-dan-email.md) | Pembayaran DOKU, email Resend | Diterima |
| [0011](adr/0011-integrasi-supabase-oauth.md) | Integrasi Supabase via OAuth Management API | Diterima |

## 10. Keputusan dan hal terbuka

### Sudah diputuskan (30 November 2026)
| Hal | Keputusan | ADR |
| :--- | :--- | :--- |
| Hosting dan lokasi data | Indonesia | 0007 |
| Penyedia LLM | DeepSeek API | 0006 |
| Payment gateway | DOKU | 0010 |
| Layanan email | Resend | 0010 |
| Metode login | Magic link + Google/GitHub | 0009 |
| Integrasi Supabase | OAuth Management API | 0011 |

### Masih terbuka
1. **Penyedia hosting di Indonesia.** Belum dipilih (lihat ADR-0007).
2. **Transfer data ke luar negeri.** DeepSeek dan Resend memproses data di luar Indonesia. Perlu konfirmasi bahwa pengecualian ini dapat diterima (lihat ADR-0007).
3. **Tagihan berulang DOKU.** Dukungan *recurring* belum dicek.
4. **Cakupan izin Supabase.** Belum dicek apakah OAuth Supabase menyediakan izin baca saja.
