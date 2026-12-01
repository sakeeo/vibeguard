import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findResidualSecrets, sanitizeText, validateCorpus } from "./corpus.js";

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
    expect(out).toContain("{{SERVICE_ROLE_JWT:corpus}}");
    expect(out).toContain("{{ANON_JWT:corpus}}");
    expect(out).toContain("{{MIDTRANS_SERVER}}");
    expect(out).toContain("user@example.test");
    expect(findResidualSecrets(out)).toEqual([]);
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
