import { describe, expect, it } from "vitest";
import { dbmate, withTestDb } from "./db.js";

describe("migrasi: tooling + role", () => {
  it("membuat app_role dan ekstensi citext", async () => {
    await withTestDb(async ({ owner }) => {
      const roles = await owner`select 1 from pg_roles where rolname = 'app_role' and not rolcanlogin`;
      expect(roles.length).toBe(1);
      const ext = await owner`select 1 from pg_extension where extname = 'citext'`;
      expect(ext.length).toBe(1);
    });
  });

  it("menjalankan up dua kali tidak mengubah apa pun", async () => {
    await withTestDb(async ({ name, owner }) => {
      const before = await owner`select version from schema_migrations order by version`;
      dbmate(name, "up");
      const after = await owner`select version from schema_migrations order by version`;
      expect(after).toEqual(before);
    });
  });
});
