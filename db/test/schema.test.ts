import { describe, expect, it } from "vitest";
import { withTestDb, type Sql } from "./db.js";

async function seedScan(sql: Sql, id = "scn_00000000000000000001") {
  await sql`insert into rules (id, version, severity, owasp, cwe) values ('VG-HDR-001','1.0','low','{A02:2025}','{CWE-693}') on conflict do nothing`;
  await sql`insert into scans (id, target_type, target_value, source, status, rules_version)
            values (${id}, 'url', 'https://a.com', 'web', 'completed', '1.0')`;
  return id;
}

describe("skema inti (DATA_MODEL §3)", () => {
  it("email unik tanpa memedulikan huruf besar (citext)", async () => {
    await withTestDb(async ({ app }) => {
      await app`insert into users (id, email) values ('usr_00000000000000000001', 'A@x.com')`;
      await expect(app`insert into users (id, email) values ('usr_00000000000000000002', 'a@x.com')`).rejects.toThrow(
        /unique/,
      );
    });
  });

  it("menghapus scan ikut menghapus findings, tool_runs, guest_scans", async () => {
    await withTestDb(async ({ app }) => {
      const id = await seedScan(app);
      await app`insert into findings (id, scan_id, rule_id, fingerprint, severity, confidence, location)
                values ('fnd_00000000000000000001', ${id}, 'VG-HDR-001', ${"a".repeat(64)}, 'low', 'firm', '{}')`;
      await app`insert into scan_tool_runs (scan_id, tool, version, status) values (${id}, 'nuclei', '3', 'ok')`;
      await app`insert into guest_scans (scan_id, guest_token_hash) values (${id}, '\\x00')`;
      await app`delete from scans where id = ${id}`;
      const [counts] = await app`select
        (select count(*) from findings)::int as f, (select count(*) from scan_tool_runs)::int as t,
        (select count(*) from guest_scans)::int as g`;
      expect(counts).toEqual({ f: 0, t: 0, g: 0 });
    });
  });

  it("audit_log append-only untuk app_role", async () => {
    await withTestDb(async ({ app }) => {
      await app`insert into audit_log (actor_type, action) values ('system', 'scan.create')`;
      expect((await app`select count(*)::int as n from audit_log`)[0]?.["n"]).toBe(1);
      await expect(app`update audit_log set action = 'x'`).rejects.toThrow(/permission denied/);
      await expect(app`delete from audit_log`).rejects.toThrow(/permission denied/);
      await expect(app`truncate audit_log`).rejects.toThrow(/permission denied/);
    });
  });

  it("status & confidence temuan dibatasi enum kontrak", async () => {
    await withTestDb(async ({ app }) => {
      const id = await seedScan(app);
      const insert = (status: string, confidence: string, n: string) => app`
        insert into findings (id, scan_id, rule_id, fingerprint, severity, confidence, location, status)
        values (${"fnd_0000000000000000000" + n}, ${id}, 'VG-HDR-001', ${n.repeat(64)}, 'low', ${confidence}, '{}', ${status})`;
      await expect(insert("bogus", "firm", "1")).rejects.toThrow(/check/);
      await expect(insert("open", "maybe", "2")).rejects.toThrow(/check/);
      await expect(insert("fixed", "tentative", "3")).resolves.toBeDefined();
    });
  });

  it("scans.expires_at default = created_at + 90 hari", async () => {
    await withTestDb(async ({ app }) => {
      const id = await seedScan(app);
      const [row] = await app`select extract(epoch from (expires_at - created_at))::int as s from scans where id = ${id}`;
      expect(row?.["s"]).toBe(90 * 24 * 3600);
    });
  });

  it("app_role tidak bisa mengubah skema", async () => {
    await withTestDb(async ({ app }) => {
      await expect(app`create table hack (id int)`).rejects.toThrow(/permission denied/);
      await expect(app`drop table users`).rejects.toThrow(/must be owner|permission denied/);
    });
  });
});
