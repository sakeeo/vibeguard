import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dbmate, withTestDb, type Sql } from "./db.js";

const SEED = fileURLToPath(new URL("../seed/rules.sql", import.meta.url));

/** Snapshot struktur skema public (kolom, constraint, index, hak akses) tanpa pg_dump. */
async function snapshot(sql: Sql) {
  const columns = await sql`select table_name, column_name, data_type, is_nullable, column_default
    from information_schema.columns where table_schema = 'public' and table_name <> 'schema_migrations'
    order by table_name, ordinal_position`;
  const constraints = await sql`select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def
    from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`;
  const indexes = await sql`select tablename, indexname, indexdef from pg_indexes
    where schemaname = 'public' and tablename <> 'schema_migrations' order by 1, 2`;
  const grants = await sql`select table_name, privilege_type from information_schema.role_table_grants
    where grantee = 'app_role' order by 1, 2`;
  return JSON.parse(JSON.stringify({ columns, constraints, indexes, grants }));
}

describe("rollback + seed", () => {
  it("down sampai habis lalu up lagi menghasilkan skema identik", async () => {
    await withTestDb(async ({ owner, name }) => {
      const before = await snapshot(owner);
      expect(before.columns.length).toBeGreaterThan(50);
      const versions = await owner`select count(*)::int as n from schema_migrations`;
      for (let i = 0; i < (versions[0]?.["n"] as number); i++) dbmate(name, "rollback");
      const tables = await owner`select count(*)::int as n from information_schema.tables
        where table_schema = 'public' and table_name <> 'schema_migrations'`;
      expect(tables[0]?.["n"]).toBe(0);
      dbmate(name, "up");
      expect(await snapshot(owner)).toEqual(before);
    });
  });

  it("seed memuat 23 aturan dan idempoten", async () => {
    await withTestDb(async ({ owner }) => {
      const sql = readFileSync(SEED, "utf8");
      await owner.unsafe(sql);
      await owner.unsafe(sql);
      const [row] = await owner`select count(*)::int as n from rules`;
      expect(row?.["n"]).toBe(23);
      const [supa] = await owner`select severity, owasp from rules where id = 'VG-SUPA-001'`;
      expect(supa).toEqual({ severity: "critical", owasp: ["A01:2025"] });
    });
  });
});
