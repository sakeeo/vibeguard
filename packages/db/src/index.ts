import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

export type Db = Database.Database;

const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations/", import.meta.url));

export interface Migration {
  version: string;
  sql: string;
}

/** Migrasi forward-only `NNNN_nama.sql`, urut berdasarkan nama file. */
export function listMigrations(dir = MIGRATIONS_DIR): Migration[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort()
    .map((f) => ({ version: f.replace(/\.sql$/, ""), sql: readFileSync(`${dir}${f}`, "utf8") }));
}

/** Terapkan migrasi yang belum ada; tiap migrasi dalam satu transaksi. */
export function migrate(db: Db, migrations = listMigrations()): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
  const done = new Set(
    (db.prepare("select version from schema_migrations").all() as { version: string }[]).map((r) => r.version),
  );
  const applied: string[] = [];
  for (const m of migrations) {
    if (done.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare("insert into schema_migrations (version) values (?)").run(m.version);
    })();
    applied.push(m.version);
  }
  return applied;
}

/**
 * Buka database lokal (file atau ":memory:"), aktifkan foreign key + WAL, lalu migrasi.
 * Cadangan = salin file database; migrasi tidak punya `down`.
 */
export function openDb(path: string): Db {
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  if (path !== ":memory:") db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  return db;
}

/** Hapus scan yang melewati masa simpan (default 90 hari); findings & tool runs ikut terhapus. */
export function purgeExpired(db: Db, now = new Date()): { scans: number } {
  const res = db.prepare("delete from scans where expires_at < ?").run(now.toISOString());
  return { scans: res.changes };
}
