import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { launchBrowser, type BrowserHandle } from "@vibeguard/collector";
import { openDb, type Db } from "@vibeguard/db";
import { createSafeFetcher, type SafeFetcher } from "@vibeguard/net";
import { createQueue, type Queue } from "@vibeguard/queue";
import { createVulnEnricher, loadRetireRepository, webRules, type WebRule } from "@vibeguard/rules";
import { loadLocalKey, type LocalKey } from "@vibeguard/supabase";
import { startWorker, type WebRule as WorkerRule } from "@vibeguard/worker";

export interface AppContext {
  dataDir: string;
  dbFile: string;
  db: Db;
  queue: Queue;
  fetcher: SafeFetcher;
  rules: WebRule[];
  secretKey: LocalKey;
  /** Status sandbox Chromium setelah worker menyala (T02). */
  browserSandboxed?: boolean;
}

export function dataDir(): string {
  return process.env["VIBEGUARD_DATA_DIR"] || join(homedir(), ".vibeguard");
}

const KEY = Symbol.for("vibeguard.context");
type G = typeof globalThis & { [KEY]?: AppContext };

/** Konteks server tunggal (satu proses lokal): database, antrian, fetcher, aturan. */
export function getContext(): AppContext {
  const g = globalThis as G;
  if (g[KEY]) return g[KEY];
  const dir = dataDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const dbFile = join(dir, "vibeguard.db");
  const db = openDb(dbFile);
  const ctx: AppContext = { dataDir: dir, dbFile, db, queue: createQueue(db), fetcher: createSafeFetcher(), rules: webRules(), secretKey: loadLocalKey(dir) };
  g[KEY] = ctx;
  return ctx;
}

let browserPromise: Promise<BrowserHandle> | undefined;

/** Nyalakan worker in-process (dipanggil sekali dari instrumentation). */
export async function startBackground(): Promise<void> {
  const ctx = getContext();
  browserPromise ??= launchBrowser();
  const browser = await browserPromise;
  ctx.browserSandboxed = browser.sandboxed;
  if (!browser.sandboxed) {
    console.warn("⚠️  Sandbox Chromium tidak tersedia di sistem ini; halaman target dibuka tanpa sandbox. Lihat README (Keamanan: sandbox Chromium).");
  }
  // Repositori retire.js (library bercelah) dimuat di latar; gagal → aturan lain tetap jalan.
  loadRetireRepository({ cacheDir: join(ctx.dataDir, "cache") })
    .then((retire) => {
      ctx.rules = webRules({ retire, enricher: createVulnEnricher({ cacheDir: join(ctx.dataDir, "cache") }) });
    })
    .catch(() => undefined);
  startWorker({
    db: ctx.db,
    queue: ctx.queue,
    browser,
    fetcher: ctx.fetcher,
    secretKey: ctx.secretKey,
    get rules(): WorkerRule[] {
      return ctx.rules;
    },
  });
}
