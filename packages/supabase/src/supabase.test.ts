import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectMetadata, type DbMetadata } from "./metadata.js";
import { supabaseMetadataRules } from "./rules.js";
import { startTestPostgres, type TestPg } from "./test-db.js";

let pg: TestPg;
let meta: DbMetadata;
const queries: string[] = [];

beforeAll(async () => {
  pg = await startTestPostgres();
  meta = await collectMetadata(pg.readerUrl, { onQuery: (q) => queries.push(q) });
});
afterAll(() => pg?.stop());

const byRule = (id: string) => supabaseMetadataRules(meta).filter((f) => f.ruleId === id);

describe("collectMetadata (role pembaca tanpa hak tabel)", () => {
  it("hanya skema yang diekspos API (default public); skema privat diabaikan", () => {
    expect(meta.tables.map((t) => `${t.schema}.${t.name}`).sort()).toEqual([
      "public.internal_jobs", "public.notes", "public.orders", "public.posts", "public.profiles",
    ]);
  });

  it("membaca status RLS, grant, policy, dan bucket", () => {
    const profiles = meta.tables.find((t) => t.name === "profiles");
    expect(profiles?.rls).toBe(false);
    expect(profiles?.grants).toEqual(expect.arrayContaining([{ grantee: "anon", privilege: "SELECT" }]));
    expect(meta.policies.find((p) => p.name === "semua boleh baca")).toMatchObject({ table: "posts", cmd: "SELECT", roles: ["anon"], qual: "true" });
    expect(meta.buckets.map((b) => b.id).sort()).toEqual(["avatars", "invoices", "ktp-private"]);
  });

  it("tidak pernah membaca isi tabel pengguna; sesi read-only", () => {
    expect(queries.length).toBeGreaterThan(0);
    for (const q of queries) {
      expect(q).not.toMatch(/\bfrom\s+(public|private)\./i);
      expect(q).not.toMatch(/\b(insert|update|delete|truncate|create|alter|drop|grant)\b/i);
    }
  });

  it("role dengan hak super terdeteksi (disarankan role pembaca)", async () => {
    const admin = await collectMetadata(pg.adminUrl);
    expect(admin.role.superuser).toBe(true);
    expect(meta.role.superuser).toBe(false);
  });

  it("kredensial salah → galat jelas tanpa membocorkan password", async () => {
    const bad = pg.readerUrl.replace("reader-pass", "salah-sekali");
    await expect(collectMetadata(bad)).rejects.toThrow(/Gagal terhubung/);
    await expect(collectMetadata(bad)).rejects.not.toThrow(/salah-sekali/);
  });
});

describe("aturan metadata Supabase", () => {
  it("VG-SUPA-002: RLS mati — Kritis bila anon/authenticated punya akses, Sedang bila tidak", () => {
    const f = byRule("VG-SUPA-002");
    expect(f.map((x) => [x.location.dbObject, x.severity]).sort()).toEqual([
      ["public.internal_jobs", "medium"],
      ["public.profiles", "critical"],
    ]);
  });

  it("VG-SUPA-003: policy using(true) — SELECT anon Tinggi, UPDATE authenticated Kritis; policy pemilik aman", () => {
    const f = byRule("VG-SUPA-003");
    expect(f.map((x) => [x.location.dbObject, x.severity]).sort()).toEqual([
      ["public.posts/semua boleh baca", "high"],
      ["public.posts/semua boleh ubah", "critical"],
    ]);
  });

  it("VG-SUPA-004: TRUNCATE ke anon (melewati RLS) → Tinggi", () => {
    expect(byRule("VG-SUPA-004").map((x) => [x.location.dbObject, x.severity])).toEqual([["public.orders", "high"]]);
  });

  it("VG-SUPA-006: bucket publik — nama sensitif Sedang, lainnya Info; bucket privat tidak dilaporkan", () => {
    expect(byRule("VG-SUPA-006").map((x) => [x.location.dbObject, x.severity]).sort()).toEqual([
      ["storage.avatars", "info"],
      ["storage.invoices", "medium"],
    ]);
  });
});
