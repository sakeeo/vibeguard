import { chmodSync, closeSync, existsSync, openSync } from "node:fs";
import Database from "better-sqlite3";
import { MIGRATIONS } from "./migrations.gen.js";

export type Db = Database.Database;

export interface Migration {
  version: string;
  sql: string;
}

/** Migrasi forward-only `NNNN_nama.sql` (di-embed oleh gen:migrations), urut berdasarkan versi. */
export function listMigrations(): Migration[] {
  return [...MIGRATIONS].sort((a, b) => a.version.localeCompare(b.version));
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
  const onDisk = path !== ":memory:";
  // T31: laporan berisi peta celah → file database hanya bisa dibaca pemiliknya (0600).
  if (onDisk && !existsSync(path)) closeSync(openSync(path, "a", 0o600));
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  if (onDisk) db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  if (onDisk) {
    for (const f of [path, `${path}-wal`, `${path}-shm`]) {
      if (existsSync(f)) chmodSync(f, 0o600);
    }
  }
  return db;
}

/** Hapus scan yang melewati masa simpan (default 90 hari); findings & tool runs ikut terhapus. */
export function purgeExpired(db: Db, now = new Date()): { scans: number } {
  const res = db.prepare("delete from scans where expires_at < ?").run(now.toISOString());
  return { scans: res.changes };
}
