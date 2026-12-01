import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CORPUS_REF, findResidualSecrets, firebaseProjectIds, networkKey, recordExternal, redactConfigBody, sanitizeText, validateCorpus } from "./corpus.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function temp(): string {
  const d = mkdtempSync(join(tmpdir(), "vg-corpus-"));
  dirs.push(d);
  return d;
}

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (role: string) => `${b64({ alg: "HS256" })}.${b64({ iss: "supabase", role })}.abcdefghijklmnop`;

describe("penyamaran rekaman korpus (ADR-0019)", () => {
  it("domain asli diganti *.corpus.test, secret menjadi placeholder sesuai jenis", () => {
    const html = [
      `<script>const u="https://tokoku.supabase.co"; const home="https://app.rahasia.dev"; const k="sb_secret_abcdefghijklmnop";</script>`,
      `<script>const s="${jwt("service_role")}"; const a="${jwt("anon")}";</script>`,
      `<p>Hubungi admin@tokoku.id · Mid-server-abcdefghijklmn</p>`,
    ].join("\n");
    const out = sanitizeText(html, "app.rahasia.dev", "kasus-uji");
    expect(out).not.toContain("app.rahasia.dev");
    expect(out).toContain("kasus-uji.corpus.test");
    expect(out).toContain("{{SB_SECRET}}");
    expect(out).toContain(`{{SERVICE_ROLE_JWT:${CORPUS_REF}}}`);
    expect(out).toContain(`{{ANON_JWT:${CORPUS_REF}}}`);
    expect(out).toContain(`https://${CORPUS_REF}.supabase.co`);
    expect(out).not.toContain("tokoku.supabase.co");
    expect(out).toContain("{{MIDTRANS_SERVER}}");
    expect(out).toContain("user@example.test");
    expect(findResidualSecrets(out)).toEqual([]);
  });

  it("ref Supabase netral tetap 20 karakter [a-z0-9] agar VG-SUPA-001 mengenalinya", () => {
    expect(CORPUS_REF).toMatch(/^[a-z0-9]{20}$/);
  });

  it("projectId Firebase disamarkan di config, storageBucket, dan path Firestore", () => {
    const js = `const c={projectId:"toko-saya-123",storageBucket:"toko-saya-123.appspot.com",databaseURL:"https://toko-saya-123-default-rtdb.asia-southeast1.firebasedatabase.app"}`;
    const ids = firebaseProjectIds(js);
    expect(ids).toEqual(["toko-saya-123"]);
    const out = sanitizeText(`${js} https://firestore.googleapis.com/v1/projects/toko-saya-123/databases`, "x.dev", "kasus", ids);
    expect(out).not.toContain("toko-saya-123");
    expect(out).toContain("corpus-project.appspot.com");
    expect(out).toContain("https://corpus-project.firebaseio.com");
  });

  it("kunci jaringan: path acak VG-ERR-001 menjadi pola re:, URL lain apa adanya", () => {
    expect(networkKey("GET", "https://k.corpus.test/api/vibeguard-404-a1b2c3")).toBe("re:^GET https://k\\.corpus\\.test/api/vibeguard-404-");
    expect(networkKey("GET", "https://k.corpus.test/.env")).toBe("GET https://k.corpus.test/.env");
    const re = new RegExp(networkKey("GET", "https://k.corpus.test/vibeguard-404-ff").slice(3));
    expect(re.test("GET https://k.corpus.test/vibeguard-404-0011aa")).toBe(true);
  });

  it("respons backend data direkam tanpa isi: hanya jumlah", () => {
    const body = (o: unknown) => Buffer.from(JSON.stringify(o));
    expect(recordExternal({ status: 206, headers: { "content-range": "0-0/42", "x-secret": "a" }, body: undefined }, "abc.supabase.co")).toEqual({
      status: 206,
      headers: { "content-range": "0-0/42" },
    });
    const fs = recordExternal({ status: 200, headers: {}, body: body({ documents: [{ name: "u1", fields: { email: { stringValue: "a@b.c" } } }] }) }, "firestore.googleapis.com");
    expect(fs).toEqual({ status: 200, body: '{"documents":[{}]}' });
    expect(recordExternal({ status: 200, headers: {}, body: body({ u1: true }) }, "x-default-rtdb.asia-southeast1.firebasedatabase.app")).toEqual({ status: 200, body: '{"redacted":true}' });
    expect(recordExternal({ status: 200, headers: {}, body: Buffer.from("null") }, "x.firebaseio.com")).toEqual({ status: 200, body: "null" });
    expect(recordExternal({ status: 200, headers: {}, body: body({ a: 1 }) }, "api.lain.com")).toBeUndefined();
  });

  it("isi .env dan remote .git/config yang terbuka disamarkan; nama variabel tetap", () => {
    const env = redactConfigBody("DATABASE_URL=postgres://u:p4ssw0rd@db:5432/x\nSESSION_SECRET=hunter2hunter2\n");
    expect(env).toBe("DATABASE_URL=redacted\nSESSION_SECRET=redacted\n");
    const git = redactConfigBody('[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/pemilik/rahasia.git\n');
    expect(git).not.toContain("pemilik/rahasia");
    expect(git).toMatch(/^\[core\]/m);
    expect(redactConfigBody("<!doctype html><p>A=1</p>\nB=2")).toContain("A=1");
  });

  it("placeholder yang dicurigai sebagai secret tidak dianggap nilai asli", () => {
    expect(findResidualSecrets("{{SB_SECRET}} {{JWT:corpus}} user@example.test")).toEqual([]);
  });
});

describe("validasi korpus", () => {
  function writeCase(root: string, name: string, fixture: unknown, metadata?: unknown): void {
    const d = join(root, name);
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "fixture.json"), JSON.stringify(fixture));
    if (metadata !== undefined) writeFileSync(join(d, "metadata.json"), JSON.stringify(metadata));
  }
  const validMeta = { source: "S1", origin: "Lovable + Supabase", recordedAt: "2026-12-01T00:00:00.000Z", labelledBy: "Muhammad", status: "needs-label" };

  it("menerima kasus yang metadata-nya lengkap dan tersamar", () => {
    const d = temp();
    writeCase(d, "kasus-1", { expect: { present: [], absent: [] } }, validMeta);
    expect(validateCorpus(d)).toEqual({ cases: 1, real: 1, labelled: 0, skipped: 0, errors: [] });
  });

  it("fixture sintetis lama dilewati; source tidak dikenal ditolak", () => {
    const d = temp();
    writeCase(d, "sintetis", { expect: { present: [], absent: [] } });
    writeCase(d, "salah", { expect: { present: [], absent: [] } }, { ...validMeta, source: "S4" });
    const r = validateCorpus(d);
    expect(r.skipped).toBe(1);
    expect(r.real).toBe(1);
    expect(r.errors.some((e) => e.includes("source harus"))).toBe(true);
  });

  it("kasus berlabel tanpa expect ditolak; nilai sensitif yang lolos ditolak", () => {
    const d = temp();
    writeCase(d, "kosong", { expect: { present: [], absent: [] } }, { ...validMeta, status: "labelled" });
    writeCase(d, "bocor", { expect: { present: ["VG-HDR-001"], absent: [] }, note: "sb_secret_abcdefghijklmnop" }, { ...validMeta, status: "labelled" });
    const r = validateCorpus(d);
    expect(r.errors.some((e) => e.includes("expect kosong"))).toBe(true);
    expect(r.errors.some((e) => e.includes("nilai sensitif"))).toBe(true);
  });
});
