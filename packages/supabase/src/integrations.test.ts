import { randomBytes } from "node:crypto";
import { openDb } from "@vibeguard/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addIntegration, describeConnection, listIntegrations, revokeIntegration, useIntegration } from "./integrations.js";
import { startTestPostgres, type TestPg } from "./test-db.js";

let pg: TestPg;
beforeAll(async () => {
  pg = await startTestPostgres();
});
afterAll(() => pg?.stop());
const key = { id: "env" as const, key: randomBytes(32) };

describe("integrasi Supabase lokal", () => {
  it("describeConnection tidak memuat password", () => {
    expect(describeConnection("postgresql://reader:p%40ss@db.abc.supabase.co:5432/postgres")).toBe("reader@db.abc.supabase.co:5432/postgres");
    expect(() => describeConnection("mysql://x")).toThrow(/postgresql/);
  });

  it("tambah → terenkripsi di DB; pakai → tercatat di audit; cabut → ciphertext hilang", async () => {
    const db = openDb(":memory:");
    const { id, warning } = await addIntegration(db, key, pg.readerUrl);
    expect(warning).toBeUndefined();
    const raw = JSON.stringify(db.prepare("select * from integrations").all());
    expect(raw).not.toContain("reader-pass");
    expect(useIntegration(db, key, id, "scan").connectionString).toBe(pg.readerUrl);
    expect((db.prepare("select action from audit_log order by id").all() as { action: string }[]).map((r) => r.action)).toEqual(["integration.create", "integration.token_used"]);
    revokeIntegration(db, id);
    expect(() => useIntegration(db, key, id, "scan")).toThrow(/dicabut/);
    expect(db.prepare("select length(secret_ct) n from integrations").get()).toEqual({ n: 0 });
    expect(listIntegrations(db)[0]?.revoked_at).not.toBeNull();
  });

  it("role superuser diberi peringatan; kredensial salah ditolak tanpa disimpan", async () => {
    const db = openDb(":memory:");
    expect((await addIntegration(db, key, pg.adminUrl)).warning).toMatch(/superuser/);
    await expect(addIntegration(db, key, pg.readerUrl.replace("reader-pass", "salah"))).rejects.toThrow(/Gagal terhubung/);
    expect(listIntegrations(db)).toHaveLength(1);
  });
});
