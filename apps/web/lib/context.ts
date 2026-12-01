import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { launchBrowserDeferred, type BrowserHandle } from "@vibeguard/collector";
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
  /** Handle browser bersama (status "missing" berubah setelah install-browser). */
  browser?: { missing: boolean; sandboxed: boolean };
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
  const secretKey = loadLocalKey(dir, process.env, {
    audit: (action, scope) => {
      try {
        db.prepare("insert into audit_log (action, scope) values (?, ?)").run(action, JSON.stringify(scope));
      } catch {
        // audit_log yang gagal tidak boleh membuat dashboard gagal menyala
      }
    },
  });
  if (secretKey.warning) console.warn(`⚠️  ${secretKey.warning}`);
  const ctx: AppContext = { dataDir: dir, dbFile, db, queue: createQueue(db), fetcher: createSafeFetcher(), rules: webRules(), secretKey };
  g[KEY] = ctx;
  return ctx;
}

let browserPromise: Promise<BrowserHandle & { missing: boolean }> | undefined;

/** Nyalakan worker in-process (dipanggil sekali dari instrumentation). */
export async function startBackground(): Promise<void> {
  const ctx = getContext();
  browserPromise ??= launchBrowserDeferred();
  const browser = await browserPromise;
  ctx.browser = browser;
  if (browser.missing) {
    console.warn("⚠️  Chromium belum terpasang: scan URL belum bisa dijalankan. Jalankan sekali: npx @muhammadlim/vibeguard install-browser");
  } else if (!browser.sandboxed) {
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
