# Rule Catalog — VibeGuard (MVP, versi aturan 1.0)

| | |
| :--- | :--- |
| Status | Draf. Ini inti produk. |
| Acuan | PRD FR-02/03/12/13, NFR-01/02/03, [SCORING_SPEC.md](SCORING_SPEC.md) |

## 0. Ketentuan umum
- **Format ID:** `VG-<KELOMPOK>-<NNN>`.
- **Kelompok:** `SUPA`, `FB` (Firebase), `SEC` (secret), `HDR` (header/konfigurasi), `DEP` (library), `PAY` (webhook pembayaran), `AI`, dan `ERR`.
- **Penentu temuan:** keputusan "ada celah" dibuat secara deterministik (NFR-01). LLM tidak terlibat.
- **Kasus uji (NFR-02):** setiap aturan wajib punya minimal **3 kasus positif dan 3 kasus negatif** di `rules/<id>/tests/`. Sebagian contohnya tercantum di dokumen ini.
- **Syarat rilis aturan:** lolos korpus, dengan peringatan palsu di bawah 10% untuk aturan Kritis/Tinggi (NFR-03).
- **Kanal:**
  - **W** = web scanner pasif;
  - **C** = CLI (repo lokal);
  - **S** = integrasi Supabase (OAuth).
- **Etika (berlaku untuk semua aturan):**
  - tanpa login;
  - tanpa request yang mengubah data;
  - body respons data target dibuang;
  - secret tidak pernah dicoba ke layanan penyedianya (FR-12/13).
- **Penyamaran:** setiap bukti melewati fungsi penyamaran sebelum disimpan (FR-11).

## 1. Ringkasan
| ID | Judul | Sev. default | OWASP | CWE | Kanal | Mesin |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| VG-SUPA-001 | Tabel terbaca anonim (RLS mati/grant terbuka) | Kritis | A01 | 284 | W | rule-engine |
| VG-SUPA-002 | RLS tidak aktif di tabel skema terekspos | Tinggi | A01 | 284 | S | splinter + rule-engine |
| VG-SUPA-003 | Policy terlalu longgar (`using (true)`) | Tinggi | A01 | 284/639 | S | rule-engine (parser SQL) |
| VG-SUPA-004 | Grant `anon`/`authenticated` berlebih | Sedang | A01 | 732 | S | rule-engine |
| VG-SUPA-005 | `service_role` key di kode klien | Kritis | A01/A04 | 798 | W, C | rule-engine (decode JWT) |
| VG-SUPA-006 | Storage bucket publik berisi objek | Sedang | A01 | 284 | S | rule-engine |
| VG-FB-001 | Firestore/RTDB terbaca anonim | Kritis | A01 | 284 | W | rule-engine |
| VG-FB-002 | Firebase Storage terbuka | Tinggi | A01 | 284 | W | rule-engine |
| VG-SEC-001 | Secret di bundle frontend | Kritis/Tinggi* | A04/A02 | 798 | W | gitleaks + rule-engine |
| VG-SEC-002 | Secret di repo | Tinggi | A04/A02 | 798 | C | gitleaks |
| VG-SEC-003 | File `.env` / `.git` terbit di web | Kritis | A02 | 538 | W | nuclei (pasif) |
| VG-HDR-001 | Header keamanan hilang | Rendah | A02 | 693 | W | rule-engine |
| VG-HDR-002 | CORS `*` dengan kredensial / origin dipantulkan | Tinggi | A02 | 942 | W | rule-engine |
| VG-HDR-003 | Source map produksi terbit | Sedang | A02 | 540 | W | rule-engine |
| VG-HDR-004 | Cookie sesi tanpa `Secure`/`HttpOnly` | Sedang | A02 | 614/1004 | W | rule-engine |
| VG-DEP-001 | Library JS bercelah di frontend | Sesuai FR-05 | A03 | per CVE | W | retire.js |
| VG-DEP-002 | Dependensi bercelah di lockfile | Sesuai FR-05 | A03 | per CVE | C | osv-scanner / trivy |
| VG-PAY-001 | Webhook DOKU/Midtrans/Xendit tanpa validasi tanda tangan | Kritis | A08 | 345 | C | opengrep + rule-engine |
| VG-PAY-002 | Status pembayaran dipercaya dari klien | Kritis | A08/A06 | 602 | C | opengrep |
| VG-AI-001 | Endpoint AI tanpa batas request | Tinggi | LLM10 | 770 | C | opengrep |
| VG-AI-002 | Key penyedia AI di frontend | Kritis | LLM02/A04 | 798 | W, C | gitleaks + rule-engine |
| VG-AI-003 | System prompt terekspos di bundle | Sedang | LLM07 | 200 | W, C | rule-engine |
| VG-ERR-001 | Stack trace di respons error | Sedang | A10 | 209 | W | rule-engine |

\* Untuk VG-SEC-001, secret yang memberi akses tulis atau tagihan dinilai **Kritis**, sedangkan secret hanya-baca dinilai **Tinggi**. Key yang memang publik (Supabase `anon`, Firebase `apiKey`, Stripe `pk_`) **bukan temuan**.

---

## 2. Detail aturan

### VG-SUPA-001 — Tabel Supabase terbaca anonim
- **Deteksi:**
  1. Cari URL proyek `https://<ref>.supabase.co` dan anon key di HTML/JS.
  2. Ambil daftar tabel dari OpenAPI PostgREST (`GET /rest/v1/` dengan anon key), **ditambah** nama dari pemanggilan `.from('<tabel>')` di bundle JS. Akses anon ke OpenAPI bisa saja sudah ditutup oleh Supabase **[cek]**.
  3. Untuk setiap tabel, kirim `HEAD /rest/v1/<tabel>?select=*` dengan header `Prefer: count=exact`. Dengan HEAD, isi baris tidak pernah dikirim ke worker. Ini lebih ketat daripada membaca body lalu membuangnya. Kalau HEAD + `count=exact` ternyata tidak didukung **[cek]**, pakai cadangan `GET …&limit=1` dengan header `Range: 0-0`, lalu body langsung dibuang.
  4. Temuan dibuat jika status 200/206 **dan** total di header `Content-Range` ≥ 1 (atau body cadangan berisi ≥ 1 baris). Yang disimpan hanya `true/false` dan jumlah baris (FR-12).
- **Eskalasi ke Kritis:** nama tabel/kolom cocok dengan pola data pribadi (`email|phone|nik|address|payment|…`). Hanya nama yang dipakai, bukan nilai.
- **Batas:** maksimal 50 tabel per scan, 1 req/detik. *Catatan engineering:* 50 tabel × 1 req/detik sudah memakan sekitar 50 detik, ditambah halaman dan aset JS, sehingga melewati NFR-10 (p90 60 detik). Usulan: batasi 25 tabel, dahulukan nama yang cocok dengan pola data pribadi, dan tandai scan `partial` kalau ada tabel yang dilewati.
- **Perbaikan:** `alter table <t> enable row level security;` ditambah policy berbasis `auth.uid()`, atau `revoke select on <t> from anon;`.

| Kasus | Input | Harapan |
| :--- | :--- | :--- |
| P1 | Tabel `profiles` tanpa RLS, grant default | Temuan, Kritis |
| P2 | RLS aktif, policy `for select using (true)` untuk anon | Temuan |
| P3 | Tabel `todos` tanpa RLS berisi 1 baris | Temuan, Tinggi |
| N1 | RLS aktif, policy `auth.uid() = user_id` | Tidak ada temuan |
| N2 | Tabel terbuka tetapi kosong (200, `[]`) | Tidak ada temuan (dicatat Info: "tabel terbuka tapi kosong") |
| N3 | Grant `select` dicabut dari anon (401/403) | Tidak ada temuan |

### VG-SUPA-002 / 003 / 004 / 006 — Pemeriksaan lewat integrasi (S)
- **Deteksi:** lewat OAuth Management API (ADR-0011). Data yang dibaca hanya metadata:
  - `pg_class.relrowsecurity`;
  - `pg_policies` (`qual`, `with_check`, `roles`);
  - `information_schema.role_table_grants`;
  - bucket storage.
- Splinter dijalankan, lalu hasilnya dipetakan ke aturan-aturan ini.
- **003:** ekspresi policy di-parse. Policy dianggap longgar jika `qual`/`with_check` bernilai `true`, kosong, atau tidak merujuk `auth.uid()`/`auth.jwt()`, dan perintahnya `select|update|delete|all` untuk role `anon`/`public`.
- **004:** grant `insert|update|delete` ke `anon` pada tabel yang tidak punya policy untuk perintah tersebut.

| Aturan | Positif | Negatif |
| :--- | :--- | :--- |
| 002 | Tabel `public.orders`, `relrowsecurity=false` | Tabel di skema `private` yang tidak diekspos |
| 003 | `create policy p on t for update to anon using (true)` | `… using (auth.uid() = owner_id)` |
| 003 | `for all to public using (true) with check (true)` | `for select to anon using (is_published = true)` → **Info**, ditinjau manual |
| 004 | `grant delete on t to anon` tanpa policy delete | Grant ada, RLS aktif, dan tidak ada policy delete (tetap aman) → Info |
| 006 | Bucket `public=true` bernama `invoices` | Bucket publik `avatars` → Info |

### VG-SUPA-005 — `service_role` di kode klien
- **Deteksi:**
  1. Cari string berbentuk JWT (`eyJ…`) di JS/HTML atau file sumber.
  2. Decode payload *tanpa* verifikasi tanda tangan.
  3. Temuan dibuat jika `role == "service_role"`.
- **Larangan:** key **tidak pernah dipakai** untuk request apa pun (FR-13).

| Kasus | Harapan |
| :--- | :--- |
| P: JWT dengan `"role":"service_role"` di `main.js` | Kritis |
| P: `SUPABASE_SERVICE_ROLE_KEY=eyJ…` di file `src/` | Kritis (C) |
| N: JWT `"role":"anon"` | Tidak ada temuan |
| N: `service_role` hanya ada di `.env.example` dengan nilai placeholder | Tidak ada temuan |

### VG-FB-001 / 002 — Firebase terbuka
- **Deteksi:**
  1. Ambil `projectId`/`databaseURL`/`storageBucket` dari konfigurasi Firebase di JS.
  2. **RTDB:** `GET https://<db>.firebaseio.com/.json?shallow=true`. Temuan jika 200 dan body bukan `null`.
  3. **Firestore:** `GET …/documents/<koleksi>?pageSize=1` hanya untuk koleksi yang namanya disebut di bundle JS. Temuan jika 200 dan ada dokumen.
  4. **Storage:** `GET …/o?maxResults=1`. Temuan jika 200 dan daftar berisi item.
- Isi data tidak disimpan.

| Kasus | Harapan |
| :--- | :--- |
| P: Rules `allow read: if true;` dengan data | Kritis |
| P: RTDB `".read": true` | Kritis |
| N: `allow read: if request.auth != null;` (401/403) | Tidak ada temuan |
| N: `apiKey` Firebase terlihat di bundle | Tidak ada temuan (key itu memang publik) |

### VG-SEC-001 / 002 / VG-AI-002 — Secret
- **Deteksi:** Gitleaks dengan konfigurasi VibeGuard, ditambah daftar izin (*allowlist*) key publik.
- Entropi dan pola provider dipakai untuk menentukan jenis secret:
  - `sk_live_`, `xnd_production_`, Midtrans `Mid-server-`, DOKU secret key;
  - `sk-` (OpenAI), `sk-ant-`, DeepSeek;
  - AWS `AKIA`, GitHub `ghp_`, Resend `re_`.
- **Allowlist:** Supabase anon JWT, Firebase `apiKey`, `pk_live_`/`pk_test_`, Google Maps key yang dibatasi referrer (dinilai Info).
- **Lingkup (VG-SEC-002):** riwayat git ikut dipindai (`gitleaks git`). Temuan di riwayat yang sudah dihapus tetap Tinggi dan disertai saran rotasi key.
- **Kasus uji:** P = setiap pola provider di atas, masing-masing dengan dummy key yang formatnya valid. N = placeholder (`sk_live_xxx`, `your-key-here`), file `*.test.*` dengan key dummy yang ditandai, dan key di allowlist.

### VG-SEC-003 — File sensitif terbit
- **Deteksi:** template Nuclei pasif (GET saja) untuk `/.env`, `/.git/config`, `/.DS_Store`, `/backup.sql`, dan `/.vercel/project.json`.
- **Syarat temuan:** konten cocok dengan *matcher* struktur, misalnya baris `KEY=` atau header `[core]`. Status 200 saja tidak cukup.
- **N:** halaman SPA yang membalas 200 dengan `index.html` untuk semua path, sehingga tidak boleh dianggap temuan.

### VG-HDR-001..004 — Header dan konfigurasi
| Aturan | Positif | Negatif |
| :--- | :--- | :--- |
| 001 | Tidak ada `Content-Security-Policy`, `Strict-Transport-Security`, atau `X-Content-Type-Options` (dikelompokkan jadi **satu** temuan per host) | Semua header ada |
| 002 | `Access-Control-Allow-Origin` memantulkan `Origin: https://evil.example` **dan** `Allow-Credentials: true` | `ACAO: *` tanpa kredensial di aset statis → Info |
| 003 | `main.js.map` bisa diunduh dan berisi `sourcesContent` | `.map` 404, atau ada tetapi tanpa `sourcesContent` → Info |
| 004 | Cookie bernama sesi (`sb-*`, `session`, `token`) tanpa `Secure`/`HttpOnly` | Cookie analitik `_ga` |

### VG-DEP-001 / 002 — Library bercelah
- **Kanal W:** retire.js memindai JS yang dimuat halaman.
- **Kanal C:** OSV-Scanner memindai lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`). Trivy dipakai sebagai cadangan.
- **Pengayaan data:** CVSS 4.0, EPSS, dan KEV (feed harian, NFR-12). Tingkat keparahan mengikuti SCORING_SPEC §1.2.
- **Fingerprint:** `ruleId + nama paket + id celah`, sehingga temuan tidak ganda per versi.

| Kasus | Harapan |
| :--- | :--- |
| P: `lodash@4.17.20` di lockfile | Temuan sesuai CVE |
| P: CVE yang masuk KEV | Kritis |
| N: Versi sudah di atas `fixedIn` | Tidak ada temuan |
| N: Paket bercelah hanya di `devDependencies` | Turun satu tingkat |

### VG-PAY-001 / 002 — Webhook pembayaran (CLI)
- **Deteksi:** aturan Opengrep milik VibeGuard (bukan aturan Semgrep, ADR-0003), dengan langkah:
  1. Temukan handler route yang membaca payload notifikasi DOKU/Midtrans/Xendit. Penanda: path `*/webhook*`/`*/notification*`, atau field `transaction_status`, `order.invoice_number`, `x-callback-token`.
  2. Temuan **001** jika di handler yang sama **tidak** ada:
     - DOKU: verifikasi header `Signature` (HMAC-SHA256);
     - Midtrans: `signature_key` (SHA512 dari order_id+status_code+gross_amount+server_key);
     - Xendit: perbandingan `x-callback-token`.
  3. Temuan **002** jika status lunas diambil dari parameter klien, misalnya halaman redirect `?status=success` yang langsung meng-update pesanan.

| Kasus | Harapan |
| :--- | :--- |
| P: Next.js route `app/api/doku/notify/route.ts` meng-update `orders` tanpa cek `Signature` | 001 Kritis |
| P: Handler Midtrans tanpa cek `signature_key` | 001 Kritis |
| P: `/payment/success?status=paid` meng-update DB | 002 Kritis |
| N: Handler memanggil `verifyDokuSignature(req)` sebelum update | Tidak ada temuan |
| N: Memakai SDK resmi dengan fungsi verifikasi bawaan | Tidak ada temuan |
| N: Perbandingan `x-callback-token` dengan `timingSafeEqual` | Tidak ada temuan |

*Detail format tanda tangan DOKU/Midtrans/Xendit di atas berasal dari pengetahuan umum dan perlu dicek ke dokumentasi resmi sebelum aturan dirilis.*

- **Confidence:** temuan PAY dibuat dengan `confidence = tentative`, karena verifikasi bisa saja ada di file lain (middleware, helper). Sesuai SCORING_SPEC §2, temuan tentative tidak memicu batas nilai D. Laporan menampilkannya sebagai "kemungkinan" dengan tombol "bukan masalah" (FR-08). Naik ke `firm` hanya jika handler juga melakukan operasi tulis (`.update(`, `.insert(`, `.upsert(`, `prisma.*.update`, SQL `UPDATE`) di fungsi yang sama.
- **Info tambahan:** perbandingan memakai `==`/`===`, bukan `crypto.timingSafeEqual`.

### VG-AI-001 — Endpoint AI tanpa batas request
- **Deteksi (C):** route server yang memanggil SDK atau URL LLM (`openai`, `@anthropic-ai/sdk`, `api.deepseek.com`, `generativelanguage.googleapis.com`) tetapi tidak memiliki dua hal berikut:
  - **pengecekan auth** sebelum panggilan (`getUser`, `auth()`, `getServerSession`, verifikasi JWT);
  - **rate limit** (`@upstash/ratelimit`, middleware rate limit, atau penghitung kuota per pengguna).
- **Tingkat:** temuan **Tinggi** jika keduanya hilang, **Sedang** jika hanya rate limit yang hilang.

| Kasus | Harapan |
| :--- | :--- |
| P: `app/api/chat/route.ts` memanggil `openai.chat.completions.create` tanpa auth | Tinggi |
| P: Ada auth tetapi tanpa batas | Sedang |
| N: Ada auth dan `ratelimit.limit(userId)` | Tidak ada temuan |
| N: Panggilan LLM hanya di skrip build atau seed | Tidak ada temuan |

### VG-AI-003 — System prompt terekspos
- **Deteksi:** string panjang (≥ 200 karakter) di bundle frontend atau di file klien (`"use client"`) yang cocok dengan pola instruksi (`You are`, `Kamu adalah`, `system:`, `role: "system"`).
- **N:** teks UI biasa, atau prompt yang hanya ada di file server.

### VG-ERR-001 — Stack trace bocor
- **Deteksi (W, pasif):** GET ke path acak yang tidak ada dan ke parameter yang salah format pada endpoint API yang ditemukan di bundle. Temuan jika respons berisi pola stack trace (`at <fn> (/…:\d+:\d+)`, `Traceback (most recent call last)`, `PrismaClientKnownRequestError`, path `/var/task/`, `/app/node_modules/`).
- **N:** halaman 404 kustom, atau JSON `{ "error": "Not found" }`.

---

### Usulan aturan tambahan (status `experimental`, belum dihitung ke skor)
| ID usulan | Judul | Sev. | OWASP | CWE | Kanal | Deteksi | Positif / Negatif |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- | :--- |
| VG-SEC-004 | Secret server diberi awalan publik | Tinggi | A04 | 798 | C | Variabel `NEXT_PUBLIC_*`/`VITE_*`/`EXPO_PUBLIC_*` yang namanya mengandung `SECRET`, `SERVICE_ROLE`, `PRIVATE`, `SERVER_KEY`, atau `<penyedia AI>_KEY` | P: `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` / N: `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| VG-AI-004 | SDK LLM dipanggil langsung dari browser | Tinggi | LLM02 | 200 | C | `dangerouslyAllowBrowser: true` di SDK OpenAI/Anthropic | P: opsi itu ada / N: SDK hanya dipanggil di route server |
| VG-ERR-002 | `err.stack` dikirim ke respons HTTP | Rendah | A10 | 209 | C | `res.json/send` atau `NextResponse.json` yang memuat `.stack` | P: `res.json({ error: e.stack })` / N: `console.error(e.stack)` |

## 2a. Aturan teknis lintas aturan (engineering)
- **Fingerprint stabil:** nomor baris tidak dipakai di fingerprint. Untuk CLI, fingerprint = `ruleId + path relatif + hash baris yang sudah dinormalisasi spasi`. Untuk web, fingerprint = `ruleId + origin + path tanpa query + nama tabel/kunci`. Dengan begitu, status "bukan masalah" (FR-08) tetap berlaku walaupun kode bergeser.
- **Hanya GET/HEAD:** HTTP client worker menolak method lain di level kode. Ini diuji di CI.
- **Penyaring peringatan palsu untuk secret:** placeholder (`xxx`, `your_key`, `<…>`), file `*.test.*`/`*.example`, dan nilai dengan entropi Shannon < 3,0 diabaikan.

## 3. Korpus uji
- `corpus/` berisi sekitar 20 aplikasi contoh (Next.js + Supabase, Lovable export, Firebase) yang sengaja dibuat rentan. Setiap aplikasi memiliki berkas `expected.json` berisi daftar `ruleId` dan fingerprint yang diharapkan.
- Korpus juga berisi aplikasi "bersih" sebagai kontrol negatif, untuk mengukur peringatan palsu.
- Metrik per aturan dilaporkan di CI:
  - presisi;
  - recall;
  - tingkat peringatan palsu.
- Aturan Kritis/Tinggi hanya boleh di-merge jika peringatan palsu di bawah 10% (NFR-03).
- Data korpus memakai data dummy. Tidak ada data pribadi asli.

## 4. Hal terbuka
- Format tanda tangan webhook DOKU, Midtrans, dan Xendit perlu dicek ke dokumentasi resmi.
- Pola key DeepSeek dan Resend perlu dicek.
- Daftar pola nama kolom data pribadi (eskalasi VG-SUPA-001) perlu disepakati.
- Aturan untuk Firestore yang nama koleksinya tidak muncul di bundle tidak tercakup. Ini keterbatasan mode pasif.
