import { randomUUID } from "node:crypto";
import type { Db } from "@vibeguard/db";

/**
 * Antrian job lokal di atas SQLite (alat satu pengguna; pengganti pg-boss).
 * Klaim job memakai transaksi IMMEDIATE sehingga aman untuk beberapa proses pada file yang sama.
 */
export const SCAN_QUEUE = "scan.passive";
export const QUEUE_DEFAULTS = {
  maxAttempts: 4, // retryLimit 3 + percobaan pertama
  jobTimeoutMs: 120_000, // batas atas scan pasif (target p90 60 detik, NFR-10)
  retryDelayMs: 2_000, // dasar backoff eksponensial
  pollIntervalMs: 500,
} as const;

export interface ScanJob {
  scanId: string;
}

export interface QueueOptions {
  maxAttempts?: number;
  jobTimeoutMs?: number;
  retryDelayMs?: number;
  pollIntervalMs?: number;
}

export type ScanHandler = (payload: ScanJob, signal: AbortSignal) => Promise<void>;

export interface Queue {
  enqueueScan(payload: ScanJob): Promise<string>;
  workScans(handler: ScanHandler, opts?: { concurrency?: number }): void;
  onDeadLetter(handler: (payload: ScanJob) => Promise<void>): void;
  stop(): Promise<void>;
}

interface JobRow {
  id: string;
  payload: string;
  attempts: number;
  max_attempts: number;
}

/** Payload hanya boleh { scanId } — data target tidak boleh masuk antrian. */
function assertScanJob(p: unknown): asserts p is ScanJob {
  if (typeof p !== "object" || p === null) throw new TypeError("payload harus objek { scanId }");
  const keys = Object.keys(p);
  const scanId = (p as Record<string, unknown>)["scanId"];
  if (keys.length !== 1 || keys[0] !== "scanId" || typeof scanId !== "string" || scanId === "") {
    throw new TypeError(`payload antrian hanya boleh { scanId: string }, diterima kunci: ${keys.join(", ")}`);
  }
}

const iso = (ms: number) => new Date(ms).toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createQueue(db: Db, opts: QueueOptions = {}): Queue {
  const cfg = { ...QUEUE_DEFAULTS, ...opts };
  let running = true;
  let deadHandler: ((p: ScanJob) => Promise<void>) | undefined;
  const loops: Promise<void>[] = [];

  const claim = db.transaction((): JobRow | undefined => {
    const now = Date.now();
    const row = db
      .prepare(
        `select id, payload, attempts, max_attempts from jobs
         where queue = ? and ((status = 'queued' and run_after <= ?) or (status = 'active' and locked_until < ?))
         order by run_after, created_at limit 1`,
      )
      .get(SCAN_QUEUE, iso(now), iso(now)) as JobRow | undefined;
    if (!row) return undefined;
    db.prepare(
      `update jobs set status = 'active', attempts = attempts + 1, locked_until = ?, updated_at = ? where id = ?`,
    ).run(iso(now + cfg.jobTimeoutMs), iso(now), row.id);
    return { ...row, attempts: row.attempts + 1 };
  });

  async function settleFailure(job: JobRow, payload: ScanJob, err: unknown): Promise<void> {
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    if (job.attempts >= job.max_attempts) {
      db.prepare(`update jobs set status = 'dead', locked_until = null, last_error = ?, updated_at = ? where id = ?`).run(
        message,
        iso(Date.now()),
        job.id,
      );
      await deadHandler?.(payload).catch(() => undefined);
      return;
    }
    const delay = cfg.retryDelayMs * 2 ** (job.attempts - 1);
    db.prepare(
      `update jobs set status = 'queued', locked_until = null, run_after = ?, last_error = ?, updated_at = ? where id = ?`,
    ).run(iso(Date.now() + delay), message, iso(Date.now()), job.id);
  }

  async function runOne(job: JobRow, handler: ScanHandler): Promise<void> {
    const payload = JSON.parse(job.payload) as unknown;
    assertScanJob(payload);
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_r, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`timeout setelah ${cfg.jobTimeoutMs} ms`));
      }, cfg.jobTimeoutMs);
    });
    try {
      await Promise.race([handler(payload, controller.signal), timeout]);
      db.prepare(`update jobs set status = 'completed', locked_until = null, updated_at = ? where id = ?`).run(
        iso(Date.now()),
        job.id,
      );
    } catch (err) {
      await settleFailure(job, payload, err);
    } finally {
      clearTimeout(timer);
    }
  }

  async function loop(handler: ScanHandler): Promise<void> {
    while (running) {
      let job: JobRow | undefined;
      try {
        job = claim.immediate();
      } catch {
        job = undefined; // SQLITE_BUSY dsb.: coba lagi di putaran berikut
      }
      if (job) await runOne(job, handler);
      else await sleep(cfg.pollIntervalMs);
    }
  }

  return {
    async enqueueScan(payload) {
      assertScanJob(payload);
      const id = `job_${randomUUID()}`;
      db.prepare(`insert into jobs (id, queue, payload, status, max_attempts) values (?, ?, ?, 'queued', ?)`).run(
        id,
        SCAN_QUEUE,
        JSON.stringify({ scanId: payload.scanId }),
        cfg.maxAttempts,
      );
      return id;
    },
    workScans(handler, workOpts = {}) {
      for (let i = 0; i < (workOpts.concurrency ?? 1); i++) loops.push(loop(handler));
    },
    onDeadLetter(handler) {
      deadHandler = handler;
    },
    async stop() {
      running = false;
      await Promise.all(loops);
    },
  };
}
