import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listMigrations, openDb, purgeExpired, type Db } from "./index.js";

const dirs: string[] = [];
const tmpFile = () => {
  const d = mkdtempSync(join(tmpdir(), "vg-db-"));
  dirs.push(d);
  return join(d, "vibeguard.db");
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function seedScan(db: Db, id = "scn_00000000000000000001", expiresAt?: string) {
  db.prepare(
    `insert into scans (id, target_type, target_value, status, rules_version${expiresAt ? ", expires_at" : ""})
     values (?, 'url', 'https://a.com', 'completed', '1.0'${expiresAt ? ", ?" : ""})`,
  ).run(...(expiresAt ? [id, expiresAt] : [id]));
  return id;
}

function addFinding(db: Db, scanId: string, n: string, extra: Record<string, string> = {}) {
  const row = { status: "open", confidence: "firm", severity: "low", ...extra };
  db.prepare(
    `insert into findings (id, scan_id, rule_id, fingerprint, severity, confidence, location, status)
     values (?, ?, 'VG-HDR-001', ?, ?, ?, '{}', ?)`,
  ).run(`fnd_${n.padStart(20, "0")}`, scanId, n.repeat(64).slice(0, 64), row.severity, row.confidence, row.status);
}

describe("openDb + migrasi", () => {
  it("menerapkan semua migrasi, idempoten saat dibuka ulang", () => {
    const file = tmpFile();
    const db1 = openDb(file);
    const v1 = db1.prepare("select version from schema_migrations order by version").all();
    db1.close();
    const db2 = openDb(file);
    const v2 = db2.prepare("select version from schema_migrations order by version").all();
    expect(v2).toEqual(v1);
    expect(v1.length).toBe(listMigrations().length);
    db2.close();
  });

  it("foreign key aktif dan WAL untuk database file", () => {
    const db = openDb(tmpFile());
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
    db.close();
  });

  it("file database, WAL, dan SHM berizin 0600 (T31) walau umask longgar", () => {
    const old = process.umask(0o022);
    try {
      const file = tmpFile();
      const db = openDb(file);
      db.prepare("insert into audit_log (action) values ('uji')").run();
      for (const f of [file, `${file}-wal`, `${file}-shm`]) {
        expect((statSync(f).mode & 0o777).toString(8), f).toBe("600");
      }
      db.close();
    } finally {
      process.umask(old);
    }
  });

  it("katalog aturan terisi 23 aturan (Rule Catalog §1)", () => {
    const db = openDb(":memory:");
    expect(db.prepare("select count(*) n from rules").get()).toEqual({ n: 23 });
    const supa = db.prepare("select severity, owasp from rules where id = 'VG-SUPA-001'").get() as {
      severity: string;
      owasp: string;
    };
    expect(supa.severity).toBe("critical");
    expect(JSON.parse(supa.owasp)).toEqual(["A01:2025"]);
  });

  it("tidak ada tabel akun/tagihan (alat pribadi)", () => {
    const db = openDb(":memory:");
    const tables = (db.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]).map(
      (t) => t.name,
    );
    for (const gone of ["users", "sessions", "subscriptions", "payments", "guest_scans", "api_tokens"]) {
      expect(tables).not.toContain(gone);
    }
  });
});

describe("skema", () => {
  it("menghapus scan ikut menghapus findings dan tool runs", () => {
    const db = openDb(":memory:");
    const id = seedScan(db);
    addFinding(db, id, "1");
    db.prepare("insert into scan_tool_runs (scan_id, tool, version, status) values (?, 'nuclei', '3', 'ok')").run(id);
    db.prepare("delete from scans where id = ?").run(id);
    expect(db.prepare("select (select count(*) from findings) f, (select count(*) from scan_tool_runs) t").get()).toEqual({
      f: 0,
      t: 0,
    });
  });

  it("status/confidence/severity dibatasi enum kontrak", () => {
    const db = openDb(":memory:");
    const id = seedScan(db);
    expect(() => addFinding(db, id, "1", { status: "bogus" })).toThrow(/CHECK/);
    expect(() => addFinding(db, id, "2", { confidence: "maybe" })).toThrow(/CHECK/);
    expect(() => addFinding(db, id, "3", { severity: "urgent" })).toThrow(/CHECK/);
    expect(() => addFinding(db, id, "4", { status: "fixed", confidence: "tentative" })).not.toThrow();
  });

  it("audit_log append-only: update/delete ditolak", () => {
    const db = openDb(":memory:");
    db.prepare("insert into audit_log (action, target) values ('scan.create', 'https://a.com')").run();
    expect(() => db.prepare("update audit_log set action = 'x'").run()).toThrow(/append-only/);
    expect(() => db.prepare("delete from audit_log").run()).toThrow(/append-only/);
  });

  it("scans.expires_at default = created_at + 90 hari", () => {
    const db = openDb(":memory:");
    const id = seedScan(db);
    const row = db
      .prepare("select (julianday(expires_at) - julianday(created_at)) d from scans where id = ?")
      .get(id) as { d: number };
    expect(Math.round(row.d)).toBe(90);
  });
});

describe("purgeExpired (retensi 90 hari, NFR-05)", () => {
  it("hanya menghapus scan yang sudah kedaluwarsa", () => {
    const db = openDb(":memory:");
    seedScan(db, "scn_00000000000000000001", "2020-01-01T00:00:00.000Z");
    seedScan(db, "scn_00000000000000000002");
    addFinding(db, "scn_00000000000000000001", "1");
    expect(purgeExpired(db, new Date("2026-12-01T00:00:00Z"))).toEqual({ scans: 1 });
    expect(db.prepare("select id from scans").all()).toEqual([{ id: "scn_00000000000000000002" }]);
    expect(db.prepare("select count(*) n from findings").get()).toEqual({ n: 0 });
  });
});

describe("migrations.gen.ts", () => {
  it("sinkron dengan file SQL di migrations/ (jalankan gen:migrations bila gagal)", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const dir = new URL("../migrations/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    expect(listMigrations().map((m) => m.version)).toEqual(files.map((f) => f.replace(/\.sql$/, "")));
    for (const m of listMigrations()) expect(m.sql).toBe(readFileSync(new URL(`${m.version}.sql`, dir), "utf8"));
  });
});
