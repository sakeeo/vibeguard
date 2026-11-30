import { describe, expect, it } from "vitest";
import { runTools, type RawFinding, type ToolAdapter } from "./tools.js";

const finding = (ruleId: string): RawFinding => ({
  ruleId,
  title: "contoh",
  severity: "low",
  owasp: ["A02:2025"],
  cwe: ["CWE-693"],
  source: "rule-engine",
  location: { url: "https://a.com/" },
  remediation: { summary: "perbaiki" },
});

const adapter = (name: string, run: ToolAdapter<unknown>["run"], available = true): ToolAdapter<unknown> => ({
  name,
  version: async () => "1.2.3",
  available: async () => available,
  run,
});

describe("runTools (NFR-14: hasil parsial berlabel jelas)", () => {
  it("menggabungkan temuan dan mencatat status per alat", async () => {
    const res = await runTools(
      [
        adapter("ok", async () => [finding("VG-HDR-001")]),
        adapter("rusak", async () => {
          throw new Error("pesan mentah berisi https://target/rahasia");
        }),
        adapter("macet", () => new Promise(() => {})),
        adapter("absen", async () => [], false),
      ],
      {},
      { timeoutMs: 200 },
    );
    expect(res.findings.map((f) => f.ruleId)).toEqual(["VG-HDR-001"]);
    expect(res.runs.map((r) => [r.name, r.status, r.version])).toEqual([
      ["ok", "ok", "1.2.3"],
      ["rusak", "failed", "1.2.3"],
      ["macet", "timeout", "1.2.3"],
      ["absen", "skipped", "unknown"],
    ]);
    expect(res.partial).toBe(true);
    // pesan galat mentah (bisa berisi data target) tidak disimpan, hanya kode
    expect(res.runs[1]?.errorCode).toBe("tool_error");
    expect(JSON.stringify(res.runs)).not.toContain("rahasia");
  });

  it("semua alat ok → tidak parsial; alat skipped tidak membuat parsial", async () => {
    const res = await runTools([adapter("a", async () => []), adapter("b", async () => [], false)], {}, { timeoutMs: 200 });
    expect(res.partial).toBe(false);
  });

  it("alat dijalankan paralel", async () => {
    const start = Date.now();
    const slow = () => new Promise<RawFinding[]>((r) => setTimeout(() => r([]), 150));
    await runTools([adapter("a", slow), adapter("b", slow), adapter("c", slow)], {}, { timeoutMs: 1000 });
    expect(Date.now() - start).toBeLessThan(400);
  });

  it("alat yang gagal mengambil versi tetap jalan dengan versi 'unknown'", async () => {
    const a: ToolAdapter<unknown> = {
      name: "x",
      version: async () => {
        throw new Error("no");
      },
      available: async () => true,
      run: async () => [],
    };
    const res = await runTools([a], {}, { timeoutMs: 200 });
    expect(res.runs[0]).toMatchObject({ status: "ok", version: "unknown" });
  });
});
