# Rencana 1.1 — `core`: Skema Finding, ID, Penyamaran, Fingerprint

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** paket `@vibeguard/core` menyediakan skema `Finding`/`ScanResult` yang bisa divalidasi, tipe TypeScript, generator ID, fungsi penyamaran secret, dan fingerprint. Semua kanal memakai satu sumber ini.

**Architecture:** JSON Schema 2020-12 adalah sumber kebenaran. Tipe TS di-generate dari schema, bukan ditulis tangan. Validasi memakai Ajv. Semua fungsi murni, tanpa I/O.

**Tech Stack:** TypeScript, Ajv 8 (`ajv/dist/2020` + `ajv-formats`), `json-schema-to-typescript`, `node:crypto`.

**Spec:** [INTERFACE_CONTRACT](../../INTERFACE_CONTRACT.md) §1.1–1.3; [DATA_MODEL](../../DATA_MODEL.md) §1 butir 5; PRD FR-01, FR-11

## Hasil eksekusi (1 Desember 2026)
Selesai dan terverifikasi (`pnpm ci:local` lulus).
- Skema `ScanResult` disusun sendiri dari contoh di INTERFACE_CONTRACT §1.2, karena kontrak hanya memuat contoh, bukan JSON Schema. Isinya perlu dicek oleh SA.
- Tipe TS di-generate (`pnpm --filter @vibeguard/core gen:types`), dan hasilnya deterministik.

## Global Constraints
- ID: prefiks + 20 karakter `[a-z0-9]` acak dari CSPRNG. Prefiks yang dipakai: `fnd_`, `scn_`, `prj_`, `usr_`.
- Penyamaran: `4 karakter awal + "…" + 4 karakter akhir`. Kalau panjangnya < 12 karakter, hasilnya `****`.
- Fingerprint: `sha256(ruleId + "|" + lokasiTernormalisasi + "|" + buktiTernormalisasi)` dalam hex huruf kecil, 64 karakter. Nomor baris tidak ikut dihitung.

## Review Focus
1. Secret berisi karakter multi-byte atau emoji: panjang dan potongan dihitung per *code point* (`Array.from`), bukan per unit UTF-16, supaya tidak menghasilkan setengah karakter. Diuji di Task 3.
2. Secret tepat 12 karakter: tampil `abcd…ijkl`. Secret 11 karakter: `****`. Diuji di Task 3.
3. URL yang sama dengan query, fragment, huruf besar di host, atau garis miring di akhir path harus menghasilkan fingerprint yang sama. Diuji di Task 4.
4. Path Windows `src\\a.ts` dan `./src/a.ts` sama dengan `src/a.ts`. Diuji di Task 4.
5. Temuan yang tidak valid (properti tambahan, `owasp` kosong) ditolak beserta pesan path field-nya. Diuji di Task 1.

---

### Task 1: Schema + validator + tipe

**Files:**
- Create: `packages/core/schema/finding.schema.json`, `packages/core/schema/scan-result.schema.json` (salin persis dari INTERFACE_CONTRACT §1.1–1.2; `ScanResult.findings.items` → `$ref` finding)
- Create: `packages/core/src/schema/validate.ts`, `packages/core/scripts/gen-types.mjs`, `packages/core/src/schema/types.gen.ts` (hasil generate, ikut di-commit)
- Test: `packages/core/src/schema/validate.test.ts`, `packages/core/test/fixtures/finding.valid.json`

**Interfaces:**
- Produces: `type Finding`, `type ScanResult`, `type Severity = "critical"|"high"|"medium"|"low"|"info"`, `validateFinding(x: unknown): { ok: true; value: Finding } | { ok: false; errors: string[] }`, `validateScanResult(...)` dengan bentuk yang sama.

- [x] **Step 1: Tes gagal:**
  - fixture valid → `ok: true`;
  - fixture + `extra: 1` → `ok: false` dan `errors[0]` memuat `extra`;
  - `owasp: []` → `ok: false`;
  - `ruleId: "VG-X-1"` → `ok: false`;
  - `id: "fnd_ABC"` → `ok: false`.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi validator Ajv 2020 (`allErrors: true`, `strict: true`) dan skrip `pnpm --filter @vibeguard/core gen:types`.
- [x] **Step 4:** tes lulus. `gen:types` dijalankan dua kali tanpa menghasilkan diff (deterministik).
- [x] **Step 5: Commit** `feat(core): schema Finding/ScanResult + validator`.

### Task 2: Generator ID

**Files:** Create `packages/core/src/ids.ts`; Test `packages/core/src/ids.test.ts`

**Interfaces:**
- Produces: `newId(prefix: "fnd" | "scn" | "prj" | "usr" | "int" | "ver" | "tok"): string`.

- [x] **Step 1: Tes gagal:**
  - `newId("fnd")` cocok dengan `/^fnd_[a-z0-9]{20}$/`;
  - 10.000 panggilan menghasilkan 10.000 nilai unik.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi dengan `crypto.randomBytes` dan *rejection sampling* ke alfabet 36 karakter (tanpa bias modulo).
- [x] **Step 4:** tes lulus.
- [x] **Step 5: Commit** `feat(core): generator ID`.

### Task 3: Penyamaran secret

**Files:** Create `packages/core/src/mask.ts`; Test `packages/core/src/mask.test.ts`

**Interfaces:**
- Produces: `maskSecret(value: string): string`.

- [x] **Step 1: Tes gagal:**
  - `maskSecret("sk_live_abcdefghijkl1234")` → `"sk_l…1234"`; <!-- gitleaks:allow (data uji dummy) -->
  - 12 karakter `"abcdefghijkl"` → `"abcd…ijkl"`;
  - 11 karakter → `"****"`;
  - `""` → `"****"`;
  - `"🔑🔑🔑🔑abcdefgh🔑🔑🔑🔑"` → `"🔑🔑🔑🔑…🔑🔑🔑🔑"`.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi berbasis `Array.from(value)`.
- [x] **Step 4:** tes lulus.
- [x] **Step 5: Commit** `feat(core): maskSecret (FR-11)`.

### Task 4: Normalisasi lokasi + fingerprint

**Files:** Create `packages/core/src/fingerprint.ts`; Test `packages/core/src/fingerprint.test.ts`

**Interfaces:**
- Consumes: `Finding["location"]` (Task 1).
- Produces: `normalizeLocation(loc: Finding["location"]): string` dan `fingerprint(ruleId: string, loc: Finding["location"], maskedEvidence?: string): string`.

- [x] **Step 1: Tes gagal:**
  - `https://App.Example.com/a/?x=1#y` dan `https://app.example.com/a` → normalisasinya sama, yaitu `https://app.example.com/a`;
  - `{file:"src\\a.ts", line: 3}` dan `{file:"./src/a.ts", line: 99}` → sama (`src/a.ts`);
  - `dbObject: "public.Profiles"` dipertahankan apa adanya, karena nama tabel Postgres yang diberi tanda kutip peka huruf besar-kecil;
  - `component: "lodash@4.17.20"` dipertahankan;
  - `fingerprint` menghasilkan 64 karakter hex;
  - ruleId yang berbeda menghasilkan fingerprint berbeda;
  - nilai evidence `undefined` sama dengan `""`.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi. Urutan kunci normalisasi tetap: `url`, `file`, `dbObject`, `component`, digabung dengan `"|"`. `line` dan `column` diabaikan. Evidence dinormalisasi dengan `trim` dan spasi beruntun diganti satu spasi.
- [x] **Step 4:** tes lulus.
- [x] **Step 5: Commit** `feat(core): fingerprint stabil`.
