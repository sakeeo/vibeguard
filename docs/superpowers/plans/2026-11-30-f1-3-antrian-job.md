# Rencana 1.3 — Antrian Job

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** web bisa memasukkan job scan ke antrian, dan worker mengambilnya dengan retry terbatas, timeout per job, dan dead-letter.

**Architecture:** pg-boss di atas Postgres yang sama (ADR-0002, memakai `SKIP LOCKED`). Antrian dibungkus modul kecil `packages/queue` supaya web dan worker tidak bergantung langsung pada API pg-boss. Payload job hanya berisi ID, bukan data target.

**Tech Stack:** pg-boss (versi terbaru yang mendukung opsi `deadLetter`; cek dokumentasinya dengan context7 sebelum mulai), Vitest.

**Spec:** [ADR-0002](../../adr/0002-antrian-postgres.md); BACKLOG E1-5; SAD §5.1

## Hasil eksekusi (1 Desember 2026)
Selesai dan terverifikasi (`pnpm ci:local` lulus).
- Memakai pg-boss 12.40 dengan opsi `deadLetter`. API-nya sudah dicek ke dokumentasi resmi.
- Tes "job menggantung" memakai `concurrency: 2`, karena dengan satu slot, worker yang menggantung memang tidak bisa mengambil percobaan ulang. Di produksi, kasus ini terjadi saat proses worker mati, lalu worker lain mengambil alih.
- Skema `pgboss` dibuat oleh koneksi yang menjalankan `createQueue`. Di produksi, migrasi pg-boss sebaiknya dijalankan oleh role pemilik, lalu `app_role` diberi hak ke skema `pgboss`. Ini **belum** dikerjakan dan masuk Fase 2 (pipeline worker).
- Mengubah `scans.status='failed'` dari dead-letter dikerjakan di worker (Fase 2.5), memakai hook `onDeadLetter` yang sudah tersedia.

## Global Constraints
- Nama antrian: `scan.passive` dan dead-letter `scan.passive.dlq`.
- `retryLimit = 3` (total 4 percobaan, termasuk percobaan pertama), `retryBackoff = true`, `expireInSeconds = 120` (batas atas scan pasif. Targetnya p90 60 detik, NFR-10).
- Payload `{ scanId: string }` dan tidak boleh berisi apa pun selain itu. Detail scan dibaca dari tabel `scans`.
- Skema pg-boss: `pgboss`, dimiliki oleh `app_role`.

## Review Focus
1. Worker mati di tengah job: job kedaluwarsa setelah 120 detik lalu dicoba ulang, bukan hilang. Diuji di Task 2.
2. Job yang terus gagal masuk `scan.passive.dlq`, dan baris `scans` di-update menjadi `status='failed'`. Diuji di Task 2.
3. Dua worker berjalan bersamaan tidak memproses job yang sama. Diuji di Task 2.
4. Payload dengan field tambahan (misalnya `url`) ditolak saat `enqueue`, supaya data target tidak masuk antrian. Diuji di Task 1.
5. Postgres belum siap saat worker start: worker mencoba ulang koneksi dengan backoff, lalu keluar dengan pesan yang jelas setelah 30 detik. Diuji di Task 1.

---

### Task 1: Modul antrian

**Files:** Create `packages/queue/{package.json,src/index.ts}`; Test `packages/queue/src/index.test.ts`

**Interfaces:**
- Consumes: `withTestDb` (rencana 1.2).
- Produces:
  - `createQueue(databaseUrl: string): Promise<Queue>`;
  - `Queue.enqueueScan(p: { scanId: string }): Promise<string>`, yang menolak field lain dengan `TypeError`;
  - `Queue.workScans(handler: (p: { scanId: string }) => Promise<void>, opts?: { concurrency?: number }): Promise<void>`;
  - `Queue.stop(): Promise<void>`.

- [x] **Step 1: Tes gagal:**
  - `enqueueScan({scanId:"scn_x"})` → handler menerima `{scanId:"scn_x"}`;
  - `enqueueScan({scanId:"scn_x", url:"https://a"})` → melempar `TypeError`;
  - DB yang tidak bisa dijangkau → `createQueue` gagal dalam waktu ≤ 31 detik dengan pesan yang memuat `Postgres tidak bisa dijangkau`.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi di atas pg-boss dengan konstanta dari Global Constraints.
- [x] **Step 4:** tes lulus.
- [x] **Step 5: Commit** `feat(queue): enqueue/work scan via pg-boss`.

### Task 2: Retry, timeout, dead-letter, eksklusivitas

**Files:** Modify `packages/queue/src/index.ts`; Test `packages/queue/src/reliability.test.ts`

**Interfaces:**
- Produces: `Queue.onDeadLetter(handler: (p: { scanId: string }) => Promise<void>)`. Worker memakainya untuk mengisi `scans.status='failed'`.

- [x] **Step 1: Tes gagal** (dengan `expireInSeconds` dan backoff diperkecil lewat opsi khusus tes):
  - handler yang selalu melempar error dipanggil tepat 4×, lalu `onDeadLetter` dipanggil 1×;
  - handler yang menggantung (tidak pernah selesai) → job dicoba ulang setelah kedaluwarsa;
  - 2 instance `workScans` dengan 20 job → setiap `scanId` diproses tepat 1×.
- [x] **Step 2:** jalankan tes, hasilnya FAIL.
- [x] **Step 3:** implementasi.
- [x] **Step 4:** tes lulus 3× berturut-turut (cek flakiness).
- [x] **Step 5: Commit** `feat(queue): retry, timeout, DLQ`.
