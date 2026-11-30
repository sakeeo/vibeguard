import { PgBoss } from "pg-boss";

/** Konstanta antrian (ADR-0002, rencana 1.3). */
export const SCAN_QUEUE = "scan.passive";
export const SCAN_DLQ = "scan.passive.dlq";
export const QUEUE_DEFAULTS = {
  retryLimit: 3, // total 4 percobaan
  retryBackoff: true,
  expireInSeconds: 120, // batas atas scan pasif (target p90 60 detik, NFR-10)
} as const;

export interface ScanJob {
  scanId: string;
}

export interface QueueOptions {
  /** Batas waktu mencoba koneksi Postgres saat start. Default 30 detik. */
  connectTimeoutMs?: number;
  /** Interval & batas waktu diperkecil supaya tes retry/kedaluwarsa cepat. Jangan dipakai di produksi. */
  testMode?: boolean;
}

export interface Queue {
  enqueueScan(payload: ScanJob): Promise<string>;
  workScans(handler: (payload: ScanJob) => Promise<void>, opts?: { concurrency?: number }): Promise<void>;
  onDeadLetter(handler: (payload: ScanJob) => Promise<void>): Promise<void>;
  stop(opts?: { graceful?: boolean }): Promise<void>;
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

async function startWithRetry(boss: PgBoss, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let delay = 250;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      await boss.start();
      return;
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, Math.min(delay, Math.max(0, deadline - Date.now()))));
      delay = Math.min(delay * 2, 4_000);
    }
  }
  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`Postgres tidak bisa dijangkau setelah ${Math.round(timeoutMs / 1000)} detik: ${reason}`);
}

export async function createQueue(databaseUrl: string, opts: QueueOptions = {}): Promise<Queue> {
  const test = opts.testMode === true;
  const boss = new PgBoss({
    connectionString: databaseUrl,
    schema: "pgboss",
    ...(test ? { superviseIntervalSeconds: 1, monitorIntervalSeconds: 1, maintenanceIntervalSeconds: 1 } : {}),
  });
  boss.on("error", () => {
    // Error pemeliharaan latar ditangani lewat retry pg-boss; jangan crash proses.
  });

  await startWithRetry(boss, opts.connectTimeoutMs ?? 30_000);

  const queueOptions = test
    ? { retryLimit: QUEUE_DEFAULTS.retryLimit, retryBackoff: false, retryDelay: 0, expireInSeconds: 2 }
    : { ...QUEUE_DEFAULTS };
  await boss.createQueue(SCAN_DLQ);
  await boss.createQueue(SCAN_QUEUE, { ...queueOptions, deadLetter: SCAN_DLQ });

  const polling = test ? { pollingIntervalSeconds: 0.5 } : {};

  return {
    async enqueueScan(payload) {
      assertScanJob(payload);
      const id = await boss.send(SCAN_QUEUE, { scanId: payload.scanId });
      if (!id) throw new Error("gagal memasukkan job ke antrian");
      return id;
    },
    async workScans(handler, workOpts = {}) {
      const concurrency = workOpts.concurrency ?? 1;
      for (let i = 0; i < concurrency; i++) {
        await boss.work<ScanJob>(SCAN_QUEUE, { batchSize: 1, ...polling }, async ([job]) => {
          if (!job) return;
          assertScanJob(job.data);
          await handler(job.data);
        });
      }
    },
    async onDeadLetter(handler) {
      await boss.work<ScanJob>(SCAN_DLQ, { batchSize: 1, ...polling }, async ([job]) => {
        if (!job) return;
        await handler({ scanId: job.data.scanId });
      });
    },
    async stop(stopOpts = {}) {
      await boss.stop({ graceful: stopOpts.graceful ?? true, timeout: test ? 2_000 : 30_000 });
    },
  };
}
